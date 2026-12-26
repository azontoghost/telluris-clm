import React, { useMemo, useRef, useState } from 'react';
import {
  geoEqualEarth,
  geoGraticule,
  geoPath,
  type GeoPermissibleObjects,
} from 'd3-geo';
import { contours } from 'd3-contour';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry, MultiPolygon, Position } from 'geojson';
import worldAtlasRaw from 'world-atlas/countries-110m.json';
import type { BenchmarkSite } from '../data/benchmarks';
import type { PrbBarrier, SpdeGridResult } from '../models/spdeKriging';
import { PUB_COLORS } from './EditorialFigure';
import { Compass, Layers, Minus, Plus, RotateCcw } from 'lucide-react';

interface SpdeEqualEarthOverlayProps {
  site: BenchmarkSite;
  result: SpdeGridResult;
  barriers: PrbBarrier[];
  bearingDeg: number;
  velocityMYr: number;
  showWells: boolean;
  showVectors: boolean;
  toolMode: 'inspect' | 'add_bore' | 'draw_prb';
  onAddCustomBore?: (xM: number, yM: number) => void;
}

type CiLevel = 0.8 | 0.9 | 0.95;
type GeoFootprintScale = 'site' | 'basin' | 'regional';

const Z_BY_CI: Record<CiLevel, number> = {
  0.8: 1.2816,
  0.9: 1.6449,
  0.95: 1.96,
};

/** Pre-extract Natural Earth 110m sovereign land features (Antarctica omitted) */
const WORLD_TOPOLOGY = worldAtlasRaw as unknown as Topology<{
  countries: GeometryCollection<{ name?: string }>;
}>;

const WORLD_COUNTRIES: FeatureCollection<Geometry, { name?: string }> = (() => {
  const fc = feature(WORLD_TOPOLOGY, WORLD_TOPOLOGY.objects.countries) as FeatureCollection<
    Geometry,
    { name?: string }
  >;
  return {
    type: 'FeatureCollection',
    features: fc.features.filter((f) => String(f.id ?? '') !== '010'),
  };
})();

const SPHERE_GEO: GeoPermissibleObjects = { type: 'Sphere' };

const SVG_W = 760;
const SVG_H = 470;

/**
 * Converts a d3-contour MultiPolygon in grid coordinates [0..cols, 0..rows]
 * into a geodetic WGS84 GeoJSON MultiPolygon anchored at (site.lon, site.lat).
 * Reverses ring winding where needed so d3-geo treats rings as bounded interior polygons.
 */
function contourToGeodeticMultiPolygon(
  mp: MultiPolygon,
  cols: number,
  rows: number,
  widthM: number,
  heightM: number,
  siteLon: number,
  siteLat: number,
  footprintMultiplier: number
): MultiPolygon {
  const metersPerDegLat = 111320;
  const metersPerDegLon = Math.max(15000, 111320 * Math.cos((siteLat * Math.PI) / 180));
  const halfW = (widthM * footprintMultiplier) / 2;
  const halfH = (heightM * footprintMultiplier) / 2;

  const mapPt = (pt: Position): Position => {
    const xM = (pt[0] / cols) * widthM * footprintMultiplier - halfW;
    // Flip grid row (0 = top/North, rows = bottom/South) to geodetic North (+dLat)
    const yM = halfH - (pt[1] / rows) * heightM * footprintMultiplier;
    const lon = siteLon + xM / metersPerDegLon;
    const lat = Math.max(-84, Math.min(84, siteLat + yM / metersPerDegLat));
    return [lon, lat];
  };

  // Compute signed shoelace area in lon/lat space; d3-geo expects spherical clockwise exteriors
  // (which corresponds to negative planar area in lon/lat) so small polygons never invert to cover the globe.
  const ensureWinding = (ring: Position[], wantExterior: boolean): Position[] => {
    let area2 = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      area2 += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    }
    const isClockwisePlanar = area2 < 0;
    if ((wantExterior && !isClockwisePlanar) || (!wantExterior && isClockwisePlanar)) {
      return [...ring].reverse();
    }
    return ring;
  };

  return {
    type: 'MultiPolygon',
    coordinates: mp.coordinates.map((poly) =>
      poly.map((ring, rIdx) => ensureWinding(ring.map(mapPt), rIdx === 0))
    ),
  };
}

export const SpdeEqualEarthOverlay: React.FC<SpdeEqualEarthOverlayProps> = React.memo(({
  site,
  result,
  barriers,
  bearingDeg,
  velocityMYr,
  showWells,
  showVectors,
  toolMode,
  onAddCustomBore,
}) => {
  const [ciLevel, setCiLevel] = useState<CiLevel>(0.95);
  const [footprintScale, setFootprintScale] = useState<GeoFootprintScale>('regional');
  const [zoomFactor, setZoomFactor] = useState<number>(1.0);
  const [panOffset, setPanOffset] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [showCiBand, setShowCiBand] = useState<boolean>(true);
  const [showKrigingFill, setShowKrigingFill] = useState<boolean>(true);
  const [showInset, setShowInset] = useState<boolean>(true);

  const dragRef = useRef<{ startX: number; startY: number; origDx: number; origDy: number } | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);

  const [hoverInfo, setHoverInfo] = useState<{
    lon: number;
    lat: number;
    xM: number;
    yM: number;
    inGrid: boolean;
    mean: number;
    sd: number;
    ciLow: number;
    ciHigh: number;
    pExceed: number;
    zone: 'core' | 'band' | 'outside';
  } | null>(null);

  // Scale configuration:
  // 'regional' shows Natural Earth coastline context (~40 km footprint) so coastlines & plume overlay together
  // 'basin' zooms closer (~12 km catchment)
  // 'site' shows true 1:1 360m × 240m geodetic local site coordinates in D3 Equal Earth
  const scaleConfig = useMemo(() => {
    if (footprintScale === 'site') {
      return {
        footprintMult: 1,
        baseProjScale: 15500000,
        graticuleStep: 0.002,
        spanDeg: 0.015,
        spanLabel: '360 m × 240 m (1:1 Geodetic)',
      };
    }
    if (footprintScale === 'basin') {
      return {
        footprintMult: 30,
        baseProjScale: 460000,
        graticuleStep: 0.05,
        spanDeg: 0.45,
        spanLabel: '10.8 km × 7.2 km (Aquifer Basin)',
      };
    }
    return {
      footprintMult: 140,
      baseProjScale: 98000,
      graticuleStep: 0.25,
      spanDeg: 2.4,
      spanLabel: '50 km × 34 km (Regional Equal Earth Context)',
    };
  }, [footprintScale]);

  const zScore = Z_BY_CI[ciLevel];

  // Helper converting local site (xM, yM) -> WGS84 [lon, lat]
  const localToLonLat = useMemo(() => {
    const metersPerDegLat = 111320;
    const metersPerDegLon = Math.max(15000, 111320 * Math.cos((site.lat * Math.PI) / 180));
    const mult = scaleConfig.footprintMult;
    const halfW = (result.widthM * mult) / 2;
    const halfH = (result.heightM * mult) / 2;
    return {
      toLonLat: (xM: number, yM: number): [number, number] => [
        site.lon + (xM * mult - halfW) / metersPerDegLon,
        Math.max(-84, Math.min(84, site.lat + (halfH - yM * mult) / metersPerDegLat)),
      ],
      fromLonLat: (lon: number, lat: number): [number, number] => {
        const dxM = (lon - site.lon) * metersPerDegLon;
        const dyM = (site.lat - lat) * metersPerDegLat;
        return [(dxM + halfW) / mult, (dyM + halfH) / mult];
      },
    };
  }, [site.lon, site.lat, result.widthM, result.heightM, scaleConfig.footprintMult]);

  // Main D3 Equal Earth Projection centered accurately on the active global site
  const { projection, pathGen, graticulePath, landPaths, domainBoxPath } = useMemo(() => {
    const proj = geoEqualEarth()
      .rotate([-site.lon, 0])
      .center([0, site.lat])
      .scale(scaleConfig.baseProjScale * zoomFactor)
      .translate([SVG_W / 2 + panOffset.dx, SVG_H / 2 + panOffset.dy]);

    const pg = geoPath(proj);
    const step = Math.max(0.001, scaleConfig.graticuleStep / Math.max(0.5, zoomFactor));
    const halfSpan = Math.min(45, (scaleConfig.spanDeg / Math.max(0.4, zoomFactor)) * 1.6);
    const minLon = Math.max(-179.9, site.lon - halfSpan * 1.6);
    const maxLon = Math.min(179.9, site.lon + halfSpan * 1.6);
    const minLat = Math.max(-84, site.lat - halfSpan);
    const maxLat = Math.min(84, site.lat + halfSpan);
    const grat = geoGraticule()
      .extent([
        [minLon, minLat],
        [maxLon, maxLat],
      ])
      .step([step, step])();

    const gPath = pg(grat) ?? '';
    // Skip projecting 177 global countries at 1:1 360m site scale where 110m coastlines have no local detail
    const lPaths =
      footprintScale === 'site'
        ? []
        : WORLD_COUNTRIES.features.reduce<Array<{ key: string; d: string }>>((acc, f, idx) => {
            const d = pg(f);
            if (d) {
              acc.push({
                key: `${String(f.id ?? idx)}-${f.properties?.name ?? ''}`,
                d,
              });
            }
            return acc;
          }, []);

    // Site domain bounding box projected through Equal Earth
    const [tlLon, tlLat] = localToLonLat.toLonLat(0, 0);
    const [trLon, trLat] = localToLonLat.toLonLat(result.widthM, 0);
    const [brLon, brLat] = localToLonLat.toLonLat(result.widthM, result.heightM);
    const [blLon, blLat] = localToLonLat.toLonLat(0, result.heightM);
    const domainPoly: GeoPermissibleObjects = {
      type: 'Polygon',
      coordinates: [
        [
          [tlLon, tlLat],
          [trLon, trLat],
          [brLon, brLat],
          [blLon, blLat],
          [tlLon, tlLat],
        ],
      ],
    };

    return {
      projection: proj,
      pathGen: pg,
      graticulePath: gPath,
      landPaths: lPaths,
      domainBoxPath: pg(domainPoly) ?? '',
    };
  }, [
    site.lon,
    site.lat,
    footprintScale,
    scaleConfig.baseProjScale,
    scaleConfig.graticuleStep,
    scaleConfig.spanDeg,
    zoomFactor,
    panOffset.dx,
    panOffset.dy,
    localToLonLat,
    result.widthM,
    result.heightM,
  ]);

  // Extract exact D3 Marching-Squares Plume Contours + Upper/Mean/Lower CI Boundaries
  const contourLayers = useMemo(() => {
    const { cols, rows, widthM, heightM, meanGrid, sdGrid, criterion } = result;
    const n = cols * rows;
    const meanArr = new Array<number>(n);
    const upperArr = new Array<number>(n);
    const lowerArr = new Array<number>(n);

    let lowerCells = 0;
    let meanCells = 0;
    let upperCells = 0;

    for (let i = 0; i < n; i++) {
      const m = meanGrid[i];
      const s = sdGrid[i];
      const u = m + zScore * s;
      const l = Math.max(0, m - zScore * s);
      meanArr[i] = m;
      upperArr[i] = u;
      lowerArr[i] = l;
      if (l >= criterion) lowerCells++;
      if (m >= criterion) meanCells++;
      if (u >= criterion) upperCells++;
    }

    const cellAreaM2 = (widthM / cols) * (heightM / rows);
    const lowerAreaM2 = lowerCells * cellAreaM2;
    const meanAreaM2 = meanCells * cellAreaM2;
    const upperAreaM2 = upperCells * cellAreaM2;
    const ciBandAreaM2 = Math.max(0, upperAreaM2 - lowerAreaM2);

    const contourGen = contours().size([cols, rows]).smooth(true);

    // 5 progressive concentration fill tiers from 0.6x criterion up to 80% maxConc
    const tierMultipliers = [0.6, 1.0, 2.2, 5.0, 12.0];
    const tierFills = ['#e9dec9', '#e5cca3', '#d99252', '#b5383c', '#7a1632'];
    const fillPaths = tierMultipliers.map((mult, idx) => {
      const thresh = criterion * mult;
      const raw = contourGen.contour(meanArr, thresh);
      const geoMp = contourToGeodeticMultiPolygon(
        raw,
        cols,
        rows,
        widthM,
        heightM,
        site.lon,
        site.lat,
        scaleConfig.footprintMult
      );
      return {
        thresh,
        fill: tierFills[idx],
        d: pathGen(geoMp) ?? '',
      };
    });

    const upperRaw = contourGen.contour(upperArr, criterion);
    const meanRaw = contourGen.contour(meanArr, criterion);
    const lowerRaw = contourGen.contour(lowerArr, criterion);

    const upperGeo = contourToGeodeticMultiPolygon(
      upperRaw,
      cols,
      rows,
      widthM,
      heightM,
      site.lon,
      site.lat,
      scaleConfig.footprintMult
    );
    const meanGeo = contourToGeodeticMultiPolygon(
      meanRaw,
      cols,
      rows,
      widthM,
      heightM,
      site.lon,
      site.lat,
      scaleConfig.footprintMult
    );
    const lowerGeo = contourToGeodeticMultiPolygon(
      lowerRaw,
      cols,
      rows,
      widthM,
      heightM,
      site.lon,
      site.lat,
      scaleConfig.footprintMult
    );

    return {
      fillPaths,
      upperPath: pathGen(upperGeo) ?? '',
      meanPath: pathGen(meanGeo) ?? '',
      lowerPath: pathGen(lowerGeo) ?? '',
      lowerAreaM2,
      meanAreaM2,
      upperAreaM2,
      ciBandAreaM2,
    };
  }, [result, zScore, site.lon, site.lat, scaleConfig.footprintMult, pathGen]);

  // Global D3 Equal Earth inset locator map (170x90)
  const insetMap = useMemo(() => {
    const iw = 166;
    const ih = 86;
    const iproj = geoEqualEarth().fitExtent(
      [
        [4, 4],
        [iw - 4, ih - 4],
      ],
      WORLD_COUNTRIES
    );
    const ipg = geoPath(iproj);
    const sPath = ipg(SPHERE_GEO) ?? '';
    const landD = ipg(WORLD_COUNTRIES) ?? '';
    const sitePt = iproj([site.lon, site.lat]);
    return { iw, ih, sPath, landD, sitePt };
  }, [site.lon, site.lat]);

  // Compliance boundary line (x = 275m) projected through D3 Equal Earth
  const complianceLineCoords = useMemo(() => {
    const p1 = projection(localToLonLat.toLonLat(275, 0));
    const p2 = projection(localToLonLat.toLonLat(275, result.heightM));
    return p1 && p2 ? { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] } : null;
  }, [projection, localToLonLat, result.heightM]);

  // Advection streamlines projected into Equal Earth
  const streamlineArrows = useMemo(() => {
    if (!showVectors) return [];
    const rad = (bearingDeg * Math.PI) / 180;
    const stepLenM = 16 + (velocityMYr / 45) * 18;
    const arrows: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    for (let xm = 36; xm < result.widthM - 24; xm += 64) {
      for (let ym = 32; ym < result.heightM - 24; ym += 56) {
        const p1 = projection(localToLonLat.toLonLat(xm, ym));
        const p2 = projection(
          localToLonLat.toLonLat(xm + Math.cos(rad) * stepLenM, ym + Math.sin(rad) * stepLenM)
        );
        if (p1 && p2) {
          arrows.push({ x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] });
        }
      }
    }
    return arrows;
  }, [showVectors, bearingDeg, velocityMYr, result.widthM, result.heightM, projection, localToLonLat]);

  const handlePointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const sy = ((e.clientY - rect.top) / rect.height) * SVG_H;

    if (dragRef.current) {
      const dx = sx - dragRef.current.startX;
      const dy = sy - dragRef.current.startY;
      setPanOffset({ dx: dragRef.current.origDx + dx, dy: dragRef.current.origDy + dy });
      return;
    }

    const inv = projection.invert?.([sx, sy]);
    if (!inv) {
      setHoverInfo(null);
      return;
    }
    const [lon, lat] = inv;
    const [xM, yM] = localToLonLat.fromLonLat(lon, lat);
    const inGrid = xM >= 0 && xM <= result.widthM && yM >= 0 && yM <= result.heightM;
    if (!inGrid) {
      setHoverInfo({
        lon,
        lat,
        xM,
        yM,
        inGrid: false,
        mean: 0,
        sd: 0,
        ciLow: 0,
        ciHigh: 0,
        pExceed: 0,
        zone: 'outside',
      });
      return;
    }

    const c = Math.max(0, Math.min(result.cols - 1, Math.floor((xM / result.widthM) * result.cols)));
    const r = Math.max(0, Math.min(result.rows - 1, Math.floor((yM / result.heightM) * result.rows)));
    const idx = r * result.cols + c;
    const mean = result.meanGrid[idx];
    const sd = result.sdGrid[idx];
    const ciLow = Math.max(0, mean - zScore * sd);
    const ciHigh = mean + zScore * sd;
    const pExceed = result.exceedProbGrid[idx];
    const zone =
      ciLow >= result.criterion
        ? 'core'
        : ciHigh >= result.criterion
        ? 'band'
        : 'outside';

    setHoverInfo({ lon, lat, xM, yM, inGrid: true, mean, sd, ciLow, ciHigh, pExceed, zone });
  };

  const handlePointerDown = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const sy = ((e.clientY - rect.top) / rect.height) * SVG_H;

    if (toolMode === 'add_bore' && onAddCustomBore) {
      const inv = projection.invert?.([sx, sy]);
      if (inv) {
        const [xM, yM] = localToLonLat.fromLonLat(inv[0], inv[1]);
        if (xM >= 0 && xM <= result.widthM && yM >= 0 && yM <= result.heightM) {
          onAddCustomBore(xM, yM);
          return;
        }
      }
    }

    dragRef.current = { startX: sx, startY: sy, origDx: panOffset.dx, origDy: panOffset.dy };
    setIsDragging(true);
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  return (
    <div className="space-y-3">
      {/* Compact Overlay Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded border border-[#d6d3cb] bg-[#f9f8f4] text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {/* Confidence Interval Selector */}
          <div className="inline-flex items-center gap-1">
            <span className="font-mono text-[11px] text-[#475569] mr-1">Plume CI:</span>
            {([0.8, 0.9, 0.95] as CiLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setCiLevel(lvl)}
                className={`px-2 py-1 font-mono text-[11px] rounded transition-colors whitespace-nowrap ${
                  ciLevel === lvl
                    ? 'bg-[#0f172a] text-white'
                    : 'bg-white text-[#475569] border border-[#d6d3cb] hover:text-[#0f172a]'
                }`}
              >
                {(lvl * 100).toFixed(0)}%
              </button>
            ))}
          </div>

          {/* Geodetic Scale Preset */}
          <div className="inline-flex items-center gap-1 pl-2 border-l border-[#d6d3cb]">
            <Compass className="w-3.5 h-3.5 text-[#9a7332]" />
            {(
              [
                ['regional', 'Regional Coast'],
                ['basin', 'Aquifer Basin'],
                ['site', 'Site 1:1'],
              ] as [GeoFootprintScale, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFootprintScale(id);
                  setZoomFactor(1.0);
                  setPanOffset({ dx: 0, dy: 0 });
                }}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  footprintScale === id
                    ? 'bg-[#1d4e89] text-white'
                    : 'bg-white text-[#475569] border border-[#d6d3cb] hover:text-[#0f172a]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Layer Toggles & Zoom Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCiBand((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono rounded border transition-colors whitespace-nowrap ${
              showCiBand
                ? 'bg-[#0f172a] text-white border-[#0f172a]'
                : 'bg-white text-[#475569] border-[#d6d3cb]'
            }`}
          >
            <Layers className="w-3 h-3" />
            CI Band
          </button>
          <button
            type="button"
            onClick={() => setShowKrigingFill((v) => !v)}
            className={`px-2 py-1 text-[11px] font-mono rounded border transition-colors whitespace-nowrap ${
              showKrigingFill
                ? 'bg-[#0f172a] text-white border-[#0f172a]'
                : 'bg-white text-[#475569] border-[#d6d3cb]'
            }`}
          >
            SPDE Tiers
          </button>
          <button
            type="button"
            onClick={() => setShowInset((v) => !v)}
            className={`px-2 py-1 text-[11px] font-mono rounded border transition-colors whitespace-nowrap ${
              showInset
                ? 'bg-[#0f172a] text-white border-[#0f172a]'
                : 'bg-white text-[#475569] border-[#d6d3cb]'
            }`}
          >
            Globe Inset
          </button>

          <div className="inline-flex items-center border border-[#d6d3cb] rounded bg-white ml-1">
            <button
              type="button"
              onClick={() => setZoomFactor((z) => Math.max(0.45, Number((z / 1.35).toFixed(2))))}
              className="p-1.5 text-[#334155] hover:bg-[#f1eee6]"
              title="Zoom out"
              aria-label="Zoom out Equal Earth map"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-mono tabular-nums text-[11px] text-[#0f172a] border-x border-[#e2e8f0]">
              {zoomFactor.toFixed(1)}×
            </span>
            <button
              type="button"
              onClick={() => setZoomFactor((z) => Math.min(4.5, Number((z * 1.35).toFixed(2))))}
              className="p-1.5 text-[#334155] hover:bg-[#f1eee6]"
              title="Zoom in"
              aria-label="Zoom in Equal Earth map"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoomFactor(1.0);
                setPanOffset({ dx: 0, dy: 0 });
              }}
              className="p-1.5 text-[#334155] hover:bg-[#f1eee6] border-l border-[#e2e8f0]"
              title="Recenter on site"
              aria-label="Recenter Equal Earth map"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Main D3 Equal Earth Spatial Kriging SVG Canvas */}
      <div className="relative border border-[#d6d3cb] rounded overflow-hidden bg-[#eef4f8]">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className={`w-full h-auto block select-none ${
            toolMode === 'add_bore'
              ? 'cursor-cell'
              : isDragging
              ? 'cursor-grabbing'
              : 'cursor-grab'
          }`}
          role="img"
          aria-label={`D3 Equal Earth SPDE kriging plume boundary map with ${(ciLevel * 100).toFixed(0)}% confidence intervals for ${site.name}`}
          onMouseMove={handlePointerMove}
          onMouseDown={handlePointerDown}
          onMouseUp={handlePointerUp}
          onMouseLeave={() => {
            handlePointerUp();
            setHoverInfo(null);
          }}
        >
          <defs>
            {/* Editorial Diagonal Cross-Hatch Pattern for Plume Boundary CI Uncertainty Band */}
            <pattern
              id="spde-ci-hatch"
              width={7}
              height={7}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1={0}
                y1={0}
                x2={0}
                y2={7}
                stroke={PUB_COLORS.gold}
                strokeWidth={1.25}
                strokeOpacity={0.55}
              />
            </pattern>
            <clipPath id="spde-ee-frame">
              <rect x={0} y={0} width={SVG_W} height={SVG_H} />
            </clipPath>
            <marker
              id="spde-ee-arrow"
              viewBox="0 0 8 8"
              refX={6}
              refY={4}
              markerWidth={5}
              markerHeight={5}
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill={PUB_COLORS.prussian} fillOpacity={0.65} />
            </marker>
          </defs>

          <g clipPath="url(#spde-ee-frame)">
            {/* Glacial Pearl-Blue Equal Earth Ocean Backdrop */}
            <rect x={0} y={0} width={SVG_W} height={SVG_H} fill="#eef4f8" />

            {/* Authentic Natural Earth Landmass Polygons Projected in Equal Earth */}
            {landPaths.map((lp) =>
              lp.d ? (
                <path
                  key={lp.key}
                  d={lp.d}
                  fill="#f4f1e8"
                  stroke="#c7c1b4"
                  strokeWidth={0.85}
                />
              ) : null
            )}

            {/* Equal Earth Lat/Lon Graticule */}
            <path
              d={graticulePath}
              fill="none"
              stroke="#94a3b8"
              strokeOpacity={0.28}
              strokeWidth={0.65}
              strokeDasharray="2.5 2.5"
            />

            {/* Projected SPDE Mesh Domain Boundary Box */}
            {domainBoxPath && (
              <path
                d={domainBoxPath}
                fill="#ffffff"
                fillOpacity={0.45}
                stroke={PUB_COLORS.spine}
                strokeWidth={0.9}
                strokeDasharray="3 3"
              />
            )}

            {/* Multi-Tier D3 Marching Squares SPDE Kriging Concentration Fills */}
            {showKrigingFill &&
              contourLayers.fillPaths.map((tier, idx) =>
                tier.d ? (
                  <path
                    key={idx}
                    d={tier.d}
                    fill={tier.fill}
                    fillOpacity={0.54 + idx * 0.06}
                    stroke="none"
                  />
                ) : null
              )}

            {/* Plume Boundary Confidence Interval Envelope (Outer Upper CI: u + z*sigma >= C_crit) */}
            {showCiBand && contourLayers.upperPath && (
              <>
                <path
                  d={contourLayers.upperPath}
                  fill={PUB_COLORS.gold}
                  fillOpacity={0.14}
                  stroke="none"
                />
                <path
                  d={contourLayers.upperPath}
                  fill="url(#spde-ci-hatch)"
                  stroke={PUB_COLORS.gold}
                  strokeWidth={1.65}
                  strokeDasharray="5 3"
                />
              </>
            )}

            {/* Posterior Mean Regulatory Exceedance Boundary (u(s) = C_crit) */}
            {contourLayers.meanPath && (
              <path
                d={contourLayers.meanPath}
                fill="none"
                stroke={PUB_COLORS.obsidian}
                strokeWidth={2.15}
              />
            )}

            {/* Inner High-Certainty Core Boundary (Lower CI: u - z*sigma >= C_crit) */}
            {showCiBand && contourLayers.lowerPath && (
              <path
                d={contourLayers.lowerPath}
                fill={PUB_COLORS.claret}
                fillOpacity={0.16}
                stroke={PUB_COLORS.prussian}
                strokeWidth={1.6}
                strokeDasharray="2.2 2.2"
              />
            )}

            {/* Projected Advection Streamlines */}
            {streamlineArrows.map((ar, idx) => (
              <line
                key={idx}
                x1={ar.x1}
                y1={ar.y1}
                x2={ar.x2}
                y2={ar.y2}
                stroke={PUB_COLORS.prussian}
                strokeOpacity={0.5}
                strokeWidth={1.1}
                markerEnd="url(#spde-ee-arrow)"
              />
            ))}

            {/* Dotted Antique-Gold Site Compliance Boundary (275m) */}
            {complianceLineCoords && (
              <g>
                <line
                  x1={complianceLineCoords.x1}
                  y1={complianceLineCoords.y1}
                  x2={complianceLineCoords.x2}
                  y2={complianceLineCoords.y2}
                  stroke={PUB_COLORS.hairlineGold}
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                />
              </g>
            )}

            {/* Projected Permeable Reactive Barriers (PRBs) */}
            {barriers.map((b) => {
              const p1 = projection(localToLonLat.toLonLat(b.x1, b.y1));
              const p2 = projection(localToLonLat.toLonLat(b.x2, b.y2));
              if (!p1 || !p2) return null;
              return (
                <g key={b.id}>
                  <line
                    x1={p1[0]}
                    y1={p1[1]}
                    x2={p2[0]}
                    y2={p2[1]}
                    stroke="#ffffff"
                    strokeWidth={7}
                    strokeLinecap="round"
                  />
                  <line
                    x1={p1[0]}
                    y1={p1[1]}
                    x2={p2[0]}
                    y2={p2[1]}
                    stroke={PUB_COLORS.teal}
                    strokeWidth={3.8}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Projected Monitoring Bores */}
            {showWells &&
              result.wells.map((w) => {
                const pt = projection(localToLonLat.toLonLat(w.x, w.y));
                if (!pt) return null;
                const [px, py] = pt;
                return (
                  <g key={w.id}>
                    {w.isReceptor ? (
                      <rect
                        x={px - 5.5}
                        y={py - 5.5}
                        width={11}
                        height={11}
                        fill={PUB_COLORS.claret}
                        stroke="#ffffff"
                        strokeWidth={1.8}
                      />
                    ) : w.isLeftCensored ? (
                      <circle
                        cx={px}
                        cy={py}
                        r={4.5}
                        fill="#ffffff"
                        stroke={PUB_COLORS.obsidian}
                        strokeWidth={1.7}
                      />
                    ) : (
                      <circle
                        cx={px}
                        cy={py}
                        r={4.5}
                        fill={PUB_COLORS.obsidian}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                    )}
                    <text
                      x={px + 7}
                      y={py + 3}
                      fontSize={9.2}
                      fontWeight={600}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      fill={PUB_COLORS.obsidian}
                      stroke="#ffffff"
                      strokeWidth={2.6}
                      paintOrder="stroke"
                    >
                      {w.id}
                    </text>
                  </g>
                );
              })}

            {/* Top-Right Framed Confidence Interval Legend */}
            <g transform={`translate(${SVG_W - 224}, 12)`}>
              <rect
                width={212}
                height={92}
                rx={3}
                fill="#ffffff"
                fillOpacity={0.95}
                stroke={PUB_COLORS.alabasterBorder}
                strokeWidth={0.9}
              />
              <text
                x={10}
                y={16}
                fill={PUB_COLORS.kickerGold}
                className="font-mono text-[9px] font-bold"
              >
                PLUME BOUNDARY {(ciLevel * 100).toFixed(0)}% CI (C_crit)
              </text>
              <g transform="translate(10, 30)">
                <line
                  x1={0}
                  y1={0}
                  x2={20}
                  y2={0}
                  stroke={PUB_COLORS.gold}
                  strokeWidth={1.8}
                  strokeDasharray="4 2.5"
                />
                <text x={27} y={3.5} fill={PUB_COLORS.obsidian} className="text-[10px]">
                  Outer {(ciLevel * 100).toFixed(0)}% CI (u + {zScore.toFixed(2)}σ)
                </text>
              </g>
              <g transform="translate(10, 47)">
                <line x1={0} y1={0} x2={20} y2={0} stroke={PUB_COLORS.obsidian} strokeWidth={2.2} />
                <text x={27} y={3.5} fill={PUB_COLORS.obsidian} className="text-[10px] font-semibold">
                  Posterior Mean Boundary (u)
                </text>
              </g>
              <g transform="translate(10, 64)">
                <line
                  x1={0}
                  y1={0}
                  x2={20}
                  y2={0}
                  stroke={PUB_COLORS.prussian}
                  strokeWidth={1.8}
                  strokeDasharray="2 2"
                />
                <text x={27} y={3.5} fill={PUB_COLORS.obsidian} className="text-[10px]">
                  Inner Core CI (u − {zScore.toFixed(2)}σ)
                </text>
              </g>
              <g transform="translate(10, 81)">
                <rect
                  x={0}
                  y={-5}
                  width={20}
                  height={9}
                  fill="url(#spde-ci-hatch)"
                  stroke={PUB_COLORS.gold}
                  strokeWidth={0.7}
                />
                <text x={27} y={3} fill={PUB_COLORS.subtitle} className="text-[9.5px]">
                  Boundary Uncertainty Ribbon
                </text>
              </g>
            </g>

            {/* Top-Left Site Geodetic Stamp */}
            <g transform="translate(12, 12)">
              <rect
                width={236}
                height={42}
                rx={3}
                fill="#ffffff"
                fillOpacity={0.94}
                stroke={PUB_COLORS.alabasterBorder}
                strokeWidth={0.9}
              />
              <text
                x={10}
                y={17}
                fill={PUB_COLORS.obsidian}
                className="font-mono text-[10px] font-bold"
              >
                {site.code} · {site.lat.toFixed(2)}°{site.lat >= 0 ? 'N' : 'S'},{' '}
                {Math.abs(site.lon).toFixed(2)}°{site.lon >= 0 ? 'E' : 'W'}
              </text>
              <text x={10} y={32} fill={PUB_COLORS.footer} className="font-mono text-[9.2px]">
                EPSG:8857 Equal Earth · {scaleConfig.spanLabel}
              </text>
            </g>

            {/* Bottom-Left Global D3 Equal Earth Locator Inset */}
            {showInset && (
              <g transform={`translate(12, ${SVG_H - insetMap.ih - 12})`}>
                <rect
                  width={insetMap.iw}
                  height={insetMap.ih}
                  rx={3}
                  fill="#ffffff"
                  fillOpacity={0.96}
                  stroke={PUB_COLORS.alabasterBorder}
                  strokeWidth={0.9}
                />
                <path d={insetMap.sPath} fill="#eef4f8" stroke="#b8c9d6" strokeWidth={0.6} />
                <path d={insetMap.landD} fill="#d8d2c5" stroke="#ffffff" strokeWidth={0.35} />
                {insetMap.sitePt && (
                  <g transform={`translate(${insetMap.sitePt[0]}, ${insetMap.sitePt[1]})`}>
                    <circle r={6.5} fill="none" stroke={PUB_COLORS.claret} strokeWidth={1.1} />
                    <circle r={2.4} fill={PUB_COLORS.claret} stroke="#ffffff" strokeWidth={0.7} />
                  </g>
                )}
              </g>
            )}
          </g>
        </svg>
      </div>

      {/* Plume Boundary Confidence Interval Quantitative Telemetry Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div className="p-2.5 rounded border border-[#d6d3cb] bg-[#f9f8f4]">
          <div className="text-[10.5px] font-mono text-[#64748b]">
            Inner {(ciLevel * 100).toFixed(0)}% CI Core
          </div>
          <div className="font-mono tabular-nums text-sm font-bold text-[#1d4e89] mt-0.5">
            {contourLayers.lowerAreaM2.toLocaleString(undefined, { maximumFractionDigits: 0 })} m²
          </div>
          <div className="text-[10px] text-[#64748b]">u − {zScore.toFixed(2)}σ ≥ C_crit</div>
        </div>
        <div className="p-2.5 rounded border border-[#d6d3cb] bg-[#f9f8f4]">
          <div className="text-[10.5px] font-mono text-[#64748b]">Posterior Mean Plume</div>
          <div className="font-mono tabular-nums text-sm font-bold text-[#0f172a] mt-0.5">
            {contourLayers.meanAreaM2.toLocaleString(undefined, { maximumFractionDigits: 0 })} m²
          </div>
          <div className="text-[10px] text-[#64748b]">u(s) ≥ {result.criterion.toFixed(3)} {site.gwUnit}</div>
        </div>
        <div className="p-2.5 rounded border border-[#d6d3cb] bg-[#f9f8f4]">
          <div className="text-[10.5px] font-mono text-[#64748b]">
            Outer {(ciLevel * 100).toFixed(0)}% CI Envelope
          </div>
          <div className="font-mono tabular-nums text-sm font-bold text-[#9f1d35] mt-0.5">
            {contourLayers.upperAreaM2.toLocaleString(undefined, { maximumFractionDigits: 0 })} m²
          </div>
          <div className="text-[10px] text-[#64748b]">u + {zScore.toFixed(2)}σ ≥ C_crit</div>
        </div>
        <div className="p-2.5 rounded border border-[#d6d3cb] bg-[#f9f8f4]">
          <div className="text-[10.5px] font-mono text-[#64748b]">Boundary Uncertainty Band</div>
          <div className="font-mono tabular-nums text-sm font-bold text-[#9a7332] mt-0.5">
            ±{contourLayers.ciBandAreaM2.toLocaleString(undefined, { maximumFractionDigits: 0 })} m²
          </div>
          <div className="text-[10px] text-[#64748b]">
            {contourLayers.meanAreaM2 > 1
              ? `${((contourLayers.ciBandAreaM2 / contourLayers.meanAreaM2) * 100).toFixed(0)}% of mean area`
              : 'No mean exceedance'}
          </div>
        </div>
      </div>

      {/* Interactive Geodetic Crosshair & Credible Interval Probe Dock */}
      <div className="px-3.5 py-2.5 rounded border border-[#d6d3cb] bg-[#f9f8f4] flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-[#0f172a]">
        {hoverInfo ? (
          hoverInfo.inGrid ? (
            <>
              <div>
                <span>
                  {hoverInfo.lat.toFixed(4)}°N, {hoverInfo.lon.toFixed(4)}°E
                </span>
                <span className="mx-2 text-[#cbd5e1]">|</span>
                <span>
                  E:{hoverInfo.xM.toFixed(0)}m N:{hoverInfo.yM.toFixed(0)}m
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  Mean: <strong style={{ color: PUB_COLORS.prussian }}>{hoverInfo.mean.toFixed(3)}</strong>
                </span>
                <span>
                  {(ciLevel * 100).toFixed(0)}% CI:{' '}
                  <strong>
                    [{hoverInfo.ciLow.toFixed(3)}, {hoverInfo.ciHigh.toFixed(3)}] {site.gwUnit}
                  </strong>
                </span>
                <span>
                  P(&gt;Crit):{' '}
                  <strong style={{ color: PUB_COLORS.claret }}>
                    {(hoverInfo.pExceed * 100).toFixed(0)}%
                  </strong>
                </span>
                <span
                  className="font-semibold"
                  style={{
                    color:
                      hoverInfo.zone === 'core'
                        ? PUB_COLORS.claret
                        : hoverInfo.zone === 'band'
                        ? PUB_COLORS.kickerGold
                        : PUB_COLORS.teal,
                  }}
                >
                  {hoverInfo.zone === 'core'
                    ? '● Inside Core CI'
                    : hoverInfo.zone === 'band'
                    ? '▲ CI Boundary Band'
                    : '● Outside Outer CI'}
                </span>
              </div>
            </>
          ) : (
            <div className="text-[#64748b]">
              Equal Earth cursor: {hoverInfo.lat.toFixed(3)}°N, {hoverInfo.lon.toFixed(3)}°E · Move
              inside the projected SPDE domain box to probe posterior credible intervals (drag to
              pan)
            </div>
          )
        ) : (
          <div className="text-[#64748b]">
            Hover over the D3 Equal Earth kriging overlay to inspect geodetic coordinates,{' '}
            {(ciLevel * 100).toFixed(0)}% credible intervals, and plume boundary zones · Drag to pan
          </div>
        )}
      </div>
    </div>
  );
});

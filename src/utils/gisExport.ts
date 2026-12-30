import { BenchmarkSite } from '../data/benchmarks';

export interface GeoJsonFeature {
  type: 'Feature';
  geometry: {
    type: 'Point' | 'Polygon';
    coordinates: [number, number] | [number, number][][];
  };
  properties: Record<string, string | number | boolean>;
}

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  name: string;
  features: GeoJsonFeature[];
}

function metersToWgs84(lat0: number, lon0: number, dxM: number, dyM: number): [number, number] {
  const dLat = dyM / 111320;
  const dLon = dxM / (111320 * Math.max(0.1, Math.cos((lat0 * Math.PI) / 180)));
  return [Number((lon0 + dLon).toFixed(6)), Number((lat0 + dLat).toFixed(6))];
}

/**
 * Exports Spatial SPDE / Split-Conformal exceedance grid cells and monitoring wells
 * as an RFC 7946 GeoJSON FeatureCollection for QGIS / ArcGIS ingestion.
 */
export function buildSpatialExceedanceGeoJson(params: {
  site: BenchmarkSite;
  grid: Float32Array | Float64Array | number[];
  cols: number;
  rows: number;
  widthM: number;
  heightM: number;
  criterion: number;
  layerLabel: string;
}): GeoJsonFeatureCollection {
  const { site, grid, cols, rows, widthM, heightM, criterion, layerLabel } = params;
  const cellW = widthM / cols;
  const cellH = heightM / rows;
  const features: GeoJsonFeature[] = [];

  // Monitoring wells
  for (const w of site.wells) {
    const dx = w.x - widthM * 0.5;
    const dy = heightM * 0.5 - w.y;
    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: metersToWgs84(site.lat, site.lon, dx, dy),
      },
      properties: {
        featureKind: 'monitoring_well',
        wellId: w.id,
        label: w.label,
        aquiferUnit: w.aquiferUnit,
        depthM: w.depthM,
      },
    });
  }

  // Exceedance cells
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const val = grid[r * cols + c];
      if (val < criterion) continue;
      const x0 = c * cellW - widthM * 0.5;
      const y0 = heightM * 0.5 - r * cellH;
      const p1 = metersToWgs84(site.lat, site.lon, x0, y0);
      const p2 = metersToWgs84(site.lat, site.lon, x0 + cellW, y0);
      const p3 = metersToWgs84(site.lat, site.lon, x0 + cellW, y0 - cellH);
      const p4 = metersToWgs84(site.lat, site.lon, x0, y0 - cellH);
      features.push({
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: [[p1, p2, p3, p4, p1]],
        },
        properties: {
          featureKind: 'exceedance_cell',
          layer: layerLabel,
          concentration: Number(val.toFixed(4)),
          criterion,
          exceedanceRatio: Number((val / Math.max(1e-9, criterion)).toFixed(3)),
        },
      });
    }
  }

  return {
    type: 'FeatureCollection',
    name: `${site.code}_${layerLabel}_exceedance`,
    features,
  };
}

export function downloadGeoJson(fc: GeoJsonFeatureCollection, filename: string): void {
  const blob = new Blob([JSON.stringify(fc, null, 2)], { type: 'application/geo+json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export interface ImportedGeoJsonBore {
  id: string;
  label: string;
  xM: number;
  yM: number;
  lon: number;
  lat: number;
  aquiferUnit: string;
  depthM: number;
}

export interface ImportedGeoJsonShape {
  id: string;
  label: string;
  kind: 'Polygon' | 'LineString';
  pointsM: { xM: number; yM: number }[];
}

export interface ImportedGeoJsonOverlay {
  filename: string;
  bores: ImportedGeoJsonBore[];
  shapes: ImportedGeoJsonShape[];
  totalFeatures: number;
}

function wgs84ToMeters(
  lat0: number,
  lon0: number,
  lon: number,
  lat: number,
  widthM: number,
  heightM: number
): { xM: number; yM: number } {
  const dxM = (lon - lon0) * 111320 * Math.max(0.1, Math.cos((lat0 * Math.PI) / 180));
  const dyM = (lat - lat0) * 111320;
  return {
    xM: Math.max(6, Math.min(widthM - 6, widthM * 0.5 + dxM)),
    yM: Math.max(6, Math.min(heightM - 6, heightM * 0.5 - dyM)),
  };
}

/**
 * Parses an RFC 7946 GeoJSON FeatureCollection / Feature string into local site coordinates
 * (Point features -> monitoring bores, Polygon/LineString -> site boundary / plume / PRB overlays).
 */
export function parseGeoJsonOverlay(
  rawJson: string,
  site: BenchmarkSite,
  widthM = 360,
  heightM = 240,
  filename = 'imported_layer.geojson'
): ImportedGeoJsonOverlay {
  const parsed = JSON.parse(rawJson) as {
    type?: string;
    features?: Array<{
      type?: string;
      geometry?: { type?: string; coordinates?: unknown };
      properties?: Record<string, unknown>;
    }>;
    geometry?: { type?: string; coordinates?: unknown };
    properties?: Record<string, unknown>;
  };

  const features =
    parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)
      ? parsed.features
      : parsed.type === 'Feature'
        ? [parsed]
        : [];

  if (features.length === 0) {
    throw new Error('GeoJSON must be a FeatureCollection or Feature containing valid geometries.');
  }

  const bores: ImportedGeoJsonBore[] = [];
  const shapes: ImportedGeoJsonShape[] = [];

  features.forEach((f, idx) => {
    const geom = f.geometry;
    if (!geom || !geom.type || !geom.coordinates) return;
    const props = f.properties ?? {};
    const label = String(props.label ?? props.name ?? props.wellId ?? `GIS-${idx + 1}`);

    if (geom.type === 'Point' && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
      const lon = Number(geom.coordinates[0]);
      const lat = Number(geom.coordinates[1]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
      const { xM, yM } = wgs84ToMeters(site.lat, site.lon, lon, lat, widthM, heightM);
      bores.push({
        id: String(props.wellId ?? `GIS-${bores.length + 1}`),
        label,
        xM,
        yM,
        lon,
        lat,
        aquiferUnit: String(props.aquiferUnit ?? 'Imported GIS Bore'),
        depthM: Number.isFinite(Number(props.depthM)) ? Number(props.depthM) : 14,
      });
    } else if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
      const pts = (geom.coordinates as unknown[])
        .filter((c): c is [number, number] => Array.isArray(c) && c.length >= 2)
        .map(([lon, lat]) => wgs84ToMeters(site.lat, site.lon, Number(lon), Number(lat), widthM, heightM));
      if (pts.length >= 2) {
        shapes.push({ id: `shape-${idx}`, label, kind: 'LineString', pointsM: pts });
      }
    } else if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      const outerRing = (geom.coordinates as unknown[])[0];
      if (Array.isArray(outerRing)) {
        const pts = outerRing
          .filter((c): c is [number, number] => Array.isArray(c) && c.length >= 2)
          .map(([lon, lat]) => wgs84ToMeters(site.lat, site.lon, Number(lon), Number(lat), widthM, heightM));
        if (pts.length >= 3) {
          shapes.push({ id: `shape-${idx}`, label, kind: 'Polygon', pointsM: pts });
        }
      }
    }
  });

  if (bores.length === 0 && shapes.length === 0) {
    throw new Error('No Point, LineString, or Polygon geometries found in GeoJSON.');
  }

  return {
    filename,
    bores,
    shapes,
    totalFeatures: bores.length + shapes.length,
  };
}

export function buildSampleSiteGeoJson(site: BenchmarkSite): string {
  const toPt = (dx: number, dy: number) => metersToWgs84(site.lat, site.lon, dx, dy);
  const fc: GeoJsonFeatureCollection = {
    type: 'FeatureCollection',
    name: `${site.code}_field_survey`,
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: toPt(-55, 28) },
        properties: { wellId: 'GIS-01', label: 'Upgradient Sentinel', aquiferUnit: 'GIS Survey', depthM: 11 },
      },
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: toPt(45, -18) },
        properties: { wellId: 'GIS-02', label: 'Mid-Plume Infill', aquiferUnit: 'GIS Survey', depthM: 15 },
      },
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: toPt(125, -35) },
        properties: { wellId: 'GIS-03', label: 'Boundary Compliance Bore', aquiferUnit: 'GIS Survey', depthM: 18 },
      },
      {
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              toPt(-110, 65),
              toPt(135, 65),
              toPt(135, -75),
              toPt(-110, -75),
              toPt(-110, 65),
            ],
          ],
        },
        properties: { label: 'Statutory Site Parcel Boundary', featureKind: 'site_parcel' },
      },
    ],
  };
  return JSON.stringify(fc, null, 2);
}

/**
 * Generates an Excel-compatible SpreadsheetML (.xls) multi-sheet workbook string
 * for DRO-CVaR soil routing schedules and regulatory variance shadow prices.
 */
export function buildMultiSheetExcelXml(
  sheets: { name: string; rows: (string | number)[][] }[]
): string {
  const esc = (s: string | number) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const wsXml = sheets
    .map((sh) => {
      const rowsXml = sh.rows
        .map(
          (row) =>
            `<Row>${row
              .map((cell) =>
                typeof cell === 'number' && Number.isFinite(cell)
                  ? `<Cell><Data ss:Type="Number">${cell}</Data></Cell>`
                  : `<Cell><Data ss:Type="String">${esc(cell)}</Data></Cell>`
              )
              .join('')}</Row>`
        )
        .join('');
      return `<Worksheet ss:Name="${esc(sh.name.slice(0, 31))}"><Table>${rowsXml}</Table></Worksheet>`;
    })
    .join('');
  return `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${wsXml}</Workbook>`;
}

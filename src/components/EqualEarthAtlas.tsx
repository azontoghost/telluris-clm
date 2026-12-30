import React, { useMemo, useState } from 'react';
import {
  geoEqualEarth,
  geoGraticule10,
  geoNaturalEarth1,
  geoPath,
  type GeoPermissibleObjects,
} from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import worldAtlasRaw from 'world-atlas/countries-110m.json';
import {
  BENCHMARK_SITES,
  JURISDICTIONS,
  type BenchmarkSite,
  type BenchmarkSiteId,
  type ContinentName,
  type JurisdictionId,
  type RegulatoryRuleGraph,
} from '../data/benchmarks';
import { solveCvarReuse } from '../models/cvarReuse';
import { runDigitalTwin } from '../models/digitalTwin';
import { runEconometricsModel } from '../models/econometrics';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { ArrowRight, Download, Globe2, Layers, MapPin, ShieldCheck } from 'lucide-react';

interface EqualEarthAtlasProps {
  activeSite: BenchmarkSite;
  activeJurisdiction: RegulatoryRuleGraph;
  allSites?: BenchmarkSite[];
  allJurisdictions?: RegulatoryRuleGraph[];
  onSelectJurisdiction: (jId: JurisdictionId) => void;
  onSelectSiteAndModule: (
    sId: BenchmarkSiteId,
    mod: 'econometrics' | 'spde' | 'cvar' | 'csm' | 'twin'
  ) => void;
  receipt?: string;
}

type ProjectionMode = 'naturalEarth1' | 'equalEarth';
type PortfolioEvalMode = 'active_rule' | 'native_rule';

interface CountryProperties {
  name?: string;
}

type CountryFeature = Feature<Geometry, CountryProperties> & {
  id?: string | number;
};

/** ISO-3166-1 numeric codes for the 27 European Union member states */
const EU_27_ISO_CODES = new Set<string>([
  '040', // Austria
  '056', // Belgium
  '100', // Bulgaria
  '191', // Croatia
  '196', // Cyprus
  '203', // Czechia
  '208', // Denmark
  '233', // Estonia
  '246', // Finland
  '250', // France
  '276', // Germany
  '300', // Greece
  '348', // Hungary
  '372', // Ireland
  '380', // Italy
  '428', // Latvia
  '440', // Lithuania
  '442', // Luxembourg
  '470', // Malta
  '528', // Netherlands
  '616', // Poland
  '620', // Portugal
  '642', // Romania
  '703', // Slovakia
  '705', // Slovenia
  '724', // Spain
  '752', // Sweden
]);

const JURISDICTION_META: Record<
  JurisdictionId,
  {
    color: string;
    softFill: string;
    shortTag: string;
    anchorLon: number;
    anchorLat: number;
    labelDx: number;
    labelDy: number;
  }
> = {
  tasmania: {
    color: '#a63a3a',
    softFill: '#e8c4c4',
    shortTag: 'TAS EMPCA',
    anchorLon: 146.8,
    anchorLat: -42.1,
    labelDx: 10,
    labelDy: 14,
  },
  nsw_epa: {
    color: '#b07d2b',
    softFill: '#eadcc0',
    shortTag: 'NSW EPA',
    anchorLon: 147.0,
    anchorLat: -32.2,
    labelDx: 12,
    labelDy: -6,
  },
  us_epa: {
    color: '#1d4e89',
    softFill: '#c7d9ec',
    shortTag: 'US EPA CERCLA',
    anchorLon: -98.5,
    anchorLat: 39.5,
    labelDx: 0,
    labelDy: -16,
  },
  eu_wfd: {
    color: '#0f766e',
    softFill: '#c3e2de',
    shortTag: 'EU WFD / SML',
    anchorLon: 12.0,
    anchorLat: 49.5,
    labelDx: 16,
    labelDy: -18,
  },
  uk_ea: {
    color: '#c86d2d',
    softFill: '#efd6c2',
    shortTag: 'UK Part 2A',
    anchorLon: -2.2,
    anchorLat: 54.0,
    labelDx: -36,
    labelDy: -14,
  },
  jp_scc: {
    color: '#4338ca',
    softFill: '#d4d1f4',
    shortTag: 'Japan SCCA',
    anchorLon: 138.5,
    anchorLat: 36.2,
    labelDx: 14,
    labelDy: -10,
  },
  za_nemwa: {
    color: '#6b7f36',
    softFill: '#dce4c8',
    shortTag: 'SA NEM:WA',
    anchorLon: 24.5,
    anchorLat: -29.0,
    labelDx: 14,
    labelDy: 12,
  },
};

function mapIsoToJurisdiction(
  isoId: string | undefined,
  activeJurId: JurisdictionId
): JurisdictionId | null {
  if (!isoId) return null;
  if (isoId === '840') return 'us_epa';
  if (isoId === '826') return 'uk_ea';
  if (isoId === '392') return 'jp_scc';
  if (isoId === '710') return 'za_nemwa';
  if (isoId === '036') return activeJurId === 'tasmania' ? 'tasmania' : 'nsw_epa';
  if (EU_27_ISO_CODES.has(isoId)) return 'eu_wfd';
  return null;
}

const CONTINENTS: Array<'All' | ContinentName> = [
  'All',
  'Oceania',
  'North America',
  'Europe',
  'Asia',
  'Africa',
  'South America',
];

const SITE_LIST = Object.values(BENCHMARK_SITES);
const JUR_LIST = Object.values(JURISDICTIONS);

/** Pre-extract Natural Earth 110m countries once (Antarctica omitted) */
const WORLD_TOPOLOGY = worldAtlasRaw as unknown as Topology<{
  countries: GeometryCollection<CountryProperties>;
}>;

const NATURAL_EARTH_COUNTRIES: FeatureCollection<Geometry, CountryProperties> = (() => {
  const fc = feature(WORLD_TOPOLOGY, WORLD_TOPOLOGY.objects.countries) as FeatureCollection<
    Geometry,
    CountryProperties
  >;
  return {
    type: 'FeatureCollection',
    features: fc.features.filter((f) => String(f.id ?? '') !== '010'),
  };
})();

const SPHERE_GEO: GeoPermissibleObjects = { type: 'Sphere' };
const GRATICULE_GEO = geoGraticule10();

const MAP_W = 960;
const MAP_H = 468;

const _atlasRowCache = new Map<
  string,
  {
    optCost: number;
    cvar95: number;
    savingsPct: number;
    reuseSharePct: number;
    medianArrivalYr: number | null;
    postAtt: number;
  }
>();

export const EqualEarthAtlas: React.FC<EqualEarthAtlasProps> = React.memo(({
  activeSite,
  activeJurisdiction,
  allSites,
  allJurisdictions,
  onSelectJurisdiction,
  onSelectSiteAndModule,
  receipt,
}) => {
  const effectiveSiteList = useMemo(
    () => (allSites && allSites.length > 0 ? allSites : SITE_LIST),
    [allSites]
  );
  const jurLookup = useMemo(() => {
    const map: Record<string, RegulatoryRuleGraph> = { ...JURISDICTIONS };
    if (allJurisdictions) {
      for (const j of allJurisdictions) map[j.id] = j;
    }
    return map;
  }, [allJurisdictions]);
  const [projectionMode, setProjectionMode] = useState<ProjectionMode>('naturalEarth1');
  const [showPenaltyBubbles, setShowPenaltyBubbles] = useState<boolean>(true);
  const [evalMode, setEvalMode] = useState<PortfolioEvalMode>('native_rule');
  const [continentFilter, setContinentFilter] = useState<'All' | ContinentName>('All');
  const [hoveredCountry, setHoveredCountry] = useState<{
    name: string;
    jurId: JurisdictionId | null;
  } | null>(null);
  const [hoveredSiteId, setHoveredSiteId] = useState<BenchmarkSiteId | null>(null);

  // Build authentic d3-geo Natural Earth I (default) or Equal Earth projection
  const { projection, pathGen, spherePath, graticulePath, countryPaths } = useMemo(() => {
    const baseProj =
      projectionMode === 'naturalEarth1' ? geoNaturalEarth1() : geoEqualEarth();
    // Fit to the 6 inhabited continents (Antarctica already excluded) inside editorial frame
    baseProj.fitExtent(
      [
        [22, 18],
        [MAP_W - 22, MAP_H - 18],
      ],
      NATURAL_EARTH_COUNTRIES
    );
    const pg = geoPath(baseProj);
    const sPath = pg(SPHERE_GEO) ?? '';
    const gPath = pg(GRATICULE_GEO) ?? '';
    const cPaths = (NATURAL_EARTH_COUNTRIES.features as CountryFeature[]).map((feat) => {
      const isoId = feat.id !== undefined ? String(feat.id).padStart(3, '0') : '';
      return {
        isoId,
        name: feat.properties?.name ?? 'Territory',
        d: pg(feat) ?? '',
      };
    });
    return {
      projection: baseProj,
      pathGen: pg,
      spherePath: sPath,
      graticulePath: gPath,
      countryPaths: cPaths,
    };
  }, [projectionMode]);

  void pathGen;

  // Cache heavy site+rule solver evaluations so projection toggles and repeat visits are 0ms instant
  const portfolioBaseRows = useMemo(() => {
    return effectiveSiteList.map((s) => {
      const ruleGraph =
        evalMode === 'native_rule'
          ? jurLookup[s.defaultJurisdiction] ?? activeJurisdiction
          : activeJurisdiction;
      const cacheKey = `${s.id}::${ruleGraph.id}::${s.groundTruth.stockpileVolumeM3}`;
      let cached = _atlasRowCache.get(cacheKey);
      if (!cached) {
        const cvar = solveCvarReuse(s, ruleGraph, {
          riskAversionGamma: 1.0,
          alpha: 0.95,
          lorMultiplier: 1.0,
          reuseBlendCap: 5.0,
          encapBlendCap: 15.0,
          enforceBlendingCaps: !ruleGraph.blendingPermitted,
          allowL3Reuse: false,
          volumeScale: s.groundTruth.stockpileVolumeM3 / 300,
          wassersteinRadius: 0.15,
        });
        const twin = runDigitalTwin(s, ruleGraph, {
          rainfallDeltaPct: 0.0,
          pumpingRateM3Day: 60,
          remediationCutoffYr: 15,
          controlDecayHazard: 0.02,
        });
        const econ = runEconometricsModel(s, ruleGraph, {
          censoringFraction: s.id === 'site_cape_fear_pfas' ? 0.55 : 0.42,
          selectionBiasRho: 0.45,
          instrumentStrengthF: 24,
          showGroundTruth: true,
        });
        const tobitSummary = econ.summaries.find((sm) => sm.id === 'tobit_cf') ?? econ.summaries[0];
        cached = {
          optCost: cvar.currentNode.directCostAud,
          cvar95: cvar.currentNode.cvarAud,
          savingsPct: cvar.savingsPct,
          reuseSharePct:
            (cvar.currentNode.volReuseM3 / Math.max(1, cvar.totalVolumeM3)) * 100,
          medianArrivalYr: twin.medianArrivalYr,
          postAtt: tobitSummary ? tobitSummary.postAtt : s.groundTruth.truePostSmnAtt,
        };
        if (_atlasRowCache.size > 160) _atlasRowCache.clear();
        _atlasRowCache.set(cacheKey, cached);
      }
      return {
        site: s,
        ruleGraph,
        ...cached,
      };
    });
  }, [effectiveSiteList, jurLookup, activeJurisdiction, evalMode]);

  const portfolioRows = useMemo(
    () =>
      portfolioBaseRows.map((row) => ({
        ...row,
        projectedXY: projection([row.site.lon, row.site.lat]) as [number, number] | null,
      })),
    [portfolioBaseRows, projection]
  );

  const filteredRows = useMemo(
    () =>
      continentFilter === 'All'
        ? portfolioRows
        : portfolioRows.filter((r) => r.site.continent === continentFilter),
    [portfolioRows, continentFilter]
  );

  const portfolioSummary = useMemo(() => {
    const totalVol = filteredRows.reduce((acc, r) => acc + r.site.groundTruth.stockpileVolumeM3, 0);
    const totalOptCost = filteredRows.reduce((acc, r) => acc + r.optCost, 0);
    const totalCvar = filteredRows.reduce((acc, r) => acc + r.cvar95, 0);
    const avgSavings =
      filteredRows.reduce((acc, r) => acc + r.savingsPct, 0) / Math.max(1, filteredRows.length);
    const avgAtt =
      filteredRows.reduce((acc, r) => acc + r.postAtt, 0) / Math.max(1, filteredRows.length);
    return { totalVol, totalOptCost, totalCvar, avgSavings, avgAtt };
  }, [filteredRows]);

  const hoveredRow = useMemo(
    () => (hoveredSiteId ? portfolioRows.find((r) => r.site.id === hoveredSiteId) ?? null : null),
    [hoveredSiteId, portfolioRows]
  );

  const handleExportGlobalCsv = () => {
    const headers = [
      'code',
      'site_id',
      'site_name',
      'country',
      'continent',
      'lon',
      'lat',
      'analyte',
      'rule_graph',
      'currency',
      'stockpile_m3',
      'direct_cost',
      'cvar_95',
      'savings_vs_landfill_pct',
      'reuse_share_pct',
      'tobit_cf_post_att',
      'median_arrival_yr',
    ];
    const lines = [
      headers.join(','),
      ...portfolioRows.map((r) =>
        [
          r.site.code,
          r.site.id,
          `"${r.site.name}"`,
          `"${r.site.country}"`,
          `"${r.site.continent}"`,
          r.site.lon.toFixed(2),
          r.site.lat.toFixed(2),
          `"${r.site.analyte}"`,
          r.ruleGraph.id,
          r.ruleGraph.currency,
          r.site.groundTruth.stockpileVolumeM3,
          r.optCost.toFixed(2),
          r.cvar95.toFixed(2),
          r.savingsPct.toFixed(2),
          r.reuseSharePct.toFixed(2),
          r.postAtt.toFixed(4),
          r.medianArrivalYr ? r.medianArrivalYr.toFixed(1) : '>50',
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `telluris_global_benchmarks_${evalMode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#f8f5ef] dark:bg-[#161616] border border-[#cfc8bc] dark:border-[#262626] rounded p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#9a7332] dark:text-[#d4a853]">
            <Globe2 className="w-3.5 h-3.5 shrink-0" />
            <span>Global Contaminated Land Benchmark Atlas · Natural Earth 110m Vector Data</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Projection Switcher */}
            <div
              role="group"
              aria-label="Map Projection"
              className="inline-flex items-center p-0.5 bg-[#e8e3dc] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded"
            >
              <button
                type="button"
                onClick={() => setProjectionMode('naturalEarth1')}
                className={`px-2.5 py-1 text-xs font-mono rounded-xs transition-colors ${
                  projectionMode === 'naturalEarth1'
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f]'
                    : 'text-[#524d46] dark:text-[#a8a29e] hover:text-[#18181b] dark:hover:text-white'
                }`}
              >
                Natural Earth I
              </button>
              <button
                type="button"
                onClick={() => setProjectionMode('equalEarth')}
                className={`px-2.5 py-1 text-xs font-mono rounded-xs transition-colors ${
                  projectionMode === 'equalEarth'
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f]'
                    : 'text-[#524d46] dark:text-[#a8a29e] hover:text-[#18181b] dark:hover:text-white'
                }`}
              >
                Equal Earth
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPenaltyBubbles((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono border rounded transition-colors ${
                showPenaltyBubbles
                  ? 'bg-[#18181b] dark:bg-[#262626] text-white border-[#18181b] dark:border-[#404040]'
                  : 'bg-[#f8f5ef] dark:bg-[#111111] text-[#524d46] dark:text-[#a8a29e] border-[#cfc8bc] dark:border-[#2e2e2e]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Penalty Φ Halos
            </button>

            <button
              type="button"
              onClick={handleExportGlobalCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono font-medium bg-[#f8f5ef] dark:bg-[#111111] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c] rounded transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#9a7332]" />
              Export Global CSV
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <h2 className="w-full text-lg sm:text-xl font-serif font-semibold text-[#18181b] dark:text-[#f3f1ec]">
            9 Global Benchmark Sites Across 6 Continents &amp; 7 Regulatory Rule Graphs
          </h2>
          <p className="text-sm text-[#524d46] dark:text-[#a8a29e] max-w-4xl">
            Click any highlighted jurisdiction on the Natural Earth vector map to hot-swap statutory
            thresholds and anti-dilution constraints, or click any plotted global site pin
            (<span className="font-mono">BM-01</span>–<span className="font-mono">BM-09</span>) to
            launch Models A–E on that region’s hydrogeological dataset.
          </p>
        </div>
      </div>

      {/* Natural Earth Monograph Map */}
      <EditorialFigure
        kicker="GLOBAL REGULATORY RULE GRAPH · NATURAL EARTH 110M VECTOR CARTOGRAPHY"
        title="Cross-Jurisdictional Contaminated Land Benchmarks & Statutory Stringency"
        subtitle={`Projection: ${
          projectionMode === 'naturalEarth1'
            ? 'Patterson Natural Earth I (d3.geoNaturalEarth1)'
            : 'Šavrič Equal Earth (EPSG:8857)'
        } · 176 Natural Earth sovereign polygons (Antarctica omitted) · Active regime: ${
          activeJurisdiction.name
        }`}
        sourceNote="Geometry: Natural Earth 1:110m Cultural Vectors (world-atlas / topojson-client) · 9 real-world contaminated-land archetypes across 6 continents"
        methodNote="Click shaded country for rule graph · Click numbered site pin to test Models A–E"
        exportFilename={`telluris_natural_earth_atlas_${projectionMode}`}
        receipt={receipt}
      >
        <div className="relative">
          <svg
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            className="w-full h-auto block select-none"
            role="img"
            aria-label="Natural Earth vector map of global contaminated land regulatory frameworks and 9 benchmark sites"
          >
            <defs>
              <clipPath id="ne-sphere-clip">
                <path d={spherePath} />
              </clipPath>
            </defs>

            {/* Glacial Pearl-Blue Ocean Sphere */}
            <path
              d={spherePath}
              fill="#eef4f8"
              stroke="#b8c9d6"
              strokeWidth={1.1}
            />

            {/* Clipped Graticule + 176 Natural Earth Country Polygons */}
            <g clipPath="url(#ne-sphere-clip)">
              <path
                d={graticulePath}
                fill="none"
                stroke="#d4e0e9"
                strokeWidth={0.55}
              />

              {countryPaths.map((c) => {
                const jurId = mapIsoToJurisdiction(c.isoId, activeJurisdiction.id);
                const isActiveJur = jurId === activeJurisdiction.id;
                const isBrazilBenchmark = c.isoId === '076';
                const meta = jurId ? JURISDICTION_META[jurId] : null;
                const isHovered = hoveredCountry?.name === c.name;

                let fill = '#ebe7de';
                if (meta) {
                  fill = isActiveJur ? meta.color : meta.softFill;
                } else if (isBrazilBenchmark) {
                  fill = '#dfd7c8';
                }
                if (isHovered && !isActiveJur) {
                  fill = meta ? meta.color : '#ded7c9';
                }

                return (
                  <path
                    key={c.isoId + c.name}
                    d={c.d}
                    fill={fill}
                    fillOpacity={isActiveJur ? 0.92 : meta ? 0.88 : 0.95}
                    stroke={isActiveJur ? '#0f172a' : '#ffffff'}
                    strokeWidth={isActiveJur ? 0.95 : 0.55}
                    className={jurId ? 'cursor-pointer transition-colors duration-150' : ''}
                    onMouseEnter={() => setHoveredCountry({ name: c.name, jurId })}
                    onMouseLeave={() => setHoveredCountry(null)}
                    onClick={() => {
                      if (jurId) onSelectJurisdiction(jurId);
                    }}
                  />
                );
              })}

              {/* Subtle Regulatory Penalty Φ Halos on the 7 Jurisdictions */}
              {showPenaltyBubbles &&
                JUR_LIST.map((jur) => {
                  const meta = JURISDICTION_META[jur.id];
                  const pt = projection([meta.anchorLon, meta.anchorLat]);
                  if (!pt) return null;
                  const [cx, cy] = pt;
                  const isActive = jur.id === activeJurisdiction.id;
                  const radius = 9 + Math.sqrt(jur.statutoryPenaltyK) * 0.55;
                  return (
                    <g
                      key={jur.id}
                      onClick={() => onSelectJurisdiction(jur.id)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={cx}
                        cy={cy}
                        r={radius}
                        fill={meta.color}
                        fillOpacity={isActive ? 0.22 : 0.12}
                        stroke={meta.color}
                        strokeWidth={isActive ? 1.5 : 0.9}
                        strokeDasharray={isActive ? undefined : '2.5,2.5'}
                      />
                    </g>
                  );
                })}

              {/* All 9 Global Benchmark Site Pins */}
              {portfolioRows.map((row) => {
                if (!row.projectedXY) return null;
                const [px, py] = row.projectedXY;
                const isSelectedSite = row.site.id === activeSite.id;
                const isHoveredSite = row.site.id === hoveredSiteId;
                const pinMeta = JURISDICTION_META[row.site.defaultJurisdiction];
                // Offset label carefully for closely spaced Benelux/UK sites (BM-03, BM-05, BM-06)
                const labelOffset: Record<BenchmarkSiteId, [number, number, 'start' | 'end']> = {
                  site_afff_pfas: [10, 12, 'start'],
                  site_smelter_pb: [-10, -8, 'end'],
                  site_tank_btex: [10, -10, 'start'],
                  site_cape_fear_pfas: [10, 4, 'start'],
                  site_antwerp_pfas: [11, 11, 'start'],
                  site_thames_pah: [-10, -6, 'end'],
                  site_tokyo_tce: [10, 4, 'start'],
                  site_witwatersrand_amd: [10, 4, 'start'],
                  site_cubatao_pah: [10, 4, 'start'],
                };
                const [dx, dy, anchor] = labelOffset[row.site.id];

                return (
                  <g
                    key={row.site.id}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredSiteId(row.site.id)}
                    onMouseLeave={() => setHoveredSiteId(null)}
                    onClick={() => {
                      onSelectJurisdiction(row.site.defaultJurisdiction);
                      onSelectSiteAndModule(row.site.id, 'cvar');
                    }}
                  >
                    {/* Outer pulse ring for currently active site */}
                    {(isSelectedSite || isHoveredSite) && (
                      <circle
                        cx={px}
                        cy={py}
                        r={isSelectedSite ? 11.5 : 9.5}
                        fill="none"
                        stroke={isSelectedSite ? '#b91c1c' : pinMeta.color}
                        strokeWidth={1.6}
                        strokeOpacity={0.85}
                      />
                    )}

                    {/* Precision circular site pin */}
                    <circle
                      cx={px}
                      cy={py}
                      r={isSelectedSite ? 5.8 : 4.8}
                      fill={isSelectedSite ? '#b91c1c' : '#0f172a'}
                      stroke="#ffffff"
                      strokeWidth={1.6}
                    />
                    <circle cx={px} cy={py} r={1.8} fill="#ffffff" />

                    {/* Crisp leader line + pill tag */}
                    <text
                      x={px + dx}
                      y={py + dy}
                      textAnchor={anchor}
                      fontSize={9.5}
                      fontWeight={isSelectedSite || isHoveredSite ? 700 : 600}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      fill="#0f172a"
                      stroke="#ffffff"
                      strokeWidth={2.8}
                      paintOrder="stroke"
                    >
                      {row.site.code}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Crisp Editorial Legend Strip inside white canvas */}
            <g transform="translate(22, 434)">
              <rect
                x={0}
                y={-8}
                width={916}
                height={26}
                rx={3}
                fill="#f9f8f4"
                stroke="#d6d3cb"
                strokeWidth={0.8}
              />
              {JUR_LIST.map((jur, idx) => {
                const meta = JURISDICTION_META[jur.id];
                const isAct = jur.id === activeJurisdiction.id;
                const xPos = 12 + idx * 128;
                return (
                  <g
                    key={jur.id}
                    transform={`translate(${xPos}, 5)`}
                    className="cursor-pointer"
                    onClick={() => onSelectJurisdiction(jur.id)}
                  >
                    <rect
                      x={0}
                      y={-5}
                      width={10}
                      height={10}
                      rx={2}
                      fill={meta.color}
                      stroke={isAct ? '#0f172a' : 'none'}
                      strokeWidth={1.2}
                    />
                    <text
                      x={15}
                      y={3.5}
                      fontSize={9}
                      fontWeight={isAct ? 700 : 500}
                      fontFamily="Segoe UI, system-ui, sans-serif"
                      fill={isAct ? '#0f172a' : '#475569'}
                    >
                      {meta.shortTag}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Docked Editorial Hover Inspector Strip */}
          <div className="mt-3 px-3.5 py-2.5 bg-[#f9f8f4] border border-[#d6d3cb] rounded flex flex-wrap items-center justify-between gap-3 text-xs text-[#334155]">
            {hoveredRow ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#b91c1c]" />
                  <span className="font-mono font-bold text-[#0f172a]">
                    {hoveredRow.site.code} · {hoveredRow.site.name}
                  </span>
                  <span className="text-[#64748b]">
                    ({hoveredRow.site.country}, {hoveredRow.site.continent} ·{' '}
                    {hoveredRow.site.lat.toFixed(2)}°N, {hoveredRow.site.lon.toFixed(2)}°E)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
                  <span>
                    Analyte: <strong className="text-[#0f172a]">{hoveredRow.site.analyte}</strong>
                  </span>
                  <span>
                    Stockpile:{' '}
                    <strong className="text-[#0f172a]">
                      {hoveredRow.site.groundTruth.stockpileVolumeM3.toLocaleString()} m³
                    </strong>
                  </span>
                  <span>
                    Opt. Cost:{' '}
                    <strong className="text-[#1d4e89]">
                      ${(hoveredRow.optCost / 1000).toFixed(1)}k
                    </strong>
                  </span>
                  <span>
                    95% CVaR:{' '}
                    <strong className="text-[#a63a3a]">
                      ${(hoveredRow.cvar95 / 1000).toFixed(1)}k
                    </strong>
                  </span>
                  <span className="text-[#0f766e] font-semibold">Click pin to run →</span>
                </div>
              </>
            ) : hoveredCountry ? (
              <>
                <div className="flex items-center gap-2">
                  <Globe2 className="w-3.5 h-3.5 text-[#1d4e89]" />
                  <span className="font-semibold text-[#0f172a]">{hoveredCountry.name}</span>
                  <span className="text-[#64748b]">
                    {hoveredCountry.jurId
                      ? `Mapped to ${JURISDICTIONS[hoveredCountry.jurId].name} (${
                          JURISDICTIONS[hoveredCountry.jurId].frameworkCode
                        })`
                      : 'Natural Earth reference territory (click any shaded jurisdiction or BM-01–BM-09 pin)'}
                  </span>
                </div>
                {hoveredCountry.jurId && (
                  <span className="font-mono text-[11px] text-[#1d4e89] font-semibold">
                    Click to activate rule graph · Penalty Φ = $
                    {JURISDICTIONS[hoveredCountry.jurId].statutoryPenaltyK}k
                  </span>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e]" />
                  <span>
                    Active Site:{' '}
                    <strong className="text-[#0f172a]">
                      {activeSite.code} {activeSite.name} ({activeSite.country})
                    </strong>
                  </span>
                  <span className="text-[#64748b]">·</span>
                  <span>
                    Active Rule Graph:{' '}
                    <strong className="text-[#0f172a]">{activeJurisdiction.shortName}</strong> (GW ×
                    {activeJurisdiction.gwThresholdMultiplier.toFixed(2)},{' '}
                    {activeJurisdiction.blendingPermitted ? 'Blending Permitted' : 'Anti-Dilution'}
                    )
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#64748b]">
                  Hover any of 176 countries or 9 benchmark pins to inspect
                </span>
              </>
            )}
          </div>
        </div>
      </EditorialFigure>

      {/* 7 Global Regulatory Rule Graph Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {JUR_LIST.map((jur) => {
          const meta = JURISDICTION_META[jur.id];
          const isActive = jur.id === activeJurisdiction.id;
          return (
            <button
              key={jur.id}
              type="button"
              onClick={() => onSelectJurisdiction(jur.id)}
              className={`text-left p-3.5 rounded border transition-all ${
                isActive
                  ? 'bg-[#f8f5ef] dark:bg-[#1b1b1b] border-[#b91c1c] ring-1 ring-[#b91c1c]/30'
                  : 'bg-[#f4f1ea] dark:bg-[#141414] border-[#cfc8bc] dark:border-[#262626] hover:border-[#9a7332]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: meta.color }}
                />
                <span className="font-mono text-[10px] text-[#645f57] dark:text-[#9c968d]">
                  {jur.currency} · {jur.reviewHorizonYears}yr
                </span>
              </div>
              <div className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec] leading-snug">
                {jur.shortName}
              </div>
              <div className="font-mono text-[10px] text-[#645f57] dark:text-[#9c968d] mt-1">
                GW ×{jur.gwThresholdMultiplier.toFixed(2)} · Φ=${jur.statutoryPenaltyK}k
              </div>
              <div
                className={`mt-2 text-[10px] font-mono font-medium ${
                  jur.blendingPermitted
                    ? 'text-[#0f766e] dark:text-[#34d399]'
                    : 'text-[#a63a3a] dark:text-[#f87171]'
                }`}
              >
                {jur.blendingPermitted ? 'Blending Permitted' : 'Anti-Dilution Strict'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Multi-Site Global Portfolio Rollup */}
      <div className="bg-[#f8f5ef] dark:bg-[#161616] border border-[#cfc8bc] dark:border-[#262626] rounded p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono uppercase tracking-wider text-[#9a7332] dark:text-[#d4a853]">
              Global Contaminated-Land Test Suite ({filteredRows.length} of {portfolioRows.length}{' '}
              Sites)
            </div>
            <h3 className="text-base font-serif font-semibold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
              Cross-Continental Portfolio Rollup · Models A, C &amp; E Live Evaluation
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Native vs Harmonized Rule Graph Toggle */}
            <div
              role="group"
              aria-label="Evaluation Regime Mode"
              className="inline-flex items-center p-0.5 bg-[#e8e3dc] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded"
            >
              <button
                type="button"
                onClick={() => setEvalMode('native_rule')}
                className={`px-2.5 py-1 text-xs font-mono rounded-xs transition-colors ${
                  evalMode === 'native_rule'
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f]'
                    : 'text-[#524d46] dark:text-[#a8a29e]'
                }`}
              >
                Native Statutes
              </button>
              <button
                type="button"
                onClick={() => setEvalMode('active_rule')}
                className={`px-2.5 py-1 text-xs font-mono rounded-xs transition-colors ${
                  evalMode === 'active_rule'
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f]'
                    : 'text-[#524d46] dark:text-[#a8a29e]'
                }`}
              >
                Harmonized ({activeJurisdiction.shortName})
              </button>
            </div>
          </div>
        </div>

        {/* Continent Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          {CONTINENTS.map((cont) => {
            const count =
              cont === 'All'
                ? portfolioRows.length
                : portfolioRows.filter((r) => r.site.continent === cont).length;
            const active = continentFilter === cont;
            return (
              <button
                key={cont}
                type="button"
                onClick={() => setContinentFilter(cont)}
                className={`px-2.5 py-1 text-xs font-mono rounded border transition-colors ${
                  active
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] border-[#18181b] dark:border-[#f3f1ec]'
                    : 'bg-[#f4f1ea] dark:bg-[#121212] text-[#524d46] dark:text-[#a8a29e] border-[#cfc8bc] dark:border-[#2a2a2a] hover:border-[#b91c1c]'
                }`}
              >
                {cont} ({count})
              </button>
            );
          })}
        </div>

        {/* Portfolio KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="p-3 bg-[#f4f1ea] dark:bg-[#121212] border border-[#d6d0c4] dark:border-[#262626] rounded">
            <div className="text-[11px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
              Portfolio Stockpile
            </div>
            <div className="text-lg font-mono font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
              {portfolioSummary.totalVol.toLocaleString()} m³
            </div>
          </div>
          <div className="p-3 bg-[#f4f1ea] dark:bg-[#121212] border border-[#d6d0c4] dark:border-[#262626] rounded">
            <div className="text-[11px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
              Total Optimal Cost
            </div>
            <div className="text-lg font-mono font-bold text-[#1d4e89] dark:text-[#60a5fa] mt-0.5">
              ${(portfolioSummary.totalOptCost / 1000).toFixed(1)}k
            </div>
          </div>
          <div className="p-3 bg-[#f4f1ea] dark:bg-[#121212] border border-[#d6d0c4] dark:border-[#262626] rounded">
            <div className="text-[11px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
              Aggregate 95% CVaR
            </div>
            <div className="text-lg font-mono font-bold text-[#a63a3a] dark:text-[#f87171] mt-0.5">
              ${(portfolioSummary.totalCvar / 1000).toFixed(1)}k
            </div>
          </div>
          <div className="p-3 bg-[#f4f1ea] dark:bg-[#121212] border border-[#d6d0c4] dark:border-[#262626] rounded">
            <div className="text-[11px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
              Mean Savings vs Landfill
            </div>
            <div className="text-lg font-mono font-bold text-[#0f766e] dark:text-[#34d399] mt-0.5">
              {portfolioSummary.avgSavings.toFixed(1)}%
            </div>
          </div>
          <div className="p-3 bg-[#f4f1ea] dark:bg-[#121212] border border-[#d6d0c4] dark:border-[#262626] rounded">
            <div className="text-[11px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
              Mean Tobit-CF ATT
            </div>
            <div className="text-lg font-mono font-bold text-[#9a7332] dark:text-[#d4a853] mt-0.5">
              {portfolioSummary.avgAtt.toFixed(2)} log
            </div>
          </div>
        </div>

        {/* Full Global Benchmark Data Table */}
        <div className="overflow-x-auto border border-[#d6d0c4] dark:border-[#262626] rounded">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#eeeae2] dark:bg-[#111111] border-b border-[#d6d0c4] dark:border-[#262626] font-mono text-[11px] uppercase text-[#524d46] dark:text-[#a8a29e]">
                <th className="py-2.5 px-3">Site / Country</th>
                <th className="py-2.5 px-3">Analyte</th>
                <th className="py-2.5 px-3">Statute</th>
                <th className="py-2.5 px-3 text-right">Volume</th>
                <th className="py-2.5 px-3 text-right">Opt. Cost</th>
                <th className="py-2.5 px-3 text-right">95% CVaR</th>
                <th className="py-2.5 px-3 text-right">Savings</th>
                <th className="py-2.5 px-3 text-right">Post-ATT</th>
                <th className="py-2.5 px-3 text-right">Arrival T₅₀</th>
                <th className="py-2.5 px-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2dcd2] dark:divide-[#242424]">
              {filteredRows.map((row) => {
                const isSelected = row.site.id === activeSite.id;
                const jurMeta = JURISDICTION_META[row.ruleGraph.id];
                return (
                  <tr
                    key={row.site.id}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-[#f0eae0] dark:bg-[#1e1a1a]'
                        : 'bg-[#f8f5ef] dark:bg-[#161616] hover:bg-[#f2ede4] dark:hover:bg-[#1b1b1b]'
                    }`}
                  >
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#b91c1c] dark:text-[#f87171]">
                          {row.site.code}
                        </span>
                        <div>
                          <div className="font-medium text-[#18181b] dark:text-[#f3f1ec]">
                            {row.site.name}
                          </div>
                          <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                            {row.site.country} · {row.site.continent}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#334155] dark:text-[#d4d4d8]">
                      {row.site.analyte}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#18181b] dark:text-[#e5e5e5]">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: jurMeta.color }}
                        />
                        {row.ruleGraph.shortName}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {row.site.groundTruth.stockpileVolumeM3.toLocaleString()} m³
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#1d4e89] dark:text-[#60a5fa]">
                      ${(row.optCost / 1000).toFixed(1)}k
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#a63a3a] dark:text-[#f87171]">
                      ${(row.cvar95 / 1000).toFixed(1)}k
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#0f766e] dark:text-[#34d399]">
                      {row.savingsPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {row.postAtt.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {row.medianArrivalYr ? `${row.medianArrivalYr.toFixed(1)} yr` : '>50 yr'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (evalMode === 'native_rule') {
                              onSelectJurisdiction(row.site.defaultJurisdiction);
                            }
                            onSelectSiteAndModule(row.site.id, 'cvar');
                          }}
                          className="px-2 py-1 text-[11px] font-mono bg-[#18181b] dark:bg-[#262626] text-white rounded hover:bg-[#b91c1c] transition-colors"
                          title="Open this global site in Model C (Tobit DRO-CVaR)"
                        >
                          CVaR
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (evalMode === 'native_rule') {
                              onSelectJurisdiction(row.site.defaultJurisdiction);
                            }
                            onSelectSiteAndModule(row.site.id, 'spde');
                          }}
                          className="px-2 py-1 text-[11px] font-mono bg-[#e8e3dc] dark:bg-[#1f1f1f] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c] transition-colors"
                          title="Open this global site in Model B (Spatial SPDE Plume)"
                        >
                          SPDE
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (evalMode === 'native_rule') {
                              onSelectJurisdiction(row.site.defaultJurisdiction);
                            }
                            onSelectSiteAndModule(row.site.id, 'twin');
                          }}
                          className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-mono bg-[#e8e3dc] dark:bg-[#1f1f1f] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c] transition-colors"
                          title="Open this global site in Model E (50-Year Digital Twin)"
                        >
                          Twin
                          <ArrowRight className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Palette footnote */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#645f57] dark:text-[#9c968d]">
          <span>
            Colors follow the Telluris CLM monograph palette ({PUB_COLORS.prussian},{' '}
            {PUB_COLORS.teal}, {PUB_COLORS.gold}, {PUB_COLORS.claret}).
          </span>
          <span className="font-mono">
            world-atlas/countries-110m.json · d3-geo · 9 global sites · 7 statutes
          </span>
        </div>
      </div>
    </div>
  );
});

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Box,
  Crosshair,
  Download,
  Droplets,
  Flame,
  Grid,
  HardHat,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
  Waves,
} from 'lucide-react';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  computeDewateringGeotech,
  computeFlow2DSandbox,
  computeLandfillGasAndSsd,
  computeMassFluxAndSaff,
  getDefaultDewateringParams,
  getDefaultFlow2DParams,
  getDefaultLandfillGasParams,
  getDefaultMassFluxSaffParams,
  type DewateringGeotechParams,
  type Flow2DParams,
  type LandfillGasParams,
  type MassFluxSaffParams,
} from '../models/subsurfaceFlowAndGeo';
import {
  computeBlock3DMetrics,
  computeVoronoiAndTransect,
  exportSvgElementToFile,
  getDefaultBlock3DParams,
  getDefaultVoronoiWells,
  project3D,
  type Block3DParams,
  type TransectLine,
  type VoronoiWellNode,
} from '../models/visual3dTransectAndComposer';
import type { BoqPushPayload } from './SubsurfaceGeochemTabs';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { FormulaInspectorCard } from './FormulaInspectorCard';
import { MathEquation } from './MathEquation';

export type Subsurface3dTab =
  | 'flow_2d'
  | 'block_3d'
  | 'voronoi_transect'
  | 'dewatering'
  | 'landfill_gas'
  | 'mass_flux_saff';

interface SubsurfaceFlow3dModuleProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  initialTab?: Subsurface3dTab;
  focusedMode?: boolean;
  coupledAquiferK?: { kMDay: number; tM2Day: number; sourceLabel: string } | null;
  coupledGradient?: { gradientI: number; bearingDeg: number; compass: string; sourceLabel: string } | null;
  onPushCaptureEfficiency?: (capturePct: number, fluxGDay: number) => void;
  onPushMassDischarge?: (massDischargeGDay: number, fluxAvgConcUgL: number) => void;
  onPushBoqItem?: (item: BoqPushPayload) => void;
  onOpenExecutiveClosure?: (tab: 'liability' | 'gantt' | 'visl' | 'audit_tracker' | 'tradeoff' | 'plate_composer') => void;
}

const PLUME_STOPS = ['#f6f2e8', '#e6d7a7', '#e09a52', '#c2473c', '#7a1632'];
const VORONOI_PALETTE = [
  '#1d4e89',
  '#0f766e',
  '#9f1d35',
  '#b45309',
  '#6b21a8',
  '#2f6690',
  '#3f7d20',
  '#9a3412',
];

function heatColor(norm: number): string {
  const t = Math.max(0, Math.min(1, norm));
  const idx = Math.min(PLUME_STOPS.length - 1, Math.floor(t * PLUME_STOPS.length));
  return PLUME_STOPS[idx];
}

export const SubsurfaceFlow3dModule: React.FC<SubsurfaceFlow3dModuleProps> = ({
  site,
  jurisdiction,
  receipt,
  initialTab = 'flow_2d',
  focusedMode = false,
  coupledAquiferK = null,
  coupledGradient = null,
  onPushCaptureEfficiency,
  onPushMassDischarge,
  onPushBoqItem,
  onOpenExecutiveClosure,
}) => {
  const [tab, setTab] = useState<Subsurface3dTab>(initialTab);
  const block3dSvgRef = useRef<SVGSVGElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number; az: number; el: number } | null>(null);
  const [isOrbiting, setIsOrbiting] = useState(false);

  // Sync external initialTab navigation
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // 1. 2D Flow Sandbox state
  const [flowParams, setFlowParams] = useState<Flow2DParams>(() =>
    getDefaultFlow2DParams(site, jurisdiction, coupledAquiferK?.kMDay, coupledGradient?.gradientI)
  );
  const [wellPlaceMode, setWellPlaceMode] = useState<'none' | 'pump' | 'inject'>('none');

  // 2. 3D Block Explorer state
  const [block3d, setBlock3d] = useState<Block3DParams>(() => getDefaultBlock3DParams());

  // 3. Voronoi & Transect state
  const [voronoiWells, setVoronoiWells] = useState<VoronoiWellNode[]>(() => getDefaultVoronoiWells(site));
  const [transect, setTransect] = useState<TransectLine>({ x1: 65, y1: 35, x2: 265, y2: 165 });
  const [pickEndpoint, setPickEndpoint] = useState<'none' | 'A' | 'Ap'>('none');

  // 4. Dewatering & Geotech state
  const [dewaterParams, setDewaterParams] = useState<DewateringGeotechParams>(() =>
    getDefaultDewateringParams(site, coupledAquiferK?.kMDay)
  );

  // 5. Landfill Gas & SSD state
  const [lfgParams, setLfgParams] = useState<LandfillGasParams>(() => getDefaultLandfillGasParams());

  // 6. Mass Flux Transect & PFAS SAFF/SCWO state
  const [saffParams, setSaffParams] = useState<MassFluxSaffParams>(() =>
    getDefaultMassFluxSaffParams(site, coupledAquiferK?.kMDay, coupledGradient?.gradientI)
  );

  // Reset defaults on site/jurisdiction switch
  useEffect(() => {
    setFlowParams(getDefaultFlow2DParams(site, jurisdiction, coupledAquiferK?.kMDay, coupledGradient?.gradientI));
    setVoronoiWells(getDefaultVoronoiWells(site));
    setDewaterParams(getDefaultDewateringParams(site, coupledAquiferK?.kMDay));
    setSaffParams(getDefaultMassFluxSaffParams(site, coupledAquiferK?.kMDay, coupledGradient?.gradientI));
  }, [site, jurisdiction]);

  // Live sync coupled Aquifer K and Hydraulic Gradient i
  useEffect(() => {
    if (coupledAquiferK) {
      setFlowParams((p) => ({ ...p, kMDay: Number(coupledAquiferK.kMDay.toFixed(2)) }));
      setDewaterParams((p) => ({ ...p, kMDay: Number(coupledAquiferK.kMDay.toFixed(2)) }));
    }
  }, [coupledAquiferK]);

  useEffect(() => {
    if (coupledGradient) {
      setFlowParams((p) => ({ ...p, regionalGradient: Number(coupledGradient.gradientI.toFixed(5)) }));
      setSaffParams((p) => ({ ...p, hydraulicGradientI: Number(coupledGradient.gradientI.toFixed(5)) }));
    }
  }, [coupledGradient]);

  // Deterministic computations
  const flowRes = useMemo(() => computeFlow2DSandbox(flowParams), [flowParams]);
  const block3dRes = useMemo(
    () => computeBlock3DMetrics(site, block3d, coupledGradient?.gradientI),
    [site, block3d, coupledGradient]
  );
  const voronoiRes = useMemo(
    () =>
      computeVoronoiAndTransect(
        voronoiWells,
        transect,
        coupledAquiferK?.kMDay ?? flowParams.kMDay,
        coupledGradient?.gradientI ?? flowParams.regionalGradient
      ),
    [voronoiWells, transect, coupledAquiferK, coupledGradient, flowParams.kMDay, flowParams.regionalGradient]
  );
  const dewaterRes = useMemo(() => computeDewateringGeotech(dewaterParams), [dewaterParams]);
  const lfgRes = useMemo(() => computeLandfillGasAndSsd(lfgParams), [lfgParams]);
  const saffRes = useMemo(() => computeMassFluxAndSaff(saffParams), [saffParams]);

  const TABS: { id: Subsurface3dTab; label: string; icon: React.ReactNode }[] = [
    { id: 'flow_2d', label: '2D Flow & Plume', icon: <Grid className="w-3.5 h-3.5" /> },
    { id: 'block_3d', label: '3D Block Explorer', icon: <Box className="w-3.5 h-3.5" /> },
    { id: 'voronoi_transect', label: 'Voronoi & Transect', icon: <Crosshair className="w-3.5 h-3.5" /> },
    { id: 'dewatering', label: 'Dewatering & Geotech', icon: <HardHat className="w-3.5 h-3.5" /> },
    { id: 'landfill_gas', label: 'LandGEM & SSD', icon: <Flame className="w-3.5 h-3.5" /> },
    { id: 'mass_flux_saff', label: 'Mass Flux & SAFF', icon: <Waves className="w-3.5 h-3.5" /> },
  ];

  // Helper to render 3D polygon path string
  const poly3d = (pts: [number, number, number][]) =>
    pts
      .map(([x, y, z]) => {
        const p2 = project3D(x, y, z, block3d);
        return `${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="space-y-5">
      {/* Header Strip */}
      <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
            <span>Subsurface Physics, 3D Stratigraphy &amp; Spatial Mass-Flux</span>
            <span>·</span>
            <span>{site.code}</span>
            <span>·</span>
            <span>{jurisdiction.frameworkCode}</span>
            {coupledAquiferK && (
              <span className="text-[#0f766e] dark:text-[#34d399]">
                · Coupled K = {coupledAquiferK.kMDay.toFixed(2)} m/d
              </span>
            )}
            {coupledGradient && (
              <span className="text-[#1d4e89] dark:text-[#93c5fd]">
                · Coupled i = {coupledGradient.gradientI.toFixed(4)}
              </span>
            )}
          </div>
          <h1 className="font-editorial text-xl sm:text-2xl font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
            2D Flow Sandbox, 3D Subsurface Block, Geotechnical &amp; Mass-Flux Suite
          </h1>
        </div>
        {onOpenExecutiveClosure && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenExecutiveClosure('liability')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#0f766e]"
            >
              ASTM E2137 Reserve <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenExecutiveClosure('plate_composer')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded bg-[#9f1d35] text-white hover:opacity-90"
            >
              <Layers className="w-3.5 h-3.5" />
              300-DPI Plate Composer
            </button>
          </div>
        )}
      </div>

      {/* Sub-Module Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#d6d0c4] dark:border-[#2a2a2a] pb-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#111]'
                : 'text-[#524d46] dark:text-[#a8a298] hover:bg-[#ebe6dc] dark:hover:bg-[#222]'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* ==================== TAB 1: 2D FLOW & PLUME SANDBOX ==================== */}
      {tab === 'flow_2d' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Controls */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-mono uppercase tracking-wider font-bold text-[#18181b] dark:text-[#f3f1ec]">
                  2D Aquifer &amp; Barrier Controls
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setFlowParams(
                      getDefaultFlow2DParams(site, jurisdiction, coupledAquiferK?.kMDay, coupledGradient?.gradientI)
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] text-[#645f57] hover:text-[#18181b] dark:hover:text-white"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Hydraulic K (m/d)</span>
                  <input
                    type="number"
                    step="0.5"
                    min="0.2"
                    max="60"
                    value={flowParams.kMDay}
                    onChange={(e) => setFlowParams((p) => ({ ...p, kMDay: Math.max(0.2, Number(e.target.value) || 1) }))}
                    className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Gradient i (-)</span>
                  <input
                    type="number"
                    step="0.001"
                    min="0.0005"
                    max="0.08"
                    value={flowParams.regionalGradient}
                    onChange={(e) =>
                      setFlowParams((p) => ({ ...p, regionalGradient: Math.max(0.0005, Number(e.target.value) || 0.005) }))
                    }
                    className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Thickness b (m)</span>
                  <input
                    type="number"
                    step="0.5"
                    min="2"
                    max="35"
                    value={flowParams.aquiferThicknessM}
                    onChange={(e) =>
                      setFlowParams((p) => ({ ...p, aquiferThicknessM: Math.max(2, Number(e.target.value) || 8) }))
                    }
                    className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Sim Time (days)</span>
                  <input
                    type="number"
                    step="180"
                    min="90"
                    max="3650"
                    value={flowParams.simTimeDays}
                    onChange={(e) =>
                      setFlowParams((p) => ({ ...p, simTimeDays: Math.max(90, Number(e.target.value) || 730) }))
                    }
                    className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                  />
                </label>
              </div>

              {/* Slurry Cutoff Wall Controls */}
              <div className="pt-2 border-t border-[#e2dcd2] dark:border-[#2a2a2a] space-y-2 text-xs">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    Low-K Slurry Cutoff Wall (K = 0.005 m/d)
                  </span>
                  <input
                    type="checkbox"
                    checked={flowParams.slurryWallEnabled}
                    onChange={(e) => setFlowParams((p) => ({ ...p, slurryWallEnabled: e.target.checked }))}
                  />
                </label>
                {flowParams.slurryWallEnabled && (
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[#645f57] dark:text-[#9c968d]">Col X (4–22)</span>
                      <input
                        type="number"
                        min={4}
                        max={22}
                        value={flowParams.slurryWallCol}
                        onChange={(e) => setFlowParams((p) => ({ ...p, slurryWallCol: Number(e.target.value) || 14 }))}
                        className="w-full px-1.5 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[#645f57] dark:text-[#9c968d]">Row Top</span>
                      <input
                        type="number"
                        min={1}
                        max={14}
                        value={flowParams.slurryWallRowStart}
                        onChange={(e) => setFlowParams((p) => ({ ...p, slurryWallRowStart: Number(e.target.value) || 4 }))}
                        className="w-full px-1.5 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[#645f57] dark:text-[#9c968d]">Row Bot</span>
                      <input
                        type="number"
                        min={2}
                        max={15}
                        value={flowParams.slurryWallRowEnd}
                        onChange={(e) => setFlowParams((p) => ({ ...p, slurryWallRowEnd: Number(e.target.value) || 11 }))}
                        className="w-full px-1.5 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Interactive Well Placement */}
              <div className="pt-2 border-t border-[#e2dcd2] dark:border-[#2a2a2a] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    Click Grid to Place Well
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setWellPlaceMode((m) => (m === 'pump' ? 'none' : 'pump'))}
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                        wellPlaceMode === 'pump'
                          ? 'bg-[#9f1d35] text-white border-[#9f1d35]'
                          : 'border-[#cfc8bc] dark:border-[#333] text-[#524d46] dark:text-[#a8a298]'
                      }`}
                    >
                      + Extraction
                    </button>
                    <button
                      type="button"
                      onClick={() => setWellPlaceMode((m) => (m === 'inject' ? 'none' : 'inject'))}
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                        wellPlaceMode === 'inject'
                          ? 'bg-[#0f766e] text-white border-[#0f766e]'
                          : 'border-[#cfc8bc] dark:border-[#333] text-[#524d46] dark:text-[#a8a298]'
                      }`}
                    >
                      + Injection
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {flowParams.wells.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded border border-[#e2dcd2] dark:border-[#2c2c2c] bg-white dark:bg-[#121212] text-xs"
                    >
                      <span className="font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec] w-12">
                        {w.label}
                      </span>
                      <input
                        type="range"
                        min={-160}
                        max={120}
                        step={5}
                        value={w.rateM3Day}
                        onChange={(e) =>
                          setFlowParams((p) => ({
                            ...p,
                            wells: p.wells.map((x) =>
                              x.id === w.id ? { ...x, rateM3Day: Number(e.target.value) } : x
                            ),
                          }))
                        }
                        className="flex-1"
                      />
                      <span
                        className={`font-mono text-[11px] w-16 text-right ${
                          w.rateM3Day < 0 ? 'text-[#9f1d35] dark:text-[#f87171]' : 'text-[#0f766e] dark:text-[#34d399]'
                        }`}
                      >
                        {w.rateM3Day > 0 ? `+${w.rateM3Day}` : w.rateM3Day} m³/d
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setFlowParams((p) => ({ ...p, wells: p.wells.filter((x) => x.id !== w.id) }))
                        }
                        className="text-[#8c867e] hover:text-[#b91c1c]"
                        aria-label={`Remove ${w.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {onPushCaptureEfficiency && (
                <button
                  type="button"
                  onClick={() =>
                    onPushCaptureEfficiency(flowRes.captureEfficiencyPct, flowRes.downgradientFluxGDay)
                  }
                  className="w-full py-2 px-3 rounded bg-[#0f766e] text-white text-xs font-semibold hover:opacity-90"
                >
                  Couple Capture Efficiency ({flowRes.captureEfficiencyPct.toFixed(1)}%) to Command Home &amp; PE PDF
                </button>
              )}
            </div>

            {!focusedMode && (
              <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-3.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d] mb-1.5">
                  Governing 2D Flow &amp; Advection-Dispersion Equations
                </div>
                <MathEquation
                  latex={String.raw`\nabla \cdot (T \nabla h) + N + \sum_k Q_k \delta(\mathbf{x}-\mathbf{x}_k) = 0, \qquad R\frac{\partial C}{\partial t} = \nabla \cdot (\mathbf{D}\nabla C) - \mathbf{v}\cdot\nabla C - \lambda C`}
                  displayMode
                  equationNumber="(Eq. S.1)"
                />
              </div>
            )}
          </div>

          {/* Right KPIs + Interactive 2D Grid */}
          <div className="lg:col-span-8 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <FormulaInspectorCard
                label="Plume Capture Efficiency"
                value={`${flowRes.captureEfficiencyPct.toFixed(1)}%`}
                sublabel="Downgradient mass flux reduction"
                valueClassName={flowRes.captureEfficiencyPct >= 85 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}
                formulaExpr="\eta = \left(1 - \frac{M_{\text{out}}}{M_{\text{base}}}\right) \times 100\%"
                inputs={[
                  { symbol: 'M_out', label: 'Active Flux Out', value: `${flowRes.downgradientFluxGDay.toFixed(2)} g/d` },
                  { symbol: 'M_base', label: 'Unmitigated Flux', value: `${flowRes.baselineFluxGDay.toFixed(2)} g/d` },
                ]}
                sensitivityDriver="Extraction well placement & slurry cutoff wall geometry"
                sourceModel="2D FD SOR Flow + MT3D"
              />
              <FormulaInspectorCard
                label="Max Drawdown (s_max)"
                value={`${flowRes.maxDrawdownM.toFixed(2)} m`}
                sublabel="Peak wellhead hydraulic depression"
                formulaExpr="s(x,y) = h_{\text{base}}(x,y) - h(x,y)"
                inputs={[
                  { symbol: 'ΣQ', label: 'Total Pumping', value: `${flowRes.totalPumpingM3Day.toFixed(0)} m³/d` },
                  { symbol: 'T', label: 'Transmissivity T', value: `${(flowParams.kMDay * flowParams.aquiferThicknessM).toFixed(1)} m²/d` },
                ]}
                sensitivityDriver="Extraction rate Q and aquifer transmissivity T = K·b"
                sourceModel="2D Finite-Difference SOR"
              />
              <FormulaInspectorCard
                label="Downgradient Flux"
                value={`${flowRes.downgradientFluxGDay.toFixed(2)} g/d`}
                sublabel="Exit boundary mass discharge"
                valueClassName={flowRes.downgradientFluxGDay < flowRes.baselineFluxGDay * 0.2 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}
                formulaExpr="M_d = \sum C_i \cdot q_{x,i} \cdot \Delta y \cdot b"
                inputs={[
                  { symbol: 'v', label: 'Mean Seepage v', value: `${flowRes.meanVelocityMDay.toFixed(3)} m/d` },
                  { symbol: 'MCL', label: 'MCL Threshold', value: `${flowParams.mclUgL} ${site.gwUnit}` },
                ]}
                sensitivityDriver="Regional hydraulic gradient i & source concentration"
                sourceModel="2D Advection-Dispersion"
              />
              <FormulaInspectorCard
                label="Plume Footprint (>MCL)"
                value={`${Math.round(flowRes.plumeAreaM2).toLocaleString()} m²`}
                sublabel="Exceedance area above cleanup goal"
                formulaExpr="A_{\text{plume}} = N_{C \ge \text{MCL}} \cdot \Delta x^2"
                inputs={[
                  { symbol: 'Δx', label: 'Grid Cell Δx', value: `${flowParams.cellSizeM} m` },
                  { symbol: 'R', label: 'Retardation R', value: `${flowParams.retardationR.toFixed(2)}` },
                ]}
                sensitivityDriver="Simulation duration t, decay λ, and retardation R"
                sourceModel="2D Transport Grid"
              />
            </div>

            <EditorialFigure
              kicker="Figure S.1 · 2D Groundwater Flow & Transport"
              title="2D Finite-Difference Hydraulic Head Contours, Velocity Field & Transient Plume Sandbox"
              subtitle={`MODFLOW/MT3DMS-style 26×16 steady SOR head + upwind transport (${flowParams.simTimeDays} d). ${
                wellPlaceMode !== 'none'
                  ? `Click any interior cell to place a new ${wellPlaceMode === 'pump' ? 'extraction (-60 m³/d)' : 'injection (+40 m³/d)'} well.`
                  : 'Use the well controls on the left to adjust extraction rates or enable a low-K slurry barrier.'
              }`}
              sourceNote={`Telluris CLM 2D Subsurface Sandbox · ${site.name}`}
              methodNote={`Steady-state 2D Gauss-Seidel SOR (ω=1.62) + explicit upwind advection-dispersion-decay; Receipt ${receipt}.`}
              exportFilename={`telluris-2d-flow-sandbox-${site.id}`}
              receipt={receipt}
            >
              <svg viewBox="0 0 680 410" className="w-full h-auto select-none">
                {(() => {
                  const padL = 44;
                  const padT = 24;
                  const plotW = 600;
                  const plotH = 340;
                  const cw = plotW / flowRes.nx;
                  const ch = plotH / flowRes.ny;
                  const maxC = Math.max(flowParams.mclUgL * 2, flowRes.maxConcUgL);

                  return (
                    <>
                      {/* Plume Heatmap Cells */}
                      {flowRes.conc.map((row, gy) =>
                        row.map((val, gx) => {
                          const isWall = flowRes.slurryMask[gy][gx];
                          const norm = Math.pow(Math.min(1, val / maxC), 0.52);
                          return (
                            <rect
                              key={`${gx}-${gy}`}
                              x={padL + gx * cw}
                              y={padT + gy * ch}
                              width={cw + 0.4}
                              height={ch + 0.4}
                              fill={isWall ? '#27272a' : heatColor(norm)}
                              stroke={isWall ? '#facc15' : 'none'}
                              strokeWidth={isWall ? 0.8 : 0}
                              className={wellPlaceMode !== 'none' ? 'cursor-crosshair' : ''}
                              onClick={() => {
                                if (wellPlaceMode === 'none') return;
                                if (gx < 1 || gx >= flowRes.nx - 1 || gy < 1 || gy >= flowRes.ny - 1) return;
                                const nextIdx = flowParams.wells.length + 1;
                                const newWell = {
                                  id: `w-${Date.now().toString(36)}`,
                                  label: wellPlaceMode === 'pump' ? `EW-${nextIdx}` : `IW-${nextIdx}`,
                                  gx,
                                  gy,
                                  rateM3Day: wellPlaceMode === 'pump' ? -60 : 40,
                                };
                                setFlowParams((p) => ({ ...p, wells: [...p.wells, newWell] }));
                                setWellPlaceMode('none');
                              }}
                            />
                          );
                        })
                      )}

                      {/* Equipotential Head Contour Indicators (numeric iso-band boundaries) */}
                      {flowRes.head.map((row, gy) =>
                        row.map((hVal, gx) => {
                          if (gx === flowRes.nx - 1 || gy === flowRes.ny - 1) return null;
                          const span = Math.max(0.1, flowRes.maxHeadM - flowRes.minHeadM);
                          const b0 = Math.floor(((hVal - flowRes.minHeadM) / span) * 10);
                          const bRight = Math.floor(((row[gx + 1] - flowRes.minHeadM) / span) * 10);
                          const bDown = Math.floor(((flowRes.head[gy + 1][gx] - flowRes.minHeadM) / span) * 10);
                          const x0 = padL + (gx + 1) * cw;
                          const y0 = padT + (gy + 1) * ch;
                          return (
                            <g key={`hc-${gx}-${gy}`}>
                              {b0 !== bRight && (
                                <line
                                  x1={x0}
                                  y1={padT + gy * ch}
                                  x2={x0}
                                  y2={y0}
                                  stroke={PUB_COLORS.prussian}
                                  strokeWidth={1.1}
                                  strokeOpacity={0.68}
                                />
                              )}
                              {b0 !== bDown && (
                                <line
                                  x1={padL + gx * cw}
                                  y1={y0}
                                  x2={x0}
                                  y2={y0}
                                  stroke={PUB_COLORS.prussian}
                                  strokeWidth={1.1}
                                  strokeOpacity={0.68}
                                />
                              )}
                            </g>
                          );
                        })
                      )}

                      {/* Darcy Velocity Vectors (subsampled every 2 cells) */}
                      {flowRes.vx.map((row, gy) =>
                        gy % 2 === 1
                          ? row.map((vxVal, gx) => {
                              if (gx % 2 !== 1) return null;
                              const vyVal = flowRes.vy[gy][gx];
                              const mag = Math.hypot(vxVal, vyVal);
                              if (mag < 1e-5) return null;
                              const len = Math.min(13, 5 + (mag / Math.max(0.05, flowRes.meanVelocityMDay)) * 4.5);
                              const cx = padL + (gx + 0.5) * cw;
                              const cy = padT + (gy + 0.5) * ch;
                              const ex = cx + (vxVal / mag) * len;
                              const ey = cy + (vyVal / mag) * len;
                              return (
                                <line
                                  key={`vec-${gx}-${gy}`}
                                  x1={cx}
                                  y1={cy}
                                  x2={ex}
                                  y2={ey}
                                  stroke="#18181b"
                                  strokeOpacity={0.55}
                                  strokeWidth={1.15}
                                />
                              );
                            })
                          : null
                      )}

                      {/* Source Zone Marker */}
                      <rect
                        x={padL + 4 * cw}
                        y={padT + (Math.floor(flowRes.ny / 2) - 2) * ch}
                        width={cw * 1.4}
                        height={ch * 4}
                        fill="none"
                        stroke="#18181b"
                        strokeDasharray="3 2"
                        strokeWidth={1.5}
                      />

                      {/* Wells */}
                      {flowParams.wells.map((w) => {
                        const cx = padL + (w.gx + 0.5) * cw;
                        const cy = padT + (w.gy + 0.5) * ch;
                        const isPump = w.rateM3Day < 0;
                        return (
                          <g key={w.id}>
                            <circle
                              cx={cx}
                              cy={cy}
                              r={6.5}
                              fill={isPump ? PUB_COLORS.claret : PUB_COLORS.teal}
                              stroke="#ffffff"
                              strokeWidth={1.8}
                            />
                            <text
                              x={cx}
                              y={cy - 9}
                              textAnchor="middle"
                              className="fill-[#18181b] text-[10px] font-mono font-bold"
                            >
                              {w.label}
                            </text>
                          </g>
                        );
                      })}

                      {/* Frame & Axes */}
                      <rect x={padL} y={padT} width={plotW} height={plotH} fill="none" stroke="#524d46" strokeWidth={1.2} />
                      <text x={padL + plotW / 2} y={392} textAnchor="middle" className="fill-[#524d46] dark:fill-[#a8a298] text-[11px] font-mono">
                        Downgradient Distance X (0 to {(flowRes.nx * flowParams.cellSizeM).toFixed(0)} m) · Blue Lines = Equipotential Heads ({flowRes.minHeadM.toFixed(1)}–{flowRes.maxHeadM.toFixed(1)} m)
                      </text>
                      <text x={14} y={padT + plotH / 2} textAnchor="middle" transform={`rotate(-90 14 ${padT + plotH / 2})`} className="fill-[#524d46] dark:fill-[#a8a298] text-[11px] font-mono">
                        Transverse Y ({(flowRes.ny * flowParams.cellSizeM).toFixed(0)} m)
                      </text>
                    </>
                  );
                })()}
              </svg>
            </EditorialFigure>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: INTERACTIVE 3D SUBSURFACE BLOCK EXPLORER ==================== */}
      {tab === 'block_3d' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-mono uppercase tracking-wider font-bold text-[#18181b] dark:text-[#f3f1ec]">
                  3D Camera, Cutaway &amp; Layers
                </h2>
                <button
                  type="button"
                  onClick={() => setBlock3d(getDefaultBlock3DParams())}
                  className="inline-flex items-center gap-1 text-[11px] text-[#645f57] hover:text-[#18181b] dark:hover:text-white"
                >
                  <RotateCcw className="w-3 h-3" /> Reset View
                </button>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between font-mono text-[11px]">
                  <span>Azimuth Orbit</span>
                  <span>{block3d.azimuthDeg.toFixed(0)}°</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={75}
                  value={block3d.azimuthDeg}
                  onChange={(e) => setBlock3d((b) => ({ ...b, azimuthDeg: Number(e.target.value) }))}
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between font-mono text-[11px]">
                  <span>Elevation Tilt</span>
                  <span>{block3d.elevationDeg.toFixed(0)}°</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={55}
                  value={block3d.elevationDeg}
                  onChange={(e) => setBlock3d((b) => ({ ...b, elevationDeg: Number(e.target.value) }))}
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between font-mono text-[11px]">
                  <span>Vertical Exaggeration</span>
                  <span>{block3d.verticalExag.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={1.2}
                  max={5.5}
                  step={0.2}
                  value={block3d.verticalExag}
                  onChange={(e) => setBlock3d((b) => ({ ...b, verticalExag: Number(e.target.value) }))}
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between font-mono text-[11px]">
                  <span>X-Section Cutaway Slice</span>
                  <span>{Math.round(block3d.sliceXFrac * 320)} m</span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={1.0}
                  step={0.05}
                  value={block3d.sliceXFrac}
                  onChange={(e) => setBlock3d((b) => ({ ...b, sliceXFrac: Number(e.target.value) }))}
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between font-mono text-[11px]">
                  <span>Y-Section Cutaway Slice</span>
                  <span>{Math.round(block3d.sliceYFrac * 200)} m</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1.0}
                  step={0.05}
                  value={block3d.sliceYFrac}
                  onChange={(e) => setBlock3d((b) => ({ ...b, sliceYFrac: Number(e.target.value) }))}
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between font-mono text-[11px]">
                  <span>Plume Isosurface Cutoff</span>
                  <span>{block3d.plumeIsoPct}% C₀</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={60}
                  step={2}
                  value={block3d.plumeIsoPct}
                  onChange={(e) => setBlock3d((b) => ({ ...b, plumeIsoPct: Number(e.target.value) }))}
                  className="w-full"
                />
              </label>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#e2dcd2] dark:border-[#2a2a2a]">
                {(
                  [
                    ['showStratigraphy', 'USCS Stratigraphy'],
                    ['showWaterTable', 'Water Table Mesh'],
                    ['showPlumeShell', '3D Plume Shell'],
                    ['showWells', 'Well Screens'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={block3d[k]}
                      onChange={(e) => setBlock3d((b) => ({ ...b, [k]: e.target.checked }))}
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    block3dSvgRef.current &&
                    exportSvgElementToFile(block3dSvgRef.current, `${site.code}_3D_Block`, 'svg')
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] font-semibold hover:border-[#0f766e]"
                >
                  <Download className="w-3.5 h-3.5" /> Vector SVG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    block3dSvgRef.current &&
                    exportSvgElementToFile(block3dSvgRef.current, `${site.code}_3D_Block`, 'png300')
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#111] font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> 300-DPI PNG
                </button>
              </div>
            </div>

            {!focusedMode && (
              <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-3.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d] mb-1.5">
                  3D Plume Pore-Volume &amp; Retardation Mass Integral
                </div>
                <MathEquation
                  latex={String.raw`M_{\text{total}} = \iiint_{\Omega_{C \ge C_{\text{iso}}}} \phi R \, C(x,y,z)\,dx\,dy\,dz, \qquad R = 1 + \frac{\rho_b K_d}{\phi}`}
                  displayMode
                  equationNumber="(Eq. S.2)"
                />
              </div>
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <FormulaInspectorCard
                label="3D Plume Volume"
                value={`${Math.round(block3dRes.plumeVolumeM3).toLocaleString()} m³`}
                sublabel="Ellipsoidal isosurface shell volume"
                formulaExpr="V_{\text{iso}} = \frac{4}{3}\pi r_x r_y r_z"
                inputs={[
                  { symbol: 'Iso', label: 'Isosurface Cutoff', value: `${block3d.plumeIsoPct}% C₀` },
                  { symbol: 'Lx×Ly', label: 'Cutaway Domain', value: `${Math.round(block3dRes.clippedDomainM.lx)}×${Math.round(block3dRes.clippedDomainM.ly)} m` },
                ]}
                sensitivityDriver="Isosurface threshold cutoff & transverse dispersion"
                sourceModel="3D Subsurface Block Model"
              />
              <FormulaInspectorCard
                label="Dissolved Phase Mass"
                value={`${block3dRes.dissolvedMassKg.toFixed(1)} kg`}
                sublabel="Aqueous pore-water inventory"
                formulaExpr="M_{\text{aq}} = V_{\text{iso}} \cdot \phi \cdot C_{\text{avg}}"
                inputs={[{ symbol: 'φ', label: 'Effective Porosity φ', value: '0.28' }]}
                sensitivityDriver="Source zone pore volume and aqueous concentration"
                sourceModel="3D Plume Mass Inventory"
              />
              <FormulaInspectorCard
                label="Sorbed Matrix Mass"
                value={`${block3dRes.sorbedMassKg.toFixed(1)} kg`}
                sublabel="Retarded soil-phase inventory"
                valueClassName="text-[#b91c1c] dark:text-[#f87171]"
                formulaExpr="M_{\text{sorb}} = (R - 1)\cdot M_{\text{aq}}"
                inputs={[{ symbol: 'R', label: 'Retardation R', value: '2.45' }]}
                sensitivityDriver="Soil organic carbon f_oc and partition coefficient K_oc"
                sourceModel="Linear Equilibrium Sorption"
              />
              <FormulaInspectorCard
                label="Water Table Drop (Δh)"
                value={`${block3dRes.waterTableDropM.toFixed(2)} m`}
                sublabel="Head drop across 3D block length"
                valueClassName="text-[#0f766e] dark:text-[#34d399]"
                formulaExpr="\Delta h = i \cdot L_x"
                inputs={[{ symbol: 'i', label: 'Gradient i', value: `${(coupledGradient?.gradientI ?? 0.0085).toFixed(4)}` }]}
                sensitivityDriver="Coupled planar hydraulic gradient i"
                sourceModel="Coupled Water Table Surface"
              />
            </div>

            <EditorialFigure
              kicker="Figure S.2 · 3D Subsurface Stratigraphy & Plume Block"
              title="Interactive 3D Subsurface Stratigraphy, Water Table Mesh & Plume Isosurface Block"
              subtitle="Drag directly on the 3D block to orbit azimuth/elevation, or adjust X/Y cutaway slices to inspect internal aquitard contacts and monitoring well screen intervals."
              sourceNote={`Telluris CLM 3D Block Explorer · ${site.name}`}
              methodNote={`Orthographic 3D projection (Az ${block3d.azimuthDeg.toFixed(0)}°, El ${block3d.elevationDeg.toFixed(0)}°, VE ${block3d.verticalExag.toFixed(1)}×); Receipt ${receipt}.`}
              exportFilename={`telluris-3d-subsurface-block-${site.id}`}
              receipt={receipt}
            >
              <svg
                ref={block3dSvgRef}
                viewBox="0 0 720 440"
                className={`w-full h-auto select-none ${isOrbiting ? 'cursor-grabbing' : 'cursor-grab'}`}
                onPointerDown={(e) => {
                  setIsOrbiting(true);
                  dragOriginRef.current = {
                    x: e.clientX,
                    y: e.clientY,
                    az: block3d.azimuthDeg,
                    el: block3d.elevationDeg,
                  };
                }}
                onPointerMove={(e) => {
                  if (!dragOriginRef.current) return;
                  const dx = e.clientX - dragOriginRef.current.x;
                  const dy = e.clientY - dragOriginRef.current.y;
                  setBlock3d((b) => ({
                    ...b,
                    azimuthDeg: Math.max(15, Math.min(75, dragOriginRef.current!.az + dx * 0.28)),
                    elevationDeg: Math.max(15, Math.min(55, dragOriginRef.current!.el + dy * 0.22)),
                  }));
                }}
                onPointerUp={() => {
                  setIsOrbiting(false);
                  dragOriginRef.current = null;
                }}
                onPointerLeave={() => {
                  setIsOrbiting(false);
                  dragOriginRef.current = null;
                }}
              >
                {(() => {
                  const lx = 320 * block3d.sliceXFrac;
                  const ly = 200 * block3d.sliceYFrac;
                  // 4 stratigraphic layers (z from 0 bottom to 24 ground surface)
                  const strata = [
                    { name: 'Bedrock Aquitard', z0: 0, z1: 6, frontFill: '#64748b', sideFill: '#475569' },
                    { name: 'Sand/Gravel Aquifer (SP/GP)', z0: 6, z1: 15, frontFill: '#e9d8a6', sideFill: '#d4be83' },
                    { name: 'Silty Clay Confining (CL)', z0: 15, z1: 20, frontFill: '#c9ada7', sideFill: '#b5968f' },
                    { name: 'Made Ground / Fill', z0: 20, z1: 24, frontFill: '#d6ccc2', sideFill: '#c2b6aa' },
                  ];
                  const wtLeft = 17.8;
                  const wtRight = Math.max(11.5, wtLeft - block3dRes.waterTableDropM * 1.4);

                  // Ellipsoidal 3D plume rings along X
                  const plumeRings = [0, 1, 2, 3, 4, 5, 6].map((idx) => {
                    const t = idx / 6;
                    const px = 42 + t * Math.min(lx - 55, 210);
                    const spread = Math.sin(Math.max(0.08, t * Math.PI)) * (1.05 - block3d.plumeIsoPct / 120);
                    const ry = Math.max(8, 36 * spread);
                    const rz = Math.max(1.2, 3.6 * spread);
                    const cy = Math.min(ly * 0.55, 102);
                    const cz = 12.2 - t * 1.4;
                    const pts: [number, number, number][] = Array.from({ length: 14 }, (_, k) => {
                      const ang = (k / 14) * Math.PI * 2;
                      return [px, Math.min(ly - 4, Math.max(4, cy + Math.cos(ang) * ry)), cz + Math.sin(ang) * rz];
                    });
                    return { pts, opacity: 0.42 - t * 0.04, fill: idx < 3 ? '#9f1d35' : '#d97706' };
                  });

                  const demoWells = [
                    { label: 'MW-01', x: 52, y: 95, screenTop: 15, screenBot: 8 },
                    { label: 'MW-02', x: 130, y: 65, screenTop: 15, screenBot: 8.5 },
                    { label: 'MW-03', x: 195, y: 112, screenTop: 14.5, screenBot: 7.5 },
                    { label: 'MW-04', x: 265, y: 98, screenTop: 14, screenBot: 7 },
                  ].filter((w) => w.x <= lx - 8 && w.y <= ly - 8);

                  return (
                    <>
                      {/* Stratigraphy Front (y = ly) & Right (x = lx) Faces */}
                      {block3d.showStratigraphy &&
                        strata.map((st) => (
                          <g key={st.name}>
                            <polygon
                              points={poly3d([
                                [0, ly, st.z0],
                                [lx, ly, st.z0],
                                [lx, ly, st.z1],
                                [0, ly, st.z1],
                              ])}
                              fill={st.frontFill}
                              fillOpacity={0.86}
                              stroke="#44403c"
                              strokeWidth={0.7}
                            />
                            <polygon
                              points={poly3d([
                                [lx, 0, st.z0],
                                [lx, ly, st.z0],
                                [lx, ly, st.z1],
                                [lx, 0, st.z1],
                              ])}
                              fill={st.sideFill}
                              fillOpacity={0.86}
                              stroke="#44403c"
                              strokeWidth={0.7}
                            />
                          </g>
                        ))}

                      {/* Top Ground Surface (semi-transparent to reveal plume below) */}
                      <polygon
                        points={poly3d([
                          [0, 0, 24],
                          [lx, 0, 24],
                          [lx, ly, 24],
                          [0, ly, 24],
                        ])}
                        fill="#e7e2d7"
                        fillOpacity={0.34}
                        stroke="#524d46"
                        strokeWidth={1.1}
                      />

                      {/* Water Table Sloping Surface Mesh */}
                      {block3d.showWaterTable && (
                        <g>
                          <polygon
                            points={poly3d([
                              [0, 0, wtLeft],
                              [lx, 0, wtRight],
                              [lx, ly, wtRight],
                              [0, ly, wtLeft],
                            ])}
                            fill="#0284c7"
                            fillOpacity={0.22}
                            stroke="#0369a1"
                            strokeWidth={1.3}
                            strokeDasharray="4 2"
                          />
                        </g>
                      )}

                      {/* 3D Plume Isosurface Cross-Section Ribbons */}
                      {block3d.showPlumeShell &&
                        plumeRings.map((ring, idx) => (
                          <polygon
                            key={`pr-${idx}`}
                            points={poly3d(ring.pts)}
                            fill={ring.fill}
                            fillOpacity={ring.opacity}
                            stroke="#7a1632"
                            strokeWidth={1}
                          />
                        ))}

                      {/* Monitoring Well Pillars & Slotted Screens */}
                      {block3d.showWells &&
                        demoWells.map((w) => {
                          const pTop = project3D(w.x, w.y, 25.4, block3d);
                          const pScrTop = project3D(w.x, w.y, w.screenTop, block3d);
                          const pScrBot = project3D(w.x, w.y, w.screenBot, block3d);
                          return (
                            <g key={w.label}>
                              <line
                                x1={pTop.x}
                                y1={pTop.y}
                                x2={pScrTop.x}
                                y2={pScrTop.y}
                                stroke="#18181b"
                                strokeWidth={2}
                              />
                              <line
                                x1={pScrTop.x}
                                y1={pScrTop.y}
                                x2={pScrBot.x}
                                y2={pScrBot.y}
                                stroke={PUB_COLORS.teal}
                                strokeWidth={3.5}
                                strokeDasharray="2 1.5"
                              />
                              <circle cx={pTop.x} cy={pTop.y} r={3.5} fill="#18181b" />
                              <text
                                x={pTop.x}
                                y={pTop.y - 7}
                                textAnchor="middle"
                                className="fill-[#18181b] dark:fill-[#f3f1ec] text-[10px] font-mono font-bold"
                              >
                                {w.label}
                              </text>
                            </g>
                          );
                        })}

                      {/* Legend Footer */}
                      <g transform="translate(22, 412)">
                        <rect x={0} y={-9} width={10} height={10} fill="#c9ada7" stroke="#444" strokeWidth={0.6} />
                        <text x={14} y={0} className="fill-[#524d46] dark:fill-[#a8a298] text-[10px] font-mono">CL Clay</text>
                        <rect x={78} y={-9} width={10} height={10} fill="#e9d8a6" stroke="#444" strokeWidth={0.6} />
                        <text x={92} y={0} className="fill-[#524d46] dark:fill-[#a8a298] text-[10px] font-mono">SP/GP Aquifer</text>
                        <rect x={196} y={-9} width={10} height={10} fill="#64748b" stroke="#444" strokeWidth={0.6} />
                        <text x={210} y={0} className="fill-[#524d46] dark:fill-[#a8a298] text-[10px] font-mono">Bedrock</text>
                        <rect x={274} y={-9} width={10} height={10} fill="#9f1d35" fillOpacity={0.6} />
                        <text x={288} y={0} className="fill-[#524d46] dark:fill-[#a8a298] text-[10px] font-mono">Plume Isosurface ({block3d.plumeIsoPct}% C₀)</text>
                        <rect x={475} y={-9} width={10} height={10} fill="#0284c7" fillOpacity={0.4} />
                        <text x={489} y={0} className="fill-[#524d46] dark:fill-[#a8a298] text-[10px] font-mono">Water Table &amp; Well Screens</text>
                      </g>
                    </>
                  );
                })()}
              </svg>
            </EditorialFigure>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: VORONOI THIESSEN & TRANSECT DIGITIZER ==================== */}
      {tab === 'voronoi_transect' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-mono uppercase tracking-wider font-bold text-[#18181b] dark:text-[#f3f1ec]">
                  A–A′ Transect Digitizer
                </h2>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setPickEndpoint((p) => (p === 'A' ? 'none' : 'A'))}
                    className={`px-2 py-0.5 rounded font-semibold border ${
                      pickEndpoint === 'A'
                        ? 'bg-[#9f1d35] text-white border-[#9f1d35]'
                        : 'border-[#cfc8bc] dark:border-[#333]'
                    }`}
                  >
                    Set A
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickEndpoint((p) => (p === 'Ap' ? 'none' : 'Ap'))}
                    className={`px-2 py-0.5 rounded font-semibold border ${
                      pickEndpoint === 'Ap'
                        ? 'bg-[#1d4e89] text-white border-[#1d4e89]'
                        : 'border-[#cfc8bc] dark:border-[#333]'
                    }`}
                  >
                    Set A′
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                Click <strong>Set A</strong> or <strong>Set A′</strong> and click anywhere on the Voronoi map to slice a new cross-section profile and recalculate downgradient mass flux.
              </p>

              <div className="space-y-1.5 max-h-56 overflow-y-auto pt-1">
                {voronoiRes.cells.map((c, idx) => (
                  <div
                    key={c.well.id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded border border-[#e2dcd2] dark:border-[#2c2c2c] bg-white dark:bg-[#121212]"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: VORONOI_PALETTE[idx % VORONOI_PALETTE.length] }}
                      />
                      <span className="font-mono font-semibold truncate">{c.well.label}</span>
                    </div>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={c.well.concUgL}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value) || 0);
                        setVoronoiWells((prev) =>
                          prev.map((w) => (w.id === c.well.id ? { ...w, concUgL: v } : w))
                        );
                      }}
                      className="w-16 px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#18181b] font-mono text-right"
                    />
                    <span className="font-mono text-[10px] text-[#645f57] dark:text-[#9c968d] w-20 text-right">
                      {c.totalMassKg.toFixed(1)} kg
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {!focusedMode && (
              <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-3.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d] mb-1.5">
                  Thiessen Polygon Mass &amp; Kriging LOO Residual
                </div>
                <MathEquation
                  latex={String.raw`M_{\text{site}} = \sum_{j=1}^{N_w} A_j b_j \phi R \, C_j, \qquad \text{RMSE}_{\text{LOO}} = \sqrt{\frac{1}{N_w}\sum_{j=1}^{N_w}(C_j - \hat{C}_{-j})^2}`}
                  displayMode
                  equationNumber="(Eq. S.3)"
                />
              </div>
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <FormulaInspectorCard
                label="Total Voronoi Site Mass"
                value={`${voronoiRes.totalSiteMassKg.toFixed(1)} kg`}
                sublabel="Dissolved + sorbed Thiessen total"
                valueClassName="text-[#b91c1c] dark:text-[#f87171]"
                formulaExpr="M_{\text{tot}} = \sum A_j b_j \phi R C_j"
                inputs={[{ symbol: 'N_w', label: 'Monitoring Wells', value: `${voronoiWells.length}` }]}
                sensitivityDriver="High-concentration source polygon area & retardation R"
                sourceModel="Thiessen Polygon Digitizer"
              />
              <FormulaInspectorCard
                label="A–A′ Transect Flux"
                value={`${voronoiRes.transectMassFluxGDay.toFixed(1)} g/d`}
                sublabel="Integrated cross-section mass flux"
                valueClassName="text-[#0f766e] dark:text-[#34d399]"
                formulaExpr="M_{AA'} = \int_{A}^{A'} C(s)\,K\,i\,b\,ds"
                inputs={[{ symbol: 'L', label: 'Transect Length', value: `${voronoiRes.transectLengthM.toFixed(0)} m` }]}
                sensitivityDriver="Transect orientation relative to plume axis & K·i"
                sourceModel="IDW Transect Integrator"
              />
              <FormulaInspectorCard
                label="Peak Profile Conc."
                value={`${voronoiRes.transectPeakConcUgL.toFixed(1)} ${site.gwUnit}`}
                sublabel="Maximum along A–A′ cross-section"
                formulaExpr="C_{\max} = \max_{s \in [A,A']} C_{\text{IDW}}(s)"
                inputs={[{ symbol: 'n', label: 'Sample Stations', value: '25 nodes' }]}
                sensitivityDriver="Proximity of A–A' slice to plume core"
                sourceModel="IDW Cross-Section Slice"
              />
              <FormulaInspectorCard
                label="LOO Residual RMSE"
                value={`${voronoiRes.rmseResidualUgL.toFixed(1)} ${site.gwUnit}`}
                sublabel="Leave-one-out cross-validation"
                formulaExpr="\text{RMSE} = \sqrt{\frac{1}{N}\sum(C_j - \hat{C}_{-j})^2}"
                inputs={[{ symbol: 'A_dom', label: 'Domain Area', value: '64,000 m²' }]}
                sensitivityDriver="Spatial concentration steepness & well density"
                sourceModel="Spatial Cross-Validation"
              />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              <div className="xl:col-span-7">
                <EditorialFigure
                  kicker="Figure S.3a · Voronoi Thiessen Mass Map"
                  title="Voronoi Thiessen Mass Polygons & Interactive A–A′ Transect"
                  subtitle={
                    pickEndpoint !== 'none'
                      ? `Click anywhere on the site plan to position endpoint ${pickEndpoint === 'A' ? 'A' : 'A′'}.`
                      : 'Shaded Thiessen cells partition site area cleanly by nearest monitoring well.'
                  }
                  sourceNote={`Telluris CLM Voronoi Mass Digitizer · ${site.name}`}
                  methodNote={`Exact 48×30 Thiessen cell grid + IDW interpolation; Receipt ${receipt}.`}
                  exportFilename={`telluris-voronoi-mass-map-${site.id}`}
                  receipt={receipt}
                >
                  <svg
                    viewBox="0 0 420 275"
                    className={`w-full h-auto select-none ${pickEndpoint !== 'none' ? 'cursor-crosshair' : ''}`}
                    onClick={(e) => {
                      if (pickEndpoint === 'none') return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const sx = ((e.clientX - rect.left) / rect.width) * 420;
                      const sy = ((e.clientY - rect.top) / rect.height) * 275;
                      const xM = Math.max(5, Math.min(315, ((sx - 30) / 360) * 320));
                      const yM = Math.max(5, Math.min(195, ((sy - 18) / 225) * 200));
                      setTransect((t) =>
                        pickEndpoint === 'A' ? { ...t, x1: xM, y1: yM } : { ...t, x2: xM, y2: yM }
                      );
                      setPickEndpoint('none');
                    }}
                  >
                    {(() => {
                      const ox = 30;
                      const oy = 18;
                      const pw = 360;
                      const ph = 225;
                      const cw = pw / voronoiRes.gridNx;
                      const ch = ph / voronoiRes.gridNy;
                      const toX = (xm: number) => ox + (xm / 320) * pw;
                      const toY = (ym: number) => oy + (ym / 200) * ph;
                      return (
                        <>
                          {voronoiRes.gridOwner.map((row, gy) =>
                            row.map((owner, gx) => {
                              const isEdgeRight = gx < voronoiRes.gridNx - 1 && row[gx + 1] !== owner;
                              const isEdgeDown = gy < voronoiRes.gridNy - 1 && voronoiRes.gridOwner[gy + 1][gx] !== owner;
                              return (
                                <g key={`v-${gx}-${gy}`}>
                                  <rect
                                    x={ox + gx * cw}
                                    y={oy + gy * ch}
                                    width={cw + 0.35}
                                    height={ch + 0.35}
                                    fill={VORONOI_PALETTE[owner % VORONOI_PALETTE.length]}
                                    fillOpacity={0.22}
                                  />
                                  {isEdgeRight && (
                                    <line
                                      x1={ox + (gx + 1) * cw}
                                      y1={oy + gy * ch}
                                      x2={ox + (gx + 1) * cw}
                                      y2={oy + (gy + 1) * ch}
                                      stroke="#18181b"
                                      strokeOpacity={0.55}
                                      strokeWidth={1}
                                    />
                                  )}
                                  {isEdgeDown && (
                                    <line
                                      x1={ox + gx * cw}
                                      y1={oy + (gy + 1) * ch}
                                      x2={ox + (gx + 1) * cw}
                                      y2={oy + (gy + 1) * ch}
                                      stroke="#18181b"
                                      strokeOpacity={0.55}
                                      strokeWidth={1}
                                    />
                                  )}
                                </g>
                              );
                            })
                          )}

                          {/* A-A' Transect Line */}
                          <line
                            x1={toX(transect.x1)}
                            y1={toY(transect.y1)}
                            x2={toX(transect.x2)}
                            y2={toY(transect.y2)}
                            stroke={PUB_COLORS.claret}
                            strokeWidth={2.5}
                            strokeDasharray="6 3"
                          />
                          <circle cx={toX(transect.x1)} cy={toY(transect.y1)} r={6} fill={PUB_COLORS.claret} stroke="#fff" strokeWidth={1.5} />
                          <text x={toX(transect.x1) - 10} y={toY(transect.y1) - 8} className="fill-[#9f1d35] text-[11px] font-mono font-bold">A</text>
                          <circle cx={toX(transect.x2)} cy={toY(transect.y2)} r={6} fill={PUB_COLORS.prussian} stroke="#fff" strokeWidth={1.5} />
                          <text x={toX(transect.x2) + 8} y={toY(transect.y2) - 8} className="fill-[#1d4e89] text-[11px] font-mono font-bold">A′</text>

                          {/* Well Markers */}
                          {voronoiWells.map((w, idx) => (
                            <g key={w.id}>
                              <circle
                                cx={toX(w.xM)}
                                cy={toY(w.yM)}
                                r={4.5}
                                fill={VORONOI_PALETTE[idx % VORONOI_PALETTE.length]}
                                stroke="#fff"
                                strokeWidth={1.3}
                              />
                              <text
                                x={toX(w.xM)}
                                y={toY(w.yM) - 7}
                                textAnchor="middle"
                                className="fill-[#18181b] text-[9px] font-mono font-bold"
                              >
                                {w.label}
                              </text>
                            </g>
                          ))}

                          <rect x={ox} y={oy} width={pw} height={ph} fill="none" stroke="#524d46" strokeWidth={1.2} />
                          <text x={ox + pw / 2} y={264} textAnchor="middle" className="fill-[#524d46] dark:fill-[#a8a298] text-[10px] font-mono">
                            Easting X (0–320 m) · Click Set A / Set A′ to Reposition Slice
                          </text>
                        </>
                      );
                    })()}
                  </svg>
                </EditorialFigure>
              </div>

              <div className="xl:col-span-5">
                <EditorialFigure
                  kicker="Figure S.3b · A–A′ Cross-Section Profile"
                  title="Extracted A–A′ Concentration & Head Profile"
                  subtitle="Dual profile showing interpolated contaminant concentration and potentiometric head along slice A–A′."
                  sourceNote={`Telluris CLM Transect Profile Extractor · ${site.name}`}
                  methodNote={`25-node IDW cross-section extraction (${voronoiRes.transectLengthM.toFixed(0)} m); Receipt ${receipt}.`}
                  exportFilename={`telluris-transect-profile-${site.id}`}
                  receipt={receipt}
                >
                  <svg viewBox="0 0 320 275" className="w-full h-auto">
                    {(() => {
                      const padL = 42;
                      const padR = 20;
                      const padT = 20;
                      const padB = 38;
                      const pw = 320 - padL - padR;
                      const ph = 275 - padT - padB;
                      const maxC = Math.max(5, voronoiRes.transectPeakConcUgL * 1.15);
                      const maxD = Math.max(1, voronoiRes.transectLengthM);
                      const pts = voronoiRes.transectProfile
                        .map((pt) => `${(padL + (pt.distM / maxD) * pw).toFixed(1)},${(padT + ph - (pt.concUgL / maxC) * ph).toFixed(1)}`)
                        .join(' ');
                      const areaPts = `${padL},${padT + ph} ${pts} ${padL + pw},${padT + ph}`;
                      return (
                        <>
                          <polygon points={areaPts} fill={PUB_COLORS.claret} fillOpacity={0.18} />
                          <polyline points={pts} fill="none" stroke={PUB_COLORS.claret} strokeWidth={2.3} />
                          <line x1={padL} y1={padT} x2={padL} y2={padT + ph} stroke="#524d46" />
                          <line x1={padL} y1={padT + ph} x2={padL + pw} y2={padT + ph} stroke="#524d46" />
                          <text x={padL - 5} y={padT + 8} textAnchor="end" className="fill-[#645f57] dark:fill-[#9c968d] text-[9px] font-mono">
                            {maxC.toFixed(0)}
                          </text>
                          <text x={padL - 5} y={padT + ph} textAnchor="end" className="fill-[#645f57] dark:fill-[#9c968d] text-[9px] font-mono">
                            0
                          </text>
                          <text x={padL} y={padT + ph + 15} className="fill-[#9f1d35] text-[10px] font-mono font-bold">A (0 m)</text>
                          <text x={padL + pw} y={padT + ph + 15} textAnchor="end" className="fill-[#1d4e89] text-[10px] font-mono font-bold">
                            A′ ({maxD.toFixed(0)} m)
                          </text>
                          <text x={padL + pw / 2} y={266} textAnchor="middle" className="fill-[#524d46] dark:fill-[#a8a298] text-[9.5px] font-mono">
                            Distance Along Transect (m) · C ({site.gwUnit})
                          </text>
                        </>
                      );
                    })()}
                  </svg>
                </EditorialFigure>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: EXCAVATION DEWATERING & GEOTECHNICAL SOLVER ==================== */}
      {tab === 'dewatering' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-4 space-y-3 text-xs">
              <h2 className="font-mono uppercase tracking-wider font-bold text-[#18181b] dark:text-[#f3f1ec]">
                Excavation Geometry, Sheet-Piling &amp; Clay Settlement
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ['excavationLengthM', 'Base Length (m)', 1],
                    ['excavationWidthM', 'Base Width (m)', 1],
                    ['excavationDepthM', 'Excav. Depth (m)', 0.5],
                    ['batterSlopeHPerV', 'Batter (H:1V)', 0.25],
                    ['initialWaterTableDepthM', 'Initial WT Depth (m)', 0.2],
                    ['kMDay', 'Aquifer K (m/d)', 0.5],
                    ['sheetPileCutoffPct', 'Sheet-Pile Cutoff (%)', 5],
                    ['adjacentBldgDistM', 'Adjacent Bldg Dist (m)', 2],
                    ['clayLayerThicknessM', 'Compressible Clay (m)', 0.5],
                    ['compressionIndexCc', 'Clay C_c (-)', 0.02],
                    ['swellFactor', 'Bulking Swell Factor', 0.05],
                    ['disposalRatePerTonne', `Tipping (${jurisdiction.currency}/t)`, 10],
                  ] as const
                ).map(([key, label, step]) => (
                  <label key={key} className="space-y-1">
                    <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">{label}</span>
                    <input
                      type="number"
                      step={step}
                      value={dewaterParams[key]}
                      onChange={(e) =>
                        setDewaterParams((p) => ({ ...p, [key]: Math.max(0, Number(e.target.value) || 0) }))
                      }
                      className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                    />
                  </label>
                ))}
              </div>
              {onPushBoqItem && (
                <button
                  type="button"
                  onClick={() =>
                    onPushBoqItem({
                      category: 'Remediation CapEx',
                      description: `Excavation, Dewatering (${dewaterRes.wellpointCount} wellpoints) & Disposal (${dewaterRes.truckLoads} loads)`,
                      quantity: Math.round(dewaterRes.excavatedTonnes),
                      unit: 't',
                      unitRate: Math.round(dewaterRes.earthworksAndDisposalCost / Math.max(1, dewaterRes.excavatedTonnes)),
                    })
                  }
                  className="w-full py-2 px-3 rounded bg-[#0f766e] text-white font-semibold hover:opacity-90"
                >
                  Push Earthworks &amp; Disposal ({jurisdiction.currency} {(dewaterRes.earthworksAndDisposalCost / 1000).toFixed(0)}k) to BoQ
                </button>
              )}
            </div>

            {!focusedMode && (
              <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-3.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d] mb-1.5">
                  Dupuit–Thiem Inflow &amp; Terzaghi 1D Settlement
                </div>
                <MathEquation
                  latex={String.raw`Q = \frac{\pi K (H_0^2 - h_w^2)}{\ln(R_0 / r_{\text{eq}})}, \qquad \Delta H = \frac{C_c H_c}{1 + e_0}\log_{10}\!\left(\frac{\sigma'_0 + \gamma_w \Delta h}{\sigma'_0}\right)`}
                  displayMode
                  equationNumber="(Eq. S.4)"
                />
              </div>
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <FormulaInspectorCard
                label="Design Dewatering Flow"
                value={`${dewaterRes.designInflowM3Day.toFixed(0)} m³/d`}
                sublabel="Sheet-pile attenuated pit inflow"
                formulaExpr="Q_{\text{des}} = Q_{\text{Dupuit}}\cdot (1 - \eta_{\text{sheet}})"
                inputs={[
                  { symbol: 'N_wp', label: 'Wellpoint Ring', value: `${dewaterRes.wellpointCount} pts` },
                  { symbol: 'P_vac', label: 'Vacuum Pump', value: `${dewaterRes.vacuumPumpKw.toFixed(1)} kW` },
                ]}
                sensitivityDriver="Aquifer K, drawdown depth & sheet-pile toe cutoff"
                sourceModel="Dupuit-Thiem Dewatering"
              />
              <FormulaInspectorCard
                label="Adjacent Settlement"
                value={`${dewaterRes.settlementMm.toFixed(1)} mm`}
                sublabel="Terzaghi 1D clay consolidation"
                valueClassName={dewaterRes.settlementMm <= 15 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}
                formulaExpr="\Delta H = \frac{C_c H_c}{1+e_0}\log_{10}\!\left(1 + \frac{\Delta\sigma'}{\sigma'_0}\right)"
                inputs={[
                  { symbol: 'Δh', label: 'Bldg Drawdown', value: `${dewaterRes.drawdownAtBldgM.toFixed(2)} m` },
                  { symbol: 'β', label: 'Angular Tilt', value: `1 : ${dewaterRes.angularDistortionRatio}` },
                ]}
                sensitivityDriver="Compressible clay thickness & sheet-pile cutoff %"
                sourceModel="Terzaghi 1D Consolidation"
              />
              <FormulaInspectorCard
                label="Excavation & Haulage"
                value={`${dewaterRes.truckLoads.toLocaleString()} loads`}
                sublabel="Bulked cut-fill truck fleet"
                formulaExpr="N_{\text{trucks}} = \lceil V_{\text{bank}} F_{\text{swell}} / V_{\text{cap}} \rceil"
                inputs={[
                  { symbol: 'V_b', label: 'Bank Volume', value: `${Math.round(dewaterRes.bankVolumeM3).toLocaleString()} m³` },
                  { symbol: 'V_l', label: 'Loose Volume', value: `${Math.round(dewaterRes.looseVolumeM3).toLocaleString()} m³` },
                ]}
                sensitivityDriver="Batter slope H:V & soil bulking swell factor"
                sourceModel="Earthworks Cut-Fill Solver"
              />
              <FormulaInspectorCard
                label="Earthworks + Tipping"
                value={`${jurisdiction.currency} ${(dewaterRes.earthworksAndDisposalCost / 1000).toFixed(0)}k`}
                sublabel="Excavation, haul & landfill gate fee"
                valueClassName="text-[#b91c1c] dark:text-[#f87171]"
                formulaExpr="C_{\text{tot}} = V_{\text{loose}} c_{\text{haul}} + M_t c_{\text{tip}}"
                inputs={[
                  { symbol: 'M_t', label: 'Total Mass', value: `${Math.round(dewaterRes.excavatedTonnes).toLocaleString()} t` },
                  { symbol: 'Flag', label: 'Status', value: dewaterRes.settlementStatus },
                ]}
                sensitivityDriver="Landfill tipping tariff & excavation volume"
                sourceModel="Earthworks CapEx Estimator"
              />
            </div>

            <EditorialFigure
              kicker="Figure S.4 · Dewatering Cone & Consolidation Settlement"
              title="Dewatering Cone of Depression & Terzaghi Consolidation Settlement vs. Distance"
              subtitle={`Sichardt influence radius R₀ = ${dewaterRes.sichardtRadiusM.toFixed(0)} m. Adjacent structure at ${dewaterParams.adjacentBldgDistM} m experiences ${dewaterRes.settlementMm.toFixed(1)} mm settlement (${dewaterRes.settlementStatus}).`}
              sourceNote={`Telluris CLM Geotechnical Dewatering Solver · ${site.name}`}
              methodNote={`Dupuit-Thiem unconfined flow + Terzaghi 1D consolidation; Receipt ${receipt}.`}
              exportFilename={`telluris-dewatering-settlement-${site.id}`}
              receipt={receipt}
            >
              <svg viewBox="0 0 640 280" className="w-full h-auto">
                {(() => {
                  const padL = 52;
                  const padR = 54;
                  const padT = 22;
                  const padB = 40;
                  const pw = 640 - padL - padR;
                  const ph = 280 - padT - padB;
                  const maxDist = 120;
                  const maxDd = Math.max(1, dewaterRes.requiredDrawdownM * 1.15);
                  const maxSet = Math.max(25, ...dewaterRes.drawdownProfile.map((d) => d.settlementMm * 1.2));

                  const ddPts = dewaterRes.drawdownProfile
                    .map((d) => `${(padL + (d.distM / maxDist) * pw).toFixed(1)},${(padT + ph - (d.drawdownM / maxDd) * ph).toFixed(1)}`)
                    .join(' ');
                  const setPts = dewaterRes.drawdownProfile
                    .map((d) => `${(padL + (d.distM / maxDist) * pw).toFixed(1)},${(padT + ph - (d.settlementMm / maxSet) * ph).toFixed(1)}`)
                    .join(' ');
                  const bldgX = padL + (Math.min(maxDist, dewaterParams.adjacentBldgDistM) / maxDist) * pw;

                  return (
                    <>
                      <line x1={padL} y1={padT} x2={padL} y2={padT + ph} stroke="#524d46" />
                      <line x1={padL + pw} y1={padT} x2={padL + pw} y2={padT + ph} stroke="#524d46" />
                      <line x1={padL} y1={padT + ph} x2={padL + pw} y2={padT + ph} stroke="#524d46" />

                      {/* 15 mm settlement advisory threshold */}
                      <line
                        x1={padL}
                        y1={padT + ph - (15 / maxSet) * ph}
                        x2={padL + pw}
                        y2={padT + ph - (15 / maxSet) * ph}
                        stroke={PUB_COLORS.gold}
                        strokeDasharray="4 3"
                      />
                      <text x={padL + pw - 4} y={padT + ph - (15 / maxSet) * ph - 4} textAnchor="end" className="fill-[#b45309] text-[9.5px] font-mono">
                        15 mm Structural Advisory
                      </text>

                      {/* Adjacent Building Vertical Marker */}
                      <line x1={bldgX} y1={padT} x2={bldgX} y2={padT + ph} stroke={PUB_COLORS.claret} strokeDasharray="3 2" strokeWidth={1.3} />
                      <text x={bldgX + 4} y={padT + 14} className="fill-[#9f1d35] text-[10px] font-mono font-bold">
                        Adj. Bldg ({dewaterParams.adjacentBldgDistM} m)
                      </text>

                      <polyline points={ddPts} fill="none" stroke={PUB_COLORS.prussian} strokeWidth={2.5} />
                      <polyline points={setPts} fill="none" stroke={PUB_COLORS.claret} strokeWidth={2.5} strokeDasharray="6 3" />

                      <text x={padL - 8} y={padT + 6} textAnchor="end" className="fill-[#1d4e89] text-[10px] font-mono">{maxDd.toFixed(1)} m</text>
                      <text x={padL + pw + 8} y={padT + 6} className="fill-[#9f1d35] text-[10px] font-mono">{maxSet.toFixed(0)} mm</text>
                      <text x={padL + pw / 2} y={268} textAnchor="middle" className="fill-[#524d46] dark:fill-[#a8a298] text-[10.5px] font-mono">
                        Distance from Excavation Edge (0 to 120 m) · Solid Blue = Drawdown (m) · Dashed Red = Settlement (mm)
                      </text>
                    </>
                  );
                })()}
              </svg>
            </EditorialFigure>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: LANDFILL GAS (LandGEM) & SUB-SLAB DEPRESSURIZATION ==================== */}
      {tab === 'landfill_gas' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-4 space-y-3 text-xs">
              <h2 className="font-mono uppercase tracking-wider font-bold text-[#18181b] dark:text-[#f3f1ec]">
                LandGEM Waste Inventory &amp; Sub-Slab Blower Sizing
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ['wasteMassTonnes', 'Waste Mass (t)', 20000],
                    ['fillDurationYears', 'Fill Period (yr)', 1],
                    ['decayConstantK_yr', 'Decay k (1/yr)', 0.005],
                    ['potentialL0_m3Tonne', 'L₀ (m³ CH₄/t)', 5],
                    ['methaneSharePct', 'CH₄ Share (%)', 2],
                    ['barometricDropPa', 'Storm ΔP (Pa)', 200],
                    ['vadoseThicknessM', 'Vadose Cover (m)', 0.5],
                    ['subSlabAreaM2', 'Building Slab (m²)', 100],
                    ['targetSubSlabVacuumPa', 'Target Vacuum (Pa)', 2],
                    ['subSlabRoiM', 'Suction ROI (m)', 1],
                  ] as const
                ).map(([key, label, step]) => (
                  <label key={key} className="space-y-1">
                    <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">{label}</span>
                    <input
                      type="number"
                      step={step}
                      value={lfgParams[key]}
                      onChange={(e) =>
                        setLfgParams((p) => ({ ...p, [key]: Math.max(0.001, Number(e.target.value) || 0) }))
                      }
                      className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                    />
                  </label>
                ))}
              </div>
            </div>

            {!focusedMode && (
              <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-3.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d] mb-1.5">
                  US EPA LandGEM First-Order Gas Generation &amp; Barometric Darcy Flux
                </div>
                <MathEquation
                  latex={String.raw`Q_{\text{CH}_4}(t) = \sum_{i=1}^{n}\sum_{j=0.1}^{1} k L_0 \left(\frac{M_i}{10}\right) e^{-k t_{ij}}, \qquad q_g = \frac{k_g}{\mu_g}\frac{\Delta P_{\text{baro}}}{L_v}`}
                  displayMode
                  equationNumber="(Eq. S.5)"
                />
              </div>
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <FormulaInspectorCard
                label="Peak Total LFG Flow"
                value={`${lfgRes.peakTotalLfgM3Hr.toFixed(0)} m³/hr`}
                sublabel="Peak landfill gas generation"
                formulaExpr="Q_{\text{LFG}} = \frac{Q_{\text{CH}_4}}{f_{\text{CH}_4}}"
                inputs={[
                  { symbol: 't_pk', label: 'Peak Year', value: `Year ${lfgRes.peakYear}` },
                  { symbol: 'MW', label: 'Flare Thermal Duty', value: `${lfgRes.flareThermalMw.toFixed(2)} MW_th` },
                ]}
                sensitivityDriver="Total waste mass, methane potential L₀ & decay constant k"
                sourceModel="US EPA LandGEM v3.02"
              />
              <FormulaInspectorCard
                label="Sub-Slab CH₄ & LEL"
                value={`${lfgRes.lelFractionPct.toFixed(0)}% LEL`}
                sublabel="Barometric pumping methane surge"
                valueClassName={lfgRes.lelFractionPct < 10 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}
                formulaExpr="\%\text{LEL} = \frac{\text{CH}_4\%}{5.0\%} \times 100\%"
                inputs={[
                  { symbol: 'CH₄', label: 'Sub-Slab CH₄', value: `${lfgRes.predictedSubSlabCh4Pct.toFixed(2)}% v/v` },
                  { symbol: 'Risk', label: 'Risk Tier', value: lfgRes.explosiveRiskStatus },
                ]}
                sensitivityDriver="Barometric pressure drop ΔP & soil gas permeability k_g"
                sourceModel="Barometric Advection Screen"
              />
              <FormulaInspectorCard
                label="SSD Blower Sizing"
                value={`${lfgRes.ssdSuctionPoints} pts · ${lfgRes.ssdBlowerPowerKw.toFixed(1)} kW`}
                sublabel="Active sub-slab depressurization"
                formulaExpr="N_{\text{pts}} = \left\lceil \frac{A_{\text{slab}}}{0.72\pi R_{\text{OI}}^2} \right\rceil"
                inputs={[
                  { symbol: 'Q_ssd', label: 'Total Blower Flow', value: `${lfgRes.ssdBlowerFlowM3Hr.toFixed(0)} m³/hr` },
                  { symbol: 'ΔP', label: 'Sub-Slab Vacuum', value: `${lfgParams.targetSubSlabVacuumPa} Pa` },
                ]}
                sensitivityDriver="Building footprint area & sub-slab gravel ROI"
                sourceModel="ITRC/EPA SSD Design Guide"
              />
              <FormulaInspectorCard
                label="Flare CO₂e Credit"
                value={`${(lfgRes.annualCo2eMitigatedTonnes / 1000).toFixed(1)}k t/yr`}
                sublabel="Abated methane greenhouse gases"
                valueClassName="text-[#0f766e] dark:text-[#34d399]"
                formulaExpr="\text{CO}_{2e} = M_{\text{CH}_4}\cdot \text{GWP}_{100}\cdot \eta_{\text{cap}}"
                inputs={[{ symbol: 'q_g', label: 'Baro. Gas Flux', value: `${lfgRes.advectiveSoilGasFluxM3M2Day.toFixed(2)} m³/m²·d` }]}
                sensitivityDriver="Gas collection capture efficiency & CH₄ GWP100"
                sourceModel="IPCC AR5 GWP100 (28)"
              />
            </div>

            <EditorialFigure
              kicker="Figure S.5 · LandGEM 40-Year Gas Generation"
              title="40-Year US EPA LandGEM Methane & Total Landfill Gas Generation Curve"
              subtitle={`Peak generation occurs at Year ${lfgRes.peakYear} (${lfgRes.peakCh4M3Hr.toFixed(0)} m³/hr CH₄; ${lfgRes.peakTotalLfgM3Hr.toFixed(0)} m³/hr total LFG).`}
              sourceNote={`Telluris CLM Landfill Gas & SSD Suite · ${site.name}`}
              methodNote={`US EPA LandGEM v3.02 first-order exponential decay (0.1-yr increments); Receipt ${receipt}.`}
              exportFilename={`telluris-landgem-curve-${site.id}`}
              receipt={receipt}
            >
              <svg viewBox="0 0 640 275" className="w-full h-auto">
                {(() => {
                  const padL = 56;
                  const padR = 24;
                  const padT = 20;
                  const padB = 38;
                  const pw = 640 - padL - padR;
                  const ph = 275 - padT - padB;
                  const maxQ = Math.max(50, lfgRes.peakTotalLfgM3Hr * 1.15);
                  const lfgPts = lfgRes.generationCurve
                    .map((d) => `${(padL + ((d.year - 1) / 39) * pw).toFixed(1)},${(padT + ph - (d.totalLfgM3Hr / maxQ) * ph).toFixed(1)}`)
                    .join(' ');
                  const ch4Pts = lfgRes.generationCurve
                    .map((d) => `${(padL + ((d.year - 1) / 39) * pw).toFixed(1)},${(padT + ph - (d.ch4M3Hr / maxQ) * ph).toFixed(1)}`)
                    .join(' ');
                  return (
                    <>
                      <polygon
                        points={`${padL},${padT + ph} ${ch4Pts} ${padL + pw},${padT + ph}`}
                        fill={PUB_COLORS.teal}
                        fillOpacity={0.18}
                      />
                      <polyline points={lfgPts} fill="none" stroke={PUB_COLORS.prussian} strokeWidth={2.4} />
                      <polyline points={ch4Pts} fill="none" stroke={PUB_COLORS.teal} strokeWidth={2.4} />
                      <line x1={padL} y1={padT} x2={padL} y2={padT + ph} stroke="#524d46" />
                      <line x1={padL} y1={padT + ph} x2={padL + pw} y2={padT + ph} stroke="#524d46" />
                      <text x={padL - 8} y={padT + 8} textAnchor="end" className="fill-[#645f57] dark:fill-[#9c968d] text-[10px] font-mono">
                        {maxQ.toFixed(0)} m³/h
                      </text>
                      <text x={padL - 8} y={padT + ph} textAnchor="end" className="fill-[#645f57] dark:fill-[#9c968d] text-[10px] font-mono">
                        0
                      </text>
                      <text x={padL + pw / 2} y={264} textAnchor="middle" className="fill-[#524d46] dark:fill-[#a8a298] text-[10.5px] font-mono">
                        Landfill Age (Years 1–40) · Blue = Total LFG (m³/hr) · Teal = Methane CH₄ (m³/hr)
                      </text>
                    </>
                  );
                })()}
              </svg>
            </EditorialFigure>
          </div>
        </div>
      )}

      {/* ==================== TAB 6: PLUME MASS FLUX TRANSECT & PFAS SAFF / SCWO ==================== */}
      {tab === 'mass_flux_saff' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-mono uppercase tracking-wider font-bold text-[#18181b] dark:text-[#f3f1ec]">
                  Transect Panels &amp; SAFF / SCWO Train
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setSaffParams((p) => ({
                      ...p,
                      panels: [
                        ...p.panels,
                        {
                          id: `tp-${Date.now().toString(36)}`,
                          wellLabel: `TR-${p.panels.length + 1}`,
                          widthM: 15,
                          thicknessM: 7,
                          kMDay: 5.5,
                          concUgL: 12,
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] hover:border-[#0f766e]"
                >
                  <Plus className="w-3 h-3" /> Panel
                </button>
              </div>

              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {saffParams.panels.map((pan) => (
                  <div
                    key={pan.id}
                    className="grid grid-cols-12 gap-1.5 items-center p-1.5 rounded border border-[#e2dcd2] dark:border-[#2c2c2c] bg-white dark:bg-[#121212]"
                  >
                    <span className="col-span-3 font-mono font-semibold truncate">{pan.wellLabel}</span>
                    <input
                      type="number"
                      step="1"
                      value={pan.widthM}
                      title="Width (m)"
                      onChange={(e) =>
                        setSaffParams((p) => ({
                          ...p,
                          panels: p.panels.map((x) => (x.id === pan.id ? { ...x, widthM: Number(e.target.value) || 5 } : x)),
                        }))
                      }
                      className="col-span-2 px-1 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] font-mono text-right"
                    />
                    <input
                      type="number"
                      step="0.5"
                      value={pan.kMDay}
                      title="K (m/d)"
                      onChange={(e) =>
                        setSaffParams((p) => ({
                          ...p,
                          panels: p.panels.map((x) => (x.id === pan.id ? { ...x, kMDay: Number(e.target.value) || 1 } : x)),
                        }))
                      }
                      className="col-span-3 px-1 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] font-mono text-right"
                    />
                    <input
                      type="number"
                      step="1"
                      value={pan.concUgL}
                      title="Conc (ug/L)"
                      onChange={(e) =>
                        setSaffParams((p) => ({
                          ...p,
                          panels: p.panels.map((x) => (x.id === pan.id ? { ...x, concUgL: Number(e.target.value) || 0 } : x)),
                        }))
                      }
                      className="col-span-3 px-1 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] font-mono text-right"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSaffParams((p) => ({
                          ...p,
                          panels: p.panels.length > 2 ? p.panels.filter((x) => x.id !== pan.id) : p.panels,
                        }))
                      }
                      className="col-span-1 text-[#8c867e] hover:text-[#b91c1c]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#e2dcd2] dark:border-[#2a2a2a]">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">SAFF Feed Flow (m³/d)</span>
                  <input
                    type="number"
                    step={20}
                    value={saffParams.saffFeedFlowM3Day}
                    onChange={(e) =>
                      setSaffParams((p) => ({ ...p, saffFeedFlowM3Day: Math.max(10, Number(e.target.value) || 100) }))
                    }
                    className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">SAFF Stages (1–4)</span>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={saffParams.saffStages}
                    onChange={(e) =>
                      setSaffParams((p) => ({ ...p, saffStages: Math.max(1, Math.min(4, Number(e.target.value) || 3)) }))
                    }
                    className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Vol. Reduction (VRR×)</span>
                  <input
                    type="number"
                    step={200}
                    value={saffParams.enrichmentFactor}
                    onChange={(e) =>
                      setSaffParams((p) => ({ ...p, enrichmentFactor: Math.max(200, Number(e.target.value) || 2000) }))
                    }
                    className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Influent PFOS (µg/L)</span>
                  <input
                    type="number"
                    step={1}
                    value={saffParams.influentPfosUgL}
                    onChange={(e) =>
                      setSaffParams((p) => ({ ...p, influentPfosUgL: Math.max(0.1, Number(e.target.value) || 10) }))
                    }
                    className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] font-mono"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {onPushMassDischarge && (
                  <button
                    type="button"
                    onClick={() =>
                      onPushMassDischarge(saffRes.totalMassDischargeGDay, saffRes.fluxAveragedConcUgL)
                    }
                    className="flex-1 py-1.5 px-2.5 rounded bg-[#1d4e89] text-white font-semibold hover:opacity-90"
                  >
                    Couple M_d ({saffRes.totalMassDischargeGDay.toFixed(1)} g/d)
                  </button>
                )}
                {onPushBoqItem && (
                  <button
                    type="button"
                    onClick={() =>
                      onPushBoqItem({
                        category: 'Remediation CapEx',
                        description: `PFAS SAFF (${saffParams.saffStages}-Stage) + SCWO Destruction Annual O&M`,
                        quantity: 1,
                        unit: 'yr',
                        unitRate: Math.round(saffRes.annualOpexCost),
                      })
                    }
                    className="flex-1 py-1.5 px-2.5 rounded bg-[#0f766e] text-white font-semibold hover:opacity-90"
                  >
                    Push SAFF+SCWO to BoQ
                  </button>
                )}
              </div>
            </div>

            {!focusedMode && (
              <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#171717] p-3.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d] mb-1.5">
                  Transect Mass Discharge &amp; SAFF Multi-Stage Enrichment
                </div>
                <MathEquation
                  latex={String.raw`M_d = \sum_{j=1}^{n} C_j K_j i_h A_j, \qquad C_{\text{eff}} = C_{\text{in}}(1 - \eta_s)^{N_s}, \qquad Q_{\text{foam}} = \frac{Q_{\text{feed}}}{\text{VRR}}`}
                  displayMode
                  equationNumber="(Eq. S.6)"
                />
              </div>
            )}
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <FormulaInspectorCard
                label="Total Mass Discharge"
                value={`${saffRes.totalMassDischargeGDay.toFixed(1)} g/d`}
                sublabel="Integrated transect plume flux"
                valueClassName="text-[#b91c1c] dark:text-[#f87171]"
                formulaExpr="M_d = \sum_{j=1}^{n} C_j K_j i A_j"
                inputs={[
                  { symbol: 'M_yr', label: 'Annual Discharge', value: `${saffRes.totalMassDischargeKgYr.toFixed(1)} kg/yr` },
                  { symbol: 'C_flux', label: 'Flux-Avg Conc', value: `${saffRes.fluxAveragedConcUgL.toFixed(1)} µg/L` },
                ]}
                sensitivityDriver="High-K core hydraulic conductivity & concentration"
                sourceModel="ITRC Mass Flux Transect"
              />
              <FormulaInspectorCard
                label="Top 25% Area Flux"
                value={`${saffRes.top20PctAreaFluxSharePct.toFixed(0)}%`}
                sublabel="80/20 high-flux core share"
                valueClassName="text-[#0f766e] dark:text-[#34d399]"
                formulaExpr="f_{\text{core}} = \frac{\sum_{j \in \text{top }25\%} M_{d,j}}{M_d}"
                inputs={[{ symbol: 'Q_gw', label: 'GW Discharge Q', value: `${saffRes.totalGroundwaterFluxM3Day.toFixed(0)} m³/d` }]}
                sensitivityDriver="Spatial permeability heterogeneity across transect"
                sourceModel="High-K Flux Dominance"
              />
              <FormulaInspectorCard
                label="SAFF Effluent PFOS"
                value={`${saffRes.saffEffluentPfosUgL.toFixed(3)} µg/L`}
                sublabel="Post-SAFF multi-stage permeate"
                valueClassName="text-[#0f766e] dark:text-[#34d399]"
                formulaExpr="C_{\text{eff}} = C_{\text{in}}(1 - \eta_s)^{N_s}"
                inputs={[
                  { symbol: 'PFOA', label: 'Effluent PFOA', value: `${saffRes.saffEffluentPfoaUgL.toFixed(3)} µg/L` },
                  { symbol: 'PFBA', label: 'Effluent PFBA', value: `${saffRes.saffEffluentPfbaUgL.toFixed(2)} µg/L` },
                ]}
                sensitivityDriver="Number of SAFF foaming stages & PFAS chain length"
                sourceModel="PFAS Foam Fractionation"
              />
              <FormulaInspectorCard
                label="SCWO Concentrate & Cost"
                value={`${jurisdiction.currency} ${saffRes.unitTreatmentCostPerM3.toFixed(2)}/m³`}
                sublabel="Combined SAFF + SCWO unit OpEx"
                formulaExpr="c_{\text{unit}} = \frac{\text{OpEx}_{\text{day}}}{Q_{\text{feed}}}"
                inputs={[
                  { symbol: 'Q_f', label: 'Foamate Feed', value: `${saffRes.foamateConcentrateLDay.toFixed(1)} L/d` },
                  { symbol: 'NaOH', label: 'NaOH Scrubber', value: `${saffRes.causticNaohKgDay.toFixed(2)} kg/d` },
                ]}
                sensitivityDriver="Volume reduction ratio (VRR) & SCWO specific kWh/m³"
                sourceModel="SCWO Thermal Destruction"
              />
            </div>

            <EditorialFigure
              kicker="Figure S.6 · Mass Flux Transect & PFAS SAFF/SCWO"
              title="Transect Panel Mass-Flux Distribution & PFAS Chain-Length SAFF Removal"
              subtitle={`Top 25% cross-section area carries ${saffRes.top20PctAreaFluxSharePct.toFixed(0)}% of plume mass discharge — target high-K core for precision remediation.`}
              sourceNote={`Telluris CLM Mass Flux & SAFF/SCWO Engine · ${site.name}`}
              methodNote={`ITRC Mass Flux Transect (2010) + multi-stage SAFF/SCWO balance; Receipt ${receipt}.`}
              exportFilename={`telluris-mass-flux-saff-${site.id}`}
              receipt={receipt}
            >
              <svg viewBox="0 0 600 265" className="w-full h-auto">
                {(() => {
                  const padL = 48;
                  const padT = 22;
                  const ph = 185;
                  const maxF = Math.max(1, ...saffRes.panelOutputs.map((p) => p.massFluxGDay));
                  const barW = Math.min(72, (520 / Math.max(1, saffRes.panelOutputs.length)) * 0.68);
                  const stepX = 520 / Math.max(1, saffRes.panelOutputs.length);

                  return (
                    <>
                      <line x1={padL} y1={padT} x2={padL} y2={padT + ph} stroke="#524d46" />
                      <line x1={padL} y1={padT + ph} x2={padL + 525} y2={padT + ph} stroke="#524d46" />
                      {saffRes.panelOutputs.map((po, idx) => {
                        const bh = (po.massFluxGDay / maxF) * (ph - 12);
                        const bx = padL + idx * stepX + (stepX - barW) / 2;
                        const by = padT + ph - bh;
                        return (
                          <g key={po.id}>
                            <rect
                              x={bx}
                              y={by}
                              width={barW}
                              height={bh}
                              rx={2}
                              fill={po.sharePct >= 30 ? PUB_COLORS.claret : PUB_COLORS.prussian}
                              fillOpacity={0.85}
                            />
                            <text x={bx + barW / 2} y={by - 5} textAnchor="middle" className="fill-[#18181b] dark:fill-[#f3f1ec] text-[10px] font-mono font-bold">
                              {po.massFluxGDay.toFixed(1)} g/d ({po.sharePct.toFixed(0)}%)
                            </text>
                            <text x={bx + barW / 2} y={padT + ph + 16} textAnchor="middle" className="fill-[#524d46] dark:fill-[#a8a298] text-[9.5px] font-mono">
                              {po.wellLabel}
                            </text>
                          </g>
                        );
                      })}
                      <text x={padL + 260} y={252} textAnchor="middle" className="fill-[#524d46] dark:fill-[#a8a298] text-[10px] font-mono">
                        SAFF ({saffParams.saffStages}-Stage) + SCWO Mineralization: {saffRes.scwoDestructionEffPct}% C–F Destruction · {saffRes.scwoEnergyKwhDay.toFixed(1)} kWh/d SCWO
                      </text>
                    </>
                  );
                })()}
              </svg>
            </EditorialFigure>
          </div>
        </div>
      )}
    </div>
  );
};

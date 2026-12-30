import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Compass,
  Droplets,
  Flame,
  FlaskConical,
  Leaf,
  Network,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  computeDomenicoPlume,
  computeSslDaf,
  computeThermalAndAirSparging,
  evaluateWaterSample,
  getDefaultDomenicoParams,
  getDefaultHydrochemSamples,
  getDefaultSslDafParams,
  getDefaultThermalAsParams,
  type DomenicoParams,
  type SslDafParams,
  type ThermalAsParams,
  type WaterSampleIons,
} from '../models/geochemFateAndThermal';
import {
  computeEraAssessment,
  computeGsrFootprint,
  computeHydraulicGradient,
  computeLtmoOptimization,
  getDefaultEraParams,
  getDefaultGsrParams,
  getDefaultLtmoWells,
  getDefaultWellHeads,
  type EraParams,
  type GsrParams,
  type GsrRemedyId,
  type LtmoWellRecord,
  type WellHeadObservation,
} from '../models/sustainabilityEcoLtmoGradient';
import type { BoqPushPayload } from './SubsurfaceGeochemTabs';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { FormulaInspectorCard } from './FormulaInspectorCard';
import { MathEquation } from './MathEquation';

export type GeochemGsrTab =
  | 'domenico'
  | 'piper'
  | 'ssl_daf'
  | 'thermal_as'
  | 'gsr'
  | 'ltmo'
  | 'gradient'
  | 'era';

interface GeochemSustainabilityModuleProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  initialTab?: GeochemGsrTab;
  focusedMode?: boolean;
  coupledAquiferK?: { kMDay: number; tM2Day: number; sourceLabel: string } | null;
  coupledGradient?: { gradientI: number; bearingDeg: number; compass: string; sourceLabel: string } | null;
  importedWellHeads?: WellHeadObservation[] | null;
  importedIonSamples?: WaterSampleIons[] | null;
  onPushGradient?: (gradientI: number, bearingDeg: number, compass: string, sourceLabel: string) => void;
  onPushPlumeLength?: (plumeLengthM: number) => void;
  onPushGsrCarbon?: (totalTco2e: number, remedyLabel: string, shadowCost: number) => void;
  onPushLtmoSavings?: (tenYrSavings: number, droppedWells: number) => void;
  onPushBoqItem?: (item: BoqPushPayload) => void;
  onOpenFieldDeliverables?: (tab: 'borehole_log' | 'hydrograph' | 'calc_brief' | 'batch_drop') => void;
}

const HEAT_STOPS = ['#f6f2e8', '#e8d4a2', '#df9b56', '#c24c3e', '#7e1d36'];

function heatColor(ratio: number): string {
  const r = Math.max(0, Math.min(1, ratio));
  const idx = Math.min(HEAT_STOPS.length - 1, Math.floor(r * HEAT_STOPS.length));
  return HEAT_STOPS[idx];
}

export const GeochemSustainabilityModule: React.FC<GeochemSustainabilityModuleProps> = ({
  site,
  jurisdiction,
  receipt,
  initialTab = 'domenico',
  focusedMode = false,
  coupledAquiferK = null,
  coupledGradient = null,
  importedWellHeads = null,
  importedIonSamples = null,
  onPushGradient,
  onPushPlumeLength,
  onPushGsrCarbon,
  onPushLtmoSavings,
  onPushBoqItem,
  onOpenFieldDeliverables,
}) => {
  const cur = jurisdiction.currency;
  const [tab, setTab] = useState<GeochemGsrTab>(initialTab);
  const [notice, setNotice] = useState<string | null>(null);

  // 1. Domenico state
  const [domParams, setDomParams] = useState<DomenicoParams>(() => getDefaultDomenicoParams(site));
  const [hoverDomIdx, setHoverDomIdx] = useState<number | null>(null);

  // 2. Piper / Redox state
  const [ionSamples, setIonSamples] = useState<WaterSampleIons[]>(() => getDefaultHydrochemSamples(site));
  const [selectedIonId, setSelectedIonId] = useState<string>('hc-2');

  // 3. SSL / DAF state
  const [sslParams, setSslParams] = useState<SslDafParams>(() => getDefaultSslDafParams(site));

  // 4. Thermal / Air Sparging state
  const [thermParams, setThermParams] = useState<ThermalAsParams>(() => getDefaultThermalAsParams(site));

  // 5. GSR state
  const [gsrParams, setGsrParams] = useState<GsrParams>(() => getDefaultGsrParams(site));

  // 6. LTMO state
  const [ltmoWells, setLtmoWells] = useState<LtmoWellRecord[]>(() => getDefaultLtmoWells(site));
  const [ltmoCostPerEvent, setLtmoCostPerEvent] = useState<number>(1150);
  const [ltmoRedundancyThresh, setLtmoRedundancyThresh] = useState<number>(78);

  // 7. Gradient Triangulator state
  const [wellHeads, setWellHeads] = useState<WellHeadObservation[]>(() => getDefaultWellHeads(site));
  const [gradK, setGradK] = useState<number>(4.5);

  // 8. ERA SSD HC5 & EqP state
  const [eraParams, setEraParams] = useState<EraParams>(() => getDefaultEraParams(site));

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setDomParams(getDefaultDomenicoParams(site));
    setIonSamples(getDefaultHydrochemSamples(site));
    setSslParams(getDefaultSslDafParams(site));
    setThermParams(getDefaultThermalAsParams(site));
    setGsrParams(getDefaultGsrParams(site));
    setLtmoWells(getDefaultLtmoWells(site));
    setWellHeads(getDefaultWellHeads(site));
    setEraParams(getDefaultEraParams(site));
  }, [site]);

  useEffect(() => {
    if (coupledAquiferK) {
      setDomParams((p) => ({ ...p, hydraulicConductivityMDay: Number(coupledAquiferK.kMDay.toFixed(2)) }));
      setSslParams((p) => ({ ...p, aquiferK_mYr: Math.round(coupledAquiferK.kMDay * 365.25) }));
      setGradK(Number(coupledAquiferK.kMDay.toFixed(2)));
    }
  }, [coupledAquiferK]);

  useEffect(() => {
    if (coupledGradient) {
      setDomParams((p) => ({ ...p, hydraulicGradient: coupledGradient.gradientI }));
      setSslParams((p) => ({ ...p, hydraulicGradientI: coupledGradient.gradientI }));
    }
  }, [coupledGradient]);

  useEffect(() => {
    if (importedWellHeads && importedWellHeads.length >= 3) {
      setWellHeads(importedWellHeads);
    }
  }, [importedWellHeads]);

  useEffect(() => {
    if (importedIonSamples && importedIonSamples.length >= 1) {
      setIonSamples(importedIonSamples);
      setSelectedIonId(importedIonSamples[0].id);
    }
  }, [importedIonSamples]);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((c) => (c === msg ? null : c)), 4000);
  };

  // Memoized deterministic evaluations
  const domRes = useMemo(() => computeDomenicoPlume(domParams), [domParams]);
  const evaluatedIons = useMemo(() => ionSamples.map(evaluateWaterSample), [ionSamples]);
  const activeIon = evaluatedIons.find((s) => s.id === selectedIonId) ?? evaluatedIons[0];
  const sslRes = useMemo(() => computeSslDaf(sslParams), [sslParams]);
  const thermRes = useMemo(() => computeThermalAndAirSparging(thermParams), [thermParams]);
  const gsrRes = useMemo(() => computeGsrFootprint(gsrParams), [gsrParams]);
  const ltmoRes = useMemo(
    () => computeLtmoOptimization(ltmoWells, ltmoCostPerEvent, ltmoRedundancyThresh),
    [ltmoWells, ltmoCostPerEvent, ltmoRedundancyThresh]
  );
  const gradRes = useMemo(() => computeHydraulicGradient(wellHeads, gradK, 0.28), [wellHeads, gradK]);
  const eraRes = useMemo(() => computeEraAssessment(eraParams), [eraParams]);

  const TABS: { id: GeochemGsrTab; group: 'fate' | 'sust'; label: string; icon: React.ReactNode }[] = [
    { id: 'domenico', group: 'fate', label: 'Domenico 3D & Decay', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'piper', group: 'fate', label: 'Piper, Stiff & Redox', icon: <FlaskConical className="w-3.5 h-3.5" /> },
    { id: 'ssl_daf', group: 'fate', label: 'EPA SSL & DAF', icon: <Droplets className="w-3.5 h-3.5" /> },
    { id: 'thermal_as', group: 'fate', label: 'Thermal & Air Sparging', icon: <Flame className="w-3.5 h-3.5" /> },
    { id: 'gsr', group: 'sust', label: 'GSR Carbon Footprint', icon: <Leaf className="w-3.5 h-3.5" /> },
    { id: 'ltmo', group: 'sust', label: 'LTMO Network Opt.', icon: <Network className="w-3.5 h-3.5" /> },
    { id: 'gradient', group: 'sust', label: 'Potentiometric Gradient', icon: <Compass className="w-3.5 h-3.5" /> },
    { id: 'era', group: 'sust', label: 'Eco Risk (SSD HC5 & EqP)', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-5">
      {/* Studio Header */}
      <div className="border-b border-[#d6d0c4] dark:border-[#2a2a2a] pb-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div className="text-xs text-[#645f57] dark:text-[#9c968d] flex flex-wrap items-center gap-2">
            <span>Geochemistry, Fate-Transport & Sustainability Suite</span>
            <span aria-hidden="true">·</span>
            <span>{site.code}</span>
            <span aria-hidden="true">·</span>
            <span>{jurisdiction.frameworkCode}</span>
            {coupledGradient && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#0f766e] dark:text-[#34d399] font-mono tabular-nums">
                  Coupled i = {coupledGradient.gradientI.toFixed(5)} ({coupledGradient.compass})
                </span>
              </>
            )}
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#18181b] dark:text-[#f3f1ec] mt-1">
            Hydrogeochemistry, Analytical Plume & Sustainability Workbench
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenFieldDeliverables && (
            <>
              <button
                type="button"
                onClick={() => onOpenFieldDeliverables('borehole_log')}
                className="px-3 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] hover:border-[#1d4e89] whitespace-nowrap"
              >
                Well Log Generator
              </button>
              <button
                type="button"
                onClick={() => onOpenFieldDeliverables('calc_brief')}
                className="px-3 py-1.5 text-xs font-medium rounded bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#121212] hover:opacity-90 whitespace-nowrap"
              >
                PE Calc Brief PDF
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded border border-[#0f766e]/40 bg-[#f0fdfa] dark:bg-[#0f2926] text-xs font-medium text-[#0f766e] dark:text-[#5eead4]">
          {notice}
        </div>
      )}

      {/* Clean Two-Group Tab Bar */}
      <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#e2dcd2] dark:border-[#262626]">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#121212]'
                  : 'bg-[#f4f1ea] dark:bg-[#1a1a1a] text-[#45413b] dark:text-[#b5b0a6] hover:text-[#18181b] dark:hover:text-white border border-[#ded8cc] dark:border-[#2c2c2c]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: DOMENICO (1987) 3D PLUME & CHLORINATED DECAY CHAIN         */}
      {/* ================================================================= */}
      {tab === 'domenico' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm text-[#18181b] dark:text-[#f3f1ec]">
                Domenico Transport & Decay Inputs
              </h2>
              <button
                type="button"
                onClick={() => setDomParams(getDefaultDomenicoParams(site))}
                className="text-[11px] text-[#645f57] hover:text-[#18181b] dark:hover:text-white inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>

            {[
              { label: 'Source Conc C₀ (µg/L)', key: 'sourceConcUgL' as const, min: 20, max: 5000, step: 20 },
              { label: 'Hydraulic Conductivity K (m/d)', key: 'hydraulicConductivityMDay' as const, min: 0.2, max: 40, step: 0.2 },
              { label: 'Hydraulic Gradient i (m/m)', key: 'hydraulicGradient' as const, min: 0.001, max: 0.03, step: 0.0005 },
              { label: 'Retardation Factor R', key: 'retardationR' as const, min: 1.0, max: 8.0, step: 0.1 },
              { label: 'Longitudinal Dispersivity αₓ (m)', key: 'alphaX_m' as const, min: 2, max: 40, step: 1 },
              { label: 'Parent Decay Rate λ₁ (1/yr)', key: 'decayLambdaPerYr' as const, min: 0.0, max: 1.2, step: 0.02 },
              { label: 'Elapsed Plume Time t (yr)', key: 'simulationYears' as const, min: 1, max: 40, step: 1 },
            ].map((ctl) => (
              <label key={ctl.key} className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#524d46] dark:text-[#a8a298]">{ctl.label}</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {domParams[ctl.key]}
                  </span>
                </div>
                <input
                  type="range"
                  min={ctl.min}
                  max={ctl.max}
                  step={ctl.step}
                  value={domParams[ctl.key]}
                  onChange={(e) => setDomParams((p) => ({ ...p, [ctl.key]: Number(e.target.value) }))}
                  className="w-full accent-[#1d4e89]"
                />
              </label>
            ))}

            <label className="flex items-center justify-between pt-2 border-t border-[#e5e0d5] dark:border-[#2a2a2a]">
              <span>Overlay Chlorinated Daughter Chain (PCE→TCE→DCE→VC)</span>
              <input
                type="checkbox"
                checked={domParams.showChlorinatedChain}
                onChange={(e) => setDomParams((p) => ({ ...p, showChlorinatedChain: e.target.checked }))}
              />
            </label>

            {onPushPlumeLength && (
              <button
                type="button"
                onClick={() => {
                  onPushPlumeLength(domRes.plumeLengthToLimitM);
                  flash(`Coupled Domenico plume length (${domRes.plumeLengthToLimitM} m) into Calculation Brief & Command Home.`);
                }}
                className="w-full py-2 px-3 rounded bg-[#0f766e] hover:bg-[#115e59] text-white font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Coupled Plume Reach to Workbench
              </button>
            )}
          </aside>

          <div className="lg:col-span-8 space-y-4">
            {!focusedMode && (
              <MathEquation
                displayMode
                equationNumber="(Eq. G.1)"
                label="Domenico (1987) 3D Analytical Advection–Dispersion–Decay Solution"
                latex="C(x,y,t) = \frac{C_0}{8}\,\exp\!\left[\frac{x}{2\alpha_x}\!\left(1-\sqrt{1+\frac{4\lambda\alpha_x}{v_R}}\right)\right]\operatorname{erfc}\!\left(\frac{x - v_R t\gamma}{2\sqrt{\alpha_x v_R t}}\right)\left[\operatorname{erf}\!\left(\frac{y+Y/2}{2\sqrt{\alpha_y x}}\right)-\operatorname{erf}\!\left(\frac{y-Y/2}{2\sqrt{\alpha_y x}}\right)\right]\operatorname{erf}\!\left(\frac{Z}{2\sqrt{\alpha_z x}}\right)"
              />
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <FormulaInspectorCard
                label="Plume Length to Limit"
                value={`${domRes.plumeLengthToLimitM} m`}
                sublabel={`Limit: ${domParams.regulatoryLimitUgL} µg/L`}
                valueClassName="text-[#9f1d35] dark:text-[#f87171]"
                formulaExpr="L_{\mathrm{plume}} = \max\{x : C(x,0,t) \ge C_{\mathrm{MCL}}\}"
                equationNumber="(G.1a)"
                inputs={[
                  { symbol: 'C_0', label: 'Source Conc', value: `${domParams.sourceConcUgL} µg/L` },
                  { symbol: 't', label: 'Simulation Time', value: `${domParams.simulationYears} yr` },
                ]}
                sensitivityDriver="First-order decay rate λ₁ & retarded velocity v_R"
                sourceModel="Domenico (1987)"
              />
              <FormulaInspectorCard
                label="Seepage Velocity"
                value={`${domRes.seepageVelocityMDay} m/d`}
                sublabel={`Retarded: ${domRes.retardedVelocityMYr} m/yr`}
                formulaExpr="v_s = \frac{K i}{n_e}, \qquad v_R = \frac{365.25\,v_s}{R}"
                equationNumber="(G.1b)"
                inputs={[
                  { symbol: 'K', label: 'Hyd. Cond.', value: `${domParams.hydraulicConductivityMDay} m/d` },
                  { symbol: 'i', label: 'Gradient', value: domParams.hydraulicGradient.toFixed(4) },
                ]}
                sensitivityDriver="Hydraulic conductivity K & surveyed gradient i"
                sourceModel="Darcy Transport"
              />
              <FormulaInspectorCard
                label="Peak Daughter VC"
                value={`${domRes.peakDaughterVcUgL} µg/L`}
                sublabel={`At x = ${domRes.peakVcDistanceM} m downgradient`}
                valueClassName="text-[#b07d2b] dark:text-[#fbbf24]"
                formulaExpr="C_{\mathrm{VC}}(x) = C_{\mathrm{dil}}(x)\,Y_{\mathrm{stoich}}\,f_4(\tau; k_1..k_4)"
                equationNumber="(G.1c)"
                inputs={[
                  { symbol: 'k_3', label: 'cis-DCE Decay', value: `${domParams.daughter2DecayPerYr}/yr` },
                  { symbol: 'k_4', label: 'VC Decay', value: `${domParams.daughter3DecayPerYr}/yr` },
                ]}
                sensitivityDriver="cis-DCE stall vs vinyl chloride mineralization rate"
                sourceModel="Bateman Decay Chain"
              />
              <FormulaInspectorCard
                label="Plume Dispersivity"
                value={`αₓ = ${domParams.alphaX_m} m`}
                sublabel={`αᵧ = ${domParams.alphaY_m} m · α_z = ${domParams.alphaZ_m} m`}
                formulaExpr="D_x = \alpha_x v_R, \quad D_y = \alpha_y v_R"
                equationNumber="(G.1d)"
                inputs={[
                  { symbol: 'Y', label: 'Source Width', value: `${domParams.sourceWidthY_m} m` },
                  { symbol: 'R', label: 'Retardation', value: String(domParams.retardationR) },
                ]}
                sensitivityDriver="Transverse mixing width αᵧ & source geometry"
                sourceModel="3D Dispersion"
              />
            </div>

            {/* 2D Plume Contour Heatmap + Centerline Bateman Decay Chart */}
            <EditorialFigure
              kicker={`DOMENICO 3D PLUME & BATEMAN DECAY · ${site.code}`}
              title="2D Horizontal Plume Concentration Field & Chlorinated Daughter Chain"
              subtitle={`Top: Plan-view dissolved plume heatmap over ${domParams.maxDistanceM} m × ±${domRes.maxHalfWidthM} m. Bottom: Centerline PCE → TCE → cis-DCE → Vinyl Chloride attenuation profiles.`}
              sourceNote={`Telluris CLM Domenico Analytical Engine · ${receipt}`}
              methodNote="Domenico (1987) 3D Erfc/Erf Solution & Bateman Sequential Decay"
              exportFilename={`fig_domenico_plume_${site.code.toLowerCase()}`}
            >
              {(() => {
                const W = 720;
                const H = 360;
                const padL = 54;
                const padR = 24;
                const mapTop = 16;
                const mapH = 135;
                const lineTop = 186;
                const lineH = 135;
                const pw = W - padL - padR;
                const cellW = pw / domRes.gridNx;
                const cellH = mapH / domRes.gridNy;

                const maxC = Math.max(10, ...domRes.centerline.map((pt) => Math.max(pt.parentConc, pt.tceConc, pt.dceConc, pt.vcConc)));
                const toX = (x: number) => padL + (x / domParams.maxDistanceM) * pw;
                const toY = (v: number) => lineTop + lineH - (Math.min(maxC, v) / maxC) * lineH;
                const mkPath = (fn: (pt: typeof domRes.centerline[0]) => number) =>
                  domRes.centerline.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.x_m).toFixed(1)} ${toY(fn(pt)).toFixed(1)}`).join(' ');

                const hov = hoverDomIdx !== null ? domRes.centerline[hoverDomIdx] : null;
                return (
                  <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                    {/* 2D Heatmap */}
                    <rect x={padL} y={mapTop} width={pw} height={mapH} fill="#f6f2e8" stroke="#cfc8bc" />
                    {domRes.contourGrid.map((c) => (
                      <rect
                        key={`${c.ix}-${c.iy}`}
                        x={padL + c.ix * cellW}
                        y={mapTop + c.iy * cellH}
                        width={cellW + 0.4}
                        height={cellH + 0.4}
                        fill={heatColor(Math.log10(1 + c.concUgL) / Math.log10(1 + domParams.sourceConcUgL))}
                      />
                    ))}
                    <line
                      x1={padL}
                      y1={mapTop + mapH / 2}
                      x2={padL + pw}
                      y2={mapTop + mapH / 2}
                      stroke="#18181b"
                      strokeOpacity={0.35}
                      strokeDasharray="4 3"
                    />
                    <line
                      x1={toX(domRes.plumeLengthToLimitM)}
                      y1={mapTop}
                      x2={toX(domRes.plumeLengthToLimitM)}
                      y2={mapTop + mapH}
                      stroke="#18181b"
                      strokeWidth={1.6}
                    />
                    <text x={Math.min(padL + pw - 95, toX(domRes.plumeLengthToLimitM) + 4)} y={mapTop + 14} fontSize={9.5} fontWeight={700} fill="#18181b">
                      MCL Toe: {domRes.plumeLengthToLimitM} m
                    </text>
                    <text x={14} y={mapTop + mapH / 2} textAnchor="middle" fontSize={9.5} fill="#524d46" fontWeight={600} transform={`rotate(-90 14 ${mapTop + mapH / 2})`}>
                      Lateral Y (±{domRes.maxHalfWidthM} m)
                    </text>

                    {/* Centerline Curves */}
                    <rect x={padL} y={lineTop} width={pw} height={lineH} fill="#faf8f4" stroke="#cfc8bc" />
                    <path d={mkPath((p) => p.parentConc)} fill="none" stroke={PUB_COLORS.prussian} strokeWidth={2.4} />
                    {domParams.showChlorinatedChain && (
                      <>
                        <path d={mkPath((p) => p.tceConc)} fill="none" stroke={PUB_COLORS.teal} strokeWidth={2} strokeDasharray="5 3" />
                        <path d={mkPath((p) => p.dceConc)} fill="none" stroke={PUB_COLORS.gold} strokeWidth={2} strokeDasharray="3 2" />
                        <path d={mkPath((p) => p.vcConc)} fill="none" stroke={PUB_COLORS.claret} strokeWidth={2} />
                      </>
                    )}
                    {/* Invisible hover slices */}
                    {domRes.centerline.map((pt, idx) => (
                      <rect
                        key={pt.x_m}
                        x={toX(pt.x_m) - pw / domRes.centerline.length / 2}
                        y={lineTop}
                        width={pw / domRes.centerline.length}
                        height={lineH}
                        fill="transparent"
                        className="cursor-crosshair"
                        onMouseEnter={() => setHoverDomIdx(idx)}
                        onMouseLeave={() => setHoverDomIdx(null)}
                      />
                    ))}
                    {hov && (
                      <g>
                        <line x1={toX(hov.x_m)} y1={lineTop} x2={toX(hov.x_m)} y2={lineTop + lineH} stroke="#18181b" strokeDasharray="3 2" />
                        <rect x={padL + pw - 225} y={lineTop + 8} width={218} height={54} rx={4} fill="#18181b" fillOpacity={0.92} />
                        <text x={padL + pw - 217} y={lineTop + 22} fontSize={9.5} fill="#f3f1ec" fontWeight={700}>
                          x = {hov.x_m} m downgradient
                        </text>
                        <text x={padL + pw - 217} y={lineTop + 36} fontSize={9} fill="#93c5fd">
                          Parent: {hov.parentConc} · TCE: {hov.tceConc} µg/L
                        </text>
                        <text x={padL + pw - 217} y={lineTop + 50} fontSize={9} fill="#fca5a5">
                          cis-DCE: {hov.dceConc} · VC: {hov.vcConc} µg/L
                        </text>
                      </g>
                    )}

                    {/* Legend & Axis */}
                    <text x={padL} y={lineTop - 6} fontSize={9.5} fill={PUB_COLORS.prussian} fontWeight={700}>— Parent (PCE/COC)</text>
                    {domParams.showChlorinatedChain && (
                      <>
                        <text x={padL + 125} y={lineTop - 6} fontSize={9.5} fill={PUB_COLORS.teal} fontWeight={700}>-- TCE</text>
                        <text x={padL + 185} y={lineTop - 6} fontSize={9.5} fill={PUB_COLORS.gold} fontWeight={700}>·· cis-DCE</text>
                        <text x={padL + 265} y={lineTop - 6} fontSize={9.5} fill={PUB_COLORS.claret} fontWeight={700}>— Vinyl Chloride (VC)</text>
                      </>
                    )}
                    <text x={padL + pw / 2} y={H - 8} textAnchor="middle" fontSize={10} fill="#524d46" fontWeight={600}>
                      Downgradient Distance Along Plume Axis x (m)
                    </text>
                    <text x={14} y={lineTop + lineH / 2} textAnchor="middle" fontSize={9.5} fill="#524d46" fontWeight={600} transform={`rotate(-90 14 ${lineTop + lineH / 2})`}>
                      Conc (µg/L)
                    </text>
                  </svg>
                );
              })()}
            </EditorialFigure>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: PIPER TRILINEAR, STIFF POLYGONS & REDOX TEAP LAB           */}
      {/* ================================================================= */}
      {tab === 'piper' && activeIon && (
        <div className="space-y-4">
          {!focusedMode && (
            <MathEquation
              displayMode
              equationNumber="(Eq. G.2)"
              label="Ionic Charge Balance Error (CBE%) & Langelier Saturation Index"
              latex="\mathrm{CBE}_{\%} = \frac{\sum z_c m_c - \sum |z_a| m_a}{\sum z_c m_c + \sum |z_a| m_a}\times 100\%, \qquad \mathrm{LSI} = \mathrm{pH} - \mathrm{pH}_s, \qquad \mathrm{O}_2 \to \mathrm{NO}_3^- \to \mathrm{Mn}^{4+}/\mathrm{Fe}^{3+} \to \mathrm{SO}_4^{2-} \to \mathrm{CH}_4"
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-sm">Monitoring Well Ion Profiles</h2>
                  <span className="font-mono text-[11px] text-[#645f57]">Click well to edit</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {evaluatedIons.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedIonId(s.id)}
                      className={`px-2.5 py-1.5 rounded text-xs font-mono ${
                        s.id === activeIon.id
                          ? 'bg-[#1d4e89] text-white font-semibold'
                          : 'bg-[#f4f1ea] dark:bg-[#222] text-[#3f3a34] dark:text-[#d6d2c8]'
                      }`}
                    >
                      {s.wellId} · {s.zone}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  {[
                    { label: 'Ca²⁺ (mg/L)', key: 'caMgL' as const },
                    { label: 'Mg²⁺ (mg/L)', key: 'mgMgL' as const },
                    { label: 'Na⁺ (mg/L)', key: 'naMgL' as const },
                    { label: 'HCO₃⁻ (mg/L)', key: 'hco3MgL' as const },
                    { label: 'SO₄²⁻ (mg/L)', key: 'so4MgL' as const },
                    { label: 'Cl⁻ (mg/L)', key: 'clMgL' as const },
                    { label: 'DO (mg/L)', key: 'doMgL' as const },
                    { label: 'ORP (mV)', key: 'orpMv' as const },
                    { label: 'Fe²⁺ (mg/L)', key: 'fe2MgL' as const },
                    { label: 'CH₄ (mg/L)', key: 'ch4MgL' as const },
                  ].map((f) => (
                    <label key={f.key} className="block">
                      <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">{f.label}</span>
                      <input
                        type="number"
                        step="any"
                        value={activeIon[f.key]}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setIonSamples((prev) =>
                            prev.map((row) => (row.id === activeIon.id ? { ...row, [f.key]: v } : row))
                          );
                        }}
                        className="mt-0.5 w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono tabular-nums text-xs"
                      />
                    </label>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#e5e0d5] dark:border-[#2a2a2a] grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#202020]">
                    <div className="text-[#645f57]">Charge Balance (CBE)</div>
                    <div className={`text-sm font-bold ${activeIon.cbeAcceptable ? 'text-[#0f766e]' : 'text-[#9f1d35]'}`}>
                      {activeIon.cbePct > 0 ? '+' : ''}{activeIon.cbePct}% ({activeIon.cbeAcceptable ? 'QA Pass' : '>5% Check'})
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#202020]">
                    <div className="text-[#645f57]">Langelier Index (LSI)</div>
                    <div className="text-sm font-bold text-[#1d4e89] dark:text-[#93c5fd]">
                      {activeIon.lsi > 0 ? '+' : ''}{activeIon.lsi} · {activeIon.lsiInterpretation}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#202020]">
                    <div className="text-[#645f57]">Dominant Redox Zone</div>
                    <div className="text-xs font-bold">{activeIon.redoxZone}</div>
                  </div>
                  <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#202020]">
                    <div className="text-[#645f57]">Dechlorination Score</div>
                    <div className="text-sm font-bold text-[#0f766e] dark:text-[#34d399]">
                      {activeIon.mnaDechlorinationScore}/100
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <EditorialFigure
                kicker={`HYDROCHEMICAL FACIES & STIFF DIAGNOSTIC · ${site.code}`}
                title="Piper Trilinear Diagram & Comparative Stiff Ion Polygons"
                subtitle={`Major ion facies evolution from Upgradient (${evaluatedIons[0]?.waterType}) to Source Core (${evaluatedIons[1]?.waterType}) with meq/L Stiff signatures.`}
                sourceNote={`Telluris CLM Hydrochemistry Lab · ${receipt}`}
                methodNote="Piper (1944) Trilinear Projection & Stiff (1951) meq/L Polygons"
                exportFilename={`fig_piper_stiff_${site.code.toLowerCase()}`}
              >
                {(() => {
                  const W = 720;
                  const H = 310;
                  const sTri = 138;
                  const hTri = (Math.sqrt(3) / 2) * sTri;
                  const baseY = 278;
                  const leftX0 = 42; // Cation triangle bottom-left (Ca=100%)
                  const rightX0 = 248; // Anion triangle bottom-left (HCO3=100%)
                  const diamondCX = leftX0 + sTri + (rightX0 - (leftX0 + sTri)) / 2;
                  const diamondBotY = baseY - hTri * 0.45;
                  const diamondHalfW = sTri * 0.55;
                  const diamondHalfH = hTri * 0.55;

                  const colors = [PUB_COLORS.prussian, PUB_COLORS.claret, PUB_COLORS.gold, PUB_COLORS.teal];

                  return (
                    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                      {/* Cation Triangle */}
                      <polygon
                        points={`${leftX0},${baseY} ${leftX0 + sTri},${baseY} ${leftX0 + sTri / 2},${baseY - hTri}`}
                        fill="#faf8f4"
                        stroke="#94a3b8"
                        strokeWidth={1.3}
                      />
                      <text x={leftX0 - 4} y={baseY + 14} fontSize={9} fontWeight={700} fill="#524d46">Ca²⁺</text>
                      <text x={leftX0 + sTri - 14} y={baseY + 14} fontSize={9} fontWeight={700} fill="#524d46">Na⁺+K⁺</text>
                      <text x={leftX0 + sTri / 2} y={baseY - hTri - 6} textAnchor="middle" fontSize={9} fontWeight={700} fill="#524d46">Mg²⁺</text>

                      {/* Anion Triangle */}
                      <polygon
                        points={`${rightX0},${baseY} ${rightX0 + sTri},${baseY} ${rightX0 + sTri / 2},${baseY - hTri}`}
                        fill="#faf8f4"
                        stroke="#94a3b8"
                        strokeWidth={1.3}
                      />
                      <text x={rightX0 - 6} y={baseY + 14} fontSize={9} fontWeight={700} fill="#524d46">HCO₃⁻</text>
                      <text x={rightX0 + sTri - 8} y={baseY + 14} fontSize={9} fontWeight={700} fill="#524d46">Cl⁻</text>
                      <text x={rightX0 + sTri / 2} y={baseY - hTri - 6} textAnchor="middle" fontSize={9} fontWeight={700} fill="#524d46">SO₄²⁻</text>

                      {/* Central Diamond */}
                      <polygon
                        points={`${diamondCX},${diamondBotY} ${diamondCX + diamondHalfW},${diamondBotY - diamondHalfH} ${diamondCX},${diamondBotY - 2 * diamondHalfH} ${diamondCX - diamondHalfW},${diamondBotY - diamondHalfH}`}
                        fill="#faf8f4"
                        stroke="#64748b"
                        strokeWidth={1.4}
                      />
                      <text x={diamondCX} y={diamondBotY - 2 * diamondHalfH - 6} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#524d46">
                        Ca–Mg–Cl–SO₄
                      </text>
                      <text x={diamondCX} y={diamondBotY + 12} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#524d46">
                        Ca–Mg–HCO₃
                      </text>

                      {/* Plot samples in Piper */}
                      {evaluatedIons.map((s, idx) => {
                        const col = colors[idx % colors.length];
                        // Cation barycentric: Ca=(0,0), NaK=(1,0), Mg=(0.5,1)
                        const cx = leftX0 + ((s.naKPct + 0.5 * s.mgPct) / 100) * sTri;
                        const cy = baseY - (s.mgPct / 100) * hTri;
                        // Anion barycentric: HCO3=(0,0), Cl=(1,0), SO4=(0.5,1)
                        const ax = rightX0 + ((s.clPct + 0.5 * s.so4Pct) / 100) * sTri;
                        const ay = baseY - (s.so4Pct / 100) * hTri;
                        // Diamond projection
                        const u = (s.naKPct / 100) - (s.hco3Pct / 100); // horizontal shift
                        const v = ((s.so4Pct + s.clPct) / 100 + (s.caPct + s.mgPct) / 100) * 0.5;
                        const dx = diamondCX + u * diamondHalfW * 0.9;
                        const dy = diamondBotY - Math.max(0.08, Math.min(0.92, v)) * (2 * diamondHalfH);
                        const sel = s.id === activeIon.id;

                        return (
                          <g key={s.id} className="cursor-pointer" onClick={() => setSelectedIonId(s.id)}>
                            <circle cx={cx} cy={cy} r={sel ? 6.5 : 4.5} fill={col} stroke="#fff" strokeWidth={1.3} />
                            <circle cx={ax} cy={ay} r={sel ? 6.5 : 4.5} fill={col} stroke="#fff" strokeWidth={1.3} />
                            <circle cx={dx} cy={dy} r={sel ? 7 : 5} fill={col} stroke="#fff" strokeWidth={1.4} />
                          </g>
                        );
                      })}

                      {/* Right panel: Stiff Polygons for each well */}
                      <text x={560} y={24} textAnchor="middle" fontSize={10} fontWeight={700} fill="#18181b">
                        Stiff Polygons (meq/L)
                      </text>
                      {evaluatedIons.map((s, idx) => {
                        const col = colors[idx % colors.length];
                        const cy0 = 56 + idx * 62;
                        const midX = 560;
                        const scale = 9.5;
                        const clamp = (v: number) => Math.min(82, v * scale);
                        const pts = [
                          `${midX - clamp(s.naKMeq)},${cy0 - 14}`,
                          `${midX + clamp(s.clMeq)},${cy0 - 14}`,
                          `${midX + clamp(s.hco3Meq)},${cy0}`,
                          `${midX + clamp(s.so4Meq)},${cy0 + 14}`,
                          `${midX - clamp(s.mgMeq)},${cy0 + 14}`,
                          `${midX - clamp(s.caMeq)},${cy0}`,
                        ].join(' ');
                        return (
                          <g key={s.id} className="cursor-pointer" onClick={() => setSelectedIonId(s.id)}>
                            <line x1={midX} y1={cy0 - 18} x2={midX} y2={cy0 + 18} stroke="#94a3b8" strokeDasharray="2 2" />
                            <polygon points={pts} fill={col} fillOpacity={0.28} stroke={col} strokeWidth={1.8} />
                            <text x={450} y={cy0 - 4} fontSize={8.5} fontWeight={700} fill={col}>
                              {s.wellId}
                            </text>
                            <text x={450} y={cy0 + 8} fontSize={8} fill="#645f57">
                              {s.redoxZone.split(' ')[0]}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </EditorialFigure>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: US EPA SSL SOIL-TO-GROUNDWATER LEACHING & DAF              */}
      {/* ================================================================= */}
      {tab === 'ssl_daf' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3 text-xs">
            <h2 className="font-semibold text-sm">Soil-to-Groundwater Partitioning Inputs</h2>
            {[
              { label: 'Organic Carbon Partition K_oc (L/kg)', key: 'kocLKg' as const, min: 10, max: 2000, step: 10 },
              { label: 'Soil Organic Carbon f_oc (fraction)', key: 'foc' as const, min: 0.0005, max: 0.02, step: 0.0005 },
              { label: 'Measured Soil Conc (mg/kg)', key: 'measuredSoilConcMgKg' as const, min: 0.05, max: 20, step: 0.05 },
              { label: 'Aquifer Conductivity K (m/yr)', key: 'aquiferK_mYr' as const, min: 100, max: 6000, step: 100 },
              { label: 'Hydraulic Gradient i (m/m)', key: 'hydraulicGradientI' as const, min: 0.001, max: 0.03, step: 0.0005 },
              { label: 'Infiltration Rate I (m/yr)', key: 'infiltrationRate_mYr' as const, min: 0.02, max: 0.8, step: 0.02 },
              { label: 'Source Length L (m)', key: 'sourceLength_m' as const, min: 10, max: 150, step: 5 },
            ].map((ctl) => (
              <label key={ctl.key} className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#524d46] dark:text-[#a8a298]">{ctl.label}</span>
                  <span className="font-mono tabular-nums font-semibold">{sslParams[ctl.key]}</span>
                </div>
                <input
                  type="range"
                  min={ctl.min}
                  max={ctl.max}
                  step={ctl.step}
                  value={sslParams[ctl.key]}
                  onChange={(e) => setSslParams((p) => ({ ...p, [ctl.key]: Number(e.target.value) }))}
                  className="w-full accent-[#0f766e]"
                />
              </label>
            ))}
          </aside>

          <div className="lg:col-span-8 space-y-4">
            {!focusedMode && (
              <MathEquation
                displayMode
                equationNumber="(Eq. G.3)"
                label="US EPA Three-Phase Soil-to-Groundwater Screening Level & Mixing-Zone DAF"
                latex="\mathrm{SSL} = C_{\mathrm{gw}}^{\star}\cdot\mathrm{DAF}\cdot\left(K_{\mathrm{oc}} f_{\mathrm{oc}} + \frac{\theta_w + \theta_a H'}{\rho_b}\right), \qquad \mathrm{DAF} = 1 + \frac{K\, i\, d}{I\, L}"
              />
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <FormulaInspectorCard
                label="Site-Specific SSL"
                value={`${sslRes.siteSpecificSslMgKg} mg/kg`}
                sublabel={`Default DAF-20: ${sslRes.defaultDaf20SslMgKg} mg/kg`}
                valueClassName={sslRes.exceedsSsl ? 'text-[#9f1d35] dark:text-[#f87171]' : 'text-[#0f766e] dark:text-[#34d399]'}
                formulaExpr="\mathrm{SSL} = C_{\mathrm{pw}}^{\star}\,(K_d + (\theta_w + \theta_a H')/\rho_b)"
                equationNumber="(G.3a)"
                inputs={[
                  { symbol: 'K_d', label: 'Soil Partition', value: `${sslRes.kdLKg} L/kg` },
                  { symbol: 'C_{\\mathrm{pw}}', label: 'Porewater Target', value: `${sslRes.porewaterTargetMgL} mg/L` },
                ]}
                sensitivityDriver="Organic carbon f_oc & infiltration dilution DAF"
                sourceModel="US EPA SSL"
              />
              <FormulaInspectorCard
                label="Dilution Factor (DAF)"
                value={`${sslRes.dilutionFactorDaf}×`}
                sublabel={`Mixing depth d = ${sslParams.mixingZoneDepth_m} m`}
                formulaExpr="\mathrm{DAF} = 1 + \frac{K i d}{I L}"
                equationNumber="(G.3b)"
                inputs={[
                  { symbol: 'I', label: 'Infiltration', value: `${sslParams.infiltrationRate_mYr} m/yr` },
                  { symbol: 'L', label: 'Source Length', value: `${sslParams.sourceLength_m} m` },
                ]}
                sensitivityDriver="Aquifer Darcy flux K·i relative to recharge I·L"
                sourceModel="Summers / EPA Mixing"
              />
              <FormulaInspectorCard
                label="Leaching Hazard Ratio"
                value={`${sslRes.leachingHazardRatio}×`}
                sublabel={sslRes.exceedsSsl ? 'Soil Leaching Exceeds SSL' : 'Protective of Groundwater'}
                valueClassName={sslRes.exceedsSsl ? 'text-[#9f1d35] dark:text-[#f87171]' : 'text-[#0f766e] dark:text-[#34d399]'}
                formulaExpr="\mathrm{HR}_{\mathrm{leach}} = \frac{C_{\mathrm{soil,meas}}}{\mathrm{SSL}_{\mathrm{site}}}"
                equationNumber="(G.3c)"
                inputs={[
                  { symbol: 'C_{\\mathrm{soil}}', label: 'Measured Soil', value: `${sslParams.measuredSoilConcMgKg} mg/kg` },
                ]}
                sensitivityDriver="Source soil concentration vs derived SSL"
                sourceModel="Leaching Compliance"
              />
              <FormulaInspectorCard
                label="Sorbed Mass Share"
                value={`${sslRes.sorbedPhasePct}%`}
                sublabel={`Aq: ${sslRes.aqueousPhasePct}% · Vap: ${sslRes.vaporPhasePct}%`}
                formulaExpr="f_{\mathrm{sorb}} = \frac{K_d}{K_d + (\theta_w + \theta_a H')/\rho_b}"
                equationNumber="(G.3d)"
                inputs={[
                  { symbol: 'K_{\\mathrm{oc}}', label: 'OC Partition', value: `${sslParams.kocLKg} L/kg` },
                ]}
                sensitivityDriver="Hydrophobicity K_oc & soil organic carbon f_oc"
                sourceModel="3-Phase Equilibrium"
              />
            </div>

            <EditorialFigure
              kicker={`SOIL-TO-GROUNDWATER LEACHING SENSITIVITY · ${site.code}`}
              title="Site-Specific Soil Screening Level (SSL) vs. Soil Organic Carbon Fraction"
              subtitle={`Horizontal red line marks measured soil concentration (${sslParams.measuredSoilConcMgKg} mg/kg) against site-specific DAF = ${sslRes.dilutionFactorDaf}× equilibrium leaching curve.`}
              sourceNote={`Telluris CLM EPA SSL/DAF Engine · ${receipt}`}
              methodNote="US EPA Soil Screening Guidance 3-Phase Equilibrium Partitioning"
              exportFilename={`fig_ssl_daf_${site.code.toLowerCase()}`}
            >
              {(() => {
                const W = 680;
                const H = 240;
                const padL = 56;
                const padR = 24;
                const padT = 18;
                const padB = 38;
                const pw = W - padL - padR;
                const ph = H - padT - padB;
                const maxY = Math.max(sslParams.measuredSoilConcMgKg * 1.2, ...sslRes.sensitivityCurve.map((c) => c.sslMgKg)) * 1.1;
                const toX = (f: number) => padL + ((f - 0.1) / 0.9) * pw;
                const toY = (v: number) => padT + ph - (Math.min(maxY, v) / maxY) * ph;
                const path = sslRes.sensitivityCurve.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.foc).toFixed(1)} ${toY(pt.sslMgKg).toFixed(1)}`).join(' ');
                return (
                  <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                    <rect x={padL} y={padT} width={pw} height={ph} fill="#faf8f4" stroke="#cfc8bc" />
                    <path d={path} fill="none" stroke={PUB_COLORS.teal} strokeWidth={2.5} />
                    {sslRes.sensitivityCurve.map((pt) => (
                      <circle key={pt.foc} cx={toX(pt.foc)} cy={toY(pt.sslMgKg)} r={3.5} fill={PUB_COLORS.teal} />
                    ))}
                    <line
                      x1={padL}
                      y1={toY(sslParams.measuredSoilConcMgKg)}
                      x2={padL + pw}
                      y2={toY(sslParams.measuredSoilConcMgKg)}
                      stroke={PUB_COLORS.claret}
                      strokeDasharray="5 3"
                      strokeWidth={1.8}
                    />
                    <text x={padL + 8} y={toY(sslParams.measuredSoilConcMgKg) - 5} fontSize={9.5} fill={PUB_COLORS.claret} fontWeight={700}>
                      Measured Soil ({sslParams.measuredSoilConcMgKg} mg/kg)
                    </text>
                    <text x={padL + pw / 2} y={H - 8} textAnchor="middle" fontSize={10} fill="#524d46" fontWeight={600}>
                      Soil Organic Carbon Content f_oc (%)
                    </text>
                    <text x={14} y={padT + ph / 2} textAnchor="middle" fontSize={9.5} fill="#524d46" fontWeight={600} transform={`rotate(-90 14 ${padT + ph / 2})`}>
                      Derived SSL (mg/kg)
                    </text>
                  </svg>
                );
              })()}
            </EditorialFigure>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: THERMAL REMEDIATION (ERH / TCH) & AIR SPARGING DESIGNER    */}
      {/* ================================================================= */}
      {tab === 'thermal_as' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3 text-xs">
            <h2 className="font-semibold text-sm">Thermal / Sparging Design Controls</h2>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['erh', 'ERH (100°C)'],
                  ['tch', 'TCH (300°C)'],
                  ['air_sparging', 'Air Sparge'],
                ] as const
              ).map(([m, lbl]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    setThermParams((p) => ({
                      ...p,
                      mode: m,
                      targetTempC: m === 'tch' ? 280 : m === 'erh' ? 100 : 18,
                    }))
                  }
                  className={`py-1.5 px-2 rounded text-[11px] font-semibold ${
                    thermParams.mode === m
                      ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#121212]'
                      : 'bg-[#f4f1ea] dark:bg-[#222] text-[#45413b] dark:text-[#b5b0a6]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {[
              { label: 'Treatment Area (m²)', key: 'treatmentAreaM2' as const, min: 150, max: 4000, step: 50 },
              { label: 'Target Thickness (m)', key: 'treatmentThicknessM' as const, min: 2, max: 16, step: 0.5 },
              { label: 'Electricity Tariff ($/kWh)', key: 'electricityRatePerKwh' as const, min: 0.06, max: 0.35, step: 0.01 },
              ...(thermParams.mode === 'air_sparging'
                ? [
                    { label: 'Submergence Depth (m)', key: 'submergenceDepthM' as const, min: 1.5, max: 12, step: 0.5 },
                    { label: 'Sparge ROI (m)', key: 'spargeRoiM' as const, min: 3, max: 10, step: 0.5 },
                  ]
                : [
                    { label: 'Target Soil Temp (°C)', key: 'targetTempC' as const, min: 85, max: 320, step: 5 },
                    { label: 'Heating Duration (days)', key: 'heatingDurationDays' as const, min: 60, max: 260, step: 10 },
                  ]),
            ].map((ctl) => (
              <label key={ctl.key} className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#524d46] dark:text-[#a8a298]">{ctl.label}</span>
                  <span className="font-mono tabular-nums font-semibold">{thermParams[ctl.key]}</span>
                </div>
                <input
                  type="range"
                  min={ctl.min}
                  max={ctl.max}
                  step={ctl.step}
                  value={thermParams[ctl.key]}
                  onChange={(e) => setThermParams((p) => ({ ...p, [ctl.key]: Number(e.target.value) }))}
                  className="w-full accent-[#9f1d35]"
                />
              </label>
            ))}

            {onPushBoqItem && (
              <button
                type="button"
                onClick={() => {
                  onPushBoqItem({
                    description: `${thermParams.mode.toUpperCase()} System (${thermRes.wellOrElectrodeCount} pts, ${thermRes.treatmentVolumeM3} m³)`,
                    category: 'Remediation CapEx',
                    unit: 'LS',
                    quantity: 1,
                    unitRate: thermRes.totalCostEst,
                  });
                  flash(`Added ${thermParams.mode.toUpperCase()} CapEx+OpEx (${cur} ${(thermRes.totalCostEst / 1000).toFixed(0)}k) to Remediation BoQ.`);
                }}
                className="w-full py-2 px-3 rounded bg-[#0f766e] hover:bg-[#115e59] text-white font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Push System Cost to BoQ Estimator
              </button>
            )}
          </aside>

          <div className="lg:col-span-8 space-y-4">
            {!focusedMode && (
              <MathEquation
                displayMode
                equationNumber="(Eq. G.4)"
                label="In-Situ Thermal Energy Balance & Air Sparging Injection Mechanics"
                latex="E_{\mathrm{tot}} = V\left[(\rho_b c_{p,s} + n\rho_w c_{p,w})\Delta T + f_{\mathrm{steam}} n\rho_w h_{fg}\right](1+f_{\mathrm{loss}}), \qquad P_{\mathrm{entry}} = \rho_w g z_{\mathrm{sub}} + P_{\mathrm{cap}}"
              />
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <FormulaInspectorCard
                label={thermParams.mode === 'air_sparging' ? 'Injection Pressure' : 'Specific Energy'}
                value={thermParams.mode === 'air_sparging' ? `${thermRes.designInjectionPressureKpa} kPa` : `${thermRes.specificEnergyKwhM3} kWh/m³`}
                sublabel={thermParams.mode === 'air_sparging' ? `Min entry: ${thermRes.minEntryPressureKpa} kPa` : `Total: ${thermRes.totalEnergyMwh} MWh`}
                formulaExpr={thermParams.mode === 'air_sparging' ? 'P_{\\mathrm{des}} = 1.35(\\rho_w g z_{\\mathrm{sub}} + P_{\\mathrm{cap}})' : 'e = E_{\\mathrm{tot}} / V_{\\mathrm{zone}}'}
                equationNumber="(G.4a)"
                inputs={[
                  { symbol: 'V', label: 'Target Vol', value: `${thermRes.treatmentVolumeM3} m³` },
                  { symbol: 'P_{\\mathrm{pk}}', label: 'Peak Power', value: `${thermRes.peakPowerKw} kW` },
                ]}
                sensitivityDriver="Latent steam pore volume & submergence head"
                sourceModel="USACE EM 200-1-21"
              />
              <FormulaInspectorCard
                label={thermParams.mode === 'air_sparging' ? 'Sparge Well Grid' : 'Electrode / Heater Grid'}
                value={`${thermRes.wellOrElectrodeCount} pts`}
                sublabel={`Triangular spacing: ${thermRes.spacingM} m`}
                formulaExpr="N_{\mathrm{pts}} = \left\lceil \frac{A_{\mathrm{zone}}}{0.866\,S^2} \right\rceil"
                equationNumber="(G.4b)"
                inputs={[
                  { symbol: 'S', label: 'Grid Spacing', value: `${thermRes.spacingM} m` },
                ]}
                sensitivityDriver="Target footprint & thermal/pneumatic ROI"
                sourceModel="Triangular Grid"
              />
              <FormulaInspectorCard
                label={thermParams.mode === 'air_sparging' ? 'O₂ Mass Transfer' : 'Energy OpEx'}
                value={thermParams.mode === 'air_sparging' ? `${thermRes.oxygenTransferKgDay} kg/d` : `${cur} ${(thermRes.energyOpex / 1000).toFixed(0)}k`}
                sublabel={thermParams.mode === 'air_sparging' ? `Airflow: ${thermRes.totalAirFlowM3Hr} m³/hr` : `Cleanup: ${thermRes.estimatedCleanupMonths} mo`}
                formulaExpr="\dot{m}_{\mathrm{O}_2} = Q_{\mathrm{air}} \rho_{\mathrm{air}} w_{\mathrm{O}_2} \eta_{\mathrm{tr}}"
                equationNumber="(G.4c)"
                inputs={[
                  { symbol: 't_{\\mathrm{op}}', label: 'Duration', value: `${thermRes.estimatedCleanupMonths} mo` },
                ]}
                sensitivityDriver="Electricity tariff & mass transfer efficiency"
                sourceModel="Energy & Transfer"
              />
              <FormulaInspectorCard
                label="Total Program Cost"
                value={`${cur} ${(thermRes.totalCostEst / 1000).toFixed(0)}k`}
                sublabel={`CapEx: ${(thermRes.capitalCostEst / 1000).toFixed(0)}k`}
                valueClassName="text-[#1d4e89] dark:text-[#93c5fd]"
                formulaExpr="C_{\mathrm{tot}} = C_{\mathrm{CapEx}} + E_{\mathrm{kWh}} \cdot r_{\mathrm{elec}}"
                equationNumber="(G.4d)"
                inputs={[
                  { symbol: 'C_{\\mathrm{op}}', label: 'Power OpEx', value: `${cur} ${(thermRes.energyOpex / 1000).toFixed(0)}k` },
                ]}
                sensitivityDriver="Well/heater installation & peak power load"
                sourceModel="Remediation CapEx"
              />
            </div>

            <EditorialFigure
              kicker={`THERMAL / SPARGING RECOVERY PROFILE · ${thermParams.mode.toUpperCase()}`}
              title="Subsurface Temperature Ramp & Contaminant Mass Recovery Trajectory"
              subtitle={`Predicted mass removal reaches ${thermRes.tempRampCurve[thermRes.tempRampCurve.length - 1]?.massRemovedPct}% over ${thermRes.estimatedCleanupMonths} months across ${thermRes.treatmentVolumeM3.toLocaleString()} m³.`}
              sourceNote={`Telluris CLM Thermal & Sparging Designer · ${receipt}`}
              methodNote="Coupled Sensible/Latent Heating & Mass-Transfer Stripping Curve"
              exportFilename={`fig_thermal_sparge_${site.code.toLowerCase()}`}
            >
              {(() => {
                const W = 680;
                const H = 230;
                const padL = 52;
                const padR = 52;
                const padT = 18;
                const padB = 36;
                const pw = W - padL - padR;
                const ph = H - padT - padB;
                const maxDay = Math.max(30, thermRes.tempRampCurve[thermRes.tempRampCurve.length - 1]?.day ?? 120);
                const maxT = Math.max(110, thermParams.targetTempC * 1.1);
                const toX = (d: number) => padL + (d / maxDay) * pw;
                const toYM = (m: number) => padT + ph - (m / 100) * ph;
                const toYT = (t: number) => padT + ph - (t / maxT) * ph;
                const mPath = thermRes.tempRampCurve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.day).toFixed(1)} ${toYM(p.massRemovedPct).toFixed(1)}`).join(' ');
                const tPath = thermRes.tempRampCurve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.day).toFixed(1)} ${toYT(p.tempC).toFixed(1)}`).join(' ');
                return (
                  <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                    <rect x={padL} y={padT} width={pw} height={ph} fill="#faf8f4" stroke="#cfc8bc" />
                    <path d={mPath} fill="none" stroke={PUB_COLORS.teal} strokeWidth={2.6} />
                    <path d={tPath} fill="none" stroke={PUB_COLORS.claret} strokeWidth={2.2} strokeDasharray="5 3" />
                    <text x={padL + 8} y={padT + 14} fontSize={9.5} fill={PUB_COLORS.teal} fontWeight={700}>— Mass Removed (%)</text>
                    <text x={padL + 145} y={padT + 14} fontSize={9.5} fill={PUB_COLORS.claret} fontWeight={700}>-- Subsurface Temp (°C)</text>
                    <text x={padL + pw / 2} y={H - 8} textAnchor="middle" fontSize={10} fill="#524d46" fontWeight={600}>
                      Operating Duration (Days)
                    </text>
                  </svg>
                );
              })()}
            </EditorialFigure>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: GREEN & SUSTAINABLE REMEDIATION (GSR) FOOTPRINT ENGINE     */}
      {/* ================================================================= */}
      {tab === 'gsr' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3 text-xs">
            <h2 className="font-semibold text-sm">ASTM E2893 / SURF GSR Inputs</h2>
            <label className="block space-y-1">
              <span className="text-[#524d46] dark:text-[#a8a298]">Active Remedy Benchmark</span>
              <select
                value={gsrParams.activeRemedyId}
                onChange={(e) => setGsrParams((p) => ({ ...p, activeRemedyId: e.target.value as GsrRemedyId }))}
                className="w-full px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
              >
                {gsrRes.technologies.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </label>
            {[
              { label: 'Excavation Volume (m³)', key: 'excavationVolumeM3' as const, min: 300, max: 12000, step: 100 },
              { label: 'Landfill Haul Distance (km)', key: 'haulDistanceKm' as const, min: 5, max: 180, step: 5 },
              { label: 'Grid Carbon Intensity (kg/kWh)', key: 'gridCarbonIntensityKgPerKwh' as const, min: 0.05, max: 0.9, step: 0.02 },
              { label: 'Renewable Energy Offset (%)', key: 'renewableOffsetPct' as const, min: 0, max: 100, step: 5 },
              { label: `Social Cost of Carbon (${cur}/tCO₂e)`, key: 'socialCostOfCarbonPerTonne' as const, min: 25, max: 250, step: 5 },
            ].map((ctl) => (
              <label key={ctl.key} className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#524d46] dark:text-[#a8a298]">{ctl.label}</span>
                  <span className="font-mono tabular-nums font-semibold">{gsrParams[ctl.key]}</span>
                </div>
                <input
                  type="range"
                  min={ctl.min}
                  max={ctl.max}
                  step={ctl.step}
                  value={gsrParams[ctl.key]}
                  onChange={(e) => setGsrParams((p) => ({ ...p, [ctl.key]: Number(e.target.value) }))}
                  className="w-full accent-[#0f766e]"
                />
              </label>
            ))}

            {onPushGsrCarbon && (
              <button
                type="button"
                onClick={() => {
                  onPushGsrCarbon(gsrRes.selected.totalTco2e, gsrRes.selected.label, gsrRes.selected.carbonShadowCost);
                  if (onPushBoqItem) {
                    onPushBoqItem({
                      description: `GSR Carbon Shadow Allowance — ${gsrRes.selected.label} (${gsrRes.selected.totalTco2e} tCO₂e)`,
                      category: 'Reporting & Audit',
                      unit: 'tCO2e',
                      quantity: gsrRes.selected.totalTco2e,
                      unitRate: gsrParams.socialCostOfCarbonPerTonne,
                    });
                  }
                  flash(`Coupled GSR Footprint (${gsrRes.selected.totalTco2e} tCO₂e) into Portfolio Board Pack, BoQ & Snapshots.`);
                }}
                className="w-full py-2 px-3 rounded bg-[#0f766e] hover:bg-[#115e59] text-white font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Couple Carbon Footprint to Portfolio & BoQ
              </button>
            )}
          </aside>

          <div className="lg:col-span-8 space-y-4">
            {!focusedMode && (
              <MathEquation
                displayMode
                equationNumber="(Eq. G.5)"
                label="ASTM E2893 / SURF Scope 1–2–3 Carbon Accounting & Shadow Cost"
                latex="\mathrm{GHG}_{\mathrm{tot}} = \underbrace{\sum V_{\mathrm{diesel}}\mathrm{EF}_1}_{\mathrm{Scope\;1}} + \underbrace{E_{\mathrm{kWh}}\,\mathrm{EF}_{\mathrm{grid}}(1-f_{\mathrm{ren}})}_{\mathrm{Scope\;2}} + \underbrace{\sum_m M_m\,\mathrm{EF}_{3,m}}_{\mathrm{Scope\;3}}, \qquad C_{\mathrm{CO}_2} = \mathrm{SCC}\cdot \mathrm{GHG}_{\mathrm{tot}}"
              />
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <FormulaInspectorCard
                label="Selected Total GHG"
                value={`${gsrRes.selected.totalTco2e} tCO₂e`}
                sublabel={gsrRes.selected.label}
                valueClassName="text-[#0f766e] dark:text-[#34d399]"
                formulaExpr="\mathrm{GHG} = S_1 + S_2 + S_3"
                equationNumber="(G.5a)"
                inputs={[
                  { symbol: 'S_1', label: 'Diesel / Rig', value: `${gsrRes.selected.scope1Tco2e} t` },
                  { symbol: 'S_2', label: 'Grid Power', value: `${gsrRes.selected.scope2Tco2e} t` },
                  { symbol: 'S_3', label: 'Embodied', value: `${gsrRes.selected.scope3Tco2e} t` },
                ]}
                sensitivityDriver="Grid carbon factor & embodied reagent/hauling mass"
                sourceModel="ASTM E2893"
              />
              <FormulaInspectorCard
                label="Abatement vs Dig-Haul"
                value={`${gsrRes.carbonSavingsVsDigHaulTco2e} tCO₂e`}
                sublabel={`${gsrRes.carbonSavingsPctVsDigHaul}% reduction`}
                formulaExpr="\Delta\mathrm{GHG} = \mathrm{GHG}_{\mathrm{Dig}} - \mathrm{GHG}_{\mathrm{sel}}"
                equationNumber="(G.5b)"
                inputs={[
                  { symbol: 'd_{\\mathrm{haul}}', label: 'Haul Dist', value: `${gsrParams.haulDistanceKm} km` },
                ]}
                sensitivityDriver="Truck haulage round-trip & excavation volume"
                sourceModel="SURF Benchmark"
              />
              <FormulaInspectorCard
                label="Carbon Shadow Cost"
                value={`${cur} ${(gsrRes.selected.carbonShadowCost / 1000).toFixed(1)}k`}
                sublabel={`At ${cur} ${gsrParams.socialCostOfCarbonPerTonne}/tCO₂e`}
                formulaExpr="C_{\mathrm{carbon}} = \mathrm{SCC}\cdot \mathrm{GHG}_{\mathrm{tot}}"
                equationNumber="(G.5c)"
                inputs={[
                  { symbol: '\\mathrm{E}', label: 'Energy Use', value: `${gsrRes.selected.energyGj} GJ` },
                ]}
                sensitivityDriver="Social cost of carbon pricing assumption"
                sourceModel="ESG Valuation"
              />
              <FormulaInspectorCard
                label="Air & Water Footprint"
                value={`${gsrRes.selected.noxKg} kg NOₓ`}
                sublabel={`Water: ${gsrRes.selected.waterFootprintM3.toLocaleString()} m³`}
                formulaExpr="\mathrm{PM}_{10} = \sum \mathrm{EF}_{\mathrm{PM}}\cdot A_i"
                equationNumber="(G.5d)"
                inputs={[
                  { symbol: '\\mathrm{PM}_{10}', label: 'Particulate', value: `${gsrRes.selected.pm10Kg} kg` },
                ]}
                sensitivityDriver="Heavy machinery hours & extracted groundwater volume"
                sourceModel="Core Elements"
              />
            </div>

            <EditorialFigure
              kicker={`GSR MULTI-REMEDY CARBON FOOTPRINT · ${site.code}`}
              title="Scope 1, Scope 2 & Scope 3 Greenhouse Gas Comparison Across Five Remedies"
              subtitle={`Stacked lifecycle emissions (tCO₂e) comparing excavation haulage, active pump-and-treat, ISCO, passive ZVI PRB, and MNA at ${gsrParams.renewableOffsetPct}% renewable power offset.`}
              sourceNote={`Telluris CLM GSR Footprint Engine · ${receipt}`}
              methodNote="ASTM E2893-16 Core Element Scope 1-2-3 Emissions Factors"
              exportFilename={`fig_gsr_footprint_${site.code.toLowerCase()}`}
            >
              {(() => {
                const W = 680;
                const H = 240;
                const padL = 54;
                const padR = 20;
                const padT = 22;
                const padB = 46;
                const pw = W - padL - padR;
                const ph = H - padT - padB;
                const maxG = Math.max(20, ...gsrRes.technologies.map((t) => t.totalTco2e)) * 1.15;
                const barW = (pw - 60) / gsrRes.technologies.length;
                return (
                  <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                    <rect x={padL} y={padT} width={pw} height={ph} fill="#faf8f4" stroke="#cfc8bc" />
                    {gsrRes.technologies.map((t, idx) => {
                      const x = padL + 14 + idx * (barW + 10);
                      const h1 = (t.scope1Tco2e / maxG) * ph;
                      const h2 = (t.scope2Tco2e / maxG) * ph;
                      const h3 = (t.scope3Tco2e / maxG) * ph;
                      const y1 = padT + ph - h1;
                      const y2 = y1 - h2;
                      const y3 = y2 - h3;
                      const active = t.id === gsrParams.activeRemedyId;
                      return (
                        <g key={t.id} className="cursor-pointer" onClick={() => setGsrParams((p) => ({ ...p, activeRemedyId: t.id }))}>
                          <rect x={x} y={y1} width={barW} height={h1} fill={PUB_COLORS.claret} />
                          <rect x={x} y={y2} width={barW} height={h2} fill={PUB_COLORS.gold} />
                          <rect x={x} y={y3} width={barW} height={h3} fill={PUB_COLORS.prussian} />
                          {active && (
                            <rect x={x - 2} y={y3 - 2} width={barW + 4} height={h1 + h2 + h3 + 4} fill="none" stroke="#18181b" strokeWidth={1.8} />
                          )}
                          <text x={x + barW / 2} y={y3 - 5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#18181b">
                            {t.totalTco2e} t
                          </text>
                          <text x={x + barW / 2} y={padT + ph + 15} textAnchor="middle" fontSize={8.5} fontWeight={active ? 700 : 500} fill="#524d46">
                            {t.label.split(' ')[0]}
                          </text>
                        </g>
                      );
                    })}
                    <text x={padL + 8} y={padT + 14} fontSize={9} fill={PUB_COLORS.claret} fontWeight={700}>■ Scope 1 (Fuel/Haul)</text>
                    <text x={padL + 135} y={padT + 14} fontSize={9} fill={PUB_COLORS.gold} fontWeight={700}>■ Scope 2 (Grid)</text>
                    <text x={padL + 235} y={padT + 14} fontSize={9} fill={PUB_COLORS.prussian} fontWeight={700}>■ Scope 3 (Embodied)</text>
                  </svg>
                );
              })()}
            </EditorialFigure>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 6: LONG-TERM MONITORING OPTIMIZATION (LTMO)                   */}
      {/* ================================================================= */}
      {tab === 'ltmo' && (
        <div className="space-y-4">
          {!focusedMode && (
            <MathEquation
              displayMode
              equationNumber="(Eq. G.6)"
              label="LTMO Leave-One-Out Spatial Redundancy & Sampling Frequency Savings"
              latex="R_i = 55\left(1 - \frac{|\hat{C}_{(-i)} - C_i|}{C_i}\right) + 45\,e^{-d_{\min,i}/55}, \qquad \mathrm{Savings}_{10\mathrm{yr}} = 10 \sum_{i=1}^{N_w} (f_i^{\mathrm{cur}} - f_i^{\mathrm{opt}})\,c_{\mathrm{event}}"
            />
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <FormulaInspectorCard
              label="10-Year O&M Savings"
              value={`${cur} ${(ltmoRes.tenYearCostSavings / 1000).toFixed(1)}k`}
              sublabel={`${ltmoRes.savingsPct}% annual monitoring reduction`}
              valueClassName="text-[#0f766e] dark:text-[#34d399]"
              formulaExpr="\Delta C_{10\mathrm{yr}} = 10\,(C_{\mathrm{cur}} - C_{\mathrm{opt}})"
              equationNumber="(G.6a)"
              inputs={[
                { symbol: 'C_{\\mathrm{cur}}', label: 'Current/yr', value: `${cur} ${(ltmoRes.currentAnnualCost / 1000).toFixed(1)}k` },
                { symbol: 'C_{\\mathrm{opt}}', label: 'Optimized/yr', value: `${cur} ${(ltmoRes.optimizedAnnualCost / 1000).toFixed(1)}k` },
              ]}
              sensitivityDriver="Unit sampling cost & spatial redundancy cutoff"
              sourceModel="MAROS LTMO"
            />
            <FormulaInspectorCard
              label="Redundant Wells to Drop"
              value={`${ltmoRes.wellsToDropCount} wells`}
              sublabel={`Threshold ≥ ${ltmoRedundancyThresh}% redundancy`}
              formulaExpr="N_{\mathrm{drop}} = \sum \mathbf{1}[R_i \ge R^\star \land \mathrm{COV}_i < 0.30]"
              equationNumber="(G.6b)"
              inputs={[
                { symbol: 'N_{\\mathrm{freq}}', label: 'Freq Reduced', value: `${ltmoRes.frequencyReducedCount} wells` },
              ]}
              sensitivityDriver="Well proximity & concentration stability (COV)"
              sourceModel="Spatial Kriging LOO"
            />
            <FormulaInspectorCard
              label="Annual Carbon Saved"
              value={`${ltmoRes.annualCarbonSavedTco2e} tCO₂e/yr`}
              sublabel="Reduced field mobilization & lab freight"
              formulaExpr="\Delta\mathrm{GHG} = 0.085\cdot\Delta N_{\mathrm{events}}"
              equationNumber="(G.6c)"
              inputs={[
                { symbol: 'c_{\\mathrm{evt}}', label: 'Event Cost', value: `${cur} ${ltmoCostPerEvent}` },
              ]}
              sensitivityDriver="Eliminated quarterly sampling trips"
              sourceModel="GSR Co-Benefit"
            />
            <div className="bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-3 flex flex-col justify-between text-xs">
              <div className="space-y-1.5">
                <label className="flex justify-between">
                  <span>Event Cost ({cur})</span>
                  <input
                    type="number"
                    value={ltmoCostPerEvent}
                    onChange={(e) => setLtmoCostPerEvent(Math.max(200, Number(e.target.value)))}
                    className="w-20 px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] font-mono text-right bg-[#faf8f4] dark:bg-[#121212]"
                  />
                </label>
                <label className="flex justify-between">
                  <span>Drop Cutoff (%)</span>
                  <input
                    type="number"
                    value={ltmoRedundancyThresh}
                    onChange={(e) => setLtmoRedundancyThresh(Math.min(95, Math.max(50, Number(e.target.value))))}
                    className="w-20 px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] font-mono text-right bg-[#faf8f4] dark:bg-[#121212]"
                  />
                </label>
              </div>
              {onPushLtmoSavings && (
                <button
                  type="button"
                  onClick={() => {
                    onPushLtmoSavings(ltmoRes.tenYearCostSavings, ltmoRes.wellsToDropCount);
                    if (onPushBoqItem && ltmoRes.tenYearCostSavings > 0) {
                      onPushBoqItem({
                        description: `LTMO 10-Yr O&M Reduction Credit (${ltmoRes.wellsToDropCount} wells dropped, ${ltmoRes.frequencyReducedCount} reduced)`,
                        category: 'Laboratory & Sampling',
                        unit: '10yr',
                        quantity: 1,
                        unitRate: -ltmoRes.tenYearCostSavings,
                      });
                    }
                    flash(`Coupled LTMO 10-Yr O&M savings (${cur} ${(ltmoRes.tenYearCostSavings / 1000).toFixed(1)}k) to BoQ & Portfolio.`);
                  }}
                  className="mt-2 w-full py-1.5 px-2 rounded bg-[#0f766e] text-white font-semibold text-[11px] inline-flex items-center justify-center gap-1"
                >
                  <ArrowUpRight className="w-3 h-3" /> Push Savings to BoQ
                </button>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#f4f1ea] dark:bg-[#202020] text-[#524d46] dark:text-[#a8a298] border-b border-[#d6d0c4] dark:border-[#2c2c2c]">
                <tr>
                  <th className="py-2 px-3">Well</th>
                  <th className="py-2 px-3">Role</th>
                  <th className="py-2 px-3 text-right">Mean Conc</th>
                  <th className="py-2 px-3 text-right">COV</th>
                  <th className="py-2 px-3 text-right">Trend (%/yr)</th>
                  <th className="py-2 px-3 text-right">Spatial Redundancy</th>
                  <th className="py-2 px-3">Recommendation</th>
                  <th className="py-2 px-3 text-right">Freq (Cur → Opt)</th>
                  <th className="py-2 px-3 text-right">Annual Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ece7dc] dark:divide-[#262626] font-mono tabular-nums">
                {ltmoRes.wells.map((w) => (
                  <tr key={w.id}>
                    <td className="py-2 px-3 font-semibold">{w.wellId}</td>
                    <td className="py-2 px-3 font-sans">{w.role}</td>
                    <td className="py-2 px-3 text-right">{w.meanConcUgL.toFixed(1)}</td>
                    <td className="py-2 px-3 text-right">{w.cov.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right">{w.trendSlopePctYr > 0 ? `+${w.trendSlopePctYr}%` : `${w.trendSlopePctYr}%`}</td>
                    <td className="py-2 px-3 text-right font-semibold">{w.spatialRedundancyPct}%</td>
                    <td className={`py-2 px-3 font-sans font-semibold ${
                      w.recommendedAction === 'Candidate for Drop'
                        ? 'text-[#9f1d35] dark:text-[#f87171]'
                        : w.recommendedAction === 'Reduce Frequency'
                        ? 'text-[#0f766e] dark:text-[#34d399]'
                        : 'text-[#1d4e89] dark:text-[#93c5fd]'
                    }`}>
                      {w.recommendedAction}
                    </td>
                    <td className="py-2 px-3 text-right">{w.currentEventsPerYr}/yr → {w.recommendedEventsPerYr}/yr</td>
                    <td className="py-2 px-3 text-right text-[#0f766e] dark:text-[#34d399]">
                      {cur} {w.annualSavings.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 7: POTENTIOMETRIC CONTOUR & HYDRAULIC GRADIENT TRIANGULATOR   */}
      {/* ================================================================= */}
      {tab === 'gradient' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm">Surveyed Monitoring Well Heads</h2>
              <button
                type="button"
                onClick={() =>
                  setWellHeads((prev) => [
                    ...prev,
                    {
                      id: `gh-${Date.now()}`,
                      wellId: `${site.code}-MW0${prev.length + 1}`,
                      eastingM: 220,
                      northingM: 210,
                      tocElevM: 27.1,
                      dtwM: 4.3,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#f4f1ea] dark:bg-[#222] hover:bg-[#e8e3d8] text-[11px] font-medium"
              >
                <Plus className="w-3 h-3" /> Add Well
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[11px] font-mono tabular-nums">
                <thead>
                  <tr className="text-[#645f57] border-b border-[#e5e0d5] dark:border-[#2a2a2a]">
                    <th className="py-1 text-left">Well</th>
                    <th className="py-1 text-right">X (m)</th>
                    <th className="py-1 text-right">Y (m)</th>
                    <th className="py-1 text-right">TOC (m)</th>
                    <th className="py-1 text-right">DTW (m)</th>
                    <th className="py-1 text-right">Head</th>
                    <th className="py-1" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0ece4] dark:divide-[#242424]">
                  {wellHeads.map((w) => (
                    <tr key={w.id}>
                      <td className="py-1 pr-1 font-semibold">{w.wellId}</td>
                      {(['eastingM', 'northingM', 'tocElevM', 'dtwM'] as const).map((field) => (
                        <td key={field} className="py-1 px-0.5">
                          <input
                            type="number"
                            step="any"
                            value={w[field]}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setWellHeads((prev) => prev.map((r) => (r.id === w.id ? { ...r, [field]: val } : r)));
                            }}
                            className="w-14 px-1 py-0.5 rounded border border-[#d6d0c4] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] text-right"
                          />
                        </td>
                      ))}
                      <td className="py-1 text-right font-semibold text-[#1d4e89] dark:text-[#93c5fd]">
                        {(w.tocElevM - w.dtwM).toFixed(2)}
                      </td>
                      <td className="py-1 pl-1">
                        {wellHeads.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setWellHeads((prev) => prev.filter((r) => r.id !== w.id))}
                            className="text-[#8c867e] hover:text-[#9f1d35]"
                            aria-label={`Remove ${w.wellId}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {onPushGradient && (
              <button
                type="button"
                onClick={() => {
                  onPushGradient(
                    gradRes.gradientMagnitude,
                    gradRes.flowBearingDeg,
                    gradRes.compassDirection,
                    `Planar OLS (${wellHeads.length} wells, R²=${gradRes.planarityR2})`
                  );
                  flash(`Coupled live Hydraulic Gradient i = ${gradRes.gradientMagnitude} @ ${gradRes.flowBearingDeg}° (${gradRes.compassDirection}) into P&T Capture, Domenico & 2D CSM.`);
                }}
                className="w-full py-2 px-3 rounded bg-[#0f766e] hover:bg-[#115e59] text-white font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Push Live Gradient & Bearing to Engineering Suite & CSM
              </button>
            )}
          </div>

          <div className="lg:col-span-7 space-y-4">
            {!focusedMode && (
              <MathEquation
                displayMode
                equationNumber="(Eq. G.7)"
                label="Multi-Well Planar OLS Hydraulic Gradient & Groundwater Flow Azimuth"
                latex="h(x,y) = a x + b y + c, \qquad i = \sqrt{a^2 + b^2}, \qquad \theta_{\mathrm{flow}} = \operatorname{atan2}(-a,\,-b), \qquad v_s = \frac{K\,i}{n_e}"
              />
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <FormulaInspectorCard
                label="Hydraulic Gradient i"
                value={gradRes.gradientMagnitude.toFixed(5)}
                sublabel={`${(gradRes.gradientMagnitude * 100).toFixed(3)}% slope`}
                valueClassName="text-[#0f766e] dark:text-[#34d399]"
                formulaExpr="i = \|\nabla h\| = \sqrt{a^2 + b^2}"
                equationNumber="(G.7a)"
                inputs={[
                  { symbol: 'a', label: '∂h/∂x', value: gradRes.planeA_dhdx.toExponential(2) },
                  { symbol: 'b', label: '∂h/∂y', value: gradRes.planeB_dhdy.toExponential(2) },
                ]}
                sensitivityDriver="Upgradient vs downgradient static head differential"
                sourceModel="Planar OLS"
              />
              <FormulaInspectorCard
                label="Flow Azimuth Bearing"
                value={`${gradRes.flowBearingDeg}° ${gradRes.compassDirection}`}
                sublabel="Clockwise from True North"
                formulaExpr="\theta = \operatorname{atan2}(-\partial h/\partial x,\,-\partial h/\partial y)"
                equationNumber="(G.7b)"
                inputs={[
                  { symbol: 'N_w', label: 'Surveyed Wells', value: String(wellHeads.length) },
                ]}
                sensitivityDriver="Spatial distribution of well gauging network"
                sourceModel="Vector Hydrogeology"
              />
              <FormulaInspectorCard
                label="Seepage Velocity v_s"
                value={`${gradRes.seepageVelocityMDay} m/d`}
                sublabel={`Using K = ${gradK} m/d, n_e = 0.28`}
                formulaExpr="v_s = \frac{K\,i}{n_e}"
                equationNumber="(G.7c)"
                inputs={[
                  { symbol: 'K', label: 'Aquifer K', value: `${gradK} m/d` },
                ]}
                sensitivityDriver="Coupled Aquifer K & planar hydraulic gradient"
                sourceModel="Darcy's Law"
              />
              <FormulaInspectorCard
                label="Surface Planarity R²"
                value={gradRes.planarityR2.toFixed(4)}
                sublabel={gradRes.planarityR2 >= 0.9 ? 'Uniform planar flow' : 'Local mounding / heterogeneity'}
                formulaExpr="R^2 = 1 - \frac{\sum (h_j - \hat{h}_j)^2}{\sum (h_j - \bar{h})^2}"
                equationNumber="(G.7d)"
                inputs={[
                  { symbol: '\\Delta h', label: 'Head Span', value: `${(gradRes.maxHeadM - gradRes.minHeadM).toFixed(2)} m` },
                ]}
                sensitivityDriver="Pumping interference or perched water anomalies"
                sourceModel="Goodness of Fit"
              />
            </div>

            <EditorialFigure
              kicker={`POTENTIOMETRIC SURFACE & FLOW VECTOR · ${site.code}`}
              title="Multi-Well Groundwater Elevation Equipotential Contours & Flow Azimuth"
              subtitle={`Planar hydraulic surface fitted across ${wellHeads.length} gauged wells (i = ${gradRes.gradientMagnitude.toFixed(5)} m/m toward ${gradRes.flowBearingDeg}° ${gradRes.compassDirection}, R² = ${gradRes.planarityR2.toFixed(4)}).`}
              sourceNote={`Telluris CLM Potentiometric Triangulator · ${receipt}`}
              methodNote="Exact 3×3 Normal-Equation Planar OLS Hydraulic Gradient"
              exportFilename={`fig_potentiometric_map_${site.code.toLowerCase()}`}
            >
              {(() => {
                const W = 680;
                const H = 260;
                const padL = 52;
                const padR = 24;
                const padT = 18;
                const padB = 34;
                const pw = W - padL - padR;
                const ph = H - padT - padB;
                const { minX, maxX, minY, maxY } = gradRes.bounds;
                const toX = (x: number) => padL + ((x - minX) / Math.max(1, maxX - minX)) * pw;
                const toY = (y: number) => padT + ph - ((y - minY) / Math.max(1, maxY - minY)) * ph;

                // Generate 7 equipotential straight contour lines across plane
                const contourLevels: number[] = [];
                for (let k = 0; k < 7; k++) {
                  contourLevels.push(gradRes.minHeadM - 0.2 + (k / 6) * (gradRes.maxHeadM - gradRes.minHeadM + 0.4));
                }

                const cx = padL + pw / 2;
                const cy = padT + ph / 2;
                const rad = (gradRes.flowBearingDeg * Math.PI) / 180;
                const arrowLen = 58;
                const ax2 = cx + Math.sin(rad) * arrowLen;
                const ay2 = cy - Math.cos(rad) * arrowLen;

                return (
                  <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                    <rect x={padL} y={padT} width={pw} height={ph} fill="#faf8f4" stroke="#cfc8bc" />
                    {/* Equipotential lines: a*x + b*y + c = h */}
                    {contourLevels.map((lvl, idx) => {
                      const { planeA_dhdx: a, planeB_dhdy: b, planeC: c } = gradRes;
                      let p1: [number, number] | null = null;
                      let p2: [number, number] | null = null;
                      if (Math.abs(b) > Math.abs(a)) {
                        const y1 = (lvl - c - a * minX) / b;
                        const y2 = (lvl - c - a * maxX) / b;
                        p1 = [toX(minX), toY(y1)];
                        p2 = [toX(maxX), toY(y2)];
                      } else if (Math.abs(a) > 1e-9) {
                        const x1 = (lvl - c - b * minY) / a;
                        const x2 = (lvl - c - b * maxY) / a;
                        p1 = [toX(x1), toY(minY)];
                        p2 = [toX(x2), toY(maxY)];
                      }
                      if (!p1 || !p2) return null;
                      return (
                        <g key={idx}>
                          <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={PUB_COLORS.prussian} strokeOpacity={0.35} strokeDasharray="5 3" strokeWidth={1.3} />
                          <text x={(p1[0] + p2[0]) / 2} y={Math.max(padT + 12, Math.min(padT + ph - 6, (p1[1] + p2[1]) / 2 - 3))} fontSize={8.5} fill={PUB_COLORS.prussian}>
                            {lvl.toFixed(2)} m
                          </text>
                        </g>
                      );
                    })}

                    {/* Flow direction vector arrow */}
                    <line x1={cx} y1={cy} x2={ax2} y2={ay2} stroke={PUB_COLORS.teal} strokeWidth={3} />
                    <circle cx={ax2} cy={ay2} r={4.5} fill={PUB_COLORS.teal} />
                    <text x={ax2 + 7} y={ay2 + 3} fontSize={9.5} fontWeight={700} fill={PUB_COLORS.teal}>
                      Flow {gradRes.flowBearingDeg}° {gradRes.compassDirection}
                    </text>

                    {/* Well markers */}
                    {gradRes.observations.map((o) => (
                      <g key={o.id}>
                        <circle cx={toX(o.eastingM)} cy={toY(o.northingM)} r={5.5} fill={PUB_COLORS.claret} stroke="#fff" strokeWidth={1.4} />
                        <text x={toX(o.eastingM) + 7} y={toY(o.northingM) - 3} fontSize={8.8} fontWeight={700} fill="#18181b">
                          {o.wellId} ({o.headM.toFixed(2)} m)
                        </text>
                      </g>
                    ))}
                    <text x={padL + pw / 2} y={H - 8} textAnchor="middle" fontSize={10} fill="#524d46" fontWeight={600}>
                      Easting X (m)
                    </text>
                    <text x={14} y={padT + ph / 2} textAnchor="middle" fontSize={9.5} fill="#524d46" fontWeight={600} transform={`rotate(-90 14 ${padT + ph / 2})`}>
                      Northing Y (m)
                    </text>
                  </svg>
                );
              })()}
            </EditorialFigure>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 8: ECOLOGICAL RISK ASSESSMENT (ERA) SSD HC5 & SEDIMENT EqP    */}
      {/* ================================================================= */}
      {tab === 'era' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3 text-xs">
            <h2 className="font-semibold text-sm">ERA Exposure & Sediment EqP Inputs</h2>
            {[
              { label: 'Surface Water Conc (µg/L)', key: 'surfaceWaterConcUgL' as const, min: 0.1, max: 50, step: 0.2 },
              { label: 'Bulk Sediment Conc (mg/kg)', key: 'sedimentConcMgKg' as const, min: 0.02, max: 5, step: 0.05 },
              { label: 'Sediment TOC Fraction (f_oc)', key: 'sedimentTocFraction' as const, min: 0.005, max: 0.1, step: 0.002 },
              { label: 'Fish Bioconcentration BCF (L/kg)', key: 'bcfLKg' as const, min: 50, max: 3500, step: 50 },
              { label: 'Avian TRV (mg/kg-bw/day)', key: 'avianTrvMgKgDay' as const, min: 0.05, max: 1.5, step: 0.05 },
            ].map((ctl) => (
              <label key={ctl.key} className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#524d46] dark:text-[#a8a298]">{ctl.label}</span>
                  <span className="font-mono tabular-nums font-semibold">{eraParams[ctl.key]}</span>
                </div>
                <input
                  type="range"
                  min={ctl.min}
                  max={ctl.max}
                  step={ctl.step}
                  value={eraParams[ctl.key]}
                  onChange={(e) => setEraParams((p) => ({ ...p, [ctl.key]: Number(e.target.value) }))}
                  className="w-full accent-[#1d4e89]"
                />
              </label>
            ))}

            <div className="pt-2 border-t border-[#e5e0d5] dark:border-[#2a2a2a]">
              <div className="font-semibold mb-1.5">Species Chronic EC10 / NOEC (µg/L)</div>
              <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                {eraParams.speciesData.map((sp) => (
                  <div key={sp.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] italic">{sp.species}</span>
                    <input
                      type="number"
                      step="0.1"
                      value={sp.chronicEc10UgL}
                      onChange={(e) => {
                        const v = Math.max(0.05, Number(e.target.value));
                        setEraParams((p) => ({
                          ...p,
                          speciesData: p.speciesData.map((row) =>
                            row.id === sp.id ? { ...row, chronicEc10UgL: v } : row
                          ),
                        }));
                      }}
                      className="w-16 px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono text-right text-[11px]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </aside>

          <div className="lg:col-span-8 space-y-4">
            {!focusedMode && (
              <MathEquation
                displayMode
                equationNumber="(Eq. G.8)"
                label="Species Sensitivity Distribution (HC5), Sediment EqP & Food-Web HQ"
                latex="\mathrm{HC}_5 = 10^{\hat{\mu}_{\log_{10}} - 1.645\,\hat{\sigma}_{\log_{10}}}, \qquad C_{\mathrm{pw}} = \frac{C_{\mathrm{sed}}}{f_{\mathrm{oc}}\,K_{\mathrm{oc}}}, \qquad \mathrm{HQ}_{\mathrm{avian}} = \frac{C_{\mathrm{sw}}\,\mathrm{BCF}\,\mathrm{IR}_{\mathrm{fish}}}{\mathrm{TRV}}"
              />
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <FormulaInspectorCard
                label="SSD HC5 (95% Prot.)"
                value={`${eraRes.hc5UgL} µg/L`}
                sublabel={`HC50 = ${eraRes.hc50UgL} µg/L`}
                valueClassName="text-[#1d4e89] dark:text-[#93c5fd]"
                formulaExpr="\mathrm{HC}_5 = 10^{\mu - 1.645\sigma}"
                equationNumber="(G.8a)"
                inputs={[
                  { symbol: '\\mu', label: 'Log10 Mean', value: String(eraRes.muLog10) },
                  { symbol: '\\sigma', label: 'Log10 SD', value: String(eraRes.sigmaLog10) },
                ]}
                sensitivityDriver="Lower-tail invertebrate chronic EC10 sensitivity"
                sourceModel="ANZG / EPA SSD"
              />
              <FormulaInspectorCard
                label="Aquatic Water HQ"
                value={`${eraRes.aquaticHq}×`}
                sublabel={eraRes.aquaticHq > 1 ? 'Exceeds HC5 protective limit' : '95% species protected'}
                valueClassName={eraRes.aquaticHq > 1 ? 'text-[#9f1d35] dark:text-[#f87171]' : 'text-[#0f766e] dark:text-[#34d399]'}
                formulaExpr="\mathrm{HQ}_{\mathrm{aq}} = C_{\mathrm{sw}} / \mathrm{HC}_5"
                equationNumber="(G.8b)"
                inputs={[
                  { symbol: 'C_{\\mathrm{sw}}', label: 'Surface Water', value: `${eraParams.surfaceWaterConcUgL} µg/L` },
                ]}
                sensitivityDriver="Receiving stream concentration vs HC5"
                sourceModel="Aquatic Risk"
              />
              <FormulaInspectorCard
                label="Sediment EqP HQ"
                value={`${eraRes.sedimentEqpHq}×`}
                sublabel={`Porewater: ${eraRes.sedimentPorewaterUgL} µg/L`}
                valueClassName={eraRes.sedimentEqpHq > 1 ? 'text-[#9f1d35] dark:text-[#f87171]' : 'text-[#0f766e] dark:text-[#34d399]'}
                formulaExpr="\mathrm{HQ}_{\mathrm{sed}} = \frac{10^3 C_{\mathrm{sed}}}{f_{\mathrm{oc}} K_{\mathrm{oc}} \mathrm{HC}_5}"
                equationNumber="(G.8c)"
                inputs={[
                  { symbol: 'f_{\\mathrm{oc}}', label: 'Sediment TOC', value: `${(eraParams.sedimentTocFraction * 100).toFixed(1)}%` },
                ]}
                sensitivityDriver="Sediment organic carbon binding capacity"
                sourceModel="EPA EqP"
              />
              <FormulaInspectorCard
                label="Avian Food-Web HQ"
                value={`${eraRes.avianFoodWebHq}×`}
                sublabel={`Fish tissue: ${eraRes.fishTissueMgKg} mg/kg`}
                valueClassName={eraRes.avianFoodWebHq > 1 ? 'text-[#9f1d35] dark:text-[#f87171]' : 'text-[#0f766e] dark:text-[#34d399]'}
                formulaExpr="\mathrm{HQ}_{\mathrm{avian}} = \frac{C_{\mathrm{fish}}\,\mathrm{IR}}{\mathrm{TRV}}"
                equationNumber="(G.8d)"
                inputs={[
                  { symbol: 'D_{\\mathrm{av}}', label: 'Avian Dose', value: `${eraRes.avianDoseMgKgDay} mg/kg/d` },
                ]}
                sensitivityDriver="Trophic bioconcentration factor (BCF)"
                sourceModel="Food-Web Model"
              />
            </div>

            <EditorialFigure
              kicker={`SPECIES SENSITIVITY DISTRIBUTION (SSD) · ${site.code}`}
              title="Log-Normal Chronic Species Sensitivity Distribution & HC5 Protective Threshold"
              subtitle={`Empirical chronic EC10 values across ${eraRes.rankedSpecies.length} aquatic taxa vs. fitted cumulative log-normal SSD (HC5 = ${eraRes.hc5UgL} µg/L; Surface Water = ${eraParams.surfaceWaterConcUgL} µg/L).`}
              sourceNote={`Telluris CLM Ecological Risk Engine · ${receipt}`}
              methodNote="Log-Normal Parametric Species Sensitivity Distribution (95% Protection)"
              exportFilename={`fig_era_ssd_hc5_${site.code.toLowerCase()}`}
            >
              {(() => {
                const W = 680;
                const H = 240;
                const padL = 54;
                const padR = 24;
                const padT = 18;
                const padB = 36;
                const pw = W - padL - padR;
                const ph = H - padT - padB;
                const minL = eraRes.ssdCurve[0]?.log10C ?? -1;
                const maxL = eraRes.ssdCurve[eraRes.ssdCurve.length - 1]?.log10C ?? 2;
                const toX = (lc: number) => padL + ((Math.max(minL, Math.min(maxL, lc)) - minL) / Math.max(0.2, maxL - minL)) * pw;
                const toY = (paf: number) => padT + ph - (paf / 100) * ph;
                const curvePath = eraRes.ssdCurve.map((c, i) => `${i === 0 ? 'M' : 'L'} ${toX(c.log10C).toFixed(1)} ${toY(c.pafPct).toFixed(1)}`).join(' ');
                const hc5X = toX(Math.log10(Math.max(1e-4, eraRes.hc5UgL)));
                const swX = toX(Math.log10(Math.max(1e-4, eraParams.surfaceWaterConcUgL)));
                return (
                  <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                    <rect x={padL} y={padT} width={pw} height={ph} fill="#faf8f4" stroke="#cfc8bc" />
                    <line x1={padL} y1={toY(5)} x2={padL + pw} y2={toY(5)} stroke={PUB_COLORS.teal} strokeDasharray="4 3" />
                    <line x1={hc5X} y1={padT} x2={hc5X} y2={padT + ph} stroke={PUB_COLORS.teal} strokeWidth={1.6} />
                    <text x={hc5X + 4} y={padT + 14} fontSize={9.5} fontWeight={700} fill={PUB_COLORS.teal}>
                      HC5 = {eraRes.hc5UgL} µg/L
                    </text>
                    <line x1={swX} y1={padT} x2={swX} y2={padT + ph} stroke={PUB_COLORS.claret} strokeDasharray="5 3" strokeWidth={1.8} />
                    <text x={Math.min(padL + pw - 95, swX + 4)} y={padT + 28} fontSize={9.5} fontWeight={700} fill={PUB_COLORS.claret}>
                      Site Water ({eraParams.surfaceWaterConcUgL})
                    </text>
                    <path d={curvePath} fill="none" stroke={PUB_COLORS.prussian} strokeWidth={2.5} />
                    {eraRes.rankedSpecies.map((sp) => (
                      <circle
                        key={sp.id}
                        cx={toX(Math.log10(sp.chronicEc10UgL))}
                        cy={toY(sp.empiricalPafPct)}
                        r={4.2}
                        fill={PUB_COLORS.gold}
                        stroke="#fff"
                        strokeWidth={1.2}
                      />
                    ))}
                    <text x={padL + pw / 2} y={H - 8} textAnchor="middle" fontSize={10} fill="#524d46" fontWeight={600}>
                      log₁₀ Chronic Toxicity EC10 (µg/L)
                    </text>
                    <text x={14} y={padT + ph / 2} textAnchor="middle" fontSize={9.5} fill="#524d46" fontWeight={600} transform={`rotate(-90 14 ${padT + ph / 2})`}>
                      Potentially Affected Fraction (%)
                    </text>
                  </svg>
                );
              })()}
            </EditorialFigure>
          </div>
        </div>
      )}
    </div>
  );
};

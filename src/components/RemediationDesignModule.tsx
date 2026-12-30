import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Droplets,
  Flame,
  Filter,
  FlaskConical,
  Layers,
  Wind,
  Calculator,
  FileSpreadsheet,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  computeNaplRecovery,
  computePfasTreatmentTrain,
  computePumpAndTreatDesign,
  computeSveSpargingDesign,
  getDefaultNaplParams,
  getDefaultPfasTrainParams,
  getDefaultPumpAndTreatParams,
  getDefaultSveParams,
  type NaplRecoveryParams,
  type PfasTrainParams,
  type PumpAndTreatParams,
  type SveSpargingParams,
} from '../models/remediationEngineering';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { FormulaInspectorCard } from './FormulaInspectorCard';
import { MathEquation } from './MathEquation';
import { SubsurfaceGeochemTabs, type BoqPushPayload } from './SubsurfaceGeochemTabs';

export type RemediationTab = 'pt' | 'napl' | 'pfas' | 'sve' | 'vi' | 'isco' | 'aquifer' | 'cap_prb';

interface RemediationDesignModuleProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  initialTab?: RemediationTab;
  focusedMode?: boolean;
  coupledAquiferK?: { kMDay: number; tM2Day: number; sourceLabel: string } | null;
  coupledGradient?: { gradientI: number; bearingDeg: number; compass: string; sourceLabel: string } | null;
  onPushAquiferKT?: (kMDay: number, tM2Day: number, sourceLabel: string) => void;
  onPushBoqItem?: (item: BoqPushPayload) => void;
  onOpenChemDesk?: () => void;
  onOpenPractitionerStudio?: (tab: 'edd' | 'lithology' | 'screening' | 'boq') => void;
  onOpenFieldRisk?: (tab: 'mna' | 'redox' | 'era' | 'gantt') => void;
}

export const RemediationDesignModule: React.FC<RemediationDesignModuleProps> = ({
  site,
  jurisdiction,
  receipt,
  initialTab = 'pt',
  focusedMode = false,
  coupledAquiferK = null,
  coupledGradient = null,
  onPushAquiferKT,
  onPushBoqItem,
  onOpenChemDesk,
  onOpenPractitionerStudio,
  onOpenFieldRisk,
}) => {
  const [activeTab, setActiveTab] = useState<RemediationTab>(initialTab);
  const [ptParams, setPtParams] = useState<PumpAndTreatParams>(() =>
    getDefaultPumpAndTreatParams(site)
  );
  const [naplParams, setNaplParams] = useState<NaplRecoveryParams>(() =>
    getDefaultNaplParams(site)
  );
  const [pfasParams, setPfasParams] = useState<PfasTrainParams>(() =>
    getDefaultPfasTrainParams(site, jurisdiction)
  );
  const [sveParams, setSveParams] = useState<SveSpargingParams>(() => getDefaultSveParams());

  // Crosshair hover states for all 4 interactive SVG charts
  const [ptHoverIdx, setPtHoverIdx] = useState<number | null>(null);
  const [naplHoverYr, setNaplHoverYr] = useState<number | null>(null);
  const [pfasHoverIdx, setPfasHoverIdx] = useState<number | null>(null);
  const [sveHoverIdx, setSveHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    setPtParams(getDefaultPumpAndTreatParams(site));
    setNaplParams(getDefaultNaplParams(site));
    setPfasParams(getDefaultPfasTrainParams(site, jurisdiction));
  }, [site, jurisdiction]);

  useEffect(() => {
    if (coupledAquiferK && coupledAquiferK.kMDay > 0) {
      setPtParams((prev) => ({ ...prev, hydraulicCondMDay: coupledAquiferK.kMDay }));
    }
  }, [coupledAquiferK]);

  useEffect(() => {
    if (coupledGradient && coupledGradient.gradientI > 0) {
      setPtParams((prev) => ({ ...prev, hydraulicGradient: coupledGradient.gradientI }));
    }
  }, [coupledGradient]);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const pt = useMemo(
    () => computePumpAndTreatDesign(ptParams, jurisdiction),
    [ptParams, jurisdiction]
  );
  const napl = useMemo(() => computeNaplRecovery(naplParams), [naplParams]);
  const pfas = useMemo(() => computePfasTreatmentTrain(pfasParams), [pfasParams]);
  const sve = useMemo(() => computeSveSpargingDesign(sveParams), [sveParams]);

  const cur = jurisdiction.currency;

  const tabs: { id: RemediationTab; label: string; icon: React.ReactNode; sub: string }[] = [
    {
      id: 'pt',
      label: 'Pump & Treat Capture',
      icon: <Droplets className="w-3.5 h-3.5" />,
      sub: 'Theis drawdown & stagnation width',
    },
    {
      id: 'napl',
      label: 'LNAPL / DNAPL Recovery',
      icon: <Flame className="w-3.5 h-3.5" />,
      sub: 'ASTM E2856 Tₙ & pool lifetime',
    },
    {
      id: 'pfas',
      label: 'PFAS Treatment Train',
      icon: <Filter className="w-3.5 h-3.5" />,
      sub: 'GAC vs IX vs SAFF + SCWO',
    },
    {
      id: 'sve',
      label: 'SVE & Air Sparging',
      icon: <Wind className="w-3.5 h-3.5" />,
      sub: 'Pneumatic ROI & blower sizing',
    },
    {
      id: 'vi',
      label: 'Vapor Intrusion (J&E)',
      icon: <Wind className="w-3.5 h-3.5" />,
      sub: 'Johnson–Ettinger & SSD sizing',
    },
    {
      id: 'isco',
      label: 'ISCO / ISCR Dosing',
      icon: <FlaskConical className="w-3.5 h-3.5" />,
      sub: 'NOD stoichiometry & DPT grid',
    },
    {
      id: 'aquifer',
      label: 'Aquifer Test (K/T/S)',
      icon: <Activity className="w-3.5 h-3.5" />,
      sub: 'Cooper–Jacob & Bouwer–Rice',
    },
    {
      id: 'cap_prb',
      label: 'Cap & PRB Barrier',
      icon: <Layers className="w-3.5 h-3.5" />,
      sub: 'Giroud–Bonaparte & ZVI longevity',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#9a7332] dark:text-[#d6b16a]">
              Unified Subsurface &amp; Remediation Engineering Suite · {site.code} · {jurisdiction.frameworkCode}
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#18181b] dark:text-[#f3f1ec] tracking-tight">
              Remediation, Subsurface Hydraulics &amp; Geochemical Design
            </h1>
            <p className="text-xs sm:text-sm text-[#524d46] dark:text-[#a8a298] max-w-3xl">
              Eight deterministic solvers with live cross-studio coupling: P&amp;T capture, ASTM E2856 NAPL, PFAS trains, SVE ROI, Johnson–Ettinger vapor intrusion, ISCO/ISCR dosing, Aquifer K/T/S testing, and Cap/PRB barriers.
            </p>
            {coupledAquiferK && (
              <div className="inline-flex items-center gap-1.5 mt-1 px-2.5 py-0.5 rounded bg-[#eef5f3] dark:bg-[#11221e] border border-[#9fd0c4] dark:border-[#1e3d36] text-[11px] font-mono text-[#0f766e] dark:text-[#34d399]">
                <CheckCircle2 className="w-3 h-3" />
                Live Coupled Aquifer Test: K = {coupledAquiferK.kMDay} m/d · T = {coupledAquiferK.tM2Day} m²/d ({coupledAquiferK.sourceLabel})
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenPractitionerStudio && (
              <button
                type="button"
                onClick={() => onOpenPractitionerStudio('boq')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#0f766e] hover:bg-[#0d5f59] text-white whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Open BoQ Estimator
              </button>
            )}
            {onOpenFieldRisk && (
              <button
                type="button"
                onClick={() => onOpenFieldRisk('gantt')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#cfc8bc] dark:border-[#323232] bg-[#faf8f4] dark:bg-[#202020] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#b91c1c] whitespace-nowrap shrink-0"
              >
                <Calculator className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#f87171]" />
                Remediation Gantt
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* 4-Tab Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`text-left px-3.5 py-2.5 rounded-md border transition-colors ${
                  active
                    ? 'bg-[#b91c1c] text-white border-[#b91c1c]'
                    : 'bg-[#faf8f4] dark:bg-[#1e1e1e] text-[#18181b] dark:text-[#f3f1ec] border-[#d6d0c4] dark:border-[#2e2e2e] hover:border-[#b91c1c]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {t.icon}
                  <span>{t.label}</span>
                </div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    active ? 'text-white/85' : 'text-[#645f57] dark:text-[#9c968d]'
                  }`}
                >
                  {t.sub}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* TAB 1: PUMP-AND-TREAT CAPTURE ZONE & WELLHEAD HYDRAULIC DESIGNER      */}
      {/* ===================================================================== */}
      {activeTab === 'pt' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Controls Rail */}
          <aside className="lg:col-span-4 bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Extraction Wellfield Parameters
              </h2>
              <span
                className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${
                  pt.verdict === 'FULL CAPTURE'
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-600/30'
                    : pt.verdict === 'DEWATERING RISK'
                    ? 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-600/30'
                    : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-600/30'
                }`}
              >
                {pt.verdict}
              </span>
            </div>

            {[
              {
                label: 'Total Extraction Rate Q (m³/d)',
                val: ptParams.pumpingRateM3Day,
                min: 30,
                max: 650,
                step: 10,
                fmt: (v: number) => `${v} m³/d`,
                onChange: (v: number) => setPtParams((p) => ({ ...p, pumpingRateM3Day: v })),
              },
              {
                label: 'Extraction Wells (N)',
                val: ptParams.numWells,
                min: 1,
                max: 6,
                step: 1,
                fmt: (v: number) => `${v} well${v > 1 ? 's' : ''}`,
                onChange: (v: number) => setPtParams((p) => ({ ...p, numWells: v })),
              },
              {
                label: 'Inter-Well Spacing (m)',
                val: ptParams.wellSpacingM,
                min: 12,
                max: 80,
                step: 2,
                fmt: (v: number) => `${v} m`,
                onChange: (v: number) => setPtParams((p) => ({ ...p, wellSpacingM: v })),
              },
              {
                label: 'Hydraulic Conductivity K (m/d)',
                val: ptParams.hydraulicConductivityMDay,
                min: 0.5,
                max: 40,
                step: 0.5,
                fmt: (v: number) => `${v.toFixed(1)} m/d`,
                onChange: (v: number) =>
                  setPtParams((p) => ({ ...p, hydraulicConductivityMDay: v })),
              },
              {
                label: 'Saturated Thickness b (m)',
                val: ptParams.aquiferThicknessM,
                min: 3,
                max: 25,
                step: 0.5,
                fmt: (v: number) => `${v.toFixed(1)} m`,
                onChange: (v: number) => setPtParams((p) => ({ ...p, aquiferThicknessM: v })),
              },
              {
                label: 'Hydraulic Gradient i',
                val: ptParams.hydraulicGradient,
                min: 0.001,
                max: 0.03,
                step: 0.001,
                fmt: (v: number) => v.toFixed(3),
                onChange: (v: number) => setPtParams((p) => ({ ...p, hydraulicGradient: v })),
              },
              {
                label: 'Target Plume Width (m)',
                val: ptParams.plumeWidthM,
                min: 25,
                max: 240,
                step: 5,
                fmt: (v: number) => `${v} m`,
                onChange: (v: number) => setPtParams((p) => ({ ...p, plumeWidthM: v })),
              },
            ].map((ctl) => (
              <div key={ctl.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#524d46] dark:text-[#a8a298]">{ctl.label}</span>
                  <span className="font-mono tabular-nums font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    {ctl.fmt(ctl.val)}
                  </span>
                </div>
                <input
                  type="range"
                  className="sci-slider"
                  min={ctl.min}
                  max={ctl.max}
                  step={ctl.step}
                  value={ctl.val}
                  onChange={(e) => ctl.onChange(Number(e.target.value))}
                />
              </div>
            ))}
          </aside>

          {/* Main Results */}
          <div className="lg:col-span-8 space-y-5">
            {!focusedMode && (
              <MathEquation
                displayMode
                equationNumber="(Eq. R.1)"
                label="Pump-and-Treat Analytical Capture Envelope & Theis Superposition"
                latex={
                  'W_{\\infty} = \\frac{Q}{K b i}, \\quad x_s = -\\frac{Q}{2\\pi K b i}, \\quad s(x,y,t) = \\sum_{j=1}^{N} \\frac{Q_j}{4\\pi T}\\,W\\!\\left(\\frac{r_j^2 S}{4 T t}\\right)'
                }
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
              <FormulaInspectorCard
                label="Capture Efficiency"
                value={`${pt.captureEfficiencyPct.toFixed(1)}%`}
                sublabel={`Eff. width ${pt.effectiveSystemWidthM} m vs ${ptParams.plumeWidthM} m plume`}
                valueClassName={
                  pt.captureEfficiencyPct >= 95
                    ? 'text-[#0f766e] dark:text-[#34d399]'
                    : 'text-[#b91c1c] dark:text-[#f87171]'
                }
                formulaExpr={'\\eta_{\\mathrm{cap}} = \\min\\!\\left(100\\%,\\; \\frac{W_{\\mathrm{eff}}}{W_{\\mathrm{plume}}}\\times 100\\%\\right)'}
                equationNumber="(R.1a)"
                inputs={[
                  { symbol: 'W_\\infty', label: 'Asymptotic Width', value: `${pt.asymptoticCaptureWidthM} m` },
                  { symbol: 'W_0', label: 'Well-Line Width', value: `${pt.wellLineCaptureWidthM} m` },
                  { symbol: 'x_s', label: 'Stagnation Point', value: `${pt.stagnationPointM} m` },
                ]}
                sensitivityDriver="Total Q / (K·b·i) ratio"
                sourceModel="Remediation · P&T"
              />
              <FormulaInspectorCard
                label="Max Well Drawdown"
                value={`${pt.maxWellDrawdownM.toFixed(2)} m`}
                sublabel={`${pt.dewateringFractionPct.toFixed(0)}% of saturated b (${ptParams.aquiferThicknessM} m)`}
                valueClassName={
                  pt.dewateringFractionPct > 65
                    ? 'text-[#b91c1c] dark:text-[#f87171]'
                    : 'text-[#1d4e89] dark:text-[#60a5fa]'
                }
                formulaExpr={'s_{\\max} = \\sum_{j=1}^{N} \\frac{Q_j}{4\\pi T}\\,W(u_j)'}
                equationNumber="(R.1b)"
                inputs={[
                  { symbol: 'T', label: 'Transmissivity K·b', value: `${pt.transmissivityM2Day} m²/d` },
                  { symbol: 'Q_j', label: 'Flow per Well', value: `${(ptParams.pumpingRateM3Day / ptParams.numWells).toFixed(1)} m³/d` },
                  { symbol: 'S', label: 'Storativity', value: `${ptParams.storativity}` },
                ]}
                sensitivityDriver="Well count N & transmissivity T"
                sourceModel="Remediation · Theis"
              />
              <FormulaInspectorCard
                label="Hydraulic Power & Cost"
                value={`${pt.hydraulicPowerKw.toFixed(2)} kW`}
                sublabel={`${cur} ${pt.annualPowerCost.toLocaleString()}/yr (${pt.annualEnergyKwh.toLocaleString()} kWh)`}
                formulaExpr={'P_h = \\frac{\\rho g Q \\cdot \\mathrm{TDH}}{\\eta_{\\mathrm{pump}}}'}
                equationNumber="(R.1c)"
                inputs={[
                  { symbol: 'Q', label: 'Total Extraction', value: `${ptParams.pumpingRateM3Day} m³/d` },
                  { symbol: '\\eta_p', label: 'Wire-to-Water Eff.', value: `${(ptParams.pumpEfficiency * 100).toFixed(0)}%` },
                ]}
                sensitivityDriver="Total dynamic head & Q"
                sourceModel="Remediation · Hydraulics"
              />
              <FormulaInspectorCard
                label="Treatment Vessels"
                value={`${pt.recommendedGacVessels} vessels`}
                sublabel="Lead-lag GAC/IX pairs at 10-min EBCT"
                formulaExpr={'N_v = 2\\,\\left\\lceil \\frac{Q}{Q_{\\mathrm{vessel}}} \\right\\rceil'}
                equationNumber="(R.1d)"
                inputs={[
                  { symbol: 'q_D', label: 'Darcy Flux K·i', value: `${pt.darcyFluxMDay} m/d` },
                  { symbol: 'x_s', label: 'Down-Gradient Capture', value: `${pt.stagnationPointM} m` },
                ]}
                sensitivityDriver="Design extraction Q"
                sourceModel="Remediation · Plant Sizing"
              />
            </div>

            {/* Capture Zone Plan View SVG with Live Crosshair */}
            <EditorialFigure
              kicker="Hydraulic Containment Plan View"
              title="2D Capture-Zone Dividing Streamlines & Stagnation Envelope"
              subtitle={`Groundwater flows left-to-right (gradient i = ${ptParams.hydraulicGradient.toFixed(3)}). Hover across the domain to inspect exact capture half-width and stagnation offset.`}
              sourceNote={`Analytical Javandel–Tsang / Theis capture geometry · ${site.code}`}
              methodNote={`N = ${ptParams.numWells} wells · Q = ${ptParams.pumpingRateM3Day} m³/d`}
              exportFilename={`${site.code}_pt_capture_zone`}
              receipt={receipt}
            >
              {(() => {
                const W = 720;
                const H = 290;
                const padL = 56;
                const padR = 24;
                const padT = 22;
                const padB = 38;
                const plotW = W - padL - padR;
                const plotH = H - padT - padB;
                const xMin = -Math.max(45, pt.stagnationPointM * 1.45);
                const xMax = 210;
                const yMax = Math.max(ptParams.plumeWidthM * 0.85, pt.asymptoticCaptureWidthM * 0.65, 75);
                const toX = (xM: number) => padL + ((xM - xMin) / (xMax - xMin)) * plotW;
                const toY = (yM: number) => padT + plotH / 2 - (yM / yMax) * (plotH / 2);

                const upperPts = pt.captureEnvelope.map((p) => `${toX(p.xM).toFixed(1)},${toY(p.yUpperM).toFixed(1)}`).join(' ');
                const lowerPts = [...pt.captureEnvelope]
                  .reverse()
                  .map((p) => `${toX(p.xM).toFixed(1)},${toY(p.yLowerM).toFixed(1)}`)
                  .join(' ');
                const polyPts = `${upperPts} ${lowerPts}`;

                const hovered = ptHoverIdx !== null ? pt.captureEnvelope[ptHoverIdx] : null;

                return (
                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="w-full h-auto select-none cursor-crosshair"
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const mx = ((e.clientX - rect.left) / rect.width) * W;
                      const xVal = xMin + ((mx - padL) / plotW) * (xMax - xMin);
                      let best = 0;
                      let bestDist = Infinity;
                      pt.captureEnvelope.forEach((p, idx) => {
                        const d = Math.abs(p.xM - xVal);
                        if (d < bestDist) {
                          bestDist = d;
                          best = idx;
                        }
                      });
                      setPtHoverIdx(best);
                    }}
                    onMouseLeave={() => setPtHoverIdx(null)}
                  >
                    {/* Grid */}
                    <line x1={padL} y1={toY(0)} x2={W - padR} y2={toY(0)} stroke="#cbd5e1" strokeWidth="1" strokeDasharray="4 4" />
                    <line x1={toX(0)} y1={padT} x2={toX(0)} y2={H - padB} stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 3" />

                    {/* Target Plume Corridor */}
                    <rect
                      x={toX(0)}
                      y={toY(ptParams.plumeWidthM / 2)}
                      width={Math.max(4, toX(xMax) - toX(0))}
                      height={Math.max(4, toY(-ptParams.plumeWidthM / 2) - toY(ptParams.plumeWidthM / 2))}
                      fill={PUB_COLORS.claret}
                      fillOpacity={0.1}
                      stroke={PUB_COLORS.claret}
                      strokeDasharray="5 3"
                      strokeWidth="1.2"
                    />
                    <text x={W - padR - 6} y={toY(ptParams.plumeWidthM / 2) - 4} textAnchor="end" fontSize="9.5" fill={PUB_COLORS.claret} fontWeight="600">
                      Target Plume ({ptParams.plumeWidthM} m)
                    </text>

                    {/* Capture Envelope Polygon */}
                    <polygon
                      points={polyPts}
                      fill={PUB_COLORS.teal}
                      fillOpacity={0.16}
                      stroke={PUB_COLORS.teal}
                      strokeWidth="2"
                    />

                    {/* Stagnation point marker */}
                    <circle cx={toX(-pt.stagnationPointM)} cy={toY(0)} r="4.5" fill={PUB_COLORS.prussian} stroke="#ffffff" strokeWidth="1.5" />
                    <text
                      x={toX(-pt.stagnationPointM)}
                      y={toY(0) - 9}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill={PUB_COLORS.prussian}
                      fontWeight="700"
                    >
                      Stagnation (-{pt.stagnationPointM} m)
                    </text>

                    {/* Extraction Wells */}
                    {pt.wellYCoordsM.map((wy, idx) => (
                      <g key={idx}>
                        <circle cx={toX(0)} cy={toY(wy)} r="5" fill={PUB_COLORS.obsidian} stroke="#ffffff" strokeWidth="1.5" />
                        <text x={toX(0) + 8} y={toY(wy) + 3} fontSize="9" fill={PUB_COLORS.obsidian} fontFamily="IBM Plex Mono, monospace">
                          EW-{idx + 1}
                        </text>
                      </g>
                    ))}

                    {/* Live Hover Crosshair */}
                    {hovered && (
                      <g pointerEvents="none">
                        <line x1={toX(hovered.xM)} y1={padT} x2={toX(hovered.xM)} y2={H - padB} stroke="#0f172a" strokeWidth="1" strokeDasharray="3 3" />
                        <circle cx={toX(hovered.xM)} cy={toY(hovered.yUpperM)} r="4" fill={PUB_COLORS.teal} stroke="#fff" strokeWidth="1.5" />
                        <circle cx={toX(hovered.xM)} cy={toY(hovered.yLowerM)} r="4" fill={PUB_COLORS.teal} stroke="#fff" strokeWidth="1.5" />
                        <rect
                          x={Math.min(W - 196, Math.max(padL + 6, toX(hovered.xM) + 8))}
                          y={padT + 4}
                          width="184"
                          height="42"
                          rx="4"
                          fill="#0f172a"
                          fillOpacity="0.93"
                        />
                        <text
                          x={Math.min(W - 188, Math.max(padL + 14, toX(hovered.xM) + 16))}
                          y={padT + 20}
                          fontSize="10"
                          fill="#f8fafc"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          x = {hovered.xM >= 0 ? `+${hovered.xM}` : hovered.xM} m {hovered.xM >= 0 ? '(up-grad)' : '(down-grad)'}
                        </text>
                        <text
                          x={Math.min(W - 188, Math.max(padL + 14, toX(hovered.xM) + 16))}
                          y={padT + 35}
                          fontSize="10"
                          fill="#34d399"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          Capture Width = {(hovered.yUpperM * 2).toFixed(1)} m
                        </text>
                      </g>
                    )}

                    {/* Axes */}
                    <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke="#64748b" strokeWidth="1" />
                    <line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke="#64748b" strokeWidth="1" />
                    <text x={padL + plotW / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="#475569">
                      Distance Along Regional Flow Direction x (m) · Up-Gradient (+x) → Extraction Line (0) → Stagnation (−x)
                    </text>
                    <text x={16} y={padT + plotH / 2} textAnchor="middle" fontSize="10" fill="#475569" transform={`rotate(-90 16 ${padT + plotH / 2})`}>
                      Cross-Gradient y (m)
                    </text>
                  </svg>
                );
              })()}
            </EditorialFigure>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: LNAPL / DNAPL RECOVERY TRANSMISSIVITY & POOL LIFETIME          */}
      {/* ===================================================================== */}
      {activeTab === 'napl' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                NAPL Phase &amp; Aquifer Controls
              </h2>
              <div className="inline-flex rounded border border-[#cfc8bc] dark:border-[#333] overflow-hidden text-[11px]">
                {(['LNAPL', 'DNAPL'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() =>
                      setNaplParams((p) => ({
                        ...p,
                        naplType: t,
                        naplDensityKgM3: t === 'DNAPL' ? 1460 : 835,
                        naplViscosityCp: t === 'DNAPL' ? 0.65 : 2.1,
                      }))
                    }
                    className={`px-2.5 py-1 font-mono font-semibold ${
                      naplParams.naplType === t
                        ? 'bg-[#b91c1c] text-white'
                        : 'bg-[#faf8f4] dark:bg-[#202020] text-[#524d46] dark:text-[#a8a298]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#524d46] dark:text-[#a8a298]">Recovery Technology</label>
              <select
                value={naplParams.recoverySystem}
                onChange={(e) =>
                  setNaplParams((p) => ({
                    ...p,
                    recoverySystem: e.target.value as NaplRecoveryParams['recoverySystem'],
                  }))
                }
                className="w-full rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] px-2.5 py-1.5 text-xs text-[#18181b] dark:text-[#f3f1ec]"
              >
                <option value="skimmer">Belt / Pneumatic Skimmer (Gravity)</option>
                <option value="dual_phase">Multi-Phase Extraction (MPE / Vacuum)</option>
                <option value="thermal_enhanced">Thermal-Enhanced Recovery (STEAM/ERH)</option>
              </select>
            </div>

            {[
              {
                label: 'In-Well NAPL Thickness bₙ (m)',
                val: naplParams.inWellThicknessM,
                min: 0.1,
                max: 2.5,
                step: 0.05,
                fmt: (v: number) => `${v.toFixed(2)} m`,
                onChange: (v: number) => setNaplParams((p) => ({ ...p, inWellThicknessM: v })),
              },
              {
                label: 'Aquifer Conductivity K_w (m/d)',
                val: naplParams.waterConductivityMDay,
                min: 0.2,
                max: 25,
                step: 0.2,
                fmt: (v: number) => `${v.toFixed(1)} m/d`,
                onChange: (v: number) => setNaplParams((p) => ({ ...p, waterConductivityMDay: v })),
              },
              {
                label: 'NAPL Viscosity μₙ (cP)',
                val: naplParams.naplViscosityCp,
                min: 0.4,
                max: 18,
                step: 0.2,
                fmt: (v: number) => `${v.toFixed(1)} cP`,
                onChange: (v: number) => setNaplParams((p) => ({ ...p, naplViscosityCp: v })),
              },
              {
                label: 'Residual Saturation Sₙᵣ',
                val: naplParams.residualSaturation,
                min: 0.05,
                max: 0.25,
                step: 0.01,
                fmt: (v: number) => `${(v * 100).toFixed(0)}%`,
                onChange: (v: number) => setNaplParams((p) => ({ ...p, residualSaturation: v })),
              },
              {
                label: 'Source Footprint Area (m²)',
                val: naplParams.sourceAreaM2,
                min: 200,
                max: 8000,
                step: 100,
                fmt: (v: number) => `${v.toLocaleString()} m²`,
                onChange: (v: number) => setNaplParams((p) => ({ ...p, sourceAreaM2: v })),
              },
            ].map((ctl) => (
              <div key={ctl.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#524d46] dark:text-[#a8a298]">{ctl.label}</span>
                  <span className="font-mono tabular-nums font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    {ctl.fmt(ctl.val)}
                  </span>
                </div>
                <input
                  type="range"
                  className="sci-slider"
                  min={ctl.min}
                  max={ctl.max}
                  step={ctl.step}
                  value={ctl.val}
                  onChange={(e) => ctl.onChange(Number(e.target.value))}
                />
              </div>
            ))}
          </aside>

          <div className="lg:col-span-8 space-y-5">
            {!focusedMode && (
              <MathEquation
                displayMode
                equationNumber="(Eq. R.2)"
                label="ASTM E2856 NAPL Transmissivity & Hydraulic Endpoint Decay"
                latex={
                  'T_n = \\int_{z_1}^{z_2} K_w \\frac{\\rho_n}{\\rho_w} \\frac{\\mu_w}{\\mu_n}\\,k_{rn}(S_n)\\,dz, \\qquad T_n(t) = T_{n,0}\\,e^{-k_{\\mathrm{rec}} t}'
                }
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
              <FormulaInspectorCard
                label="NAPL Transmissivity Tₙ"
                value={`${napl.naplTransmissivityFt2Day.toFixed(3)} ft²/d`}
                sublabel={`${napl.naplTransmissivityM2Day.toFixed(4)} m²/d · ${napl.endpointStatus}`}
                valueClassName={
                  napl.naplTransmissivityFt2Day < 0.1
                    ? 'text-[#0f766e] dark:text-[#34d399]'
                    : 'text-[#b91c1c] dark:text-[#f87171]'
                }
                formulaExpr={'T_n = K_w\\,\\frac{\\rho_n \\mu_w}{\\rho_w \\mu_n}\\,k_{rn}\\,b_{\\mathrm{eff}}'}
                equationNumber="(R.2a)"
                inputs={[
                  { symbol: 'k_{rn}', label: 'Relative Perm.', value: `${napl.relativePermeabilityKrn}` },
                  { symbol: '\\rho_n', label: 'NAPL Density', value: `${naplParams.naplDensityKgM3} kg/m³` },
                  { symbol: 'T_{\\mathrm{ITRC}}', label: 'ITRC Cutoff', value: '0.10–0.80 ft²/d' },
                ]}
                sensitivityDriver="In-well thickness b_n & viscosity μ_n"
                sourceModel="ASTM E2856"
              />
              <FormulaInspectorCard
                label="Recoverable vs Residual"
                value={`${napl.recoverableVolumeM3.toFixed(1)} m³`}
                sublabel={`${napl.residualLockedVolumeM3.toFixed(1)} m³ residual locked (of ${napl.initialNaplVolumeM3} m³)`}
                formulaExpr={'V_{\\mathrm{rec}} = A\\,b_{\\mathrm{eff}}\\,\\phi\\,(S_n - S_{nr})'}
                equationNumber="(R.2b)"
                inputs={[
                  { symbol: 'V_0', label: 'Total Free Phase', value: `${napl.initialNaplVolumeM3} m³` },
                  { symbol: 'S_{nr}', label: 'Residual Sat.', value: `${(naplParams.residualSaturation * 100).toFixed(0)}%` },
                ]}
                sensitivityDriver="Residual saturation S_nr & porosity"
                sourceModel="Brooks–Corey"
              />
              <FormulaInspectorCard
                label="Years to ITRC Endpoint"
                value={`${napl.yearsToItrcEndpoint.toFixed(1)} yr`}
                sublabel={`Initial intake ${napl.initialRecoveryRateLDay.toFixed(0)} L/d`}
                valueClassName="text-[#1d4e89] dark:text-[#60a5fa]"
                formulaExpr={'t_{\\mathrm{end}} = \\frac{1}{k_{\\mathrm{rec}}}\\ln\\!\\left(\\frac{T_{n,0}}{0.0093}\\right)'}
                equationNumber="(R.2c)"
                inputs={[
                  { symbol: 'Q_{n,0}', label: 'Initial Recovery', value: `${napl.initialRecoveryRateLDay} L/d` },
                  { symbol: 'S_{\\mathrm{sys}}', label: 'Recovery Mode', value: naplParams.recoverySystem.replace('_', ' ') },
                ]}
                sensitivityDriver="Vacuum/thermal enhancement factor"
                sourceModel="ITRC LNAPL-3"
              />
              <FormulaInspectorCard
                label="Natural Pool Lifetime"
                value={`${napl.dnaplPoolLifetimeYr.toFixed(0)} yr`}
                sublabel={`Dissolved flux ${napl.dissolvedMassFluxKgYr.toFixed(1)} kg/yr`}
                formulaExpr={'\\tau_{\\mathrm{pool}} = \\frac{M_{\\mathrm{NAPL}}}{J_{\\mathrm{diss}}}'}
                equationNumber="(R.2d)"
                inputs={[
                  { symbol: 'J_d', label: 'Dissolved Flux', value: `${napl.dissolvedMassFluxKgYr} kg/yr` },
                  { symbol: 'v', label: 'Darcy Velocity', value: `${naplParams.darcyVelocityMYr} m/yr` },
                ]}
                sensitivityDriver="Effective solubility & aquifer flux"
                sourceModel="Mass-Transfer"
              />
            </div>

            <EditorialFigure
              kicker="ASTM E2856 Hydraulic Recovery Trajectory"
              title={`${naplParams.naplType} Transmissivity Depletion & Cumulative Volume Recovered`}
              subtitle="Dashed line marks the ITRC hydraulic recovery practical endpoint (0.10 ft²/d ≈ 0.0093 m²/d). Hover across years 0–15 to inspect live depletion rates."
              sourceNote={`Brooks–Corey relative permeability & radial skimming decay · ${site.code}`}
              methodNote={`${naplParams.naplType} · ${naplParams.recoverySystem}`}
              exportFilename={`${site.code}_napl_depletion`}
              receipt={receipt}
            >
              {(() => {
                const W = 720;
                const H = 265;
                const padL = 58;
                const padR = 54;
                const padT = 22;
                const padB = 36;
                const plotW = W - padL - padR;
                const plotH = H - padT - padB;
                const maxTn = Math.max(0.02, napl.naplTransmissivityM2Day * 1.15);
                const maxCum = Math.max(1, napl.recoverableVolumeM3 * 1.08);
                const toX = (yr: number) => padL + (yr / 15) * plotW;
                const toYTn = (tn: number) => padT + plotH - (tn / maxTn) * plotH;
                const toYCum = (v: number) => padT + plotH - (v / maxCum) * plotH;

                const tnPath = napl.depletionCurve
                  .map((d, i) => `${i === 0 ? 'M' : 'L'}${toX(d.year).toFixed(1)},${toYTn(d.transmissivityM2Day).toFixed(1)}`)
                  .join(' ');
                const cumPath = napl.depletionCurve
                  .map((d, i) => `${i === 0 ? 'M' : 'L'}${toX(d.year).toFixed(1)},${toYCum(d.cumulativeRecoveredM3).toFixed(1)}`)
                  .join(' ');
                const itrcY = toYTn(0.0093);
                const hov = naplHoverYr !== null ? napl.depletionCurve[naplHoverYr] : null;

                return (
                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="w-full h-auto select-none cursor-crosshair"
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const mx = ((e.clientX - rect.left) / rect.width) * W;
                      const yr = Math.max(0, Math.min(15, Math.round(((mx - padL) / plotW) * 15)));
                      setNaplHoverYr(yr);
                    }}
                    onMouseLeave={() => setNaplHoverYr(null)}
                  >
                    {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                      const y = padT + plotH * (1 - f);
                      return (
                        <g key={f}>
                          <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                          <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="9" fill="#64748b" fontFamily="IBM Plex Mono, monospace">
                            {(maxTn * f).toFixed(3)}
                          </text>
                        </g>
                      );
                    })}

                    {/* ITRC Endpoint threshold */}
                    {itrcY >= padT && itrcY <= padT + plotH && (
                      <g>
                        <line x1={padL} y1={itrcY} x2={W - padR} y2={itrcY} stroke={PUB_COLORS.teal} strokeWidth="1.3" strokeDasharray="5 3" />
                        <text x={W - padR - 4} y={itrcY - 4} textAnchor="end" fontSize="9" fill={PUB_COLORS.teal} fontWeight="600">
                          ITRC Cutoff (0.1 ft²/d)
                        </text>
                      </g>
                    )}

                    <path d={tnPath} fill="none" stroke={PUB_COLORS.claret} strokeWidth="2.4" />
                    <path d={cumPath} fill="none" stroke={PUB_COLORS.prussian} strokeWidth="2" strokeDasharray="6 3" />

                    {hov && (
                      <g pointerEvents="none">
                        <line x1={toX(hov.year)} y1={padT} x2={toX(hov.year)} y2={padT + plotH} stroke="#0f172a" strokeWidth="1" strokeDasharray="3 3" />
                        <circle cx={toX(hov.year)} cy={toYTn(hov.transmissivityM2Day)} r="4.5" fill={PUB_COLORS.claret} stroke="#fff" strokeWidth="1.5" />
                        <circle cx={toX(hov.year)} cy={toYCum(hov.cumulativeRecoveredM3)} r="4" fill={PUB_COLORS.prussian} stroke="#fff" strokeWidth="1.5" />
                        <rect
                          x={Math.min(W - 215, Math.max(padL + 6, toX(hov.year) + 10))}
                          y={padT + 6}
                          width="202"
                          height="52"
                          rx="4"
                          fill="#0f172a"
                          fillOpacity="0.93"
                        />
                        <text x={Math.min(W - 207, Math.max(padL + 14, toX(hov.year) + 18))} y={padT + 21} fontSize="9.5" fill="#f8fafc" fontFamily="IBM Plex Mono, monospace">
                          Year {hov.year} · Intake {hov.recoveryRateLDay} L/d
                        </text>
                        <text x={Math.min(W - 207, Math.max(padL + 14, toX(hov.year) + 18))} y={padT + 35} fontSize="9.5" fill="#fca5a5" fontFamily="IBM Plex Mono, monospace">
                          T_n = {hov.transmissivityM2Day.toFixed(4)} m²/d
                        </text>
                        <text x={Math.min(W - 207, Math.max(padL + 14, toX(hov.year) + 18))} y={padT + 49} fontSize="9.5" fill="#93c5fd" fontFamily="IBM Plex Mono, monospace">
                          Recovered = {hov.cumulativeRecoveredM3} m³ ({(100 - hov.remainingMobilePct).toFixed(0)}%)
                        </text>
                      </g>
                    )}

                    <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="#64748b" strokeWidth="1" />
                    {[0, 3, 6, 9, 12, 15].map((yr) => (
                      <text key={yr} x={toX(yr)} y={padT + plotH + 15} textAnchor="middle" fontSize="9.5" fill="#475569" fontFamily="IBM Plex Mono, monospace">
                        Yr {yr}
                      </text>
                    ))}
                    <text x={15} y={padT + plotH / 2} textAnchor="middle" fontSize="9.5" fill={PUB_COLORS.claret} transform={`rotate(-90 15 ${padT + plotH / 2})`}>
                      Tₙ (m²/d)
                    </text>
                    <text x={W - 14} y={padT + plotH / 2} textAnchor="middle" fontSize="9.5" fill={PUB_COLORS.prussian} transform={`rotate(90 ${W - 14} ${padT + plotH / 2})`}>
                      Cum. Recovered (m³)
                    </text>
                  </svg>
                );
              })()}
            </EditorialFigure>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: PFAS TREATMENT TRAIN SIZER (GAC vs IX vs SAFF+SCWO)            */}
      {/* ===================================================================== */}
      {activeTab === 'pfas' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-4 space-y-3.5">
            <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              Influent Chemistry &amp; Process Controls
            </h2>
            {[
              {
                label: 'Design Flow Q (m³/d)',
                val: pfasParams.designFlowM3Day,
                min: 30,
                max: 1200,
                step: 20,
                fmt: (v: number) => `${v} m³/d`,
                onChange: (v: number) => setPfasParams((p) => ({ ...p, designFlowM3Day: v })),
              },
              {
                label: 'Influent Total PFAS (ng/L)',
                val: pfasParams.influentPfasNgL,
                min: 50,
                max: 15000,
                step: 50,
                fmt: (v: number) => `${v.toLocaleString()} ng/L`,
                onChange: (v: number) => setPfasParams((p) => ({ ...p, influentPfasNgL: v })),
              },
              {
                label: 'Short-Chain C4–C6 Share (%)',
                val: pfasParams.shortChainFractionPct,
                min: 5,
                max: 80,
                step: 5,
                fmt: (v: number) => `${v}%`,
                onChange: (v: number) =>
                  setPfasParams((p) => ({ ...p, shortChainFractionPct: v })),
              },
              {
                label: 'Background DOC Fouling (mg/L)',
                val: pfasParams.docMgL,
                min: 0.5,
                max: 15,
                step: 0.5,
                fmt: (v: number) => `${v.toFixed(1)} mg/L`,
                onChange: (v: number) => setPfasParams((p) => ({ ...p, docMgL: v })),
              },
              {
                label: 'GAC EBCT (min)',
                val: pfasParams.ebctGacMin,
                min: 6,
                max: 20,
                step: 1,
                fmt: (v: number) => `${v} min`,
                onChange: (v: number) => setPfasParams((p) => ({ ...p, ebctGacMin: v })),
              },
              {
                label: 'IX Resin EBCT (min)',
                val: pfasParams.ebctIxMin,
                min: 1.5,
                max: 6,
                step: 0.5,
                fmt: (v: number) => `${v.toFixed(1)} min`,
                onChange: (v: number) => setPfasParams((p) => ({ ...p, ebctIxMin: v })),
              },
              {
                label: 'Lifecycle Horizon (yr)',
                val: pfasParams.horizonYears,
                min: 5,
                max: 20,
                step: 1,
                fmt: (v: number) => `${v} yr`,
                onChange: (v: number) => setPfasParams((p) => ({ ...p, horizonYears: v })),
              },
            ].map((ctl) => (
              <div key={ctl.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#524d46] dark:text-[#a8a298]">{ctl.label}</span>
                  <span className="font-mono tabular-nums font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    {ctl.fmt(ctl.val)}
                  </span>
                </div>
                <input
                  type="range"
                  className="sci-slider"
                  min={ctl.min}
                  max={ctl.max}
                  step={ctl.step}
                  value={ctl.val}
                  onChange={(e) => ctl.onChange(Number(e.target.value))}
                />
              </div>
            ))}
          </aside>

          <div className="lg:col-span-8 space-y-5">
            {!focusedMode && (
              <MathEquation
                displayMode
                equationNumber="(Eq. R.3)"
                label="Adsorptive Bed-Volume Breakthrough & Discounted Lifecycle NPV"
                latex={
                  '\\mathrm{BV}_{50} = \\mathrm{BV}_0 \\cdot f_{\\mathrm{C4-C6}}\\,f_{\\mathrm{DOC}}, \\qquad \\mathrm{NPV}_m = \\mathrm{CapEx}_m + \\sum_{t=1}^{H} \\frac{\\mathrm{OpEx}_{m,t}}{(1+r)^t}'
                }
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
              <FormulaInspectorCard
                label="Lowest-NPV Train"
                value={pfas.bestNpvOption.shortName}
                sublabel={`${pfasParams.horizonYears}-yr NPV ${cur} ${pfas.bestNpvOption.lifecycleNpv.toLocaleString()}`}
                valueClassName="text-[#0f766e] dark:text-[#34d399]"
                formulaExpr={'m^{*} = \\arg\\min_m\\;\\mathrm{NPV}_m'}
                equationNumber="(R.3a)"
                inputs={[
                  { symbol: '\\mathrm{CapEx}', label: 'Capital Cost', value: `${cur} ${pfas.bestNpvOption.capex.toLocaleString()}` },
                  { symbol: '\\mathrm{OpEx}', label: 'Annual O&M', value: `${cur} ${pfas.bestNpvOption.annualOpex.toLocaleString()}/yr` },
                ]}
                sensitivityDriver="Short-chain share & DOC fouling"
                sourceModel="PFAS Process Sizer"
              />
              <FormulaInspectorCard
                label="DOC & Short-Chain Factor"
                value={`${(pfas.shortChainPenaltyFactor * pfas.docFoulingFactor * 100).toFixed(0)}%`}
                sublabel="Remaining GAC capacity vs pristine PFOS"
                valueClassName="text-[#b91c1c] dark:text-[#f87171]"
                formulaExpr={'\\psi_{\\mathrm{GAC}} = \\frac{1}{1+2.4\\,f_{\\mathrm{short}}}\\cdot\\frac{1}{1+0.14\\,\\mathrm{DOC}}'}
                equationNumber="(R.3b)"
                inputs={[
                  { symbol: 'f_{\\mathrm{C4-C6}}', label: 'Short-Chain Factor', value: pfas.shortChainPenaltyFactor.toFixed(3) },
                  { symbol: 'f_{\\mathrm{DOC}}', label: 'DOC Factor', value: pfas.docFoulingFactor.toFixed(3) },
                ]}
                sensitivityDriver="C4–C6 PFBS/PFBA breakthrough"
                sourceModel="EBCT Kinetics"
              />
              <FormulaInspectorCard
                label="Annual PFAS Mass Captured"
                value={`${pfas.annualMassRemovedGrams.toFixed(1)} g/yr`}
                sublabel={`Target effluent ≤ ${pfasParams.targetEffluentNgL} ng/L`}
                formulaExpr={'M_{\\mathrm{PFAS}} = 365\\,Q\\,(C_{\\mathrm{in}} - C_{\\mathrm{eff}})\\times 10^{-6}'}
                equationNumber="(R.3c)"
                inputs={[
                  { symbol: 'C_{\\mathrm{in}}', label: 'Influent PFAS', value: `${pfasParams.influentPfasNgL} ng/L` },
                  { symbol: 'Q', label: 'Design Flow', value: `${pfasParams.designFlowM3Day} m³/d` },
                ]}
                sensitivityDriver="Influent concentration & Q"
                sourceModel="Mass Balance"
              />
            </div>

            {/* Breakthrough SVG Chart with Hover Crosshair */}
            <EditorialFigure
              kicker="Adsorptive vs Destructive Breakthrough Profile"
              title="Normalized Effluent Breakthrough (C / C₀ %) Across Bed Volumes"
              subtitle="Hover to compare GAC premature short-chain breakthrough against PFAS-selective Ion Exchange and continuous SAFF + SCWO destruction."
              sourceNote={`Logistic EBCT breakthrough model · DOC = ${pfasParams.docMgL} mg/L · Short-chain = ${pfasParams.shortChainFractionPct}%`}
              methodNote={`Q = ${pfasParams.designFlowM3Day} m³/d · ${pfasParams.horizonYears}-Yr NPV`}
              exportFilename={`${site.code}_pfas_breakthrough`}
              receipt={receipt}
            >
              {(() => {
                const W = 720;
                const H = 250;
                const padL = 52;
                const padR = 24;
                const padT = 20;
                const padB = 36;
                const plotW = W - padL - padR;
                const plotH = H - padT - padB;
                const toX = (bvK: number) => padL + (bvK / 220) * plotW;
                const toY = (pct: number) => padT + plotH - (pct / 100) * plotH;

                const makePath = (getter: (d: (typeof pfas.breakthroughCurves)[0]) => number) =>
                  pfas.breakthroughCurves
                    .map((d, i) => `${i === 0 ? 'M' : 'L'}${toX(d.bedVolumesK).toFixed(1)},${toY(getter(d)).toFixed(1)}`)
                    .join(' ');
                const hov = pfasHoverIdx !== null ? pfas.breakthroughCurves[pfasHoverIdx] : null;

                return (
                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="w-full h-auto select-none cursor-crosshair"
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const mx = ((e.clientX - rect.left) / rect.width) * W;
                      const idx = Math.max(
                        0,
                        Math.min(
                          pfas.breakthroughCurves.length - 1,
                          Math.round(((mx - padL) / plotW) * (pfas.breakthroughCurves.length - 1))
                        )
                      );
                      setPfasHoverIdx(idx);
                    }}
                    onMouseLeave={() => setPfasHoverIdx(null)}
                  >
                    {[0, 25, 50, 75, 100].map((v) => (
                      <g key={v}>
                        <line x1={padL} y1={toY(v)} x2={W - padR} y2={toY(v)} stroke="#e2e8f0" strokeWidth="1" />
                        <text x={padL - 8} y={toY(v) + 3} textAnchor="end" fontSize="9" fill="#64748b" fontFamily="IBM Plex Mono, monospace">
                          {v}%
                        </text>
                      </g>
                    ))}
                    <line x1={padL} y1={toY(10)} x2={W - padR} y2={toY(10)} stroke="#b91c1c" strokeWidth="1" strokeDasharray="4 3" />
                    <text x={W - padR - 4} y={toY(10) - 4} textAnchor="end" fontSize="8.5" fill="#b91c1c">
                      10% Changeout Trigger
                    </text>

                    <path d={makePath((d) => d.gacEffluentPct)} fill="none" stroke={PUB_COLORS.claret} strokeWidth="2.3" />
                    <path d={makePath((d) => d.ixEffluentPct)} fill="none" stroke={PUB_COLORS.prussian} strokeWidth="2.3" />
                    <path d={makePath((d) => d.saffEffluentPct)} fill="none" stroke={PUB_COLORS.teal} strokeWidth="2.2" strokeDasharray="5 3" />

                    {hov && (
                      <g pointerEvents="none">
                        <line x1={toX(hov.bedVolumesK)} y1={padT} x2={toX(hov.bedVolumesK)} y2={padT + plotH} stroke="#0f172a" strokeWidth="1" strokeDasharray="3 3" />
                        <circle cx={toX(hov.bedVolumesK)} cy={toY(hov.gacEffluentPct)} r="4" fill={PUB_COLORS.claret} stroke="#fff" strokeWidth="1.5" />
                        <circle cx={toX(hov.bedVolumesK)} cy={toY(hov.ixEffluentPct)} r="4" fill={PUB_COLORS.prussian} stroke="#fff" strokeWidth="1.5" />
                        <circle cx={toX(hov.bedVolumesK)} cy={toY(hov.saffEffluentPct)} r="4" fill={PUB_COLORS.teal} stroke="#fff" strokeWidth="1.5" />
                        <rect
                          x={Math.min(W - 190, Math.max(padL + 6, toX(hov.bedVolumesK) + 8))}
                          y={padT + 4}
                          width="178"
                          height="56"
                          rx="4"
                          fill="#0f172a"
                          fillOpacity="0.93"
                        />
                        <text x={Math.min(W - 182, Math.max(padL + 14, toX(hov.bedVolumesK) + 16))} y={padT + 18} fontSize="9.5" fill="#f8fafc" fontFamily="IBM Plex Mono, monospace">
                          {hov.bedVolumesK}k Bed Volumes
                        </text>
                        <text x={Math.min(W - 182, Math.max(padL + 14, toX(hov.bedVolumesK) + 16))} y={padT + 31} fontSize="9.5" fill="#fca5a5" fontFamily="IBM Plex Mono, monospace">
                          GAC C/C0 = {hov.gacEffluentPct}%
                        </text>
                        <text x={Math.min(W - 182, Math.max(padL + 14, toX(hov.bedVolumesK) + 16))} y={padT + 43} fontSize="9.5" fill="#93c5fd" fontFamily="IBM Plex Mono, monospace">
                          IX  C/C0 = {hov.ixEffluentPct}%
                        </text>
                        <text x={Math.min(W - 182, Math.max(padL + 14, toX(hov.bedVolumesK) + 16))} y={padT + 55} fontSize="9.5" fill="#34d399" fontFamily="IBM Plex Mono, monospace">
                          SAFF+SCWO = {hov.saffEffluentPct}%
                        </text>
                      </g>
                    )}

                    <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="#64748b" strokeWidth="1" />
                    {[0, 50, 100, 150, 200].map((k) => (
                      <text key={k} x={toX(k)} y={padT + plotH + 15} textAnchor="middle" fontSize="9.5" fill="#475569" fontFamily="IBM Plex Mono, monospace">
                        {k}k BV
                      </text>
                    ))}
                  </svg>
                );
              })()}
            </EditorialFigure>

            {/* 4-Train Comparison Table */}
            <div className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#cfc8bc] dark:border-[#2a2a2a] text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    <th className="px-3.5 py-2.5">Treatment Train</th>
                    <th className="px-3 py-2.5 text-right">Vessels</th>
                    <th className="px-3 py-2.5 text-right">Changeout</th>
                    <th className="px-3 py-2.5 text-right">CapEx ({cur})</th>
                    <th className="px-3 py-2.5 text-right">Annual OpEx</th>
                    <th className="px-3 py-2.5 text-right">{pfasParams.horizonYears}-Yr NPV</th>
                    <th className="px-3 py-2.5 text-right">Energy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2dcd2] dark:divide-[#262626]">
                  {pfas.options.map((opt) => (
                    <tr
                      key={opt.id}
                      className={
                        opt.recommended ? 'bg-[#eef5f3] dark:bg-[#0f2420]/60' : ''
                      }
                    >
                      <td className="px-3.5 py-2.5 font-medium text-[#18181b] dark:text-[#f3f1ec]">
                        <div className="flex items-center gap-1.5">
                          {opt.recommended && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399] shrink-0" />
                          )}
                          <span>{opt.name}</span>
                        </div>
                        <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">
                          {opt.wasteConcentrateRatio} · {opt.annualCarbonTonnes} tCO₂e/yr
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{opt.vesselCount}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {opt.mineralizationPct > 0 ? 'Continuous' : `${opt.changeoutIntervalMonths} mo`}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {opt.capex.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {opt.annualOpex.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-bold text-[#18181b] dark:text-[#f3f1ec]">
                        {opt.lifecycleNpv.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {opt.energyKwhPerM3.toFixed(2)} kWh/m³
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: SVE & AIR SPARGING RADIUS-OF-INFLUENCE DESIGNER                */}
      {/* ===================================================================== */}
      {activeTab === 'sve' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Vadose Pneumatic Parameters
              </h2>
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] text-[#1d4e89] dark:text-[#93c5fd]">
                {sve.verdict.split(' ')[0]}
              </span>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#524d46] dark:text-[#a8a298]">Surface Seal / Cap Confinement</label>
              <select
                value={sveParams.surfaceCapType}
                onChange={(e) =>
                  setSveParams((p) => ({
                    ...p,
                    surfaceCapType: e.target.value as SveSpargingParams['surfaceCapType'],
                  }))
                }
                className="w-full rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] px-2.5 py-1.5 text-xs text-[#18181b] dark:text-[#f3f1ec]"
              >
                <option value="paved_asphalt">Paved Asphalt / Concrete Slab (Confined)</option>
                <option value="silty_clay_cap">Silty Clay Cover (Semi-Confined)</option>
                <option value="open_bare_soil">Unpaved Bare Soil (Leaky Unconfined)</option>
              </select>
            </div>

            <label className="flex items-center justify-between gap-2 text-xs text-[#18181b] dark:text-[#f3f1ec] cursor-pointer py-1">
              <span>Pair with Saturated Air Sparging (AS)</span>
              <input
                type="checkbox"
                checked={sveParams.includeAirSparging}
                onChange={(e) =>
                  setSveParams((p) => ({ ...p, includeAirSparging: e.target.checked }))
                }
                className="accent-[#b91c1c]"
              />
            </label>

            {[
              {
                label: 'Applied Wellhead Vacuum (kPa)',
                val: sveParams.appliedVacuumKpa,
                min: 4,
                max: 45,
                step: 1,
                fmt: (v: number) => `${v} kPa`,
                onChange: (v: number) => setSveParams((p) => ({ ...p, appliedVacuumKpa: v })),
              },
              {
                label: 'Soil Air Permeability kₐ (Darcy)',
                val: sveParams.soilAirPermeabilityDarcy,
                min: 0.1,
                max: 20,
                step: 0.1,
                fmt: (v: number) => `${v.toFixed(1)} D`,
                onChange: (v: number) =>
                  setSveParams((p) => ({ ...p, soilAirPermeabilityDarcy: v })),
              },
              {
                label: 'Vadose Screen Interval H (m)',
                val: sveParams.vadoseThicknessM,
                min: 2,
                max: 14,
                step: 0.5,
                fmt: (v: number) => `${v.toFixed(1)} m`,
                onChange: (v: number) => setSveParams((p) => ({ ...p, vadoseThicknessM: v })),
              },
              {
                label: 'Target Footprint Area (m²)',
                val: sveParams.targetAreaM2,
                min: 300,
                max: 6000,
                step: 100,
                fmt: (v: number) => `${v.toLocaleString()} m²`,
                onChange: (v: number) => setSveParams((p) => ({ ...p, targetAreaM2: v })),
              },
              {
                label: 'Initial Soil-Gas Conc. (mg/m³)',
                val: sveParams.initialVaporConcMgM3,
                min: 100,
                max: 5000,
                step: 50,
                fmt: (v: number) => `${v.toLocaleString()} mg/m³`,
                onChange: (v: number) =>
                  setSveParams((p) => ({ ...p, initialVaporConcMgM3: v })),
              },
            ].map((ctl) => (
              <div key={ctl.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#524d46] dark:text-[#a8a298]">{ctl.label}</span>
                  <span className="font-mono tabular-nums font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    {ctl.fmt(ctl.val)}
                  </span>
                </div>
                <input
                  type="range"
                  className="sci-slider"
                  min={ctl.min}
                  max={ctl.max}
                  step={ctl.step}
                  value={ctl.val}
                  onChange={(e) => ctl.onChange(Number(e.target.value))}
                />
              </div>
            ))}
          </aside>

          <div className="lg:col-span-8 space-y-5">
            {!focusedMode && (
              <MathEquation
                displayMode
                equationNumber="(Eq. R.4)"
                label="Johnson–Kemblowski Steady Radial Compressible Soil-Vapor Flow"
                latex={
                  'Q_{\\mathrm{SVE}} = \\frac{\\pi H k_a P_w\\,\\left[1 - (P_{\\mathrm{atm}}/P_w)^2\\right]}{\\mu_{\\mathrm{air}}\\ln(\\mathrm{ROI}/r_w)}, \\qquad P(r) = P_w\\frac{\\ln(R_{\\max}/r)}{\\ln(R_{\\max}/r_w)}\\,e^{-(r-r_w)/B}'
                }
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
              <FormulaInspectorCard
                label="Radius of Influence (ROI)"
                value={`${sve.radiusOfInfluenceM.toFixed(1)} m`}
                sublabel={`At ${sveParams.roiThresholdPa} Pa threshold · ${sveParams.surfaceCapType.replace(/_/g, ' ')}`}
                valueClassName="text-[#0f766e] dark:text-[#34d399]"
                formulaExpr={'\\mathrm{ROI} = \\max\\{r : P(r) \\ge P_{\\mathrm{thresh}}\\}' }
                equationNumber="(R.4a)"
                inputs={[
                  { symbol: 'P_w', label: 'Wellhead Vacuum', value: `${sveParams.appliedVacuumKpa} kPa` },
                  { symbol: 'k_a', label: 'Air Permeability', value: `${sveParams.soilAirPermeabilityDarcy} Darcy` },
                ]}
                sensitivityDriver="Surface seal & soil permeability k_a"
                sourceModel="SVE Pneumatic"
              />
              <FormulaInspectorCard
                label="Wellfield Layout"
                value={`${sve.recommendedSveWells} SVE${sve.recommendedAsWells > 0 ? ` + ${sve.recommendedAsWells} AS` : ''}`}
                sublabel={`${sve.singleWellFlowScfm.toFixed(0)} SCFM/well (${sve.totalSystemFlowM3Hr.toFixed(0)} m³/h total)`}
                valueClassName="text-[#1d4e89] dark:text-[#60a5fa]"
                formulaExpr={'N_{\\mathrm{SVE}} = \\left\\lceil \\frac{A_{\\mathrm{target}}}{0.72\\,\\pi\\,\\mathrm{ROI}^2} \\right\\rceil'}
                equationNumber="(R.4b)"
                inputs={[
                  { symbol: 'Q_w', label: 'Single-Well Flow', value: `${sve.singleWellFlowM3Hr} m³/h` },
                  { symbol: 'A', label: 'Target Area', value: `${sveParams.targetAreaM2} m²` },
                ]}
                sensitivityDriver="Hexagonal overlap ROI²"
                sourceModel="Wellfield Sizer"
              />
              <FormulaInspectorCard
                label="Blower Power"
                value={`${sve.blowerPowerKw.toFixed(2)} kW`}
                sublabel={`Est. ${sve.estCleanupMonths} mo active operation`}
                formulaExpr={'P_b = \\frac{Q_{\\mathrm{tot}} \\cdot \\Delta P}{\\eta_b} + P_{\\mathrm{AS}}'}
                equationNumber="(R.4c)"
                inputs={[
                  { symbol: 'Q_{\\mathrm{tot}}', label: 'System Air Flow', value: `${sve.totalSystemFlowM3Hr} m³/h` },
                  { symbol: 't_{\\mathrm{cln}}', label: 'Active Duration', value: `${sve.estCleanupMonths} mo` },
                ]}
                sensitivityDriver="Vacuum ΔP & total well flow"
                sourceModel="Blower Sizing"
              />
              <FormulaInspectorCard
                label="VOC Mass & VGAC"
                value={`${sve.initialMassRemovalKgDay.toFixed(1)} kg/d`}
                sublabel={`${sve.vgacCarbonKgMonth.toLocaleString()} kg/mo vapor GAC`}
                valueClassName="text-[#b91c1c] dark:text-[#f87171]"
                formulaExpr={'\\dot{m}_{\\mathrm{VOC}} = 24\\,Q_{\\mathrm{tot}}\\,C_v\\times 10^{-6}'}
                equationNumber="(R.4d)"
                inputs={[
                  { symbol: 'C_v', label: 'Initial Vapor Conc.', value: `${sveParams.initialVaporConcMgM3} mg/m³` },
                  { symbol: 'm_{\\mathrm{GAC}}', label: 'VGAC Demand', value: `${sve.vgacCarbonKgMonth} kg/mo` },
                ]}
                sensitivityDriver="Vapor conc. & 12% wt GAC capacity"
                sourceModel="Off-Gas Abatement"
              />
            </div>

            <EditorialFigure
              kicker="Pneumatic Vacuum Attenuation Profile"
              title="Radial Subsurface Vacuum Decay P(r) & ROI Threshold Intercept"
              subtitle="Hover along radial distance from extraction casing to inspect vacuum (Pa) and interstitial pore-air velocity."
              sourceNote={`Johnson–Kemblowski leaky radial vacuum model · ${site.code}`}
              methodNote={`ROI = ${sve.radiusOfInfluenceM} m at ${sveParams.roiThresholdPa} Pa`}
              exportFilename={`${site.code}_sve_roi_profile`}
              receipt={receipt}
            >
              {(() => {
                const W = 720;
                const H = 250;
                const padL = 56;
                const padR = 24;
                const padT = 20;
                const padB = 36;
                const plotW = W - padL - padR;
                const plotH = H - padT - padB;
                const maxR = sve.radialProfile[sve.radialProfile.length - 1]?.radiusM ?? 25;
                const maxP = Math.max(200, sveParams.appliedVacuumKpa * 1000);
                const toX = (r: number) => padL + (r / maxR) * plotW;
                // Log-compressed vertical axis for clear reading from 18,000 Pa down to 50 Pa
                const toY = (pa: number) => {
                  const clamped = Math.max(10, pa);
                  const norm = (Math.log10(clamped) - 1) / (Math.log10(maxP) - 1);
                  return padT + plotH - Math.max(0, Math.min(1, norm)) * plotH;
                };
                const pathD = sve.radialProfile
                  .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(p.radiusM).toFixed(1)},${toY(p.vacuumPa).toFixed(1)}`)
                  .join(' ');
                const hov = sveHoverIdx !== null ? sve.radialProfile[sveHoverIdx] : null;

                return (
                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="w-full h-auto select-none cursor-crosshair"
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const mx = ((e.clientX - rect.left) / rect.width) * W;
                      const idx = Math.max(
                        0,
                        Math.min(
                          sve.radialProfile.length - 1,
                          Math.round(((mx - padL) / plotW) * (sve.radialProfile.length - 1))
                        )
                      );
                      setSveHoverIdx(idx);
                    }}
                    onMouseLeave={() => setSveHoverIdx(null)}
                  >
                    {[25, 100, 500, 2500, 10000].map((v) => {
                      if (v > maxP) return null;
                      return (
                        <g key={v}>
                          <line x1={padL} y1={toY(v)} x2={W - padR} y2={toY(v)} stroke="#e2e8f0" strokeWidth="1" />
                          <text x={padL - 8} y={toY(v) + 3} textAnchor="end" fontSize="9" fill="#64748b" fontFamily="IBM Plex Mono, monospace">
                            {v} Pa
                          </text>
                        </g>
                      );
                    })}

                    {/* ROI threshold line + vertical drop */}
                    <line x1={padL} y1={toY(sveParams.roiThresholdPa)} x2={W - padR} y2={toY(sveParams.roiThresholdPa)} stroke={PUB_COLORS.teal} strokeWidth="1.3" strokeDasharray="5 3" />
                    <line x1={toX(sve.radiusOfInfluenceM)} y1={padT} x2={toX(sve.radiusOfInfluenceM)} y2={padT + plotH} stroke={PUB_COLORS.teal} strokeWidth="1.3" strokeDasharray="4 3" />
                    <circle cx={toX(sve.radiusOfInfluenceM)} cy={toY(sveParams.roiThresholdPa)} r="4.5" fill={PUB_COLORS.teal} stroke="#fff" strokeWidth="1.5" />
                    <text x={toX(sve.radiusOfInfluenceM) + 6} y={toY(sveParams.roiThresholdPa) - 6} fontSize="9.5" fill={PUB_COLORS.teal} fontWeight="700">
                      ROI = {sve.radiusOfInfluenceM} m
                    </text>

                    <path d={pathD} fill="none" stroke={PUB_COLORS.prussian} strokeWidth="2.4" />

                    {hov && (
                      <g pointerEvents="none">
                        <line x1={toX(hov.radiusM)} y1={padT} x2={toX(hov.radiusM)} y2={padT + plotH} stroke="#0f172a" strokeWidth="1" strokeDasharray="3 3" />
                        <circle cx={toX(hov.radiusM)} cy={toY(hov.vacuumPa)} r="4.5" fill={PUB_COLORS.prussian} stroke="#fff" strokeWidth="1.5" />
                        <rect
                          x={Math.min(W - 196, Math.max(padL + 6, toX(hov.radiusM) + 8))}
                          y={padT + 4}
                          width="184"
                          height="44"
                          rx="4"
                          fill="#0f172a"
                          fillOpacity="0.93"
                        />
                        <text x={Math.min(W - 188, Math.max(padL + 14, toX(hov.radiusM) + 16))} y={padT + 19} fontSize="9.5" fill="#f8fafc" fontFamily="IBM Plex Mono, monospace">
                          r = {hov.radiusM} m · P = {hov.vacuumPa.toFixed(0)} Pa
                        </text>
                        <text x={Math.min(W - 188, Math.max(padL + 14, toX(hov.radiusM) + 16))} y={padT + 35} fontSize="9.5" fill="#93c5fd" fontFamily="IBM Plex Mono, monospace">
                          Pore Air Vel = {hov.airVelocityMmSec} mm/s
                        </text>
                      </g>
                    )}

                    <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="#64748b" strokeWidth="1" />
                    <text x={padL + plotW / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="#475569">
                      Radial Distance from SVE Extraction Well r (m)
                    </text>
                  </svg>
                );
              })()}
            </EditorialFigure>

            {sve.verdict === 'DIFFUSION-LIMITED (TIGHT SOIL)' && (
              <div className="flex items-start gap-2.5 p-3 rounded border border-amber-600/40 bg-amber-500/10 text-xs text-[#18181b] dark:text-[#f3f1ec]">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Low soil air permeability (&lt; 0.25 D) limits conventional SVE pneumatic sweep. Consider pneumatic fracturing, thermal-enhanced SVE, or dual-phase extraction.
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TABS 5–8: VAPOR INTRUSION, ISCO/ISCR, AQUIFER TEST, CAP & PRB */}
      {(activeTab === 'vi' || activeTab === 'isco' || activeTab === 'aquifer' || activeTab === 'cap_prb') && (
        <SubsurfaceGeochemTabs
          activeTab={activeTab}
          site={site}
          jurisdiction={jurisdiction}
          receipt={receipt}
          focusedMode={focusedMode}
          onPushAquiferKT={onPushAquiferKT}
          onPushBoqItem={onPushBoqItem}
          onOpenChemDesk={onOpenChemDesk}
        />
      )}
    </div>
  );
};

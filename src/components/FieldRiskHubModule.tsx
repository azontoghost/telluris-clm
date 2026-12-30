import React, { useMemo, useState, useEffect } from 'react';
import {
  Activity,
  Beaker,
  Waves,
  CalendarClock,
  ClipboardEdit,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
} from 'lucide-react';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  computeMannKendallMna,
  computeRedoxGeochemistry,
  computeRemediationGantt,
  computeSurfaceWaterEra,
  getDefaultRedoxForSite,
  type RedoxInputParams,
  type RemediationGanttParams,
  type SurfaceWaterEraParams,
} from '../models/mnaRedoxEraGantt';
import { EditorialFigure } from './EditorialFigure';
import { FormulaInspectorCard } from './FormulaInspectorCard';
import { MathEquation } from './MathEquation';
import { getLatestFieldConcOverrides, loadFieldBoreLogs } from '../utils/workspaceWorkflowStore';

export type FieldRiskTab = 'mna' | 'redox' | 'era' | 'gantt';

interface FieldRiskHubModuleProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  baseDirectCost: number;
  initialTab?: FieldRiskTab;
  fieldLogVersion: number;
  onOpenFieldPad: () => void;
  onOpenFieldOps: () => void;
  onOpenRemediationDesign?: (tab?: 'pt' | 'napl' | 'pfas' | 'sve') => void;
  onOpenPractitionerStudio?: (tab?: 'edd' | 'lithology' | 'screening' | 'boq') => void;
}

export const FieldRiskHubModule: React.FC<FieldRiskHubModuleProps> = ({
  site,
  jurisdiction,
  baseDirectCost,
  initialTab = 'mna',
  fieldLogVersion,
  onOpenFieldPad,
  onOpenFieldOps,
  onOpenRemediationDesign,
  onOpenPractitionerStudio,
}) => {
  const [activeTab, setActiveTab] = useState<FieldRiskTab>(initialTab);
  const [selectedWellId, setSelectedWellId] = useState<string>(site.wells[0]?.id ?? '');
  const [mnaHoverIdx, setMnaHoverIdx] = useState<number | null>(null);
  const [eraHoverIdx, setEraHoverIdx] = useState<number | null>(null);

  // Redox state resets cleanly per site
  const [redoxInput, setRedoxInput] = useState<RedoxInputParams>(() =>
    getDefaultRedoxForSite(site)
  );

  // ERA params
  const [eraParams, setEraParams] = useState<SurfaceWaterEraParams>({
    riverFlowM3s: 1.8,
    aquiferThicknessM: 6.5,
    plumeWidthM: 85,
    sedimentFoc: 0.025,
    mixingZoneLengthM: 120,
    hardnessMgL: 90,
  });

  // Gantt params
  const [ganttParams, setGanttParams] = useState<RemediationGanttParams>({
    discountRatePct: 5.0,
    contingencyPct: 15,
    ltmYears: 5,
    remedyIntensity: 'balanced',
  });

  useEffect(() => {
    setSelectedWellId(site.wells[0]?.id ?? '');
    setRedoxInput(getDefaultRedoxForSite(site));
  }, [site]);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const fieldOverrides = useMemo(() => {
    void fieldLogVersion;
    return getLatestFieldConcOverrides(site.id);
  }, [site.id, fieldLogVersion]);

  const siteFieldLogCount = useMemo(() => {
    void fieldLogVersion;
    return loadFieldBoreLogs(site.id).length;
  }, [site.id, fieldLogVersion]);

  const mna = useMemo(
    () => computeMannKendallMna(site, jurisdiction, fieldOverrides),
    [site, jurisdiction, fieldOverrides]
  );

  const selectedWell = useMemo(
    () => mna.wells.find((w) => w.wellId === selectedWellId) ?? mna.wells[0],
    [mna.wells, selectedWellId]
  );

  const redox = useMemo(
    () => computeRedoxGeochemistry(site, redoxInput),
    [site, redoxInput]
  );

  const era = useMemo(
    () => computeSurfaceWaterEra(site, jurisdiction, eraParams),
    [site, jurisdiction, eraParams]
  );

  const gantt = useMemo(
    () => computeRemediationGantt(site, jurisdiction, Math.max(95000, baseDirectCost), ganttParams),
    [site, jurisdiction, baseDirectCost, ganttParams]
  );

  const cur = jurisdiction.currency;

  const tabs: { id: FieldRiskTab; label: string; sub: string; icon: React.ReactNode }[] = [
    {
      id: 'mna',
      label: 'MNA Mann-Kendall',
      sub: 'EPA OSWER 9200.4-17P',
      icon: <Activity className="w-3.5 h-3.5" />,
    },
    {
      id: 'redox',
      label: 'Redox Geochemistry',
      sub: 'TEA & Stiff Ion Balance',
      icon: <Beaker className="w-3.5 h-3.5" />,
    },
    {
      id: 'era',
      label: 'Surface-Water ERA',
      sub: 'Mixing Zone & Benthic HQ',
      icon: <Waves className="w-3.5 h-3.5" />,
    },
    {
      id: 'gantt',
      label: 'Remediation Gantt',
      sub: '5-Phase Cash-Flow & NPV',
      icon: <CalendarClock className="w-3.5 h-3.5" />,
    },
  ];

  // SVG chart geometry for MNA well trend
  const mnaW = 540;
  const mnaH = 220;
  const mnaPad = { top: 20, right: 20, bottom: 32, left: 52 };
  const mnaSeries = selectedWell?.series ?? [];
  const mnaMaxVal = Math.max(
    mna.criterion * 1.35,
    ...mnaSeries.map((s) => s.conc),
    0.01
  );
  const mnaX = (idx: number) =>
    mnaPad.left +
    (idx / Math.max(1, mnaSeries.length - 1)) * (mnaW - mnaPad.left - mnaPad.right);
  const mnaY = (val: number) =>
    mnaH - mnaPad.bottom - (val / mnaMaxVal) * (mnaH - mnaPad.top - mnaPad.bottom);

  // SVG geometry for ERA mixing zone profile
  const eraW = 540;
  const eraH = 210;
  const eraPad = { top: 20, right: 24, bottom: 32, left: 52 };
  const eraMaxY = Math.max(
    era.aquaticCriterion * 1.4,
    ...era.profile.map((p) => p.conc),
    0.001
  );
  const eraX = (dist: number) =>
    eraPad.left + (dist / Math.max(1, eraParams.mixingZoneLengthM)) * (eraW - eraPad.left - eraPad.right);
  const eraY = (val: number) =>
    eraH - eraPad.bottom - (val / eraMaxY) * (eraH - eraPad.top - eraPad.bottom);

  const verdictTone = (verdict: string) => {
    if (verdict === 'Decreasing' || verdict === 'Probably Decreasing')
      return 'text-[#0f766e] dark:text-[#2dd4bf]';
    if (verdict === 'Increasing') return 'text-[#9f1d35] dark:text-[#fb7185]';
    return 'text-[#9a6316] dark:text-[#f59e0b]';
  };

  return (
    <div className="space-y-5">
      {/* Header Ribbon */}
      <div className="bg-[#faf8f4] dark:bg-[#161616] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#0f766e] dark:text-[#2dd4bf] font-semibold">
              FIELD &amp; RISK ENGINEERING HUB · 100% DETERMINISTIC SOLVERS
            </div>
            <h2 className="text-xl font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
              Monitored Natural Attenuation, Redox Zonation, Ecological Risk &amp; Remediation Schedule
            </h2>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-1 max-w-3xl">
              Site <span className="font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">{site.code}</span> ({site.analyte}) under{' '}
              <span className="font-mono">{jurisdiction.frameworkCode}</span>. Live field sonde &amp; bore entries automatically update Mann-Kendall slopes and trend verdicts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenFieldPad}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold bg-[#0f766e] hover:bg-[#115e59] text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ClipboardEdit className="w-3.5 h-3.5" />
              <span>Field Borehole Pad ({siteFieldLogCount})</span>
            </button>
            <button
              type="button"
              onClick={onOpenFieldOps}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold bg-white dark:bg-[#1f1f1f] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#333] hover:border-[#0f766e] transition-colors whitespace-nowrap shrink-0"
            >
              <span>CoC Bottle Planner</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            {onOpenRemediationDesign && (
              <button
                type="button"
                onClick={() => onOpenRemediationDesign('pt')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold bg-[#b91c1c] hover:bg-[#991b1b] text-white transition-colors whitespace-nowrap shrink-0"
              >
                <span>Remediation Design (P&amp;T · NAPL · PFAS · SVE)</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            {onOpenPractitionerStudio && (
              <button
                type="button"
                onClick={() => onOpenPractitionerStudio('boq')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold bg-white dark:bg-[#1f1f1f] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#333] hover:border-[#1d4e89] transition-colors whitespace-nowrap shrink-0"
              >
                <span>EDD · Fence · Screening · BoQ</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Sub-module tab switcher */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mt-4 pt-3 border-t border-[#e5e0d6] dark:border-[#262626]">
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded border text-left transition-colors ${
                  active
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#141414] border-[#18181b] dark:border-[#f3f1ec]'
                    : 'bg-white dark:bg-[#1b1b1b] text-[#3f3a34] dark:text-[#d6d2c9] border-[#d6d0c4] dark:border-[#2c2c2c] hover:border-[#0f766e]'
                }`}
              >
                <span className="shrink-0">{t.icon}</span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{t.label}</div>
                  <div
                    className={`text-[10px] font-mono truncate ${
                      active ? 'text-white/75 dark:text-[#141414]/70' : 'text-[#645f57] dark:text-[#8c867d]'
                    }`}
                  >
                    {t.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: MNA MANN-KENDALL */}
      {activeTab === 'mna' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <FormulaInspectorCard
              label="MNA Feasibility Index"
              value={`${mna.mnaFeasibilityScore} / 100`}
              sublabel={`${mna.decreasingCount} decreasing · ${mna.stableCount} stable · ${mna.increasingCount} rising`}
              valueClassName={
                mna.mnaFeasibilityScore >= 65
                  ? 'text-[#0f766e] dark:text-[#2dd4bf]'
                  : 'text-[#9a6316] dark:text-[#f59e0b]'
              }
              formulaExpr="\mathrm{Score} = 20 + 85 \cdot \frac{N_{\mathrm{dec}} + 0.65\,N_{\mathrm{stab}} - 0.80\,N_{\mathrm{inc}}}{N_{\mathrm{wells}}}"
              equationNumber="(F.1a)"
              inputs={[
                { symbol: 'N_{\\mathrm{dec}}', label: 'Decreasing Bores', value: `${mna.decreasingCount}` },
                { symbol: 'N_{\\mathrm{stab}}', label: 'Stable Bores', value: `${mna.stableCount}` },
                { symbol: 'N_{\\mathrm{inc}}', label: 'Increasing Bores', value: `${mna.increasingCount}` },
                { symbol: 'N_{\\mathrm{wells}}', label: 'Total Network', value: `${mna.wells.length}` },
              ]}
              sensitivityDriver="Plume leading-edge trend & field bore overrides"
              sourceModel="EPA OSWER 9200.4-17P"
            />
            <FormulaInspectorCard
              label="Median Attenuation Half-Life"
              value={mna.medianHalfLifeYr !== null ? `${mna.medianHalfLifeYr.toFixed(1)} yr` : 'N/A'}
              sublabel="First-order log-linear decay t½"
              formulaExpr="t_{1/2} = \frac{\ln 2}{k}, \qquad k = \frac{\ln C_0 - \ln C_T}{\Delta t}"
              equationNumber="(F.1b)"
              inputs={[
                { symbol: '\\Delta t', label: 'Monitoring Span', value: '1.75 yr (8 qtrs)' },
                { symbol: 'C_{\\mathrm{crit}}', label: 'GW Criterion', value: `${mna.criterion.toFixed(3)} ${site.gwUnit}` },
              ]}
              sensitivityDriver="First-order natural attenuation constant k"
              sourceModel="Buscheck-Alcantar"
            />
            <FormulaInspectorCard
              label="Median Years to Criterion"
              value={
                mna.medianYearsToCleanup !== null
                  ? mna.medianYearsToCleanup === 0
                    ? 'Attained (0 yr)'
                    : `${mna.medianYearsToCleanup.toFixed(1)} yr`
                  : '> 50 yr'
              }
              sublabel={`Target <= ${mna.criterion.toFixed(3)} ${site.gwUnit}`}
              formulaExpr="T_{\mathrm{clean}} = \max\!\left(0,\; \frac{\ln\!\left(C_{\mathrm{latest}} / C_{\mathrm{crit}}\right)}{k}\right)"
              equationNumber="(F.1c)"
              inputs={[
                { symbol: 'C_{\\mathrm{crit}}', label: 'Statutory Trigger', value: `${mna.criterion.toFixed(3)} ${site.gwUnit}` },
                { symbol: 'N_{\\mathrm{fld}}', label: 'Live Field Entries', value: `${Object.keys(fieldOverrides).length} bores` },
              ]}
              sensitivityDriver="Jurisdiction threshold multiplier & latest sample"
              sourceModel="MNA Closure Projection"
            />
            <FormulaInspectorCard
              label="Selected Well Mann-Kendall S"
              value={selectedWell ? `${selectedWell.mannKendallS > 0 ? '+' : ''}${selectedWell.mannKendallS}` : '0'}
              sublabel={
                selectedWell
                  ? `${selectedWell.trendVerdict} (p = ${selectedWell.pValue.toFixed(3)})`
                  : 'Select well below'
              }
              valueClassName={selectedWell ? verdictTone(selectedWell.trendVerdict) : undefined}
              formulaExpr="S = \sum_{i < j} \operatorname{sgn}(C_j - C_i), \qquad Z = \frac{S \pm 1}{\sqrt{\operatorname{Var}(S)}}"
              equationNumber="(F.1d)"
              inputs={[
                { symbol: 'Z', label: 'Continuity-Corr Z', value: selectedWell ? selectedWell.zScore.toFixed(2) : '0' },
                { symbol: '\\beta_{\\mathrm{Sen}}', label: 'Theil-Sen Slope', value: selectedWell ? `${selectedWell.senSlopePerYr.toFixed(3)}/yr` : '0' },
              ]}
              sensitivityDriver="Monotonic pairwise concentration differences"
              sourceModel="Nonparametric MK Test"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Well Roster Table */}
            <div className="lg:col-span-6 bg-white dark:bg-[#161616] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-bold text-[#18181b] dark:text-[#f3f1ec]">
                  Monitoring Bore Trend Matrix ({mna.wells.length} Wells)
                </h3>
                <span className="font-mono text-[10px] text-[#645f57] dark:text-[#9c968d]">
                  Click bore to inspect trajectory
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#d6d0c4] dark:border-[#2c2c2c] text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                      <th className="py-1.5 text-left">Well</th>
                      <th className="py-1.5 text-right">Latest ({site.gwUnit})</th>
                      <th className="py-1.5 text-right">MK S</th>
                      <th className="py-1.5 text-right">Sen /yr</th>
                      <th className="py-1.5 text-right">Verdict</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mna.wells.map((w) => {
                      const active = selectedWell?.wellId === w.wellId;
                      const hasLive = fieldOverrides[w.wellId] !== undefined;
                      return (
                        <tr
                          key={w.wellId}
                          onClick={() => setSelectedWellId(w.wellId)}
                          className={`border-b border-[#eeeae2] dark:border-[#242424] cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#f4f1ea] dark:bg-[#22252a]'
                              : 'hover:bg-[#faf8f4] dark:hover:bg-[#1c1c1c]'
                          }`}
                        >
                          <td className="py-2 pr-2 font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                            {w.wellId}
                            {hasLive && (
                              <span className="ml-1.5 text-[9px] font-mono text-[#0f766e] dark:text-[#2dd4bf]">
                                [LIVE]
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-[#3f3a34] dark:text-[#d6d2c9]">
                            {w.latestConc.toFixed(2)}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums">
                            {w.mannKendallS > 0 ? `+${w.mannKendallS}` : w.mannKendallS}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums">
                            {w.senSlopePerYr.toFixed(2)}
                          </td>
                          <td className={`py-2 pl-2 text-right font-mono font-semibold ${verdictTone(w.trendVerdict)}`}>
                            {w.trendVerdict}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Interactive SVG Trend Chart with Crosshair & Publication Export */}
            <div className="lg:col-span-6 space-y-3">
              <MathEquation
                displayMode
                equationNumber="(Eq. F.1)"
                label="Mann–Kendall Statistic & Theil–Sen First-Order Attenuation"
                latex={
                  'S = \\sum_{i=1}^{n-1}\\sum_{j=i+1}^{n} \\operatorname{sgn}(C_j - C_i), \\qquad \\beta_{\\mathrm{Sen}} = \\operatorname{median}_{i<j}\\!\\left(\\frac{C_j - C_i}{t_j - t_i}\\right), \\qquad t_{1/2} = \\frac{\\ln 2}{k}'
                }
              />
              <EditorialFigure
                kicker={`MNA MONITORING TRAJECTORY · ${selectedWell?.wellId ?? site.code}`}
                title={`${selectedWell?.wellId ?? ''} · ${selectedWell?.label ?? ''}`}
                subtitle={`8-Quarter monitoring trajectory vs. statutory trigger (${mna.criterion.toFixed(3)} ${site.gwUnit}). Hover across quarters for live crosshair readouts.`}
                sourceNote={`EPA OSWER 9200.4-17P · ${site.code}`}
                methodNote={`k = ${selectedWell?.decayRateKPerYr.toFixed(3) ?? '0.000'} yr⁻¹`}
                exportFilename={`${site.code}_${selectedWell?.wellId ?? 'mna'}_trend`}
                toolbarRight={
                  mnaHoverIdx !== null && mnaSeries[mnaHoverIdx] ? (
                    <span className="px-2 py-1 rounded bg-[#18181b] text-white font-mono text-[10px] tabular-nums shrink-0">
                      {mnaSeries[mnaHoverIdx].label}: {mnaSeries[mnaHoverIdx].conc.toFixed(3)} {site.gwUnit}
                    </span>
                  ) : undefined
                }
              >
              <svg
                viewBox={`0 0 ${mnaW} ${mnaH}`}
                className="w-full h-56 cursor-crosshair select-none"
                onMouseLeave={() => setMnaHoverIdx(null)}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const relX = ((e.clientX - rect.left) / rect.width) * mnaW;
                  const frac = (relX - mnaPad.left) / (mnaW - mnaPad.left - mnaPad.right);
                  const idx = Math.max(
                    0,
                    Math.min(mnaSeries.length - 1, Math.round(frac * (mnaSeries.length - 1)))
                  );
                  setMnaHoverIdx(idx);
                }}
              >
                {/* Gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                  const yVal = mnaMaxVal * f;
                  const py = mnaY(yVal);
                  return (
                    <g key={f}>
                      <line
                        x1={mnaPad.left}
                        x2={mnaW - mnaPad.right}
                        y1={py}
                        y2={py}
                        stroke="currentColor"
                        className="text-[#e5e0d6] dark:text-[#2a2a2a]"
                        strokeWidth={1}
                      />
                      <text
                        x={mnaPad.left - 6}
                        y={py + 3}
                        textAnchor="end"
                        className="fill-[#645f57] dark:fill-[#8c867d] text-[9px] font-mono"
                      >
                        {yVal.toFixed(1)}
                      </text>
                    </g>
                  );
                })}

                {/* Statutory Trigger Line */}
                <line
                  x1={mnaPad.left}
                  x2={mnaW - mnaPad.right}
                  y1={mnaY(mna.criterion)}
                  y2={mnaY(mna.criterion)}
                  stroke="#9f1d35"
                  strokeWidth={1.4}
                  strokeDasharray="4 3"
                />
                <text
                  x={mnaW - mnaPad.right - 2}
                  y={mnaY(mna.criterion) - 4}
                  textAnchor="end"
                  className="fill-[#9f1d35] text-[9px] font-mono font-semibold"
                >
                  Trigger {mna.criterion.toFixed(2)}
                </text>

                {/* Data Polyline */}
                {mnaSeries.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#0f766e"
                    strokeWidth={2.2}
                    points={mnaSeries.map((pt, i) => `${mnaX(i)},${mnaY(pt.conc)}`).join(' ')}
                  />
                )}

                {/* Points & X labels */}
                {mnaSeries.map((pt, i) => (
                  <g key={pt.label}>
                    <circle
                      cx={mnaX(i)}
                      cy={mnaY(pt.conc)}
                      r={mnaHoverIdx === i ? 5 : 3.2}
                      fill={mnaHoverIdx === i ? '#9f1d35' : '#0f766e'}
                    />
                    <text
                      x={mnaX(i)}
                      y={mnaH - 10}
                      textAnchor="middle"
                      className="fill-[#645f57] dark:fill-[#8c867d] text-[9px] font-mono"
                    >
                      {pt.label}
                    </text>
                  </g>
                ))}

                {/* Interactive Crosshair */}
                {mnaHoverIdx !== null && mnaSeries[mnaHoverIdx] && (
                  <g>
                    <line
                      x1={mnaX(mnaHoverIdx)}
                      x2={mnaX(mnaHoverIdx)}
                      y1={mnaPad.top}
                      y2={mnaH - mnaPad.bottom}
                      stroke="#1d4e89"
                      strokeWidth={1}
                      strokeDasharray="2 2"
                    />
                    <line
                      x1={mnaPad.left}
                      x2={mnaW - mnaPad.right}
                      y1={mnaY(mnaSeries[mnaHoverIdx].conc)}
                      y2={mnaY(mnaSeries[mnaHoverIdx].conc)}
                      stroke="#1d4e89"
                      strokeWidth={1}
                      strokeDasharray="2 2"
                    />
                  </g>
                )}
              </svg>

              {selectedWell && (
                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#eeeae2] dark:border-[#262626] text-xs font-mono">
                  <div>
                    <span className="text-[10px] text-[#645f57] dark:text-[#8c867d] block">Decay Rate k</span>
                    <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                      {selectedWell.decayRateKPerYr.toFixed(3)} yr⁻¹
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#645f57] dark:text-[#8c867d] block">Half-Life t½</span>
                    <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                      {selectedWell.halfLifeYr ? `${selectedWell.halfLifeYr.toFixed(1)} yr` : 'Non-decaying'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#645f57] dark:text-[#8c867d] block">Years to Target</span>
                    <span className="font-semibold text-[#0f766e] dark:text-[#2dd4bf]">
                      {selectedWell.yearsToCriterion === null
                        ? '> 50 yr'
                        : selectedWell.yearsToCriterion === 0
                        ? 'Compliant'
                        : `${selectedWell.yearsToCriterion.toFixed(1)} yr`}
                    </span>
                  </div>
                </div>
              )}
              </EditorialFigure>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REDOX GEOCHEMISTRY */}
      {activeTab === 'redox' && (
        <div className="space-y-4">
          <MathEquation
            displayMode
            equationNumber="(Eq. F.2)"
            label="Terminal Electron Acceptor (TEA) Redox Ladder & Charge-Balance Error"
            latex={
              '\\mathrm{O}_2 \\succ \\mathrm{NO}_3^- \\succ \\mathrm{Mn(IV)} \\succ \\mathrm{Fe(III)} \\succ \\mathrm{SO}_4^{2-} \\succ \\mathrm{CO}_2/\\mathrm{CH}_4, \\qquad \\mathrm{CBE} = \\frac{\\sum z_c C_c - \\sum |z_a| C_a}{\\sum z_c C_c + \\sum |z_a| C_a}\\times 100\\%'
            }
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <FormulaInspectorCard
              label="Dominant Redox Zone"
              value={redox.dominantZone}
              sublabel={`Stage ${redox.zoneIndex + 1} of 5 on TEA thermodynamic ladder`}
              valueClassName="text-[#1d4e89] dark:text-[#93c5fd] text-base"
              formulaExpr={'\\mathrm{O}_2 \\ge 1.5 \\Rightarrow \\text{Oxic},\\quad \\mathrm{CH}_4 \\ge 0.5 \\land \\mathrm{ORP} \\le -110 \\Rightarrow \\text{Methanogenic}'}
              equationNumber="(F.2a)"
              inputs={[
                { symbol: 'DO', label: 'Dissolved O₂', value: `${redoxInput.dissolvedOxygenMgL.toFixed(2)} mg/L` },
                { symbol: 'ORP', label: 'Redox Potential', value: `${redoxInput.orpMv} mV` },
              ]}
              sensitivityDriver="Dissolved oxygen & ORP redox poise"
              sourceModel="USGS Redox Framework"
            />
            <FormulaInspectorCard
              label="EPA Biodegradation Score"
              value={`${redox.epaBiodegScore} / 26 pts`}
              sublabel={`Evidence: ${redox.biodegEvidence}`}
              valueClassName={
                redox.biodegEvidence === 'Strong' || redox.biodegEvidence === 'Adequate'
                  ? 'text-[#0f766e] dark:text-[#2dd4bf]'
                  : 'text-[#9a6316] dark:text-[#f59e0b]'
              }
              formulaExpr="Pts = w(DO) + w(NO₃) + w(Fe²⁺) + w(SO₄) + w(CH₄) + w(ORP) + w(pH)"
              inputs={[
                { symbol: 'Fe²⁺', label: 'Ferrous Iron', value: `${redoxInput.ferrousIronMgL.toFixed(1)} mg/L` },
                { symbol: 'CH₄', label: 'Methane', value: `${redoxInput.methaneMgL.toFixed(2)} mg/L` },
              ]}
              sensitivityDriver="Anaerobic electron donor availability"
              sourceModel="EPA Technical Protocol"
            />
            <FormulaInspectorCard
              label="Aquifer pH & Conductivity"
              value={`pH ${redoxInput.ph.toFixed(1)}`}
              sublabel={`EC ${Math.round(redoxInput.ecUsCm)} µS/cm`}
              formulaExpr="Optimal microbial window: 6.0 <= pH <= 8.5"
              inputs={[
                { symbol: 'pH', label: 'Field pH', value: `${redoxInput.ph.toFixed(2)}` },
                { symbol: 'EC', label: 'Specific Cond.', value: `${Math.round(redoxInput.ecUsCm)} µS/cm` },
              ]}
              sensitivityDriver="Acid-mine or carbonate buffering"
              sourceModel="Field Sonde Telemetry"
            />
            <FormulaInspectorCard
              label="Stiff Ion Charge Balance"
              value={`${redox.stiffIonsMeqL.chargeBalanceErrPct > 0 ? '+' : ''}${redox.stiffIonsMeqL.chargeBalanceErrPct.toFixed(1)}%`}
              sublabel="QA target: |CBE| <= 5.0%"
              valueClassName="text-[#0f766e] dark:text-[#2dd4bf]"
              formulaExpr="CBE = 100 · (ΣCations − ΣAnions) / (ΣCations + ΣAnions)"
              inputs={[
                { symbol: 'Na+K', label: 'Cations', value: `${redox.stiffIonsMeqL.cationNaK.toFixed(2)} meq/L` },
                { symbol: 'SO₄²⁻', label: 'Sulfate', value: `${redox.stiffIonsMeqL.anionSo4.toFixed(2)} meq/L` },
              ]}
              sensitivityDriver="Major-ion lab analytical accuracy"
              sourceModel="Stiff Hydrochemistry"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Sliders */}
            <div className="lg:col-span-5 bg-white dark:bg-[#161616] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3">
              <h3 className="text-sm font-bold text-[#18181b] dark:text-[#f3f1ec]">
                Field Geochemistry Parameter Controls
              </h3>
              {(
                [
                  { key: 'dissolvedOxygenMgL', label: 'Dissolved Oxygen (mg/L)', min: 0, max: 8, step: 0.1 },
                  { key: 'nitrateMgL', label: 'Nitrate NO₃⁻ (mg/L)', min: 0, max: 15, step: 0.2 },
                  { key: 'ferrousIronMgL', label: 'Ferrous Iron Fe²⁺ (mg/L)', min: 0, max: 20, step: 0.2 },
                  { key: 'sulfateMgL', label: 'Sulfate SO₄²⁻ (mg/L)', min: 0, max: 280, step: 2 },
                  { key: 'methaneMgL', label: 'Dissolved Methane CH₄ (mg/L)', min: 0, max: 5, step: 0.05 },
                  { key: 'orpMv', label: 'Redox Potential ORP (mV)', min: -260, max: 260, step: 5 },
                  { key: 'ph', label: 'Groundwater pH', min: 3.5, max: 9.5, step: 0.1 },
                ] as const
              ).map((ctrl) => (
                <div key={ctrl.key}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[#524d46] dark:text-[#a8a298]">{ctrl.label}</span>
                    <span className="font-mono tabular-nums font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                      {redoxInput[ctrl.key]}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={redoxInput[ctrl.key]}
                    onChange={(e) =>
                      setRedoxInput((prev) => ({ ...prev, [ctrl.key]: Number(e.target.value) }))
                    }
                    className="w-full accent-[#0f766e]"
                  />
                </div>
              ))}
            </div>

            {/* TEA Diagnostics + Stiff Polygon */}
            <div className="lg:col-span-7 space-y-4">
              <div className="bg-white dark:bg-[#161616] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4">
                <h3 className="text-sm font-bold text-[#18181b] dark:text-[#f3f1ec] mb-1">
                  Primary Biodegradation / Attenuation Mechanism
                </h3>
                <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed mb-3">
                  {redox.primaryMechanism}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {redox.teas.map((t) => (
                    <div
                      key={t.name}
                      className="p-2.5 rounded bg-[#faf8f4] dark:bg-[#1b1b1b] border border-[#e5e0d6] dark:border-[#2a2a2a] flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                          {t.name} <span className="font-mono text-[10px] text-[#645f57]">({t.formula})</span>
                        </div>
                        <div className="text-[10px] font-mono text-[#645f57] dark:text-[#8c867d]">
                          {t.threshold}
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-xs font-bold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                          {t.value} {t.unit}
                        </div>
                        <div
                          className={`text-[10px] font-semibold ${
                            t.status === 'favorable'
                              ? 'text-[#0f766e] dark:text-[#2dd4bf]'
                              : t.status === 'transitional'
                              ? 'text-[#9a6316] dark:text-[#f59e0b]'
                              : 'text-[#9f1d35] dark:text-[#fb7185]'
                          }`}
                        >
                          +{t.points} pts · {t.status}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Stiff Major-Ion Diagram */}
              <div className="bg-white dark:bg-[#161616] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-[#18181b] dark:text-[#f3f1ec]">
                    Stiff Hydrochemical Facies Polygon (meq/L)
                  </h3>
                  <span className="font-mono text-[10px] text-[#645f57] dark:text-[#9c968d]">
                    Cations (Left) vs. Anions (Right)
                  </span>
                </div>
                {(() => {
                  const s = redox.stiffIonsMeqL;
                  const maxMeq = Math.max(4, s.cationNaK, s.cationCa, s.cationMg, s.anionCl, s.anionHco3, s.anionSo4) * 1.15;
                  const cx = 210;
                  const scale = 125 / maxMeq;
                  const pts = [
                    `${cx - s.cationNaK * scale},26`,
                    `${cx - s.cationCa * scale},64`,
                    `${cx - s.cationMg * scale},102`,
                    `${cx + s.anionSo4 * scale},102`,
                    `${cx + s.anionHco3 * scale},64`,
                    `${cx + s.anionCl * scale},26`,
                  ].join(' ');
                  return (
                    <svg viewBox="0 0 420 128" className="w-full h-32">
                      <line x1={cx} y1={14} x2={cx} y2={114} stroke="currentColor" className="text-[#94a3b8]" strokeWidth={1} />
                      {[26, 64, 102].map((yPos) => (
                        <line key={yPos} x1={70} y1={yPos} x2={350} y2={yPos} stroke="currentColor" className="text-[#e5e0d6] dark:text-[#2a2a2a]" strokeWidth={1} />
                      ))}
                      <polygon points={pts} fill="#1d4e89" fillOpacity={0.22} stroke="#1d4e89" strokeWidth={2} />
                      <text x={62} y={29} textAnchor="end" className="fill-[#524d46] dark:fill-[#a8a298] text-[9px] font-mono">Na+K ({s.cationNaK})</text>
                      <text x={62} y={67} textAnchor="end" className="fill-[#524d46] dark:fill-[#a8a298] text-[9px] font-mono">Ca²⁺ ({s.cationCa})</text>
                      <text x={62} y={105} textAnchor="end" className="fill-[#524d46] dark:fill-[#a8a298] text-[9px] font-mono">Mg²⁺ ({s.cationMg})</text>
                      <text x={358} y={29} textAnchor="start" className="fill-[#524d46] dark:fill-[#a8a298] text-[9px] font-mono">Cl⁻ ({s.anionCl})</text>
                      <text x={358} y={67} textAnchor="start" className="fill-[#524d46] dark:fill-[#a8a298] text-[9px] font-mono">HCO₃⁻ ({s.anionHco3})</text>
                      <text x={358} y={105} textAnchor="start" className="fill-[#524d46] dark:fill-[#a8a298] text-[9px] font-mono">SO₄²⁻ ({s.anionSo4})</text>
                    </svg>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SURFACE-WATER ERA */}
      {activeTab === 'era' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <FormulaInspectorCard
              label="Dilution Attenuation Factor (DAF)"
              value={`${era.daf.toFixed(1)}×`}
              sublabel={`GW ${era.gwDischargeM3Day.toFixed(1)} m³/d -> River ${Math.round(era.riverFlowM3Day).toLocaleString()} m³/d`}
              formulaExpr="DAF = 1 + (Q_river · η_mix) / Q_gw"
              inputs={[
                { symbol: 'Q_gw', label: 'Bank Seepage', value: `${era.gwDischargeM3Day.toFixed(1)} m³/d` },
                { symbol: 'Q_riv', label: 'River Flow', value: `${eraParams.riverFlowM3s.toFixed(1)} m³/s` },
              ]}
              sensitivityDriver="Low-flow river drought condition (Q95)"
              sourceModel="Surface-Water Mixing"
            />
            <FormulaInspectorCard
              label="Aquatic Hazard Quotient (HQ)"
              value={era.aquaticHq.toFixed(3)}
              sublabel={`${era.mixedSurfaceConc.toFixed(4)} vs ${era.aquaticCriterion.toFixed(4)} ${site.gwUnit}`}
              valueClassName={
                era.aquaticHq <= 1
                  ? 'text-[#0f766e] dark:text-[#2dd4bf]'
                  : 'text-[#9f1d35] dark:text-[#fb7185]'
              }
              formulaExpr="HQ_aq = (C_bank / DAF) / C_ANZG95"
              inputs={[
                { symbol: 'C_bank', label: 'Bank Discharge', value: `${era.gwConcAtBank.toFixed(2)} ${site.gwUnit}` },
                { symbol: 'C_crit', label: '95% Species Prot.', value: `${era.aquaticCriterion.toFixed(3)} ${site.gwUnit}` },
              ]}
              sensitivityDriver="Plume width & mixing zone length"
              sourceModel="ANZG / EPA ERA"
            />
            <FormulaInspectorCard
              label="Benthic Sediment HQ"
              value={era.benthicHq.toFixed(3)}
              sublabel={`C_sed = ${era.sedimentConcMgKg.toFixed(4)} mg/kg (K_oc = ${era.kocLKg})`}
              valueClassName={
                era.benthicHq <= 1
                  ? 'text-[#0f766e] dark:text-[#2dd4bf]'
                  : 'text-[#9f1d35] dark:text-[#fb7185]'
              }
              formulaExpr="C_sed = f_oc · K_oc · C_surf,  HQ_ben = C_sed / SQG"
              inputs={[
                { symbol: 'f_oc', label: 'Organic Carbon', value: `${(eraParams.sedimentFoc * 100).toFixed(1)}%` },
                { symbol: 'K_oc', label: 'Partition Coeff', value: `${era.kocLKg} L/kg` },
              ]}
              sensitivityDriver="Sediment organic carbon fraction f_oc"
              sourceModel="EqP Benthic Partitioning"
            />
            <FormulaInspectorCard
              label="Ecological Compliance Verdict"
              value={era.complianceStatus}
              sublabel="Max(Aquatic HQ, Benthic HQ) gate"
              valueClassName={
                era.complianceStatus === 'Compliant'
                  ? 'text-[#0f766e] dark:text-[#2dd4bf] text-base'
                  : era.complianceStatus === 'Mixing Zone Watch'
                  ? 'text-[#9a6316] dark:text-[#f59e0b] text-base'
                  : 'text-[#9f1d35] dark:text-[#fb7185] text-base'
              }
              formulaExpr="Compliant iff max(HQ_aq, HQ_ben) <= 1.0"
              inputs={[
                { symbol: 'HQ_max', label: 'Governing HQ', value: Math.max(era.aquaticHq, era.benthicHq).toFixed(3) },
                { symbol: 'L_mix', label: 'Mixing Zone', value: `${eraParams.mixingZoneLengthM} m` },
              ]}
              sensitivityDriver="Receiving stream baseflow dilution"
              sourceModel="ERA Screening Gate"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-white dark:bg-[#161616] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3">
              <h3 className="text-sm font-bold text-[#18181b] dark:text-[#f3f1ec]">
                Receiving Water &amp; Sediment Controls
              </h3>
              {(
                [
                  { key: 'riverFlowM3s', label: 'River Baseflow Q (m³/s)', min: 0.1, max: 15, step: 0.1 },
                  { key: 'aquiferThicknessM', label: 'Discharge Aquifer Thickness (m)', min: 2, max: 20, step: 0.5 },
                  { key: 'plumeWidthM', label: 'Seepage Face Plume Width (m)', min: 20, max: 250, step: 5 },
                  { key: 'mixingZoneLengthM', label: 'Statutory Mixing Zone Length (m)', min: 30, max: 300, step: 10 },
                  { key: 'sedimentFoc', label: 'Benthic Sediment f_oc (fraction)', min: 0.005, max: 0.1, step: 0.005 },
                  { key: 'hardnessMgL', label: 'Water Hardness (mg/L CaCO₃)', min: 30, max: 300, step: 10 },
                ] as const
              ).map((c) => (
                <div key={c.key}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[#524d46] dark:text-[#a8a298]">{c.label}</span>
                    <span className="font-mono tabular-nums font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                      {eraParams[c.key]}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={c.min}
                    max={c.max}
                    step={c.step}
                    value={eraParams[c.key]}
                    onChange={(e) =>
                      setEraParams((prev) => ({ ...prev, [c.key]: Number(e.target.value) }))
                    }
                    className="w-full accent-[#1d4e89]"
                  />
                </div>
              ))}
            </div>

            <div className="lg:col-span-7 space-y-3">
              <MathEquation
                displayMode
                equationNumber="(Eq. F.3)"
                label="Surface-Water Mixing Zone Dilution Factor & Ecological Hazard Quotient"
                latex={
                  '\\mathrm{DAF} = 1 + \\frac{Q_{\\mathrm{river}}}{Q_{\\mathrm{gw}}}, \\qquad C_{\\mathrm{sw}}(x) = \\frac{C_{\\mathrm{gw}}}{1 + (\\mathrm{DAF}-1)\\left(1 - e^{-3x/L_{\\mathrm{mix}}}\\right)}, \\qquad \\mathrm{HQ}_{\\mathrm{eco}} = \\frac{C_{\\mathrm{sw}}(L_{\\mathrm{mix}})}{C_{\\mathrm{eco}}}'
                }
              />
              <EditorialFigure
                kicker={`SURFACE-WATER ERA MIXING ZONE · ${site.code}`}
                title="Downstream Mixing Zone Attenuation Profile"
                subtitle="Surface-water concentration decay along mixing zone vs. 95% aquatic species trigger. Export as SVG or 300 DPI PNG."
                sourceNote={`River Q = ${eraParams.riverFlowM3s} m³/s · DAF = ${era.daf.toFixed(1)}×`}
                methodNote={`Aquatic HQ = ${era.aquaticHq.toFixed(2)} · Benthic HQ = ${era.benthicHq.toFixed(2)}`}
                exportFilename={`${site.code}_era_mixing_zone`}
                toolbarRight={
                  eraHoverIdx !== null && era.profile[eraHoverIdx] ? (
                    <span className="px-2 py-1 rounded bg-[#18181b] text-white font-mono text-[10px] tabular-nums shrink-0">
                      {era.profile[eraHoverIdx].distM} m: {era.profile[eraHoverIdx].conc.toFixed(4)} {site.gwUnit}
                    </span>
                  ) : undefined
                }
              >
              <svg
                viewBox={`0 0 ${eraW} ${eraH}`}
                className="w-full h-56 cursor-crosshair select-none"
                onMouseLeave={() => setEraHoverIdx(null)}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const relX = ((e.clientX - rect.left) / rect.width) * eraW;
                  const frac = (relX - eraPad.left) / (eraW - eraPad.left - eraPad.right);
                  const idx = Math.max(
                    0,
                    Math.min(era.profile.length - 1, Math.round(frac * (era.profile.length - 1)))
                  );
                  setEraHoverIdx(idx);
                }}
              >
                {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                  const yv = eraMaxY * f;
                  const py = eraY(yv);
                  return (
                    <g key={f}>
                      <line x1={eraPad.left} x2={eraW - eraPad.right} y1={py} y2={py} stroke="currentColor" className="text-[#e5e0d6] dark:text-[#2a2a2a]" />
                      <text x={eraPad.left - 6} y={py + 3} textAnchor="end" className="fill-[#645f57] dark:fill-[#8c867d] text-[9px] font-mono">
                        {yv.toFixed(3)}
                      </text>
                    </g>
                  );
                })}
                <line
                  x1={eraPad.left}
                  x2={eraW - eraPad.right}
                  y1={eraY(era.aquaticCriterion)}
                  y2={eraY(era.aquaticCriterion)}
                  stroke="#9f1d35"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />
                <polyline
                  fill="none"
                  stroke="#1d4e89"
                  strokeWidth={2.2}
                  points={era.profile.map((p) => `${eraX(p.distM)},${eraY(p.conc)}`).join(' ')}
                />
                {era.profile.map((p, i) => (
                  <g key={p.distM}>
                    <circle
                      cx={eraX(p.distM)}
                      cy={eraY(p.conc)}
                      r={eraHoverIdx === i ? 4.8 : 2.8}
                      fill={eraHoverIdx === i ? '#9f1d35' : '#1d4e89'}
                    />
                    {i % 2 === 0 && (
                      <text x={eraX(p.distM)} y={eraH - 10} textAnchor="middle" className="fill-[#645f57] dark:fill-[#8c867d] text-[9px] font-mono">
                        {p.distM}m
                      </text>
                    )}
                  </g>
                ))}
                {eraHoverIdx !== null && era.profile[eraHoverIdx] && (
                  <line
                    x1={eraX(era.profile[eraHoverIdx].distM)}
                    x2={eraX(era.profile[eraHoverIdx].distM)}
                    y1={eraPad.top}
                    y2={eraH - eraPad.bottom}
                    stroke="#0f766e"
                    strokeDasharray="2 2"
                  />
                )}
              </svg>

              <div className="mt-3 p-3 rounded bg-[#faf8f4] dark:bg-[#1b1b1b] border border-[#e5e0d6] dark:border-[#2a2a2a] flex items-center gap-2.5 text-xs">
                {era.complianceStatus === 'Compliant' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#0f766e] shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-[#9f1d35] shrink-0" />
                )}
                <span className="text-[#3f3a34] dark:text-[#d6d2c9]">
                  {era.complianceStatus === 'Compliant'
                    ? `Mixing zone achieves ecological protection within ${eraParams.mixingZoneLengthM} m (Aquatic HQ ${era.aquaticHq.toFixed(2)}, Benthic HQ ${era.benthicHq.toFixed(2)}).`
                    : `Ecological trigger exceeded at mixing zone boundary. Evaluate hydraulic PRB cutoff or low-flow seasonal discharge controls.`}
                </span>
              </div>
              </EditorialFigure>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: REMEDIATION GANTT & CASH-FLOW */}
      {activeTab === 'gantt' && (
        <div className="space-y-4">
          <MathEquation
            displayMode
            equationNumber="(Eq. F.4)"
            label="5-Phase Remediation Discounted Cash-Flow (NPV) Schedule"
            latex={
              '\\mathrm{NPV}_{\\mathrm{closure}} = \\sum_{t=1}^{T_{\\mathrm{closure}}} \\frac{\\left(\\mathrm{CapEx}_t + \\mathrm{OpEx}_t\\right)(1 + c_{\\mathrm{cont}})}{(1 + r)^{t - 0.5}}'
            }
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <FormulaInspectorCard
              label="Total Discounted Cost-to-Closure (NPV)"
              value={`${cur} ${gantt.totalNpv.toLocaleString()}`}
              sublabel={`Discounted at ${ganttParams.discountRatePct.toFixed(1)}% real rate`}
              valueClassName="text-[#1d4e89] dark:text-[#93c5fd]"
              formulaExpr={'\\mathrm{NPV} = \\sum_{t=1}^{T} \\frac{\\mathrm{Spend}_t\\,(1 + c_{\\mathrm{cont}})}{(1 + r)^{t - 0.5}}'}
              equationNumber="(F.4a)"
              inputs={[
                { symbol: 'r', label: 'Real Discount', value: `${ganttParams.discountRatePct.toFixed(1)}%` },
                { symbol: 'c_cont', label: 'Contingency', value: `${ganttParams.contingencyPct}%` },
              ]}
              sensitivityDriver="Phase 3 construction CapEx & real discount rate"
              sourceModel="5-Phase Remediation DCF"
            />
            <FormulaInspectorCard
              label="Undiscounted Total Budget"
              value={`${cur} ${gantt.totalUndiscounted.toLocaleString()}`}
              sublabel={`Includes ${cur} ${gantt.contingencyReserve.toLocaleString()} contingency`}
              formulaExpr="Total = (Σ CapEx + Σ OpEx) · (1 + Contingency%)"
              inputs={[
                { symbol: 'Base', label: 'DRO-CVaR Direct', value: `${cur} ${Math.round(baseDirectCost).toLocaleString()}` },
                { symbol: 'Reserve', label: 'Contingency', value: `${cur} ${gantt.contingencyReserve.toLocaleString()}` },
              ]}
              sensitivityDriver="Remedy intensity & LTM duration"
              sourceModel="AACE Class 3 Estimate"
            />
            <FormulaInspectorCard
              label="Total Closure Horizon"
              value={`${(gantt.totalQuarters / 4).toFixed(1)} years`}
              sublabel={`${gantt.totalQuarters} quarters across 5 statutory phases`}
              formulaExpr="Horizon = DSI (2Q) + RAP (2Q) + Build + LTM + Audit (2Q)"
              inputs={[
                { symbol: 'LTM', label: 'Monitoring Term', value: `${ganttParams.ltmYears} yr` },
                { symbol: 'Mode', label: 'Intensity', value: ganttParams.remedyIntensity },
              ]}
              sensitivityDriver="Long-term MNA verification window"
              sourceModel="Critical Path Schedule"
            />
            <FormulaInspectorCard
              label="Peak Annual Cash Outflow"
              value={`${cur} ${Math.max(...gantt.cashflowByYear.map((c) => c.annualSpend)).toLocaleString()}`}
              sublabel="Capital expenditure funding peak"
              valueClassName="text-[#9f1d35] dark:text-[#fb7185]"
              formulaExpr="Peak = max_t Spend_t (Phase 3 Active Construction)"
              inputs={[
                { symbol: 'Years', label: 'Cashflow Years', value: `${gantt.cashflowByYear.length} yrs` },
              ]}
              sensitivityDriver="Full-scale earthworks & PRB mobilization"
              sourceModel="CapEx Funding Profile"
            />
          </div>

          <div className="bg-white dark:bg-[#161616] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-[#18181b] dark:text-[#f3f1ec]">
                5-Phase Remediation Milestone Gantt &amp; Cash-Flow Controls
              </h3>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5">
                  <span className="text-[#645f57] dark:text-[#9c968d]">Intensity:</span>
                  <select
                    value={ganttParams.remedyIntensity}
                    onChange={(e) =>
                      setGanttParams((p) => ({
                        ...p,
                        remedyIntensity: e.target.value as RemediationGanttParams['remedyIntensity'],
                      }))
                    }
                    className="px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#1b1b1b] text-xs font-mono"
                  >
                    <option value="targeted">Targeted (-16% CapEx)</option>
                    <option value="balanced">Balanced (Baseline)</option>
                    <option value="aggressive">Aggressive (+28% Fast)</option>
                  </select>
                </label>
                <label className="flex items-center gap-1.5 font-mono">
                  <span className="text-[#645f57] dark:text-[#9c968d]">LTM:</span>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    step={1}
                    value={ganttParams.ltmYears}
                    onChange={(e) => setGanttParams((p) => ({ ...p, ltmYears: Number(e.target.value) }))}
                    className="w-20 accent-[#0f766e]"
                  />
                  <span>{ganttParams.ltmYears}y</span>
                </label>
                <label className="flex items-center gap-1.5 font-mono">
                  <span className="text-[#645f57] dark:text-[#9c968d]">Contingency:</span>
                  <input
                    type="range"
                    min={5}
                    max={30}
                    step={5}
                    value={ganttParams.contingencyPct}
                    onChange={(e) => setGanttParams((p) => ({ ...p, contingencyPct: Number(e.target.value) }))}
                    className="w-20 accent-[#9f1d35]"
                  />
                  <span>{ganttParams.contingencyPct}%</span>
                </label>
                <label className="flex items-center gap-1.5 font-mono">
                  <span className="text-[#645f57] dark:text-[#9c968d]">r:</span>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    step={0.5}
                    value={ganttParams.discountRatePct}
                    onChange={(e) => setGanttParams((p) => ({ ...p, discountRatePct: Number(e.target.value) }))}
                    className="w-20 accent-[#1d4e89]"
                  />
                  <span>{ganttParams.discountRatePct}%</span>
                </label>
              </div>
            </div>

            {/* Gantt Bars */}
            <div className="space-y-2.5">
              {gantt.phases.map((ph) => {
                const leftPct = ((ph.startQuarter - 1) / gantt.totalQuarters) * 100;
                const widthPct = (ph.durationQuarters / gantt.totalQuarters) * 100;
                const barTone =
                  ph.category === 'construction'
                    ? 'bg-[#9f1d35]'
                    : ph.category === 'ltm'
                    ? 'bg-[#0f766e]'
                    : ph.category === 'closure'
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec]'
                    : 'bg-[#1d4e89]';
                return (
                  <div
                    key={ph.id}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-center py-2 border-b border-[#eeeae2] dark:border-[#242424]"
                  >
                    <div className="lg:col-span-5">
                      <div className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                        {ph.phase}
                      </div>
                      <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">
                        {ph.owner} · Deliverable: {ph.deliverable}
                      </div>
                    </div>
                    <div className="lg:col-span-5">
                      <div className="relative h-6 rounded bg-[#f4f1ea] dark:bg-[#222] border border-[#e5e0d6] dark:border-[#2e2e2e] overflow-hidden">
                        <div
                          className={`absolute top-1 bottom-1 rounded-sm ${barTone}`}
                          style={{ left: `${leftPct}%`, width: `${Math.max(4, widthPct)}%` }}
                        />
                      </div>
                      <div className="flex justify-between font-mono text-[9px] text-[#645f57] dark:text-[#8c867d] mt-0.5">
                        <span>Q{ph.startQuarter}</span>
                        <span>{ph.durationQuarters} qtrs</span>
                        <span>Q{ph.startQuarter + ph.durationQuarters - 1}</span>
                      </div>
                    </div>
                    <div className="lg:col-span-2 text-right font-mono text-xs tabular-nums">
                      <div className="font-bold text-[#18181b] dark:text-[#f3f1ec]">
                        {cur} {(ph.capex + ph.opex).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-[#645f57] dark:text-[#8c867d]">
                        CapEx {Math.round(ph.capex / 1000)}k · OpEx {Math.round(ph.opex / 1000)}k
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Annual Cashflow Bar Strip */}
            <div className="pt-2">
              <div className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec] mb-2">
                Annual Cash-Flow &amp; Cumulative Discounted NPV Curve
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                {gantt.cashflowByYear.map((row) => (
                  <div
                    key={row.year}
                    className="p-2 rounded bg-[#faf8f4] dark:bg-[#1b1b1b] border border-[#e5e0d6] dark:border-[#2a2a2a] font-mono"
                  >
                    <div className="text-[10px] text-[#645f57] dark:text-[#8c867d]">Year {row.year}</div>
                    <div className="text-xs font-bold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                      {cur} {Math.round(row.annualSpend / 1000).toLocaleString()}k
                    </div>
                    <div className="text-[9px] tabular-nums text-[#1d4e89] dark:text-[#93c5fd]">
                      NPV {Math.round(row.cumulativeNpv / 1000).toLocaleString()}k
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

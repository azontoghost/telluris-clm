import React, { useMemo, useState } from 'react';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  runDualJurisdictionComparison,
  runShockTimelineSimulation,
  type TimelineShockConfig,
} from '../models/sensitivityStress';
import { useStressWorker } from '../hooks/useSolverWorker';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { Activity, ArrowLeftRight, BarChart3, Clock, X } from 'lucide-react';

interface StressTestStudioModalProps {
  open: boolean;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  allJurisdictions: RegulatoryRuleGraph[];
  receipt?: string;
}

type StressTab = 'tornado_mc' | 'dual_jur' | 'shock_timeline';

export const StressTestStudioModal: React.FC<StressTestStudioModalProps> = ({
  open,
  onClose,
  site,
  jurisdiction,
  allJurisdictions,
  receipt,
}) => {
  const [tab, setTab] = useState<StressTab>('tornado_mc');
  const [jurAId, setJurAId] = useState<string>(jurisdiction.id);
  const [jurBId, setJurBId] = useState<string>(() => {
    const alt = allJurisdictions.find((j) => j.id !== jurisdiction.id);
    return alt ? alt.id : jurisdiction.id;
  });

  const [shocks, setShocks] = useState<TimelineShockConfig>({
    mclRatchetYear: 6,
    mclRatchetEnabled: true,
    monsoonShockYear: 12,
    monsoonShockEnabled: true,
    capDecayYear: 22,
    capDecayEnabled: false,
    prbRefreshYear: 18,
    prbRefreshEnabled: false,
  });

  const { result: stressResult, computing: stressComputing } = useStressWorker(
    site,
    jurisdiction,
    open && tab === 'tornado_mc'
  );

  const jurA = useMemo(
    () => allJurisdictions.find((j) => j.id === jurAId) ?? jurisdiction,
    [allJurisdictions, jurAId, jurisdiction]
  );
  const jurB = useMemo(
    () =>
      allJurisdictions.find((j) => j.id === jurBId) ??
      allJurisdictions.find((j) => j.id !== jurA.id) ??
      jurisdiction,
    [allJurisdictions, jurBId, jurA.id, jurisdiction]
  );

  const dualComp = useMemo(
    () => (open && tab === 'dual_jur' ? runDualJurisdictionComparison(site, jurA, jurB) : null),
    [open, tab, site, jurA, jurB]
  );

  const shockSim = useMemo(
    () =>
      open && tab === 'shock_timeline'
        ? runShockTimelineSimulation(site, jurisdiction, shocks)
        : null,
    [open, tab, site, jurisdiction, shocks]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Global Sensitivity, Monte Carlo & Regulatory Stress-Test Studio"
    >
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-[#f4f1ea] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md shadow-xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#cfc8bc] dark:border-[#262626] flex items-center justify-between gap-4 bg-[#efebe3] dark:bg-[#121212]">
          <div>
            <div className="text-xs font-mono text-[#9a7332] dark:text-[#d4a853]">
              Uncertainty &amp; Policy Stress-Test Studio · {site.code} {site.name}
            </div>
            <h2 className="text-lg font-serif font-bold text-[#18181b] dark:text-[#f3f1ec]">
              Sobol Tornado, Monte Carlo, Dual-Jurisdiction &amp; Shock Timeline
              {stressComputing && (
                <span className="ml-2 text-xs font-mono font-normal text-[#0f766e] dark:text-[#34d399]">
                  (Worker solving…)
                </span>
              )}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#524d46] dark:text-[#a8a29e] hover:text-[#18181b] dark:hover:text-white rounded border border-transparent hover:border-[#cfc8bc] dark:hover:border-[#333333]"
            aria-label="Close Stress-Test Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-6 pt-3 pb-2 border-b border-[#cfc8bc] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#141414] flex flex-wrap items-center gap-2">
          {(
            [
              ['tornado_mc', 'Sobol Tornado & Monte Carlo', BarChart3],
              ['dual_jur', 'Dual-Jurisdiction Comparator', ArrowLeftRight],
              ['shock_timeline', '50-Yr Climate & Policy Shocks', Clock],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                tab === id
                  ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] border-[#18181b] dark:border-[#f3f1ec]'
                  : 'bg-[#f8f5ef] dark:bg-[#1b1b1b] text-[#524d46] dark:text-[#a8a29e] border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable Content Stage */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === 'tornado_mc' && stressResult && (
            <>
              {/* Summary KPI Row */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div className="p-3 rounded bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2a2a2a]">
                  <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Baseline Liability</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                    {stressResult.baselineTotalK.toFixed(1)}k {stressResult.currency}
                  </div>
                </div>
                <div className="p-3 rounded bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2a2a2a]">
                  <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">MC P10 (Optimistic)</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-[#0f766e] dark:text-[#34d399]">
                    {stressResult.mcP10K.toFixed(1)}k
                  </div>
                </div>
                <div className="p-3 rounded bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2a2a2a]">
                  <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">MC Median (P50)</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-[#1d4e89] dark:text-[#60a5fa]">
                    {stressResult.mcP50K.toFixed(1)}k
                  </div>
                </div>
                <div className="p-3 rounded bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2a2a2a]">
                  <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">MC P90 (Severe)</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-[#b07d2b] dark:text-[#fbbf24]">
                    {stressResult.mcP90K.toFixed(1)}k
                  </div>
                </div>
                <div className="p-3 rounded bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2a2a2a]">
                  <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Joint 95% CVaR</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-[#9f1d35] dark:text-[#f87171]">
                    {stressResult.mcCvar95K.toFixed(1)}k
                  </div>
                </div>
              </div>

              <EditorialFigure
                kicker={`GLOBAL SENSITIVITY & MONTE CARLO · ${site.code} · ${jurisdiction.shortName}`}
                title="A. Sobol Variance Tornado & B. 400-Draw Joint Liability Distribution"
                subtitle={`One-at-a-time physical/statutory perturbations and 400-draw joint Monte Carlo total risk-adjusted liability (${stressResult.currency}k).`}
                sourceNote={`Telluris CLM Coupled Liability Engine (Model C DRO-CVaR + Model E Stewardship Exposure)`}
                methodNote="First-order Sobol variance share S_i · Tail 95% CVaR vertical rule"
                exportFilename={`fig_sobol_tornado_mc_${site.code.toLowerCase()}`}
                receipt={receipt}
              >
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Panel A: Diverging Sobol Tornado Chart */}
                  <div>
                    <h4 className="font-editorial font-bold text-[12px] text-[#0f172a] mb-2">
                      A. Total Liability Tornado &amp; Sobol Share (Sᵢ)
                    </h4>
                    <svg viewBox="0 0 430 275" className="w-full h-auto">
                      {(() => {
                        const base = stressResult.baselineTotalK;
                        const maxDelta = Math.max(
                          ...stressResult.drivers.flatMap((d) => [
                            Math.abs(d.lowTotalK - base),
                            Math.abs(d.highTotalK - base),
                          ]),
                          1
                        );
                        const labelW = 162;
                        const chartL = labelW + 8;
                        const chartR = 376;
                        const midX = (chartL + chartR) / 2;
                        const halfW = (chartR - chartL) / 2;

                        return (
                          <>
                            <line
                              x1={midX}
                              y1={12}
                              x2={midX}
                              y2={245}
                              stroke={PUB_COLORS.obsidian}
                              strokeWidth={1}
                              strokeDasharray="3 2"
                            />
                            {stressResult.drivers.map((d, idx) => {
                              const y = 24 + idx * 32;
                              const dLow = d.lowTotalK - base;
                              const dHigh = d.highTotalK - base;
                              const xLow = midX + (dLow / maxDelta) * halfW;
                              const xHigh = midX + (dHigh / maxDelta) * halfW;
                              return (
                                <g key={d.id}>
                                  <text
                                    x={labelW}
                                    y={y + 8}
                                    textAnchor="end"
                                    fill={PUB_COLORS.obsidian}
                                    className="text-[9.5px] font-medium"
                                  >
                                    {d.label}
                                  </text>
                                  <text
                                    x={labelW}
                                    y={y + 18}
                                    textAnchor="end"
                                    fill={PUB_COLORS.footer}
                                    className="font-mono text-[8px]"
                                  >
                                    {d.unitLabel}
                                  </text>
                                  {/* Low Perturbation Bar */}
                                  <rect
                                    x={Math.min(midX, xLow)}
                                    y={y}
                                    width={Math.max(2, Math.abs(xLow - midX))}
                                    height={14}
                                    rx={1.5}
                                    fill={dLow <= 0 ? PUB_COLORS.teal : PUB_COLORS.claret}
                                    fillOpacity={0.82}
                                  />
                                  {/* High Perturbation Bar */}
                                  <rect
                                    x={Math.min(midX, xHigh)}
                                    y={y}
                                    width={Math.max(2, Math.abs(xHigh - midX))}
                                    height={14}
                                    rx={1.5}
                                    fill={dHigh >= 0 ? PUB_COLORS.claret : PUB_COLORS.teal}
                                    fillOpacity={0.85}
                                  />
                                  <text
                                    x={424}
                                    y={y + 11}
                                    textAnchor="end"
                                    fill={PUB_COLORS.prussian}
                                    className="font-mono tabular-nums text-[9.5px] font-semibold"
                                  >
                                    {d.sobolSharePct.toFixed(0)}%
                                  </text>
                                </g>
                              );
                            })}
                            <text
                              x={midX}
                              y={264}
                              textAnchor="middle"
                              fill={PUB_COLORS.subtitle}
                              className="font-mono text-[9.5px]"
                            >
                              Baseline: {base.toFixed(1)}k {stressResult.currency} (Teal = Lower · Claret = Higher)
                            </text>
                            <text
                              x={424}
                              y={12}
                              textAnchor="end"
                              fill={PUB_COLORS.footer}
                              className="font-mono text-[8.5px]"
                            >
                              Sobol Sᵢ
                            </text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>

                  {/* Panel B: 400-Draw Monte Carlo Histogram */}
                  <div>
                    <h4 className="font-editorial font-bold text-[12px] text-[#0f172a] mb-2">
                      B. 400-Draw Monte Carlo Liability Density
                    </h4>
                    <svg viewBox="0 0 430 275" className="w-full h-auto">
                      {(() => {
                        const pad = { l: 42, r: 16, t: 24, b: 36 };
                        const pw = 430 - pad.l - pad.r;
                        const ph = 275 - pad.t - pad.b;
                        const minV = stressResult.mcBins[0]?.xMinK ?? 0;
                        const maxV =
                          stressResult.mcBins[stressResult.mcBins.length - 1]?.xMaxK ?? 100;
                        const xPos = (v: number) =>
                          pad.l + ((v - minV) / Math.max(1, maxV - minV)) * pw;
                        const barW = pw / stressResult.mcBins.length - 2;

                        return (
                          <>
                            <line
                              x1={pad.l}
                              y1={pad.t + ph}
                              x2={430 - pad.r}
                              y2={pad.t + ph}
                              stroke={PUB_COLORS.spine}
                              strokeWidth={0.9}
                            />
                            <line
                              x1={pad.l}
                              y1={pad.t}
                              x2={pad.l}
                              y2={pad.t + ph}
                              stroke={PUB_COLORS.spine}
                              strokeWidth={0.9}
                            />
                            {stressResult.mcBins.map((b, i) => {
                              const x = pad.l + (i / stressResult.mcBins.length) * pw + 1;
                              const h = b.density * (ph - 10);
                              const isTail = b.xMinK >= stressResult.mcP90K;
                              return (
                                <rect
                                  key={i}
                                  x={x}
                                  y={pad.t + ph - h}
                                  width={Math.max(2, barW)}
                                  height={h}
                                  fill={isTail ? PUB_COLORS.claret : PUB_COLORS.prussian}
                                  fillOpacity={isTail ? 0.78 : 0.72}
                                  rx={1}
                                />
                              );
                            })}
                            {/* Median P50 Rule */}
                            <line
                              x1={xPos(stressResult.mcP50K)}
                              y1={pad.t}
                              x2={xPos(stressResult.mcP50K)}
                              y2={pad.t + ph}
                              stroke={PUB_COLORS.obsidian}
                              strokeWidth={1.4}
                              strokeDasharray="3 2"
                            />
                            <text
                              x={xPos(stressResult.mcP50K)}
                              y={pad.t - 6}
                              textAnchor="middle"
                              fill={PUB_COLORS.obsidian}
                              className="font-mono text-[9px] font-bold"
                            >
                              P50: {stressResult.mcP50K.toFixed(0)}k
                            </text>
                            {/* 95% CVaR Rule */}
                            <line
                              x1={xPos(stressResult.mcCvar95K)}
                              y1={pad.t + 12}
                              x2={xPos(stressResult.mcCvar95K)}
                              y2={pad.t + ph}
                              stroke={PUB_COLORS.claret}
                              strokeWidth={1.8}
                            />
                            <text
                              x={Math.min(410, xPos(stressResult.mcCvar95K))}
                              y={pad.t + 9}
                              textAnchor="middle"
                              fill={PUB_COLORS.claret}
                              className="font-mono text-[9px] font-bold"
                            >
                              CVaR₉₅: {stressResult.mcCvar95K.toFixed(0)}k
                            </text>
                            <text
                              x={pad.l}
                              y={pad.t + ph + 15}
                              fill={PUB_COLORS.footer}
                              className="font-mono text-[9px]"
                            >
                              {minV.toFixed(0)}k
                            </text>
                            <text
                              x={430 - pad.r}
                              y={pad.t + ph + 15}
                              textAnchor="end"
                              fill={PUB_COLORS.footer}
                              className="font-mono text-[9px]"
                            >
                              {maxV.toFixed(0)}k
                            </text>
                            <text
                              x={pad.l + pw / 2}
                              y={267}
                              textAnchor="middle"
                              fill={PUB_COLORS.subtitle}
                              className="text-[10px]"
                            >
                              Joint Risk-Adjusted Liability ({stressResult.currency}k)
                            </text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                </div>
              </EditorialFigure>
            </>
          )}

          {tab === 'dual_jur' && dualComp && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#1d4e89]/50">
                  <label
                    htmlFor="dual-jur-a"
                    className="block text-[11px] font-mono text-[#1d4e89] dark:text-[#60a5fa] mb-1"
                  >
                    Regime A (Prussian Blue)
                  </label>
                  <select
                    id="dual-jur-a"
                    value={jurA.id}
                    onChange={(e) => setJurAId(e.target.value)}
                    className="w-full text-xs font-medium bg-white dark:bg-[#121212] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#333333] rounded px-2.5 py-1.5"
                  >
                    {allJurisdictions.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.name} ({j.currency})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="p-3.5 rounded bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#9f1d35]/50">
                  <label
                    htmlFor="dual-jur-b"
                    className="block text-[11px] font-mono text-[#9f1d35] dark:text-[#f87171] mb-1"
                  >
                    Regime B (Imperial Claret)
                  </label>
                  <select
                    id="dual-jur-b"
                    value={jurB.id}
                    onChange={(e) => setJurBId(e.target.value)}
                    className="w-full text-xs font-medium bg-white dark:bg-[#121212] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#333333] rounded px-2.5 py-1.5"
                  >
                    {allJurisdictions.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.name} ({j.currency})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <EditorialFigure
                kicker={`SIDE-BY-SIDE STATUTORY COMPARISON · ${site.code} ${site.name}`}
                title={`${dualComp.jurA.shortName} vs. ${dualComp.jurB.shortName} Live Cross-Model Delta`}
                subtitle="Overlaid Tobit DRO-CVaR Pareto frontiers and coupled SPDE / Digital Twin statutory impacts on the identical site."
                sourceNote="Identical hydrogeology and stockpile lab readings evaluated across two Regulatory Rule Graphs"
                methodNote="Solid Blue = Regime A · Dashed Claret = Regime B"
                exportFilename={`fig_dual_jurisdiction_${dualComp.jurA.id}_vs_${dualComp.jurB.id}`}
                receipt={receipt}
              >
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
                  {/* Overlaid Pareto Frontier SVG */}
                  <svg viewBox="0 0 430 250" className="w-full h-auto">
                    {(() => {
                      const pad = { l: 54, r: 20, t: 24, b: 36 };
                      const pw = 430 - pad.l - pad.r;
                      const ph = 250 - pad.t - pad.b;
                      const allNodes = [...dualComp.cvarA.frontier, ...dualComp.cvarB.frontier];
                      const minC = Math.min(...allNodes.map((n) => n.directCostAud)) * 0.95;
                      const maxC = Math.max(...allNodes.map((n) => n.directCostAud), minC + 500) * 1.04;
                      const maxV = Math.max(...allNodes.map((n) => n.cvarAud), 400) * 1.15;
                      const fx = (c: number) => pad.l + ((c - minC) / Math.max(1, maxC - minC)) * pw;
                      const fy = (v: number) => pad.t + ((maxV - v) / Math.max(1, maxV)) * ph;
                      const pathA = dualComp.cvarA.frontier
                        .map((n, i) => `${i === 0 ? 'M' : 'L'} ${fx(n.directCostAud).toFixed(1)} ${fy(n.cvarAud).toFixed(1)}`)
                        .join(' ');
                      const pathB = dualComp.cvarB.frontier
                        .map((n, i) => `${i === 0 ? 'M' : 'L'} ${fx(n.directCostAud).toFixed(1)} ${fy(n.cvarAud).toFixed(1)}`)
                        .join(' ');

                      return (
                        <>
                          <line x1={pad.l} y1={pad.t + ph} x2={430 - pad.r} y2={pad.t + ph} stroke={PUB_COLORS.spine} />
                          <line x1={pad.l} y1={pad.t} x2={pad.l} y2={pad.t + ph} stroke={PUB_COLORS.spine} />
                          <path d={pathA} fill="none" stroke={PUB_COLORS.prussian} strokeWidth={2.3} />
                          <path
                            d={pathB}
                            fill="none"
                            stroke={PUB_COLORS.claret}
                            strokeWidth={2.3}
                            strokeDasharray="5 3"
                          />
                          {dualComp.cvarA.frontier.map((n, i) => (
                            <circle
                              key={`a-${i}`}
                              cx={fx(n.directCostAud)}
                              cy={fy(n.cvarAud)}
                              r={n.isKnee ? 4.8 : 3}
                              fill="#ffffff"
                              stroke={PUB_COLORS.prussian}
                              strokeWidth={1.8}
                            />
                          ))}
                          {dualComp.cvarB.frontier.map((n, i) => (
                            <circle
                              key={`b-${i}`}
                              cx={fx(n.directCostAud)}
                              cy={fy(n.cvarAud)}
                              r={n.isKnee ? 4.8 : 3}
                              fill="#ffffff"
                              stroke={PUB_COLORS.claret}
                              strokeWidth={1.8}
                            />
                          ))}
                          <text x={pad.l + pw / 2} y={242} textAnchor="middle" fill={PUB_COLORS.subtitle} className="text-[10px]">
                            Direct Stockpile Cost
                          </text>
                          <text x={pad.l - 6} y={pad.t + 6} textAnchor="end" fill={PUB_COLORS.footer} className="font-mono text-[9px]">
                            {(maxV / 1000).toFixed(1)}k
                          </text>
                          <text x={pad.l - 6} y={pad.t + ph} textAnchor="end" fill={PUB_COLORS.footer} className="font-mono text-[9px]">
                            0
                          </text>
                          <text x={pad.l} y={pad.t + ph + 14} fill={PUB_COLORS.footer} className="font-mono text-[9px]">
                            {(minC / 1000).toFixed(0)}k
                          </text>
                          <text x={430 - pad.r} y={pad.t + ph + 14} textAnchor="end" fill={PUB_COLORS.footer} className="font-mono text-[9px]">
                            {(maxC / 1000).toFixed(0)}k
                          </text>
                        </>
                      );
                    })()}
                  </svg>

                  {/* Delta Comparison Table */}
                  <div className="overflow-x-auto border border-[#d6d3cb] rounded">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#f9f8f4] border-b border-[#d6d3cb] font-mono text-[10.5px] text-[#475569]">
                          <th className="py-2 px-3">Metric</th>
                          <th className="py-2 px-2.5 text-right text-[#1d4e89]">{dualComp.jurA.shortName}</th>
                          <th className="py-2 px-2.5 text-right text-[#9f1d35]">{dualComp.jurB.shortName}</th>
                          <th className="py-2 px-2.5 text-right">Δ (B − A)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e2e8f0] font-mono tabular-nums text-[11px] text-[#0f172a]">
                        <tr>
                          <td className="py-2 px-3 font-sans">Direct Cost</td>
                          <td className="py-2 px-2.5 text-right">
                            {(dualComp.cvarA.currentNode.directCostAud / 1000).toFixed(1)}k
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            {(dualComp.cvarB.currentNode.directCostAud / 1000).toFixed(1)}k
                          </td>
                          <td className="py-2 px-2.5 text-right font-semibold">
                            {((dualComp.cvarB.currentNode.directCostAud - dualComp.cvarA.currentNode.directCostAud) / 1000 >= 0 ? '+' : '') +
                              ((dualComp.cvarB.currentNode.directCostAud - dualComp.cvarA.currentNode.directCostAud) / 1000).toFixed(1)}k
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-sans">95% Tail CVaR</td>
                          <td className="py-2 px-2.5 text-right">
                            {(dualComp.cvarA.currentNode.cvarAud / 1000).toFixed(2)}k
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            {(dualComp.cvarB.currentNode.cvarAud / 1000).toFixed(2)}k
                          </td>
                          <td className="py-2 px-2.5 text-right font-semibold">
                            {((dualComp.cvarB.currentNode.cvarAud - dualComp.cvarA.currentNode.cvarAud) / 1000 >= 0 ? '+' : '') +
                              ((dualComp.cvarB.currentNode.cvarAud - dualComp.cvarA.currentNode.cvarAud) / 1000).toFixed(2)}k
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-sans">SPDE Exceedance Area</td>
                          <td className="py-2 px-2.5 text-right">{dualComp.plumeAreaA.toFixed(0)} m²</td>
                          <td className="py-2 px-2.5 text-right">{dualComp.plumeAreaB.toFixed(0)} m²</td>
                          <td className="py-2 px-2.5 text-right font-semibold">
                            {(dualComp.plumeAreaB - dualComp.plumeAreaA >= 0 ? '+' : '') +
                              (dualComp.plumeAreaB - dualComp.plumeAreaA).toFixed(0)} m²
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-sans">50-Yr Arrival T₅₀</td>
                          <td className="py-2 px-2.5 text-right">
                            {dualComp.arrivalA ? `${dualComp.arrivalA.toFixed(1)} yr` : '>50 yr'}
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            {dualComp.arrivalB ? `${dualComp.arrivalB.toFixed(1)} yr` : '>50 yr'}
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            {dualComp.arrivalA && dualComp.arrivalB
                              ? `${dualComp.arrivalB - dualComp.arrivalA >= 0 ? '+' : ''}${(dualComp.arrivalB - dualComp.arrivalA).toFixed(1)} yr`
                              : '—'}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-sans">Anti-Dilution Rule</td>
                          <td className="py-2 px-2.5 text-right">
                            {dualComp.jurA.blendingPermitted ? 'Permitted' : 'Prohibited'}
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            {dualComp.jurB.blendingPermitted ? 'Permitted' : 'Prohibited'}
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            Φ Δ ${(dualComp.jurB.statutoryPenaltyK - dualComp.jurA.statutoryPenaltyK)}k
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </EditorialFigure>
            </>
          )}

          {tab === 'shock_timeline' && shockSim && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  {
                    key: 'mcl' as const,
                    label: 'PFAS / GW MCL −50% Ratchet',
                    enabled: shocks.mclRatchetEnabled,
                    year: shocks.mclRatchetYear,
                    onToggle: (v: boolean) => setShocks((s) => ({ ...s, mclRatchetEnabled: v })),
                    onYear: (y: number) => setShocks((s) => ({ ...s, mclRatchetYear: y })),
                  },
                  {
                    key: 'monsoon' as const,
                    label: '+36% Extreme Recharge Shock',
                    enabled: shocks.monsoonShockEnabled,
                    year: shocks.monsoonShockYear,
                    onToggle: (v: boolean) => setShocks((s) => ({ ...s, monsoonShockEnabled: v })),
                    onYear: (y: number) => setShocks((s) => ({ ...s, monsoonShockYear: y })),
                  },
                  {
                    key: 'cap' as const,
                    label: 'Institutional Cap Decay',
                    enabled: shocks.capDecayEnabled,
                    year: shocks.capDecayYear,
                    onToggle: (v: boolean) => setShocks((s) => ({ ...s, capDecayEnabled: v })),
                    onYear: (y: number) => setShocks((s) => ({ ...s, capDecayYear: y })),
                  },
                  {
                    key: 'prb' as const,
                    label: 'PRB Media Refresh (−34% flux)',
                    enabled: shocks.prbRefreshEnabled,
                    year: shocks.prbRefreshYear,
                    onToggle: (v: boolean) => setShocks((s) => ({ ...s, prbRefreshEnabled: v })),
                    onYear: (y: number) => setShocks((s) => ({ ...s, prbRefreshYear: y })),
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    className={`p-3 rounded border text-xs space-y-2 ${
                      item.enabled
                        ? 'bg-[#f8f5ef] dark:bg-[#1a1a1a] border-[#b91c1c]/50'
                        : 'bg-[#efebe3] dark:bg-[#141414] border-[#cfc8bc] dark:border-[#262626] opacity-75'
                    }`}
                  >
                    <label className="flex items-center justify-between gap-2 cursor-pointer font-medium text-[#18181b] dark:text-[#f3f1ec]">
                      <span>{item.label}</span>
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) => item.onToggle(e.target.checked)}
                        className="accent-[#b91c1c] h-3.5 w-3.5"
                      />
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-[#645f57] dark:text-[#9c968d]">
                        Yr {item.year}
                      </span>
                      <input
                        type="range"
                        min={2}
                        max={45}
                        step={1}
                        value={item.year}
                        disabled={!item.enabled}
                        onChange={(e) => item.onYear(parseInt(e.target.value, 10))}
                        className="sci-slider"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <EditorialFigure
                kicker={`INTERACTIVE CLIMATE & POLICY SHOCK TIMELINE · ${site.code}`}
                title="50-Year Stacked Shock Receptor Concentration & Cumulative NPV Liability"
                subtitle={`Net 50-yr NPV liability shock: ${
                  shockSim.finalDeltaLiabilityK >= 0 ? '+' : ''
                }${shockSim.finalDeltaLiabilityK.toFixed(1)}k ${jurisdiction.currency} · First breach shifts from ${
                  shockSim.firstBreachBaselineYr !== null ? `Yr ${shockSim.firstBreachBaselineYr}` : '>50 yr'
                } to ${
                  shockSim.firstBreachShockedYr !== null ? `Yr ${shockSim.firstBreachShockedYr}` : '>50 yr'
                }.`}
                sourceNote={`Discount rate r = 3.5%/yr · Baseline solid Prussian Blue vs. Shocked Imperial Claret`}
                methodNote="Scrub shock years above to test adaptive stewardship timing"
                exportFilename={`fig_shock_timeline_${site.code.toLowerCase()}`}
                receipt={receipt}
              >
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Panel A: Receptor Concentration vs Dynamic Criterion */}
                  <div>
                    <h4 className="font-editorial font-bold text-[12px] text-[#0f172a] mb-2">
                      A. Receptor Concentration vs. Statutory Criterion ({site.gwUnit})
                    </h4>
                    <svg viewBox="0 0 430 220" className="w-full h-auto">
                      {(() => {
                        const pad = { l: 48, r: 16, t: 18, b: 30 };
                        const pw = 430 - pad.l - pad.r;
                        const ph = 220 - pad.t - pad.b;
                        const maxY =
                          Math.max(
                            ...shockSim.points.map((p) =>
                              Math.max(p.baselineConc, p.shockedConc, p.criterionAtYear)
                            ),
                            0.01
                          ) * 1.15;
                        const fx = (yr: number) => pad.l + (yr / 50) * pw;
                        const fy = (v: number) => pad.t + ((maxY - v) / maxY) * ph;

                        const baseD = shockSim.points
                          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${fx(p.year).toFixed(1)} ${fy(p.baselineConc).toFixed(1)}`)
                          .join(' ');
                        const shockD = shockSim.points
                          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${fx(p.year).toFixed(1)} ${fy(p.shockedConc).toFixed(1)}`)
                          .join(' ');
                        const critD = shockSim.points
                          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${fx(p.year).toFixed(1)} ${fy(p.criterionAtYear).toFixed(1)}`)
                          .join(' ');

                        return (
                          <>
                            <line x1={pad.l} y1={pad.t + ph} x2={430 - pad.r} y2={pad.t + ph} stroke={PUB_COLORS.spine} />
                            <line x1={pad.l} y1={pad.t} x2={pad.l} y2={pad.t + ph} stroke={PUB_COLORS.spine} />
                            <path d={critD} fill="none" stroke={PUB_COLORS.gold} strokeWidth={1.5} strokeDasharray="4 3" />
                            <path d={baseD} fill="none" stroke={PUB_COLORS.prussian} strokeWidth={2.0} />
                            <path d={shockD} fill="none" stroke={PUB_COLORS.claret} strokeWidth={2.2} />
                            <text x={pad.l - 6} y={pad.t + 6} textAnchor="end" fill={PUB_COLORS.footer} className="font-mono text-[9px]">
                              {maxY.toFixed(2)}
                            </text>
                            <text x={pad.l - 6} y={pad.t + ph} textAnchor="end" fill={PUB_COLORS.footer} className="font-mono text-[9px]">
                              0
                            </text>
                            <text x={pad.l + pw / 2} y={214} textAnchor="middle" fill={PUB_COLORS.subtitle} className="text-[9.5px]">
                              Stewardship Horizon (Years 0–50)
                            </text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>

                  {/* Panel B: Cumulative NPV Remediation & Penalty Liability */}
                  <div>
                    <h4 className="font-editorial font-bold text-[12px] text-[#0f172a] mb-2">
                      B. Cumulative NPV Liability ({jurisdiction.currency}k)
                    </h4>
                    <svg viewBox="0 0 430 220" className="w-full h-auto">
                      {(() => {
                        const pad = { l: 48, r: 16, t: 18, b: 30 };
                        const pw = 430 - pad.l - pad.r;
                        const ph = 220 - pad.t - pad.b;
                        const maxY =
                          Math.max(
                            ...shockSim.points.map((p) =>
                              Math.max(p.cumLiabilityBaselineK, p.cumLiabilityShockedK)
                            ),
                            10
                          ) * 1.12;
                        const fx = (yr: number) => pad.l + (yr / 50) * pw;
                        const fy = (v: number) => pad.t + ((maxY - v) / maxY) * ph;

                        const baseD = shockSim.points
                          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${fx(p.year).toFixed(1)} ${fy(p.cumLiabilityBaselineK).toFixed(1)}`)
                          .join(' ');
                        const shockD = shockSim.points
                          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${fx(p.year).toFixed(1)} ${fy(p.cumLiabilityShockedK).toFixed(1)}`)
                          .join(' ');

                        return (
                          <>
                            <line x1={pad.l} y1={pad.t + ph} x2={430 - pad.r} y2={pad.t + ph} stroke={PUB_COLORS.spine} />
                            <line x1={pad.l} y1={pad.t} x2={pad.l} y2={pad.t + ph} stroke={PUB_COLORS.spine} />
                            <path d={baseD} fill="none" stroke={PUB_COLORS.prussian} strokeWidth={2.0} />
                            <path d={shockD} fill="none" stroke={PUB_COLORS.claret} strokeWidth={2.2} />
                            <text x={pad.l - 6} y={pad.t + 6} textAnchor="end" fill={PUB_COLORS.footer} className="font-mono text-[9px]">
                              {maxY.toFixed(0)}k
                            </text>
                            <text x={pad.l - 6} y={pad.t + ph} textAnchor="end" fill={PUB_COLORS.footer} className="font-mono text-[9px]">
                              0
                            </text>
                            <text x={pad.l + pw / 2} y={214} textAnchor="middle" fill={PUB_COLORS.subtitle} className="text-[9.5px]">
                              Stewardship Horizon (Years 0–50)
                            </text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                </div>
              </EditorialFigure>
            </>
          )}
        </div>

        {/* Quiet Footer */}
        <div className="px-6 py-3 border-t border-[#cfc8bc] dark:border-[#262626] bg-[#efebe3] dark:bg-[#121212] flex items-center justify-between text-xs text-[#645f57] dark:text-[#9c968d]">
          <span className="inline-flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-[#9a7332]" />
            All stress tests evaluate deterministic Telluris CLM solvers live
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] rounded"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  BENCHMARK_SITES,
  BenchmarkSite,
  BenchmarkSiteId,
  JURISDICTIONS,
  JurisdictionId,
  RegulatoryRuleGraph,
} from '../data/benchmarks';
import { solveCvarReuse } from '../models/cvarReuse';
import { runEconometricsModel } from '../models/econometrics';
import { runDigitalTwin } from '../models/digitalTwin';
import { PUB_COLORS } from './EditorialFigure';
import { ArrowLeftRight, Columns2, ExternalLink, X } from 'lucide-react';

interface SplitCompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSiteId: BenchmarkSiteId;
  initialRuleGraphId: JurisdictionId;
  onLoadIntoWorkbench: (siteId: BenchmarkSiteId, ruleGraphId: JurisdictionId) => void;
}

const ALL_SITES = Object.values(BENCHMARK_SITES);
const ALL_RULES = Object.values(JURISDICTIONS);

export const SplitCompareModal: React.FC<SplitCompareModalProps> = ({
  isOpen,
  onClose,
  initialSiteId,
  initialRuleGraphId,
  onLoadIntoWorkbench,
}) => {
  const [siteAId, setSiteAId] = useState<BenchmarkSiteId>(initialSiteId);
  const [ruleAId, setRuleAId] = useState<JurisdictionId>(initialRuleGraphId);
  const [gammaA, setGammaA] = useState(1.2);

  const [siteBId, setSiteBId] = useState<BenchmarkSiteId>(() => {
    const other = ALL_SITES.find((s) => s.id !== initialSiteId);
    return other ? other.id : initialSiteId;
  });
  const [ruleBId, setRuleBId] = useState<JurisdictionId>(() => {
    const other = ALL_RULES.find((r) => r.id !== initialRuleGraphId);
    return other ? other.id : initialRuleGraphId;
  });
  const [gammaB, setGammaB] = useState(2.2);

  const [hoveredYear, setHoveredYear] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSiteAId(initialSiteId);
    setRuleAId(initialRuleGraphId);
  }, [isOpen, initialSiteId, initialRuleGraphId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const siteA: BenchmarkSite = useMemo(
    () => BENCHMARK_SITES[siteAId] ?? ALL_SITES[0],
    [siteAId]
  );
  const ruleA: RegulatoryRuleGraph = useMemo(
    () => JURISDICTIONS[ruleAId] ?? ALL_RULES[0],
    [ruleAId]
  );
  const siteB: BenchmarkSite = useMemo(
    () => BENCHMARK_SITES[siteBId] ?? ALL_SITES[1] ?? ALL_SITES[0],
    [siteBId]
  );
  const ruleB: RegulatoryRuleGraph = useMemo(
    () => JURISDICTIONS[ruleBId] ?? ALL_RULES[1] ?? ALL_RULES[0],
    [ruleBId]
  );

  const evalSide = (site: BenchmarkSite, rule: RegulatoryRuleGraph, gamma: number) => {
    const cvar = solveCvarReuse(site, rule, {
      volumeScale: 1.0,
      riskAversionGamma: gamma,
      alpha: 0.95,
      lorMultiplier: 1.0,
      reuseBlendCap: 5.0,
      encapBlendCap: 15.0,
      allowL3Reuse: false,
      enforceBlendingCaps: true,
      wassersteinRadius: 0.08,
    });
    const econ = runEconometricsModel(site, rule, {
      censoringFraction: 0.42,
      selectionBiasRho: 0.45,
      instrumentStrengthF: 24,
      showGroundTruth: true,
    });
    const twin = runDigitalTwin(site, rule, {
      rainfallDeltaPct: 0.1,
      pumpingRateM3Day: 85,
      remediationCutoffYr: 15,
      controlDecayHazard: 0.02,
      mclRatchetRatePctYr: 0.015,
    });
    const tobitAtt = econ.summaries.find((s) => s.id === 'tobit_cf')?.postAtt ?? 0;
    const totalVol = Math.max(1, cvar.totalVolumeM3);
    const diversionPct = ((cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3) / totalVol) * 100;
    return { cvar, econ, twin, tobitAtt, diversionPct };
  };

  const sideA = useMemo(() => evalSide(siteA, ruleA, gammaA), [siteA, ruleA, gammaA]);
  const sideB = useMemo(() => evalSide(siteB, ruleB, gammaB), [siteB, ruleB, gammaB]);

  if (!isOpen) return null;

  const deltaCost = sideB.cvar.currentNode.directCostAud - sideA.cvar.currentNode.directCostAud;
  const deltaCvar = sideB.cvar.currentNode.cvarAud - sideA.cvar.currentNode.cvarAud;
  const deltaDiversion = sideB.diversionPct - sideA.diversionPct;
  const deltaAtt = sideB.tobitAtt - sideA.tobitAtt;
  const deltaBreakthrough =
    (sideB.twin.probExceedWithin50Yr - sideA.twin.probExceedWithin50Yr) * 100;

  const handleSwap = () => {
    setSiteAId(siteBId);
    setSiteBId(siteAId);
    setRuleAId(ruleBId);
    setRuleBId(ruleAId);
    setGammaA(gammaB);
    setGammaB(gammaA);
  };

  const allNodes = [...sideA.cvar.frontier, ...sideB.cvar.frontier];
  const minCost = Math.min(...allNodes.map((n) => n.directCostAud)) * 0.94;
  const maxCost = Math.max(...allNodes.map((n) => n.directCostAud)) * 1.04;
  const minCvar = Math.min(...allNodes.map((n) => n.cvarAud)) * 0.9;
  const maxCvar = Math.max(...allNodes.map((n) => n.cvarAud)) * 1.08;

  const maxRatio = Math.max(
    1.6,
    ...sideA.twin.series.map((p) => p.scenarioP50 / Math.max(1e-6, p.effectiveCriterion)),
    ...sideB.twin.series.map((p) => p.scenarioP50 / Math.max(1e-6, p.effectiveCriterion))
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="split-compare-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-6xl bg-[#faf8f4] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded-md shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#f4f1ea] dark:bg-[#1a1a1a] border-b border-[#cfc8bc] dark:border-[#2c2c2c] flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-mono text-[#1d4e89] dark:text-[#93c5fd]">
              <Columns2 className="w-3.5 h-3.5" />
              <span>LIVE SPLIT-SCREEN CROSS-SITE &amp; JURISDICTION COMPARISON</span>
            </div>
            <h2
              id="split-compare-title"
              className="text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5"
            >
              Side-by-Side Scenario A vs. Scenario B Benchmark Studio
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSwap}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#1d4e89]"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Swap A ↔ B
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded text-[#524d46] dark:text-[#a8a298] hover:bg-[#e5dfd4] dark:hover:bg-[#2a2a2a]"
              aria-label="Close split comparison"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Live Delta Badges Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {[
              {
                label: 'Δ Direct Cost (B−A)',
                val: `${deltaCost >= 0 ? '+' : ''}${(deltaCost / 1000).toFixed(1)}k`,
                favorable: deltaCost <= 0,
              },
              {
                label: 'Δ Tail CVaR₉₅ (B−A)',
                val: `${deltaCvar >= 0 ? '+' : ''}${(deltaCvar / 1000).toFixed(1)}k`,
                favorable: deltaCvar <= 0,
              },
              {
                label: 'Δ Soil Diversion',
                val: `${deltaDiversion >= 0 ? '+' : ''}${deltaDiversion.toFixed(1)} pp`,
                favorable: deltaDiversion >= 0,
              },
              {
                label: 'Δ Tobit-CF ATT',
                val: `${deltaAtt >= 0 ? '+' : ''}${deltaAtt.toFixed(3)}`,
                favorable: deltaAtt <= 0,
              },
              {
                label: 'Δ 50-Yr Breach Prob.',
                val: `${deltaBreakthrough >= 0 ? '+' : ''}${deltaBreakthrough.toFixed(1)} pp`,
                favorable: deltaBreakthrough <= 0,
              },
            ].map((d) => (
              <div
                key={d.label}
                className="px-3 py-2 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#191919]"
              >
                <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">{d.label}</div>
                <div
                  className={`text-sm font-mono font-bold tabular-nums mt-0.5 ${
                    d.favorable
                      ? 'text-[#0f766e] dark:text-[#34d399]'
                      : 'text-[#9f1d35] dark:text-[#f87171]'
                  }`}
                >
                  {d.val}
                </div>
              </div>
            ))}
          </div>

          {/* Two-Column Scenario Selectors & Metric Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Side A */}
            <div className="p-4 rounded border-2 border-[#1d4e89]/40 bg-white dark:bg-[#18181b] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#1d4e89] dark:text-[#93c5fd]">
                  Scenario A (Baseline Reference)
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onLoadIntoWorkbench(siteA.id, ruleA.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#1d4e89]/40 text-[#1d4e89] dark:text-[#93c5fd] hover:bg-[#eff6ff] dark:hover:bg-[#142234]"
                >
                  <ExternalLink className="w-3 h-3" />
                  Load A
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={siteAId}
                  onChange={(e) => setSiteAId(e.target.value as BenchmarkSiteId)}
                  className="px-2.5 py-1.5 text-xs rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] text-[#18181b] dark:text-[#f3f1ec]"
                >
                  {ALL_SITES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.name} ({s.analyte})
                    </option>
                  ))}
                </select>
                <select
                  value={ruleAId}
                  onChange={(e) => setRuleAId(e.target.value as JurisdictionId)}
                  className="px-2.5 py-1.5 text-xs rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] text-[#18181b] dark:text-[#f3f1ec]"
                >
                  {ALL_RULES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.shortName} · {r.frameworkCode}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#524d46] dark:text-[#a8a298]">Risk Aversion γ_A</span>
                <input
                  type="range"
                  min={0}
                  max={4.5}
                  step={0.1}
                  value={gammaA}
                  onChange={(e) => setGammaA(Number(e.target.value))}
                  className="sci-slider flex-1"
                />
                <span className="font-mono font-semibold tabular-nums w-10 text-right">
                  {gammaA.toFixed(1)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#e5dfd4] dark:border-[#2a2a2a] text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[10px] font-sans text-[#645f57]">Direct Cost</div>
                  <div className="font-bold text-[#18181b] dark:text-white">
                    {(sideA.cvar.currentNode.directCostAud / 1000).toFixed(1)}k {ruleA.currency}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-[#645f57]">Tail CVaR₉₅</div>
                  <div className="font-bold text-[#1d4e89] dark:text-[#93c5fd]">
                    {(sideA.cvar.currentNode.cvarAud / 1000).toFixed(1)}k
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-[#645f57]">Diversion</div>
                  <div className="font-bold text-[#0f766e] dark:text-[#34d399]">
                    {sideA.diversionPct.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-[#645f57]">50-Yr Breach</div>
                  <div className="font-bold text-[#18181b] dark:text-white">
                    {(sideA.twin.probExceedWithin50Yr * 100).toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>

            {/* Side B */}
            <div className="p-4 rounded border-2 border-[#9f1d35]/40 bg-white dark:bg-[#18181b] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#9f1d35] dark:text-[#f87171]">
                  Scenario B (Counterfactual / Peer)
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onLoadIntoWorkbench(siteB.id, ruleB.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#9f1d35]/40 text-[#9f1d35] dark:text-[#f87171] hover:bg-[#fef2f2] dark:hover:bg-[#2a1216]"
                >
                  <ExternalLink className="w-3 h-3" />
                  Load B
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={siteBId}
                  onChange={(e) => setSiteBId(e.target.value as BenchmarkSiteId)}
                  className="px-2.5 py-1.5 text-xs rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] text-[#18181b] dark:text-[#f3f1ec]"
                >
                  {ALL_SITES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.name} ({s.analyte})
                    </option>
                  ))}
                </select>
                <select
                  value={ruleBId}
                  onChange={(e) => setRuleBId(e.target.value as JurisdictionId)}
                  className="px-2.5 py-1.5 text-xs rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] text-[#18181b] dark:text-[#f3f1ec]"
                >
                  {ALL_RULES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.shortName} · {r.frameworkCode}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#524d46] dark:text-[#a8a298]">Risk Aversion γ_B</span>
                <input
                  type="range"
                  min={0}
                  max={4.5}
                  step={0.1}
                  value={gammaB}
                  onChange={(e) => setGammaB(Number(e.target.value))}
                  className="sci-slider flex-1"
                />
                <span className="font-mono font-semibold tabular-nums w-10 text-right">
                  {gammaB.toFixed(1)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#e5dfd4] dark:border-[#2a2a2a] text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[10px] font-sans text-[#645f57]">Direct Cost</div>
                  <div className="font-bold text-[#18181b] dark:text-white">
                    {(sideB.cvar.currentNode.directCostAud / 1000).toFixed(1)}k {ruleB.currency}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-[#645f57]">Tail CVaR₉₅</div>
                  <div className="font-bold text-[#9f1d35] dark:text-[#f87171]">
                    {(sideB.cvar.currentNode.cvarAud / 1000).toFixed(1)}k
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-[#645f57]">Diversion</div>
                  <div className="font-bold text-[#0f766e] dark:text-[#34d399]">
                    {sideB.diversionPct.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-[#645f57]">50-Yr Breach</div>
                  <div className="font-bold text-[#18181b] dark:text-white">
                    {(sideB.twin.probExceedWithin50Yr * 100).toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Synchronized Visual Comparison Plates */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Overlaid Pareto Frontiers */}
            <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  Overlaid Cost–CVaR₉₅ Pareto Frontier
                </span>
                <span className="font-mono text-[10px] text-[#645f57]">
                  Blue: A ({siteA.code}) · Claret: B ({siteB.code})
                </span>
              </div>
              <svg viewBox="0 0 460 220" className="w-full h-auto block">
                <rect x={54} y={16} width={386} height={162} fill="none" stroke="#e2ddd3" strokeWidth={0.8} />
                {[0, 0.5, 1].map((f) => {
                  const y = 178 - f * 162;
                  const val = minCvar + f * (maxCvar - minCvar);
                  return (
                    <g key={`cy-${f}`}>
                      <line x1={54} x2={440} y1={y} y2={y} stroke="#eee9df" strokeWidth={0.7} />
                      <text x={48} y={y + 3} textAnchor="end" fontSize={8.5} fontFamily="IBM Plex Mono" fill="#645f57">
                        {(val / 1000).toFixed(0)}k
                      </text>
                    </g>
                  );
                })}
                {[0, 0.5, 1].map((f) => {
                  const x = 54 + f * 386;
                  const val = minCost + f * (maxCost - minCost);
                  return (
                    <text key={`cx-${f}`} x={x} y={196} textAnchor="middle" fontSize={8.5} fontFamily="IBM Plex Mono" fill="#645f57">
                      {(val / 1000).toFixed(0)}k
                    </text>
                  );
                })}
                <text x={247} y={212} textAnchor="middle" fontSize={9} fill="#524d46">
                  Direct Soil Management Cost (k)
                </text>

                {/* Frontier A */}
                <polyline
                  fill="none"
                  stroke={PUB_COLORS.prussian}
                  strokeWidth={2.2}
                  points={sideA.cvar.frontier
                    .map((n) => {
                      const x = 54 + ((n.directCostAud - minCost) / Math.max(1, maxCost - minCost)) * 386;
                      const y = 178 - ((n.cvarAud - minCvar) / Math.max(1, maxCvar - minCvar)) * 162;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
                {/* Frontier B */}
                <polyline
                  fill="none"
                  stroke={PUB_COLORS.claret}
                  strokeWidth={2.2}
                  strokeDasharray="6 3"
                  points={sideB.cvar.frontier
                    .map((n) => {
                      const x = 54 + ((n.directCostAud - minCost) / Math.max(1, maxCost - minCost)) * 386;
                      const y = 178 - ((n.cvarAud - minCvar) / Math.max(1, maxCvar - minCvar)) * 162;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
                {/* Active points A and B */}
                {(() => {
                  const ax =
                    54 +
                    ((sideA.cvar.currentNode.directCostAud - minCost) /
                      Math.max(1, maxCost - minCost)) *
                      386;
                  const ay =
                    178 -
                    ((sideA.cvar.currentNode.cvarAud - minCvar) / Math.max(1, maxCvar - minCvar)) *
                      162;
                  const bx =
                    54 +
                    ((sideB.cvar.currentNode.directCostAud - minCost) /
                      Math.max(1, maxCost - minCost)) *
                      386;
                  const by =
                    178 -
                    ((sideB.cvar.currentNode.cvarAud - minCvar) / Math.max(1, maxCvar - minCvar)) *
                      162;
                  return (
                    <>
                      <circle cx={ax} cy={ay} r={5.5} fill={PUB_COLORS.prussian} stroke="#fff" strokeWidth={1.6} />
                      <circle cx={bx} cy={by} r={5.5} fill={PUB_COLORS.claret} stroke="#fff" strokeWidth={1.6} />
                    </>
                  );
                })()}
              </svg>
            </div>

            {/* Overlaid Normalized 50-Yr Breakthrough Ratio (P50 / C_crit) */}
            <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  50-Year Normalized Breakthrough (P50 / C_crit)
                </span>
                <span className="font-mono text-[10px] text-[#645f57]">
                  {hoveredYear !== null && sideA.twin.series[hoveredYear] && sideB.twin.series[hoveredYear]
                    ? `Yr ${hoveredYear}: A=${(
                        sideA.twin.series[hoveredYear].scenarioP50 /
                        Math.max(1e-6, sideA.twin.series[hoveredYear].effectiveCriterion)
                      ).toFixed(2)}× · B=${(
                        sideB.twin.series[hoveredYear].scenarioP50 /
                        Math.max(1e-6, sideB.twin.series[hoveredYear].effectiveCriterion)
                      ).toFixed(2)}×`
                    : 'Hover to probe year'}
                </span>
              </div>
              <svg
                viewBox="0 0 460 220"
                className="w-full h-auto block cursor-crosshair"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = ((e.clientX - rect.left) / rect.width) * 460;
                  const yr = Math.max(0, Math.min(50, Math.round(((nx - 54) / 386) * 50)));
                  setHoveredYear(yr);
                }}
                onMouseLeave={() => setHoveredYear(null)}
              >
                <rect x={54} y={16} width={386} height={162} fill="none" stroke="#e2ddd3" strokeWidth={0.8} />
                {(() => {
                  const y1 = 178 - (1 / maxRatio) * 162;
                  return (
                    <g>
                      <line x1={54} x2={440} y1={y1} y2={y1} stroke={PUB_COLORS.gold} strokeDasharray="4 3" strokeWidth={1.3} />
                      <text x={436} y={y1 - 4} textAnchor="end" fontSize={8.5} fontFamily="IBM Plex Mono" fill={PUB_COLORS.gold}>
                        1.0× C_crit
                      </text>
                    </g>
                  );
                })()}
                {[0, 10, 20, 30, 40, 50].map((yr) => {
                  const x = 54 + (yr / 50) * 386;
                  return (
                    <text key={yr} x={x} y={196} textAnchor="middle" fontSize={8.5} fontFamily="IBM Plex Mono" fill="#645f57">
                      Yr {yr}
                    </text>
                  );
                })}
                <polyline
                  fill="none"
                  stroke={PUB_COLORS.prussian}
                  strokeWidth={2.2}
                  points={sideA.twin.series
                    .map((p) => {
                      const x = 54 + (p.year / 50) * 386;
                      const ratio = p.scenarioP50 / Math.max(1e-6, p.effectiveCriterion);
                      const y = 178 - Math.min(1, ratio / maxRatio) * 162;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
                <polyline
                  fill="none"
                  stroke={PUB_COLORS.claret}
                  strokeWidth={2.2}
                  strokeDasharray="6 3"
                  points={sideB.twin.series
                    .map((p) => {
                      const x = 54 + (p.year / 50) * 386;
                      const ratio = p.scenarioP50 / Math.max(1e-6, p.effectiveCriterion);
                      const y = 178 - Math.min(1, ratio / maxRatio) * 162;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
                {hoveredYear !== null && (
                  <line
                    x1={54 + (hoveredYear / 50) * 386}
                    x2={54 + (hoveredYear / 50) * 386}
                    y1={16}
                    y2={178}
                    stroke="#0f172a"
                    strokeDasharray="3 3"
                    strokeWidth={1}
                  />
                )}
                <text x={247} y={212} textAnchor="middle" fontSize={9} fill="#524d46">
                  Post-Closure Stewardship Horizon (Years)
                </text>
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

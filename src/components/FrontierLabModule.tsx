import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  BENCHMARK_SITES,
  BenchmarkSite,
  BenchmarkSiteId,
  JURISDICTIONS,
} from '../data/benchmarks';
import { RegulatoryRuleGraph } from '../data/benchmarks';
import {
  computeConformalComplianceBounds,
  InverseDesignResult,
} from '../models/novelDecisionEngine';
import { runCovariateShiftFederatedConformal } from '../models/sobolAndDecayChain';
import { useInverseSolver, usePortfolioSolver } from '../hooks/useSolverWorker';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { MathEquation } from './MathEquation';
import { ActiveModuleId } from '../utils/reproducibility';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Globe2,
  Lock,
  ShieldCheck,
  Sliders,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';

interface FrontierLabModuleProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  personaMode: 'research' | 'executive';
  onSelectSiteAndModule: (siteId: BenchmarkSiteId, module: ActiveModuleId) => void;
  onApplyInverseDesign?: (design: InverseDesignResult) => void;
}

type FrontierTab = 'conformal' | 'portfolio' | 'inverse';

export const FrontierLabModule: React.FC<FrontierLabModuleProps> = React.memo(({
  site,
  jurisdiction,
  receipt,
  personaMode,
  onSelectSiteAndModule,
  onApplyInverseDesign,
}) => {
  const [activeTab, setActiveTab] = useState<FrontierTab>('conformal');
  const selectTab = (next: FrontierTab) => setActiveTab(next);
  const displayedTab = activeTab;

  // Conformal Certification controls
  const [targetCoveragePct, setTargetCoveragePct] = useState<number>(95);
  const [heavyTailDf, setHeavyTailDf] = useState<number>(4.0);
  const [censoringPct, setCensoringPct] = useState<number>(45);
  const [dpEpsilon, setDpEpsilon] = useState<number>(2.0);
  const [kernelTau, setKernelTau] = useState<number>(0.85);
  const [hoveredCurveIdx, setHoveredCurveIdx] = useState<number | null>(null);

  const dTargetCoveragePct = useDeferredValue(targetCoveragePct);
  const dHeavyTailDf = useDeferredValue(heavyTailDf);
  const dCensoringPct = useDeferredValue(censoringPct);
  const dDpEpsilon = useDeferredValue(dpEpsilon);
  const dKernelTau = useDeferredValue(kernelTau);

  // Global Portfolio controls
  const [globalBudgetM, setGlobalBudgetM] = useState<number>(0.85);
  const [carbonPrice, setCarbonPrice] = useState<number>(85);
  const [equityWeight, setEquityWeight] = useState<number>(0.65);

  const dGlobalBudgetM = useDeferredValue(globalBudgetM);
  const dCarbonPrice = useDeferredValue(carbonPrice);
  const dEquityWeight = useDeferredValue(equityWeight);

  // Inverse-Design controls
  const [targetExceedancePct, setTargetExceedancePct] = useState<number>(15);
  const [maxLiabilityK, setMaxLiabilityK] = useState<number>(120);
  const [maxCarbonTonnes, setMaxCarbonTonnes] = useState<number>(28);
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);

  const dTargetExceedancePct = useDeferredValue(targetExceedancePct);
  const dMaxLiabilityK = useDeferredValue(maxLiabilityK);
  const dMaxCarbonTonnes = useDeferredValue(maxCarbonTonnes);

  const conformal = useMemo(() => {
    if (activeTab !== 'conformal') return null;
    return computeConformalComplianceBounds({
      site,
      jurisdiction,
      alpha: 1 - dTargetCoveragePct / 100,
      censoringFraction: dCensoringPct / 100,
      heavyTailDf: dHeavyTailDf,
    });
  }, [activeTab, site, jurisdiction, dTargetCoveragePct, dCensoringPct, dHeavyTailDf]);

  const federatedCovariateShift = useMemo(() => {
    if (activeTab !== 'conformal') return null;
    const validSiteId = (site.id in BENCHMARK_SITES ? site.id : 'site_afff_pfas') as BenchmarkSiteId;
    return runCovariateShiftFederatedConformal({
      targetSiteId: validSiteId,
      alpha: 1 - dTargetCoveragePct / 100,
      privacyEpsilonDp: dDpEpsilon,
      bandwidthTau: dKernelTau,
    });
  }, [activeTab, site.id, dTargetCoveragePct, dDpEpsilon, dKernelTau]);

  const { result: portfolio, computing: portfolioComputing } = usePortfolioSolver(
    dGlobalBudgetM,
    dCarbonPrice,
    dEquityWeight,
    activeTab === 'portfolio'
  );

  const { result: inverse, computing: inverseComputing } = useInverseSolver(
    site,
    jurisdiction,
    dTargetExceedancePct,
    dMaxLiabilityK,
    dMaxCarbonTonnes,
    activeTab === 'inverse'
  );

  const handleApplyDesign = () => {
    if (!inverse) return;
    if (onApplyInverseDesign) {
      onApplyInverseDesign(inverse);
    }
    setAppliedBanner(
      `Applied γ*=${inverse.solvedGamma.toFixed(2)}, ε*=${inverse.solvedWassersteinRadius.toFixed(2)}, T_cut*=${inverse.solvedCutoffYear} yr to ${site.code}.`
    );
    window.setTimeout(() => setAppliedBanner(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-5">
        <div className="flex flex-col gap-3.5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9a7332] dark:text-[#e5cca3]">
              <Sparkles className="w-3.5 h-3.5" />
              Frontier Decision Science Lab · {site.code} ({jurisdiction.shortName})
            </div>
            <h1 className="w-full text-xl sm:text-2xl font-serif font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              Distribution-Free Conformal Certification, Global Portfolio &amp; Inverse Design
            </h1>
            <p className="text-sm text-[#524d46] dark:text-[#a8a298] max-w-4xl">
              {personaMode === 'executive'
                ? 'Certify statutory compliance without distributional assumptions, allocate global remediation capital with carbon shadow pricing, and invert regulatory caps into minimum-cost engineering specs.'
                : 'Finite-sample split-conformal exceedance bounds under left-censoring and Student-t shocks, equity-weighted multi-site knapsack allocation, and coupled inverse-design feasibility.'}
            </p>
          </div>

          {/* Sub-view Switcher */}
          <div className="inline-flex flex-wrap rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] p-1 gap-1 self-start">
            {(
              [
                { id: 'conformal', label: 'Conformal Cert', icon: ShieldCheck },
                { id: 'portfolio', label: 'Global Portfolio', icon: Globe2 },
                { id: 'inverse', label: 'Inverse Design', icon: Compass },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = displayedTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => selectTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded ${
                    active
                      ? 'bg-[#b91c1c] text-white shadow-sm'
                      : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc]/70 dark:hover:bg-[#242424]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* SUB-VIEW 1: SPLIT-CONFORMAL CERTIFICATION */}
      {activeTab === 'conformal' && conformal && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-4 space-y-4">
            <div className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-4 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#524d46] dark:text-[#a8a298]">
                <Sliders className="w-3.5 h-3.5 text-[#b91c1c]" />
                Conformal Calibration Controls
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#18181b] dark:text-[#f3f1ec] font-medium">
                    Target Coverage (1 − α)
                  </span>
                  <span className="font-mono text-[#b91c1c] dark:text-[#f87171]">
                    {targetCoveragePct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={98}
                  step={1}
                  value={targetCoveragePct}
                  onChange={(e) => setTargetCoveragePct(Number(e.target.value))}
                  className="w-full accent-[#b91c1c]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#18181b] dark:text-[#f3f1ec] font-medium">
                    Plume Shock Tail Index (Student-t ν)
                  </span>
                  <span className="font-mono text-[#b91c1c] dark:text-[#f87171]">
                    ν = {heavyTailDf.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={2.5}
                  max={25}
                  step={0.5}
                  value={heavyTailDf}
                  onChange={(e) => setHeavyTailDf(Number(e.target.value))}
                  className="w-full accent-[#b91c1c]"
                />
                <p className="text-[11px] text-[#6b645c] dark:text-[#8c857b] mt-0.5">
                  Lower ν injects heavy-tailed preferential-flow breakthroughs where Gaussian/lognormal bounds fail.
                </p>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#18181b] dark:text-[#f3f1ec] font-medium">
                    Left-Censoring Fraction (&lt; LOR)
                  </span>
                  <span className="font-mono text-[#b91c1c] dark:text-[#f87171]">
                    {censoringPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={75}
                  step={5}
                  value={censoringPct}
                  onChange={(e) => setCensoringPct(Number(e.target.value))}
                  className="w-full accent-[#b91c1c]"
                />
              </div>

              <div className="pt-2 border-t border-[#e0d9ce] dark:border-[#262626]">
                <MathEquation
                  displayMode
                  equationNumber="F1"
                  latex="\hat{q}_{1-\alpha}^{\text{conf}} = \mathrm{Quantile}_{\lceil (n_{\text{cal}}+1)(1-\alpha)\rceil / n_{\text{cal}}}\!\left(\{\max(y_i, \mathrm{LOR}_i) - \hat{\mu}_{\text{Tobit}}\}_{i=1}^{n_{\text{cal}}}\right)"
                />
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-3.5">
                <div className="text-[11px] uppercase tracking-wider text-[#6b645c] dark:text-[#8c857b]">
                  Conformal Coverage
                </div>
                <div className="text-xl font-mono font-bold text-[#0f766e] dark:text-[#34d399] mt-1">
                  {(conformal.conformalEmpiricalCoverage * 100).toFixed(1)}%
                </div>
                <div className="text-[11px] text-[#524d46] dark:text-[#9c968d]">
                  Target: {targetCoveragePct}%
                </div>
              </div>
              <div className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-3.5">
                <div className="text-[11px] uppercase tracking-wider text-[#6b645c] dark:text-[#8c857b]">
                  ½-LOR Coverage
                </div>
                <div className="text-xl font-mono font-bold text-[#9f1d35] dark:text-[#f87171] mt-1">
                  {(conformal.halfLorEmpiricalCoverage * 100).toFixed(1)}%
                </div>
                <div className="text-[11px] text-[#524d46] dark:text-[#9c968d]">
                  Parametric: {(conformal.parametricEmpiricalCoverage * 100).toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-3.5 text-xs text-[#18181b] dark:text-[#e7e5e4]">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold">Certification Verdict</span>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold ${
                    conformal.certificationStatus === 'CERTIFIED_COMPLIANT'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : conformal.certificationStatus === 'MARGINAL_EXCEEDANCE'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                  }`}
                >
                  {conformal.certificationStatus}
                </span>
              </div>
              <p className="text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                {conformal.summaryNote}
              </p>
            </div>
          </div>

          <div className="xl:col-span-8">
            <EditorialFigure
              kicker={`CONFORMAL COMPLIANCE CERTIFICATION · ${site.code}`}
              title="Finite-Sample Empirical Coverage Under Heavy-Tailed Shocks & Left-Censoring"
              subtitle={`Out-of-sample test coverage (n=${conformal.testSize}) vs nominal target (1 − α) for ${site.analyte} (${conformal.unit}) at ν = ${heavyTailDf.toFixed(1)}.`}
              sourceNote={`Benchmark ${site.code} · ${jurisdiction.frameworkCode}`}
              methodNote={`Split-conformal calibration (n_cal=${conformal.calibrationSize}) vs Tobit MLE & ½-LOR`}
              exportFilename={`telluris_conformal_${site.code.toLowerCase()}.png`}
              receipt={receipt}
            >
              <svg viewBox="0 0 720 340" className="w-full h-auto">
                {/* Gridlines */}
                {[0.6, 0.7, 0.8, 0.9, 1.0].map((v) => {
                  const y = 285 - ((v - 0.55) / 0.45) * 235;
                  return (
                    <g key={v}>
                      <line x1={70} y1={y} x2={680} y2={y} stroke={PUB_COLORS.grid} strokeWidth={1} />
                      <text x={60} y={y + 4} textAnchor="end" fontSize={11} fill={PUB_COLORS.footer}>
                        {(v * 100).toFixed(0)}%
                      </text>
                    </g>
                  );
                })}
                {/* Axes */}
                <line x1={70} y1={285} x2={680} y2={285} stroke={PUB_COLORS.spine} strokeWidth={1.2} />
                <line x1={70} y1={50} x2={70} y2={285} stroke={PUB_COLORS.spine} strokeWidth={1.2} />

                {/* 45-deg nominal target diagonal */}
                {(() => {
                  const pts = conformal.coverageCurve.map((pt, i) => {
                    const x = 95 + (i / (conformal.coverageCurve.length - 1)) * 560;
                    const y = 285 - ((pt.targetCoverage - 0.55) / 0.45) * 235;
                    return `${x},${y}`;
                  });
                  return (
                    <polyline
                      fill="none"
                      stroke={PUB_COLORS.obsidian}
                      strokeDasharray="5 4"
                      strokeWidth={1.5}
                      points={pts.join(' ')}
                    />
                  );
                })()}

                {/* Curves: Conformal (teal), Parametric (prussian), 1/2-LOR (claret) */}
                {(
                  [
                    { key: 'conformalCoverage', color: PUB_COLORS.teal, label: 'Split-Conformal (Guaranteed)' },
                    { key: 'parametricCoverage', color: PUB_COLORS.prussian, label: 'Parametric Tobit MLE' },
                    { key: 'halfLorCoverage', color: PUB_COLORS.claret, label: 'Naïve ½-LOR Substitution' },
                  ] as const
                ).map((series) => {
                  const pts = conformal.coverageCurve.map((pt, i) => {
                    const x = 95 + (i / (conformal.coverageCurve.length - 1)) * 560;
                    const val = Math.max(0.55, Math.min(1.0, pt[series.key]));
                    const y = 285 - ((val - 0.55) / 0.45) * 235;
                    return { x, y, val };
                  });
                  return (
                    <g key={series.key}>
                      <polyline
                        fill="none"
                        stroke={series.color}
                        strokeWidth={2.4}
                        points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
                      />
                      {pts.map((p, idx) => (
                        <circle key={idx} cx={p.x} cy={p.y} r={3.6} fill={series.color} stroke="#fff" strokeWidth={1} />
                      ))}
                    </g>
                  );
                })}

                {/* Interactive Vertical Hover Crosshair Probe */}
                {hoveredCurveIdx !== null && conformal.coverageCurve[hoveredCurveIdx] && (() => {
                  const x = 95 + (hoveredCurveIdx / (conformal.coverageCurve.length - 1)) * 560;
                  return (
                    <line
                      x1={x}
                      y1={46}
                      x2={x}
                      y2={285}
                      stroke={PUB_COLORS.obsidian}
                      strokeWidth={1.1}
                      strokeDasharray="3 2"
                      opacity={0.55}
                    />
                  );
                })()}

                {/* Hover Hit Bands */}
                {conformal.coverageCurve.map((pt, i) => {
                  const x = 95 + (i / (conformal.coverageCurve.length - 1)) * 560;
                  const bandW = 560 / Math.max(1, conformal.coverageCurve.length - 1);
                  return (
                    <rect
                      key={`hit-${pt.alpha}`}
                      x={x - bandW / 2}
                      y={46}
                      width={bandW}
                      height={240}
                      fill="transparent"
                      onMouseEnter={() => setHoveredCurveIdx(i)}
                      onMouseLeave={() => setHoveredCurveIdx(null)}
                    />
                  );
                })}

                {/* X-axis labels */}
                {conformal.coverageCurve.map((pt, i) => {
                  const x = 95 + (i / (conformal.coverageCurve.length - 1)) * 560;
                  return (
                    <text key={pt.alpha} x={x} y={304} textAnchor="middle" fontSize={11} fill={PUB_COLORS.subtitle}>
                      {(pt.targetCoverage * 100).toFixed(0)}%
                    </text>
                  );
                })}
                <text x={375} y={326} textAnchor="middle" fontSize={11.5} fontWeight={600} fill={PUB_COLORS.obsidian}>
                  Nominal Target Coverage (1 − α)
                </text>

                {/* Legend */}
                <g transform="translate(92, 22)">
                  <line x1={0} y1={0} x2={18} y2={0} stroke={PUB_COLORS.teal} strokeWidth={2.5} />
                  <text x={24} y={4} fontSize={11} fill={PUB_COLORS.obsidian}>Split-Conformal</text>
                  <line x1={135} y1={0} x2={153} y2={0} stroke={PUB_COLORS.prussian} strokeWidth={2.5} />
                  <text x={159} y={4} fontSize={11} fill={PUB_COLORS.obsidian}>Tobit MLE</text>
                  <line x1={245} y1={0} x2={263} y2={0} stroke={PUB_COLORS.claret} strokeWidth={2.5} />
                  <text x={269} y={4} fontSize={11} fill={PUB_COLORS.obsidian}>½-LOR Naive</text>
                  <line x1={365} y1={0} x2={383} y2={0} stroke={PUB_COLORS.obsidian} strokeDasharray="5 4" strokeWidth={1.5} />
                  <text x={389} y={4} fontSize={11} fill={PUB_COLORS.subtitle}>Ideal 1−α Diagonal</text>
                </g>
              </svg>

              {hoveredCurveIdx !== null && conformal.coverageCurve[hoveredCurveIdx] && (
                <div className="mt-2 px-3 py-2 rounded border border-[#d6d3cb] bg-[#f9f8f4] flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-[#0f172a]">
                  <span>
                    Target 1−α:{' '}
                    <strong>{(conformal.coverageCurve[hoveredCurveIdx].targetCoverage * 100).toFixed(0)}%</strong>
                  </span>
                  <span style={{ color: PUB_COLORS.teal }}>
                    Split-Conformal:{' '}
                    <strong>{(conformal.coverageCurve[hoveredCurveIdx].conformalCoverage * 100).toFixed(1)}%</strong>
                  </span>
                  <span style={{ color: PUB_COLORS.prussian }}>
                    Tobit MLE:{' '}
                    <strong>{(conformal.coverageCurve[hoveredCurveIdx].parametricCoverage * 100).toFixed(1)}%</strong>
                  </span>
                  <span style={{ color: PUB_COLORS.claret }}>
                    ½-LOR Naive:{' '}
                    <strong>{(conformal.coverageCurve[hoveredCurveIdx].halfLorCoverage * 100).toFixed(1)}%</strong>
                  </span>
                </div>
              )}
            </EditorialFigure>

            {/* Covariate-Shift Weighted Federated Conformal Calibration */}
            {federatedCovariateShift && (
              <section className="rounded-lg border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#171717] p-5 space-y-4">
                <div className="space-y-1.5 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#9a7332] flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      Covariate-Shift Weighted Federated Conformal Calibration (DP-Laplace)
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#0f766e] dark:text-[#34d399]">
                      Target {federatedCovariateShift.targetSiteCode} · N_eff ={' '}
                      {federatedCovariateShift.effectiveSampleSize.toFixed(1)} / {federatedCovariateShift.pooledSketches}
                    </span>
                  </div>
                  <h3 className="w-full text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    Density-Ratio Importance Reweighting Across Heterogeneous Global Aquifers
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="flex items-baseline justify-between mb-1">
                      <label htmlFor="fed-dp-eps" className="text-[#524d46] dark:text-[#a8a298]">
                        Differential Privacy Budget (ε_DP)
                      </label>
                      <span className="font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                        ε = {dpEpsilon.toFixed(2)}
                      </span>
                    </div>
                    <input
                      id="fed-dp-eps"
                      type="range"
                      min={0.5}
                      max={6.0}
                      step={0.25}
                      value={dpEpsilon}
                      onChange={(e) => setDpEpsilon(parseFloat(e.target.value))}
                      className="sci-slider"
                    />
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between mb-1">
                      <label htmlFor="fed-kernel-tau" className="text-[#524d46] dark:text-[#a8a298]">
                        Aquifer Velocity Kernel Bandwidth (τ)
                      </label>
                      <span className="font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                        τ = {kernelTau.toFixed(2)}
                      </span>
                    </div>
                    <input
                      id="fed-kernel-tau"
                      type="range"
                      min={0.3}
                      max={2.0}
                      step={0.05}
                      value={kernelTau}
                      onChange={(e) => setKernelTau(parseFloat(e.target.value))}
                      className="sci-slider"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
                    <div className="text-[#645f57] dark:text-[#9c968d]">Weighted Empirical Cov.</div>
                    <div className="font-mono text-base font-bold text-[#0f766e] dark:text-[#34d399] mt-0.5 tabular-nums">
                      {(federatedCovariateShift.weightedEmpiricalCoverage * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
                    <div className="text-[#645f57] dark:text-[#9c968d]">Unweighted Pooled Cov.</div>
                    <div className="font-mono text-base font-bold text-[#b91c1c] dark:text-[#f87171] mt-0.5 tabular-nums">
                      {(federatedCovariateShift.unweightedEmpiricalCoverage * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
                    <div className="text-[#645f57] dark:text-[#9c968d]">Weighted Conformal q̂</div>
                    <div className="font-mono text-base font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5 tabular-nums">
                      {federatedCovariateShift.weightedConformalQuantile.toFixed(3)}×
                    </div>
                  </div>
                  <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
                    <div className="text-[#645f57] dark:text-[#9c968d]">Unweighted Quantile q̂</div>
                    <div className="font-mono text-base font-bold text-[#524d46] dark:text-[#a8a298] mt-0.5 tabular-nums">
                      {federatedCovariateShift.unweightedConformalQuantile.toFixed(3)}×
                    </div>
                  </div>
                </div>

                {/* Comparison Bars */}
                <div className="bg-white rounded border border-[#d6d3cb] p-3.5 overflow-x-auto">
                  <svg viewBox="0 0 640 102" className="w-full h-auto min-w-[460px] select-none">
                    {[
                      {
                        label: 'Covariate-Shift Weighted (DP)',
                        val: federatedCovariateShift.weightedEmpiricalCoverage,
                        color: PUB_COLORS.teal,
                        y: 16,
                      },
                      {
                        label: 'Unweighted Federated Pool',
                        val: federatedCovariateShift.unweightedEmpiricalCoverage,
                        color: PUB_COLORS.claret,
                        y: 52,
                      },
                    ].map((row) => {
                      const barW = Math.max(4, Math.min(1, row.val) * 380);
                      return (
                        <g key={row.label}>
                          <text x={195} y={row.y + 13} textAnchor="end" fontSize={11} fill={PUB_COLORS.obsidian}>
                            {row.label}
                          </text>
                          <rect x={205} y={row.y} width={380} height={18} rx={2} fill="#f1f5f9" />
                          <rect x={205} y={row.y} width={barW} height={18} rx={2} fill={row.color} />
                          <text
                            x={205 + barW + 8}
                            y={row.y + 13}
                            fontSize={10.5}
                            fontWeight={700}
                            fill={row.color}
                            className="font-mono"
                          >
                            {(row.val * 100).toFixed(1)}%
                          </text>
                        </g>
                      );
                    })}
                    {/* Nominal Target Vertical Line */}
                    {(() => {
                      const tx = 205 + (dTargetCoveragePct / 100) * 380;
                      return (
                        <g>
                          <line x1={tx} y1={8} x2={tx} y2={84} stroke={PUB_COLORS.obsidian} strokeWidth={1.4} strokeDasharray="4 3" />
                          <text x={tx} y={96} textAnchor="middle" fontSize={9.5} fill={PUB_COLORS.obsidian} className="font-mono">
                            Target {dTargetCoveragePct}%
                          </text>
                        </g>
                      );
                    })()}
                  </svg>
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: GLOBAL MULTI-SITE PORTFOLIO OPTIMIZER */}
      {activeTab === 'portfolio' && !portfolio && (
        <div className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-8 text-center text-xs font-mono text-[#645f57] dark:text-[#9c968d]">
          Computing multi-site knapsack portfolio in background worker…
        </div>
      )}
      {activeTab === 'portfolio' && portfolio && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-4 space-y-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#524d46] dark:text-[#a8a298]">
                <span className="inline-flex items-center gap-2">
                  <Sliders className="w-3.5 h-3.5 text-[#b91c1c]" />
                  Global Capital &amp; Carbon Controls
                </span>
                {portfolioComputing && (
                  <span className="font-mono text-[10px] text-[#0f766e]">Worker solving…</span>
                )}
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-[#18181b] dark:text-[#f3f1ec]">
                    Global Remediation Budget
                  </span>
                  <span className="font-mono text-[#b91c1c] dark:text-[#f87171]">
                    ${globalBudgetM.toFixed(2)}M
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={Math.max(1.5, Number((portfolio.totalUnconstrainedNeedM * 1.1).toFixed(2)))}
                  step={0.05}
                  value={globalBudgetM}
                  onChange={(e) => setGlobalBudgetM(Number(e.target.value))}
                  className="w-full accent-[#b91c1c]"
                />
                <div className="text-[11px] text-[#6b645c] dark:text-[#8c857b]">
                  Unconstrained full-reuse need: ${portfolio.totalUnconstrainedNeedM.toFixed(2)}M
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-[#18181b] dark:text-[#f3f1ec]">
                    Carbon Shadow Price (Scope 1–3)
                  </span>
                  <span className="font-mono text-[#b91c1c] dark:text-[#f87171]">
                    ${carbonPrice}/tCO₂e
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={250}
                  step={5}
                  value={carbonPrice}
                  onChange={(e) => setCarbonPrice(Number(e.target.value))}
                  className="w-full accent-[#b91c1c]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-[#18181b] dark:text-[#f3f1ec]">
                    Receptor Vulnerability Equity Weight
                  </span>
                  <span className="font-mono text-[#b91c1c] dark:text-[#f87171]">
                    {(equityWeight * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={equityWeight}
                  onChange={(e) => setEquityWeight(Number(e.target.value))}
                  className="w-full accent-[#b91c1c]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#e0d9ce] dark:border-[#262626]">
                <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                  <div className="text-[10px] uppercase text-[#6b645c] dark:text-[#8c857b]">Avoided CO₂e</div>
                  <div className="text-base font-mono font-bold text-[#0f766e] dark:text-[#34d399]">
                    {portfolio.totalAvoidedCo2Tonnes.toFixed(0)} t
                  </div>
                </div>
                <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                  <div className="text-[10px] uppercase text-[#6b645c] dark:text-[#8c857b]">Residual CVaR₉₅</div>
                  <div className="text-base font-mono font-bold text-[#1d4e89] dark:text-[#60a5fa]">
                    ${portfolio.totalResidualCvarM.toFixed(2)}M
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-8">
              <EditorialFigure
                kicker="GLOBAL PORTFOLIO CAPITAL-RISK FRONTIER"
                title="Residual 95% Tail Liability & Avoided Carbon vs Capital Allocation"
                subtitle={`Knapsack-optimal prioritization across ${portfolio.sites.length} international benchmark sites with carbon shadow pricing ($${carbonPrice}/tCO₂e).`}
                sourceNote="Telluris Global Benchmark Suite (BM-01..BM-09)"
                methodNote="Marginal equity-weighted CVaR reduction per CapEx dollar"
                exportFilename="telluris_global_portfolio_frontier.png"
                receipt={receipt}
              >
                <svg viewBox="0 0 720 300" className="w-full h-auto">
                  {(() => {
                    const maxCvar = Math.max(...portfolio.frontier.map((p) => p.totalResidualCvarK), 1);
                    const minCvar = Math.min(...portfolio.frontier.map((p) => p.totalResidualCvarK));
                    const span = Math.max(1, maxCvar - minCvar);
                    const pts = portfolio.frontier.map((p, i) => {
                      const x = 85 + (i / (portfolio.frontier.length - 1)) * 575;
                      const y = 245 - ((p.totalResidualCvarK - minCvar) / span) * 185;
                      return { x, y, p };
                    });
                    return (
                      <>
                        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                          const y = 245 - t * 185;
                          const val = minCvar + t * span;
                          return (
                            <g key={t}>
                              <line x1={85} y1={y} x2={660} y2={y} stroke={PUB_COLORS.grid} />
                              <text x={75} y={y + 4} textAnchor="end" fontSize={10.5} fill={PUB_COLORS.footer}>
                                ${(val / 1000).toFixed(2)}M
                              </text>
                            </g>
                          );
                        })}
                        <line x1={85} y1={245} x2={660} y2={245} stroke={PUB_COLORS.spine} />
                        <line x1={85} y1={55} x2={85} y2={245} stroke={PUB_COLORS.spine} />
                        <polyline
                          fill="none"
                          stroke={PUB_COLORS.prussian}
                          strokeWidth={2.5}
                          points={pts.map((pt) => `${pt.x},${pt.y}`).join(' ')}
                        />
                        {pts.map((pt, idx) => (
                          <g key={idx}>
                            <circle cx={pt.x} cy={pt.y} r={4.2} fill={PUB_COLORS.prussian} stroke="#fff" strokeWidth={1.2} />
                            <text x={pt.x} y={264} textAnchor="middle" fontSize={10.5} fill={PUB_COLORS.subtitle}>
                              {pt.p.budgetSharePct.toFixed(0)}%
                            </text>
                            <text x={pt.x} y={pt.y - 10} textAnchor="middle" fontSize={9.5} fill={PUB_COLORS.teal}>
                              {pt.p.sitesFundedFull} full
                            </text>
                          </g>
                        ))}
                        <text x={372} y={286} textAnchor="middle" fontSize={11} fontWeight={600} fill={PUB_COLORS.obsidian}>
                          Portfolio Budget Share (% of Unconstrained Optimal Need)
                        </text>
                      </>
                    );
                  })()}
                </svg>
              </EditorialFigure>
            </div>
          </div>

          {/* Global Priority Table */}
          <div className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#f4f1ea] dark:bg-[#1a1a1a] text-[#524d46] dark:text-[#a8a298] border-b border-[#cfc8bc] dark:border-[#262626]">
                <tr>
                  <th className="px-4 py-2.5">Site</th>
                  <th className="px-4 py-2.5">Jurisdiction</th>
                  <th className="px-4 py-2.5">Assigned Tier</th>
                  <th className="px-4 py-2.5 text-right">CapEx ($k)</th>
                  <th className="px-4 py-2.5 text-right">Avoided CO₂e (t)</th>
                  <th className="px-4 py-2.5 text-right">ΔCVaR / $</th>
                  <th className="px-4 py-2.5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6dfd3] dark:divide-[#262626]">
                {portfolio.sites.map((row) => (
                  <tr key={row.site.id} className="hover:bg-[#f4f1ea]/60 dark:hover:bg-[#1a1a1a]/60">
                    <td className="px-4 py-2.5 font-medium text-[#18181b] dark:text-[#f3f1ec]">
                      <span className="font-mono text-[#b91c1c] dark:text-[#f87171] mr-1.5">{row.site.code}</span>
                      {row.site.name}
                    </td>
                    <td className="px-4 py-2.5 text-[#524d46] dark:text-[#a8a298]">{row.jurisdiction.shortName}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          row.assignedTier === 'Full Optimal Reuse'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : row.assignedTier === 'Phased Containment'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300'
                        }`}
                      >
                        {row.assignedTier}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">${row.allocatedBudgetK.toFixed(1)}k</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#0f766e] dark:text-[#34d399]">
                      {row.avoidedCo2Tonnes.toFixed(1)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">{row.marginalBenefitPerDollar.toFixed(2)}×</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectSiteAndModule(row.site.id, 'cvar')}
                        className="inline-flex items-center gap-1 text-[#b91c1c] dark:text-[#f87171] hover:underline font-medium"
                      >
                        Open <ArrowRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VIEW 3: INVERSE-DESIGN SOLVER */}
      {activeTab === 'inverse' && !inverse && (
        <div className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-8 text-center text-xs font-mono text-[#645f57] dark:text-[#9c968d]">
          Solving inverse engineering vector in background worker…
        </div>
      )}
      {activeTab === 'inverse' && inverse && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#524d46] dark:text-[#a8a298]">
              <Compass className="w-3.5 h-3.5 text-[#b91c1c]" />
              Statutory &amp; Carbon Target Constraints
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-[#18181b] dark:text-[#f3f1ec]">
                  Max 50-Year Breakthrough Exceedance
                </span>
                <span className="font-mono text-[#b91c1c] dark:text-[#f87171]">≤ {targetExceedancePct}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                step={1}
                value={targetExceedancePct}
                onChange={(e) => setTargetExceedancePct(Number(e.target.value))}
                className="w-full accent-[#b91c1c]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-[#18181b] dark:text-[#f3f1ec]">
                  Max 95% Tail CVaR Clawback Liability
                </span>
                <span className="font-mono text-[#b91c1c] dark:text-[#f87171]">
                  ≤ ${maxLiabilityK}k
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={400}
                step={10}
                value={maxLiabilityK}
                onChange={(e) => setMaxLiabilityK(Number(e.target.value))}
                className="w-full accent-[#b91c1c]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-[#18181b] dark:text-[#f3f1ec]">
                  Max Residual Scope 1–3 Carbon Budget
                </span>
                <span className="font-mono text-[#b91c1c] dark:text-[#f87171]">
                  ≤ {maxCarbonTonnes} tCO₂e
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={60}
                step={2}
                value={maxCarbonTonnes}
                onChange={(e) => setMaxCarbonTonnes(Number(e.target.value))}
                className="w-full accent-[#b91c1c]"
              />
            </div>

            <MathEquation
              displayMode
              equationNumber="F2"
              latex="\min_{\gamma,\varepsilon,\text{PRB},n,T_{\text{cut}}} \text{Cost}(\cdot) \quad \text{s.t.}\quad P_{50\text{yr}} \le \bar{P},\; \text{CVaR}_{0.95} \le \bar{L},\; \text{CO}_{2}\text{e} \le \bar{C}"
            />
          </div>

          <div className="lg:col-span-7 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-serif font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Solved Minimum-Cost Engineering &amp; Policy Vector
                {inverseComputing && (
                  <span className="ml-2 text-[11px] font-mono text-[#0f766e]">(Worker solving…)</span>
                )}
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono font-semibold ${
                  inverse.feasibility === 'FEASIBLE'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : inverse.feasibility === 'BINDING_CONSTRAINT'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {inverse.feasibility === 'INFEASIBLE' ? (
                  <AlertTriangle className="w-3.5 h-3.5" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                {inverse.feasibility}
              </span>
            </div>

            <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed">
              {inverse.rationale}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded border border-[#e0d9ce] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                <div className="text-[11px] text-[#6b645c] dark:text-[#8c857b]">Risk Aversion γ*</div>
                <div className="text-lg font-mono font-bold text-[#18181b] dark:text-white">
                  {inverse.solvedGamma.toFixed(2)}
                </div>
              </div>
              <div className="p-3 rounded border border-[#e0d9ce] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                <div className="text-[11px] text-[#6b645c] dark:text-[#8c857b]">Wasserstein ε*</div>
                <div className="text-lg font-mono font-bold text-[#18181b] dark:text-white">
                  {inverse.solvedWassersteinRadius.toFixed(2)}
                </div>
              </div>
              <div className="p-3 rounded border border-[#e0d9ce] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                <div className="text-[11px] text-[#6b645c] dark:text-[#8c857b]">PRB Attenuation</div>
                <div className="text-lg font-mono font-bold text-[#0f766e] dark:text-[#34d399]">
                  {inverse.solvedPrbAttenuationPct}%
                </div>
              </div>
              <div className="p-3 rounded border border-[#e0d9ce] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                <div className="text-[11px] text-[#6b645c] dark:text-[#8c857b]">EVSI Extra Wells n*</div>
                <div className="text-lg font-mono font-bold text-[#18181b] dark:text-white">
                  +{inverse.solvedAdditionalWells}
                </div>
              </div>
              <div className="p-3 rounded border border-[#e0d9ce] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                <div className="text-[11px] text-[#6b645c] dark:text-[#8c857b]">Cutoff Year T*</div>
                <div className="text-lg font-mono font-bold text-[#18181b] dark:text-white">
                  Yr {inverse.solvedCutoffYear}
                </div>
              </div>
              <div className="p-3 rounded border border-[#e0d9ce] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                <div className="text-[11px] text-[#6b645c] dark:text-[#8c857b]">Est. Total Cost</div>
                <div className="text-lg font-mono font-bold text-[#1d4e89] dark:text-[#60a5fa]">
                  ${inverse.estimatedTotalCostK.toFixed(1)}k
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#e0d9ce] dark:border-[#262626]">
              <div className="text-xs text-[#524d46] dark:text-[#a8a298]">
                Binding constraint: <strong className="text-[#18181b] dark:text-white">{inverse.bindingConstraint}</strong>
              </div>
              <button
                type="button"
                onClick={handleApplyDesign}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#b91c1c] hover:bg-[#991b1b] text-white text-xs font-semibold transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Apply Solved Design to Active Site
              </button>
            </div>

            {appliedBanner && (
              <div className="text-xs px-3 py-2 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-medium">
                {appliedBanner}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

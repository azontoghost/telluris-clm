import React, { useMemo, useState } from 'react';
import {
  BenchmarkSite,
  BenchmarkSiteId,
  JURISDICTIONS,
  RegulatoryRuleGraph,
} from '../data/benchmarks';
import {
  AudienceLens,
  buildDeterministicAuditBrief,
  computeFullCrossModelSummary,
  runMultiSiteBudgetOptimizer,
} from '../utils/auditBriefGenerator';
import type { ActiveModuleId } from '../utils/reproducibility';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Compass,
  Copy,
  FileCheck2,
  FlaskConical,
  GitCompare,
  Layers,
  MapPin,
  Scale,
  ShieldCheck,
  TrendingDown,
  Wand2,
} from 'lucide-react';

interface CommandHomeDashboardProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  allSites: BenchmarkSite[];
  allJurisdictions: RegulatoryRuleGraph[];
  receipt: string;
  cascadeLinks: string[];
  empiricalCensoringRate: number | null;
  onNavigateModule: (mod: ActiveModuleId) => void;
  onSelectSiteAndModule: (siteId: BenchmarkSiteId, mod: ActiveModuleId) => void;
  onOpenWizard: () => void;
  onOpenLabQa: () => void;
  onOpenOutputPdf: () => void;
  onToggleDiffBar: () => void;
  onOpenMatrixStudio: () => void;
}

export const CommandHomeDashboard: React.FC<CommandHomeDashboardProps> = React.memo(
  ({
    site,
    jurisdiction,
    allSites,
    allJurisdictions,
    receipt,
    cascadeLinks,
    empiricalCensoringRate,
    onNavigateModule,
    onSelectSiteAndModule,
    onOpenWizard,
    onOpenLabQa,
    onOpenOutputPdf,
    onToggleDiffBar,
    onOpenMatrixStudio,
  }) => {
    const [lens, setLens] = useState<AudienceLens>('consultant');
    const [copiedBrief, setCopiedBrief] = useState(false);

    // Interactive Multi-Site Budget Optimizer state
    const [budgetM, setBudgetM] = useState<number>(2.4);
    const [carbonPrice, setCarbonPrice] = useState<number>(95);
    const [priorityMode, setPriorityMode] = useState<'balanced' | 'risk_first' | 'cost_savings'>(
      'balanced'
    );
    const [hoveredSiteCode, setHoveredSiteCode] = useState<string | null>(null);

    const summary = useMemo(
      () =>
        computeFullCrossModelSummary(site, jurisdiction, {
          censoringFraction: empiricalCensoringRate ?? 0.42,
        }),
      [site, jurisdiction, empiricalCensoringRate]
    );

    const brief = useMemo(
      () =>
        buildDeterministicAuditBrief({
          site,
          jurisdiction,
          lens,
          receipt,
          cvar: summary.cvar,
          evsi: summary.evsi,
          postAtt: summary.eco.summaries[0]?.postAtt ?? site.groundTruth.truePostSmnAtt,
          medianArrivalYr: summary.twin.medianArrivalYr,
          cascadeLinks,
        }),
      [site, jurisdiction, lens, receipt, summary, cascadeLinks]
    );

    const jurLookup = useMemo(() => {
      const map: Record<string, RegulatoryRuleGraph> = { ...JURISDICTIONS };
      for (const j of allJurisdictions) map[j.id] = j;
      return map;
    }, [allJurisdictions]);

    const budgetPlan = useMemo(
      () =>
        runMultiSiteBudgetOptimizer(
          allSites,
          jurLookup,
          jurisdiction,
          budgetM,
          carbonPrice,
          priorityMode
        ),
      [allSites, jurLookup, jurisdiction, budgetM, carbonPrice, priorityMode]
    );

    const hoveredBudgetRow = useMemo(
      () =>
        hoveredSiteCode
          ? budgetPlan.rows.find((r) => r.site.code === hoveredSiteCode) ?? null
          : null,
      [hoveredSiteCode, budgetPlan.rows]
    );

    const cur = jurisdiction.currency;
    const totalVol =
      summary.cvar.currentNode.volReuseM3 +
      summary.cvar.currentNode.volEncapM3 +
      summary.cvar.currentNode.volLandfillM3;
    const divertedPct =
      totalVol > 0
        ? ((summary.cvar.currentNode.volReuseM3 + summary.cvar.currentNode.volEncapM3) / totalVol) *
          100
        : 0;
    const gwTrigger = site.baseGwCriterion * jurisdiction.gwThresholdMultiplier;

    const handleCopyBrief = () => {
      navigator.clipboard?.writeText(brief.markdown);
      setCopiedBrief(true);
      window.setTimeout(() => setCopiedBrief(false), 1800);
    };

    const maxCostInPlan = Math.max(100_000, ...budgetPlan.rows.map((r) => r.directCostAud));

    return (
      <div className="space-y-7">
        {/* Executive Command Header & Quick-Launch Workflows */}
        <section className="bg-[#f4f1ea] dark:bg-[#161616] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 sm:p-7 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-5 border-b border-[#cfc8bc] dark:border-[#282828]">
            <div className="space-y-1.5 max-w-2xl">
              <div className="text-xs font-mono text-[#645f57] dark:text-[#9c968d]">
                Command Overview · {site.code} ({site.country}) · {jurisdiction.frameworkCode} ·{' '}
                {receipt}
              </div>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#18181b] dark:text-[#f3f1ec] tracking-tight leading-tight">
                {site.name}
              </h1>
              <p className="text-sm text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                {brief.verdict}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenWizard}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] rounded-md whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Guided Decision Wizard
              </button>
              <button
                type="button"
                onClick={onOpenLabQa}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#faf7f1] dark:bg-[#202020] border border-[#cfc8bc] dark:border-[#323232] hover:border-[#b91c1c] rounded-md whitespace-nowrap"
              >
                <FlaskConical className="w-3.5 h-3.5 text-[#1d4e89] dark:text-[#60a5fa]" />
                Lab EDD QA/QC
              </button>
              <button
                type="button"
                onClick={onToggleDiffBar}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#faf7f1] dark:bg-[#202020] border border-[#cfc8bc] dark:border-[#323232] hover:border-[#0f766e] rounded-md whitespace-nowrap"
              >
                <GitCompare className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                A/B Scenario Diff
              </button>
              <button
                type="button"
                onClick={onOpenOutputPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#faf7f1] dark:bg-[#202020] border border-[#cfc8bc] dark:border-[#323232] hover:border-[#9a7332] rounded-md whitespace-nowrap"
              >
                <FileCheck2 className="w-3.5 h-3.5 text-[#9a7332]" />
                Audit PDF &amp; Deck
              </button>
            </div>
          </div>

          {/* 4-Column Primary KPI Strip (Click any KPI to jump straight to its model) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <button
              type="button"
              onClick={() => onNavigateModule('cvar')}
              className="text-left p-4 rounded-md bg-[#faf7f1] dark:bg-[#1c1c1c] border border-[#d6cfc3] dark:border-[#2a2a2a] hover:border-[#0f766e] group"
            >
              <div className="flex items-center justify-between text-xs text-[#645f57] dark:text-[#9c968d]">
                <span>Direct Disposal Cost</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                {cur} {Math.round(summary.cvar.currentNode.directCostAud).toLocaleString()}
              </div>
              <div className="mt-1 text-xs font-mono text-[#0f766e] dark:text-[#34d399]">
                −{summary.cvar.savingsPct.toFixed(1)}% vs all-landfill · {divertedPct.toFixed(0)}% diverted
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateModule('cvar')}
              className="text-left p-4 rounded-md bg-[#faf7f1] dark:bg-[#1c1c1c] border border-[#d6cfc3] dark:border-[#2a2a2a] hover:border-[#b91c1c] group"
            >
              <div className="flex items-center justify-between text-xs text-[#645f57] dark:text-[#9c968d]">
                <span>95% Tail CVaR Clawback</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#9f1d35] dark:text-[#f87171]">
                {cur} {Math.round(summary.cvar.currentNode.cvarAud).toLocaleString()}
              </div>
              <div className="mt-1 text-xs font-mono text-[#645f57] dark:text-[#9c968d]">
                Net EVSI +{cur} {Math.round(summary.evsi.maxNetEvsiAud).toLocaleString()} (+
                {summary.evsi.optimalExtraSamples} samples)
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateModule('econometrics')}
              className="text-left p-4 rounded-md bg-[#faf7f1] dark:bg-[#1c1c1c] border border-[#d6cfc3] dark:border-[#2a2a2a] hover:border-[#1d4e89] group"
            >
              <div className="flex items-center justify-between text-xs text-[#645f57] dark:text-[#9c968d]">
                <span>Causal Notice ATT (Model A)</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#1d4e89] dark:text-[#60a5fa]">
                {(summary.eco.summaries[0]?.postAtt ?? 0).toFixed(3)} log
              </div>
              <div className="mt-1 text-xs font-mono text-[#645f57] dark:text-[#9c968d]">
                {(summary.cvar.censoringRate * 100).toFixed(0)}% &lt;LOR · Tobit-CF bias-corrected
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateModule('twin')}
              className="text-left p-4 rounded-md bg-[#faf7f1] dark:bg-[#1c1c1c] border border-[#d6cfc3] dark:border-[#2a2a2a] hover:border-[#9a7332] group"
            >
              <div className="flex items-center justify-between text-xs text-[#645f57] dark:text-[#9c968d]">
                <span>50-Yr Receptor Arrival (Model E)</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                {summary.twin.medianArrivalYr && summary.twin.medianArrivalYr > 0
                  ? `${summary.twin.medianArrivalYr.toFixed(1)} yr`
                  : '> 50 yr'}
              </div>
              <div className="mt-1 text-xs font-mono text-[#645f57] dark:text-[#9c968d]">
                GW trigger {gwTrigger.toFixed(3)} {site.gwUnit} · {site.wells.length} bores
              </div>
            </button>
          </div>
        </section>

        {/* Live Regulatory Threshold Sensitivity Alerts */}
        <section className="space-y-3" aria-label="Live Regulatory Threshold Sensitivity Alerts">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />
              Live Regulatory Threshold Sensitivity Alerts
            </h2>
            <button
              type="button"
              onClick={onOpenMatrixStudio}
              className="text-xs font-medium text-[#b91c1c] dark:text-[#f87171] hover:underline"
            >
              Compare all 7 jurisdictions →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {brief.alerts.map((alert) => {
              const borderClass =
                alert.severity === 'critical'
                  ? 'border-l-[#b91c1c] border-[#d6cfc3] dark:border-[#2c2c2c]'
                  : alert.severity === 'warning'
                  ? 'border-l-[#b07d2b] border-[#d6cfc3] dark:border-[#2c2c2c]'
                  : 'border-l-[#0f766e] border-[#d6cfc3] dark:border-[#2c2c2c]';
              return (
                <div
                  key={alert.id}
                  className={`bg-[#f4f1ea] dark:bg-[#161616] border border-l-4 ${borderClass} rounded-md p-4 flex flex-col justify-between gap-3`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                      <span
                        className={
                          alert.severity === 'critical'
                            ? 'text-[#b91c1c] dark:text-[#f87171] font-semibold uppercase'
                            : alert.severity === 'warning'
                            ? 'text-[#9a6316] dark:text-[#fbbf24] font-semibold uppercase'
                            : 'text-[#0f766e] dark:text-[#34d399] font-semibold uppercase'
                        }
                      >
                        {alert.severity}
                      </span>
                      <span>{alert.metricTag}</span>
                    </div>
                    <div className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                      {alert.title}
                    </div>
                    <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                      {alert.detail}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateModule(alert.targetModule)}
                    className="self-start inline-flex items-center gap-1 text-xs font-medium text-[#b91c1c] dark:text-[#f87171] hover:underline"
                  >
                    {alert.actionLabel}
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Two-Column Deep Command Stage: Left = Deterministic Audit Brief with Citations, Right = Interactive Multi-Site Budget Optimizer */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Deterministic Auto-Generated Audit Brief with Live Citations */}
          <section className="xl:col-span-6 bg-[#f4f1ea] dark:bg-[#161616] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#cfc8bc] dark:border-[#282828]">
              <div>
                <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                  Deterministic Narrative Engine · Zero-Hallucination Live Citations
                </div>
                <h2 className="font-editorial text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
                  Auto-Generated Statutory Audit Brief
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <div
                  role="group"
                  aria-label="Audit Brief Audience Lens"
                  className="inline-flex items-center p-0.5 bg-[#e8e3dc] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded"
                >
                  {(
                    [
                      ['consultant', 'Consultant'],
                      ['research', 'Academic'],
                      ['regulator', 'Regulator'],
                    ] as [AudienceLens, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLens(id)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-xs whitespace-nowrap ${
                        lens === id
                          ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f]'
                          : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCopyBrief}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#faf7f1] dark:bg-[#202020] border border-[#cfc8bc] dark:border-[#323232] hover:border-[#b91c1c] rounded"
                >
                  {copiedBrief ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#0f766e]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy MD
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {brief.sections.map((sec) => (
                <div key={sec.heading} className="space-y-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#18181b] dark:text-[#f3f1ec]">
                    {sec.heading}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-[#3f3a34] dark:text-[#c9c3b8] leading-relaxed">
                    {sec.body}
                  </p>
                </div>
              ))}
            </div>

            {/* Live Statutory & Methodological Citations */}
            <div className="pt-4 border-t border-[#d6cfc3] dark:border-[#282828] space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                Live Statutory &amp; Methodological Citations
              </div>
              <ol className="space-y-1.5 text-[11px] text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                {brief.citations.map((c) => (
                  <li key={c.id} className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-[#b91c1c] dark:text-[#f87171] shrink-0">
                      [{c.id}]
                    </span>
                    <span>
                      <strong className="text-[#18181b] dark:text-[#f3f1ec]">{c.label}:</strong>{' '}
                      {c.reference}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* Interactive Multi-Site Remediation Budget Optimizer */}
          <section className="xl:col-span-6 bg-[#f4f1ea] dark:bg-[#161616] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#cfc8bc] dark:border-[#282828]">
              <div>
                <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                  Portfolio Capital Allocation · {allSites.length} Sites Ranked by Marginal ROI/$
                </div>
                <h2 className="font-editorial text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
                  Interactive Multi-Site Remediation Budget Optimizer
                </h2>
              </div>
              <div
                role="group"
                aria-label="Portfolio Allocation Priority"
                className="inline-flex items-center p-0.5 bg-[#e8e3dc] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded"
              >
                {(
                  [
                    ['balanced', 'Balanced'],
                    ['risk_first', 'Risk-First'],
                    ['cost_savings', 'Savings'],
                  ] as const
                ).map(([mode, lbl]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPriorityMode(mode)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-xs whitespace-nowrap ${
                      priorityMode === mode
                        ? 'bg-[#b91c1c] text-white'
                        : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* Budget & Carbon Price Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-baseline justify-between mb-1">
                  <label htmlFor="home-budget-cap" className="text-xs font-medium">
                    Capital Budget Envelope
                  </label>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#b91c1c] dark:text-[#f87171]">
                    ${budgetM.toFixed(2)}M
                  </span>
                </div>
                <input
                  id="home-budget-cap"
                  type="range"
                  min={0.5}
                  max={6.5}
                  step={0.1}
                  value={budgetM}
                  onChange={(e) => setBudgetM(parseFloat(e.target.value))}
                  className="sci-slider"
                />
              </div>
              <div>
                <div className="flex items-baseline justify-between mb-1">
                  <label htmlFor="home-carbon-price" className="text-xs font-medium">
                    Carbon Shadow Price
                  </label>
                  <span className="font-mono text-xs font-semibold tabular-nums">
                    ${carbonPrice} / tCO₂e
                  </span>
                </div>
                <input
                  id="home-carbon-price"
                  type="range"
                  min={30}
                  max={220}
                  step={5}
                  value={carbonPrice}
                  onChange={(e) => setCarbonPrice(parseInt(e.target.value, 10))}
                  className="sci-slider"
                />
              </div>
            </div>

            {/* Portfolio Totals Strip */}
            <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#d6cfc3] dark:border-[#282828] text-xs">
              <div>
                <div className="text-[#645f57] dark:text-[#9c968d]">Sites Funded</div>
                <div className="font-mono text-base font-semibold tabular-nums text-[#0f766e] dark:text-[#34d399]">
                  {budgetPlan.fundedCount} / {budgetPlan.totalSites}
                </div>
              </div>
              <div>
                <div className="text-[#645f57] dark:text-[#9c968d]">Disposal Savings</div>
                <div className="font-mono text-base font-semibold tabular-nums">
                  ${(budgetPlan.totalSavingsAud / 1_000_000).toFixed(2)}M
                </div>
              </div>
              <div>
                <div className="text-[#645f57] dark:text-[#9c968d]">CO₂e Avoided</div>
                <div className="font-mono text-base font-semibold tabular-nums">
                  {budgetPlan.totalCo2AvoidedTonnes.toFixed(0)} t
                </div>
              </div>
            </div>

            {/* Interactive Clickable Capital-Efficiency Ranking Bars */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                <span>Click any site row to open in Model C</span>
                <span>
                  {hoveredBudgetRow
                    ? `${hoveredBudgetRow.site.code}: ROI ${hoveredBudgetRow.roiPerDollar.toFixed(
                        2
                      )}× · ${hoveredBudgetRow.avoidedCo2Tonnes.toFixed(0)}t CO₂e`
                    : `Remaining: $${(budgetPlan.remainingAud / 1000).toFixed(0)}k`}
                </span>
              </div>

              <div className="space-y-1.5 max-h-[270px] overflow-y-auto pr-1">
                {budgetPlan.rows.map((row) => {
                  const widthPct = Math.max(8, (row.directCostAud / maxCostInPlan) * 100);
                  return (
                    <button
                      key={row.site.id}
                      type="button"
                      onMouseEnter={() => setHoveredSiteCode(row.site.code)}
                      onMouseLeave={() => setHoveredSiteCode(null)}
                      onClick={() => onSelectSiteAndModule(row.site.id, 'cvar')}
                      className="w-full text-left p-2 rounded border border-transparent hover:border-[#cfc8bc] dark:hover:border-[#323232] hover:bg-[#faf7f1] dark:hover:bg-[#1d1d1d] flex items-center gap-3 text-xs"
                    >
                      <span
                        className={`font-mono text-[11px] font-semibold w-12 shrink-0 ${
                          row.funded
                            ? 'text-[#0f766e] dark:text-[#34d399]'
                            : 'text-[#716b63] dark:text-[#78716c]'
                        }`}
                      >
                        {row.site.code}
                      </span>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-[#18181b] dark:text-[#f3f1ec]">
                            {row.site.name}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums shrink-0 text-[#524d46] dark:text-[#a8a298]">
                            ${Math.round(row.directCostAud / 1000).toLocaleString()}k ·{' '}
                            {row.roiPerDollar.toFixed(2)}×
                          </span>
                        </div>
                        <div className="h-2 w-full bg-[#e2dcd2] dark:bg-[#242424] rounded-xs overflow-hidden">
                          <div
                            className="h-full rounded-xs"
                            style={{
                              width: `${widthPct}%`,
                              backgroundColor: row.funded ? '#0f766e' : '#94a3b8',
                              opacity: row.funded ? 0.92 : 0.45,
                            }}
                          />
                        </div>
                      </div>
                      <span className="font-mono text-[10px] uppercase tracking-wider w-14 text-right shrink-0">
                        {row.funded ? (
                          <span className="text-[#0f766e] dark:text-[#34d399] font-semibold">
                            Funded
                          </span>
                        ) : (
                          <span className="text-[#716b63] dark:text-[#78716c]">Defer</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* 4 Core Workspace Pillars */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
            Four Core Scientific Workflows
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(
              [
                {
                  id: 'econometrics' as ActiveModuleId,
                  icon: Scale,
                  kicker: 'Workflow 01 · Model A',
                  title: 'Compliance & ½-LOR Audit',
                  desc: 'Tobit Control-Function staggered DiD with Oaxaca censoring bias decomposition.',
                },
                {
                  id: 'spde' as ActiveModuleId,
                  icon: MapPin,
                  kicker: 'Workflow 02 · Model B',
                  title: 'SPDE Plume & Variogram',
                  desc: 'Exponential vs Gaussian covariance fitting, Equal Earth contours, and PRB design.',
                },
                {
                  id: 'cvar' as ActiveModuleId,
                  icon: TrendingDown,
                  kicker: 'Workflow 03 · Model C & Atlas',
                  title: 'DRO-CVaR Reuse & EVSI',
                  desc: 'Wasserstein-robust stockpile dispatch, copula PFAS mixtures, and global portfolio.',
                },
                {
                  id: 'twin' as ActiveModuleId,
                  icon: Compass,
                  kicker: 'Workflow 04 · Models D–E & Lab',
                  title: 'Causal CSM, Twin & Frontier',
                  desc: 'Shapley-SPR attribution, 50-year MCL ratcheting, conformal bounds, and 3D plume.',
                },
              ] as const
            ).map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onNavigateModule(card.id)}
                  className="text-left p-5 rounded-md bg-[#f4f1ea] dark:bg-[#161616] border border-[#cfc8bc] dark:border-[#2a2a2a] hover:border-[#b91c1c] flex flex-col justify-between gap-3 group"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                      <span>{card.kicker}</span>
                      <Icon className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />
                    </div>
                    <div className="font-editorial text-base font-bold text-[#18181b] dark:text-[#f3f1ec]">
                      {card.title}
                    </div>
                    <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#b91c1c] dark:text-[#f87171]">
                    Open Workspace
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#645f57] dark:text-[#9c968d] pt-1">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e]" />
              Deterministic cryptographic receipts on every run
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#1d4e89]" />
              Drop any lab CSV or .telluris.json bundle anywhere in the window
            </span>
          </div>
        </section>
      </div>
    );
  }
);

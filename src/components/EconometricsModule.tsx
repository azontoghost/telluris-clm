import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  EconometricsParams,
  EventStudyPoint,
  runEconometricsModel,
} from '../models/econometrics';
import { runEconometricsPlaceboDiagnostics } from '../models/econometricsPlacebo';
import { MathEquation } from './MathEquation';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { FormulaInspectorCard } from './FormulaInspectorCard';
import { Pin, PinOff, RotateCcw } from 'lucide-react';

interface EconometricsModuleProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  presetOverrides?: {
    censoringFraction?: number;
    selectionBiasRho?: number;
  };
  presetRevision?: number;
  receipt?: string;
  personaMode?: 'research' | 'executive';
  empiricalCensoringRate?: number | null;
  onCascadeUpdate?: (postAtt: number) => void;
}

const DEFAULT_PARAMS: EconometricsParams = {
  censoringFraction: 0.42,
  selectionBiasRho: 0.55,
  instrumentStrengthF: 26,
  showGroundTruth: true,
};

export const EconometricsModule: React.FC<EconometricsModuleProps> = React.memo(({
  site,
  jurisdiction,
  presetOverrides,
  presetRevision = 0,
  receipt,
  personaMode = 'research',
  empiricalCensoringRate = null,
  onCascadeUpdate,
}) => {
  const [params, setParams] = useState<EconometricsParams>(DEFAULT_PARAMS);
  const [hoveredK, setHoveredK] = useState<number | null>(null);
  const [showTwfe, setShowTwfe] = useState(true);
  const [showNaive, setShowNaive] = useState(true);
  const [pinnedBaseline, setPinnedBaseline] = useState<{
    label: string;
    points: EventStudyPoint[];
    postAtt: number;
  } | null>(null);

  useEffect(() => {
    if (presetRevision > 0 && presetOverrides) {
      setParams((prev) => ({
        ...prev,
        censoringFraction: presetOverrides.censoringFraction ?? prev.censoringFraction,
        selectionBiasRho: presetOverrides.selectionBiasRho ?? prev.selectionBiasRho,
      }));
    }
  }, [presetRevision, presetOverrides]);

  useEffect(() => {
    if (empiricalCensoringRate !== null && Number.isFinite(empiricalCensoringRate)) {
      const clamped = Math.max(0.05, Math.min(0.85, empiricalCensoringRate));
      setParams((prev) => ({ ...prev, censoringFraction: clamped }));
    }
  }, [empiricalCensoringRate]);

  const deferredParams = useDeferredValue(params);

  const result = useMemo(
    () => runEconometricsModel(site, jurisdiction, deferredParams),
    [site, jurisdiction, deferredParams]
  );

  const placeboDiag = useMemo(
    () => runEconometricsPlaceboDiagnostics(site, jurisdiction, deferredParams, result),
    [site, jurisdiction, deferredParams, result]
  );

  useEffect(() => {
    const tobit = result.summaries[0];
    if (tobit && onCascadeUpdate) {
      onCascadeUpdate(tobit.postAtt);
    }
  }, [result.summaries, onCascadeUpdate]);

  // Monograph SVG geometry
  const width = 760;
  const height = 350;
  const pad = { top: 38, right: 28, bottom: 48, left: 62 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const yMin = -1.15;
  const yMax = 0.45;
  const xForK = (k: number) => pad.left + ((k + 6) / 14) * plotW;
  const yForVal = (v: number) =>
    pad.top + ((yMax - Math.max(yMin, Math.min(yMax, v))) / (yMax - yMin)) * plotH;

  const buildLinePath = (getter: (p: EventStudyPoint) => number) =>
    result.points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xForK(p.k).toFixed(1)} ${yForVal(getter(p)).toFixed(1)}`)
      .join(' ');

  const buildRibbonPath = (
    est: (p: EventStudyPoint) => number,
    se: (p: EventStudyPoint) => number
  ) => {
    const upper = result.points.map(
      (p) => `${xForK(p.k).toFixed(1)} ${yForVal(est(p) + 1.96 * se(p)).toFixed(1)}`
    );
    const lower = [...result.points]
      .reverse()
      .map((p) => `${xForK(p.k).toFixed(1)} ${yForVal(est(p) - 1.96 * se(p)).toFixed(1)}`);
    return `M ${upper.join(' L ')} L ${lower.join(' L ')} Z`;
  };

  const activePoint =
    result.points.find((p) => p.k === hoveredK) ?? result.points.find((p) => p.k === 4)!;

  const tobitSummary = result.summaries[0];
  const naiveSummary = result.summaries[2];
  const calloutPt = result.points.find((p) => p.k === 5)!;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
      {/* Left Parameter Control Column */}
      <aside className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-5 space-y-6">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
          <div>
            <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              Estimator Calibration
            </h2>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
              Panel N = {result.totalObsCount.toLocaleString()} · {result.effectiveWells} bores
            </p>
          </div>
          <button
            type="button"
            onClick={() => setParams(DEFAULT_PARAMS)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#524d46] dark:text-[#c7c2b8] hover:text-[#18181b] dark:hover:text-white border border-[#cfc8bc] dark:border-[#333333] rounded hover:bg-[#e8e3dc] dark:hover:bg-[#222222] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>

        <div className="space-y-5">
          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="eco-censoring" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Left-Censoring Rate (&lt;LOR)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#b91c1c] dark:text-[#f87171]">
                {(params.censoringFraction * 100).toFixed(0)}%
              </span>
            </div>
            <input
              id="eco-censoring"
              type="range"
              min={0.1}
              max={0.7}
              step={0.02}
              value={params.censoringFraction}
              onChange={(e) =>
                setParams((p) => ({ ...p, censoringFraction: parseFloat(e.target.value) }))
              }
              className="sci-slider"
            />
            <div className="flex justify-between text-[11px] font-mono text-[#716b63] dark:text-[#8c867e] mt-1">
              <span>10%</span>
              <span>LOR = {site.baseLor} {site.gwUnit}</span>
              <span>70%</span>
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="eco-rho" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Strategic Resampling Bias (<MathEquation latex="\rho" />)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                {params.selectionBiasRho.toFixed(2)}
              </span>
            </div>
            <input
              id="eco-rho"
              type="range"
              min={0}
              max={0.85}
              step={0.05}
              value={params.selectionBiasRho}
              onChange={(e) =>
                setParams((p) => ({ ...p, selectionBiasRho: parseFloat(e.target.value) }))
              }
              className="sci-slider"
            />
            <div className="flex justify-between text-[11px] font-mono text-[#716b63] dark:text-[#8c867e] mt-1">
              <span>0.00 (Exogenous)</span>
              <span>0.85 (Severe)</span>
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="eco-iv" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Control-Function IV Strength (<MathEquation latex="F" />)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                {params.instrumentStrengthF.toFixed(0)}
              </span>
            </div>
            <input
              id="eco-iv"
              type="range"
              min={6}
              max={48}
              step={1}
              value={params.instrumentStrengthF}
              onChange={(e) =>
                setParams((p) => ({ ...p, instrumentStrengthF: parseFloat(e.target.value) }))
              }
              className="sci-slider"
            />
            <p className="text-[11px] text-[#645f57] dark:text-[#9c968d] mt-1">
              Instruments: NATA lab turnaround lag &amp; inspector rotation.
              {params.instrumentStrengthF < 10 ? ' Weak-IV regime (F < 10).' : ' Strong first stage.'}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-[#cfc8bc] dark:border-[#2a2a2a] space-y-2.5">
          <div className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">Series Visibility</div>
          <label className="flex items-center justify-between text-xs text-[#3f3f46] dark:text-[#d4d0c8] cursor-pointer py-1">
            <span>Ground-truth DGP (<MathEquation latex="\tau_k^{\text{true}}" />)</span>
            <input
              type="checkbox"
              checked={params.showGroundTruth}
              onChange={(e) => setParams((p) => ({ ...p, showGroundTruth: e.target.checked }))}
              className="accent-[#b91c1c] h-4 w-4"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-[#3f3f46] dark:text-[#d4d0c8] cursor-pointer py-1">
            <span>Uncorrected TWFE event study</span>
            <input
              type="checkbox"
              checked={showTwfe}
              onChange={(e) => setShowTwfe(e.target.checked)}
              className="accent-[#b91c1c] h-4 w-4"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-[#3f3f46] dark:text-[#d4d0c8] cursor-pointer py-1">
            <span>Naive OLS (<MathEquation latex="\tfrac{1}{2}\text{LOR}" /> imputation)</span>
            <input
              type="checkbox"
              checked={showNaive}
              onChange={(e) => setShowNaive(e.target.checked)}
              className="accent-[#b91c1c] h-4 w-4"
            />
          </label>
        </div>

        <div className="pt-4 border-t border-[#cfc8bc] dark:border-[#2a2a2a] space-y-2 text-xs">
          <div className="font-medium text-[#18181b] dark:text-[#f3f1ec]">First-Stage Diagnostics</div>
          <div className="flex justify-between text-[#524d46] dark:text-[#a8a298]">
            <span>Inverse Mills <MathEquation latex="\lambda" /> t-stat</span>
            <span className="font-mono tabular-nums font-medium text-[#18181b] dark:text-[#f3f1ec]">
              {result.millsRatioTStat.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between text-[#524d46] dark:text-[#a8a298]">
            <span>Stata / R parity <MathEquation latex="|\Delta\tau|" /></span>
            <span className="font-mono tabular-nums font-medium text-[#0f766e] dark:text-[#34d399]">
              {result.stataRParityDiff.toFixed(4)}
            </span>
          </div>
          <div className="flex justify-between text-[#524d46] dark:text-[#a8a298]">
            <span>Censored obs (&lt;LOR)</span>
            <span className="font-mono tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
              {result.censoredObsCount} / {result.totalObsCount}
            </span>
          </div>
        </div>
      </aside>

      {/* Right Main Analytical Stage */}
      <div className="space-y-6 min-w-0">
        {/* Formal Model Specification Header + KaTeX Display Equation */}
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-5">
          <div className="pb-4 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
            <div className="text-xs text-[#645f57] dark:text-[#9c968d]">
              Model A · Stata xttobit / eventstudyinteract · R did / fixest · smn_effects.parquet
            </div>
            <h1 className="text-xl font-bold text-[#18181b] dark:text-[#f3f1ec] mt-1">
              Notice-Effect &amp; Censoring-Aware Staggered Compliance Estimator
            </h1>
          </div>

          {personaMode === 'executive' ? (
            <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#f8f5ef] dark:bg-[#141414] text-xs text-[#3f3f46] dark:text-[#d4d0c8] leading-relaxed">
              <strong className="text-[#18181b] dark:text-white">Executive Regulatory Audit Brief:</strong>{' '}
              After correcting for lab non-detects (&lt;LOR) and inspector resampling bias, active statutory notices reduce {site.analyte} exceedance severity by{' '}
              <strong className="font-mono text-[#0f766e] dark:text-[#34d399]">
                {tobitSummary.postAtt.toFixed(2)} log pts
              </strong>
              —whereas standard ½-LOR dashboards understate true compliance progress by{' '}
              <strong className="font-mono text-[#b91c1c] dark:text-[#f87171]">
                {Math.abs(naiveSummary.biasPct).toFixed(1)}%
              </strong>.
            </div>
          ) : (
            <MathEquation
              displayMode
              equationNumber="(1)"
              label="Censored Staggered Control-Function Event Study Specification"
              latex="Y_{it}^* = \alpha_i + \lambda_t + \sum_{k \neq -1} \tau_k \, \mathbf{1}\{t - G_i = k\} + \mathbf{X}_{it}'\boldsymbol{\beta} + \varepsilon_{it}, \qquad Y_{it} = \max\!\left(Y_{it}^*,\, \mathrm{LOR}_{it}\right)"
            />
          )}

          {/* 4-Column Metric Strip with Live f(x) Formula Inspectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <FormulaInspectorCard
              label="CF-DiD Post-Notice ATT"
              value={`${tobitSummary.postAtt.toFixed(3)} log`}
              sublabel={`True: ${tobitSummary.trueAtt.toFixed(3)} (${tobitSummary.biasPct >= 0 ? '+' : ''}${tobitSummary.biasPct.toFixed(1)}% err)`}
              valueClassName="text-[#0f766e] dark:text-[#34d399]"
              formulaExpr="\widehat{\mathrm{ATT}} = \frac{1}{|K_+|}\sum_{k \ge 0}\hat{\tau}_k^{\mathrm{CF}}, \quad Y_{it}^* = \alpha_i + \lambda_t + \sum_k \tau_k + \rho\hat{\nu}_{it}"
              equationNumber="(A.1)"
              inputs={[
                { symbol: '\\rho', label: 'Selection Bias', value: params.selectionBiasRho.toFixed(2) },
                { symbol: 'c_{\\mathrm{LOR}}', label: 'Censoring Rate', value: `${(params.censoringFraction * 100).toFixed(0)}%` },
                { symbol: 'F', label: 'First-Stage F', value: `${params.instrumentStrengthF.toFixed(0)}` },
              ]}
              sensitivityDriver="First-stage instrument strength & censoring rate"
              sourceModel="Model A · Tobit CF-DiD"
            />
            <FormulaInspectorCard
              label="Naive ½-LOR Bias"
              value={`${Math.abs(naiveSummary.biasPct).toFixed(1)}%`}
              sublabel={`Est ATT: ${naiveSummary.postAtt.toFixed(3)} log pts attenuated`}
              valueClassName="text-[#9f1d35] dark:text-[#f87171]"
              formulaExpr="\mathrm{Bias}_{\%} = 100 \cdot \frac{\hat{\tau}^{\frac{1}{2}\text{-}\mathrm{LOR}} - \tau_{\mathrm{true}}}{|\tau_{\mathrm{true}}|}"
              equationNumber="(A.2)"
              inputs={[
                { symbol: '\\hat{\\tau}_{\\mathrm{naive}}', label: '½-LOR ATT', value: `${naiveSummary.postAtt.toFixed(3)}` },
                { symbol: '\\tau_{\\mathrm{true}}', label: 'Ground Truth', value: `${tobitSummary.trueAtt.toFixed(3)}` },
              ]}
              sensitivityDriver="Left-censoring fraction below lab LOR"
              sourceModel="Model A · Attenuation Audit"
            />
            <FormulaInspectorCard
              label="CF-DiD 95% CI Coverage"
              value={`${(tobitSummary.ci95Coverage * 100).toFixed(0)}%`}
              sublabel={`Nominal 95% · Pre-trend p = ${tobitSummary.preTrendPVal.toFixed(2)}`}
              formulaExpr="\mathrm{Cov}_{95} = \mathbb{P}\!\left(\tau_{\mathrm{true}} \in \left[\hat{\tau} - 1.96\,\mathrm{SE}_{\mathrm{boot}},\, \hat{\tau} + 1.96\,\mathrm{SE}_{\mathrm{boot}}\right]\right)"
              equationNumber="(A.3)"
              inputs={[
                { symbol: 'p_{\\mathrm{pre}}', label: 'Pre-Trend p-val', value: tobitSummary.preTrendPVal.toFixed(2) },
                { symbol: 'N_{\\mathrm{eff}}', label: 'Effective Wells', value: `${result.effectiveWells}` },
              ]}
              sensitivityDriver="Cluster-bootstrap variance under censoring"
              sourceModel="Model A · Inference"
            />
            <FormulaInspectorCard
              label="Active Notice Regime"
              value={`${(site.baseGwCriterion * jurisdiction.gwThresholdMultiplier).toFixed(3)} ${site.gwUnit}`}
              sublabel={jurisdiction.noticeInstrument}
              valueClassName="text-[#1d4e89] dark:text-[#93c5fd] text-base"
              formulaExpr="C_{\mathrm{trigger}} = C_{\mathrm{base}} \cdot m_{\mathrm{jur}}"
              equationNumber="(A.4)"
              inputs={[
                { symbol: 'C_{\\mathrm{base}}', label: 'Site Base Crit', value: `${site.baseGwCriterion} ${site.gwUnit}` },
                { symbol: 'm_{\\mathrm{jur}}', label: jurisdiction.frameworkCode, value: `${jurisdiction.gwThresholdMultiplier.toFixed(2)}×` },
              ]}
              sensitivityDriver="Statutory jurisdiction rule graph"
              sourceModel={jurisdiction.shortName}
            />
          </div>
        </section>

        {/* Publication Figure */}
        <EditorialFigure
          kicker={`TELLURIS CLM · ECONOMETRIC IDENTIFICATION · ${site.code}`}
          title="Dynamic Site Management Notice Effects Under Left-Censoring & Selection"
          subtitle={`Event-study log-concentration trajectory τ_k across k ∈ [−6, +8] quarters (${result.effectiveWells} bores, ${(params.censoringFraction * 100).toFixed(0)}% <LOR, ρ = ${params.selectionBiasRho.toFixed(2)}). Proposed Tobit CF-DiD recovers ground truth while ½-LOR and raw TWFE drift.`}
          sourceNote={`Source: Telluris CLM Synthetic Benchmark Suite (${site.code} · ${jurisdiction.shortName})`}
          methodNote="Stata xttobit / eventstudyinteract + R did/fixest parity · 95% cluster-bootstrap CI"
          exportFilename={`fig_econometrics_did_${site.code.toLowerCase()}`}
          receipt={receipt}
          toolbarRight={
            <button
              type="button"
              onClick={() =>
                setPinnedBaseline((prev) =>
                  prev
                    ? null
                    : {
                        label: `${(params.censoringFraction * 100).toFixed(0)}% <LOR, ρ=${params.selectionBiasRho.toFixed(2)}`,
                        points: result.points,
                        postAtt: tobitSummary.postAtt,
                      }
                )
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded transition-colors whitespace-nowrap shrink-0 ${
                pinnedBaseline
                  ? 'bg-[#0f172a] text-white border-[#0f172a]'
                  : 'text-[#0f172a] bg-[#f9f8f4] hover:bg-[#f1eee6] border-[#d6d3cb]'
              }`}
              title="Pin current CF-DiD trajectory to compare counterfactual parameters"
            >
              {pinnedBaseline ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5 text-[#9a7332]" />}
              {pinnedBaseline ? 'Clear Pin' : 'Pin Baseline'}
            </button>
          }
        >
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto min-w-[600px] select-none cursor-crosshair"
              onMouseLeave={() => setHoveredK(null)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const svgX = ((e.clientX - rect.left) / rect.width) * width;
                const frac = Math.max(0, Math.min(1, (svgX - pad.left) / plotW));
                const nearestIdx = Math.round(frac * (result.points.length - 1));
                const pt = result.points[nearestIdx];
                if (pt) setHoveredK(pt.k);
              }}
            >
              {/* Panel A Title */}
              <text
                x={pad.left}
                y={16}
                className="font-editorial font-bold text-[12px]"
                fill={PUB_COLORS.obsidian}
              >
                A. Staggered Event-Study Estimates Relative to Notice Issuance (k = −1 Reference)
              </text>

              {/* Subtle Horizontal Gridlines (zorder=0) */}
              {[-1.0, -0.75, -0.5, -0.25, 0, 0.25].map((tick) => {
                const y = yForVal(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={pad.left}
                      y1={y}
                      x2={width - pad.right}
                      y2={y}
                      stroke={tick === 0 ? PUB_COLORS.spine : PUB_COLORS.grid}
                      strokeWidth={tick === 0 ? 1.0 : 0.7}
                      strokeDasharray={tick === 0 ? undefined : '2.5 2.5'}
                    />
                    <text
                      x={pad.left - 10}
                      y={y + 4}
                      textAnchor="end"
                      fill={PUB_COLORS.footer}
                      className="font-mono text-[10.5px]"
                    >
                      {tick.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {/* Left & Bottom Spines Only (Top & Right Spines Removed) */}
              <line
                x1={pad.left}
                y1={pad.top}
                x2={pad.left}
                y2={height - pad.bottom}
                stroke={PUB_COLORS.spine}
                strokeWidth={0.85}
              />
              <line
                x1={pad.left}
                y1={height - pad.bottom}
                x2={width - pad.right}
                y2={height - pad.bottom}
                stroke={PUB_COLORS.spine}
                strokeWidth={0.85}
              />

              {/* Notice Enforcement Vertical Reference Line */}
              <line
                x1={xForK(-1)}
                y1={pad.top}
                x2={xForK(-1)}
                y2={height - pad.bottom}
                stroke={PUB_COLORS.hairlineGold}
                strokeWidth={1.1}
                strokeDasharray="4 3"
              />
              <rect
                x={xForK(-1) + 6}
                y={pad.top + 4}
                width={142}
                height={18}
                rx={2}
                fill="#ffffff"
                stroke={PUB_COLORS.hairlineGold}
                strokeWidth={0.75}
              />
              <text
                x={xForK(-1) + 12}
                y={pad.top + 16}
                fill={PUB_COLORS.kickerGold}
                className="font-mono text-[9.5px] font-semibold"
              >
                Notice Issued (k = −1)
              </text>

              {/* 95% CI Ribbon for Proposed Tobit CF-DiD */}
              <path
                d={buildRibbonPath(
                  (p) => p.tobitCfTau,
                  (p) => p.tobitCfSe
                )}
                fill={PUB_COLORS.prussian}
                opacity={0.13}
              />

              {/* Naive 1/2-LOR OLS (Imperial Claret) */}
              {showNaive && (
                <path
                  d={buildLinePath((p) => p.naiveHalfLorTau)}
                  fill="none"
                  stroke={PUB_COLORS.claret}
                  strokeWidth={1.75}
                />
              )}

              {/* Uncorrected TWFE (Warm Terracotta) */}
              {showTwfe && (
                <path
                  d={buildLinePath((p) => p.twfeRawTau)}
                  fill="none"
                  stroke={PUB_COLORS.terracotta}
                  strokeWidth={1.75}
                />
              )}

              {/* Ground Truth DGP (Deep Obsidian dashed) */}
              {params.showGroundTruth && (
                <path
                  d={buildLinePath((p) => p.trueTau)}
                  fill="none"
                  stroke={PUB_COLORS.obsidian}
                  strokeWidth={2.0}
                  strokeDasharray="6 3.5"
                />
              )}

              {/* Pinned Counterfactual Baseline Curve (Antique Gold dashed) */}
              {pinnedBaseline && (
                <path
                  d={pinnedBaseline.points
                    .map(
                      (p, i) =>
                        `${i === 0 ? 'M' : 'L'} ${xForK(p.k).toFixed(1)} ${yForVal(p.tobitCfTau).toFixed(1)}`
                    )
                    .join(' ')}
                  fill="none"
                  stroke={PUB_COLORS.gold}
                  strokeWidth={2.0}
                  strokeDasharray="5 3"
                />
              )}

              {/* Proposed Tobit CF-DiD (Royal Prussian Blue + White-Centered Markers) */}
              <path
                d={buildLinePath((p) => p.tobitCfTau)}
                fill="none"
                stroke={PUB_COLORS.prussian}
                strokeWidth={2.3}
              />

              {result.points.map((pt) => {
                const cx = xForK(pt.k);
                const cy = yForVal(pt.tobitCfTau);
                const isActive = activePoint.k === pt.k;
                return (
                  <g key={pt.k}>
                    <rect
                      x={cx - plotW / 28}
                      y={pad.top}
                      width={plotW / 14}
                      height={plotH}
                      fill="transparent"
                      onMouseEnter={() => setHoveredK(pt.k)}
                    />
                    {isActive && (
                      <g pointerEvents="none">
                        <line
                          x1={cx}
                          y1={pad.top}
                          x2={cx}
                          y2={height - pad.bottom}
                          stroke={PUB_COLORS.prussian}
                          strokeWidth={1.0}
                          strokeDasharray="3 2"
                          opacity={0.75}
                        />
                        <line
                          x1={pad.left}
                          y1={cy}
                          x2={width - pad.right}
                          y2={cy}
                          stroke={PUB_COLORS.prussian}
                          strokeWidth={0.9}
                          strokeDasharray="3 2"
                          opacity={0.65}
                        />
                        <rect
                          x={Math.min(width - pad.right - 162, Math.max(pad.left + 6, cx + 8))}
                          y={Math.max(pad.top + 4, cy - 32)}
                          width={154}
                          height={24}
                          rx={2}
                          fill="#18181b"
                          fillOpacity={0.92}
                        />
                        <text
                          x={Math.min(width - pad.right - 162, Math.max(pad.left + 6, cx + 8)) + 77}
                          y={Math.max(pad.top + 4, cy - 32) + 15}
                          textAnchor="middle"
                          fill="#ffffff"
                          className="font-mono text-[9.5px]"
                        >
                          k={pt.k >= 0 ? `+${pt.k}` : pt.k} · CF {pt.tobitCfTau.toFixed(3)} · ½L {pt.naiveHalfLorTau.toFixed(3)}
                        </text>
                      </g>
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isActive ? 4.8 : 3.6}
                      fill="#ffffff"
                      stroke={PUB_COLORS.prussian}
                      strokeWidth={isActive ? 2.2 : 1.6}
                    />
                    <text
                      x={cx}
                      y={height - pad.bottom + 18}
                      textAnchor="middle"
                      fill={PUB_COLORS.footer}
                      className="font-mono text-[10.5px]"
                    >
                      {pt.k >= 0 ? `+${pt.k}` : pt.k}
                    </text>
                  </g>
                );
              })}

              {/* White-bordered Editorial Callout Pill with Leader Arrow */}
              {showNaive && (
                <g>
                  <line
                    x1={xForK(5)}
                    y1={yForVal(calloutPt.naiveHalfLorTau) - 4}
                    x2={xForK(5.2)}
                    y2={yForVal(0.26) + 18}
                    stroke={PUB_COLORS.hairlineGold}
                    strokeWidth={0.9}
                  />
                  <rect
                    x={xForK(3.2)}
                    y={yForVal(0.32)}
                    width={176}
                    height={24}
                    rx={3}
                    fill="#ffffff"
                    stroke={PUB_COLORS.hairlineGold}
                    strokeWidth={0.9}
                  />
                  <text
                    x={xForK(3.2) + 88}
                    y={yForVal(0.32) + 15}
                    textAnchor="middle"
                    fill={PUB_COLORS.claret}
                    className="font-mono text-[9.5px] font-semibold"
                  >
                    ½-LOR Attenuation: {Math.abs(naiveSummary.biasPct).toFixed(0)}% Bias
                  </text>
                </g>
              )}

              {/* Crisp White Framed Legend Box (bottom-left whitespace) */}
              <g transform={`translate(${pad.left + 12}, ${height - pad.bottom - 76})`}>
                <rect
                  width={205}
                  height={68}
                  rx={3}
                  fill="#ffffff"
                  stroke={PUB_COLORS.alabasterBorder}
                  strokeWidth={0.9}
                />
                <g transform="translate(10, 15)">
                  <line x1={0} y1={0} x2={16} y2={0} stroke={PUB_COLORS.prussian} strokeWidth={2.2} />
                  <circle cx={8} cy={0} r={3} fill="#ffffff" stroke={PUB_COLORS.prussian} strokeWidth={1.6} />
                  <text x={24} y={3.5} fill={PUB_COLORS.obsidian} className="text-[10px] font-medium">
                    Proposed Tobit CF-DiD (95% CI)
                  </text>
                </g>
                <g transform="translate(10, 31)">
                  <line x1={0} y1={0} x2={16} y2={0} stroke={PUB_COLORS.obsidian} strokeWidth={1.8} strokeDasharray="4 2.5" />
                  <text x={24} y={3.5} fill={PUB_COLORS.obsidian} className="text-[10px]">
                    Ground Truth τ_k (Planted DGP)
                  </text>
                </g>
                <g transform="translate(10, 46)">
                  <line x1={0} y1={0} x2={16} y2={0} stroke={PUB_COLORS.terracotta} strokeWidth={1.75} />
                  <text x={24} y={3.5} fill={PUB_COLORS.subtitle} className="text-[10px]">
                    Uncorrected TWFE Event Study
                  </text>
                </g>
                <g transform="translate(10, 60)">
                  <line x1={0} y1={0} x2={16} y2={0} stroke={PUB_COLORS.claret} strokeWidth={1.75} />
                  <text x={24} y={3.5} fill={PUB_COLORS.subtitle} className="text-[10px]">
                    Naive OLS (½-LOR Substitution)
                  </text>
                </g>
              </g>

              {/* Axis Labels */}
              <text
                x={pad.left + plotW / 2}
                y={height - 8}
                textAnchor="middle"
                fill={PUB_COLORS.subtitle}
                className="text-[11px] font-medium"
              >
                Quarters Relative to Enforcement Notice (k = t − G_i)
              </text>
              <text
                x={16}
                y={pad.top + plotH / 2}
                textAnchor="middle"
                transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
                fill={PUB_COLORS.subtitle}
                className="text-[11px] font-medium"
              >
                Log-Concentration Effect (Δ log C)
              </text>
            </svg>
          </div>

          {/* Alabaster Crosshair Inspection Dock */}
          <div className="mt-3 px-4 py-2.5 rounded border border-[#d6d3cb] bg-[#f9f8f4] flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-[#0f172a]">
            <div>
              Quarter <strong>k = {activePoint.k >= 0 ? `+${activePoint.k}` : activePoint.k}</strong>
              <span className="mx-2 text-[#cbd5e1]">|</span>
              Censored &lt;LOR: <strong>{(activePoint.censoringRateAtK * 100).toFixed(0)}%</strong>
              {pinnedBaseline && (
                <>
                  <span className="mx-2 text-[#cbd5e1]">|</span>
                  <span style={{ color: PUB_COLORS.kickerGold }}>
                    Pinned ({pinnedBaseline.label}) ΔATT:{' '}
                    <strong>
                      {tobitSummary.postAtt - pinnedBaseline.postAtt >= 0 ? '+' : ''}
                      {(tobitSummary.postAtt - pinnedBaseline.postAtt).toFixed(3)}
                    </strong>
                  </span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <span>
                True: <strong>{activePoint.trueTau.toFixed(3)}</strong>
              </span>
              <span style={{ color: PUB_COLORS.prussian }}>
                CF-DiD: <strong>{activePoint.tobitCfTau.toFixed(3)}</strong> ± {(1.96 * activePoint.tobitCfSe).toFixed(3)}
              </span>
              <span style={{ color: PUB_COLORS.terracotta }}>
                TWFE: <strong>{activePoint.twfeRawTau.toFixed(3)}</strong>
              </span>
              <span style={{ color: PUB_COLORS.claret }}>
                ½-LOR: <strong>{activePoint.naiveHalfLorTau.toFixed(3)}</strong>
              </span>
            </div>
          </div>

          {/* Panel B: Oaxaca-Style Attenuation & Selection Bias Decomposition */}
          <div className="mt-5 pt-4 border-t border-[#e2e8f0] space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="font-editorial font-bold text-[13px] text-[#0f172a]">
                B. Oaxaca-Style Bias Decomposition (Naive ½-LOR vs. Proposed Tobit CF-DiD Gap)
              </h4>
              <span className="text-[11px] font-mono text-[#64748b]">
                Total Distortion: {Math.abs(naiveSummary.postAtt - tobitSummary.postAtt).toFixed(3)} log pts
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {result.biasDecomposition.map((item) => {
                const color = PUB_COLORS[item.colorKey];
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded border border-[#d6d3cb] bg-[#f9f8f4] space-y-2"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0f172a]">{item.label}</span>
                      <span className="font-mono text-xs font-bold" style={{ color }}>
                        {item.sharePct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[#e2e8f0] rounded-xs overflow-hidden">
                      <div
                        className="h-full rounded-xs transition-all"
                        style={{ width: `${Math.min(100, item.sharePct)}%`, backgroundColor: color }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#475569]">
                      <span>Attribution Share</span>
                      <span className="font-mono shrink-0">
                        {item.contributionLogPts >= 0 ? '+' : ''}
                        {item.contributionLogPts.toFixed(3)} log pts
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </EditorialFigure>

        {/* Cross-Engine Benchmark Recovery Table */}
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md overflow-hidden">
          <div className="px-6 py-4 border-b border-[#cfc8bc] dark:border-[#2a2a2a] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Estimator Falsifiability &amp; Cross-Stack Validation Table
              </h3>
              <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
                Benchmark recovery against planted synthetic DGP ({site.code}: {site.name})
              </p>
            </div>
            <span className="text-xs font-mono text-[#716b63] dark:text-[#9c968d]">
              smn_effects.parquet
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#ece7de] dark:bg-[#1d1d1d] border-b border-[#cfc8bc] dark:border-[#2a2a2a] text-xs text-[#524d46] dark:text-[#a8a298]">
                  <th className="py-2.5 px-6 font-medium">Estimator</th>
                  <th className="py-2.5 px-4 font-medium">Implementation Stack</th>
                  <th className="py-2.5 px-4 font-medium text-right">Post-ATT</th>
                  <th className="py-2.5 px-4 font-medium text-right">Rel. Bias</th>
                  <th className="py-2.5 px-4 font-medium text-right">RMSE</th>
                  <th className="py-2.5 px-4 font-medium text-right">95% Cov.</th>
                  <th className="py-2.5 px-4 font-medium text-right">Pre-Trend p</th>
                  <th className="py-2.5 px-6 font-medium text-right">Diagnostic</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d8d2c7] dark:divide-[#262626] text-xs">
                {result.summaries.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-[#ece7de]/60 dark:hover:bg-[#1f1f1f] transition-colors"
                  >
                    <td className="py-3 px-6 font-medium text-[#18181b] dark:text-[#f3f1ec]">
                      {row.label}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#524d46] dark:text-[#a8a298]">
                      {row.stack}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-[#18181b] dark:text-[#f3f1ec]">
                      {row.postAtt.toFixed(3)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-[#3f3f46] dark:text-[#d4d0c8]">
                      {row.biasPct >= 0 ? '+' : ''}
                      {row.biasPct.toFixed(1)}%
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-[#3f3f46] dark:text-[#d4d0c8]">
                      {row.rmse.toFixed(3)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-[#3f3f46] dark:text-[#d4d0c8]">
                      {(row.ci95Coverage * 100).toFixed(0)}%
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-[#3f3f46] dark:text-[#d4d0c8]">
                      {row.preTrendPVal.toFixed(3)}
                    </td>
                    <td className="py-3 px-6 text-right font-medium whitespace-nowrap">
                      {row.verdict === 'Unbiased' && (
                        <span className="text-[#0f766e] dark:text-[#34d399]">● Unbiased</span>
                      )}
                      {row.verdict === 'Selection-Biased' && (
                        <span className="text-[#b07d2b] dark:text-[#fbbf24]">▲ Selection-Biased</span>
                      )}
                      {row.verdict === 'Attenuated' && (
                        <span className="text-[#9f1d35] dark:text-[#f87171]">✖ Attenuated</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Fisher Permutation Placebo Test, Goodman-Bacon Weights & Pre-Trend Power */}
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
            <div>
              <h3 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                In-Space Placebo Permutation Test, Goodman-Bacon Weights &amp; Pre-Trend Power
              </h3>
              <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
                Deterministic {placeboDiag.totalPermutations}-draw Fisher randomization inference, staggered 2×2 cohort decomposition, and Roth (2022) 80% pre-trend MDE
              </p>
            </div>
            <span className="text-[11px] font-mono text-[#0f766e] dark:text-[#34d399]">
              p = {placeboDiag.placeboPValue.toFixed(3)} · RMSPE {placeboDiag.rmspeRatio.toFixed(2)}×
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded border border-[#d6d0c4] dark:border-[#2b2b2b] bg-[#faf8f4] dark:bg-[#1c1c1c]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Fisher Randomization p-Value</div>
              <div
                className={`text-lg font-mono font-bold tabular-nums mt-0.5 ${
                  placeboDiag.placeboPValue <= 0.05
                    ? 'text-[#0f766e] dark:text-[#34d399]'
                    : 'text-[#b07d2b] dark:text-[#fbbf24]'
                }`}
              >
                {placeboDiag.placeboPValue.toFixed(3)}
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                Rank {placeboDiag.rmspeRank} of {placeboDiag.totalPermutations + 1} synthetic placebos
              </div>
            </div>
            <div className="p-3 rounded border border-[#d6d0c4] dark:border-[#2b2b2b] bg-[#faf8f4] dark:bg-[#1c1c1c]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Post / Pre-Notice RMSPE Ratio</div>
              <div className="text-lg font-mono font-bold tabular-nums text-[#1d4e89] dark:text-[#93c5fd] mt-0.5">
                {placeboDiag.rmspeRatio.toFixed(2)}×
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                Abadie et al. synthetic-control ratio
              </div>
            </div>
            <div className="p-3 rounded border border-[#d6d0c4] dark:border-[#2b2b2b] bg-[#faf8f4] dark:bg-[#1c1c1c]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Roth (2022) Pre-Trend 80% MDE</div>
              <div className="text-lg font-mono font-bold tabular-nums text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
                ±{placeboDiag.preTrendMde80.toFixed(3)} log
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                Max |pre-ATT| = {placeboDiag.preTrendMaxAbs.toFixed(3)} ({placeboDiag.preTrendPass ? 'Pass' : 'Warn'})
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Placebo Permutation Histogram SVG */}
            <div className="p-4 rounded border border-[#d6d0c4] dark:border-[#2b2b2b] bg-white dark:bg-[#18181b] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  Placebo Permutation Distribution ({placeboDiag.totalPermutations} Draws)
                </span>
                <span className="font-mono text-[11px] text-[#9f1d35] dark:text-[#f87171]">
                  Actual ATT = {placeboDiag.actualAtt.toFixed(3)}
                </span>
              </div>
              <svg viewBox="0 0 420 150" className="w-full h-auto block">
                <line x1={32} x2={404} y1={122} y2={122} stroke="#cbd5e1" strokeWidth={1} />
                {(() => {
                  const maxCnt = Math.max(1, ...placeboDiag.histogramBins.map((b) => b.count));
                  const barW = 356 / placeboDiag.histogramBins.length;
                  return placeboDiag.histogramBins.map((bin, idx) => {
                    const x = 36 + idx * barW;
                    const h = (bin.count / maxCnt) * 94;
                    return (
                      <g key={idx}>
                        <rect
                          x={x + 2}
                          y={122 - h}
                          width={Math.max(4, barW - 4)}
                          height={Math.max(2, h)}
                          fill={bin.isActualBin ? PUB_COLORS.claret : 'rgba(29, 78, 137, 0.38)'}
                          stroke={bin.isActualBin ? PUB_COLORS.claret : PUB_COLORS.prussian}
                          strokeWidth={0.8}
                        />
                        {idx % 2 === 0 && (
                          <text
                            x={x + barW / 2}
                            y={137}
                            textAnchor="middle"
                            fontSize={8.5}
                            fontFamily="IBM Plex Mono, monospace"
                            fill="#64748b"
                          >
                            {bin.attMid.toFixed(2)}
                          </text>
                        )}
                      </g>
                    );
                  });
                })()}
              </svg>
            </div>

            {/* Goodman-Bacon 2x2 Decomposition */}
            <div className="p-4 rounded border border-[#d6d0c4] dark:border-[#2b2b2b] bg-white dark:bg-[#18181b] space-y-3">
              <div className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Goodman-Bacon (2021) Staggered 2×2 Weight Decomposition
              </div>
              <div className="space-y-3">
                {placeboDiag.baconDecomposition.map((comp) => (
                  <div key={comp.pairLabel} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#27272a] dark:text-[#d4d0c8] font-medium truncate">
                        {comp.pairLabel}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-[#524d46] dark:text-[#a8a298]">
                        {comp.weightPct}% wt · ATT {comp.pairAtt.toFixed(3)}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#ebe6dc] dark:bg-[#262626] rounded-xs overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          width: `${comp.weightPct}%`,
                          backgroundColor:
                            comp.biasDirection === 'contaminated' ? PUB_COLORS.claret : PUB_COLORS.teal,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#645f57] dark:text-[#9c968d] leading-relaxed">
                Telluris Tobit-CF excludes the forbidden late-vs-already-noticed comparison weight above, eliminating negative-weight contamination present in standard TWFE.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
});

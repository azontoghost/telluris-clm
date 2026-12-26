import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { DigitalTwinParams, runDigitalTwin, TwinYearPoint } from '../models/digitalTwin';
import { computeRealOptionsStopping } from '../models/advancedDecisionScience';
import { MathEquation } from './MathEquation';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { Pin, PinOff, RotateCcw, TrendingDown } from 'lucide-react';

interface DigitalTwinModuleProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  presetOverrides?: {
    rainfallDeltaPct?: number;
    remediationCutoffYr?: number;
    controlDecayHazard?: number;
  };
  presetRevision?: number;
  receipt?: string;
  personaMode?: 'research' | 'executive';
  cascadeLinks?: string[];
}

const DEFAULT_PARAMS: DigitalTwinParams = {
  rainfallDeltaPct: 0.2,
  pumpingRateM3Day: 80,
  remediationCutoffYr: 15,
  controlDecayHazard: 0.022,
  mclRatchetRatePctYr: 0.0,
};

export const DigitalTwinModule: React.FC<DigitalTwinModuleProps> = React.memo(({
  site,
  jurisdiction,
  presetOverrides,
  presetRevision = 0,
  receipt,
  personaMode = 'research',
  cascadeLinks = [],
}) => {
  const [params, setParams] = useState<DigitalTwinParams>(DEFAULT_PARAMS);
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const [pinnedBaseline, setPinnedBaseline] = useState<{
    label: string;
    series: TwinYearPoint[];
    peakRisk: number;
  } | null>(null);

  useEffect(() => {
    if (presetRevision > 0 && presetOverrides) {
      setParams((prev) => ({
        ...prev,
        rainfallDeltaPct: presetOverrides.rainfallDeltaPct ?? prev.rainfallDeltaPct,
        remediationCutoffYr: presetOverrides.remediationCutoffYr ?? prev.remediationCutoffYr,
        controlDecayHazard: presetOverrides.controlDecayHazard ?? prev.controlDecayHazard,
      }));
    }
  }, [presetRevision, presetOverrides]);

  const deferredParams = useDeferredValue(params);

  const result = useMemo(
    () => runDigitalTwin(site, jurisdiction, deferredParams),
    [site, jurisdiction, deferredParams]
  );

  const realOptions = useMemo(
    () =>
      computeRealOptionsStopping(
        site,
        jurisdiction,
        deferredParams.rainfallDeltaPct,
        deferredParams.pumpingRateM3Day,
        deferredParams.controlDecayHazard
      ),
    [
      site,
      jurisdiction,
      deferredParams.rainfallDeltaPct,
      deferredParams.pumpingRateM3Day,
      deferredParams.controlDecayHazard,
    ]
  );

  // Monograph Chart 1: 50-Year Breakthrough Envelope
  const W = 760;
  const H1 = 290;
  const pad = { top: 36, right: 28, bottom: 42, left: 62 };
  const plotW = W - pad.left - pad.right;
  const plotH1 = H1 - pad.top - pad.bottom;

  const maxY =
    Math.max(
      result.criterion * 2.2,
      ...result.series.map((s) => Math.max(s.scenarioP90, s.baselineP50))
    ) * 1.1;

  const xYr = (yr: number) => pad.left + (yr / 50) * plotW;
  const yConc = (c: number) => pad.top + ((maxY - c) / Math.max(1e-6, maxY)) * plotH1;

  const fanPath = [
    ...result.series.map(
      (s, i) => `${i === 0 ? 'M' : 'L'} ${xYr(s.year).toFixed(1)} ${yConc(s.scenarioP90).toFixed(1)}`
    ),
    ...[...result.series]
      .reverse()
      .map((s) => `L ${xYr(s.year).toFixed(1)} ${yConc(s.scenarioP10).toFixed(1)}`),
    'Z',
  ].join(' ');

  const scenPath = result.series
    .map(
      (s, i) => `${i === 0 ? 'M' : 'L'} ${xYr(s.year).toFixed(1)} ${yConc(s.scenarioP50).toFixed(1)}`
    )
    .join(' ');

  const basePath = result.series
    .map(
      (s, i) => `${i === 0 ? 'M' : 'L'} ${xYr(s.year).toFixed(1)} ${yConc(s.baselineP50).toFixed(1)}`
    )
    .join(' ');

  const ratchetCritPath = result.series
    .map(
      (s, i) =>
        `${i === 0 ? 'M' : 'L'} ${xYr(s.year).toFixed(1)} ${yConc(s.effectiveCriterion).toFixed(1)}`
    )
    .join(' ');

  // Monograph Chart 2: First-Passage PDF + Stewardship Review Risk
  const H2 = 225;
  const plotH2 = H2 - pad.top - pad.bottom;
  const maxPdf = Math.max(0.05, ...result.series.map((s) => s.arrivalPdf)) * 1.25;
  const yPdf = (p: number) => pad.top + ((maxPdf - p) / maxPdf) * plotH2;
  const yRisk = (r: number) => pad.top + ((100 - r) / 100) * plotH2;

  const riskPath = result.series
    .map(
      (s, i) =>
        `${i === 0 ? 'M' : 'L'} ${xYr(s.year).toFixed(1)} ${yRisk(s.stewardshipRiskScore).toFixed(1)}`
    )
    .join(' ');

  const activePoint =
    hoveredYear !== null && result.series[hoveredYear]
      ? result.series[hoveredYear]
      : result.series[Math.min(50, result.medianArrivalYr ?? 20)];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
      {/* Left Scenario Sweep Rail */}
      <aside className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-5 space-y-6">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
          <div>
            <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              Counterfactual Sweep
            </h2>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
              50-yr horizon · L² err {result.surrogateL2ErrorPct.toFixed(1)}%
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
              <label htmlFor="twin-rain" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Rainfall Multiplier (<MathEquation latex="\mathbf{w}" />)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#b91c1c] dark:text-[#f87171]">
                {params.rainfallDeltaPct >= 0 ? '+' : ''}
                {(params.rainfallDeltaPct * 100).toFixed(0)}%
              </span>
            </div>
            <input
              id="twin-rain"
              type="range"
              min={-0.2}
              max={0.4}
              step={0.05}
              value={params.rainfallDeltaPct}
              onChange={(e) =>
                setParams((p) => ({ ...p, rainfallDeltaPct: parseFloat(e.target.value) }))
              }
              className="sci-slider"
            />
            <div className="flex justify-between text-[11px] font-mono text-[#716b63] dark:text-[#8c867e] mt-1">
              <span>−20% Dry</span>
              <span>0% Base</span>
              <span>+40% Wet</span>
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="twin-pump" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Hydraulic Capture (<MathEquation latex="\mathbf{q}" />)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                {params.pumpingRateM3Day} m³/day
              </span>
            </div>
            <input
              id="twin-pump"
              type="range"
              min={0}
              max={250}
              step={10}
              value={params.pumpingRateM3Day}
              onChange={(e) =>
                setParams((p) => ({ ...p, pumpingRateM3Day: parseInt(e.target.value, 10) }))
              }
              className="sci-slider"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc] mb-1.5">
              Remediation Cutoff Horizon
            </div>
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#e8e3dc] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md">
              {[5, 10, 20, 50].map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setParams((p) => ({ ...p, remediationCutoffYr: yr }))}
                  className={`py-1.5 text-xs font-mono font-medium rounded transition-colors ${
                    params.remediationCutoffYr === yr
                      ? 'bg-[#b91c1c] text-white'
                      : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white'
                  }`}
                >
                  {yr === 50 ? 'Cont.' : `Yr ${yr}`}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="twin-decay" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Institutional Decay Hazard (<MathEquation latex="h_I" />)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                {(params.controlDecayHazard * 100).toFixed(1)}% / yr
              </span>
            </div>
            <input
              id="twin-decay"
              type="range"
              min={0.005}
              max={0.06}
              step={0.002}
              value={params.controlDecayHazard}
              onChange={(e) =>
                setParams((p) => ({ ...p, controlDecayHazard: parseFloat(e.target.value) }))
              }
              className="sci-slider"
            />
            <p className="text-[11px] text-[#645f57] dark:text-[#9c968d] mt-1">
              Annual hazard of institutional memory loss, title turnover, or cap inspection lapse.
            </p>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="twin-ratchet" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Regulatory MCL Ratcheting
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#b91c1c] dark:text-[#f87171]">
                {((params.mclRatchetRatePctYr ?? 0) * 100).toFixed(1)}% / yr
              </span>
            </div>
            <input
              id="twin-ratchet"
              type="range"
              min={0}
              max={0.06}
              step={0.005}
              value={params.mclRatchetRatePctYr ?? 0}
              onChange={(e) =>
                setParams((p) => ({ ...p, mclRatchetRatePctYr: parseFloat(e.target.value) }))
              }
              className="sci-slider"
            />
            <p className="text-[11px] text-[#645f57] dark:text-[#9c968d] mt-1">
              Stochastic statutory threshold tightening (e.g., EPA 4 ppt PFAS MCL drift over 50 yrs).
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-[#cfc8bc] dark:border-[#2a2a2a] space-y-2 text-xs">
          <div className="font-medium text-[#18181b] dark:text-[#f3f1ec]">
            {jurisdiction.reviewHorizonYears}-Year Stewardship Audit Schedule
          </div>
          <div className="flex justify-between text-[#524d46] dark:text-[#a8a298]">
            <span>Next statutory review</span>
            <span className="font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              Year {result.nextReviewYear}
            </span>
          </div>
          <div className="flex justify-between text-[#524d46] dark:text-[#a8a298]">
            <span>Review risk score</span>
            <span className="font-mono tabular-nums font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              {result.nextReviewRiskScore} / 100
            </span>
          </div>
          <div className="flex justify-between text-[#524d46] dark:text-[#a8a298]">
            <span>Peak 50-yr risk</span>
            <span className="font-mono tabular-nums text-[#9f1d35] dark:text-[#f87171] font-semibold">
              {result.peakRiskScore} / 100 (Yr {result.peakRiskYear})
            </span>
          </div>
        </div>
      </aside>

      {/* Right Digital Twin Charts */}
      <div className="space-y-6 min-w-0">
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-5">
          <div className="pb-4 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
            <div className="text-xs text-[#645f57] dark:text-[#9c968d]">
              Model E · Python POD-Galerkin / Neural Operator Surrogate · scenario_curves.parquet
            </div>
            <h1 className="text-xl font-bold text-[#18181b] dark:text-[#f3f1ec] mt-1">
              Surrogate-Coupled 50-Year Stewardship Digital Twin
            </h1>
            {cascadeLinks.length > 0 && (
              <div className="mt-2.5 text-[11px] font-mono text-[#0f766e] dark:text-[#34d399] bg-[#eef5f3] dark:bg-[#11221e] border border-[#b7dad2] dark:border-[#1e3d36] rounded px-3 py-1.5">
                Upstream Cascade Linked: {cascadeLinks.join(' · ')}
              </div>
            )}
          </div>

          {personaMode === 'executive' ? (
            <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#f8f5ef] dark:bg-[#141414] text-xs text-[#3f3f46] dark:text-[#d4d0c8] leading-relaxed">
              <strong className="text-[#18181b] dark:text-white">Executive Stewardship Summary:</strong>{' '}
              Median receptor plume breakthrough is{' '}
              <strong className="font-mono">
                {result.medianArrivalYr !== null ? `Year ${result.medianArrivalYr}` : '> 50 years'}
              </strong>{' '}
              (50-yr breach probability {(result.probExceedWithin50Yr * 100).toFixed(0)}%).{' '}
              {realOptions.recommendedAction}
            </div>
          ) : (
            <MathEquation
              displayMode
              equationNumber="(6)"
              label="Surrogate First-Passage Arrival & Institutional-Control Survival Coupling"
              latex="T_{\text{arrive}} = \inf\!\left\{t \ge 0 : \hat{u}_\theta(\mathbf{s}_{\text{rec}}, t;\, \mathbf{q}, \mathbf{w}) \ge C_{\text{crit}}\right\}, \qquad S_I(t) = \exp\!\left(-\int_0^t h_I(\tau)\,d\tau\right)"
            />
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-1">
            <div>
              <div className="text-xs text-[#645f57] dark:text-[#9c968d]">Median First-Passage</div>
              <div className="mt-1 flex items-baseline">
                <span className="text-2xl font-mono font-semibold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                  {result.medianArrivalYr !== null ? `Yr ${result.medianArrivalYr}` : '> 50 yr'}
                </span>
              </div>
              <div className="text-xs font-mono text-[#645f57] dark:text-[#9c968d] mt-1">
                Baseline: Yr {result.baselineMedianArrivalYr.toFixed(1)}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#645f57] dark:text-[#9c968d]">5th-Pct Early Arrival</div>
              <div className="mt-1 flex items-baseline">
                <span className="text-2xl font-mono font-semibold tabular-nums text-[#b07d2b] dark:text-[#fbbf24]">
                  {result.p05EarlyArrivalYr !== null ? `Yr ${result.p05EarlyArrivalYr}` : '> 50 yr'}
                </span>
              </div>
              <div className="text-xs text-[#645f57] dark:text-[#9c968d] mt-1">Tail worst-case breakthrough</div>
            </div>

            <div>
              <div className="text-xs text-[#645f57] dark:text-[#9c968d]">P(Arrival ≤ 50 Yr)</div>
              <div className="mt-1 flex items-baseline">
                <span
                  className={`text-2xl font-mono font-semibold tabular-nums ${
                    result.probExceedWithin50Yr > 0.7
                      ? 'text-[#9f1d35] dark:text-[#f87171]'
                      : result.probExceedWithin50Yr > 0.35
                      ? 'text-[#b07d2b] dark:text-[#fbbf24]'
                      : 'text-[#0f766e] dark:text-[#34d399]'
                  }`}
                >
                  {(result.probExceedWithin50Yr * 100).toFixed(1)}%
                </span>
              </div>
              <div className="text-xs font-mono text-[#645f57] dark:text-[#9c968d] mt-1">
                C_crit = {result.criterion.toFixed(3)} {site.gwUnit}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#645f57] dark:text-[#9c968d]">Control Survival at Yr 30</div>
              <div className="mt-1 flex items-baseline">
                <span className="text-2xl font-mono font-semibold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                  {(result.series[30].controlSurvival * 100).toFixed(0)}%
                </span>
              </div>
              <div className="text-xs font-mono text-[#645f57] dark:text-[#9c968d] mt-1">
                h_I = {(params.controlDecayHazard * 100).toFixed(1)}%/yr
              </div>
            </div>
          </div>
        </section>

        {/* Publication Figure 1: Counterfactual Envelope */}
        <EditorialFigure
          kicker={`TELLURIS CLM · SURROGATE STEWARDSHIP TWIN · ${site.code}`}
          title="Counterfactual Receptor Breakthrough & 50-Year Institutional Decay"
          subtitle={`POD-Galerkin reduced-order surrogate (rainfall ${params.rainfallDeltaPct >= 0 ? '+' : ''}${(params.rainfallDeltaPct * 100).toFixed(0)}%, pumping ${params.pumpingRateM3Day} m³/d, cutoff Yr ${params.remediationCutoffYr}) anchored to 3D MODFLOW checkpoints.`}
          sourceNote={`Source: Telluris CLM Stewardship Digital Twin (${site.code} · ${jurisdiction.shortName})`}
          methodNote={`Surrogate L² checkpoint error: ${result.surrogateL2ErrorPct.toFixed(1)}% · ${jurisdiction.reviewHorizonYears}-yr statutory review cycle`}
          exportFilename={`fig_digital_twin_${site.code.toLowerCase()}`}
          receipt={receipt}
          toolbarRight={
            <button
              type="button"
              onClick={() =>
                setPinnedBaseline((prev) =>
                  prev
                    ? null
                    : {
                        label: `Rain ${params.rainfallDeltaPct >= 0 ? '+' : ''}${(params.rainfallDeltaPct * 100).toFixed(0)}%, Cutoff Yr ${params.remediationCutoffYr}`,
                        series: result.series,
                        peakRisk: result.peakRiskScore,
                      }
                )
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded transition-colors whitespace-nowrap shrink-0 ${
                pinnedBaseline
                  ? 'bg-[#0f172a] text-white border-[#0f172a]'
                  : 'text-[#0f172a] bg-[#f9f8f4] hover:bg-[#f1eee6] border-[#d6d3cb]'
              }`}
            >
              {pinnedBaseline ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5 text-[#9a7332]" />}
              {pinnedBaseline ? 'Clear Pin' : 'Pin Scenario'}
            </button>
          }
        >
          <div className="space-y-6">
            {/* Panel A: Concentration Envelope */}
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${W} ${H1}`}
                className="w-full h-auto min-w-[580px] select-none cursor-crosshair"
                onMouseLeave={() => setHoveredYear(null)}
              >
                <text
                  x={pad.left}
                  y={16}
                  className="font-editorial font-bold text-[12px]"
                  fill={PUB_COLORS.obsidian}
                >
                  A. Counterfactual Receptor Concentration Trajectory ({site.analyte}, {site.gwUnit})
                </text>

                {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                  const val = f * maxY;
                  const y = yConc(val);
                  return (
                    <g key={f}>
                      <line
                        x1={pad.left}
                        y1={y}
                        x2={W - pad.right}
                        y2={y}
                        stroke={PUB_COLORS.grid}
                        strokeWidth={0.7}
                        strokeDasharray="2.5 2.5"
                      />
                      <text
                        x={pad.left - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill={PUB_COLORS.footer}
                        className="font-mono text-[10px]"
                      >
                        {val.toFixed(val < 1 ? 2 : 1)}
                      </text>
                    </g>
                  );
                })}

                {/* Left & Bottom Spines Only */}
                <line x1={pad.left} y1={pad.top} x2={pad.left} y2={H1 - pad.bottom} stroke={PUB_COLORS.spine} strokeWidth={0.85} />
                <line x1={pad.left} y1={H1 - pad.bottom} x2={W - pad.right} y2={H1 - pad.bottom} stroke={PUB_COLORS.spine} strokeWidth={0.85} />

                {/* Criterion Reference Line with Opaque White Halo Pill */}
                <line
                  x1={pad.left}
                  y1={yConc(result.criterion)}
                  x2={W - pad.right}
                  y2={yConc(result.criterion)}
                  stroke={PUB_COLORS.claret}
                  strokeWidth={1.25}
                  strokeDasharray="5 3"
                />
                <rect
                  x={W - pad.right - 134}
                  y={yConc(result.criterion) - 20}
                  width={130}
                  height={16}
                  rx={2}
                  fill="#ffffff"
                  stroke={PUB_COLORS.claret}
                  strokeWidth={0.75}
                />
                {(params.mclRatchetRatePctYr ?? 0) > 0 && (
                  <path
                    d={ratchetCritPath}
                    fill="none"
                    stroke={PUB_COLORS.terracotta}
                    strokeWidth={1.6}
                    strokeDasharray="3 2"
                  />
                )}
                <text
                  x={W - pad.right - 69}
                  y={yConc(result.criterion) - 9}
                  textAnchor="middle"
                  fill={PUB_COLORS.claret}
                  className="font-mono text-[9.5px] font-semibold"
                >
                  C_crit = {result.criterion.toFixed(3)} {site.gwUnit}
                </text>

                {/* Remediation Cutoff Vertical Marker */}
                {params.remediationCutoffYr < 50 && (
                  <g>
                    <line
                      x1={xYr(params.remediationCutoffYr)}
                      y1={pad.top}
                      x2={xYr(params.remediationCutoffYr)}
                      y2={H1 - pad.bottom}
                      stroke={PUB_COLORS.hairlineGold}
                      strokeWidth={1.1}
                      strokeDasharray="4 3"
                    />
                    <rect
                      x={xYr(params.remediationCutoffYr) + 6}
                      y={pad.top + 4}
                      width={116}
                      height={17}
                      rx={2}
                      fill="#ffffff"
                      stroke={PUB_COLORS.hairlineGold}
                      strokeWidth={0.75}
                    />
                    <text
                      x={xYr(params.remediationCutoffYr) + 64}
                      y={pad.top + 15.5}
                      textAnchor="middle"
                      fill={PUB_COLORS.kickerGold}
                      className="font-mono text-[9.5px] font-semibold"
                    >
                      Cutoff (Yr {params.remediationCutoffYr})
                    </text>
                  </g>
                )}

                {/* Uncertainty Fan & Trajectories */}
                <path d={fanPath} fill={PUB_COLORS.prussian} opacity={0.13} />
                <path d={basePath} fill="none" stroke={PUB_COLORS.terracotta} strokeWidth={1.6} strokeDasharray="5 3.5" />
                {pinnedBaseline && (
                  <path
                    d={pinnedBaseline.series
                      .map(
                        (s, i) =>
                          `${i === 0 ? 'M' : 'L'} ${xYr(s.year).toFixed(1)} ${yConc(s.scenarioP50).toFixed(1)}`
                      )
                      .join(' ')}
                    fill="none"
                    stroke={PUB_COLORS.plum}
                    strokeWidth={2.0}
                    strokeDasharray="6 3"
                  />
                )}
                <path d={scenPath} fill="none" stroke={PUB_COLORS.prussian} strokeWidth={2.3} />

                {/* 3D MODFLOW High-Fidelity Anchors */}
                {result.series.map(
                  (s) =>
                    s.checkpointVal !== null && (
                      <rect
                        key={`cp-${s.year}`}
                        x={xYr(s.year) - 4}
                        y={yConc(s.checkpointVal) - 4}
                        width={8}
                        height={8}
                        fill="#ffffff"
                        stroke={PUB_COLORS.obsidian}
                        strokeWidth={1.8}
                        transform={`rotate(45 ${xYr(s.year)} ${yConc(s.checkpointVal)})`}
                      />
                    )
                )}

                <line
                  x1={xYr(activePoint.year)}
                  y1={pad.top}
                  x2={xYr(activePoint.year)}
                  y2={H1 - pad.bottom}
                  stroke={PUB_COLORS.prussian}
                  opacity={0.4}
                />

                {result.series.map((s) => (
                  <rect
                    key={`hov-${s.year}`}
                    x={xYr(s.year) - plotW / 100}
                    y={pad.top}
                    width={plotW / 50}
                    height={plotH1}
                    fill="transparent"
                    onMouseEnter={() => setHoveredYear(s.year)}
                  />
                ))}

                {/* White Framed Legend Box */}
                <g transform={`translate(${pad.left + 12}, ${pad.top + 6})`}>
                  <rect
                    width={194}
                    height={54}
                    rx={3}
                    fill="#ffffff"
                    stroke={PUB_COLORS.alabasterBorder}
                    strokeWidth={0.9}
                  />
                  <g transform="translate(10, 14)">
                    <line x1={0} y1={0} x2={16} y2={0} stroke={PUB_COLORS.prussian} strokeWidth={2.2} />
                    <text x={24} y={3.5} fill={PUB_COLORS.obsidian} className="text-[10px] font-medium">
                      Active Scenario (P10–P90)
                    </text>
                  </g>
                  <g transform="translate(10, 29)">
                    <line x1={0} y1={0} x2={16} y2={0} stroke={PUB_COLORS.terracotta} strokeWidth={1.6} strokeDasharray="4 2.5" />
                    <text x={24} y={3.5} fill={PUB_COLORS.subtitle} className="text-[10px]">
                      Baseline Reference Curve
                    </text>
                  </g>
                  <g transform="translate(10, 44)">
                    <rect x={4} y={-4} width={7} height={7} fill="#ffffff" stroke={PUB_COLORS.obsidian} strokeWidth={1.6} transform="rotate(45 7.5 -0.5)" />
                    <text x={24} y={3.5} fill={PUB_COLORS.subtitle} className="text-[10px]">
                      3D MODFLOW Checkpoints
                    </text>
                  </g>
                </g>

                {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50].map((yr) => (
                  <text
                    key={yr}
                    x={xYr(yr)}
                    y={H1 - pad.bottom + 16}
                    textAnchor="middle"
                    fill={PUB_COLORS.footer}
                    className="font-mono text-[10px]"
                  >
                    Yr {yr}
                  </text>
                ))}
              </svg>
            </div>

            {/* Alabaster Crosshair Telemetry Dock */}
            <div className="px-4 py-2.5 rounded border border-[#d6d3cb] bg-[#f9f8f4] flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-[#0f172a]">
              <div>
                Stewardship Year <strong>{activePoint.year}</strong>
                <span className="mx-2 text-[#cbd5e1]">|</span>
                <span style={{ color: PUB_COLORS.prussian }}>
                  Receptor P50: <strong>{activePoint.scenarioP50.toFixed(3)} {site.gwUnit}</strong>
                </span>{' '}
                <span className="text-[#64748b]">
                  [{activePoint.scenarioP10.toFixed(3)}, {activePoint.scenarioP90.toFixed(3)}]
                </span>
              </div>
              <div>
                Frontier Vel: <strong>{activePoint.frontierVelocityMYr.toFixed(1)} m/yr</strong>
                <span className="mx-2 text-[#cbd5e1]">|</span>
                Review Score: <strong style={{ color: PUB_COLORS.claret }}>{activePoint.stewardshipRiskScore}/100</strong>
                {pinnedBaseline && (
                  <>
                    <span className="mx-2 text-[#cbd5e1]">|</span>
                    <span style={{ color: PUB_COLORS.plum }}>
                      vs Pin ({pinnedBaseline.label}): ΔPeak{' '}
                      <strong>
                        {result.peakRiskScore - pinnedBaseline.peakRisk >= 0 ? '+' : ''}
                        {result.peakRiskScore - pinnedBaseline.peakRisk}
                      </strong>
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Panel B: First-Passage PDF + 5-Year Review Risk Score */}
            <div className="pt-4 border-t border-[#e2e8f0] w-full overflow-x-auto">
              <svg viewBox={`0 0 ${W} ${H2}`} className="w-full h-auto min-w-[580px] select-none">
                <text
                  x={pad.left}
                  y={16}
                  className="font-editorial font-bold text-[12px]"
                  fill={PUB_COLORS.obsidian}
                >
                  B. First-Passage Arrival Density P(T_arrive = t) &amp; {jurisdiction.reviewHorizonYears}-Year Review Risk Score
                </text>

                {[0, 25, 50, 75, 100].map((tick) => (
                  <g key={tick}>
                    <line
                      x1={pad.left}
                      y1={yRisk(tick)}
                      x2={W - pad.right}
                      y2={yRisk(tick)}
                      stroke={PUB_COLORS.grid}
                      strokeWidth={0.7}
                    />
                    <text
                      x={pad.left - 8}
                      y={yRisk(tick) + 4}
                      textAnchor="end"
                      fill={PUB_COLORS.footer}
                      className="font-mono text-[10px]"
                    >
                      {tick}
                    </text>
                  </g>
                ))}

                <line x1={pad.left} y1={pad.top} x2={pad.left} y2={H2 - pad.bottom} stroke={PUB_COLORS.spine} strokeWidth={0.85} />
                <line x1={pad.left} y1={H2 - pad.bottom} x2={W - pad.right} y2={H2 - pad.bottom} stroke={PUB_COLORS.spine} strokeWidth={0.85} />

                {result.series.map((s) => {
                  const barH = H2 - pad.bottom - yPdf(s.arrivalPdf);
                  return (
                    <rect
                      key={`pdf-${s.year}`}
                      x={xYr(s.year) - 4}
                      y={yPdf(s.arrivalPdf)}
                      width={8}
                      height={Math.max(0, barH)}
                      fill={PUB_COLORS.teal}
                      opacity={0.35}
                    />
                  );
                })}

                <path d={riskPath} fill="none" stroke={PUB_COLORS.claret} strokeWidth={2.2} />

                {result.series
                  .filter((s) => s.isReviewYear)
                  .map((s) => (
                    <circle
                      key={`rev-${s.year}`}
                      cx={xYr(s.year)}
                      cy={yRisk(s.stewardshipRiskScore)}
                      r={4}
                      fill="#ffffff"
                      stroke={PUB_COLORS.claret}
                      strokeWidth={1.8}
                    />
                  ))}

                {[0, 10, 20, 30, 40, 50].map((yr) => (
                  <text
                    key={yr}
                    x={xYr(yr)}
                    y={H2 - pad.bottom + 16}
                    textAnchor="middle"
                    fill={PUB_COLORS.footer}
                    className="font-mono text-[10px]"
                  >
                    Yr {yr}
                  </text>
                ))}
              </svg>
            </div>
          </div>
        </EditorialFigure>

        {/* Real-Options Optimal Pump-and-Treat Stopping Boundary */}
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9a7332] flex items-center gap-1.5">
                <TrendingDown className="w-3.5 h-3.5" />
                Real-Options Optimal Stopping Valuation (4.5% Real Discount Rate)
              </div>
              <h3 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
                Pump-and-Treat Termination Option vs. Statutory Breakthrough Liability
              </h3>
            </div>
            <button
              type="button"
              onClick={() =>
                setParams((p) => ({
                  ...p,
                  remediationCutoffYr: realOptions.optimalCutoffYr,
                }))
              }
              className="px-3 py-1.5 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] rounded transition-colors whitespace-nowrap"
            >
              Apply Optimal Cutoff (Yr {realOptions.optimalCutoffYr === 50 ? 'Cont.' : realOptions.optimalCutoffYr})
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
              <div className="text-[#645f57] dark:text-[#9c968d]">Optimal Cutoff t*</div>
              <div className="font-mono text-lg font-bold text-[#0f766e] dark:text-[#34d399] mt-0.5">
                {realOptions.optimalCutoffYr >= 50 ? 'Continuous' : `Year ${realOptions.optimalCutoffYr}`}
              </div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
              <div className="text-[#645f57] dark:text-[#9c968d]">Optimal Total NPV</div>
              <div className="font-mono text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
                {realOptions.npvOptimalK.toFixed(0)}k {jurisdiction.currency}
              </div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
              <div className="text-[#645f57] dark:text-[#9c968d]">50-Yr Continuous NPV</div>
              <div className="font-mono text-lg font-bold text-[#524d46] dark:text-[#a8a298] mt-0.5">
                {realOptions.npvContinuousPumpK.toFixed(0)}k {jurisdiction.currency}
              </div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
              <div className="text-[#645f57] dark:text-[#9c968d]">Flexibility Option Value</div>
              <div className="font-mono text-lg font-bold text-[#b91c1c] dark:text-[#f87171] mt-0.5">
                +{realOptions.optionValueK.toFixed(0)}k {jurisdiction.currency}
              </div>
            </div>
          </div>
          <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed">
            {realOptions.recommendedAction}
          </p>
        </section>
      </div>
    </div>
  );
});

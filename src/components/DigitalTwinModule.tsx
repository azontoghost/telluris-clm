import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { DigitalTwinParams, runDigitalTwin, TwinYearPoint } from '../models/digitalTwin';
import { computeRealOptionsStopping } from '../models/advancedDecisionScience';
import { runSobolSensitivity } from '../models/sobolAndDecayChain';
import {
  DECAY_CHAIN_PRESETS,
  DecayChainPresetId,
  defaultDecayChainForSite,
  solveMultiSpeciesDecayChain,
} from '../models/decayChainModel';
import { MathEquation } from './MathEquation';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { FormulaInspectorCard } from './FormulaInspectorCard';
import { computeSurfaceWaterEra } from '../models/mnaRedoxEraGantt';
import { BarChart3, FlaskConical, Pause, Pin, PinOff, Play, RotateCcw, TrendingDown } from 'lucide-react';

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
  onOpenFieldRisk?: (tab: 'mna' | 'redox' | 'era' | 'gantt') => void;
  onOpenRemediationDesign?: (tab?: 'pt' | 'napl' | 'pfas' | 'sve') => void;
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
  onOpenFieldRisk,
  onOpenRemediationDesign,
}) => {
  const [params, setParams] = useState<DigitalTwinParams>(DEFAULT_PARAMS);
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const [playbackYear, setPlaybackYear] = useState<number>(15);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2>(1);
  const [sobolSamples, setSobolSamples] = useState<32 | 64 | 128>(64);
  const [hoveredSobolIdx, setHoveredSobolIdx] = useState<number | null>(null);
  const [decayChainId, setDecayChainId] = useState<DecayChainPresetId>(() =>
    defaultDecayChainForSite(site)
  );
  const [decayParentUgL, setDecayParentUgL] = useState<number>(
    () => DECAY_CHAIN_PRESETS[defaultDecayChainForSite(site)].defaults.initialParentUgL
  );
  const [decayK4Yr, setDecayK4Yr] = useState<number>(
    () => DECAY_CHAIN_PRESETS[defaultDecayChainForSite(site)].defaults.k4Yr
  );
  const [hoveredDecayYr, setHoveredDecayYr] = useState<number | null>(null);
  const [pinnedBaseline, setPinnedBaseline] = useState<{
    label: string;
    series: TwinYearPoint[];
    peakRisk: number;
  } | null>(null);

  useEffect(() => {
    const nextChain = defaultDecayChainForSite(site);
    setDecayChainId(nextChain);
    setDecayParentUgL(DECAY_CHAIN_PRESETS[nextChain].defaults.initialParentUgL);
    setDecayK4Yr(DECAY_CHAIN_PRESETS[nextChain].defaults.k4Yr);
  }, [site]);

  const decayResult = useMemo(() => {
    const presetDefaults = DECAY_CHAIN_PRESETS[decayChainId].defaults;
    return solveMultiSpeciesDecayChain({
      chainId: decayChainId,
      initialParentUgL: decayParentUgL,
      k1Yr: presetDefaults.k1Yr,
      k2Yr: presetDefaults.k2Yr,
      k3Yr: presetDefaults.k3Yr,
      k4Yr: decayK4Yr,
      horizonYears: 30,
    });
  }, [decayChainId, decayParentUgL, decayK4Yr]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setPlaybackYear((yr) => (yr >= 50 ? 0 : yr + 1));
    }, Math.round(160 / playbackSpeed));
    return () => window.clearInterval(timer);
  }, [isPlaying, playbackSpeed]);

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

  const sobolResult = useMemo(
    () => runSobolSensitivity(site, jurisdiction, sobolSamples),
    [site, jurisdiction, sobolSamples]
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
      : result.series[Math.min(50, Math.max(0, playbackYear))] ??
        result.series[Math.min(50, result.medianArrivalYr ?? 20)];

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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <FormulaInspectorCard
              label="Median First-Passage"
              value={result.medianArrivalYr !== null ? `Yr ${result.medianArrivalYr}` : '> 50 yr'}
              sublabel={`Baseline: Yr ${result.baselineMedianArrivalYr.toFixed(1)}`}
              formulaExpr="T_{\mathrm{arrive}} = \inf\!\left\{\, t \ge 0 : u_{P50}(\mathbf{s}_{\mathrm{rec}}, t) \ge C_{\mathrm{crit}}(t) \,\right\}"
              equationNumber="(E.1)"
              inputs={[
                { symbol: '\\Delta P', label: 'Recharge Shift', value: `${params.rainfallDeltaPct >= 0 ? '+' : ''}${(params.rainfallDeltaPct * 100).toFixed(0)}%` },
                { symbol: 'Q_{\\mathrm{pump}}', label: 'Extraction', value: `${params.pumpingRateM3Day} m³/d` },
              ]}
              sensitivityDriver="Climate recharge delta & pump cutoff year"
              sourceModel="Model E · POD Surrogate"
            />
            <FormulaInspectorCard
              label="5th-Pct Early Arrival"
              value={result.p05EarlyArrivalYr !== null ? `Yr ${result.p05EarlyArrivalYr}` : '> 50 yr'}
              sublabel="Tail worst-case breakthrough"
              valueClassName="text-[#b07d2b] dark:text-[#fbbf24]"
              formulaExpr="T_{05} = \inf\!\left\{\, t \ge 0 : u_{P90}(\mathbf{s}_{\mathrm{rec}}, t) \ge C_{\mathrm{crit}}(t) \,\right\}"
              equationNumber="(E.2)"
              inputs={[
                { symbol: 't_{\\mathrm{cut}}', label: 'Remedy Cutoff', value: `Yr ${params.remediationCutoffYr}` },
                { symbol: 'L^2_{\\mathrm{err}}', label: 'Surrogate Fit', value: `${result.surrogateL2ErrorPct.toFixed(1)}%` },
              ]}
              sensitivityDriver="Preferential high-K velocity tail"
              sourceModel="Uncertainty Envelope"
            />
            <FormulaInspectorCard
              label="P(Arrival ≤ 50 Yr)"
              value={`${(result.probExceedWithin50Yr * 100).toFixed(1)}%`}
              sublabel={`C_crit = ${result.criterion.toFixed(3)} ${site.gwUnit}`}
              valueClassName={
                result.probExceedWithin50Yr > 0.7
                  ? 'text-[#9f1d35] dark:text-[#f87171]'
                  : result.probExceedWithin50Yr > 0.35
                  ? 'text-[#b07d2b] dark:text-[#fbbf24]'
                  : 'text-[#0f766e] dark:text-[#34d399]'
              }
              formulaExpr="P_{50} = \Phi\!\left(\frac{\ln u_{\mathrm{peak}} - \ln C_{\mathrm{crit}}}{\sigma_{\ln}}\right)"
              equationNumber="(E.3)"
              inputs={[
                { symbol: 'C_{\\mathrm{crit}}', label: 'GW Trigger', value: `${result.criterion.toFixed(3)} ${site.gwUnit}` },
                { symbol: 'r_{\\mathrm{MCL}}', label: 'MCL Ratchet', value: `${(params.mclRatchetRatePctYr ?? 0).toFixed(1)}%/yr` },
              ]}
              sensitivityDriver="Regulatory criterion & plume rebound"
              sourceModel="First-Passage Prob"
            />
            <FormulaInspectorCard
              label="Control Survival at Yr 30"
              value={`${(result.series[30].controlSurvival * 100).toFixed(0)}%`}
              sublabel={`h_I = ${(params.controlDecayHazard * 100).toFixed(1)}%/yr`}
              formulaExpr="S_I(30) = \exp\!\left(-30 \, h_I\right)"
              equationNumber="(E.4)"
              inputs={[
                { symbol: 'h_I', label: 'Decay Hazard', value: `${(params.controlDecayHazard * 100).toFixed(2)}%/yr` },
                { symbol: 'T_{\\mathrm{rev}}', label: 'Audit Cycle', value: `${jurisdiction.reviewHorizonYears} yr` },
              ]}
              sensitivityDriver="Institutional cap & covenant maintenance"
              sourceModel="Stewardship Hazard"
            />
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
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const sx = ((e.clientX - rect.left) / rect.width) * W;
                  const frac = Math.max(0, Math.min(1, (sx - pad.left) / (W - pad.left - pad.right)));
                  setHoveredYear(Math.round(frac * 50));
                }}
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

                {/* Synchronized Playhead / Hover Crosshair on Panel A */}
                <line
                  x1={xYr(activePoint.year)}
                  y1={pad.top}
                  x2={xYr(activePoint.year)}
                  y2={H1 - pad.bottom}
                  stroke={isPlaying ? PUB_COLORS.claret : PUB_COLORS.prussian}
                  strokeWidth={1.3}
                  strokeDasharray={isPlaying ? undefined : '3 2'}
                  opacity={0.75}
                />
                <circle
                  cx={xYr(activePoint.year)}
                  cy={yConc(activePoint.scenarioP50)}
                  r={4.5}
                  fill="#ffffff"
                  stroke={isPlaying ? PUB_COLORS.claret : PUB_COLORS.prussian}
                  strokeWidth={2.2}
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
                    onMouseLeave={() => setHoveredYear(null)}
                    onClick={() => {
                      setIsPlaying(false);
                      setPlaybackYear(s.year);
                    }}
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

                {/* Interactive Crosshair & Floating Coordinate HUD */}
                {hoveredYear !== null && result.series[hoveredYear] && (() => {
                  const pt = result.series[hoveredYear];
                  const hx = xYr(pt.year);
                  const hy = yConc(pt.scenarioP50);
                  const bx = Math.min(W - pad.right - 186, Math.max(pad.left + 8, hx + 10));
                  const by = Math.max(pad.top + 6, hy - 34);
                  return (
                    <g pointerEvents="none">
                      <line x1={hx} y1={pad.top} x2={hx} y2={H1 - pad.bottom} stroke={PUB_COLORS.prussian} strokeWidth={1.1} strokeDasharray="3 2" opacity={0.75} />
                      <line x1={pad.left} y1={hy} x2={W - pad.right} y2={hy} stroke={PUB_COLORS.prussian} strokeWidth={1} strokeDasharray="3 2" opacity={0.65} />
                      <circle cx={hx} cy={hy} r={4.5} fill={PUB_COLORS.claret} stroke="#ffffff" strokeWidth={1.5} />
                      <rect x={bx} y={by} width={180} height={24} rx={2} fill="#18181b" fillOpacity={0.92} />
                      <text x={bx + 90} y={by + 15} textAnchor="middle" fill="#ffffff" className="font-mono text-[9.5px]">
                        Yr {pt.year} · P50 {pt.scenarioP50.toFixed(2)} {site.gwUnit} (P90 {pt.scenarioP90.toFixed(2)})
                      </text>
                    </g>
                  );
                })()}
              </svg>
            </div>

            {/* Animated 50-Year Plume Playback Scrubber + Crosshair Telemetry Dock */}
            <div className="px-4 py-3 rounded border border-[#d6d3cb] bg-[#f9f8f4] space-y-2.5 text-xs font-mono tabular-nums text-[#0f172a]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-sans font-semibold border transition-colors ${
                      isPlaying
                        ? 'bg-[#9f1d35] text-white border-[#9f1d35]'
                        : 'bg-white text-[#0f172a] border-[#d6d3cb] hover:border-[#9f1d35]'
                    }`}
                  >
                    {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    {isPlaying ? 'Pause' : 'Play 50-Yr'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlaybackSpeed((s) => (s === 1 ? 2 : 1))}
                    className="px-2 py-1 rounded text-[11px] font-mono bg-white border border-[#d6d3cb] text-[#475569] hover:text-[#0f172a]"
                    title="Toggle playback speed"
                  >
                    {playbackSpeed}×
                  </button>
                  <span className="text-[11px] font-semibold text-[#0f172a]">
                    Yr {String(activePoint.year).padStart(2, '0')} / 50
                  </span>
                </div>

                <div className="flex-1 min-w-[160px] max-w-sm flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={1}
                    value={activePoint.year}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setHoveredYear(null);
                      setPlaybackYear(parseInt(e.target.value, 10));
                    }}
                    aria-label="50-year stewardship timeline scrubber"
                    className="sci-slider"
                  />
                </div>

                <div className="text-[11px] font-sans">
                  {activePoint.year <= params.remediationCutoffYr ? (
                    <span className="font-semibold text-[#0f766e]">Active Pumping Regime</span>
                  ) : (
                    <span className="font-semibold text-[#b07d2b]">Post-Cutoff Attenuation</span>
                  )}
                  <span className="mx-1.5 text-[#cbd5e1]">·</span>
                  {activePoint.scenarioP50 >= activePoint.effectiveCriterion ? (
                    <span className="font-semibold text-[#9f1d35]">Above C_crit</span>
                  ) : (
                    <span className="font-semibold text-[#0f766e]">Compliant</span>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div>
                  Stewardship Year <strong>{activePoint.year}</strong>
                  <span className="mx-2 text-[#cbd5e1]">|</span>
                  <span style={{ color: PUB_COLORS.prussian }}>
                    Receptor P50: <strong>{activePoint.scenarioP50.toFixed(3)} {site.gwUnit}</strong>
                  </span>{' '}
                  <span className="text-[#64748b]">
                    [{activePoint.scenarioP10.toFixed(3)}, {activePoint.scenarioP90.toFixed(3)}]
                  </span>
                  <span className="mx-2 text-[#cbd5e1]">|</span>
                  <span className="text-[#475569]">
                    Eff. C_crit: <strong>{activePoint.effectiveCriterion.toFixed(3)}</strong>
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

                {/* Synchronized Crosshair on Panel B */}
                <line
                  x1={xYr(activePoint.year)}
                  y1={pad.top}
                  x2={xYr(activePoint.year)}
                  y2={H2 - pad.bottom}
                  stroke={isPlaying ? PUB_COLORS.claret : PUB_COLORS.prussian}
                  strokeWidth={1.3}
                  strokeDasharray={isPlaying ? undefined : '3 2'}
                  opacity={0.75}
                />
                <circle
                  cx={xYr(activePoint.year)}
                  cy={yRisk(activePoint.stewardshipRiskScore)}
                  r={4.5}
                  fill="#ffffff"
                  stroke={PUB_COLORS.claret}
                  strokeWidth={2.2}
                />

                {result.series.map((s) => (
                  <rect
                    key={`hov-b-${s.year}`}
                    x={xYr(s.year) - plotW / 100}
                    y={pad.top}
                    width={plotW / 50}
                    height={plotH2}
                    fill="transparent"
                    onMouseEnter={() => setHoveredYear(s.year)}
                    onMouseLeave={() => setHoveredYear(null)}
                    onClick={() => {
                      setIsPlaying(false);
                      setPlaybackYear(s.year);
                    }}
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
          <div className="space-y-2 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9a7332] flex items-center gap-1.5">
                <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                Real-Options Optimal Stopping Valuation (4.5% Real Discount Rate)
              </div>
              <button
                type="button"
                onClick={() =>
                  setParams((p) => ({
                    ...p,
                    remediationCutoffYr: realOptions.optimalCutoffYr,
                  }))
                }
                className="px-3 py-1.5 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] rounded transition-colors whitespace-nowrap shrink-0"
              >
                Apply Optimal Cutoff (Yr {realOptions.optimalCutoffYr === 50 ? 'Cont.' : realOptions.optimalCutoffYr})
              </button>
            </div>
            <h3 className="w-full text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              Pump-and-Treat Termination Option vs. Statutory Breakthrough Liability
            </h3>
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

        {/* Saltelli / Sobol Variance-Based Global Sensitivity Decomposition */}
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-5 space-y-4">
          <div className="space-y-2 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9a7332] flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                Saltelli / Sobol Global Variance Sensitivity (50-Yr Exceedance)
              </div>
              <div className="inline-flex items-center p-0.5 bg-[#e8e3dc] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded shrink-0">
                {([32, 64, 128] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSobolSamples(n)}
                    className={`px-2 py-1 text-[11px] font-mono rounded-xs ${
                      sobolSamples === n
                        ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f]'
                        : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                    }`}
                  >
                    N={n}
                  </button>
                ))}
              </div>
            </div>
            <h3 className="w-full text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              First-Order Main Effect (Sᵢ) vs. Total-Effect Interaction Index (S_Ti)
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
              <div className="text-[#645f57] dark:text-[#9c968d]">Dominant Stewardship Driver</div>
              <div className="font-semibold text-sm text-[#9f1d35] dark:text-[#f87171] mt-0.5">
                {sobolResult.dominantDriver}
              </div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
              <div className="text-[#645f57] dark:text-[#9c968d]">Ensemble 50-Yr Breach Mean</div>
              <div className="font-mono text-sm font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5 tabular-nums">
                {(sobolResult.meanExceedancePct * 100).toFixed(1)}% ± {(sobolResult.stdExceedancePct * 100).toFixed(1)} pp
              </div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
              <div className="text-[#645f57] dark:text-[#9c968d]">Saltelli Evaluations</div>
              <div className="font-mono text-sm font-bold text-[#0f766e] dark:text-[#34d399] mt-0.5 tabular-nums">
                {sobolResult.nSamples * 6} twin trajectories
              </div>
            </div>
          </div>

          <div className="bg-white rounded border border-[#d6d3cb] p-4 overflow-x-auto">
            <svg viewBox="0 0 680 185" className="w-full h-auto min-w-[500px] select-none">
              {/* Legend */}
              <g transform="translate(190, 12)">
                <rect x={0} y={-7} width={12} height={8} rx={1.5} fill={PUB_COLORS.prussian} />
                <text x={18} y={0} fontSize={10.5} fill={PUB_COLORS.obsidian}>
                  First-Order Main Effect (Sᵢ)
                </text>
                <rect x={185} y={-7} width={12} height={8} rx={1.5} fill={PUB_COLORS.claret} opacity={0.85} />
                <text x={203} y={0} fontSize={10.5} fill={PUB_COLORS.obsidian}>
                  Total-Effect Index (S_Ti = Sᵢ + Interactions)
                </text>
              </g>

              {/* Gridlines */}
              {[0, 0.25, 0.5, 0.75, 1.0].map((v) => {
                const x = 190 + v * 440;
                return (
                  <g key={v}>
                    <line x1={x} y1={26} x2={x} y2={160} stroke={PUB_COLORS.grid} strokeWidth={0.8} />
                    <text
                      x={x}
                      y={175}
                      textAnchor="middle"
                      fontSize={9.5}
                      fill={PUB_COLORS.footer}
                      className="font-mono"
                    >
                      {(v * 100).toFixed(0)}%
                    </text>
                  </g>
                );
              })}

              {sobolResult.drivers.map((drv, idx) => {
                const yBase = 36 + idx * 32;
                const wSi = Math.max(3, drv.firstOrderSi * 440);
                const wSTi = Math.max(3, drv.totalEffectSTi * 440);
                const hovered = hoveredSobolIdx === idx;
                return (
                  <g
                    key={drv.parameter}
                    onMouseEnter={() => setHoveredSobolIdx(idx)}
                    onMouseLeave={() => setHoveredSobolIdx(null)}
                    className="cursor-pointer"
                  >
                    {hovered && (
                      <rect x={4} y={yBase - 4} width={670} height={28} rx={3} fill="#f8fafc" />
                    )}
                    <text
                      x={182}
                      y={yBase + 13}
                      textAnchor="end"
                      fontSize={11}
                      fontWeight={hovered ? 700 : 500}
                      fill={PUB_COLORS.obsidian}
                    >
                      {drv.label}
                    </text>
                    <rect
                      x={190}
                      y={yBase}
                      width={wSi}
                      height={9}
                      rx={1.5}
                      fill={PUB_COLORS.prussian}
                    />
                    <rect
                      x={190}
                      y={yBase + 11}
                      width={wSTi}
                      height={9}
                      rx={1.5}
                      fill={PUB_COLORS.claret}
                      opacity={0.85}
                    />
                    <text
                      x={190 + Math.max(wSi, wSTi) + 6}
                      y={yBase + 13}
                      fontSize={9.5}
                      fill={PUB_COLORS.subtitle}
                      className="font-mono"
                    >
                      Sᵢ {(drv.firstOrderSi * 100).toFixed(0)}% · S_Ti {(drv.totalEffectSTi * 100).toFixed(0)}%
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {hoveredSobolIdx !== null && sobolResult.drivers[hoveredSobolIdx] && (
            <div className="px-3.5 py-2 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b] text-xs font-mono text-[#18181b] dark:text-[#f3f1ec] flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>{sobolResult.drivers[hoveredSobolIdx].label}</strong>: Main Sᵢ ={' '}
                {(sobolResult.drivers[hoveredSobolIdx].firstOrderSi * 100).toFixed(1)}%
              </span>
              <span>
                Total S_Ti = {(sobolResult.drivers[hoveredSobolIdx].totalEffectSTi * 100).toFixed(1)}% ·
                Higher-Order Interaction Gap ={' '}
                {(
                  Math.max(
                    0,
                    sobolResult.drivers[hoveredSobolIdx].totalEffectSTi -
                      sobolResult.drivers[hoveredSobolIdx].firstOrderSi
                  ) * 100
                ).toFixed(1)}{' '}
                pp
              </span>
            </div>
          )}
        </section>

        {/* Coupled 4-Species Reactive Decay Chain Simulator (PCE->VC / PFAS Precursor->PFAA) */}
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#645f57] dark:text-[#9c968d]">
                <FlaskConical className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                <span>Multi-Species Reactive Transport · 4th-Order Runge-Kutta Coupled Bateman ODE</span>
              </div>
              <h3 className="text-base font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                {decayResult.title}
              </h3>
              <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                {decayResult.stoichiometryNote}
              </p>
            </div>
            <div
              role="group"
              aria-label="Decay Chain Chemistry"
              className="inline-flex items-center p-0.5 bg-[#e8e3dc] dark:bg-[#1f1f1f] border border-[#cfc8bc] dark:border-[#323232] rounded shrink-0"
            >
              {(
                [
                  { id: 'chlorinated_pce', label: 'PCE → TCE → DCE → VC' },
                  { id: 'pfas_precursor', label: '6:2 FTS → ΣPFAA' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDecayChainId(opt.id);
                    setDecayParentUgL(DECAY_CHAIN_PRESETS[opt.id].defaults.initialParentUgL);
                    setDecayK4Yr(DECAY_CHAIN_PRESETS[opt.id].defaults.k4Yr);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-xs whitespace-nowrap ${
                    decayChainId === opt.id
                      ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f]'
                      : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#524d46] dark:text-[#a8a298]">
                  Initial Parent Source ({decayResult.species[0].code})
                </span>
                <span className="font-mono font-semibold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                  {decayParentUgL.toFixed(0)} μg/L
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={400}
                step={5}
                value={decayParentUgL}
                onChange={(e) => setDecayParentUgL(Number(e.target.value))}
                className="sci-slider"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#524d46] dark:text-[#a8a298]">
                  Terminal Daughter Attenuation Rate (k₄ for {decayResult.species[3].code})
                </span>
                <span className="font-mono font-semibold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                  {decayK4Yr.toFixed(3)} yr⁻¹
                </span>
              </div>
              <input
                type="range"
                min={0.002}
                max={0.25}
                step={0.002}
                value={decayK4Yr}
                onChange={(e) => setDecayK4Yr(Number(e.target.value))}
                className="sci-slider"
              />
            </div>
          </div>

          {/* 3-Column Decay Diagnostics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
              <div className="text-[#645f57] dark:text-[#9c968d]">
                Peak {decayResult.species[3].code} Daughter
              </div>
              <div
                className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                  decayResult.terminalExceedsCriterion
                    ? 'text-[#9f1d35] dark:text-[#f87171]'
                    : 'text-[#0f766e] dark:text-[#34d399]'
                }`}
              >
                {decayResult.peakTerminalUgL.toFixed(2)} μg/L
              </div>
              <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                Peaks at Year {decayResult.peakTerminalYear}
              </div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
              <div className="text-[#645f57] dark:text-[#9c968d]">
                {decayResult.species[3].code} Statutory Criterion
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                {decayResult.terminalCriterionUgL.toFixed(2)} μg/L
              </div>
              <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                {decayResult.terminalExceedsCriterion
                  ? `✖ Exceeds by ${(decayResult.peakTerminalUgL / decayResult.terminalCriterionUgL).toFixed(1)}×`
                  : '● Within statutory ceiling'}
              </div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
              <div className="text-[#645f57] dark:text-[#9c968d]">Daughter Exceedance Window</div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                {decayResult.yearsAboveTerminalCriterion} / 30 yr
              </div>
              <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                {decayResult.yearsAboveTerminalCriterion > 10
                  ? '▲ Persistent daughter stall'
                  : '● Attenuating regime'}
              </div>
            </div>
          </div>

          {/* 4-Species Coupled Concentration Curve SVG */}
          <div className="bg-white border border-[#d6d3cb] rounded p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                {decayResult.species.map((sp) => (
                  <span key={sp.key} className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#18181b]">
                    <span
                      className="inline-block w-3 h-0.5"
                      style={{ backgroundColor: sp.color, height: '2.5px' }}
                    />
                    {sp.code}
                  </span>
                ))}
              </div>
              <span className="font-mono text-[11px] text-[#475569]">
                {hoveredDecayYr !== null && decayResult.series[hoveredDecayYr]
                  ? `Yr ${hoveredDecayYr}: ${decayResult.species[0].code}=${decayResult.series[hoveredDecayYr].s1.toFixed(1)} · ${decayResult.species[1].code}=${decayResult.series[hoveredDecayYr].s2.toFixed(1)} · ${decayResult.species[2].code}=${decayResult.series[hoveredDecayYr].s3.toFixed(1)} · ${decayResult.species[3].code}=${decayResult.series[hoveredDecayYr].s4.toFixed(2)} μg/L`
                  : 'Hover curve to probe species concentrations'}
              </span>
            </div>

            {(() => {
              const maxConc = Math.max(
                decayParentUgL * 1.05,
                decayResult.terminalCriterionUgL * 2,
                1
              );
              const W = 720;
              const H = 225;
              const pad = { t: 16, r: 22, b: 30, l: 52 };
              const cw = W - pad.l - pad.r;
              const ch = H - pad.t - pad.b;
              const sx = (yr: number) => pad.l + (yr / 30) * cw;
              const sy = (val: number) => pad.t + ch - (Math.min(maxConc, val) / maxConc) * ch;
              return (
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full h-auto block cursor-crosshair select-none"
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const nx = ((e.clientX - rect.left) / rect.width) * W;
                    const yr = Math.max(0, Math.min(30, Math.round(((nx - pad.l) / cw) * 30)));
                    setHoveredDecayYr(yr);
                  }}
                  onMouseLeave={() => setHoveredDecayYr(null)}
                >
                  <rect x={pad.l} y={pad.t} width={cw} height={ch} fill="none" stroke="#e2ddd3" strokeWidth={0.9} />
                  {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                    const y = pad.t + ch - f * ch;
                    return (
                      <g key={f}>
                        <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="#f1ece3" strokeWidth={0.8} />
                        <text
                          x={pad.l - 6}
                          y={y + 3.5}
                          textAnchor="end"
                          fontSize={9}
                          fontFamily="IBM Plex Mono"
                          fill="#64748b"
                        >
                          {(f * maxConc).toFixed(0)}
                        </text>
                      </g>
                    );
                  })}
                  {[0, 5, 10, 15, 20, 25, 30].map((yr) => (
                    <text
                      key={yr}
                      x={sx(yr)}
                      y={H - 10}
                      textAnchor="middle"
                      fontSize={9}
                      fontFamily="IBM Plex Mono"
                      fill="#64748b"
                    >
                      Yr {yr}
                    </text>
                  ))}

                  {/* Terminal daughter statutory threshold dashed line */}
                  <line
                    x1={pad.l}
                    x2={W - pad.r}
                    y1={sy(decayResult.terminalCriterionUgL)}
                    y2={sy(decayResult.terminalCriterionUgL)}
                    stroke={PUB_COLORS.claret}
                    strokeDasharray="4 3"
                    strokeWidth={1.2}
                    opacity={0.75}
                  />

                  {decayResult.species.map((sp) => (
                    <polyline
                      key={sp.key}
                      fill="none"
                      stroke={sp.color}
                      strokeWidth={sp.key === 's4' ? 2.6 : 1.9}
                      points={decayResult.series
                        .map((pt) => `${sx(pt.year).toFixed(1)},${sy(pt[sp.key]).toFixed(1)}`)
                        .join(' ')}
                    />
                  ))}

                  {hoveredDecayYr !== null && decayResult.series[hoveredDecayYr] && (
                    <g>
                      <line
                        x1={sx(hoveredDecayYr)}
                        x2={sx(hoveredDecayYr)}
                        y1={pad.t}
                        y2={pad.t + ch}
                        stroke="#0f172a"
                        strokeDasharray="3 3"
                        strokeWidth={1.1}
                      />
                      {decayResult.species.map((sp) => (
                        <circle
                          key={`dot-${sp.key}`}
                          cx={sx(hoveredDecayYr)}
                          cy={sy(decayResult.series[hoveredDecayYr][sp.key])}
                          r={4}
                          fill={sp.color}
                          stroke="#ffffff"
                          strokeWidth={1.3}
                        />
                      ))}
                    </g>
                  )}
                </svg>
              );
            })()}
          </div>
        </section>

        {/* Embedded Surface-Water Mixing Zone & Ecological Risk Summary */}
        {(() => {
          const eraSnap = computeSurfaceWaterEra(site, jurisdiction, {
            riverFlowM3s: 1.8,
            aquiferThicknessM: 6.5,
            plumeWidthM: 85,
            sedimentFoc: 0.025,
            mixingZoneLengthM: 120,
            hardnessMgL: 90,
          });
          return (
            <section className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#faf8f4] dark:bg-[#161616] flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#0f766e] dark:text-[#2dd4bf] font-semibold">
                  COUPLED RECEIVING-WATER MIXING ZONE &amp; BENTHIC ERA SCREENING
                </div>
                <div className="text-xs font-mono tabular-nums text-[#3f3a34] dark:text-[#d6d2c9] mt-0.5">
                  DAF: <strong>{eraSnap.daf.toFixed(1)}×</strong> · Aquatic HQ:{' '}
                  <strong className={eraSnap.aquaticHq > 1 ? 'text-[#9f1d35]' : 'text-[#0f766e]'}>
                    {eraSnap.aquaticHq.toFixed(2)}
                  </strong>{' '}
                  · Benthic HQ:{' '}
                  <strong className={eraSnap.benthicHq > 1 ? 'text-[#9f1d35]' : 'text-[#0f766e]'}>
                    {eraSnap.benthicHq.toFixed(2)}
                  </strong>{' '}
                  · Verdict: <strong>{eraSnap.complianceStatus}</strong>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenRemediationDesign && (
                  <button
                    type="button"
                    onClick={() => onOpenRemediationDesign('napl')}
                    className="px-3 py-1.5 rounded text-xs font-semibold border border-[#1d4e89] text-[#1d4e89] dark:text-[#93c5fd] hover:bg-[#1d4e89]/10 transition-colors whitespace-nowrap"
                  >
                    LNAPL / SVE Design
                  </button>
                )}
                {onOpenFieldRisk && (
                  <button
                    type="button"
                    onClick={() => onOpenFieldRisk('era')}
                    className="px-3 py-1.5 rounded text-xs font-semibold bg-[#0f766e] hover:bg-[#115e59] text-white transition-colors whitespace-nowrap"
                  >
                    Open Surface-Water ERA →
                  </button>
                )}
              </div>
            </section>
          );
        })()}
      </div>
    </div>
  );
});

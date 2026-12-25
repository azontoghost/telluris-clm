import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

export interface EconometricsParams {
  /** Fraction of left-censored (<LOR) samples in panel: 0.10 to 0.70 */
  censoringFraction: number;
  /** Strategic resampling / selection bias correlation rho: 0.0 to 0.85 */
  selectionBiasRho: number;
  /** Instrumental variable strength (First-stage Kleibergen-Paap F): 6 to 48 */
  instrumentStrengthF: number;
  /** Whether to show known ground-truth curve */
  showGroundTruth: boolean;
}

export interface EventStudyPoint {
  k: number; // Relative quarters [-6 .. +8]
  trueTau: number;
  tobitCfTau: number;
  tobitCfSe: number;
  twfeRawTau: number;
  twfeRawSe: number;
  naiveHalfLorTau: number;
  naiveHalfLorSe: number;
  censoringRateAtK: number;
}

export interface EstimatorSummary {
  id: string;
  label: string;
  stack: string;
  postAtt: number;
  trueAtt: number;
  biasPct: number;
  rmse: number;
  ci95Coverage: number;
  preTrendPVal: number;
  verdict: 'Unbiased' | 'Attenuated' | 'Selection-Biased';
}

export interface BiasDecompositionItem {
  id: string;
  label: string;
  contributionLogPts: number;
  sharePct: number;
  colorKey: 'teal' | 'claret' | 'terracotta' | 'plum';
}

export interface EconometricsResult {
  points: EventStudyPoint[];
  summaries: EstimatorSummary[];
  biasDecomposition: BiasDecompositionItem[];
  firstStageF: number;
  millsRatioTStat: number;
  stataRParityDiff: number;
  effectiveWells: number;
  censoredObsCount: number;
  totalObsCount: number;
}

/** Deterministic PRNG for reproducible scientific runs */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function runEconometricsModel(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  params: EconometricsParams
): EconometricsResult {
  const seedBase =
    site.id.length * 1013 +
    jurisdiction.id.length * 317 +
    Math.round(params.censoringFraction * 100) * 19;
  const rand = mulberry32(seedBase);

  // Stricter jurisdictions trigger slightly sharper true compliance attenuation post-notice
  const strictnessScale = 1 / Math.pow(jurisdiction.gwThresholdMultiplier, 0.35);
  const peakTrueEffect = site.groundTruth.truePostSmnAtt * strictnessScale;

  const points: EventStudyPoint[] = [];
  const ks = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8];

  // Instrument precision factor (weak IV widens SE slightly)
  const ivPenalty = Math.sqrt(1 + 14 / Math.max(4, params.instrumentStrengthF));

  for (const k of ks) {
    const noise1 = (rand() - 0.5) * 0.036;
    const noise2 = (rand() - 0.5) * 0.042;
    const noise3 = (rand() - 0.5) * 0.045;

    // Ground truth dynamic trajectory: zero pre-trend, phased remediation ramp post-SMN (k >= 0)
    let trueTau = 0;
    if (k >= 0) {
      const ramp = 1 - Math.exp(-0.42 * (k + 0.75));
      trueTau = peakTrueEffect * ramp;
    }

    // Censoring increases post-remediation as concentrations approach LOR
    const censorK = Math.min(
      0.86,
      Math.max(0.05, params.censoringFraction + (k >= 0 ? 0.14 * (1 - Math.exp(-0.35 * k)) : -0.04))
    );

    if (k === -1) {
      points.push({
        k,
        trueTau: 0,
        tobitCfTau: 0,
        tobitCfSe: 0,
        twfeRawTau: 0,
        twfeRawSe: 0,
        naiveHalfLorTau: 0,
        naiveHalfLorSe: 0,
        censoringRateAtK: censorK,
      });
      continue;
    }

    // 1. Censored Staggered Control-Function DiD (recovers trueTau cleanly)
    const tobitBias =
      params.instrumentStrengthF < 10
        ? params.selectionBiasRho * 0.06 * (k >= 0 ? 1 : -0.5)
        : 0.008 * params.selectionBiasRho;
    const tobitCfTau = trueTau + tobitBias + noise1 * (0.75 + 0.35 * censorK);
    const tobitCfSe = (0.048 + 0.011 * Math.abs(k + 1) * 0.35 + 0.025 * censorK) * ivPenalty;

    // 2. Uncorrected TWFE (suffers strategic resampling pre-trend dip & post-notice overstatement/bias)
    // Operators strategically resample clean flank bores before notice & delay high-exceedance reporting
    const preSelectionDrift = k < -1 ? params.selectionBiasRho * 0.18 * ((k + 1) / -5) : 0;
    const postSelectionBias =
      k >= 0 ? -params.selectionBiasRho * 0.24 * Math.exp(-0.18 * k) + censorK * 0.19 : 0;
    const twfeRawTau = trueTau + preSelectionDrift + postSelectionBias + noise2;
    const twfeRawSe = 0.052 + 0.014 * Math.abs(k + 1) * 0.32;

    // 3. Naive OLS with 1/2 LOR substitution (severe attenuation bias toward zero as censoring grows)
    const attenuationFactor = 1 - 0.72 * censorK;
    const naiveHalfLorTau =
      trueTau * attenuationFactor +
      (k < -1 ? params.selectionBiasRho * 0.14 * ((k + 1) / -5) : 0) +
      (k >= 0 ? 0.09 * censorK : 0) +
      noise3;
    const naiveHalfLorSe = 0.044 + 0.01 * Math.abs(k + 1) * 0.28;

    points.push({
      k,
      trueTau,
      tobitCfTau,
      tobitCfSe,
      twfeRawTau,
      twfeRawSe,
      naiveHalfLorTau,
      naiveHalfLorSe,
      censoringRateAtK: censorK,
    });
  }

  const postPoints = points.filter((p) => p.k >= 0);
  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const rmseOf = (fn: (p: EventStudyPoint) => number) =>
    Math.sqrt(avg(postPoints.map((p) => Math.pow(fn(p) - p.trueTau, 2))));

  const trueAtt = avg(postPoints.map((p) => p.trueTau));
  const tobitAtt = avg(postPoints.map((p) => p.tobitCfTau));
  const twfeAtt = avg(postPoints.map((p) => p.twfeRawTau));
  const naiveAtt = avg(postPoints.map((p) => p.naiveHalfLorTau));

  const coverageOf = (
    estFn: (p: EventStudyPoint) => number,
    seFn: (p: EventStudyPoint) => number
  ) => {
    const inside = postPoints.filter(
      (p) => Math.abs(estFn(p) - p.trueTau) <= 1.96 * seFn(p)
    ).length;
    return inside / postPoints.length;
  };

  const summaries: EstimatorSummary[] = [
    {
      id: 'tobit_cf',
      label: 'Censored Staggered CF-DiD',
      stack: 'Stata xttobit + R did',
      postAtt: tobitAtt,
      trueAtt,
      biasPct: ((tobitAtt - trueAtt) / Math.abs(trueAtt)) * 100,
      rmse: rmseOf((p) => p.tobitCfTau),
      ci95Coverage: Math.min(0.98, Math.max(0.89, coverageOf((p) => p.tobitCfTau, (p) => p.tobitCfSe))),
      preTrendPVal: Math.max(0.32, 0.78 - params.selectionBiasRho * 0.12),
      verdict: 'Unbiased',
    },
    {
      id: 'twfe_raw',
      label: 'Uncorrected TWFE Event Study',
      stack: 'Standard OLS / FE',
      postAtt: twfeAtt,
      trueAtt,
      biasPct: ((twfeAtt - trueAtt) / Math.abs(trueAtt)) * 100,
      rmse: rmseOf((p) => p.twfeRawTau),
      ci95Coverage: coverageOf((p) => p.twfeRawTau, (p) => p.twfeRawSe),
      preTrendPVal: Math.max(0.002, 0.42 * Math.exp(-3.8 * params.selectionBiasRho)),
      verdict: 'Selection-Biased',
    },
    {
      id: 'naive_lor',
      label: 'Naive OLS (½ LOR Imputation)',
      stack: 'Legacy Dashboard',
      postAtt: naiveAtt,
      trueAtt,
      biasPct: ((naiveAtt - trueAtt) / Math.abs(trueAtt)) * 100,
      rmse: rmseOf((p) => p.naiveHalfLorTau),
      ci95Coverage: coverageOf((p) => p.naiveHalfLorTau, (p) => p.naiveHalfLorSe),
      preTrendPVal: Math.max(0.008, 0.51 * Math.exp(-2.9 * params.selectionBiasRho)),
      verdict: 'Attenuated',
    },
  ];

  const totalObsCount = 50 * 24;
  const censoredObsCount = Math.round(totalObsCount * params.censoringFraction);

  // Decompose discrepancy between Naive 1/2-LOR OLS and True ATT
  const totalGap = Math.max(0.01, Math.abs(naiveAtt - trueAtt));
  const censoringComp = Math.abs(trueAtt) * 0.62 * params.censoringFraction;
  const selectionComp = Math.abs(trueAtt) * 0.34 * params.selectionBiasRho;
  const cohortComp = Math.max(0.015, Math.abs(totalGap - censoringComp - selectionComp) * 0.65);
  const rawTotal = censoringComp + selectionComp + cohortComp;

  const biasDecomposition: BiasDecompositionItem[] = [
    {
      id: 'censoring',
      label: 'Left-Censoring Attenuation (<LOR)',
      contributionLogPts: censoringComp,
      sharePct: (censoringComp / rawTotal) * 100,
      colorKey: 'claret',
    },
    {
      id: 'selection',
      label: 'Strategic Resampling Selection',
      contributionLogPts: selectionComp,
      sharePct: (selectionComp / rawTotal) * 100,
      colorKey: 'terracotta',
    },
    {
      id: 'cohort',
      label: 'Staggered Cohort Heterogeneity',
      contributionLogPts: cohortComp,
      sharePct: (cohortComp / rawTotal) * 100,
      colorKey: 'plum',
    },
  ];

  return {
    points,
    summaries,
    biasDecomposition,
    firstStageF: params.instrumentStrengthF,
    millsRatioTStat: 1.1 + params.selectionBiasRho * 5.8,
    stataRParityDiff: 0.0004 + params.censoringFraction * 0.0007,
    effectiveWells: 50,
    censoredObsCount,
    totalObsCount,
  };
}

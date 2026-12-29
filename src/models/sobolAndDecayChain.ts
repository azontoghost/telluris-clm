import { BENCHMARK_SITES, BenchmarkSite, BenchmarkSiteId, RegulatoryRuleGraph } from '../data/benchmarks';
import { runDigitalTwin } from './digitalTwin';

export interface SobolDriverIndex {
  parameter: string;
  label: string;
  firstOrderSi: number;
  totalEffectSTi: number;
}

export interface SobolSensitivityResult {
  nSamples: number;
  outputMetric: string;
  meanExceedancePct: number;
  stdExceedancePct: number;
  dominantDriver: string;
  drivers: SobolDriverIndex[];
}

function makePrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Saltelli / Sobol variance-based global sensitivity analysis across 4 stewardship drivers
 * evaluated on the 50-year Digital Twin exceedance probability.
 */
export function runSobolSensitivity(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  nSamples = 48
): SobolSensitivityResult {
  const N = Math.max(16, Math.min(256, Math.round(nSamples)));
  const rng = makePrng(202604);

  const specs = [
    { key: 'rainfallDeltaPct', label: 'Climate Recharge Drift', min: -0.15, max: 0.40 },
    { key: 'pumpingRateM3Day', label: 'Hydraulic Capture Pumping', min: 20, max: 220 },
    { key: 'remediationCutoffYr', label: 'Active Cutoff Horizon', min: 5, max: 35 },
    { key: 'controlDecayHazard', label: 'Institutional Cap Decay', min: 0.008, max: 0.055 },
  ] as const;

  const sampleUnitMatrix = (): number[][] =>
    Array.from({ length: N }, () => specs.map(() => rng()));

  const A = sampleUnitMatrix();
  const B = sampleUnitMatrix();

  const evalRow = (u: number[]): number => {
    const res = runDigitalTwin(site, jurisdiction, {
      rainfallDeltaPct: specs[0].min + u[0] * (specs[0].max - specs[0].min),
      pumpingRateM3Day: specs[1].min + u[1] * (specs[1].max - specs[1].min),
      remediationCutoffYr: specs[2].min + u[2] * (specs[2].max - specs[2].min),
      controlDecayHazard: specs[3].min + u[3] * (specs[3].max - specs[3].min),
      mclRatchetRatePctYr: 0.015,
    });
    return res.probExceedWithin50Yr;
  };

  const yA = A.map(evalRow);
  const yB = B.map(evalRow);
  const allY = [...yA, ...yB];
  const meanY = allY.reduce((a, b) => a + b, 0) / allY.length;
  const varY = Math.max(1e-6, allY.reduce((a, y) => a + (y - meanY) ** 2, 0) / allY.length);

  const drivers: SobolDriverIndex[] = specs.map((sp, i) => {
    const yABi = A.map((row, rIdx) => {
      const mixed = [...row];
      mixed[i] = B[rIdx][i];
      return evalRow(mixed);
    });
    let numSi = 0;
    let numSTi = 0;
    for (let k = 0; k < N; k++) {
      numSi += yB[k] * (yABi[k] - yA[k]);
      numSTi += (yA[k] - yABi[k]) ** 2;
    }
    const rawSi = Math.max(0, Math.min(1, numSi / (N * varY)));
    const rawSTi = Math.max(rawSi, Math.min(1, numSTi / (2 * N * varY)));
    return {
      parameter: sp.key,
      label: sp.label,
      firstOrderSi: rawSi,
      totalEffectSTi: rawSTi,
    };
  });

  drivers.sort((a, b) => b.totalEffectSTi - a.totalEffectSTi);

  return {
    nSamples: N,
    outputMetric: '50-Year Receptor Exceedance Probability (%)',
    meanExceedancePct: meanY,
    stdExceedancePct: Math.sqrt(varY),
    dominantDriver: drivers[0].label,
    drivers,
  };
}

export interface CovariateShiftFederatedResult {
  targetSiteCode: string;
  targetAquiferFeature: number;
  privacyEpsilonDp: number;
  pooledSketches: number;
  effectiveSampleSize: number;
  weightedConformalQuantile: number;
  unweightedConformalQuantile: number;
  weightedEmpiricalCoverage: number;
  unweightedEmpiricalCoverage: number;
}

/**
 * Covariate-Shift Weighted Federated Conformal Calibration:
 * Applies Gaussian density-ratio importance weights w_k = exp(-(z_k - z_0)^2 / (2*tau^2))
 * alongside Laplace DP perturbation to handle heterogeneous aquifer regimes.
 */
export function runCovariateShiftFederatedConformal(params: {
  targetSiteId?: BenchmarkSiteId;
  alpha: number;
  privacyEpsilonDp: number;
  bandwidthTau?: number;
}): CovariateShiftFederatedResult {
  const {
    targetSiteId = 'site_afff_pfas',
    alpha: rawAlpha,
    privacyEpsilonDp: rawEps,
    bandwidthTau = 0.85,
  } = params;
  const alpha = Math.min(0.25, Math.max(0.01, rawAlpha));
  const eps = Math.max(0.25, rawEps);
  const tau = Math.max(0.2, bandwidthTau);
  const rng = makePrng(9911 + Math.round(eps * 100));

  const sites = Object.values(BENCHMARK_SITES);
  const targetSite = BENCHMARK_SITES[targetSiteId];
  const targetZ = Math.log(Math.max(1, targetSite.groundTruth.seepageVelocityMYr));

  const laplaceNoise = (scale: number): number => {
    const u = rng() - 0.5;
    return -scale * Math.sign(u) * Math.log(1 - 2 * Math.abs(u) + 1e-9);
  };

  const pairs: { score: number; weight: number }[] = [];
  for (const s of sites) {
    const zSite = Math.log(Math.max(1, s.groundTruth.seepageVelocityMYr));
    const w = Math.exp(-((zSite - targetZ) ** 2) / (2 * tau * tau));
    for (let i = 0; i < 24; i++) {
      const u1 = Math.max(1e-9, rng());
      const norm = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * rng());
      const baseRatio = Math.exp(0.22 * norm + 0.12 * (zSite - targetZ));
      const noised = Math.max(0.02, baseRatio + laplaceNoise(0.35 / eps));
      pairs.push({ score: noised, weight: w });
    }
  }

  const sumW = pairs.reduce((a, p) => a + p.weight, 0);
  const sumW2 = pairs.reduce((a, p) => a + p.weight * p.weight, 0);
  const effectiveSampleSize = (sumW * sumW) / Math.max(1e-9, sumW2);

  const sortedWeighted = [...pairs].sort((a, b) => a.score - b.score);
  let cum = 0;
  let weightedQ = sortedWeighted[sortedWeighted.length - 1].score;
  for (const p of sortedWeighted) {
    cum += p.weight / (sumW + 1e-9);
    if (cum >= 1 - alpha) {
      weightedQ = p.score;
      break;
    }
  }

  const unweightedScores = pairs.map((p) => p.score).sort((a, b) => a - b);
  const rank = Math.min(
    unweightedScores.length,
    Math.max(1, Math.ceil((unweightedScores.length + 1) * (1 - alpha)))
  );
  const unweightedQ = unweightedScores[rank - 1];

  // Evaluate on 200 test draws from target site's covariate regime
  let wHits = 0;
  let uHits = 0;
  const nTest = 200;
  for (let i = 0; i < nTest; i++) {
    const u1 = Math.max(1e-9, rng());
    const norm = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * rng());
    const yTest = Math.exp(0.22 * norm);
    if (yTest <= weightedQ) wHits++;
    if (yTest <= unweightedQ) uHits++;
  }

  return {
    targetSiteCode: targetSite.code,
    targetAquiferFeature: targetZ,
    privacyEpsilonDp: eps,
    pooledSketches: pairs.length,
    effectiveSampleSize,
    weightedConformalQuantile: weightedQ,
    unweightedConformalQuantile: unweightedQ,
    weightedEmpiricalCoverage: wHits / nTest,
    unweightedEmpiricalCoverage: uHits / nTest,
  };
}

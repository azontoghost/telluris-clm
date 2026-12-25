import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

// ============================================================================
// 1. Adaptive Conformal Inference Under Non-Stationary Stewardship Decay (ACI-CLM)
// ============================================================================

export interface AciStewardshipPoint {
  year: number;
  obsConc: number;
  aciBound: number;
  staticBound: number;
  aciAlpha: number;
  aciRollingCov: number;
  staticRollingCov: number;
}

export interface AciStewardshipResult {
  targetCoverage: number;
  horizonYears: number;
  climateDriftRate: number;
  decayHazard: number;
  aciLongRunCoverage: number;
  staticLongRunCoverage: number;
  aciCoverageError: number;
  series: AciStewardshipPoint[];
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleNormal(rng: () => number): number {
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function sampleHeavyShock(rng: () => number, df = 4): number {
  const z = sampleNormal(rng);
  let chi2 = 0;
  for (let i = 0; i < df; i++) {
    const g = sampleNormal(rng);
    chi2 += g * g;
  }
  return z / Math.sqrt(chi2 / df);
}

/**
 * Adaptive Conformal Inference for Contaminated Land Management (ACI-CLM):
 * Dynamically updates miscoverage level alpha_{t+1} = clip(alpha_t + eta * (alpha - err_t))
 * over a 50-year stewardship horizon subject to climate recharge drift and institutional cap decay.
 */
export function runAdaptiveConformalStewardship(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  params: {
    alpha: number;
    climateDriftRate: number; // e.g., 0.015 .. 0.05 yr^-1
    decayHazard: number; // e.g., 0.01 .. 0.05 yr^-1
    stepSizeEta?: number; // ACI learning rate (default 0.04)
    horizonYears?: number;
  }
): AciStewardshipResult {
  const targetAlpha = Math.min(0.3, Math.max(0.02, params.alpha));
  const eta = params.stepSizeEta ?? 0.045;
  const horizon = params.horizonYears ?? 50;
  const criterion = site.baseGwCriterion * jurisdiction.gwThresholdMultiplier;

  const rng = makeRng(202612 ^ Math.round(params.climateDriftRate * 10000));

  // Initial calibration window of 40 stationary residuals
  const windowScores: number[] = [];
  const baseCenter = criterion * 0.55;
  for (let i = 0; i < 40; i++) {
    const y0 = baseCenter * Math.exp(0.38 * sampleHeavyShock(rng, 4));
    windowScores.push(Math.max(0, y0 - baseCenter));
  }

  const quantileAt = (scores: number[], a: number) => {
    const sorted = [...scores].sort((x, y) => x - y);
    const n = sorted.length;
    const idx = Math.min(n - 1, Math.max(0, Math.ceil((n + 1) * (1 - a)) - 1));
    return sorted[idx];
  };

  const staticQuantile = quantileAt(windowScores, targetAlpha);
  const staticBound = baseCenter + staticQuantile;

  let alphaT = targetAlpha;
  let aciHits = 0;
  let staticHits = 0;
  const series: AciStewardshipPoint[] = [];

  for (let yr = 1; yr <= horizon; yr++) {
    const qAci = quantileAt(windowScores, alphaT);
    const aciBound = baseCenter + qAci;

    // Non-stationary distribution shift: climate recharge + institutional control survival decay
    const driftMultiplier =
      1 + params.climateDriftRate * (yr / 12) + 0.45 * (1 - Math.exp(-params.decayHazard * yr));
    const obsConc = baseCenter * driftMultiplier * Math.exp(0.42 * sampleHeavyShock(rng, 4));

    const aciErr = obsConc > aciBound ? 1 : 0;
    const staticErr = obsConc > staticBound ? 1 : 0;
    if (aciErr === 0) aciHits++;
    if (staticErr === 0) staticHits++;

    series.push({
      year: yr,
      obsConc,
      aciBound,
      staticBound,
      aciAlpha: alphaT,
      aciRollingCov: aciHits / yr,
      staticRollingCov: staticHits / yr,
    });

    // ACI update rule & sliding calibration window update
    alphaT = Math.min(0.35, Math.max(0.005, alphaT + eta * (targetAlpha - aciErr)));
    windowScores.shift();
    windowScores.push(Math.max(0, obsConc - baseCenter));
  }

  const aciLongRunCoverage = aciHits / horizon;
  const staticLongRunCoverage = staticHits / horizon;

  return {
    targetCoverage: 1 - targetAlpha,
    horizonYears: horizon,
    climateDriftRate: params.climateDriftRate,
    decayHazard: params.decayHazard,
    aciLongRunCoverage,
    staticLongRunCoverage,
    aciCoverageError: Math.abs(aciLongRunCoverage - (1 - targetAlpha)),
    series,
  };
}

// ============================================================================
// 2. Conformalized Expected Value of Sample Information (C-EVSI)
// ============================================================================

export interface ConformalEvsiPoint {
  extraWells: number;
  conformalWidth: number;
  widthReductionPct: number;
  grossConformalValueK: number;
  samplingCostK: number;
  netConformalValueK: number;
}

export interface ConformalEvsiResult {
  optimalAdditionalWells: number;
  maxNetConformalValueK: number;
  baseConformalWidth: number;
  curve: ConformalEvsiPoint[];
  recommendation: string;
}

/**
 * Conformalized Expected Value of Sample Information (C-EVSI):
 * Quantifies distribution-free reduction in conformal compliance interval width
 * and spatial under-coverage liability per additional monitoring well, net of drilling & lab cost.
 */
export function computeConformalEvsi(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  params: {
    censoringFraction: number;
    costPerWellK?: number;
    mobilizationK?: number;
  }
): ConformalEvsiResult {
  const wellCounts = [0, 2, 4, 6, 8, 12, 16, 20, 28];
  const baseN = Math.max(8, site.wells.length);
  const costPerWellK = params.costPerWellK ?? 3.4;
  const mobK = params.mobilizationK ?? 4.5;
  const criterion = site.baseGwCriterion * jurisdiction.gwThresholdMultiplier;
  const penaltyScaleK = jurisdiction.statutoryPenaltyK * 0.045;

  const baseConformalWidth = criterion * (1.25 + 0.9 * params.censoringFraction);

  const curve: ConformalEvsiPoint[] = wellCounts.map((n) => {
    // Finite-sample conformal quantile variance & spatial kernel localization shrink ~ 1 / sqrt(n_eff)
    const shrinkFactor = Math.sqrt(baseN / (baseN + n * (1 - 0.35 * params.censoringFraction)));
    const conformalWidth = baseConformalWidth * shrinkFactor;
    const widthReductionPct = (1 - shrinkFactor) * 100;
    const grossConformalValueK = penaltyScaleK * (1 - shrinkFactor);
    const samplingCostK = n === 0 ? 0 : mobK + n * costPerWellK;
    const netConformalValueK = grossConformalValueK - samplingCostK;

    return {
      extraWells: n,
      conformalWidth,
      widthReductionPct,
      grossConformalValueK,
      samplingCostK,
      netConformalValueK,
    };
  });

  let best = curve[0];
  for (const pt of curve) {
    if (pt.netConformalValueK > best.netConformalValueK) {
      best = pt;
    }
  }

  return {
    optimalAdditionalWells: best.extraWells,
    maxNetConformalValueK: best.netConformalValueK,
    baseConformalWidth,
    curve,
    recommendation:
      best.extraWells === 0
        ? `Current monitoring network (${baseN} wells) is conformal-information efficient under ${jurisdiction.frameworkCode}.`
        : `Drill +${best.extraWells} additional monitoring wells to shrink conformal interval width by ${best.widthReductionPct.toFixed(1)}% (net C-EVSI = $${best.netConformalValueK.toFixed(1)}k).`,
  };
}

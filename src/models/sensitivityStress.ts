import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { solveCvarReuse, type CvarOptimizationResult } from './cvarReuse';
import { solveSpatialSpde } from './spdeKriging';
import { runDigitalTwin } from './digitalTwin';
import { runEconometricsModel } from './econometrics';

export interface TornadoDriver {
  id: string;
  label: string;
  unitLabel: string;
  lowLabel: string;
  highLabel: string;
  baselineTotalK: number;
  lowTotalK: number;
  highTotalK: number;
  swingK: number;
  sobolSharePct: number;
}

export interface MonteCarloBin {
  xMinK: number;
  xMaxK: number;
  count: number;
  density: number;
}

export interface StressTestResult {
  baselineTotalK: number;
  drivers: TornadoDriver[];
  mcSamplesK: number[];
  mcBins: MonteCarloBin[];
  mcMeanK: number;
  mcP10K: number;
  mcP50K: number;
  mcP90K: number;
  mcCvar95K: number;
  currency: string;
}

/** Deterministic Park-Miller PRNG for reproducible Monte Carlo distributions */
function makeRng(seed: number): () => number {
  let s = Math.max(1, Math.floor(seed) % 2147483647);
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function boxMuller(rng: () => number): number {
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Evaluates a coupled economic + hydrogeological Total Expected Risk-Adjusted Liability ($k)
 * combining Model C (Direct Cost + gamma * CVaR_95) + Model E discounted stewardship breach exposure.
 */
function evalTotalLiabilityK(
  site: BenchmarkSite,
  jur: RegulatoryRuleGraph,
  opts: {
    gamma: number;
    lorMult: number;
    penaltyMult: number;
    reuseCap: number;
    velocityMult: number;
    rainfallDelta: number;
    decayMult: number;
  }
): number {
  const scaledJur: RegulatoryRuleGraph = {
    ...jur,
    statutoryPenaltyK: jur.statutoryPenaltyK * opts.penaltyMult,
  };
  const scaledSite: BenchmarkSite = {
    ...site,
    groundTruth: {
      ...site.groundTruth,
      seepageVelocityMYr: site.groundTruth.seepageVelocityMYr * opts.velocityMult,
      decayRateYr: site.groundTruth.decayRateYr * opts.decayMult,
    },
  };
  const cvar = solveCvarReuse(scaledSite, scaledJur, {
    volumeScale: site.groundTruth.stockpileVolumeM3 / 300,
    riskAversionGamma: opts.gamma,
    alpha: 0.95,
    lorMultiplier: opts.lorMult,
    reuseBlendCap: opts.reuseCap,
    encapBlendCap: 15.0,
    allowL3Reuse: false,
    enforceBlendingCaps: !jur.blendingPermitted,
    wassersteinRadius: 0.08,
  });
  const twin = runDigitalTwin(scaledSite, scaledJur, {
    rainfallDeltaPct: opts.rainfallDelta,
    pumpingRateM3Day: 75,
    remediationCutoffYr: 15,
    controlDecayHazard: 0.02,
  });

  // Combined Total Risk-Adjusted Liability ($k): Stockpile DRO-CVaR Objective + 50-Yr Expected Receptor Breach Exposure
  const stockpileObjK = cvar.currentNode.totalObjectiveAud / 1000;
  const receptorExposureK =
    twin.probExceedWithin50Yr * scaledJur.statutoryPenaltyK * 0.42 +
    (twin.peakRiskScore / 100) * 38;
  return stockpileObjK + receptorExposureK;
}

export function runSobolTornadoAndMonteCarlo(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph
): StressTestResult {
  const baseOpts = {
    gamma: 0.85,
    lorMult: 1.0,
    penaltyMult: 1.0,
    reuseCap: 5.0,
    velocityMult: 1.0,
    rainfallDelta: 0.1,
    decayMult: 1.0,
  };

  const baselineTotalK = evalTotalLiabilityK(site, jurisdiction, baseOpts);

  const specs: Array<{
    id: string;
    label: string;
    unitLabel: string;
    lowLabel: string;
    highLabel: string;
    lowOpts: typeof baseOpts;
    highOpts: typeof baseOpts;
  }> = [
    {
      id: 'gamma',
      label: 'Risk-Aversion Weight (γ)',
      unitLabel: '0.25 – 2.20',
      lowLabel: 'γ = 0.25',
      highLabel: 'γ = 2.20',
      lowOpts: { ...baseOpts, gamma: 0.25 },
      highOpts: { ...baseOpts, gamma: 2.2 },
    },
    {
      id: 'penalty',
      label: 'Statutory Clawback Penalty (Φ)',
      unitLabel: '−35% to +45%',
      lowLabel: '0.65× Φ',
      highLabel: '1.45× Φ',
      lowOpts: { ...baseOpts, penaltyMult: 0.65 },
      highOpts: { ...baseOpts, penaltyMult: 1.45 },
    },
    {
      id: 'lor',
      label: 'Lab LOR Censoring Multiplier',
      unitLabel: '1.0× – 2.0× LOR',
      lowLabel: '1.0× LOR',
      highLabel: '2.0× LOR',
      lowOpts: { ...baseOpts, lorMult: 1.0 },
      highOpts: { ...baseOpts, lorMult: 2.0 },
    },
    {
      id: 'reuse_cap',
      label: 'Beneficial Reuse Ceiling (τ̄)',
      unitLabel: '3.0 – 8.0',
      lowLabel: '8.0 (Relaxed)',
      highLabel: '3.0 (Strict)',
      lowOpts: { ...baseOpts, reuseCap: 8.0 },
      highOpts: { ...baseOpts, reuseCap: 3.0 },
    },
    {
      id: 'rainfall',
      label: 'Climate Recharge Shock (Δw)',
      unitLabel: '−20% to +40%',
      lowLabel: '−20% Dry',
      highLabel: '+40% Wet',
      lowOpts: { ...baseOpts, rainfallDelta: -0.2 },
      highOpts: { ...baseOpts, rainfallDelta: 0.4 },
    },
    {
      id: 'velocity',
      label: 'Aquifer Seepage Velocity (|v|)',
      unitLabel: '±30%',
      lowLabel: '0.70× |v|',
      highLabel: '1.30× |v|',
      lowOpts: { ...baseOpts, velocityMult: 0.7 },
      highOpts: { ...baseOpts, velocityMult: 1.3 },
    },
    {
      id: 'decay',
      label: 'Natural Attenuation Decay (λ)',
      unitLabel: '±40%',
      lowLabel: '1.40× λ',
      highLabel: '0.60× λ',
      lowOpts: { ...baseOpts, decayMult: 1.4 },
      highOpts: { ...baseOpts, decayMult: 0.6 },
    },
  ];

  const rawDrivers = specs.map((sp) => {
    const lowTotalK = evalTotalLiabilityK(site, jurisdiction, sp.lowOpts);
    const highTotalK = evalTotalLiabilityK(site, jurisdiction, sp.highOpts);
    const swingK = Math.abs(highTotalK - lowTotalK);
    return {
      id: sp.id,
      label: sp.label,
      unitLabel: sp.unitLabel,
      lowLabel: sp.lowLabel,
      highLabel: sp.highLabel,
      baselineTotalK,
      lowTotalK,
      highTotalK,
      swingK,
      varProxy: swingK * swingK,
    };
  });

  const sumVar = rawDrivers.reduce((acc, d) => acc + d.varProxy, 0) || 1;
  const drivers: TornadoDriver[] = rawDrivers
    .map((d) => ({
      id: d.id,
      label: d.label,
      unitLabel: d.unitLabel,
      lowLabel: d.lowLabel,
      highLabel: d.highLabel,
      baselineTotalK: d.baselineTotalK,
      lowTotalK: d.lowTotalK,
      highTotalK: d.highTotalK,
      swingK: d.swingK,
      sobolSharePct: (d.varProxy / sumVar) * 100,
    }))
    .sort((a, b) => b.swingK - a.swingK);

  // Fast 400-draw joint Monte Carlo anchored on exact OAT sensitivities + nonlinear interaction jitter
  const rng = makeRng(4207 + site.code.charCodeAt(4) * 31 + jurisdiction.statutoryPenaltyK);
  const N = 400;
  const mcSamplesK: number[] = [];
  for (let i = 0; i < N; i++) {
    let val = baselineTotalK;
    let interaction = 0;
    for (const d of drivers) {
      const z = Math.max(-2.6, Math.min(2.6, boxMuller(rng)));
      const halfSpan = (d.highTotalK - d.lowTotalK) * 0.34;
      val += z * halfSpan;
      if (z > 0.8) interaction += z * halfSpan * 0.14; // Right-tail fatness from joint shocks
    }
    mcSamplesK.push(Math.max(baselineTotalK * 0.45, val + interaction));
  }

  const sorted = [...mcSamplesK].sort((a, b) => a - b);
  const pct = (p: number) => sorted[Math.min(N - 1, Math.max(0, Math.floor(p * N)))];
  const mcMeanK = sorted.reduce((a, b) => a + b, 0) / N;
  const mcP10K = pct(0.1);
  const mcP50K = pct(0.5);
  const mcP90K = pct(0.9);
  const tailStart = Math.floor(0.95 * N);
  const tailSlice = sorted.slice(tailStart);
  const mcCvar95K = tailSlice.reduce((a, b) => a + b, 0) / Math.max(1, tailSlice.length);

  // Build 18-bin histogram
  const minV = sorted[0];
  const maxV = sorted[N - 1];
  const nBins = 18;
  const step = Math.max(0.5, (maxV - minV) / nBins);
  const mcBins: MonteCarloBin[] = Array.from({ length: nBins }, (_, b) => ({
    xMinK: minV + b * step,
    xMaxK: minV + (b + 1) * step,
    count: 0,
    density: 0,
  }));
  for (const s of sorted) {
    const idx = Math.min(nBins - 1, Math.max(0, Math.floor((s - minV) / step)));
    mcBins[idx].count += 1;
  }
  const maxCount = Math.max(...mcBins.map((b) => b.count), 1);
  for (const b of mcBins) {
    b.density = b.count / maxCount;
  }

  return {
    baselineTotalK,
    drivers,
    mcSamplesK: sorted,
    mcBins,
    mcMeanK,
    mcP10K,
    mcP50K,
    mcP90K,
    mcCvar95K,
    currency: jurisdiction.currency,
  };
}

export interface DualJurisdictionComparison {
  jurA: RegulatoryRuleGraph;
  jurB: RegulatoryRuleGraph;
  cvarA: CvarOptimizationResult;
  cvarB: CvarOptimizationResult;
  plumeAreaA: number;
  plumeAreaB: number;
  arrivalA: number | null;
  arrivalB: number | null;
  attA: number;
  attB: number;
  probExceedA: number;
  probExceedB: number;
}

export function runDualJurisdictionComparison(
  site: BenchmarkSite,
  jurA: RegulatoryRuleGraph,
  jurB: RegulatoryRuleGraph
): DualJurisdictionComparison {
  const cvarOpts = (j: RegulatoryRuleGraph) => ({
    volumeScale: site.groundTruth.stockpileVolumeM3 / 300,
    riskAversionGamma: 0.85,
    alpha: 0.95,
    lorMultiplier: 1.0,
    reuseBlendCap: 5.0,
    encapBlendCap: 15.0,
    allowL3Reuse: false,
    enforceBlendingCaps: !j.blendingPermitted,
    wassersteinRadius: 0.1,
  });

  const cvarA = solveCvarReuse(site, jurA, cvarOpts(jurA));
  const cvarB = solveCvarReuse(site, jurB, cvarOpts(jurB));

  const spdeOpts = {
    roundT: 7,
    velocityMYr: site.groundTruth.seepageVelocityMYr,
    bearingDeg: site.groundTruth.hydraulicBearingDeg,
    anisotropyRatio: Number(
      (
        site.groundTruth.longitudinalDispersivityM /
        Math.max(1, site.groundTruth.transverseDispersivityM)
      ).toFixed(1)
    ),
    decayRateYr: site.groundTruth.decayRateYr,
    hurdleWeight: 0.85,
  };
  const spdeA = solveSpatialSpde(site, jurA, spdeOpts);
  const spdeB = solveSpatialSpde(site, jurB, spdeOpts);

  const twinOpts = {
    rainfallDeltaPct: 0.15,
    pumpingRateM3Day: 75,
    remediationCutoffYr: 15,
    controlDecayHazard: 0.02,
  };
  const twinA = runDigitalTwin(site, jurA, twinOpts);
  const twinB = runDigitalTwin(site, jurB, twinOpts);

  const econOpts = {
    censoringFraction: 0.42,
    selectionBiasRho: 0.5,
    instrumentStrengthF: 25,
    showGroundTruth: true,
  };
  const ecoA = runEconometricsModel(site, jurA, econOpts);
  const ecoB = runEconometricsModel(site, jurB, econOpts);

  return {
    jurA,
    jurB,
    cvarA,
    cvarB,
    plumeAreaA: spdeA.plumeAreaExceedM2,
    plumeAreaB: spdeB.plumeAreaExceedM2,
    arrivalA: twinA.medianArrivalYr,
    arrivalB: twinB.medianArrivalYr,
    attA: ecoA.summaries[0]?.postAtt ?? site.groundTruth.truePostSmnAtt,
    attB: ecoB.summaries[0]?.postAtt ?? site.groundTruth.truePostSmnAtt,
    probExceedA: twinA.probExceedWithin50Yr,
    probExceedB: twinB.probExceedWithin50Yr,
  };
}

export interface TimelineShockConfig {
  mclRatchetYear: number;
  mclRatchetEnabled: boolean;
  monsoonShockYear: number;
  monsoonShockEnabled: boolean;
  capDecayYear: number;
  capDecayEnabled: boolean;
  prbRefreshYear: number;
  prbRefreshEnabled: boolean;
}

export interface ShockTimelinePoint {
  year: number;
  baselineConc: number;
  shockedConc: number;
  criterionAtYear: number;
  cumLiabilityBaselineK: number;
  cumLiabilityShockedK: number;
}

export function runShockTimelineSimulation(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  shocks: TimelineShockConfig
): {
  points: ShockTimelinePoint[];
  finalDeltaLiabilityK: number;
  firstBreachBaselineYr: number | null;
  firstBreachShockedYr: number | null;
} {
  const baseTwin = runDigitalTwin(site, jurisdiction, {
    rainfallDeltaPct: 0.05,
    pumpingRateM3Day: 75,
    remediationCutoffYr: 20,
    controlDecayHazard: 0.015,
  });

  const baseCrit = site.baseGwCriterion * jurisdiction.gwThresholdMultiplier;
  let cumBase = 0;
  let cumShock = 0;
  let firstBreachBaselineYr: number | null = null;
  let firstBreachShockedYr: number | null = null;

  const points: ShockTimelinePoint[] = baseTwin.series.map((pt) => {
    const t = pt.year;
    let mult = 1.0;
    if (shocks.monsoonShockEnabled && t >= shocks.monsoonShockYear) {
      const dt = t - shocks.monsoonShockYear;
      mult *= 1 + 0.36 * (1 - Math.exp(-dt / 4));
    }
    if (shocks.capDecayEnabled && t >= shocks.capDecayYear) {
      const dt = t - shocks.capDecayYear;
      mult *= 1 + 0.28 * (1 - Math.exp(-dt / 5));
    }
    if (shocks.prbRefreshEnabled && t >= shocks.prbRefreshYear) {
      const dt = t - shocks.prbRefreshYear;
      mult *= 1 - 0.34 * (1 - Math.exp(-dt / 3));
    }

    const critAtYear =
      shocks.mclRatchetEnabled && t >= shocks.mclRatchetYear ? baseCrit * 0.5 : baseCrit;
    const baselineConc = pt.scenarioP50;
    const shockedConc = Math.max(0.0005, baselineConc * mult);

    if (firstBreachBaselineYr === null && baselineConc >= baseCrit) {
      firstBreachBaselineYr = t;
    }
    if (firstBreachShockedYr === null && shockedConc >= critAtYear) {
      firstBreachShockedYr = t;
    }

    const disc = Math.pow(1.035, -t);
    const baseAnnualPenalty =
      baselineConc >= baseCrit
        ? jurisdiction.statutoryPenaltyK * 0.08 * (baselineConc / baseCrit)
        : 3.5;
    const shockAnnualPenalty =
      shockedConc >= critAtYear
        ? jurisdiction.statutoryPenaltyK * 0.08 * (shockedConc / critAtYear)
        : 3.5;
    const prbCapex = shocks.prbRefreshEnabled && t === shocks.prbRefreshYear ? 65 : 0;

    cumBase += baseAnnualPenalty * disc;
    cumShock += (shockAnnualPenalty + prbCapex) * disc;

    return {
      year: t,
      baselineConc,
      shockedConc,
      criterionAtYear: critAtYear,
      cumLiabilityBaselineK: cumBase,
      cumLiabilityShockedK: cumShock,
    };
  });

  const last = points[points.length - 1];
  return {
    points,
    finalDeltaLiabilityK: last ? last.cumLiabilityShockedK - last.cumLiabilityBaselineK : 0,
    firstBreachBaselineYr,
    firstBreachShockedYr,
  };
}

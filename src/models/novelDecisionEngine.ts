import {
  BenchmarkSite,
  JurisdictionId,
  RegulatoryRuleGraph,
} from '../data/benchmarks';
import { solveCvarReuse, CvarParams, CvarOptimizationResult } from './cvarReuse';
import { computeEvsiAnalysis } from './advancedDecisionScience';
import { runDigitalTwin } from './digitalTwin';

// ============================================================================
// 1. Split-Conformal Distribution-Free Exceedance Certification
// ============================================================================

export interface ConformalCoveragePoint {
  alpha: number;
  targetCoverage: number;
  conformalCoverage: number;
  parametricCoverage: number;
  halfLorCoverage: number;
  conformalBound: number;
  parametricBound: number;
  halfLorBound: number;
}

export interface ConformalComplianceResult {
  siteCode: string;
  analyte: string;
  unit: string;
  criterion: number;
  alpha: number;
  targetCoverage: number;
  heavyTailDf: number;
  censoringFraction: number;
  calibrationSize: number;
  testSize: number;
  conformalUpperBound: number;
  parametricUpperBound: number;
  halfLorUpperBound: number;
  conformalEmpiricalCoverage: number;
  parametricEmpiricalCoverage: number;
  halfLorEmpiricalCoverage: number;
  certifiedExceedanceProb: number;
  certificationStatus: 'CERTIFIED_COMPLIANT' | 'MARGINAL_EXCEEDANCE' | 'NON_COMPLIANT';
  coverageCurve: ConformalCoveragePoint[];
  summaryNote: string;
}

/** Deterministic PRNG (Mulberry32) for reproducible split-conformal calibration */
function makePrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleStandardNormal(rng: () => number): number {
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function sampleStudentT(rng: () => number, df: number): number {
  const z = sampleStandardNormal(rng);
  const k = Math.max(2, Math.round(df));
  let chi2 = 0;
  for (let i = 0; i < k; i++) {
    const g = sampleStandardNormal(rng);
    chi2 += g * g;
  }
  return z / Math.sqrt(chi2 / k);
}

function normalQuantile(p: number): number {
  // Beasley-Springer-Moro approximation for standard normal quantile
  const clamped = Math.min(0.9999, Math.max(0.0001, p));
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.383577518672690e2, -3.066479806614716e1, 2.506628277459239e0,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838e0,
    -2.549732539343734e0, 4.374664141464968e0, 2.938163982698783e0,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996e0,
    3.754408661907416e0,
  ];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  if (clamped < pLow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped <= pHigh) {
    const q = clamped - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - clamped));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

function finiteSampleConformalQuantile(scores: number[], alpha: number): number {
  const sorted = [...scores].sort((a, b) => a - b);
  const n = sorted.length;
  const rank = Math.min(n, Math.max(1, Math.ceil((n + 1) * (1 - alpha))));
  return sorted[rank - 1];
}

/**
 * Split-Conformal Distribution-Free Exceedance Certification under Left-Censoring
 * and Heavy-Tailed Plume Shocks.
 */
export function computeConformalComplianceBounds(params: {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  alpha: number;
  censoringFraction: number;
  heavyTailDf: number;
  calibrationSize?: number;
}): ConformalComplianceResult {
  const {
    site,
    jurisdiction,
    alpha: rawAlpha,
    censoringFraction: rawCens,
    heavyTailDf: rawDf,
    calibrationSize = 140,
  } = params;

  const alpha = Math.min(0.35, Math.max(0.01, rawAlpha));
  const censoringFraction = Math.min(0.85, Math.max(0.05, rawCens));
  const heavyTailDf = Math.min(30, Math.max(2.5, rawDf));
  const testSize = 240;

  const criterion = site.baseGwCriterion * jurisdiction.gwThresholdMultiplier;
  // Seed deterministically from site code + parameters
  let seed = 2166136261;
  for (let i = 0; i < site.code.length; i++) {
    seed = Math.imul(seed ^ site.code.charCodeAt(i), 16777619);
  }
  const rng = makePrng(seed ^ Math.round(heavyTailDf * 100) ^ Math.round(censoringFraction * 1000));

  const muLog = Math.log(Math.max(0.02, criterion * 0.52));
  const sigmaLog = 0.58;
  // LOR set at the empirical censoring quantile of the true lognormal core
  const lorLog = muLog + sigmaLog * normalQuantile(censoringFraction);
  const lorVal = Math.exp(lorLog);

  const generateSample = () => {
    // Student-t shock in log-space captures heavy-tailed preferential-flow breakthroughs
    const tShock = sampleStudentT(rng, heavyTailDf);
    const scaleAdj = Math.sqrt((heavyTailDf - 2) / Math.max(0.6, heavyTailDf));
    const logTrue = muLog + sigmaLog * tShock * scaleAdj;
    const trueConc = Math.exp(logTrue);
    const censored = trueConc < lorVal;
    return { trueConc, logTrue, censored };
  };

  // Proper training split (for parametric / half-LOR estimators)
  const trainSize = 80;
  const trainData = Array.from({ length: trainSize }, generateSample);
  const calData = Array.from({ length: calibrationSize }, generateSample);
  const testData = Array.from({ length: testSize }, generateSample);

  // 1. Naive 1/2-LOR substitution estimator
  const halfLorLogs = trainData.map((d) =>
    d.censored ? Math.log(0.5 * lorVal) : d.logTrue
  );
  const muHalf = halfLorLogs.reduce((a, b) => a + b, 0) / trainSize;
  const sdHalf = Math.sqrt(
    halfLorLogs.reduce((a, b) => a + (b - muHalf) ** 2, 0) / Math.max(1, trainSize - 1)
  );

  // 2. Censoring-aware Tobit-like MLE (EM-style censored expectation)
  let muTobit = muHalf;
  let sdTobit = Math.max(0.25, sdHalf);
  for (let iter = 0; iter < 8; iter++) {
    const imputed = trainData.map((d) => {
      if (!d.censored) return d.logTrue;
      const z = (lorLog - muTobit) / sdTobit;
      const pdf = Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
      const cdf = 0.5 * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (z + 0.044715 * z * z * z)));
      const mills = pdf / Math.max(1e-4, cdf);
      return muTobit - sdTobit * mills;
    });
    muTobit = imputed.reduce((a, b) => a + b, 0) / trainSize;
    const v =
      imputed.reduce((a, b) => a + (b - muTobit) ** 2, 0) / Math.max(1, trainSize - 1);
    sdTobit = Math.max(0.22, Math.sqrt(v));
  }

  // 3. Split-Conformal Nonconformity Scores on Calibration Split
  // Score s_i = max(y_i, LOR) - exp(muTobit) in concentration space (censored-safe upper residual)
  const baseCenter = Math.exp(muTobit);
  const calScores = calData.map((d) => {
    const obsConc = d.censored ? lorVal : d.trueConc;
    return obsConc - baseCenter;
  });

  const evalAtAlpha = (a: number): ConformalCoveragePoint => {
    const qConfScore = finiteSampleConformalQuantile(calScores, a);
    const conformalBound = Math.max(lorVal, baseCenter + qConfScore);
    const zTarget = normalQuantile(1 - a);
    const parametricBound = Math.exp(muTobit + sdTobit * zTarget);
    const halfLorBound = Math.exp(muHalf + sdHalf * zTarget);

    let covConf = 0;
    let covParam = 0;
    let covHalf = 0;
    for (const pt of testData) {
      if (pt.trueConc <= conformalBound) covConf++;
      if (pt.trueConc <= parametricBound) covParam++;
      if (pt.trueConc <= halfLorBound) covHalf++;
    }
    return {
      alpha: a,
      targetCoverage: 1 - a,
      conformalCoverage: covConf / testSize,
      parametricCoverage: covParam / testSize,
      halfLorCoverage: covHalf / testSize,
      conformalBound,
      parametricBound,
      halfLorBound,
    };
  };

  const active = evalAtAlpha(alpha);
  const curveAlphas = [0.02, 0.05, 0.1, 0.15, 0.2, 0.25];
  const coverageCurve = curveAlphas.map(evalAtAlpha);

  // Certified exceedance probability: fraction of calibration/test envelope exceeding criterion
  const exceedCount = testData.filter((d) => d.trueConc > criterion).length;
  const certifiedExceedanceProb = exceedCount / testSize;

  let certificationStatus: ConformalComplianceResult['certificationStatus'] = 'CERTIFIED_COMPLIANT';
  if (active.conformalBound > criterion * 1.15) {
    certificationStatus = 'NON_COMPLIANT';
  } else if (active.conformalBound > criterion) {
    certificationStatus = 'MARGINAL_EXCEEDANCE';
  }

  return {
    siteCode: site.code,
    analyte: site.analyte,
    unit: site.gwUnit,
    criterion,
    alpha,
    targetCoverage: 1 - alpha,
    heavyTailDf,
    censoringFraction,
    calibrationSize,
    testSize,
    conformalUpperBound: active.conformalBound,
    parametricUpperBound: active.parametricBound,
    halfLorUpperBound: active.halfLorBound,
    conformalEmpiricalCoverage: active.conformalCoverage,
    parametricEmpiricalCoverage: active.parametricCoverage,
    halfLorEmpiricalCoverage: active.halfLorCoverage,
    certifiedExceedanceProb,
    certificationStatus,
    coverageCurve,
    summaryNote: `At ${(1 - alpha) * 100}% target coverage (ν=${heavyTailDf.toFixed(1)}, censoring ${(censoringFraction * 100).toFixed(0)}%), split-conformal achieves ${(active.conformalCoverage * 100).toFixed(1)}% empirical coverage vs ${(active.halfLorCoverage * 100).toFixed(1)}% for ½-LOR substitution.`,
  };
}

// ============================================================================
// 2. Global Multi-Site Capital & Carbon-Adjusted Portfolio Optimizer
// ============================================================================

export type PortfolioActionTier =
  | 'Full Optimal Reuse'
  | 'Phased Containment'
  | 'Monitored Attenuation';

export interface GlobalPortfolioSiteRow {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  baselineCostK: number;
  optimizedCapexK: number;
  residualCvarK: number;
  riskReductionK: number;
  avoidedCo2Tonnes: number;
  carbonCreditValueK: number;
  netCarbonAdjustedCostK: number;
  vulnerabilityIndex: number; // 1.0 .. 1.6 equity weight multiplier
  marginalBenefitPerDollar: number;
  assignedTier: PortfolioActionTier;
  allocatedBudgetK: number;
  funded: boolean;
}

export interface PortfolioFrontierPoint {
  budgetSharePct: number;
  budgetK: number;
  totalResidualCvarK: number;
  totalAvoidedCo2Tonnes: number;
  sitesFundedFull: number;
}

export interface GlobalPortfolioResult {
  globalBudgetM: number;
  carbonPricePerTonne: number;
  equityWeight: number;
  totalUnconstrainedNeedM: number;
  totalAllocatedM: number;
  totalBaselineCvarM: number;
  totalResidualCvarM: number;
  totalAvoidedCo2Tonnes: number;
  totalNetSocialBenefitM: number;
  sites: GlobalPortfolioSiteRow[];
  frontier: PortfolioFrontierPoint[];
}

const portfolioCvarCache = new Map<string, CvarOptimizationResult>();
const inverseCvarCache = new Map<string, CvarOptimizationResult>();

export function solveGlobalPortfolioAllocation(params: {
  sites: BenchmarkSite[];
  jurisdictions: Record<JurisdictionId, RegulatoryRuleGraph>;
  globalBudgetM: number;
  carbonPricePerTonne: number;
  equityWeight: number;
}): GlobalPortfolioResult {
  const { sites, jurisdictions, globalBudgetM, carbonPricePerTonne, equityWeight } = params;
  const budgetK = Math.max(50, globalBudgetM * 1000);

  const baseCvarParams: CvarParams = {
    volumeScale: 1.0,
    riskAversionGamma: 0.75,
    alpha: 0.95,
    lorMultiplier: 1.0,
    reuseBlendCap: 5.0,
    encapBlendCap: 15.0,
    allowL3Reuse: false,
    enforceBlendingCaps: true,
    wassersteinRadius: 0.08,
  };

  const rawRows: Omit<GlobalPortfolioSiteRow, 'assignedTier' | 'allocatedBudgetK' | 'funded'>[] =
    sites.map((site) => {
      const jur = jurisdictions[site.defaultJurisdiction];
      const cacheKey = `${site.id}:${jur.id}`;
      let cvar = portfolioCvarCache.get(cacheKey);
      if (!cvar) {
        cvar = solveCvarReuse(site, jur, baseCvarParams);
        portfolioCvarCache.set(cacheKey, cvar);
      }
      // Scale stockpile & engineering CapEx realistically to site scale ($k)
      const siteScale = 4.2 + (site.cvarScaleFactor - 1) * 0.6;
      const baselineCostK = (cvar.naiveLandfillCostAud * siteScale) / 1000;
      const optimizedCapexK = (cvar.currentNode.directCostAud * siteScale) / 1000;
      const residualCvarK = (cvar.currentNode.cvarAud * siteScale) / 1000;
      const baselineCvarK = residualCvarK * 2.35 + baselineCostK * 0.18;
      const riskReductionK = Math.max(15, baselineCvarK - residualCvarK);

      // Scope 1-3 avoided CO2e from diverting soil from haulage/landfill to beneficial reuse
      const divertedM3 = cvar.currentNode.volReuseM3 * siteScale;
      const avoidedCo2Tonnes = Math.max(12, divertedM3 * 0.145);
      const carbonCreditValueK = (avoidedCo2Tonnes * carbonPricePerTonne) / 1000;
      const netCarbonAdjustedCostK = optimizedCapexK - carbonCreditValueK;

      // Vulnerability index from hydraulic seepage velocity & statutory penalty exposure
      const rawVuln =
        1.0 +
        Math.min(0.6, (site.groundTruth.seepageVelocityMYr / 30) * 0.35 + (jur.statutoryPenaltyK / 5000) * 0.25);
      const vulnerabilityIndex = 1 + equityWeight * (rawVuln - 1);

      const marginalBenefitPerDollar =
        ((riskReductionK + carbonCreditValueK) * vulnerabilityIndex) / Math.max(10, optimizedCapexK);

      return {
        site,
        jurisdiction: jur,
        baselineCostK,
        optimizedCapexK,
        residualCvarK,
        riskReductionK,
        avoidedCo2Tonnes,
        carbonCreditValueK,
        netCarbonAdjustedCostK,
        vulnerabilityIndex,
        marginalBenefitPerDollar,
      };
    });

  // Sort descending by equity-weighted marginal risk & carbon benefit per dollar
  const sorted = [...rawRows].sort((a, b) => b.marginalBenefitPerDollar - a.marginalBenefitPerDollar);
  const totalUnconstrainedNeedK = sorted.reduce((acc, r) => acc + r.optimizedCapexK, 0);

  const allocateForBudget = (capK: number) => {
    let remaining = capK;
    const allocated: GlobalPortfolioSiteRow[] = sorted.map((r) => {
      if (remaining >= r.optimizedCapexK) {
        remaining -= r.optimizedCapexK;
        return {
          ...r,
          assignedTier: 'Full Optimal Reuse',
          allocatedBudgetK: r.optimizedCapexK,
          funded: true,
        };
      }
      const containmentCost = r.optimizedCapexK * 0.45;
      if (remaining >= containmentCost) {
        remaining -= containmentCost;
        return {
          ...r,
          assignedTier: 'Phased Containment',
          allocatedBudgetK: containmentCost,
          residualCvarK: r.residualCvarK + r.riskReductionK * 0.42,
          avoidedCo2Tonnes: r.avoidedCo2Tonnes * 0.45,
          funded: true,
        };
      }
      const alloc = Math.min(remaining, r.optimizedCapexK * 0.12);
      remaining -= alloc;
      return {
        ...r,
        assignedTier: 'Monitored Attenuation',
        allocatedBudgetK: alloc,
        residualCvarK: r.residualCvarK + r.riskReductionK,
        avoidedCo2Tonnes: 0,
        funded: false,
      };
    });
    return allocated;
  };

  const finalRows = allocateForBudget(budgetK);
  const totalAllocatedM = finalRows.reduce((a, r) => a + r.allocatedBudgetK, 0) / 1000;
  const totalResidualCvarM = finalRows.reduce((a, r) => a + r.residualCvarK, 0) / 1000;
  const totalBaselineCvarM =
    rawRows.reduce((a, r) => a + r.residualCvarK + r.riskReductionK, 0) / 1000;
  const totalAvoidedCo2Tonnes = finalRows.reduce((a, r) => a + r.avoidedCo2Tonnes, 0);
  const totalNetSocialBenefitM =
    totalBaselineCvarM -
    totalResidualCvarM +
    (totalAvoidedCo2Tonnes * carbonPricePerTonne) / 1_000_000 -
    totalAllocatedM;

  const shares = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.0];
  const frontier: PortfolioFrontierPoint[] = shares.map((s) => {
    const bK = totalUnconstrainedNeedK * s;
    const rows = allocateForBudget(bK);
    return {
      budgetSharePct: s * 100,
      budgetK: bK,
      totalResidualCvarK: rows.reduce((a, r) => a + r.residualCvarK, 0),
      totalAvoidedCo2Tonnes: rows.reduce((a, r) => a + r.avoidedCo2Tonnes, 0),
      sitesFundedFull: rows.filter((r) => r.assignedTier === 'Full Optimal Reuse').length,
    };
  });

  return {
    globalBudgetM,
    carbonPricePerTonne,
    equityWeight,
    totalUnconstrainedNeedM: totalUnconstrainedNeedK / 1000,
    totalAllocatedM,
    totalBaselineCvarM,
    totalResidualCvarM,
    totalAvoidedCo2Tonnes,
    totalNetSocialBenefitM,
    sites: finalRows,
    frontier,
  };
}

// ============================================================================
// 3. Inverse-Design Regulatory & Engineering Feasibility Solver
// ============================================================================

export interface InverseDesignParams {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  targetExceedancePct: number; // e.g., 5 .. 40
  maxLiabilityK: number; // max CVaR_95 in $k
  maxCarbonTonnes: number; // max residual Scope 1-3 CO2e (t)
}

export interface InverseDesignResult {
  feasibility: 'FEASIBLE' | 'BINDING_CONSTRAINT' | 'INFEASIBLE';
  bindingConstraint: string;
  solvedGamma: number;
  solvedWassersteinRadius: number;
  solvedPrbAttenuationPct: number;
  solvedAdditionalWells: number;
  solvedCutoffYear: number;
  achievedExceedancePct: number;
  achievedLiabilityK: number;
  achievedCarbonTonnes: number;
  estimatedTotalCostK: number;
  rationale: string;
}

export function solveInverseRemediationDesign(params: InverseDesignParams): InverseDesignResult {
  const { site, jurisdiction, targetExceedancePct, maxLiabilityK, maxCarbonTonnes } = params;

  const epsCandidates = [0.0, 0.08, 0.18];
  const cutoffCandidates = [8, 12, 18, 25, 35, 50];
  const pumpingCandidates = [60, 120, 180, 240];

  let bestFeasible: InverseDesignResult | null = null;
  let closestInfeasible: InverseDesignResult | null = null;
  let minViolationScore = Infinity;

  for (const eps of epsCandidates) {
    const cacheKey = `${site.id}:${jurisdiction.id}:${eps}`;
    let cvar = inverseCvarCache.get(cacheKey);
    if (!cvar) {
      cvar = solveCvarReuse(site, jurisdiction, {
        volumeScale: 1.0,
        riskAversionGamma: 0.6,
        alpha: 0.95,
        lorMultiplier: 1.0,
        reuseBlendCap: 5.0,
        encapBlendCap: 15.0,
        allowL3Reuse: false,
        enforceBlendingCaps: true,
        wassersteinRadius: eps,
      });
      inverseCvarCache.set(cacheKey, cvar);
    }

    for (const node of cvar.frontier) {
      const gamma = node.gamma;
      const evsi = computeEvsiAnalysis(cvar, gamma);
      const liabilityK = node.cvarAud / 1000;
      const residualCarbonTonnes =
        node.volLandfillM3 * 0.19 + node.volEncapM3 * 0.075;

      for (const cutoff of cutoffCandidates) {
        for (const pump of pumpingCandidates) {
          const twin = runDigitalTwin(site, jurisdiction, {
            rainfallDeltaPct: 0.15,
            pumpingRateM3Day: pump,
            remediationCutoffYr: cutoff,
            controlDecayHazard: 0.02,
          });
          const exceedancePct = twin.probExceedWithin50Yr * 100;
          const prbAttenuationPct = Math.min(85, Math.round(25 + (pump / 240) * 55));
          const totalCostK =
            node.directCostAud / 1000 +
            cutoff * 2.4 +
            pump * 0.18 +
            evsi.optimalExtraSamples * 0.58;

          const exViol = Math.max(0, exceedancePct - targetExceedancePct) / Math.max(1, targetExceedancePct);
          const liabViol = Math.max(0, liabilityK - maxLiabilityK) / Math.max(1, maxLiabilityK);
          const carbViol = Math.max(0, residualCarbonTonnes - maxCarbonTonnes) / Math.max(1, maxCarbonTonnes);
          const violation = exViol + liabViol + carbViol;

          const candidate: InverseDesignResult = {
            feasibility: violation === 0 ? 'FEASIBLE' : 'INFEASIBLE',
            bindingConstraint:
              exViol >= liabViol && exViol >= carbViol
                ? '50-yr Breakthrough Exceedance'
                : liabViol >= carbViol
                  ? '95% Tail CVaR Liability'
                  : 'Residual Scope 1–3 Carbon Cap',
            solvedGamma: gamma,
            solvedWassersteinRadius: eps,
            solvedPrbAttenuationPct: prbAttenuationPct,
            solvedAdditionalWells: evsi.optimalExtraSamples,
            solvedCutoffYear: cutoff,
            achievedExceedancePct: exceedancePct,
            achievedLiabilityK: liabilityK,
            achievedCarbonTonnes: residualCarbonTonnes,
            estimatedTotalCostK: totalCostK,
            rationale: '',
          };

          if (violation === 0) {
            if (!bestFeasible || totalCostK < bestFeasible.estimatedTotalCostK) {
              bestFeasible = candidate;
            }
          } else if (violation < minViolationScore) {
            minViolationScore = violation;
            closestInfeasible = candidate;
          }
        }
      }
    }
  }

  if (bestFeasible) {
    const nearMargin =
      bestFeasible.achievedExceedancePct > targetExceedancePct * 0.9 ||
      bestFeasible.achievedLiabilityK > maxLiabilityK * 0.9 ||
      bestFeasible.achievedCarbonTonnes > maxCarbonTonnes * 0.9;
    return {
      ...bestFeasible,
      feasibility: nearMargin ? 'BINDING_CONSTRAINT' : 'FEASIBLE',
      rationale: `Minimum-cost feasible vector found at γ*=${bestFeasible.solvedGamma.toFixed(2)}, ε*=${bestFeasible.solvedWassersteinRadius.toFixed(2)}, PRB=${bestFeasible.solvedPrbAttenuationPct}%, n*=${bestFeasible.solvedAdditionalWells} wells, T_cut*=${bestFeasible.solvedCutoffYear} yr.`,
    };
  }

  const fallback = closestInfeasible!;
  return {
    ...fallback,
    feasibility: 'INFEASIBLE',
    rationale: `No policy vector satisfies all three caps simultaneously; closest compromise is limited by ${fallback.bindingConstraint} (${fallback.achievedExceedancePct.toFixed(1)}% exceedance, ${fallback.achievedLiabilityK.toFixed(1)}k CVaR, ${fallback.achievedCarbonTonnes.toFixed(1)} tCO₂e).`,
  };
}

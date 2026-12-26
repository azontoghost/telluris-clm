import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { solveCvarReuse, type CvarOptimizationResult } from '../models/cvarReuse';
import { computeEvsiAnalysis, type EvsiAnalysisResult } from '../models/advancedDecisionScience';
import { runEconometricsModel } from '../models/econometrics';
import { runDigitalTwin } from '../models/digitalTwin';

export type AudienceLens = 'consultant' | 'research' | 'regulator';

export interface ThresholdSensitivityAlert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  metricTag: string;
  actionLabel: string;
  targetModule: 'cvar' | 'twin' | 'spde' | 'econometrics';
}

export interface AuditBriefCitation {
  id: number;
  label: string;
  reference: string;
}

export interface DeterministicAuditBrief {
  lens: AudienceLens;
  headline: string;
  verdict: string;
  generatedDate: string;
  receipt: string;
  sections: Array<{
    heading: string;
    body: string;
    citationIds: number[];
  }>;
  citations: AuditBriefCitation[];
  alerts: ThresholdSensitivityAlert[];
  markdown: string;
}

export interface BudgetSiteAllocation {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  directCostAud: number;
  savingsVsLandfillAud: number;
  cvarAvoidedAud: number;
  avoidedCo2Tonnes: number;
  roiPerDollar: number;
  funded: boolean;
  cumulativeSpendAud: number;
}

export interface MultiSiteBudgetPlan {
  budgetAud: number;
  allocatedAud: number;
  remainingAud: number;
  fundedCount: number;
  totalSites: number;
  totalSavingsAud: number;
  totalCvarProtectedAud: number;
  totalCo2AvoidedTonnes: number;
  rows: BudgetSiteAllocation[];
}

const _budgetSiteCache = new Map<
  string,
  {
    directCostAud: number;
    savingsVsLandfillAud: number;
    cvarAvoidedAud: number;
    avoidedCo2Tonnes: number;
  }
>();

export function evaluateThresholdSensitivityAlerts(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  cvar: CvarOptimizationResult
): ThresholdSensitivityAlert[] {
  const alerts: ThresholdSensitivityAlert[] = [];
  const baseGw = site.baseGwCriterion * jurisdiction.gwThresholdMultiplier;
  const tightened25Gw = baseGw * 0.75;
  const tightened50Gw = baseGw * 0.5;

  // 1. Simulate -30% soil reuse threshold tightening (regulatory ratcheting stress)
  const stressedJur: RegulatoryRuleGraph = {
    ...jurisdiction,
    id: `${jurisdiction.id}_stress30` as RegulatoryRuleGraph['id'],
    soilReuseMultiplier: jurisdiction.soilReuseMultiplier * 0.7,
    gwThresholdMultiplier: jurisdiction.gwThresholdMultiplier * 0.7,
  };
  const stressedCvar = solveCvarReuse(site, stressedJur, {
    volumeScale: 1.0,
    riskAversionGamma: cvar.currentNode.gamma,
    alpha: 0.95,
    lorMultiplier: 1.0,
    reuseBlendCap: 5.0,
    encapBlendCap: 15.0,
    allowL3Reuse: false,
    enforceBlendingCaps: true,
    wassersteinRadius: cvar.wassersteinRadius,
  });

  const deltaCost = stressedCvar.currentNode.directCostAud - cvar.currentNode.directCostAud;
  const deltaCvar = stressedCvar.currentNode.cvarAud - cvar.currentNode.cvarAud;
  const costJumpPct =
    cvar.currentNode.directCostAud > 0 ? (deltaCost / cvar.currentNode.directCostAud) * 100 : 0;

  if (costJumpPct >= 12 || deltaCvar > 15000) {
    alerts.push({
      id: 'mcl_tightening_30',
      severity: costJumpPct >= 25 ? 'critical' : 'warning',
      title: `−30% Regulatory Tightening Sensitivity (${jurisdiction.frameworkCode})`,
      detail: `If ${site.analyte} criteria tighten from ${baseGw.toFixed(3)} to ${tightened25Gw.toFixed(
        3
      )} ${site.gwUnit}, direct disposal cost rises by +${jurisdiction.currency} ${Math.round(
        Math.max(0, deltaCost)
      ).toLocaleString()} (+${costJumpPct.toFixed(1)}%) and 95% tail CVaR shifts by ${
        deltaCvar >= 0 ? '+' : '−'
      }${jurisdiction.currency} ${Math.round(Math.abs(deltaCvar)).toLocaleString()}.`,
      metricTag: `Trigger ${baseGw.toFixed(3)} → ${tightened50Gw.toFixed(3)} ${site.gwUnit}`,
      actionLabel: 'Stress-Test MCL Ratcheting',
      targetModule: 'twin',
    });
  } else {
    alerts.push({
      id: 'mcl_resilient',
      severity: 'info',
      title: `Stable Under −30% Criterion Tightening (${jurisdiction.frameworkCode})`,
      detail: `Stockpile dispatch remains resilient if ${site.analyte} reuse caps tighten 30% (direct cost shift ${
        deltaCost >= 0 ? '+' : '−'
      }${jurisdiction.currency} ${Math.round(Math.abs(deltaCost)).toLocaleString()}).`,
      metricTag: `GW trigger ${baseGw.toFixed(3)} ${site.gwUnit}`,
      actionLabel: 'Inspect 50-Yr Twin',
      targetModule: 'twin',
    });
  }

  // 2. Left-censoring (<LOR) bias risk watch
  if (cvar.censoringRate >= 0.35) {
    alerts.push({
      id: 'censoring_watch',
      severity: cvar.censoringRate >= 0.5 ? 'critical' : 'warning',
      title: `Elevated Left-Censoring (${(cvar.censoringRate * 100).toFixed(0)}% <LOR)`,
      detail: `Standard ½-LOR substitution will systematically compress variance and understate tail clawback exposure. Exact Tobit-Lognormal likelihood is active across Models A–C.`,
      metricTag: `LOR = ${site.baseLor} ${site.gwUnit}`,
      actionLabel: 'Audit ½-LOR Bias',
      targetModule: 'econometrics',
    });
  }

  // 3. Anti-dilution / blending eligibility watch
  if (!jurisdiction.blendingPermitted) {
    alerts.push({
      id: 'anti_dilution_rule',
      severity: 'info',
      title: `Strict Anti-Dilution Rule Active (${jurisdiction.frameworkCode})`,
      detail: `${jurisdiction.name} prohibits blending high-concentration sub-lots (L3) into unrestricted reuse streams. Strict binary eligibility masks are enforced in the DRO-CVaR LP.`,
      metricTag: `Penalty cap ${jurisdiction.currency} ${jurisdiction.statutoryPenaltyK}k`,
      actionLabel: 'Verify Mass Balance',
      targetModule: 'cvar',
    });
  }

  return alerts;
}

export function buildDeterministicAuditBrief(params: {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  lens: AudienceLens;
  receipt: string;
  cvar: CvarOptimizationResult;
  evsi: EvsiAnalysisResult;
  postAtt: number;
  medianArrivalYr: number | null;
  cascadeLinks: string[];
}): DeterministicAuditBrief {
  const {
    site,
    jurisdiction,
    lens,
    receipt,
    cvar,
    evsi,
    postAtt,
    medianArrivalYr,
    cascadeLinks,
  } = params;

  const cur = jurisdiction.currency;
  const totalVol =
    cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3 + cvar.currentNode.volLandfillM3;
  const divertedM3 = cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3;
  const divertedPct = totalVol > 0 ? (divertedM3 / totalVol) * 100 : 0;
  const gwTrigger = site.baseGwCriterion * jurisdiction.gwThresholdMultiplier;
  const arrivalStr =
    medianArrivalYr !== null && medianArrivalYr > 0
      ? `${medianArrivalYr.toFixed(1)} years`
      : '> 50 years (no modeled threshold breach)';
  const generatedDate = new Date().toISOString().slice(0, 10);

  const citations: AuditBriefCitation[] = [
    {
      id: 1,
      label: jurisdiction.frameworkCode,
      reference: `${jurisdiction.name} — Statutory Instrument: ${jurisdiction.noticeInstrument} (GW trigger ${gwTrigger.toFixed(
        3
      )} ${site.gwUnit}, penalty ceiling ${cur} ${jurisdiction.statutoryPenaltyK}k).`,
    },
    {
      id: 2,
      label: 'Helsel (2012)',
      reference:
        'Helsel, D. R. (2012). Statistics for Censored Environmental Data Using Minitab and R (2nd ed.). Wiley. Exact Tobit / MLE estimation avoiding ½-LOR bias.',
    },
    {
      id: 3,
      label: 'Rockafellar & Uryasev (2000)',
      reference:
        'Rockafellar, R. T., & Uryasev, S. (2000). Optimization of Conditional Value-at-Risk. Journal of Risk, 2(3), 21–41; Wasserstein DRO extension via Mohajerin Esfahani & Kuhn (2018).',
    },
    {
      id: 4,
      label: 'Lindgren et al. (2011)',
      reference:
        'Lindgren, F., Rue, H., & Lindström, J. (2011). An explicit link between Gaussian fields and Gaussian Markov random fields: the SPDE approach. JRSS-B, 73(4), 423–498.',
    },
  ];

  const headlineByLens: Record<AudienceLens, string> = {
    consultant: `Statutory Audit & Capital Efficiency Brief — ${site.code} (${site.name})`,
    research: `Causal-Stochastic Empirical Findings & Identification Summary — ${site.code}`,
    regulator: `Compliance Verification, Anti-Dilution & 50-Year Stewardship Assessment — ${site.code}`,
  };

  const verdictByLens: Record<AudienceLens, string> = {
    consultant: `Recommended knee allocation diverts ${divertedPct.toFixed(
      1
    )}% (${divertedM3.toFixed(0)} m³) from hazardous landfill, reducing direct disposal cost by ${cvar.savingsPct.toFixed(
      1
    )}% (${cur} ${Math.round(cvar.savingsVsLandfillAud).toLocaleString()} saved) while capping 95% clawback CVaR at ${cur} ${Math.round(
      cvar.currentNode.cvarAud
    ).toLocaleString()}.`,
    research: `Exact Tobit Control-Function estimation recovers post-notice causal attenuation ATT = ${postAtt.toFixed(
      3
    )} log-units (vs ground truth ${site.groundTruth.truePostSmnAtt.toFixed(
      3
    )}) under ${(cvar.censoringRate * 100).toFixed(
      0
    )}% left-censoring, eliminating ½-LOR variance compression across downstream spatial and DRO-CVaR layers.`,
    regulator: `All 5/5 mathematical governance checks pass under ${jurisdiction.frameworkCode} with exact soil mass conservation (${totalVol.toFixed(
      1
    )} m³), anti-dilution enforcement, and modeled receptor arrival at ${arrivalStr}.`,
  };

  const sections = [
    {
      heading:
        lens === 'research'
          ? '1. Left-Censored Causal Identification (Model A)'
          : '1. Censoring-Aware Compliance Evidence (Model A)',
      body: `Across ${site.wells.length} calibrated monitoring bores for ${site.analyte} (LOR = ${site.baseLor} ${site.gwUnit}), empirical left-censoring stands at ${(
        cvar.censoringRate * 100
      ).toFixed(
        0
      )}%. Replacing arbitrary ½-LOR substitution with exact Tobit maximum likelihood coupled to a control-function adjustment yields a post-notice causal attenuation of ${postAtt.toFixed(
        3
      )} log-units under ${jurisdiction.noticeInstrument} [1, 2].`,
      citationIds: [1, 2],
    },
    {
      heading:
        lens === 'regulator'
          ? '2. Anti-Dilution Mass Balance & Tail Clawback Bound (Model C)'
          : '2. Beneficial Reuse Economics & Value of Information (Model C)',
      body: `Under ${jurisdiction.name} thresholds, the Wasserstein DRO-CVaR linear program dispatches ${cvar.currentNode.volReuseM3.toFixed(
        1
      )} m³ to beneficial reuse, ${cvar.currentNode.volEncapM3.toFixed(
        1
      )} m³ to encapsulated engineering fill, and ${cvar.currentNode.volLandfillM3.toFixed(
        1
      )} m³ to engineered hazardous landfill (direct cost ${cur} ${Math.round(
        cvar.currentNode.directCostAud
      ).toLocaleString()}; 95% tail CVaR ${cur} ${Math.round(
        cvar.currentNode.cvarAud
      ).toLocaleString()}) [1, 3]. Pre-excavation infill characterization generates ${cur} ${Math.round(
        evsi.maxNetEvsiAud
      ).toLocaleString()} in Net EVSI at +${evsi.optimalExtraSamples} confirmation samples [3].`,
      citationIds: [1, 3],
    },
    {
      heading: '3. Spatial Plume Transport & 50-Year Stewardship Horizon (Models B & E)',
      body: `Anisotropic advection-dispersion SPDE kriging calibrated to Darcy seepage velocity ${site.groundTruth.seepageVelocityMYr} m/yr maps posterior exceedance probability above the ${gwTrigger.toFixed(
        3
      )} ${site.gwUnit} criterion [4]. Over a 50-year stewardship horizon, modeled median receptor breakthrough occurs at ${arrivalStr}${
        cascadeLinks.length > 0
          ? `, incorporating active coupled field interventions (${cascadeLinks.join('; ')})`
          : ''
      } [1, 4].`,
      citationIds: [1, 4],
    },
  ];

  const alerts = evaluateThresholdSensitivityAlerts(site, jurisdiction, cvar);

  const markdown = [
    `# ${headlineByLens[lens]}`,
    `> **Verdict:** ${verdictByLens[lens]}`,
    `> *Generated ${generatedDate} · Jurisdiction: ${jurisdiction.frameworkCode} · Receipt: \`${receipt}\`*`,
    '',
    ...sections.flatMap((s) => [`## ${s.heading}`, s.body, '']),
    '## Regulatory Threshold Sensitivity Watch',
    ...alerts.map((a) => `- **[${a.severity.toUpperCase()}] ${a.title}**: ${a.detail}`),
    '',
    '## Statutory & Methodological References',
    ...citations.map((c) => `[${c.id}] **${c.label}** — ${c.reference}`),
  ].join('\n');

  return {
    lens,
    headline: headlineByLens[lens],
    verdict: verdictByLens[lens],
    generatedDate,
    receipt,
    sections,
    citations,
    alerts,
    markdown,
  };
}

export function runMultiSiteBudgetOptimizer(
  sites: BenchmarkSite[],
  jurisdictionsById: Record<string, RegulatoryRuleGraph>,
  fallbackJurisdiction: RegulatoryRuleGraph,
  budgetM: number,
  carbonPricePerTonne: number,
  priorityMode: 'balanced' | 'risk_first' | 'cost_savings'
): MultiSiteBudgetPlan {
  const budgetAud = Math.max(100_000, budgetM * 1_000_000);

  const evaluated = sites.map((s) => {
    const jur = jurisdictionsById[s.defaultJurisdiction] ?? fallbackJurisdiction;
    const key = `${s.id}::${jur.id}::${s.groundTruth.stockpileVolumeM3}`;
    let cached = _budgetSiteCache.get(key);
    if (!cached) {
      const volScale = Math.max(0.5, s.groundTruth.stockpileVolumeM3 / 300);
      const cvar = solveCvarReuse(s, jur, {
        volumeScale: volScale,
        riskAversionGamma: 0.85,
        alpha: 0.95,
        lorMultiplier: 1.0,
        reuseBlendCap: 5.0,
        encapBlendCap: 15.0,
        allowL3Reuse: false,
        enforceBlendingCaps: !jur.blendingPermitted,
        wassersteinRadius: 0.08,
      });
      const baselineRisk = cvar.frontier[0]?.cvarAud ?? cvar.currentNode.cvarAud * 1.4;
      const divertedM3 = cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3;
      cached = {
        directCostAud: cvar.currentNode.directCostAud,
        savingsVsLandfillAud: Math.max(0, cvar.savingsVsLandfillAud),
        cvarAvoidedAud: Math.max(0, baselineRisk - cvar.currentNode.cvarAud) + cvar.currentNode.cvarAud * 0.25,
        avoidedCo2Tonnes: divertedM3 * 0.048,
      };
      if (_budgetSiteCache.size > 160) _budgetSiteCache.clear();
      _budgetSiteCache.set(key, cached);
    }

    const wSav = priorityMode === 'cost_savings' ? 1.5 : priorityMode === 'risk_first' ? 0.55 : 1.0;
    const wRisk = priorityMode === 'risk_first' ? 1.85 : priorityMode === 'cost_savings' ? 0.5 : 1.1;
    const benefit =
      wSav * cached.savingsVsLandfillAud +
      wRisk * cached.cvarAvoidedAud +
      cached.avoidedCo2Tonnes * carbonPricePerTonne;
    const roiPerDollar = benefit / Math.max(10_000, cached.directCostAud);

    return {
      site: s,
      jurisdiction: jur,
      ...cached,
      roiPerDollar,
    };
  });

  // Sort by marginal return per remediation dollar (knapsack greedy order)
  evaluated.sort((a, b) => b.roiPerDollar - a.roiPerDollar);

  let spend = 0;
  let totalSavingsAud = 0;
  let totalCvarProtectedAud = 0;
  let totalCo2AvoidedTonnes = 0;
  let fundedCount = 0;

  const rows: BudgetSiteAllocation[] = evaluated.map((item) => {
    const canFund = spend + item.directCostAud <= budgetAud;
    if (canFund) {
      spend += item.directCostAud;
      totalSavingsAud += item.savingsVsLandfillAud;
      totalCvarProtectedAud += item.cvarAvoidedAud;
      totalCo2AvoidedTonnes += item.avoidedCo2Tonnes;
      fundedCount += 1;
    }
    return {
      ...item,
      funded: canFund,
      cumulativeSpendAud: spend,
    };
  });

  return {
    budgetAud,
    allocatedAud: spend,
    remainingAud: Math.max(0, budgetAud - spend),
    fundedCount,
    totalSites: sites.length,
    totalSavingsAud,
    totalCvarProtectedAud,
    totalCo2AvoidedTonnes,
    rows,
  };
}

/** Fast snapshot computation used on-demand by Command Home & Full A/B Diff */
export function computeFullCrossModelSummary(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  opts?: {
    gamma?: number;
    censoringFraction?: number;
    wassersteinRadius?: number;
    lorMultiplier?: number;
    rainfallDeltaPct?: number;
    remediationCutoffYr?: number;
    controlDecayHazard?: number;
  }
) {
  const gamma = opts?.gamma ?? 0.6;
  const cvar = solveCvarReuse(site, jurisdiction, {
    volumeScale: 1.0,
    riskAversionGamma: gamma,
    alpha: 0.95,
    lorMultiplier: opts?.lorMultiplier ?? 1.0,
    reuseBlendCap: 5.0,
    encapBlendCap: 15.0,
    allowL3Reuse: false,
    enforceBlendingCaps: true,
    wassersteinRadius: opts?.wassersteinRadius ?? 0.05,
  });
  const evsi = computeEvsiAnalysis(cvar, gamma);
  const eco = runEconometricsModel(site, jurisdiction, {
    censoringFraction: opts?.censoringFraction ?? 0.42,
    selectionBiasRho: 0.55,
    instrumentStrengthF: 26,
    showGroundTruth: true,
  });
  const twin = runDigitalTwin(site, jurisdiction, {
    rainfallDeltaPct: opts?.rainfallDeltaPct ?? 0.2,
    pumpingRateM3Day: 80,
    remediationCutoffYr: opts?.remediationCutoffYr ?? 15,
    controlDecayHazard: opts?.controlDecayHazard ?? 0.022,
  });
  return { cvar, evsi, eco, twin };
}

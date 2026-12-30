import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

/* ============================================================================
 * 1. ASTM E2137 MONTE CARLO ENVIRONMENTAL LIABILITY RESERVE & ARO ENGINE
 *    (Deterministic Mulberry32 Seeded PRNG, N=2000, ASC 410-30 / IAS 37)
 * ========================================================================== */

export interface LiabilityCostLine {
  id: string;
  label: string;
  lowK: number; // $k optimistic (P10-like min)
  modeK: number; // $k most likely
  highK: number; // $k pessimistic
  timingYears: number; // midpoint spend year (0..25)
  probabilityPct: number; // likelihood of triggering (e.g. 100% base, 35% contingency)
}

export interface LiabilityReserveParams {
  discountRatePct: number; // credit-adjusted risk-free rate r_d
  escalationRatePct: number; // inflation g
  bookedReserveK: number; // currently booked ARO reserve ($k)
  horizonYears: number;
  lines: LiabilityCostLine[];
}

export interface LiabilityReserveResult {
  meanUndiscountedK: number;
  p10K: number;
  p50K: number;
  p80K: number;
  p90K: number;
  aroNpvP50K: number;
  aroNpvP80K: number;
  reserveGapVsP80K: number; // positive = under-reserved
  adequacyStatus: 'Adequate (>= P80)' | 'Watch (P50–P80)' | 'Under-Reserved (< P50)';
  histogramBins: { label: string; midK: number; count: number; cumPct: number }[];
  annualCashFlow: { year: number; expectedK: number; p80K: number; cumExpectedK: number }[];
  lineDrivers: { id: string; label: string; expectedK: number; varianceSharePct: number }[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleTriangular(u: number, min: number, mode: number, max: number): number {
  const lo = Math.min(min, mode, max);
  const hi = Math.max(min, mode, max);
  const m = Math.max(lo, Math.min(hi, mode));
  if (hi - lo < 1e-9) return m;
  const fc = (m - lo) / (hi - lo);
  if (u < fc) {
    return lo + Math.sqrt(u * (hi - lo) * (m - lo));
  }
  return hi - Math.sqrt((1 - u) * (hi - lo) * (hi - m));
}

export function getDefaultLiabilityParams(
  site: BenchmarkSite,
  baseDirectCost: number,
  ltmoSavings?: number | null
): LiabilityReserveParams {
  const baseK = Math.max(280, Math.round(baseDirectCost / 1000));
  const ltmoAdjK = ltmoSavings ? Math.round(ltmoSavings / 1000) : 0;
  return {
    discountRatePct: 4.5,
    escalationRatePct: 2.8,
    bookedReserveK: Math.round(baseK * 1.15),
    horizonYears: 15,
    lines: [
      { id: 'l1', label: 'Phase II / Supplemental Delineation', lowK: Math.round(baseK * 0.08), modeK: Math.round(baseK * 0.12), highK: Math.round(baseK * 0.2), timingYears: 1, probabilityPct: 100 },
      { id: 'l2', label: 'Source Zone Remedy CapEx', lowK: Math.round(baseK * 0.42), modeK: Math.round(baseK * 0.58), highK: Math.round(baseK * 0.92), timingYears: 2, probabilityPct: 100 },
      { id: 'l3', label: 'Ex-Situ Disposal & Waste Surcharge', lowK: Math.round(baseK * 0.12), modeK: Math.round(baseK * 0.22), highK: Math.round(baseK * 0.45), timingYears: 3, probabilityPct: 90 },
      { id: 'l4', label: 'Active O&M & Treatment Plant (10-Yr)', lowK: Math.round(baseK * 0.14), modeK: Math.round(baseK * 0.24), highK: Math.round(baseK * 0.42), timingYears: 7, probabilityPct: 100 },
      { id: 'l5', label: 'Long-Term Monitoring (LTMO)', lowK: Math.max(35, Math.round(baseK * 0.09) - ltmoAdjK), modeK: Math.max(55, Math.round(baseK * 0.14) - ltmoAdjK), highK: Math.max(90, Math.round(baseK * 0.24) - Math.round(ltmoAdjK * 0.5)), timingYears: 10, probabilityPct: 100 },
      { id: 'l6', label: 'Contingency: Off-Site VI / Plume Rebound', lowK: Math.round(baseK * 0.1), modeK: Math.round(baseK * 0.28), highK: Math.round(baseK * 0.65), timingYears: 6, probabilityPct: 45 },
    ],
  };
}

export function computeLiabilityReserve(p: LiabilityReserveParams, seedKey = 2137): LiabilityReserveResult {
  const N = 2000;
  const rng = mulberry32(seedKey);
  const totals: number[] = new Array(N);
  const npvs: number[] = new Array(N);
  const lineSamples: number[][] = p.lines.map(() => new Array(N));
  const r = p.discountRatePct / 100;
  const g = p.escalationRatePct / 100;

  for (let i = 0; i < N; i++) {
    let sumUndisc = 0;
    let sumNpv = 0;
    for (let j = 0; j < p.lines.length; j++) {
      const line = p.lines[j];
      const triggers = rng() * 100 <= line.probabilityPct;
      const val = triggers ? sampleTriangular(rng(), line.lowK, line.modeK, line.highK) : 0;
      lineSamples[j][i] = val;
      const t = Math.max(0, line.timingYears);
      const escalated = val * Math.pow(1 + g, t);
      const discounted = escalated / Math.pow(1 + r, t);
      sumUndisc += escalated;
      sumNpv += discounted;
    }
    totals[i] = sumUndisc;
    npvs[i] = sumNpv;
  }

  const sortedTotals = [...totals].sort((a, b) => a - b);
  const sortedNpvs = [...npvs].sort((a, b) => a - b);
  const q = (arr: number[], pct: number) => arr[Math.min(arr.length - 1, Math.floor((pct / 100) * arr.length))];

  const meanUndiscountedK = totals.reduce((a, b) => a + b, 0) / N;
  const p10K = q(sortedTotals, 10);
  const p50K = q(sortedTotals, 50);
  const p80K = q(sortedTotals, 80);
  const p90K = q(sortedTotals, 90);
  const aroNpvP50K = q(sortedNpvs, 50);
  const aroNpvP80K = q(sortedNpvs, 80);
  const reserveGapVsP80K = aroNpvP80K - p.bookedReserveK;

  const adequacyStatus: LiabilityReserveResult['adequacyStatus'] =
    p.bookedReserveK >= aroNpvP80K
      ? 'Adequate (>= P80)'
      : p.bookedReserveK >= aroNpvP50K
      ? 'Watch (P50–P80)'
      : 'Under-Reserved (< P50)';

  // 14 histogram bins with cumulative S-curve
  const minV = sortedTotals[0];
  const maxV = Math.max(minV + 10, sortedTotals[N - 1]);
  const binCount = 14;
  const step = (maxV - minV) / binCount;
  const counts = Array(binCount).fill(0);
  for (const v of sortedTotals) {
    const idx = Math.min(binCount - 1, Math.floor((v - minV) / step));
    counts[idx]++;
  }
  let cum = 0;
  const histogramBins = counts.map((count, idx) => {
    cum += count;
    const midK = minV + (idx + 0.5) * step;
    return {
      label: `${Math.round(midK)}k`,
      midK,
      count,
      cumPct: (cum / N) * 100,
    };
  });

  // Annual cash-flow profile
  const horizon = Math.max(8, Math.min(25, p.horizonYears));
  const annualExp = Array(horizon + 1).fill(0);
  const annualP80 = Array(horizon + 1).fill(0);
  p.lines.forEach((line, j) => {
    const arr = [...lineSamples[j]].sort((a, b) => a - b);
    const meanL = arr.reduce((a, b) => a + b, 0) / N;
    const p80L = q(arr, 80);
    const yr = Math.min(horizon, Math.max(1, Math.round(line.timingYears)));
    const span = yr >= 5 ? 4 : 2;
    for (let k = 0; k < span; k++) {
      const targetYr = Math.min(horizon, Math.max(1, yr - Math.floor(span / 2) + k));
      annualExp[targetYr] += (meanL / span) * Math.pow(1 + g, targetYr);
      annualP80[targetYr] += (p80L / span) * Math.pow(1 + g, targetYr);
    }
  });
  let cumExp = 0;
  const annualCashFlow = Array.from({ length: horizon }, (_, idx) => {
    const year = idx + 1;
    cumExp += annualExp[year];
    return { year, expectedK: annualExp[year], p80K: annualP80[year], cumExpectedK: cumExp };
  });

  // Variance contribution per cost line
  const lineVars = p.lines.map((line, j) => {
    const meanL = lineSamples[j].reduce((a, b) => a + b, 0) / N;
    const variance = lineSamples[j].reduce((a, b) => a + (b - meanL) * (b - meanL), 0) / N;
    return { id: line.id, label: line.label, expectedK: meanL, variance };
  });
  const totalVar = Math.max(1e-6, lineVars.reduce((a, b) => a + b.variance, 0));
  const lineDrivers = lineVars
    .map((lv) => ({
      id: lv.id,
      label: lv.label,
      expectedK: lv.expectedK,
      varianceSharePct: (lv.variance / totalVar) * 100,
    }))
    .sort((a, b) => b.varianceSharePct - a.varianceSharePct);

  return {
    meanUndiscountedK,
    p10K,
    p50K,
    p80K,
    p90K,
    aroNpvP50K,
    aroNpvP80K,
    reserveGapVsP80K,
    adequacyStatus,
    histogramBins,
    annualCashFlow,
    lineDrivers,
  };
}

/* ============================================================================
 * 2. REMEDIATION GANTT CRITICAL PATH (CPM) & 3-BID CONTRACTOR LEVELING
 * ========================================================================== */

export interface GanttTaskInput {
  id: string;
  phase: string;
  durationMo: number;
  predecessors: string[];
  isPermitTask?: boolean;
}

export interface GanttTaskSolved extends GanttTaskInput {
  effectiveDurationMo: number;
  es: number;
  ef: number;
  ls: number;
  lf: number;
  floatMo: number;
  isCritical: boolean;
}

export interface BidLineItem {
  id: string;
  wbs: string;
  engineerEstK: number;
  bidAK: number | null; // null = contractor exclusion -> plugged with avg/engineer est
  bidBK: number | null;
  bidCK: number | null;
}

export interface GanttAndBidResult {
  tasks: GanttTaskSolved[];
  totalDurationMo: number;
  criticalPathLabels: string[];
  permitDelayCarryingCostK: number;
  bidSummary: {
    bidder: string;
    rawTotalK: number;
    plugInK: number;
    leveledTotalK: number;
    varianceVsEngPct: number;
    technicalScore: number;
    weightedScore: number;
    rank: number;
  }[];
  engineerTotalK: number;
}

export function getDefaultGanttTasks(): GanttTaskInput[] {
  return [
    { id: 'T1', phase: 'Phase II Supplemental Delineation', durationMo: 3, predecessors: [] },
    { id: 'T2', phase: 'Bench-Scale Treatability & Pilot Test', durationMo: 4, predecessors: ['T1'] },
    { id: 'T3', phase: 'Remedial Action Plan (RAP) Drafting', durationMo: 3, predecessors: ['T1'] },
    { id: 'T4', phase: 'Agency RAP Review & Statutory Permits', durationMo: 6, predecessors: ['T2', 'T3'], isPermitTask: true },
    { id: 'T5', phase: 'Contractor Tendering & Mobilization', durationMo: 3, predecessors: ['T4'] },
    { id: 'T6', phase: 'Source Civil Works & Remedy Installation', durationMo: 8, predecessors: ['T5'] },
    { id: 'T7', phase: 'System Commissioning & Shakedown', durationMo: 2, predecessors: ['T6'] },
    { id: 'T8', phase: 'Verification Monitoring & NFA Closure', durationMo: 12, predecessors: ['T7'] },
  ];
}

export function getDefaultBidItems(baseDirectCost: number): BidLineItem[] {
  const bK = Math.max(300, Math.round(baseDirectCost / 1000));
  return [
    { id: 'b1', wbs: 'Mobilization, H&S & Site Controls', engineerEstK: Math.round(bK * 0.1), bidAK: Math.round(bK * 0.095), bidBK: Math.round(bK * 0.115), bidCK: Math.round(bK * 0.09) },
    { id: 'b2', wbs: 'Drilling, Wellpoints & Dewatering', engineerEstK: Math.round(bK * 0.22), bidAK: Math.round(bK * 0.205), bidBK: Math.round(bK * 0.235), bidCK: null },
    { id: 'b3', wbs: 'Excavation, Shoring & Backfill', engineerEstK: Math.round(bK * 0.26), bidAK: Math.round(bK * 0.275), bidBK: Math.round(bK * 0.24), bidCK: Math.round(bK * 0.25) },
    { id: 'b4', wbs: 'Waste Haulage & Landfill Tipping', engineerEstK: Math.round(bK * 0.24), bidAK: null, bidBK: Math.round(bK * 0.25), bidCK: Math.round(bK * 0.23) },
    { id: 'b5', wbs: 'Treatment Skid / PRB Media Supply', engineerEstK: Math.round(bK * 0.12), bidAK: Math.round(bK * 0.118), bidBK: Math.round(bK * 0.125), bidCK: Math.round(bK * 0.11) },
    { id: 'b6', wbs: 'As-Builts, Commissioning & Demob', engineerEstK: Math.round(bK * 0.06), bidAK: Math.round(bK * 0.055), bidBK: Math.round(bK * 0.062), bidCK: Math.round(bK * 0.058) },
  ];
}

export function computeGanttAndBids(
  rawTasks: GanttTaskInput[],
  permitDelayMo: number,
  monthlyCarryingCostK: number,
  bidItems: BidLineItem[],
  techScores: [number, number, number]
): GanttAndBidResult {
  const byId = new Map<string, GanttTaskSolved>();
  const solved: GanttTaskSolved[] = rawTasks.map((t) => ({
    ...t,
    effectiveDurationMo: t.durationMo + (t.isPermitTask ? permitDelayMo : 0),
    es: 0,
    ef: 0,
    ls: 0,
    lf: 0,
    floatMo: 0,
    isCritical: false,
  }));
  solved.forEach((t) => byId.set(t.id, t));

  // Forward pass (topological order assumed by DAG)
  for (let pass = 0; pass < solved.length; pass++) {
    for (const t of solved) {
      const es = t.predecessors.reduce((m, pid) => Math.max(m, byId.get(pid)?.ef ?? 0), 0);
      t.es = es;
      t.ef = es + t.effectiveDurationMo;
    }
  }
  const totalDurationMo = solved.reduce((m, t) => Math.max(m, t.ef), 0);

  // Backward pass
  for (const t of solved) {
    t.lf = totalDurationMo;
    t.ls = t.lf - t.effectiveDurationMo;
  }
  for (let pass = 0; pass < solved.length; pass++) {
    for (let i = solved.length - 1; i >= 0; i--) {
      const t = solved[i];
      const succs = solved.filter((s) => s.predecessors.includes(t.id));
      if (succs.length > 0) {
        t.lf = succs.reduce((m, s) => Math.min(m, s.ls), totalDurationMo);
        t.ls = t.lf - t.effectiveDurationMo;
      }
      t.floatMo = Math.max(0, t.ls - t.es);
      t.isCritical = t.floatMo < 0.01;
    }
  }

  const criticalPathLabels = solved.filter((t) => t.isCritical).map((t) => t.id);
  const permitDelayCarryingCostK = permitDelayMo * monthlyCarryingCostK;

  // Bid leveling: plug missing exclusions with max(engineerEstK, average of non-null bids)
  const engineerTotalK = bidItems.reduce((s, r) => s + r.engineerEstK, 0);
  const bidderKeys: ('bidAK' | 'bidBK' | 'bidCK')[] = ['bidAK', 'bidBK', 'bidCK'];
  const bidderNames = ['Contractor A (Regional Civil)', 'Contractor B (Turnkey Env.)', 'Contractor C (Low-Cost Bid)'];

  const rawSummaries = bidderKeys.map((key, idx) => {
    let rawTotalK = 0;
    let plugInK = 0;
    for (const row of bidItems) {
      const val = row[key];
      if (val !== null && Number.isFinite(val)) {
        rawTotalK += val;
      } else {
        const others = bidderKeys.map((k) => row[k]).filter((v): v is number => v !== null);
        const avgOther = others.length > 0 ? others.reduce((a, b) => a + b, 0) / others.length : row.engineerEstK;
        plugInK += Math.max(row.engineerEstK, avgOther);
      }
    }
    const leveledTotalK = rawTotalK + plugInK;
    const varianceVsEngPct = engineerTotalK > 0 ? ((leveledTotalK - engineerTotalK) / engineerTotalK) * 100 : 0;
    return {
      bidder: bidderNames[idx],
      rawTotalK,
      plugInK,
      leveledTotalK,
      varianceVsEngPct,
      technicalScore: techScores[idx],
      weightedScore: 0,
      rank: 1,
    };
  });

  const minLeveled = Math.min(...rawSummaries.map((b) => b.leveledTotalK));
  rawSummaries.forEach((b) => {
    const commercialScore = (minLeveled / Math.max(1, b.leveledTotalK)) * 100;
    b.weightedScore = 0.6 * commercialScore + 0.4 * b.technicalScore;
  });
  const sortedByScore = [...rawSummaries].sort((a, b) => b.weightedScore - a.weightedScore);
  rawSummaries.forEach((b) => {
    b.rank = sortedByScore.findIndex((x) => x.bidder === b.bidder) + 1;
  });

  return {
    tasks: solved,
    totalDurationMo,
    criticalPathLabels,
    permitDelayCarryingCostK,
    bidSummary: rawSummaries,
    engineerTotalK,
  };
}

/* ============================================================================
 * 3. US EPA VISL VAPOR SCREENING & OSHA TRENCH WORKER SAFETY SUITE
 * ========================================================================== */

export interface VislChemicalSpec {
  id: string;
  name: string;
  cas: string;
  mw: number;
  henryDimless: number; // H' at 20C
  iurPerUgM3: number | null; // Inhalation Unit Risk (ug/m3)-1
  rfcMgM3: number; // Reference Concentration mg/m3
  oshaPelPpm: number;
  oshaStelPpm: number;
  idlhPpm: number;
  lelPpm: number;
}

export const VISL_CHEMICALS: VislChemicalSpec[] = [
  { id: 'tce', name: 'Trichloroethene (TCE)', cas: '79-01-6', mw: 131.4, henryDimless: 0.403, iurPerUgM3: 4.1e-6, rfcMgM3: 0.002, oshaPelPpm: 100, oshaStelPpm: 200, idlhPpm: 1000, lelPpm: 80000 },
  { id: 'pce', name: 'Tetrachloroethene (PCE)', cas: '127-18-4', mw: 165.8, henryDimless: 0.724, iurPerUgM3: 2.6e-7, rfcMgM3: 0.04, oshaPelPpm: 100, oshaStelPpm: 200, idlhPpm: 150, lelPpm: 100000 },
  { id: 'vc', name: 'Vinyl Chloride (VC)', cas: '75-01-4', mw: 62.5, henryDimless: 1.14, iurPerUgM3: 4.4e-6, rfcMgM3: 0.1, oshaPelPpm: 1, oshaStelPpm: 5, idlhPpm: 1000, lelPpm: 36000 },
  { id: 'benzene', name: 'Benzene', cas: '71-43-2', mw: 78.1, henryDimless: 0.227, iurPerUgM3: 7.8e-6, rfcMgM3: 0.03, oshaPelPpm: 1, oshaStelPpm: 5, idlhPpm: 500, lelPpm: 12000 },
  { id: 'naph', name: 'Naphthalene', cas: '91-20-3', mw: 128.2, henryDimless: 0.018, iurPerUgM3: 3.4e-5, rfcMgM3: 0.003, oshaPelPpm: 10, oshaStelPpm: 15, idlhPpm: 250, lelPpm: 9000 },
  { id: 'chcl3', name: 'Chloroform', cas: '67-66-3', mw: 119.4, henryDimless: 0.15, iurPerUgM3: 2.3e-5, rfcMgM3: 0.098, oshaPelPpm: 50, oshaStelPpm: 50, idlhPpm: 500, lelPpm: 100000 },
];

export interface VislTrenchParams {
  chemicalId: string;
  scenario: 'residential' | 'commercial';
  targetCancerRisk: number; // e.g. 1e-6 or 1e-5
  targetHq: number; // 1.0 or 0.1
  alphaSubSlab: number; // EPA default 0.03
  alphaGw: number; // EPA default 0.001
  measuredGwUgL: number;
  measuredSubSlabUgM3: number;
  trenchLengthM: number;
  trenchWidthM: number;
  trenchDepthM: number;
  windSpeedMS: number;
  forcedBlowerM3Min: number;
}

export interface VislTrenchResult {
  chem: VislChemicalSpec;
  vislIndoorAirUgM3: number;
  vislSubSlabUgM3: number;
  vislGroundwaterUgL: number;
  basis: 'Carcinogenic (IUR)' | 'Non-Cancer (RfC)';
  gwExceedanceRatio: number;
  subSlabExceedanceRatio: number;
  vislStatus: 'Pass (Below VISL)' | 'Sub-Slab Mitigation Required' | 'Immediate VI Action';
  trenchConcMgM3: number;
  trenchConcPpm: number;
  pelFractionPct: number;
  lelFractionPct: number;
  recommendedPpe: 'Level D (Standard Workwear)' | 'Level C (Half-Face OV Respirator)' | 'Level B (SCBA / Supplied Air)';
  minRequiredBlowerM3Min: number;
}

export function getDefaultVislTrenchParams(site: BenchmarkSite): VislTrenchParams {
  const lower = site.analyte.toLowerCase();
  const chemId = lower.includes('benzene') || lower.includes('btex')
    ? 'benzene'
    : lower.includes('pah')
    ? 'naph'
    : 'tce';
  return {
    chemicalId: chemId,
    scenario: 'residential',
    targetCancerRisk: 1e-6,
    targetHq: 1.0,
    alphaSubSlab: 0.03,
    alphaGw: 0.001,
    measuredGwUgL: Math.max(8, Number((site.baseGwCriterion * 12).toFixed(1))),
    measuredSubSlabUgM3: 180,
    trenchLengthM: 18,
    trenchWidthM: 2.2,
    trenchDepthM: 3.4,
    windSpeedMS: 0.6,
    forcedBlowerM3Min: 14,
  };
}

export function computeVislAndTrenchSafety(p: VislTrenchParams): VislTrenchResult {
  const chem = VISL_CHEMICALS.find((c) => c.id === p.chemicalId) ?? VISL_CHEMICALS[0];
  // Exposure time adjustment factor (Residential 24h/350d/26y vs Commercial 8h/250d/25y)
  const cancerAdj = p.scenario === 'residential' ? (26 * 350) / (70 * 365) : (8 / 24) * (250 / 365) * (25 / 70);
  const nonCancerAdj = p.scenario === 'residential' ? 350 / 365 : (8 / 24) * (250 / 365);

  const cIaCancer = chem.iurPerUgM3 ? p.targetCancerRisk / (chem.iurPerUgM3 * cancerAdj) : Infinity;
  const cIaNonCancer = (p.targetHq * chem.rfcMgM3 * 1000) / nonCancerAdj;
  const basis: VislTrenchResult['basis'] = cIaCancer <= cIaNonCancer ? 'Carcinogenic (IUR)' : 'Non-Cancer (RfC)';
  const vislIndoorAirUgM3 = Math.min(cIaCancer, cIaNonCancer);
  const vislSubSlabUgM3 = vislIndoorAirUgM3 / Math.max(1e-4, p.alphaSubSlab);
  // C_gw (ug/L) = C_ia (ug/m3) / (alpha_gw * H' * 1000 L/m3)
  const vislGroundwaterUgL = vislIndoorAirUgM3 / Math.max(1e-6, p.alphaGw * chem.henryDimless * 1000);

  const gwExceedanceRatio = p.measuredGwUgL / Math.max(1e-6, vislGroundwaterUgL);
  const subSlabExceedanceRatio = p.measuredSubSlabUgM3 / Math.max(1e-6, vislSubSlabUgM3);
  const maxRatio = Math.max(gwExceedanceRatio, subSlabExceedanceRatio);
  const vislStatus: VislTrenchResult['vislStatus'] =
    maxRatio >= 10
      ? 'Immediate VI Action'
      : maxRatio >= 1
      ? 'Sub-Slab Mitigation Required'
      : 'Pass (Below VISL)';

  // Trench worker breathing-zone box model: vapor emission from trench floor + walls
  const floorAreaM2 = p.trenchLengthM * p.trenchWidthM;
  const vaporEquilUgM3 = p.measuredGwUgL * 1000 * chem.henryDimless;
  // Diffusive + advective mass emission rate from exposed saturated/capillary trench floor (ug/s)
  const massTransferCoeffMS = 0.0018 * (0.5 + p.windSpeedMS * 0.4);
  const emissionUgSec = floorAreaM2 * massTransferCoeffMS * Math.max(vaporEquilUgM3, p.measuredSubSlabUgM3 * 2.5);
  // Ventilation Q_vent = natural wind-induced mixing + forced trench blower
  const naturalVentM3Sec = 0.08 * p.windSpeedMS * p.trenchLengthM * p.trenchWidthM * (2.0 / Math.max(1.0, p.trenchDepthM));
  const forcedVentM3Sec = p.forcedBlowerM3Min / 60;
  const totalVentM3Sec = Math.max(0.05, naturalVentM3Sec + forcedVentM3Sec);

  const trenchConcUgM3 = emissionUgSec / totalVentM3Sec;
  const trenchConcMgM3 = trenchConcUgM3 / 1000;
  const trenchConcPpm = (trenchConcMgM3 * 24.45) / chem.mw;

  const pelFractionPct = (trenchConcPpm / chem.oshaPelPpm) * 100;
  const lelFractionPct = (trenchConcPpm / chem.lelPpm) * 100;

  const recommendedPpe: VislTrenchResult['recommendedPpe'] =
    trenchConcPpm >= chem.oshaStelPpm || lelFractionPct >= 10 || trenchConcPpm >= chem.idlhPpm * 0.5
      ? 'Level B (SCBA / Supplied Air)'
      : pelFractionPct >= 50
      ? 'Level C (Half-Face OV Respirator)'
      : 'Level D (Standard Workwear)';

  const targetSafeUgM3 = ((chem.oshaPelPpm * 0.5 * chem.mw) / 24.45) * 1000;
  const reqVentM3Sec = emissionUgSec / Math.max(1, targetSafeUgM3);
  const minRequiredBlowerM3Min = Math.max(0, (reqVentM3Sec - naturalVentM3Sec) * 60);

  return {
    chem,
    vislIndoorAirUgM3,
    vislSubSlabUgM3,
    vislGroundwaterUgL,
    basis,
    gwExceedanceRatio,
    subSlabExceedanceRatio,
    vislStatus,
    trenchConcMgM3,
    trenchConcPpm,
    pelFractionPct,
    lelFractionPct,
    recommendedPpe,
    minRequiredBlowerM3Min,
  };
}

/* ============================================================================
 * 4. AGENCY COMMENT-RESPONSE TRACKER & STATUTORY CLOSURE AUDIT MATRIX
 * ========================================================================== */

export type AuditCommentSeverity = 'Mandatory' | 'Technical' | 'Editorial';
export type AuditCommentStatus = 'Open' | 'Drafted' | 'Resolved' | 'Verified';

export interface AgencyAuditComment {
  id: string;
  agency: string;
  clauseRef: string;
  severity: AuditCommentSeverity;
  comment: string;
  response: string;
  linkedModule: string;
  status: AuditCommentStatus;
  updatedDate: string;
}

const AUDIT_STORAGE_PREFIX = 'telluris_agency_audit_v1_';

export function getDefaultAgencyComments(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph
): AgencyAuditComment[] {
  const today = new Date().toISOString().slice(0, 10);
  return [
    {
      id: 'ac1',
      agency: jurisdiction.shortName,
      clauseRef: `${jurisdiction.frameworkCode} §4.2`,
      severity: 'Mandatory',
      comment: `Demonstrate 95% UCL compliance for ${site.analyte} accounting for non-detect censoring (<LOR) rather than ½-LOR substitution.`,
      response: 'Completed ProUCL 5.2 Kaplan-Meier & Tobit-CF censoring recovery; 95% UCL verified and archived in PE Calc Brief.',
      linkedModule: 'Regulatory QA · ProUCL 5.2',
      status: 'Verified',
      updatedDate: today,
    },
    {
      id: 'ac2',
      agency: jurisdiction.shortName,
      clauseRef: `${jurisdiction.frameworkCode} §6.1`,
      severity: 'Mandatory',
      comment: 'Provide mass-flux delineation across downgradient property boundary and verify hydraulic capture under seasonal recharge.',
      response: '2D Finite-Difference Sandbox & Transect Mass-Flux integrator demonstrate >88% capture efficiency across high-K core.',
      linkedModule: 'Subsurface 3D & Flow',
      status: 'Resolved',
      updatedDate: today,
    },
    {
      id: 'ac3',
      agency: 'Accredited Site Auditor',
      clauseRef: 'VI-Screen §3.4',
      severity: 'Technical',
      comment: 'Confirm sub-slab vapor intrusion screening against USEPA VISL and trench worker PEL controls for proposed civil excavation.',
      response: 'VISL screening and trench box ventilation model drafted; sub-slab depressurization blower sized at 18 Pa target vacuum.',
      linkedModule: 'Executive Closure · VISL & OSHA',
      status: 'Drafted',
      updatedDate: today,
    },
    {
      id: 'ac4',
      agency: 'Financial Assurance Board',
      clauseRef: 'ASTM E2137 / ASC 410-30',
      severity: 'Technical',
      comment: 'Substantiate P80 environmental liability reserve and 10-year LTMO post-closure monitoring bond adequacy.',
      response: 'Pending final review of 2,000-iteration Monte Carlo ARO reserve & MAROS LTMO 10-yr optimization savings.',
      linkedModule: 'Executive Closure · ASTM E2137',
      status: 'Open',
      updatedDate: today,
    },
  ];
}

export function loadAgencyComments(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph
): AgencyAuditComment[] {
  if (typeof window === 'undefined') return getDefaultAgencyComments(site, jurisdiction);
  try {
    const raw = window.localStorage.getItem(`${AUDIT_STORAGE_PREFIX}${site.id}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as AgencyAuditComment[];
    }
  } catch {
    // Ignore storage errors
  }
  return getDefaultAgencyComments(site, jurisdiction);
}

export function saveAgencyComments(siteId: string, comments: AgencyAuditComment[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${AUDIT_STORAGE_PREFIX}${siteId}`, JSON.stringify(comments));
  } catch {
    // Ignore storage errors
  }
}

export function computeClosureReadiness(comments: AgencyAuditComment[]): {
  total: number;
  resolvedOrVerified: number;
  openMandatory: number;
  readinessPct: number;
} {
  const total = comments.length;
  const resolvedOrVerified = comments.filter(
    (c) => c.status === 'Resolved' || c.status === 'Verified'
  ).length;
  const openMandatory = comments.filter(
    (c) => c.severity === 'Mandatory' && c.status !== 'Resolved' && c.status !== 'Verified'
  ).length;
  const readinessPct = total > 0 ? Math.round((resolvedOrVerified / total) * 100) : 100;
  return { total, resolvedOrVerified, openMandatory, readinessPct };
}

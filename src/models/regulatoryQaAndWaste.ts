/**
 * Telluris CLM — Regulatory Censored Statistics (ProUCL), Lab QA/QC (PARCC),
 * TCLP/ASLP Waste Classification, and Phase II ESA / RAP PDF Report Assembler.
 *
 * 100% deterministic, offline-capable.
 */

import { jsPDF } from 'jspdf';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

/* ============================================================================
 * 1. EPA ProUCL-STYLE CENSORED 95% UCL & BACKGROUND UTL 95/95 ENGINE
 * ========================================================================== */

export interface CensoredDatum {
  raw: string;
  value: number;
  censored: boolean;
}

export interface ProUclResult {
  nTotal: number;
  nDetected: number;
  nCensored: number;
  censoringPct: number;
  maxDetected: number;
  kmMean: number;
  kmSd: number;
  rosMean: number;
  rosSd: number;
  studentT95Ucl: number;
  gamma95Ucl: number;
  chebyshev95Ucl: number;
  recommendedUcl: number;
  recommendedMethod: string;
  backgroundUtl9595: number;
  backgroundN: number;
  backgroundMedian: number;
  exceedsBackgroundUtl: boolean;
  exceedsCriterion: boolean;
  mannWhitneyU: number;
  mannWhitneyZ: number;
  mannWhitneyPVal: number;
  rosPoints: { zScore: number; logVal: number; censored: boolean; fitted: number }[];
}

export function parseCensoredSeries(text: string): CensoredDatum[] {
  return text
    .split(/[\s,;]+/)
    .map((tok) => tok.trim())
    .filter(Boolean)
    .map((tok) => {
      const isLt = tok.startsWith('<') || /^[Uu]/.test(tok);
      const num = Number(tok.replace(/^[<UuJj\s]+/, '').replace(/[UuJj]+$/, ''));
      if (!Number.isFinite(num) || num <= 0) return null;
      return { raw: tok, value: num, censored: isLt };
    })
    .filter((x): x is CensoredDatum => x !== null);
}

function normalQuantile(p: number): number {
  // Abramowitz & Stegun rational approximation for inverse standard normal CDF
  const pp = Math.max(1e-6, Math.min(1 - 1e-6, p));
  const sign = pp < 0.5 ? -1 : 1;
  const q = pp < 0.5 ? pp : 1 - pp;
  const t = Math.sqrt(-2 * Math.log(q));
  const c0 = 2.515517;
  const c1 = 0.802853;
  const c2 = 0.010328;
  const d1 = 1.432788;
  const d2 = 0.189269;
  const d3 = 0.001308;
  const z = t - (c0 + c1 * t + c2 * t * t) / (1 + d1 * t + d2 * t * t + d3 * t * t * t);
  return sign * z;
}

function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z >= 0 ? 1 - p : p;
}

export function getDefaultProUclInputs(site: BenchmarkSite): { siteText: string; bgText: string } {
  const crit = Math.max(0.05, site.baseGwCriterion);
  const lor = Number((crit * 0.25).toFixed(3));
  const siteVals = [
    `<${lor}`,
    `<${lor}`,
    (crit * 0.65).toFixed(3),
    `<${lor}`,
    (crit * 1.15).toFixed(3),
    (crit * 1.85).toFixed(3),
    (crit * 0.45).toFixed(3),
    (crit * 2.45).toFixed(3),
    `<${(lor * 1.5).toFixed(3)}`,
    (crit * 3.1).toFixed(3),
    (crit * 0.92).toFixed(3),
    (crit * 1.42).toFixed(3),
  ];
  const bgVals = [
    `<${lor}`,
    `<${lor}`,
    (crit * 0.35).toFixed(3),
    (crit * 0.42).toFixed(3),
    `<${lor}`,
    (crit * 0.58).toFixed(3),
    (crit * 0.48).toFixed(3),
    (crit * 0.61).toFixed(3),
    (crit * 0.39).toFixed(3),
    (crit * 0.55).toFixed(3),
  ];
  return { siteText: siteVals.join(', '), bgText: bgVals.join(', ') };
}

export function computeProUclAndUtl(
  siteSeries: CensoredDatum[],
  bgSeries: CensoredDatum[],
  criterion: number
): ProUclResult {
  const n = siteSeries.length;
  const detected = siteSeries.filter((d) => !d.censored);
  const nDet = detected.length;
  const nCens = n - nDet;
  const censoringPct = n > 0 ? (nCens / n) * 100 : 0;
  const maxDetected = nDet > 0 ? Math.max(...detected.map((d) => d.value)) : Math.max(0, ...siteSeries.map((d) => d.value));

  // 1. Kaplan-Meier (left-censored ECDF inversion via Helsel 2012)
  const sortedAsc = [...siteSeries].sort((a, b) => a.value - b.value);
  const uniqueDetVals = Array.from(new Set(detected.map((d) => d.value))).sort((a, b) => b - a);
  let kmMean = 0;
  let kmSecondMoment = 0;
  if (uniqueDetVals.length >= 2) {
    let surv = 1.0;
    const ecdfSteps: { val: number; F: number }[] = [];
    for (const v of uniqueDetVals) {
      const atRisk = sortedAsc.filter((d) => d.value <= v).length;
      const events = sortedAsc.filter((d) => !d.censored && d.value === v).length;
      if (atRisk > 0) {
        surv *= 1 - events / atRisk;
      }
      ecdfSteps.push({ val: v, F: surv });
    }
    ecdfSteps.reverse(); // ascending val
    let prevF = 0;
    for (let i = 0; i < ecdfSteps.length; i++) {
      const curr = ecdfSteps[i];
      const nextF = i === ecdfSteps.length - 1 ? 1.0 : ecdfSteps[i + 1].F;
      const mass = Math.max(0, nextF - prevF);
      kmMean += curr.val * mass;
      kmSecondMoment += curr.val * curr.val * mass;
      prevF = nextF;
    }
  } else {
    const fallbackVals = siteSeries.map((d) => (d.censored ? d.value * 0.5 : d.value));
    kmMean = fallbackVals.reduce((s, v) => s + v, 0) / Math.max(1, n);
    kmSecondMoment = fallbackVals.reduce((s, v) => s + v * v, 0) / Math.max(1, n);
  }
  const kmSd = Math.sqrt(Math.max(1e-9, kmSecondMoment - kmMean * kmMean));

  // 2. Regression on Order Statistics (Log-Normal ROS, Helsel / ProUCL)
  const ranked = [...siteSeries].sort((a, b) => a.value - b.value);
  const detRanked = ranked
    .map((d, idx) => ({
      ...d,
      z: normalQuantile((idx + 0.5) / Math.max(1, n)),
      lnV: Math.log(Math.max(1e-6, d.value)),
    }))
    .filter((d) => !d.censored);

  let rosSlope = 0.45;
  let rosIntercept = Math.log(Math.max(1e-4, kmMean));
  if (detRanked.length >= 2) {
    const mz = detRanked.reduce((s, d) => s + d.z, 0) / detRanked.length;
    const my = detRanked.reduce((s, d) => s + d.lnV, 0) / detRanked.length;
    let num = 0;
    let den = 0;
    for (const d of detRanked) {
      num += (d.z - mz) * (d.lnV - my);
      den += (d.z - mz) ** 2;
    }
    rosSlope = den > 1e-9 ? Math.max(0.05, num / den) : 0.45;
    rosIntercept = my - rosSlope * mz;
  }

  const rosPoints = ranked.map((d, idx) => {
    const z = normalQuantile((idx + 0.5) / Math.max(1, n));
    const fitted = rosIntercept + rosSlope * z;
    return {
      zScore: Number(z.toFixed(3)),
      logVal: Number((d.censored ? fitted : Math.log(Math.max(1e-6, d.value))).toFixed(3)),
      censored: d.censored,
      fitted: Number(fitted.toFixed(3)),
    };
  });

  const rosReconstructed = rosPoints.map((pt) => Math.exp(pt.logVal));
  const rosMean = rosReconstructed.reduce((s, v) => s + v, 0) / Math.max(1, n);
  const rosVar =
    rosReconstructed.reduce((s, v) => s + (v - rosMean) ** 2, 0) / Math.max(1, n - 1);
  const rosSd = Math.sqrt(Math.max(1e-9, rosVar));

  // 3. 95% UCLs (Student-t, Approximate Gamma, Modified Chebyshev)
  const seKm = kmSd / Math.sqrt(Math.max(1, n));
  const tCrit95 = n <= 6 ? 2.015 : n <= 12 ? 1.812 : n <= 25 ? 1.714 : 1.645;
  const studentT95Ucl = kmMean + tCrit95 * seKm;

  // Approximate Gamma 95% UCL (ProUCL Wilson-Hilferty chi-square approximation)
  const kHat = Math.max(0.35, (rosMean * rosMean) / Math.max(1e-9, rosSd * rosSd));
  const dfGamma = 2 * n * kHat;
  const z95 = 1.64485;
  const chiLower = dfGamma * Math.pow(Math.max(0.2, 1 - 2 / (9 * dfGamma) - z95 * Math.sqrt(2 / (9 * dfGamma))), 3);
  const gamma95Ucl = (dfGamma * rosMean) / Math.max(0.5, chiLower);

  // 95% Chebyshev (Mean, Sd) UCL: mean + sqrt(1/0.05 - 1) * sd / sqrt(n) = mean + 4.359 * SE
  const chebyshev95Ucl = kmMean + Math.sqrt(19) * seKm;

  let recommendedUcl = gamma95Ucl;
  let recommendedMethod = '95% Approx. Gamma UCL (ROS)';
  if (censoringPct > 50 || rosSd / Math.max(1e-6, rosMean) > 1.35) {
    recommendedUcl = chebyshev95Ucl;
    recommendedMethod = '95% KM Chebyshev UCL (High Skew / >50% ND)';
  } else if (rosSd / Math.max(1e-6, rosMean) < 0.55) {
    recommendedUcl = studentT95Ucl;
    recommendedMethod = '95% KM(t) Student-t UCL';
  }

  // 4. Background 95% / 95% Upper Tolerance Limit (UTL)
  const bgVals = bgSeries.map((d) => (d.censored ? d.value * 0.5 : d.value)).sort((a, b) => a - b);
  const bgN = bgVals.length;
  const bgMean = bgVals.reduce((s, v) => s + v, 0) / Math.max(1, bgN);
  const bgSd = Math.sqrt(
    bgVals.reduce((s, v) => s + (v - bgMean) ** 2, 0) / Math.max(1, bgN - 1)
  );
  const bgMedian = bgN > 0 ? bgVals[Math.floor(bgN / 2)] : 0;
  // One-sided normal tolerance factor K_{95,95}(n) approximation
  const kFactor9595 = 1.645 + (1.645 / Math.sqrt(Math.max(2, bgN))) * 1.48;
  const backgroundUtl9595 = bgN > 0 ? bgMean + kFactor9595 * bgSd : criterion;

  // 5. Mann-Whitney U (Wilcoxon Rank-Sum) Site vs Background
  const siteSimple = siteSeries.map((d) => (d.censored ? d.value * 0.5 : d.value));
  let uStat = 0;
  for (const sx of siteSimple) {
    for (const bx of bgVals) {
      if (sx > bx) uStat += 1;
      else if (sx === bx) uStat += 0.5;
    }
  }
  const muU = (n * bgN) / 2;
  const sigmaU = Math.sqrt(Math.max(1, (n * bgN * (n + bgN + 1)) / 12));
  const zU = (uStat - muU) / sigmaU;
  const pVal = Math.max(0.0001, 1 - normalCdf(zU)); // one-sided Site > Background

  return {
    nTotal: n,
    nDetected: nDet,
    nCensored: nCens,
    censoringPct: Number(censoringPct.toFixed(1)),
    maxDetected: Number(maxDetected.toFixed(3)),
    kmMean: Number(kmMean.toFixed(3)),
    kmSd: Number(kmSd.toFixed(3)),
    rosMean: Number(rosMean.toFixed(3)),
    rosSd: Number(rosSd.toFixed(3)),
    studentT95Ucl: Number(studentT95Ucl.toFixed(3)),
    gamma95Ucl: Number(gamma95Ucl.toFixed(3)),
    chebyshev95Ucl: Number(chebyshev95Ucl.toFixed(3)),
    recommendedUcl: Number(recommendedUcl.toFixed(3)),
    recommendedMethod,
    backgroundUtl9595: Number(backgroundUtl9595.toFixed(3)),
    backgroundN: bgN,
    backgroundMedian: Number(bgMedian.toFixed(3)),
    exceedsBackgroundUtl: recommendedUcl > backgroundUtl9595,
    exceedsCriterion: recommendedUcl > criterion,
    mannWhitneyU: Number(uStat.toFixed(1)),
    mannWhitneyZ: Number(zU.toFixed(2)),
    mannWhitneyPVal: Number(pVal.toFixed(4)),
    rosPoints,
  };
}

/* ============================================================================
 * 2. LAB QA/QC PARCC VALIDATOR (DUPLICATES, SPIKES, BLANKS, HOLDING TIMES)
 * ========================================================================== */

export interface QaQcBatchSample {
  id: string;
  sampleId: string;
  analyte: string;
  primaryResult: number;
  duplicateResult: number | null; // Field duplicate
  msRecoveryPct: number | null; // Matrix Spike % recovery (70-130% typical)
  msdRecoveryPct: number | null; // Matrix Spike Duplicate % recovery
  tripBlankResult: number; // Trip / Rinsate blank conc
  lor: number;
  holdDaysElapsed: number;
  holdLimitDays: number;
}

export interface QaQcEvaluatedRow extends QaQcBatchSample {
  rpdPct: number | null;
  msRpdPct: number | null;
  rpdFlag: 'PASS' | 'WARN' | 'FAIL' | 'N/A';
  spikeFlag: 'PASS' | 'WARN' | 'FAIL' | 'N/A';
  blankFlag: 'PASS' | 'FAIL';
  holdFlag: 'PASS' | 'WARN' | 'FAIL';
  assignedQualifier: 'Pass' | 'J' | 'UJ' | 'U' | 'R';
  rationale: string;
}

export interface QaQcBatchSummary {
  rows: QaQcEvaluatedRow[];
  totalSamples: number;
  usableCount: number;
  rejectedCount: number;
  qualifiedCount: number;
  completenessPct: number; // EPA PARCC target >= 95%
  parccScore: number; // 0 - 100
  overallVerdict: 'Acceptable for Decision Use' | 'Qualified — Use with Caution' | 'Non-Compliant — Resample Required';
}

export function getDefaultQaQcSamples(site: BenchmarkSite): QaQcBatchSample[] {
  const c = Number(Math.max(0.1, site.baseGwCriterion).toFixed(3));
  const lor = Number((c * 0.2).toFixed(3));
  return [
    {
      id: 'qa-1',
      sampleId: `${site.code}-MW01`,
      analyte: site.analyte,
      primaryResult: Number((c * 2.4).toFixed(3)),
      duplicateResult: Number((c * 2.68).toFixed(3)),
      msRecoveryPct: 96,
      msdRecoveryPct: 102,
      tripBlankResult: 0,
      lor,
      holdDaysElapsed: 5,
      holdLimitDays: 14,
    },
    {
      id: 'qa-2',
      sampleId: `${site.code}-MW02`,
      analyte: site.analyte,
      primaryResult: Number((c * 4.8).toFixed(3)),
      duplicateResult: Number((c * 7.1).toFixed(3)), // >35% RPD
      msRecoveryPct: 92,
      msdRecoveryPct: 98,
      tripBlankResult: 0,
      lor,
      holdDaysElapsed: 8,
      holdLimitDays: 14,
    },
    {
      id: 'qa-3',
      sampleId: `${site.code}-MW03`,
      analyte: site.analyte,
      primaryResult: Number((c * 0.6).toFixed(3)),
      duplicateResult: null,
      msRecoveryPct: 62, // low recovery -> J
      msdRecoveryPct: 68,
      tripBlankResult: Number((c * 0.25).toFixed(3)), // blank contamination
      lor,
      holdDaysElapsed: 12,
      holdLimitDays: 14,
    },
    {
      id: 'qa-4',
      sampleId: `${site.code}-MW04`,
      analyte: site.analyte,
      primaryResult: Number((c * 1.35).toFixed(3)),
      duplicateResult: Number((c * 1.42).toFixed(3)),
      msRecoveryPct: 104,
      msdRecoveryPct: 108,
      tripBlankResult: 0,
      lor,
      holdDaysElapsed: 18, // exceeded 14d hold time
      holdLimitDays: 14,
    },
    {
      id: 'qa-5',
      sampleId: `${site.code}-MW05`,
      analyte: site.analyte,
      primaryResult: Number((c * 0.85).toFixed(3)),
      duplicateResult: null,
      msRecoveryPct: 24, // severe recovery failure -> R
      msdRecoveryPct: 28,
      tripBlankResult: 0,
      lor,
      holdDaysElapsed: 29, // >2x holding time
      holdLimitDays: 14,
    },
  ];
}

export function evaluateQaQcBatch(samples: QaQcBatchSample[]): QaQcBatchSummary {
  const rows: QaQcEvaluatedRow[] = samples.map((s) => {
    const rpdPct =
      s.duplicateResult !== null && s.primaryResult + s.duplicateResult > 0
        ? (Math.abs(s.primaryResult - s.duplicateResult) / ((s.primaryResult + s.duplicateResult) / 2)) * 100
        : null;
    const msRpdPct =
      s.msRecoveryPct !== null && s.msdRecoveryPct !== null && s.msRecoveryPct + s.msdRecoveryPct > 0
        ? (Math.abs(s.msRecoveryPct - s.msdRecoveryPct) / ((s.msRecoveryPct + s.msdRecoveryPct) / 2)) * 100
        : null;

    const rpdFlag: QaQcEvaluatedRow['rpdFlag'] =
      rpdPct === null ? 'N/A' : rpdPct <= 30 ? 'PASS' : rpdPct <= 50 ? 'WARN' : 'FAIL';

    let spikeFlag: QaQcEvaluatedRow['spikeFlag'] = 'N/A';
    if (s.msRecoveryPct !== null) {
      const low = Math.min(s.msRecoveryPct, s.msdRecoveryPct ?? s.msRecoveryPct);
      const high = Math.max(s.msRecoveryPct, s.msdRecoveryPct ?? s.msRecoveryPct);
      if (low < 30 || high > 160) spikeFlag = 'FAIL';
      else if (low < 70 || high > 130 || (msRpdPct !== null && msRpdPct > 25)) spikeFlag = 'WARN';
      else spikeFlag = 'PASS';
    }

    // EPA 5x Blank Rule: if blank > LOR and sample <= 5 * blank -> U (qualified non-detect)
    const blankFlag: QaQcEvaluatedRow['blankFlag'] =
      s.tripBlankResult >= s.lor && s.primaryResult <= 5 * s.tripBlankResult ? 'FAIL' : 'PASS';

    const holdFlag: QaQcEvaluatedRow['holdFlag'] =
      s.holdDaysElapsed <= s.holdLimitDays
        ? 'PASS'
        : s.holdDaysElapsed <= s.holdLimitDays * 2
        ? 'WARN'
        : 'FAIL';

    let assignedQualifier: QaQcEvaluatedRow['assignedQualifier'] = 'Pass';
    const reasons: string[] = [];

    if (spikeFlag === 'FAIL' || holdFlag === 'FAIL') {
      assignedQualifier = 'R';
      if (spikeFlag === 'FAIL') reasons.push('MS recovery <30% or >160% (Rejected)');
      if (holdFlag === 'FAIL') reasons.push('Holding time >2× limit (Rejected)');
    } else if (blankFlag === 'FAIL') {
      assignedQualifier = 'U';
      reasons.push('Sample ≤ 5× trip/rinsate blank (EPA Blank Rule)');
    } else if (rpdFlag !== 'PASS' && rpdFlag !== 'N/A' || spikeFlag === 'WARN' || holdFlag === 'WARN') {
      assignedQualifier = s.primaryResult <= s.lor ? 'UJ' : 'J';
      if (rpdFlag === 'WARN' || rpdFlag === 'FAIL') reasons.push(`Field Dup RPD ${rpdPct?.toFixed(0)}% (>30%)`);
      if (spikeFlag === 'WARN') reasons.push(`MS/MSD recovery outside 70–130%`);
      if (holdFlag === 'WARN') reasons.push(`Exceeded ${s.holdLimitDays}d hold time`);
    } else {
      reasons.push('All PARCC QC acceptance criteria met');
    }

    return {
      ...s,
      rpdPct: rpdPct !== null ? Number(rpdPct.toFixed(1)) : null,
      msRpdPct: msRpdPct !== null ? Number(msRpdPct.toFixed(1)) : null,
      rpdFlag,
      spikeFlag,
      blankFlag,
      holdFlag,
      assignedQualifier,
      rationale: reasons.join('; '),
    };
  });

  const totalSamples = rows.length;
  const rejectedCount = rows.filter((r) => r.assignedQualifier === 'R').length;
  const qualifiedCount = rows.filter((r) => ['J', 'UJ', 'U'].includes(r.assignedQualifier)).length;
  const usableCount = totalSamples - rejectedCount;
  const completenessPct = totalSamples > 0 ? (usableCount / totalSamples) * 100 : 100;
  const parccScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(100 - (rejectedCount / Math.max(1, totalSamples)) * 65 - (qualifiedCount / Math.max(1, totalSamples)) * 22)
    )
  );
  const overallVerdict: QaQcBatchSummary['overallVerdict'] =
    completenessPct >= 90 && rejectedCount === 0
      ? 'Acceptable for Decision Use'
      : completenessPct >= 75
      ? 'Qualified — Use with Caution'
      : 'Non-Compliant — Resample Required';

  return {
    rows,
    totalSamples,
    usableCount,
    rejectedCount,
    qualifiedCount,
    completenessPct: Number(completenessPct.toFixed(1)),
    parccScore,
    overallVerdict,
  };
}

/* ============================================================================
 * 3. WASTE CLASSIFICATION & TCLP / ASLP LEACHABILITY CLASSIFIER
 * ========================================================================== */

export interface WasteAnalyteInput {
  id: string;
  analyte: string;
  totalMgKg: number; // SCC / Total
  leachateMgL: number; // TCLP / ASLP (mg/L)
}

export interface WasteThresholdRule {
  analyte: string;
  ct1GeneralTotal: number; // mg/kg (no leachate test needed below CT1)
  scc1GeneralTotal: number; // mg/kg (with TCLP <= tclp1)
  tclp1GeneralLeach: number; // mg/L
  scc2RestrictedTotal: number; // mg/kg
  tclp2RestrictedLeach: number; // mg/L (US EPA RCRA TCLP D-code comparable)
  rcraCode?: string;
}

export const WASTE_THRESHOLD_RULES: Record<string, WasteThresholdRule> = {
  lead: {
    analyte: 'Lead (Pb)',
    ct1GeneralTotal: 100,
    scc1GeneralTotal: 1500,
    tclp1GeneralLeach: 5.0,
    scc2RestrictedTotal: 6000,
    tclp2RestrictedLeach: 20.0,
    rcraCode: 'D008',
  },
  arsenic: {
    analyte: 'Arsenic (As)',
    ct1GeneralTotal: 100,
    scc1GeneralTotal: 500,
    tclp1GeneralLeach: 5.0,
    scc2RestrictedTotal: 2000,
    tclp2RestrictedLeach: 20.0,
    rcraCode: 'D004',
  },
  benzene: {
    analyte: 'Benzene',
    ct1GeneralTotal: 10,
    scc1GeneralTotal: 18,
    tclp1GeneralLeach: 0.5,
    scc2RestrictedTotal: 72,
    tclp2RestrictedLeach: 2.0,
    rcraCode: 'D018',
  },
  tce: {
    analyte: 'Trichloroethene (TCE)',
    ct1GeneralTotal: 10,
    scc1GeneralTotal: 20,
    tclp1GeneralLeach: 0.5,
    scc2RestrictedTotal: 80,
    tclp2RestrictedLeach: 2.0,
    rcraCode: 'D040',
  },
  bap: {
    analyte: 'Benzo(a)pyrene',
    ct1GeneralTotal: 0.8,
    scc1GeneralTotal: 10,
    tclp1GeneralLeach: 0.04,
    scc2RestrictedTotal: 23,
    tclp2RestrictedLeach: 0.16,
  },
  pfas: {
    analyte: 'Sum PFOS + PFHxS',
    ct1GeneralTotal: 0.05,
    scc1GeneralTotal: 1.0,
    tclp1GeneralLeach: 0.0007,
    scc2RestrictedTotal: 50.0,
    tclp2RestrictedLeach: 0.007,
  },
  tph: {
    analyte: 'TRH C10–C40',
    ct1GeneralTotal: 1000,
    scc1GeneralTotal: 10000,
    tclp1GeneralLeach: 10.0,
    scc2RestrictedTotal: 25000,
    tclp2RestrictedLeach: 40.0,
  },
};

export type WasteClassLabel =
  | 'General Solid Waste (Non-Putrescible)'
  | 'Restricted Solid Waste (Lined Cell)'
  | 'Hazardous / Immobilized Waste';

export interface WasteEvaluatedAnalyte extends WasteAnalyteInput {
  assignedClass: WasteClassLabel;
  limitingCriterion: string;
  rcraTrigger: boolean;
  rule: WasteThresholdRule;
}

export interface WasteClassificationResult {
  rows: WasteEvaluatedAnalyte[];
  governingClass: WasteClassLabel;
  governingAnalyte: string;
  estimatedRatePerTonne: number;
  stockpileTonnes: number;
  totalDisposalCost: number;
  immobilizationSavingsPotential: number;
}

export function getDefaultWasteInputs(site: BenchmarkSite): WasteAnalyteInput[] {
  const isPfas = /pfas|pfos/i.test(`${site.analyte} ${site.name}`);
  const isChlor = /tce|pce|chlor/i.test(`${site.analyte} ${site.name}`);
  return [
    { id: 'pfas', analyte: 'Sum PFOS + PFHxS', totalMgKg: isPfas ? 2.4 : 0.02, leachateMgL: isPfas ? 0.0018 : 0.0001 },
    { id: 'lead', analyte: 'Lead (Pb)', totalMgKg: 420, leachateMgL: 1.8 },
    { id: 'arsenic', analyte: 'Arsenic (As)', totalMgKg: 65, leachateMgL: 0.45 },
    { id: 'tce', analyte: 'Trichloroethene (TCE)', totalMgKg: isChlor ? 18.5 : 0.4, leachateMgL: isChlor ? 0.85 : 0.02 },
    { id: 'benzene', analyte: 'Benzene', totalMgKg: 4.5, leachateMgL: 0.18 },
    { id: 'bap', analyte: 'Benzo(a)pyrene', totalMgKg: 3.2, leachateMgL: 0.01 },
    { id: 'tph', analyte: 'TRH C10–C40', totalMgKg: 3400, leachateMgL: 2.1 },
  ];
}

export function evaluateWasteClassification(
  inputs: WasteAnalyteInput[],
  stockpileTonnes: number,
  jurisdiction: RegulatoryRuleGraph
): WasteClassificationResult {
  const rigor = Math.max(0.7, Math.min(1.25, jurisdiction.gwThresholdMultiplier));
  const fx = jurisdiction.currency === 'AUD' ? 1.15 : jurisdiction.currency === 'GBP' ? 0.85 : 1.0;

  const rankOf = (c: WasteClassLabel) =>
    c === 'Hazardous / Immobilized Waste' ? 3 : c === 'Restricted Solid Waste (Lined Cell)' ? 2 : 1;

  const rows: WasteEvaluatedAnalyte[] = inputs.map((inp) => {
    const rule = WASTE_THRESHOLD_RULES[inp.id] ?? WASTE_THRESHOLD_RULES.lead;
    const scc1 = rule.scc1GeneralTotal * rigor;
    const tclp1 = rule.tclp1GeneralLeach * rigor;
    const scc2 = rule.scc2RestrictedTotal * rigor;
    const tclp2 = rule.tclp2RestrictedLeach * rigor;

    let assignedClass: WasteClassLabel = 'General Solid Waste (Non-Putrescible)';
    let limitingCriterion = 'Below CT1 / SCC1 + TCLP1';

    if (inp.totalMgKg > scc2 || inp.leachateMgL > tclp2) {
      assignedClass = 'Hazardous / Immobilized Waste';
      limitingCriterion =
        inp.leachateMgL > tclp2
          ? `Leachate ${inp.leachateMgL} > TCLP2 (${tclp2.toFixed(4)} mg/L)`
          : `Total ${inp.totalMgKg} > SCC2 (${scc2.toFixed(1)} mg/kg)`;
    } else if (inp.totalMgKg > rule.ct1GeneralTotal * rigor && (inp.totalMgKg > scc1 || inp.leachateMgL > tclp1)) {
      assignedClass = 'Restricted Solid Waste (Lined Cell)';
      limitingCriterion =
        inp.leachateMgL > tclp1
          ? `Leachate ${inp.leachateMgL} > TCLP1 (${tclp1.toFixed(4)} mg/L)`
          : `Total ${inp.totalMgKg} > SCC1 (${scc1.toFixed(1)} mg/kg)`;
    }

    const rcraTrigger = Boolean(rule.rcraCode && inp.leachateMgL >= rule.tclp1GeneralLeach);
    return { ...inp, assignedClass, limitingCriterion, rcraTrigger, rule };
  });

  let governing = rows[0];
  for (const r of rows) {
    if (rankOf(r.assignedClass) > rankOf(governing.assignedClass)) {
      governing = r;
    }
  }

  const baseRate =
    governing.assignedClass === 'Hazardous / Immobilized Waste'
      ? 495
      : governing.assignedClass === 'Restricted Solid Waste (Lined Cell)'
      ? 235
      : 118;
  const estimatedRatePerTonne = Math.round(baseRate * fx);
  const totalDisposalCost = Math.round(estimatedRatePerTonne * stockpileTonnes);
  const immobilizationSavingsPotential =
    governing.assignedClass === 'Hazardous / Immobilized Waste'
      ? Math.round((estimatedRatePerTonne - 235 * fx - 65 * fx) * stockpileTonnes)
      : 0;

  return {
    rows,
    governingClass: governing.assignedClass,
    governingAnalyte: governing.analyte,
    estimatedRatePerTonne,
    stockpileTonnes,
    totalDisposalCost,
    immobilizationSavingsPotential: Math.max(0, immobilizationSavingsPotential),
  };
}

/* ============================================================================
 * 4. DETERMINISTIC PHASE II ESA & RAP MULTI-PAGE PDF REPORT BUILDER
 * ========================================================================== */

export interface RapReportConfig {
  reportTitle: string;
  clientName: string;
  consultantFirm: string;
  projectNumber: string;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  proUcl: ProUclResult;
  qaQc: QaQcBatchSummary;
  waste: WasteClassificationResult;
  baseDirectCost: number;
  executiveSummaryText: string;
  remediationStrategyText: string;
  monitoringCommitmentText: string;
}

export function downloadPhase2RapPdf(cfg: RapReportConfig): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 16;
  const usableW = pageW - margin * 2;
  let y = 18;

  const ensureSpace = (needed: number) => {
    if (y + needed > 278) {
      doc.addPage();
      y = 18;
    }
  };

  // Cover Header Banner
  doc.setFillColor(24, 24, 27);
  doc.rect(0, 0, pageW, 38, 'F');
  doc.setFillColor(185, 28, 28);
  doc.rect(0, 38, pageW, 1.5, 'F');

  doc.setTextColor(243, 241, 236);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(`${cfg.consultantFirm.toUpperCase()}  |  STATUTORY DELIVERABLE`, margin, 12);
  doc.setFontSize(16);
  doc.text(cfg.reportTitle, margin, 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(214, 210, 201);
  doc.text(
    `Site: ${cfg.site.code} — ${cfg.site.name}  |  Framework: ${cfg.jurisdiction.name}  |  Ref: ${cfg.projectNumber}`,
    margin,
    31
  );

  y = 48;
  doc.setTextColor(24, 24, 27);

  // Metadata Box
  doc.setFillColor(247, 244, 238);
  doc.setDrawColor(207, 200, 188);
  doc.roundedRect(margin, y, usableW, 24, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(`Client: ${cfg.clientName}`, margin + 4, y + 7);
  doc.text(`Primary Analyte: ${cfg.site.analyte} (${cfg.site.gwUnit})`, margin + 96, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.text(`Run Receipt: ${cfg.receipt}`, margin + 4, y + 14);
  doc.text(`Date Issued: ${new Date().toISOString().slice(0, 10)}`, margin + 96, y + 14);
  doc.text(`Statutory Trigger: ${(cfg.site.baseGwCriterion * cfg.jurisdiction.gwThresholdMultiplier).toFixed(3)} ${cfg.site.gwUnit}`, margin + 4, y + 20.5);
  doc.text(`Waste Classification: ${cfg.waste.governingClass}`, margin + 96, y + 20.5);
  y += 32;

  const drawSection = (num: string, title: string, body: string) => {
    ensureSpace(26);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(159, 29, 53);
    doc.text(`${num}. ${title}`, margin, y);
    y += 2;
    doc.setDrawColor(207, 200, 188);
    doc.line(margin, y, pageW - margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(38, 35, 32);
    const lines = doc.splitTextToSize(body, usableW);
    for (const line of lines) {
      ensureSpace(6);
      doc.text(line, margin, y);
      y += 4.6;
    }
    y += 4;
  };

  drawSection('1', 'Executive Summary & Statutory Determination', cfg.executiveSummaryText);

  // Section 2: Quantitative Evidence KPI Table
  ensureSpace(50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(159, 29, 53);
  doc.text('2. Quantitative Risk, ProUCL Censored Statistics & PARCC Audit Summary', margin, y);
  y += 2;
  doc.setDrawColor(207, 200, 188);
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  const kpiRows: [string, string, string][] = [
    ['ProUCL Recommended 95% UCL', `${cfg.proUcl.recommendedUcl} ${cfg.site.gwUnit}`, cfg.proUcl.recommendedMethod],
    ['Background 95/95 UTL Comparison', `${cfg.proUcl.backgroundUtl9595} ${cfg.site.gwUnit}`, cfg.proUcl.exceedsBackgroundUtl ? 'Site UCL > Background UTL' : 'Within Background Range'],
    ['Left-Censoring Rate (<LOR)', `${cfg.proUcl.censoringPct}% (${cfg.proUcl.nCensored}/${cfg.proUcl.nTotal})`, `KM Mean: ${cfg.proUcl.kmMean} | ROS Mean: ${cfg.proUcl.rosMean}`],
    ['Lab QA/QC PARCC Completeness', `${cfg.qaQc.completenessPct}% (Score ${cfg.qaQc.parccScore}/100)`, cfg.qaQc.overallVerdict],
    ['Governing Waste Classification', cfg.waste.governingClass, `Driver: ${cfg.waste.governingAnalyte} (${cfg.jurisdiction.currency} ${cfg.waste.estimatedRatePerTonne}/t)`],
    ['Estimated Direct Remediation Cost', `${cfg.jurisdiction.currency} ${Math.round(cfg.baseDirectCost).toLocaleString()}`, `Disposal Est: ${cfg.jurisdiction.currency} ${cfg.waste.totalDisposalCost.toLocaleString()}`],
  ];

  doc.setFontSize(8.5);
  kpiRows.forEach(([metric, val, note], idx) => {
    ensureSpace(8);
    if (idx % 2 === 0) {
      doc.setFillColor(246, 243, 238);
      doc.rect(margin, y - 4, usableW, 7, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(24, 24, 27);
    doc.text(metric, margin + 2, y);
    doc.setFont('helvetica', 'normal');
    doc.text(val, margin + 62, y);
    doc.setTextColor(92, 86, 78);
    doc.text(note.slice(0, 56), margin + 108, y);
    y += 7;
  });
  y += 5;

  drawSection('3', 'Preferred Remediation Action Plan (RAP) & Engineering Controls', cfg.remediationStrategyText);
  drawSection('4', 'Long-Term Monitoring (LTM), Validation & Institutional Stewardship', cfg.monitoringCommitmentText);

  // Footer across pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(120, 114, 106);
    doc.text(
      `Telluris CLM Deterministic Report  |  ${cfg.site.code}  |  ${cfg.receipt}  |  Page ${p} of ${totalPages}`,
      margin,
      289
    );
  }

  const filename = `Telluris_Phase2_RAP_${cfg.site.code}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
  return filename;
}

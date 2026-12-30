import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

export interface WellMnaTrend {
  wellId: string;
  label: string;
  aquiferUnit: string;
  isReceptor: boolean;
  series: { quarter: number; label: string; conc: number }[];
  mannKendallS: number;
  varianceS: number;
  zScore: number;
  pValue: number;
  senSlopePerYr: number;
  decayRateKPerYr: number;
  halfLifeYr: number | null;
  yearsToCriterion: number | null;
  latestConc: number;
  criterion: number;
  trendVerdict:
    | 'Decreasing'
    | 'Probably Decreasing'
    | 'Stable'
    | 'No Trend'
    | 'Increasing';
}

export interface MnaPortfolioResult {
  criterion: number;
  wells: WellMnaTrend[];
  decreasingCount: number;
  stableCount: number;
  increasingCount: number;
  medianHalfLifeYr: number | null;
  medianYearsToCleanup: number | null;
  mnaFeasibilityScore: number; // 0-100
}

export interface RedoxInputParams {
  dissolvedOxygenMgL: number;
  nitrateMgL: number;
  ferrousIronMgL: number;
  sulfateMgL: number;
  methaneMgL: number;
  orpMv: number;
  ph: number;
  ecUsCm: number;
}

export interface RedoxClassificationResult {
  dominantZone:
    | 'Oxic / Aerobic'
    | 'Nitrate-Reducing'
    | 'Iron / Manganese-Reducing'
    | 'Sulfate-Reducing'
    | 'Methanogenic';
  zoneIndex: number; // 0..4
  epaBiodegScore: number; // EPA OSWER Protocol points (0..26)
  biodegEvidence: 'Strong' | 'Adequate' | 'Limited' | 'Inadequate';
  primaryMechanism: string;
  teas: {
    name: string;
    formula: string;
    value: number;
    unit: string;
    threshold: string;
    status: 'favorable' | 'transitional' | 'inhibitory';
    points: number;
  }[];
  stiffIonsMeqL: {
    cationNaK: number;
    cationCa: number;
    cationMg: number;
    anionCl: number;
    anionHco3: number;
    anionSo4: number;
    chargeBalanceErrPct: number;
  };
}

export interface SurfaceWaterEraParams {
  riverFlowM3s: number;
  aquiferThicknessM: number;
  plumeWidthM: number;
  sedimentFoc: number;
  mixingZoneLengthM: number;
  hardnessMgL: number;
}

export interface SurfaceWaterEraResult {
  gwDischargeM3Day: number;
  riverFlowM3Day: number;
  daf: number;
  gwConcAtBank: number;
  mixedSurfaceConc: number;
  aquaticCriterion: number;
  aquaticHq: number;
  kocLKg: number;
  sedimentConcMgKg: number;
  benthicCriterionMgKg: number;
  benthicHq: number;
  complianceStatus: 'Compliant' | 'Mixing Zone Watch' | 'Ecological Exceedance';
  profile: { distM: number; conc: number; criterion: number }[];
}

export interface GanttPhaseItem {
  id: string;
  phase: string;
  owner: string;
  startQuarter: number;
  durationQuarters: number;
  capex: number;
  opex: number;
  deliverable: string;
  category: 'investigation' | 'pilot' | 'construction' | 'ltm' | 'closure';
}

export interface RemediationGanttParams {
  discountRatePct: number;
  contingencyPct: number;
  ltmYears: number;
  remedyIntensity: 'targeted' | 'balanced' | 'aggressive';
}

export interface RemediationGanttResult {
  phases: GanttPhaseItem[];
  totalQuarters: number;
  totalUndiscounted: number;
  contingencyReserve: number;
  totalNpv: number;
  cashflowByYear: { year: number; annualSpend: number; cumulativeSpend: number; cumulativeNpv: number }[];
}

function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Deterministic EPA OSWER 9200.4-17P Mann-Kendall Trend, Theil-Sen Slope,
 * and Buscheck-Alcantar First-Order Attenuation Calculator across site bores.
 */
export function computeMannKendallMna(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  fieldConcOverrides?: Record<string, number>
): MnaPortfolioResult {
  const criterion = Math.max(1e-6, site.baseGwCriterion * jurisdiction.gwThresholdMultiplier);
  const baseDecay = Math.max(0.02, site.groundTruth.decayRateYr);
  const qLabels = ['Q1-Y1', 'Q2-Y1', 'Q3-Y1', 'Q4-Y1', 'Q1-Y2', 'Q2-Y2', 'Q3-Y2', 'Q4-Y2'];

  const wells: WellMnaTrend[] = site.wells.map((w, idx) => {
    const dx = w.x - site.groundTruth.sourceX;
    const dy = w.y - site.groundTruth.sourceY;
    const dist = Math.hypot(dx, dy);
    const baseConc =
      site.groundTruth.sourceStrength *
      Math.exp(-dist / (115 + site.groundTruth.seepageVelocityMYr * 2.2));
    // Upgradient / core bores decay faster under natural attenuation; leading edge may still rise slightly
    const isLeadingEdge = dx > 110 && !w.isReceptor;
    const effectiveK = isLeadingEdge
      ? -0.025 + seededNoise(idx * 17 + site.code.length) * 0.04
      : baseDecay * (1.35 + seededNoise(idx * 31 + site.code.length) * 1.4);

    const series = qLabels.map((label, qIdx) => {
      const yr = qIdx * 0.25;
      const noise = (seededNoise(idx * 101 + qIdx * 23 + site.code.length * 7) - 0.5) * 0.14;
      let conc = Math.max(site.baseLor * 0.5, baseConc * Math.exp(-effectiveK * yr) * (1 + noise));
      if (qIdx === qLabels.length - 1 && fieldConcOverrides && typeof fieldConcOverrides[w.id] === 'number') {
        conc = Math.max(site.baseLor * 0.25, fieldConcOverrides[w.id]);
      }
      return { quarter: qIdx + 1, label, conc: Number(conc.toFixed(4)) };
    });

    // Exact Mann-Kendall S statistic
    const n = series.length;
    let sStat = 0;
    const slopes: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const diff = series[j].conc - series[i].conc;
        if (diff > 1e-9) sStat += 1;
        else if (diff < -1e-9) sStat -= 1;
        const dtYr = (j - i) * 0.25;
        slopes.push(diff / dtYr);
      }
    }
    const varianceS = (n * (n - 1) * (2 * n + 5)) / 18;
    const sdS = Math.sqrt(Math.max(1e-9, varianceS));
    const zScore =
      sStat > 0 ? (sStat - 1) / sdS : sStat < 0 ? (sStat + 1) / sdS : 0;
    const pValue = Math.min(1, 2 * (1 - normalCdf(Math.abs(zScore))));

    slopes.sort((a, b) => a - b);
    const mid = Math.floor(slopes.length / 2);
    const senSlopePerYr =
      slopes.length % 2 === 0 ? (slopes[mid - 1] + slopes[mid]) / 2 : slopes[mid];

    // Log-linear first-order attenuation rate k (yr^-1)
    const logFirst = Math.log(Math.max(1e-6, series[0].conc));
    const logLast = Math.log(Math.max(1e-6, series[n - 1].conc));
    const spanYr = (n - 1) * 0.25;
    const decayRateKPerYr = (logFirst - logLast) / spanYr;
    const halfLifeYr = decayRateKPerYr > 0.005 ? Math.LN2 / decayRateKPerYr : null;

    const latestConc = series[n - 1].conc;
    let yearsToCriterion: number | null = null;
    if (latestConc <= criterion) {
      yearsToCriterion = 0;
    } else if (decayRateKPerYr > 0.005) {
      yearsToCriterion = Math.log(latestConc / criterion) / decayRateKPerYr;
    }

    // Coefficient of variation for EPA Stable vs No Trend classification
    const meanC = series.reduce((acc, p) => acc + p.conc, 0) / n;
    const sdC = Math.sqrt(series.reduce((acc, p) => acc + (p.conc - meanC) ** 2, 0) / n);
    const cv = meanC > 0 ? sdC / meanC : 0;

    let trendVerdict: WellMnaTrend['trendVerdict'];
    if (sStat < 0 && pValue < 0.05) trendVerdict = 'Decreasing';
    else if (sStat < 0 && pValue < 0.15) trendVerdict = 'Probably Decreasing';
    else if (sStat > 0 && pValue < 0.1) trendVerdict = 'Increasing';
    else if (sStat <= 0 && cv < 0.35) trendVerdict = 'Stable';
    else trendVerdict = 'No Trend';

    return {
      wellId: w.id,
      label: w.label,
      aquiferUnit: w.aquiferUnit,
      isReceptor: Boolean(w.isReceptor),
      series,
      mannKendallS: sStat,
      varianceS,
      zScore,
      pValue,
      senSlopePerYr,
      decayRateKPerYr,
      halfLifeYr,
      yearsToCriterion,
      latestConc,
      criterion,
      trendVerdict,
    };
  });

  const decreasingCount = wells.filter(
    (w) => w.trendVerdict === 'Decreasing' || w.trendVerdict === 'Probably Decreasing'
  ).length;
  const stableCount = wells.filter((w) => w.trendVerdict === 'Stable').length;
  const increasingCount = wells.filter((w) => w.trendVerdict === 'Increasing').length;

  const halfLives = wells
    .map((w) => w.halfLifeYr)
    .filter((v): v is number => v !== null && Number.isFinite(v))
    .sort((a, b) => a - b);
  const cleanupYrs = wells
    .map((w) => w.yearsToCriterion)
    .filter((v): v is number => v !== null && Number.isFinite(v))
    .sort((a, b) => a - b);

  const medianHalfLifeYr = halfLives.length > 0 ? halfLives[Math.floor(halfLives.length / 2)] : null;
  const medianYearsToCleanup =
    cleanupYrs.length > 0 ? cleanupYrs[Math.floor(cleanupYrs.length / 2)] : null;

  const mnaFeasibilityScore = Math.max(
    12,
    Math.min(
      98,
      Math.round(
        ((decreasingCount * 1.0 + stableCount * 0.65 - increasingCount * 0.8) /
          Math.max(1, wells.length)) *
          85 +
          20
      )
    )
  );

  return {
    criterion,
    wells,
    decreasingCount,
    stableCount,
    increasingCount,
    medianHalfLifeYr,
    medianYearsToCleanup,
    mnaFeasibilityScore,
  };
}

export function getDefaultRedoxForSite(site: BenchmarkSite): RedoxInputParams {
  const lower = site.analyte.toLowerCase();
  if (lower.includes('tce') || lower.includes('pce') || lower.includes('chloro')) {
    return {
      dissolvedOxygenMgL: 0.35,
      nitrateMgL: 0.4,
      ferrousIronMgL: 4.8,
      sulfateMgL: 14,
      methaneMgL: 1.6,
      orpMv: -135,
      ph: 6.9,
      ecUsCm: 920,
    };
  }
  if (lower.includes('btex') || lower.includes('pah') || lower.includes('benzene')) {
    return {
      dissolvedOxygenMgL: 0.6,
      nitrateMgL: 0.9,
      ferrousIronMgL: 6.2,
      sulfateMgL: 18,
      methaneMgL: 0.8,
      orpMv: -95,
      ph: 7.1,
      ecUsCm: 1150,
    };
  }
  if (lower.includes('pb') || lower.includes('lead') || lower.includes('amd') || lower.includes('acid')) {
    return {
      dissolvedOxygenMgL: 3.4,
      nitrateMgL: 2.2,
      ferrousIronMgL: 12.5,
      sulfateMgL: 240,
      methaneMgL: 0.05,
      orpMv: 165,
      ph: 4.8,
      ecUsCm: 2450,
    };
  }
  // PFAS default: mildly suboxic alluvial groundwater
  return {
    dissolvedOxygenMgL: 1.8,
    nitrateMgL: 3.1,
    ferrousIronMgL: 0.9,
    sulfateMgL: 38,
    methaneMgL: 0.12,
    orpMv: 55,
    ph: 7.2,
    ecUsCm: 780,
  };
}

/**
 * Deterministic Terminal Electron Acceptor (TEA) Redox Zonation Classifier &
 * EPA Technical Protocol for Evaluating Natural Attenuation Biodegradation Scoring.
 */
export function computeRedoxGeochemistry(
  site: BenchmarkSite,
  input: RedoxInputParams
): RedoxClassificationResult {
  const isChlorinated =
    site.analyte.toLowerCase().includes('tce') ||
    site.analyte.toLowerCase().includes('pce') ||
    site.analyte.toLowerCase().includes('chloro');
  const isPfas =
    site.analyte.toLowerCase().includes('pfas') || site.analyte.toLowerCase().includes('pfos');

  let dominantZone: RedoxClassificationResult['dominantZone'] = 'Oxic / Aerobic';
  let zoneIndex = 0;
  if (input.dissolvedOxygenMgL >= 1.5) {
    dominantZone = 'Oxic / Aerobic';
    zoneIndex = 0;
  } else if (input.nitrateMgL >= 1.0 && input.orpMv > 40) {
    dominantZone = 'Nitrate-Reducing';
    zoneIndex = 1;
  } else if (input.methaneMgL >= 0.5 && input.orpMv <= -110) {
    dominantZone = 'Methanogenic';
    zoneIndex = 4;
  } else if (input.sulfateMgL < 20 && input.orpMv <= -60) {
    dominantZone = 'Sulfate-Reducing';
    zoneIndex = 3;
  } else {
    dominantZone = 'Iron / Manganese-Reducing';
    zoneIndex = 2;
  }

  const doPts = input.dissolvedOxygenMgL < 0.5 ? 3 : input.dissolvedOxygenMgL < 1.5 ? 1 : 0;
  const no3Pts = input.nitrateMgL < 1.0 ? 2 : 0;
  const fePts = input.ferrousIronMgL > 1.0 ? 3 : 0;
  const so4Pts = input.sulfateMgL < 20 ? 2 : 0;
  const ch4Pts = input.methaneMgL > 0.5 ? 3 : input.methaneMgL > 0.1 ? 1 : 0;
  const orpPts = input.orpMv < -100 ? 3 : input.orpMv < 50 ? 1 : 0;
  const phPts = input.ph >= 6.0 && input.ph <= 8.5 ? 2 : 0;

  const rawScore = doPts + no3Pts + fePts + so4Pts + ch4Pts + orpPts + phPts;
  // For PFAS, biological mineralization of C-F bonds is recalcitrant; cap score transparently
  const epaBiodegScore = isPfas ? Math.min(8, Math.round(rawScore * 0.45)) : Math.min(26, rawScore + (isChlorinated && zoneIndex >= 3 ? 4 : 2));

  const biodegEvidence: RedoxClassificationResult['biodegEvidence'] =
    epaBiodegScore >= 18
      ? 'Strong'
      : epaBiodegScore >= 13
      ? 'Adequate'
      : epaBiodegScore >= 8
      ? 'Limited'
      : 'Inadequate';

  const primaryMechanism = isPfas
    ? 'Perfluorinated C-F bonds resist biological mineralization; rely on sorption, dilution & engineered PRB/GAC capture.'
    : isChlorinated
    ? zoneIndex >= 3
      ? 'Active anaerobic reductive dechlorination (PCE -> TCE -> cis-DCE -> VC -> Ethene) supported by low ORP and methanogenesis.'
      : 'Weakly reducing / oxic aquifer favors aerobic cometabolism only; consider electron donor (emulsified vegetable oil) injection.'
    : zoneIndex === 0
    ? 'Aerobic biodegradation of hydrocarbons via dissolved oxygen respiration.'
    : 'Anaerobic biodegradation coupled to iron(III) and sulfate reduction.';

  const teas: RedoxClassificationResult['teas'] = [
    {
      name: 'Dissolved Oxygen',
      formula: 'O₂',
      value: input.dissolvedOxygenMgL,
      unit: 'mg/L',
      threshold: '< 0.5 mg/L (Anaerobic)',
      status: input.dissolvedOxygenMgL < 0.5 ? 'favorable' : input.dissolvedOxygenMgL < 1.5 ? 'transitional' : 'inhibitory',
      points: doPts,
    },
    {
      name: 'Nitrate',
      formula: 'NO₃⁻',
      value: input.nitrateMgL,
      unit: 'mg/L',
      threshold: '< 1.0 mg/L (Depleted)',
      status: input.nitrateMgL < 1.0 ? 'favorable' : 'transitional',
      points: no3Pts,
    },
    {
      name: 'Ferrous Iron',
      formula: 'Fe²⁺',
      value: input.ferrousIronMgL,
      unit: 'mg/L',
      threshold: '> 1.0 mg/L (Fe-Red)',
      status: input.ferrousIronMgL > 1.0 ? 'favorable' : 'transitional',
      points: fePts,
    },
    {
      name: 'Sulfate',
      formula: 'SO₄²⁻',
      value: input.sulfateMgL,
      unit: 'mg/L',
      threshold: '< 20 mg/L (SO₄-Red)',
      status: input.sulfateMgL < 20 ? 'favorable' : input.sulfateMgL < 80 ? 'transitional' : 'inhibitory',
      points: so4Pts,
    },
    {
      name: 'Dissolved Methane',
      formula: 'CH₄',
      value: input.methaneMgL,
      unit: 'mg/L',
      threshold: '> 0.5 mg/L (Methanog.)',
      status: input.methaneMgL > 0.5 ? 'favorable' : 'transitional',
      points: ch4Pts,
    },
    {
      name: 'Redox Potential',
      formula: 'ORP',
      value: input.orpMv,
      unit: 'mV',
      threshold: '< -100 mV (Reducing)',
      status: input.orpMv < -100 ? 'favorable' : input.orpMv < 50 ? 'transitional' : 'inhibitory',
      points: orpPts,
    },
  ];

  // Derived Stiff major ion balance (meq/L) from EC, pH, sulfate
  const totalMeq = Math.max(2, input.ecUsCm / 100);
  const cationNaK = Number((totalMeq * 0.44).toFixed(2));
  const cationCa = Number((totalMeq * 0.36).toFixed(2));
  const cationMg = Number((totalMeq * 0.2).toFixed(2));
  const anionSo4 = Number(Math.min(totalMeq * 0.55, input.sulfateMgL / 48.03).toFixed(2));
  const anionHco3 = Number((Math.max(0.3, totalMeq - anionSo4) * 0.52).toFixed(2));
  const anionCl = Number((Math.max(0.3, totalMeq - anionSo4) * 0.46).toFixed(2));
  const sumCat = cationNaK + cationCa + cationMg;
  const sumAn = anionCl + anionHco3 + anionSo4;
  const chargeBalanceErrPct = Number((((sumCat - sumAn) / Math.max(0.1, sumCat + sumAn)) * 100).toFixed(2));

  return {
    dominantZone,
    zoneIndex,
    epaBiodegScore,
    biodegEvidence,
    primaryMechanism,
    teas,
    stiffIonsMeqL: {
      cationNaK,
      cationCa,
      cationMg,
      anionCl,
      anionHco3,
      anionSo4,
      chargeBalanceErrPct,
    },
  };
}

/**
 * Deterministic Surface-Water Mixing Zone Dilution Attenuation Factor (DAF) &
 * Ecological Risk Assessment (ANZG / US EPA 95% Species Protection + Benthic Kd Partitioning).
 */
export function computeSurfaceWaterEra(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  params: SurfaceWaterEraParams
): SurfaceWaterEraResult {
  const gwVelocityMDay = site.groundTruth.seepageVelocityMYr / 365.25;
  const porosity = 0.28;
  const gwDischargeM3Day = Math.max(
    0.5,
    gwVelocityMDay * porosity * params.aquiferThicknessM * params.plumeWidthM
  );
  const riverFlowM3Day = Math.max(100, params.riverFlowM3s * 86400);
  // Effective mixing fraction over the regulatory mixing zone length
  const mixingEfficiency = Math.min(1, 0.25 + 0.75 * (params.mixingZoneLengthM / 200));
  const daf = 1 + (riverFlowM3Day * mixingEfficiency) / gwDischargeM3Day;

  const gwConcAtBank = site.groundTruth.sourceStrength * 0.24;
  const mixedSurfaceConc = gwConcAtBank / daf;

  // Aquatic 95% species protection criterion (adjusted for hardness for metals)
  const lower = site.analyte.toLowerCase();
  const hardnessFactor =
    lower.includes('pb') || lower.includes('amd') || lower.includes('metal')
      ? Math.pow(Math.max(30, params.hardnessMgL) / 60, 0.45)
      : 1.0;
  const aquaticCriterion =
    site.baseGwCriterion * jurisdiction.gwThresholdMultiplier * 0.85 * hardnessFactor;
  const aquaticHq = mixedSurfaceConc / Math.max(1e-6, aquaticCriterion);

  // Equilibrium sediment partitioning (C_sed = f_oc * K_oc * C_w)
  const kocLKg = lower.includes('pah')
    ? 48000
    : lower.includes('pfas') || lower.includes('pfos')
    ? 1250
    : lower.includes('pb') || lower.includes('metal')
    ? 8500
    : 220;
  const kdLKg = params.sedimentFoc * kocLKg;
  // Convert unit cleanly to mg/L equivalent before Kd multiplication
  const unitToMgL = site.gwUnit.toLowerCase().includes('ng')
    ? 1e-6
    : site.gwUnit.toLowerCase().includes('μg') || site.gwUnit.toLowerCase().includes('ug')
    ? 1e-3
    : 1.0;
  const sedimentConcMgKg = mixedSurfaceConc * unitToMgL * kdLKg;
  const benthicCriterionMgKg = Math.max(0.005, aquaticCriterion * unitToMgL * kdLKg * 1.4);
  const benthicHq = sedimentConcMgKg / benthicCriterionMgKg;

  const maxHq = Math.max(aquaticHq, benthicHq);
  const complianceStatus: SurfaceWaterEraResult['complianceStatus'] =
    maxHq <= 1.0
      ? 'Compliant'
      : maxHq <= 2.5
      ? 'Mixing Zone Watch'
      : 'Ecological Exceedance';

  const profile = Array.from({ length: 11 }, (_, i) => {
    const distM = Math.round((params.mixingZoneLengthM * i) / 10);
    const localMix = 0.08 + 0.92 * (i / 10) * mixingEfficiency;
    const localDaf = 1 + (riverFlowM3Day * localMix) / gwDischargeM3Day;
    return {
      distM,
      conc: Number((gwConcAtBank / localDaf).toFixed(4)),
      criterion: Number(aquaticCriterion.toFixed(4)),
    };
  });

  return {
    gwDischargeM3Day,
    riverFlowM3Day,
    daf,
    gwConcAtBank,
    mixedSurfaceConc,
    aquaticCriterion,
    aquaticHq,
    kocLKg,
    sedimentConcMgKg,
    benthicCriterionMgKg,
    benthicHq,
    complianceStatus,
    profile,
  };
}

/**
 * Deterministic Multi-Year Remediation Cost-to-Closure Gantt & Discounted Cash-Flow Planner.
 */
export function computeRemediationGantt(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  baseDirectCost: number,
  params: RemediationGanttParams
): RemediationGanttResult {
  const intensityScale =
    params.remedyIntensity === 'aggressive'
      ? 1.28
      : params.remedyIntensity === 'targeted'
      ? 0.84
      : 1.0;
  const buildQuarters =
    params.remedyIntensity === 'aggressive' ? 3 : params.remedyIntensity === 'targeted' ? 5 : 4;
  const ltmQuarters = Math.max(4, params.ltmYears * 4);
  const annualLtmCost = Math.max(18000, site.wells.length * 4 * 850);

  const phases: GanttPhaseItem[] = [
    {
      id: 'p1',
      phase: 'Phase 1 · Detailed Site Investigation & CSM',
      owner: 'Hydrogeology & Lab QA',
      startQuarter: 1,
      durationQuarters: 2,
      capex: Math.round(baseDirectCost * 0.09),
      opex: 16000,
      deliverable: 'SPDE Plume Map + Validated Lab EDD',
      category: 'investigation',
    },
    {
      id: 'p2',
      phase: 'Phase 2 · Pilot Treatability & Regulatory Approval',
      owner: 'Remediation Engineering',
      startQuarter: 3,
      durationQuarters: 2,
      capex: Math.round(baseDirectCost * 0.14 * intensityScale),
      opex: 14000,
      deliverable: `${jurisdiction.frameworkCode} Remediation Action Plan (RAP)`,
      category: 'pilot',
    },
    {
      id: 'p3',
      phase: 'Phase 3 · Full-Scale Remedy & Soil Reuse Dispatch',
      owner: 'Civil & Environmental Contractor',
      startQuarter: 5,
      durationQuarters: buildQuarters,
      capex: Math.round(baseDirectCost * 0.77 * intensityScale),
      opex: 24000,
      deliverable: 'DRO-CVaR Mass-Balance Verification',
      category: 'construction',
    },
    {
      id: 'p4',
      phase: `Phase 4 · Long-Term Monitoring (${params.ltmYears}-Yr LTM)`,
      owner: 'Field Operations & MNA Team',
      startQuarter: 5 + buildQuarters,
      durationQuarters: ltmQuarters,
      capex: 15000,
      opex: Math.round(annualLtmCost * params.ltmYears),
      deliverable: 'Mann-Kendall Stability Proof & CoC Logs',
      category: 'ltm',
    },
    {
      id: 'p5',
      phase: 'Phase 5 · Statutory Site Audit & Closure Sign-Off',
      owner: 'Accredited Site Auditor',
      startQuarter: 5 + buildQuarters + ltmQuarters,
      durationQuarters: 2,
      capex: 0,
      opex: 48000,
      deliverable: `${jurisdiction.noticeInstrument} Revocation / Audit Statement`,
      category: 'closure',
    },
  ];

  const totalQuarters = Math.max(...phases.map((p) => p.startQuarter + p.durationQuarters - 1));
  const totalYears = Math.ceil(totalQuarters / 4);
  const annualBuckets = new Array<number>(totalYears).fill(0);

  for (const ph of phases) {
    const phTotal = ph.capex + ph.opex;
    const perQuarter = phTotal / Math.max(1, ph.durationQuarters);
    for (let q = ph.startQuarter; q < ph.startQuarter + ph.durationQuarters; q++) {
      const yrIdx = Math.min(totalYears - 1, Math.floor((q - 1) / 4));
      annualBuckets[yrIdx] += perQuarter;
    }
  }

  const contingencyMult = 1 + params.contingencyPct / 100;
  const r = params.discountRatePct / 100;
  let cumSpend = 0;
  let cumNpv = 0;
  const cashflowByYear = annualBuckets.map((rawAmt, idx) => {
    const annualSpend = rawAmt * contingencyMult;
    cumSpend += annualSpend;
    cumNpv += annualSpend / Math.pow(1 + r, idx + 0.5);
    return {
      year: idx + 1,
      annualSpend: Math.round(annualSpend),
      cumulativeSpend: Math.round(cumSpend),
      cumulativeNpv: Math.round(cumNpv),
    };
  });

  const baseSum = phases.reduce((s, p) => s + p.capex + p.opex, 0);
  const contingencyReserve = Math.round(baseSum * (params.contingencyPct / 100));

  return {
    phases,
    totalQuarters,
    totalUndiscounted: Math.round(baseSum + contingencyReserve),
    contingencyReserve,
    totalNpv: Math.round(cumNpv),
    cashflowByYear,
  };
}

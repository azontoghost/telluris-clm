import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

export type ReceptorScenario = 'residential' | 'commercial' | 'construction';

export interface HhraParams {
  receptor: ReceptorScenario;
  gwConcFactor: number; // multiplier on site base criterion (e.g. 0.5 .. 10)
  depthToGwM: number; // 1.5 .. 15 m
  soilPermeabilityLog10: number; // -13 .. -9 m^2 (clay to coarse sand)
  slabCrackFraction: number; // 0.0002 .. 0.005
  exposureYears: number; // 1 .. 30 yr
  vaporMitigationEnabled: boolean; // sub-slab depressurization (SSDS)
}

export interface PathwayRiskRow {
  pathway: string;
  intakeMgKgDay: number;
  hq: number;
  elcr: number;
  status: 'acceptable' | 'action_required';
}

export interface HhraResult {
  gwConcMgL: number;
  vaporAttenuationAlpha: number;
  indoorAirUgM3: number;
  hazardIndex: number;
  totalElcr: number;
  hiThreshold: number;
  elcrThreshold: number;
  overallCompliant: boolean;
  dominantPathway: string;
  pathways: PathwayRiskRow[];
}

interface ToxicityProfile {
  rfdOral: number; // mg/kg-day
  rfcInhalMgM3: number; // mg/m3
  sfOral: number; // (mg/kg-day)^-1
  iurPerUgM3: number; // (ug/m3)^-1
  henrysH: number; // dimensionless H'
  kpDermalCmHr: number;
  volatile: boolean;
}

function getToxicityProfile(site: BenchmarkSite): ToxicityProfile {
  const a = site.analyte.toLowerCase();
  if (a.includes('tce') || a.includes('pce') || a.includes('chlor') || a.includes('btex') || a.includes('benzene')) {
    return {
      rfdOral: 0.0005,
      rfcInhalMgM3: 0.002,
      sfOral: 0.046,
      iurPerUgM3: 4.1e-6,
      henrysH: 0.403,
      kpDermalCmHr: 0.012,
      volatile: true,
    };
  }
  if (a.includes('pah') || a.includes('benzo')) {
    return {
      rfdOral: 0.0003,
      rfcInhalMgM3: 0.002,
      sfOral: 1.0,
      iurPerUgM3: 6.0e-4,
      henrysH: 0.0018,
      kpDermalCmHr: 0.7,
      volatile: false,
    };
  }
  if (a.includes('pb') || a.includes('lead') || a.includes('arsenic') || a.includes('amd') || a.includes('metal')) {
    return {
      rfdOral: 0.0003,
      rfcInhalMgM3: 0.0015,
      sfOral: 0.0085,
      iurPerUgM3: 1.2e-5,
      henrysH: 0.00001,
      kpDermalCmHr: 0.001,
      volatile: false,
    };
  }
  // PFAS / PFOA / PFOS default
  return {
    rfdOral: 0.00002,
    rfcInhalMgM3: 0.005,
    sfOral: 0.07,
    iurPerUgM3: 1.5e-6,
    henrysH: 0.00045,
    kpDermalCmHr: 0.0008,
    volatile: false,
  };
}

/**
 * Deterministic Johnson-Ettinger (1991) Vapor Intrusion + Multi-Pathway HHRA Solver.
 * Evaluates Oral Ingestion, Dermal Contact, and Indoor Vapor Intrusion Inhalation.
 */
export function computeHhraAndVaporIntrusion(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  params: HhraParams
): HhraResult {
  const tox = getToxicityProfile(site);
  const baseCrit = site.baseGwCriterion * jurisdiction.gwThresholdMultiplier;
  // Convert site unit to mg/L roughly
  const unitFactor =
    site.gwUnit.toLowerCase().includes('ng')
      ? 1e-6
      : site.gwUnit.toLowerCase().includes('ug') || site.gwUnit.includes('µg')
      ? 1e-3
      : 1;
  const gwConcMgL = Math.max(1e-7, baseCrit * params.gwConcFactor * unitFactor);

  // Receptor exposure parameters (US EPA RAGS / NEPM Schedule B7)
  const exp =
    params.receptor === 'residential'
      ? { bw: 70, irWater: 2.0, ef: 350, sa: 18000, etHr: 0.58, inhRate: 20, abMix: 2.4, ach: 0.45 }
      : params.receptor === 'commercial'
      ? { bw: 80, irWater: 1.0, ef: 250, sa: 3300, etHr: 0.15, inhRate: 20, abMix: 3.0, ach: 0.85 }
      : { bw: 80, irWater: 0.5, ef: 120, sa: 6000, etHr: 0.35, inhRate: 24, abMix: 4.0, ach: 2.5 };

  const ed = Math.max(1, Math.min(30, params.exposureYears));
  const atNc = ed * 365;
  const atC = 70 * 365;

  // 1. Oral Groundwater Ingestion
  const intakeOralNc = (gwConcMgL * exp.irWater * exp.ef * ed) / (exp.bw * atNc);
  const intakeOralC = (gwConcMgL * exp.irWater * exp.ef * ed) / (exp.bw * atC);
  const hqOral = intakeOralNc / tox.rfdOral;
  const elcrOral = intakeOralC * tox.sfOral;

  // 2. Dermal Contact
  const daEvent = tox.kpDermalCmHr * gwConcMgL * 1e-3 * exp.etHr;
  const intakeDermalNc = (daEvent * exp.sa * exp.ef * ed) / (exp.bw * atNc);
  const intakeDermalC = (daEvent * exp.sa * exp.ef * ed) / (exp.bw * atC);
  const hqDermal = intakeDermalNc / (tox.rfdOral * 0.8);
  const elcrDermal = intakeDermalC * (tox.sfOral / 0.8);

  // 3. Johnson-Ettinger Vapor Intrusion Attenuation Factor (alpha)
  const kSoil = Math.pow(10, params.soilPermeabilityLog10); // m^2
  const diffEff = 0.00018 * Math.pow(Math.max(1e-13, kSoil) / 1e-11, 0.28); // m^2/hr effective vapor diffusivity
  const qBuild = 100 * exp.abMix * exp.ach; // m^3/hr building ventilation flow
  const areaFootprint = 100; // m^2
  const aTerm = (diffEff * areaFootprint) / (qBuild * Math.max(0.8, params.depthToGwM));
  const qSoil = Math.min(0.6, 4.2e9 * kSoil * params.slabCrackFraction);
  const rawAlpha =
    (aTerm * Math.exp(Math.min(4, qSoil / Math.max(1e-5, aTerm * qBuild)))) /
    (1 + aTerm + (aTerm / Math.max(0.01, params.slabCrackFraction * 120)));
  const ssdsFactor = params.vaporMitigationEnabled ? 0.04 : 1.0; // 96% reduction with active SSDS
  const vaporAttenuationAlpha = Math.max(1e-7, Math.min(0.05, rawAlpha * (tox.volatile ? 1 : 0.12) * ssdsFactor));

  // Equilibrium soil-gas concentration C_source (ug/m^3) = C_gw(mg/L) * H' * 1e6
  const sourceVaporUgM3 = gwConcMgL * tox.henrysH * 1e6;
  const indoorAirUgM3 = sourceVaporUgM3 * vaporAttenuationAlpha;
  const indoorAirMgM3 = indoorAirUgM3 * 1e-3;
  const ecNc = (indoorAirMgM3 * exp.ef * ed) / atNc;
  const ecC = (indoorAirUgM3 * exp.ef * ed) / atC;
  const hqVapor = ecNc / tox.rfcInhalMgM3;
  const elcrVapor = ecC * tox.iurPerUgM3;
  const intakeVaporNc = (indoorAirMgM3 * exp.inhRate * exp.ef * ed) / (exp.bw * atNc);

  const hiThreshold = 1.0;
  const elcrThreshold = jurisdiction.id === 'us_epa' ? 1e-6 : 1e-5;

  const pathways: PathwayRiskRow[] = [
    {
      pathway: 'Groundwater Oral Ingestion',
      intakeMgKgDay: intakeOralNc,
      hq: hqOral,
      elcr: elcrOral,
      status: hqOral <= hiThreshold && elcrOral <= elcrThreshold ? 'acceptable' : 'action_required',
    },
    {
      pathway: 'Dermal Contact (Shower / Trench)',
      intakeMgKgDay: intakeDermalNc,
      hq: hqDermal,
      elcr: elcrDermal,
      status: hqDermal <= hiThreshold && elcrDermal <= elcrThreshold ? 'acceptable' : 'action_required',
    },
    {
      pathway: `Indoor Vapor Intrusion (J&E α=${vaporAttenuationAlpha.toExponential(1)})`,
      intakeMgKgDay: intakeVaporNc,
      hq: hqVapor,
      elcr: elcrVapor,
      status: hqVapor <= hiThreshold && elcrVapor <= elcrThreshold ? 'acceptable' : 'action_required',
    },
  ];

  const hazardIndex = hqOral + hqDermal + hqVapor;
  const totalElcr = elcrOral + elcrDermal + elcrVapor;
  const dominant = [...pathways].sort((a, b) => b.hq + b.elcr * 1e5 - (a.hq + a.elcr * 1e5))[0];

  return {
    gwConcMgL,
    vaporAttenuationAlpha,
    indoorAirUgM3,
    hazardIndex,
    totalElcr,
    hiThreshold,
    elcrThreshold,
    overallCompliant: hazardIndex <= hiThreshold && totalElcr <= elcrThreshold,
    dominantPathway: dominant.pathway,
    pathways,
  };
}

// ============================================================================
// Remediation Technology Trade-Off Matrix (MCDA)
// ============================================================================

export interface McdaWeights {
  costNpv: number; // 0..100
  carbonFootprint: number; // 0..100
  timeToClosure: number; // 0..100
  regulatoryCertainty: number; // 0..100
}

export interface RemedyTechnologyScore {
  id: string;
  name: string;
  shortName: string;
  npvCost: number;
  co2eTonnes: number;
  yearsToClosure: number;
  regulatoryCertaintyPct: number;
  normalizedScores: {
    cost: number;
    carbon: number;
    speed: number;
    certainty: number;
  };
  weightedScore: number;
  suitabilityNote: string;
}

export function computeRemediationMcda(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  baseDirectCost: number,
  weights: McdaWeights
): RemedyTechnologyScore[] {
  const isPfas = site.analyte.toLowerCase().includes('pfa') || site.analyte.toLowerCase().includes('pfo');
  const isSolvent = site.analyte.toLowerCase().includes('tce') || site.analyte.toLowerCase().includes('btex');
  const scale = Math.max(120_000, baseDirectCost);
  const strMult = 1 / Math.max(0.4, jurisdiction.gwThresholdMultiplier);

  const rawOptions = [
    {
      id: 'prb',
      name: 'Permeable Reactive Barrier (GAC / ZVI)',
      shortName: 'PRB',
      npvCost: scale * 1.12,
      co2eTonnes: 145,
      yearsToClosure: isPfas ? 16 : 11,
      regulatoryCertaintyPct: Math.min(95, 84 + strMult * 3),
      suitabilityNote: isPfas
        ? 'Colloidal activated carbon barrier intercepts plume with minimal ongoing energy use.'
        : 'Zero-valent iron / reactive media passively degrades chlorinated/dissolved plumes.',
    },
    {
      id: 'excav_reuse',
      name: 'Targeted Source Excavation + DRO-CVaR Reuse',
      shortName: 'Excav + Reuse',
      npvCost: scale * 1.0,
      co2eTonnes: 210,
      yearsToClosure: 4.5,
      regulatoryCertaintyPct: 92,
      suitabilityNote: 'Fastest statutory sign-off; DRO-CVaR diverts clean sub-lots away from landfill.',
    },
    {
      id: 'pt',
      name: 'Pump & Treat (GAC / Ion Exchange)',
      shortName: 'Pump & Treat',
      npvCost: scale * 1.68,
      co2eTonnes: 495,
      yearsToClosure: isPfas ? 24 : 18,
      regulatoryCertaintyPct: 86,
      suitabilityNote: 'Reliable hydraulic containment but high 30-year grid power O&M and tail rebound risk.',
    },
    {
      id: 'isco',
      name: 'In-Situ Chemical Oxidation / Bio-Augmentation',
      shortName: 'ISCO / Bio',
      npvCost: scale * 1.28,
      co2eTonnes: 260,
      yearsToClosure: isPfas ? 28 : 8.5,
      regulatoryCertaintyPct: isPfas ? 48 : isSolvent ? 84 : 72,
      suitabilityNote: isPfas
        ? 'Conventional oxidants cannot cleave C–F bonds reliably; limited standalone PFAS viability.'
        : 'Strong mass destruction for BTEX/TCE/PAH source zones when permeability permits injection.',
    },
    {
      id: 'mna',
      name: 'Monitored Natural Attenuation (MNA + Controls)',
      shortName: 'MNA',
      npvCost: scale * 0.58,
      co2eTonnes: 62,
      yearsToClosure: isPfas ? 45 : 26,
      regulatoryCertaintyPct: isPfas ? 38 : 66,
      suitabilityNote: isPfas
        ? 'Very slow natural attenuation; rarely accepted alone near drinking-water receptors.'
        : 'Lowest CapEx and carbon footprint where plume stability is proven over 8+ rounds.',
    },
  ];

  const minCost = Math.min(...rawOptions.map((o) => o.npvCost));
  const maxCost = Math.max(...rawOptions.map((o) => o.npvCost));
  const minCo2 = Math.min(...rawOptions.map((o) => o.co2eTonnes));
  const maxCo2 = Math.max(...rawOptions.map((o) => o.co2eTonnes));
  const minYr = Math.min(...rawOptions.map((o) => o.yearsToClosure));
  const maxYr = Math.max(...rawOptions.map((o) => o.yearsToClosure));

  const wSum = Math.max(
    1,
    weights.costNpv + weights.carbonFootprint + weights.timeToClosure + weights.regulatoryCertainty
  );
  const wC = weights.costNpv / wSum;
  const wE = weights.carbonFootprint / wSum;
  const wS = weights.timeToClosure / wSum;
  const wR = weights.regulatoryCertainty / wSum;

  return rawOptions
    .map((o) => {
      const costScore = 100 * (1 - (o.npvCost - minCost) / Math.max(1, maxCost - minCost));
      const carbonScore = 100 * (1 - (o.co2eTonnes - minCo2) / Math.max(1, maxCo2 - minCo2));
      const speedScore = 100 * (1 - (o.yearsToClosure - minYr) / Math.max(1, maxYr - minYr));
      const certScore = o.regulatoryCertaintyPct;
      const weightedScore = wC * costScore + wE * carbonScore + wS * speedScore + wR * certScore;
      return {
        ...o,
        normalizedScores: {
          cost: costScore,
          carbon: carbonScore,
          speed: speedScore,
          certainty: certScore,
        },
        weightedScore,
      };
    })
    .sort((a, b) => b.weightedScore - a.weightedScore);
}

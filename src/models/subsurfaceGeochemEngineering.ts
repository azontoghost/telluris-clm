/**
 * Telluris CLM — Deterministic Subsurface & Geochemical Engineering Solvers
 * 1. Vapor Intrusion (Johnson–Ettinger 1991 + US EPA VISL & SSD Mitigation Sizing)
 * 2. ISCO / ISCR Chemical Amendment & Stoichiometric Dosing (Persulfate, Permanganate, Fenton's, ZVI, EVO)
 * 3. Aquifer Slug (Bouwer–Rice / Hvorslev) & Pumping Test (Cooper–Jacob / Theis) K/T/S Analyzer
 * 4. Multi-Layer Landfill Cap Percolation (Giroud–Bonaparte / Darcy) & ZVI PRB Passivation Longevity
 *
 * 100% deterministic, zero external runtime dependencies.
 */

import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

/* ============================================================================
 * 1. VAPOR INTRUSION (JOHNSON–ETTINGER 1991) & SSD MITIGATION DESIGNER
 * ========================================================================== */

export type VaporChemicalId = 'tce' | 'pce' | 'benzene' | 'vc' | 'naphthalene';

export interface VaporChemicalSpec {
  id: VaporChemicalId;
  name: string;
  formula: string;
  mwGmol: number;
  henryDimless: number; // H' at ~15-20 C
  daCm2S: number; // free-air diffusivity cm^2/s
  dwCm2S: number; // water diffusivity cm^2/s
  iurPerUgM3: number; // inhalation unit risk (ug/m^3)^-1
  rfcUgM3: number; // chronic inhalation reference conc (ug/m^3)
}

export const VAPOR_CHEMICALS: Record<VaporChemicalId, VaporChemicalSpec> = {
  tce: {
    id: 'tce',
    name: 'Trichloroethene (TCE)',
    formula: 'C2HCl3',
    mwGmol: 131.4,
    henryDimless: 0.403,
    daCm2S: 0.0687,
    dwCm2S: 9.1e-6,
    iurPerUgM3: 4.1e-6,
    rfcUgM3: 2.0,
  },
  pce: {
    id: 'pce',
    name: 'Tetrachloroethene (PCE)',
    formula: 'C2Cl4',
    mwGmol: 165.8,
    henryDimless: 0.724,
    daCm2S: 0.0505,
    dwCm2S: 8.2e-6,
    iurPerUgM3: 2.6e-7,
    rfcUgM3: 40.0,
  },
  benzene: {
    id: 'benzene',
    name: 'Benzene',
    formula: 'C6H6',
    mwGmol: 78.11,
    henryDimless: 0.227,
    daCm2S: 0.0895,
    dwCm2S: 1.02e-5,
    iurPerUgM3: 7.8e-6,
    rfcUgM3: 30.0,
  },
  vc: {
    id: 'vc',
    name: 'Vinyl Chloride (VC)',
    formula: 'C2H3Cl',
    mwGmol: 62.5,
    henryDimless: 1.14,
    daCm2S: 0.106,
    dwCm2S: 1.23e-5,
    iurPerUgM3: 4.4e-6,
    rfcUgM3: 100.0,
  },
  naphthalene: {
    id: 'naphthalene',
    name: 'Naphthalene',
    formula: 'C10H8',
    mwGmol: 128.17,
    henryDimless: 0.018,
    daCm2S: 0.0605,
    dwCm2S: 8.4e-6,
    iurPerUgM3: 3.4e-5,
    rfcUgM3: 3.0,
  },
};

export interface VaporIntrusionParams {
  chemicalId: VaporChemicalId;
  gwConcUgL: number;
  depthToGwM: number; // L_T
  vadosePorosity: number; // n
  waterFilledPorosity: number; // theta_w
  slabThicknessCm: number; // L_crack
  crackRatio: number; // eta = A_crack / A_B (typically 0.0002 - 0.002)
  buildingAreaM2: number; // A_B
  mixingHeightM: number; // H_B
  airExchangeHr: number; // ER (1/hr)
  deltaPPa: number; // indoor depressurization (Pa)
  soilPermCm2: number; // k_v (cm^2), e.g., 1e-8 sand, 1e-10 silt
  receptorScenario: 'residential' | 'commercial';
  ssdActive: boolean;
}

export interface VaporDepthPoint {
  depthM: number;
  soilGasUgM3: number;
  attenuationFactor: number;
}

export interface VaporIntrusionResult {
  chemical: VaporChemicalSpec;
  sourceVaporUgM3: number;
  subSlabVaporUgM3: number;
  indoorAirUgM3: number;
  mitigatedIndoorAirUgM3: number;
  dEffCm2S: number;
  qSoilLMin: number;
  qBuildingM3Hr: number;
  pecletCrack: number;
  alphaGw: number;
  alphaSubSlab: number;
  cancerRisk: number;
  nonCancerHq: number;
  vislIndoorLimitUgM3: number;
  exceedsVisl: boolean;
  ssdSuctionPoints: number;
  ssdBlowerFlowCfm: number;
  ssdBlowerPowerKw: number;
  ssdCapexEst: number;
  depthProfile: VaporDepthPoint[];
}

export function getDefaultVaporParams(site: BenchmarkSite): VaporIntrusionParams {
  const isChlorinated = /tce|pce|chlor|solvent|dnapl/i.test(`${site.analyte} ${site.name}`);
  const isHydrocarbon = /btex|benzene|hydrocarbon|tph|pah|gas|refinery/i.test(`${site.analyte} ${site.name}`);
  return {
    chemicalId: isChlorinated ? 'tce' : isHydrocarbon ? 'benzene' : 'tce',
    gwConcUgL: Number(Math.max(5, Math.min(2500, site.baseGwCriterion * 18)).toFixed(1)),
    depthToGwM: 4.5,
    vadosePorosity: 0.38,
    waterFilledPorosity: 0.12,
    slabThicknessCm: 15,
    crackRatio: 0.0005,
    buildingAreaM2: 140,
    mixingHeightM: 2.5,
    airExchangeHr: 0.45,
    deltaPPa: 4.0,
    soilPermCm2: 1.0e-8,
    receptorScenario: 'residential',
    ssdActive: false,
  };
}

export function computeVaporIntrusion(
  p: VaporIntrusionParams,
  jurisdiction: RegulatoryRuleGraph
): VaporIntrusionResult {
  const chem = VAPOR_CHEMICALS[p.chemicalId];
  const n = Math.max(0.15, Math.min(0.6, p.vadosePorosity));
  const thetaW = Math.max(0.02, Math.min(n - 0.04, p.waterFilledPorosity));
  const thetaA = Math.max(0.04, n - thetaW);

  // Millington–Quirk effective diffusivity (cm^2/s)
  const dEffCm2S =
    chem.daCm2S * (Math.pow(thetaA, 10 / 3) / Math.pow(n, 2)) +
    (chem.dwCm2S / Math.max(1e-5, chem.henryDimless)) *
      (Math.pow(thetaW, 10 / 3) / Math.pow(n, 2));

  // Source vapor concentration from groundwater via Henry's Law (1 ug/L = 1000 ug/m^3)
  const sourceVaporUgM3 = p.gwConcUgL * 1000 * chem.henryDimless;

  // Building ventilation rate Q_building (cm^3/s)
  const qBuildingM3Hr = Math.max(10, p.buildingAreaM2 * p.mixingHeightM * p.airExchangeHr);
  const qBuildingCm3S = (qBuildingM3Hr * 1e6) / 3600;

  // Nazaroff perimeter crack advection Q_soil (cm^3/s)
  const muAirGcmS = 1.8e-4; // air dynamic viscosity in g/(cm·s)
  const deltaPDyneCm2 = Math.max(0.1, p.deltaPPa) * 10; // 1 Pa = 10 dyne/cm^2
  const perimeterCm = 4 * Math.sqrt(Math.max(16, p.buildingAreaM2)) * 100;
  const crackDepthCm = Math.max(5, p.slabThicknessCm);
  const crackWidthCm = Math.max(0.05, (p.crackRatio * p.buildingAreaM2 * 1e4) / perimeterCm);
  const denomLog = Math.max(1.2, Math.log((2 * crackDepthCm) / crackWidthCm));
  const qSoilCm3S = (2 * Math.PI * deltaPDyneCm2 * p.soilPermCm2 * perimeterCm) / (muAirGcmS * denomLog);
  const qSoilLMin = (qSoilCm3S * 60) / 1000;

  const aBuildingCm2 = p.buildingAreaM2 * 1e4;
  const aCrackCm2 = Math.max(1, p.crackRatio * aBuildingCm2);
  const lTotalCm = Math.max(50, p.depthToGwM * 100);

  // Crack Peclet number Pe = (Q_soil * L_crack) / (D_crack * A_crack)
  const dCrackCm2S = dEffCm2S;
  const pecletCrack = Math.min(40, (qSoilCm3S * crackDepthCm) / Math.max(1e-6, dCrackCm2S * aCrackCm2));

  // Johnson–Ettinger dimensionless attenuation factor alpha_GW
  const diffTerm = (dEffCm2S * aBuildingCm2) / (qBuildingCm3S * lTotalCm);
  const advTerm = qSoilCm3S / qBuildingCm3S;
  const expPe = Math.exp(Math.min(35, pecletCrack));
  const slabResistance =
    pecletCrack > 0.01
      ? (diffTerm / Math.max(1e-9, advTerm)) * (expPe - 1)
      : (diffTerm * crackDepthCm * aBuildingCm2) / (lTotalCm * aCrackCm2);

  const alphaGwRaw = (diffTerm * expPe) / (expPe + diffTerm + slabResistance);
  const alphaGw = Math.max(1e-7, Math.min(0.15, alphaGwRaw));

  // Sub-slab attenuation factor alpha_SS (typically 0.005 - 0.08)
  const alphaSubSlab = Math.max(1e-4, Math.min(0.12, (advTerm * expPe) / (expPe - 1 + advTerm * expPe + 0.01)));
  const indoorAirUgM3 = sourceVaporUgM3 * alphaGw;
  const subSlabVaporUgM3 = Math.min(sourceVaporUgM3, indoorAirUgM3 / Math.max(1e-4, alphaSubSlab));

  // SSD mitigation reduces indoor air by ~98.5% (factor 0.015)
  const mitigatedIndoorAirUgM3 = p.ssdActive ? indoorAirUgM3 * 0.015 : indoorAirUgM3;

  // Exposure adjustments (US EPA VISL Residential vs Commercial)
  const exposureFrac = p.receptorScenario === 'residential' ? 0.96 : 0.228; // 350/365*24/24 vs 250/365*8/24
  const lifetimeAdj = p.receptorScenario === 'residential' ? 26 / 70 : 25 / 70;
  const cancerRisk = mitigatedIndoorAirUgM3 * exposureFrac * lifetimeAdj * chem.iurPerUgM3;
  const nonCancerHq = (mitigatedIndoorAirUgM3 * exposureFrac) / chem.rfcUgM3;

  // VISL screening level scaled mildly by jurisdiction rigor
  const targetRisk = 1e-5;
  const cancerLimit = targetRisk / Math.max(1e-12, exposureFrac * lifetimeAdj * chem.iurPerUgM3);
  const nonCancerLimit = chem.rfcUgM3 / exposureFrac;
  const vislIndoorLimitUgM3 =
    Math.min(cancerLimit, nonCancerLimit) * Math.max(0.7, Math.min(1.25, jurisdiction.gwThresholdMultiplier));

  // SSD System Sizing (1 suction pit per ~120 m^2 slab, 45 cfm/pit)
  const ssdSuctionPoints = Math.max(1, Math.ceil(p.buildingAreaM2 / 120));
  const ssdBlowerFlowCfm = ssdSuctionPoints * 48;
  const ssdBlowerPowerKw = Number((ssdSuctionPoints * 0.14).toFixed(2));
  const ssdCapexEst = Math.round((6500 + ssdSuctionPoints * 4200) * (jurisdiction.currency === 'AUD' ? 1.15 : 1.0));

  // Soil gas concentration profile from ground surface (0 m) to water table (depthToGwM)
  const depthProfile: VaporDepthPoint[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    const z = Number((frac * p.depthToGwM).toFixed(2));
    // Sub-slab at z=0.15m transitions linearly-diffusively to sourceVapor at water table
    const conc =
      i === 0
        ? mitigatedIndoorAirUgM3
        : subSlabVaporUgM3 + (sourceVaporUgM3 - subSlabVaporUgM3) * Math.pow(frac, 0.92);
    depthProfile.push({
      depthM: z,
      soilGasUgM3: Number(conc.toFixed(3)),
      attenuationFactor: Number((conc / Math.max(1e-6, sourceVaporUgM3)).toFixed(5)),
    });
  }

  return {
    chemical: chem,
    sourceVaporUgM3: Number(sourceVaporUgM3.toFixed(2)),
    subSlabVaporUgM3: Number(subSlabVaporUgM3.toFixed(2)),
    indoorAirUgM3: Number(indoorAirUgM3.toFixed(4)),
    mitigatedIndoorAirUgM3: Number(mitigatedIndoorAirUgM3.toFixed(4)),
    dEffCm2S: Number(dEffCm2S.toExponential(3)),
    qSoilLMin: Number(qSoilLMin.toFixed(2)),
    qBuildingM3Hr: Number(qBuildingM3Hr.toFixed(1)),
    pecletCrack: Number(pecletCrack.toFixed(2)),
    alphaGw: Number(alphaGw.toExponential(3)),
    alphaSubSlab: Number(alphaSubSlab.toFixed(4)),
    cancerRisk,
    nonCancerHq: Number(nonCancerHq.toFixed(3)),
    vislIndoorLimitUgM3: Number(vislIndoorLimitUgM3.toFixed(3)),
    exceedsVisl: mitigatedIndoorAirUgM3 > vislIndoorLimitUgM3,
    ssdSuctionPoints,
    ssdBlowerFlowCfm,
    ssdBlowerPowerKw,
    ssdCapexEst,
    depthProfile,
  };
}

/* ============================================================================
 * 2. ISCO / ISCR CHEMICAL AMENDMENT & STOICHIOMETRIC DOSING CALCULATOR
 * ========================================================================== */

export type AmendmentId = 'persulfate' | 'permanganate' | 'fentons' | 'zvi' | 'evo';

export interface AmendmentSpec {
  id: AmendmentId;
  name: string;
  mechanism: 'ISCO' | 'ISCR';
  formulaLatex: string;
  stoichMassRatio: number; // kg reagent per kg contaminant (e.g. TCE/BTEX equivalent)
  nodMultiplier: number; // sensitivity to Natural Oxidant Demand (0 for ISCR)
  unitCostPerKg: number; // USD/AUD base equivalent per kg active reagent
  typicalSolnConcPct: number; // % wt/wt injection solution
  persistenceMonths: number;
  roiDefaultM: number;
}

export const AMENDMENT_SPECS: Record<AmendmentId, AmendmentSpec> = {
  persulfate: {
    id: 'persulfate',
    name: 'Activated Sodium Persulfate',
    mechanism: 'ISCO',
    formulaLatex: '\\mathrm{Na_2S_2O_8} \\xrightarrow{\\mathrm{OH}^-} 2\\,\\mathrm{SO_4^{\\bullet -}}',
    stoichMassRatio: 10.9,
    nodMultiplier: 1.0,
    unitCostPerKg: 3.4,
    typicalSolnConcPct: 12,
    persistenceMonths: 4,
    roiDefaultM: 4.5,
  },
  permanganate: {
    id: 'permanganate',
    name: 'Sodium Permanganate (40%)',
    mechanism: 'ISCO',
    formulaLatex: '\\mathrm{2\\,MnO_4^- + C_2HCl_3 \\to 2\\,CO_2 + 2\\,MnO_2(s) + 3\\,Cl^-}',
    stoichMassRatio: 3.2,
    nodMultiplier: 1.35,
    unitCostPerKg: 6.2,
    typicalSolnConcPct: 4,
    persistenceMonths: 8,
    roiDefaultM: 4.0,
  },
  fentons: {
    id: 'fentons',
    name: 'Catalyzed Hydrogen Peroxide (CHP)',
    mechanism: 'ISCO',
    formulaLatex: '\\mathrm{H_2O_2 + Fe^{2+} \\to OH^{\\bullet} + OH^- + Fe^{3+}}',
    stoichMassRatio: 5.5,
    nodMultiplier: 1.6,
    unitCostPerKg: 2.1,
    typicalSolnConcPct: 8,
    persistenceMonths: 0.5,
    roiDefaultM: 3.2,
  },
  zvi: {
    id: 'zvi',
    name: 'Micro-Scale Zero-Valent Iron (mZVI)',
    mechanism: 'ISCR',
    formulaLatex: '\\mathrm{Fe^0 + RCl + H^+ \\to Fe^{2+} + RH + Cl^-}',
    stoichMassRatio: 8.5,
    nodMultiplier: 0.15,
    unitCostPerKg: 5.8,
    typicalSolnConcPct: 15,
    persistenceMonths: 36,
    roiDefaultM: 3.5,
  },
  evo: {
    id: 'evo',
    name: 'Emulsified Vegetable Oil (EVO)',
    mechanism: 'ISCR',
    formulaLatex: '\\mathrm{C_{57}H_{104}O_6 + H_2O \\to H_2 + VFA} \\;\\text{(Reductive Dechlorination)}',
    stoichMassRatio: 4.2,
    nodMultiplier: 0.25,
    unitCostPerKg: 4.4,
    typicalSolnConcPct: 6,
    persistenceMonths: 28,
    roiDefaultM: 5.0,
  },
};

export interface IscoDosingParams {
  amendmentId: AmendmentId;
  targetAreaM2: number;
  treatmentThicknessM: number;
  effectivePorosity: number;
  bulkDensityKgM3: number;
  meanContaminantMgKg: number; // total sorbed + dissolved equivalent mass conc
  soilNodGKg: number; // Natural Oxidant Demand (g/kg dry soil)
  safetyFactor: number; // typically 1.5 - 3.0
  injectionPoreVolumes: number; // e.g., 0.35 - 1.0 PV
  injectionRoiM: number;
}

export interface IscoComparisonRow {
  id: AmendmentId;
  name: string;
  mechanism: 'ISCO' | 'ISCR';
  totalReagentTonnes: number;
  nodSharePct: number;
  injectionPoints: number;
  totalCost: number;
  persistenceMonths: number;
}

export interface IscoDosingResult {
  spec: AmendmentSpec;
  treatmentVolumeM3: number;
  poreVolumeM3: number;
  soilMassTonnes: number;
  contaminantMassKg: number;
  codReagentKg: number;
  nodReagentKg: number;
  totalReagentKg: number;
  totalReagentTonnes: number;
  solutionVolumeM3: number;
  injectionPoints: number;
  wellSpacingM: number;
  reagentCost: number;
  drillingAndInjectionCost: number;
  totalProgramCost: number;
  nodSharePct: number;
  comparison: IscoComparisonRow[];
}

export function getDefaultIscoParams(site: BenchmarkSite): IscoDosingParams {
  const isChlorinated = /tce|pce|chlor|solvent/i.test(`${site.analyte} ${site.name}`);
  return {
    amendmentId: isChlorinated ? 'persulfate' : 'permanganate',
    targetAreaM2: 1200,
    treatmentThicknessM: 4.5,
    effectivePorosity: 0.28,
    bulkDensityKgM3: 1650,
    meanContaminantMgKg: 14.5,
    soilNodGKg: 4.2,
    safetyFactor: 2.0,
    injectionPoreVolumes: 0.5,
    injectionRoiM: 4.2,
  };
}

export function computeIscoDosing(
  p: IscoDosingParams,
  jurisdiction: RegulatoryRuleGraph
): IscoDosingResult {
  const fx = jurisdiction.currency === 'AUD' ? 1.15 : jurisdiction.currency === 'GBP' ? 0.85 : 1.0;
  const treatmentVolumeM3 = Math.max(50, p.targetAreaM2 * p.treatmentThicknessM);
  const poreVolumeM3 = treatmentVolumeM3 * p.effectivePorosity;
  const soilMassKg = treatmentVolumeM3 * p.bulkDensityKgM3;
  const soilMassTonnes = soilMassKg / 1000;
  const contaminantMassKg = (soilMassKg * p.meanContaminantMgKg) / 1e6;

  const evalAmendment = (id: AmendmentId) => {
    const spec = AMENDMENT_SPECS[id];
    const codKg = contaminantMassKg * spec.stoichMassRatio;
    // NOD in g/kg * soilMassKg / 1000 = kg; for ISCR, electron acceptor demand is scaled down
    const nodKg = ((soilMassKg * p.soilNodGKg) / 1000) * spec.nodMultiplier;
    const totalKg = (codKg + nodKg) * p.safetyFactor;
    const roi = id === p.amendmentId ? p.injectionRoiM : spec.roiDefaultM;
    // Hexagonal overlap factor ~ 1.732 * ROI^2 per point (tight 1.5*ROI spacing)
    const areaPerPoint = Math.max(4, 1.85 * roi * roi);
    const points = Math.max(4, Math.ceil(p.targetAreaM2 / areaPerPoint));
    const reagentCost = totalKg * spec.unitCostPerKg * fx;
    const drillInjCost = (points * 1650 + 24000) * fx;
    return {
      spec,
      codKg,
      nodKg,
      totalKg,
      points,
      reagentCost,
      drillInjCost,
      totalCost: reagentCost + drillInjCost,
      nodSharePct: totalKg > 0 ? ((nodKg * p.safetyFactor) / totalKg) * 100 : 0,
    };
  };

  const active = evalAmendment(p.amendmentId);
  const solutionVolumeM3 = Math.max(
    poreVolumeM3 * p.injectionPoreVolumes,
    active.totalKg / (1000 * (active.spec.typicalSolnConcPct / 100))
  );
  const wellSpacingM = Number((p.injectionRoiM * 1.55).toFixed(2));

  const comparison: IscoComparisonRow[] = (Object.keys(AMENDMENT_SPECS) as AmendmentId[]).map(
    (id) => {
      const r = evalAmendment(id);
      return {
        id,
        name: r.spec.name,
        mechanism: r.spec.mechanism,
        totalReagentTonnes: Number((r.totalKg / 1000).toFixed(2)),
        nodSharePct: Number(r.nodSharePct.toFixed(1)),
        injectionPoints: r.points,
        totalCost: Math.round(r.totalCost),
        persistenceMonths: r.spec.persistenceMonths,
      };
    }
  );

  return {
    spec: active.spec,
    treatmentVolumeM3: Number(treatmentVolumeM3.toFixed(0)),
    poreVolumeM3: Number(poreVolumeM3.toFixed(1)),
    soilMassTonnes: Number(soilMassTonnes.toFixed(0)),
    contaminantMassKg: Number(contaminantMassKg.toFixed(1)),
    codReagentKg: Number((active.codKg * p.safetyFactor).toFixed(0)),
    nodReagentKg: Number((active.nodKg * p.safetyFactor).toFixed(0)),
    totalReagentKg: Number(active.totalKg.toFixed(0)),
    totalReagentTonnes: Number((active.totalKg / 1000).toFixed(2)),
    solutionVolumeM3: Number(solutionVolumeM3.toFixed(1)),
    injectionPoints: active.points,
    wellSpacingM,
    reagentCost: Math.round(active.reagentCost),
    drillingAndInjectionCost: Math.round(active.drillInjCost),
    totalProgramCost: Math.round(active.totalCost),
    nodSharePct: Number(active.nodSharePct.toFixed(1)),
    comparison,
  };
}

/* ============================================================================
 * 3. AQUIFER SLUG (BOUWER–RICE) & PUMPING TEST (COOPER–JACOB) ANALYZER
 * ========================================================================== */

export type AquiferTestMode = 'pumping_cj' | 'slug_br';

export interface TimeDrawdownPair {
  timeMin: number;
  value: number; // drawdown s (m) for pumping test OR normalized head H_t/H_0 (0..1) for slug test
}

export interface AquiferTestParams {
  mode: AquiferTestMode;
  pumpingRateM3Day: number; // Q for Cooper-Jacob
  obsDistanceM: number; // r for Cooper-Jacob
  aquiferThicknessM: number; // b
  casingRadiusM: number; // r_c for Bouwer-Rice
  wellboreRadiusM: number; // r_w
  screenLengthM: number; // L_e
  effectiveRadiusRatioLnReRw: number; // ln(R_e / r_w), typically 2.0 - 4.0
  dataPoints: TimeDrawdownPair[];
}

export interface AquiferTestResult {
  mode: AquiferTestMode;
  transmissivityM2Day: number;
  hydraulicConductivityMDay: number;
  hydraulicConductivityCmS: number;
  storativity: number;
  slope: number; // delta_s per log10 cycle OR decay rate lambda (1/min)
  t0Min: number; // zero-drawdown intercept (min) or T_37 lag time (min)
  rSquared: number;
  aquiferClass: string;
  fittedCurve: { xPlot: number; observed: number; fitted: number; timeMin: number }[];
}

export function getDefaultAquiferTestParams(
  site: BenchmarkSite,
  mode: AquiferTestMode = 'pumping_cj'
): AquiferTestParams {
  const targetK = Math.max(0.5, Math.min(40, site.groundTruth.seepageVelocityMYr * 0.12));
  const b = 12;
  if (mode === 'pumping_cj') {
    const T = targetK * b;
    const Q = 160;
    const r = 18;
    const S = 0.0018;
    const times = [2, 5, 10, 20, 45, 90, 180, 360, 720, 1440];
    const pairs: TimeDrawdownPair[] = times.map((tMin, i) => {
      const tDay = tMin / 1440;
      const u = (r * r * S) / (4 * T * tDay);
      const exactS = (Q / (4 * Math.PI * T)) * Math.max(0.05, -0.5772 - Math.log(Math.min(0.5, u)));
      const jitter = 1 + ((i % 3) - 1) * 0.025;
      return { timeMin: tMin, value: Number((exactS * jitter).toFixed(3)) };
    });
    return {
      mode: 'pumping_cj',
      pumpingRateM3Day: Q,
      obsDistanceM: r,
      aquiferThicknessM: b,
      casingRadiusM: 0.025,
      wellboreRadiusM: 0.075,
      screenLengthM: 3.0,
      effectiveRadiusRatioLnReRw: 2.8,
      dataPoints: pairs,
    };
  }

  // Bouwer-Rice slug test synthetic recovery curve
  const rc = 0.025;
  const le = 3.0;
  const lnReRw = 2.8;
  // K (m/d) -> decay rate per min: lambda = (2 * K * L_e) / (rc^2 * lnReRw * 1440)
  const lambdaPerMin = (2 * targetK * le) / (rc * rc * lnReRw * 1440);
  const t37 = 1 / Math.max(1e-4, lambdaPerMin);
  const times = [0.1, 0.25, 0.5, 0.85, 1.2, 1.7, 2.3, 3.0].map((m) =>
    Number((m * t37).toFixed(2))
  );
  const pairs: TimeDrawdownPair[] = times.map((tMin, i) => {
    const ratio = Math.exp(-lambdaPerMin * tMin) * (1 + ((i % 2 === 0 ? 1 : -1) * 0.02));
    return { timeMin: tMin, value: Number(Math.max(0.02, Math.min(0.99, ratio)).toFixed(3)) };
  });
  return {
    mode: 'slug_br',
    pumpingRateM3Day: 160,
    obsDistanceM: 18,
    aquiferThicknessM: b,
    casingRadiusM: rc,
    wellboreRadiusM: 0.075,
    screenLengthM: le,
    effectiveRadiusRatioLnReRw: lnReRw,
    dataPoints: pairs,
  };
}

export function computeAquiferTest(p: AquiferTestParams): AquiferTestResult {
  const valid = p.dataPoints
    .filter((d) => Number.isFinite(d.timeMin) && d.timeMin > 0 && Number.isFinite(d.value) && d.value > 0)
    .sort((a, b) => a.timeMin - b.timeMin);

  if (valid.length < 2) {
    return {
      mode: p.mode,
      transmissivityM2Day: 0,
      hydraulicConductivityMDay: 0,
      hydraulicConductivityCmS: 0,
      storativity: 0.001,
      slope: 0,
      t0Min: 0,
      rSquared: 0,
      aquiferClass: 'Insufficient data points',
      fittedCurve: [],
    };
  }

  // Ordinary Least Squares y = a + m*x
  const pts = valid.map((d) => ({
    timeMin: d.timeMin,
    x: p.mode === 'pumping_cj' ? Math.log10(d.timeMin) : d.timeMin,
    y: p.mode === 'pumping_cj' ? d.value : Math.log(Math.min(0.999, d.value)),
    obs: d.value,
  }));

  const n = pts.length;
  const meanX = pts.reduce((s, q) => s + q.x, 0) / n;
  const meanY = pts.reduce((s, q) => s + q.y, 0) / n;
  let num = 0;
  let den = 0;
  for (const q of pts) {
    num += (q.x - meanX) * (q.y - meanY);
    den += (q.x - meanX) * (q.x - meanX);
  }
  const slopeRaw = den > 1e-12 ? num / den : 0;
  const intercept = meanY - slopeRaw * meanX;

  let ssRes = 0;
  let ssTot = 0;
  for (const q of pts) {
    const yHat = intercept + slopeRaw * q.x;
    ssRes += (q.y - yHat) ** 2;
    ssTot += (q.y - meanY) ** 2;
  }
  const rSquared = ssTot > 1e-12 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 1;

  let T = 0;
  let K = 0;
  let S = 0.0015;
  let t0Min = 0;
  let displaySlope = 0;

  if (p.mode === 'pumping_cj') {
    // Cooper-Jacob: T = 2.303 * Q / (4 * pi * delta_s), where delta_s = slope per log10(t)
    const deltaS = Math.max(0.005, slopeRaw);
    T = (2.302585 * p.pumpingRateM3Day) / (4 * Math.PI * deltaS);
    K = T / Math.max(0.5, p.aquiferThicknessM);
    const log10T0 = -intercept / deltaS;
    t0Min = Math.max(0.001, Math.pow(10, log10T0));
    const t0Day = t0Min / 1440;
    S = Math.max(1e-6, Math.min(0.35, (2.25 * T * t0Day) / (p.obsDistanceM * p.obsDistanceM)));
    displaySlope = deltaS;
  } else {
    // Bouwer-Rice: K = [r_c^2 * ln(R_e / r_w) / (2 * L_e)] * (1/t) * ln(H_0 / H_t)
    // Since y = ln(H_t/H_0) = intercept - lambda * t, lambda = -slopeRaw (1/min)
    const lambdaPerMin = Math.max(1e-5, -slopeRaw);
    const kMMin = (p.casingRadiusM * p.casingRadiusM * p.effectiveRadiusRatioLnReRw * lambdaPerMin) / (2 * Math.max(0.2, p.screenLengthM));
    K = kMMin * 1440; // m/day
    T = K * Math.max(0.5, p.aquiferThicknessM);
    t0Min = 1 / lambdaPerMin; // T_37 lag time (min)
    S = 0.002; // slug test does not directly yield S
    displaySlope = lambdaPerMin;
  }

  const kCmS = (K * 100) / 86400;
  const aquiferClass =
    K >= 20
      ? 'Clean Sand & Gravel (High-K)'
      : K >= 2
      ? 'Fine-to-Medium Sand Aquifer'
      : K >= 0.1
      ? 'Silty Sand / Loam Aquitard'
      : 'Low-Permeability Clay / Silt';

  const fittedCurve = pts.map((q) => {
    const yHat = intercept + slopeRaw * q.x;
    return {
      xPlot: Number(q.x.toFixed(3)),
      observed: Number(q.obs.toFixed(3)),
      fitted: Number((p.mode === 'pumping_cj' ? yHat : Math.exp(yHat)).toFixed(3)),
      timeMin: q.timeMin,
    };
  });

  return {
    mode: p.mode,
    transmissivityM2Day: Number(T.toFixed(2)),
    hydraulicConductivityMDay: Number(K.toFixed(3)),
    hydraulicConductivityCmS: Number(kCmS.toExponential(2)),
    storativity: Number(S.toExponential(2)),
    slope: Number(displaySlope.toFixed(4)),
    t0Min: Number(t0Min.toFixed(2)),
    rSquared: Number(rSquared.toFixed(4)),
    aquiferClass,
    fittedCurve,
  };
}

/* ============================================================================
 * 4. MULTI-LAYER CAP PERCOLATION (GIROUD-BONAPARTE / DARCY) & PRB LONGEVITY
 * ========================================================================== */

export interface CapAndPrbParams {
  capAreaHa: number;
  annualRainfallMm: number;
  etRunoffFraction: number; // fraction removed by ET + runoff (0.5 - 0.9)
  clayThicknessM: number; // d_c
  clayKMs: number; // compacted clay K (m/s), e.g., 1e-9
  geomembraneActive: boolean;
  defectDensityPerHa: number; // standard QA/QC = 2.5 - 5 holes/ha
  drainageHeadM: number; // h_w on liner
  prbLengthM: number;
  prbDepthM: number;
  prbThicknessM: number;
  prbIronFraction: number; // e.g., 0.5 ZVI / 0.5 sand
  gwVelocityMDay: number;
  tdsMgL: number; // drives mineral carbonate/hydroxide passivation rate
}

export interface PrbLongevityPoint {
  year: number;
  porosityRemaining: number;
  kRatioPct: number;
  residenceTimeHr: number;
  removalEffPct: number;
}

export interface CapAndPrbResult {
  infiltrationToDrainMmYr: number;
  darcyClayPercolationMmYr: number;
  compositeCapPercolationMmYr: number;
  annualLeachateM3Yr: number;
  rcraCompliant: boolean; // <= 30 mm/yr typical composite threshold
  capCapexEst: number;
  prbVolumeM3: number;
  prbZviTonnes: number;
  prbCapexEst: number;
  initialResidenceHr: number;
  yr30KRatioPct: number;
  effectiveLifespanYr: number;
  longevityCurve: PrbLongevityPoint[];
}

export function getDefaultCapPrbParams(site: BenchmarkSite): CapAndPrbParams {
  return {
    capAreaHa: 1.8,
    annualRainfallMm: 860,
    etRunoffFraction: 0.72,
    clayThicknessM: 0.6,
    clayKMs: 1.0e-9,
    geomembraneActive: true,
    defectDensityPerHa: 4,
    drainageHeadM: 0.15,
    prbLengthM: 65,
    prbDepthM: 8.5,
    prbThicknessM: 1.2,
    prbIronFraction: 0.5,
    gwVelocityMDay: Number(Math.max(0.05, site.groundTruth.seepageVelocityMYr / 365).toFixed(3)),
    tdsMgL: 650,
  };
}

export function computeCapAndPrbDesign(
  p: CapAndPrbParams,
  jurisdiction: RegulatoryRuleGraph
): CapAndPrbResult {
  const fx = jurisdiction.currency === 'AUD' ? 1.15 : jurisdiction.currency === 'GBP' ? 0.85 : 1.0;
  const infiltrationToDrainMmYr = p.annualRainfallMm * (1 - p.etRunoffFraction);

  // Compacted clay Darcy percolation: q = K_c * (h_w + d_c) / d_c
  const grad = (p.drainageHeadM + p.clayThicknessM) / Math.max(0.15, p.clayThicknessM);
  const darcyClayMs = p.clayKMs * grad;
  const darcyClayMmYr = Math.min(infiltrationToDrainMmYr, darcyClayMs * 86400 * 365 * 1000);

  // Giroud-Bonaparte (1989) composite geomembrane defect flow:
  // Q_defect (m^3/s per hole) = 0.21 * a^0.1 * h_w^0.9 * K_s^0.74  (good contact, a = 1e-4 m^2 = 1 cm^2 hole)
  let compositeCapPercolationMmYr = darcyClayMmYr;
  if (p.geomembraneActive) {
    const holeAreaM2 = 1e-4;
    const qPerHoleM3S =
      0.21 * Math.pow(holeAreaM2, 0.1) * Math.pow(Math.max(0.02, p.drainageHeadM), 0.9) * Math.pow(p.clayKMs, 0.74);
    const totalDefectM3YrPerHa = qPerHoleM3S * 86400 * 365 * p.defectDensityPerHa;
    // Convert m^3/yr per ha (10,000 m^2) to mm/yr: (m^3 / 10000 m^2) * 1000 mm/m = / 10
    const geomembraneMmYr = totalDefectM3YrPerHa / 10;
    compositeCapPercolationMmYr = Math.min(darcyClayMmYr, geomembraneMmYr);
  }

  const annualLeachateM3Yr = (compositeCapPercolationMmYr / 1000) * (p.capAreaHa * 10000);
  const rcraCompliant = compositeCapPercolationMmYr <= 30;

  // Cap CapEx ($/m^2: ~$48 clay only, ~$74 composite HDPE + drainage + veg)
  const capUnitCostM2 = (p.geomembraneActive ? 74 : 48) * fx;
  const capCapexEst = Math.round(p.capAreaHa * 10000 * capUnitCostM2);

  // ZVI PRB Design & Passivation Longevity (Kozeny-Carman porosity loss driven by TDS & flux)
  const prbVolumeM3 = p.prbLengthM * p.prbDepthM * p.prbThicknessM;
  const zviDensityTM3 = 2.6; // granular iron bulk density t/m^3
  const prbZviTonnes = prbVolumeM3 * p.prbIronFraction * zviDensityTM3;
  const prbCapexEst = Math.round((prbZviTonnes * 1950 + prbVolumeM3 * 240 + 42000) * fx);

  const n0 = 0.44;
  // Passivation porosity decay rate per year scales with TDS and velocity
  const poreDecayYr = Math.min(0.032, 0.004 + (p.tdsMgL / 1000) * 0.011 * Math.sqrt(Math.max(0.05, p.gwVelocityMDay / 0.15)));
  const kReactHr = 0.095 * p.prbIronFraction; // pseudo-first-order dechlorination rate (1/hr)

  const longevityCurve: PrbLongevityPoint[] = [];
  let effectiveLifespanYr = 30;
  let lifespanCaptured = false;

  for (let yr = 0; yr <= 30; yr += 2) {
    const nT = Math.max(0.08, n0 * Math.exp(-poreDecayYr * yr));
    // Kozeny-Carman permeability ratio (nT/n0)^3 * ((1-n0)/(1-nT))^2
    const kRatio = Math.pow(nT / n0, 3) * Math.pow((1 - n0) / (1 - nT), 2);
    const kRatioPct = Math.max(2, Math.min(100, kRatio * 100));
    const vPoreMDay = Math.max(0.02, p.gwVelocityMDay) / Math.max(0.08, nT);
    const residenceTimeHr = (p.prbThicknessM / vPoreMDay) * 24;
    // Reactivity also decays slightly due to Fe-hydroxide passivation rind
    const activeK = kReactHr * Math.exp(-0.022 * yr);
    const removalEffPct = (1 - Math.exp(-activeK * residenceTimeHr)) * 100;

    if (!lifespanCaptured && (kRatioPct < 25 || removalEffPct < 75)) {
      effectiveLifespanYr = yr;
      lifespanCaptured = true;
    }

    longevityCurve.push({
      year: yr,
      porosityRemaining: Number(nT.toFixed(3)),
      kRatioPct: Number(kRatioPct.toFixed(1)),
      residenceTimeHr: Number(residenceTimeHr.toFixed(1)),
      removalEffPct: Number(removalEffPct.toFixed(1)),
    });
  }

  return {
    infiltrationToDrainMmYr: Number(infiltrationToDrainMmYr.toFixed(1)),
    darcyClayPercolationMmYr: Number(darcyClayMmYr.toFixed(2)),
    compositeCapPercolationMmYr: Number(compositeCapPercolationMmYr.toFixed(2)),
    annualLeachateM3Yr: Number(annualLeachateM3Yr.toFixed(1)),
    rcraCompliant,
    capCapexEst,
    prbVolumeM3: Number(prbVolumeM3.toFixed(0)),
    prbZviTonnes: Number(prbZviTonnes.toFixed(1)),
    prbCapexEst,
    initialResidenceHr: longevityCurve[0]?.residenceTimeHr ?? 0,
    yr30KRatioPct: longevityCurve[longevityCurve.length - 1]?.kRatioPct ?? 0,
    effectiveLifespanYr,
    longevityCurve,
  };
}

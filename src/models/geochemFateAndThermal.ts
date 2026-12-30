/**
 * Deterministic Hydrogeology, Geochemistry, Soil-to-GW Leaching & Thermal/Sparging Solvers
 * 100% deterministic, offline-capable analytical & stoichiometric engines:
 *   1. Domenico (1987) 3D Analytical Plume & Bateman Chlorinated Decay Chain (PCE -> TCE -> cis-DCE -> VC)
 *   2. Piper Trilinear, Stiff Polygons, Ionic Charge Balance (CBE%), LSI & Redox TEAP Facies
 *   3. US EPA SSL Soil-to-Groundwater 3-Phase Partitioning & Summers DAF Calculator
 *   4. Thermal Remediation (ERH / TCH) Energy Balance & Air Sparging / Biosparging Designer
 */

import type { BenchmarkSite } from '../data/benchmarks';

/* ============================================================================
 * 1. DOMENICO (1987) 3D ANALYTICAL PLUME & CHLORINATED DECAY CHAIN SOLVER
 * ========================================================================== */

export interface DomenicoParams {
  sourceConcUgL: number; // C0 at x = 0 (ug/L)
  sourceWidthY_m: number; // Y (m)
  sourceDepthZ_m: number; // Z (m)
  hydraulicConductivityMDay: number; // K (m/d)
  hydraulicGradient: number; // i (m/m)
  effectivePorosity: number; // n_e
  retardationR: number; // R
  alphaX_m: number; // longitudinal dispersivity (m)
  alphaY_m: number; // transverse horizontal dispersivity (m)
  alphaZ_m: number; // transverse vertical dispersivity (m)
  decayLambdaPerYr: number; // parent 1st-order decay (1/yr)
  daughter1DecayPerYr: number; // TCE decay (1/yr)
  daughter2DecayPerYr: number; // cis-DCE decay (1/yr)
  daughter3DecayPerYr: number; // VC decay (1/yr)
  simulationYears: number; // t (yr)
  maxDistanceM: number; // domain length (m)
  regulatoryLimitUgL: number; // target MCL / GIL
  showChlorinatedChain: boolean;
}

export interface DomenicoCenterlinePoint {
  x_m: number;
  parentConc: number; // PCE / primary COC
  tceConc: number;
  dceConc: number;
  vcConc: number;
  totalEthenes: number;
}

export interface DomenicoContourCell {
  ix: number;
  iy: number;
  x_m: number;
  y_m: number;
  concUgL: number;
}

export interface DomenicoResult {
  seepageVelocityMDay: number;
  retardedVelocityMYr: number;
  plumeLengthToLimitM: number;
  peakDaughterVcUgL: number;
  peakVcDistanceM: number;
  centerline: DomenicoCenterlinePoint[];
  contourGrid: DomenicoContourCell[];
  gridNx: number;
  gridNy: number;
  maxHalfWidthM: number;
}

/** Abramowitz & Stegun 7.1.26 rational approximation for erf(x), |err| < 1.5e-7 */
export function erfApprox(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

export function erfcApprox(x: number): number {
  return 1 - erfApprox(x);
}

export function getDefaultDomenicoParams(site: BenchmarkSite): DomenicoParams {
  const isChlorinated =
    site.analyte.toLowerCase().includes('tce') ||
    site.analyte.toLowerCase().includes('pce') ||
    site.analyte.toLowerCase().includes('solvent');
  return {
    sourceConcUgL: Math.max(50, Math.round(site.baseGwCriterion * 18)),
    sourceWidthY_m: 32,
    sourceDepthZ_m: 6,
    hydraulicConductivityMDay: 4.5,
    hydraulicGradient: 0.0085,
    effectivePorosity: 0.28,
    retardationR: isChlorinated ? 1.8 : 2.4,
    alphaX_m: 12,
    alphaY_m: 2.2,
    alphaZ_m: 0.35,
    decayLambdaPerYr: isChlorinated ? 0.32 : 0.14,
    daughter1DecayPerYr: 0.42,
    daughter2DecayPerYr: 0.28,
    daughter3DecayPerYr: 0.55,
    simulationYears: 12,
    maxDistanceM: 420,
    regulatoryLimitUgL: Math.max(1, site.baseGwCriterion),
    showChlorinatedChain: true,
  };
}

export function computeDomenicoPlume(params: DomenicoParams): DomenicoResult {
  const vSeepMDay =
    (params.hydraulicConductivityMDay * Math.max(0.0002, params.hydraulicGradient)) /
    Math.max(0.05, params.effectivePorosity);
  const vRetMYr = (vSeepMDay * 365.25) / Math.max(1, params.retardationR);
  const ax = Math.max(0.5, params.alphaX_m);
  const ay = Math.max(0.1, params.alphaY_m);
  const az = Math.max(0.02, params.alphaZ_m);
  const lambda = Math.max(0, params.decayLambdaPerYr);
  const t = Math.max(0.25, params.simulationYears);

  const evalDomenico = (x: number, y: number, decayRate: number): number => {
    if (x <= 0.1) {
      return Math.abs(y) <= params.sourceWidthY_m / 2 ? params.sourceConcUgL : 0;
    }
    const gamma = Math.sqrt(1 + (4 * decayRate * ax) / Math.max(0.05, vRetMYr));
    const expTerm = Math.exp((x / (2 * ax)) * (1 - gamma));
    const erfcArg = (x - vRetMYr * t * gamma) / (2 * Math.sqrt(ax * vRetMYr * t));
    const xFactor = 0.5 * expTerm * erfcApprox(erfcArg);

    const denomY = 2 * Math.sqrt(ay * x);
    const yFactor =
      0.5 *
      (erfApprox((y + params.sourceWidthY_m / 2) / denomY) -
        erfApprox((y - params.sourceWidthY_m / 2) / denomY));

    const denomZ = 2 * Math.sqrt(az * x);
    const zFactor = erfApprox(params.sourceDepthZ_m / denomZ);

    return Math.max(0, params.sourceConcUgL * xFactor * yFactor * zFactor);
  };

  // Centerline + Bateman sequential first-order chlorinated decay chain (PCE -> TCE -> cis-DCE -> VC)
  const centerline: DomenicoCenterlinePoint[] = [];
  const nSteps = 42;
  let plumeLengthToLimitM = 0;
  let peakDaughterVcUgL = 0;
  let peakVcDistanceM = 0;

  // Stoichiometric molecular weight yields (MW_daughter / MW_parent)
  const yPceToTce = 131.39 / 165.83;
  const yTceToDce = 96.94 / 131.39;
  const yDceToVc = 62.5 / 96.94;

  const k1 = Math.max(0.001, params.decayLambdaPerYr);
  const k2 = Math.max(0.001, params.daughter1DecayPerYr === k1 ? k1 + 0.01 : params.daughter1DecayPerYr);
  const k3 = Math.max(0.001, params.daughter2DecayPerYr === k2 ? k2 + 0.01 : params.daughter2DecayPerYr);
  const k4 = Math.max(0.001, params.daughter3DecayPerYr === k3 ? k3 + 0.01 : params.daughter3DecayPerYr);

  for (let i = 0; i <= nSteps; i++) {
    const x = (i / nSteps) * params.maxDistanceM;
    const parent = evalDomenico(x, 0, lambda);
    // Conservative (non-decaying) dilution envelope at x used to scale Bateman reactive chain
    const dilEnvelope = evalDomenico(x, 0, 0);
    const tau = x / Math.max(0.2, vRetMYr); // travel time (yr)

    const f1 = Math.exp(-k1 * tau);
    const f2 = (k1 / (k2 - k1)) * (Math.exp(-k1 * tau) - Math.exp(-k2 * tau));
    const c1_3 = k1 * k2;
    const f3 =
      c1_3 *
      (Math.exp(-k1 * tau) / ((k2 - k1) * (k3 - k1)) +
        Math.exp(-k2 * tau) / ((k1 - k2) * (k3 - k2)) +
        Math.exp(-k3 * tau) / ((k1 - k3) * (k2 - k3)));
    const c1_4 = k1 * k2 * k3;
    const f4 =
      c1_4 *
      (Math.exp(-k1 * tau) / ((k2 - k1) * (k3 - k1) * (k4 - k1)) +
        Math.exp(-k2 * tau) / ((k1 - k2) * (k3 - k2) * (k4 - k2)) +
        Math.exp(-k3 * tau) / ((k1 - k3) * (k2 - k3) * (k4 - k3)) +
        Math.exp(-k4 * tau) / ((k1 - k4) * (k2 - k4) * (k3 - k4)));

    const tce = Math.max(0, dilEnvelope * Math.max(0, f2) * yPceToTce);
    const dce = Math.max(0, dilEnvelope * Math.max(0, f3) * yPceToTce * yTceToDce);
    const vc = Math.max(0, dilEnvelope * Math.max(0, f4) * yPceToTce * yTceToDce * yDceToVc);
    const pConc = Math.max(parent, dilEnvelope * f1 * 0.99);

    if (pConc >= params.regulatoryLimitUgL) {
      plumeLengthToLimitM = x;
    }
    if (vc > peakDaughterVcUgL) {
      peakDaughterVcUgL = vc;
      peakVcDistanceM = x;
    }

    centerline.push({
      x_m: Number(x.toFixed(1)),
      parentConc: Number(pConc.toFixed(2)),
      tceConc: Number(tce.toFixed(2)),
      dceConc: Number(dce.toFixed(2)),
      vcConc: Number(vc.toFixed(2)),
      totalEthenes: Number((pConc + tce + dce + vc).toFixed(2)),
    });
  }

  // 2D horizontal contour grid (x from 0..maxDistanceM, y from -maxHalfWidth..+maxHalfWidth)
  const gridNx = 36;
  const gridNy = 19;
  const maxHalfWidthM = Math.max(params.sourceWidthY_m * 1.9, 60);
  const contourGrid: DomenicoContourCell[] = [];
  for (let iy = 0; iy < gridNy; iy++) {
    const y = -maxHalfWidthM + (iy / (gridNy - 1)) * (2 * maxHalfWidthM);
    for (let ix = 0; ix < gridNx; ix++) {
      const x = (ix / (gridNx - 1)) * params.maxDistanceM;
      contourGrid.push({
        ix,
        iy,
        x_m: Number(x.toFixed(1)),
        y_m: Number(y.toFixed(1)),
        concUgL: Number(evalDomenico(x, y, lambda).toFixed(2)),
      });
    }
  }

  return {
    seepageVelocityMDay: Number(vSeepMDay.toFixed(3)),
    retardedVelocityMYr: Number(vRetMYr.toFixed(1)),
    plumeLengthToLimitM: Number(plumeLengthToLimitM.toFixed(0)),
    peakDaughterVcUgL: Number(peakDaughterVcUgL.toFixed(2)),
    peakVcDistanceM: Number(peakVcDistanceM.toFixed(0)),
    centerline,
    contourGrid,
    gridNx,
    gridNy,
    maxHalfWidthM,
  };
}

/* ============================================================================
 * 2. PIPER TRILINEAR, STIFF POLYGON & REDOX TEAP HYDROCHEMICAL FACIES LAB
 * ========================================================================== */

export interface WaterSampleIons {
  id: string;
  wellId: string;
  zone: 'Upgradient' | 'Source Core' | 'Mid-Plume' | 'Downgradient';
  // Major ions in mg/L
  caMgL: number;
  mgMgL: number;
  naMgL: number;
  kMgL: number;
  hco3MgL: number;
  so4MgL: number;
  clMgL: number;
  // Redox & field chemistry
  ph: number;
  tempC: number;
  tdsMgL: number;
  doMgL: number; // Dissolved Oxygen
  no3MgL: number; // Nitrate
  fe2MgL: number; // Dissolved Ferrous Iron
  mn2MgL: number; // Dissolved Manganese
  ch4MgL: number; // Methane
  orpMv: number; // Oxidation-Reduction Potential (mV)
}

export interface EvaluatedWaterSample extends WaterSampleIons {
  caMeq: number;
  mgMeq: number;
  naKMeq: number;
  hco3Meq: number;
  so4Meq: number;
  clMeq: number;
  sumCationsMeq: number;
  sumAnionsMeq: number;
  cbePct: number; // Charge Balance Error (%)
  cbeAcceptable: boolean;
  // Normalized % meq for Piper
  caPct: number;
  mgPct: number;
  naKPct: number;
  hco3Pct: number;
  so4Pct: number;
  clPct: number;
  waterType: string;
  lsi: number; // Langelier Saturation Index
  lsiInterpretation: 'Corrosive' | 'Balanced' | 'Scale-Forming';
  redoxZone:
    | 'Aerobic (O₂)'
    | 'Denitrifying (NO₃⁻)'
    | 'Mn/Fe-Reducing'
    | 'Sulfate-Reducing'
    | 'Methanogenic (CH₄)';
  mnaDechlorinationScore: number; // 0-100 reductive dechlorination favorability
}

export function getDefaultHydrochemSamples(site: BenchmarkSite): WaterSampleIons[] {
  const s = site.code;
  return [
    {
      id: 'hc-1',
      wellId: `${s}-MW01`,
      zone: 'Upgradient',
      caMgL: 78,
      mgMgL: 24,
      naMgL: 42,
      kMgL: 4.2,
      hco3MgL: 285,
      so4MgL: 68,
      clMgL: 52,
      ph: 7.3,
      tempC: 17,
      tdsMgL: 490,
      doMgL: 5.4,
      no3MgL: 8.2,
      fe2MgL: 0.08,
      mn2MgL: 0.02,
      ch4MgL: 0.01,
      orpMv: 185,
    },
    {
      id: 'hc-2',
      wellId: `${s}-MW03`,
      zone: 'Source Core',
      caMgL: 112,
      mgMgL: 34,
      naMgL: 96,
      kMgL: 7.8,
      hco3MgL: 440,
      so4MgL: 14,
      clMgL: 168,
      ph: 6.7,
      tempC: 18.5,
      tdsMgL: 820,
      doMgL: 0.25,
      no3MgL: 0.3,
      fe2MgL: 9.6,
      mn2MgL: 1.4,
      ch4MgL: 3.8,
      orpMv: -175,
    },
    {
      id: 'hc-3',
      wellId: `${s}-MW05`,
      zone: 'Mid-Plume',
      caMgL: 94,
      mgMgL: 29,
      naMgL: 78,
      kMgL: 6.1,
      hco3MgL: 365,
      so4MgL: 36,
      clMgL: 124,
      ph: 6.9,
      tempC: 17.8,
      tdsMgL: 680,
      doMgL: 0.4,
      no3MgL: 0.6,
      fe2MgL: 5.2,
      mn2MgL: 0.75,
      ch4MgL: 0.65,
      orpMv: -95,
    },
    {
      id: 'hc-4',
      wellId: `${s}-MW08`,
      zone: 'Downgradient',
      caMgL: 82,
      mgMgL: 26,
      naMgL: 58,
      kMgL: 4.9,
      hco3MgL: 295,
      so4MgL: 74,
      clMgL: 86,
      ph: 7.2,
      tempC: 17.2,
      tdsMgL: 560,
      doMgL: 1.9,
      no3MgL: 3.5,
      fe2MgL: 0.45,
      mn2MgL: 0.14,
      ch4MgL: 0.04,
      orpMv: 45,
    },
  ];
}

export function evaluateWaterSample(s: WaterSampleIons): EvaluatedWaterSample {
  // Equivalent weights: Ca2+ 20.04, Mg2+ 12.15, Na+ 22.99, K+ 39.10, HCO3- 61.02, SO42- 48.03, Cl- 35.45
  const caMeq = s.caMgL / 20.04;
  const mgMeq = s.mgMgL / 12.15;
  const naKMeq = s.naMgL / 22.99 + s.kMgL / 39.1;
  const hco3Meq = s.hco3MgL / 61.02;
  const so4Meq = s.so4MgL / 48.03;
  const clMeq = s.clMgL / 35.45;

  const sumCations = Math.max(0.001, caMeq + mgMeq + naKMeq);
  const sumAnions = Math.max(0.001, hco3Meq + so4Meq + clMeq);
  const cbePct = ((sumCations - sumAnions) / (sumCations + sumAnions)) * 100;

  const caPct = (caMeq / sumCations) * 100;
  const mgPct = (mgMeq / sumCations) * 100;
  const naKPct = (naKMeq / sumCations) * 100;
  const hco3Pct = (hco3Meq / sumAnions) * 100;
  const so4Pct = (so4Meq / sumAnions) * 100;
  const clPct = (clMeq / sumAnions) * 100;

  const domCat =
    caPct >= mgPct && caPct >= naKPct
      ? 'Ca'
      : mgPct >= caPct && mgPct >= naKPct
      ? 'Mg'
      : 'Na-K';
  const domAn =
    hco3Pct >= so4Pct && hco3Pct >= clPct
      ? 'HCO₃'
      : clPct >= so4Pct && clPct >= hco3Pct
      ? 'Cl'
      : 'SO₄';
  const waterType = `${domCat}–${domAn} Facies`;

  // Langelier Saturation Index (LSI = pH - pHs)
  const A = (Math.log10(Math.max(10, s.tdsMgL)) - 1) / 10;
  const B = -13.12 * Math.log10(s.tempC + 273.15) + 34.55;
  const caAsCaCO3 = Math.max(1, s.caMgL * 2.497);
  const alkAsCaCO3 = Math.max(1, s.hco3MgL * 0.82);
  const C = Math.log10(caAsCaCO3) - 0.4;
  const D = Math.log10(alkAsCaCO3);
  const pHs = 9.3 + A + B - (C + D);
  const lsi = s.ph - pHs;
  const lsiInterpretation: EvaluatedWaterSample['lsiInterpretation'] =
    lsi < -0.3 ? 'Corrosive' : lsi > 0.3 ? 'Scale-Forming' : 'Balanced';

  // US EPA / Wiedemeier (1998) TEAP Redox classification
  let redoxZone: EvaluatedWaterSample['redoxZone'] = 'Aerobic (O₂)';
  if (s.doMgL >= 1.0) {
    redoxZone = 'Aerobic (O₂)';
  } else if (s.no3MgL >= 1.0) {
    redoxZone = 'Denitrifying (NO₃⁻)';
  } else if (s.ch4MgL >= 1.0 && s.orpMv <= -120) {
    redoxZone = 'Methanogenic (CH₄)';
  } else if (s.so4MgL < 25 && s.orpMv <= -80) {
    redoxZone = 'Sulfate-Reducing';
  } else {
    redoxZone = 'Mn/Fe-Reducing';
  }

  // Reductive dechlorination favorability (0-100)
  let score = 15;
  if (s.doMgL < 0.5) score += 25;
  else if (s.doMgL < 1.0) score += 12;
  if (s.no3MgL < 1.0) score += 12;
  if (s.fe2MgL > 1.0) score += 15;
  if (s.so4MgL < 25) score += 13;
  if (s.ch4MgL > 0.5) score += 12;
  if (s.orpMv < -100) score += 8;

  return {
    ...s,
    caMeq: Number(caMeq.toFixed(2)),
    mgMeq: Number(mgMeq.toFixed(2)),
    naKMeq: Number(naKMeq.toFixed(2)),
    hco3Meq: Number(hco3Meq.toFixed(2)),
    so4Meq: Number(so4Meq.toFixed(2)),
    clMeq: Number(clMeq.toFixed(2)),
    sumCationsMeq: Number(sumCations.toFixed(2)),
    sumAnionsMeq: Number(sumAnions.toFixed(2)),
    cbePct: Number(cbePct.toFixed(2)),
    cbeAcceptable: Math.abs(cbePct) <= 5.0,
    caPct: Number(caPct.toFixed(1)),
    mgPct: Number(mgPct.toFixed(1)),
    naKPct: Number(naKPct.toFixed(1)),
    hco3Pct: Number(hco3Pct.toFixed(1)),
    so4Pct: Number(so4Pct.toFixed(1)),
    clPct: Number(clPct.toFixed(1)),
    waterType,
    lsi: Number(lsi.toFixed(2)),
    lsiInterpretation,
    redoxZone,
    mnaDechlorinationScore: Math.min(100, score),
  };
}

/* ============================================================================
 * 3. US EPA SSL SOIL-TO-GROUNDWATER LEACHING & SUMMERS DAF CALCULATOR
 * ========================================================================== */

export interface SslDafParams {
  chemicalName: string;
  kocLKg: number;
  henryDimless: number;
  targetGwCriterionMgL: number; // MCL / GIL in mg/L
  measuredSoilConcMgKg: number;
  foc: number; // organic carbon fraction (e.g., 0.002)
  bulkDensityKgL: number; // rho_b (e.g., 1.5)
  waterPorosityThetaW: number; // theta_w (e.g., 0.30)
  airPorosityThetaA: number; // theta_a (e.g., 0.13)
  aquiferK_mYr: number; // K (m/yr)
  hydraulicGradientI: number; // i (m/m)
  mixingZoneDepth_m: number; // d (m)
  infiltrationRate_mYr: number; // I (m/yr)
  sourceLength_m: number; // L parallel to GW flow (m)
}

export interface SslDafResult {
  kdLKg: number;
  dilutionFactorDaf: number;
  porewaterTargetMgL: number;
  siteSpecificSslMgKg: number;
  defaultDaf20SslMgKg: number;
  leachingHazardRatio: number; // measuredSoil / siteSpecificSsl
  exceedsSsl: boolean;
  sorbedPhasePct: number;
  aqueousPhasePct: number;
  vaporPhasePct: number;
  sensitivityCurve: { foc: number; sslMgKg: number }[];
}

export function getDefaultSslDafParams(site: BenchmarkSite): SslDafParams {
  const lower = site.analyte.toLowerCase();
  const isPfas = lower.includes('pfas') || lower.includes('pfos');
  const isBenz = lower.includes('btex') || lower.includes('benzene');
  return {
    chemicalName: isPfas ? 'PFOS' : isBenz ? 'Benzene' : 'Trichloroethene (TCE)',
    kocLKg: isPfas ? 540 : isBenz ? 145.8 : 60.7,
    henryDimless: isPfas ? 1e-6 : isBenz ? 0.227 : 0.403,
    targetGwCriterionMgL: Math.max(0.0001, site.baseGwCriterion / 1000),
    measuredSoilConcMgKg: isPfas ? 0.45 : isBenz ? 1.8 : 2.6,
    foc: 0.0025,
    bulkDensityKgL: 1.55,
    waterPorosityThetaW: 0.28,
    airPorosityThetaA: 0.14,
    aquiferK_mYr: 1460, // ~4 m/d
    hydraulicGradientI: 0.0085,
    mixingZoneDepth_m: 3.5,
    infiltrationRate_mYr: 0.18,
    sourceLength_m: 45,
  };
}

export function computeSslDaf(params: SslDafParams): SslDafResult {
  const kd = params.kocLKg * Math.max(0.0001, params.foc);
  const poreTerm = (params.waterPorosityThetaW + params.airPorosityThetaA * params.henryDimless) / Math.max(0.5, params.bulkDensityKgL);
  const totalPartition = kd + poreTerm;

  // US EPA SSL Mixing Zone DAF = 1 + (K * i * d) / (I * L)
  const daf =
    1 +
    (params.aquiferK_mYr * Math.max(0.0001, params.hydraulicGradientI) * Math.max(0.5, params.mixingZoneDepth_m)) /
      Math.max(0.01, params.infiltrationRate_mYr * Math.max(1, params.sourceLength_m));

  const cwTarget = params.targetGwCriterionMgL * daf;
  const ssl = cwTarget * totalPartition;
  const sslDaf20 = params.targetGwCriterionMgL * 20 * totalPartition;

  const sorbed = kd / Math.max(1e-9, totalPartition);
  const aqueous = (params.waterPorosityThetaW / Math.max(0.5, params.bulkDensityKgL)) / Math.max(1e-9, totalPartition);
  const vapor = ((params.airPorosityThetaA * params.henryDimless) / Math.max(0.5, params.bulkDensityKgL)) / Math.max(1e-9, totalPartition);

  const sensitivityCurve: { foc: number; sslMgKg: number }[] = [];
  for (let i = 1; i <= 10; i++) {
    const f = i * 0.001;
    const kdF = params.kocLKg * f;
    sensitivityCurve.push({
      foc: Number((f * 100).toFixed(2)),
      sslMgKg: Number((cwTarget * (kdF + poreTerm)).toFixed(4)),
    });
  }

  const ratio = params.measuredSoilConcMgKg / Math.max(1e-6, ssl);

  return {
    kdLKg: Number(kd.toFixed(4)),
    dilutionFactorDaf: Number(daf.toFixed(2)),
    porewaterTargetMgL: Number(cwTarget.toFixed(5)),
    siteSpecificSslMgKg: Number(ssl.toFixed(4)),
    defaultDaf20SslMgKg: Number(sslDaf20.toFixed(4)),
    leachingHazardRatio: Number(ratio.toFixed(2)),
    exceedsSsl: ratio > 1,
    sorbedPhasePct: Number((sorbed * 100).toFixed(1)),
    aqueousPhasePct: Number((aqueous * 100).toFixed(1)),
    vaporPhasePct: Number((vapor * 100).toFixed(1)),
    sensitivityCurve,
  };
}

/* ============================================================================
 * 4. THERMAL REMEDIATION (ERH / TCH) & AIR SPARGING / BIOSPARGING DESIGNER
 * ========================================================================== */

export interface ThermalAsParams {
  mode: 'erh' | 'tch' | 'air_sparging';
  treatmentAreaM2: number;
  treatmentThicknessM: number;
  porosity: number;
  bulkDensityKgM3: number;
  ambientTempC: number;
  targetTempC: number; // 100 C for ERH, up to 300 C for TCH
  steamPoreVolFraction: number; // pore volumes boiled to steam (e.g. 0.45)
  electricityRatePerKwh: number;
  heatingDurationDays: number;
  // Air sparging specific
  submergenceDepthM: number; // depth of sparge screen below water table
  spargeFlowM3HrPerWell: number;
  spargeRoiM: number;
  dissolvedMassKg: number;
}

export interface ThermalAsResult {
  treatmentVolumeM3: number;
  sensibleEnergyMwh: number;
  latentSteamEnergyMwh: number;
  heatLossMwh: number;
  totalEnergyMwh: number;
  specificEnergyKwhM3: number;
  peakPowerKw: number;
  wellOrElectrodeCount: number;
  spacingM: number;
  energyOpex: number;
  capitalCostEst: number;
  totalCostEst: number;
  // Air sparging metrics
  minEntryPressureKpa: number;
  designInjectionPressureKpa: number;
  totalAirFlowM3Hr: number;
  oxygenTransferKgDay: number;
  estimatedCleanupMonths: number;
  tempRampCurve: { day: number; tempC: number; massRemovedPct: number }[];
}

export function getDefaultThermalAsParams(site: BenchmarkSite): ThermalAsParams {
  return {
    mode: 'erh',
    treatmentAreaM2: Math.max(450, Math.round(site.groundTruth.stockpileVolumeM3 * 0.14)),
    treatmentThicknessM: 6.5,
    porosity: 0.32,
    bulkDensityKgM3: 1650,
    ambientTempC: 15,
    targetTempC: 100,
    steamPoreVolFraction: 0.55,
    electricityRatePerKwh: 0.16,
    heatingDurationDays: 140,
    submergenceDepthM: 4.5,
    spargeFlowM3HrPerWell: 18,
    spargeRoiM: 5.5,
    dissolvedMassKg: 420,
  };
}

export function computeThermalAndAirSparging(p: ThermalAsParams): ThermalAsResult {
  const vol = Math.max(50, p.treatmentAreaM2 * p.treatmentThicknessM);
  const deltaT = Math.max(10, p.targetTempC - p.ambientTempC);

  // Volumetric heat capacity: soil Cp ~ 0.84 kJ/(kg*K), water Cp ~ 4.184 kJ/(kg*K)
  const sensibleKjM3 = (p.bulkDensityKgM3 * 0.84 + p.porosity * 1000 * 4.184) * deltaT;
  const sensibleMwh = (sensibleKjM3 * vol) / 3.6e6;

  // Latent heat of vaporization h_fg = 2257 kJ/kg
  const latentKjM3 = p.porosity * 1000 * p.steamPoreVolFraction * 2257;
  const latentMwh = (latentKjM3 * vol) / 3.6e6;

  // Conductive perimeter & surface heat losses (~22% ERH, ~28% TCH)
  const lossFrac = p.mode === 'tch' ? 0.28 : 0.22;
  const heatLossMwh = (sensibleMwh + latentMwh) * lossFrac;
  const totalEnergyMwh = sensibleMwh + latentMwh + heatLossMwh;
  const specificKwhM3 = (totalEnergyMwh * 1000) / vol;
  const peakPowerKw = (totalEnergyMwh * 1000) / Math.max(24, p.heatingDurationDays * 24) * 1.35;

  const spacingM = p.mode === 'tch' ? 4.2 : p.mode === 'erh' ? 5.8 : p.spargeRoiM * 1.65;
  const areaPerPoint = 0.866 * spacingM * spacingM;
  const wellOrElectrodeCount = Math.max(3, Math.ceil(p.treatmentAreaM2 / areaPerPoint));

  // Air Sparging hydraulics & O2 transfer
  const hydrostaticKpa = p.submergenceDepthM * 9.81;
  const minEntryPressureKpa = hydrostaticKpa + 14; // capillary air-entry pressure
  const designInjectionPressureKpa = minEntryPressureKpa * 1.35;
  const totalAirFlowM3Hr = wellOrElectrodeCount * p.spargeFlowM3HrPerWell;
  // Air density ~ 1.225 kg/m3, 23.2% O2 by mass, ~6.5% subsurface transfer efficiency
  const oxygenTransferKgDay = totalAirFlowM3Hr * 24 * 1.225 * 0.232 * 0.065;

  let energyOpex = totalEnergyMwh * 1000 * p.electricityRatePerKwh;
  let capitalCostEst =
    p.mode === 'tch'
      ? 185000 + wellOrElectrodeCount * 14500 + vol * 42
      : p.mode === 'erh'
      ? 145000 + wellOrElectrodeCount * 9800 + vol * 28
      : 48000 + wellOrElectrodeCount * 4800 + totalAirFlowM3Hr * 140;

  if (p.mode === 'air_sparging') {
    const blowerKw = (totalAirFlowM3Hr * designInjectionPressureKpa) / (3600 * 0.58);
    const months = Math.max(6, Math.min(48, Math.round((p.dissolvedMassKg * 3.1) / Math.max(0.5, oxygenTransferKgDay) / 30 + 6)));
    energyOpex = blowerKw * 24 * 30 * months * p.electricityRatePerKwh;
  }

  const estimatedCleanupMonths =
    p.mode === 'air_sparging'
      ? Math.max(6, Math.min(48, Math.round((p.dissolvedMassKg * 3.1) / Math.max(0.5, oxygenTransferKgDay) / 30 + 6)))
      : Number((p.heatingDurationDays / 30).toFixed(1));

  // Heating / mass removal ramp curve
  const tempRampCurve: { day: number; tempC: number; massRemovedPct: number }[] = [];
  const totalDays = p.mode === 'air_sparging' ? estimatedCleanupMonths * 30 : p.heatingDurationDays;
  for (let i = 0; i <= 14; i++) {
    const day = Math.round((i / 14) * totalDays);
    const frac = i / 14;
    const tempC =
      p.mode === 'air_sparging'
        ? p.ambientTempC + 2 * frac
        : p.ambientTempC + deltaT * (1 - Math.exp(-3.4 * frac));
    const massRemovedPct =
      p.mode === 'air_sparging'
        ? 95 * (1 - Math.exp(-2.8 * frac))
        : 99.2 / (1 + Math.exp(-9 * (frac - 0.52)));
    tempRampCurve.push({
      day,
      tempC: Number(tempC.toFixed(1)),
      massRemovedPct: Number(Math.min(99.5, massRemovedPct).toFixed(1)),
    });
  }

  return {
    treatmentVolumeM3: Math.round(vol),
    sensibleEnergyMwh: Number(sensibleMwh.toFixed(1)),
    latentSteamEnergyMwh: Number(latentMwh.toFixed(1)),
    heatLossMwh: Number(heatLossMwh.toFixed(1)),
    totalEnergyMwh: Number(totalEnergyMwh.toFixed(1)),
    specificEnergyKwhM3: Number(specificKwhM3.toFixed(1)),
    peakPowerKw: Number(peakPowerKw.toFixed(0)),
    wellOrElectrodeCount,
    spacingM: Number(spacingM.toFixed(1)),
    energyOpex: Math.round(energyOpex),
    capitalCostEst: Math.round(capitalCostEst),
    totalCostEst: Math.round(capitalCostEst + energyOpex),
    minEntryPressureKpa: Number(minEntryPressureKpa.toFixed(1)),
    designInjectionPressureKpa: Number(designInjectionPressureKpa.toFixed(1)),
    totalAirFlowM3Hr: Number(totalAirFlowM3Hr.toFixed(0)),
    oxygenTransferKgDay: Number(oxygenTransferKgDay.toFixed(2)),
    estimatedCleanupMonths,
    tempRampCurve,
  };
}

import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

// ============================================================================
// 1. Pump-and-Treat (P&T) Capture Zone & Wellhead Hydraulic Designer
// ============================================================================
export interface PumpAndTreatParams {
  pumpingRateM3Day: number; // Total Q across extraction wells (m3/d)
  numWells: number; // 1 .. 6 extraction wells aligned perpendicular to flow
  wellSpacingM: number; // Distance between adjacent wells (m)
  hydraulicConductivityMDay: number; // K (m/d)
  aquiferThicknessM: number; // b (m)
  hydraulicGradient: number; // i (dimensionless)
  storativity: number; // S (dimensionless)
  pumpingDurationDays: number; // t for Cooper-Jacob drawdown (days)
  plumeWidthM: number; // Target plume width to capture (m)
  wellRadiusM: number; // r_w (m)
  pumpEfficiency: number; // 0.45 .. 0.80
}

export interface CaptureBoundaryPoint {
  xM: number; // Upstream (+x) to stagnation (-x_s)
  yUpperM: number;
  yLowerM: number;
}

export interface DrawdownProfilePoint {
  distM: number;
  drawdownM: number;
}

export interface PumpAndTreatResult {
  transmissivityM2Day: number;
  darcyFluxMDay: number;
  stagnationPointM: number; // x_s = Q / (2*pi*K*b*i)
  asymptoticCaptureWidthM: number; // W_inf = Q / (K*b*i)
  wellLineCaptureWidthM: number; // W_0 = W_inf / 2
  effectiveSystemWidthM: number;
  captureEfficiencyPct: number;
  maxWellDrawdownM: number;
  dewateringFractionPct: number;
  hydraulicPowerKw: number;
  annualEnergyKwh: number;
  annualPowerCost: number;
  recommendedGacVessels: number;
  captureEnvelope: CaptureBoundaryPoint[];
  drawdownProfile: DrawdownProfilePoint[];
  wellYCoordsM: number[];
  verdict: 'FULL CAPTURE' | 'PARTIAL CAPTURE' | 'DEWATERING RISK';
}

export function getDefaultPumpAndTreatParams(site: BenchmarkSite): PumpAndTreatParams {
  const kMDay = Math.max(0.8, Math.min(45, (site.groundTruth.seepageVelocityMYr * 0.28) / (365 * 0.008)));
  return {
    pumpingRateM3Day: 180,
    numWells: 2,
    wellSpacingM: 32,
    hydraulicConductivityMDay: Number(kMDay.toFixed(1)),
    aquiferThicknessM: 9.5,
    hydraulicGradient: 0.008,
    storativity: 0.08,
    pumpingDurationDays: 365,
    plumeWidthM: 95,
    wellRadiusM: 0.15,
    pumpEfficiency: 0.65,
  };
}

/** Well function W(u) via standard polynomial + Abramowitz-Stegun approximation */
function wellFunctionW(u: number): number {
  if (u <= 0) return 0;
  if (u < 1.0) {
    return (
      -0.57721566 -
      Math.log(u) +
      u -
      (u * u) / 4 +
      (u * u * u) / 18 -
      (u * u * u * u) / 96 +
      (u * u * u * u * u) / 600
    );
  }
  const num = u * u + 2.334733 * u + 0.250621;
  const den = u * u + 3.330657 * u + 1.681534;
  return (Math.exp(-u) / u) * (num / den);
}

export function computePumpAndTreatDesign(
  params: PumpAndTreatParams,
  jurisdiction: RegulatoryRuleGraph
): PumpAndTreatResult {
  const Q = Math.max(10, params.pumpingRateM3Day);
  const K = Math.max(0.1, params.hydraulicConductivityMDay);
  const b = Math.max(1.5, params.aquiferThicknessM);
  const i = Math.max(0.0005, params.hydraulicGradient);
  const S = Math.max(1e-5, params.storativity);
  const t = Math.max(1, params.pumpingDurationDays);
  const nWells = Math.max(1, Math.min(6, Math.round(params.numWells)));
  const qPerWell = Q / nWells;

  const T = K * b;
  const darcyFlux = K * i;
  const stagnationPointM = Q / (2 * Math.PI * T * i);
  const asymptoticCaptureWidthM = Q / (T * i);
  const wellLineCaptureWidthM = asymptoticCaptureWidthM / 2;

  const wellSpan = (nWells - 1) * params.wellSpacingM;
  const wellYCoordsM: number[] = [];
  for (let idx = 0; idx < nWells; idx++) {
    wellYCoordsM.push(-wellSpan / 2 + idx * params.wellSpacingM);
  }

  // Effective capture width accounts for multi-well overlap vs inter-well leakage
  const singleWellStag = qPerWell / (2 * Math.PI * T * i);
  const spacingPenalty =
    nWells > 1 && params.wellSpacingM > Math.PI * singleWellStag
      ? Math.max(0.62, 1 - 0.18 * ((params.wellSpacingM - Math.PI * singleWellStag) / Math.max(10, params.wellSpacingM)))
      : 1.0;
  const effectiveSystemWidthM = asymptoticCaptureWidthM * spacingPenalty;
  const captureEfficiencyPct = Math.min(100, (effectiveSystemWidthM / Math.max(10, params.plumeWidthM)) * 100);

  // Superposition Theis drawdown at center well casing
  const evalDrawdownAt = (xM: number, yM: number): number => {
    let sTotal = 0;
    for (const wy of wellYCoordsM) {
      const r = Math.max(params.wellRadiusM, Math.hypot(xM, yM - wy));
      const u = (r * r * S) / (4 * T * t);
      sTotal += (qPerWell / (4 * Math.PI * T)) * wellFunctionW(u);
    }
    return Math.max(0, sTotal);
  };

  const centerWellY = wellYCoordsM[Math.floor(nWells / 2)] ?? 0;
  const maxWellDrawdownM = evalDrawdownAt(0, centerWellY);
  const dewateringFractionPct = Math.min(100, (maxWellDrawdownM / b) * 100);

  // Capture envelope dividing streamline: x = -y / tan(2*pi*T*i*y / Q)
  const captureEnvelope: CaptureBoundaryPoint[] = [];
  const halfMaxY = (asymptoticCaptureWidthM / 2) * 0.94;
  const steps = 36;
  for (let k = 0; k <= steps; k++) {
    const frac = k / steps;
    const y = Math.max(0.01, frac * halfMaxY);
    const theta = (2 * Math.PI * T * i * y) / Q;
    // Upstream x > 0 as theta -> pi; downstream stagnation at theta -> 0 => x = -stagnationPointM
    const xM =
      theta < 0.02
        ? -stagnationPointM
        : Math.max(-stagnationPointM, Math.min(220, -y / Math.tan(theta)));
    captureEnvelope.push({
      xM: Number(xM.toFixed(2)),
      yUpperM: Number((y + wellSpan * 0.12).toFixed(2)),
      yLowerM: Number(-(y + wellSpan * 0.12).toFixed(2)),
    });
  }
  captureEnvelope.sort((a, bPt) => a.xM - bPt.xM);

  // Drawdown cross-section profile perpendicular to flow (y in [-120, 120])
  const drawdownProfile: DrawdownProfilePoint[] = [];
  for (let d = -120; d <= 120; d += 6) {
    drawdownProfile.push({
      distM: d,
      drawdownM: Number(evalDrawdownAt(0, d).toFixed(3)),
    });
  }

  // Pump hydraulic power: P = rho * g * Q_m3s * TDH / eta
  const totalDynamicHeadM = 6.5 + maxWellDrawdownM + 4.0;
  const qM3s = Q / 86400;
  const hydraulicPowerKw = (1000 * 9.81 * qM3s * totalDynamicHeadM) / (1000 * Math.max(0.35, params.pumpEfficiency));
  const annualEnergyKwh = hydraulicPowerKw * 8760;
  const kwhRate = jurisdiction.currency === 'EUR' ? 0.24 : jurisdiction.currency === 'AUD' ? 0.28 : 0.16;
  const annualPowerCost = annualEnergyKwh * kwhRate;

  // Lead-lag GAC vessel pair sizing (approx 150 m3/d per 2.4m dia vessel at 10-min EBCT)
  const recommendedGacVessels = Math.max(2, Math.ceil(Q / 140) * 2);

  let verdict: PumpAndTreatResult['verdict'] = 'FULL CAPTURE';
  if (dewateringFractionPct > 65) {
    verdict = 'DEWATERING RISK';
  } else if (captureEfficiencyPct < 95) {
    verdict = 'PARTIAL CAPTURE';
  }

  return {
    transmissivityM2Day: Number(T.toFixed(2)),
    darcyFluxMDay: Number(darcyFlux.toFixed(4)),
    stagnationPointM: Number(stagnationPointM.toFixed(1)),
    asymptoticCaptureWidthM: Number(asymptoticCaptureWidthM.toFixed(1)),
    wellLineCaptureWidthM: Number(wellLineCaptureWidthM.toFixed(1)),
    effectiveSystemWidthM: Number(effectiveSystemWidthM.toFixed(1)),
    captureEfficiencyPct: Number(captureEfficiencyPct.toFixed(1)),
    maxWellDrawdownM: Number(maxWellDrawdownM.toFixed(2)),
    dewateringFractionPct: Number(dewateringFractionPct.toFixed(1)),
    hydraulicPowerKw: Number(hydraulicPowerKw.toFixed(2)),
    annualEnergyKwh: Math.round(annualEnergyKwh),
    annualPowerCost: Math.round(annualPowerCost),
    recommendedGacVessels,
    captureEnvelope,
    drawdownProfile,
    wellYCoordsM,
    verdict,
  };
}

// ============================================================================
// 2. LNAPL / DNAPL Recovery Transmissivity & Pool Lifetime Modeler (ASTM E2856)
// ============================================================================
export interface NaplRecoveryParams {
  naplType: 'LNAPL' | 'DNAPL';
  inWellThicknessM: number; // b_n apparent thickness in monitoring well (m)
  waterConductivityMDay: number; // K_w (m/d)
  naplViscosityCp: number; // mu_n (cP) — gasoline ~0.6, diesel ~3.0, TCE ~0.57, creosote ~12
  naplDensityKgM3: number; // rho_n (kg/m3) — LNAPL < 1000, DNAPL > 1000
  porosity: number; // phi (0.20 .. 0.42)
  residualSaturation: number; // S_nr (0.05 .. 0.25)
  sourceAreaM2: number; // Footprint area of free-phase lens/pool (m2)
  recoverySystem: 'skimmer' | 'dual_phase' | 'thermal_enhanced';
  darcyVelocityMYr: number; // Groundwater Darcy velocity for dissolution lifetime
}

export interface NaplDepletionPoint {
  year: number;
  transmissivityM2Day: number;
  recoveryRateLDay: number;
  cumulativeRecoveredM3: number;
  remainingMobilePct: number;
}

export interface NaplRecoveryResult {
  naplTransmissivityM2Day: number; // T_n (m2/d) per ASTM E2856
  naplTransmissivityFt2Day: number; // T_n (ft2/d) — ITRC LNAPL threshold 0.1–0.8 ft2/d
  relativePermeabilityKrn: number;
  initialNaplVolumeM3: number;
  recoverableVolumeM3: number;
  residualLockedVolumeM3: number;
  initialRecoveryRateLDay: number;
  yearsToItrcEndpoint: number; // Time until T_n < 0.0093 m2/d (0.1 ft2/d)
  dissolvedMassFluxKgYr: number;
  dnaplPoolLifetimeYr: number;
  endpointStatus: 'HYDRAULICALLY RECOVERABLE' | 'TRANSITIONAL (ITRC BAND)' | 'RESIDUAL / ASYMPTOTIC';
  depletionCurve: NaplDepletionPoint[];
}

export function getDefaultNaplParams(site: BenchmarkSite): NaplRecoveryParams {
  const lower = site.analyte.toLowerCase();
  const isDnaph = lower.includes('tce') || lower.includes('chloro') || lower.includes('pah');
  return {
    naplType: isDnaph ? 'DNAPL' : 'LNAPL',
    inWellThicknessM: isDnaph ? 0.55 : 0.85,
    waterConductivityMDay: 4.2,
    naplViscosityCp: isDnaph ? 0.65 : 2.1,
    naplDensityKgM3: isDnaph ? 1460 : 835,
    porosity: 0.32,
    residualSaturation: 0.11,
    sourceAreaM2: 1400,
    recoverySystem: isDnaph ? 'dual_phase' : 'skimmer',
    darcyVelocityMYr: site.groundTruth.seepageVelocityMYr,
  };
}

export function computeNaplRecovery(params: NaplRecoveryParams): NaplRecoveryResult {
  const bn = Math.max(0.05, params.inWellThicknessM);
  const Kw = Math.max(0.05, params.waterConductivityMDay);
  const muW = 1.14; // water viscosity at 15C (cP)
  const muN = Math.max(0.3, params.naplViscosityCp);
  const rhoN = Math.max(650, Math.min(1800, params.naplDensityKgM3));
  const phi = Math.max(0.12, Math.min(0.45, params.porosity));

  // Effective mobile saturation & Brooks-Corey relative permeability k_rn
  const maxSat = Math.min(0.75, 0.25 + 0.32 * Math.tanh(bn / 0.8));
  const mobileSat = Math.max(0.02, maxSat - params.residualSaturation);
  const krn = Math.min(0.85, Math.pow(mobileSat / Math.max(0.15, 1 - params.residualSaturation - 0.15), 2.2));

  // ASTM E2856 effective NAPL conductivity & transmissivity
  const kn = Kw * (rhoN / 1000) * (muW / muN) * krn;
  const effectiveFormationThicknessM = bn * (params.naplType === 'LNAPL' ? 0.62 : 0.78);
  const TnM2Day = Math.max(0.0005, kn * effectiveFormationThicknessM);
  const TnFt2Day = TnM2Day * 10.7639;

  // Volumes
  const initialNaplVolumeM3 = params.sourceAreaM2 * effectiveFormationThicknessM * phi * maxSat;
  const residualLockedVolumeM3 = params.sourceAreaM2 * effectiveFormationThicknessM * phi * Math.min(maxSat, params.residualSaturation);
  const recoverableVolumeM3 = Math.max(0.5, initialNaplVolumeM3 - residualLockedVolumeM3);

  // Recovery rate enhancement factor
  const sysMult =
    params.recoverySystem === 'thermal_enhanced'
      ? 2.8
      : params.recoverySystem === 'dual_phase'
      ? 1.65
      : 1.0;

  // Steady radial intake approximation: Q_n = 2*pi*T_n*s_eff / ln(R/r_w)
  const effectiveDrawdownM = Math.min(bn * 0.75, params.recoverySystem === 'dual_phase' ? 1.8 : 0.65);
  const qM3Day = ((2 * Math.PI * TnM2Day * effectiveDrawdownM) / Math.log(18 / 0.1)) * sysMult;
  const initialRecoveryRateLDay = Math.max(1, qM3Day * 1000);

  // Exponential decay rate k_rec (1/yr)
  const kRecYr = Math.min(1.4, Math.max(0.04, (qM3Day * 365) / Math.max(1, recoverableVolumeM3)));

  // ITRC hydraulic recovery endpoint: T_n = 0.0093 m2/d (0.1 ft2/d)
  const itrcThresholdM2Day = 0.0093;
  const yearsToItrcEndpoint =
    TnM2Day <= itrcThresholdM2Day
      ? 0
      : Math.min(40, Math.log(TnM2Day / itrcThresholdM2Day) / kRecYr);

  // Dissolved mass flux & pool dissolution lifetime
  const solubilityMgL = params.naplType === 'DNAPL' ? 420 : 110;
  const effectiveContactAreaM2 = Math.sqrt(params.sourceAreaM2) * effectiveFormationThicknessM;
  const dissolvedMassFluxKgYr =
    (effectiveContactAreaM2 * Math.max(1, params.darcyVelocityMYr) * solubilityMgL * 0.18) / 1000;
  const totalMassKg = initialNaplVolumeM3 * rhoN;
  const dnaplPoolLifetimeYr = Math.min(250, totalMassKg / Math.max(0.5, dissolvedMassFluxKgYr));

  // 15-year depletion curve
  const depletionCurve: NaplDepletionPoint[] = [];
  for (let yr = 0; yr <= 15; yr++) {
    const remFrac = Math.exp(-kRecYr * yr);
    const curTn = TnM2Day * remFrac;
    const curRate = initialRecoveryRateLDay * remFrac;
    const cumRec = recoverableVolumeM3 * (1 - remFrac);
    depletionCurve.push({
      year: yr,
      transmissivityM2Day: Number(curTn.toFixed(4)),
      recoveryRateLDay: Number(curRate.toFixed(1)),
      cumulativeRecoveredM3: Number(cumRec.toFixed(1)),
      remainingMobilePct: Number((remFrac * 100).toFixed(1)),
    });
  }

  let endpointStatus: NaplRecoveryResult['endpointStatus'] = 'HYDRAULICALLY RECOVERABLE';
  if (TnFt2Day < 0.1) {
    endpointStatus = 'RESIDUAL / ASYMPTOTIC';
  } else if (TnFt2Day <= 0.8) {
    endpointStatus = 'TRANSITIONAL (ITRC BAND)';
  }

  return {
    naplTransmissivityM2Day: Number(TnM2Day.toFixed(4)),
    naplTransmissivityFt2Day: Number(TnFt2Day.toFixed(3)),
    relativePermeabilityKrn: Number(krn.toFixed(3)),
    initialNaplVolumeM3: Number(initialNaplVolumeM3.toFixed(1)),
    recoverableVolumeM3: Number(recoverableVolumeM3.toFixed(1)),
    residualLockedVolumeM3: Number(residualLockedVolumeM3.toFixed(1)),
    initialRecoveryRateLDay: Number(initialRecoveryRateLDay.toFixed(1)),
    yearsToItrcEndpoint: Number(yearsToItrcEndpoint.toFixed(1)),
    dissolvedMassFluxKgYr: Number(dissolvedMassFluxKgYr.toFixed(1)),
    dnaplPoolLifetimeYr: Number(dnaplPoolLifetimeYr.toFixed(1)),
    endpointStatus,
    depletionCurve,
  };
}

// ============================================================================
// 3. PFAS Treatment Train Sizer (GAC vs Ion Exchange vs Foam Fractionation + Destruction)
// ============================================================================
export interface PfasTrainParams {
  designFlowM3Day: number; // Influent flow Q (m3/d)
  influentPfasNgL: number; // Total PFAS concentration (ng/L)
  shortChainFractionPct: number; // % C4-C6 short-chain (PFBS/PFBA/PFHxA)
  docMgL: number; // Dissolved organic carbon background fouling (mg/L)
  targetEffluentNgL: number; // Effluent compliance limit (ng/L)
  ebctGacMin: number; // GAC Empty Bed Contact Time (min)
  ebctIxMin: number; // Ion Exchange EBCT (min)
  horizonYears: number; // Lifecycle NPV window (5 .. 20 yr)
  discountRatePct: number;
}

export interface PfasTrainOption {
  id: 'gac' | 'ix' | 'saff_scwo' | 'hybrid_gac_ix';
  name: string;
  shortName: string;
  ebctMin: number;
  vesselCount: number;
  bedVolumesBreakthrough: number;
  changeoutIntervalMonths: number;
  capex: number;
  annualOpex: number;
  lifecycleNpv: number;
  energyKwhPerM3: number;
  annualCarbonTonnes: number;
  wasteConcentrateRatio: string;
  mineralizationPct: number;
  recommended: boolean;
}

export interface PfasTrainResult {
  options: PfasTrainOption[];
  recommendedId: PfasTrainOption['id'];
  bestNpvOption: PfasTrainOption;
  shortChainPenaltyFactor: number;
  docFoulingFactor: number;
  annualMassRemovedGrams: number;
  breakthroughCurves: {
    bedVolumesK: number;
    gacEffluentPct: number;
    ixEffluentPct: number;
    saffEffluentPct: number;
  }[];
}

export function getDefaultPfasTrainParams(site: BenchmarkSite, jurisdiction: RegulatoryRuleGraph): PfasTrainParams {
  const triggerNgL = Math.max(4, Math.min(200, site.baseGwCriterion * jurisdiction.gwThresholdMultiplier * 100));
  return {
    designFlowM3Day: 240,
    influentPfasNgL: 1850,
    shortChainFractionPct: 32,
    docMgL: 4.5,
    targetEffluentNgL: Number(triggerNgL.toFixed(0)),
    ebctGacMin: 12,
    ebctIxMin: 3.0,
    horizonYears: 10,
    discountRatePct: 5.0,
  };
}

export function computePfasTreatmentTrain(params: PfasTrainParams): PfasTrainResult {
  const Q = Math.max(20, params.designFlowM3Day);
  const qM3Min = Q / 1440;
  const inf = Math.max(20, params.influentPfasNgL);
  const shortFrac = Math.max(0, Math.min(90, params.shortChainFractionPct)) / 100;
  const doc = Math.max(0.5, params.docMgL);
  const r = Math.max(0.01, params.discountRatePct / 100);
  const yrs = Math.max(3, Math.min(25, Math.round(params.horizonYears)));

  const pvFactor = (1 - Math.pow(1 + r, -yrs)) / r;

  // Short-chain PFAS & DOC strongly degrade GAC bed-life; IX is far more resilient to DOC/short-chains
  const shortChainPenaltyFactor = 1 / (1 + 2.4 * shortFrac);
  const docFoulingFactor = 1 / (1 + 0.14 * doc);

  // 1. Granular Activated Carbon (GAC)
  const gacBedVolM3 = qM3Min * params.ebctGacMin;
  const gacVessels = Math.max(2, Math.ceil(gacBedVolM3 / 7.5) * 2); // Lead-lag pairs
  const bvGac = Math.round(38000 * shortChainPenaltyFactor * docFoulingFactor * Math.pow(1000 / inf, 0.22));
  const gacChangeoutMonths = Math.max(1.5, Math.min(48, (bvGac * params.ebctGacMin) / (60 * 24 * 30.4)));
  const gacCapex = 165000 + gacVessels * 58000 + Q * 210;
  const gacAnnualMedia = (12 / gacChangeoutMonths) * gacBedVolM3 * 480 * 5.2; // 480 kg/m3, ~$5.2/kg incl. regen/disposal
  const gacAnnualOpex = 28000 + gacAnnualMedia + Q * 365 * 0.22 * 0.22;
  const gacNpv = gacCapex + gacAnnualOpex * pvFactor;

  // 2. Single-Use PFAS-Selective Ion Exchange (IX)
  const ixBedVolM3 = qM3Min * params.ebctIxMin;
  const ixVessels = Math.max(2, Math.ceil(ixBedVolM3 / 2.2) * 2);
  const bvIx = Math.round(165000 * (1 / (1 + 0.85 * shortFrac)) * (1 / (1 + 0.05 * doc)) * Math.pow(1000 / inf, 0.18));
  const ixChangeoutMonths = Math.max(2.5, Math.min(60, (bvIx * params.ebctIxMin) / (60 * 24 * 30.4)));
  const ixCapex = 215000 + ixVessels * 64000 + Q * 180;
  const ixAnnualMedia = (12 / ixChangeoutMonths) * ixBedVolM3 * 16500; // resin + high-temp incineration
  const ixAnnualOpex = 32000 + ixAnnualMedia + Q * 365 * 0.16 * 0.22;
  const ixNpv = ixCapex + ixAnnualOpex * pvFactor;

  // 3. Foam Fractionation (SAFF) + Supercritical Water Oxidation (SCWO) Destruction
  const saffVessels = Math.max(2, Math.ceil(Q / 180) + 1);
  const saffCapex = 390000 + Q * 680;
  const concVolM3Yr = (Q * 365) / 2500; // 2500x concentration reduction
  const saffAnnualOpex = 48000 + concVolM3Yr * 280 + Q * 365 * 0.58 * 0.22;
  const saffNpv = saffCapex + saffAnnualOpex * pvFactor;

  // 4. Hybrid GAC Pre-Filter + IX Polish
  const hybridCapex = gacCapex * 0.65 + ixCapex * 0.68;
  const hybridAnnualOpex = gacAnnualOpex * 0.42 + ixAnnualOpex * 0.45;
  const hybridNpv = hybridCapex + hybridAnnualOpex * pvFactor;

  const rawOptions: PfasTrainOption[] = [
    {
      id: 'gac',
      name: 'Lead-Lag Granular Activated Carbon (GAC)',
      shortName: 'GAC Adsorptive',
      ebctMin: params.ebctGacMin,
      vesselCount: gacVessels,
      bedVolumesBreakthrough: bvGac,
      changeoutIntervalMonths: Number(gacChangeoutMonths.toFixed(1)),
      capex: Math.round(gacCapex),
      annualOpex: Math.round(gacAnnualOpex),
      lifecycleNpv: Math.round(gacNpv),
      energyKwhPerM3: 0.22,
      annualCarbonTonnes: Number(((Q * 365 * 0.22 * 0.45) / 1000 + (gacBedVolM3 * 0.48 * 12) / gacChangeoutMonths * 1.8).toFixed(1)),
      wasteConcentrateRatio: 'Spent GAC (reactivate/incinerate)',
      mineralizationPct: 0,
      recommended: false,
    },
    {
      id: 'ix',
      name: 'PFAS-Selective Ion Exchange (IX)',
      shortName: 'Ion Exchange',
      ebctMin: params.ebctIxMin,
      vesselCount: ixVessels,
      bedVolumesBreakthrough: bvIx,
      changeoutIntervalMonths: Number(ixChangeoutMonths.toFixed(1)),
      capex: Math.round(ixCapex),
      annualOpex: Math.round(ixAnnualOpex),
      lifecycleNpv: Math.round(ixNpv),
      energyKwhPerM3: 0.16,
      annualCarbonTonnes: Number(((Q * 365 * 0.16 * 0.45) / 1000 + (ixBedVolM3 * 0.72 * 12) / ixChangeoutMonths * 2.4).toFixed(1)),
      wasteConcentrateRatio: 'Single-use resin (1:160k BV)',
      mineralizationPct: 0,
      recommended: false,
    },
    {
      id: 'saff_scwo',
      name: 'Foam Fractionation (SAFF) + SCWO Destruction',
      shortName: 'SAFF + SCWO',
      ebctMin: 8.5,
      vesselCount: saffVessels,
      bedVolumesBreakthrough: 999999,
      changeoutIntervalMonths: 120,
      capex: Math.round(saffCapex),
      annualOpex: Math.round(saffAnnualOpex),
      lifecycleNpv: Math.round(saffNpv),
      energyKwhPerM3: 0.58,
      annualCarbonTonnes: Number(((Q * 365 * 0.58 * 0.45) / 1000).toFixed(1)),
      wasteConcentrateRatio: '2,500:1 -> mineralized F⁻',
      mineralizationPct: 99.4,
      recommended: false,
    },
    {
      id: 'hybrid_gac_ix',
      name: 'Hybrid GAC (DOC Guard) + IX Polish Train',
      shortName: 'Hybrid GAC + IX',
      ebctMin: Number((params.ebctGacMin * 0.6 + params.ebctIxMin).toFixed(1)),
      vesselCount: Math.max(4, Math.ceil((gacVessels + ixVessels) * 0.6)),
      bedVolumesBreakthrough: Math.round(bvIx * 1.28),
      changeoutIntervalMonths: Number((ixChangeoutMonths * 1.32).toFixed(1)),
      capex: Math.round(hybridCapex),
      annualOpex: Math.round(hybridAnnualOpex),
      lifecycleNpv: Math.round(hybridNpv),
      energyKwhPerM3: 0.28,
      annualCarbonTonnes: Number(((Q * 365 * 0.28 * 0.45) / 1000 + 8.5).toFixed(1)),
      wasteConcentrateRatio: 'Guard carbon + extended resin',
      mineralizationPct: 0,
      recommended: false,
    },
  ];

  const sortedByNpv = [...rawOptions].sort((a, b) => a.lifecycleNpv - b.lifecycleNpv);
  const bestId = sortedByNpv[0].id;
  const options = rawOptions.map((o) => ({ ...o, recommended: o.id === bestId }));
  const bestNpvOption = options.find((o) => o.id === bestId) ?? options[0];

  const annualMassRemovedGrams = (Q * 365 * 1000 * Math.max(0, inf - params.targetEffluentNgL)) / 1e9;

  // Logistic breakthrough curves over 0 .. 220k bed volumes
  const breakthroughCurves = [];
  for (let bvK = 0; bvK <= 220; bvK += 10) {
    const bv = bvK * 1000;
    const gacEff = 100 / (1 + Math.exp(-(bv - bvGac) / Math.max(3000, bvGac * 0.16)));
    const ixEff = 100 / (1 + Math.exp(-(bv - bvIx) / Math.max(8000, bvIx * 0.14)));
    const saffEff = Math.min(8, 1.2 + shortFrac * 6.5);
    breakthroughCurves.push({
      bedVolumesK: bvK,
      gacEffluentPct: Number(gacEff.toFixed(1)),
      ixEffluentPct: Number(ixEff.toFixed(1)),
      saffEffluentPct: Number(saffEff.toFixed(1)),
    });
  }

  return {
    options,
    recommendedId: bestId,
    bestNpvOption,
    shortChainPenaltyFactor: Number(shortChainPenaltyFactor.toFixed(3)),
    docFoulingFactor: Number(docFoulingFactor.toFixed(3)),
    annualMassRemovedGrams: Number(annualMassRemovedGrams.toFixed(1)),
    breakthroughCurves,
  };
}

// ============================================================================
// 4. Soil Vapor Extraction (SVE) & Air Sparging (AS) Radius-of-Influence Designer
// ============================================================================
export interface SveSpargingParams {
  appliedVacuumKpa: number; // Wellhead vacuum (kPa, 4 .. 45)
  soilAirPermeabilityDarcy: number; // k_a (Darcy, 0.05 .. 25)
  vadoseThicknessM: number; // Screen/vadose interval thickness (m)
  surfaceCapType: 'paved_asphalt' | 'silty_clay_cap' | 'open_bare_soil';
  initialVaporConcMgM3: number; // Initial VOC vapor concentration (mg/m3)
  targetAreaM2: number; // Vadose footprint to remediate (m2)
  includeAirSparging: boolean;
  roiThresholdPa: number; // Minimum vacuum defining ROI (Pa, typically 25–125 Pa)
}

export interface SveRadialPoint {
  radiusM: number;
  vacuumPa: number;
  airVelocityMmSec: number;
}

export interface SveDesignResult {
  radiusOfInfluenceM: number;
  singleWellFlowM3Hr: number;
  singleWellFlowScfm: number;
  recommendedSveWells: number;
  recommendedAsWells: number;
  totalSystemFlowM3Hr: number;
  blowerPowerKw: number;
  initialMassRemovalKgDay: number;
  vgacCarbonKgMonth: number;
  estCleanupMonths: number;
  radialProfile: SveRadialPoint[];
  verdict: 'HIGH PNEUMATIC EFFICIENCY' | 'MODERATE PERMEABILITY' | 'DIFFUSION-LIMITED (TIGHT SOIL)';
}

export function getDefaultSveParams(): SveSpargingParams {
  return {
    appliedVacuumKpa: 18,
    soilAirPermeabilityDarcy: 3.5,
    vadoseThicknessM: 5.0,
    surfaceCapType: 'paved_asphalt',
    initialVaporConcMgM3: 1200,
    targetAreaM2: 1800,
    includeAirSparging: true,
    roiThresholdPa: 50,
  };
}

export function computeSveSpargingDesign(params: SveSpargingParams): SveDesignResult {
  const vacPa = Math.max(1000, params.appliedVacuumKpa * 1000);
  const kDarcy = Math.max(0.02, params.soilAirPermeabilityDarcy);
  const kM2 = kDarcy * 9.86923e-13;
  const H = Math.max(1.5, params.vadoseThicknessM);
  const muAir = 1.81e-5; // Pa*s
  const rw = 0.05;

  // Leakage length B depends on surface cap confinement (Johnson-Kemblowski / Baehr-Hult)
  const capMult =
    params.surfaceCapType === 'paved_asphalt'
      ? 2.9
      : params.surfaceCapType === 'silty_clay_cap'
      ? 1.9
      : 1.05;
  const leakageLengthM = Math.max(4, H * capMult * Math.pow(kDarcy / 1.5, 0.22));

  // Radial vacuum decay: P(r) = P_w * exp(-r / B) * ln(R_max/r) / ln(R_max/r_w)
  const rMax = leakageLengthM * 3.8;
  const evalVacPa = (r: number): number => {
    const rClamped = Math.max(rw, r);
    if (rClamped >= rMax) return 0;
    const logTerm = Math.log(rMax / rClamped) / Math.log(rMax / rw);
    return vacPa * logTerm * Math.exp(-(rClamped - rw) / (leakageLengthM * 1.35));
  };

  // Solve ROI numerically where P(r) crosses roiThresholdPa
  let roiM = 3.0;
  for (let r = 0.5; r <= 60; r += 0.25) {
    if (evalVacPa(r) >= params.roiThresholdPa) {
      roiM = r;
    } else {
      break;
    }
  }

  // Steady radial compressible air flow per well (Johnson et al. 1990)
  const qM3Sec = (Math.PI * H * kM2 * vacPa * 1.92) / (muAir * Math.log(Math.max(2, roiM / rw)));
  const singleWellFlowM3Hr = Math.max(6, Math.min(480, qM3Sec * 3600));
  const singleWellFlowScfm = singleWellFlowM3Hr * 0.58858;

  // Hexagonal overlap layout (effective coverage per well = 0.72 * pi * ROI^2)
  const wellCoverM2 = Math.max(25, 0.72 * Math.PI * roiM * roiM);
  const recommendedSveWells = Math.max(1, Math.min(24, Math.ceil(params.targetAreaM2 / wellCoverM2)));
  const recommendedAsWells = params.includeAirSparging ? Math.max(2, Math.ceil(recommendedSveWells * 1.4)) : 0;

  const totalSystemFlowM3Hr = singleWellFlowM3Hr * recommendedSveWells;
  const blowerPowerKw =
    ((totalSystemFlowM3Hr / 3600) * vacPa * 1.28) / (1000 * 0.58) +
    (params.includeAirSparging ? recommendedAsWells * 0.85 : 0);

  // Initial VOC mass removal & vapor-phase GAC carbon demand (12% wt loading capacity)
  const initialMassRemovalKgDay =
    (totalSystemFlowM3Hr * 24 * params.initialVaporConcMgM3) / 1e6;
  const vgacCarbonKgMonth = (initialMassRemovalKgDay * 30 * 0.65) / 0.12;
  const estCleanupMonths = Math.max(
    6,
    Math.min(72, Math.round((params.targetAreaM2 * H * 0.35 * 1.4) / Math.max(15, totalSystemFlowM3Hr * 0.55)))
  );

  const radialProfile: SveRadialPoint[] = [];
  const maxPlotR = Math.max(20, Math.ceil(roiM * 1.45));
  for (let i = 0; i <= 28; i++) {
    const r = Number(((i / 28) * maxPlotR).toFixed(2));
    const vp = evalVacPa(Math.max(rw, r));
    const grad = Math.abs(evalVacPa(Math.max(rw, r)) - evalVacPa(Math.max(rw, r + 0.5))) / 0.5;
    const airVelMmSec = ((kM2 / muAir) * grad) * 1000;
    radialProfile.push({
      radiusM: r,
      vacuumPa: Number(vp.toFixed(1)),
      airVelocityMmSec: Number(airVelMmSec.toFixed(3)),
    });
  }

  let verdict: SveDesignResult['verdict'] = 'HIGH PNEUMATIC EFFICIENCY';
  if (kDarcy < 0.25 || roiM < 5.5) {
    verdict = 'DIFFUSION-LIMITED (TIGHT SOIL)';
  } else if (kDarcy < 1.2 || roiM < 10) {
    verdict = 'MODERATE PERMEABILITY';
  }

  return {
    radiusOfInfluenceM: Number(roiM.toFixed(1)),
    singleWellFlowM3Hr: Number(singleWellFlowM3Hr.toFixed(1)),
    singleWellFlowScfm: Number(singleWellFlowScfm.toFixed(1)),
    recommendedSveWells,
    recommendedAsWells,
    totalSystemFlowM3Hr: Number(totalSystemFlowM3Hr.toFixed(1)),
    blowerPowerKw: Number(blowerPowerKw.toFixed(2)),
    initialMassRemovalKgDay: Number(initialMassRemovalKgDay.toFixed(2)),
    vgacCarbonKgMonth: Math.round(vgacCarbonKgMonth),
    estCleanupMonths,
    radialProfile,
    verdict,
  };
}

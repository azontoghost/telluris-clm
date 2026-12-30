/**
 * Deterministic Sustainability (GSR), LTMO, Potentiometric Gradient & Ecological Risk (ERA) Engines
 * 100% deterministic, offline-capable environmental decision-science engines:
 *   1. Green & Sustainable Remediation (GSR) Footprint (ASTM E2893 / SURF)
 *   2. Long-Term Monitoring Optimization (LTMO) Well Redundancy & Frequency Engine (MAROS)
 *   3. Multi-Well Potentiometric Contour & Planar OLS Hydraulic Gradient Triangulator
 *   4. Ecological Risk Assessment (ERA) Species Sensitivity Distribution (SSD HC5) & Sediment EqP
 */

import type { BenchmarkSite } from '../data/benchmarks';

/* ============================================================================
 * 1. GREEN & SUSTAINABLE REMEDIATION (GSR) FOOTPRINT ENGINE (ASTM E2893 / SURF)
 * ========================================================================== */

export type GsrRemedyId = 'dig_haul' | 'pump_treat' | 'isco' | 'zvi_prb' | 'mna';

export interface GsrParams {
  excavationVolumeM3: number;
  haulDistanceKm: number;
  gridCarbonIntensityKgPerKwh: number; // e.g., 0.42 kg CO2e/kWh (or 0.12 renewable)
  renewableOffsetPct: number; // 0-100% solar/wind offset for Scope 2
  remedyDurationYears: number;
  socialCostOfCarbonPerTonne: number; // $/tCO2e
  reagentTonnes: number;
  activeRemedyId: GsrRemedyId;
}

export interface GsrTechnologyFootprint {
  id: GsrRemedyId;
  label: string;
  scope1Tco2e: number; // diesel, rig fuel, haul trucks
  scope2Tco2e: number; // grid electricity for pumps/blowers/treatment
  scope3Tco2e: number; // embodied concrete, steel, GAC, ZVI, oxidants
  totalTco2e: number;
  energyGj: number;
  waterFootprintM3: number;
  noxKg: number;
  pm10Kg: number;
  carbonShadowCost: number;
  sustainabilityScore: number; // 0-100
}

export interface GsrResult {
  technologies: GsrTechnologyFootprint[];
  selected: GsrTechnologyFootprint;
  lowestCarbon: GsrTechnologyFootprint;
  carbonSavingsVsDigHaulTco2e: number;
  carbonSavingsPctVsDigHaul: number;
}

export function getDefaultGsrParams(site: BenchmarkSite): GsrParams {
  return {
    excavationVolumeM3: Math.max(1200, Math.round(site.groundTruth.stockpileVolumeM3 * 0.45)),
    haulDistanceKm: 42,
    gridCarbonIntensityKgPerKwh: 0.44,
    renewableOffsetPct: 20,
    remedyDurationYears: 10,
    socialCostOfCarbonPerTonne: 85,
    reagentTonnes: 28,
    activeRemedyId: 'zvi_prb',
  };
}

export function computeGsrFootprint(p: GsrParams): GsrResult {
  const effGridKg = p.gridCarbonIntensityKgPerKwh * (1 - Math.min(100, Math.max(0, p.renewableOffsetPct)) / 100);
  const truckLoads = Math.ceil(p.excavationVolumeM3 / 16);
  const roundTripKm = truckLoads * p.haulDistanceKm * 2;

  const raw: Omit<GsrTechnologyFootprint, 'totalTco2e' | 'carbonShadowCost' | 'sustainabilityScore'>[] = [
    {
      id: 'dig_haul',
      label: 'Excavation & Landfill Haul',
      // 2.68 kg CO2e/L diesel; ~0.42 L/km heavy tipper + 2.8 L/m3 excavator & backfill
      scope1Tco2e: (roundTripKm * 0.42 + p.excavationVolumeM3 * 2.8) * 0.00268,
      scope2Tco2e: (p.excavationVolumeM3 * 1.4 * effGridKg) / 1000,
      // Clean imported fill + landfill liner embodied carbon
      scope3Tco2e: p.excavationVolumeM3 * 0.032,
      energyGj: (roundTripKm * 0.42 + p.excavationVolumeM3 * 2.8) * 0.038,
      waterFootprintM3: p.excavationVolumeM3 * 0.18,
      noxKg: roundTripKm * 0.0085 + p.excavationVolumeM3 * 0.045,
      pm10Kg: roundTripKm * 0.0006 + p.excavationVolumeM3 * 0.012,
    },
    {
      id: 'pump_treat',
      label: 'Pump & Treat (GAC / IX)',
      scope1Tco2e: 4.5 + p.remedyDurationYears * 1.8,
      // Continuous pumping + air stripper/GAC backwash ~ 68,000 kWh/yr
      scope2Tco2e: (68000 * p.remedyDurationYears * effGridKg) / 1000,
      // Reactivated GAC replacement ~ 3.2 t/yr * 4.5 tCO2e/t + PVC/steel wells
      scope3Tco2e: 14 + p.remedyDurationYears * 11.2,
      energyGj: 68000 * p.remedyDurationYears * 0.0036 + 180,
      waterFootprintM3: 14500 * p.remedyDurationYears,
      noxKg: 28 + p.remedyDurationYears * 12,
      pm10Kg: 4.2 + p.remedyDurationYears * 1.4,
    },
    {
      id: 'isco',
      label: 'ISCO / ISCR Chemical Injection',
      scope1Tco2e: 12.5 + p.reagentTonnes * 0.18,
      scope2Tco2e: (18500 * effGridKg) / 1000,
      // Embodied carbon of persulfate/permanganate/mZVI (~2.4 tCO2e/t)
      scope3Tco2e: p.reagentTonnes * 2.4 + 9.5,
      energyGj: p.reagentTonnes * 22 + 240,
      waterFootprintM3: p.reagentTonnes * 14 + 120,
      noxKg: 34 + p.reagentTonnes * 0.65,
      pm10Kg: 6.5,
    },
    {
      id: 'zvi_prb',
      label: 'Passive ZVI Permeable Barrier',
      scope1Tco2e: 18.4,
      scope2Tco2e: (4200 * effGridKg) / 1000,
      // Recycled scrap iron ZVI (~0.62 tCO2e/t for ~65 t)
      scope3Tco2e: 42.5,
      energyGj: 520,
      waterFootprintM3: 190,
      noxKg: 42,
      pm10Kg: 7.4,
    },
    {
      id: 'mna',
      label: 'Monitored Natural Attenuation',
      scope1Tco2e: p.remedyDurationYears * 1.45,
      scope2Tco2e: (p.remedyDurationYears * 950 * effGridKg) / 1000,
      scope3Tco2e: p.remedyDurationYears * 1.2,
      energyGj: p.remedyDurationYears * 28,
      waterFootprintM3: p.remedyDurationYears * 12,
      noxKg: p.remedyDurationYears * 3.1,
      pm10Kg: p.remedyDurationYears * 0.4,
    },
  ];

  const maxCo2 = Math.max(1, ...raw.map((r) => r.scope1Tco2e + r.scope2Tco2e + r.scope3Tco2e));

  const technologies: GsrTechnologyFootprint[] = raw.map((r) => {
    const total = r.scope1Tco2e + r.scope2Tco2e + r.scope3Tco2e;
    const score = Math.max(12, Math.min(98, Math.round(100 - (total / maxCo2) * 82)));
    return {
      ...r,
      scope1Tco2e: Number(r.scope1Tco2e.toFixed(1)),
      scope2Tco2e: Number(r.scope2Tco2e.toFixed(1)),
      scope3Tco2e: Number(r.scope3Tco2e.toFixed(1)),
      totalTco2e: Number(total.toFixed(1)),
      energyGj: Number(r.energyGj.toFixed(0)),
      waterFootprintM3: Number(r.waterFootprintM3.toFixed(0)),
      noxKg: Number(r.noxKg.toFixed(1)),
      pm10Kg: Number(r.pm10Kg.toFixed(1)),
      carbonShadowCost: Math.round(total * p.socialCostOfCarbonPerTonne),
      sustainabilityScore: score,
    };
  });

  const selected = technologies.find((t) => t.id === p.activeRemedyId) ?? technologies[0];
  const lowestCarbon = [...technologies].sort((a, b) => a.totalTco2e - b.totalTco2e)[0];
  const digHaul = technologies.find((t) => t.id === 'dig_haul')!;
  const savings = digHaul.totalTco2e - selected.totalTco2e;

  return {
    technologies,
    selected,
    lowestCarbon,
    carbonSavingsVsDigHaulTco2e: Number(savings.toFixed(1)),
    carbonSavingsPctVsDigHaul: Number(((savings / Math.max(1, digHaul.totalTco2e)) * 100).toFixed(1)),
  };
}

/* ============================================================================
 * 2. LONG-TERM MONITORING OPTIMIZATION (LTMO) ENGINE (MAROS / SUMMIT)
 * ========================================================================== */

export interface LtmoWellRecord {
  id: string;
  wellId: string;
  x_m: number;
  y_m: number;
  role: 'Source' | 'Plume' | 'Sentinel' | 'Background';
  meanConcUgL: number;
  cov: number; // coefficient of variation
  trendSlopePctYr: number; // negative = decreasing
  currentEventsPerYr: number; // 4 = quarterly, 2 = semi-annual, 1 = annual
}

export interface LtmoWellRecommendation extends LtmoWellRecord {
  spatialRedundancyPct: number; // 0-100 (high = nearby wells predict this well closely)
  recommendedAction: 'Retain (Critical)' | 'Reduce Frequency' | 'Candidate for Drop';
  recommendedEventsPerYr: number;
  annualSavings: number;
}

export interface LtmoResult {
  wells: LtmoWellRecommendation[];
  currentAnnualCost: number;
  optimizedAnnualCost: number;
  tenYearCostSavings: number;
  savingsPct: number;
  wellsToDropCount: number;
  frequencyReducedCount: number;
  annualCarbonSavedTco2e: number;
}

export function getDefaultLtmoWells(site: BenchmarkSite): LtmoWellRecord[] {
  const c = Math.max(10, site.baseGwCriterion);
  return [
    { id: 'w1', wellId: 'MW-01', x_m: 10, y_m: 60, role: 'Background', meanConcUgL: c * 0.15, cov: 0.18, trendSlopePctYr: -1, currentEventsPerYr: 4 },
    { id: 'w2', wellId: 'MW-02', x_m: 55, y_m: 65, role: 'Source', meanConcUgL: c * 14.5, cov: 0.62, trendSlopePctYr: -9, currentEventsPerYr: 4 },
    { id: 'w3', wellId: 'MW-03', x_m: 64, y_m: 58, role: 'Source', meanConcUgL: c * 13.8, cov: 0.22, trendSlopePctYr: -8, currentEventsPerYr: 4 },
    { id: 'w4', wellId: 'MW-04', x_m: 120, y_m: 62, role: 'Plume', meanConcUgL: c * 6.2, cov: 0.34, trendSlopePctYr: -11, currentEventsPerYr: 4 },
    { id: 'w5', wellId: 'MW-05', x_m: 132, y_m: 54, role: 'Plume', meanConcUgL: c * 5.9, cov: 0.21, trendSlopePctYr: -10, currentEventsPerYr: 4 },
    { id: 'w6', wellId: 'MW-06', x_m: 195, y_m: 78, role: 'Plume', meanConcUgL: c * 2.1, cov: 0.26, trendSlopePctYr: -6, currentEventsPerYr: 4 },
    { id: 'w7', wellId: 'MW-07', x_m: 205, y_m: 44, role: 'Plume', meanConcUgL: c * 1.9, cov: 0.19, trendSlopePctYr: -7, currentEventsPerYr: 4 },
    { id: 'w8', wellId: 'MW-08', x_m: 280, y_m: 60, role: 'Sentinel', meanConcUgL: c * 0.42, cov: 0.24, trendSlopePctYr: 2, currentEventsPerYr: 4 },
    { id: 'w9', wellId: 'MW-09', x_m: 292, y_m: 95, role: 'Sentinel', meanConcUgL: c * 0.12, cov: 0.14, trendSlopePctYr: -2, currentEventsPerYr: 2 },
  ];
}

export function computeLtmoOptimization(
  wells: LtmoWellRecord[],
  costPerSampleEvent: number,
  redundancyThresholdPct: number
): LtmoResult {
  const recs: LtmoWellRecommendation[] = wells.map((w, idx) => {
    // Inverse-distance leave-one-out spatial prediction error -> redundancy index
    let wSum = 0;
    let predSum = 0;
    let minDist = Infinity;
    wells.forEach((o, j) => {
      if (j === idx) return;
      const d = Math.hypot(w.x_m - o.x_m, w.y_m - o.y_m);
      if (d < minDist) minDist = d;
      const wt = 1 / Math.max(1, d * d);
      wSum += wt;
      predSum += wt * o.meanConcUgL;
    });
    const predConc = wSum > 0 ? predSum / wSum : w.meanConcUgL;
    const relErr = Math.abs(predConc - w.meanConcUgL) / Math.max(1, w.meanConcUgL);
    const distScore = Math.exp(-minDist / 55);
    const spatialRedundancyPct = Math.min(98, Math.max(5, Math.round((1 - Math.min(1, relErr)) * 55 + distScore * 45)));

    let recommendedAction: LtmoWellRecommendation['recommendedAction'] = 'Retain (Critical)';
    let recommendedEventsPerYr = w.currentEventsPerYr;

    if (w.role !== 'Sentinel' && spatialRedundancyPct >= redundancyThresholdPct && w.cov < 0.3) {
      recommendedAction = 'Candidate for Drop';
      recommendedEventsPerYr = 0;
    } else if (w.role === 'Sentinel' && w.trendSlopePctYr > 0) {
      recommendedAction = 'Retain (Critical)';
      recommendedEventsPerYr = Math.max(2, w.currentEventsPerYr);
    } else if (w.cov <= 0.3 && w.trendSlopePctYr <= -5) {
      recommendedAction = 'Reduce Frequency';
      recommendedEventsPerYr = Math.max(1, Math.min(2, Math.floor(w.currentEventsPerYr / 2)));
    } else if (w.role === 'Background' && w.cov < 0.25) {
      recommendedAction = 'Reduce Frequency';
      recommendedEventsPerYr = 1;
    }

    const annualSavings = Math.max(0, (w.currentEventsPerYr - recommendedEventsPerYr) * costPerSampleEvent);

    return {
      ...w,
      spatialRedundancyPct,
      recommendedAction,
      recommendedEventsPerYr,
      annualSavings: Math.round(annualSavings),
    };
  });

  const currentAnnualCost = recs.reduce((acc, w) => acc + w.currentEventsPerYr * costPerSampleEvent, 0);
  const optimizedAnnualCost = recs.reduce((acc, w) => acc + w.recommendedEventsPerYr * costPerSampleEvent, 0);
  const annualSav = currentAnnualCost - optimizedAnnualCost;
  const droppedEvents = recs.reduce((acc, w) => acc + (w.currentEventsPerYr - w.recommendedEventsPerYr), 0);

  return {
    wells: recs,
    currentAnnualCost: Math.round(currentAnnualCost),
    optimizedAnnualCost: Math.round(optimizedAnnualCost),
    tenYearCostSavings: Math.round(annualSav * 10),
    savingsPct: Number(((annualSav / Math.max(1, currentAnnualCost)) * 100).toFixed(1)),
    wellsToDropCount: recs.filter((w) => w.recommendedAction === 'Candidate for Drop').length,
    frequencyReducedCount: recs.filter((w) => w.recommendedAction === 'Reduce Frequency').length,
    annualCarbonSavedTco2e: Number((droppedEvents * 0.085).toFixed(2)),
  };
}

/* ============================================================================
 * 3. MULTI-WELL POTENTIOMETRIC CONTOUR & HYDRAULIC GRADIENT TRIANGULATOR
 * ========================================================================== */

export interface WellHeadObservation {
  id: string;
  wellId: string;
  eastingM: number; // X (m)
  northingM: number; // Y (m)
  tocElevM: number; // Top of Casing elevation (m AHD / m NAVD88)
  dtwM: number; // Depth to Water (m bTOC)
}

export interface PotentiometricResult {
  observations: (WellHeadObservation & { headM: number; fittedHeadM: number; residualM: number })[];
  planeA_dhdx: number;
  planeB_dhdy: number;
  planeC: number;
  gradientMagnitude: number; // i (m/m)
  flowBearingDeg: number; // Azimuth clockwise from North (0-360 deg)
  compassDirection: string;
  planarityR2: number;
  seepageVelocityMDay: number;
  minHeadM: number;
  maxHeadM: number;
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

export function getDefaultWellHeads(site: BenchmarkSite): WellHeadObservation[] {
  const s = site.code;
  return [
    { id: 'gh-1', wellId: `${s}-MW01`, eastingM: 120, northingM: 340, tocElevM: 28.45, dtwM: 4.12 },
    { id: 'gh-2', wellId: `${s}-MW02`, eastingM: 215, northingM: 310, tocElevM: 27.92, dtwM: 4.38 },
    { id: 'gh-3', wellId: `${s}-MW03`, eastingM: 165, northingM: 225, tocElevM: 27.60, dtwM: 4.28 },
    { id: 'gh-4', wellId: `${s}-MW04`, eastingM: 295, northingM: 245, tocElevM: 26.88, dtwM: 4.46 },
    { id: 'gh-5', wellId: `${s}-MW05`, eastingM: 250, northingM: 155, tocElevM: 26.55, dtwM: 4.26 },
    { id: 'gh-6', wellId: `${s}-MW06`, eastingM: 385, northingM: 170, tocElevM: 25.90, dtwM: 4.62 },
  ];
}

function solve3x3(M: number[][], rhs: number[]): [number, number, number] {
  const a = M.map((r, i) => [...r, rhs[i]]);
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let r = col + 1; r < 3; r++) {
      if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    }
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const div = Math.abs(a[col][col]) < 1e-12 ? 1e-12 : a[col][col];
    for (let j = col; j < 4; j++) a[col][j] /= div;
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const f = a[r][col];
      for (let j = col; j < 4; j++) a[r][j] -= f * a[col][j];
    }
  }
  return [a[0][3], a[1][3], a[2][3]];
}

export function computeHydraulicGradient(
  obs: WellHeadObservation[],
  kMDay = 4.5,
  porosity = 0.28
): PotentiometricResult {
  const pts = obs.map((o) => ({ ...o, headM: Number((o.tocElevM - o.dtwM).toFixed(3)) }));
  const n = Math.max(1, pts.length);

  // OLS fit: h(x,y) = a*x + b*y + c
  let sxx = 0,
    sxy = 0,
    sx = 0,
    syy = 0,
    sy = 0,
    sxh = 0,
    syh = 0,
    sh = 0;
  for (const p of pts) {
    sxx += p.eastingM * p.eastingM;
    sxy += p.eastingM * p.northingM;
    sx += p.eastingM;
    syy += p.northingM * p.northingM;
    sy += p.northingM;
    sxh += p.eastingM * p.headM;
    syh += p.northingM * p.headM;
    sh += p.headM;
  }

  const [a, b, c] = solve3x3(
    [
      [sxx, sxy, sx],
      [sxy, syy, sy],
      [sx, sy, n],
    ],
    [sxh, syh, sh]
  );

  // Hydraulic gradient points downhill: -grad(h) = (-a, -b)
  const gradMag = Math.hypot(a, b);
  const flowVx = -a;
  const flowVy = -b;
  // Azimuth clockwise from North (+Y): atan2(East, North)
  let bearing = (Math.atan2(flowVx, flowVy) * 180) / Math.PI;
  if (bearing < 0) bearing += 360;

  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const compassDirection = dirs[Math.round(bearing / 22.5) % 16];

  const meanH = sh / n;
  let ssRes = 0;
  let ssTot = 0;
  const evaluated = pts.map((p) => {
    const fit = a * p.eastingM + b * p.northingM + c;
    const res = p.headM - fit;
    ssRes += res * res;
    ssTot += (p.headM - meanH) ** 2;
    return {
      ...p,
      fittedHeadM: Number(fit.toFixed(3)),
      residualM: Number(res.toFixed(3)),
    };
  });

  const planarityR2 = ssTot > 1e-9 ? Math.max(0, 1 - ssRes / ssTot) : 1;
  const seepageVelocityMDay = (kMDay * gradMag) / Math.max(0.05, porosity);

  const xs = pts.map((p) => p.eastingM);
  const ys = pts.map((p) => p.northingM);
  const hs = pts.map((p) => p.headM);

  return {
    observations: evaluated,
    planeA_dhdx: a,
    planeB_dhdy: b,
    planeC: c,
    gradientMagnitude: Number(gradMag.toFixed(5)),
    flowBearingDeg: Number(bearing.toFixed(1)),
    compassDirection,
    planarityR2: Number(planarityR2.toFixed(4)),
    seepageVelocityMDay: Number(seepageVelocityMDay.toFixed(3)),
    minHeadM: Math.min(...hs),
    maxHeadM: Math.max(...hs),
    bounds: {
      minX: Math.min(...xs) - 35,
      maxX: Math.max(...xs) + 35,
      minY: Math.min(...ys) - 35,
      maxY: Math.max(...ys) + 35,
    },
  };
}

/* ============================================================================
 * 4. ECOLOGICAL RISK ASSESSMENT (ERA) SSD HC5 & SEDIMENT EqP STUDIO
 * ========================================================================== */

export interface EcoSpeciesPoint {
  id: string;
  species: string;
  taxon: 'Fish' | 'Invertebrate' | 'Algae' | 'Amphibian';
  chronicEc10UgL: number;
}

export interface EraParams {
  speciesData: EcoSpeciesPoint[];
  surfaceWaterConcUgL: number;
  sedimentConcMgKg: number;
  sedimentTocFraction: number; // e.g. 0.025 (2.5% TOC)
  kocLKg: number;
  bcfLKg: number; // Bioconcentration factor fish/water
  avianTrvMgKgDay: number; // Toxicity Reference Value (mg/kg-bw/day)
  fishIngestionKgPerKgBwDay: number; // e.g. 0.18 kg/kg-bw/day (kingfisher/heron)
}

export interface EraResult {
  muLog10: number;
  sigmaLog10: number;
  hc5UgL: number; // 5th percentile Hazardous Concentration (95% species protection)
  hc10UgL: number;
  hc50UgL: number;
  aquaticHq: number; // surfaceWater / HC5
  sedimentPorewaterUgL: number; // EqP C_pw = C_sed / (f_oc * K_oc) * 1000
  sedimentEqpHq: number;
  fishTissueMgKg: number;
  avianDoseMgKgDay: number;
  avianFoodWebHq: number;
  rankedSpecies: (EcoSpeciesPoint & { empiricalPafPct: number })[];
  ssdCurve: { concUgL: number; log10C: number; pafPct: number }[];
}

function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

export function getDefaultEraParams(site: BenchmarkSite): EraParams {
  const base = Math.max(2, site.baseGwCriterion * 0.6);
  return {
    speciesData: [
      { id: 'sp1', species: 'Daphnia magna', taxon: 'Invertebrate', chronicEc10UgL: Number((base * 1.4).toFixed(1)) },
      { id: 'sp2', species: 'Ceriodaphnia dubia', taxon: 'Invertebrate', chronicEc10UgL: Number((base * 0.85).toFixed(1)) },
      { id: 'sp3', species: 'Chironomus tentans', taxon: 'Invertebrate', chronicEc10UgL: Number((base * 2.1).toFixed(1)) },
      { id: 'sp4', species: 'Oncorhynchus mykiss', taxon: 'Fish', chronicEc10UgL: Number((base * 3.8).toFixed(1)) },
      { id: 'sp5', species: 'Pimephales promelas', taxon: 'Fish', chronicEc10UgL: Number((base * 5.2).toFixed(1)) },
      { id: 'sp6', species: 'Pseudokirchneriella subcapitata', taxon: 'Algae', chronicEc10UgL: Number((base * 8.4).toFixed(1)) },
      { id: 'sp7', species: 'Xenopus laevis', taxon: 'Amphibian', chronicEc10UgL: Number((base * 2.9).toFixed(1)) },
      { id: 'sp8', species: 'Hyalella azteca', taxon: 'Invertebrate', chronicEc10UgL: Number((base * 1.15).toFixed(1)) },
    ],
    surfaceWaterConcUgL: Number((base * 0.92).toFixed(2)),
    sedimentConcMgKg: 0.35,
    sedimentTocFraction: 0.024,
    kocLKg: 540,
    bcfLKg: 850,
    avianTrvMgKgDay: 0.25,
    fishIngestionKgPerKgBwDay: 0.16,
  };
}

export function computeEraAssessment(p: EraParams): EraResult {
  const valid = [...p.speciesData]
    .filter((s) => s.chronicEc10UgL > 0)
    .sort((a, b) => a.chronicEc10UgL - b.chronicEc10UgL);
  const n = Math.max(2, valid.length);
  const logs = valid.map((s) => Math.log10(s.chronicEc10UgL));
  const mu = logs.reduce((a, b) => a + b, 0) / n;
  const variance = logs.reduce((a, x) => a + (x - mu) ** 2, 0) / Math.max(1, n - 1);
  const sigma = Math.max(0.08, Math.sqrt(variance));

  // z_0.05 = -1.64485, z_0.10 = -1.28155
  const hc5 = Math.pow(10, mu - 1.64485 * sigma);
  const hc10 = Math.pow(10, mu - 1.28155 * sigma);
  const hc50 = Math.pow(10, mu);

  // Sediment EqP porewater concentration: C_pw (mg/L) = C_sed / (f_oc * K_oc) -> * 1000 ug/L
  const sedimentPorewaterUgL =
    (p.sedimentConcMgKg / Math.max(0.01, p.sedimentTocFraction * p.kocLKg)) * 1000;

  // Aquatic & Sediment EqP HQs against HC5
  const aquaticHq = p.surfaceWaterConcUgL / Math.max(1e-4, hc5);
  const sedimentEqpHq = sedimentPorewaterUgL / Math.max(1e-4, hc5);

  // Food-web avian bioaccumulation: C_fish (mg/kg) = (C_sw_ugL / 1000) * BCF
  const fishTissueMgKg = (p.surfaceWaterConcUgL / 1000) * p.bcfLKg;
  const avianDoseMgKgDay = fishTissueMgKg * p.fishIngestionKgPerKgBwDay;
  const avianFoodWebHq = avianDoseMgKgDay / Math.max(1e-4, p.avianTrvMgKgDay);

  const rankedSpecies = valid.map((sp, i) => ({
    ...sp,
    empiricalPafPct: Number((((i + 0.5) / n) * 100).toFixed(1)),
  }));

  const minLog = mu - 2.6 * sigma;
  const maxLog = mu + 2.6 * sigma;
  const ssdCurve: { concUgL: number; log10C: number; pafPct: number }[] = [];
  for (let i = 0; i <= 40; i++) {
    const lc = minLog + (i / 40) * (maxLog - minLog);
    const z = (lc - mu) / sigma;
    ssdCurve.push({
      log10C: Number(lc.toFixed(3)),
      concUgL: Number(Math.pow(10, lc).toFixed(3)),
      pafPct: Number((normalCdf(z) * 100).toFixed(2)),
    });
  }

  return {
    muLog10: Number(mu.toFixed(3)),
    sigmaLog10: Number(sigma.toFixed(3)),
    hc5UgL: Number(hc5.toFixed(3)),
    hc10UgL: Number(hc10.toFixed(3)),
    hc50UgL: Number(hc50.toFixed(3)),
    aquaticHq: Number(aquaticHq.toFixed(2)),
    sedimentPorewaterUgL: Number(sedimentPorewaterUgL.toFixed(3)),
    sedimentEqpHq: Number(sedimentEqpHq.toFixed(2)),
    fishTissueMgKg: Number(fishTissueMgKg.toFixed(3)),
    avianDoseMgKgDay: Number(avianDoseMgKgDay.toFixed(4)),
    avianFoodWebHq: Number(avianFoodWebHq.toFixed(2)),
    rankedSpecies,
    ssdCurve,
  };
}

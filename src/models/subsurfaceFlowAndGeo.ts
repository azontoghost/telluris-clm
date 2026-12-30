import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

/* ============================================================================
 * 1. 2D FINITE-DIFFERENCE GROUNDWATER FLOW & ADVECTION-DISPERSION SANDBOX
 *    (Steady-State SOR Head Solver + Explicit Upwind Transport + Slurry Wall)
 * ========================================================================== */

export interface SandboxWell {
  id: string;
  label: string;
  gx: number; // 1 .. nx-2
  gy: number; // 1 .. ny-2
  rateM3Day: number; // negative = pumping, positive = injection
}

export interface Flow2DParams {
  nx: number;
  ny: number;
  cellSizeM: number;
  kMDay: number;
  aquiferThicknessM: number;
  porosity: number;
  regionalGradient: number;
  rechargeMmYr: number;
  sourceConcUgL: number;
  mclUgL: number;
  longitudinalDispM: number;
  transverseDispM: number;
  retardationR: number;
  decayRateYr: number;
  simTimeDays: number;
  slurryWallEnabled: boolean;
  slurryWallCol: number;
  slurryWallRowStart: number;
  slurryWallRowEnd: number;
  slurryWallKMDay: number;
  wells: SandboxWell[];
}

export interface Flow2DResult {
  nx: number;
  ny: number;
  cellSizeM: number;
  head: number[][]; // [y][x] m
  conc: number[][]; // [y][x] ug/L
  vx: number[][]; // [y][x] m/d seepage velocity
  vy: number[][]; // [y][x] m/d seepage velocity
  minHeadM: number;
  maxHeadM: number;
  maxDrawdownM: number;
  maxConcUgL: number;
  captureEfficiencyPct: number;
  downgradientFluxGDay: number;
  baselineFluxGDay: number;
  plumeAreaM2: number;
  totalPumpingM3Day: number;
  meanVelocityMDay: number;
  slurryMask: boolean[][];
}

export function getDefaultFlow2DParams(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  coupledK?: number | null,
  coupledGradientI?: number | null
): Flow2DParams {
  const mcl = Math.max(0.1, Number((site.baseGwCriterion * jurisdiction.gwThresholdMultiplier).toFixed(3)));
  return {
    nx: 26,
    ny: 16,
    cellSizeM: 12,
    kMDay: coupledK ?? 6.5,
    aquiferThicknessM: 9.0,
    porosity: 0.28,
    regionalGradient: coupledGradientI ?? 0.0085,
    rechargeMmYr: 120,
    sourceConcUgL: Math.max(25, Math.round(mcl * 40)),
    mclUgL: mcl,
    longitudinalDispM: 8.5,
    transverseDispM: 1.8,
    retardationR: 1.35,
    decayRateYr: 0.08,
    simTimeDays: 1460, // 4 years
    slurryWallEnabled: false,
    slurryWallCol: 14,
    slurryWallRowStart: 4,
    slurryWallRowEnd: 11,
    slurryWallKMDay: 0.005,
    wells: [
      { id: 'ew1', label: 'EW-1', gx: 17, gy: 7, rateM3Day: -65 },
      { id: 'ew2', label: 'EW-2', gx: 17, gy: 10, rateM3Day: -55 },
      { id: 'iw1', label: 'IW-1', gx: 22, gy: 8, rateM3Day: 35 },
    ],
  };
}

function solveSteadyHead(
  nx: number,
  ny: number,
  dx: number,
  kGrid: number[][],
  b: number,
  hLeft: number,
  hRight: number,
  rechargeMDay: number,
  wells: SandboxWell[]
): number[][] {
  const h: number[][] = Array.from({ length: ny }, () =>
    Array.from({ length: nx }, (_, x) => hLeft + ((hRight - hLeft) * x) / (nx - 1))
  );
  const wellGrid: number[][] = Array.from({ length: ny }, () => Array(nx).fill(0));
  for (const w of wells) {
    const gx = Math.max(1, Math.min(nx - 2, Math.round(w.gx)));
    const gy = Math.max(1, Math.min(ny - 2, Math.round(w.gy)));
    wellGrid[gy][gx] += w.rateM3Day;
  }

  const omega = 1.62;
  const maxIter = 220;
  for (let iter = 0; iter < maxIter; iter++) {
    let maxDiff = 0;
    for (let y = 0; y < ny; y++) {
      h[y][0] = hLeft;
      h[y][nx - 1] = hRight;
    }
    for (let y = 0; y < ny; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const kC = kGrid[y][x];
        const tE = (2 * kC * kGrid[y][x + 1]) / (kC + kGrid[y][x + 1]) * b;
        const tW = (2 * kC * kGrid[y][x - 1]) / (kC + kGrid[y][x - 1]) * b;
        const tN = y > 0 ? ((2 * kC * kGrid[y - 1][x]) / (kC + kGrid[y - 1][x])) * b : 0;
        const tS = y < ny - 1 ? ((2 * kC * kGrid[y + 1][x]) / (kC + kGrid[y + 1][x])) * b : 0;
        const denom = tE + tW + tN + tS;
        if (denom <= 1e-12) continue;
        const rhs =
          tE * h[y][x + 1] +
          tW * h[y][x - 1] +
          (y > 0 ? tN * h[y - 1][x] : 0) +
          (y < ny - 1 ? tS * h[y + 1][x] : 0) +
          rechargeMDay * dx * dx +
          wellGrid[y][x];
        const hNew = rhs / denom;
        const updated = h[y][x] + omega * (hNew - h[y][x]);
        const diff = Math.abs(updated - h[y][x]);
        if (diff > maxDiff) maxDiff = diff;
        h[y][x] = updated;
      }
    }
    if (maxDiff < 1e-4) break;
  }
  return h;
}

export function computeFlow2DSandbox(p: Flow2DParams): Flow2DResult {
  const { nx, ny, cellSizeM: dx, kMDay, aquiferThicknessM: b, porosity } = p;
  const domainLenM = (nx - 1) * dx;
  const hRight = 20.0;
  const hLeft = hRight + p.regionalGradient * domainLenM;
  const rechargeMDay = p.rechargeMmYr / (1000 * 365.25);

  const slurryMask: boolean[][] = Array.from({ length: ny }, (_, y) =>
    Array.from({ length: nx }, (_, x) =>
      p.slurryWallEnabled &&
      x === p.slurryWallCol &&
      y >= Math.min(p.slurryWallRowStart, p.slurryWallRowEnd) &&
      y <= Math.max(p.slurryWallRowStart, p.slurryWallRowEnd)
    )
  );

  const kGrid: number[][] = Array.from({ length: ny }, (_, y) =>
    Array.from({ length: nx }, (_, x) => (slurryMask[y][x] ? p.slurryWallKMDay : kMDay))
  );

  // Baseline unmitigated head for drawdown & flux comparison
  const hBase = solveSteadyHead(
    nx,
    ny,
    dx,
    Array.from({ length: ny }, () => Array(nx).fill(kMDay)),
    b,
    hLeft,
    hRight,
    rechargeMDay,
    []
  );

  const head = solveSteadyHead(nx, ny, dx, kGrid, b, hLeft, hRight, rechargeMDay, p.wells);

  const vx: number[][] = Array.from({ length: ny }, () => Array(nx).fill(0));
  const vy: number[][] = Array.from({ length: ny }, () => Array(nx).fill(0));

  let minHeadM = Infinity;
  let maxHeadM = -Infinity;
  let maxDrawdownM = 0;
  let velSum = 0;
  let velCount = 0;

  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      minHeadM = Math.min(minHeadM, head[y][x]);
      maxHeadM = Math.max(maxHeadM, head[y][x]);
      maxDrawdownM = Math.max(maxDrawdownM, hBase[y][x] - head[y][x]);

      const dhdx =
        x === 0
          ? (head[y][1] - head[y][0]) / dx
          : x === nx - 1
          ? (head[y][nx - 1] - head[y][nx - 2]) / dx
          : (head[y][x + 1] - head[y][x - 1]) / (2 * dx);
      const dhdy =
        y === 0
          ? (head[1][x] - head[0][x]) / dx
          : y === ny - 1
          ? (head[ny - 1][x] - head[ny - 2][x]) / dx
          : (head[y + 1][x] - head[y - 1][x]) / (2 * dx);

      const kEff = kGrid[y][x];
      vx[y][x] = -(kEff / porosity) * dhdx;
      vy[y][x] = -(kEff / porosity) * dhdy;
      velSum += Math.hypot(vx[y][x], vy[y][x]);
      velCount++;
    }
  }

  // Run explicit upwind advection-dispersion-decay transport
  const runTransport = (vX: number[][], vY: number[][], wellsList: SandboxWell[]) => {
    const c: number[][] = Array.from({ length: ny }, () => Array(nx).fill(0));
    const cNext: number[][] = Array.from({ length: ny }, () => Array(nx).fill(0));
    const srcX = 4;
    const srcY0 = Math.floor(ny / 2) - 2;
    const srcY1 = Math.floor(ny / 2) + 1;

    const pumpMask: number[][] = Array.from({ length: ny }, () => Array(nx).fill(0));
    for (const w of wellsList) {
      if (w.rateM3Day < 0) {
        const gx = Math.max(1, Math.min(nx - 2, Math.round(w.gx)));
        const gy = Math.max(1, Math.min(ny - 2, Math.round(w.gy)));
        pumpMask[gy][gx] += Math.abs(w.rateM3Day);
      }
    }

    let maxV = 0.05;
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        maxV = Math.max(maxV, Math.abs(vX[y][x]) + Math.abs(vY[y][x]));
      }
    }
    const maxDisp = Math.max(0.02, p.longitudinalDispM * maxV);
    const dtAdv = (0.42 * dx * p.retardationR) / maxV;
    const dtDisp = (0.22 * dx * dx * p.retardationR) / maxDisp;
    const dt = Math.min(30, Math.max(0.4, Math.min(dtAdv, dtDisp)));
    const steps = Math.min(260, Math.max(15, Math.round(p.simTimeDays / dt)));
    const effDt = p.simTimeDays / steps;
    const lamDay = p.decayRateYr / 365.25;
    const cellVolM3 = dx * dx * b * porosity;

    for (let s = 0; s < steps; s++) {
      for (let y = srcY0; y <= srcY1; y++) {
        c[y][srcX] = p.sourceConcUgL;
        c[y][srcX + 1] = Math.max(c[y][srcX + 1], p.sourceConcUgL * 0.85);
      }

      for (let y = 0; y < ny; y++) {
        for (let x = 1; x < nx; x++) {
          const u = vX[y][x] / p.retardationR;
          const v = vY[y][x] / p.retardationR;
          const speed = Math.hypot(u, v);
          const dxx = (p.longitudinalDispM * Math.abs(u) + p.transverseDispM * Math.abs(v)) / p.retardationR + 0.02;
          const dyy = (p.transverseDispM * Math.abs(u) + p.longitudinalDispM * Math.abs(v)) / p.retardationR + 0.02;

          const cC = c[y][x];
          const cW = c[y][Math.max(0, x - 1)];
          const cE = c[y][Math.min(nx - 1, x + 1)];
          const cN = c[Math.max(0, y - 1)][x];
          const cS = c[Math.min(ny - 1, y + 1)][x];

          const advX = u >= 0 ? (u * (cC - cW)) / dx : (u * (cE - cC)) / dx;
          const advY = v >= 0 ? (v * (cC - cN)) / dx : (v * (cS - cC)) / dx;
          const dispX = (dxx * (cE - 2 * cC + cW)) / (dx * dx);
          const dispY = (dyy * (cS - 2 * cC + cN)) / (dx * dx);
          const sink = (pumpMask[y][x] / Math.max(1, cellVolM3)) * cC;
          const decay = lamDay * cC;

          const nextVal = cC + effDt * (-advX - advY + dispX + dispY - sink - decay);
          cNext[y][x] = Math.max(0, Math.min(p.sourceConcUgL, Number.isFinite(nextVal) ? nextVal : 0));
          void speed;
        }
        cNext[y][0] = 0;
      }

      for (let y = 0; y < ny; y++) {
        for (let x = 0; x < nx; x++) {
          c[y][x] = cNext[y][x];
        }
      }
    }

    for (let y = srcY0; y <= srcY1; y++) {
      c[y][srcX] = p.sourceConcUgL;
    }

    // Downgradient boundary mass flux at x = nx - 2 (g/day)
    let fluxGDay = 0;
    const col = nx - 2;
    for (let y = 0; y < ny; y++) {
      const darcyX = Math.max(0, vX[y][col] * porosity);
      // ug/L = mg/m3 = 1e-3 g/m3
      fluxGDay += c[y][col] * 1e-3 * darcyX * dx * b;
    }
    return { c, fluxGDay };
  };

  // Baseline velocity for unmitigated flux reference
  const vBaseX: number[][] = Array.from({ length: ny }, (_, y) =>
    Array.from({ length: nx }, (_, x) => {
      const dhdx =
        x === 0
          ? (hBase[y][1] - hBase[y][0]) / dx
          : x === nx - 1
          ? (hBase[y][nx - 1] - hBase[y][nx - 2]) / dx
          : (hBase[y][x + 1] - hBase[y][x - 1]) / (2 * dx);
      return -(kMDay / porosity) * dhdx;
    })
  );
  const vBaseY: number[][] = Array.from({ length: ny }, () => Array(nx).fill(0));

  const baseline = runTransport(vBaseX, vBaseY, []);
  const active = runTransport(vx, vy, p.wells);

  let plumeCells = 0;
  let maxConcUgL = 0;
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      if (active.c[y][x] >= p.mclUgL) plumeCells++;
      if (active.c[y][x] > maxConcUgL) maxConcUgL = active.c[y][x];
    }
  }

  const captureEfficiencyPct =
    baseline.fluxGDay > 1e-6
      ? Math.max(0, Math.min(100, ((baseline.fluxGDay - active.fluxGDay) / baseline.fluxGDay) * 100))
      : p.wells.some((w) => w.rateM3Day < 0) || p.slurryWallEnabled
      ? 92
      : 0;

  const totalPumpingM3Day = p.wells
    .filter((w) => w.rateM3Day < 0)
    .reduce((acc, w) => acc + Math.abs(w.rateM3Day), 0);

  return {
    nx,
    ny,
    cellSizeM: dx,
    head,
    conc: active.c,
    vx,
    vy,
    minHeadM,
    maxHeadM,
    maxDrawdownM,
    maxConcUgL,
    captureEfficiencyPct,
    downgradientFluxGDay: active.fluxGDay,
    baselineFluxGDay: baseline.fluxGDay,
    plumeAreaM2: plumeCells * dx * dx,
    totalPumpingM3Day,
    meanVelocityMDay: velCount > 0 ? velSum / velCount : 0,
    slurryMask,
  };
}

/* ============================================================================
 * 2. EXCAVATION DEWATERING & EARTHWORKS GEOTECHNICAL SOLVER
 *    (Dupuit-Thiem + Sichardt + Terzaghi 1D Settlement + Cut-Fill Haulage)
 * ========================================================================== */

export interface DewateringGeotechParams {
  excavationLengthM: number;
  excavationWidthM: number;
  excavationDepthM: number;
  batterSlopeHPerV: number; // 0 = sheet-pile vertical, 1 = 1H:1V
  initialWaterTableDepthM: number;
  aquiferBaseDepthM: number;
  kMDay: number;
  sheetPileCutoffPct: number; // 0..90% inflow reduction from toe embedment
  clayLayerThicknessM: number;
  compressionIndexCc: number;
  initialVoidRatioE0: number;
  adjacentBldgDistM: number;
  swellFactor: number; // bank to loose e.g. 1.25
  truckCapacityM3: number;
  haulCostPerM3: number;
  disposalRatePerTonne: number;
  soilDensityTM3: number;
}

export interface DewateringGeotechResult {
  equivalentRadiusM: number;
  requiredDrawdownM: number;
  sichardtRadiusM: number;
  unmitigatedInflowM3Day: number;
  designInflowM3Day: number;
  wellpointCount: number;
  vacuumPumpKw: number;
  drawdownAtBldgM: number;
  effectiveStressIncreaseKpa: number;
  settlementMm: number;
  angularDistortionRatio: number; // 1 : N
  settlementStatus: 'Safe (< 15 mm)' | 'Monitor (15–30 mm)' | 'Underpinning Risk (> 30 mm)';
  bankVolumeM3: number;
  looseVolumeM3: number;
  excavatedTonnes: number;
  truckLoads: number;
  earthworksAndDisposalCost: number;
  drawdownProfile: { distM: number; drawdownM: number; settlementMm: number }[];
}

export function getDefaultDewateringParams(
  site: BenchmarkSite,
  coupledK?: number | null
): DewateringGeotechParams {
  return {
    excavationLengthM: 42,
    excavationWidthM: 24,
    excavationDepthM: 5.5,
    batterSlopeHPerV: 0.75,
    initialWaterTableDepthM: 2.2,
    aquiferBaseDepthM: 14.0,
    kMDay: coupledK ?? 5.5,
    sheetPileCutoffPct: 45,
    clayLayerThicknessM: 3.2,
    compressionIndexCc: 0.18,
    initialVoidRatioE0: 0.85,
    adjacentBldgDistM: 22,
    swellFactor: 1.26,
    truckCapacityM3: 18,
    haulCostPerM3: 48,
    disposalRatePerTonne: 145,
    soilDensityTM3: 1.78,
  };
}

export function computeDewateringGeotech(p: DewateringGeotechParams): DewateringGeotechResult {
  const areaBase = p.excavationLengthM * p.excavationWidthM;
  const rEq = Math.sqrt(areaBase / Math.PI);
  const H0 = Math.max(1.5, p.aquiferBaseDepthM - p.initialWaterTableDepthM);
  const targetGwDepth = p.excavationDepthM + 0.8; // 0.8 m below base
  const requiredDrawdownM = Math.max(0.2, targetGwDepth - p.initialWaterTableDepthM);
  const hw = Math.max(0.5, H0 - requiredDrawdownM);

  const kMSec = p.kMDay / 86400;
  const sichardtRadiusM = Math.max(rEq + 25, 3000 * requiredDrawdownM * Math.sqrt(kMSec));

  // Dupuit-Thiem unconfined flow into equivalent circular excavation
  const unmitigatedInflowM3Day =
    (Math.PI * p.kMDay * (H0 * H0 - hw * hw)) / Math.log(Math.max(1.2, sichardtRadiusM / rEq));
  const designInflowM3Day = unmitigatedInflowM3Day * (1 - p.sheetPileCutoffPct / 100);

  const perimeterM = 2 * (p.excavationLengthM + p.excavationWidthM);
  const wellpointCount = Math.max(6, Math.ceil(perimeterM / 2.2));
  const headLossM = requiredDrawdownM + 8.5;
  const vacuumPumpKw = Math.max(4.5, ((designInflowM3Day / 86400) * 9.81 * headLossM) / 0.52);

  // Thiem drawdown vs distance from excavation edge
  const calcDrawdownAtDist = (distFromEdgeM: number) => {
    const r = rEq + Math.max(0, distFromEdgeM);
    if (r >= sichardtRadiusM) return 0;
    const ratio = Math.log(sichardtRadiusM / r) / Math.log(Math.max(1.2, sichardtRadiusM / rEq));
    return Math.max(0, requiredDrawdownM * ratio * (1 - 0.35 * (p.sheetPileCutoffPct / 100)));
  };

  const sigma0Kpa = Math.max(30, 18 * (p.initialWaterTableDepthM + p.clayLayerThicknessM * 0.5));
  const calcSettlementMm = (ddM: number) => {
    const dSigma = 9.81 * ddM;
    const dhM =
      ((p.compressionIndexCc * p.clayLayerThicknessM) / (1 + p.initialVoidRatioE0)) *
      Math.log10((sigma0Kpa + dSigma) / sigma0Kpa);
    return Math.max(0, dhM * 1000);
  };

  const drawdownAtBldgM = calcDrawdownAtDist(p.adjacentBldgDistM);
  const effectiveStressIncreaseKpa = 9.81 * drawdownAtBldgM;
  const settlementMm = calcSettlementMm(drawdownAtBldgM);
  const settlementNear = calcSettlementMm(calcDrawdownAtDist(Math.max(2, p.adjacentBldgDistM - 8)));
  const diffMm = Math.abs(settlementNear - settlementMm);
  const angularDistortionRatio = diffMm > 0.1 ? Math.round(8000 / diffMm) : 9999;

  const settlementStatus: DewateringGeotechResult['settlementStatus'] =
    settlementMm > 30
      ? 'Underpinning Risk (> 30 mm)'
      : settlementMm > 15
      ? 'Monitor (15–30 mm)'
      : 'Safe (< 15 mm)';

  // Prismoidal cut-fill volume with side batter slope
  const topL = p.excavationLengthM + 2 * p.batterSlopeHPerV * p.excavationDepthM;
  const topW = p.excavationWidthM + 2 * p.batterSlopeHPerV * p.excavationDepthM;
  const areaTop = topL * topW;
  const midL = (p.excavationLengthM + topL) / 2;
  const midW = (p.excavationWidthM + topW) / 2;
  const areaMid = midL * midW;
  const bankVolumeM3 = (p.excavationDepthM / 6) * (areaBase + 4 * areaMid + areaTop);
  const looseVolumeM3 = bankVolumeM3 * p.swellFactor;
  const excavatedTonnes = bankVolumeM3 * p.soilDensityTM3;
  const truckLoads = Math.ceil(looseVolumeM3 / Math.max(5, p.truckCapacityM3));
  const earthworksAndDisposalCost =
    looseVolumeM3 * p.haulCostPerM3 + excavatedTonnes * p.disposalRatePerTonne;

  const drawdownProfile = [0, 5, 10, 15, 22, 30, 45, 65, 90, 120].map((distM) => {
    const dd = calcDrawdownAtDist(distM);
    return { distM, drawdownM: dd, settlementMm: calcSettlementMm(dd) };
  });

  return {
    equivalentRadiusM: rEq,
    requiredDrawdownM,
    sichardtRadiusM,
    unmitigatedInflowM3Day,
    designInflowM3Day,
    wellpointCount,
    vacuumPumpKw,
    drawdownAtBldgM,
    effectiveStressIncreaseKpa,
    settlementMm,
    angularDistortionRatio,
    settlementStatus,
    bankVolumeM3,
    looseVolumeM3,
    excavatedTonnes,
    truckLoads,
    earthworksAndDisposalCost,
    drawdownProfile,
  };
}

/* ============================================================================
 * 3. LANDFILL GAS (LandGEM), BAROMETRIC PUMPING & SUB-SLAB DEPRESSURIZATION
 * ========================================================================== */

export interface LandfillGasParams {
  wasteMassTonnes: number;
  fillDurationYears: number;
  decayConstantK_yr: number; // 0.04 CAA default, 0.05 wet
  potentialL0_m3Tonne: number; // 100-170 m3 CH4 / Mg
  methaneSharePct: number; // typically 50%
  barometricDropPa: number; // 1000-3500 Pa storm drop
  vadoseThicknessM: number;
  soilGasPermM2: number; // e.g., 1e-11 m2
  subSlabAreaM2: number;
  targetSubSlabVacuumPa: number;
  subSlabRoiM: number;
}

export interface LandfillGasResult {
  peakCh4M3Hr: number;
  peakTotalLfgM3Hr: number;
  peakYear: number;
  flareThermalMw: number;
  annualCo2eMitigatedTonnes: number;
  advectiveSoilGasFluxM3M2Day: number;
  predictedSubSlabCh4Pct: number;
  lelFractionPct: number; // % of 5% v/v LEL
  explosiveRiskStatus: 'Safe (< 10% LEL)' | 'Action Trigger (10–25% LEL)' | 'Explosive Hazard (> 25% LEL)';
  ssdSuctionPoints: number;
  ssdBlowerFlowM3Hr: number;
  ssdBlowerPowerKw: number;
  generationCurve: { year: number; ch4M3Hr: number; totalLfgM3Hr: number }[];
}

export function getDefaultLandfillGasParams(): LandfillGasParams {
  return {
    wasteMassTonnes: 420000,
    fillDurationYears: 12,
    decayConstantK_yr: 0.05,
    potentialL0_m3Tonne: 120,
    methaneSharePct: 50,
    barometricDropPa: 2200,
    vadoseThicknessM: 4.5,
    soilGasPermM2: 2.5e-11,
    subSlabAreaM2: 1850,
    targetSubSlabVacuumPa: 18,
    subSlabRoiM: 11.5,
  };
}

export function computeLandfillGasAndSsd(p: LandfillGasParams): LandfillGasResult {
  const annualAcceptance = p.wasteMassTonnes / Math.max(1, p.fillDurationYears);
  const ch4Frac = Math.max(0.25, Math.min(0.65, p.methaneSharePct / 100));
  const generationCurve: { year: number; ch4M3Hr: number; totalLfgM3Hr: number }[] = [];

  let peakCh4M3Hr = 0;
  let peakTotalLfgM3Hr = 0;
  let peakYear = p.fillDurationYears;

  for (let yr = 1; yr <= 40; yr++) {
    let ch4M3Yr = 0;
    const maxFillYr = Math.min(yr, p.fillDurationYears);
    for (let i = 0; i < maxFillYr; i++) {
      for (let sub = 0; sub < 10; sub++) {
        const age = yr - (i + sub * 0.1);
        if (age >= 0) {
          ch4M3Yr +=
            p.decayConstantK_yr *
            p.potentialL0_m3Tonne *
            (annualAcceptance / 10) *
            Math.exp(-p.decayConstantK_yr * age);
        }
      }
    }
    const ch4M3Hr = ch4M3Yr / 8760;
    const totalLfgM3Hr = ch4M3Hr / ch4Frac;
    generationCurve.push({ year: yr, ch4M3Hr, totalLfgM3Hr });
    if (ch4M3Hr > peakCh4M3Hr) {
      peakCh4M3Hr = ch4M3Hr;
      peakTotalLfgM3Hr = totalLfgM3Hr;
      peakYear = yr;
    }
  }

  // CH4 LHV ~ 35.8 MJ/m3 => 1 m3/hr = 0.00994 MW
  const flareThermalMw = peakCh4M3Hr * 0.00994;
  // CH4 density 0.668 kg/m3, GWP100 = 28, capture efficiency 75%
  const annualCo2eMitigatedTonnes = (peakCh4M3Hr * 8760 * 0.668 * 28 * 0.75) / 1000;

  // Barometric pumping Darcy gas flux: mu_g = 1.8e-5 Pa*s
  const muGas = 1.8e-5;
  const qGasMSec = (p.soilGasPermM2 / muGas) * (p.barometricDropPa / Math.max(0.5, p.vadoseThicknessM));
  const advectiveSoilGasFluxM3M2Day = qGasMSec * 86400;

  // Sub-slab methane screening based on barometric pumping flux vs aerobic oxidation & dilution
  const predictedSubSlabCh4Pct = Math.min(
    p.methaneSharePct,
    Math.max(0.08, 0.35 + advectiveSoilGasFluxM3M2Day * 0.85 * (p.methaneSharePct / 50))
  );
  const lelFractionPct = (predictedSubSlabCh4Pct / 5.0) * 100;
  const explosiveRiskStatus: LandfillGasResult['explosiveRiskStatus'] =
    lelFractionPct >= 25
      ? 'Explosive Hazard (> 25% LEL)'
      : lelFractionPct >= 10
      ? 'Action Trigger (10–25% LEL)'
      : 'Safe (< 10% LEL)';

  const areaPerPoint = Math.PI * p.subSlabRoiM * p.subSlabRoiM * 0.72; // overlap factor
  const ssdSuctionPoints = Math.max(2, Math.ceil(p.subSlabAreaM2 / Math.max(40, areaPerPoint)));
  const flowPerPointM3Hr = Math.max(35, 22 + p.targetSubSlabVacuumPa * 1.45);
  const ssdBlowerFlowM3Hr = ssdSuctionPoints * flowPerPointM3Hr;
  // Regenerative blower kW at ~1.8 kPa piping + sub-slab head
  const ssdBlowerPowerKw = Math.max(0.75, ((ssdBlowerFlowM3Hr / 3600) * (1800 + p.targetSubSlabVacuumPa * 20)) / (1000 * 0.48));

  return {
    peakCh4M3Hr,
    peakTotalLfgM3Hr,
    peakYear,
    flareThermalMw,
    annualCo2eMitigatedTonnes,
    advectiveSoilGasFluxM3M2Day,
    predictedSubSlabCh4Pct,
    lelFractionPct,
    explosiveRiskStatus,
    ssdSuctionPoints,
    ssdBlowerFlowM3Hr,
    ssdBlowerPowerKw,
    generationCurve,
  };
}

/* ============================================================================
 * 4. PLUME MASS FLUX TRANSECT INTEGRATOR & PFAS SAFF / SCWO DESTRUCTION
 * ========================================================================== */

export interface TransectPanel {
  id: string;
  wellLabel: string;
  widthM: number;
  thicknessM: number;
  kMDay: number;
  concUgL: number;
}

export interface MassFluxSaffParams {
  hydraulicGradientI: number;
  panels: TransectPanel[];
  saffFeedFlowM3Day: number;
  saffStages: number; // 1..4
  enrichmentFactor: number; // e.g. 2500x volume reduction
  influentPfosUgL: number;
  influentPfoaUgL: number;
  influentPfbaUgL: number;
  scwoEnergyKwhPerM3Conc: number; // ~280 kWh/m3 concentrate
  electricityRatePerKwh: number;
}

export interface MassFluxSaffResult {
  totalMassDischargeGDay: number;
  totalMassDischargeKgYr: number;
  totalGroundwaterFluxM3Day: number;
  fluxAveragedConcUgL: number;
  top20PctAreaFluxSharePct: number;
  panelOutputs: {
    id: string;
    wellLabel: string;
    areaM2: number;
    darcyFluxM3Day: number;
    massFluxGDay: number;
    sharePct: number;
  }[];
  saffEffluentPfosUgL: number;
  saffEffluentPfoaUgL: number;
  saffEffluentPfbaUgL: number;
  foamateConcentrateLDay: number;
  scwoEnergyKwhDay: number;
  scwoDestructionEffPct: number;
  causticNaohKgDay: number;
  unitTreatmentCostPerM3: number;
  annualOpexCost: number;
}

export function getDefaultMassFluxSaffParams(
  site: BenchmarkSite,
  coupledK?: number | null,
  coupledGradientI?: number | null
): MassFluxSaffParams {
  const baseK = coupledK ?? 6.2;
  const baseC = Math.max(5, site.baseGwCriterion * 14);
  return {
    hydraulicGradientI: coupledGradientI ?? 0.0085,
    panels: [
      { id: 'tp1', wellLabel: 'TR-1 (N Fringe)', widthM: 18, thicknessM: 6.0, kMDay: baseK * 0.55, concUgL: Number((baseC * 0.14).toFixed(2)) },
      { id: 'tp2', wellLabel: 'TR-2 (N Shoulder)', widthM: 16, thicknessM: 7.5, kMDay: baseK * 0.95, concUgL: Number((baseC * 0.62).toFixed(2)) },
      { id: 'tp3', wellLabel: 'TR-3 (High-K Core)', widthM: 14, thicknessM: 8.0, kMDay: baseK * 1.85, concUgL: Number((baseC * 1.65).toFixed(2)) },
      { id: 'tp4', wellLabel: 'TR-4 (S Core)', widthM: 16, thicknessM: 7.5, kMDay: baseK * 1.25, concUgL: Number((baseC * 0.95).toFixed(2)) },
      { id: 'tp5', wellLabel: 'TR-5 (S Fringe)', widthM: 20, thicknessM: 5.5, kMDay: baseK * 0.45, concUgL: Number((baseC * 0.12).toFixed(2)) },
    ],
    saffFeedFlowM3Day: 180,
    saffStages: 3,
    enrichmentFactor: 2200,
    influentPfosUgL: 12.5,
    influentPfoaUgL: 4.8,
    influentPfbaUgL: 1.9,
    scwoEnergyKwhPerM3Conc: 310,
    electricityRatePerKwh: 0.16,
  };
}

export function computeMassFluxAndSaff(p: MassFluxSaffParams): MassFluxSaffResult {
  const rawPanels = p.panels.map((pan) => {
    const areaM2 = pan.widthM * pan.thicknessM;
    const darcyFluxM3Day = pan.kMDay * p.hydraulicGradientI * areaM2;
    const massFluxGDay = pan.concUgL * 1e-3 * darcyFluxM3Day;
    return { id: pan.id, wellLabel: pan.wellLabel, areaM2, darcyFluxM3Day, massFluxGDay };
  });

  const totalMassDischargeGDay = rawPanels.reduce((s, r) => s + r.massFluxGDay, 0);
  const totalGroundwaterFluxM3Day = rawPanels.reduce((s, r) => s + r.darcyFluxM3Day, 0);
  const totalArea = rawPanels.reduce((s, r) => s + r.areaM2, 0);
  const fluxAveragedConcUgL =
    totalGroundwaterFluxM3Day > 1e-6 ? (totalMassDischargeGDay * 1000) / totalGroundwaterFluxM3Day : 0;

  const panelOutputs = rawPanels.map((r) => ({
    ...r,
    sharePct: totalMassDischargeGDay > 1e-6 ? (r.massFluxGDay / totalMassDischargeGDay) * 100 : 0,
  }));

  // 80/20 high-flux zone metric: sort panels by flux density (g/d per m2)
  const sorted = [...panelOutputs].sort((a, b) => b.massFluxGDay / Math.max(1, b.areaM2) - a.massFluxGDay / Math.max(1, a.areaM2));
  let areaAcc = 0;
  let fluxAcc = 0;
  const targetArea = totalArea * 0.25;
  for (const s of sorted) {
    if (areaAcc >= targetArea) break;
    const takeFrac = Math.min(1, (targetArea - areaAcc) / Math.max(1, s.areaM2));
    areaAcc += s.areaM2 * takeFrac;
    fluxAcc += s.massFluxGDay * takeFrac;
  }
  const top20PctAreaFluxSharePct =
    totalMassDischargeGDay > 1e-6 ? Math.min(100, (fluxAcc / totalMassDischargeGDay) * 100) : 0;

  // Stage-wise SAFF removal (long-chain PFOS > PFOA >> short-chain PFBA)
  const remPfosPerStage = 0.88;
  const remPfoaPerStage = 0.74;
  const remPfbaPerStage = 0.22;
  const saffEffluentPfosUgL = p.influentPfosUgL * Math.pow(1 - remPfosPerStage, p.saffStages);
  const saffEffluentPfoaUgL = p.influentPfoaUgL * Math.pow(1 - remPfoaPerStage, p.saffStages);
  const saffEffluentPfbaUgL = p.influentPfbaUgL * Math.pow(1 - remPfbaPerStage, p.saffStages);

  const foamateConcentrateM3Day = p.saffFeedFlowM3Day / Math.max(100, p.enrichmentFactor);
  const foamateConcentrateLDay = foamateConcentrateM3Day * 1000;
  // SAFF blower energy ~ 0.14 kWh/m3 per stage + SCWO energy on foamate concentrate
  const saffBlowerKwhDay = p.saffFeedFlowM3Day * 0.14 * p.saffStages;
  const scwoEnergyKwhDay = foamateConcentrateM3Day * p.scwoEnergyKwhPerM3Conc;
  const totalKwhDay = saffBlowerKwhDay + scwoEnergyKwhDay;
  const pfasDestroyedGDay =
    ((p.influentPfosUgL - saffEffluentPfosUgL) +
      (p.influentPfoaUgL - saffEffluentPfoaUgL) +
      (p.influentPfbaUgL - saffEffluentPfbaUgL)) *
    1e-3 *
    p.saffFeedFlowM3Day;
  // Stoichiometric NaOH for HF scrubbing (~1.4 kg NaOH per kg PFAS fluorinated mass + buffer)
  const causticNaohKgDay = Math.max(0.15, (pfasDestroyedGDay / 1000) * 1.45 + foamateConcentrateM3Day * 0.8);
  const dailyOpex =
    totalKwhDay * p.electricityRatePerKwh +
    causticNaohKgDay * 1.35 +
    foamateConcentrateM3Day * 42 + // SCWO reactor maintenance/amortization
    p.saffFeedFlowM3Day * 0.28; // SAFF O&M
  const unitTreatmentCostPerM3 = dailyOpex / Math.max(1, p.saffFeedFlowM3Day);
  const annualOpexCost = dailyOpex * 365;

  return {
    totalMassDischargeGDay,
    totalMassDischargeKgYr: (totalMassDischargeGDay * 365.25) / 1000,
    totalGroundwaterFluxM3Day,
    fluxAveragedConcUgL,
    top20PctAreaFluxSharePct,
    panelOutputs,
    saffEffluentPfosUgL,
    saffEffluentPfoaUgL,
    saffEffluentPfbaUgL,
    foamateConcentrateLDay,
    scwoEnergyKwhDay,
    scwoDestructionEffPct: 99.992,
    causticNaohKgDay,
    unitTreatmentCostPerM3,
    annualOpexCost,
  };
}

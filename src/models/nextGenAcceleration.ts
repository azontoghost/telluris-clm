import { BENCHMARK_SITES, BenchmarkSiteId } from '../data/benchmarks';
import { run3dMultiLayerTransport } from './federatedAnd3dTransport';

function makePrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface HeterogeneousFederatedResult {
  targetSiteCode: string;
  privacyEpsilonDp: number;
  pooledSketches: number;
  effectiveSampleSize: number;
  heterogeneousWeightedQuantile: number;
  homogeneousQuantile: number;
  weightedEmpiricalCoverage: number;
  homogeneousEmpiricalCoverage: number;
  coverageGainPct: number;
}

/**
 * Heterogeneous Federated Scoring:
 * Studentized cross-analyte / cross-jurisdiction nonconformity scores
 * u_{k,i} = (max(Y_{k,i}, LOR_{k,i}) - mu_k) / sigma_k weighted by 3D Mahalanobis
 * covariate-shift importance weights (logVelocity, censoringRate, freundlichKf) + Laplace DP noise.
 */
export function runHeterogeneousFederatedScoring(params: {
  targetSiteId?: BenchmarkSiteId;
  alpha: number;
  privacyEpsilonDp: number;
  bandwidthTau?: number;
}): HeterogeneousFederatedResult {
  const {
    targetSiteId = 'site_afff_pfas',
    alpha: rawAlpha,
    privacyEpsilonDp: rawEps,
    bandwidthTau = 1.1,
  } = params;
  const alpha = Math.min(0.25, Math.max(0.01, rawAlpha));
  const eps = Math.max(0.25, rawEps);
  const tau = Math.max(0.25, bandwidthTau);
  const rng = makePrng(30491 + Math.round(eps * 100));

  const sites = Object.values(BENCHMARK_SITES);
  const target = BENCHMARK_SITES[targetSiteId];
  const feat = (s: typeof target): [number, number, number] => [
    Math.log(Math.max(1, s.groundTruth.seepageVelocityMYr)),
    Math.log(Math.max(1, s.groundTruth.longitudinalDispersivityM)),
    s.groundTruth.decayRateYr * 20.0,
  ];
  const z0 = feat(target);
  const scales = [0.65, 0.20, 0.85];

  const laplace = (b: number) => {
    const u = rng() - 0.5;
    return -b * Math.sign(u) * Math.log(1 - 2 * Math.abs(u) + 1e-9);
  };

  const pairs: { score: number; weight: number }[] = [];
  for (const s of sites) {
    const zk = feat(s);
    const d2 =
      ((zk[0] - z0[0]) / scales[0]) ** 2 +
      ((zk[1] - z0[1]) / scales[1]) ** 2 +
      ((zk[2] - z0[2]) / scales[2]) ** 2;
    const w = Math.exp(-d2 / (2 * tau * tau));
    const muK = Math.log(Math.max(1e-3, s.baseGwCriterion));
    const sigK = 0.35 + 0.25 * Math.min(0.6, s.groundTruth.decayRateYr * 5.0);

    for (let i = 0; i < 28; i++) {
      const u1 = Math.max(1e-9, rng());
      const zNorm = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * rng());
      const rawLogY = muK + sigK * zNorm + 0.15 * (zk[0] - z0[0]);
      const studentized = (rawLogY - muK) / sigK + laplace(0.32 / eps);
      pairs.push({ score: studentized, weight: w });
    }
  }

  const sumW = pairs.reduce((a, p) => a + p.weight, 0);
  const sumW2 = pairs.reduce((a, p) => a + p.weight * p.weight, 0);
  const effectiveSampleSize = (sumW * sumW) / Math.max(1e-9, sumW2);

  const sortedW = [...pairs].sort((a, b) => a.score - b.score);
  let cum = 0;
  let wQ = sortedW[sortedW.length - 1].score;
  for (const p of sortedW) {
    cum += p.weight / (sumW + 1e-9);
    if (cum >= 1 - alpha) {
      wQ = p.score;
      break;
    }
  }

  const unSorted = pairs.map((p) => p.score).sort((a, b) => a - b);
  const rank = Math.min(unSorted.length, Math.max(1, Math.ceil((unSorted.length + 1) * (1 - alpha))));
  const hQ = unSorted[rank - 1];

  let wHits = 0;
  let hHits = 0;
  const nTest = 250;
  for (let i = 0; i < nTest; i++) {
    const u1 = Math.max(1e-9, rng());
    const zTest = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * rng());
    if (zTest <= wQ) wHits++;
    if (zTest <= hQ) hHits++;
  }

  const wCov = wHits / nTest;
  const hCov = hHits / nTest;
  return {
    targetSiteCode: target.code,
    privacyEpsilonDp: eps,
    pooledSketches: pairs.length,
    effectiveSampleSize,
    heterogeneousWeightedQuantile: wQ,
    homogeneousQuantile: hQ,
    weightedEmpiricalCoverage: wCov,
    homogeneousEmpiricalCoverage: hCov,
    coverageGainPct: (wCov - hCov) * 100,
  };
}

export interface DynamicAmr3dResult {
  initialCells: number;
  refinedCells: number;
  splitEvents: number;
  peakConc: number;
  totalMass: number;
  prbMassDegraded: number;
  massBalanceRelErr: number;
}

/**
 * Dynamic Adaptive Mesh Refinement (AMR) 3D FVM:
 * Runs coarse half-horizon FVM, splits high-gradient plume front cells into 2 sub-cells
 * conserving exact volume and solute mass, and finishes the second half-horizon.
 */
export function runDynamicAmr3dFvm(params: {
  nx?: number;
  ny?: number;
  nz?: number;
  velocityX?: number;
  dispersion?: number;
  prbRateYr?: number;
  gradThreshold?: number;
  years?: number;
}): DynamicAmr3dResult {
  const nx = params.nx ?? 10;
  const ny = params.ny ?? 6;
  const nz = params.nz ?? 3;
  const vX = Math.max(0.5, params.velocityX ?? 12.0);
  const disp = Math.max(0.2, params.dispersion ?? 5.0);
  const prbRate = Math.max(0.0, params.prbRateYr ?? 0.0);
  const gradThresh = Math.max(0.05, params.gradThreshold ?? 0.5);
  const years = Math.max(0.2, params.years ?? 3.0);

  const dx = 30.0;
  const dy = 20.0;
  const dz = 5.0;
  const baseVol = dx * dy * dz;
  const initialCells = nx * ny * nz;

  interface AmrCell {
    cx: number;
    vol: number;
    conc: number;
    isPrb: boolean;
    neighbors: { idx: number; area: number; dist: number; nxDir: number }[];
  }

  const cells: AmrCell[] = [];
  const idx3 = (x: number, y: number, z: number) => z * nx * ny + y * nx + x;
  let initialMass = 0;

  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const isSrc = x <= 1 && y >= 1 && y <= ny - 2 && z === 0;
        const c0 = isSrc ? 100.0 : 0.0;
        initialMass += c0 * baseVol;
        cells.push({
          cx: (x + 0.5) * dx,
          vol: baseVol,
          conc: c0,
          isPrb: x === Math.floor(nx / 2) && z === 1,
          neighbors: [],
        });
      }
    }
  }

  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = idx3(x, y, z);
        if (x > 0) cells[i].neighbors.push({ idx: idx3(x - 1, y, z), area: dy * dz, dist: dx, nxDir: -1 });
        if (x + 1 < nx) cells[i].neighbors.push({ idx: idx3(x + 1, y, z), area: dy * dz, dist: dx, nxDir: 1 });
        if (y > 0) cells[i].neighbors.push({ idx: idx3(x, y - 1, z), area: dx * dz, dist: dy, nxDir: 0 });
        if (y + 1 < ny) cells[i].neighbors.push({ idx: idx3(x, y + 1, z), area: dx * dz, dist: dy, nxDir: 0 });
        if (z > 0) cells[i].neighbors.push({ idx: idx3(x, y, z - 1), area: dx * dy, dist: dz, nxDir: 0 });
        if (z + 1 < nz) cells[i].neighbors.push({ idx: idx3(x, y, z + 1), area: dx * dy, dist: dz, nxDir: 0 });
      }
    }
  }

  let prbMassDegraded = 0;

  const stepMesh = (horizonYears: number) => {
    let maxRate = 1e-6;
    for (const c of cells) {
      let r = c.isPrb ? prbRate : 0;
      for (const nb of c.neighbors) r += (vX * nb.area + disp * nb.area / nb.dist) / c.vol;
      if (r > maxRate) maxRate = r;
    }
    const dt = Math.min(0.05, 0.28 / maxRate);
    const steps = Math.max(1, Math.ceil(horizonYears / dt));
    const sdt = horizonYears / steps;
    let next = new Float64Array(cells.length);
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < cells.length; i++) {
        const ci = cells[i].conc;
        let flux = 0;
        for (const nb of cells[i].neighbors) {
          const cj = cells[nb.idx].conc;
          const vn = vX * nb.nxDir;
          const adv = vn >= 0 ? vn * ci : vn * cj;
          const diff = disp * (cj - ci) / nb.dist;
          flux += (diff - adv) * nb.area;
        }
        const sink = cells[i].isPrb ? prbRate * ci : 0;
        next[i] = Math.max(0, ci + sdt * (flux / cells[i].vol - sink));
        if (cells[i].isPrb) prbMassDegraded += sdt * sink * cells[i].vol;
      }
      for (let i = 0; i < cells.length; i++) cells[i].conc = next[i];
    }
  };

  stepMesh(years * 0.5);

  // Dynamic gradient-based AMR split: split high-gradient cells into 2 half-volume sub-cells
  let splitEvents = 0;
  const currentCount = cells.length;
  for (let i = 0; i < currentCount; i++) {
    let maxGrad = 0;
    for (const nb of cells[i].neighbors) {
      maxGrad = Math.max(maxGrad, Math.abs(cells[nb.idx].conc - cells[i].conc) / nb.dist);
    }
    if (maxGrad > gradThresh && cells[i].vol > baseVol * 0.4) {
      splitEvents++;
      const halfVol = cells[i].vol * 0.5;
      const concKeep = cells[i].conc;
      const newIdx = cells.length;
      cells[i].vol = halfVol;
      const subArea = dy * dz;
      const subDist = dx * 0.5;
      cells.push({
        cx: cells[i].cx + subDist * 0.5,
        vol: halfVol,
        conc: concKeep,
        isPrb: cells[i].isPrb,
        neighbors: [{ idx: i, area: subArea, dist: subDist, nxDir: -1 }],
      });
      cells[i].neighbors.push({ idx: newIdx, area: subArea, dist: subDist, nxDir: 1 });
    }
  }

  stepMesh(years * 0.5);

  let peakConc = 0;
  let totalMass = 0;
  for (const c of cells) {
    if (c.conc > peakConc) peakConc = c.conc;
    totalMass += c.conc * c.vol;
  }
  const accounted = totalMass + prbMassDegraded;
  const massBalanceRelErr = initialMass > 0 ? Math.abs(accounted - initialMass) / initialMass : 0;

  return {
    initialCells,
    refinedCells: cells.length,
    splitEvents,
    peakConc,
    totalMass,
    prbMassDegraded,
    massBalanceRelErr,
  };
}

export interface IsothermUq3dResult {
  fittedKf: number;
  fittedN: number;
  nDraws: number;
  deepBreakthroughP05: number;
  deepBreakthroughP50: number;
  deepBreakthroughP95: number;
  perchedMassP05: number;
  perchedMassP50: number;
  perchedMassP95: number;
}

/**
 * Automated Freundlich Isotherm Uncertainty Propagation into 3D Multi-Layer FVM:
 * Fits log(S_eq) = log(K_f) + n * log(C_eq) via OLS on batch sorption points,
 * samples correlated (K_f, n) posterior realizations, and propagates into run3dMultiLayerTransport.
 */
export function propagateIsothermUncertaintyTo3dFvm(params: {
  batchPoints?: { cEq: number; sEq: number }[];
  nDraws?: number;
  prbRateYr?: number;
  years?: number;
}): IsothermUq3dResult {
  const pts = params.batchPoints ?? [
    { cEq: 1.0, sEq: 0.42 },
    { cEq: 5.0, sEq: 1.58 },
    { cEq: 20.0, sEq: 5.10 },
    { cEq: 80.0, sEq: 16.4 },
    { cEq: 200.0, sEq: 35.8 },
  ];
  const M = Math.max(8, Math.min(40, Math.round(params.nDraws ?? 16)));
  const xs = pts.map((p) => Math.log(Math.max(1e-6, p.cEq)));
  const ys = pts.map((p) => Math.log(Math.max(1e-6, p.sEq)));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < xs.length; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
  }
  const fittedN = Math.min(1.2, Math.max(0.5, sxy / Math.max(1e-9, sxx)));
  const logKf = my - fittedN * mx;
  const fittedKf = Math.exp(logKf);

  let sse = 0;
  for (let i = 0; i < xs.length; i++) {
    const err = ys[i] - (logKf + fittedN * xs[i]);
    sse += err * err;
  }
  const sigmaRes = Math.sqrt(sse / Math.max(1, xs.length - 2));
  const seSlope = sigmaRes / Math.sqrt(Math.max(1e-9, sxx));
  const seIntercept = sigmaRes * Math.sqrt(1 / xs.length + (mx * mx) / Math.max(1e-9, sxx));

  const rng = makePrng(77881);
  const deepVals: number[] = [];
  const perchedVals: number[] = [];

  for (let m = 0; m < M; m++) {
    const u1 = Math.max(1e-9, rng());
    const z1 = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * rng());
    const u2 = Math.max(1e-9, rng());
    const z2 = Math.sqrt(-2 * Math.log(u2)) * Math.cos(2 * Math.PI * rng());
    const kfDraw = Math.max(0.05, Math.exp(logKf + z1 * Math.max(0.08, seIntercept)));
    const nDraw = Math.min(1.15, Math.max(0.55, fittedN + z2 * Math.max(0.04, seSlope)));

    const sim = run3dMultiLayerTransport({
      velocityMYr: 18,
      freundlichKf: kfDraw,
      prbRateYr: params.prbRateYr ?? 1.6,
      verticalExchangeRate: 0.14 * (0.85 + 0.15 * nDraw),
      years: params.years ?? 4,
    });
    deepVals.push(sim.deepAquiferBreakthrough);
    perchedVals.push(sim.layerTotalMass[1]);
  }

  deepVals.sort((a, b) => a - b);
  perchedVals.sort((a, b) => a - b);
  const q = (arr: number[], p: number) => arr[Math.min(arr.length - 1, Math.max(0, Math.floor(p * (arr.length - 1))))];

  return {
    fittedKf,
    fittedN,
    nDraws: M,
    deepBreakthroughP05: q(deepVals, 0.05),
    deepBreakthroughP50: q(deepVals, 0.5),
    deepBreakthroughP95: q(deepVals, 0.95),
    perchedMassP05: q(perchedVals, 0.05),
    perchedMassP50: q(perchedVals, 0.5),
    perchedMassP95: q(perchedVals, 0.95),
  };
}

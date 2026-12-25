import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

// ============================================================================
// 1. 3D Multi-Layer Subsurface Reactive Transport (Vadose -> Perched -> Deep)
// ============================================================================

export interface MultiLayer3dParams {
  nx?: number;
  ny?: number;
  velocityMYr: number;
  freundlichKf: number;
  prbRateYr: number;
  verticalExchangeRate: number; // fracture-matrix vertical leakage (0.02 .. 0.35 yr^-1)
  years: number;
}

export interface MultiLayer3dResult {
  nx: number;
  ny: number;
  layers: [Float64Array, Float64Array, Float64Array]; // [Vadose, Perched+PRB, Deep Confined]
  layerLabels: [string, string, string];
  layerPeaks: [number, number, number];
  layerTotalMass: [number, number, number];
  deepAquiferBreakthrough: number;
  interLayerMassFlux: number;
  prbCapturedMass: number;
}

export function run3dMultiLayerTransport(
  params: MultiLayer3dParams
): MultiLayer3dResult {
  const nx = params.nx ?? 24;
  const ny = params.ny ?? 16;
  const dx = 360 / nx;
  const dy = 240 / ny;
  const size = nx * ny;

  const vBase = Math.max(1.0, params.velocityMYr);
  const kf = Math.max(0.0, params.freundlichKf);
  const prbRate = Math.max(0.0, params.prbRateYr);
  const alphaEx = Math.min(0.5, Math.max(0.01, params.verticalExchangeRate));
  const totalTime = Math.max(0.5, params.years);

  const dt = 0.08;
  const steps = Math.max(1, Math.ceil(totalTime / dt));
  const stepDt = totalTime / steps;

  let l1 = new Float64Array(size); // Vadose source
  let l2 = new Float64Array(size); // Perched / Fractured Aquifer (PRB sits here)
  let l3 = new Float64Array(size); // Deep Confined Aquifer
  let n1 = new Float64Array(size);
  let n2 = new Float64Array(size);
  let n3 = new Float64Array(size);

  // Plant source mass in Layer 1 (Vadose) around (ix=4, iy=8)
  const ix0 = Math.floor(nx * 0.18);
  const iy0 = Math.floor(ny * 0.5);
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      const d2 = ((x - ix0) / 1.8) ** 2 + ((y - iy0) / 1.6) ** 2;
      l1[y * nx + x] = 120.0 * Math.exp(-0.5 * d2);
    }
  }

  const prbXMin = Math.floor(nx * 0.42);
  const prbXMax = Math.floor(nx * 0.48);
  const prbYMin = Math.floor(ny * 0.2);
  const prbYMax = Math.floor(ny * 0.8);

  let prbCapturedMass = 0;
  let interLayerMassFlux = 0;

  const stepLayer = (
    cur: Float64Array,
    nxt: Float64Array,
    v: number,
    dl: number,
    dtDisp: number,
    applyPrb: boolean,
    vertSrc: Float64Array | null,
    vertSinkRate: number,
    vertGainRate: number
  ) => {
    const rFactor = 1.0 + 1.45 * kf;
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const idx = y * nx + x;
        const c = cur[idx];
        const cL = x > 0 ? cur[y * nx + (x - 1)] : 0;
        const cR = x < nx - 1 ? cur[y * nx + (x + 1)] : c;
        const cD = y > 0 ? cur[(y - 1) * nx + x] : c;
        const cU = y < ny - 1 ? cur[(y + 1) * nx + x] : c;

        const adv = -v * ((c - cL) / dx);
        const disp = dl * ((cR - 2 * c + cL) / (dx * dx)) + dtDisp * ((cU - 2 * c + cD) / (dy * dy));
        const inPrb = applyPrb && x >= prbXMin && x <= prbXMax && y >= prbYMin && y <= prbYMax;
        const prbSink = inPrb ? prbRate * c : 0;
        const vGain = vertSrc ? vertGainRate * vertSrc[idx] : 0;
        const vLoss = vertSinkRate * c;

        const nextVal = Math.max(0, c + (stepDt / rFactor) * (adv + disp - prbSink + vGain - vLoss));
        nxt[idx] = nextVal;
        if (inPrb) prbCapturedMass += (stepDt / rFactor) * prbSink * dx * dy;
        if (vertSrc) interLayerMassFlux += (stepDt / rFactor) * vGain * dx * dy;
      }
    }
  };

  for (let s = 0; s < steps; s++) {
    stepLayer(l1, n1, vBase * 0.12, 2.0, 0.8, false, null, alphaEx * 1.4, 0);
    stepLayer(l2, n2, vBase, 10.0, 2.8, true, l1, alphaEx * 0.65, alphaEx * 1.4);
    stepLayer(l3, n3, vBase * 0.45, 5.0, 1.4, false, l2, 0.02, alphaEx * 0.65);
    [l1, n1] = [n1, l1];
    [l2, n2] = [n2, l2];
    [l3, n3] = [n3, l3];
  }

  const summarize = (arr: Float64Array) => {
    let peak = 0;
    let mass = 0;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] > peak) peak = arr[i];
      mass += arr[i] * dx * dy;
    }
    return { peak, mass };
  };

  const s1 = summarize(l1);
  const s2 = summarize(l2);
  const s3 = summarize(l3);

  const recX = Math.floor(nx * 0.8);
  const recY = Math.floor(ny * 0.5);
  const deepAquiferBreakthrough = l3[recY * nx + recX];

  return {
    nx,
    ny,
    layers: [l1, l2, l3],
    layerLabels: ['Layer 1: Vadose Zone', 'Layer 2: Perched Aquifer (PRB)', 'Layer 3: Deep Confined Aquifer'],
    layerPeaks: [s1.peak, s2.peak, s3.peak],
    layerTotalMass: [s1.mass, s2.mass, s3.mass],
    deepAquiferBreakthrough,
    interLayerMassFlux,
    prbCapturedMass,
  };
}

// ============================================================================
// 2. Privacy-Preserving Federated Multi-Site Conformal Calibration
// ============================================================================

export interface FederatedConformalResult {
  participatingSites: number;
  pooledCalibrationCount: number;
  targetCoverage: number;
  privacyEpsilonDp: number;
  localSingleSiteCov: number;
  federatedPooledCov: number;
  localBoundWidth: number;
  federatedBoundWidth: number;
  stabilityGainPct: number;
}

function prng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleLaplace(rng: () => number, scale: number): number {
  const u = Math.min(0.999, Math.max(0.001, rng())) - 0.5;
  return -scale * Math.sign(u) * Math.log(1 - 2 * Math.abs(u));
}

export function runFederatedConformalCalibration(
  sites: BenchmarkSite[],
  jurisdictions: Record<string, RegulatoryRuleGraph>,
  params: {
    alpha: number;
    privacyEpsilonDp: number; // differential privacy budget (e.g., 1.0 .. 10.0)
    localSampleSize?: number;
  }
): FederatedConformalResult {
  const alpha = Math.min(0.3, Math.max(0.01, params.alpha));
  const eps = Math.max(0.5, params.privacyEpsilonDp);
  const localN = params.localSampleSize ?? 28;
  const rng = prng(424242 ^ Math.round(eps * 100));

  const dpScale = 0.12 / eps;
  const pooledScores: number[] = [];
  let firstSiteLocalScores: number[] = [];

  const sampleLogNormalShock = () => {
    const u1 = Math.max(1e-9, rng());
    const u2 = rng();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return Math.exp(0.55 * z);
  };

  sites.forEach((site, idx) => {
    const jur = jurisdictions[site.defaultJurisdiction];
    const crit = Math.max(0.05, site.baseGwCriterion * (jur?.gwThresholdMultiplier ?? 1));
    const localScores: number[] = [];
    for (let i = 0; i < localN; i++) {
      // Standardized dimensionless nonconformity score y / criterion
      const rawScore = (crit * 0.52 * sampleLogNormalShock()) / crit;
      const noisyScore = Math.max(0.05, rawScore + sampleLaplace(rng, dpScale));
      localScores.push(noisyScore);
      pooledScores.push(noisyScore);
    }
    if (idx === 0) firstSiteLocalScores = localScores;
  });

  const quantile = (arr: number[], q: number) => {
    const sorted = [...arr].sort((a, b) => a - b);
    const n = sorted.length;
    const rank = Math.min(n - 1, Math.max(0, Math.ceil((n + 1) * q) - 1));
    return sorted[rank];
  };

  const qLocal = quantile(firstSiteLocalScores, 1 - alpha);
  const qFed = quantile(pooledScores, 1 - alpha);

  // Evaluate out-of-sample coverage across 300 standardized test draws
  let hitLocal = 0;
  let hitFed = 0;
  const testN = 300;
  for (let i = 0; i < testN; i++) {
    const yStd = 0.52 * sampleLogNormalShock();
    if (yStd <= qLocal) hitLocal++;
    if (yStd <= qFed) hitFed++;
  }

  const stabilityGainPct = ((localN * sites.length - localN) / (localN * sites.length)) * 100;

  return {
    participatingSites: sites.length,
    pooledCalibrationCount: pooledScores.length,
    targetCoverage: 1 - alpha,
    privacyEpsilonDp: eps,
    localSingleSiteCov: hitLocal / testN,
    federatedPooledCov: hitFed / testN,
    localBoundWidth: qLocal,
    federatedBoundWidth: qFed,
    stabilityGainPct,
  };
}

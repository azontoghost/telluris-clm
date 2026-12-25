export interface ReactiveTransportParams {
  nx?: number;
  ny?: number;
  velocityMYr: number;
  dispersionLong: number;
  dispersionTrans: number;
  freundlichKf: number; // sorption coefficient (0 .. 2.0)
  freundlichN: number; // Freundlich exponent (0.5 .. 1.2)
  prbRateYr: number; // PRB first-order degradation rate (yr^-1)
  years: number;
}

export interface ReactiveTransportResult {
  nx: number;
  ny: number;
  grid: Float64Array;
  peakConc: number;
  receptorConc: number;
  totalMass: number;
  prbMassDegraded: number;
  cflSteps: number;
  meanRetardation: number;
}

/**
 * 2D Advection-Dispersion-Reaction PDE with nonlinear Freundlich sorption retardation
 * R(C) = 1 + (rho_b / theta) * K_f * n * C^(n-1) and Permeable Reactive Barrier (PRB) sink.
 */
export function runReactiveTransportPde(
  params: ReactiveTransportParams
): ReactiveTransportResult {
  const nx = params.nx ?? 40;
  const ny = params.ny ?? 24;
  const dx = 360 / nx; // 9 m
  const dy = 240 / ny; // 10 m
  const v = Math.max(0.5, params.velocityMYr);
  const dl = Math.max(0.5, params.dispersionLong);
  const dtDisp = Math.max(0.2, params.dispersionTrans);
  const kf = Math.max(0, params.freundlichKf);
  const fn = Math.min(1.2, Math.max(0.5, params.freundlichN));
  const prbRate = Math.max(0, params.prbRateYr);
  const totalTime = Math.max(0.1, params.years);

  const size = nx * ny;
  let c = new Float64Array(size);
  let cNext = new Float64Array(size);

  // Initial source plume centered at (ix=7, iy=12)
  const ix0 = Math.floor(nx * 0.175);
  const iy0 = Math.floor(ny * 0.5);
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      const dx2 = ((x - ix0) / 2.2) ** 2;
      const dy2 = ((y - iy0) / 2.0) ** 2;
      c[y * nx + x] = 100.0 * Math.exp(-0.5 * (dx2 + dy2));
    }
  }

  // Adaptive CFL-safe time step
  const maxDtAdv = dx / v;
  const maxDtDiff = 1 / (2 * dl / (dx * dx) + 2 * dtDisp / (dy * dy));
  const dt = Math.min(0.05, 0.35 * Math.min(maxDtAdv, maxDtDiff));
  const steps = Math.max(1, Math.ceil(totalTime / dt));
  const stepDt = totalTime / steps;

  const prbXMin = Math.floor(nx * 0.425);
  const prbXMax = Math.floor(nx * 0.475);
  const prbYMin = Math.floor(ny * 0.2);
  const prbYMax = Math.floor(ny * 0.78);

  let prbMassDegraded = 0;

  for (let s = 0; s < steps; s++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const idx = y * nx + x;
        const cij = c[idx];
        const cLeft = x > 0 ? c[y * nx + (x - 1)] : 0;
        const cRight = x < nx - 1 ? c[y * nx + (x + 1)] : cij;
        const cDown = y > 0 ? c[(y - 1) * nx + x] : cij;
        const cUp = y < ny - 1 ? c[(y + 1) * nx + x] : cij;

        const adv = -v * ((cij - cLeft) / dx);
        const dispX = dl * ((cRight - 2 * cij + cLeft) / (dx * dx));
        const dispY = dtDisp * ((cUp - 2 * cij + cDown) / (dy * dy));

        const inPrb = x >= prbXMin && x <= prbXMax && y >= prbYMin && y <= prbYMax;
        const sink = inPrb ? prbRate * cij : 0;

        // Nonlinear Freundlich retardation R(C) = 1 + 1.65 * K_f * n * C^(n-1)
        const rFactor = 1.0 + 1.65 * kf * fn * Math.pow(Math.max(cij, 0.05), fn - 1.0);
        const nextVal = Math.max(0, cij + (stepDt / rFactor) * (adv + dispX + dispY - sink));
        cNext[idx] = nextVal;
        if (inPrb) {
          prbMassDegraded += (stepDt / rFactor) * sink * dx * dy;
        }
      }
    }
    const tmp = c;
    c = cNext;
    cNext = tmp;
  }

  let peakConc = 0;
  let totalMass = 0;
  let rSum = 0;
  for (let i = 0; i < size; i++) {
    const val = c[i];
    if (val > peakConc) peakConc = val;
    totalMass += val * dx * dy;
    rSum += 1.0 + 1.65 * kf * fn * Math.pow(Math.max(val, 0.05), fn - 1.0);
  }

  const recX = Math.floor(nx * 0.8);
  const recY = Math.floor(ny * 0.5);
  const receptorConc = c[recY * nx + recX];

  return {
    nx,
    ny,
    grid: c,
    peakConc,
    receptorConc,
    totalMass,
    prbMassDegraded,
    cflSteps: steps,
    meanRetardation: rSum / size,
  };
}

// ============================================================================
// Exact Left-Censored Tobit Log-Likelihood & Metropolis-Hastings MCMC Sampler
// ============================================================================

function normalPdf(z: number): number {
  return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
}

function normalCdfApprox(z: number): number {
  // Abramowitz & Stegun 7.1.26 error function approximation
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

export function tobitLogLikelihood(
  obs: number[],
  censored: boolean[],
  mu: number,
  sigma: number
): number {
  if (sigma <= 1e-4) return -1e12;
  let ll = 0;
  for (let i = 0; i < obs.length; i++) {
    const z = (obs[i] - mu) / sigma;
    if (censored[i]) {
      ll += Math.log(Math.max(1e-12, normalCdfApprox(z)));
    } else {
      ll += Math.log(Math.max(1e-12, normalPdf(z) / sigma));
    }
  }
  return ll;
}

export interface McmcTobitResult {
  draws: number;
  acceptanceRate: number;
  muMean: number;
  muSd: number;
  muCi95: [number, number];
  sigmaMean: number;
  sigmaSd: number;
  posteriorPredictiveP95: number;
}

export function runMcmcTobitPosterior(
  logObs: number[],
  censored: boolean[],
  nDraws = 1400,
  seed = 202604
): McmcTobitResult {
  let state = seed >>> 0;
  const rand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const randn = () => {
    const u1 = Math.max(1e-9, rand());
    const u2 = rand();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };

  const meanInit = logObs.reduce((a, b) => a + b, 0) / Math.max(1, logObs.length);
  let mu = meanInit;
  let logSigma = Math.log(0.65);
  let curLl = tobitLogLikelihood(logObs, censored, mu, Math.exp(logSigma));

  const burn = Math.floor(nDraws * 0.3);
  const muChain: number[] = [];
  const sigmaChain: number[] = [];
  let accepted = 0;

  for (let i = 0; i < nDraws; i++) {
    const muProp = mu + 0.12 * randn();
    const logSigmaProp = logSigma + 0.1 * randn();
    const sigmaProp = Math.exp(logSigmaProp);
    const propLl = tobitLogLikelihood(logObs, censored, muProp, sigmaProp);
    // Weakly informative normal prior
    const priorDiff = -0.02 * (muProp * muProp - mu * mu) - 0.1 * (logSigmaProp * logSigmaProp - logSigma * logSigma);
    if (Math.log(Math.max(1e-12, rand())) < propLl - curLl + priorDiff) {
      mu = muProp;
      logSigma = logSigmaProp;
      curLl = propLl;
      accepted++;
    }
    if (i >= burn) {
      muChain.push(mu);
      sigmaChain.push(Math.exp(logSigma));
    }
  }

  const m = muChain.length;
  const muMean = muChain.reduce((a, b) => a + b, 0) / m;
  const sigmaMean = sigmaChain.reduce((a, b) => a + b, 0) / m;
  const muSd = Math.sqrt(muChain.reduce((a, b) => a + (b - muMean) ** 2, 0) / Math.max(1, m - 1));
  const sigmaSd = Math.sqrt(
    sigmaChain.reduce((a, b) => a + (b - sigmaMean) ** 2, 0) / Math.max(1, m - 1)
  );
  const sortedMu = [...muChain].sort((a, b) => a - b);
  const lo = sortedMu[Math.floor(0.025 * m)];
  const hi = sortedMu[Math.min(m - 1, Math.floor(0.975 * m))];
  const posteriorPredictiveP95 = Math.exp(muMean + 1.64485 * sigmaMean);

  return {
    draws: m,
    acceptanceRate: accepted / nDraws,
    muMean,
    muSd,
    muCi95: [lo, hi],
    sigmaMean,
    sigmaSd,
    posteriorPredictiveP95,
  };
}

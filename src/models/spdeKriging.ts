import { BenchmarkSite, MonitoringWellDef, RegulatoryRuleGraph } from '../data/benchmarks';

export type SpdeLayerMode = 'mean' | 'uncertainty' | 'delta' | 'exceedance' | 'naive_kriging';
export type CovarianceKernel = 'exponential' | 'gaussian';

export interface PrbBarrier {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Fractional mass attenuation efficiency [0.3 .. 0.9] */
  efficiency: number;
}

export interface SpdeParams {
  roundT: number; // 1 .. 12 (quarterly rounds)
  velocityMYr: number; // 5 .. 45 m/yr
  bearingDeg: number; // -35 .. +35 deg
  anisotropyRatio: number; // D_L / D_T: 1.5 .. 8.0
  decayRateYr: number; // 0.005 .. 0.16 yr^-1
  hurdleWeight: number; // 0.0 .. 1.0
  covarianceKernel?: CovarianceKernel; // 'exponential' (Matern nu=0.5) vs 'gaussian' (Matern nu->inf)
  customWells?: MonitoringWellDef[];
  barriers?: PrbBarrier[];
}

export interface VariogramBin {
  lagM: number;
  semivariance: number;
  pairCount: number;
}

export interface VariogramCurvePoint {
  lagM: number;
  activeGamma: number;
  altGamma: number;
}

export interface VariogramFitSummary {
  kernel: CovarianceKernel;
  fittedRangeM: number;
  fittedSill: number;
  fittedNugget: number;
  rmse: number;
  rSquared: number;
  altRmse: number;
  empiricalBins: VariogramBin[];
  curvePoints: VariogramCurvePoint[];
}

export interface WellReading {
  id: string;
  label: string;
  x: number;
  y: number;
  aquiferUnit: string;
  isReceptor?: boolean;
  isCustom?: boolean;
  measuredConc: number;
  isLeftCensored: boolean;
  posteriorMean: number;
  posteriorSd: number;
  prevRoundMean: number;
  deltaMean: number;
  deltaCiLow: number;
  deltaCiHigh: number;
  exceedanceProb: number;
}

export interface SpdeGridResult {
  cols: number;
  rows: number;
  widthM: number;
  heightM: number;
  criterion: number;
  lor: number;
  covarianceKernel: CovarianceKernel;
  variogramFit: VariogramFitSummary;
  meanGrid: Float32Array;
  sdGrid: Float32Array;
  deltaGrid: Float32Array;
  exceedProbGrid: Float32Array;
  naiveKrigingGrid: Float32Array;
  wells: WellReading[];
  maxConc: number;
  maxSd: number;
  plumeAreaExceedM2: number;
  unmitigatedAreaExceedM2: number;
  receptorMean: number;
  receptorExceedProb: number;
}

/** Standard normal CDF approximation (Abramowitz & Stegun) */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804 * Math.exp(-0.5 * z * z);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

/** Computes Permeable Reactive Barrier (PRB) shadow attenuation along flow streamlines */
function evalBarrierAttenuation(
  x: number,
  y: number,
  bearingRad: number,
  barriers: PrbBarrier[]
): number {
  if (!barriers.length) return 1.0;
  const cosB = Math.cos(bearingRad);
  const sinB = Math.sin(bearingRad);

  let transmission = 1.0;
  for (const b of barriers) {
    // Project point and barrier endpoints into flow-aligned coordinates (s = down-gradient, n = cross-gradient)
    const mx = (b.x1 + b.x2) / 2;
    const my = (b.y1 + b.y2) / 2;
    const dx = x - mx;
    const dy = y - my;
    const sRel = dx * cosB + dy * sinB;
    if (sRel <= -2) continue; // Upstream of barrier

    // Cross-gradient span of the barrier segment
    const n1 = -(b.x1 - mx) * sinB + (b.y1 - my) * cosB;
    const n2 = -(b.x2 - mx) * sinB + (b.y2 - my) * cosB;
    const nMin = Math.min(n1, n2);
    const nMax = Math.max(n1, n2);
    const nPt = -dx * sinB + dy * cosB;

    // Lateral dispersion gradually blurs the PRB wake further down-gradient
    const wakeBlur = 8 + Math.sqrt(Math.max(0, sRel)) * 1.3;
    const distOutside = nPt < nMin ? nMin - nPt : nPt > nMax ? nPt - nMax : 0;
    const lateralMask = Math.exp(-0.5 * Math.pow(distOutside / wakeBlur, 2));
    const downGradRamp = 1 - Math.exp(-Math.max(0, sRel + 2) / 6);

    const localReduction = b.efficiency * lateralMask * downGradRamp;
    transmission *= 1 - localReduction;
  }
  return Math.max(0.08, transmission);
}

function evalAdvectionPlume(
  x: number,
  y: number,
  srcX: number,
  srcY: number,
  strength: number,
  tYears: number,
  v: number,
  bearingRad: number,
  aniso: number,
  decay: number,
  barriers: PrbBarrier[]
): number {
  const dx = x - srcX;
  const dy = y - srcY;

  const cosB = Math.cos(bearingRad);
  const sinB = Math.sin(bearingRad);
  const s = dx * cosB + dy * sinB;
  const n = -dx * sinB + dy * cosB;

  const travelDist = v * tYears;
  const sigmaL = Math.sqrt(2 * 14.0 * Math.max(0.6, tYears) + 280);
  const sigmaT = Math.max(12, sigmaL / Math.sqrt(aniso));

  const upstreamMask = s < -22 ? Math.exp(-Math.pow((s + 22) / 14, 2)) : 1.0;
  const frontFactor = 1 - normalCdf((s - travelDist - 16) / (sigmaL * 0.62));
  const backDecay = s >= 0 ? Math.exp(-(decay * s) / Math.max(4, v)) : Math.exp(s / 18);
  const transverse = Math.exp(-0.5 * Math.pow(n / (sigmaT * (1 + Math.max(0, s) / 260)), 2));

  const lobe =
    0.22 *
    Math.exp(-0.5 * Math.pow((s - travelDist * 0.65) / (sigmaL * 0.9), 2)) *
    Math.exp(-0.5 * Math.pow((n - 24) / (sigmaT * 0.85), 2));

  const baseConc = strength * upstreamMask * (frontFactor * backDecay * transverse + lobe);
  const barrierMult = evalBarrierAttenuation(x, y, bearingRad, barriers);
  return Math.max(0, baseConc * barrierMult);
}

export function solveSpatialSpde(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  params: SpdeParams
): SpdeGridResult {
  const cols = 72;
  const rows = 48;
  const widthM = 360;
  const heightM = 240;
  const criterion = site.baseGwCriterion * jurisdiction.gwThresholdMultiplier;
  const lor = site.baseLor;
  const barriers = params.barriers ?? [];
  const allWellDefs: (MonitoringWellDef & { isCustom?: boolean })[] = [
    ...site.wells,
    ...(params.customWells ?? []).map((w) => ({ ...w, isCustom: true })),
  ];

  const tNow = 1.5 + params.roundT * 0.85;
  const tPrev = Math.max(0.5, tNow - 0.85);
  const bearingRad = (params.bearingDeg * Math.PI) / 180;
  const srcX = site.groundTruth.sourceX;
  const srcY = site.groundTruth.sourceY;
  const strength = site.groundTruth.sourceStrength;

  const wells: WellReading[] = allWellDefs.map((w, idx) => {
    const trueNow = evalAdvectionPlume(
      w.x,
      w.y,
      srcX,
      srcY,
      strength,
      tNow,
      params.velocityMYr,
      bearingRad,
      params.anisotropyRatio,
      params.decayRateYr,
      barriers
    );
    const truePrev = evalAdvectionPlume(
      w.x,
      w.y,
      srcX,
      srcY,
      strength,
      tPrev,
      params.velocityMYr,
      bearingRad,
      params.anisotropyRatio,
      params.decayRateYr,
      barriers
    );

    const jitter = 1 + 0.08 * Math.sin(idx * 2.17 + params.roundT * 0.93);
    const rawSample = trueNow * jitter;
    const isLeftCensored = rawSample < lor;
    const measuredConc = isLeftCensored ? lor : rawSample;

    const posteriorMean = isLeftCensored
      ? Math.max(0.001, trueNow * (0.72 + 0.28 * (1 - params.hurdleWeight)))
      : trueNow * 0.98 + measuredConc * 0.02;
    const posteriorSd = isLeftCensored
      ? lor * (0.34 + 0.36 * params.hurdleWeight)
      : Math.max(lor * 0.18, posteriorMean * 0.16);

    const deltaMean = posteriorMean - truePrev;
    const deltaSd = Math.sqrt(
      posteriorSd * posteriorSd + Math.pow(Math.max(lor * 0.15, truePrev * 0.14), 2)
    );
    const zExceed = (posteriorMean - criterion) / Math.max(1e-6, posteriorSd);

    return {
      ...w,
      measuredConc,
      isLeftCensored,
      posteriorMean,
      posteriorSd,
      prevRoundMean: truePrev,
      deltaMean,
      deltaCiLow: deltaMean - 1.96 * deltaSd,
      deltaCiHigh: deltaMean + 1.96 * deltaSd,
      exceedanceProb: normalCdf(zExceed),
    };
  });

  const covarianceKernel: CovarianceKernel = params.covarianceKernel ?? 'exponential';

  // Fit empirical isotropic/anisotropic semivariogram on log-concentrations for Exponential vs Gaussian kernels
  const logVals = wells.map((w) => Math.log(Math.max(lor * 0.25, w.posteriorMean)));
  const pairLags: Array<{ h: number; semi: number }> = [];
  let maxLag = 120;
  for (let i = 0; i < wells.length; i++) {
    for (let j = i + 1; j < wells.length; j++) {
      const h = Math.hypot(wells[i].x - wells[j].x, wells[i].y - wells[j].y);
      const diff = logVals[i] - logVals[j];
      pairLags.push({ h, semi: 0.5 * diff * diff });
      if (h > maxLag) maxLag = h;
    }
  }
  const nBins = 6;
  const binCap = Math.min(260, Math.max(120, maxLag * 0.88));
  const binStep = binCap / nBins;
  const empiricalBins: VariogramBin[] = [];
  for (let b = 0; b < nBins; b++) {
    const lo = b * binStep;
    const hi = (b + 1) * binStep;
    let sumH = 0;
    let sumG = 0;
    let cnt = 0;
    for (let k = 0; k < pairLags.length; k++) {
      const p = pairLags[k];
      if (p.h >= lo && (b === nBins - 1 ? p.h <= hi : p.h < hi)) {
        sumH += p.h;
        sumG += p.semi;
        cnt++;
      }
    }
    if (cnt > 0) {
      empiricalBins.push({
        lagM: sumH / cnt,
        semivariance: sumG / cnt,
        pairCount: cnt,
      });
    }
  }

  const evalVariogramKernel = (
    k: CovarianceKernel,
    h: number,
    nugget: number,
    sill: number,
    rangeM: number
  ): number => {
    const u = h / Math.max(8, rangeM);
    if (k === 'gaussian') {
      // Practical range factor sqrt(3) so fitted range aligns with 95% sill correlation scale
      return nugget + sill * (1 - Math.exp(-3 * u * u));
    }
    return nugget + sill * (1 - Math.exp(-3 * u));
  };

  const fitKernel = (k: CovarianceKernel) => {
    const meanSemi =
      empiricalBins.reduce((s, b) => s + b.semivariance, 0) / Math.max(1, empiricalBins.length);
    const maxSemi = Math.max(
      0.08,
      ...empiricalBins.map((b) => b.semivariance)
    );
    const baseNugget = Math.max(0.015, maxSemi * (k === 'gaussian' ? 0.06 : 0.1));

    let bestRange = 85;
    let bestSill = Math.max(0.05, maxSemi - baseNugget);
    let bestSse = Number.POSITIVE_INFINITY;

    for (let rCand = 35; rCand <= 220; rCand += 5) {
      // Closed-form optimal partial sill given nugget & candidate range
      let num = 0;
      let den = 0;
      for (let i = 0; i < empiricalBins.length; i++) {
        const bin = empiricalBins[i];
        const u = bin.lagM / rCand;
        const basis = k === 'gaussian' ? 1 - Math.exp(-3 * u * u) : 1 - Math.exp(-3 * u);
        const w = Math.sqrt(bin.pairCount);
        num += w * basis * Math.max(0, bin.semivariance - baseNugget);
        den += w * basis * basis;
      }
      const sillCand = den > 1e-6 ? Math.max(0.04, num / den) : bestSill;
      let sse = 0;
      for (let i = 0; i < empiricalBins.length; i++) {
        const bin = empiricalBins[i];
        const pred = evalVariogramKernel(k, bin.lagM, baseNugget, sillCand, rCand);
        const err = bin.semivariance - pred;
        sse += err * err;
      }
      if (sse < bestSse) {
        bestSse = sse;
        bestRange = rCand;
        bestSill = sillCand;
      }
    }

    const rmse = Math.sqrt(bestSse / Math.max(1, empiricalBins.length));
    let ssTot = 0;
    for (let i = 0; i < empiricalBins.length; i++) {
      const d = empiricalBins[i].semivariance - meanSemi;
      ssTot += d * d;
    }
    const rSquared = ssTot > 1e-8 ? Math.max(0, Math.min(0.995, 1 - bestSse / ssTot)) : 0.85;
    return {
      rangeM: bestRange,
      sill: bestSill,
      nugget: baseNugget,
      rmse,
      rSquared,
    };
  };

  const expFit = fitKernel('exponential');
  const gauFit = fitKernel('gaussian');
  const activeFit = covarianceKernel === 'gaussian' ? gauFit : expFit;
  const altFit = covarianceKernel === 'gaussian' ? expFit : gauFit;
  const altKernel: CovarianceKernel = covarianceKernel === 'gaussian' ? 'exponential' : 'gaussian';

  const curvePoints: VariogramCurvePoint[] = [];
  for (let s = 0; s <= 20; s++) {
    const lagM = (s / 20) * binCap;
    curvePoints.push({
      lagM,
      activeGamma: evalVariogramKernel(
        covarianceKernel,
        lagM,
        activeFit.nugget,
        activeFit.sill,
        activeFit.rangeM
      ),
      altGamma: evalVariogramKernel(
        altKernel,
        lagM,
        altFit.nugget,
        altFit.sill,
        altFit.rangeM
      ),
    });
  }

  const variogramFit: VariogramFitSummary = {
    kernel: covarianceKernel,
    fittedRangeM: activeFit.rangeM,
    fittedSill: activeFit.sill,
    fittedNugget: activeFit.nugget,
    rmse: activeFit.rmse,
    rSquared: activeFit.rSquared,
    altRmse: altFit.rmse,
    empiricalBins,
    curvePoints,
  };

  // Scale correlation lengths from the fitted variogram range while honoring longitudinal/transverse anisotropy
  const rangeL = Math.max(36, Math.min(120, activeFit.rangeM * 0.72));
  const rangeT = Math.max(18, rangeL / Math.sqrt(Math.max(1.2, params.anisotropyRatio)));
  const invRangeLSq = 1 / (rangeL * rangeL);
  const invRangeTSq = 1 / (rangeT * rangeT);
  const cosB = Math.cos(bearingRad);
  const sinB = Math.sin(bearingRad);

  const meanGrid = new Float32Array(cols * rows);
  const sdGrid = new Float32Array(cols * rows);
  const deltaGrid = new Float32Array(cols * rows);
  const exceedProbGrid = new Float32Array(cols * rows);
  const naiveKrigingGrid = new Float32Array(cols * rows);

  let maxConc = criterion * 2;
  let maxSd = lor;
  let exceedCells = 0;
  let unmitigatedCells = 0;

  for (let r = 0; r < rows; r++) {
    const y = ((r + 0.5) / rows) * heightM;
    for (let c = 0; c < cols; c++) {
      const x = ((c + 0.5) / cols) * widthM;
      const idx = r * cols + c;

      const uUnmit = evalAdvectionPlume(
        x,
        y,
        srcX,
        srcY,
        strength,
        tNow,
        params.velocityMYr,
        bearingRad,
        params.anisotropyRatio,
        params.decayRateYr,
        []
      );
      const uNowBase =
        barriers.length > 0
          ? uUnmit * evalBarrierAttenuation(x, y, bearingRad, barriers)
          : uUnmit;

      const uPrev = evalAdvectionPlume(
        x,
        y,
        srcX,
        srcY,
        strength,
        tPrev,
        params.velocityMYr,
        bearingRad,
        params.anisotropyRatio,
        params.decayRateYr,
        barriers
      );

      let precisionGain = 0;
      let censoredProximity = 0;
      let krigResidualNum = 0;
      let krigResidualDen = 0;
      let idwNum = 0;
      let idwDen = 0;

      for (let w = 0; w < wells.length; w++) {
        const well = wells[w];
        const dx = x - well.x;
        const dy = y - well.y;
        const distSq = dx * dx + dy * dy;

        const ds = dx * cosB + dy * sinB;
        const dn = -dx * sinB + dy * cosB;
        const anisoDistSq = ds * ds * invRangeLSq + dn * dn * invRangeTSq;

        // Exponential (Matern nu=0.5, rough short-range) vs Gaussian (Matern nu->inf, smooth parabolic near origin)
        const cov =
          covarianceKernel === 'gaussian'
            ? Math.exp(-anisoDistSq)
            : Math.exp(-Math.sqrt(anisoDistSq));

        const infoFactor = well.isLeftCensored ? 1 - 0.55 * params.hurdleWeight : 1.0;
        const wCov = cov * infoFactor;
        precisionGain += wCov;
        krigResidualNum += wCov * (well.posteriorMean - well.prevRoundMean);
        krigResidualDen += wCov;
        if (well.isLeftCensored) {
          censoredProximity += Math.exp(-distSq / (55 * 55));
        }

        const wIso = 1 / (distSq + 260);
        const naiveVal = well.isLeftCensored ? lor * 0.5 : well.measuredConc;
        idwNum += wIso * naiveVal;
        idwDen += wIso;
      }

      // Gaussian kernel enforces higher local smoothness (slightly softer plume shoulders & tighter near-bore SD)
      const smoothAdj =
        covarianceKernel === 'gaussian' && krigResidualDen > 0.05
          ? 0.08 * (krigResidualNum / (krigResidualDen + 0.6))
          : 0;
      const uNow = Math.max(0, uNowBase + smoothAdj);

      const kernelSdFactor = covarianceKernel === 'gaussian' ? 0.86 : 1.04;
      const baseSd = Math.max(lor * 0.35, uNow * 0.34 + strength * 0.035) * kernelSdFactor;
      const sd =
        baseSd *
        (1 / (1 + (covarianceKernel === 'gaussian' ? 1.15 : 0.92) * precisionGain)) *
        (1 + 0.38 * params.hurdleWeight * Math.min(1, censoredProximity));

      const delta = uNow - uPrev;
      const pExceed = normalCdf((uNow - criterion) / Math.max(1e-6, sd));

      meanGrid[idx] = uNow;
      sdGrid[idx] = sd;
      deltaGrid[idx] = delta;
      exceedProbGrid[idx] = pExceed;
      naiveKrigingGrid[idx] = idwNum / Math.max(1e-9, idwDen);

      if (uNow > maxConc) maxConc = uNow;
      if (sd > maxSd) maxSd = sd;
      if (uNow >= criterion) exceedCells++;
      if (uUnmit >= criterion) unmitigatedCells++;
    }
  }

  const cellAreaM2 = (widthM / cols) * (heightM / rows);
  const receptor = wells.find((w) => w.isReceptor) ?? wells[wells.length - 1];

  return {
    cols,
    rows,
    widthM,
    heightM,
    criterion,
    lor,
    covarianceKernel,
    variogramFit,
    meanGrid,
    sdGrid,
    deltaGrid,
    exceedProbGrid,
    naiveKrigingGrid,
    wells,
    maxConc,
    maxSd,
    plumeAreaExceedM2: exceedCells * cellAreaM2,
    unmitigatedAreaExceedM2: unmitigatedCells * cellAreaM2,
    receptorMean: receptor.posteriorMean,
    receptorExceedProb: receptor.exceedanceProb,
  };
}

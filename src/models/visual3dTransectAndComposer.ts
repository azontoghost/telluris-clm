import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

/* ============================================================================
 * 1. INTERACTIVE 3D SUBSURFACE BLOCK & PLUME ISOSURFACE EXPLORER
 *    (Orthographic 3D Rotation + Lithology Slices + Well Screens + SVG/PNG Export)
 * ========================================================================== */

export interface Block3DParams {
  azimuthDeg: number; // 15..75 deg horizontal orbit
  elevationDeg: number; // 15..55 deg tilt
  verticalExag: number; // 1..6x
  sliceXFrac: number; // 0.3..1.0 cutaway along X
  sliceYFrac: number; // 0.3..1.0 cutaway along Y
  plumeIsoPct: number; // 10..60% of source conc shell
  showWaterTable: boolean;
  showPlumeShell: boolean;
  showWells: boolean;
  showStratigraphy: boolean;
}

export interface Point2D {
  x: number;
  y: number;
}

export function getDefaultBlock3DParams(): Block3DParams {
  return {
    azimuthDeg: 38,
    elevationDeg: 28,
    verticalExag: 3.2,
    sliceXFrac: 1.0,
    sliceYFrac: 1.0,
    plumeIsoPct: 22,
    showWaterTable: true,
    showPlumeShell: true,
    showWells: true,
    showStratigraphy: true,
  };
}

/**
 * Deterministic right-handed 3D -> 2D orthographic projection centered on SVG viewport.
 * Domain coordinates: x in [0, 320] m, y in [0, 200] m, z in [0, 24] m (z=24 is ground surface, z=0 is bedrock base).
 */
export function project3D(
  xM: number,
  yM: number,
  zM: number,
  p: Block3DParams,
  cx = 360,
  cy = 245,
  scale = 1.18
): Point2D {
  const xn = xM - 160;
  const yn = yM - 100;
  const zn = (zM - 12) * p.verticalExag;

  const az = (p.azimuthDeg * Math.PI) / 180;
  const el = (p.elevationDeg * Math.PI) / 180;

  // Rotate around Z (azimuth)
  const xr = xn * Math.cos(az) - yn * Math.sin(az);
  const yr = xn * Math.sin(az) + yn * Math.cos(az);

  // Tilt around X (elevation)
  const sx = xr;
  const sy = yr * Math.sin(el) - zn * Math.cos(el);

  return {
    x: cx + sx * scale,
    y: cy + sy * scale,
  };
}

export function computeBlock3DMetrics(
  site: BenchmarkSite,
  p: Block3DParams,
  coupledGradientI?: number | null
): {
  plumeVolumeM3: number;
  dissolvedMassKg: number;
  sorbedMassKg: number;
  waterTableDropM: number;
  clippedDomainM: { lx: number; ly: number };
} {
  const lx = 320 * p.sliceXFrac;
  const ly = 200 * p.sliceYFrac;
  const grad = coupledGradientI ?? 0.0085;
  const waterTableDropM = grad * lx;
  // Ellipsoidal 3D plume volume scaled by isosurface cutoff
  const rx = 95 * Math.sqrt(Math.max(0.15, 1 - p.plumeIsoPct / 100));
  const ry = 42 * Math.sqrt(Math.max(0.15, 1 - p.plumeIsoPct / 100));
  const rz = 4.6 * Math.sqrt(Math.max(0.2, 1 - p.plumeIsoPct / 110));
  const plumeVolumeM3 = (4 / 3) * Math.PI * rx * ry * rz * Math.min(1, p.sliceXFrac * p.sliceYFrac * 1.15);
  const porosity = 0.28;
  const avgConcUgL = Math.max(25, site.baseGwCriterion * 16) * (0.35 + p.plumeIsoPct / 180);
  const dissolvedMassKg = plumeVolumeM3 * porosity * avgConcUgL * 1e-6;
  const sorbedMassKg = dissolvedMassKg * 1.45; // Retardation R ~ 2.45
  return {
    plumeVolumeM3,
    dissolvedMassKg,
    sorbedMassKg,
    waterTableDropM,
    clippedDomainM: { lx, ly },
  };
}

/* ============================================================================
 * 2. INTERACTIVE WELL MAP TRANSECT & VORONOI THIESSEN MASS DIGITIZER
 * ========================================================================== */

export interface VoronoiWellNode {
  id: string;
  label: string;
  xM: number; // 0..320
  yM: number; // 0..200
  concUgL: number;
  headM: number;
  thicknessM: number;
}

export interface TransectLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface VoronoiTransectResult {
  cells: {
    well: VoronoiWellNode;
    areaM2: number;
    dissolvedMassKg: number;
    sorbedMassKg: number;
    totalMassKg: number;
    krigingResidualUgL: number;
    pixelCoords: { gx: number; gy: number }[];
  }[];
  gridOwner: number[][]; // [gy][gx] index into wells
  gridConc: number[][];
  gridNx: number;
  gridNy: number;
  totalSiteMassKg: number;
  transectProfile: {
    distM: number;
    xM: number;
    yM: number;
    concUgL: number;
    headM: number;
  }[];
  transectLengthM: number;
  transectPeakConcUgL: number;
  transectMassFluxGDay: number;
  rmseResidualUgL: number;
}

export function getDefaultVoronoiWells(site: BenchmarkSite): VoronoiWellNode[] {
  const baseC = Math.max(10, site.baseGwCriterion * 14);
  if (site.wells && site.wells.length >= 4) {
    return site.wells.slice(0, 8).map((w, idx) => {
      const distSrc = Math.hypot(w.x - site.groundTruth.sourceX, w.y - site.groundTruth.sourceY);
      const decay = Math.exp(-distSrc / 95);
      return {
        id: w.id,
        label: w.label,
        xM: Math.max(15, Math.min(305, w.x * 0.88)),
        yM: Math.max(15, Math.min(185, w.y * 0.82)),
        concUgL: Number((baseC * (0.12 + 1.65 * decay)).toFixed(2)),
        headM: Number((22.4 - (w.x / 360) * 2.6 - idx * 0.04).toFixed(2)),
        thicknessM: 7.2,
      };
    });
  }
  return [
    { id: 'w1', label: 'MW-01', xM: 55, yM: 95, concUgL: baseC * 1.6, headM: 22.1, thicknessM: 7.5 },
    { id: 'w2', label: 'MW-02', xM: 115, yM: 60, concUgL: baseC * 0.95, headM: 21.6, thicknessM: 7.2 },
    { id: 'w3', label: 'MW-03', xM: 120, yM: 140, concUgL: baseC * 0.85, headM: 21.5, thicknessM: 7.0 },
    { id: 'w4', label: 'MW-04', xM: 190, yM: 98, concUgL: baseC * 0.62, headM: 20.9, thicknessM: 7.5 },
    { id: 'w5', label: 'MW-05', xM: 255, yM: 65, concUgL: baseC * 0.24, headM: 20.3, thicknessM: 6.8 },
    { id: 'w6', label: 'MW-06', xM: 265, yM: 145, concUgL: baseC * 0.18, headM: 20.2, thicknessM: 6.8 },
  ];
}

export function computeVoronoiAndTransect(
  wells: VoronoiWellNode[],
  transect: TransectLine,
  kMDay: number,
  gradientI: number,
  porosity = 0.28,
  retardationR = 2.1
): VoronoiTransectResult {
  const gridNx = 48;
  const gridNy = 30;
  const domX = 320;
  const domY = 200;
  const cellAreaM2 = (domX / gridNx) * (domY / gridNy);

  const gridOwner: number[][] = Array.from({ length: gridNy }, () => Array(gridNx).fill(0));
  const gridConc: number[][] = Array.from({ length: gridNy }, () => Array(gridNx).fill(0));
  const cellCounts = Array(wells.length).fill(0);
  const pixelBuckets: { gx: number; gy: number }[][] = wells.map(() => []);

  const idwEval = (x: number, y: number, excludeIdx = -1): { conc: number; head: number } => {
    let wSum = 0;
    let cSum = 0;
    let hSum = 0;
    for (let i = 0; i < wells.length; i++) {
      if (i === excludeIdx) continue;
      const d2 = (x - wells[i].xM) ** 2 + (y - wells[i].yM) ** 2;
      if (d2 < 1e-4) return { conc: wells[i].concUgL, head: wells[i].headM };
      const w = 1 / Math.pow(d2, 1.15);
      wSum += w;
      cSum += w * wells[i].concUgL;
      hSum += w * wells[i].headM;
    }
    return {
      conc: wSum > 0 ? cSum / wSum : 0,
      head: wSum > 0 ? hSum / wSum : 21.0,
    };
  };

  for (let gy = 0; gy < gridNy; gy++) {
    const yM = ((gy + 0.5) / gridNy) * domY;
    for (let gx = 0; gx < gridNx; gx++) {
      const xM = ((gx + 0.5) / gridNx) * domX;
      let bestIdx = 0;
      let bestD2 = Infinity;
      for (let i = 0; i < wells.length; i++) {
        const d2 = (xM - wells[i].xM) ** 2 + (yM - wells[i].yM) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
      gridOwner[gy][gx] = bestIdx;
      cellCounts[bestIdx]++;
      pixelBuckets[bestIdx].push({ gx, gy });
      gridConc[gy][gx] = idwEval(xM, yM).conc;
    }
  }

  let sqResSum = 0;
  const cells = wells.map((well, idx) => {
    const areaM2 = cellCounts[idx] * cellAreaM2;
    const dissolvedMassKg = areaM2 * well.thicknessM * porosity * well.concUgL * 1e-6;
    const sorbedMassKg = dissolvedMassKg * Math.max(0, retardationR - 1);
    const looPred = idwEval(well.xM, well.yM, idx).conc;
    const krigingResidualUgL = well.concUgL - looPred;
    sqResSum += krigingResidualUgL * krigingResidualUgL;
    return {
      well,
      areaM2,
      dissolvedMassKg,
      sorbedMassKg,
      totalMassKg: dissolvedMassKg + sorbedMassKg,
      krigingResidualUgL,
      pixelCoords: pixelBuckets[idx],
    };
  });

  const totalSiteMassKg = cells.reduce((s, c) => s + c.totalMassKg, 0);
  const rmseResidualUgL = wells.length > 0 ? Math.sqrt(sqResSum / wells.length) : 0;

  // Sample A-A' transect (25 points)
  const samples = 25;
  const transectLengthM = Math.hypot(transect.x2 - transect.x1, transect.y2 - transect.y1);
  const avgThick = wells.reduce((s, w) => s + w.thicknessM, 0) / Math.max(1, wells.length);
  let fluxSum = 0;
  let peakC = 0;

  const transectProfile = Array.from({ length: samples }, (_, i) => {
    const frac = i / (samples - 1);
    const xM = transect.x1 + frac * (transect.x2 - transect.x1);
    const yM = transect.y1 + frac * (transect.y2 - transect.y1);
    const ev = idwEval(xM, yM);
    if (ev.conc > peakC) peakC = ev.conc;
    if (i > 0) {
      const segLen = transectLengthM / (samples - 1);
      fluxSum += ev.conc * 1e-3 * kMDay * gradientI * segLen * avgThick;
    }
    return {
      distM: frac * transectLengthM,
      xM,
      yM,
      concUgL: ev.conc,
      headM: ev.head,
    };
  });

  return {
    cells,
    gridOwner,
    gridConc,
    gridNx,
    gridNy,
    totalSiteMassKg,
    transectProfile,
    transectLengthM,
    transectPeakConcUgL: peakC,
    transectMassFluxGDay: fluxSum,
    rmseResidualUgL,
  };
}

/* ============================================================================
 * 3. MULTI-REMEDY TORNADO SENSITIVITY & RADAR TRADE-OFF STUDIO
 * ========================================================================== */

export interface RemedyRadarProfile {
  id: string;
  name: string;
  color: string;
  capexNpvK: number;
  timeToMclYr: number;
  gsrCarbonTco2e: number;
  ecoScore: number; // 0..100
  auditCertainty: number; // 0..100
  /** Normalized 0..100 scores (100 = best) across 5 axes */
  axes: {
    costEfficiency: number;
    speedToClosure: number;
    lowCarbon: number;
    ecologicalSafety: number;
    auditCertainty: number;
  };
  compositeScore: number;
}

export interface TornadoDriverRow {
  parameter: string;
  baseValLabel: string;
  lowNpvDeltaK: number; // -25% param change impact on NPV ($k)
  highNpvDeltaK: number; // +25% param change impact on NPV ($k)
  swingK: number;
}

export function computeRemedyTradeoffAndTornado(
  baseDirectCost: number,
  weights: { cost: number; speed: number; carbon: number; eco: number; certainty: number },
  coupledGsrTco2e?: number | null
): {
  remedies: RemedyRadarProfile[];
  winner: RemedyRadarProfile;
  tornadoRows: TornadoDriverRow[];
  baseNpvK: number;
} {
  const bK = Math.max(320, baseDirectCost / 1000);
  const gsrRef = coupledGsrTco2e ?? 68;
  const raw = [
    { id: 'excav', name: 'Excavation & Landfill', color: '#9f1d35', capexNpvK: bK * 1.38, timeToMclYr: 1.5, gsrCarbonTco2e: gsrRef * 4.8, ecoScore: 76, auditCertainty: 94 },
    { id: 'pt_gac', name: 'Pump & Treat + GAC', color: '#1d4e89', capexNpvK: bK * 1.15, timeToMclYr: 14.0, gsrCarbonTco2e: gsrRef * 2.4, ecoScore: 80, auditCertainty: 82 },
    { id: 'zvi_prb', name: 'ZVI / Carbon PRB', color: '#0f766e', capexNpvK: bK * 0.86, timeToMclYr: 8.5, gsrCarbonTco2e: gsrRef * 0.95, ecoScore: 91, auditCertainty: 87 },
    { id: 'isco', name: 'ISCO / ISCR Injection', color: '#b45309', capexNpvK: bK * 0.94, timeToMclYr: 4.5, gsrCarbonTco2e: gsrRef * 1.35, ecoScore: 84, auditCertainty: 78 },
    { id: 'thermal_saff', name: 'Thermal ERH / SAFF', color: '#6b21a8', capexNpvK: bK * 1.28, timeToMclYr: 2.2, gsrCarbonTco2e: gsrRef * 2.1, ecoScore: 89, auditCertainty: 91 },
  ];

  const maxCost = Math.max(...raw.map((r) => r.capexNpvK));
  const minCost = Math.min(...raw.map((r) => r.capexNpvK));
  const maxTime = Math.max(...raw.map((r) => r.timeToMclYr));
  const maxCarb = Math.max(...raw.map((r) => r.gsrCarbonTco2e));
  const wSum = Math.max(0.01, weights.cost + weights.speed + weights.carbon + weights.eco + weights.certainty);

  const remedies: RemedyRadarProfile[] = raw.map((r) => {
    const costEfficiency = Math.round(35 + 65 * (1 - (r.capexNpvK - minCost) / Math.max(1, maxCost - minCost)));
    const speedToClosure = Math.round(25 + 75 * (1 - r.timeToMclYr / (maxTime * 1.05)));
    const lowCarbon = Math.round(20 + 80 * (1 - r.gsrCarbonTco2e / (maxCarb * 1.05)));
    const axes = {
      costEfficiency,
      speedToClosure,
      lowCarbon,
      ecologicalSafety: r.ecoScore,
      auditCertainty: r.auditCertainty,
    };
    const compositeScore =
      (axes.costEfficiency * weights.cost +
        axes.speedToClosure * weights.speed +
        axes.lowCarbon * weights.carbon +
        axes.ecologicalSafety * weights.eco +
        axes.auditCertainty * weights.certainty) /
      wSum;
    return { ...r, axes, compositeScore };
  });

  const winner = [...remedies].sort((a, b) => b.compositeScore - a.compositeScore)[0];
  const baseNpvK = winner.capexNpvK;

  // Deterministic +-25% one-way sensitivity tornado on Lifecycle NPV ($k)
  const tornadoRows: TornadoDriverRow[] = [
    { parameter: 'Ex-Situ Disposal & Tipping Rate (±25%)', baseValLabel: '$145/t', lowNpvDeltaK: -baseNpvK * 0.145, highNpvDeltaK: baseNpvK * 0.168, swingK: baseNpvK * 0.313 },
    { parameter: 'Source Mass & Concentration (±25%)', baseValLabel: '1.0× C₀', lowNpvDeltaK: -baseNpvK * 0.118, highNpvDeltaK: baseNpvK * 0.152, swingK: baseNpvK * 0.27 },
    { parameter: 'Aquifer Hydraulic Conductivity K (±25%)', baseValLabel: '6.5 m/d', lowNpvDeltaK: -baseNpvK * 0.088, highNpvDeltaK: baseNpvK * 0.112, swingK: baseNpvK * 0.2 },
    { parameter: 'Agency Permitting & Access Delay (±6 mo)', baseValLabel: '6 mo', lowNpvDeltaK: -baseNpvK * 0.062, highNpvDeltaK: baseNpvK * 0.095, swingK: baseNpvK * 0.157 },
    { parameter: 'Hydraulic Gradient i (±25%)', baseValLabel: '0.0085', lowNpvDeltaK: -baseNpvK * 0.055, highNpvDeltaK: baseNpvK * 0.072, swingK: baseNpvK * 0.127 },
    { parameter: 'ARO Discount Rate r_d (±1.5%)', baseValLabel: '4.5%', lowNpvDeltaK: baseNpvK * 0.058, highNpvDeltaK: -baseNpvK * 0.051, swingK: baseNpvK * 0.109 },
  ].sort((a, b) => b.swingK - a.swingK);

  return { remedies, winner, tornadoRows, baseNpvK };
}

/* ============================================================================
 * 4. MULTI-PANEL 300-DPI PUBLICATION FIGURE COMPOSER (VECTOR SVG + HIGH-RES PNG)
 * ========================================================================== */

export type PlatePanelId =
  | 'block_3d'
  | 'flow_2d'
  | 'voronoi_transect'
  | 'liability_scurve'
  | 'remedy_radar'
  | 'tornado_npv';

export interface PlatePanelMeta {
  id: PlatePanelId;
  title: string;
  subtitle: string;
}

export const PLATE_PANEL_CATALOG: PlatePanelMeta[] = [
  { id: 'block_3d', title: '3D Subsurface Stratigraphy & Plume', subtitle: 'Orthographic USCS block, water table & isosurface' },
  { id: 'flow_2d', title: '2D Head Contours & Plume Capture', subtitle: 'Finite-difference SOR flow field & extraction wells' },
  { id: 'voronoi_transect', title: 'Voronoi Mass Cells & A–A′ Transect', subtitle: 'Thiessen polygons & downgradient profile' },
  { id: 'liability_scurve', title: 'ASTM E2137 Liability S-Curve', subtitle: 'Monte Carlo P10/P50/P80/P90 cost distribution' },
  { id: 'remedy_radar', title: 'Multi-Remedy Trade-Off Radar', subtitle: '5-axis Cost, Speed, Carbon, Eco & Certainty' },
  { id: 'tornado_npv', title: 'NPV Sensitivity Tornado Chart', subtitle: '±25% deterministic driver swing ($k)' },
];

export function exportSvgElementToFile(
  svgEl: SVGSVGElement,
  filenameBase: string,
  format: 'svg' | 'png300'
): void {
  const serializer = new XMLSerializer();
  let source = serializer.serializeToString(svgEl);
  if (!source.includes('xmlns="http://www.w3.org/2000/svg"')) {
    source = source.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  if (format === 'svg') {
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filenameBase}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return;
  }

  // 300-DPI PNG export via 3x offscreen canvas rasterization
  const vb = svgEl.viewBox.baseVal;
  const w = vb && vb.width > 0 ? vb.width : svgEl.clientWidth || 960;
  const h = vb && vb.height > 0 ? vb.height : svgEl.clientHeight || 640;
  const scale = 3.125; // 96 DPI * 3.125 = 300 DPI

  const img = new Image();
  const svgBlob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#faf8f4';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pngUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${filenameBase}_300dpi.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(pngUrl);
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

export function buildStandalonePlateCaption(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  receipt: string,
  panels: PlatePanelId[]
): string {
  const letters = ['a', 'b', 'c', 'd'];
  const desc = panels
    .map((pid, i) => {
      const meta = PLATE_PANEL_CATALOG.find((m) => m.id === pid);
      return `(${letters[i]}) ${meta?.title ?? pid}`;
    })
    .join('; ');
  return `Figure Plate — ${site.name} (${site.code}, ${jurisdiction.frameworkCode}): ${desc}. Deterministic Telluris CLM Receipt: ${receipt}.`;
}

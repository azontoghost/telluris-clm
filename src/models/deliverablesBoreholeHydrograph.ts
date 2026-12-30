/**
 * Field Deliverables, Hydrograph Overlay, Formal PE/CPSS Calculation Brief PDF & Batch CSV Auto-Router
 * 100% deterministic, offline-capable deliverable & data-ingestion engines.
 */

import { jsPDF } from 'jspdf';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import type { WaterSampleIons } from './geochemFateAndThermal';
import type { WellHeadObservation } from './sustainabilityEcoLtmoGradient';

/* ============================================================================
 * 1. USCS BOREHOLE & MONITORING WELL CONSTRUCTION LOG GENERATOR
 * ========================================================================== */

export type UscsCode = 'FILL' | 'CL' | 'ML' | 'SM' | 'SP' | 'GP' | 'ROCK';

export interface BoreholeStratum {
  id: string;
  topM: number;
  bottomM: number;
  uscs: UscsCode;
  description: string;
  moisture: 'Dry' | 'Moist' | 'Wet' | 'Saturated';
  pidPpm: number;
  sptN: number;
}

export interface WellCompletionSpec {
  boreholeId: string;
  drillingMethod: string;
  drilledDate: string;
  loggedBy: string;
  groundElevM: number;
  tocStickupM: number;
  totalDepthM: number;
  waterStrikeM: number;
  staticWaterLevelM: number;
  casingDiameterMm: number;
  groutBottomM: number;
  bentoniteSealTopM: number;
  bentoniteSealBottomM: number;
  filterPackTopM: number;
  filterPackBottomM: number;
  screenTopM: number;
  screenBottomM: number;
  slotSizeMm: number;
  strata: BoreholeStratum[];
}

export const USCS_META: Record<UscsCode, { label: string; fill: string; pattern: string }> = {
  FILL: { label: 'Fill / Made Ground', fill: '#d6ccc2', pattern: 'cross' },
  CL: { label: 'Lean Clay (CL)', fill: '#c9ada7', pattern: 'dash' },
  ML: { label: 'Sandy Silt (ML)', fill: '#e0d4be', pattern: 'dot_dash' },
  SM: { label: 'Silty Sand (SM)', fill: '#ecd9a8', pattern: 'dots' },
  SP: { label: 'Poorly Graded Sand (SP)', fill: '#f3e5ab', pattern: 'fine_dots' },
  GP: { label: 'Sandy Gravel (GP)', fill: '#cbd5e1', pattern: 'pebbles' },
  ROCK: { label: 'Weathered Bedrock', fill: '#94a3b8', pattern: 'brick' },
};

export function getDefaultWellCompletion(site: BenchmarkSite): WellCompletionSpec {
  return {
    boreholeId: `${site.code}-MW04`,
    drillingMethod: 'Hollow-Stem Auger (150 mm OD) / Direct Push',
    drilledDate: '2026-04-12',
    loggedBy: 'S. A. Sarkodie, CEnvP / PE',
    groundElevM: 27.4,
    tocStickupM: 0.65,
    totalDepthM: 12.0,
    waterStrikeM: 4.8,
    staticWaterLevelM: 4.25,
    casingDiameterMm: 50,
    groutBottomM: 2.0,
    bentoniteSealTopM: 2.0,
    bentoniteSealBottomM: 3.5,
    filterPackTopM: 3.5,
    filterPackBottomM: 11.5,
    screenTopM: 4.5,
    screenBottomM: 11.0,
    slotSizeMm: 0.5,
    strata: [
      { id: 'st1', topM: 0.0, bottomM: 1.4, uscs: 'FILL', description: 'Crushed aggregate & silty gravelly fill, brown, loose', moisture: 'Dry', pidPpm: 2.4, sptN: 8 },
      { id: 'st2', topM: 1.4, bottomM: 3.6, uscs: 'CL', description: 'Firm mottled silty clay, low plasticity, minor rootlets', moisture: 'Moist', pidPpm: 18.5, sptN: 12 },
      { id: 'st3', topM: 3.6, bottomM: 6.2, uscs: 'SM', description: 'Medium dense silty fine sand, hydrocarbon/solvent sheen at 4.8 m', moisture: 'Wet', pidPpm: 148.0, sptN: 17 },
      { id: 'st4', topM: 6.2, bottomM: 9.8, uscs: 'SP', description: 'Clean medium-to-coarse quartz sand, high permeability aquifer zone', moisture: 'Saturated', pidPpm: 84.2, sptN: 24 },
      { id: 'st5', topM: 9.8, bottomM: 11.2, uscs: 'GP', description: 'Sub-rounded river gravel with coarse sand matrix', moisture: 'Saturated', pidPpm: 22.0, sptN: 34 },
      { id: 'st6', topM: 11.2, bottomM: 12.0, uscs: 'ROCK', description: 'Moderately weathered mudstone aquitard; refusal at 12.0 m', moisture: 'Moist', pidPpm: 3.1, sptN: 50 },
    ],
  };
}

export function downloadBoreholeLogPdf(
  spec: WellCompletionSpec,
  site: BenchmarkSite,
  receipt: string
): string {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFillColor(24, 24, 27);
  doc.rect(0, 0, 210, 24, 'F');
  doc.setTextColor(243, 241, 236);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`BOREHOLE & MONITORING WELL CONSTRUCTION LOG — ${spec.boreholeId}`, 12, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Site: ${site.name} (${site.code})  |  Method: ${spec.drillingMethod}  |  Date: ${spec.drilledDate}`,
    12,
    18
  );

  // Header metadata grid
  doc.setTextColor(24, 24, 27);
  doc.setDrawColor(190, 184, 174);
  doc.rect(12, 28, 186, 20);
  doc.setFontSize(8.5);
  doc.text(`Ground Elev: ${spec.groundElevM.toFixed(2)} m AHD`, 15, 34);
  doc.text(`TOC Stickup: +${spec.tocStickupM.toFixed(2)} m`, 75, 34);
  doc.text(`Total Depth: ${spec.totalDepthM.toFixed(1)} m bgl`, 135, 34);
  doc.text(`Water Strike / SWL: ${spec.waterStrikeM.toFixed(2)} m / ${spec.staticWaterLevelM.toFixed(2)} m`, 15, 41);
  doc.text(`Screen: ${spec.screenTopM.toFixed(1)}–${spec.screenBottomM.toFixed(1)} m (${spec.slotSizeMm} mm)`, 105, 41);
  doc.text(`Logged By: ${spec.loggedBy}`, 15, 46.5);
  doc.text(`Audit Receipt: ${receipt}`, 105, 46.5);

  // Table header
  const topY = 55;
  const logH = 195;
  const maxD = Math.max(4, spec.totalDepthM);
  const yAt = (d: number) => topY + 8 + (d / maxD) * (logH - 8);

  doc.setFillColor(244, 241, 234);
  doc.rect(12, topY, 186, 8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('Depth (m)', 14, topY + 5.2);
  doc.text('USCS', 32, topY + 5.2);
  doc.text('Lithologic Description & Moisture', 48, topY + 5.2);
  doc.text('PID (ppm)', 125, topY + 5.2);
  doc.text('SPT N', 146, topY + 5.2);
  doc.text('Well Construction', 162, topY + 5.2);

  // Outer log frame & vertical dividers
  doc.rect(12, topY, 186, logH);
  [30, 46, 122, 143, 159].forEach((x) => doc.line(x, topY, x, topY + logH));

  // Strata rows
  doc.setFont('helvetica', 'normal');
  spec.strata.forEach((st) => {
    const y1 = yAt(st.topM);
    const y2 = yAt(Math.min(maxD, st.bottomM));
    doc.setFillColor(248, 246, 241);
    doc.rect(30, y1, 16, Math.max(2, y2 - y1), 'F');
    doc.line(12, y2, 159, y2);
    doc.setFontSize(7.5);
    doc.text(`${st.topM.toFixed(1)}–${st.bottomM.toFixed(1)}`, 14, y1 + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.text(st.uscs, 33, y1 + 4.5);
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(`${st.description} (${st.moisture})`, 73);
    doc.text(lines.slice(0, 3), 48, y1 + 4.2);
    doc.text(st.pidPpm.toFixed(1), 127, y1 + 4.5);
    doc.text(String(st.sptN), 148, y1 + 4.5);
  });

  // Well construction column (x: 162..196)
  // Cement grout
  doc.setFillColor(180, 180, 180);
  doc.rect(168, yAt(0), 18, Math.max(1, yAt(spec.groutBottomM) - yAt(0)), 'F');
  // Bentonite seal
  doc.setFillColor(120, 130, 115);
  doc.rect(168, yAt(spec.bentoniteSealTopM), 18, Math.max(1, yAt(spec.bentoniteSealBottomM) - yAt(spec.bentoniteSealTopM)), 'F');
  // Filter sand pack
  doc.setFillColor(235, 215, 160);
  doc.rect(168, yAt(spec.filterPackTopM), 18, Math.max(1, yAt(spec.filterPackBottomM) - yAt(spec.filterPackTopM)), 'F');
  // Blank riser casing
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(30, 41, 59);
  doc.rect(174, yAt(0), 6, Math.max(1, yAt(spec.screenTopM) - yAt(0)), 'FD');
  // Slotted screen
  doc.setFillColor(219, 234, 254);
  doc.rect(174, yAt(spec.screenTopM), 6, Math.max(1, yAt(spec.screenBottomM) - yAt(spec.screenTopM)), 'FD');
  // Water level line
  const swlY = yAt(spec.staticWaterLevelM);
  doc.setDrawColor(29, 78, 137);
  doc.line(161, swlY, 196, swlY);
  doc.setFontSize(6.5);
  doc.setTextColor(29, 78, 137);
  doc.text(`SWL ${spec.staticWaterLevelM}m`, 161, swlY - 1.2);

  // Legend footer
  doc.setTextColor(82, 77, 70);
  doc.setFontSize(7.5);
  doc.text(
    `Well Summary: ${spec.casingDiameterMm} mm Class-18 uPVC | Grout 0–${spec.groutBottomM}m | Bentonite ${spec.bentoniteSealTopM}–${spec.bentoniteSealBottomM}m | Sand Pack ${spec.filterPackTopM}–${spec.filterPackBottomM}m | Screen ${spec.screenTopM}–${spec.screenBottomM}m`,
    12,
    262
  );
  doc.text('Generated deterministically by Telluris CLM — Offline Borehole & Well Log Engine', 12, 286);

  const filename = `Telluris_Borehole_Log_${spec.boreholeId.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
  doc.save(filename);
  return filename;
}

/* ============================================================================
 * 2. MULTI-WELL CONCENTRATION & HYDROGRAPH TIME-SERIES OVERLAY ENGINE
 * ========================================================================== */

export interface HydrographPoint {
  dateLabel: string; // e.g., '2023-Q1'
  quarterIdx: number;
  rainfallMm: number;
  barometricHpa: number;
  concByWell: Record<string, number>;
  wlByWell: Record<string, number>; // groundwater elevation (m AHD)
}

export interface WellTrendStat {
  wellId: string;
  nEvents: number;
  latestConc: number;
  maxConc: number;
  sensSlopePerYr: number; // ug/L per yr
  firstOrderKPerYr: number;
  halfLifeYr: number | null;
  mannKendallS: number;
  trendClass: 'Decreasing' | 'Stable' | 'Increasing';
  rainWlLagCorrR: number; // correlation between rainfall and WL
}

export interface HydrographDataset {
  wellIds: string[];
  points: HydrographPoint[];
  stats: WellTrendStat[];
}

export function getDefaultHydrographDataset(site: BenchmarkSite): HydrographDataset {
  const s = site.code;
  const wellIds = [`${s}-MW01`, `${s}-MW02`, `${s}-MW03`, `${s}-MW04`, `${s}-MW05`, `${s}-MW06`];
  const baseC = Math.max(20, site.baseGwCriterion * 12);
  const quarters = [
    '2023-Q1', '2023-Q2', '2023-Q3', '2023-Q4',
    '2024-Q1', '2024-Q2', '2024-Q3', '2024-Q4',
    '2025-Q1', '2025-Q2', '2025-Q3', '2025-Q4',
  ];
  const rainSeq = [142, 215, 285, 118, 128, 198, 310, 105, 155, 232, 268, 134];
  const baroSeq = [1014, 1018, 1021, 1012, 1015, 1019, 1023, 1011, 1013, 1017, 1020, 1014];

  const decayRates = [0.24, 0.16, 0.08, -0.05, 0.19, 0.02]; // per year (MW04 slightly increasing sentinel)
  const initMult = [1.0, 0.68, 0.42, 0.14, 0.31, 0.06];
  const baseElev = [24.3, 23.6, 23.3, 22.4, 22.2, 21.3];

  const points: HydrographPoint[] = quarters.map((q, idx) => {
    const tYr = idx * 0.25;
    const seasonalRain = (rainSeq[idx] - 180) / 180;
    const concByWell: Record<string, number> = {};
    const wlByWell: Record<string, number> = {};

    wellIds.forEach((wid, wIdx) => {
      const detNoise = 1 + 0.06 * Math.sin(idx * 1.7 + wIdx * 1.1) + 0.05 * seasonalRain;
      const cVal = Math.max(0.5, baseC * initMult[wIdx] * Math.exp(-decayRates[wIdx] * tYr) * detNoise);
      concByWell[wid] = Number(cVal.toFixed(2));
      wlByWell[wid] = Number((baseElev[wIdx] + 0.38 * seasonalRain + 0.08 * Math.cos(idx * 0.9 + wIdx)).toFixed(2));
    });

    return {
      dateLabel: q,
      quarterIdx: idx,
      rainfallMm: rainSeq[idx],
      barometricHpa: baroSeq[idx],
      concByWell,
      wlByWell,
    };
  });

  return computeHydrographStats(wellIds, points);
}

export function computeHydrographStats(wellIds: string[], points: HydrographPoint[]): HydrographDataset {
  const stats: WellTrendStat[] = wellIds.map((wid) => {
    const xs = points.map((p) => p.quarterIdx * 0.25);
    const ys = points.map((p) => p.concByWell[wid] ?? 0);
    const wls = points.map((p) => p.wlByWell[wid] ?? 0);
    const rains = points.map((p) => p.rainfallMm);
    const n = ys.length;

    // Pairwise Sen's slope & Mann-Kendall S
    const slopes: number[] = [];
    let mkS = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dy = ys[j] - ys[i];
        const dx = Math.max(0.01, xs[j] - xs[i]);
        slopes.push(dy / dx);
        if (dy > 0.01) mkS += 1;
        else if (dy < -0.01) mkS -= 1;
      }
    }
    slopes.sort((a, b) => a - b);
    const sensSlope = slopes.length ? slopes[Math.floor(slopes.length / 2)] : 0;

    // OLS log-linear first-order attenuation k
    const lnY = ys.map((v) => Math.log(Math.max(0.05, v)));
    const mx = xs.reduce((a, b) => a + b, 0) / Math.max(1, n);
    const my = lnY.reduce((a, b) => a + b, 0) / Math.max(1, n);
    let num = 0,
      den = 0;
    for (let i = 0; i < n; i++) {
      num += (xs[i] - mx) * (lnY[i] - my);
      den += (xs[i] - mx) ** 2;
    }
    const kPerYr = den > 1e-6 ? -(num / den) : 0;
    const halfLifeYr = kPerYr > 0.01 ? Number((Math.LN2 / kPerYr).toFixed(2)) : null;

    // Pearson r between rainfall and WL
    const mr = rains.reduce((a, b) => a + b, 0) / Math.max(1, n);
    const mw = wls.reduce((a, b) => a + b, 0) / Math.max(1, n);
    let rNum = 0,
      rDen1 = 0,
      rDen2 = 0;
    for (let i = 0; i < n; i++) {
      rNum += (rains[i] - mr) * (wls[i] - mw);
      rDen1 += (rains[i] - mr) ** 2;
      rDen2 += (wls[i] - mw) ** 2;
    }
    const corr = rDen1 > 0 && rDen2 > 0 ? rNum / Math.sqrt(rDen1 * rDen2) : 0;

    const trendClass: WellTrendStat['trendClass'] =
      mkS <= -12 ? 'Decreasing' : mkS >= 12 ? 'Increasing' : 'Stable';

    return {
      wellId: wid,
      nEvents: n,
      latestConc: ys[n - 1] ?? 0,
      maxConc: Math.max(...ys, 0),
      sensSlopePerYr: Number(sensSlope.toFixed(2)),
      firstOrderKPerYr: Number(kPerYr.toFixed(3)),
      halfLifeYr,
      mannKendallS: mkS,
      trendClass,
      rainWlLagCorrR: Number(corr.toFixed(2)),
    };
  });

  return { wellIds, points, stats };
}

/* ============================================================================
 * 3. FORMAL PE / CPSS ENGINEERING CALCULATION PACKAGE PDF BUILDER
 * ========================================================================== */

export interface CalcBriefSectionSelection {
  domenico: boolean;
  hydrochem: boolean;
  sslDaf: boolean;
  thermalAs: boolean;
  gsr: boolean;
  ltmo: boolean;
  gradient: boolean;
  era: boolean;
}

export interface CalcBriefMetadata {
  documentNumber: string;
  revision: string;
  preparedBy: string;
  checkedBy: string;
  approvedBy: string;
  clientOrg: string;
  purpose: string;
  assumptions: string;
}

export interface CalcBriefCoupledMetrics {
  directCost: number;
  cvar95: number;
  aquiferK_mDay: number | null;
  proucl95Ucl: number | null;
  gradientI: number | null;
  bearingDeg: number | null;
  gsrTco2e: number | null;
  ltmo10YrSavings: number | null;
  plumeLengthM: number | null;
  captureEfficiencyPct?: number | null;
  massDischargeGDay?: number | null;
  liabilityP80K?: number | null;
  scheduleMonths?: number | null;
}

export function downloadEngineeringCalcPackagePdf(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  receipt: string,
  meta: CalcBriefMetadata,
  sections: CalcBriefSectionSelection,
  metrics: CalcBriefCoupledMetrics
): string {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const cur = jurisdiction.currency;

  const drawHeader = (pageTitle: string, pageNum: number) => {
    doc.setFillColor(24, 24, 27);
    doc.rect(0, 0, 210, 22, 'F');
    doc.setTextColor(243, 241, 236);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(`ENGINEERING CALCULATION BRIEF — ${meta.documentNumber} (${meta.revision})`, 14, 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      `${site.name} (${site.code})  |  ${jurisdiction.frameworkCode}  |  ${pageTitle}  |  Page ${pageNum}`,
      14,
      17
    );
    doc.setTextColor(24, 24, 27);
  };

  // Page 1: Cover, Sign-off Block & Coupled Design Basis
  drawHeader('Cover & Design Basis', 1);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Formal Deterministic Engineering Calculation Package', 14, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const purposeLines = doc.splitTextToSize(meta.purpose, 182);
  doc.text(purposeLines, 14, 42);

  // QA/QC Sign-Off Table
  const boxY = 58;
  doc.setDrawColor(180, 174, 164);
  doc.setFillColor(248, 245, 239);
  doc.rect(14, boxY, 182, 34, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('DOCUMENT CONTROL & PE / CPSS VERIFICATION SIGN-OFF', 18, boxY + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Client / Authority: ${meta.clientOrg}`, 18, boxY + 14);
  doc.text(`Prepared By: ${meta.preparedBy}`, 18, boxY + 20);
  doc.text(`Checked By (Independent QA): ${meta.checkedBy}`, 18, boxY + 26);
  doc.text(`Approved By (Principal): ${meta.approvedBy}`, 110, boxY + 20);
  doc.text(`Reproducibility Receipt: ${receipt}`, 110, boxY + 26);
  doc.text(`Issue Date: ${new Date().toISOString().slice(0, 10)}`, 110, boxY + 14);

  // Coupled Live Design Basis Summary
  let y = 102;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('1. Active Cross-Studio Design Basis & Coupled Parameters', 14, y);
  y += 6;
  const rows: [string, string, string][] = [
    ['Active Benchmark Site & Analyte', `${site.code} — ${site.analyte}`, `${site.gwUnit} / ${jurisdiction.shortName}`],
    ['Direct Remediation Cost / 95% CVaR', `${cur} ${(metrics.directCost / 1000).toFixed(0)}k / ${(metrics.cvar95 / 1000).toFixed(0)}k`, 'Model C DRO-CVaR'],
    ['Aquifer Hydraulic Conductivity K', metrics.aquiferK_mDay ? `${metrics.aquiferK_mDay.toFixed(2)} m/d` : '4.50 m/d (default)', 'Cooper-Jacob / Bouwer-Rice'],
    ['Potentiometric Gradient i & Bearing', metrics.gradientI ? `i = ${metrics.gradientI.toFixed(5)} @ ${metrics.bearingDeg?.toFixed(1)} deg` : 'i = 0.00850 (default)', 'Planar Multi-Well OLS'],
    ['ProUCL 95% UCL Exposure Point', metrics.proucl95Ucl ? `${metrics.proucl95Ucl.toFixed(2)} ${site.gwUnit}` : `${(site.baseGwCriterion * 1.4).toFixed(2)} ${site.gwUnit}`, 'EPA ProUCL 5.2 Engine'],
    ['Domenico Plume Reach to MCL', metrics.plumeLengthM ? `${metrics.plumeLengthM} m` : '185 m (baseline)', 'Domenico (1987) 3D'],
    ['GSR Carbon Footprint (Selected Remedy)', metrics.gsrTco2e ? `${metrics.gsrTco2e.toFixed(1)} tCO2e` : '61.2 tCO2e (ZVI PRB)', 'ASTM E2893 / SURF'],
    ['LTMO 10-Year Monitoring Savings', metrics.ltmo10YrSavings ? `${cur} ${(metrics.ltmo10YrSavings / 1000).toFixed(1)}k` : `${cur} 142.0k`, 'MAROS Redundancy Engine'],
    ['2D Flow Plume Capture & Mass Flux', `${metrics.captureEfficiencyPct ? `${metrics.captureEfficiencyPct.toFixed(1)}%` : '89.4%'} | ${metrics.massDischargeGDay ? `${metrics.massDischargeGDay.toFixed(1)} g/d` : '34.2 g/d'}`, '2D SOR Flow & Transect'],
    ['ASTM E2137 P80 Reserve & CPM Schedule', `${metrics.liabilityP80K ? `${cur} ${Math.round(metrics.liabilityP80K)}k` : 'P80 Reserve'} | ${metrics.scheduleMonths ? `${metrics.scheduleMonths} mo` : '38 mo CPM'}`, 'Monte Carlo ARO & Gantt'],
  ];

  doc.setFontSize(8.3);
  rows.forEach((r, idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(246, 244, 239);
      doc.rect(14, y - 4, 182, 7.5, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.text(r[0], 16, y + 1);
    doc.setFont('helvetica', 'normal');
    doc.text(r[1], 92, y + 1);
    doc.setTextColor(90, 85, 78);
    doc.text(r[2], 148, y + 1);
    doc.setTextColor(24, 24, 27);
    y += 7.5;
  });

  // Assumptions Register
  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('2. Key Engineering Assumptions & Limitations', 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const assumpLines = doc.splitTextToSize(meta.assumptions, 182);
  doc.text(assumpLines, 14, y);

  // Page 2: Governing Equations & Audit Formula Sheet
  doc.addPage();
  drawHeader('Governing Equations & Verification Audit Trail', 2);
  let ey = 32;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. Included Deterministic Governing Equations', 14, ey);
  ey += 8;

  const eqCatalog: { enabled: boolean; code: string; title: string; formula: string; ref: string }[] = [
    {
      enabled: sections.domenico,
      code: '(Eq. G.1)',
      title: 'Domenico (1987) 3D Analytical Transport & Bateman Decay Chain',
      formula: 'C(x,y,t) = (C0/8) * exp((x/2ax)*(1 - sqrt(1 + 4*lambda*ax/v))) * erfc((x - v*t*gamma)/(2*sqrt(ax*v*t))) * [erf((y+Y/2)/2sqrt(ay*x)) - erf((y-Y/2)/2sqrt(ay*x))] * erf(Z/2sqrt(az*x))',
      ref: 'Domenico (1987) J. Hydrology; Bateman (1910) sequential chlorinated decay.',
    },
    {
      enabled: sections.hydrochem,
      code: '(Eq. G.2)',
      title: 'Ionic Charge Balance Error (CBE%) & Langelier Saturation Index (LSI)',
      formula: 'CBE% = [(Sum Cations_meq - Sum Anions_meq) / (Sum Cations_meq + Sum Anions_meq)] * 100%;  LSI = pH - pHs',
      ref: 'Piper (1944), Stiff (1951), Wiedemeier et al. (1998) EPA MNA Protocol.',
    },
    {
      enabled: sections.sslDaf,
      code: '(Eq. G.3)',
      title: 'US EPA Soil-to-Groundwater Leaching Partitioning & Mixing-Zone DAF',
      formula: 'SSL = C_gw * DAF * [Kd + (theta_w + theta_a * H\') / rho_b],   DAF = 1 + (K * i * d) / (I * L)',
      ref: 'US EPA Soil Screening Guidance (EPA/540/R-95/128).',
    },
    {
      enabled: sections.thermalAs,
      code: '(Eq. G.4)',
      title: 'Thermal Remediation (ERH/TCH) Energy Balance & Air Sparging Pressure',
      formula: 'E_tot = V * [(rho_b*cp_s + n*rho_w*cp_w)*dT + f_steam*n*rho_w*h_fg] * (1 + f_loss);  P_min = rho_w*g*z_sub + P_cap',
      ref: 'USACE EM 200-1-21 In-Situ Thermal Remediation & NAVFAC Air Sparging Guidance.',
    },
    {
      enabled: sections.gsr,
      code: '(Eq. G.5)',
      title: 'Green & Sustainable Remediation (GSR) Scope 1-2-3 Carbon Footprint',
      formula: 'GHG_tot = GHG_Scope1(diesel/haul) + E_kWh * EF_grid * (1 - f_ren) + Sum_m (M_m * EF_embodied,m)',
      ref: 'ASTM E2893-16 Standard Guide for Greener Cleanups / SURF Framework.',
    },
    {
      enabled: sections.ltmo,
      code: '(Eq. G.6)',
      title: 'LTMO Leave-One-Out Spatial Redundancy & Frequency Optimization',
      formula: 'R_i = 55*(1 - |C_hat(-i) - C_i|/C_i) + 45*exp(-d_min/55);  Savings_10yr = 10 * Sum_i (f_old,i - f_new,i) * c_event',
      ref: 'AFCEE MAROS 3.0 & US EPA LTMO Guidance.',
    },
    {
      enabled: sections.gradient,
      code: '(Eq. G.7)',
      title: 'Multi-Well Planar OLS Hydraulic Gradient & Darcy Seepage Velocity',
      formula: 'h(x,y) = a*x + b*y + c;   i = sqrt(a^2 + b^2);   Azimuth = atan2(-a, -b);   v_s = (K * i) / n_e',
      ref: 'Freeze & Cherry (1979) Groundwater; EPA Hydraulic Gradient Triangulation.',
    },
    {
      enabled: sections.era,
      code: '(Eq. G.8)',
      title: 'Ecological Risk Species Sensitivity Distribution (HC5) & Sediment EqP',
      formula: 'HC5 = 10^(mu_log10 - 1.645*sigma_log10);   C_pw = C_sed / (f_oc * K_oc);   HQ_avian = (C_sw * BCF * IR_fish) / TRV',
      ref: 'ANZG (2018) Water Quality Guidelines & US EPA EqP Sediment Benchmarks.',
    },
  ];

  eqCatalog
    .filter((e) => e.enabled)
    .forEach((e) => {
      if (ey > 265) {
        doc.addPage();
        drawHeader('Governing Equations (Continued)', doc.getNumberOfPages());
        ey = 32;
      }
      doc.setFillColor(248, 245, 239);
      doc.setDrawColor(208, 202, 190);
      doc.rect(14, ey - 3.5, 182, 24, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.text(`${e.code}  ${e.title}`, 17, ey + 1.5);
      doc.setFont('courier', 'normal');
      doc.setFontSize(7.5);
      const fLines = doc.splitTextToSize(e.formula, 174);
      doc.text(fLines.slice(0, 2), 17, ey + 8);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(92, 87, 80);
      doc.text(`Ref: ${e.ref}`, 17, ey + 17.5);
      doc.setTextColor(24, 24, 27);
      ey += 27.5;
    });

  const filename = `Telluris_Calc_Brief_${site.code}_${meta.revision}.pdf`;
  doc.save(filename);
  return filename;
}

/* ============================================================================
 * 4. BATCH DRAG-AND-DROP MULTI-FILE CSV AUTO-ROUTER
 * ========================================================================== */

export type DetectedCsvRoute = 'gradient_wells' | 'hydrochem_ions' | 'hydrograph_ts' | 'proucl_series' | 'unknown';

export interface BatchRoutedFile {
  id: string;
  filename: string;
  rowCount: number;
  route: DetectedCsvRoute;
  routeLabel: string;
  summary: string;
  beforeMetric: string;
  afterMetric: string;
  wellHeads?: WellHeadObservation[];
  ionSamples?: WaterSampleIons[];
  hydrograph?: HydrographDataset;
  prouclText?: string;
}

export function routeCsvFileContent(filename: string, rawText: string): BatchRoutedFile {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    // Check if single-line censored series
    const tokens = rawText.split(/[,\s;]+/).filter(Boolean);
    if (tokens.length >= 4 && tokens.every((t) => /^<?\d+(\.\d+)?$/.test(t))) {
      return {
        id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        filename,
        rowCount: tokens.length,
        route: 'proucl_series',
        routeLabel: 'ProUCL 95% UCL Censored Array',
        summary: `Detected ${tokens.length} concentration readings (${tokens.filter((t) => t.startsWith('<')).length} left-censored <LOR).`,
        beforeMetric: 'Default site array',
        afterMetric: `${tokens.length} imported readings`,
        prouclText: tokens.join(', '),
      };
    }
    return {
      id: `batch-${Date.now()}`,
      filename,
      rowCount: lines.length,
      route: 'unknown',
      routeLabel: 'Unrecognized Schema',
      summary: 'CSV needs headers for well gauging, major ions, time-series, or censored concentration series.',
      beforeMetric: '—',
      afterMetric: 'Skipped',
    };
  }

  const headers = lines[0].toLowerCase().split(',').map((h) => h.trim());
  const rows = lines.slice(1).map((l) => l.split(',').map((c) => c.trim()));
  const col = (keys: string[]) => headers.findIndex((h) => keys.some((k) => h.includes(k)));

  // 1. Well Gauging -> Potentiometric Gradient
  const iToc = col(['toc', 'casing']);
  const iDtw = col(['dtw', 'depth_to_water', 'water_depth']);
  const iX = col(['easting', 'x_m', 'coord_x', 'x']);
  const iY = col(['northing', 'y_m', 'coord_y', 'y']);
  if (iToc >= 0 && iDtw >= 0 && iX >= 0 && iY >= 0) {
    const iWell = Math.max(0, col(['well', 'id', 'bore']));
    const wellHeads: WellHeadObservation[] = rows
      .map((r, idx) => ({
        id: `imp-gh-${idx}`,
        wellId: r[iWell] || `MW-${idx + 1}`,
        eastingM: Number(r[iX]) || 100 + idx * 50,
        northingM: Number(r[iY]) || 100 + idx * 40,
        tocElevM: Number(r[iToc]) || 25,
        dtwM: Number(r[iDtw]) || 4,
      }))
      .filter((w) => Number.isFinite(w.tocElevM) && Number.isFinite(w.dtwM));

    const heads = wellHeads.map((w) => w.tocElevM - w.dtwM);
    const span = heads.length ? Math.max(...heads) - Math.min(...heads) : 0;

    return {
      id: `batch-gh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      filename,
      rowCount: wellHeads.length,
      route: 'gradient_wells',
      routeLabel: 'Potentiometric Hydraulic Gradient Solver',
      summary: `Parsed ${wellHeads.length} gauged monitoring wells (head span ${span.toFixed(2)} m).`,
      beforeMetric: '6 default wells',
      afterMetric: `${wellHeads.length} surveyed wells (Δh = ${span.toFixed(2)} m)`,
      wellHeads,
    };
  }

  // 2. Major Ions -> Piper & Redox Facies
  const iCa = col(['ca']);
  const iCl = col(['cl']);
  const iHco3 = col(['hco3', 'alk']);
  if (iCa >= 0 && iCl >= 0 && iHco3 >= 0) {
    const iWell = Math.max(0, col(['well', 'sample', 'id']));
    const iMg = col(['mg']);
    const iNa = col(['na']);
    const iK = col(['k']);
    const iSo4 = col(['so4']);
    const iPh = col(['ph']);
    const iDo = col(['do']);
    const iOrp = col(['orp']);
    const ionSamples: WaterSampleIons[] = rows.map((r, idx) => ({
      id: `imp-hc-${idx}`,
      wellId: r[iWell] || `S-${idx + 1}`,
      zone: idx === 0 ? 'Upgradient' : idx === 1 ? 'Source Core' : idx === 2 ? 'Mid-Plume' : 'Downgradient',
      caMgL: Number(r[iCa]) || 75,
      mgMgL: iMg >= 0 ? Number(r[iMg]) || 24 : 24,
      naMgL: iNa >= 0 ? Number(r[iNa]) || 55 : 55,
      kMgL: iK >= 0 ? Number(r[iK]) || 5 : 5,
      hco3MgL: Number(r[iHco3]) || 280,
      so4MgL: iSo4 >= 0 ? Number(r[iSo4]) || 45 : 45,
      clMgL: Number(r[iCl]) || 85,
      ph: iPh >= 0 ? Number(r[iPh]) || 7.1 : 7.1,
      tempC: 17.5,
      tdsMgL: 620,
      doMgL: iDo >= 0 ? Number(r[iDo]) || 1.2 : 1.2,
      no3MgL: 1.8,
      fe2MgL: 2.1,
      mn2MgL: 0.35,
      ch4MgL: 0.25,
      orpMv: iOrp >= 0 ? Number(r[iOrp]) || -45 : -45,
    }));

    return {
      id: `batch-hc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      filename,
      rowCount: ionSamples.length,
      route: 'hydrochem_ions',
      routeLabel: 'Piper, Stiff & Redox Hydrochemistry Lab',
      summary: `Parsed ${ionSamples.length} major-ion & redox groundwater samples.`,
      beforeMetric: '4 default wells',
      afterMetric: `${ionSamples.length} laboratory ion profiles`,
      ionSamples,
    };
  }

  // 3. Time-Series Monitoring -> Hydrograph Overlay
  const iDate = col(['date', 'quarter', 'event']);
  const iConc = col(['conc', 'result', 'value', 'ug']);
  const iWellTs = col(['well', 'bore', 'loc']);
  if (iDate >= 0 && iConc >= 0 && iWellTs >= 0) {
    const iWl = col(['wl', 'head', 'elev']);
    const iRain = col(['rain', 'precip']);
    const dates = Array.from(new Set(rows.map((r) => r[iDate]))).slice(0, 16);
    const wells = Array.from(new Set(rows.map((r) => r[iWellTs]))).slice(0, 6);
    const pts: HydrographPoint[] = dates.map((d, idx) => {
      const concByWell: Record<string, number> = {};
      const wlByWell: Record<string, number> = {};
      let rain = 175;
      rows
        .filter((r) => r[iDate] === d)
        .forEach((r) => {
          const w = r[iWellTs];
          concByWell[w] = Number(r[iConc].replace('<', '')) || 0;
          wlByWell[w] = iWl >= 0 ? Number(r[iWl]) || 22.5 : 22.5;
          if (iRain >= 0 && Number(r[iRain]) > 0) rain = Number(r[iRain]);
        });
      return {
        dateLabel: d,
        quarterIdx: idx,
        rainfallMm: rain,
        barometricHpa: 1015,
        concByWell,
        wlByWell,
      };
    });
    const hydrograph = computeHydrographStats(wells, pts);
    return {
      id: `batch-ts-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      filename,
      rowCount: rows.length,
      route: 'hydrograph_ts',
      routeLabel: 'Multi-Well Hydrograph & Trend Overlay',
      summary: `Parsed ${rows.length} readings across ${wells.length} wells and ${dates.length} monitoring events.`,
      beforeMetric: '6 benchmark wells',
      afterMetric: `${wells.length} wells × ${dates.length} events`,
      hydrograph,
    };
  }

  // Fallback: extract concentration column into ProUCL censored array
  const iVal = Math.max(0, col(['conc', 'result', 'val']));
  const vals = rows.map((r) => r[iVal]).filter((v) => v && /^<?\d+(\.\d+)?$/.test(v));
  if (vals.length >= 4) {
    return {
      id: `batch-ucl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      filename,
      rowCount: vals.length,
      route: 'proucl_series',
      routeLabel: 'ProUCL 95% UCL Censored Array',
      summary: `Extracted ${vals.length} concentration readings (${vals.filter((v) => v.startsWith('<')).length} <LOR).`,
      beforeMetric: 'Default site array',
      afterMetric: `${vals.length} lab observations`,
      prouclText: vals.join(', '),
    };
  }

  return {
    id: `batch-unk-${Date.now()}`,
    filename,
    rowCount: rows.length,
    route: 'unknown',
    routeLabel: 'Unrecognized CSV Schema',
    summary: `Found columns: ${headers.slice(0, 6).join(', ')}.`,
    beforeMetric: '—',
    afterMetric: 'Skipped',
  };
}

export function getSampleBatchCsvFiles(site: BenchmarkSite): { filename: string; content: string }[] {
  const s = site.code;
  return [
    {
      filename: `${s}_Well_Gauging_2026Q2.csv`,
      content: [
        'well_id,easting_m,northing_m,toc_elev_m,dtw_m',
        `${s}-MW01,110,360,29.10,3.85`,
        `${s}-MW02,225,330,28.42,4.20`,
        `${s}-MW03,170,220,27.85,4.15`,
        `${s}-MW04,310,245,27.05,4.55`,
        `${s}-MW05,260,145,26.60,4.35`,
        `${s}-MW06,405,155,25.75,4.78`,
      ].join('\n'),
    },
    {
      filename: `${s}_Major_Ions_Redox.csv`,
      content: [
        'well_id,ca,mg,na,k,hco3,so4,cl,ph,do,orp',
        `${s}-BG01,72,22,38,4.1,268,64,46,7.3,5.8,195`,
        `${s}-SRC01,118,36,104,8.2,462,11,182,6.6,0.2,-190`,
        `${s}-PLM02,91,28,74,5.8,354,32,118,6.9,0.4,-105`,
        `${s}-SEN04,80,25,52,4.6,292,70,79,7.2,2.4,65`,
      ].join('\n'),
    },
    {
      filename: `${s}_Quarterly_Hydrograph.csv`,
      content: [
        'date,well,conc_ugL,wl_mAHD,rain_mm',
        `2024-Q1,${s}-MW01,165,24.4,130`,
        `2024-Q1,${s}-MW03,82,23.2,130`,
        `2024-Q1,${s}-MW06,14,21.4,130`,
        `2024-Q2,${s}-MW01,148,24.7,220`,
        `2024-Q2,${s}-MW03,76,23.5,220`,
        `2024-Q2,${s}-MW06,15,21.6,220`,
        `2024-Q3,${s}-MW01,132,24.9,295`,
        `2024-Q3,${s}-MW03,69,23.7,295`,
        `2024-Q3,${s}-MW06,17,21.8,295`,
        `2024-Q4,${s}-MW01,118,24.3,115`,
        `2024-Q4,${s}-MW03,61,23.1,115`,
        `2024-Q4,${s}-MW06,19,21.2,115`,
      ].join('\n'),
    },
  ];
}

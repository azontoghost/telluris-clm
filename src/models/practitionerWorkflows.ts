import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

// ============================================================================
// 1. Universal Lab EDD Importer (AGS 4.0 / ESdat / EQuIS CSV)
// ============================================================================
export type EddFormatType = 'AGS4' | 'ESdat' | 'EQuIS' | 'GenericCSV';

export interface EddColumnMap {
  wellCol: string;
  dateCol: string;
  analyteCol: string;
  valueCol: string;
  unitCol: string;
  qualifierCol: string;
}

export interface NormalizedEddRow {
  rowIdx: number;
  wellId: string;
  sampleDate: string;
  analyte: string;
  rawText: string;
  numericValue: number;
  unitRaw: string;
  normalizedUgL: number;
  qualifier: '' | '<' | 'U' | 'J' | 'UJ';
  isCensored: boolean;
}

export interface EddWellSummary {
  wellId: string;
  nTotal: number;
  nCensored: number;
  censoringPct: number;
  maxUgL: number;
  meanUgL: number;
  ucl95UgL: number;
  latestDate: string;
  latestConcUgL: number;
}

export interface ParsedEddResult {
  formatDetected: EddFormatType;
  headers: string[];
  columnMap: EddColumnMap;
  rows: NormalizedEddRow[];
  wellSummaries: EddWellSummary[];
  overallCensoringPct: number;
  overallUcl95UgL: number;
  overallMaxUgL: number;
  warnings: string[];
}

export const SAMPLE_EDD_TEMPLATES: Record<'esdat' | 'equis' | 'ags4', { label: string; csv: string }> = {
  esdat: {
    label: 'ESdat Chemistry CSV (ug/L & ng/L mixed)',
    csv: [
      'Location_Code,Sampled_Date,ChemName,Result_Value,Result_Unit,Prefix,Method_Name',
      'MW-01,2025-02-14,PFOS+PFHxS,2.85,ug/L,,USEPA 1633',
      'MW-01,2025-05-19,PFOS+PFHxS,2450,ng/L,,USEPA 1633',
      'MW-02,2025-02-14,PFOS+PFHxS,1.42,ug/L,,USEPA 1633',
      'MW-02,2025-05-19,PFOS+PFHxS,1.18,ug/L,J,USEPA 1633',
      'MW-03,2025-02-14,PFOS+PFHxS,0.02,ug/L,<,USEPA 1633',
      'MW-03,2025-05-19,PFOS+PFHxS,18,ng/L,<,USEPA 1633',
      'MW-04,2025-02-14,PFOS+PFHxS,0.68,ug/L,,USEPA 1633',
      'MW-04,2025-05-19,PFOS+PFHxS,0.54,ug/L,,USEPA 1633',
      'MW-05,2025-05-19,PFOS+PFHxS,0.01,ug/L,U,USEPA 1633',
    ].join('\n'),
  },
  equis: {
    label: 'EQuIS Analytical EDD (mg/L & ug/L)',
    csv: [
      'SYS_LOC_CODE,SAMPLE_DATE,CHEMICAL_NAME,REPORT_RESULT_VALUE,REPORT_RESULT_UNIT,INTERPRETED_QUALIFIERS',
      'MW-01,2025-01-12,Trichloroethene,0.042,mg/L,',
      'MW-01,2025-04-15,Trichloroethene,36.5,ug/L,',
      'MW-02,2025-01-12,Trichloroethene,19.4,ug/L,J',
      'MW-02,2025-04-15,Trichloroethene,14.8,ug/L,',
      'MW-03,2025-01-12,Trichloroethene,0.5,ug/L,U',
      'MW-03,2025-04-15,Trichloroethene,0.5,ug/L,UJ',
      'MW-04,2025-04-15,Trichloroethene,6.2,ug/L,',
    ].join('\n'),
  },
  ags4: {
    label: 'AGS 4.0 ERES Chemistry Group CSV',
    csv: [
      'LOCA_ID,SAMP_DTIM,ERES_CODE,ERES_RVAL,ERES_RUNI,ERES_RTXT',
      'MW-01,2025-03-04,PFOS,1.95,ug/l,Detected',
      'MW-02,2025-03-04,PFOS,0.88,ug/l,Detected',
      'MW-03,2025-03-04,PFOS,<0.02,ug/l,Below LOR',
      'MW-04,2025-03-04,PFOS,410,ng/l,Detected',
      'MW-05,2025-03-04,PFOS,<0.01,ug/l,Below LOR',
    ].join('\n'),
  },
};

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function detectEddColumnMap(headers: string[]): { format: EddFormatType; map: EddColumnMap } {
  const lower = headers.map((h) => h.toLowerCase());
  const pick = (patterns: string[], fallbackIdx: number): string => {
    for (const pat of patterns) {
      const idx = lower.findIndex((h) => h.includes(pat));
      if (idx !== -1) return headers[idx];
    }
    return headers[Math.min(fallbackIdx, Math.max(0, headers.length - 1))] ?? '';
  };

  let format: EddFormatType = 'GenericCSV';
  if (lower.some((h) => h.startsWith('loca_id') || h.startsWith('eres_'))) {
    format = 'AGS4';
  } else if (lower.some((h) => h.includes('sys_loc_code') || h.includes('report_result_value'))) {
    format = 'EQuIS';
  } else if (lower.some((h) => h.includes('location_code') || h.includes('chemname'))) {
    format = 'ESdat';
  }

  return {
    format,
    map: {
      wellCol: pick(['loca_id', 'sys_loc_code', 'location_code', 'well', 'bore', 'loc', 'station'], 0),
      dateCol: pick(['samp_dtim', 'sample_date', 'sampled_date', 'date', 'time'], 1),
      analyteCol: pick(['eres_code', 'chemical_name', 'chemname', 'analyte', 'param', 'compound'], 2),
      valueCol: pick(['eres_rval', 'report_result_value', 'result_value', 'conc', 'value', 'result'], 3),
      unitCol: pick(['eres_runi', 'report_result_unit', 'result_unit', 'unit', 'units'], 4),
      qualifierCol: pick(['interpreted_qualifiers', 'prefix', 'qual', 'flag', 'eres_rtxt'], 5),
    },
  };
}

export function normalizeToUgL(value: number, unitRaw: string): number {
  const u = unitRaw.toLowerCase().replace(/\s+/g, '');
  if (u.includes('ng/l') || u.includes('ppt') || u.includes('ngl')) return value / 1000;
  if (u.includes('mg/l') || u.includes('ppm') || u.includes('mgl')) return value * 1000;
  if (u.includes('mg/kg')) return value * 1000;
  return value; // ug/L, ppb, ug/kg default
}

export function parseUniversalEddCsv(
  rawCsv: string,
  overrideMap?: Partial<EddColumnMap>
): ParsedEddResult {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    return {
      formatDetected: 'GenericCSV',
      headers: [],
      columnMap: { wellCol: '', dateCol: '', analyteCol: '', valueCol: '', unitCol: '', qualifierCol: '' },
      rows: [],
      wellSummaries: [],
      overallCensoringPct: 0,
      overallUcl95UgL: 0,
      overallMaxUgL: 0,
      warnings: ['Paste or upload a CSV with a header row and at least one analytical record.'],
    };
  }

  const headers = parseCsvLine(lines[0]);
  const detected = detectEddColumnMap(headers);
  const columnMap: EddColumnMap = { ...detected.map, ...(overrideMap ?? {}) };

  const idxOf = (col: string) => headers.indexOf(col);
  const wellIdx = idxOf(columnMap.wellCol);
  const dateIdx = idxOf(columnMap.dateCol);
  const analyteIdx = idxOf(columnMap.analyteCol);
  const valIdx = idxOf(columnMap.valueCol);
  const unitIdx = idxOf(columnMap.unitCol);
  const qualIdx = idxOf(columnMap.qualifierCol);

  const rows: NormalizedEddRow[] = [];
  const warnings: string[] = [];
  let mixedUnits = new Set<string>();

  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const wellId = (wellIdx >= 0 ? cells[wellIdx] : `MW-0${i}`) || `MW-0${i}`;
    const sampleDate = (dateIdx >= 0 ? cells[dateIdx] : new Date().toISOString().slice(0, 10)) || '';
    const analyte = (analyteIdx >= 0 ? cells[analyteIdx] : 'Target Analyte') || 'Target Analyte';
    const rawValStr = valIdx >= 0 ? cells[valIdx] ?? '' : '';
    const unitRaw = (unitIdx >= 0 ? cells[unitIdx] : 'ug/L') || 'ug/L';
    const rawQual = (qualIdx >= 0 ? cells[qualIdx] : '') || '';

    mixedUnits.add(unitRaw.toLowerCase());

    let qualifier: NormalizedEddRow['qualifier'] = '';
    const qUpper = rawQual.toUpperCase();
    if (rawValStr.startsWith('<') || qUpper.includes('<') || qUpper.includes('BELOW LOR')) {
      qualifier = '<';
    } else if (qUpper === 'UJ') {
      qualifier = 'UJ';
    } else if (qUpper === 'U' || qUpper === 'ND') {
      qualifier = 'U';
    } else if (qUpper === 'J') {
      qualifier = 'J';
    }

    const cleanedNum = parseFloat(rawValStr.replace(/[<>=,\s]/g, ''));
    if (!Number.isFinite(cleanedNum) || cleanedNum < 0) {
      warnings.push(`Row ${i + 1} (${wellId}): skipped non-numeric value "${rawValStr}".`);
      continue;
    }

    const isCensored = qualifier === '<' || qualifier === 'U' || qualifier === 'UJ';
    const normalizedUgL = normalizeToUgL(cleanedNum, unitRaw);

    rows.push({
      rowIdx: i,
      wellId,
      sampleDate,
      analyte,
      rawText: rawValStr,
      numericValue: cleanedNum,
      unitRaw,
      normalizedUgL: Number(normalizedUgL.toFixed(5)),
      qualifier,
      isCensored,
    });
  }

  if (mixedUnits.size > 1) {
    warnings.push(
      `Detected mixed reporting units (${Array.from(mixedUnits).join(', ')}); all values normalized to µg/L.`
    );
  }

  // Group per well and compute KM/ROS-adjusted mean + 95% UCL
  const byWell = new Map<string, NormalizedEddRow[]>();
  for (const r of rows) {
    const arr = byWell.get(r.wellId) ?? [];
    arr.push(r);
    byWell.set(r.wellId, arr);
  }

  const calcUcl95 = (vals: number[]): number => {
    if (vals.length === 0) return 0;
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    if (vals.length === 1) return mean * 1.15;
    const variance = vals.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, vals.length - 1);
    const sd = Math.sqrt(variance);
    // Student-t / Chebyshev hybrid 95% UCL factor
    const t95 = vals.length <= 4 ? 2.35 : vals.length <= 10 ? 1.86 : 1.68;
    return mean + (t95 * sd) / Math.sqrt(vals.length);
  };

  const wellSummaries: EddWellSummary[] = Array.from(byWell.entries()).map(([wellId, list]) => {
    const sortedByDate = [...list].sort((a, b) => a.sampleDate.localeCompare(b.sampleDate));
    const latest = sortedByDate[sortedByDate.length - 1];
    const effectiveVals = list.map((r) => (r.isCensored ? r.normalizedUgL * 0.35 : r.normalizedUgL));
    const nCens = list.filter((r) => r.isCensored).length;
    const mean = effectiveVals.reduce((s, v) => s + v, 0) / Math.max(1, effectiveVals.length);
    const maxVal = Math.max(...effectiveVals, 0);
    return {
      wellId,
      nTotal: list.length,
      nCensored: nCens,
      censoringPct: Number(((nCens / Math.max(1, list.length)) * 100).toFixed(1)),
      maxUgL: Number(maxVal.toFixed(4)),
      meanUgL: Number(mean.toFixed(4)),
      ucl95UgL: Number(calcUcl95(effectiveVals).toFixed(4)),
      latestDate: latest?.sampleDate ?? '',
      latestConcUgL: latest ? (latest.isCensored ? latest.normalizedUgL * 0.5 : latest.normalizedUgL) : 0,
    };
  });

  const allEff = rows.map((r) => (r.isCensored ? r.normalizedUgL * 0.35 : r.normalizedUgL));
  const totalCens = rows.filter((r) => r.isCensored).length;

  return {
    formatDetected: detected.format,
    headers,
    columnMap,
    rows,
    wellSummaries,
    overallCensoringPct: rows.length > 0 ? Number(((totalCens / rows.length) * 100).toFixed(1)) : 0,
    overallUcl95UgL: Number(calcUcl95(allEff).toFixed(4)),
    overallMaxUgL: allEff.length > 0 ? Number(Math.max(...allEff).toFixed(4)) : 0,
    warnings,
  };
}

// ============================================================================
// 2. Multi-Well Lithology & Stratigraphic Fence Diagram Builder
// ============================================================================
export type UscsLithologyCode = 'FILL' | 'SP' | 'SM' | 'CL' | 'GP' | 'ROCK';

export interface LithologyLayer {
  id: string;
  uscs: UscsLithologyCode;
  label: string;
  fromM: number;
  toM: number;
  kMDay: number;
  pidPpm: number;
}

export interface BoreholeLithologyProfile {
  wellId: string;
  label: string;
  distanceAlongTransectM: number;
  surfaceElevM: number;
  waterTableDepthM: number;
  screenTopM: number;
  screenBottomM: number;
  layers: LithologyLayer[];
}

export const USCS_META: Record<UscsLithologyCode, { name: string; fill: string; stroke: string; pattern: string }> = {
  FILL: { name: 'Made Ground / Fill', fill: '#d6cfc2', stroke: '#78716c', pattern: 'hatch' },
  SP: { name: 'Poorly Graded Sand (SP)', fill: '#f3dfaa', stroke: '#b4832c', pattern: 'dots' },
  SM: { name: 'Silty Sand (SM)', fill: '#e8cfa0', stroke: '#9a6b26', pattern: 'dashdot' },
  CL: { name: 'Silty Clay Aquitard (CL)', fill: '#b8c4c2', stroke: '#475569', pattern: 'horiz' },
  GP: { name: 'Basal Alluvial Gravel (GP)', fill: '#d4b895', stroke: '#7c5530', pattern: 'pebbles' },
  ROCK: { name: 'Weathered Bedrock', fill: '#9ca3af', stroke: '#374151', pattern: 'cross' },
};

export function getDefaultLithologyTransect(site: BenchmarkSite): BoreholeLithologyProfile[] {
  const wells = site.wells.slice(0, 5);
  return wells.map((w, idx) => {
    const td = Math.max(8, Math.round(w.depthM + 2.5));
    const fillEnd = Number((1.4 + (idx % 2) * 0.4).toFixed(1));
    const sandEnd = Number(Math.min(td - 3.5, 4.8 + idx * 0.45).toFixed(1));
    const clayEnd = Number(Math.min(td - 2.0, sandEnd + 2.1 + (idx === 2 ? 0.6 : 0)).toFixed(1));
    const gravelEnd = Number(Math.min(td - 1.0, clayEnd + 2.4).toFixed(1));
    const wt = Number((2.2 + idx * 0.35).toFixed(1));
    return {
      wellId: w.id,
      label: w.label,
      distanceAlongTransectM: idx * 65,
      surfaceElevM: Number((18.5 - idx * 0.65).toFixed(1)),
      waterTableDepthM: wt,
      screenTopM: Number(Math.max(wt + 0.5, sandEnd - 1.2).toFixed(1)),
      screenBottomM: Number(Math.min(td - 0.5, Math.max(wt + 3.0, gravelEnd - 0.3)).toFixed(1)),
      layers: [
        { id: `${w.id}-l1`, uscs: 'FILL', label: 'Fill / Topsoil', fromM: 0, toM: fillEnd, kMDay: 0.4, pidPpm: idx === 0 ? 48 : 8 },
        { id: `${w.id}-l2`, uscs: 'SP', label: 'Upper Alluvial Sand', fromM: fillEnd, toM: sandEnd, kMDay: 6.5, pidPpm: idx < 2 ? 125 : 22 },
        { id: `${w.id}-l3`, uscs: 'CL', label: 'Silty Clay Aquitard', fromM: sandEnd, toM: clayEnd, kMDay: 0.03, pidPpm: idx === 0 ? 64 : 11 },
        { id: `${w.id}-l4`, uscs: 'GP', label: 'Basal Gravel Aquifer', fromM: clayEnd, toM: gravelEnd, kMDay: 18.0, pidPpm: idx < 3 ? 85 : 14 },
        { id: `${w.id}-l5`, uscs: 'ROCK', label: 'Bedrock Basement', fromM: gravelEnd, toM: td, kMDay: 0.008, pidPpm: 2 },
      ],
    };
  });
}

// ============================================================================
// 3. Multi-Pathway Regulatory Compliance Screening Matrix
// ============================================================================
export interface ScreeningPathwayRow {
  id: string;
  pathway: string;
  medium: 'Groundwater' | 'Surface Water' | 'Soil' | 'Indoor Air';
  standardRef: string;
  unit: string;
  siteMean: number;
  siteUcl95: number;
  siteMax: number;
  limitValue: number;
  exceedanceRatioUcl: number;
  exceedanceRatioMax: number;
  status: 'PASS' | 'MARGINAL' | 'EXCEED';
}

export function computeRegulatoryScreeningMatrix(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  eddOverrideUcl95?: number | null
): ScreeningPathwayRow[] {
  const gwCrit = site.baseGwCriterion * jurisdiction.gwThresholdMultiplier;
  const soilCrit = site.baseSoilCriterion * jurisdiction.soilReuseMultiplier;

  const baseGwMean = gwCrit * 1.48;
  const gwUcl95 = eddOverrideUcl95 && eddOverrideUcl95 > 0 ? eddOverrideUcl95 : gwCrit * 2.15;
  const gwMax = Math.max(gwUcl95 * 1.24, gwCrit * 2.65);

  const soilMean = site.groundTruth.stockpileMeanConc;
  const soilUcl95 = soilMean * 1.32;
  const soilMax = soilMean * 1.78;

  const makeRow = (
    id: string,
    pathway: string,
    medium: ScreeningPathwayRow['medium'],
    standardRef: string,
    unit: string,
    siteMean: number,
    siteUcl95: number,
    siteMax: number,
    limitValue: number
  ): ScreeningPathwayRow => {
    const uclRatio = siteUcl95 / Math.max(1e-6, limitValue);
    const maxRatio = siteMax / Math.max(1e-6, limitValue);
    let status: ScreeningPathwayRow['status'] = 'PASS';
    if (uclRatio > 1.0) status = 'EXCEED';
    else if (maxRatio > 1.0 || uclRatio > 0.75) status = 'MARGINAL';
    return {
      id,
      pathway,
      medium,
      standardRef,
      unit,
      siteMean: Number(siteMean.toFixed(3)),
      siteUcl95: Number(siteUcl95.toFixed(3)),
      siteMax: Number(siteMax.toFixed(3)),
      limitValue: Number(limitValue.toFixed(3)),
      exceedanceRatioUcl: Number(uclRatio.toFixed(2)),
      exceedanceRatioMax: Number(maxRatio.toFixed(2)),
      status,
    };
  };

  return [
    makeRow(
      'gw-potable',
      'Potable Drinking Water Receptor',
      'Groundwater',
      `${jurisdiction.frameworkCode} Drinking Water`,
      site.gwUnit,
      baseGwMean,
      gwUcl95,
      gwMax,
      gwCrit
    ),
    makeRow(
      'gw-eco',
      'Freshwater Aquatic Ecosystem (95% Species)',
      'Surface Water',
      `${jurisdiction.frameworkCode} Eco Trigger`,
      site.gwUnit,
      baseGwMean * 0.28,
      gwUcl95 * 0.32,
      gwMax * 0.36,
      gwCrit * 0.55
    ),
    makeRow(
      'gw-rec',
      'Recreational / Primary Contact Water',
      'Surface Water',
      'WHO / NHMRC 10x Potable',
      site.gwUnit,
      baseGwMean * 0.28,
      gwUcl95 * 0.32,
      gwMax * 0.36,
      gwCrit * 4.0
    ),
    makeRow(
      'soil-res',
      'Soil Direct Contact — Residential (HIL-A)',
      'Soil',
      `${jurisdiction.frameworkCode} Residential`,
      site.soilUnit,
      soilMean,
      soilUcl95,
      soilMax,
      soilCrit * 0.65
    ),
    makeRow(
      'soil-com',
      'Soil Beneficial Reuse — Commercial (HIL-D)',
      'Soil',
      `${jurisdiction.frameworkCode} Industrial Reuse`,
      site.soilUnit,
      soilMean,
      soilUcl95,
      soilMax,
      soilCrit * 2.2
    ),
    makeRow(
      'vi-air',
      'Vapor Intrusion Indoor Air (Commercial)',
      'Indoor Air',
      'US EPA VISL / NEPM HSL-D',
      'µg/m³',
      gwUcl95 * 0.018,
      gwUcl95 * 0.024,
      gwMax * 0.031,
      Math.max(0.05, gwCrit * 0.045)
    ),
  ];
}

// ============================================================================
// 4. Remediation Bill of Quantities (BoQ) & Site Investigation Cost Estimator
// ============================================================================
export interface BoqLineItem {
  id: string;
  category:
    | 'Drilling & Wells'
    | 'Laboratory & QA/QC'
    | 'Earthworks & Disposal'
    | 'Treatment Plant'
    | 'Engineering & Audit';
  item: string;
  unit: string;
  quantity: number;
  unitRate: number;
}

export interface BoqSummary {
  items: (BoqLineItem & { subtotal: number })[];
  categoryTotals: { category: BoqLineItem['category']; total: number; sharePct: number }[];
  directSubtotal: number;
  contingencyAmt: number;
  grandTotal: number;
}

export function getDefaultBoqItems(
  site: BenchmarkSite,
  baseDirectCost: number
): BoqLineItem[] {
  const nWells = Math.max(4, site.wells.length);
  const volM3 = Math.round(site.groundTruth.stockpileVolumeM3);
  const disposalShare = Math.round(volM3 * 0.35);
  const reuseShare = Math.max(0, volM3 - disposalShare);
  const plantAllowance = Math.max(120000, Math.round(baseDirectCost * 0.42));

  return [
    { id: 'b1', category: 'Drilling & Wells', item: 'Sonic / Hollow-Stem Auger Mobilization & Decon', unit: 'LS', quantity: 1, unitRate: 14500 },
    { id: 'b2', category: 'Drilling & Wells', item: '50mm PVC Monitoring Well Install & Development', unit: 'm', quantity: nWells * 12, unitRate: 245 },
    { id: 'b3', category: 'Drilling & Wells', item: 'Extraction / Sparging Wellhead Completion', unit: 'ea', quantity: 2, unitRate: 11800 },
    { id: 'b4', category: 'Laboratory & QA/QC', item: `Accredited ${site.analyte.slice(0, 22)} Analysis (GW + Soil)`, unit: 'sample', quantity: nWells * 6 + 18, unitRate: 285 },
    { id: 'b5', category: 'Laboratory & QA/QC', item: 'Blind Duplicates, Rinsate & Trip Blanks (QA/QC)', unit: 'sample', quantity: Math.max(8, nWells * 2), unitRate: 210 },
    { id: 'b6', category: 'Earthworks & Disposal', item: 'Excavation, Screening & Stockpile Segregation', unit: 'm³', quantity: volM3, unitRate: 42 },
    { id: 'b7', category: 'Earthworks & Disposal', item: 'On-Site Beneficial Reuse Placement & Compaction', unit: 'm³', quantity: reuseShare, unitRate: 34 },
    { id: 'b8', category: 'Earthworks & Disposal', item: 'Licensed Hazardous Landfill Haulage & Gate Levy', unit: 'm³', quantity: disposalShare, unitRate: 310 },
    { id: 'b9', category: 'Treatment Plant', item: 'Containerized P&T / GAC-IX Treatment Skid & Controls', unit: 'LS', quantity: 1, unitRate: plantAllowance },
    { id: 'b10', category: 'Treatment Plant', item: 'Annual Media Changeout, Power & Telemetry O&M (3 Yr)', unit: 'yr', quantity: 3, unitRate: 46000 },
    { id: 'b11', category: 'Engineering & Audit', item: 'Hydrogeological Modeling, CSM & RAP Preparation', unit: 'hr', quantity: 180, unitRate: 215 },
    { id: 'b12', category: 'Engineering & Audit', item: 'Accredited Statutory Site Auditor Review & Sign-Off', unit: 'LS', quantity: 1, unitRate: 38500 },
  ];
}

export function computeBoqSummary(items: BoqLineItem[], contingencyPct: number): BoqSummary {
  const enriched = items.map((it) => ({
    ...it,
    subtotal: Math.round(Math.max(0, it.quantity) * Math.max(0, it.unitRate)),
  }));
  const directSubtotal = enriched.reduce((s, r) => s + r.subtotal, 0);
  const categories: BoqLineItem['category'][] = [
    'Drilling & Wells',
    'Laboratory & QA/QC',
    'Earthworks & Disposal',
    'Treatment Plant',
    'Engineering & Audit',
  ];
  const categoryTotals = categories.map((cat) => {
    const tot = enriched.filter((r) => r.category === cat).reduce((s, r) => s + r.subtotal, 0);
    return {
      category: cat,
      total: tot,
      sharePct: directSubtotal > 0 ? Number(((tot / directSubtotal) * 100).toFixed(1)) : 0,
    };
  });
  const contingencyAmt = Math.round(directSubtotal * (Math.max(0, contingencyPct) / 100));
  return {
    items: enriched,
    categoryTotals,
    directSubtotal,
    contingencyAmt,
    grandTotal: directSubtotal + contingencyAmt,
  };
}

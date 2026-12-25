import { NataSubLot } from '../models/cvarReuse';

export type EnvironmentalDataFormat = 'EPA_WQP' | 'EU_NORMAN' | 'NATA_EDD';

export interface EnvironmentalSampleRecord {
  id: string;
  stationId: string;
  analyte: string;
  value: number;
  lor: number;
  censored: boolean;
  unit: string;
  lat?: number;
  lon?: number;
  sampleDate?: string;
}

export interface EnvironmentalIngestionResult {
  format: EnvironmentalDataFormat;
  records: EnvironmentalSampleRecord[];
  totalSamples: number;
  censoredCount: number;
  censoringRate: number;
  medianValue: number;
  maxValue: number;
  subLots: NataSubLot[];
  qaWarnings: string[];
  sourceLabel: string;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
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

function parseNumericOrCensored(rawVal: string, rawQualifier?: string, rawLor?: string): {
  value: number;
  lor: number;
  censored: boolean;
} | null {
  const q = (rawQualifier ?? '').trim().toUpperCase();
  const s = rawVal.trim();
  const isQualifierCensored =
    q === '<' ||
    q === 'ND' ||
    q === 'U' ||
    q.includes('NON-DETECT') ||
    q.includes('NOT DETECTED') ||
    q.includes('BELOW');

  const isPrefixCensored = s.startsWith('<') || s.toUpperCase() === 'ND';
  const cleaned = s.replace(/^[<>=~\s]+/, '');
  const parsedLor = rawLor ? Number(rawLor.replace(/^[<>=~\s]+/, '')) : NaN;
  const num = Number(cleaned);

  if (s.toUpperCase() === 'ND' || s === '') {
    if (Number.isFinite(parsedLor) && parsedLor > 0) {
      return { value: parsedLor, lor: parsedLor, censored: true };
    }
    return null;
  }

  if (!Number.isFinite(num) || num <= 0) return null;
  const censored = isQualifierCensored || isPrefixCensored;
  const lor = Number.isFinite(parsedLor) && parsedLor > 0 ? parsedLor : censored ? num : Math.max(0.1, num * 0.2);
  return { value: num, lor, censored };
}

/**
 * Parses US EPA Water Quality Portal (WQP), EU NORMAN EMPODAT, or NATA/EDWizard CSVs
 * into normalized censoring-aware records and 3-stratum CVaR sub-lots.
 */
export function parseEnvironmentalCsv(
  csvText: string,
  sourceLabel = 'Uploaded Environmental CSV'
): EnvironmentalIngestionResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error('CSV must contain a header row and at least one sample record.');
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (patterns: string[]) =>
    headers.findIndex((h) => patterns.some((p) => h.includes(p)));

  let format: EnvironmentalDataFormat = 'NATA_EDD';
  if (headers.some((h) => h.includes('resultmeasurevalue') || h.includes('characteristicname'))) {
    format = 'EPA_WQP';
  } else if (headers.some((h) => h.includes('empodat') || h.includes('loq_value') || h.includes('norman'))) {
    format = 'EU_NORMAN';
  }

  const idxStation = findCol(['monitoringlocationidentifier', 'station', 'sublot_id', 'well', 'sample_id']);
  const idxAnalyte = findCol(['characteristicname', 'substance', 'analyte', 'determinand']);
  const idxVal = findCol(['resultmeasurevalue', 'concentration', 'obs', 'value', 'result']);
  const idxQual = findCol(['resultdetectionconditiontext', 'qualifier', 'detected', 'flag', 'censored']);
  const idxLor = findCol(['detectionquantitationlimitmeasure', 'loq_value', 'lor', 'dl', 'mdl']);
  const idxUnit = findCol(['unit', 'measureunitcode']);
  const idxLat = findCol(['latitude', 'lat']);
  const idxLon = findCol(['longitude', 'lon']);

  const records: EnvironmentalSampleRecord[] = [];
  const qaWarnings: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const rawVal = idxVal >= 0 ? (cols[idxVal] ?? '') : (cols[2] ?? '');
    const rawQual = idxQual >= 0 ? (cols[idxQual] ?? '') : '';
    const rawLor = idxLor >= 0 ? (cols[idxLor] ?? '') : '';

    // Handle NATA detected=0/1 convention
    let effectiveQual = rawQual;
    if (idxQual >= 0 && headers[idxQual] === 'detected') {
      effectiveQual = rawQual === '0' || rawQual.toLowerCase() === 'false' ? 'ND' : '';
    }

    const parsed = parseNumericOrCensored(rawVal, effectiveQual, rawLor);
    if (!parsed) {
      qaWarnings.push(`Row ${i + 1}: skipped non-numeric or missing value.`);
      continue;
    }

    const lat = idxLat >= 0 ? Number(cols[idxLat]) : NaN;
    const lon = idxLon >= 0 ? Number(cols[idxLon]) : NaN;

    records.push({
      id: `REC-${i}`,
      stationId: (idxStation >= 0 ? cols[idxStation] : `ST-${i}`) || `ST-${i}`,
      analyte: (idxAnalyte >= 0 ? cols[idxAnalyte] : 'PFAS / Target Analyte') || 'Target Analyte',
      value: parsed.value,
      lor: parsed.lor,
      censored: parsed.censored,
      unit: (idxUnit >= 0 ? cols[idxUnit] : 'ug/L') || 'ug/L',
      lat: Number.isFinite(lat) ? lat : undefined,
      lon: Number.isFinite(lon) ? lon : undefined,
    });
  }

  if (records.length === 0) {
    throw new Error('No valid numeric or left-censored records could be parsed from CSV.');
  }

  const sortedVals = [...records].sort((a, b) => a.value - b.value);
  const censoredCount = records.filter((r) => r.censored).length;
  const censoringRate = censoredCount / records.length;
  const medianValue = sortedVals[Math.floor(sortedVals.length / 2)].value;
  const maxValue = sortedVals[sortedVals.length - 1].value;

  if (censoringRate > 0.6) {
    qaWarnings.push(
      `High left-censoring (${(censoringRate * 100).toFixed(0)}%); ½-LOR substitution will severely attenuate risk estimates.`
    );
  }

  // Partition into 3 ordered CVaR stockpile strata (L1 Low, L2 Moderate, L3 Hotspot)
  const n = sortedVals.length;
  const t1 = Math.max(1, Math.floor(n / 3));
  const t2 = Math.max(t1 + 1, Math.floor((2 * n) / 3));
  const slices = [
    {
      id: 'L1',
      label: 'Stratum L1 (Low / Background)',
      note: 'Ingested low-concentration stratum eligible for beneficial reuse',
      items: sortedVals.slice(0, t1),
      directCost: [32, 95, 210] as [number, number, number],
      eligibility: [1, 1, 1] as [number, number, number],
      baseRisk: [18, 8, 1] as [number, number, number],
    },
    {
      id: 'L2',
      label: 'Stratum L2 (Moderate / Transition)',
      note: 'Ingested moderate-concentration transition stratum',
      items: sortedVals.slice(t1, t2),
      directCost: [42, 105, 220] as [number, number, number],
      eligibility: [1, 1, 1] as [number, number, number],
      baseRisk: [65, 24, 2] as [number, number, number],
    },
    {
      id: 'L3',
      label: 'Stratum L3 (Hotspot / Source Core)',
      note: 'Ingested hotspot stratum restricted from unencapsulated reuse',
      items: sortedVals.slice(t2),
      directCost: [55, 118, 235] as [number, number, number],
      eligibility: [0, 1, 1] as [number, number, number],
      baseRisk: [180, 52, 4] as [number, number, number],
    },
  ];

  const subLots: NataSubLot[] = slices.map((s) => {
    const safeItems = s.items.length > 0 ? s.items : sortedVals;
    return {
      id: s.id,
      label: s.label,
      note: s.note,
      volumeM3: 100,
      obs: safeItems.map((r) => r.value),
      lor: safeItems.map((r) => r.lor),
      detected: safeItems.map((r) => (r.censored ? 0 : 1)),
      directCost: s.directCost,
      eligibility: s.eligibility,
      baseRisk: s.baseRisk,
    };
  });

  return {
    format,
    records,
    totalSamples: records.length,
    censoredCount,
    censoringRate,
    medianValue,
    maxValue,
    subLots,
    qaWarnings,
    sourceLabel,
  };
}

export const SAMPLE_EPA_WQP_CSV = `MonitoringLocationIdentifier,CharacteristicName,ResultMeasureValue,ResultMeasure/MeasureUnitCode,ResultDetectionConditionText,DetectionQuantitationLimitMeasure/MeasureValue,LatitudeMeasure,LongitudeMeasure
EPA-WQP-MW01,Perfluorooctanesulfonic acid (PFOS),0.02,ug/L,Not Detected,0.02,34.721,-77.945
EPA-WQP-MW02,Perfluorooctanesulfonic acid (PFOS),0.02,ug/L,Not Detected,0.02,34.722,-77.944
EPA-WQP-MW03,Perfluorooctanesulfonic acid (PFOS),0.045,ug/L,,0.02,34.723,-77.942
EPA-WQP-MW04,Perfluorooctanesulfonic acid (PFOS),0.18,ug/L,,0.02,34.725,-77.940
EPA-WQP-MW05,Perfluorooctanesulfonic acid (PFOS),0.42,ug/L,,0.02,34.726,-77.939
EPA-WQP-MW06,Perfluorooctanesulfonic acid (PFOS),1.15,ug/L,,0.02,34.728,-77.937
EPA-WQP-MW07,Perfluorooctanesulfonic acid (PFOS),2.80,ug/L,,0.05,34.729,-77.936
EPA-WQP-MW08,Perfluorooctanesulfonic acid (PFOS),0.05,ug/L,Not Detected,0.05,34.730,-77.935
EPA-WQP-MW09,Perfluorooctanesulfonic acid (PFOS),4.60,ug/L,,0.05,34.731,-77.934`;

export const SAMPLE_EU_NORMAN_CSV = `station_id,empodat_substance,concentration,unit,qualifier,loq_value,lat,lon
BE-ANT-01,PFOS,0.015,ug/L,<,0.015,51.230,4.340
BE-ANT-02,PFOS,0.015,ug/L,<,0.015,51.231,4.342
BE-ANT-03,PFOS,0.082,ug/L,,0.015,51.232,4.345
BE-ANT-04,PFOS,0.340,ug/L,,0.015,51.233,4.347
BE-ANT-05,PFOS,0.910,ug/L,,0.015,51.235,4.349
BE-ANT-06,PFOS,2.450,ug/L,,0.020,51.236,4.351
BE-ANT-07,PFOS,5.120,ug/L,,0.020,51.237,4.353
BE-ANT-08,PFOS,0.020,ug/L,<,0.020,51.238,4.355
BE-ANT-09,PFOS,7.800,ug/L,,0.020,51.239,4.357`;

/**
 * Fetches live groundwater monitoring results from US EPA Water Quality Portal (WQP)
 * with graceful fallback to the canonical WQP PFAS fixture when offline or CORS-restricted.
 */
export async function fetchLiveEpaWqpSamples(params: {
  stateCode?: string;
  characteristicName?: string;
}): Promise<{ data: EnvironmentalIngestionResult; liveNetwork: boolean }> {
  const stateCode = params.stateCode ?? 'US:37'; // North Carolina (Cape Fear basin)
  const charName = params.characteristicName ?? 'Perfluorooctanesulfonic acid';
  const url = `https://www.waterqualitydata.us/data/Result/search?statecode=${encodeURIComponent(
    stateCode
  )}&characteristicName=${encodeURIComponent(charName)}&mimeType=csv&sorted=no&providers=NWIS`;

  try {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    globalThis.clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const parsed = parseEnvironmentalCsv(text, `Live EPA WQP (${stateCode})`);
    return { data: parsed, liveNetwork: true };
  } catch {
    const fallback = parseEnvironmentalCsv(
      SAMPLE_EPA_WQP_CSV,
      `EPA WQP Benchmark Fixture (${stateCode})`
    );
    return { data: fallback, liveNetwork: false };
  }
}

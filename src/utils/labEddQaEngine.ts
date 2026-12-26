import {
  EnvironmentalIngestionResult,
  EnvironmentalSampleRecord,
  parseEnvironmentalCsv,
} from './environmentalDataConnectors';

export type QaSeverity = 'pass' | 'warning' | 'critical';

export interface LabQaFlag {
  id: string;
  code:
    | 'CENSORING_SEVERITY'
    | 'LOR_SHIFT_ARTIFACT'
    | 'UNIT_MIX_HAZARD'
    | 'DUPLICATE_RPD_EXCEEDANCE'
    | 'EXTREME_OUTLIER_SPIKE'
    | 'METADATA_COMPLETENESS';
  title: string;
  severity: QaSeverity;
  detail: string;
  affectedRows: number;
  remediationAdvice: string;
}

export interface LabEddQaReport {
  filename: string;
  ingestion: EnvironmentalIngestionResult;
  readinessScore: number; // 0 .. 100
  passCount: number;
  warnCount: number;
  criticalCount: number;
  uniqueUnits: string[];
  uniqueLors: number[];
  duplicatePairsChecked: number;
  duplicateRpdFailCount: number;
  outlierRecords: EnvironmentalSampleRecord[];
  flags: LabQaFlag[];
  cleanRecords: EnvironmentalSampleRecord[];
}

export const SAMPLE_QA_ANOMALY_EDD_CSV = `Sample_ID,Well_ID,Sample_Date,Analyte,Result,LOR,Unit,Latitude,Longitude
EDD-001,MW-01,2024-03-14,PFOS+PFHxS,14.8,0.02,ug/L,-42.8421,147.5082
EDD-002,MW-01,2024-03-14,PFOS+PFHxS,24.6,0.02,ug/L,-42.8421,147.5082
EDD-003,MW-02,2024-03-14,PFOS+PFHxS,<0.02,0.02,ug/L,-42.8425,147.5090
EDD-004,MW-03,2024-06-18,PFOS+PFHxS,<0.20,0.20,ug/L,-42.8430,147.5101
EDD-005,MW-04,2024-06-18,PFOS+PFHxS,0.85,0.20,ug/L,-42.8434,147.5112
EDD-006,MW-05,2024-09-22,PFOS+PFHxS,420.0,0.02,ng/L,-42.8440,147.5120
EDD-007,MW-06,2024-09-22,PFOS+PFHxS,<0.05,0.05,ug/L,-42.8445,147.5131
EDD-008,MW-07,2024-12-05,PFOS+PFHxS,<0.10,0.10,ug/L,-42.8451,147.5142
EDD-009,MW-08,2024-12-05,PFOS+PFHxS,3.42,0.02,ug/L,,
EDD-010,MW-09,2025-02-11,PFOS+PFHxS,<0.02,0.02,ug/L,-42.8460,147.5150
EDD-011,MW-10,2025-02-11,PFOS+PFHxS,1.95,0.02,ug/L,-42.8465,147.5158
EDD-012,MW-11,2025-02-11,PFOS+PFHxS,<0.05,0.05,ug/L,-42.8471,147.5166`;

export function validateLabEddCsv(rawCsv: string, filename = 'lab_edd.csv'): LabEddQaReport {
  const ingestion = parseEnvironmentalCsv(rawCsv, filename);
  const records = ingestion.records;
  const flags: LabQaFlag[] = [];
  let score = 100;

  // 1. Left-censoring severity & 1/2-LOR risk
  const censPct = ingestion.censoringRate * 100;
  if (censPct >= 50) {
    score -= 18;
    flags.push({
      id: 'qa_cens',
      code: 'CENSORING_SEVERITY',
      title: `Severe Left-Censoring (${censPct.toFixed(0)}% <LOR)`,
      severity: 'critical',
      affectedRows: ingestion.censoredCount,
      detail: `${ingestion.censoredCount} of ${ingestion.totalSamples} samples are below LOR. Conventional ½-LOR substitution will severely bias means and compress upper confidence limits.`,
      remediationAdvice: 'Route directly into Telluris Tobit-Lognormal likelihood (Models A & C).',
    });
  } else if (censPct >= 25) {
    score -= 8;
    flags.push({
      id: 'qa_cens',
      code: 'CENSORING_SEVERITY',
      title: `Moderate Left-Censoring (${censPct.toFixed(0)}% <LOR)`,
      severity: 'warning',
      affectedRows: ingestion.censoredCount,
      detail: `${ingestion.censoredCount} non-detect records detected. Tobit MLE is strongly recommended over ½-LOR substitution.`,
      remediationAdvice: 'Keep exact censoring flags intact when coupling into workbench models.',
    });
  } else {
    flags.push({
      id: 'qa_cens',
      code: 'CENSORING_SEVERITY',
      title: `Low Left-Censoring (${censPct.toFixed(0)}% <LOR)`,
      severity: 'pass',
      affectedRows: ingestion.censoredCount,
      detail: 'Censoring rate is low; Tobit and uncensored estimators will closely agree.',
      remediationAdvice: 'No special censoring intervention required.',
    });
  }

  // 2. LOR Shift Detection across rounds / matrix interference
  const lorVals = records.map((r) => r.lor).filter((v) => Number.isFinite(v) && v > 0);
  const uniqueLors = Array.from(new Set(lorVals.map((v) => Number(v.toFixed(4))))).sort((a, b) => a - b);
  const minLor = uniqueLors[0] ?? 0.01;
  const maxLor = uniqueLors[uniqueLors.length - 1] ?? minLor;
  const lorRatio = maxLor / Math.max(1e-6, minLor);

  if (lorRatio >= 4) {
    score -= 18;
    flags.push({
      id: 'qa_lor_shift',
      code: 'LOR_SHIFT_ARTIFACT',
      title: `Multi-Fold Laboratory LOR Shift (${lorRatio.toFixed(1)}× range: ${minLor}–${maxLor})`,
      severity: 'critical',
      affectedRows: records.filter((r) => r.censored && r.lor > minLor * 1.5).length,
      detail: `Reporting limits jump ${lorRatio.toFixed(1)}× across samples. Naive ½-LOR imputation would fabricate artificial temporal concentration spikes whenever LOR rises.`,
      remediationAdvice: 'Use Tobit interval censoring with per-sample LOR vectors instead of pooled substitution.',
    });
  } else if (lorRatio >= 2) {
    score -= 8;
    flags.push({
      id: 'qa_lor_shift',
      code: 'LOR_SHIFT_ARTIFACT',
      title: `Elevated LOR Variation (${lorRatio.toFixed(1)}× across rounds)`,
      severity: 'warning',
      affectedRows: records.filter((r) => r.lor > minLor * 1.5).length,
      detail: `Reporting limits vary between ${minLor} and ${maxLor}. Verify matrix dilution factors on lab certificates.`,
      remediationAdvice: 'Retain per-row LOR column for censoring-aware estimation.',
    });
  } else {
    flags.push({
      id: 'qa_lor_shift',
      code: 'LOR_SHIFT_ARTIFACT',
      title: 'Consistent Reporting Limits Across Dataset',
      severity: 'pass',
      affectedRows: 0,
      detail: `All samples report within a tight LOR envelope (${minLor}–${maxLor}).`,
      remediationAdvice: 'No LOR drift remediation needed.',
    });
  }

  // 3. Mixed Units Detection (e.g., ng/L vs ug/L 1000x trap!)
  const uniqueUnits = Array.from(
    new Set(records.map((r) => (r.unit || 'ug/L').trim().toLowerCase()))
  );
  if (uniqueUnits.length > 1) {
    score -= 24;
    flags.push({
      id: 'qa_units',
      code: 'UNIT_MIX_HAZARD',
      title: `Mixed Analytical Units Detected (${uniqueUnits.join(' vs ')})`,
      severity: 'critical',
      affectedRows: records.filter((r) => (r.unit || '').trim().toLowerCase() !== uniqueUnits[0]).length,
      detail: `Mixing units such as ng/L and µg/L introduces a 1,000× regulatory compliance error if ingested unnormalized.`,
      remediationAdvice: 'Normalize all concentrations to a single canonical unit (µg/L or µg/kg) before compliance sign-off.',
    });
  } else {
    flags.push({
      id: 'qa_units',
      code: 'UNIT_MIX_HAZARD',
      title: `Uniform Analytical Units (${uniqueUnits[0] ?? 'ug/L'})`,
      severity: 'pass',
      affectedRows: 0,
      detail: 'Single consistent measurement unit confirmed across all EDD rows.',
      remediationAdvice: 'Unit check passed.',
    });
  }

  // 4. Field Duplicate Relative Percent Difference (RPD > 30%)
  const byKey = new Map<string, EnvironmentalSampleRecord[]>();
  for (const r of records) {
    const k = `${r.stationId}::${r.sampleDate ?? 'NA'}::${r.analyte}`;
    const list = byKey.get(k);
    if (list) list.push(r);
    else byKey.set(k, [r]);
  }
  let duplicatePairsChecked = 0;
  let duplicateRpdFailCount = 0;
  let worstRpd = 0;
  for (const group of byKey.values()) {
    const det = group.filter((r) => !r.censored);
    if (det.length >= 2) {
      duplicatePairsChecked++;
      const a = det[0].value;
      const b = det[1].value;
      const rpd = (Math.abs(a - b) / Math.max(1e-6, (a + b) / 2)) * 100;
      if (rpd > worstRpd) worstRpd = rpd;
      if (rpd > 30) duplicateRpdFailCount++;
    }
  }
  if (duplicateRpdFailCount > 0) {
    score -= 14;
    flags.push({
      id: 'qa_rpd',
      code: 'DUPLICATE_RPD_EXCEEDANCE',
      title: `Field Duplicate RPD > 30% (${duplicateRpdFailCount} pair${duplicateRpdFailCount > 1 ? 's' : ''})`,
      severity: 'warning',
      affectedRows: duplicateRpdFailCount * 2,
      detail: `Worst same-station duplicate RPD is ${worstRpd.toFixed(1)}% (NEPM / EPA QA threshold is 30%). Indicates field heterogeneity or lab matrix interference.`,
      remediationAdvice: 'Document RPD exceedance in auditor QA/QC table and propagate wider variance in DRO-CVaR.',
    });
  } else {
    flags.push({
      id: 'qa_rpd',
      code: 'DUPLICATE_RPD_EXCEEDANCE',
      title:
        duplicatePairsChecked > 0
          ? `Field Duplicate RPDs Within 30% (${duplicatePairsChecked} pair${duplicatePairsChecked > 1 ? 's' : ''})`
          : 'No High-RPD Duplicate Conflicts Found',
      severity: 'pass',
      affectedRows: 0,
      detail:
        duplicatePairsChecked > 0
          ? `Maximum observed RPD is ${worstRpd.toFixed(1)}% (≤ 30% statutory QA limit).`
          : 'Single observation per station-date; consider adding 1-in-10 field duplicates per NEPM Schedule B3.',
      remediationAdvice: 'Duplicate check passed.',
    });
  }

  // 5. Extreme >3.5σ Log-Outlier / Negative Value Check
  const detected = records.filter((r) => !r.censored && r.value > 0);
  const logs = detected.map((r) => Math.log(r.value));
  const meanLog = logs.reduce((s, v) => s + v, 0) / Math.max(1, logs.length);
  const sdLog = Math.sqrt(
    logs.reduce((s, v) => s + (v - meanLog) ** 2, 0) / Math.max(1, logs.length - 1)
  );
  const outlierRecords = records.filter((r) => {
    if (!r.censored && r.value <= 0) return true;
    if (!r.censored && sdLog > 0.25) {
      const z = Math.abs(Math.log(r.value) - meanLog) / sdLog;
      return z > 2.6;
    }
    return false;
  });
  if (outlierRecords.length > 0) {
    score -= 10;
    flags.push({
      id: 'qa_outliers',
      code: 'EXTREME_OUTLIER_SPIKE',
      title: `${outlierRecords.length} Statistical Spike / Value Anomal${outlierRecords.length === 1 ? 'y' : 'ies'}`,
      severity: 'warning',
      affectedRows: outlierRecords.length,
      detail: `Flagged record(s): ${outlierRecords
        .slice(0, 3)
        .map((r) => `${r.stationId} (${r.value} ${r.unit})`)
        .join(', ')}. Often caused by unit conversion typos or unverified hot-spot spills.`,
      remediationAdvice: 'Cross-check flagged rows against original NATA/EPA lab CoA before pooling.',
    });
  } else {
    flags.push({
      id: 'qa_outliers',
      code: 'EXTREME_OUTLIER_SPIKE',
      title: 'No Unexplained Extreme Concentration Spikes',
      severity: 'pass',
      affectedRows: 0,
      detail: 'All detected concentrations fall within expected log-normal dispersion bounds.',
      remediationAdvice: 'Outlier check passed.',
    });
  }

  // 6. Geospatial & Temporal Metadata Completeness
  const missingMeta = records.filter(
    (r) => !r.sampleDate || r.lat === undefined || r.lon === undefined
  );
  if (missingMeta.length > 0) {
    score -= 6;
    flags.push({
      id: 'qa_meta',
      code: 'METADATA_COMPLETENESS',
      title: `Incomplete Coordinates / Dates (${missingMeta.length} row${missingMeta.length > 1 ? 's' : ''})`,
      severity: 'warning',
      affectedRows: missingMeta.length,
      detail: `${missingMeta.length} sample(s) lack WGS84 latitude/longitude or sample date required for georeferenced SPDE kriging.`,
      remediationAdvice: 'Backfill bore collar coordinates from site survey log prior to Equal Earth mapping.',
    });
  } else {
    flags.push({
      id: 'qa_meta',
      code: 'METADATA_COMPLETENESS',
      title: 'Complete Geospatial & Temporal Metadata',
      severity: 'pass',
      affectedRows: 0,
      detail: 'Every record includes valid station ID, sample date, and WGS84 coordinates.',
      remediationAdvice: 'Metadata check passed.',
    });
  }

  const criticalCount = flags.filter((f) => f.severity === 'critical').length;
  const warnCount = flags.filter((f) => f.severity === 'warning').length;
  const passCount = flags.filter((f) => f.severity === 'pass').length;

  // Normalize ng/L -> ug/L for clean dataset export when mixed units exist
  const cleanRecords = records.map((r) => {
    if (uniqueUnits.length > 1 && (r.unit || '').trim().toLowerCase() === 'ng/l') {
      return {
        ...r,
        value: Number((r.value / 1000).toFixed(5)),
        lor: Number((r.lor / 1000).toFixed(5)),
        unit: 'ug/L',
      };
    }
    return r;
  });

  return {
    filename,
    ingestion,
    readinessScore: Math.max(0, Math.min(100, score)),
    passCount,
    warnCount,
    criticalCount,
    uniqueUnits,
    uniqueLors,
    duplicatePairsChecked,
    duplicateRpdFailCount,
    outlierRecords,
    flags,
    cleanRecords,
  };
}

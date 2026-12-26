import React, { useMemo, useRef, useState } from 'react';
import {
  LabEddQaReport,
  LabQaFlag,
  SAMPLE_QA_ANOMALY_EDD_CSV,
  validateLabEddCsv,
} from '../utils/labEddQaEngine';
import type { GroundwaterTimeSeriesOverride } from '../models/cascadeEngine';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';

interface LabEddQaModalProps {
  open: boolean;
  onClose: () => void;
  onApplyCleanDataset: (
    override: GroundwaterTimeSeriesOverride,
    readingsPreview: string,
    summaryNote: string
  ) => void;
}

export const LabEddQaModal: React.FC<LabEddQaModalProps> = ({
  open,
  onClose,
  onApplyCleanDataset,
}) => {
  const [rawCsv, setRawCsv] = useState<string>(SAMPLE_QA_ANOMALY_EDD_CSV);
  const [filename, setFilename] = useState<string>('sample_pfas_edd_anomalies.csv');
  const [parseError, setParseError] = useState<string | null>(null);
  const [showCleanTable, setShowCleanTable] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const report = useMemo<LabEddQaReport | null>(() => {
    const trimmed = rawCsv.trim();
    if (!trimmed) {
      setParseError(null);
      return null;
    }
    try {
      const res = validateLabEddCsv(trimmed, filename);
      setParseError(null);
      return res;
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Unable to parse EDD CSV.');
      return null;
    }
  }, [rawCsv, filename]);

  if (!open) return null;

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setFilename(file.name);
      setRawCsv(String(reader.result ?? ''));
    };
    reader.readAsText(file);
  };

  const handleDownloadJsonReport = () => {
    if (!report) return;
    const payload = {
      schema: 'telluris-lab-edd-qa-v1',
      auditedAtIso: new Date().toISOString(),
      filename: report.filename,
      readinessScore: report.readinessScore,
      summary: {
        totalSamples: report.ingestion.totalSamples,
        censoredCount: report.ingestion.censoredCount,
        censoringPct: Number((report.ingestion.censoringRate * 100).toFixed(2)),
        uniqueUnits: report.uniqueUnits,
        uniqueLors: report.uniqueLors,
        duplicatePairsChecked: report.duplicatePairsChecked,
        duplicateRpdFailCount: report.duplicateRpdFailCount,
        outlierCount: report.outlierRecords.length,
      },
      flags: report.flags,
      normalizedRecords: report.cleanRecords,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${report.filename.replace(/\.[^.]+$/, '')}_qa_report.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleApplyToWorkbench = () => {
    if (!report) return;
    const clean = report.cleanRecords;
    const detected = clean.filter((r) => !r.censored).map((r) => r.value);
    const meanDetected =
      detected.length > 0
        ? detected.reduce((s, v) => s + v, 0) / detected.length
        : clean.reduce((s, r) => s + r.value, 0) / Math.max(1, clean.length);
    const maxDetected = Math.max(
      ...(detected.length > 0 ? detected : clean.map((r) => r.value)),
      0.01
    );
    const uniqueWells = new Set(clean.map((r) => r.stationId)).size;
    const roundsDetected = Math.max(
      1,
      new Set(clean.map((r) => r.sampleDate ?? 'Round-1')).size
    );
    const override: GroundwaterTimeSeriesOverride = {
      filename: report.filename,
      totalRows: clean.length,
      uniqueWells,
      roundsDetected,
      empiricalCensoringRate: report.ingestion.censoringRate,
      meanDetectedConc: meanDetected,
      maxDetectedConc: maxDetected,
    };
    const readingsPreview = clean
      .slice(0, 14)
      .map((r) => (r.censored ? `<${r.lor}` : String(r.value)))
      .join(', ');
    const normalizedNote =
      report.uniqueUnits.length > 1
        ? `Normalized mixed units (${report.uniqueUnits.join(' -> ug/L')}) & linked ${clean.length} QA-checked rows (${(report.ingestion.censoringRate * 100).toFixed(0)}% <LOR).`
        : `Linked ${clean.length} QA-checked lab rows (${(report.ingestion.censoringRate * 100).toFixed(0)}% <LOR, QA score ${report.readinessScore}/100).`;
    onApplyCleanDataset(override, readingsPreview, normalizedNote);
    onClose();
  };

  const renderSeverityIcon = (sev: LabQaFlag['severity']) => {
    if (sev === 'critical') {
      return <AlertOctagon className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171] shrink-0 mt-0.5" />;
    }
    if (sev === 'warning') {
      return <AlertTriangle className="w-4 h-4 text-[#b07d2b] dark:text-[#f59e0b] shrink-0 mt-0.5" />;
    }
    return <CheckCircle2 className="w-4 h-4 text-[#0f766e] dark:text-[#34d399] shrink-0 mt-0.5" />;
  };

  const scoreTone =
    !report
      ? 'text-[#645f57]'
      : report.readinessScore >= 85
        ? 'text-[#0f766e] dark:text-[#34d399]'
        : report.readinessScore >= 60
          ? 'text-[#b07d2b] dark:text-[#f59e0b]'
          : 'text-[#b91c1c] dark:text-[#f87171]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lab EDD CSV Validator & QA/QC Studio"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-4xl rounded-xl border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f8f5ef] dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#cfc8bc] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#18181b] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <FlaskConical className="w-5 h-5 text-[#0f766e] dark:text-[#34d399] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-editorial text-lg font-bold leading-tight truncate">
                Lab EDD CSV Validator &amp; QA/QC Studio
              </h2>
              <p className="text-xs text-[#645f57] dark:text-[#9c968d] truncate">
                Automated NATA / EPA / ESdat screening for &lt;LOR shifts, unit mix-ups, duplicate RPDs, and log-outliers
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Lab EDD QA Studio"
            className="p-2 rounded-md hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-[#524d46] dark:text-[#a8a298]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Upload / Paste Toolbar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="lab-edd-csv-input"
                  className="text-xs font-semibold text-[#524d46] dark:text-[#a8a298] flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#1d4e89] dark:text-[#60a5fa]" />
                  EDD Source: <span className="font-mono text-[#18181b] dark:text-[#f3f1ec]">{filename}</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileUpload(f);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] hover:border-[#b91c1c]"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFilename('sample_pfas_edd_anomalies.csv');
                      setRawCsv(SAMPLE_QA_ANOMALY_EDD_CSV);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] hover:border-[#0f766e]"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#9a7332]" />
                    Load Anomaly Demo
                  </button>
                </div>
              </div>
              <textarea
                id="lab-edd-csv-input"
                rows={7}
                value={rawCsv}
                onChange={(e) => setRawCsv(e.target.value)}
                spellCheck={false}
                placeholder="Paste NATA, ESdat, EPA WQP, or NORMAN CSV rows with Result, LOR, Unit, Well_ID..."
                className="w-full rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] bg-white dark:bg-[#0f0f0f] px-3 py-2 font-mono text-[11px] leading-relaxed text-[#18181b] dark:text-[#e5e2dc] focus:outline-none focus:border-[#0f766e]"
              />
              {parseError && (
                <div className="text-xs text-[#b91c1c] dark:text-[#f87171] font-medium">
                  {parseError}
                </div>
              )}
            </div>

            {/* Readiness Score Card */}
            <div className="lg:col-span-5 rounded-lg border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#18181b] p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                  Statutory QA/QC Readiness Score
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className={`font-mono text-4xl font-bold tabular-nums ${scoreTone}`}>
                    {report ? report.readinessScore : '—'}
                  </span>
                  <span className="font-mono text-sm text-[#645f57] dark:text-[#9c968d]">/ 100</span>
                </div>
                {report && (
                  <div className="mt-2 w-full h-2 rounded-sm bg-[#e2dcd2] dark:bg-[#262626] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        report.readinessScore >= 85
                          ? 'bg-[#0f766e]'
                          : report.readinessScore >= 60
                            ? 'bg-[#b07d2b]'
                            : 'bg-[#b91c1c]'
                      }`}
                      style={{ width: `${report.readinessScore}%` }}
                    />
                  </div>
                )}
              </div>

              {report && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#e0d9ce] dark:border-[#262626] text-xs">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                      Samples
                    </div>
                    <div className="font-mono font-semibold tabular-nums mt-0.5">
                      {report.ingestion.totalSamples}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                      &lt;LOR Rate
                    </div>
                    <div className="font-mono font-semibold tabular-nums mt-0.5">
                      {(report.ingestion.censoringRate * 100).toFixed(0)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                      Flags
                    </div>
                    <div className="font-mono font-semibold tabular-nums mt-0.5">
                      <span className="text-[#b91c1c] dark:text-[#f87171]">{report.criticalCount}C</span>
                      {' · '}
                      <span className="text-[#b07d2b] dark:text-[#f59e0b]">{report.warnCount}W</span>
                      {' · '}
                      <span className="text-[#0f766e] dark:text-[#34d399]">{report.passCount}P</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="text-[11px] text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                {report && report.uniqueUnits.length > 1
                  ? 'Mixed ng/L + µg/L rows are automatically harmonized to canonical µg/L when applied to the workbench.'
                  : 'All parsed rows retain exact per-sample LOR vectors for Tobit-Lognormal likelihood estimation.'}
              </div>
            </div>
          </div>

          {/* 6 Diagnostic QA/QC Checks */}
          {report && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#524d46] dark:text-[#a8a298]">
                  6-Point Analytical QA/QC Audit Matrix
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCleanTable((v) => !v)}
                  className="text-xs font-medium text-[#1d4e89] dark:text-[#60a5fa] hover:underline"
                >
                  {showCleanTable ? 'Hide Normalized Table' : `Preview Normalized Rows (${report.cleanRecords.length})`}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {report.flags.map((flag) => (
                  <div
                    key={flag.id}
                    className={`rounded-lg border p-3.5 space-y-1.5 ${
                      flag.severity === 'critical'
                        ? 'border-[#e5b4b4] dark:border-[#522424] bg-[#fdf4f4] dark:bg-[#1f1212]'
                        : flag.severity === 'warning'
                          ? 'border-[#e4d2ad] dark:border-[#4c3c1e] bg-[#fbf8f0] dark:bg-[#1d1911]'
                          : 'border-[#b7dad2] dark:border-[#1e3d36] bg-[#eef5f3] dark:bg-[#101f1c]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        {renderSeverityIcon(flag.severity)}
                        <div className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                          {flag.title}
                        </div>
                      </div>
                      {flag.affectedRows > 0 && (
                        <span className="font-mono text-[10px] font-semibold text-[#524d46] dark:text-[#a8a298] whitespace-nowrap">
                          {flag.affectedRows} row{flag.affectedRows === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#524d46] dark:text-[#b5afa5] leading-relaxed">
                      {flag.detail}
                    </p>
                    <p className="text-[11px] font-medium text-[#18181b] dark:text-[#e5e2dc]">
                      Action: <span className="font-normal">{flag.remediationAdvice}</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Optional Clean Table Preview */}
          {report && showCleanTable && (
            <div className="rounded-lg border border-[#cfc8bc] dark:border-[#2a2a2a] overflow-hidden">
              <div className="overflow-x-auto max-h-56">
                <table className="w-full text-left text-[11px] font-mono">
                  <thead className="bg-[#f4f1ea] dark:bg-[#1c1c1c] text-[#524d46] dark:text-[#a8a298] border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
                    <tr>
                      <th className="px-3 py-2">Station</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Analyte</th>
                      <th className="px-3 py-2 text-right">Normalized Value</th>
                      <th className="px-3 py-2 text-right">LOR</th>
                      <th className="px-3 py-2">Unit</th>
                      <th className="px-3 py-2">Flag</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5dfd5] dark:divide-[#242424] bg-white dark:bg-[#121212]">
                    {report.cleanRecords.slice(0, 40).map((r, idx) => (
                      <tr key={`${r.stationId}-${idx}`}>
                        <td className="px-3 py-1.5 font-semibold">{r.stationId}</td>
                        <td className="px-3 py-1.5 text-[#645f57] dark:text-[#9c968d]">
                          {r.sampleDate ?? '—'}
                        </td>
                        <td className="px-3 py-1.5">{r.analyte}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">
                          {r.censored ? `<${r.lor}` : r.value}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{r.lor}</td>
                        <td className="px-3 py-1.5">{r.unit}</td>
                        <td className="px-3 py-1.5">
                          {r.censored ? 'Censored (<LOR)' : 'Detected'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[#cfc8bc] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#18181b] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleDownloadJsonReport}
            disabled={!report}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f8f5ef] dark:bg-[#1a1a1a] hover:border-[#1d4e89] disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-[#1d4e89] dark:text-[#60a5fa]" />
            Export QA Audit JSON
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] hover:bg-[#e8e3dc] dark:hover:bg-[#262626]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyToWorkbench}
              disabled={!report}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#0f766e] hover:bg-[#0d625b] text-white disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Apply Clean Dataset to Models A–E
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

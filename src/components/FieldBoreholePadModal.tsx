import React, { useMemo, useState } from 'react';
import {
  X,
  ClipboardEdit,
  Download,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  appendFieldBoreLog,
  buildFieldLogsCsv,
  deleteFieldBoreLog,
  loadFieldBoreLogs,
  type FieldBoreLogEntry,
} from '../utils/workspaceWorkflowStore';

interface FieldBoreholePadModalProps {
  open: boolean;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  onLogsUpdated: () => void;
}

export const FieldBoreholePadModal: React.FC<FieldBoreholePadModalProps> = ({
  open,
  onClose,
  site,
  jurisdiction,
  onLogsUpdated,
}) => {
  const [logs, setLogs] = useState<FieldBoreLogEntry[]>(() => loadFieldBoreLogs(site.id));
  const [wellId, setWellId] = useState<string>(site.wells[0]?.id ?? '');
  const [samplerInitials, setSamplerInitials] = useState('SAS');
  const [depthToWaterM, setDepthToWaterM] = useState(4.85);
  const [ph, setPh] = useState(6.95);
  const [ecUsCm, setEcUsCm] = useState(940);
  const [doMgL, setDoMgL] = useState(0.65);
  const [orpMv, setOrpMv] = useState(-85);
  const [concentration, setConcentration] = useState<number>(() =>
    Number((site.baseGwCriterion * 1.6).toFixed(3))
  );
  const [notes, setNotes] = useState('Low-flow peristaltic purge stabilized (<3% turbidity drift)');
  const [savedToast, setSavedToast] = useState(false);

  const gwTrigger = useMemo(
    () => site.baseGwCriterion * jurisdiction.gwThresholdMultiplier,
    [site.baseGwCriterion, jurisdiction.gwThresholdMultiplier]
  );

  const instantRedoxFlag = useMemo(() => {
    if (doMgL >= 1.5) return 'Oxic / Aerobic';
    if (orpMv <= -110) return 'Strongly Reducing / Methanogenic';
    if (orpMv <= -40) return 'Iron / Sulfate Reducing';
    return 'Suboxic / Nitrate Reducing';
  }, [doMgL, orpMv]);

  if (!open) return null;

  const selectedWell = site.wells.find((w) => w.id === wellId) ?? site.wells[0];
  const isExceedance = concentration > gwTrigger;

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWell) return;
    const next = appendFieldBoreLog({
      siteId: site.id,
      wellId: selectedWell.id,
      wellLabel: selectedWell.label,
      sampledAtIso: new Date().toISOString(),
      samplerInitials: samplerInitials.trim() || 'FLD',
      depthToWaterM,
      ph,
      ecUsCm,
      doMgL,
      orpMv,
      concentration,
      unit: site.gwUnit,
      notes: notes.trim(),
    });
    setLogs(next);
    onLogsUpdated();
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2400);
  };

  const handleDelete = (id: string) => {
    const next = deleteFieldBoreLog(id, site.id);
    setLogs(next);
    onLogsUpdated();
  };

  const handleExportCsv = () => {
    const csv = buildFieldLogsCsv(logs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${site.code}_Field_Borehole_Logs.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-[#faf8f4] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded-md w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#ddd6ca] dark:border-[#282828] flex items-center justify-between gap-3 bg-white dark:bg-[#181818]">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardEdit className="w-4 h-4 text-[#0f766e] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#18181b] dark:text-[#f3f1ec] truncate">
                Field Borehole Logging Pad · {site.code} ({site.analyte})
              </h2>
              <p className="text-[11px] text-[#645f57] dark:text-[#9c968d] truncate">
                Offline-ready field sonde &amp; analytical logger. Saved concentrations immediately update MNA Mann-Kendall slopes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[#645f57] hover:text-[#18181b] dark:hover:text-white hover:bg-[#f4f1ea] dark:hover:bg-[#242424]"
            aria-label="Close Field Borehole Pad"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          <form
            onSubmit={handleSaveEntry}
            className="bg-white dark:bg-[#191919] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#524d46] dark:text-[#a8a298] mb-1">
                  Monitoring Well
                </label>
                <select
                  value={wellId}
                  onChange={(e) => setWellId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#141414] text-xs font-mono"
                >
                  {site.wells.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.id} — {w.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#524d46] dark:text-[#a8a298] mb-1">
                  Sampler Initials
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={samplerInitials}
                  onChange={(e) => setSamplerInitials(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#141414] text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#524d46] dark:text-[#a8a298] mb-1">
                  Measured Concentration ({site.gwUnit})
                </label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={concentration}
                  onChange={(e) => setConcentration(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#141414] text-xs font-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: 'DTW (m bTOC)', val: depthToWaterM, set: setDepthToWaterM, step: 0.05 },
                { label: 'Field pH', val: ph, set: setPh, step: 0.05 },
                { label: 'EC (µS/cm)', val: ecUsCm, set: setEcUsCm, step: 10 },
                { label: 'DO (mg/L)', val: doMgL, set: setDoMgL, step: 0.1 },
                { label: 'ORP (mV)', val: orpMv, set: setOrpMv, step: 5 },
              ].map((fld) => (
                <div key={fld.label}>
                  <label className="block text-[10px] font-mono text-[#645f57] dark:text-[#9c968d] mb-1">
                    {fld.label}
                  </label>
                  <input
                    type="number"
                    step={fld.step}
                    value={fld.val}
                    onChange={(e) => fld.set(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#141414] text-xs font-mono tabular-nums"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-8">
                <label className="block text-[11px] font-semibold text-[#524d46] dark:text-[#a8a298] mb-1">
                  Field Observations / Purge Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#141414] text-xs"
                />
              </div>
              <div className="sm:col-span-4 flex justify-end">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-[#0f766e] hover:bg-[#115e59] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log Observation &amp; Sync MNA</span>
                </button>
              </div>
            </div>

            {/* Instant Telemetry Classification Strip */}
            <div className="pt-3 border-t border-[#eeeae2] dark:border-[#262626] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                {isExceedance ? (
                  <AlertTriangle className="w-4 h-4 text-[#9f1d35]" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#0f766e]" />
                )}
                <span className="font-mono">
                  {isExceedance
                    ? `EXCEEDANCE: ${(concentration / Math.max(1e-6, gwTrigger)).toFixed(2)}× ${jurisdiction.frameworkCode} trigger (${gwTrigger.toFixed(3)} ${site.gwUnit})`
                    : `COMPLIANT: <= ${gwTrigger.toFixed(3)} ${site.gwUnit}`}
                </span>
              </div>
              <div className="font-mono text-[11px] text-[#1d4e89] dark:text-[#93c5fd]">
                Redox Estimate: {instantRedoxFlag}
              </div>
            </div>
            {savedToast && (
              <div className="text-xs font-mono text-[#0f766e] dark:text-[#2dd4bf] font-semibold">
                Observation stored offline &amp; live MNA Mann-Kendall override applied.
              </div>
            )}
          </form>

          {/* Saved Field Log Ledger */}
          <div className="bg-white dark:bg-[#191919] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#524d46] dark:text-[#a8a298]">
                Logged Site Field Rounds ({logs.length} Entries)
              </h3>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={logs.length === 0}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] text-xs font-semibold hover:border-[#0f766e] disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Field CSV</span>
              </button>
            </div>

            {logs.length === 0 ? (
              <p className="text-xs text-[#645f57] dark:text-[#8c867d] py-6 text-center">
                No field borehole observations logged yet for {site.code}. Enter a measurement above to override the latest quarterly point in MNA Mann-Kendall analysis.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse font-mono">
                  <thead>
                    <tr className="border-b border-[#d6d0c4] dark:border-[#2c2c2c] text-[10px] text-[#645f57] dark:text-[#8c867d] uppercase">
                      <th className="py-1.5 text-left">Well</th>
                      <th className="py-1.5 text-left">Date</th>
                      <th className="py-1.5 text-right">DTW</th>
                      <th className="py-1.5 text-right">pH / DO / ORP</th>
                      <th className="py-1.5 text-right">Conc ({site.gwUnit})</th>
                      <th className="py-1.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((entry) => (
                      <tr key={entry.id} className="border-b border-[#eeeae2] dark:border-[#242424]">
                        <td className="py-2 font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                          {entry.wellId}
                        </td>
                        <td className="py-2 text-[#645f57] dark:text-[#9c968d]">
                          {entry.sampledAtIso.slice(0, 10)} ({entry.samplerInitials})
                        </td>
                        <td className="py-2 text-right tabular-nums">{entry.depthToWaterM.toFixed(2)}m</td>
                        <td className="py-2 text-right tabular-nums">
                          {entry.ph.toFixed(1)} / {entry.doMgL.toFixed(1)} / {Math.round(entry.orpMv)}mV
                        </td>
                        <td
                          className={`py-2 text-right font-bold tabular-nums ${
                            entry.concentration > gwTrigger
                              ? 'text-[#9f1d35] dark:text-[#fb7185]'
                              : 'text-[#0f766e] dark:text-[#2dd4bf]'
                          }`}
                        >
                          {entry.concentration.toFixed(3)}
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete(entry.id)}
                            className="p-1 text-[#645f57] hover:text-[#9f1d35]"
                            title="Delete observation"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { BENCHMARK_SITES, BenchmarkSite, JURISDICTIONS, RegulatoryRuleGraph } from '../data/benchmarks';
import { ActiveModuleId, NarrativePresetId } from '../utils/reproducibility';
import {
  archiveSavedScenario,
  createSavedScenario,
  deleteSavedScenario,
  listSavedScenarios,
  SavedScenarioDoc,
  signInWithGoogle,
  signOutWorkspace,
  User,
} from '../lib/firebase';
import {
  Archive,
  Check,
  Cloud,
  Copy,
  FolderOpen,
  LogIn,
  LogOut,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

interface ActiveSnapshotMetrics {
  directCost: number;
  cvar95: number;
  savingsPct: number;
  postAtt: number;
  medianArrivalYr: number;
  evsiNetValue: number;
}

interface CloudWorkspaceDrawerProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  activeModule: ActiveModuleId;
  presetId: NarrativePresetId;
  receipt: string;
  activeMetrics: ActiveSnapshotMetrics;
  onLoadScenario: (doc: SavedScenarioDoc) => void;
}

export const CloudWorkspaceDrawer: React.FC<CloudWorkspaceDrawerProps> = ({
  open,
  onClose,
  user,
  site,
  jurisdiction,
  activeModule,
  presetId,
  receipt,
  activeMetrics,
  onLoadScenario,
}) => {
  const [scenarios, setScenarios] = useState<SavedScenarioDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [copiedLatex, setCopiedLatex] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(`${site.code} · ${jurisdiction.frameworkCode} (${presetId})`);
  }, [open, site.code, jurisdiction.frameworkCode, presetId]);

  useEffect(() => {
    if (!open || !user) {
      if (!user) setScenarios([]);
      return;
    }
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    listSavedScenarios()
      .then((rows) => {
        if (!active) return;
        setScenarios(rows);
        setCompareIds((prev) => prev.filter((id) => rows.some((r) => r.id === id)));
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load saved scenarios.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, user]);

  const comparedScenarios = useMemo(
    () => scenarios.filter((s) => compareIds.includes(s.id)).slice(0, 4),
    [scenarios, compareIds]
  );

  const comparisonLatex = useMemo(() => {
    if (comparedScenarios.length === 0) return '';
    const cols = comparedScenarios.map(() => 'r').join('');
    const headers = comparedScenarios
      .map((s) => s.title.slice(0, 22).replace(/[&_#%$]/g, '\\$&'))
      .join(' & ');
    const row = (label: string, fn: (s: SavedScenarioDoc) => string) =>
      `${label} & ${comparedScenarios.map(fn).join(' & ')} \\\\`;
    return [
      '\\begin{table}[htbp]',
      '\\centering',
      '\\caption{Telluris CLM Multi-Scenario Decision Science Comparison}',
      `\\begin{tabular}{l${cols}}`,
      '\\toprule',
      `Metric & ${headers} \\\\`,
      '\\midrule',
      row('Direct Cost', (s) => `${Math.round(s.directCost).toLocaleString()}`),
      row('95\\% Tail CVaR', (s) => `${Math.round(s.cvar95).toLocaleString()}`),
      row('Reuse Savings (\\%)', (s) => `${s.savingsPct.toFixed(1)}\\%`),
      row('CF-DiD Post-ATT', (s) => `${s.postAtt.toFixed(2)}`),
      row('Median Arrival (yr)', (s) =>
        s.medianArrivalYr > 0 ? `${s.medianArrivalYr}` : '$>50$'
      ),
      row('Net EVSI', (s) => `${Math.round(s.evsiNetValue).toLocaleString()}`),
      '\\bottomrule',
      '\\end{tabular}',
      '\\end{table}',
    ].join('\n');
  }, [comparedScenarios]);

  if (!open) return null;

  const handleSignIn = async () => {
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in cancelled or blocked.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const created = await createSavedScenario({
        title: title.trim() || `${site.code} Scenario`,
        notes,
        siteId: site.id,
        jurisdictionId: jurisdiction.id,
        moduleId: activeModule,
        presetId,
        receipt,
        ...activeMetrics,
      });
      setScenarios((prev) => [created, ...prev]);
      setNotes('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save scenario.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (id: string) => {
    setErrorMsg(null);
    try {
      await archiveSavedScenario(id);
      setScenarios((prev) =>
        prev.map((s) => (s.id === id ? { ...s, status: 'archived' } : s))
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to seal scenario.');
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      await deleteSavedScenario(id);
      setScenarios((prev) => prev.filter((s) => s.id !== id));
      setCompareIds((prev) => prev.filter((x) => x !== id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete scenario.');
    }
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleCopyLatex = () => {
    if (!comparisonLatex) return;
    navigator.clipboard?.writeText(comparisonLatex);
    setCopiedLatex(true);
    window.setTimeout(() => setCopiedLatex(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Cloud Workspaces and Multi-Scenario Comparison Matrix"
    >
      <div className="w-full max-w-4xl bg-[#f4f1ea] dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec] h-full border-l border-[#cfc8bc] dark:border-[#2a2a2a] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#cfc8bc] dark:border-[#2a2a2a] flex items-center justify-between gap-4 shrink-0">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9a7332]">
              PERSISTENT FIRESTORE DOSSIERS
            </div>
            <h2 className="text-base font-bold text-[#18181b] dark:text-[#f3f1ec] flex items-center gap-2 mt-0.5">
              <Cloud className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />
              Cloud Workspaces &amp; Multi-Scenario Comparison Matrix
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => void signOutWorkspace()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1f1f1f] border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c]"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#b91c1c] rounded"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In with Google
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close cloud workspaces"
              className="p-2 text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white rounded hover:bg-[#e8e3dc] dark:hover:bg-[#222222]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorMsg && (
            <div className="p-3 rounded border border-[#b91c1c]/40 bg-[#b91c1c]/10 text-xs text-[#991b1b] dark:text-[#fca5a5]">
              {errorMsg}
            </div>
          )}

          {!user ? (
            <div className="p-6 rounded-md border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1a1a1a] text-center space-y-3">
              <Cloud className="w-8 h-8 text-[#9a7332] mx-auto" />
              <h3 className="font-editorial text-lg font-bold">
                Sign in to save &amp; compare contaminated land dossiers
              </h3>
              <p className="text-xs text-[#524d46] dark:text-[#a8a298] max-w-md mx-auto leading-relaxed">
                Store audited site scenarios with deterministic SHA-256 receipts in your private Firestore workspace, seal finalized dossiers as immutable archives, and export side-by-side LaTeX comparison tables.
              </p>
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] rounded"
              >
                <LogIn className="w-3.5 h-3.5" />
                Continue with Google Workspace Account
              </button>
            </div>
          ) : (
            <>
              {/* Save Active Scenario Form */}
              <form
                onSubmit={handleSave}
                className="p-4 rounded-md border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1a1a1a] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    Save Current Workbench State ({site.code} · {jurisdiction.frameworkCode})
                  </div>
                  <span className="font-mono text-[11px] text-[#716b63] dark:text-[#9c968d]">
                    {user.email} · {receipt}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Scenario title (e.g., PFAS NEMP Base Case)"
                    className="px-3 py-2 text-xs bg-white dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#333333] rounded focus:outline-none focus:border-[#b91c1c]"
                  />
                  <input
                    type="text"
                    maxLength={600}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Audit notes (optional, e.g., Post-SMN sensitivity)"
                    className="px-3 py-2 text-xs bg-white dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#333333] rounded focus:outline-none focus:border-[#b91c1c]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-3 text-[11px] font-mono text-[#524d46] dark:text-[#a8a298]">
                    <span>Cost: {Math.round(activeMetrics.directCost).toLocaleString()}</span>
                    <span>CVaR95: {Math.round(activeMetrics.cvar95).toLocaleString()}</span>
                    <span>Save: {activeMetrics.savingsPct.toFixed(1)}%</span>
                    <span>EVSI: {Math.round(activeMetrics.evsiNetValue).toLocaleString()}</span>
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] rounded disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {saving ? 'Saving…' : 'Save Dossier to Cloud'}
                  </button>
                </div>
              </form>

              {/* Multi-Scenario Comparison Matrix */}
              {comparedScenarios.length >= 2 && (
                <div className="p-4 rounded-md border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#181818] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#9a7332]">
                        SIDE-BY-SIDE DECISION MATRIX ({comparedScenarios.length} SELECTED)
                      </div>
                      <div className="text-xs text-[#524d46] dark:text-[#a8a298]">
                        Compare cost, 95% tail CVaR, causal compliance ATT, arrival time, and EVSI.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyLatex}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#f8f5ef] dark:bg-[#242424] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c]"
                    >
                      {copiedLatex ? (
                        <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedLatex ? 'Copied LaTeX' : 'Copy LaTeX Matrix'}
                    </button>
                  </div>
                  <div className="overflow-x-auto border border-[#d6d3cb] dark:border-[#2c2c2c] rounded">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#f4f1ea] dark:bg-[#202020] border-b border-[#d6d3cb] dark:border-[#2c2c2c]">
                          <th className="py-2 px-3 font-semibold">Metric</th>
                          {comparedScenarios.map((sc) => (
                            <th key={sc.id} className="py-2 px-3 font-semibold text-right">
                              <div className="truncate max-w-[140px] ml-auto">{sc.title}</div>
                              <div className="text-[10px] font-mono font-normal text-[#716b63] dark:text-[#9c968d]">
                                {BENCHMARK_SITES[sc.siteId]?.code} · {JURISDICTIONS[sc.jurisdictionId]?.frameworkCode}
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e2dcd2] dark:divide-[#262626] font-mono tabular-nums">
                        <tr>
                          <td className="py-2 px-3 font-sans font-medium">Direct Cost</td>
                          {comparedScenarios.map((sc) => (
                            <td key={sc.id} className="py-2 px-3 text-right">
                              {Math.round(sc.directCost).toLocaleString()}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-sans font-medium">95% Tail CVaR</td>
                          {comparedScenarios.map((sc) => (
                            <td key={sc.id} className="py-2 px-3 text-right text-[#b91c1c] dark:text-[#f87171]">
                              {Math.round(sc.cvar95).toLocaleString()}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-sans font-medium">Savings vs Landfill</td>
                          {comparedScenarios.map((sc) => (
                            <td key={sc.id} className="py-2 px-3 text-right text-[#0f766e] dark:text-[#34d399]">
                              {sc.savingsPct.toFixed(1)}%
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-sans font-medium">CF-DiD Post-ATT</td>
                          {comparedScenarios.map((sc) => (
                            <td key={sc.id} className="py-2 px-3 text-right">
                              {sc.postAtt.toFixed(2)}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-sans font-medium">Median Arrival (yr)</td>
                          {comparedScenarios.map((sc) => (
                            <td key={sc.id} className="py-2 px-3 text-right">
                              {sc.medianArrivalYr > 0 ? `Yr ${sc.medianArrivalYr}` : '> 50 yr'}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-sans font-medium">Net EVSI (VoI)</td>
                          {comparedScenarios.map((sc) => (
                            <td key={sc.id} className="py-2 px-3 text-right">
                              {Math.round(sc.evsiNetValue).toLocaleString()}
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Saved Dossiers List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    Saved Dossiers ({scenarios.length}) — check 2 to 4 to compare
                  </h3>
                  {loading && (
                    <span className="text-[11px] text-[#716b63] dark:text-[#9c968d]">
                      Syncing Firestore…
                    </span>
                  )}
                </div>

                {scenarios.length === 0 && !loading ? (
                  <div className="p-6 text-center text-xs text-[#645f57] dark:text-[#9c968d] border border-dashed border-[#cfc8bc] dark:border-[#2c2c2c] rounded">
                    No saved scenarios yet. Save your active workbench configuration above to build a multi-scenario portfolio.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {scenarios.map((sc) => {
                      const checked = compareIds.includes(sc.id);
                      const isArchived = sc.status === 'archived';
                      return (
                        <div
                          key={sc.id}
                          className={`p-3.5 rounded border transition-colors flex flex-wrap items-center justify-between gap-3 ${
                            checked
                              ? 'border-[#b91c1c] dark:border-[#dc2626] bg-[#b91c1c]/5'
                              : 'border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1a1a1a]'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCompare(sc.id)}
                              aria-label={`Select ${sc.title} for comparison`}
                              className="mt-1 accent-[#b91c1c]"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec] truncate">
                                  {sc.title}
                                </span>
                                {isArchived && (
                                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#9a7332]">
                                    Sealed Archive
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d] mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                                <span>
                                  {BENCHMARK_SITES[sc.siteId]?.code ?? sc.siteId} ·{' '}
                                  {JURISDICTIONS[sc.jurisdictionId]?.frameworkCode ?? sc.jurisdictionId}
                                </span>
                                <span className="font-mono">
                                  Cost {Math.round(sc.directCost).toLocaleString()} · CVaR{' '}
                                  {Math.round(sc.cvar95).toLocaleString()}
                                </span>
                                <span className="font-mono">{sc.receipt}</span>
                              </div>
                              {sc.notes && (
                                <p className="text-[11px] text-[#524d46] dark:text-[#a8a298] mt-1">
                                  {sc.notes}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onLoadScenario(sc);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white dark:bg-[#242424] border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c]"
                            >
                              <FolderOpen className="w-3 h-3" />
                              Load
                            </button>
                            {!isArchived && (
                              <button
                                type="button"
                                onClick={() => void handleArchive(sc.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#716b63] dark:text-[#a8a298] hover:text-[#9a7332] border border-[#cfc8bc] dark:border-[#333333] rounded"
                                title="Seal as immutable archived dossier"
                              >
                                <Archive className="w-3 h-3" />
                                Seal
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDelete(sc.id)}
                              className="p-1.5 text-[#716b63] dark:text-[#a8a298] hover:text-[#b91c1c] dark:hover:text-[#f87171] rounded"
                              title="Delete dossier"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

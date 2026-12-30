import React, { useEffect, useState } from 'react';
import {
  X,
  Bookmark,
  CheckSquare,
  Square,
  ArrowRight,
  Trash2,
  Pencil,
  Check,
  RotateCcw,
  Plus,
  Compass,
} from 'lucide-react';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import type { ActiveModuleId } from '../utils/reproducibility';
import {
  CLOSURE_PLAYBOOKS,
  deleteScenarioBookmark,
  getPlaybookCompletion,
  loadPlaybookProgress,
  loadScenarioBookmarks,
  renameScenarioBookmark,
  saveScenarioBookmark,
  togglePlaybookStep,
  type ClosurePlaybook,
  type PlaybookActionTarget,
  type ScenarioBookmark,
} from '../utils/workspaceWorkflowStore';

interface BookmarksAndPlaybooksDrawerProps {
  open: boolean;
  initialTab?: 'playbooks' | 'bookmarks';
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  activeModule: ActiveModuleId;
  coupledCascade: boolean;
  currentControls: ScenarioBookmark['controls'];
  onRestoreBookmark: (bookmark: ScenarioBookmark) => void;
  onExecutePlaybookTarget: (target: PlaybookActionTarget) => void;
  onProgressChanged: () => void;
}

export const BookmarksAndPlaybooksDrawer: React.FC<BookmarksAndPlaybooksDrawerProps> = ({
  open,
  initialTab = 'playbooks',
  onClose,
  site,
  jurisdiction,
  activeModule,
  coupledCascade,
  currentControls,
  onRestoreBookmark,
  onExecutePlaybookTarget,
  onProgressChanged,
}) => {
  const [tab, setTab] = useState<'playbooks' | 'bookmarks'>(initialTab);
  const [selectedPlaybookId, setSelectedPlaybookId] =
    useState<ClosurePlaybook['id']>('site_closure');
  const [progress, setProgress] = useState<Record<string, boolean>>(() =>
    loadPlaybookProgress(site.id)
  );
  const [bookmarks, setBookmarks] = useState<ScenarioBookmark[]>(() => loadScenarioBookmarks());
  const [newName, setNewName] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    setProgress(loadPlaybookProgress(site.id));
  }, [site.id, open]);

  useEffect(() => {
    if (open) setBookmarks(loadScenarioBookmarks());
  }, [open]);

  if (!open) return null;

  const activePlaybook =
    CLOSURE_PLAYBOOKS.find((p) => p.id === selectedPlaybookId) ?? CLOSURE_PLAYBOOKS[0];
  const comp = getPlaybookCompletion(activePlaybook, progress);

  const handleToggleStep = (stepId: string) => {
    const next = togglePlaybookStep(site.id, stepId);
    setProgress(next);
    onProgressChanged();
  };

  const handleSaveBookmark = (e: React.FormEvent) => {
    e.preventDefault();
    const label =
      newName.trim() || `${site.code} · ${jurisdiction.shortName} (${activeModule.toUpperCase()})`;
    const next = saveScenarioBookmark({
      name: label,
      notes: newNotes.trim() || `Gamma ${currentControls.riskAversionGamma.toFixed(2)}, Rain +${Math.round(currentControls.rainfallDeltaPct * 100)}%`,
      siteId: site.id,
      jurisdictionId: jurisdiction.id,
      activeModule,
      coupledCascade,
      controls: currentControls,
    });
    setBookmarks(next);
    setNewName('');
    setNewNotes('');
  };

  const handleCommitRename = (id: string) => {
    if (editDraft.trim()) {
      setBookmarks(renameScenarioBookmark(id, editDraft.trim()));
    }
    setEditingId(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex justify-end">
      <div className="bg-[#faf8f4] dark:bg-[#141414] border-l border-[#cfc8bc] dark:border-[#2e2e2e] w-full max-w-xl h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#ddd6ca] dark:border-[#282828] bg-white dark:bg-[#181818] flex items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9f1d35] dark:text-[#fb7185] font-semibold">
              WORKFLOW PLAYBOOKS &amp; SCENARIO SNAPSHOTS
            </div>
            <h2 className="text-sm font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
              {site.code} · {site.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[#645f57] hover:text-[#18181b] dark:hover:text-white hover:bg-[#f4f1ea] dark:hover:bg-[#242424]"
            aria-label="Close Playbooks and Bookmarks Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="px-5 pt-3 pb-2 border-b border-[#e5e0d6] dark:border-[#242424] flex gap-2 bg-[#faf8f4] dark:bg-[#141414]">
          <button
            type="button"
            onClick={() => setTab('playbooks')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-semibold border transition-colors ${
              tab === 'playbooks'
                ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#141414] border-[#18181b] dark:border-[#f3f1ec]'
                : 'bg-white dark:bg-[#1b1b1b] text-[#524d46] dark:text-[#a8a298] border-[#d6d0c4] dark:border-[#2c2c2c]'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Site Closure Playbooks ({comp.completed}/{comp.total})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('bookmarks')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-semibold border transition-colors ${
              tab === 'bookmarks'
                ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#141414] border-[#18181b] dark:border-[#f3f1ec]'
                : 'bg-white dark:bg-[#1b1b1b] text-[#524d46] dark:text-[#a8a298] border-[#d6d0c4] dark:border-[#2c2c2c]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Scenario Bookmarks ({bookmarks.length})</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'playbooks' ? (
            <>
              <div className="grid grid-cols-1 gap-2">
                {CLOSURE_PLAYBOOKS.map((pb) => {
                  const st = getPlaybookCompletion(pb, progress);
                  const active = pb.id === activePlaybook.id;
                  return (
                    <button
                      key={pb.id}
                      type="button"
                      onClick={() => setSelectedPlaybookId(pb.id)}
                      className={`p-3 rounded border text-left transition-colors ${
                        active
                          ? 'bg-white dark:bg-[#1d1d1d] border-[#9f1d35]'
                          : 'bg-[#f4f1ea]/60 dark:bg-[#181818] border-[#d6d0c4] dark:border-[#2a2a2a] hover:border-[#9f1d35]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#18181b] dark:text-[#f3f1ec]">
                          {pb.title}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#0f766e] dark:text-[#2dd4bf] shrink-0">
                          {st.pct}%
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-[#645f57] dark:text-[#8c867d] mt-0.5">
                        {pb.audience} · {pb.horizon}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Progress Bar */}
              <div className="bg-white dark:bg-[#191919] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-3.5">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    Playbook Completion ({site.code})
                  </span>
                  <span className="font-mono font-bold text-[#0f766e] dark:text-[#2dd4bf]">
                    {comp.completed} / {comp.total} steps ({comp.pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#e8e3dc] dark:bg-[#2a2a2a] overflow-hidden">
                  <div
                    className="h-full bg-[#0f766e] transition-all duration-300"
                    style={{ width: `${comp.pct}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#645f57] dark:text-[#9c968d] mt-2 leading-relaxed">
                  {activePlaybook.summary}
                </p>
              </div>

              {/* Checklist Steps */}
              <div className="space-y-2">
                {activePlaybook.steps.map((step, idx) => {
                  const done = Boolean(progress[step.id]);
                  return (
                    <div
                      key={step.id}
                      className={`p-3 rounded border transition-colors ${
                        done
                          ? 'bg-[#0f766e]/5 border-[#0f766e]/40'
                          : 'bg-white dark:bg-[#191919] border-[#d6d0c4] dark:border-[#2c2c2c]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleStep(step.id)}
                          className="mt-0.5 text-[#0f766e] dark:text-[#2dd4bf] shrink-0"
                          aria-label={`Mark step ${idx + 1} complete`}
                        >
                          {done ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4 text-[#645f57]" />
                          )}
                        </button>
                        <div className="flex-1 min-w-0">
                          <div
                            className={`text-xs font-semibold ${
                              done
                                ? 'line-through text-[#645f57] dark:text-[#8c867d]'
                                : 'text-[#18181b] dark:text-[#f3f1ec]'
                            }`}
                          >
                            {idx + 1}. {step.title}
                          </div>
                          <div className="text-[10px] font-mono text-[#645f57] dark:text-[#8c867d] mt-0.5">
                            Deliverable: {step.deliverable} · {step.standardRef}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onExecutePlaybookTarget(step.target);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#f4f1ea] dark:bg-[#242424] hover:bg-[#1d4e89] hover:text-white text-[#18181b] dark:text-[#f3f1ec] transition-colors shrink-0 whitespace-nowrap"
                        >
                          <span>{step.actionLabel}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              {/* Save Current Workbench State */}
              <form
                onSubmit={handleSaveBookmark}
                className="bg-white dark:bg-[#191919] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-2.5"
              >
                <div className="text-xs font-bold text-[#18181b] dark:text-[#f3f1ec]">
                  Save Current Workbench Snapshot
                </div>
                <input
                  type="text"
                  placeholder={`e.g. ${site.code} Conservative DRO-CVaR Stress Test`}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#141414] text-xs"
                />
                <input
                  type="text"
                  placeholder="Optional engineering rationale or reviewer note..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#141414] text-xs"
                />
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-[#9f1d35] hover:bg-[#82162a] text-white text-xs font-semibold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Bookmark Active State ({site.code} · {jurisdiction.shortName})</span>
                </button>
              </form>

              {/* Saved Bookmarks List */}
              {bookmarks.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#645f57] dark:text-[#8c867d] bg-white dark:bg-[#191919] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded">
                  No named scenario bookmarks saved yet. Save your current site, jurisdiction, and solver parameters above to restore them with one click.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="p-3.5 rounded bg-white dark:bg-[#191919] border border-[#d6d0c4] dark:border-[#2c2c2c] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        {editingId === bm.id ? (
                          <div className="flex-1 flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              className="flex-1 px-2 py-1 rounded border border-[#1d4e89] bg-[#faf8f4] dark:bg-[#141414] text-xs font-semibold"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitRename(bm.id)}
                              className="p-1 text-[#0f766e]"
                              title="Save name"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#18181b] dark:text-[#f3f1ec] truncate">
                              {bm.name}
                            </div>
                            <div className="text-[10px] font-mono text-[#645f57] dark:text-[#8c867d]">
                              {bm.siteId} · {bm.jurisdictionId} · {bm.createdAtIso.slice(0, 10)}
                            </div>
                          </div>
                        )}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(bm.id);
                              setEditDraft(bm.name);
                            }}
                            className="p-1 text-[#645f57] hover:text-[#18181b] dark:hover:text-white"
                            title="Rename bookmark"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setBookmarks(deleteScenarioBookmark(bm.id))}
                            className="p-1 text-[#645f57] hover:text-[#9f1d35]"
                            title="Delete bookmark"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-[11px] text-[#524d46] dark:text-[#a8a298]">{bm.notes}</p>

                      <div className="flex items-center justify-between pt-1.5 border-t border-[#eeeae2] dark:border-[#262626]">
                        <span className="font-mono text-[10px] text-[#645f57] dark:text-[#8c867d]">
                          γ={bm.controls.riskAversionGamma.toFixed(1)} · ε={bm.controls.wassersteinRadius.toFixed(2)} · Cutoff Y{bm.controls.remediationCutoffYr}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onRestoreBookmark(bm);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1d4e89] hover:bg-[#163d6b] text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restore</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

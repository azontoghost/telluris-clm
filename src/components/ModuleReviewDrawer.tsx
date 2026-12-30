import React, { useEffect, useMemo, useState } from 'react';
import { BenchmarkSite } from '../data/benchmarks';
import { ActiveModuleId } from '../utils/reproducibility';
import {
  appendModuleReviewComment,
  deleteModuleReviewComment,
  loadSiteReviewRecord,
  ModuleApprovalStatus,
  REVIEWABLE_MODULES,
  setModuleApprovalStatus,
  SiteReviewRecord,
} from '../utils/moduleReviewStore';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileEdit,
  MessageSquarePlus,
  Trash2,
  X,
} from 'lucide-react';

interface ModuleReviewDrawerProps {
  open: boolean;
  onClose: () => void;
  site: BenchmarkSite;
  activeModule: ActiveModuleId;
  receipt: string;
  onNavigateModule?: (mod: ActiveModuleId) => void;
}

const STATUS_OPTIONS: { value: ModuleApprovalStatus; label: string; activeCls: string }[] = [
  {
    value: 'draft',
    label: 'Draft',
    activeCls: 'bg-stone-700 text-white border-stone-700 dark:bg-stone-600 dark:border-stone-600',
  },
  {
    value: 'reviewed',
    label: 'Reviewed',
    activeCls: 'bg-amber-700 text-white border-amber-700 dark:bg-amber-600 dark:border-amber-600',
  },
  {
    value: 'approved',
    label: 'Approved',
    activeCls: 'bg-emerald-700 text-white border-emerald-700 dark:bg-emerald-600 dark:border-emerald-600',
  },
];

export const ModuleReviewDrawer: React.FC<ModuleReviewDrawerProps> = ({
  open,
  onClose,
  site,
  activeModule,
  receipt,
  onNavigateModule,
}) => {
  const [record, setRecord] = useState<SiteReviewRecord>(() => loadSiteReviewRecord(site.id));
  const [selectedModule, setSelectedModule] = useState<ActiveModuleId>(() => {
    return REVIEWABLE_MODULES.some((m) => m.id === activeModule) ? activeModule : 'econometrics';
  });
  const [author, setAuthor] = useState('Dr. E. Vance, CEnvP');
  const [role, setRole] = useState('EPA Accredited Site Auditor');
  const [commentText, setCommentText] = useState('');
  const [filterModule, setFilterModule] = useState<'all' | ActiveModuleId>('all');

  useEffect(() => {
    if (!open) return;
    setRecord(loadSiteReviewRecord(site.id));
    if (REVIEWABLE_MODULES.some((m) => m.id === activeModule)) {
      setSelectedModule(activeModule);
    }
  }, [open, site.id, activeModule]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, onClose]);

  const counts = useMemo(() => {
    let approved = 0;
    let reviewed = 0;
    let draft = 0;
    for (const m of REVIEWABLE_MODULES) {
      const st = record.statuses[m.id] ?? 'draft';
      if (st === 'approved') approved++;
      else if (st === 'reviewed') reviewed++;
      else draft++;
    }
    return { approved, reviewed, draft, total: REVIEWABLE_MODULES.length };
  }, [record.statuses]);

  const visibleComments = useMemo(() => {
    if (filterModule === 'all') return record.comments;
    return record.comments.filter((c) => c.moduleId === filterModule);
  }, [record.comments, filterModule]);

  const handleStatusChange = (modId: ActiveModuleId, status: ModuleApprovalStatus) => {
    const updated = setModuleApprovalStatus(site.id, modId, status);
    setRecord(updated);
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    const statusAtTime = record.statuses[selectedModule] ?? 'draft';
    const updated = appendModuleReviewComment(site.id, {
      moduleId: selectedModule,
      author: author.trim() || 'Lead Reviewer',
      role: role.trim() || 'Technical Reviewer',
      statusAtTime,
      comment: trimmed,
      receipt,
    });
    setRecord(updated);
    setCommentText('');
  };

  const handleDeleteComment = (commentId: string) => {
    const updated = deleteModuleReviewComment(site.id, commentId);
    setRecord(updated);
  };

  const handleExportJson = () => {
    const payload = {
      schema: 'telluris-module-review-log/v1',
      exportedAtIso: new Date().toISOString(),
      siteId: site.id,
      siteCode: site.code,
      siteName: site.name,
      activeReceipt: receipt,
      summary: counts,
      moduleStatuses: REVIEWABLE_MODULES.map((m) => ({
        moduleId: m.id,
        label: m.label,
        status: record.statuses[m.id] ?? 'draft',
      })),
      comments: record.comments,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `telluris-review-log-${site.code.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-stone-950/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Module Reviewer Approval and Audit Log"
    >
      <div
        className="relative flex h-full w-full max-w-xl flex-col border-l border-stone-200 dark:border-stone-800 bg-[#faf8f4] dark:bg-[#141414] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#d6d0c4] dark:border-[#2a2a2a] px-5 py-4 bg-[#f4f1ea] dark:bg-[#181818]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#0f766e] dark:text-[#34d399] shrink-0" />
              <h2 className="font-editorial text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] truncate">
                Module Reviewer Approval &amp; Audit Log
              </h2>
            </div>
            <p className="text-xs font-mono text-[#645f57] dark:text-[#9c968d] mt-0.5 truncate">
              {site.code} · {site.name} · Receipt {receipt}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#202020] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#0f766e] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded border border-[#cfc8bc] dark:border-[#333] text-[#645f57] hover:text-[#18181b] dark:hover:text-white"
              aria-label="Close Review Log"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-3 gap-3 px-5 py-3 border-b border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#161616] text-xs">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
              Approved Modules
            </div>
            <div className="font-mono tabular-nums text-base font-bold text-[#0f766e] dark:text-[#34d399]">
              {counts.approved} / {counts.total}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
              Peer Reviewed
            </div>
            <div className="font-mono tabular-nums text-base font-bold text-[#9a6316] dark:text-[#fbbf24]">
              {counts.reviewed}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
              Audit Notes
            </div>
            <div className="font-mono tabular-nums text-base font-bold text-[#18181b] dark:text-[#f3f1ec]">
              {record.comments.length}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Module Status Matrix */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-mono uppercase tracking-wider font-semibold text-[#645f57] dark:text-[#9c968d]">
                Per-Module Sign-Off Gate
              </h3>
              <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                Persisted locally &amp; included in Audit PDF
              </span>
            </div>
            <div className="divide-y divide-[#e2dcd2] dark:divide-[#262626] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded-md bg-white dark:bg-[#181818]">
              {REVIEWABLE_MODULES.map((mod) => {
                const status = record.statuses[mod.id] ?? 'draft';
                const noteCount = record.comments.filter((c) => c.moduleId === mod.id).length;
                return (
                  <div
                    key={mod.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedModule(mod.id);
                          onNavigateModule?.(mod.id);
                        }}
                        className="text-left text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec] hover:text-[#b91c1c] dark:hover:text-[#f87171] truncate block"
                        title="Click to jump to module and target comment composer"
                      >
                        {mod.label}
                      </button>
                      <div className="text-[10px] font-mono text-[#645f57] dark:text-[#9c968d]">
                        {noteCount === 0 ? 'No notes yet' : `${noteCount} logged note${noteCount > 1 ? 's' : ''}`}
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1 shrink-0" role="group" aria-label={`Status for ${mod.label}`}>
                      {STATUS_OPTIONS.map((opt) => {
                        const active = status === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleStatusChange(mod.id, opt.value)}
                            className={`px-2 py-1 text-[10px] font-mono font-medium rounded border transition-colors whitespace-nowrap ${
                              active
                                ? opt.activeCls
                                : 'bg-[#faf8f4] dark:bg-[#141414] text-[#524d46] dark:text-[#a8a298] border-[#d6d0c4] dark:border-[#303030] hover:border-[#18181b] dark:hover:border-[#666]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Add Timestamped Comment Form */}
          <section className="border border-[#d6d0c4] dark:border-[#2c2c2c] rounded-md p-4 bg-[#f4f1ea] dark:bg-[#181818] space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              <MessageSquarePlus className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />
              <span>Append Timestamped Reviewer Note</span>
            </div>
            <form onSubmit={handleAddComment} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="rev-mod" className="block text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d] mb-1">
                    Target Module
                  </label>
                  <select
                    id="rev-mod"
                    value={selectedModule}
                    onChange={(e) => setSelectedModule(e.target.value as ActiveModuleId)}
                    className="w-full rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] px-2.5 py-1.5 text-xs text-[#18181b] dark:text-[#f3f1ec]"
                  >
                    {REVIEWABLE_MODULES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="rev-author" className="block text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d] mb-1">
                    Reviewer Name
                  </label>
                  <input
                    id="rev-author"
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="w-full rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] px-2.5 py-1.5 text-xs text-[#18181b] dark:text-[#f3f1ec]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="rev-role" className="block text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d] mb-1">
                  Accreditation / Role
                </label>
                <input
                  id="rev-role"
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] px-2.5 py-1.5 text-xs text-[#18181b] dark:text-[#f3f1ec]"
                />
              </div>
              <div>
                <label htmlFor="rev-note" className="block text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d] mb-1">
                  Verification Finding or Condition of Approval
                </label>
                <textarea
                  id="rev-note"
                  rows={3}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="e.g., Confirmed SPDE variogram nugget < 12% and LTM bore retirements preserve boundary RMSE within 0.04 mg/L."
                  className="w-full rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] px-2.5 py-2 text-xs text-[#18181b] dark:text-[#f3f1ec] placeholder:text-[#8c867e]"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono text-[#645f57] dark:text-[#9c968d]">
                  Stamps UTC timestamp &amp; run receipt {receipt}
                </span>
                <button
                  type="submit"
                  disabled={!commentText.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0f766e] hover:bg-[#0d5f59] disabled:opacity-40 rounded whitespace-nowrap"
                >
                  <FileEdit className="w-3.5 h-3.5" />
                  Log Audit Note
                </button>
              </div>
            </form>
          </section>

          {/* Timestamped Comment Trail */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11px] font-mono uppercase tracking-wider font-semibold text-[#645f57] dark:text-[#9c968d]">
                Timestamped Comment Audit Trail ({visibleComments.length})
              </h3>
              <select
                aria-label="Filter comments by module"
                value={filterModule}
                onChange={(e) => setFilterModule(e.target.value as 'all' | ActiveModuleId)}
                className="rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#181818] px-2 py-1 text-[11px] text-[#18181b] dark:text-[#f3f1ec]"
              >
                <option value="all">All Modules</option>
                {REVIEWABLE_MODULES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {visibleComments.length === 0 ? (
              <div className="border border-dashed border-[#cfc8bc] dark:border-[#303030] rounded-md p-6 text-center text-xs text-[#645f57] dark:text-[#9c968d]">
                No reviewer comments recorded for this filter yet.
              </div>
            ) : (
              <div className="space-y-2">
                {visibleComments.map((entry) => {
                  const modLabel =
                    REVIEWABLE_MODULES.find((m) => m.id === entry.moduleId)?.label ?? entry.moduleId;
                  return (
                    <article
                      key={entry.id}
                      className="border border-[#d6d0c4] dark:border-[#2c2c2c] rounded-md p-3.5 bg-white dark:bg-[#181818] space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                              {entry.author}
                            </span>
                            <span className="text-[10px] text-[#645f57] dark:text-[#9c968d]">
                              · {entry.role}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-[#645f57] dark:text-[#9c968d] mt-0.5">
                            <span className="font-semibold text-[#1d4e89] dark:text-[#60a5fa]">
                              {modLabel}
                            </span>
                            <span>·</span>
                            <span className="uppercase">{entry.statusAtTime}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5">
                              <Clock className="w-2.5 h-2.5" />
                              {entry.timestampIso.replace('T', ' ').slice(0, 16)}Z
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(entry.id)}
                          className="p-1 text-[#716b63] hover:text-[#b91c1c] dark:hover:text-[#f87171] shrink-0"
                          title="Delete audit note"
                          aria-label="Delete audit note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-[#3f3a34] dark:text-[#d6d0c4] leading-relaxed">
                        {entry.comment}
                      </p>
                      <div className="text-[10px] font-mono text-[#716b63] dark:text-[#8c867e] flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-[#0f766e] dark:text-[#34d399]" />
                        Receipt {entry.receipt}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

export default ModuleReviewDrawer;

import React, { useEffect, useMemo, useState } from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { parseEnvironmentalCsv } from '../utils/environmentalDataConnectors';
import {
  appendSiteRound,
  deleteSiteRound,
  exportTimelineCsv,
  loadSiteTimeline,
  replaceSiteTimeline,
  resetSiteTimeline,
  RoundAuditStatus,
  SiteRoundEntry,
  updateSiteRound,
} from '../utils/siteTimelineStore';
import {
  auth,
  isFirebaseConfigured,
  loadSiteTimelineFromCloud,
  syncSiteTimelineToCloud,
} from '../lib/firebase';
import { PUB_COLORS } from './EditorialFigure';
import {
  CalendarClock,
  CheckCircle2,
  Cloud,
  Download,
  FilePlus2,
  History,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

interface SiteTimelineModalProps {
  isOpen: boolean;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  currentReceipt: string;
  currentMeanConc: number;
  currentCensoringPct: number;
}

const STATUS_CYCLE: RoundAuditStatus[] = ['draft', 'reviewed', 'certified'];

const STATUS_META: Record<RoundAuditStatus, { label: string; className: string }> = {
  draft: {
    label: 'Draft',
    className: 'bg-[#f4f1ea] dark:bg-[#232323] text-[#524d46] dark:text-[#b6b0a6] border-[#cfc8bc] dark:border-[#383838]',
  },
  reviewed: {
    label: 'Reviewed',
    className: 'bg-[#eff6ff] dark:bg-[#142234] text-[#1d4e89] dark:text-[#93c5fd] border-[#1d4e89]/40',
  },
  certified: {
    label: 'Certified',
    className: 'bg-[#ecfdf5] dark:bg-[#0d241f] text-[#0f766e] dark:text-[#34d399] border-[#0f766e]/40',
  },
};

export const SiteTimelineModal: React.FC<SiteTimelineModalProps> = ({
  isOpen,
  onClose,
  site,
  jurisdiction,
  currentReceipt,
  currentMeanConc,
  currentCensoringPct,
}) => {
  const [rounds, setRounds] = useState<SiteRoundEntry[]>([]);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);
  const [newLabel, setNewLabel] = useState('');
  const [newNote, setNewNote] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setRounds(loadSiteTimeline(site));
    setUploadError(null);
    setCloudStatus(null);
    setHoveredIdx(null);
    if (isFirebaseConfigured && auth?.currentUser) {
      loadSiteTimelineFromCloud(site.id)
        .then((raw) => {
          if (!raw) return;
          const parsed = JSON.parse(raw) as SiteRoundEntry[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setRounds(replaceSiteTimeline(site.id, parsed));
          }
        })
        .catch(() => {
          // Keep local timeline silently
        });
    }
  }, [isOpen, site]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const criterion = site.baseGwCriterion * jurisdiction.gwThresholdMultiplier;

  const summaryStats = useMemo(() => {
    if (rounds.length === 0) {
      return { certifiedCount: 0, deltaPct: 0, latestConc: 0, avgCensor: 0 };
    }
    const first = rounds[0].meanConc;
    const last = rounds[rounds.length - 1].meanConc;
    const deltaPct = first > 1e-9 ? ((last - first) / first) * 100 : 0;
    const certifiedCount = rounds.filter((r) => r.status === 'certified').length;
    const avgCensor = rounds.reduce((acc, r) => acc + r.censoringPct, 0) / rounds.length;
    return { certifiedCount, deltaPct, latestConc: last, avgCensor };
  }, [rounds]);

  if (!isOpen) return null;

  const handleLogCurrentWorkbench = () => {
    const nextNum = rounds.length + 1;
    const today = new Date().toISOString().slice(0, 10);
    const updated = appendSiteRound(site, {
      roundLabel: newLabel.trim() || `R${String(nextNum).padStart(2, '0')} · Workbench Snapshot`,
      sampleDate: today,
      filename: `${site.code}_R${String(nextNum).padStart(2, '0')}_LiveRun.json`,
      sampleCount: site.wells.length * 4,
      censoringPct: Number(currentCensoringPct.toFixed(1)),
      meanConc: Number(currentMeanConc.toFixed(3)),
      maxConc: Number((currentMeanConc * 2.4).toFixed(3)),
      unit: site.gwUnit,
      status: 'draft',
      auditorNote:
        newNote.trim() ||
        `Logged under ${jurisdiction.shortName} (${jurisdiction.frameworkCode}) with criterion ${criterion.toFixed(3)} ${site.gwUnit}.`,
      receipt: currentReceipt,
    });
    setRounds(updated);
    setNewLabel('');
    setNewNote('');
  };

  const handleUploadEddCsv = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? '');
        const parsed = parseEnvironmentalCsv(text, file.name);
        const meanVal =
          parsed.records.length > 0
            ? parsed.records.reduce((s, r) => s + r.value, 0) / parsed.records.length
            : parsed.medianValue;
        const nextNum = rounds.length + 1;
        const updated = appendSiteRound(site, {
          roundLabel: newLabel.trim() || `R${String(nextNum).padStart(2, '0')} · ${parsed.format} EDD`,
          sampleDate: new Date().toISOString().slice(0, 10),
          filename: file.name,
          sampleCount: parsed.totalSamples,
          censoringPct: Number((parsed.censoringRate * 100).toFixed(1)),
          meanConc: Number(meanVal.toFixed(3)),
          maxConc: Number(parsed.maxValue.toFixed(3)),
          unit: parsed.records[0]?.unit || site.gwUnit,
          status: 'draft',
          auditorNote:
            newNote.trim() ||
            `Ingested ${parsed.totalSamples} samples (${parsed.censoredCount} <LOR) from ${parsed.format} lab file.${
              parsed.qaWarnings.length > 0 ? ` QA flags: ${parsed.qaWarnings.length}.` : ''
            }`,
          receipt: currentReceipt,
        });
        setRounds(updated);
        setUploadError(null);
        setNewLabel('');
        setNewNote('');
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Unable to parse EDD CSV.');
      }
    };
    reader.readAsText(file);
  };

  const handleDownloadCsv = () => {
    const csv = exportTimelineCsv(site, rounds);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${site.code}_multi_round_audit_trail.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadJson = () => {
    const payload = {
      schema: 'telluris-site-timeline-v1',
      exportedAt: new Date().toISOString(),
      siteCode: site.code,
      siteName: site.name,
      jurisdiction: jurisdiction.shortName,
      criterion,
      rounds,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${site.code}_multi_round_audit_trail.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportTimelineJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '')) as {
          rounds?: SiteRoundEntry[];
        } | SiteRoundEntry[];
        const incoming = Array.isArray(parsed) ? parsed : parsed?.rounds;
        if (!Array.isArray(incoming) || incoming.length === 0) {
          throw new Error('JSON backup must include a non-empty rounds array.');
        }
        setRounds(replaceSiteTimeline(site.id, incoming));
        setUploadError(null);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Unable to restore timeline JSON.');
      }
    };
    reader.readAsText(file);
  };

  const handleCloudSync = async () => {
    if (!isFirebaseConfigured || !auth?.currentUser) return;
    try {
      const ok = await syncSiteTimelineToCloud(site.id, JSON.stringify(rounds), rounds.length);
      setCloudStatus(ok ? 'Synced' : 'Verify email');
      window.setTimeout(() => setCloudStatus(null), 2200);
    } catch {
      setCloudStatus('Local only');
      window.setTimeout(() => setCloudStatus(null), 2200);
    }
  };

  const maxY = Math.max(
    criterion * 1.4,
    ...rounds.map((r) => r.meanConc * 1.15),
    1
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="site-timeline-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl bg-[#faf8f4] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded-md shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#f4f1ea] dark:bg-[#1a1a1a] border-b border-[#cfc8bc] dark:border-[#2c2c2c] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-mono text-[#7a1632] dark:text-[#f87171]">
              <History className="w-3.5 h-3.5" />
              <span>MULTI-ROUND SITE INVESTIGATION TIMELINE &amp; AUDIT TRAIL</span>
            </div>
            <h2
              id="site-timeline-title"
              className="text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5"
            >
              {site.name} ({site.code}) · {site.analyte} Longitudinal Compliance Log
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isFirebaseConfigured && auth?.currentUser && (
              <button
                type="button"
                onClick={handleCloudSync}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-[#1d4e89]/40 bg-white dark:bg-[#222] text-[#1d4e89] dark:text-[#93c5fd] hover:border-[#1d4e89]"
                title="Sync this site timeline to your cloud workspace"
              >
                <Cloud className="w-3.5 h-3.5" />
                {cloudStatus ?? 'Cloud Sync'}
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#1d4e89]"
            >
              <Download className="w-3.5 h-3.5" />
              CSV Trail
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#1d4e89]"
            >
              <Download className="w-3.5 h-3.5" />
              JSON
            </button>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#0f766e] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Restore JSON
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportTimelineJson(f);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded text-[#524d46] dark:text-[#a8a298] hover:bg-[#e5dfd4] dark:hover:bg-[#2a2a2a]"
              aria-label="Close site timeline"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#191919]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Logged Monitoring Rounds</div>
              <div className="text-xl font-mono font-bold tabular-nums text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
                {rounds.length}
              </div>
              <div className="text-[11px] font-mono text-[#0f766e] dark:text-[#34d399]">
                {summaryStats.certifiedCount} Certified
              </div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#191919]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Longitudinal Plume Trend</div>
              <div
                className={`text-xl font-mono font-bold tabular-nums mt-0.5 ${
                  summaryStats.deltaPct <= 0
                    ? 'text-[#0f766e] dark:text-[#34d399]'
                    : 'text-[#9f1d35] dark:text-[#f87171]'
                }`}
              >
                {summaryStats.deltaPct > 0 ? '+' : ''}
                {summaryStats.deltaPct.toFixed(1)}%
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">R01 → Latest mean</div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#191919]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Latest Round Mean</div>
              <div className="text-xl font-mono font-bold tabular-nums text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
                {summaryStats.latestConc.toFixed(3)}{' '}
                <span className="text-xs font-normal text-[#645f57]">{site.gwUnit}</span>
              </div>
              <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                Criterion: {criterion.toFixed(3)} {site.gwUnit}
              </div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#191919]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Mean &lt;LOR Prevalence</div>
              <div className="text-xl font-mono font-bold tabular-nums text-[#1d4e89] dark:text-[#93c5fd] mt-0.5">
                {summaryStats.avgCensor.toFixed(1)}%
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Across logged EDDs</div>
            </div>
          </div>

          {/* Longitudinal Trend SVG Chart */}
          {rounds.length > 0 && (
            <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  Longitudinal Mean Concentration vs. Left-Censoring (&lt;LOR %)
                </div>
                {hoveredIdx !== null && rounds[hoveredIdx] ? (
                  <div className="font-mono text-[11px] text-[#1d4e89] dark:text-[#93c5fd]">
                    {rounds[hoveredIdx].roundLabel} ({rounds[hoveredIdx].sampleDate}) · Mean:{' '}
                    <strong>
                      {rounds[hoveredIdx].meanConc.toFixed(3)} {rounds[hoveredIdx].unit}
                    </strong>{' '}
                    · &lt;LOR: <strong>{rounds[hoveredIdx].censoringPct.toFixed(1)}%</strong>
                  </div>
                ) : (
                  <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    Hover points to inspect round telemetry
                  </div>
                )}
              </div>

              <svg
                viewBox="0 0 760 210"
                className="w-full h-auto block select-none"
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <rect x={64} y={18} width={656} height={148} fill="none" stroke="#e2ddd3" strokeWidth={0.8} />
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const y = 166 - frac * 148;
                  const val = frac * maxY;
                  return (
                    <g key={frac}>
                      <line x1={64} x2={720} y1={y} y2={y} stroke="#ebe6dc" strokeWidth={0.7} />
                      <text
                        x={56}
                        y={y + 3.5}
                        textAnchor="end"
                        fontSize={9.5}
                        fontFamily="IBM Plex Mono, monospace"
                        fill="#645f57"
                      >
                        {val.toFixed(2)}
                      </text>
                    </g>
                  );
                })}

                {/* Criterion horizontal dashed line */}
                {(() => {
                  const cy = 166 - Math.min(1, criterion / maxY) * 148;
                  return (
                    <g>
                      <line
                        x1={64}
                        x2={720}
                        y1={cy}
                        y2={cy}
                        stroke={PUB_COLORS.claret}
                        strokeDasharray="5 4"
                        strokeWidth={1.4}
                      />
                      <text
                        x={716}
                        y={cy - 4}
                        textAnchor="end"
                        fontSize={9}
                        fontFamily="IBM Plex Mono, monospace"
                        fill={PUB_COLORS.claret}
                      >
                        C_crit = {criterion.toFixed(3)} {site.gwUnit}
                      </text>
                    </g>
                  );
                })()}

                {/* <LOR bars in soft Prussian tint */}
                {rounds.map((r, i) => {
                  const x =
                    rounds.length === 1
                      ? 392
                      : 96 + (i / (rounds.length - 1)) * 592;
                  const barH = Math.max(4, (r.censoringPct / 100) * 110);
                  return (
                    <rect
                      key={`bar-${r.id}`}
                      x={x - 14}
                      y={166 - barH}
                      width={28}
                      height={barH}
                      fill="rgba(29, 78, 137, 0.14)"
                      stroke="rgba(29, 78, 137, 0.35)"
                      strokeWidth={0.8}
                    />
                  );
                })}

                {/* Mean Concentration Polyline */}
                {rounds.length >= 2 && (
                  <polyline
                    fill="none"
                    stroke={PUB_COLORS.teal}
                    strokeWidth={2.4}
                    points={rounds
                      .map((r, i) => {
                        const x = 96 + (i / (rounds.length - 1)) * 592;
                        const y = 166 - Math.min(1, r.meanConc / maxY) * 148;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                )}

                {/* Hover Crosshair + Interactive Markers */}
                {rounds.map((r, i) => {
                  const x =
                    rounds.length === 1
                      ? 392
                      : 96 + (i / (rounds.length - 1)) * 592;
                  const y = 166 - Math.min(1, r.meanConc / maxY) * 148;
                  const isActive = hoveredIdx === i;
                  return (
                    <g
                      key={r.id}
                      onMouseEnter={() => setHoveredIdx(i)}
                      className="cursor-pointer"
                    >
                      {isActive && (
                        <line
                          x1={x}
                          x2={x}
                          y1={18}
                          y2={166}
                          stroke={PUB_COLORS.prussian}
                          strokeDasharray="3 3"
                          strokeWidth={1.1}
                        />
                      )}
                      <circle
                        cx={x}
                        cy={y}
                        r={isActive ? 6 : 4.5}
                        fill={r.meanConc > criterion ? PUB_COLORS.claret : PUB_COLORS.teal}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                      <text
                        x={x}
                        y={184}
                        textAnchor="middle"
                        fontSize={9}
                        fontFamily="IBM Plex Mono, monospace"
                        fill="#475569"
                      >
                        {r.roundLabel.split(' ')[0]}
                      </text>
                      <text
                        x={x}
                        y={197}
                        textAnchor="middle"
                        fontSize={8.5}
                        fontFamily="IBM Plex Mono, monospace"
                        fill="#8c867e"
                      >
                        {r.sampleDate.slice(0, 7)}
                      </text>
                      <rect x={x - 32} y={18} width={64} height={150} fill="transparent" />
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* Add New Round Bar */}
          <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#f4f1ea] dark:bg-[#191919] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                <CalendarClock className="w-4 h-4 text-[#7a1632] dark:text-[#f87171]" />
                <span>Append New Monitoring Round</span>
              </div>
              <button
                type="button"
                onClick={() => setRounds(resetSiteTimeline(site))}
                className="inline-flex items-center gap-1 text-[11px] text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Seed Rounds
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder={`Round label (e.g. R0${rounds.length + 1} · Q2 Verification)`}
                className="md:col-span-4 px-2.5 py-1.5 text-xs rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec]"
              />
              <input
                type="text"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="Optional auditor field observation or QA note..."
                className="md:col-span-4 px-2.5 py-1.5 text-xs rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec]"
              />
              <div className="md:col-span-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleLogCurrentWorkbench}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-[#0f172a] dark:bg-[#f3f1ec] text-white dark:text-[#111] hover:opacity-90"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  Log Current Run
                </button>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border border-[#1d4e89] bg-white dark:bg-[#141414] text-[#1d4e89] dark:text-[#93c5fd] cursor-pointer hover:bg-[#eff6ff] dark:hover:bg-[#142234]">
                  <Upload className="w-3.5 h-3.5" />
                  Upload EDD CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadEddCsv(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
            {uploadError && (
              <div className="text-xs text-[#9f1d35] dark:text-[#f87171] font-medium">{uploadError}</div>
            )}
          </div>

          {/* Audit Trail Table */}
          <div className="overflow-x-auto border border-[#cfc8bc] dark:border-[#2c2c2c] rounded bg-white dark:bg-[#18181b]">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-[#f4f1ea] dark:bg-[#1f1f1f] border-b border-[#cfc8bc] dark:border-[#2c2c2c] text-[11px] text-[#524d46] dark:text-[#a8a298]">
                  <th className="py-2.5 px-3 font-semibold">Round &amp; Date</th>
                  <th className="py-2.5 px-3 font-semibold">Source File / Receipt</th>
                  <th className="py-2.5 px-3 font-semibold text-right">n / &lt;LOR</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Mean ({site.gwUnit})</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold">Auditor Note</th>
                  <th className="py-2.5 px-2 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5dfd4] dark:divide-[#262626]">
                {rounds.map((r) => {
                  const statusMeta = STATUS_META[r.status];
                  const nextStatus =
                    STATUS_CYCLE[(STATUS_CYCLE.indexOf(r.status) + 1) % STATUS_CYCLE.length];
                  return (
                    <tr key={r.id} className="hover:bg-[#faf8f4] dark:hover:bg-[#1e1e1e]">
                      <td className="py-2.5 px-3 align-top whitespace-nowrap">
                        <div className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">{r.roundLabel}</div>
                        <div className="font-mono text-[10px] text-[#645f57] dark:text-[#9c968d]">{r.sampleDate}</div>
                      </td>
                      <td className="py-2.5 px-3 align-top">
                        <div className="font-mono text-[11px] text-[#27272a] dark:text-[#d4d0c8] max-w-[180px] truncate">
                          {r.filename}
                        </div>
                        {r.receipt && (
                          <div className="font-mono text-[10px] text-[#645f57] dark:text-[#8c867e]">
                            {r.receipt}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 align-top text-right font-mono tabular-nums whitespace-nowrap">
                        <div>n={r.sampleCount}</div>
                        <div className="text-[10px] text-[#1d4e89] dark:text-[#93c5fd]">
                          {r.censoringPct.toFixed(1)}% &lt;LOR
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-top text-right font-mono tabular-nums whitespace-nowrap">
                        <div
                          className={
                            r.meanConc > criterion
                              ? 'font-semibold text-[#9f1d35] dark:text-[#f87171]'
                              : 'font-semibold text-[#0f766e] dark:text-[#34d399]'
                          }
                        >
                          {r.meanConc.toFixed(3)}
                        </div>
                        <div className="text-[10px] text-[#645f57] dark:text-[#8c867e]">
                          max {r.maxConc.toFixed(2)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-top whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setRounds(updateSiteRound(site.id, r.id, { status: nextStatus }))
                          }
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border transition-colors ${statusMeta.className}`}
                          title={`Click to advance status to ${STATUS_META[nextStatus].label}`}
                        >
                          {r.status === 'certified' && <CheckCircle2 className="w-3 h-3" />}
                          {statusMeta.label}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 align-top min-w-[200px]">
                        <input
                          type="text"
                          value={r.auditorNote}
                          onChange={(e) =>
                            setRounds(
                              updateSiteRound(site.id, r.id, { auditorNote: e.target.value })
                            )
                          }
                          className="w-full px-2 py-1 text-[11px] rounded border border-transparent hover:border-[#cfc8bc] focus:border-[#1d4e89] dark:hover:border-[#333] bg-transparent text-[#3f3f46] dark:text-[#d4d0c8] focus:bg-white dark:focus:bg-[#141414] focus:outline-none"
                        />
                      </td>
                      <td className="py-2.5 px-2 align-top text-right">
                        <button
                          type="button"
                          onClick={() => setRounds(deleteSiteRound(site.id, r.id))}
                          className="p-1 text-[#716b63] hover:text-[#b91c1c]"
                          aria-label={`Delete ${r.roundLabel}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

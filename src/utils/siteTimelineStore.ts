import { BenchmarkSite } from '../data/benchmarks';

export type RoundAuditStatus = 'draft' | 'reviewed' | 'certified';

export interface SiteRoundEntry {
  id: string;
  siteId: string;
  roundLabel: string;
  sampleDate: string;
  filename: string;
  sampleCount: number;
  censoringPct: number;
  meanConc: number;
  maxConc: number;
  unit: string;
  status: RoundAuditStatus;
  auditorNote: string;
  receipt?: string;
}

const STORAGE_KEY = 'telluris_site_timeline_v1';

function readAllTimelines(): Record<string, SiteRoundEntry[]> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SiteRoundEntry[]>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllTimelines(store: Record<string, SiteRoundEntry[]>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function buildSeedRoundsForSite(site: BenchmarkSite): SiteRoundEntry[] {
  const crit = site.baseGwCriterion;
  const baseCensor = Math.min(62, Math.max(24, Math.round(32 + (site.baseLor / Math.max(1e-6, crit)) * 45)));
  const unit = site.gwUnit;
  return [
    {
      id: `${site.id}-r01`,
      siteId: site.id,
      roundLabel: 'R01 · Baseline ESA',
      sampleDate: '2023-03-14',
      filename: `${site.code}_R01_Baseline_EDD.csv`,
      sampleCount: 36,
      censoringPct: Math.max(8, baseCensor - 14),
      meanConc: Number((crit * 2.45).toFixed(3)),
      maxConc: Number((crit * 6.8).toFixed(3)),
      unit,
      status: 'certified',
      auditorNote: 'Initial Phase II delineation across 12 monitoring bores prior to statutory notice.',
      receipt: `TL-${site.code}-R01A`,
    },
    {
      id: `${site.id}-r02`,
      siteId: site.id,
      roundLabel: 'R02 · Post-Notice Verification',
      sampleDate: '2023-10-09',
      filename: `${site.code}_R02_PostNotice_EDD.csv`,
      sampleCount: 42,
      censoringPct: Math.max(12, baseCensor - 5),
      meanConc: Number((crit * 1.92).toFixed(3)),
      maxConc: Number((crit * 5.2).toFixed(3)),
      unit,
      status: 'certified',
      auditorNote: 'Tobit-CF adjustment applied for increasing <LOR prevalence along boundary wells.',
      receipt: `TL-${site.code}-R02B`,
    },
    {
      id: `${site.id}-r03`,
      siteId: site.id,
      roundLabel: 'R03 · Mid-Remedy Monitoring',
      sampleDate: '2024-05-22',
      filename: `${site.code}_R03_MidRemedy_EDD.csv`,
      sampleCount: 48,
      censoringPct: Math.min(82, baseCensor + 4),
      meanConc: Number((crit * 1.38).toFixed(3)),
      maxConc: Number((crit * 3.7).toFixed(3)),
      unit,
      status: 'reviewed',
      auditorNote: 'Source-zone hotspot excavation & barrier interception show measurable down-gradient attenuation.',
      receipt: `TL-${site.code}-R03C`,
    },
    {
      id: `${site.id}-r04`,
      siteId: site.id,
      roundLabel: 'R04 · Current Compliance Round',
      sampleDate: '2025-01-18',
      filename: `${site.code}_R04_Compliance_EDD.csv`,
      sampleCount: 54,
      censoringPct: Math.min(88, baseCensor + 10),
      meanConc: Number((crit * 1.04).toFixed(3)),
      maxConc: Number((crit * 2.55).toFixed(3)),
      unit,
      status: 'draft',
      auditorNote: 'Pending final Accredited Auditor review and statutory sign-off checklist.',
      receipt: `TL-${site.code}-R04D`,
    },
  ];
}

export function loadSiteTimeline(site: BenchmarkSite): SiteRoundEntry[] {
  const store = readAllTimelines();
  if (!store[site.id] || store[site.id].length === 0) {
    const seeded = buildSeedRoundsForSite(site);
    store[site.id] = seeded;
    writeAllTimelines(store);
    return seeded;
  }
  return store[site.id];
}

export function appendSiteRound(site: BenchmarkSite, entry: Omit<SiteRoundEntry, 'id' | 'siteId'>): SiteRoundEntry[] {
  const store = readAllTimelines();
  const current = store[site.id] && store[site.id].length > 0 ? store[site.id] : buildSeedRoundsForSite(site);
  const next: SiteRoundEntry = {
    ...entry,
    id: `${site.id}-${Date.now().toString(36)}`,
    siteId: site.id,
  };
  const updated = [...current, next];
  store[site.id] = updated;
  writeAllTimelines(store);
  return updated;
}

export function updateSiteRound(
  siteId: string,
  roundId: string,
  patch: Partial<Pick<SiteRoundEntry, 'status' | 'auditorNote' | 'roundLabel'>>
): SiteRoundEntry[] {
  const store = readAllTimelines();
  const current = store[siteId] ?? [];
  const updated = current.map((r) => (r.id === roundId ? { ...r, ...patch } : r));
  store[siteId] = updated;
  writeAllTimelines(store);
  return updated;
}

export function deleteSiteRound(siteId: string, roundId: string): SiteRoundEntry[] {
  const store = readAllTimelines();
  const updated = (store[siteId] ?? []).filter((r) => r.id !== roundId);
  store[siteId] = updated;
  writeAllTimelines(store);
  return updated;
}

export function resetSiteTimeline(site: BenchmarkSite): SiteRoundEntry[] {
  const store = readAllTimelines();
  const seeded = buildSeedRoundsForSite(site);
  store[site.id] = seeded;
  writeAllTimelines(store);
  return seeded;
}

export function replaceSiteTimeline(siteId: string, entries: SiteRoundEntry[]): SiteRoundEntry[] {
  const store = readAllTimelines();
  const sanitized = entries.slice(0, 60).map((r, idx) => ({
    id: r.id || `${siteId}-imp-${idx}`,
    siteId,
    roundLabel: String(r.roundLabel || `Round ${idx + 1}`).slice(0, 120),
    sampleDate: String(r.sampleDate || new Date().toISOString().slice(0, 10)).slice(0, 20),
    filename: String(r.filename || 'imported_round.csv').slice(0, 120),
    sampleCount: Number.isFinite(Number(r.sampleCount)) ? Math.max(1, Math.round(Number(r.sampleCount))) : 12,
    censoringPct: Number.isFinite(Number(r.censoringPct)) ? Math.max(0, Math.min(100, Number(r.censoringPct))) : 0,
    meanConc: Number.isFinite(Number(r.meanConc)) ? Math.max(0, Number(r.meanConc)) : 0,
    maxConc: Number.isFinite(Number(r.maxConc)) ? Math.max(0, Number(r.maxConc)) : 0,
    unit: String(r.unit || 'ug/L').slice(0, 24),
    status: (['draft', 'reviewed', 'certified'].includes(r.status) ? r.status : 'draft') as RoundAuditStatus,
    auditorNote: String(r.auditorNote ?? '').slice(0, 400),
    receipt: r.receipt ? String(r.receipt).slice(0, 64) : undefined,
  }));
  store[siteId] = sanitized;
  writeAllTimelines(store);
  return sanitized;
}

export function exportTimelineCsv(site: BenchmarkSite, rounds: SiteRoundEntry[]): string {
  const esc = (v: string | number | undefined) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = [
    'SiteCode',
    'RoundLabel',
    'SampleDate',
    'Filename',
    'SampleCount',
    'CensoringPct',
    'MeanConc',
    'MaxConc',
    'Unit',
    'AuditStatus',
    'Receipt',
    'AuditorNote',
  ];
  const rows = rounds.map((r) =>
    [
      site.code,
      r.roundLabel,
      r.sampleDate,
      r.filename,
      r.sampleCount,
      r.censoringPct.toFixed(1),
      r.meanConc,
      r.maxConc,
      r.unit,
      r.status,
      r.receipt ?? '',
      r.auditorNote,
    ]
      .map(esc)
      .join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

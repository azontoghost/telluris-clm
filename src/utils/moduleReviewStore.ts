import { ActiveModuleId } from './reproducibility';

export type ModuleApprovalStatus = 'draft' | 'reviewed' | 'approved';

export interface ModuleReviewComment {
  id: string;
  siteId: string;
  moduleId: ActiveModuleId;
  author: string;
  role: string;
  statusAtTime: ModuleApprovalStatus;
  comment: string;
  timestampIso: string;
  receipt: string;
}

export interface SiteReviewRecord {
  statuses: Partial<Record<ActiveModuleId, ModuleApprovalStatus>>;
  comments: ModuleReviewComment[];
}

const STORAGE_KEY = 'telluris_module_review_log_v1';

export const REVIEWABLE_MODULES: { id: ActiveModuleId; label: string }[] = [
  { id: 'remediation', label: 'Engineering Suite · Subsurface & Remediation' },
  { id: 'geochem_gsr', label: 'Geochemistry, Plume & Sustainability' },
  { id: 'subsurface_3d', label: 'Subsurface 3D · Flow, Geotech & Mass-Flux' },
  { id: 'econometrics', label: 'Model A · Notice Econometrics' },
  { id: 'spde', label: 'Model B · Spatial SPDE & GIS' },
  { id: 'cvar', label: 'Model C · Reuse DRO-CVaR & NPV' },
  { id: 'csm', label: 'Model D · Causal CSM' },
  { id: 'twin', label: 'Model E · 50-Yr Digital Twin' },
  { id: 'frontier', label: 'Frontier Lab · Conformal & 3D' },
  { id: 'nexus', label: 'Nexus v2 · Decision Studio' },
];

function readAll(): Record<string, SiteReviewRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SiteReviewRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAll(data: Record<string, SiteReviewRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSiteReviewRecord(siteId: string): SiteReviewRecord {
  const all = readAll();
  return all[siteId] ?? { statuses: {}, comments: [] };
}

export function setModuleApprovalStatus(
  siteId: string,
  moduleId: ActiveModuleId,
  status: ModuleApprovalStatus
): SiteReviewRecord {
  const all = readAll();
  const curr = all[siteId] ?? { statuses: {}, comments: [] };
  const next: SiteReviewRecord = {
    ...curr,
    statuses: {
      ...curr.statuses,
      [moduleId]: status,
    },
  };
  all[siteId] = next;
  writeAll(all);
  return next;
}

export function appendModuleReviewComment(
  siteId: string,
  entry: Omit<ModuleReviewComment, 'id' | 'siteId' | 'timestampIso'>
): SiteReviewRecord {
  const all = readAll();
  const curr = all[siteId] ?? { statuses: {}, comments: [] };
  const nextComment: ModuleReviewComment = {
    ...entry,
    id: `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    siteId,
    timestampIso: new Date().toISOString(),
  };
  const next: SiteReviewRecord = {
    ...curr,
    comments: [nextComment, ...curr.comments].slice(0, 80),
  };
  all[siteId] = next;
  writeAll(all);
  return next;
}

export function deleteModuleReviewComment(siteId: string, commentId: string): SiteReviewRecord {
  const all = readAll();
  const curr = all[siteId] ?? { statuses: {}, comments: [] };
  const next: SiteReviewRecord = {
    ...curr,
    comments: curr.comments.filter((c) => c.id !== commentId),
  };
  all[siteId] = next;
  writeAll(all);
  return next;
}

export function getSiteApprovalSummary(siteId: string): {
  approvedCount: number;
  reviewedCount: number;
  totalModules: number;
  commentCount: number;
} {
  const rec = loadSiteReviewRecord(siteId);
  let approvedCount = 0;
  let reviewedCount = 0;
  for (const mod of REVIEWABLE_MODULES) {
    const st = rec.statuses[mod.id] ?? 'draft';
    if (st === 'approved') approvedCount++;
    if (st === 'reviewed') reviewedCount++;
  }
  return {
    approvedCount,
    reviewedCount,
    totalModules: REVIEWABLE_MODULES.length,
    commentCount: rec.comments.length,
  };
}

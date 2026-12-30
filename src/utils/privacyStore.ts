/**
 * Telluris CLM — Privacy Preferences, Data Inventory & Retention Engine
 *
 * Manages local-only privacy controls, PII redaction, retention policies,
 * and byte-level inspection / selective erasure of all browser storage records.
 */

export type RetentionWindowDays = 0 | 7 | 30 | 90 | 365;
export type AutoLockMinutes = 0 | 5 | 15 | 30;

export interface PrivacySettings {
  /** Block all optional Firebase cloud reads/writes and stay 100% on-device */
  strictlyLocalOnly: boolean;
  /** Mask reviewer name, firm accreditation ID, and project identifiers on export */
  redactPiiInExports: boolean;
  /** Require ML-KEM-1024 + AES-256-GCM + ML-DSA-87 sealing on backup exports */
  requireQuantumSealedExports: boolean;
  /** Automatically clear clipboard 45s after copying cryptographic receipts or keys */
  autoClearClipboard: boolean;
  /** Idle inactivity timeout (minutes) before wiping in-memory vault keys (0 = disabled) */
  autoLockMinutes: AutoLockMinutes;
  /** Automatic local retention horizon for timestamped logs/snapshots (0 = keep indefinitely) */
  retentionDays: RetentionWindowDays;
  /** ISO timestamp of last explicit privacy review */
  lastReviewedIso: string | null;
}

export const PRIVACY_SETTINGS_KEY = 'telluris_privacy_settings_v1';
export const PQ_VAULT_ENVELOPE_PREFIX = '__TELLURIS_PQV1__:';

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  strictlyLocalOnly: false,
  redactPiiInExports: false,
  requireQuantumSealedExports: true,
  autoClearClipboard: true,
  autoLockMinutes: 15,
  retentionDays: 0,
  lastReviewedIso: null,
};

const SENSITIVE_STORAGE_PREFIXES = [
  'telluris_custom_sites',
  'telluris_custom_jurisdictions',
  'telluris_firm_branding',
  'telluris_firm_templates',
  'telluris_snapshots',
  'telluris_field_logs',
  'telluris_scenario_bookmarks',
  'telluris_site_timelines',
  'telluris_audit_comments_',
  'telluris_scenario_slot_',
  'telluris_module_reviews',
  'telluris_pinned_callouts',
];

export type StorageCategoryId =
  | 'sites_jurisdictions'
  | 'snapshots_scenarios'
  | 'field_audit'
  | 'timelines_reviews'
  | 'branding_templates'
  | 'ui_preferences';

export interface StorageCategorySummary {
  id: StorageCategoryId;
  label: string;
  description: string;
  containsSensitiveData: boolean;
  keys: string[];
  totalBytes: number;
  recordCount: number;
  encryptedKeyCount: number;
}

export interface StorageInventoryReport {
  categories: StorageCategorySummary[];
  totalTellurisKeys: number;
  totalBytes: number;
  encryptedKeys: number;
  plaintextSensitiveKeys: number;
  estimatedQuotaPct: number;
}

export function loadPrivacySettings(): PrivacySettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_PRIVACY_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(PRIVACY_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_PRIVACY_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PrivacySettings>;
    const validLock: AutoLockMinutes[] = [0, 5, 15, 30];
    const validRet: RetentionWindowDays[] = [0, 7, 30, 90, 365];
    return {
      strictlyLocalOnly: Boolean(parsed.strictlyLocalOnly),
      redactPiiInExports: Boolean(parsed.redactPiiInExports),
      requireQuantumSealedExports:
        parsed.requireQuantumSealedExports !== undefined
          ? Boolean(parsed.requireQuantumSealedExports)
          : true,
      autoClearClipboard:
        parsed.autoClearClipboard !== undefined ? Boolean(parsed.autoClearClipboard) : true,
      autoLockMinutes: validLock.includes(parsed.autoLockMinutes as AutoLockMinutes)
        ? (parsed.autoLockMinutes as AutoLockMinutes)
        : 15,
      retentionDays: validRet.includes(parsed.retentionDays as RetentionWindowDays)
        ? (parsed.retentionDays as RetentionWindowDays)
        : 0,
      lastReviewedIso:
        typeof parsed.lastReviewedIso === 'string' ? parsed.lastReviewedIso : null,
    };
  } catch {
    return { ...DEFAULT_PRIVACY_SETTINGS };
  }
}

export function savePrivacySettings(next: PrivacySettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PRIVACY_SETTINGS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('telluris:privacy-changed', { detail: next }));
  } catch {
    // Ignore storage quota errors
  }
}

export function isSensitiveTellurisKey(key: string): boolean {
  if (
    key === PRIVACY_SETTINGS_KEY ||
    key.startsWith('telluris_pq_vault_meta') ||
    key === 'telluris_theme' ||
    key === 'telluris_persona' ||
    key === 'telluris_focused_mode' ||
    key === 'telluris_field_mode'
  ) {
    return false;
  }
  return SENSITIVE_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function classifyTellurisKey(key: string): StorageCategoryId {
  if (key.startsWith('telluris_custom_sites') || key.startsWith('telluris_custom_jurisdictions')) {
    return 'sites_jurisdictions';
  }
  if (
    key.startsWith('telluris_snapshots') ||
    key.startsWith('telluris_scenario_') ||
    key.startsWith('telluris_pinned_callouts')
  ) {
    return 'snapshots_scenarios';
  }
  if (
    key.startsWith('telluris_field_logs') ||
    key.startsWith('telluris_audit_comments_') ||
    key.startsWith('telluris_playbook_')
  ) {
    return 'field_audit';
  }
  if (key.startsWith('telluris_site_timelines') || key.startsWith('telluris_module_reviews')) {
    return 'timelines_reviews';
  }
  if (key.startsWith('telluris_firm_')) {
    return 'branding_templates';
  }
  return 'ui_preferences';
}

function estimateRecordCount(raw: string): number {
  if (raw.startsWith(PQ_VAULT_ENVELOPE_PREFIX)) return 1;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.length;
    if (parsed && typeof parsed === 'object') return Math.max(1, Object.keys(parsed).length);
    return 1;
  } catch {
    return 1;
  }
}

export function inspectLocalStorageInventory(): StorageInventoryReport {
  const defs: Record<
    StorageCategoryId,
    { label: string; description: string; containsSensitiveData: boolean }
  > = {
    sites_jurisdictions: {
      label: 'Custom Sites & Regulatory Profiles',
      description: 'Imported contaminated land datasets, soil/groundwater concentrations, and custom regulatory thresholds.',
      containsSensitiveData: true,
    },
    snapshots_scenarios: {
      label: 'Snapshots, Scenarios & Bookmarks',
      description: 'Saved A/B comparison slots, offline workspace snapshots, scenario bookmarks, and pinned callouts.',
      containsSensitiveData: true,
    },
    field_audit: {
      label: 'Field Logs & Agency Audit Comments',
      description: 'Field inspection scratchpads, regulator comment-response logs, and playbook checklists.',
      containsSensitiveData: true,
    },
    timelines_reviews: {
      label: 'Monitoring Timelines & PE Sign-Offs',
      description: 'Multi-round compliance sampling timelines and technical reviewer verification statuses.',
      containsSensitiveData: true,
    },
    branding_templates: {
      label: 'Firm Branding & Advisory Templates',
      description: 'Reviewer name, accreditation ID, firm letterhead settings, confidentiality watermarks, and batch templates.',
      containsSensitiveData: true,
    },
    ui_preferences: {
      label: 'Interface Preferences & Layout',
      description: 'Theme selection, persona mode, pinned favorite tools, recent tool history, and dashboard layout.',
      containsSensitiveData: false,
    },
  };

  const buckets: Record<StorageCategoryId, StorageCategorySummary> = {
    sites_jurisdictions: { id: 'sites_jurisdictions', ...defs.sites_jurisdictions, keys: [], totalBytes: 0, recordCount: 0, encryptedKeyCount: 0 },
    snapshots_scenarios: { id: 'snapshots_scenarios', ...defs.snapshots_scenarios, keys: [], totalBytes: 0, recordCount: 0, encryptedKeyCount: 0 },
    field_audit: { id: 'field_audit', ...defs.field_audit, keys: [], totalBytes: 0, recordCount: 0, encryptedKeyCount: 0 },
    timelines_reviews: { id: 'timelines_reviews', ...defs.timelines_reviews, keys: [], totalBytes: 0, recordCount: 0, encryptedKeyCount: 0 },
    branding_templates: { id: 'branding_templates', ...defs.branding_templates, keys: [], totalBytes: 0, recordCount: 0, encryptedKeyCount: 0 },
    ui_preferences: { id: 'ui_preferences', ...defs.ui_preferences, keys: [], totalBytes: 0, recordCount: 0, encryptedKeyCount: 0 },
  };

  let totalTellurisKeys = 0;
  let totalBytes = 0;
  let encryptedKeys = 0;
  let plaintextSensitiveKeys = 0;

  if (typeof window !== 'undefined' && window.localStorage) {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith('telluris')) continue;
      if (key.startsWith('telluris_pq_vault_meta') || key === PRIVACY_SETTINGS_KEY) continue;
      const val = window.localStorage.getItem(key) ?? '';
      const bytes = (key.length + val.length) * 2;
      const cat = classifyTellurisKey(key);
      const isEnc = val.startsWith(PQ_VAULT_ENVELOPE_PREFIX);
      buckets[cat].keys.push(key);
      buckets[cat].totalBytes += bytes;
      buckets[cat].recordCount += estimateRecordCount(val);
      if (isEnc) {
        buckets[cat].encryptedKeyCount += 1;
        encryptedKeys += 1;
      } else if (isSensitiveTellurisKey(key)) {
        plaintextSensitiveKeys += 1;
      }
      totalTellurisKeys += 1;
      totalBytes += bytes;
    }
  }

  const categories = Object.values(buckets);
  const estimatedQuotaPct = Math.min(100, (totalBytes / (5 * 1024 * 1024)) * 100);

  return {
    categories,
    totalTellurisKeys,
    totalBytes,
    encryptedKeys,
    plaintextSensitiveKeys,
    estimatedQuotaPct,
  };
}

export function getAllTellurisLocalEntries(): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof window === 'undefined' || !window.localStorage) return out;
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key || !key.startsWith('telluris')) continue;
    if (key.startsWith('telluris_pq_vault_meta')) continue;
    const val = window.localStorage.getItem(key);
    if (val !== null) out[key] = val;
  }
  return out;
}

export function redactPiiFromExportEntries(
  entries: Record<string, string>
): Record<string, string> {
  const redacted: Record<string, string> = {};
  for (const [key, raw] of Object.entries(entries)) {
    if (raw.startsWith(PQ_VAULT_ENVELOPE_PREFIX)) {
      redacted[key] = raw;
      continue;
    }
    try {
      const parsed = JSON.parse(raw);
      const scrubbed = scrubPiiRecursive(parsed);
      redacted[key] = JSON.stringify(scrubbed);
    } catch {
      redacted[key] = raw;
    }
  }
  return redacted;
}

const PII_FIELD_NAMES = new Set([
  'reviewerName',
  'accreditationId',
  'firmName',
  'email',
  'author',
  'ownerName',
  'projectRef',
  'customWatermarkText',
  'reviewer',
]);

function scrubPiiRecursive(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(scrubPiiRecursive);
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (PII_FIELD_NAMES.has(k) && typeof v === 'string' && v.trim().length > 0) {
        out[k] = '[REDACTED-PII]';
      } else {
        out[k] = scrubPiiRecursive(v);
      }
    }
    return out;
  }
  return node;
}

export function purgeStorageCategory(categoryId: StorageCategoryId): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  const inv = inspectLocalStorageInventory();
  const cat = inv.categories.find((c) => c.id === categoryId);
  if (!cat) return 0;
  let removed = 0;
  for (const key of cat.keys) {
    window.localStorage.removeItem(key);
    removed += 1;
  }
  return removed;
}

export function purgeAllLocalTellurisData(includeVaultMetadata = true): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  const keysToRemove: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (!k || !k.startsWith('telluris')) continue;
    if (!includeVaultMetadata && (k.startsWith('telluris_pq_vault_meta') || k === PRIVACY_SETTINGS_KEY)) {
      continue;
    }
    keysToRemove.push(k);
  }
  for (const k of keysToRemove) {
    window.localStorage.removeItem(k);
  }
  return keysToRemove.length;
}

export function enforceRetentionPolicy(retentionDays: RetentionWindowDays): {
  prunedRecords: number;
  checkedKeys: number;
} {
  if (retentionDays <= 0 || typeof window === 'undefined' || !window.localStorage) {
    return { prunedRecords: 0, checkedKeys: 0 };
  }
  const cutoffMs = Date.now() - retentionDays * 86_400_000;
  let prunedRecords = 0;
  let checkedKeys = 0;

  const arrayKeys = [
    'telluris_snapshots_v1',
    'telluris_snapshots',
    'telluris_field_logs',
    'telluris_scenario_bookmarks',
  ];

  for (const key of arrayKeys) {
    const raw = window.localStorage.getItem(key);
    if (!raw || raw.startsWith(PQ_VAULT_ENVELOPE_PREFIX)) continue;
    checkedKeys += 1;
    try {
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) continue;
      const kept = arr.filter((item) => {
        if (!item || typeof item !== 'object') return true;
        const rec = item as Record<string, unknown>;
        const tsCandidate =
          typeof rec.createdAtMs === 'number'
            ? rec.createdAtMs
            : typeof rec.timestamp === 'number'
            ? rec.timestamp
            : typeof rec.createdAt === 'string'
            ? Date.parse(rec.createdAt)
            : typeof rec.savedAt === 'string'
            ? Date.parse(rec.savedAt)
            : NaN;
        if (!Number.isFinite(tsCandidate)) return true;
        return tsCandidate >= cutoffMs;
      });
      const diff = arr.length - kept.length;
      if (diff > 0) {
        window.localStorage.setItem(key, JSON.stringify(kept));
        prunedRecords += diff;
      }
    } catch {
      // Skip malformed entries
    }
  }

  return { prunedRecords, checkedKeys };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

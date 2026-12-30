import type { BenchmarkSiteId, JurisdictionId } from '../data/benchmarks';
import type { ActiveModuleId } from './reproducibility';

// ---------------------------------------------------------------------------
// 1. Named Scenario Bookmarks
// ---------------------------------------------------------------------------
export interface ScenarioBookmark {
  id: string;
  name: string;
  notes: string;
  createdAtIso: string;
  siteId: BenchmarkSiteId;
  jurisdictionId: JurisdictionId;
  activeModule: ActiveModuleId;
  coupledCascade: boolean;
  controls: {
    censoringFraction: number;
    selectionBiasRho: number;
    riskAversionGamma: number;
    lorMultiplier: number;
    wassersteinRadius: number;
    rainfallDeltaPct: number;
    remediationCutoffYr: number;
    controlDecayHazard: number;
    perchedWaterRise: boolean;
    capIntegrityDecay: boolean;
  };
}

const BOOKMARKS_KEY = 'telluris_scenario_bookmarks_v1';

export function loadScenarioBookmarks(): ScenarioBookmark[] {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScenarioBookmark[]) : [];
  } catch {
    return [];
  }
}

function persistBookmarks(items: ScenarioBookmark[]): void {
  try {
    window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function saveScenarioBookmark(
  entry: Omit<ScenarioBookmark, 'id' | 'createdAtIso'>
): ScenarioBookmark[] {
  const existing = loadScenarioBookmarks();
  const next: ScenarioBookmark = {
    ...entry,
    id: `bm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    createdAtIso: new Date().toISOString(),
  };
  const updated = [next, ...existing].slice(0, 30);
  persistBookmarks(updated);
  return updated;
}

export function renameScenarioBookmark(id: string, name: string, notes?: string): ScenarioBookmark[] {
  const updated = loadScenarioBookmarks().map((b) =>
    b.id === id ? { ...b, name: name.trim() || b.name, notes: notes ?? b.notes } : b
  );
  persistBookmarks(updated);
  return updated;
}

export function deleteScenarioBookmark(id: string): ScenarioBookmark[] {
  const updated = loadScenarioBookmarks().filter((b) => b.id !== id);
  persistBookmarks(updated);
  return updated;
}

// ---------------------------------------------------------------------------
// 2. Field Borehole Logging Pad (Live Well Observations)
// ---------------------------------------------------------------------------
export interface FieldBoreLogEntry {
  id: string;
  siteId: BenchmarkSiteId;
  wellId: string;
  wellLabel: string;
  sampledAtIso: string;
  samplerInitials: string;
  depthToWaterM: number;
  ph: number;
  ecUsCm: number;
  doMgL: number;
  orpMv: number;
  concentration: number;
  unit: string;
  notes: string;
}

const FIELD_LOGS_KEY = 'telluris_field_borehole_logs_v1';

export function loadFieldBoreLogs(siteId?: BenchmarkSiteId): FieldBoreLogEntry[] {
  try {
    const raw = window.localStorage.getItem(FIELD_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const list = parsed as FieldBoreLogEntry[];
    return siteId ? list.filter((e) => e.siteId === siteId) : list;
  } catch {
    return [];
  }
}

export function appendFieldBoreLog(
  entry: Omit<FieldBoreLogEntry, 'id'>
): FieldBoreLogEntry[] {
  const all = loadFieldBoreLogs();
  const next: FieldBoreLogEntry = {
    ...entry,
    id: `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
  };
  const updated = [next, ...all].slice(0, 200);
  try {
    window.localStorage.setItem(FIELD_LOGS_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota error
  }
  return updated.filter((e) => e.siteId === entry.siteId);
}

export function deleteFieldBoreLog(id: string, siteId: BenchmarkSiteId): FieldBoreLogEntry[] {
  const updated = loadFieldBoreLogs().filter((e) => e.id !== id);
  try {
    window.localStorage.setItem(FIELD_LOGS_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota error
  }
  return updated.filter((e) => e.siteId === siteId);
}

/**
 * Returns the most recent logged concentration override per wellId for a given site,
 * feeding live field observations directly into MNA Mann-Kendall & Redox solvers.
 */
export function getLatestFieldConcOverrides(siteId: BenchmarkSiteId): Record<string, number> {
  const siteLogs = loadFieldBoreLogs(siteId);
  const overrides: Record<string, number> = {};
  for (const log of siteLogs) {
    if (overrides[log.wellId] === undefined && Number.isFinite(log.concentration)) {
      overrides[log.wellId] = log.concentration;
    }
  }
  return overrides;
}

export function buildFieldLogsCsv(logs: FieldBoreLogEntry[]): string {
  const header = [
    'log_id',
    'site_id',
    'well_id',
    'well_label',
    'sampled_at_iso',
    'sampler',
    'dtw_m',
    'ph',
    'ec_us_cm',
    'do_mg_l',
    'orp_mv',
    'concentration',
    'unit',
    'notes',
  ].join(',');
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = logs.map((l) =>
    [
      l.id,
      l.siteId,
      l.wellId,
      l.wellLabel,
      l.sampledAtIso,
      l.samplerInitials,
      l.depthToWaterM.toFixed(2),
      l.ph.toFixed(2),
      Math.round(l.ecUsCm),
      l.doMgL.toFixed(2),
      Math.round(l.orpMv),
      l.concentration.toFixed(4),
      l.unit,
      l.notes,
    ]
      .map(esc)
      .join(',')
  );
  return [header, ...rows].join('\n');
}

// ---------------------------------------------------------------------------
// 3. Site Closure Playbooks (Guided End-to-End Practitioner Workflows)
// ---------------------------------------------------------------------------
export type PlaybookActionTarget =
  | { kind: 'module'; moduleId: ActiveModuleId }
  | { kind: 'studio'; studio: 'wizard' | 'field_ops' | 'field_pad' | 'finance' | 'publish' | 'export_hub' | 'review' };

export interface ClosurePlaybookStep {
  id: string;
  title: string;
  deliverable: string;
  standardRef: string;
  actionLabel: string;
  target: PlaybookActionTarget;
}

export interface ClosurePlaybook {
  id: 'site_closure' | 'mna_monitoring' | 'regulatory_audit';
  title: string;
  audience: string;
  horizon: string;
  summary: string;
  steps: ClosurePlaybookStep[];
}

export const CLOSURE_PLAYBOOKS: ClosurePlaybook[] = [
  {
    id: 'site_closure',
    title: 'Statutory Site Closure & Soil Reuse Sign-Off',
    audience: 'Principal Hydrogeologist / Accredited Auditor',
    horizon: 'Phase II -> Remediation -> Statutory Sign-Off',
    summary:
      'Complete 6-stage chain from censored plume delineation and DRO-CVaR beneficial reuse routing through 50-year stewardship verification and sealed Audit PDF issuance.',
    steps: [
      {
        id: 'sc_1',
        title: 'Calibrate censored monitoring plume & conformal exceedance footprint',
        deliverable: 'SPDE posterior + Split-Conformal GeoJSON contour',
        standardRef: 'NEPM B1 / US EPA 540-R-09',
        actionLabel: 'Open Model B',
        target: { kind: 'module', moduleId: 'spde' },
      },
      {
        id: 'sc_2',
        title: 'Run MNA Mann-Kendall trend test & Redox zone classification',
        deliverable: 'Plume stability verdict + biodegradation score',
        standardRef: 'EPA OSWER 9200.4-17P',
        actionLabel: 'Open Field & Risk',
        target: { kind: 'module', moduleId: 'field_risk' },
      },
      {
        id: 'sc_3',
        title: 'Optimize soil reuse vs. landfill routing under 95% Tail CVaR',
        deliverable: 'Sub-lot disposition schedule & shadow prices',
        standardRef: 'Rockafellar-Uryasev DRO-CVaR',
        actionLabel: 'Open Model C',
        target: { kind: 'module', moduleId: 'cvar' },
      },
      {
        id: 'sc_4',
        title: 'Verify 50-year receptor arrival & surface-water mixing zone ERA',
        deliverable: 'Breakthrough curve + Aquatic/Benthic HQs',
        standardRef: 'ANZG 2018 / EU WFD EQS',
        actionLabel: 'Open Model E',
        target: { kind: 'module', moduleId: 'twin' },
      },
      {
        id: 'sc_5',
        title: 'Complete module-level QA/QC peer review gate',
        deliverable: 'Approved module sign-off ledger',
        standardRef: 'ISO 17025 / NATA QA Gate',
        actionLabel: 'Open Review Log',
        target: { kind: 'studio', studio: 'review' },
      },
      {
        id: 'sc_6',
        title: 'Download Full Audit Bundle (.zip) & Statutory Dossier PDF',
        deliverable: 'Sealed Audit PDF + 4-Sheet Excel + GeoJSON + CoC PDF',
        standardRef: 'SHA-256 Reproducibility Receipt',
        actionLabel: 'Open Export Hub',
        target: { kind: 'studio', studio: 'export_hub' },
      },
    ],
  },
  {
    id: 'mna_monitoring',
    title: 'Quarterly Groundwater Monitoring & MNA Campaign',
    audience: 'Field Hydrogeologist & Monitoring Lead',
    horizon: 'Pre-Mobilization -> Field Logging -> Trend Proof',
    summary:
      'Streamlines quarterly bore gauging, bottle Chain-of-Custody scheduling, live field sonde entry, and statistical attenuation proof.',
    steps: [
      {
        id: 'mna_1',
        title: 'Generate bore bottle schedule & Chain-of-Custody PDF',
        deliverable: 'CoC Schedule PDF + NATA/NELAC preservative checklist',
        standardRef: 'AS/NZS 5667.11 / EPA SESDPROC',
        actionLabel: 'Open Field Ops',
        target: { kind: 'studio', studio: 'field_ops' },
      },
      {
        id: 'mna_2',
        title: 'Log live field DTW, pH, EC, DO, ORP & concentration observations',
        deliverable: 'Timestamped field bore log CSV + live solver overrides',
        standardRef: 'Low-Flow Stabilization Record',
        actionLabel: 'Open Field Pad',
        target: { kind: 'studio', studio: 'field_pad' },
      },
      {
        id: 'mna_3',
        title: 'Evaluate Mann-Kendall S-statistic & Theil-Sen attenuation half-life',
        deliverable: 'Per-well trend verdict & years-to-criterion forecast',
        standardRef: 'EPA OSWER 9200.4-17P',
        actionLabel: 'Open Field & Risk',
        target: { kind: 'module', moduleId: 'field_risk' },
      },
      {
        id: 'mna_4',
        title: 'Check Causal CSM pathways & perched-aquifer mobilization risk',
        deliverable: 'do-calculus causal intervention DAG',
        standardRef: 'Pearl do-Operator CSM',
        actionLabel: 'Open Model D',
        target: { kind: 'module', moduleId: 'csm' },
      },
      {
        id: 'mna_5',
        title: 'Audit compliance notice attenuation under censoring bias',
        deliverable: 'Tobit-CF Event Study ATT vs. naive 1/2-LOR bias',
        standardRef: 'EMPCA / CERCLA Enforcement',
        actionLabel: 'Open Model A',
        target: { kind: 'module', moduleId: 'econometrics' },
      },
      {
        id: 'mna_6',
        title: 'Export signed quarterly briefing slide deck PDF',
        deliverable: '6-Slide Board & Regulator Briefing Deck PDF',
        standardRef: 'Telluris Publishing Studio',
        actionLabel: 'Open Publish Studio',
        target: { kind: 'studio', studio: 'publish' },
      },
    ],
  },
  {
    id: 'regulatory_audit',
    title: 'Capital Planning, Liability NPV & Regulatory Variance Defense',
    audience: 'Environmental Director / ESG & Finance Lead',
    horizon: 'Variance Application -> CapEx Approval -> Board Pack',
    summary:
      'Builds an auditable economic, carbon, and multi-year cash-flow case for risk-based closure or regulatory threshold variance.',
    steps: [
      {
        id: 'ra_1',
        title: 'Run 4-step Remediation Strategy Decision Wizard',
        deliverable: 'Prioritized action roadmap & target module route',
        standardRef: 'Decision-Science Triage',
        actionLabel: 'Open Wizard',
        target: { kind: 'studio', studio: 'wizard' },
      },
      {
        id: 'ra_2',
        title: 'Quantify DRO-CVaR soil routing & regulatory shadow prices',
        deliverable: 'Pareto frontier & blending dual values',
        standardRef: 'Wasserstein DRO-CVaR',
        actionLabel: 'Open Model C',
        target: { kind: 'module', moduleId: 'cvar' },
      },
      {
        id: 'ra_3',
        title: 'Model 30-year NPV & Scope 1-3 Carbon Abatement Ledger',
        deliverable: '4-Sheet Financial & Carbon Excel workbook',
        standardRef: 'AASB S2 / GHG Protocol Scope 1-3',
        actionLabel: 'Open Finance Ledger',
        target: { kind: 'studio', studio: 'finance' },
      },
      {
        id: 'ra_4',
        title: 'Build 5-phase Remediation Gantt & contingency cash-flow curve',
        deliverable: 'Multi-year discounted CapEx/OpEx schedule',
        standardRef: 'AACE Class 3 Remedial Estimate',
        actionLabel: 'Open Field & Risk',
        target: { kind: 'module', moduleId: 'field_risk' },
      },
      {
        id: 'ra_5',
        title: 'Rank multi-site portfolio capital allocation under budget cap',
        deliverable: 'Cross-site EVSI & risk-reduction ranking',
        standardRef: 'Portfolio Capital Allocator',
        actionLabel: 'Open Portfolio',
        target: { kind: 'module', moduleId: 'portfolio' },
      },
      {
        id: 'ra_6',
        title: 'Issue sealed Statutory Audit Dossier & Board Briefing PDF',
        deliverable: 'Vector Audit PDF + 6-Slide Deck PDF',
        standardRef: 'Board Audit Committee Pack',
        actionLabel: 'Open Publish Studio',
        target: { kind: 'studio', studio: 'publish' },
      },
    ],
  },
];

const PLAYBOOK_PROGRESS_KEY = 'telluris_closure_playbook_progress_v1';

export type PlaybookProgressMap = Record<string, Record<string, boolean>>;

export function loadPlaybookProgress(siteId: BenchmarkSiteId): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(PLAYBOOK_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PlaybookProgressMap;
    return parsed?.[siteId] ?? {};
  } catch {
    return {};
  }
}

export function togglePlaybookStep(
  siteId: BenchmarkSiteId,
  stepId: string
): Record<string, boolean> {
  let all: PlaybookProgressMap = {};
  try {
    const raw = window.localStorage.getItem(PLAYBOOK_PROGRESS_KEY);
    if (raw) all = JSON.parse(raw) as PlaybookProgressMap;
  } catch {
    all = {};
  }
  const current = { ...(all[siteId] ?? {}) };
  current[stepId] = !current[stepId];
  all[siteId] = current;
  try {
    window.localStorage.setItem(PLAYBOOK_PROGRESS_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
  return current;
}

export function getPlaybookCompletion(
  playbook: ClosurePlaybook,
  progress: Record<string, boolean>
): { completed: number; total: number; pct: number } {
  const total = playbook.steps.length;
  const completed = playbook.steps.filter((s) => Boolean(progress[s.id])).length;
  return {
    completed,
    total,
    pct: total > 0 ? Math.round((completed / total) * 100) : 0,
  };
}

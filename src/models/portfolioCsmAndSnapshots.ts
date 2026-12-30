/**
 * Telluris CLM — 2D Conceptual Site Model (CSM) Builder Engine,
 * Multi-Site Portfolio Risk Matrix & Capital Allocator,
 * Chemical Properties & Hydrogeologic Unit Converter Desk,
 * Offline Versioned Project Snapshots (.zip archive + diffing),
 * and Pin-Your-Favorites Quick Bar Store.
 *
 * 100% deterministic, offline-capable.
 */

import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import type { BenchmarkSite, BenchmarkSiteId, JurisdictionId, RegulatoryRuleGraph } from '../data/benchmarks';
import { solveCvarReuse } from './cvarReuse';
import { runDigitalTwin } from './digitalTwin';
import type { ActiveModuleId } from '../utils/reproducibility';

/* ============================================================================
 * 1. EDITABLE 2D CONCEPTUAL SITE MODEL (CSM) BUILDER STATE
 * ========================================================================== */

export type CsmElementKind = 'source' | 'building' | 'well' | 'barrier' | 'receptor';

export interface CsmElement {
  id: string;
  kind: CsmElementKind;
  label: string;
  xPct: number; // 8 .. 92 horizontal position along cross-section
  depthM: number; // vertical anchor depth (m bgl)
  active: boolean;
  sublabel?: string;
}

export interface CsmDiagramState {
  title: string;
  waterTableDepthM: number;
  aquitardTopM: number;
  bedrockTopM: number;
  plumeLengthPct: number; // 20 .. 85% across section
  vaporPlumeActive: boolean;
  elements: CsmElement[];
}

export function getDefaultCsmDiagram(site: BenchmarkSite): CsmDiagramState {
  const isPfas = /pfas|pfos/i.test(`${site.analyte} ${site.name}`);
  const isChlor = /tce|pce|chlor|solvent/i.test(`${site.analyte} ${site.name}`);
  return {
    title: `${site.code} — ${site.name} (${site.analyte})`,
    waterTableDepthM: 3.8,
    aquitardTopM: 9.2,
    bedrockTopM: 12.8,
    plumeLengthPct: 58,
    vaporPlumeActive: !isPfas,
    elements: [
      {
        id: 'src-1',
        kind: 'source',
        label: isPfas ? 'AFFF Training Pad' : isChlor ? 'DNAPL Degreaser Sump' : 'UST / LNAPL Source',
        xPct: 18,
        depthM: isChlor ? 8.2 : 3.2,
        active: true,
        sublabel: `Primary ${site.analyte}`,
      },
      {
        id: 'bld-1',
        kind: 'building',
        label: 'On-Site Slab Building',
        xPct: 44,
        depthM: 0,
        active: true,
        sublabel: isPfas ? 'Commercial slab' : 'Vapor intrusion receptor',
      },
      {
        id: 'bar-1',
        kind: 'barrier',
        label: isPfas ? 'GAC P&T Capture Well' : 'ZVI / Carbon PRB Wall',
        xPct: 58,
        depthM: 9.0,
        active: true,
        sublabel: 'Active hydraulic barrier',
      },
      {
        id: 'mw-1',
        kind: 'well',
        label: 'MW-01 (Source)',
        xPct: 26,
        depthM: 7.5,
        active: true,
      },
      {
        id: 'mw-2',
        kind: 'well',
        label: 'MW-04 (Sentinel)',
        xPct: 72,
        depthM: 8.0,
        active: true,
      },
      {
        id: 'rec-1',
        kind: 'receptor',
        label: 'Receiving Creek / Bore',
        xPct: 87,
        depthM: 3.8,
        active: true,
        sublabel: 'Downgradient compliance',
      },
    ],
  };
}

/* ============================================================================
 * 2. MULTI-SITE PORTFOLIO RISK MATRIX & CAPITAL ALLOCATOR
 * ========================================================================== */

export interface PortfolioSiteEvaluation {
  siteId: BenchmarkSiteId;
  code: string;
  name: string;
  analyte: string;
  riskScore: number; // 0-100 composite risk
  remediationCost: number;
  cvar95: number;
  riskReductionPer100k: number;
  arrivalYr: number;
  quadrant: 'Immediate Action' | 'Strategic Optimization' | 'Monitor / MNA' | 'Watchlist';
  funded: boolean;
}

export interface PortfolioAllocationSummary {
  budget: number;
  totalPortfolioCost: number;
  allocatedCost: number;
  remainingBudget: number;
  fundedCount: number;
  totalSites: number;
  portfolioRiskReducedPct: number;
  sites: PortfolioSiteEvaluation[];
}

export function computePortfolioCapitalAllocation(
  allSites: BenchmarkSite[],
  jurisdiction: RegulatoryRuleGraph,
  capitalBudget: number
): PortfolioAllocationSummary {
  const evaluated = allSites.map((s) => {
    const cvar = solveCvarReuse(s, jurisdiction, {
      volumeScale: 1.0,
      riskAversionGamma: 0.6,
      alpha: 0.95,
      lorMultiplier: 1.0,
      reuseBlendCap: 5.0,
      encapBlendCap: 15.0,
      allowL3Reuse: false,
      enforceBlendingCaps: true,
      wassersteinRadius: 0.05,
    });
    const twin = runDigitalTwin(s, jurisdiction, {
      rainfallDeltaPct: 0.2,
      pumpingRateM3Day: 80,
      remediationCutoffYr: 15,
      controlDecayHazard: 0.022,
    });
    const cost = Math.max(45000, Math.round(cvar.currentNode.directCostAud));
    const cvar95 = Math.round(cvar.currentNode.cvarAud);
    const arrivalYr = twin.medianArrivalYr ?? 52;
    const probWeight = twin.probExceedWithin50Yr * 55;
    const urgencyWeight = Math.max(0, (50 - arrivalYr) / 50) * 30;
    const tailWeight = Math.min(15, (cvar95 / Math.max(1, cost)) * 18);
    const riskScore = Math.max(12, Math.min(98, Math.round(probWeight + urgencyWeight + tailWeight)));
    const riskReductionPer100k = Number(((riskScore / (cost / 100000))).toFixed(2));
    const quadrant: PortfolioSiteEvaluation['quadrant'] =
      riskScore >= 60 && cost >= 280000
        ? 'Strategic Optimization'
        : riskScore >= 60
        ? 'Immediate Action'
        : cost >= 280000
        ? 'Watchlist'
        : 'Monitor / MNA';

    return {
      siteId: s.id,
      code: s.code,
      name: s.name,
      analyte: s.analyte,
      riskScore,
      remediationCost: cost,
      cvar95,
      riskReductionPer100k,
      arrivalYr,
      quadrant,
      funded: false,
    };
  });

  // Deterministic bang-for-buck capital allocation (sort by risk reduction per 100k descending)
  const ranked = [...evaluated].sort((a, b) => b.riskReductionPer100k - a.riskReductionPer100k);
  let spent = 0;
  let totalRisk = 0;
  let reducedRisk = 0;
  for (const item of evaluated) totalRisk += item.riskScore;

  const fundedIds = new Set<string>();
  for (const item of ranked) {
    if (spent + item.remediationCost <= capitalBudget) {
      spent += item.remediationCost;
      fundedIds.add(item.siteId);
      reducedRisk += item.riskScore * 0.82; // active remedy reduces ~82% of residual risk
    }
  }

  const sites = evaluated.map((s) => ({ ...s, funded: fundedIds.has(s.siteId) }));
  const totalPortfolioCost = evaluated.reduce((sum, s) => sum + s.remediationCost, 0);

  return {
    budget: capitalBudget,
    totalPortfolioCost,
    allocatedCost: spent,
    remainingBudget: Math.max(0, capitalBudget - spent),
    fundedCount: fundedIds.size,
    totalSites: sites.length,
    portfolioRiskReducedPct: totalRisk > 0 ? Number(((reducedRisk / totalRisk) * 100).toFixed(1)) : 0,
    sites,
  };
}

export function downloadPortfolioBoardPackPdf(
  summary: PortfolioAllocationSummary,
  jurisdiction: RegulatoryRuleGraph,
  receipt: string
): string {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(24, 24, 27);
  doc.rect(0, 0, w, 28, 'F');
  doc.setFillColor(185, 28, 28);
  doc.rect(0, 28, w, 1.2, 'F');

  doc.setTextColor(243, 241, 236);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('TELLURIS CLM — MULTI-SITE PORTFOLIO RISK & CAPITAL ALLOCATION BOARD PACK', 14, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Rule Graph: ${jurisdiction.name}  |  Budget Cap: ${jurisdiction.currency} ${summary.budget.toLocaleString()}  |  Funded: ${summary.fundedCount}/${summary.totalSites} Sites  |  Risk Retired: ${summary.portfolioRiskReducedPct}%  |  ${receipt}`,
    14,
    22
  );

  let y = 38;
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const headers = ['Site', 'Analyte', 'Risk Score', 'Direct Cost', '95% CVaR', 'Efficiency', 'Quadrant', 'Decision'];
  const xs = [14, 62, 108, 130, 162, 192, 218, 260];
  headers.forEach((h, i) => doc.text(h, xs[i], y));
  y += 2;
  doc.setDrawColor(190, 184, 174);
  doc.line(14, y, w - 14, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  summary.sites.forEach((s, idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(246, 243, 238);
      doc.rect(14, y - 4.2, w - 28, 6.8, 'F');
    }
    doc.setTextColor(24, 24, 27);
    doc.text(`${s.code}: ${s.name.slice(0, 22)}`, xs[0], y);
    doc.text(s.analyte.slice(0, 22), xs[1], y);
    doc.text(`${s.riskScore}/100`, xs[2], y);
    doc.text(`${jurisdiction.currency} ${(s.remediationCost / 1000).toFixed(0)}k`, xs[3], y);
    doc.text(`${jurisdiction.currency} ${(s.cvar95 / 1000).toFixed(0)}k`, xs[4], y);
    doc.text(`${s.riskReductionPer100k.toFixed(1)} pts/100k`, xs[5], y);
    doc.text(s.quadrant, xs[6], y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(s.funded ? 15 : 159, s.funded ? 118 : 29, s.funded ? 110 : 53);
    doc.text(s.funded ? 'FUNDED' : 'DEFER', xs[7], y);
    doc.setFont('helvetica', 'normal');
    y += 7;
  });

  const filename = `Telluris_Portfolio_BoardPack_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
  return filename;
}

/* ============================================================================
 * 3. CHEMICAL PROPERTIES REFERENCE DESK & HYDROGEOLOGIC UNIT CONVERTER
 * ========================================================================== */

export interface ChemicalPropertyEntry {
  id: string;
  name: string;
  cas: string;
  family: 'PFAS' | 'Chlorinated' | 'BTEX / PAH' | 'Metals / Inorganics';
  mwGmol: number;
  kocLKg: number; // organic carbon partitioning (L/kg)
  henryDimless: number; // H' at 20 C
  solubilityMgL: number;
  daCm2S: number;
  dwCm2S: number;
  aquaticHalfLifeYr: number;
}

export const CHEMICAL_PROPERTIES_DB: ChemicalPropertyEntry[] = [
  { id: 'pfos', name: 'PFOS', cas: '1763-23-1', family: 'PFAS', mwGmol: 500.13, kocLKg: 540, henryDimless: 1e-6, solubilityMgL: 570, daCm2S: 0.042, dwCm2S: 4.5e-6, aquaticHalfLifeYr: 99 },
  { id: 'pfoa', name: 'PFOA', cas: '335-67-1', family: 'PFAS', mwGmol: 414.07, kocLKg: 130, henryDimless: 1e-6, solubilityMgL: 3400, daCm2S: 0.046, dwCm2S: 4.9e-6, aquaticHalfLifeYr: 99 },
  { id: 'pfhxs', name: 'PFHxS', cas: '355-46-4', family: 'PFAS', mwGmol: 400.11, kocLKg: 210, henryDimless: 1e-6, solubilityMgL: 2300, daCm2S: 0.047, dwCm2S: 5.1e-6, aquaticHalfLifeYr: 99 },
  { id: 'tce', name: 'Trichloroethene (TCE)', cas: '79-01-6', family: 'Chlorinated', mwGmol: 131.39, kocLKg: 60.7, henryDimless: 0.403, solubilityMgL: 1280, daCm2S: 0.0687, dwCm2S: 9.1e-6, aquaticHalfLifeYr: 1.8 },
  { id: 'pce', name: 'Tetrachloroethene (PCE)', cas: '127-18-4', family: 'Chlorinated', mwGmol: 165.83, kocLKg: 94.9, henryDimless: 0.724, solubilityMgL: 206, daCm2S: 0.0505, dwCm2S: 8.2e-6, aquaticHalfLifeYr: 2.6 },
  { id: 'vc', name: 'Vinyl Chloride (VC)', cas: '75-01-4', family: 'Chlorinated', mwGmol: 62.5, kocLKg: 21.7, henryDimless: 1.14, solubilityMgL: 8800, daCm2S: 0.106, dwCm2S: 1.23e-5, aquaticHalfLifeYr: 0.9 },
  { id: 'benzene', name: 'Benzene', cas: '71-43-2', family: 'BTEX / PAH', mwGmol: 78.11, kocLKg: 145.8, henryDimless: 0.227, solubilityMgL: 1790, daCm2S: 0.0895, dwCm2S: 1.02e-5, aquaticHalfLifeYr: 0.55 },
  { id: 'toluene', name: 'Toluene', cas: '108-88-3', family: 'BTEX / PAH', mwGmol: 92.14, kocLKg: 233.9, henryDimless: 0.272, solubilityMgL: 526, daCm2S: 0.0778, dwCm2S: 9.2e-6, aquaticHalfLifeYr: 0.35 },
  { id: 'naphthalene', name: 'Naphthalene', cas: '91-20-3', family: 'BTEX / PAH', mwGmol: 128.17, kocLKg: 1544, henryDimless: 0.018, solubilityMgL: 31, daCm2S: 0.0605, dwCm2S: 8.4e-6, aquaticHalfLifeYr: 0.7 },
  { id: 'bap', name: 'Benzo(a)pyrene', cas: '50-32-8', family: 'BTEX / PAH', mwGmol: 252.31, kocLKg: 587400, henryDimless: 1.87e-5, solubilityMgL: 0.0016, daCm2S: 0.043, dwCm2S: 5.5e-6, aquaticHalfLifeYr: 6.5 },
  { id: 'arsenic', name: 'Arsenic (As)', cas: '7440-38-2', family: 'Metals / Inorganics', mwGmol: 74.92, kocLKg: 29, henryDimless: 0, solubilityMgL: 50000, daCm2S: 0, dwCm2S: 9.0e-6, aquaticHalfLifeYr: 99 },
  { id: 'lead', name: 'Lead (Pb)', cas: '7439-92-1', family: 'Metals / Inorganics', mwGmol: 207.2, kocLKg: 900, henryDimless: 0, solubilityMgL: 1000, daCm2S: 0, dwCm2S: 9.4e-6, aquaticHalfLifeYr: 99 },
  { id: 'cr6', name: 'Chromium (VI)', cas: '18540-29-9', family: 'Metals / Inorganics', mwGmol: 52.0, kocLKg: 19, henryDimless: 0, solubilityMgL: 62000, daCm2S: 0, dwCm2S: 1.1e-5, aquaticHalfLifeYr: 4.5 },
  { id: 'tph', name: 'TRH C10–C40 (Aliphatic)', cas: 'N/A', family: 'BTEX / PAH', mwGmol: 210.0, kocLKg: 12500, henryDimless: 0.065, solubilityMgL: 1.2, daCm2S: 0.048, dwCm2S: 6.0e-6, aquaticHalfLifeYr: 2.2 },
];

export function computeRetardationFactor(kocLKg: number, foc: number, bulkDensityKgL: number, porosity: number): {
  kdLKg: number;
  retardationR: number;
} {
  const kd = kocLKg * Math.max(0.0001, foc);
  const R = 1 + (bulkDensityKgL / Math.max(0.05, porosity)) * kd;
  return { kdLKg: Number(kd.toFixed(3)), retardationR: Number(R.toFixed(2)) };
}

/* ============================================================================
 * 4. OFFLINE VERSIONED PROJECT SNAPSHOTS & PINNED FAVORITES STORE
 * ========================================================================== */

const SNAPSHOTS_KEY = 'telluris_project_snapshots_v1';
const FAVORITES_KEY = 'telluris_pinned_favorites_v1';

export interface ProjectSnapshot {
  id: string;
  versionTag: string;
  label: string;
  createdAtIso: string;
  siteId: BenchmarkSiteId;
  siteCode: string;
  jurisdictionId: JurisdictionId;
  jurisdictionCode: string;
  activeModule: ActiveModuleId;
  receipt: string;
  directCost: number;
  cvar95: number;
  coupledK_mDay: number | null;
  coupledProuclUcl: number | null;
  coupledBoqExtrasCount: number;
  coupledGradientI?: number | null;
  coupledBearingDeg?: number | null;
  coupledGsrTco2e?: number | null;
  coupledLtmoSavings?: number | null;
  coupledCapturePct?: number | null;
  coupledMassDischargeGDay?: number | null;
  coupledLiabilityP80K?: number | null;
  coupledScheduleMo?: number | null;
  notes: string;
}

export function loadProjectSnapshots(): ProjectSnapshot[] {
  try {
    const raw = window.localStorage.getItem(SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProjectSnapshot(snap: Omit<ProjectSnapshot, 'id' | 'versionTag' | 'createdAtIso'>): ProjectSnapshot[] {
  const prev = loadProjectSnapshots();
  const nextVer = `v${prev.length + 1}.0`;
  const entry: ProjectSnapshot = {
    ...snap,
    id: `snap-${Date.now().toString(36)}`,
    versionTag: nextVer,
    createdAtIso: new Date().toISOString(),
  };
  const next = [entry, ...prev].slice(0, 24);
  try {
    window.localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function deleteProjectSnapshot(id: string): ProjectSnapshot[] {
  const next = loadProjectSnapshots().filter((s) => s.id !== id);
  try {
    window.localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export async function downloadSnapshotsArchiveZip(snapshots: ProjectSnapshot[]): Promise<string> {
  const zip = new JSZip();
  zip.file(
    'MANIFEST.json',
    JSON.stringify(
      {
        generator: 'Telluris CLM Offline Project Archive',
        exportedAt: new Date().toISOString(),
        snapshotCount: snapshots.length,
      },
      null,
      2
    )
  );
  snapshots.forEach((s) => {
    zip.file(`snapshots/${s.versionTag}_${s.siteCode}_${s.id}.json`, JSON.stringify(s, null, 2));
  });
  const blob = await zip.generateAsync({ type: 'blob' });
  const filename = `Telluris_Offline_Snapshots_${new Date().toISOString().slice(0, 10)}.zip`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return filename;
}

export type FavoriteToolId =
  | 'remediation_pt'
  | 'remediation_vi'
  | 'remediation_isco'
  | 'remediation_aquifer'
  | 'domenico_plume'
  | 'piper_redox'
  | 'gsr_carbon'
  | 'ltmo_opt'
  | 'grad_contour'
  | 'proucl'
  | 'parcc_qa'
  | 'waste_tclp'
  | 'rap_pdf'
  | 'csm_builder'
  | 'portfolio_matrix'
  | 'chem_desk'
  | 'edd_importer'
  | 'boq_estimator'
  | 'borehole_log'
  | 'hydrograph_overlay'
  | 'calc_brief_pdf'
  | 'flow_2d'
  | 'block_3d'
  | 'voronoi_transect'
  | 'liability_e2137'
  | 'gantt_bids'
  | 'plate_composer'
  | 'field_pad';

export const DEFAULT_FAVORITES: FavoriteToolId[] = [
  'remediation_vi',
  'proucl',
  'csm_builder',
  'boq_estimator',
  'rap_pdf',
];

export function loadPinnedFavorites(): FavoriteToolId[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return DEFAULT_FAVORITES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_FAVORITES;
    return parsed.slice(0, 6);
  } catch {
    return DEFAULT_FAVORITES;
  }
}

export function savePinnedFavorites(ids: FavoriteToolId[]): void {
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids.slice(0, 6)));
  } catch {
    // ignore
  }
}

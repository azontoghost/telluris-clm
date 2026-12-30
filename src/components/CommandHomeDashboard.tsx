import React, { useEffect, useMemo, useState } from 'react';
import {
  BenchmarkSite,
  BenchmarkSiteId,
  JURISDICTIONS,
  RegulatoryRuleGraph,
} from '../data/benchmarks';
import {
  AudienceLens,
  buildDeterministicAuditBrief,
  computeFullCrossModelSummary,
  runMultiSiteBudgetOptimizer,
} from '../utils/auditBriefGenerator';
import { solveCvarReuse } from '../models/cvarReuse';
import { getSiteApprovalSummary } from '../utils/moduleReviewStore';
import {
  CLOSURE_PLAYBOOKS,
  getPlaybookCompletion,
  loadPlaybookProgress,
} from '../utils/workspaceWorkflowStore';
import { FormulaInspectorCard } from './FormulaInspectorCard';
import type { ActiveModuleId } from '../utils/reproducibility';
import {
  loadPinnedFavorites,
  savePinnedFavorites,
  type FavoriteToolId,
} from '../models/portfolioCsmAndSnapshots';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  CheckSquare,
  ClipboardList,
  Columns2,
  Compass,
  Copy,
  Eye,
  EyeOff,
  FileCheck2,
  FileSpreadsheet,
  FlaskConical,
  GitCompare,
  HeartPulse,
  History,
  Layers,
  LayoutGrid,
  MapPin,
  Pin,
  Scale,
  Search,
  ShieldCheck,
  TrendingDown,
  Wand2,
  Wrench,
} from 'lucide-react';

interface CommandHomeDashboardProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  allSites: BenchmarkSite[];
  allJurisdictions: RegulatoryRuleGraph[];
  receipt: string;
  cascadeLinks: string[];
  empiricalCensoringRate: number | null;
  onNavigateModule: (mod: ActiveModuleId) => void;
  onSelectSiteAndModule: (siteId: BenchmarkSiteId, mod: ActiveModuleId) => void;
  onOpenWizard: () => void;
  onOpenLabQa: () => void;
  onOpenOutputPdf: () => void;
  onToggleDiffBar: () => void;
  onOpenMatrixStudio: () => void;
  onOpenTimeline?: () => void;
  onOpenSplitCompare?: () => void;
  onOpenExportHub?: () => void;
  onOpenHhraMcda?: () => void;
  onOpenFieldOps?: () => void;
  onOpenReviewLog?: () => void;
  onOpenToolsDrawer?: () => void;
  onOpenFieldRisk?: () => void;
  onOpenPlaybooks?: () => void;
  onTriggerFavorite?: (toolId: FavoriteToolId) => void;
  onOpenGeochemGsr?: (tab?: 'domenico' | 'piper' | 'ssl_daf' | 'thermal_as' | 'gsr' | 'ltmo' | 'gradient' | 'era') => void;
  onOpenFieldDeliverables?: (tab?: 'borehole_log' | 'hydrograph' | 'calc_brief' | 'batch_drop') => void;
  coupledGradient?: { gradientI: number; bearingDeg: number; compass: string } | null;
  coupledGsr?: { totalTco2e: number; remedyLabel: string } | null;
  coupledLtmo?: { tenYrSavings: number; droppedWells: number } | null;
  coupledPlumeLengthM?: number | null;
  onOpenSubsurface3d?: (
    tab?: 'flow_2d' | 'block_3d' | 'voronoi_transect' | 'dewatering' | 'landfill_gas' | 'mass_flux_saff'
  ) => void;
  onOpenExecutiveClosure?: (
    tab?: 'liability' | 'gantt' | 'visl' | 'audit_tracker' | 'tradeoff' | 'plate_composer'
  ) => void;
  coupledCapturePct?: number | null;
  coupledMassDischargeGDay?: number | null;
  coupledLiabilityP80K?: number | null;
  coupledScheduleMo?: number | null;
  playbookVersion?: number;
}

type HomeSectionId = 'alerts' | 'brief_budget' | 'scorecard' | 'workflows';
type LayoutPresetId = 'consultant' | 'regulator' | 'academic';
type AnalyteFilter = 'all' | 'pfas' | 'solvents' | 'metals';
type ScorecardSortKey = 'exceedanceRatio' | 'directCost' | 'cvar95' | 'arrivalYr' | 'savingsPct';

interface HomeLayoutConfig {
  order: HomeSectionId[];
  hidden: HomeSectionId[];
  preset: LayoutPresetId;
}

const LAYOUT_STORAGE_KEY = 'telluris_home_layout_v1';

const SECTION_LABELS: Record<HomeSectionId, string> = {
  alerts: 'Regulatory Threshold Alerts',
  brief_budget: 'Audit Brief & Portfolio Budget Optimizer',
  scorecard: 'Multi-Site Benchmark Scorecard Matrix',
  workflows: 'Four Core Scientific Workflows',
};

const LAYOUT_PRESETS: Record<LayoutPresetId, { label: string; order: HomeSectionId[]; lens: AudienceLens }> = {
  consultant: {
    label: 'Consultant',
    order: ['alerts', 'brief_budget', 'scorecard', 'workflows'],
    lens: 'consultant',
  },
  regulator: {
    label: 'Regulator',
    order: ['alerts', 'scorecard', 'brief_budget', 'workflows'],
    lens: 'regulator',
  },
  academic: {
    label: 'Academic',
    order: ['brief_budget', 'workflows', 'scorecard', 'alerts'],
    lens: 'research',
  },
};

function loadHomeLayout(): HomeLayoutConfig {
  if (typeof window === 'undefined') {
    return { order: LAYOUT_PRESETS.consultant.order, hidden: [], preset: 'consultant' };
  }
  try {
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return { order: LAYOUT_PRESETS.consultant.order, hidden: [], preset: 'consultant' };
    const parsed = JSON.parse(raw) as Partial<HomeLayoutConfig>;
    const validIds: HomeSectionId[] = ['alerts', 'brief_budget', 'scorecard', 'workflows'];
    const order = Array.isArray(parsed.order)
      ? parsed.order.filter((x): x is HomeSectionId => validIds.includes(x as HomeSectionId))
      : [];
    for (const id of validIds) {
      if (!order.includes(id)) order.push(id);
    }
    const hidden = Array.isArray(parsed.hidden)
      ? parsed.hidden.filter((x): x is HomeSectionId => validIds.includes(x as HomeSectionId))
      : [];
    const preset: LayoutPresetId =
      parsed.preset === 'regulator' || parsed.preset === 'academic' ? parsed.preset : 'consultant';
    return { order, hidden, preset };
  } catch {
    return { order: LAYOUT_PRESETS.consultant.order, hidden: [], preset: 'consultant' };
  }
}

function classifyAnalyteFamily(analyte: string): Exclude<AnalyteFilter, 'all'> {
  const lower = analyte.toLowerCase();
  if (lower.includes('pfas') || lower.includes('pfos') || lower.includes('pfoa')) return 'pfas';
  if (
    lower.includes('tce') ||
    lower.includes('pce') ||
    lower.includes('btex') ||
    lower.includes('benzene') ||
    lower.includes('solvent') ||
    lower.includes('chloro') ||
    lower.includes('vinyl') ||
    lower.includes('tph')
  ) {
    return 'solvents';
  }
  return 'metals';
}

export const CommandHomeDashboard: React.FC<CommandHomeDashboardProps> = React.memo(
  ({
    site,
    jurisdiction,
    allSites,
    allJurisdictions,
    receipt,
    cascadeLinks,
    empiricalCensoringRate,
    onNavigateModule,
    onSelectSiteAndModule,
    onOpenWizard,
    onOpenOutputPdf,
    onOpenMatrixStudio,
    onOpenExportHub,
    onOpenReviewLog,
    onOpenToolsDrawer,
    onOpenFieldRisk,
    onOpenPlaybooks,
    onTriggerFavorite,
    onOpenGeochemGsr,
    onOpenFieldDeliverables,
    coupledGradient = null,
    coupledGsr = null,
    coupledLtmo = null,
    coupledPlumeLengthM = null,
    onOpenSubsurface3d,
    onOpenExecutiveClosure,
    coupledCapturePct = null,
    coupledMassDischargeGDay = null,
    coupledLiabilityP80K = null,
    coupledScheduleMo = null,
    playbookVersion = 0,
  }) => {
    const [pinnedFavs, setPinnedFavs] = useState<FavoriteToolId[]>(() => loadPinnedFavorites());
    const [editingFavs, setEditingFavs] = useState(false);

    const FAVORITE_CATALOG: { id: FavoriteToolId; label: string }[] = [
      { id: 'remediation_pt', label: 'P&T Capture' },
      { id: 'remediation_vi', label: 'Vapor Intrusion (J&E)' },
      { id: 'remediation_isco', label: 'ISCO / ISCR Dosing' },
      { id: 'remediation_aquifer', label: 'Aquifer K/T/S Test' },
      { id: 'flow_2d', label: '2D Flow Sandbox' },
      { id: 'block_3d', label: '3D Block Explorer' },
      { id: 'voronoi_transect', label: 'Voronoi Transect' },
      { id: 'domenico_plume', label: 'Domenico 3D Plume' },
      { id: 'piper_redox', label: 'Piper & Redox Lab' },
      { id: 'gsr_carbon', label: 'GSR Carbon Footprint' },
      { id: 'ltmo_opt', label: 'LTMO Network Opt.' },
      { id: 'grad_contour', label: 'Hydraulic Gradient' },
      { id: 'liability_e2137', label: 'ASTM E2137 Reserve' },
      { id: 'gantt_bids', label: 'Gantt & Bid Leveling' },
      { id: 'plate_composer', label: '300-DPI Plate Composer' },
      { id: 'proucl', label: 'ProUCL 95% UCL' },
      { id: 'parcc_qa', label: 'PARCC Lab QA/QC' },
      { id: 'waste_tclp', label: 'TCLP Waste Class' },
      { id: 'rap_pdf', label: 'Phase II RAP PDF' },
      { id: 'csm_builder', label: '2D CSM Builder' },
      { id: 'portfolio_matrix', label: 'Portfolio Capital' },
      { id: 'chem_desk', label: 'Chem & Unit Desk' },
      { id: 'edd_importer', label: 'Lab EDD Importer' },
      { id: 'boq_estimator', label: 'BoQ Estimator' },
      { id: 'borehole_log', label: 'USCS Well Log' },
      { id: 'hydrograph_overlay', label: 'Hydrograph Overlay' },
      { id: 'calc_brief_pdf', label: 'PE Calc Brief PDF' },
      { id: 'field_pad', label: 'Field Bore Pad' },
    ];

    const toggleFavoritePin = (id: FavoriteToolId) => {
      setPinnedFavs((prev) => {
        const exists = prev.includes(id);
        const next = exists ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 6);
        savePinnedFavorites(next);
        return next;
      });
    };
    const [layoutConfig, setLayoutConfig] = useState<HomeLayoutConfig>(() => loadHomeLayout());
    const [customizeLayout, setCustomizeLayout] = useState(false);
    const [lens, setLens] = useState<AudienceLens>(
      () => LAYOUT_PRESETS[loadHomeLayout().preset].lens
    );
    const [copiedBrief, setCopiedBrief] = useState(false);

    // Interactive Multi-Site Budget Optimizer state
    const [budgetM, setBudgetM] = useState<number>(2.4);
    const [carbonPrice, setCarbonPrice] = useState<number>(95);
    const [priorityMode, setPriorityMode] = useState<'balanced' | 'risk_first' | 'cost_savings'>(
      'balanced'
    );
    const [hoveredSiteCode, setHoveredSiteCode] = useState<string | null>(null);

    // Multi-Site Benchmark Scorecard state
    const [scorecardSearch, setScorecardSearch] = useState('');
    const [analyteFilter, setAnalyteFilter] = useState<AnalyteFilter>('all');
    const [sortKey, setSortKey] = useState<ScorecardSortKey>('exceedanceRatio');
    const [sortAsc, setSortAsc] = useState(false);

    useEffect(() => {
      try {
        window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(layoutConfig));
      } catch {
        // Ignore storage quota errors
      }
    }, [layoutConfig]);

    const approvalSummary = useMemo(() => getSiteApprovalSummary(site.id), [site.id]);
    const activePlaybook = CLOSURE_PLAYBOOKS[0];
    const playbookStats = useMemo(() => {
      const progress = loadPlaybookProgress(site.id);
      return getPlaybookCompletion(activePlaybook, progress);
    }, [site.id, activePlaybook, playbookVersion]);

    const summary = useMemo(
      () =>
        computeFullCrossModelSummary(site, jurisdiction, {
          censoringFraction: empiricalCensoringRate ?? 0.42,
        }),
      [site, jurisdiction, empiricalCensoringRate]
    );

    const brief = useMemo(
      () =>
        buildDeterministicAuditBrief({
          site,
          jurisdiction,
          lens,
          receipt,
          cvar: summary.cvar,
          evsi: summary.evsi,
          postAtt: summary.eco.summaries[0]?.postAtt ?? site.groundTruth.truePostSmnAtt,
          medianArrivalYr: summary.twin.medianArrivalYr,
          cascadeLinks,
        }),
      [site, jurisdiction, lens, receipt, summary, cascadeLinks]
    );

    const jurLookup = useMemo(() => {
      const map: Record<string, RegulatoryRuleGraph> = { ...JURISDICTIONS };
      for (const j of allJurisdictions) map[j.id] = j;
      return map;
    }, [allJurisdictions]);

    const budgetPlan = useMemo(
      () =>
        runMultiSiteBudgetOptimizer(
          allSites,
          jurLookup,
          jurisdiction,
          budgetM,
          carbonPrice,
          priorityMode
        ),
      [allSites, jurLookup, jurisdiction, budgetM, carbonPrice, priorityMode]
    );

    const hoveredBudgetRow = useMemo(
      () =>
        hoveredSiteCode
          ? budgetPlan.rows.find((r) => r.site.code === hoveredSiteCode) ?? null
          : null,
      [hoveredSiteCode, budgetPlan.rows]
    );

    // Deterministic Multi-Site Benchmark Scorecard Matrix
    const scorecardRows = useMemo(() => {
      return allSites.map((s) => {
        const sJur = jurLookup[s.defaultJurisdiction] ?? jurisdiction;
        const cvarRes = solveCvarReuse(s, sJur, {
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
        const trigger = Math.max(1e-6, s.baseGwCriterion * sJur.gwThresholdMultiplier);
        const exceedanceRatio = s.groundTruth.sourceStrength / trigger;
        const family = classifyAnalyteFamily(s.analyte);
        return {
          site: s,
          jurisdiction: sJur,
          family,
          exceedanceRatio,
          directCost: cvarRes.currentNode.directCostAud,
          cvar95: cvarRes.currentNode.cvarAud,
          savingsPct: cvarRes.savingsPct,
          arrivalYr: s.groundTruth.medianArrivalYrBaseline,
          seepageMYr: s.groundTruth.seepageVelocityMYr,
        };
      });
    }, [allSites, jurLookup, jurisdiction]);

    const filteredScorecardRows = useMemo(() => {
      const q = scorecardSearch.trim().toLowerCase();
      const filtered = scorecardRows.filter((r) => {
        if (analyteFilter !== 'all' && r.family !== analyteFilter) return false;
        if (!q) return true;
        return (
          r.site.code.toLowerCase().includes(q) ||
          r.site.name.toLowerCase().includes(q) ||
          r.site.country.toLowerCase().includes(q) ||
          r.site.analyte.toLowerCase().includes(q) ||
          r.jurisdiction.frameworkCode.toLowerCase().includes(q)
        );
      });
      const dir = sortAsc ? 1 : -1;
      return [...filtered].sort((a, b) => {
        const av = a[sortKey];
        const bv = b[sortKey];
        return (av - bv) * dir;
      });
    }, [scorecardRows, scorecardSearch, analyteFilter, sortKey, sortAsc]);

    const cur = jurisdiction.currency;
    const totalVol =
      summary.cvar.currentNode.volReuseM3 +
      summary.cvar.currentNode.volEncapM3 +
      summary.cvar.currentNode.volLandfillM3;
    const divertedPct =
      totalVol > 0
        ? ((summary.cvar.currentNode.volReuseM3 + summary.cvar.currentNode.volEncapM3) / totalVol) *
          100
        : 0;
    const gwTrigger = site.baseGwCriterion * jurisdiction.gwThresholdMultiplier;

    const handleCopyBrief = () => {
      navigator.clipboard?.writeText(brief.markdown);
      setCopiedBrief(true);
      window.setTimeout(() => setCopiedBrief(false), 1800);
    };

    const applyLayoutPreset = (presetId: LayoutPresetId) => {
      const spec = LAYOUT_PRESETS[presetId];
      setLayoutConfig({
        order: [...spec.order],
        hidden: [],
        preset: presetId,
      });
      setLens(spec.lens);
    };

    const moveSection = (id: HomeSectionId, delta: -1 | 1) => {
      setLayoutConfig((prev) => {
        const idx = prev.order.indexOf(id);
        const target = idx + delta;
        if (idx === -1 || target < 0 || target >= prev.order.length) return prev;
        const nextOrder = [...prev.order];
        [nextOrder[idx], nextOrder[target]] = [nextOrder[target], nextOrder[idx]];
        return { ...prev, order: nextOrder };
      });
    };

    const toggleSectionHidden = (id: HomeSectionId) => {
      setLayoutConfig((prev) => {
        const isHidden = prev.hidden.includes(id);
        return {
          ...prev,
          hidden: isHidden ? prev.hidden.filter((x) => x !== id) : [...prev.hidden, id],
        };
      });
    };

    const maxCostInPlan = Math.max(100_000, ...budgetPlan.rows.map((r) => r.directCostAud));
    const postAttVal = summary.eco.summaries[0]?.postAtt ?? 0;

    const renderSectionControls = (id: HomeSectionId, idx: number, total: number) => {
      if (!customizeLayout) return null;
      return (
        <div className="mb-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded border border-dashed border-[#1d4e89] bg-[#eef4fb] dark:bg-[#101c2c] text-[11px]">
          <span className="font-mono font-semibold text-[#1d4e89] dark:text-[#93c5fd]">
            Panel {idx + 1} · {SECTION_LABELS[id]}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => moveSection(id, -1)}
              className="p-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#181818] disabled:opacity-35"
              title="Move section up"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={idx === total - 1}
              onClick={() => moveSection(id, 1)}
              className="p-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#181818] disabled:opacity-35"
              title="Move section down"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => toggleSectionHidden(id)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#181818] text-[#9f1d35] dark:text-[#f87171]"
              title="Hide section"
            >
              <EyeOff className="w-3 h-3" />
              Hide
            </button>
          </div>
        </div>
      );
    };

    const renderSectionBody = (id: HomeSectionId) => {
      if (id === 'alerts') {
        return (
          <section className="space-y-3" aria-label="Live Regulatory Threshold Sensitivity Alerts">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />
                Live Regulatory Threshold Sensitivity Alerts
              </h2>
              <button
                type="button"
                onClick={onOpenMatrixStudio}
                className="text-xs font-medium text-[#b91c1c] dark:text-[#f87171] hover:underline"
              >
                Compare all 7 jurisdictions →
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {brief.alerts.map((alert) => {
                const borderClass =
                  alert.severity === 'critical'
                    ? 'border-l-[#b91c1c] border-[#d6cfc3] dark:border-[#2c2c2c]'
                    : alert.severity === 'warning'
                    ? 'border-l-[#b07d2b] border-[#d6cfc3] dark:border-[#2c2c2c]'
                    : 'border-l-[#0f766e] border-[#d6cfc3] dark:border-[#2c2c2c]';
                return (
                  <div
                    key={alert.id}
                    className={`bg-[#f4f1ea] dark:bg-[#161616] border border-l-4 ${borderClass} rounded-md p-4 flex flex-col justify-between gap-3`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                        <span
                          className={
                            alert.severity === 'critical'
                              ? 'text-[#b91c1c] dark:text-[#f87171] font-semibold uppercase'
                              : alert.severity === 'warning'
                              ? 'text-[#9a6316] dark:text-[#fbbf24] font-semibold uppercase'
                              : 'text-[#0f766e] dark:text-[#34d399] font-semibold uppercase'
                          }
                        >
                          {alert.severity}
                        </span>
                        <span>{alert.metricTag}</span>
                      </div>
                      <div className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                        {alert.title}
                      </div>
                      <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                        {alert.detail}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateModule(alert.targetModule)}
                      className="self-start inline-flex items-center gap-1 text-xs font-medium text-[#b91c1c] dark:text-[#f87171] hover:underline"
                    >
                      {alert.actionLabel}
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        );
      }

      if (id === 'brief_budget') {
        return (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Deterministic Auto-Generated Audit Brief with Live Citations */}
            <section className="xl:col-span-6 bg-[#f4f1ea] dark:bg-[#161616] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-5">
              <div className="space-y-2.5 pb-4 border-b border-[#cfc8bc] dark:border-[#282828]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                    Deterministic Narrative Engine · Live Citations
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div
                      role="group"
                      aria-label="Audit Brief Audience Lens"
                      className="inline-flex items-center p-0.5 bg-[#e8e3dc] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded"
                    >
                      {(
                        [
                          ['consultant', 'Consultant'],
                          ['research', 'Academic'],
                          ['regulator', 'Regulator'],
                        ] as [AudienceLens, string][]
                      ).map(([lensId, label]) => (
                        <button
                          key={lensId}
                          type="button"
                          onClick={() => setLens(lensId)}
                          className={`px-2.5 py-1 text-[11px] font-medium rounded-xs whitespace-nowrap ${
                            lens === lensId
                              ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f]'
                              : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyBrief}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#faf7f1] dark:bg-[#202020] border border-[#cfc8bc] dark:border-[#323232] hover:border-[#b91c1c] rounded"
                    >
                      {copiedBrief ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0f766e]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy MD
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <h2 className="w-full font-editorial text-lg font-bold text-[#18181b] dark:text-[#f3f1ec]">
                  Auto-Generated Statutory Audit Brief
                </h2>
              </div>

              <div className="space-y-4">
                {brief.sections.map((sec) => (
                  <div key={sec.heading} className="space-y-1">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#18181b] dark:text-[#f3f1ec]">
                      {sec.heading}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-[#3f3a34] dark:text-[#c9c3b8] leading-relaxed">
                      {sec.body}
                    </p>
                  </div>
                ))}
              </div>

              {/* Live Statutory & Methodological Citations */}
              <div className="pt-4 border-t border-[#d6cfc3] dark:border-[#282828] space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                  Live Statutory &amp; Methodological Citations
                </div>
                <ol className="space-y-1.5 text-[11px] text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                  {brief.citations.map((c) => (
                    <li key={c.id} className="flex items-start gap-2">
                      <span className="font-mono font-semibold text-[#b91c1c] dark:text-[#f87171] shrink-0">
                        [{c.id}]
                      </span>
                      <span>
                        <strong className="text-[#18181b] dark:text-[#f3f1ec]">{c.label}:</strong>{' '}
                        {c.reference}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </section>

            {/* Interactive Multi-Site Remediation Budget Optimizer */}
            <section className="xl:col-span-6 bg-[#f4f1ea] dark:bg-[#161616] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-5">
              <div className="space-y-2.5 pb-4 border-b border-[#cfc8bc] dark:border-[#282828]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                    Portfolio Capital Allocation · {allSites.length} Sites Ranked by Marginal ROI/$
                  </div>
                  <div
                    role="group"
                    aria-label="Portfolio Allocation Priority"
                    className="inline-flex items-center p-0.5 bg-[#e8e3dc] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded shrink-0"
                  >
                    {(
                      [
                        ['balanced', 'Balanced'],
                        ['risk_first', 'Risk-First'],
                        ['cost_savings', 'Savings'],
                      ] as const
                    ).map(([mode, lbl]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setPriorityMode(mode)}
                        className={`px-2 py-1 text-[11px] font-medium rounded-xs whitespace-nowrap ${
                          priorityMode === mode
                            ? 'bg-[#b91c1c] text-white'
                            : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <h2 className="w-full font-editorial text-lg font-bold text-[#18181b] dark:text-[#f3f1ec]">
                  Interactive Multi-Site Remediation Budget Optimizer
                </h2>
              </div>

              {/* Budget & Carbon Price Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-baseline justify-between mb-1">
                    <label htmlFor="home-budget-cap" className="text-xs font-medium">
                      Capital Budget Envelope
                    </label>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#b91c1c] dark:text-[#f87171]">
                      ${budgetM.toFixed(2)}M
                    </span>
                  </div>
                  <input
                    id="home-budget-cap"
                    type="range"
                    min={0.5}
                    max={6.5}
                    step={0.1}
                    value={budgetM}
                    onChange={(e) => setBudgetM(parseFloat(e.target.value))}
                    className="sci-slider"
                  />
                </div>
                <div>
                  <div className="flex items-baseline justify-between mb-1">
                    <label htmlFor="home-carbon-price" className="text-xs font-medium">
                      Carbon Shadow Price
                    </label>
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      ${carbonPrice} / tCO₂e
                    </span>
                  </div>
                  <input
                    id="home-carbon-price"
                    type="range"
                    min={30}
                    max={220}
                    step={5}
                    value={carbonPrice}
                    onChange={(e) => setCarbonPrice(parseInt(e.target.value, 10))}
                    className="sci-slider"
                  />
                </div>
              </div>

              {/* Portfolio Totals Strip */}
              <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#d6cfc3] dark:border-[#282828] text-xs">
                <div>
                  <div className="text-[#645f57] dark:text-[#9c968d]">Sites Funded</div>
                  <div className="font-mono text-base font-semibold tabular-nums text-[#0f766e] dark:text-[#34d399]">
                    {budgetPlan.fundedCount} / {budgetPlan.totalSites}
                  </div>
                </div>
                <div>
                  <div className="text-[#645f57] dark:text-[#9c968d]">Disposal Savings</div>
                  <div className="font-mono text-base font-semibold tabular-nums">
                    ${(budgetPlan.totalSavingsAud / 1_000_000).toFixed(2)}M
                  </div>
                </div>
                <div>
                  <div className="text-[#645f57] dark:text-[#9c968d]">CO₂e Avoided</div>
                  <div className="font-mono text-base font-semibold tabular-nums">
                    {budgetPlan.totalCo2AvoidedTonnes.toFixed(0)} t
                  </div>
                </div>
              </div>

              {/* Interactive Clickable Capital-Efficiency Ranking Bars */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                  <span>Click any site row to open in Model C</span>
                  <span>
                    {hoveredBudgetRow
                      ? `${hoveredBudgetRow.site.code}: ROI ${hoveredBudgetRow.roiPerDollar.toFixed(
                          2
                        )}× · ${hoveredBudgetRow.avoidedCo2Tonnes.toFixed(0)}t CO₂e`
                      : `Remaining: $${(budgetPlan.remainingAud / 1000).toFixed(0)}k`}
                  </span>
                </div>

                <div className="space-y-1.5 max-h-[270px] overflow-y-auto pr-1">
                  {budgetPlan.rows.map((row) => {
                    const widthPct = Math.max(8, (row.directCostAud / maxCostInPlan) * 100);
                    return (
                      <button
                        key={row.site.id}
                        type="button"
                        onMouseEnter={() => setHoveredSiteCode(row.site.code)}
                        onMouseLeave={() => setHoveredSiteCode(null)}
                        onClick={() => onSelectSiteAndModule(row.site.id, 'cvar')}
                        className="w-full text-left p-2 rounded border border-transparent hover:border-[#cfc8bc] dark:hover:border-[#323232] hover:bg-[#faf7f1] dark:hover:bg-[#1d1d1d] flex items-center gap-3 text-xs"
                      >
                        <span
                          className={`font-mono text-[11px] font-semibold w-12 shrink-0 ${
                            row.funded
                              ? 'text-[#0f766e] dark:text-[#34d399]'
                              : 'text-[#716b63] dark:text-[#78716c]'
                          }`}
                        >
                          {row.site.code}
                        </span>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium text-[#18181b] dark:text-[#f3f1ec]">
                              {row.site.name}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums shrink-0 text-[#524d46] dark:text-[#a8a298]">
                              ${Math.round(row.directCostAud / 1000).toLocaleString()}k ·{' '}
                              {row.roiPerDollar.toFixed(2)}×
                            </span>
                          </div>
                          <div className="h-2 w-full bg-[#e2dcd2] dark:bg-[#242424] rounded-xs overflow-hidden">
                            <div
                              className="h-full rounded-xs"
                              style={{
                                width: `${widthPct}%`,
                                backgroundColor: row.funded ? '#0f766e' : '#94a3b8',
                                opacity: row.funded ? 0.92 : 0.45,
                              }}
                            />
                          </div>
                        </div>
                        <span className="font-mono text-[10px] uppercase tracking-wider w-14 text-right shrink-0">
                          {row.funded ? (
                            <span className="text-[#0f766e] dark:text-[#34d399] font-semibold">
                              Funded
                            </span>
                          ) : (
                            <span className="text-[#716b63] dark:text-[#78716c]">Defer</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        );
      }

      if (id === 'scorecard') {
        return (
          <section className="bg-[#f4f1ea] dark:bg-[#161616] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#cfc8bc] dark:border-[#282828]">
              <div>
                <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                  Portfolio Risk Matrix · {filteredScorecardRows.length} of {allSites.length} Sites Shown
                </div>
                <h2 className="font-editorial text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
                  Filterable &amp; Sortable Multi-Site Benchmark Scorecard
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#716b63] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={scorecardSearch}
                    onChange={(e) => setScorecardSearch(e.target.value)}
                    placeholder="Filter site, country, analyte..."
                    className="rounded border border-[#cfc8bc] dark:border-[#323232] bg-[#faf8f4] dark:bg-[#121212] pl-8 pr-2.5 py-1 text-xs text-[#18181b] dark:text-[#f3f1ec] w-48"
                  />
                </div>
                <div className="inline-flex items-center p-0.5 rounded border border-[#cfc8bc] dark:border-[#303030] bg-[#e8e3dc] dark:bg-[#111]">
                  {(
                    [
                      ['all', 'All'],
                      ['pfas', 'PFAS'],
                      ['solvents', 'Solvents/BTEX'],
                      ['metals', 'Metals/PAH'],
                    ] as const
                  ).map(([fam, lbl]) => (
                    <button
                      key={fam}
                      type="button"
                      onClick={() => setAnalyteFilter(fam)}
                      className={`px-2 py-0.5 text-[11px] font-medium rounded-xs whitespace-nowrap ${
                        analyteFilter === fam
                          ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f]'
                          : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Sort scorecard by metric"
                  value={sortKey}
                  onChange={(e) => setSortKey(e.target.value as ScorecardSortKey)}
                  className="rounded border border-[#cfc8bc] dark:border-[#323232] bg-[#faf8f4] dark:bg-[#121212] px-2 py-1 text-xs text-[#18181b] dark:text-[#f3f1ec]"
                >
                  <option value="exceedanceRatio">Sort: Exceedance Ratio</option>
                  <option value="directCost">Sort: Direct Cost</option>
                  <option value="cvar95">Sort: 95% CVaR</option>
                  <option value="arrivalYr">Sort: 50-Yr Arrival</option>
                  <option value="savingsPct">Sort: Reuse Savings %</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSortAsc((v) => !v)}
                  className="px-2 py-1 text-[11px] font-mono rounded border border-[#cfc8bc] dark:border-[#323232] bg-[#faf8f4] dark:bg-[#1a1a1a] hover:border-[#b91c1c]"
                  title="Toggle ascending/descending sort order"
                >
                  {sortAsc ? 'ASC ↑' : 'DESC ↓'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b-2 border-[#cfc8bc] dark:border-[#2e2e2e] text-left font-mono text-[10px] uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    <th className="py-2 pr-3">Site &amp; Country</th>
                    <th className="py-2 px-2">Analyte</th>
                    <th className="py-2 px-2">Rule Graph</th>
                    <th className="py-2 px-2 text-right">Peak / Trigger</th>
                    <th className="py-2 px-2 text-right">Direct Cost</th>
                    <th className="py-2 px-2 text-right">95% CVaR</th>
                    <th className="py-2 px-2 text-right">Savings</th>
                    <th className="py-2 pl-2 text-right">Arrival (yr)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2dcd2] dark:divide-[#242424]">
                  {filteredScorecardRows.map((row) => {
                    const isCurrent = row.site.id === site.id;
                    return (
                      <tr
                        key={row.site.id}
                        onClick={() => onSelectSiteAndModule(row.site.id, 'cvar')}
                        className={`cursor-pointer transition-colors ${
                          isCurrent
                            ? 'bg-[#e8e3dc]/80 dark:bg-[#222222]'
                            : 'hover:bg-[#faf8f4] dark:hover:bg-[#1d1d1d]'
                        }`}
                      >
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#b91c1c] dark:text-[#f87171]">
                              {row.site.code}
                            </span>
                            <span className="font-medium text-[#18181b] dark:text-[#f3f1ec] truncate max-w-[200px]">
                              {row.site.name}
                            </span>
                            {isCurrent && (
                              <span className="text-[9px] font-mono uppercase px-1 py-0.5 rounded bg-[#0f766e]/15 text-[#0f766e] dark:text-[#34d399]">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">
                            {row.site.country} · v={row.seepageMYr} m/yr
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-[#3f3a34] dark:text-[#c9c3b8]">
                          {row.site.analyte}
                        </td>
                        <td className="py-2.5 px-2 font-mono text-[11px] text-[#524d46] dark:text-[#a8a298]">
                          {row.jurisdiction.frameworkCode}
                        </td>
                        <td
                          className={`py-2.5 px-2 text-right font-mono tabular-nums font-semibold ${
                            row.exceedanceRatio >= 10
                              ? 'text-[#b91c1c] dark:text-[#f87171]'
                              : row.exceedanceRatio >= 2
                              ? 'text-[#9a6316] dark:text-[#fbbf24]'
                              : 'text-[#0f766e] dark:text-[#34d399]'
                          }`}
                        >
                          {row.exceedanceRatio.toFixed(1)}×
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                          {row.jurisdiction.currency}{' '}
                          {Math.round(row.directCost / 1000).toLocaleString()}k
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#9f1d35] dark:text-[#f87171]">
                          {row.jurisdiction.currency}{' '}
                          {Math.round(row.cvar95 / 1000).toLocaleString()}k
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#0f766e] dark:text-[#34d399]">
                          −{row.savingsPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                          {row.arrivalYr.toFixed(1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      }

      return (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
            Four Core Scientific Workflows
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(
              [
                {
                  id: 'econometrics' as ActiveModuleId,
                  icon: Scale,
                  kicker: 'Workflow 01 · Model A',
                  title: 'Compliance & ½-LOR Audit',
                  desc: 'Tobit Control-Function staggered DiD, placebo permutation test & Goodman-Bacon weights.',
                },
                {
                  id: 'spde' as ActiveModuleId,
                  icon: MapPin,
                  kicker: 'Workflow 02 · Model B',
                  title: 'SPDE Plume, Hydrograph & LTM',
                  desc: 'Variogram fitting, borehole stratigraphy logs, PRB barriers, and LTM well optimization.',
                },
                {
                  id: 'cvar' as ActiveModuleId,
                  icon: TrendingDown,
                  kicker: 'Workflow 03 · Model C & Atlas',
                  title: 'DRO-CVaR, NPV & Carbon Ledger',
                  desc: 'Wasserstein stockpile routing, 30-yr Scope 1–3 carbon NPV, EVSI & copula mixtures.',
                },
                {
                  id: 'twin' as ActiveModuleId,
                  icon: Compass,
                  kicker: 'Workflow 04 · Models D–E & Lab',
                  title: 'Causal CSM, Twin & Frontier',
                  desc: 'Custom DAG editor, 4-species reactive decay chain, Sobol indices & 3D plume.',
                },
              ] as const
            ).map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onNavigateModule(card.id)}
                  className="text-left p-5 rounded-md bg-[#f4f1ea] dark:bg-[#161616] border border-[#cfc8bc] dark:border-[#2a2a2a] hover:border-[#b91c1c] flex flex-col justify-between gap-3 group"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                      <span>{card.kicker}</span>
                      <Icon className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />
                    </div>
                    <div className="font-editorial text-base font-bold text-[#18181b] dark:text-[#f3f1ec]">
                      {card.title}
                    </div>
                    <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#b91c1c] dark:text-[#f87171]">
                    Open Workspace
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#645f57] dark:text-[#9c968d] pt-1">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e]" />
              100% deterministic cryptographic receipts · Offline-capable
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#1d4e89]" />
              Drop any lab CSV or .telluris.json bundle anywhere in the window
            </span>
          </div>
        </section>
      );
    };

    const visibleSections = layoutConfig.order.filter((id) => !layoutConfig.hidden.includes(id));

    return (
      <div className="space-y-7">
        {/* Executive Command Header & Quick-Launch Workflows */}
        <section className="bg-[#f4f1ea] dark:bg-[#161616] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 sm:p-7 space-y-6">
          <div className="space-y-4 pb-5 border-b border-[#cfc8bc] dark:border-[#282828]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-mono text-[#645f57] dark:text-[#9c968d]">
                Command Overview · {site.code} ({site.country}) · {jurisdiction.frameworkCode} ·{' '}
                {receipt}
              </div>

              {/* Customizable Dashboard Layout Controls */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div
                  role="group"
                  aria-label="Home Dashboard Layout Preset"
                  className="inline-flex items-center p-0.5 rounded border border-[#cfc8bc] dark:border-[#303030] bg-[#e8e3dc] dark:bg-[#111]"
                >
                  {(['consultant', 'regulator', 'academic'] as LayoutPresetId[]).map((pid) => (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => applyLayoutPreset(pid)}
                      className={`px-2 py-0.5 text-[11px] font-medium rounded-xs whitespace-nowrap ${
                        layoutConfig.preset === pid
                          ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f]'
                          : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                      }`}
                    >
                      {LAYOUT_PRESETS[pid].label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setCustomizeLayout((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border whitespace-nowrap ${
                    customizeLayout
                      ? 'bg-[#1d4e89] text-white border-[#1d4e89]'
                      : 'bg-[#faf7f1] dark:bg-[#202020] text-[#524d46] dark:text-[#a8a298] border-[#cfc8bc] dark:border-[#323232] hover:border-[#1d4e89]'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                  {customizeLayout ? 'Done Customizing' : 'Customize Layout'}
                </button>
              </div>
            </div>

            {/* Streamlined Quick-Launch Action Row (4 High-Signal Actions + More Tools) */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenWizard}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] rounded-md whitespace-nowrap shrink-0"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Decision Wizard
              </button>
              <button
                type="button"
                onClick={() => (onOpenFieldRisk ? onOpenFieldRisk() : onNavigateModule('field_risk'))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#faf7f1] dark:bg-[#202020] border border-[#cfc8bc] dark:border-[#323232] hover:border-[#0f766e] rounded-md whitespace-nowrap shrink-0"
              >
                <TrendingDown className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                Field &amp; Risk Hub
              </button>
              {onOpenPlaybooks && (
                <button
                  type="button"
                  onClick={onOpenPlaybooks}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#faf7f1] dark:bg-[#202020] border border-[#cfc8bc] dark:border-[#323232] hover:border-[#1d4e89] rounded-md whitespace-nowrap shrink-0"
                >
                  <Compass className="w-3.5 h-3.5 text-[#1d4e89] dark:text-[#60a5fa]" />
                  Playbooks &amp; Bookmarks
                </button>
              )}
              <button
                type="button"
                onClick={onOpenExportHub ?? onOpenOutputPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#faf7f1] dark:bg-[#202020] border border-[#cfc8bc] dark:border-[#323232] hover:border-[#0f766e] rounded-md whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                Export Hub
              </button>
              {onOpenToolsDrawer && (
                <button
                  type="button"
                  onClick={onOpenToolsDrawer}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#524d46] dark:text-[#c7c1b8] bg-transparent border border-dashed border-[#bfb8ab] dark:border-[#3a3a3a] hover:border-[#18181b] dark:hover:border-[#e5e2dc] hover:text-[#18181b] dark:hover:text-white rounded-md whitespace-nowrap shrink-0"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  More Tools
                </button>
              )}
            </div>

            {/* Pin-Your-Favorites Customizable Daily Tool Bar */}
            {onTriggerFavorite && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d] mr-1">
                    <Pin className="w-3 h-3 text-[#9f1d35] dark:text-[#f87171]" />
                    Pinned
                  </span>
                  {pinnedFavs.map((fid) => {
                    const meta = FAVORITE_CATALOG.find((c) => c.id === fid);
                    if (!meta) return null;
                    return (
                      <button
                        key={fid}
                        type="button"
                        onClick={() => onTriggerFavorite(fid)}
                        className="px-2.5 py-1 text-[11px] font-medium rounded border border-[#cfc8bc] dark:border-[#303030] bg-white dark:bg-[#1a1a1a] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#1d4e89] hover:text-[#1d4e89] dark:hover:text-[#93c5fd] transition-colors whitespace-nowrap"
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setEditingFavs((v) => !v)}
                    className="px-2 py-1 text-[10px] font-mono rounded border border-dashed border-[#bfb8ab] dark:border-[#3a3a3a] text-[#645f57] dark:text-[#a8a298] hover:border-[#18181b]"
                  >
                    {editingFavs ? 'Done' : '+ Pin Tools (max 6)'}
                  </button>
                </div>

                {editingFavs && (
                  <div className="p-2.5 rounded border border-[#d6d0c4] dark:border-[#2e2e2e] bg-[#faf8f4] dark:bg-[#1a1a1a] flex flex-wrap gap-1.5">
                    {FAVORITE_CATALOG.map((item) => {
                      const active = pinnedFavs.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleFavoritePin(item.id)}
                          className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                            active
                              ? 'bg-[#1d4e89] text-white border-[#1d4e89]'
                              : 'bg-white dark:bg-[#222] text-[#524d46] dark:text-[#a8a298] border-[#cfc8bc] dark:border-[#333]'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Active Site Closure Playbook & Sign-Off Progress Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#1a1a1a]">
              <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d] shrink-0">
                  Closure Playbook
                </span>
                <span className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec] truncate">
                  {activePlaybook.title}
                </span>
                <div className="flex items-center gap-2 min-w-[140px]">
                  <div className="w-28 h-1.5 rounded-full bg-[#e2dcd2] dark:bg-[#2c2c2c] overflow-hidden">
                    <div
                      className="h-full bg-[#0f766e] dark:bg-[#34d399] transition-all"
                      style={{ width: `${playbookStats.pct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[#524d46] dark:text-[#a8a298]">
                    {playbookStats.completed}/{playbookStats.total} ({playbookStats.pct}%)
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {onOpenReviewLog && (
                  <button
                    type="button"
                    onClick={onOpenReviewLog}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-[#524d46] dark:text-[#a8a298] hover:text-[#0f766e] dark:hover:text-[#34d399] whitespace-nowrap"
                  >
                    <CheckSquare className="w-3 h-3" />
                    Sign-Offs {approvalSummary.approvedCount}/{approvalSummary.totalModules}
                  </button>
                )}
                {onOpenPlaybooks && (
                  <button
                    type="button"
                    onClick={onOpenPlaybooks}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0f766e] dark:text-[#34d399] border border-[#0f766e]/40 hover:border-[#0f766e] rounded whitespace-nowrap"
                  >
                    Continue Playbook <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Live Geochemistry, Sustainability & Field Deliverables Summary Strip */}
            {(onOpenGeochemGsr || onOpenFieldDeliverables) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenGeochemGsr?.('domenico')}
                  className="text-left px-3 py-2.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#1a1a1a] hover:border-[#0f766e] dark:hover:border-[#34d399] transition-colors group"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    <span>Domenico 3D Plume</span>
                    <ArrowRight className="w-3 h-3 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="font-mono text-sm font-bold text-[#18181b] dark:text-[#f3f1ec] tabular-nums">
                      {coupledPlumeLengthM !== null
                        ? `${coupledPlumeLengthM.toFixed(0)} m`
                        : `${Math.round(site.groundTruth.seepageVelocityMYr * 8)} m`}
                    </span>
                    <span className="text-[10px] font-mono text-[#0f766e] dark:text-[#34d399]">
                      {coupledPlumeLengthM !== null ? 'Coupled' : 'Baseline'}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#645f57] dark:text-[#9c968d] truncate">
                    3D dispersion · Bateman PCE→VC · Piper/Redox
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenGeochemGsr?.('gradient')}
                  className="text-left px-3 py-2.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#1a1a1a] hover:border-[#1d4e89] dark:hover:border-[#60a5fa] transition-colors group"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    <span>Hydraulic Gradient (OLS)</span>
                    <Compass className="w-3 h-3 text-[#1d4e89] dark:text-[#60a5fa]" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="font-mono text-sm font-bold text-[#18181b] dark:text-[#f3f1ec] tabular-nums">
                      {coupledGradient
                        ? `i = ${coupledGradient.gradientI.toFixed(4)}`
                        : 'i = 0.0082'}
                    </span>
                    <span className="text-[10px] font-mono text-[#1d4e89] dark:text-[#93c5fd]">
                      {coupledGradient
                        ? `${coupledGradient.bearingDeg.toFixed(0)}° ${coupledGradient.compass}`
                        : '124° SE'}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#645f57] dark:text-[#9c968d] truncate">
                    Potentiometric contours → P&amp;T, SSL/DAF &amp; CSM
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenGeochemGsr?.(coupledLtmo ? 'ltmo' : 'gsr')}
                  className="text-left px-3 py-2.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#1a1a1a] hover:border-[#0f766e] dark:hover:border-[#34d399] transition-colors group"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    <span>GSR Carbon &amp; LTMO</span>
                    <TrendingDown className="w-3 h-3 text-[#0f766e] dark:text-[#34d399]" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-sm font-bold text-[#18181b] dark:text-[#f3f1ec] tabular-nums">
                      {coupledGsr ? `${coupledGsr.totalTco2e.toFixed(0)} tCO₂e` : 'Scope 1–3'}
                    </span>
                    <span className="text-[10px] font-mono text-[#0f766e] dark:text-[#34d399] tabular-nums">
                      {coupledLtmo
                        ? `-${jurisdiction.currency} ${(coupledLtmo.tenYrSavings / 1000).toFixed(0)}k`
                        : 'MAROS Opt.'}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#645f57] dark:text-[#9c968d] truncate">
                    ASTM E2893 carbon · LOO redundancy · ERA HC5
                  </div>
                </button>

                <div className="px-3 py-2.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#1a1a1a] flex flex-col justify-between gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    <span>Field Deliverables &amp; CSV</span>
                    <Layers className="w-3 h-3 text-[#9f1d35] dark:text-[#f87171]" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenFieldDeliverables?.('borehole_log')}
                      className="px-2 py-0.5 text-[10px] font-semibold rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#0f766e]"
                    >
                      USCS Log
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenFieldDeliverables?.('hydrograph')}
                      className="px-2 py-0.5 text-[10px] font-semibold rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#1d4e89]"
                    >
                      Hydrograph
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenFieldDeliverables?.('calc_brief')}
                      className="px-2 py-0.5 text-[10px] font-semibold rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#9f1d35] dark:text-[#f87171] hover:border-[#9f1d35]"
                    >
                      PE PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenFieldDeliverables?.('batch_drop')}
                      className="px-2 py-0.5 text-[10px] font-semibold rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#0f766e] dark:text-[#34d399] hover:border-[#0f766e]"
                    >
                      Batch CSV
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Live Subsurface 3D, 2D Flow & Executive Closure Summary Strip */}
            {(onOpenSubsurface3d || onOpenExecutiveClosure) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenSubsurface3d?.('flow_2d')}
                  className="text-left px-3 py-2.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#1a1a1a] hover:border-[#1d4e89] dark:hover:border-[#60a5fa] transition-colors group"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    <span>2D Flow &amp; Mass Flux</span>
                    <ArrowRight className="w-3 h-3 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-sm font-bold text-[#18181b] dark:text-[#f3f1ec] tabular-nums">
                      {coupledCapturePct !== null ? `${coupledCapturePct.toFixed(1)}% Cap` : '89.4% Cap'}
                    </span>
                    <span className="text-[10px] font-mono text-[#1d4e89] dark:text-[#93c5fd]">
                      {coupledMassDischargeGDay !== null ? `${coupledMassDischargeGDay.toFixed(1)} g/d` : 'SAFF/SCWO'}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#645f57] dark:text-[#9c968d] truncate">
                    SOR wells &amp; slurry wall · Dewatering · LandGEM
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenSubsurface3d?.('block_3d')}
                  className="text-left px-3 py-2.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#1a1a1a] hover:border-[#9f1d35] dark:hover:border-[#f87171] transition-colors group"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    <span>3D Block &amp; Voronoi</span>
                    <Layers className="w-3 h-3 text-[#9f1d35] dark:text-[#f87171]" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-sm font-bold text-[#18181b] dark:text-[#f3f1ec]">
                      Orbit 3D
                    </span>
                    <span className="text-[10px] font-mono text-[#9f1d35] dark:text-[#f87171]">
                      A–A′ Slice
                    </span>
                  </div>
                  <div className="text-[10px] text-[#645f57] dark:text-[#9c968d] truncate">
                    USCS block cutaway · Voronoi Thiessen mass kg
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenExecutiveClosure?.('liability')}
                  className="text-left px-3 py-2.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#1a1a1a] hover:border-[#0f766e] dark:hover:border-[#34d399] transition-colors group"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    <span>ASTM E2137 &amp; CPM</span>
                    <Scale className="w-3 h-3 text-[#0f766e] dark:text-[#34d399]" />
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-sm font-bold text-[#18181b] dark:text-[#f3f1ec] tabular-nums">
                      {coupledLiabilityP80K !== null
                        ? `${jurisdiction.currency} ${Math.round(coupledLiabilityP80K)}k P80`
                        : 'Monte Carlo P80'}
                    </span>
                    <span className="text-[10px] font-mono text-[#0f766e] dark:text-[#34d399]">
                      {coupledScheduleMo !== null ? `${coupledScheduleMo} mo` : '38 mo CPM'}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#645f57] dark:text-[#9c968d] truncate">
                    ARO NPV reserve · 3-bid leveling · VISL &amp; OSHA
                  </div>
                </button>

                <div className="px-3 py-2.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#1a1a1a] flex flex-col justify-between gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    <span>Closure &amp; Plates</span>
                    <ClipboardList className="w-3 h-3 text-[#1d4e89] dark:text-[#60a5fa]" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenExecutiveClosure?.('visl')}
                      className="px-2 py-0.5 text-[10px] font-semibold rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#b91c1c]"
                    >
                      VISL/OSHA
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenExecutiveClosure?.('audit_tracker')}
                      className="px-2 py-0.5 text-[10px] font-semibold rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#0f766e] dark:text-[#34d399] hover:border-[#0f766e]"
                    >
                      Audit Log
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenExecutiveClosure?.('tradeoff')}
                      className="px-2 py-0.5 text-[10px] font-semibold rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#1d4e89] dark:text-[#93c5fd] hover:border-[#1d4e89]"
                    >
                      Tornado
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenExecutiveClosure?.('plate_composer')}
                      className="px-2 py-0.5 text-[10px] font-semibold rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#9f1d35] dark:text-[#f87171] hover:border-[#9f1d35]"
                    >
                      300-DPI
                    </button>
                  </div>
                </div>
              </div>
            )}

            {layoutConfig.hidden.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                <span className="font-mono text-[#645f57] dark:text-[#9c968d]">Hidden panels:</span>
                {layoutConfig.hidden.map((hid) => (
                  <button
                    key={hid}
                    type="button"
                    onClick={() => toggleSectionHidden(hid)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1c1c1c] text-[#1d4e89] dark:text-[#93c5fd] hover:border-[#1d4e89]"
                  >
                    <Eye className="w-3 h-3" />
                    Show {SECTION_LABELS[hid]}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <h1 className="w-full font-editorial text-2xl sm:text-3xl font-bold text-[#18181b] dark:text-[#f3f1ec] tracking-tight leading-tight">
                {site.name}
              </h1>
              <p className="text-sm text-[#524d46] dark:text-[#a8a298] leading-relaxed max-w-4xl">
                {brief.verdict}
              </p>
            </div>
          </div>

          {/* 4-Column Primary KPI Strip with Live f(x) Formula & Input Inspector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
            <div className="space-y-1.5">
              <FormulaInspectorCard
                label="Direct Disposal Cost"
                value={`${cur} ${Math.round(summary.cvar.currentNode.directCostAud).toLocaleString()}`}
                sublabel={`−${summary.cvar.savingsPct.toFixed(1)}% vs all-landfill · ${divertedPct.toFixed(0)}% diverted`}
                formulaExpr="C_dir = c_reuse·V_r + c_enc·V_e + c_lf·V_lf"
                inputs={[
                  { symbol: 'V_r', label: 'Beneficial Reuse', value: `${summary.cvar.currentNode.volReuseM3.toFixed(0)} m³` },
                  { symbol: 'V_e', label: 'Encapsulated Fill', value: `${summary.cvar.currentNode.volEncapM3.toFixed(0)} m³` },
                  { symbol: 'V_lf', label: 'Hazardous Landfill', value: `${summary.cvar.currentNode.volLandfillM3.toFixed(0)} m³` },
                  { symbol: 'C_0', label: 'All-Landfill Baseline', value: `${cur} ${Math.round(summary.cvar.naiveLandfillCostAud).toLocaleString()}` },
                ]}
                sensitivityDriver="Landfill gate levy & reuse blend ceiling"
                sourceModel="Model C · DRO-CVaR LP"
              />
              <button
                type="button"
                onClick={() => onNavigateModule('cvar')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0f766e] dark:text-[#34d399] hover:underline px-1"
              >
                Open Model C Reuse LP <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-1.5">
              <FormulaInspectorCard
                label="95% Tail CVaR Clawback"
                value={`${cur} ${Math.round(summary.cvar.currentNode.cvarAud).toLocaleString()}`}
                sublabel={`Net EVSI +${cur} ${Math.round(summary.evsi.maxNetEvsiAud).toLocaleString()} (+${summary.evsi.optimalExtraSamples} samples)`}
                valueClassName="text-[#9f1d35] dark:text-[#f87171]"
                formulaExpr="CVaR_0.95 = inf_η { η + (1−α)⁻¹ E[(L(x,ξ)−η)₊] } + ε‖x‖"
                inputs={[
                  { symbol: 'α', label: 'Tail Confidence', value: '95.0%' },
                  { symbol: 'P_stat', label: 'Statutory Penalty Cap', value: `${cur} ${jurisdiction.statutoryPenaltyK}k` },
                  { symbol: 'EVSI', label: 'Optimal Infill Net Gain', value: `+${cur} ${Math.round(summary.evsi.maxNetEvsiAud).toLocaleString()}` },
                  { symbol: 'f_LOR', label: 'Left-Censored Share', value: `${(summary.cvar.censoringRate * 100).toFixed(0)}%` },
                ]}
                sensitivityDriver="Wasserstein radius ε & <LOR posterior tail"
                sourceModel="Model C · Tobit-DRO"
              />
              <button
                type="button"
                onClick={() => onNavigateModule('cvar')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9f1d35] dark:text-[#f87171] hover:underline px-1"
              >
                Inspect Frontier &amp; EVSI <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-1.5">
              <FormulaInspectorCard
                label="Causal Notice ATT (Model A)"
                value={`${postAttVal.toFixed(3)} log`}
                sublabel={`${(summary.cvar.censoringRate * 100).toFixed(0)}% <LOR · Tobit-CF bias-corrected`}
                valueClassName="text-[#1d4e89] dark:text-[#60a5fa]"
                formulaExpr="ATT_CF = E[Y_it(1) − Y_it(0) | D_i=1, v̂_it, Y* > LOR]"
                inputs={[
                  { symbol: 'ATT', label: 'Tobit-CF Post-Notice', value: `${postAttVal.toFixed(3)} log` },
                  { symbol: 'θ*', label: 'Ground-Truth ATT', value: `${site.groundTruth.truePostSmnAtt.toFixed(3)} log` },
                  { symbol: 'f_LOR', label: 'Censoring Rate', value: `${(summary.cvar.censoringRate * 100).toFixed(0)}%` },
                  { symbol: 'Inst', label: 'Notice Instrument', value: jurisdiction.frameworkCode },
                ]}
                sensitivityDriver="Lab LOR step-change & selection ρ"
                sourceModel="Model A · Staggered DiD"
              />
              <button
                type="button"
                onClick={() => onNavigateModule('econometrics')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1d4e89] dark:text-[#60a5fa] hover:underline px-1"
              >
                Open Model A Event Study <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-1.5">
              <FormulaInspectorCard
                label="50-Yr Receptor Arrival (Model E)"
                value={
                  summary.twin.medianArrivalYr && summary.twin.medianArrivalYr > 0
                    ? `${summary.twin.medianArrivalYr.toFixed(1)} yr`
                    : '> 50 yr'
                }
                sublabel={`GW trigger ${gwTrigger.toFixed(3)} ${site.gwUnit} · ${site.wells.length} bores`}
                formulaExpr="C(x,t) = ½ C₀·erfc((R·x − v·t) / 2√(D_L·R·t))·e^(−λt)"
                inputs={[
                  { symbol: 'v', label: 'Darcy Seepage Velocity', value: `${site.groundTruth.seepageVelocityMYr} m/yr` },
                  { symbol: 'C_trig', label: 'GW Action Criterion', value: `${gwTrigger.toFixed(3)} ${site.gwUnit}` },
                  { symbol: 't_0', label: 'Baseline Arrival', value: `${site.groundTruth.medianArrivalYrBaseline} yr` },
                  { symbol: 'N_w', label: 'Calibrated Bores', value: `${site.wells.length} wells` },
                ]}
                sensitivityDriver="Recharge anomaly ΔP & cutoff year"
                sourceModel="Model E · 50-Yr Twin"
              />
              <button
                type="button"
                onClick={() => onNavigateModule('twin')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9a7332] hover:underline px-1"
              >
                Open Model E Digital Twin <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </section>

        {/* Customizable Ordered Dashboard Sections */}
        {visibleSections.map((secId, idx) => (
          <div key={secId}>
            {renderSectionControls(secId, idx, visibleSections.length)}
            {renderSectionBody(secId)}
          </div>
        ))}
      </div>
    );
  }
);

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  Bookmark,
  BookOpenCheck,
  Calculator,
  CheckSquare,
  ClipboardList,
  ClipboardPen,
  Clock,
  Cloud,
  Columns2,
  Compass,
  Database,
  Download,
  Eye,
  FileCheck2,
  FileCode2,
  FileSpreadsheet,
  FlaskConical,
  GitCompare,
  Globe2,
  HeartPulse,
  History,
  Keyboard,
  Link2,
  Package,
  Search,
  ShieldCheck,
  TrendingDown,
  Wand2,
  X,
} from 'lucide-react';

const RECENT_TOOLS_KEY = 'telluris_recent_tools_v1';

export interface ToolActionItem {
  id: string;
  label: string;
  description: string;
  category:
    | 'Risk & Field Ops'
    | 'Intake & QA/QC'
    | 'Analysis & Stress-Tests'
    | 'Governance & Exports'
    | 'Workspace & Tours';
  keywords: string;
  shortcut?: string;
  badge?: string;
  statusTag?: string;
  icon: React.ReactNode;
  onTrigger: () => void;
}

interface ToolsDrawerModalProps {
  open: boolean;
  onClose: () => void;
  isClientBriefing: boolean;
  showDiffBar: boolean;
  isSignedIn: boolean;
  onOpenFieldRisk?: () => void;
  onOpenFieldPad?: () => void;
  onOpenPlaybooks?: () => void;
  onOpenBookmarks?: () => void;
  onDownloadFullAuditZip?: () => void;
  onOpenHhraMcda: () => void;
  onOpenFieldOps: () => void;
  onOpenReviewLog: () => void;
  onOpenWizard: () => void;
  onOpenLabQa: () => void;
  onOpenSiteTimeline: () => void;
  onOpenSplitCompare: () => void;
  onOpenStressLab: () => void;
  onOpenCustomData: () => void;
  onOpenMatrixStudio: () => void;
  onOpenQuickCalc: () => void;
  onOpenParity: () => void;
  onOpenUnifiedExport: () => void;
  onOpenOutputPublish: () => void;
  onToggleClientBriefing: () => void;
  onOpenCloudWorkspaces: () => void;
  onToggleDiffBar: () => void;
  onCopyPermalink: () => void;
  onOpenShortcuts: () => void;
  onOpenSpotlightTour: () => void;
  onOpenTechnicalTour: () => void;
  onExportOverleafKit: () => void;
}

function loadRecentToolIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_TOOLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string').slice(0, 5);
  } catch {
    return [];
  }
}

function saveRecentToolId(id: string): string[] {
  const prev = loadRecentToolIds().filter((x) => x !== id);
  const next = [id, ...prev].slice(0, 5);
  try {
    localStorage.setItem(RECENT_TOOLS_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

const CATEGORY_ORDER: ToolActionItem['category'][] = [
  'Risk & Field Ops',
  'Intake & QA/QC',
  'Analysis & Stress-Tests',
  'Governance & Exports',
  'Workspace & Tours',
];

export const ToolsDrawerModal: React.FC<ToolsDrawerModalProps> = ({
  open,
  onClose,
  isClientBriefing,
  showDiffBar,
  isSignedIn,
  onOpenFieldRisk,
  onOpenFieldPad,
  onOpenPlaybooks,
  onOpenBookmarks,
  onDownloadFullAuditZip,
  onOpenHhraMcda,
  onOpenFieldOps,
  onOpenReviewLog,
  onOpenWizard,
  onOpenLabQa,
  onOpenSiteTimeline,
  onOpenSplitCompare,
  onOpenStressLab,
  onOpenCustomData,
  onOpenMatrixStudio,
  onOpenQuickCalc,
  onOpenParity,
  onOpenUnifiedExport,
  onOpenOutputPublish,
  onToggleClientBriefing,
  onOpenCloudWorkspaces,
  onToggleDiffBar,
  onCopyPermalink,
  onOpenShortcuts,
  onOpenSpotlightTour,
  onOpenTechnicalTour,
  onExportOverleafKit,
}) => {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'All' | ToolActionItem['category']>('All');
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentToolIds());
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setRecentIds(loadRecentToolIds());
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const tools = useMemo<ToolActionItem[]>(
    () => [
      ...(onOpenFieldRisk
        ? [
            {
              id: 'field-risk-hub',
              label: 'Field & Risk Hub (MNA, Redox, ERA, Gantt)',
              description:
                'Mann-Kendall attenuation trends, Stiff redox chemistry, surface-water ERA dilution & 5-phase Gantt NPV.',
              category: 'Risk & Field Ops' as const,
              keywords:
                'mna mann kendall theil sen redox stiff geochemistry era ecological mixing zone gantt schedule npv',
              badge: 'NEW',
              icon: <TrendingDown className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
              onTrigger: onOpenFieldRisk,
            },
          ]
        : []),
      ...(onOpenFieldPad
        ? [
            {
              id: 'field-bore-pad',
              label: 'Field Borehole Logging Pad',
              description:
                'Record live well DTW, pH, EC, DO, ORP & concentration readings with instant redox alerts & CSV export.',
              category: 'Risk & Field Ops' as const,
              keywords: 'field borehole log pad sonde dtw ph ec do orp well measurement tablet csv',
              badge: 'NEW',
              icon: <ClipboardPen className="w-4 h-4 text-[#1d4e89] dark:text-[#60a5fa]" />,
              onTrigger: onOpenFieldPad,
            },
          ]
        : []),
      {
        id: 'hhra-mcda',
        label: 'HHRA & Remedy MCDA Studio',
        description:
          'Johnson-Ettinger vapor intrusion risk (HQ, HI, ELCR) & 5-remedy weighted trade-off matrix.',
        category: 'Risk & Field Ops',
        keywords:
          'hhra vapor intrusion johnson ettinger cancer elcr mcda remediation prb isco pump treat mna',
        icon: <HeartPulse className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />,
        onTrigger: onOpenHhraMcda,
      },
      {
        id: 'field-ops-coc',
        label: 'Sampling Calendar & CoC Planner',
        description:
          'LTM-optimized quarterly well schedule, bottle/QA counts, and direct vector Chain-of-Custody PDF.',
        category: 'Risk & Field Ops',
        keywords: 'coc chain of custody lab dispatch sampling quarterly ltm bore schedule field bottles pdf',
        icon: <ClipboardList className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
        onTrigger: onOpenFieldOps,
      },
      ...(onOpenPlaybooks
        ? [
            {
              id: 'closure-playbooks',
              label: 'Site Closure Playbooks',
              description:
                'Role-based 6-step deterministic workflows with persisted checklist progress and 1-click module links.',
              category: 'Governance & Exports' as const,
              keywords: 'playbook workflow closure checklist guide auditor consultant mna steps',
              badge: 'NEW',
              icon: <Compass className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />,
              onTrigger: onOpenPlaybooks,
            },
          ]
        : []),
      ...(onOpenBookmarks
        ? [
            {
              id: 'scenario-bookmarks',
              label: 'Named Scenario Bookmarks',
              description:
                'Save, rename, and 1-click restore custom site/jurisdiction/parameter bookmarks offline.',
              category: 'Workspace & Tours' as const,
              keywords: 'bookmark saved scenario snapshot preset restore favorite',
              badge: 'NEW',
              icon: <Bookmark className="w-4 h-4 text-[#9a7332]" />,
              onTrigger: onOpenBookmarks,
            },
          ]
        : []),
      ...(onDownloadFullAuditZip
        ? [
            {
              id: 'full-audit-zip',
              label: 'Download Full Statutory Audit Bundle (.zip)',
              description:
                'One-click archive combining Audit PDF, 4-sheet Excel, GIS GeoJSON, CoC PDF, Review Log & Field Logs.',
              category: 'Governance & Exports' as const,
              keywords: 'full audit bundle zip package all deliverables pdf excel geojson coc archive',
              badge: 'ZIP',
              icon: <Archive className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
              onTrigger: onDownloadFullAuditZip,
            },
          ]
        : []),
      {
        id: 'review-log',
        label: 'Module Reviewer Approval Log',
        description:
          'Track Draft / Reviewed / Approved status and timestamped reviewer sign-off notes per model.',
        category: 'Governance & Exports',
        keywords: 'review approval signoff audit log comment qa peer draft approved',
        icon: <CheckSquare className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
        onTrigger: onOpenReviewLog,
      },
      {
        id: 'guided-wizard',
        label: 'Guided Compliance Decision Wizard',
        description:
          '4-step intake for site, <LOR lab readings, stockpile volume, and tailored statutory plan.',
        category: 'Intake & QA/QC',
        keywords: 'wizard guided intake onboarding decision compliance',
        icon: <Wand2 className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />,
        onTrigger: onOpenWizard,
      },
      {
        id: 'lab-qa',
        label: 'Lab EDD CSV Validator & QA/QC',
        description:
          '6-point analytical screening for LOR shifts, unit traps, duplicate RPDs, and NATA/USEPA CSVs.',
        category: 'Intake & QA/QC',
        keywords: 'csv upload import lab edd validator qaqc analytical samples mdl rpd',
        icon: <FlaskConical className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
        onTrigger: onOpenLabQa,
      },
      {
        id: 'site-timeline',
        label: 'Multi-Round Site Timeline & Trail',
        description:
          'Compare historical sampling rounds (Q1–Q4+) with plume trajectory deltas and round notes.',
        category: 'Intake & QA/QC',
        keywords: 'timeline rounds historical monitoring quarterly trend trail',
        icon: <History className="w-4 h-4 text-[#7a1632] dark:text-[#f87171]" />,
        onTrigger: onOpenSiteTimeline,
      },
      {
        id: 'split-compare',
        label: 'Split-Screen Site Comparison',
        description:
          'Benchmark two sites or regulatory rule graphs side-by-side with live cost & CVaR deltas.',
        category: 'Intake & QA/QC',
        keywords: 'compare split benchmark portfolio delta two sites jurisdiction',
        icon: <Columns2 className="w-4 h-4 text-[#1d4e89] dark:text-[#60a5fa]" />,
        onTrigger: onOpenSplitCompare,
      },
      {
        id: 'stress-lab',
        label: 'Stress Lab (Sobol & Monte Carlo)',
        description:
          'OAT Sobol tornado sensitivity, 400-draw Monte Carlo envelopes, and 50-year climate shocks.',
        category: 'Analysis & Stress-Tests',
        keywords: 'stress lab sobol tornado monte carlo sensitivity climate shock',
        icon: <Activity className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />,
        onTrigger: onOpenStressLab,
      },
      {
        id: 'custom-data',
        label: 'Custom Data & Rule Graph Studio',
        description:
          'Create private sites, import groundwater time-series CSVs, and define custom jurisdictions.',
        category: 'Analysis & Stress-Tests',
        keywords: 'custom site data rule graph jurisdiction borehole create edit',
        icon: <Database className="w-4 h-4 text-[#1d4e89] dark:text-[#60a5fa]" />,
        onTrigger: onOpenCustomData,
      },
      {
        id: 'matrix-studio',
        label: '7-Jurisdiction Matrix & Batch CSV',
        description:
          'Screen a site across all 7+ statutory rule graphs simultaneously, rank batch CSVs & firm presets.',
        category: 'Analysis & Stress-Tests',
        keywords: 'matrix jurisdiction 7 batch csv portfolio ranker firm template preset',
        icon: <Globe2 className="w-4 h-4 text-[#9a7332]" />,
        onTrigger: onOpenMatrixStudio,
      },
      {
        id: 'quick-calc',
        label: '30-Sec ½-LOR Bias Scorecard',
        description:
          'Paste raw lab readings to quantify left-censored ½-LOR substitution bias & reuse savings.',
        category: 'Analysis & Stress-Tests',
        keywords: 'calculator lor half bias scorecard tobit censoring quick',
        icon: <Calculator className="w-4 h-4 text-[#9a7332]" />,
        onTrigger: onOpenQuickCalc,
      },
      {
        id: 'parity-validation',
        label: 'Cross-Lang Parity & Validation',
        description:
          'Live TS · Python · R · Rust/WASM parity vectors and Helsel NADA2 / US EPA empirical checks.',
        category: 'Analysis & Stress-Tests',
        keywords: 'parity validation verification python r rust wasm nada2 epa benchmark',
        icon: <ShieldCheck className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
        onTrigger: onOpenParity,
      },
      {
        id: 'unified-export',
        label: 'Unified Export Hub (.xls / PDF / GIS)',
        description:
          'Download 4-sheet Financial/Carbon Excel ledger, branded Audit PDF, GeoJSON, and JSON bundles.',
        category: 'Governance & Exports',
        keywords: 'export hub pdf excel xls geojson csv json latex download bundle',
        icon: <Package className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
        onTrigger: onOpenUnifiedExport,
      },
      {
        id: 'output-publish',
        label: 'Audit PDF, Paper Mode & Deck',
        description:
          'Configure watermark, confidentiality banner, firm branding, sign-off checklist & 6-slide deck.',
        category: 'Governance & Exports',
        keywords: 'publish dossier pdf watermark confidentiality branding paper mode deck slides',
        icon: <FileCheck2 className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
        onTrigger: onOpenOutputPublish,
      },
      {
        id: 'overleaf-kit',
        label: 'Overleaf / Zenodo LaTeX Kit (.zip)',
        description:
          'Generate journal-ready main.tex, booktabs tables, BibTeX references, Python/R scripts & audit JSON.',
        category: 'Governance & Exports',
        keywords: 'overleaf zenodo latex tex paper manuscript bibtex zip',
        icon: <FileCode2 className="w-4 h-4 text-[#1d4e89] dark:text-[#60a5fa]" />,
        onTrigger: onExportOverleafKit,
      },
      {
        id: 'client-briefing',
        label: 'Client Read-Only Briefing Mode',
        description:
          'Present firm-branded executive view with pinned callout notes and shareable read-only link.',
        category: 'Workspace & Tours',
        keywords: 'client briefing readonly presentation callouts board executive',
        statusTag: isClientBriefing ? 'ON' : 'OFF',
        icon: <Eye className="w-4 h-4 text-[#9a6316]" />,
        onTrigger: onToggleClientBriefing,
      },
      {
        id: 'cloud-workspaces',
        label: isSignedIn ? 'Cloud Dossiers & Sync' : 'Cloud Save & Sync',
        description:
          'Save Firestore scenario dossiers, sync firm branding/timelines, and export comparison tables.',
        category: 'Workspace & Tours',
        keywords: 'cloud firebase firestore save sync dossier workspace',
        icon: <Cloud className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
        onTrigger: onOpenCloudWorkspaces,
      },
      {
        id: 'diff-bar',
        label: 'Scenario A/B Comparison Bar',
        description:
          'Pin a baseline snapshot at the top of the workspace to watch live cost/CVaR/ATT deltas.',
        category: 'Workspace & Tours',
        keywords: 'diff comparison bar ab scenario delta snapshot',
        statusTag: showDiffBar ? 'ON' : 'OFF',
        icon: <GitCompare className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
        onTrigger: onToggleDiffBar,
      },
      {
        id: 'copy-permalink',
        label: 'Copy Branded Scenario Link',
        description:
          'Encode active site, rule graph, preset, branding, and callouts into a reproducible URL.',
        category: 'Workspace & Tours',
        keywords: 'permalink share link url reproduce state hash',
        icon: <Link2 className="w-4 h-4 text-[#524d46] dark:text-[#a8a298]" />,
        onTrigger: onCopyPermalink,
      },
      {
        id: 'keyboard-shortcuts',
        label: 'Keyboard Shortcuts Reference',
        description: 'View single-key module navigation, Cmd+K palette, Undo/Redo, and export hotkeys.',
        category: 'Workspace & Tours',
        keywords: 'keyboard shortcuts hotkeys help keys',
        shortcut: '?',
        icon: <Keyboard className="w-4 h-4 text-[#524d46] dark:text-[#a8a298]" />,
        onTrigger: onOpenShortcuts,
      },
      {
        id: 'spotlight-tour',
        label: 'Quick Interactive Walkthrough',
        description: 'Guided UI spotlight tour highlighting the main workbench controls and modules.',
        category: 'Workspace & Tours',
        keywords: 'walkthrough tour spotlight onboarding guide',
        icon: <Compass className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
        onTrigger: onOpenSpotlightTour,
      },
      {
        id: 'technical-tour',
        label: '3-Minute Technical Referee Tour',
        description:
          '5-step peer-review tour across censoring bias recovery, DRO-CVaR, SPDE, and 50-year Twin.',
        category: 'Workspace & Tours',
        keywords: 'referee peer review technical tour 3 minute walkthrough',
        icon: <BookOpenCheck className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />,
        onTrigger: onOpenTechnicalTour,
      },
    ],
    [
      isClientBriefing,
      showDiffBar,
      isSignedIn,
      onOpenFieldRisk,
      onOpenFieldPad,
      onOpenPlaybooks,
      onOpenBookmarks,
      onDownloadFullAuditZip,
      onOpenHhraMcda,
      onOpenFieldOps,
      onOpenReviewLog,
      onOpenWizard,
      onOpenLabQa,
      onOpenSiteTimeline,
      onOpenSplitCompare,
      onOpenStressLab,
      onOpenCustomData,
      onOpenMatrixStudio,
      onOpenQuickCalc,
      onOpenParity,
      onOpenUnifiedExport,
      onOpenOutputPublish,
      onExportOverleafKit,
      onToggleClientBriefing,
      onOpenCloudWorkspaces,
      onToggleDiffBar,
      onCopyPermalink,
      onOpenShortcuts,
      onOpenSpotlightTour,
      onOpenTechnicalTour,
    ]
  );

  const handleSelectTool = (tool: ToolActionItem) => {
    setRecentIds(saveRecentToolId(tool.id));
    onClose();
    tool.onTrigger();
  };

  const recentTools = useMemo(() => {
    return recentIds
      .map((id) => tools.find((t) => t.id === id))
      .filter((t): t is ToolActionItem => Boolean(t));
  }, [recentIds, tools]);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tools.filter((t) => {
      if (activeCategory !== 'All' && t.category !== activeCategory) return false;
      if (!q) return true;
      return (
        t.label.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.keywords.toLowerCase().includes(q)
      );
    });
  }, [tools, query, activeCategory]);

  const groupedTools = useMemo(() => {
    const map = new Map<ToolActionItem['category'], ToolActionItem[]>();
    for (const cat of CATEGORY_ORDER) {
      const items = filteredTools.filter((t) => t.category === cat);
      if (items.length > 0) map.set(cat, items);
    }
    return map;
  }, [filteredTools]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Telluris Tools Drawer"
    >
      <div
        className="relative flex h-full w-full max-w-md flex-col border-l border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#141414] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#d6d0c4] dark:border-[#2a2a2a] px-5 py-4 bg-[#f4f1ea] dark:bg-[#181818]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171] shrink-0" />
              <h2 className="font-editorial text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] truncate">
                Workbench Tools &amp; Studios
              </h2>
            </div>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
              {tools.length} deterministic offline studios, QA tools &amp; export workflows
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded border border-[#cfc8bc] dark:border-[#333] text-[#645f57] hover:text-[#18181b] dark:hover:text-white shrink-0"
            aria-label="Close Tools Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Category Tabs */}
        <div className="border-b border-[#d6d0c4] dark:border-[#2a2a2a] px-5 py-3 space-y-2.5 bg-white dark:bg-[#161616]">
          <div className="relative">
            <Search className="w-4 h-4 text-[#716b63] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search HHRA, CoC, Review Log, Sobol, Excel, GeoJSON..."
              className="w-full rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] pl-9 pr-8 py-2 text-xs text-[#18181b] dark:text-[#f3f1ec] placeholder:text-[#8c867e] focus:outline-none focus:border-[#b91c1c]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#716b63] hover:text-[#18181b] dark:hover:text-white"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['All', ...CATEGORY_ORDER] as const).map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-2 py-1 text-[11px] font-medium rounded border whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#b91c1c] text-white border-[#b91c1c]'
                      : 'bg-[#faf8f4] dark:bg-[#1c1c1c] text-[#524d46] dark:text-[#b6b0a6] border-[#d6d0c4] dark:border-[#2e2e2e] hover:border-[#b91c1c]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Recently Used */}
          {!query && activeCategory === 'All' && recentTools.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Recently Used</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.removeItem(RECENT_TOOLS_KEY);
                    } catch {
                      // Ignore
                    }
                    setRecentIds([]);
                  }}
                  className="text-[11px] text-[#716b63] hover:text-[#18181b] dark:hover:text-white"
                >
                  Clear
                </button>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {recentTools.map((tool) => (
                  <button
                    key={`recent-${tool.id}`}
                    type="button"
                    onClick={() => handleSelectTool(tool)}
                    className="w-full text-left flex items-center gap-2.5 px-3 py-2 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#1a1a1a] hover:border-[#b91c1c] transition-colors"
                  >
                    <span className="shrink-0">{tool.icon}</span>
                    <span className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec] truncate flex-1">
                      {tool.label}
                    </span>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#716b63] dark:text-[#8c867e] shrink-0">
                      {tool.category.split(' ')[0]}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Categorized Tools */}
          {groupedTools.size === 0 ? (
            <div className="py-12 text-center border border-dashed border-[#cfc8bc] dark:border-[#333] rounded-md">
              <FileSpreadsheet className="w-6 h-6 text-[#8c867e] mx-auto mb-2" />
              <p className="text-xs font-medium text-[#524d46] dark:text-[#a8a298]">
                No tools match &ldquo;{query}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveCategory('All');
                }}
                className="mt-2 text-xs text-[#b91c1c] dark:text-[#f87171] hover:underline"
              >
                Reset search &amp; category filter
              </button>
            </div>
          ) : (
            Array.from(groupedTools.entries()).map(([category, items]) => (
              <section key={category} className="space-y-2">
                <h3 className="text-[11px] font-mono uppercase tracking-wider font-semibold text-[#645f57] dark:text-[#9c968d] border-b border-[#d6d0c4] dark:border-[#282828] pb-1">
                  {category}
                </h3>
                <div className="space-y-1.5">
                  {items.map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => handleSelectTool(tool)}
                      className="w-full text-left flex items-start gap-3 p-3 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#181818] hover:border-[#b91c1c] hover:bg-[#f4f1ea]/70 dark:hover:bg-[#1f1f1f] transition-colors group"
                    >
                      <div className="mt-0.5 p-1.5 rounded border border-[#e2dcd2] dark:border-[#2e2e2e] bg-[#faf8f4] dark:bg-[#121212] shrink-0">
                        {tool.icon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec] group-hover:text-[#b91c1c] dark:group-hover:text-[#f87171] transition-colors">
                            {tool.label}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {tool.statusTag && (
                              <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#383838] bg-[#f4f1ea] dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec]">
                                {tool.statusTag}
                              </span>
                            )}
                            {tool.badge && (
                              <span className="text-[10px] font-mono font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#eef5f3] dark:bg-[#11221e] text-[#0f766e] dark:text-[#34d399] border border-[#9fd0c4] dark:border-[#1e3d36]">
                                {tool.badge}
                              </span>
                            )}
                            {tool.shortcut && (
                              <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#383838] bg-[#f4f1ea] dark:bg-[#222] text-[#524d46] dark:text-[#a8a298]">
                                {tool.shortcut}
                              </kbd>
                            )}
                          </div>
                        </div>
                        <p className="text-[11px] leading-relaxed text-[#645f57] dark:text-[#9c968d] mt-0.5">
                          {tool.description}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[#d6d0c4] dark:border-[#2a2a2a] px-5 py-2.5 bg-[#f4f1ea] dark:bg-[#181818] flex items-center justify-between text-[11px] text-[#645f57] dark:text-[#9c968d] font-mono">
          <span>100% Deterministic · Offline-Capable</span>
          <span>ESC to close</span>
        </div>
      </div>
    </div>
  );
};

export default ToolsDrawerModal;

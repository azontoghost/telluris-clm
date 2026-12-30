import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActiveModuleId, NARRATIVE_PRESETS, NarrativePresetId } from '../utils/reproducibility';
import {
  Activity,
  Archive,
  Bookmark,
  BookOpenCheck,
  Briefcase,
  Calculator,
  CheckSquare,
  ClipboardList,
  ClipboardPen,
  Cloud,
  Columns2,
  Command,
  Compass,
  Database,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FlaskConical,
  GitBranch,
  Globe2,
  GraduationCap,
  HeartPulse,
  History,
  Keyboard,
  LayoutDashboard,
  Layers,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  Tablet,
  TrendingDown,
  Wand2,
  X,
} from 'lucide-react';

interface CommandAction {
  id: string;
  category: string;
  label: string;
  detail: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  theme: 'dark' | 'cream';
  personaMode: 'research' | 'executive';
  cascadeCoupled?: boolean;
  onSelectModule: (mod: ActiveModuleId) => void;
  onApplyPreset: (presetId: NarrativePresetId) => void;
  onToggleTheme: () => void;
  onTogglePersona: () => void;
  onToggleCascade?: () => void;
  onOpenStressLab?: () => void;
  onOpenCustomData?: () => void;
  onOpenOutputPublish?: () => void;
  onOpenMatrixStudio?: () => void;
  onOpenWizard?: () => void;
  onOpenLabQa?: () => void;
  onOpenTimeline?: () => void;
  onOpenSplitCompare?: () => void;
  onOpenExportHub?: () => void;
  onOpenShortcuts?: () => void;
  onOpenHhraMcda?: () => void;
  onOpenFieldOps?: () => void;
  onOpenFieldPad?: () => void;
  onOpenPlaybooks?: () => void;
  onOpenBookmarks?: () => void;
  onDownloadFullAuditZip?: () => void;
  onOpenReviewLog?: () => void;
  isClientBriefing?: boolean;
  onToggleClientBriefing?: () => void;
  fieldMode?: boolean;
  onToggleFieldMode?: () => void;
  onOpenCloudWorkspaces: () => void;
  onOpenQuickCalc: () => void;
  onOpenWalkthrough: () => void;
  onOpenVerification: () => void;
  onOpenParity?: () => void;
  onDownloadOverleafZip: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  theme,
  personaMode,
  cascadeCoupled = true,
  onSelectModule,
  onApplyPreset,
  onToggleTheme,
  onTogglePersona,
  onToggleCascade,
  onOpenStressLab,
  onOpenCustomData,
  onOpenOutputPublish,
  onOpenMatrixStudio,
  onOpenWizard,
  onOpenLabQa,
  onOpenTimeline,
  onOpenSplitCompare,
  onOpenExportHub,
  onOpenShortcuts,
  onOpenHhraMcda,
  onOpenFieldOps,
  onOpenFieldPad,
  onOpenPlaybooks,
  onOpenBookmarks,
  onDownloadFullAuditZip,
  onOpenReviewLog,
  isClientBriefing = false,
  onToggleClientBriefing,
  fieldMode = false,
  onToggleFieldMode,
  onOpenCloudWorkspaces,
  onOpenQuickCalc,
  onOpenWalkthrough,
  onOpenVerification,
  onOpenParity,
  onDownloadOverleafZip,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const actions = useMemo<CommandAction[]>(() => {
    const navs: CommandAction[] = [
      {
        id: 'mod-home',
        category: 'Models',
        label: 'Executive Command Home · Audit Brief & Portfolio Optimizer',
        detail: 'Live KPIs, threshold alerts, deterministic cited brief & multi-site budget allocator',
        icon: <LayoutDashboard className="w-3.5 h-3.5 text-[#0f766e]" />,
        run: () => onSelectModule('home'),
      },
      {
        id: 'mod-field-risk',
        category: 'Models',
        label: 'Field & Risk Hub · MNA, Redox, Surface-Water ERA & Gantt',
        detail: 'Mann-Kendall trend & half-life, Stiff redox zone, ERA mixing dilution & 5-phase NPV Gantt',
        icon: <TrendingDown className="w-3.5 h-3.5 text-[#0f766e]" />,
        run: () => onSelectModule('field_risk'),
      },
      {
        id: 'mod-eco',
        category: 'Models',
        label: 'Model A · Notice-Effect Econometrics',
        detail: 'Staggered CF-DiD event study & Oaxaca censoring bias decomposition',
        icon: <Layers className="w-3.5 h-3.5 text-[#b91c1c]" />,
        run: () => onSelectModule('econometrics'),
      },
      {
        id: 'mod-spde',
        category: 'Models',
        label: 'Model B · Physics-Informed Spatial SPDE',
        detail: 'Interactive advection-dispersion plume map, custom bores & PRB walls',
        icon: <Layers className="w-3.5 h-3.5 text-[#b91c1c]" />,
        run: () => onSelectModule('spde'),
      },
      {
        id: 'mod-cvar',
        category: 'Models',
        label: 'Model C · Beneficial Reuse DRO-CVaR + EVSI + Copula',
        detail: 'Tobit-Lognormal stockpile optimizer, Value of Information & PFAS mixture',
        icon: <Layers className="w-3.5 h-3.5 text-[#b91c1c]" />,
        run: () => onSelectModule('cvar'),
      },
      {
        id: 'mod-csm',
        category: 'Models',
        label: 'Model D · Causal Conceptual Site Model',
        detail: 'Exact 2⁴ Shapley-SPR pathway attribution & Bayesian belief updates',
        icon: <Layers className="w-3.5 h-3.5 text-[#b91c1c]" />,
        run: () => onSelectModule('csm'),
      },
      {
        id: 'mod-twin',
        category: 'Models',
        label: 'Model E · 50-Year Digital Twin & Real-Options Stopping',
        detail: 'Counterfactual receptor arrival times & optimal pump-and-treat cutoff',
        icon: <Layers className="w-3.5 h-3.5 text-[#b91c1c]" />,
        run: () => onSelectModule('twin'),
      },
      {
        id: 'mod-atlas',
        category: 'Models',
        label: 'Natural Earth Global Atlas & 9-Site Portfolio',
        detail: 'Natural Earth 110m vector map, 6 continents & 7 regulatory rule graphs',
        icon: <Globe2 className="w-3.5 h-3.5 text-[#1d4e89]" />,
        run: () => onSelectModule('portfolio'),
      },
    ];

    const tools: CommandAction[] = [
      ...(onOpenHhraMcda
        ? [
            {
              id: 'tool-hhra-mcda',
              category: 'Risk & Field Ops',
              label: 'Open HHRA Vapor Intrusion & Remedy Trade-Off Matrix (MCDA)',
              detail: 'Johnson-Ettinger alpha, HQ/HI/ELCR & 5-technology weighted remediation selector',
              icon: <HeartPulse className="w-3.5 h-3.5 text-[#b91c1c]" />,
              run: onOpenHhraMcda,
            },
          ]
        : []),
      ...(onOpenFieldPad
        ? [
            {
              id: 'tool-field-pad',
              category: 'Risk & Field Ops',
              label: 'Open Field Borehole Logging Pad (Live Well Observations)',
              detail: 'Record DTW, pH, EC, DO, ORP & concentration readings with CSV export & MNA sync',
              icon: <ClipboardPen className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: onOpenFieldPad,
            },
          ]
        : []),
      ...(onOpenPlaybooks
        ? [
            {
              id: 'tool-playbooks',
              category: 'Governance & QA',
              label: 'Open Site Closure Playbooks (Guided Checklists)',
              detail: 'Track 6-stage statutory closure, MNA monitoring, and regulatory audit workflows',
              icon: <Compass className="w-3.5 h-3.5 text-[#b91c1c]" />,
              run: onOpenPlaybooks,
            },
          ]
        : []),
      ...(onOpenBookmarks
        ? [
            {
              id: 'tool-bookmarks',
              category: 'Workspace & Tools',
              label: 'Open Named Scenario Bookmarks',
              detail: 'Save, rename, and 1-click restore custom site/jurisdiction/parameter bookmarks',
              icon: <Bookmark className="w-3.5 h-3.5 text-[#9a7332]" />,
              run: onOpenBookmarks,
            },
          ]
        : []),
      ...(onDownloadFullAuditZip
        ? [
            {
              id: 'tool-full-audit-zip',
              category: 'Deliverables & Export',
              label: 'Download Full Statutory Audit Bundle (.zip)',
              detail: 'Audit PDF, 4-sheet Excel, GIS GeoJSON, CoC PDF, Review Log, Field Logs & Snapshot',
              icon: <Archive className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: onDownloadFullAuditZip,
            },
          ]
        : []),
      ...(onOpenFieldOps
        ? [
            {
              id: 'tool-field-ops',
              category: 'Risk & Field Ops',
              label: 'Open Quarterly Sampling Calendar & Chain-of-Custody (CoC) Planner',
              detail: 'LTM-optimized bore schedule, bottle/QA counts & direct vector CoC PDF download',
              icon: <ClipboardList className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: onOpenFieldOps,
            },
          ]
        : []),
      ...(onOpenReviewLog
        ? [
            {
              id: 'tool-review-log',
              category: 'Governance & QA',
              label: 'Open Module Reviewer Approval Gate & Comment Audit Log',
              detail: 'Set Draft/Reviewed/Approved status per model & log timestamped auditor notes',
              icon: <CheckSquare className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: onOpenReviewLog,
            },
          ]
        : []),
      ...(onOpenWizard
        ? [
            {
              id: 'tool-wizard',
              category: 'Studios & Stress-Tests',
              label: 'Launch Guided Compliance Decision Wizard',
              detail: '4-step intake for site, <LOR lab readings, stockpile volume & tailored risk plan',
              icon: <Wand2 className="w-3.5 h-3.5 text-[#b91c1c]" />,
              run: onOpenWizard,
            },
          ]
        : []),
      ...(onOpenLabQa
        ? [
            {
              id: 'tool-lab-qa',
              category: 'Studios & Stress-Tests',
              label: 'Open Lab EDD CSV Validator & QA/QC Studio',
              detail: '6-point analytical screening for LOR shifts, ng/L vs ug/L unit traps & duplicate RPDs',
              icon: <FlaskConical className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: onOpenLabQa,
            },
          ]
        : []),
      ...(onOpenTimeline
        ? [
            {
              id: 'tool-timeline',
              category: 'Studios & Stress-Tests',
              label: 'Open Multi-Round Site Investigation Timeline & Audit Trail',
              detail: 'Log historical monitoring rounds, upload new EDD CSVs, track sign-off status & export audit trail',
              icon: <History className="w-3.5 h-3.5 text-[#7a1632]" />,
              run: onOpenTimeline,
            },
          ]
        : []),
      ...(onOpenExportHub
        ? [
            {
              id: 'tool-export-hub',
              category: 'Deliverables & Export',
              label: 'Open Unified Export Hub (Excel .xls, PDF, GeoJSON, Zip)',
              detail: 'Download 4-sheet financial/carbon Excel workbook, branded PDF, QGIS GeoJSON & Overleaf zip',
              icon: <FileSpreadsheet className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: onOpenExportHub,
            },
          ]
        : []),
      ...(onToggleClientBriefing
        ? [
            {
              id: 'tool-client-briefing',
              category: 'Deliverables & Export',
              label: isClientBriefing
                ? 'Exit Client Read-Only Briefing Mode'
                : 'Enter Interactive Client Read-Only Briefing Mode',
              detail: 'Present firm-branded stakeholder view with pinned callout notes & shareable link',
              icon: <Eye className="w-3.5 h-3.5 text-[#9a6316]" />,
              run: onToggleClientBriefing,
            },
          ]
        : []),
      ...(onOpenShortcuts
        ? [
            {
              id: 'tool-shortcuts',
              category: 'Preferences',
              label: 'View Keyboard Shortcuts Cheat Sheet (?)',
              detail: 'See Cmd+K, Undo/Redo, slider, and briefing deck keyboard controls',
              icon: <Keyboard className="w-3.5 h-3.5 text-[#524d46]" />,
              run: onOpenShortcuts,
            },
          ]
        : []),
      ...(onOpenSplitCompare
        ? [
            {
              id: 'tool-split-compare',
              category: 'Studios & Stress-Tests',
              label: 'Open Live Split-Screen Site & Jurisdiction Comparison',
              detail: 'Compare two sites/rule-graphs side-by-side with live delta badges & overlaid frontiers',
              icon: <Columns2 className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: onOpenSplitCompare,
            },
          ]
        : []),
      ...(onToggleFieldMode
        ? [
            {
              id: 'pref-field-mode',
              category: 'Preferences',
              label: fieldMode
                ? 'Exit Compact Field-Tablet Inspection Mode'
                : 'Enable Compact Field-Tablet Inspection Mode',
              detail: 'Larger touch targets, larger slider thumbs & high-contrast tablet layout for site visits',
              icon: <Tablet className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: onToggleFieldMode,
            },
          ]
        : []),
      ...(onOpenStressLab
        ? [
            {
              id: 'tool-stress',
              category: 'Studios & Stress-Tests',
              label: 'Open Stress-Test Lab (Sobol Tornado & Dual-Jurisdiction)',
              detail: 'OAT Sobol tornado, 400-draw Monte Carlo, dual rule-graph Pareto & 50-yr shocks',
              icon: <Activity className="w-3.5 h-3.5 text-[#b91c1c]" />,
              run: onOpenStressLab,
            },
          ]
        : []),
      ...(onOpenCustomData
        ? [
            {
              id: 'tool-custom-data',
              category: 'Studios & Stress-Tests',
              label: 'Open Custom Site, Groundwater CSV & Rule-Graph Studio',
              detail: 'Import your own site coordinates, bore CSV, time-series panel & regulatory rules',
              icon: <Database className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: onOpenCustomData,
            },
          ]
        : []),
      ...(onOpenOutputPublish
        ? [
            {
              id: 'tool-output',
              category: 'Studios & Stress-Tests',
              label: 'Open Regulatory Audit PDF, Paper Mode & Board Deck',
              detail: 'Print mass-balance certificate, read live monograph & export 6-slide HTML deck',
              icon: <FileCheck2 className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: onOpenOutputPublish,
            },
          ]
        : []),
      ...(onToggleCascade
        ? [
            {
              id: 'tool-cascade',
              category: 'Studios & Stress-Tests',
              label: cascadeCoupled
                ? 'Switch Cross-Model Cascade to Independent Mode'
                : 'Enable Cross-Model Cascade (Models A → E Linked)',
              detail: 'Couple Model A ATT, Model B PRBs & GW CSV live into Models D & E',
              icon: <GitBranch className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: onToggleCascade,
            },
          ]
        : []),
      {
        id: 'tool-cloud',
        category: 'Workspace & Tools',
        label: 'Open Cloud Workspaces & Comparison Matrix',
        detail: 'Save Firestore dossiers, seal archives & export LaTeX comparison table',
        icon: <Cloud className="w-3.5 h-3.5 text-[#0f766e]" />,
        run: onOpenCloudWorkspaces,
      },
      {
        id: 'tool-calc',
        category: 'Workspace & Tools',
        label: 'Open ½-LOR Bias & Reuse Savings Calculator',
        detail: 'Paste raw lab readings to quantify censoring distortion in 30 seconds',
        icon: <Calculator className="w-3.5 h-3.5 text-[#9a7332]" />,
        run: onOpenQuickCalc,
      },
      {
        id: 'tool-zip',
        category: 'Workspace & Tools',
        label: 'Download Overleaf / Zenodo Starter Kit (.zip)',
        detail: 'main.tex, booktabs table, BibTeX, Makefile, Python/R/Stata & audit JSON',
        icon: <Archive className="w-3.5 h-3.5 text-[#b91c1c]" />,
        run: onDownloadOverleafZip,
      },
      ...(onOpenMatrixStudio
        ? [
            {
              id: 'tool-matrix-batch',
              category: 'Studios & Stress-Tests',
              label: 'Open Multi-Jurisdiction Matrix, Batch CSV Ranker & Firm Templates',
              detail: 'Screen site across all 7+ rule graphs simultaneously, batch-rank CSV portfolios & save firm presets',
              icon: <Globe2 className="w-3.5 h-3.5 text-[#9a7332]" />,
              run: onOpenMatrixStudio,
            },
          ]
        : []),
      {
        id: 'tool-verify',
        category: 'Workspace & Tools',
        label: 'Run Cross-Module Verification Suite (Models A–E)',
        detail: 'Inspect 6 live mathematical invariants & export JSON audit certificate',
        icon: <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e]" />,
        run: onOpenVerification,
      },
      ...(onOpenParity
        ? [
            {
              id: 'tool-parity',
              category: 'Workspace & Tools',
              label: 'Verify Cross-Language Parity & External Empirical Benchmarks',
              detail: 'Live TS · Python · R · Rust/WASM parity vectors + Helsel NADA2 & US EPA validation',
              icon: <ShieldCheck className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: onOpenParity,
            },
          ]
        : []),
      {
        id: 'tool-tour',
        category: 'Workspace & Tools',
        label: 'Launch 3-Minute Peer-Review Referee Tour',
        detail: 'Guided 5-step walkthrough across bias recovery, CVaR & digital twin',
        icon: <BookOpenCheck className="w-3.5 h-3.5 text-[#9a7332]" />,
        run: onOpenWalkthrough,
      },
      {
        id: 'pref-persona',
        category: 'Preferences',
        label:
          personaMode === 'research'
            ? 'Switch to Executive / Regulator View'
            : 'Switch to Research / Referee View',
        detail:
          personaMode === 'research'
            ? 'Show plain-English decision briefs & collapse dense equation blocks'
            : 'Restore full KaTeX formal specifications & econometric diagnostics',
        icon:
          personaMode === 'research' ? (
            <Briefcase className="w-3.5 h-3.5 text-[#1d4e89]" />
          ) : (
            <GraduationCap className="w-3.5 h-3.5 text-[#1d4e89]" />
          ),
        run: onTogglePersona,
      },
      {
        id: 'pref-theme',
        category: 'Preferences',
        label: theme === 'dark' ? 'Switch to Editorial Cream Theme' : 'Switch to Charcoal Dark Theme',
        detail: 'Toggle between print-inspired sandy cream and obsidian slate workspace',
        icon:
          theme === 'dark' ? (
            <Sun className="w-3.5 h-3.5 text-[#9a7332]" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-[#9a7332]" />
          ),
        run: onToggleTheme,
      },
    ];

    const presets: CommandAction[] = NARRATIVE_PRESETS.map((p) => ({
      id: `preset-${p.id}`,
      category: 'Stress-Test Presets',
      label: `Preset: ${p.shortLabel}`,
      detail: p.description,
      icon: <Command className="w-3.5 h-3.5 text-[#645f57]" />,
      run: () => onApplyPreset(p.id),
    }));

    return [...tools, ...navs, ...presets];
  }, [
    theme,
    personaMode,
    cascadeCoupled,
    onSelectModule,
    onApplyPreset,
    onToggleTheme,
    onTogglePersona,
    onToggleCascade,
    onOpenStressLab,
    onOpenCustomData,
    onOpenOutputPublish,
    onOpenTimeline,
    onOpenSplitCompare,
    onOpenExportHub,
    onOpenShortcuts,
    onOpenHhraMcda,
    onOpenFieldOps,
    onOpenFieldPad,
    onOpenPlaybooks,
    onOpenBookmarks,
    onDownloadFullAuditZip,
    onOpenReviewLog,
    isClientBriefing,
    onToggleClientBriefing,
    fieldMode,
    onToggleFieldMode,
    onOpenCloudWorkspaces,
    onOpenQuickCalc,
    onOpenWalkthrough,
    onOpenVerification,
    onDownloadOverleafZip,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.detail.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    );
  }, [actions, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-start justify-center pt-[10vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#f4f1ea] dark:bg-[#161616] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded-md overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a] flex items-center gap-3">
          <Search className="w-4 h-4 text-[#716b63] dark:text-[#9c968d] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && filtered[0]) {
                filtered[0].run();
                onClose();
              }
            }}
            placeholder="Jump to model, stress preset, cloud workspace, or export…"
            className="flex-1 bg-transparent text-sm text-[#18181b] dark:text-[#f3f1ec] placeholder-[#716b63] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#716b63] hover:text-[#18181b] dark:hover:text-white"
            aria-label="Close command palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#e2dcd2] dark:divide-[#242424]">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#645f57] dark:text-[#9c968d]">
              No matching commands for “{query}”.
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.run();
                  onClose();
                }}
                className="w-full px-4 py-2.5 text-left hover:bg-[#e8e3dc] dark:hover:bg-[#222222] transition-colors flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 shrink-0">{item.icon}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec] truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[#645f57] dark:text-[#9c968d] truncate">
                      {item.detail}
                    </div>
                  </div>
                </div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#716b63] dark:text-[#8c867e] shrink-0">
                  {item.category}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2 bg-[#ece7de] dark:bg-[#111111] border-t border-[#cfc8bc] dark:border-[#2a2a2a] flex items-center justify-between text-[11px] text-[#645f57] dark:text-[#9c968d]">
          <span>Press Enter to run top match · Esc to dismiss</span>
          <span className="font-mono">⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};

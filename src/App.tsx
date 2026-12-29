import React, { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  BENCHMARK_SITES,
  BenchmarkSite,
  BenchmarkSiteId,
  JURISDICTIONS,
  JurisdictionId,
  RegulatoryRuleGraph,
} from './data/benchmarks';

const loadHome = () =>
  import('./components/CommandHomeDashboard').then((m) => ({ default: m.CommandHomeDashboard }));
const loadEconometrics = () =>
  import('./components/EconometricsModule').then((m) => ({ default: m.EconometricsModule }));
const loadSpde = () =>
  import('./components/SpatialSpdeModule').then((m) => ({ default: m.SpatialSpdeModule }));
const loadCvar = () =>
  import('./components/CvarReuseModule').then((m) => ({ default: m.CvarReuseModule }));
const loadCsm = () =>
  import('./components/CausalCsmModule').then((m) => ({ default: m.CausalCsmModule }));
const loadTwin = () =>
  import('./components/DigitalTwinModule').then((m) => ({ default: m.DigitalTwinModule }));
const loadPortfolio = () =>
  import('./components/EqualEarthAtlas').then((m) => ({ default: m.EqualEarthAtlas }));
const loadFrontier = () =>
  import('./components/FrontierLabModule').then((m) => ({ default: m.FrontierLabModule }));
const loadNexus = () =>
  import('./components/NexusStudioModule').then((m) => ({ default: m.NexusStudioModule }));

const MODULE_PREFETCHERS: Record<string, () => Promise<unknown>> = {
  home: loadHome,
  econometrics: loadEconometrics,
  spde: loadSpde,
  cvar: loadCvar,
  csm: loadCsm,
  twin: loadTwin,
  portfolio: loadPortfolio,
  frontier: loadFrontier,
  nexus: loadNexus,
};

const CommandHomeDashboard = lazy(loadHome);
const EconometricsModule = lazy(loadEconometrics);
const SpatialSpdeModule = lazy(loadSpde);
const CvarReuseModule = lazy(loadCvar);
const CausalCsmModule = lazy(loadCsm);
const DigitalTwinModule = lazy(loadTwin);
const EqualEarthAtlas = lazy(loadPortfolio);
const FrontierLabModule = lazy(loadFrontier);
const NexusStudioModule = lazy(loadNexus);

/**
 * Keeps visited scientific modules mounted in memory for instant (<2ms) tab switching
 * while skipping all React re-renders while a tab is hidden (zero background CPU).
 */
const KeepAliveSlot = React.memo(
  ({ active, children }: { active: boolean; children: React.ReactNode }) => (
    <div style={{ display: active ? 'block' : 'none' }} aria-hidden={!active}>
      {children}
    </div>
  ),
  (prev, next) => !prev.active && !next.active
);

const ScenarioDiffBar = lazy(() =>
  import('./components/ScenarioDiffBar').then((m) => ({ default: m.ScenarioDiffBar }))
);
const GuidedSpotlightTour = lazy(() =>
  import('./components/GuidedSpotlightTour').then((m) => ({ default: m.GuidedSpotlightTour }))
);
const PipelineContractsDrawer = lazy(() =>
  import('./components/PipelineContractsDrawer').then((m) => ({
    default: m.PipelineContractsDrawer,
  }))
);
const RefereeWalkthroughDrawer = lazy(() =>
  import('./components/RefereeWalkthroughDrawer').then((m) => ({
    default: m.RefereeWalkthroughDrawer,
  }))
);
const CloudWorkspaceDrawer = lazy(() =>
  import('./components/CloudWorkspaceDrawer').then((m) => ({ default: m.CloudWorkspaceDrawer }))
);
const QuickBiasCalculatorModal = lazy(() =>
  import('./components/QuickBiasCalculatorModal').then((m) => ({
    default: m.QuickBiasCalculatorModal,
  }))
);
const CommandPaletteModal = lazy(() =>
  import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);
const StressTestStudioModal = lazy(() =>
  import('./components/StressTestStudioModal').then((m) => ({ default: m.StressTestStudioModal }))
);
const CustomDataStudioModal = lazy(() =>
  import('./components/CustomDataStudioModal').then((m) => ({ default: m.CustomDataStudioModal }))
);
const OutputPublishModal = lazy(() =>
  import('./components/OutputPublishModal').then((m) => ({ default: m.OutputPublishModal }))
);
const MultiJurisdictionBatchModal = lazy(() =>
  import('./components/MultiJurisdictionBatchModal').then((m) => ({
    default: m.MultiJurisdictionBatchModal,
  }))
);
const ComplianceWizardModal = lazy(() =>
  import('./components/ComplianceWizardModal').then((m) => ({
    default: m.ComplianceWizardModal,
  }))
);
const LabEddQaModal = lazy(() =>
  import('./components/LabEddQaModal').then((m) => ({
    default: m.LabEddQaModal,
  }))
);

import type { FirmTemplate } from './components/MultiJurisdictionBatchModal';
import type { InverseDesignResult } from './models/novelDecisionEngine';
import type { DrawerTab } from './components/PipelineContractsDrawer';
import {
  buildPortableRunBundle,
  downloadPortableRunBundle,
  parsePortableRunBundle,
} from './utils/scorecardExport';
import { parseEnvironmentalCsv } from './utils/environmentalDataConnectors';
import {
  applyCrossModelCascadeToSite,
  CrossModelCascadeState,
  GroundwaterTimeSeriesOverride,
  INITIAL_CASCADE_STATE,
} from './models/cascadeEngine';
import { solveCvarReuse } from './models/cvarReuse';
import { runEconometricsModel } from './models/econometrics';
import { runDigitalTwin } from './models/digitalTwin';
import {
  computeEvsiAnalysis,
  runCrossModuleVerificationSuite,
} from './models/advancedDecisionScience';
import { downloadOverleafStarterZip } from './utils/overleafZipKit';
import {
  auth,
  loadUserWorkspaceProfile,
  onAuthStateChanged,
  SavedScenarioDoc,
  upsertUserWorkspaceProfile,
  User,
} from './lib/firebase';
import {
  ActiveModuleId,
  computeRunReceipt,
  NARRATIVE_PRESETS,
  NarrativePreset,
  NarrativePresetId,
} from './utils/reproducibility';
import { decodeScenarioPermalink, encodeScenarioPermalink } from './utils/permalinkCodec';
import {
  Activity,
  BookOpenCheck,
  Briefcase,
  Calculator,
  Check,
  ChevronDown,
  Cloud,
  Command,
  Compass,
  Database,
  FileCheck2,
  FlaskConical,
  FolderUp,
  GitBranch,
  GitCompare,
  Globe2,
  GraduationCap,
  Link2,
  Lock,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Redo2,
  Save,
  ShieldCheck,
  Sun,
  Undo2,
  Unlock,
  Upload,
  Wand2,
  Wrench,
} from 'lucide-react';

type ThemeMode = 'dark' | 'cream';
type PersonaMode = 'research' | 'executive';

const NAV_ITEMS: { id: ActiveModuleId; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'econometrics', label: 'Econometrics' },
  { id: 'spde', label: 'Spatial SPDE' },
  { id: 'cvar', label: 'Reuse CVaR' },
  { id: 'csm', label: 'Causal CSM' },
  { id: 'twin', label: 'Digital Twin' },
  { id: 'frontier', label: 'Frontier Lab' },
  { id: 'nexus', label: 'Nexus v2' },
  { id: 'portfolio', label: 'Atlas' },
];

const VALID_MODULES: ActiveModuleId[] = [
  'home',
  'econometrics',
  'spde',
  'cvar',
  'csm',
  'twin',
  'portfolio',
  'frontier',
  'nexus',
];

function loadStoredList<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function parseInitialQuery(): {
  module: ActiveModuleId;
  siteId: BenchmarkSiteId;
  jurisdictionId: JurisdictionId;
  presetId: NarrativePresetId;
  readOnly: boolean;
  auditReadings: string | null;
} {
  if (typeof window === 'undefined') {
    return {
      module: 'home',
      siteId: 'site_afff_pfas',
      jurisdictionId: 'tasmania',
      presetId: 'baseline',
      readOnly: false,
      auditReadings: null,
    };
  }
  const sp = new URLSearchParams(window.location.search);
  const hashState = decodeScenarioPermalink(window.location.hash);
  const qMod = (hashState?.module ?? sp.get('module')) as ActiveModuleId | null;
  const qSite = (hashState?.siteId ?? sp.get('site')) as BenchmarkSiteId | null;
  const qJur = (hashState?.jurisdictionId ?? sp.get('jur')) as JurisdictionId | null;
  const qPreset = (hashState?.presetId ?? sp.get('preset')) as NarrativePresetId | null;
  const readOnly = sp.get('view') === 'readonly';
  const rawAudit = sp.get('audit');
  let auditReadings: string | null = null;
  if (rawAudit) {
    try {
      auditReadings = decodeURIComponent(rawAudit);
    } catch {
      auditReadings = rawAudit;
    }
  }

  const module = qMod && VALID_MODULES.includes(qMod) ? qMod : 'home';
  const siteId = qSite ? qSite : 'site_afff_pfas';
  const jurisdictionId = qJur ? qJur : 'tasmania';
  const presetId =
    qPreset && NARRATIVE_PRESETS.some((p) => p.id === qPreset) ? qPreset : 'baseline';

  return { module, siteId, jurisdictionId, presetId, readOnly, auditReadings };
}

interface WorkbenchHistorySnapshot {
  activeModule: ActiveModuleId;
  siteId: BenchmarkSiteId;
  jurisdictionId: JurisdictionId;
  presetId: NarrativePresetId;
  coupled: boolean;
}

export default function App() {
  const initial = useMemo(() => parseInitialQuery(), []);

  const [customSites, setCustomSites] = useState<BenchmarkSite[]>(() =>
    loadStoredList<BenchmarkSite>('telluris_custom_sites')
  );
  const [customJurisdictions, setCustomJurisdictions] = useState<RegulatoryRuleGraph[]>(() =>
    loadStoredList<RegulatoryRuleGraph>('telluris_custom_jurisdictions')
  );

  const [activeModule, setActiveModule] = useState<ActiveModuleId>(initial.module);
  const [siteId, setSiteId] = useState<BenchmarkSiteId>(initial.siteId);
  const [jurisdictionId, setJurisdictionId] = useState<JurisdictionId>(initial.jurisdictionId);
  const [presetId, setPresetId] = useState<NarrativePresetId>(initial.presetId);
  const [presetRevision, setPresetRevision] = useState<number>(initial.presetId !== 'baseline' ? 1 : 0);
  const [isReadOnlyView, setIsReadOnlyView] = useState<boolean>(initial.readOnly);
  const [linkCopied, setLinkCopied] = useState<boolean>(false);

  const [cascadeState, setCascadeState] = useState<CrossModelCascadeState>(INITIAL_CASCADE_STATE);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('manuscript');
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const [cloudDrawerOpen, setCloudDrawerOpen] = useState(false);
  const [quickCalcOpen, setQuickCalcOpen] = useState(Boolean(initial.auditReadings));
  const [auditPrefill, setAuditPrefill] = useState<string | null>(initial.auditReadings);
  const [stressLabOpen, setStressLabOpen] = useState(false);
  const [customDataOpen, setCustomDataOpen] = useState(false);
  const [outputModalOpen, setOutputModalOpen] = useState(false);
  const [matrixStudioOpen, setMatrixStudioOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [labQaOpen, setLabQaOpen] = useState(false);
  const [railsCollapsed, setRailsCollapsed] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [showDiffBar, setShowDiffBar] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toolsRef = useRef<HTMLDivElement | null>(null);
  const bundleInputRef = useRef<HTMLInputElement | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Undo / Redo history stack for rapid counterfactual exploration
  const [historyPast, setHistoryPast] = useState<WorkbenchHistorySnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<WorkbenchHistorySnapshot[]>([]);
  const isRestoringHistoryRef = useRef(false);
  const lastCommittedSnapRef = useRef<WorkbenchHistorySnapshot>({
    activeModule: initial.module,
    siteId: initial.siteId,
    jurisdictionId: initial.jurisdictionId,
    presetId: initial.presetId,
    coupled: INITIAL_CASCADE_STATE.coupled,
  });

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  const [visitedModules, setVisitedModules] = useState<Partial<Record<ActiveModuleId, true>>>(() => ({
    [initial.module]: true,
  }));
  const prefetchedRef = useRef<Set<string>>(new Set());

  const prefetchModule = useCallback((mod: ActiveModuleId) => {
    if (prefetchedRef.current.has(mod)) return;
    prefetchedRef.current.add(mod);
    const loader = MODULE_PREFETCHERS[mod];
    if (loader) {
      void loader();
    }
  }, []);

  // Prewarm all lazy module chunks during browser idle time so first-click tab switches never wait on network
  useEffect(() => {
    const warmAll = () => {
      (Object.keys(MODULE_PREFETCHERS) as ActiveModuleId[]).forEach((mod) => {
        prefetchModule(mod);
      });
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warmAll, { timeout: 1200 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warmAll, 350);
    return () => window.clearTimeout(timer);
  }, [prefetchModule]);

  const navigateModule = useCallback((nextMod: ActiveModuleId) => {
    setVisitedModules((prev) => (prev[nextMod] ? prev : { ...prev, [nextMod]: true }));
    setActiveModule(nextMod);
  }, []);

  const displayedModule = activeModule;

  useEffect(() => {
    if (!toolsOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolsOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [toolsOpen]);
  const [authUser, setAuthUser] = useState<User | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('telluris_theme');
      if (saved === 'cream' || saved === 'dark') return saved;
    }
    return 'dark'; // Charcoal Dark Default
  });

  const [personaMode, setPersonaMode] = useState<PersonaMode>(() => {
    if (initial.readOnly) return 'executive';
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('telluris_persona');
      if (saved === 'executive' || saved === 'research') return saved;
    }
    return 'research';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('telluris_theme', theme);
    } catch {
      // Ignore storage failures in restricted sandboxes
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem('telluris_persona', personaMode);
    } catch {
      // Ignore storage failures in restricted sandboxes
    }
  }, [personaMode]);

  // Firebase Auth listener & one-time profile hydration on sign-in
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setAuthUser(u);
      if (u && u.emailVerified) {
        loadUserWorkspaceProfile()
          .then((profile) => {
            if (profile) {
              setTheme(profile.preferredTheme);
              setPersonaMode(profile.preferredPersona);
            } else {
              void upsertUserWorkspaceProfile({
                displayName: u.displayName || u.email || 'Researcher',
                preferredPersona: personaMode,
                preferredTheme: theme,
              }).catch(() => {});
            }
          })
          .catch(() => {});
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Track Undo / Redo snapshots automatically on high-level context changes
  useEffect(() => {
    const curr: WorkbenchHistorySnapshot = {
      activeModule,
      siteId,
      jurisdictionId,
      presetId,
      coupled: cascadeState.coupled,
    };
    const prev = lastCommittedSnapRef.current;
    const changed =
      prev.activeModule !== curr.activeModule ||
      prev.siteId !== curr.siteId ||
      prev.jurisdictionId !== curr.jurisdictionId ||
      prev.presetId !== curr.presetId ||
      prev.coupled !== curr.coupled;

    if (!changed) return;

    if (!isRestoringHistoryRef.current) {
      setHistoryPast((past) => [...past.slice(-24), prev]);
      setHistoryFuture([]);
    } else {
      isRestoringHistoryRef.current = false;
    }
    lastCommittedSnapRef.current = curr;
  }, [activeModule, siteId, jurisdictionId, presetId, cascadeState.coupled]);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const target = past[past.length - 1];
      const curr = lastCommittedSnapRef.current;
      isRestoringHistoryRef.current = true;
      setHistoryFuture((fut) => [curr, ...fut.slice(0, 24)]);
      setVisitedModules((v) => (v[target.activeModule] ? v : { ...v, [target.activeModule]: true }));
      setActiveModule(target.activeModule);
      setSiteId(target.siteId);
      setJurisdictionId(target.jurisdictionId);
      setPresetId(target.presetId);
      setCascadeState((c) => ({ ...c, coupled: target.coupled }));
      return past.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistoryFuture((fut) => {
      if (fut.length === 0) return fut;
      const target = fut[0];
      const curr = lastCommittedSnapRef.current;
      isRestoringHistoryRef.current = true;
      setHistoryPast((past) => [...past.slice(-24), curr]);
      setVisitedModules((v) => (v[target.activeModule] ? v : { ...v, [target.activeModule]: true }));
      setActiveModule(target.activeModule);
      setSiteId(target.siteId);
      setJurisdictionId(target.jurisdictionId);
      setPresetId(target.presetId);
      setCascadeState((c) => ({ ...c, coupled: target.coupled }));
      return fut.slice(1);
    });
  }, []);

  // Global Cmd+K / Ctrl+K (Command Palette) & Cmd+Z / Cmd+Shift+Z (Undo/Redo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (!isEditing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if (!isEditing && !e.metaKey && !e.ctrlKey && !e.altKey && /^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (NAV_ITEMS[idx]) {
          navigateModule(NAV_ITEMS[idx].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, navigateModule]);

  // Synchronize workbench state to URL query parameters for shareable scenario links
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('module', activeModule);
      url.searchParams.set('site', siteId);
      url.searchParams.set('jur', jurisdictionId);
      url.searchParams.set('preset', presetId);
      if (isReadOnlyView) {
        url.searchParams.set('view', 'readonly');
      } else {
        url.searchParams.delete('view');
      }
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Ignore history restrictions inside sandboxed iframes
    }
  }, [activeModule, siteId, jurisdictionId, presetId, isReadOnlyView]);

  // Reset site-specific cascade fields when switching sites
  useEffect(() => {
    setCascadeState((prev) => ({
      ...prev,
      smnPostAtt: null,
      prbCount: 0,
      prbTotalLengthM: 0,
      prbAreaReductionShare: 0,
      customBoreCount: 0,
    }));
  }, [siteId]);

  const activePreset: NarrativePreset =
    NARRATIVE_PRESETS.find((p) => p.id === presetId) ?? NARRATIVE_PRESETS[0];

  const [inverseOverrides, setInverseOverrides] = useState<Partial<NarrativePreset['overrides']> | null>(null);

  const effectivePresetOverrides = useMemo(
    () => ({ ...activePreset.overrides, ...(inverseOverrides ?? {}) }),
    [activePreset, inverseOverrides]
  );

  const handleApplyInverseDesign = useCallback((design: InverseDesignResult) => {
    setInverseOverrides({
      riskAversionGamma: design.solvedGamma,
      wassersteinRadius: design.solvedWassersteinRadius,
      remediationCutoffYr: design.solvedCutoffYear,
    });
    setPresetRevision((r) => r + 1);
  }, []);

  const applyNarrativePreset = useCallback(
    (nextPresetId: NarrativePresetId, overrideModule?: ActiveModuleId) => {
      const found = NARRATIVE_PRESETS.find((p) => p.id === nextPresetId);
      if (!found) return;
      const targetMod = overrideModule ?? found.targetModule;
      setVisitedModules((v) => (v[targetMod] ? v : { ...v, [targetMod]: true }));
      setInverseOverrides(null);
      setPresetId(found.id);
      setSiteId(found.siteId);
      setJurisdictionId(found.jurisdictionId);
      setActiveModule(targetMod);
      setPresetRevision((r) => r + 1);
    },
    []
  );

  const handleToggleTheme = useCallback(
    (next?: ThemeMode) => {
      const target: ThemeMode = next ?? (theme === 'dark' ? 'cream' : 'dark');
      setTheme(target);
      if (authUser && authUser.emailVerified) {
        void upsertUserWorkspaceProfile({
          displayName: authUser.displayName || authUser.email || 'Researcher',
          preferredPersona: personaMode,
          preferredTheme: target,
        }).catch(() => {});
      }
    },
    [authUser, personaMode, theme]
  );

  const handleTogglePersona = useCallback(
    (next?: PersonaMode) => {
      const target: PersonaMode = next ?? (personaMode === 'research' ? 'executive' : 'research');
      setPersonaMode(target);
      if (authUser && authUser.emailVerified) {
        void upsertUserWorkspaceProfile({
          displayName: authUser.displayName || authUser.email || 'Researcher',
          preferredPersona: target,
          preferredTheme: theme,
        }).catch(() => {});
      }
    },
    [authUser, personaMode, theme]
  );

  const handleCopyShareLink = () => {
    if (typeof window === 'undefined') return;
    navigator.clipboard?.writeText(window.location.href);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const openDrawer = (tab: DrawerTab) => {
    setDrawerTab(tab);
    setDrawerOpen(true);
  };

  const allSitesList = useMemo(
    () => [...Object.values(BENCHMARK_SITES), ...customSites],
    [customSites]
  );
  const allJurisdictionsList = useMemo(
    () => [...Object.values(JURISDICTIONS), ...customJurisdictions],
    [customJurisdictions]
  );

  const site = useMemo(
    () =>
      allSitesList.find((s) => s.id === siteId) ?? BENCHMARK_SITES.site_afff_pfas,
    [allSitesList, siteId]
  );
  const jurisdiction = useMemo(
    () =>
      allJurisdictionsList.find((j) => j.id === jurisdictionId) ?? JURISDICTIONS.tasmania,
    [allJurisdictionsList, jurisdictionId]
  );

  const { effectiveSite: coupledSite, activeLinks: cascadeLinks } = useMemo(
    () => applyCrossModelCascadeToSite(site, cascadeState),
    [site, cascadeState]
  );

  // Defer heavy module inputs so Site / Rule Graph / Preset selects and buttons paint on frame 1
  const deferredSite = useDeferredValue(site);
  const deferredCoupledSite = useDeferredValue(coupledSite);
  const deferredJurisdiction = useDeferredValue(jurisdiction);
  const isContextSyncing =
    deferredSite !== site || deferredJurisdiction !== jurisdiction;

  const handleSaveCustomSite = useCallback((newSite: BenchmarkSite) => {
    setCustomSites((prev) => {
      const next = [...prev.filter((s) => s.id !== newSite.id), newSite];
      try {
        window.localStorage.setItem('telluris_custom_sites', JSON.stringify(next));
      } catch {
        // Ignore storage failure
      }
      return next;
    });
    setSiteId(newSite.id);
  }, []);

  const handleSaveCustomJurisdiction = useCallback((newJur: RegulatoryRuleGraph) => {
    setCustomJurisdictions((prev) => {
      const next = [...prev.filter((j) => j.id !== newJur.id), newJur];
      try {
        window.localStorage.setItem('telluris_custom_jurisdictions', JSON.stringify(next));
      } catch {
        // Ignore storage failure
      }
      return next;
    });
    setJurisdictionId(newJur.id);
  }, []);

  const handleApplyGwTimeSeries = useCallback(
    (override: GroundwaterTimeSeriesOverride | null) => {
      setCascadeState((prev) => ({ ...prev, gwSeriesOverride: override }));
    },
    []
  );

  const handleEcoCascade = useCallback((postAtt: number) => {
    setCascadeState((prev) =>
      prev.smnPostAtt !== null && Math.abs(prev.smnPostAtt - postAtt) < 1e-4
        ? prev
        : { ...prev, smnPostAtt: postAtt }
    );
  }, []);

  const handleSpdeCascade = useCallback(
    (info: {
      prbCount: number;
      prbTotalLengthM: number;
      prbAreaReductionShare: number;
      customBoreCount: number;
    }) => {
      setCascadeState((prev) =>
        prev.prbCount === info.prbCount &&
        prev.prbTotalLengthM === info.prbTotalLengthM &&
        Math.abs(prev.prbAreaReductionShare - info.prbAreaReductionShare) < 1e-4 &&
        prev.customBoreCount === info.customBoreCount
          ? prev
          : { ...prev, ...info }
      );
    },
    []
  );

  const handleCvarCascade = useCallback(
    (info: { divertedShare: number; directCost: number; cvar95: number }) => {
      setCascadeState((prev) =>
        Math.abs(prev.cvarDivertedShare - info.divertedShare) < 1e-4 &&
        prev.cvarDirectCost === info.directCost &&
        prev.cvar95 === info.cvar95
          ? prev
          : {
              ...prev,
              cvarDivertedShare: info.divertedShare,
              cvarDirectCost: info.directCost,
              cvar95: info.cvar95,
            }
      );
    },
    []
  );

  const runReceipt = useMemo(
    () =>
      computeRunReceipt({
        version: 'telluris-clm-2.3',
        module: activeModule,
        siteId,
        jurisdictionId,
        presetId,
      }),
    [activeModule, siteId, jurisdictionId, presetId]
  );

  const computeActiveSnapshot = useCallback(() => {
    const gamma = activePreset.overrides?.riskAversionGamma ?? 0.6;
    const censFrac =
      cascadeState.gwSeriesOverride?.empiricalCensoringRate ??
      activePreset.overrides?.censoringFraction ??
      0.42;
    const cvar = solveCvarReuse(coupledSite, jurisdiction, {
      volumeScale: 1.0,
      riskAversionGamma: gamma,
      alpha: 0.95,
      lorMultiplier: activePreset.overrides?.lorMultiplier ?? 1.0,
      reuseBlendCap: 5.0,
      encapBlendCap: 15.0,
      allowL3Reuse: false,
      enforceBlendingCaps: true,
      wassersteinRadius: activePreset.overrides?.wassersteinRadius ?? 0.05,
    });
    const evsi = computeEvsiAnalysis(cvar, gamma);
    const eco = runEconometricsModel(coupledSite, jurisdiction, {
      censoringFraction: censFrac,
      selectionBiasRho: activePreset.overrides?.selectionBiasRho ?? 0.55,
      instrumentStrengthF: 26,
      showGroundTruth: true,
    });
    const twin = runDigitalTwin(coupledSite, jurisdiction, {
      rainfallDeltaPct: activePreset.overrides?.rainfallDeltaPct ?? 0.2,
      pumpingRateM3Day: 80,
      remediationCutoffYr: activePreset.overrides?.remediationCutoffYr ?? 15,
      controlDecayHazard: activePreset.overrides?.controlDecayHazard ?? 0.022,
    });
    const totalVolM3 = Math.max(
      1,
      cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3 + cvar.currentNode.volLandfillM3
    );
    const divertedSharePct =
      ((cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3) / totalVolM3) * 100;
    return {
      cvar,
      evsi,
      metrics: {
        directCost: cvar.currentNode.directCostAud,
        cvar95: cvar.currentNode.cvarAud,
        savingsPct: cvar.savingsPct,
        divertedSharePct,
        postAtt: eco.summaries[0].postAtt,
        censoringPct: censFrac * 100,
        medianArrivalYr: twin.medianArrivalYr ?? -1,
        evsiNetValue: evsi.maxNetEvsiAud,
      },
    };
  }, [coupledSite, jurisdiction, activePreset, cascadeState.gwSeriesOverride]);

  const needsSnapshot = showDiffBar || cloudDrawerOpen || outputModalOpen;
  const activeSnapshot = useMemo(
    () => (needsSnapshot ? computeActiveSnapshot() : null),
    [needsSnapshot, computeActiveSnapshot]
  );

  const handleSelectSiteAndModule = useCallback(
    (sId: BenchmarkSiteId, mod: ActiveModuleId) => {
      setVisitedModules((v) => (v[mod] ? v : { ...v, [mod]: true }));
      setSiteId(sId);
      setActiveModule(mod);
    },
    []
  );

  const handleSelectJurisdiction = useCallback((jId: JurisdictionId) => {
    setJurisdictionId(jId);
  }, []);

  const handleLoadCloudScenario = useCallback((doc: SavedScenarioDoc) => {
    setVisitedModules((v) => (v[doc.moduleId] ? v : { ...v, [doc.moduleId]: true }));
    setSiteId(doc.siteId);
    setJurisdictionId(doc.jurisdictionId);
    setPresetId(doc.presetId);
    setActiveModule(doc.moduleId);
    setPresetRevision((r) => r + 1);
  }, []);

  const handleQuickOverleafZip = useCallback(() => {
    const snap = activeSnapshot ?? computeActiveSnapshot();
    const verification = runCrossModuleVerificationSuite(site, jurisdiction);
    void downloadOverleafStarterZip({
      site,
      jurisdiction,
      receipt: runReceipt,
      cvar: snap.cvar,
      evsi: snap.evsi,
      verification,
    });
  }, [activeSnapshot, computeActiveSnapshot, site, jurisdiction, runReceipt]);

  const handleExportPortableBundle = useCallback(() => {
    const bundle = buildPortableRunBundle({
      module: activeModule,
      siteId,
      jurisdictionId,
      presetId,
      cascadeState,
      customSites,
      customJurisdictions,
    });
    downloadPortableRunBundle(bundle);
    showToast(`Exported deterministic bundle (${bundle.receipt.slice(0, 18)}…)`);
  }, [activeModule, siteId, jurisdictionId, presetId, cascadeState, customSites, customJurisdictions, showToast]);

  const handleImportFileText = useCallback(
    (rawText: string, filename: string) => {
      const lower = filename.toLowerCase();
      if (lower.endsWith('.json')) {
        const bundle = parsePortableRunBundle(rawText);
        if (!bundle) {
          showToast(`Invalid .telluris.json bundle: ${filename}`);
          return;
        }
        if (bundle.state.customSites?.length) {
          setCustomSites(bundle.state.customSites);
        }
        if (bundle.state.customJurisdictions?.length) {
          setCustomJurisdictions(bundle.state.customJurisdictions);
        }
        setVisitedModules((v) =>
          v[bundle.state.module] ? v : { ...v, [bundle.state.module]: true }
        );
        setSiteId(bundle.state.siteId);
        setJurisdictionId(bundle.state.jurisdictionId);
        setPresetId(bundle.state.presetId);
        setActiveModule(bundle.state.module);
        setCascadeState(bundle.state.cascadeState);
        setPresetRevision((r) => r + 1);
        showToast(`Restored reproducible bundle ${filename} (${bundle.receipt.slice(0, 16)}…)`);
        return;
      }

      // Otherwise parse as lab CSV (NATA / EPA WQP / NORMAN) and couple censoring rate live
      try {
        const parsed = parseEnvironmentalCsv(rawText, filename);
        const censRate = parsed.censoringRate;
        const detectedVals = parsed.records.filter((r) => !r.censored).map((r) => r.value);
        const meanDetected =
          detectedVals.length > 0
            ? detectedVals.reduce((s, v) => s + v, 0) / detectedVals.length
            : parsed.records.reduce((s, r) => s + r.value, 0) / Math.max(1, parsed.records.length);
        const maxDetected = Math.max(
          ...(detectedVals.length > 0 ? detectedVals : parsed.records.map((r) => r.value)),
          0.01
        );
        const uniqueWells = new Set(parsed.records.map((r) => r.stationId)).size;
        const roundsDetected = Math.max(
          1,
          new Set(parsed.records.map((r) => r.sampleDate ?? 'Round-1')).size
        );
        setCascadeState((prev) => ({
          ...prev,
          coupled: true,
          gwSeriesOverride: {
            filename,
            totalRows: parsed.records.length,
            uniqueWells,
            roundsDetected,
            empiricalCensoringRate: censRate,
            meanDetectedConc: meanDetected,
            maxDetectedConc: maxDetected,
          },
        }));
        const readingsPreview = parsed.records
          .slice(0, 14)
          .map((r) => (r.censored ? `<${r.lor}` : String(r.value)))
          .join(', ');
        setAuditPrefill(readingsPreview);
        showToast(
          `Ingested ${parsed.records.length} lab rows from ${filename} (${(
            censRate * 100
          ).toFixed(0)}% <LOR linked to Models A–E)`
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : `Could not parse ${filename}`);
      }
    },
    [showToast]
  );

  const handleApplyFirmTemplate = useCallback(
    (tpl: FirmTemplate) => {
      setInverseOverrides({
        riskAversionGamma: tpl.riskAversionGamma,
        wassersteinRadius: tpl.wassersteinRadius,
      });
      setJurisdictionId(tpl.jurisdictionId);
      setPresetRevision((r) => r + 1);
      showToast(
        `Applied firm template "${tpl.name}" (γ=${tpl.riskAversionGamma.toFixed(
          2
        )}, ε=${tpl.wassersteinRadius.toFixed(2)})`
      );
    },
    [showToast]
  );

  const handleApplyWizardRecommendation = useCallback(
    (plan: {
      siteId: BenchmarkSiteId;
      jurisdictionId: JurisdictionId;
      censoringFraction: number;
      riskAversionGamma: number;
      wassersteinRadius: number;
      targetModule: ActiveModuleId;
      summaryNote: string;
    }) => {
      setSiteId(plan.siteId);
      setJurisdictionId(plan.jurisdictionId);
      setInverseOverrides({
        censoringFraction: plan.censoringFraction,
        riskAversionGamma: plan.riskAversionGamma,
        wassersteinRadius: plan.wassersteinRadius,
      });
      setPresetRevision((r) => r + 1);
      navigateModule(plan.targetModule);
      showToast(plan.summaryNote);
    },
    [navigateModule, showToast]
  );

  const handleApplyLabQaDataset = useCallback(
    (
      override: GroundwaterTimeSeriesOverride,
      readingsPreview: string,
      summaryNote: string
    ) => {
      setCascadeState((prev) => ({
        ...prev,
        coupled: true,
        gwSeriesOverride: override,
      }));
      setAuditPrefill(readingsPreview);
      showToast(summaryNote);
    },
    [showToast]
  );

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingFile) setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        const file = e.dataTransfer.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => handleImportFileText(String(reader.result ?? ''), file.name);
        reader.readAsText(file);
      }}
      className="min-h-screen flex flex-col overflow-x-hidden bg-[#e8e3dc] dark:bg-[#0f0f0f] text-[#18181b] dark:text-[#f3f1ec] transition-colors duration-150 relative"
    >
      {/* Global Drag-and-Drop Overlay for Lab CSVs & .telluris.json Bundles */}
      {isDraggingFile && (
        <div className="fixed inset-0 z-50 bg-[#0f0f0f]/75 flex items-center justify-center p-6 pointer-events-none">
          <div className="max-w-md w-full rounded-lg border-2 border-dashed border-[#dc2626] bg-[#f8f5ef] dark:bg-[#161616] p-8 text-center shadow-2xl">
            <Upload className="w-8 h-8 text-[#b91c1c] dark:text-[#f87171] mx-auto mb-3" />
            <div className="font-editorial text-lg font-bold">
              Drop Lab CSV or .telluris.json Bundle
            </div>
            <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-1">
              Auto-detects &lt;LOR censoring flags for Models A–E or restores a deterministic peer-review snapshot.
            </p>
          </div>
        </div>
      )}

      {/* Non-intrusive Action Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-md px-4 py-2.5 rounded-md border border-[#9fd0c4] dark:border-[#1e3d36] bg-[#eef5f3] dark:bg-[#10201c] text-xs font-medium text-[#0f766e] dark:text-[#34d399] shadow-lg"
        >
          {toastMessage}
        </div>
      )}
      {/* Bar 1: Clean Single-Row Top Navigation */}
      <header className="sticky top-0 z-30 relative bg-[#f4f1ea] dark:bg-[#141414] border-b border-[#cfc8bc] dark:border-[#262626]">
        {isContextSyncing && (
          <div className="absolute top-0 left-0 right-0 h-[2px] overflow-hidden bg-transparent pointer-events-none">
            <div className="h-full w-1/2 bg-[#dc2626] telluris-loading-bar" />
          </div>
        )}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Brand */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              navigateModule('home');
            }}
            className="font-editorial text-lg font-bold tracking-tight text-[#18181b] dark:text-[#f3f1ec] whitespace-nowrap shrink-0"
          >
            Telluris CLM
          </a>

          {/* Unified 8-View Navigation */}
          <nav
            aria-label="Scientific Models"
            className="hidden lg:flex items-center gap-1 overflow-x-auto"
          >
            {NAV_ITEMS.map((item) => {
              const active = displayedModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onMouseEnter={() => prefetchModule(item.id)}
                  onFocus={() => prefetchModule(item.id)}
                  onClick={() => navigateModule(item.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#b91c1c] text-white shadow-xs'
                      : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc] dark:hover:bg-[#222222]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Action Cluster: Tools Popover + Theme + CmdK + Export Kit */}
          <div className="flex items-center gap-2 shrink-0">
            <div ref={toolsRef} className="relative">
              <button
                type="button"
                onClick={() => setToolsOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                  toolsOpen
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] border-[#18181b] dark:border-[#f3f1ec]'
                    : 'bg-[#f8f5ef] dark:bg-[#1a1a1a] text-[#18181b] dark:text-[#f3f1ec] border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c]'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                Tools
                <ChevronDown className="w-3 h-3" />
              </button>

              {toolsOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-lg border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f8f5ef] dark:bg-[#18181b] shadow-xl p-2 z-50 space-y-2 text-xs">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    Guided Intake &amp; QA/QC
                  </div>
                  <button
                    type="button"
                    onClick={() => { setWizardOpen(true); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#f87171]" />
                    <span>Guided Compliance Decision Wizard</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setLabQaOpen(true); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <FlaskConical className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                    <span>Lab EDD CSV Validator &amp; QA/QC</span>
                  </button>

                  <div className="border-t border-[#e0d9ce] dark:border-[#2a2a2a] pt-1.5 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    Analysis &amp; Stress-Tests
                  </div>
                  <button
                    type="button"
                    onClick={() => { setStressLabOpen(true); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <Activity className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#f87171]" />
                    <span>Stress Lab (Sobol &amp; Monte Carlo)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setCustomDataOpen(true); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <Database className="w-3.5 h-3.5 text-[#1d4e89] dark:text-[#60a5fa]" />
                    <span>Custom Data &amp; Rule Graph Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMatrixStudioOpen(true); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <Globe2 className="w-3.5 h-3.5 text-[#9a7332]" />
                    <span>7-Jurisdiction Matrix &amp; Batch CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setQuickCalcOpen(true); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <Calculator className="w-3.5 h-3.5 text-[#9a7332]" />
                    <span>30-Sec ½-LOR Bias Scorecard</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { openDrawer('parity'); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                    <span>Cross-Lang Parity &amp; Validation</span>
                  </button>

                  <div className="border-t border-[#e0d9ce] dark:border-[#2a2a2a] pt-1.5 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    Outputs, Cloud &amp; Tours
                  </div>
                  <button
                    type="button"
                    onClick={() => { setOutputModalOpen(true); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <FileCheck2 className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                    <span>Audit PDF, Paper Mode &amp; Deck</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setCloudDrawerOpen(true); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <Cloud className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                    <span>{authUser ? 'Cloud Dossiers' : 'Cloud Save & Sync'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowDiffBar((v) => !v); setToolsOpen(false); }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <GitCompare className="w-3.5 h-3.5 text-[#0f766e]" />
                      Scenario A/B Comparison Bar
                    </span>
                    <span className="font-mono text-[10px]">{showDiffBar ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { handleCopyShareLink(); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{copiedLink ? 'Link Copied!' : 'Copy Shareable Scenario Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTourOpen(true); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <Compass className="w-3.5 h-3.5 text-[#0f766e]" />
                    <span>Quick Interactive Walkthrough</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setWalkthroughOpen(true); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <BookOpenCheck className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#f87171]" />
                    <span>3-Minute Technical Tour</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                const hash = encodeScenarioPermalink({
                  siteId,
                  jurisdictionId,
                  module: activeModule,
                  presetId,
                  personaMode,
                });
                const url = `${window.location.origin}${window.location.pathname}${hash}`;
                window.history.replaceState(null, '', hash);
                navigator.clipboard?.writeText(url).catch(() => {});
                setLinkCopied(true);
                window.setTimeout(() => setLinkCopied(false), 2000);
              }}
              title="Copy shareable scenario permalink"
              className="p-2 rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f8f5ef] dark:bg-[#1a1a1a] hover:border-[#b91c1c] transition-colors cursor-pointer"
            >
              {linkCopied ? <Check className="w-3.5 h-3.5 text-[#0f766e]" /> : <Link2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => handleToggleTheme()}
              title={`Switch to ${theme === 'dark' ? 'Cream' : 'Dark'} theme`}
              className="p-2 rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f8f5ef] dark:bg-[#1a1a1a] hover:border-[#b91c1c] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono font-medium bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded-md hover:border-[#b91c1c] transition-colors cursor-pointer"
              title="Command Palette (Cmd+K / Ctrl+K)"
            >
              <Command className="w-3 h-3" />K
            </button>

            <button
              type="button"
              onClick={() => openDrawer('manuscript')}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#b91c1c] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Export Kit
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Model Switcher (>=40px touch targets) */}
        <div className="lg:hidden border-t border-[#cfc8bc] dark:border-[#262626] px-4 py-2 flex items-center gap-1.5 overflow-x-auto touch-scroll-x bg-[#f4f1ea] dark:bg-[#141414]">
          {NAV_ITEMS.map((item) => {
            const active = displayedModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onTouchStart={() => prefetchModule(item.id)}
                onClick={() => navigateModule(item.id)}
                className={`min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#b91c1c] text-white'
                    : 'text-[#524d46] dark:text-[#a8a298] hover:bg-[#e8e3dc] dark:hover:bg-[#222222]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Bar 2: Slim Context Ribbon (Site · Rule Graph · Preset · Mode/Cascade) */}
      <div className="bg-[#efebe3] dark:bg-[#121212] border-b border-[#cfc8bc] dark:border-[#242424]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Benchmark Site Selector */}
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="global-site"
                className="text-xs font-medium text-[#645f57] dark:text-[#9c968d] whitespace-nowrap"
              >
                Site
              </label>
              <select
                id="global-site"
                value={site.id}
                onChange={(e) => setSiteId(e.target.value as BenchmarkSiteId)}
                disabled={isReadOnlyView}
                className="max-w-[220px] sm:max-w-none text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded px-2.5 py-1 focus:outline-none focus:border-[#b91c1c] disabled:opacity-60"
              >
                <optgroup label="Global Benchmark Sites (9)">
                  {Object.values(BENCHMARK_SITES).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code}: {s.name} ({s.analyte})
                    </option>
                  ))}
                </optgroup>
                {customSites.length > 0 && (
                  <optgroup label={`Custom User Sites (${customSites.length})`}>
                    {customSites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code}: {s.name} ({s.analyte})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            {/* Regulatory Rule Graph Selector */}
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="global-jurisdiction"
                className="text-xs font-medium text-[#645f57] dark:text-[#9c968d] whitespace-nowrap"
              >
                Rule Graph
              </label>
              <select
                id="global-jurisdiction"
                value={jurisdiction.id}
                onChange={(e) => setJurisdictionId(e.target.value as JurisdictionId)}
                disabled={isReadOnlyView}
                className="max-w-[220px] sm:max-w-none text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded px-2.5 py-1 focus:outline-none focus:border-[#b91c1c] disabled:opacity-60"
              >
                <optgroup label="Global Rule Graphs (7)">
                  {Object.values(JURISDICTIONS).map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.name}
                    </option>
                  ))}
                </optgroup>
                {customJurisdictions.length > 0 && (
                  <optgroup label={`Custom Rule Graphs (${customJurisdictions.length})`}>
                    {customJurisdictions.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            {/* Narrative Stress-Test Preset Selector */}
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="global-preset"
                className="text-xs font-medium text-[#645f57] dark:text-[#9c968d] whitespace-nowrap"
              >
                Preset
              </label>
              <select
                id="global-preset"
                value={presetId}
                onChange={(e) => applyNarrativePreset(e.target.value as NarrativePresetId)}
                className="text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded px-2.5 py-1 focus:outline-none focus:border-[#b91c1c]"
              >
                {NARRATIVE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {/* Undo / Redo */}
            <div className="inline-flex items-center border border-[#cfc8bc] dark:border-[#2e2e2e] rounded overflow-hidden bg-[#f8f5ef] dark:bg-[#1a1a1a]">
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyPast.length === 0}
                title="Undo (Cmd+Z)"
                className="p-1.5 text-[#524d46] dark:text-[#a8a298] hover:bg-[#e8e3dc] dark:hover:bg-[#262626] disabled:opacity-35"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={historyFuture.length === 0}
                title="Redo (Cmd+Shift+Z)"
                className="p-1.5 border-l border-[#cfc8bc] dark:border-[#2e2e2e] text-[#524d46] dark:text-[#a8a298] hover:bg-[#e8e3dc] dark:hover:bg-[#262626] disabled:opacity-35"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Portable .telluris Bundle Export / Import */}
            <input
              ref={bundleInputRef}
              type="file"
              accept=".json,.csv,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const reader = new FileReader();
                reader.onload = () => handleImportFileText(String(reader.result ?? ''), f.name);
                reader.readAsText(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={handleExportPortableBundle}
              title="Export deterministic .telluris.json peer-review bundle"
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-[#cfc8bc] dark:border-[#2e2e2e] rounded bg-[#f8f5ef] dark:bg-[#1a1a1a] hover:border-[#b91c1c]"
            >
              <Save className="w-3 h-3" />
              Save
            </button>
            <button
              type="button"
              onClick={() => bundleInputRef.current?.click()}
              title="Load .telluris.json bundle or Lab EDD CSV"
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-[#cfc8bc] dark:border-[#2e2e2e] rounded bg-[#f8f5ef] dark:bg-[#1a1a1a] hover:border-[#0f766e]"
            >
              <FolderUp className="w-3 h-3" />
              Load
            </button>

            {/* Collapsible Left Control Rail Toggle (visible on scientific modules) */}
            {activeModule !== 'home' && activeModule !== 'portfolio' && (
              <button
                type="button"
                onClick={() => setRailsCollapsed((v) => !v)}
                title={railsCollapsed ? 'Show left parameter rail' : 'Collapse left parameter rail for full-width figures'}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border rounded transition-colors ${
                  railsCollapsed
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] border-[#18181b] dark:border-[#f3f1ec]'
                    : 'bg-[#f8f5ef] dark:bg-[#1a1a1a] text-[#524d46] dark:text-[#a8a298] border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c]'
                }`}
              >
                {railsCollapsed ? (
                  <>
                    <PanelLeftOpen className="w-3 h-3" />
                    Show Controls
                  </>
                ) : (
                  <>
                    <PanelLeftClose className="w-3 h-3" />
                    <span className="hidden md:inline">Hide Controls</span>
                  </>
                )}
              </button>
            )}

            <div
              role="group"
              aria-label="Audience Persona Mode"
              className="inline-flex items-center p-0.5 bg-[#e2dcd2] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded"
            >
              <button
                type="button"
                onClick={() => handleTogglePersona('research')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-xs transition-colors cursor-pointer ${
                  personaMode === 'research'
                    ? 'bg-[#262626] text-white'
                    : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                }`}
              >
                <GraduationCap className="w-3 h-3" />
                Research
              </button>
              <button
                type="button"
                onClick={() => handleTogglePersona('executive')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-xs transition-colors cursor-pointer ${
                  personaMode === 'executive'
                    ? 'bg-[#b91c1c] text-white'
                    : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                }`}
              >
                <Briefcase className="w-3 h-3" />
                Executive
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCascadeState((prev) => ({ ...prev, coupled: !prev.coupled }))}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border rounded transition-colors cursor-pointer ${
                cascadeState.coupled
                  ? 'bg-[#eef5f3] dark:bg-[#11221e] text-[#0f766e] dark:text-[#34d399] border-[#9fd0c4] dark:border-[#1e3d36]'
                  : 'text-[#645f57] dark:text-[#9c968d] bg-[#f8f5ef] dark:bg-[#1a1a1a] border-[#cfc8bc] dark:border-[#2e2e2e]'
              }`}
              title="Link Models A–C outputs live into Models D & E"
            >
              <GitBranch className="w-3 h-3" />
              {cascadeState.coupled ? 'Cascade: Linked' : 'Independent'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Scientific Workbench Stage */}
      <main
        id="top"
        data-rails-collapsed={
          railsCollapsed && activeModule !== 'home' && activeModule !== 'portfolio'
            ? 'true'
            : 'false'
        }
        className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5"
      >
        {showDiffBar && activeSnapshot && (
          <Suspense fallback={null}>
            <ScenarioDiffBar
              currentSnapshot={{
                siteCode: site.code,
                jurisdictionCode: jurisdiction.frameworkCode,
                currency: jurisdiction.currency,
                directCost: activeSnapshot.metrics.directCost,
                cvar95: activeSnapshot.metrics.cvar95,
                savingsPct: activeSnapshot.metrics.savingsPct,
                divertedSharePct: activeSnapshot.metrics.divertedSharePct,
                evsiNetAud: activeSnapshot.metrics.evsiNetValue,
                postAtt: activeSnapshot.metrics.postAtt,
                censoringPct: activeSnapshot.metrics.censoringPct,
                medianArrivalYr:
                  activeSnapshot.metrics.medianArrivalYr > 0
                    ? activeSnapshot.metrics.medianArrivalYr
                    : null,
                receipt: runReceipt,
              }}
            />
          </Suspense>
        )}
        <Suspense
          fallback={
            <div className="py-12 text-center text-xs font-mono text-[#6b645c] dark:text-[#9c968d]">
              Loading Telluris module…
            </div>
          }
        >
        {/* Read-Only Stakeholder Viewer Banner */}
        {isReadOnlyView && (
          <div className="mb-5 px-4 py-3 rounded border border-[#b7dad2] dark:border-[#1e3d36] bg-[#eef5f3] dark:bg-[#10201c] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#0f766e] dark:text-[#34d399]">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                <strong>Stakeholder Read-Only Briefing Mode</strong> · {site.code} ({site.name}) ·{' '}
                {jurisdiction.frameworkCode} · Verified Receipt{' '}
                <span className="font-mono">{runReceipt}</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOutputModalOpen(true)}
                className="px-3 py-1.5 text-xs font-medium bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] rounded hover:opacity-90 transition-opacity"
              >
                Print Audit PDF
              </button>
              <button
                type="button"
                onClick={() => setIsReadOnlyView(false)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0f766e] dark:text-[#34d399] border border-[#0f766e]/40 rounded hover:bg-[#0f766e]/10 transition-colors"
              >
                <Unlock className="w-3.5 h-3.5" />
                Unlock Full Workbench
              </button>
            </div>
          </div>
        )}

        {visitedModules.home && (
          <KeepAliveSlot active={activeModule === 'home'}>
            <CommandHomeDashboard
              site={deferredCoupledSite}
              jurisdiction={deferredJurisdiction}
              allSites={allSitesList}
              allJurisdictions={allJurisdictionsList}
              receipt={runReceipt}
              cascadeLinks={cascadeLinks}
              empiricalCensoringRate={cascadeState.gwSeriesOverride?.empiricalCensoringRate ?? null}
              onNavigateModule={navigateModule}
              onSelectSiteAndModule={handleSelectSiteAndModule}
              onOpenWizard={() => setWizardOpen(true)}
              onOpenLabQa={() => setLabQaOpen(true)}
              onOpenOutputPdf={() => setOutputModalOpen(true)}
              onToggleDiffBar={() => setShowDiffBar((v) => !v)}
              onOpenMatrixStudio={() => setMatrixStudioOpen(true)}
            />
          </KeepAliveSlot>
        )}

        {visitedModules.econometrics && (
          <KeepAliveSlot active={activeModule === 'econometrics'}>
            <EconometricsModule
              site={deferredSite}
              jurisdiction={deferredJurisdiction}
              presetOverrides={effectivePresetOverrides}
              presetRevision={presetRevision}
              receipt={runReceipt}
              personaMode={personaMode}
              empiricalCensoringRate={cascadeState.gwSeriesOverride?.empiricalCensoringRate ?? null}
              onCascadeUpdate={handleEcoCascade}
            />
          </KeepAliveSlot>
        )}
        {visitedModules.spde && (
          <KeepAliveSlot active={activeModule === 'spde'}>
            <SpatialSpdeModule
              site={deferredSite}
              jurisdiction={deferredJurisdiction}
              receipt={runReceipt}
              personaMode={personaMode}
              onCascadeUpdate={handleSpdeCascade}
            />
          </KeepAliveSlot>
        )}
        {visitedModules.cvar && (
          <KeepAliveSlot active={activeModule === 'cvar'}>
            <CvarReuseModule
              site={deferredSite}
              jurisdiction={deferredJurisdiction}
              presetOverrides={effectivePresetOverrides}
              presetRevision={presetRevision}
              receipt={runReceipt}
              personaMode={personaMode}
              onCascadeUpdate={handleCvarCascade}
            />
          </KeepAliveSlot>
        )}
        {visitedModules.csm && (
          <KeepAliveSlot active={activeModule === 'csm'}>
            <CausalCsmModule
              site={deferredCoupledSite}
              jurisdiction={deferredJurisdiction}
              presetOverrides={effectivePresetOverrides}
              presetRevision={presetRevision}
              receipt={runReceipt}
              personaMode={personaMode}
              cascadeLinks={cascadeLinks}
            />
          </KeepAliveSlot>
        )}
        {visitedModules.twin && (
          <KeepAliveSlot active={activeModule === 'twin'}>
            <DigitalTwinModule
              site={deferredCoupledSite}
              jurisdiction={deferredJurisdiction}
              presetOverrides={effectivePresetOverrides}
              presetRevision={presetRevision}
              receipt={runReceipt}
              personaMode={personaMode}
              cascadeLinks={cascadeLinks}
            />
          </KeepAliveSlot>
        )}
        {visitedModules.frontier && (
          <KeepAliveSlot active={activeModule === 'frontier'}>
            <FrontierLabModule
              site={deferredCoupledSite}
              jurisdiction={deferredJurisdiction}
              receipt={runReceipt}
              personaMode={personaMode}
              onSelectSiteAndModule={handleSelectSiteAndModule}
              onApplyInverseDesign={handleApplyInverseDesign}
            />
          </KeepAliveSlot>
        )}
        {visitedModules.nexus && (
          <KeepAliveSlot active={activeModule === 'nexus'}>
            <NexusStudioModule
              site={deferredCoupledSite}
              jurisdiction={deferredJurisdiction}
              receipt={runReceipt}
            />
          </KeepAliveSlot>
        )}
        {visitedModules.portfolio && (
          <KeepAliveSlot active={activeModule === 'portfolio'}>
            <EqualEarthAtlas
              activeSite={deferredSite}
              activeJurisdiction={deferredJurisdiction}
              allSites={allSitesList}
              allJurisdictions={allJurisdictionsList}
              onSelectJurisdiction={handleSelectJurisdiction}
              onSelectSiteAndModule={handleSelectSiteAndModule}
              receipt={runReceipt}
            />
          </KeepAliveSlot>
        )}
        </Suspense>
      </main>

      {tourOpen && (
        <Suspense fallback={null}>
          <GuidedSpotlightTour
            open={tourOpen}
            onClose={() => setTourOpen(false)}
            onNavigateModule={navigateModule}
          />
        </Suspense>
      )}

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#cfc8bc] dark:border-[#242424] bg-[#f4f1ea] dark:bg-[#141414] mt-8">
        <div className="max-w-[1440px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-[#645f57] dark:text-[#9c968d]">
          <div>
            Telluris CLM · Causal-Stochastic Contaminated Land Decision Science Workbench
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span>{site.code}</span>
            <span aria-hidden="true">·</span>
            <span>{jurisdiction.frameworkCode}</span>
            <span aria-hidden="true">·</span>
            <span>{runReceipt}</span>
          </div>
        </div>
      </footer>

      {/* Conditionally Mounted Lazy Drawers & Modals (Zero Overhead While Closed) */}
      {drawerOpen && (
        <Suspense fallback={null}>
          <PipelineContractsDrawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            receipt={runReceipt}
            initialTab={drawerTab}
          />
        </Suspense>
      )}

      {walkthroughOpen && (
        <Suspense fallback={null}>
          <RefereeWalkthroughDrawer
            open={walkthroughOpen}
            onClose={() => setWalkthroughOpen(false)}
            onNavigateStep={(mod, pId) => {
              if (pId) {
                applyNarrativePreset(pId, mod);
              } else {
                navigateModule(mod);
              }
            }}
            onOpenManuscriptKit={() => openDrawer('manuscript')}
            receipt={runReceipt}
          />
        </Suspense>
      )}

      {cloudDrawerOpen && activeSnapshot && (
        <Suspense fallback={null}>
          <CloudWorkspaceDrawer
            open={cloudDrawerOpen}
            onClose={() => setCloudDrawerOpen(false)}
            user={authUser}
            site={site}
            jurisdiction={jurisdiction}
            activeModule={activeModule}
            presetId={presetId}
            receipt={runReceipt}
            activeMetrics={activeSnapshot.metrics}
            onLoadScenario={handleLoadCloudScenario}
          />
        </Suspense>
      )}

      {quickCalcOpen && (
        <Suspense fallback={null}>
          <QuickBiasCalculatorModal
            open={quickCalcOpen}
            onClose={() => setQuickCalcOpen(false)}
            currency={jurisdiction.currency}
            initialReadings={auditPrefill}
            onOpenFullSolver={() => navigateModule('cvar')}
          />
        </Suspense>
      )}

      {matrixStudioOpen && (
        <Suspense fallback={null}>
          <MultiJurisdictionBatchModal
            open={matrixStudioOpen}
            onClose={() => setMatrixStudioOpen(false)}
            site={coupledSite}
            activeJurisdiction={jurisdiction}
            allJurisdictions={allJurisdictionsList}
            onSelectJurisdiction={handleSelectJurisdiction}
            onApplyFirmTemplate={handleApplyFirmTemplate}
          />
        </Suspense>
      )}

      {stressLabOpen && (
        <Suspense fallback={null}>
          <StressTestStudioModal
            open={stressLabOpen}
            onClose={() => setStressLabOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            allJurisdictions={allJurisdictionsList}
            receipt={runReceipt}
          />
        </Suspense>
      )}

      {customDataOpen && (
        <Suspense fallback={null}>
          <CustomDataStudioModal
            open={customDataOpen}
            onClose={() => setCustomDataOpen(false)}
            existingCustomSites={customSites}
            existingCustomJurisdictions={customJurisdictions}
            gwOverride={cascadeState.gwSeriesOverride}
            onSaveCustomSite={handleSaveCustomSite}
            onSaveCustomJurisdiction={handleSaveCustomJurisdiction}
            onApplyGwTimeSeries={handleApplyGwTimeSeries}
          />
        </Suspense>
      )}

      {outputModalOpen && activeSnapshot && (
        <Suspense fallback={null}>
          <OutputPublishModal
            open={outputModalOpen}
            onClose={() => setOutputModalOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            activeModule={activeModule}
            presetId={presetId}
            receipt={runReceipt}
            cascadeState={cascadeState}
            cascadeLinks={cascadeLinks}
            snapshot={activeSnapshot}
            onJumpToModule={navigateModule}
            onEnterReadOnlyPreview={() => {
              setPersonaMode('executive');
              setIsReadOnlyView(true);
            }}
          />
        </Suspense>
      )}

      {wizardOpen && (
        <Suspense fallback={null}>
          <ComplianceWizardModal
            open={wizardOpen}
            onClose={() => setWizardOpen(false)}
            currentSiteId={siteId}
            currentJurisdictionId={jurisdictionId}
            onApplyRecommendation={handleApplyWizardRecommendation}
          />
        </Suspense>
      )}

      {labQaOpen && (
        <Suspense fallback={null}>
          <LabEddQaModal
            open={labQaOpen}
            onClose={() => setLabQaOpen(false)}
            onApplyCleanDataset={handleApplyLabQaDataset}
          />
        </Suspense>
      )}

      {cmdOpen && (
        <Suspense fallback={null}>
          <CommandPaletteModal
            open={cmdOpen}
            onClose={() => setCmdOpen(false)}
            theme={theme}
            personaMode={personaMode}
            cascadeCoupled={cascadeState.coupled}
            onSelectModule={navigateModule}
            onApplyPreset={(pId) => applyNarrativePreset(pId)}
            onToggleTheme={() => handleToggleTheme()}
            onTogglePersona={() => handleTogglePersona()}
            onToggleCascade={() =>
              setCascadeState((prev) => ({ ...prev, coupled: !prev.coupled }))
            }
            onOpenStressLab={() => setStressLabOpen(true)}
            onOpenCustomData={() => setCustomDataOpen(true)}
            onOpenOutputPublish={() => setOutputModalOpen(true)}
            onOpenMatrixStudio={() => setMatrixStudioOpen(true)}
            onOpenWizard={() => setWizardOpen(true)}
            onOpenLabQa={() => setLabQaOpen(true)}
            onOpenCloudWorkspaces={() => setCloudDrawerOpen(true)}
            onOpenQuickCalc={() => setQuickCalcOpen(true)}
            onOpenWalkthrough={() => setWalkthroughOpen(true)}
            onOpenVerification={() => openDrawer('verification')}
            onOpenParity={() => openDrawer('parity')}
            onDownloadOverleafZip={handleQuickOverleafZip}
          />
        </Suspense>
      )}
    </div>
  );
}

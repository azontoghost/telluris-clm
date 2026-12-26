import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import {
  BENCHMARK_SITES,
  BenchmarkSite,
  BenchmarkSiteId,
  JURISDICTIONS,
  JurisdictionId,
  RegulatoryRuleGraph,
} from './data/benchmarks';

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
  econometrics: loadEconometrics,
  spde: loadSpde,
  cvar: loadCvar,
  csm: loadCsm,
  twin: loadTwin,
  portfolio: loadPortfolio,
  frontier: loadFrontier,
  nexus: loadNexus,
};

const EconometricsModule = lazy(loadEconometrics);
const SpatialSpdeModule = lazy(loadSpde);
const CvarReuseModule = lazy(loadCvar);
const CausalCsmModule = lazy(loadCsm);
const DigitalTwinModule = lazy(loadTwin);
const EqualEarthAtlas = lazy(loadPortfolio);
const FrontierLabModule = lazy(loadFrontier);
const NexusStudioModule = lazy(loadNexus);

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

import type { InverseDesignResult } from './models/novelDecisionEngine';
import type { DrawerTab } from './components/PipelineContractsDrawer';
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
  GitBranch,
  GitCompare,
  GraduationCap,
  Link2,
  Lock,
  Moon,
  Sun,
  Unlock,
  Wrench,
} from 'lucide-react';

type ThemeMode = 'dark' | 'cream';
type PersonaMode = 'research' | 'executive';

const NAV_ITEMS: { id: ActiveModuleId; label: string }[] = [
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
} {
  if (typeof window === 'undefined') {
    return {
      module: 'cvar',
      siteId: 'site_afff_pfas',
      jurisdictionId: 'tasmania',
      presetId: 'baseline',
      readOnly: false,
    };
  }
  const sp = new URLSearchParams(window.location.search);
  const qMod = sp.get('module') as ActiveModuleId | null;
  const qSite = sp.get('site') as BenchmarkSiteId | null;
  const qJur = sp.get('jur') as JurisdictionId | null;
  const qPreset = sp.get('preset') as NarrativePresetId | null;
  const readOnly = sp.get('view') === 'readonly';

  const module = qMod && VALID_MODULES.includes(qMod) ? qMod : 'cvar';
  const siteId = qSite ? qSite : 'site_afff_pfas';
  const jurisdictionId = qJur ? qJur : 'tasmania';
  const presetId =
    qPreset && NARRATIVE_PRESETS.some((p) => p.id === qPreset) ? qPreset : 'baseline';

  return { module, siteId, jurisdictionId, presetId, readOnly };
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

  const [cascadeState, setCascadeState] = useState<CrossModelCascadeState>(INITIAL_CASCADE_STATE);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('manuscript');
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const [cloudDrawerOpen, setCloudDrawerOpen] = useState(false);
  const [quickCalcOpen, setQuickCalcOpen] = useState(false);
  const [stressLabOpen, setStressLabOpen] = useState(false);
  const [customDataOpen, setCustomDataOpen] = useState(false);
  const [outputModalOpen, setOutputModalOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [showDiffBar, setShowDiffBar] = useState(false);
  const toolsRef = useRef<HTMLDivElement | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [pendingModule, setPendingModule] = useState<ActiveModuleId | null>(null);
  const [isNavPending, startNavTransition] = useTransition();
  const prefetchedRef = useRef<Set<string>>(new Set());

  const prefetchModule = useCallback((mod: ActiveModuleId) => {
    if (prefetchedRef.current.has(mod)) return;
    prefetchedRef.current.add(mod);
    const loader = MODULE_PREFETCHERS[mod];
    if (loader) {
      void loader();
    }
  }, []);

  const navigateModule = useCallback((nextMod: ActiveModuleId) => {
    setPendingModule(nextMod);
    startNavTransition(() => {
      setActiveModule(nextMod);
      setPendingModule(null);
    });
  }, []);

  const displayedModule = pendingModule ?? activeModule;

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

  // Global Cmd+K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
      setPendingModule(targetMod);
      startNavTransition(() => {
        setInverseOverrides(null);
        setPresetId(found.id);
        setSiteId(found.siteId);
        setJurisdictionId(found.jurisdictionId);
        setActiveModule(targetMod);
        setPresetRevision((r) => r + 1);
        setPendingModule(null);
      });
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
      censoringFraction:
        cascadeState.gwSeriesOverride?.empiricalCensoringRate ??
        activePreset.overrides?.censoringFraction ??
        0.42,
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
    return {
      cvar,
      evsi,
      metrics: {
        directCost: cvar.currentNode.directCostAud,
        cvar95: cvar.currentNode.cvarAud,
        savingsPct: cvar.savingsPct,
        postAtt: eco.summaries[0].postAtt,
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
      setPendingModule(mod);
      startNavTransition(() => {
        setSiteId(sId);
        setActiveModule(mod);
        setPendingModule(null);
      });
    },
    []
  );

  const handleSelectJurisdiction = useCallback((jId: JurisdictionId) => {
    startNavTransition(() => {
      setJurisdictionId(jId);
    });
  }, []);

  const handleLoadCloudScenario = useCallback((doc: SavedScenarioDoc) => {
    setPendingModule(doc.moduleId);
    startNavTransition(() => {
      setSiteId(doc.siteId);
      setJurisdictionId(doc.jurisdictionId);
      setPresetId(doc.presetId);
      setActiveModule(doc.moduleId);
      setPresetRevision((r) => r + 1);
      setPendingModule(null);
    });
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

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden bg-[#e8e3dc] dark:bg-[#0f0f0f] text-[#18181b] dark:text-[#f3f1ec] transition-colors duration-150">
      {/* Bar 1: Clean Single-Row Top Navigation */}
      <header className="sticky top-0 z-30 relative bg-[#f4f1ea] dark:bg-[#141414] border-b border-[#cfc8bc] dark:border-[#262626]">
        {isNavPending && (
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
              navigateModule('cvar');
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
                    Analysis &amp; Data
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
                    onClick={() => { setQuickCalcOpen(true); setToolsOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-left"
                  >
                    <Calculator className="w-3.5 h-3.5 text-[#9a7332]" />
                    <span>30-Sec ½-LOR Bias Calculator</span>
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

        {/* Mobile/Tablet Model Switcher */}
        <div className="lg:hidden border-t border-[#cfc8bc] dark:border-[#262626] px-4 py-2 flex items-center gap-1.5 overflow-x-auto bg-[#f4f1ea] dark:bg-[#141414]">
          {NAV_ITEMS.map((item) => {
            const active = displayedModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onTouchStart={() => prefetchModule(item.id)}
                onClick={() => navigateModule(item.id)}
                className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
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

          <div className="flex items-center gap-2 text-xs">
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
      <main id="top" className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5">
        {showDiffBar && activeSnapshot && (
          <Suspense fallback={null}>
            <ScenarioDiffBar
              currentSnapshot={{
                siteCode: site.code,
                jurisdictionCode: jurisdiction.frameworkCode,
                directCost: activeSnapshot.metrics.directCost,
                cvar95: activeSnapshot.metrics.cvar95,
                savingsPct: activeSnapshot.metrics.savingsPct,
                postAtt: activeSnapshot.metrics.postAtt,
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

        {activeModule === 'econometrics' && (
          <EconometricsModule
            site={site}
            jurisdiction={jurisdiction}
            presetOverrides={effectivePresetOverrides}
            presetRevision={presetRevision}
            receipt={runReceipt}
            personaMode={personaMode}
            empiricalCensoringRate={cascadeState.gwSeriesOverride?.empiricalCensoringRate ?? null}
            onCascadeUpdate={handleEcoCascade}
          />
        )}
        {activeModule === 'spde' && (
          <SpatialSpdeModule
            site={site}
            jurisdiction={jurisdiction}
            receipt={runReceipt}
            personaMode={personaMode}
            onCascadeUpdate={handleSpdeCascade}
          />
        )}
        {activeModule === 'cvar' && (
          <CvarReuseModule
            site={site}
            jurisdiction={jurisdiction}
            presetOverrides={effectivePresetOverrides}
            presetRevision={presetRevision}
            receipt={runReceipt}
            personaMode={personaMode}
            onCascadeUpdate={handleCvarCascade}
          />
        )}
        {activeModule === 'csm' && (
          <CausalCsmModule
            site={coupledSite}
            jurisdiction={jurisdiction}
            presetOverrides={effectivePresetOverrides}
            presetRevision={presetRevision}
            receipt={runReceipt}
            personaMode={personaMode}
            cascadeLinks={cascadeLinks}
          />
        )}
        {activeModule === 'twin' && (
          <DigitalTwinModule
            site={coupledSite}
            jurisdiction={jurisdiction}
            presetOverrides={effectivePresetOverrides}
            presetRevision={presetRevision}
            receipt={runReceipt}
            personaMode={personaMode}
            cascadeLinks={cascadeLinks}
          />
        )}
        {activeModule === 'frontier' && (
          <FrontierLabModule
            site={coupledSite}
            jurisdiction={jurisdiction}
            receipt={runReceipt}
            personaMode={personaMode}
            onSelectSiteAndModule={handleSelectSiteAndModule}
            onApplyInverseDesign={handleApplyInverseDesign}
          />
        )}
        {activeModule === 'nexus' && (
          <NexusStudioModule
            site={coupledSite}
            jurisdiction={jurisdiction}
            receipt={runReceipt}
          />
        )}
        {activeModule === 'portfolio' && (
          <EqualEarthAtlas
            activeSite={site}
            activeJurisdiction={jurisdiction}
            allSites={allSitesList}
            allJurisdictions={allJurisdictionsList}
            onSelectJurisdiction={handleSelectJurisdiction}
            onSelectSiteAndModule={handleSelectSiteAndModule}
            receipt={runReceipt}
          />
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
            <span aria-hidden="true">·</span>
            <span>300 DPI + Vector SVG Figures</span>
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
            onOpenFullSolver={() => navigateModule('cvar')}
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
            onOpenCloudWorkspaces={() => setCloudDrawerOpen(true)}
            onOpenQuickCalc={() => setQuickCalcOpen(true)}
            onOpenWalkthrough={() => setWalkthroughOpen(true)}
            onOpenVerification={() => openDrawer('verification')}
            onDownloadOverleafZip={handleQuickOverleafZip}
          />
        </Suspense>
      )}
    </div>
  );
}

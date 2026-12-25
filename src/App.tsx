import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BENCHMARK_SITES,
  BenchmarkSite,
  BenchmarkSiteId,
  JURISDICTIONS,
  JurisdictionId,
  RegulatoryRuleGraph,
} from './data/benchmarks';
const EconometricsModule = lazy(() =>
  import('./components/EconometricsModule').then((m) => ({ default: m.EconometricsModule }))
);
const SpatialSpdeModule = lazy(() =>
  import('./components/SpatialSpdeModule').then((m) => ({ default: m.SpatialSpdeModule }))
);
const CvarReuseModule = lazy(() =>
  import('./components/CvarReuseModule').then((m) => ({ default: m.CvarReuseModule }))
);
const CausalCsmModule = lazy(() =>
  import('./components/CausalCsmModule').then((m) => ({ default: m.CausalCsmModule }))
);
const DigitalTwinModule = lazy(() =>
  import('./components/DigitalTwinModule').then((m) => ({ default: m.DigitalTwinModule }))
);
const EqualEarthAtlas = lazy(() =>
  import('./components/EqualEarthAtlas').then((m) => ({ default: m.EqualEarthAtlas }))
);
const FrontierLabModule = lazy(() =>
  import('./components/FrontierLabModule').then((m) => ({ default: m.FrontierLabModule }))
);
const NexusStudioModule = lazy(() =>
  import('./components/NexusStudioModule').then((m) => ({ default: m.NexusStudioModule }))
);
import { ExecutiveBriefingStrip } from './components/ExecutiveBriefingStrip';
import { ScenarioDiffBar } from './components/ScenarioDiffBar';
import { GuidedSpotlightTour } from './components/GuidedSpotlightTour';
import { InverseDesignResult } from './models/novelDecisionEngine';
import { DrawerTab, PipelineContractsDrawer } from './components/PipelineContractsDrawer';
import { RefereeWalkthroughDrawer } from './components/RefereeWalkthroughDrawer';
import { CloudWorkspaceDrawer } from './components/CloudWorkspaceDrawer';
import { QuickBiasCalculatorModal } from './components/QuickBiasCalculatorModal';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { StressTestStudioModal } from './components/StressTestStudioModal';
import { CustomDataStudioModal } from './components/CustomDataStudioModal';
import { OutputPublishModal } from './components/OutputPublishModal';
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
  Cloud,
  Command,
  Database,
  FileCheck2,
  GitBranch,
  Globe2,
  GraduationCap,
  Link2,
  Lock,
  Moon,
  Sun,
  Unlock,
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
  const [copiedLink, setCopiedLink] = useState(false);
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
      setInverseOverrides(null);
      setPresetId(found.id);
      setSiteId(found.siteId);
      setJurisdictionId(found.jurisdictionId);
      setActiveModule(overrideModule ?? found.targetModule);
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

  const activeSnapshot = useMemo(() => {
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

  const handleLoadCloudScenario = (doc: SavedScenarioDoc) => {
    setSiteId(doc.siteId);
    setJurisdictionId(doc.jurisdictionId);
    setPresetId(doc.presetId);
    setActiveModule(doc.moduleId);
    setPresetRevision((r) => r + 1);
  };

  const handleQuickOverleafZip = () => {
    const verification = runCrossModuleVerificationSuite(site, jurisdiction);
    void downloadOverleafStarterZip({
      site,
      jurisdiction,
      receipt: runReceipt,
      cvar: activeSnapshot.cvar,
      evsi: activeSnapshot.evsi,
      verification,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#e8e3dc] dark:bg-[#0f0f0f] text-[#18181b] dark:text-[#f3f1ec] transition-colors duration-150">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#f4f1ea] dark:bg-[#141414] border-b border-[#cfc8bc] dark:border-[#262626]">
        <div className="max-w-[1440px] mx-auto px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveModule('cvar');
            }}
            className="font-editorial text-lg font-bold tracking-tight text-[#18181b] dark:text-[#f3f1ec] whitespace-nowrap shrink-0"
          >
            Telluris CLM
          </a>

          {/* Zone 2: 5 Clean Single-Line Navigation Links */}
          <nav
            aria-label="Scientific Models"
            className="hidden md:flex items-center gap-6 h-full"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveModule(item.id)}
                  className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#b91c1c] dark:border-[#dc2626] text-[#18181b] dark:text-white'
                      : 'border-transparent text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-[#f3f1ec] hover:border-[#b91c1c]/40'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action Button (High-Fidelity Red Accent) */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => openDrawer('manuscript')}
              className="px-4 py-2 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#b91c1c] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Manuscript Kit
            </button>
          </div>
        </div>

        {/* Mobile Model Switcher */}
        <div className="md:hidden border-t border-[#cfc8bc] dark:border-[#262626] px-4 py-2 flex items-center gap-2 overflow-x-auto bg-[#f4f1ea] dark:bg-[#141414]">
          {NAV_ITEMS.map((item) => {
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveModule(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 ${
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

      {/* Workspace Global Context Ribbon (Below Header) */}
      <div className="bg-[#efebe3] dark:bg-[#121212] border-b border-[#cfc8bc] dark:border-[#242424]">
        <div className="max-w-[1440px] mx-auto px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Benchmark Site Selector */}
            <div className="flex items-center gap-2">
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
                className="text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded px-2.5 py-1.5 focus:outline-none focus:border-[#b91c1c] disabled:opacity-60"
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
            <div className="flex items-center gap-2">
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
                className="text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded px-2.5 py-1.5 focus:outline-none focus:border-[#b91c1c] disabled:opacity-60"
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
            <div className="flex items-center gap-2">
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
                className="text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded px-2.5 py-1.5 focus:outline-none focus:border-[#b91c1c]"
              >
                {NARRATIVE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#645f57] dark:text-[#9c968d]">
            {/* Research / Executive Persona Mode */}
            <div
              role="group"
              aria-label="Audience Persona Mode"
              className="inline-flex items-center p-0.5 bg-[#e2dcd2] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded"
            >
              <button
                type="button"
                onClick={() => handleTogglePersona('research')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap shrink-0 ${
                  personaMode === 'research'
                    ? 'bg-[#262626] text-white'
                    : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                }`}
                title="Full formal equations, diagnostics, and proofs"
              >
                <GraduationCap className="w-3 h-3" />
                Research
              </button>
              <button
                type="button"
                onClick={() => handleTogglePersona('executive')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap shrink-0 ${
                  personaMode === 'executive'
                    ? 'bg-[#b91c1c] text-white'
                    : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                }`}
                title="Plain-English executive decision summaries"
              >
                <Briefcase className="w-3 h-3" />
                Executive
              </button>
            </div>

            {/* Cross-Model Cascade Coupling Toggle */}
            <button
              type="button"
              onClick={() =>
                setCascadeState((prev) => ({ ...prev, coupled: !prev.coupled }))
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded transition-colors whitespace-nowrap shrink-0 ${
                cascadeState.coupled
                  ? 'bg-[#eef5f3] dark:bg-[#11221e] text-[#0f766e] dark:text-[#34d399] border-[#9fd0c4] dark:border-[#1e3d36]'
                  : 'text-[#645f57] dark:text-[#9c968d] bg-[#f8f5ef] dark:bg-[#1a1a1a] border-[#cfc8bc] dark:border-[#2e2e2e]'
              }`}
              title="Link Models A–C outputs live into Models D & E"
            >
              <GitBranch className="w-3.5 h-3.5" />
              {cascadeState.coupled ? 'Cascade: Linked' : 'Independent'}
            </button>

            {/* Stress-Test Lab (Sobol Tornado, Monte Carlo, Dual-Jurisdiction, 50-Yr Shocks) */}
            <button
              type="button"
              onClick={() => setStressLabOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded hover:border-[#b91c1c] transition-colors whitespace-nowrap shrink-0"
              title="Sobol Tornado, 400-draw Monte Carlo, Dual-Jurisdiction Comparator & 50-Yr Shocks"
            >
              <Activity className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#f87171]" />
              Stress Lab
            </button>

            {/* Custom Data Studio (Site Creator, GW Time-Series CSV, Custom Rule Graphs) */}
            <button
              type="button"
              onClick={() => setCustomDataOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded hover:border-[#b91c1c] transition-colors whitespace-nowrap shrink-0"
              title="Create custom sites, import groundwater time-series CSVs & custom rule graphs"
            >
              <Database className="w-3.5 h-3.5 text-[#1d4e89] dark:text-[#60a5fa]" />
              Custom Data
            </button>

            {/* Regulatory Audit PDF, Paper Mode & Briefing Deck */}
            <button
              type="button"
              onClick={() => setOutputModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded hover:border-[#b91c1c] transition-colors whitespace-nowrap shrink-0"
              title="Print Regulatory Audit PDF, Interactive Paper Mode, 6-Slide HTML Deck & Read-Only Link"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
              Audit &amp; Deck
            </button>

            {/* Cloud Workspaces (Firebase) */}
            <button
              type="button"
              onClick={() => setCloudDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded hover:border-[#b91c1c] transition-colors whitespace-nowrap shrink-0"
              title="Save and compare cloud dossiers"
            >
              <Cloud className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
              {authUser ? 'Cloud Dossiers' : 'Cloud Save'}
            </button>

            {/* Quick ½-LOR Bias Calculator */}
            <button
              type="button"
              onClick={() => setQuickCalcOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded hover:border-[#b91c1c] transition-colors whitespace-nowrap shrink-0"
              title="30-second ½-LOR bias and reuse savings calculator"
            >
              <Calculator className="w-3.5 h-3.5 text-[#9a7332]" />
              ½-LOR Calc
            </button>

            {/* Equal Earth Atlas & Multi-Site Portfolio */}
            <button
              type="button"
              onClick={() =>
                setActiveModule((curr) => (curr === 'portfolio' ? 'cvar' : 'portfolio'))
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded transition-colors whitespace-nowrap shrink-0 ${
                activeModule === 'portfolio'
                  ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] border-[#18181b] dark:border-[#f3f1ec]'
                  : 'text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c]'
              }`}
            >
              <Globe2 className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#f87171]" />
              Atlas
            </button>

            {/* 3-Minute Guided Referee Walkthrough */}
            <button
              type="button"
              onClick={() => setWalkthroughOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded hover:border-[#b91c1c] transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpenCheck className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#f87171]" />
              Tour
            </button>

            {/* Shareable Scenario Link */}
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded hover:border-[#b91c1c] transition-colors whitespace-nowrap shrink-0"
              title="Copy shareable scenario permalink"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              {copiedLink ? 'Copied' : 'Share'}
            </button>

            {/* Dual Theme Switcher (Charcoal Dark / Editorial Cream) */}
            <div
              role="group"
              aria-label="Workbench Theme"
              className="inline-flex items-center p-0.5 bg-[#e2dcd2] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded"
            >
              <button
                type="button"
                onClick={() => handleToggleTheme('dark')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap shrink-0 ${
                  theme === 'dark'
                    ? 'bg-[#262626] text-white'
                    : 'text-[#524d46] hover:text-[#18181b]'
                }`}
              >
                <Moon className="w-3 h-3" />
                Dark
              </button>
              <button
                type="button"
                onClick={() => handleToggleTheme('cream')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap shrink-0 ${
                  theme === 'cream'
                    ? 'bg-[#f8f5ef] text-[#18181b]'
                    : 'text-[#9c968d] hover:text-white'
                }`}
              >
                <Sun className="w-3 h-3" />
                Cream
              </button>
            </div>

            {/* Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-mono font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded hover:border-[#b91c1c] transition-colors whitespace-nowrap shrink-0"
              title="Open Command Palette (Cmd+K / Ctrl+K)"
            >
              <Command className="w-3 h-3" />
              K
            </button>
          </div>
        </div>
      </div>

      {/* Main Scientific Workbench Stage */}
      <main id="top" className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-6">
        <ExecutiveBriefingStrip
          onSelectPreset={applyNarrativePreset}
          onOpenModule={setActiveModule}
          onOpenQuickBias={() => setQuickCalcOpen(true)}
          onOpenTour={() => setTourOpen(true)}
        />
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
            onSelectSiteAndModule={(sId, mod) => {
              setSiteId(sId);
              setActiveModule(mod);
            }}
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
            onSelectJurisdiction={(jId) => setJurisdictionId(jId)}
            onSelectSiteAndModule={(sId, mod) => {
              setSiteId(sId);
              setActiveModule(mod);
            }}
            receipt={runReceipt}
          />
        )}
        </Suspense>
      </main>

      <GuidedSpotlightTour
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        onNavigateModule={setActiveModule}
      />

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

      {/* Reproducible Polyglot Architecture, Overleaf ZIP & Verification Suite Drawer */}
      <PipelineContractsDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        site={coupledSite}
        jurisdiction={jurisdiction}
        receipt={runReceipt}
        initialTab={drawerTab}
      />

      {/* 3-Minute Guided Peer-Review Walkthrough Drawer */}
      <RefereeWalkthroughDrawer
        open={walkthroughOpen}
        onClose={() => setWalkthroughOpen(false)}
        onNavigateStep={(mod, pId) => {
          if (pId) {
            applyNarrativePreset(pId, mod);
          } else {
            setActiveModule(mod);
          }
        }}
        onOpenManuscriptKit={() => openDrawer('manuscript')}
        receipt={runReceipt}
      />

      {/* Persistent Cloud Workspaces & Multi-Scenario Comparison Matrix */}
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

      {/* 30-Second ½-LOR Bias & Stockpile Savings Quick Calculator */}
      <QuickBiasCalculatorModal
        open={quickCalcOpen}
        onClose={() => setQuickCalcOpen(false)}
        currency={jurisdiction.currency}
        onOpenFullSolver={() => setActiveModule('cvar')}
      />

      {/* Global Sensitivity, Sobol Tornado, Monte Carlo, Dual-Jurisdiction & 50-Yr Shock Lab */}
      <StressTestStudioModal
        open={stressLabOpen}
        onClose={() => setStressLabOpen(false)}
        site={coupledSite}
        jurisdiction={jurisdiction}
        allJurisdictions={allJurisdictionsList}
        receipt={runReceipt}
      />

      {/* Bring-Your-Own-Data Custom Site Creator, Groundwater CSV & Rule-Graph Studio */}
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

      {/* Regulatory Audit PDF, Interactive Paper Mode, 6-Slide HTML Deck & Read-Only Permalink */}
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
        onJumpToModule={(mod) => setActiveModule(mod)}
        onEnterReadOnlyPreview={() => {
          setPersonaMode('executive');
          setIsReadOnlyView(true);
        }}
      />

      {/* Keyboard-Driven Command Palette (Cmd+K / Ctrl+K) */}
      <CommandPaletteModal
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        theme={theme}
        personaMode={personaMode}
        cascadeCoupled={cascadeState.coupled}
        onSelectModule={(mod) => setActiveModule(mod)}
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
    </div>
  );
}

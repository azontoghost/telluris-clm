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
const loadFieldRisk = () =>
  import('./components/FieldRiskHubModule').then((m) => ({ default: m.FieldRiskHubModule }));
const loadRemediation = () =>
  import('./components/RemediationDesignModule').then((m) => ({
    default: m.RemediationDesignModule,
  }));
const loadGeochemGsr = () =>
  import('./components/GeochemSustainabilityModule').then((m) => ({
    default: m.GeochemSustainabilityModule,
  }));
const loadSubsurface3d = () =>
  import('./components/SubsurfaceFlow3dModule').then((m) => ({
    default: m.SubsurfaceFlow3dModule,
  }));

const MODULE_PREFETCHERS: Record<string, () => Promise<unknown>> = {
  home: loadHome,
  field_risk: loadFieldRisk,
  remediation: loadRemediation,
  geochem_gsr: loadGeochemGsr,
  subsurface_3d: loadSubsurface3d,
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
const FieldRiskHubModule = lazy(loadFieldRisk);
const RemediationDesignModule = lazy(loadRemediation);
const GeochemSustainabilityModule = lazy(loadGeochemGsr);
const SubsurfaceFlow3dModule = lazy(loadSubsurface3d);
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
const SiteTimelineModal = lazy(() =>
  import('./components/SiteTimelineModal').then((m) => ({
    default: m.SiteTimelineModal,
  }))
);
const SplitCompareModal = lazy(() =>
  import('./components/SplitCompareModal').then((m) => ({
    default: m.SplitCompareModal,
  }))
);
const UnifiedExportHubModal = lazy(() =>
  import('./components/UnifiedExportHubModal').then((m) => ({
    default: m.UnifiedExportHubModal,
  }))
);
const KeyboardShortcutsModal = lazy(() =>
  import('./components/KeyboardShortcutsModal').then((m) => ({
    default: m.KeyboardShortcutsModal,
  }))
);
const HhraMcdaStudioModal = lazy(() =>
  import('./components/HhraMcdaStudioModal').then((m) => ({
    default: m.HhraMcdaStudioModal,
  }))
);
const FieldOpsPlannerModal = lazy(() =>
  import('./components/FieldOpsPlannerModal').then((m) => ({
    default: m.FieldOpsPlannerModal,
  }))
);
const ToolsDrawerModal = lazy(() =>
  import('./components/ToolsDrawerModal').then((m) => ({
    default: m.ToolsDrawerModal,
  }))
);
const ModuleReviewDrawer = lazy(() =>
  import('./components/ModuleReviewDrawer').then((m) => ({
    default: m.ModuleReviewDrawer,
  }))
);
const FieldBoreholePadModal = lazy(() =>
  import('./components/FieldBoreholePadModal').then((m) => ({
    default: m.FieldBoreholePadModal,
  }))
);
const BookmarksAndPlaybooksDrawer = lazy(() =>
  import('./components/BookmarksAndPlaybooksDrawer').then((m) => ({
    default: m.BookmarksAndPlaybooksDrawer,
  }))
);
const PractitionerWorkflowsModal = lazy(() =>
  import('./components/PractitionerWorkflowsModal').then((m) => ({
    default: m.PractitionerWorkflowsModal,
  }))
);
const LiveWhatIfDock = lazy(() =>
  import('./components/LiveWhatIfDock').then((m) => ({
    default: m.LiveWhatIfDock,
  }))
);
const RegulatoryQaStudioModal = lazy(() =>
  import('./components/RegulatoryQaStudioModal').then((m) => ({
    default: m.RegulatoryQaStudioModal,
  }))
);
const CsmPortfolioAndDeskModal = lazy(() =>
  import('./components/CsmPortfolioAndDeskModal').then((m) => ({
    default: m.CsmPortfolioAndDeskModal,
  }))
);
const FieldDeliverablesStudioModal = lazy(() =>
  import('./components/FieldDeliverablesStudioModal').then((m) => ({
    default: m.FieldDeliverablesStudioModal,
  }))
);
const ExecutiveClosureStudioModal = lazy(() =>
  import('./components/ExecutiveClosureStudioModal').then((m) => ({
    default: m.ExecutiveClosureStudioModal,
  }))
);
const PrivacyModal = lazy(() =>
  import('./components/PrivacyModal').then((m) => ({
    default: m.PrivacyModal,
  }))
);
const DataManagementModal = lazy(() =>
  import('./components/DataManagementModal').then((m) => ({
    default: m.DataManagementModal,
  }))
);

import type { FieldRiskTab } from './components/FieldRiskHubModule';
import type { RemediationTab } from './components/RemediationDesignModule';
import type { GeochemGsrTab } from './components/GeochemSustainabilityModule';
import type { Subsurface3dTab } from './components/SubsurfaceFlow3dModule';
import type { FieldDeliverablesTab } from './components/FieldDeliverablesStudioModal';
import type { ExecutiveClosureTab } from './components/ExecutiveClosureStudioModal';
import type { PrivacyModalTab } from './components/PrivacyModal';
import type { DataManagementTab } from './components/DataManagementModal';
import { loadPrivacySettings, type PrivacySettings } from './utils/privacyStore';
import {
  commitWorkspaceIntegritySeal,
  isVaultUnlocked,
  lockVaultSession,
} from './utils/quantumSecurity';
import type { PractitionerTab } from './components/PractitionerWorkflowsModal';
import type { RegulatoryQaTab } from './components/RegulatoryQaStudioModal';
import type { VisualDeskTab } from './components/CsmPortfolioAndDeskModal';
import type { BoqPushPayload } from './components/SubsurfaceGeochemTabs';
import type { FavoriteToolId } from './models/portfolioCsmAndSnapshots';
import type { WaterSampleIons } from './models/geochemFateAndThermal';
import type { WellHeadObservation } from './models/sustainabilityEcoLtmoGradient';
import type { FirmTemplate } from './components/MultiJurisdictionBatchModal';
import type { InverseDesignResult } from './models/novelDecisionEngine';
import type { DrawerTab } from './components/PipelineContractsDrawer';
import { downloadFullAuditPackageZip } from './utils/deliverablePdfAndZip';
import type { PlaybookActionTarget, ScenarioBookmark } from './utils/workspaceWorkflowStore';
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
import { decodeScenarioPermalink, encodeScenarioPermalink, ShareableCallout } from './utils/permalinkCodec';
import {
  ClientCalloutPin,
  loadClientCallouts,
  loadFirmBranding,
  saveClientCallouts,
  saveFirmBranding,
} from './utils/brandingStore';
import {
  Activity,
  ArrowLeftRight,
  BookOpenCheck,
  Briefcase,
  Calculator,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Cloud,
  Columns2,
  Command,
  Compass,
  Database,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FlaskConical,
  Focus,
  FolderUp,
  GitBranch,
  GitCompare,
  Globe2,
  GraduationCap,
  HeartPulse,
  History,
  Keyboard,
  Link2,
  Lock,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  Redo2,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Tablet,
  Trash2,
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
  { id: 'field_risk', label: 'Field & Risk' },
  { id: 'remediation', label: 'Remediation' },
  { id: 'geochem_gsr', label: 'Geochem & GSR' },
  { id: 'subsurface_3d', label: 'Subsurface 3D' },
  { id: 'econometrics', label: 'Econometrics' },
  { id: 'spde', label: 'Spatial SPDE' },
  { id: 'cvar', label: 'Reuse CVaR' },
  { id: 'csm', label: 'Causal CSM' },
  { id: 'twin', label: 'Digital Twin' },
  { id: 'frontier', label: 'Frontier Lab' },
  { id: 'nexus', label: 'Nexus v2' },
  { id: 'portfolio', label: 'Atlas' },
];

type PillarId = 'compliance' | 'spatial' | 'stewardship' | 'frontier';

const NAV_PILLARS: {
  id: PillarId;
  label: string;
  shortLabel: string;
  items: { id: ActiveModuleId; label: string; subtitle: string }[];
}[] = [
  {
    id: 'compliance',
    label: 'Field & Risk',
    shortLabel: 'Field & Risk',
    items: [
      {
        id: 'field_risk',
        label: 'Field & Risk Hub',
        subtitle: 'MNA trend & half-life, lab QA/QC, borehole logs & screening',
      },
      {
        id: 'econometrics',
        label: 'Model A · Notice Econometrics',
        subtitle: 'Tobit-CF event study & <LOR censoring bias recovery',
      },
      {
        id: 'cvar',
        label: 'Model C · Reuse DRO-CVaR & EVSI',
        subtitle: 'Stockpile routing, Wasserstein tail risk & value of sampling',
      },
    ],
  },
  {
    id: 'spatial',
    label: 'Subsurface & 3D',
    shortLabel: 'Subsurface 3D',
    items: [
      {
        id: 'subsurface_3d',
        label: 'Subsurface 3D & 2D Flow',
        subtitle: '2D SOR flow/transport, 3D stratigraphy block, Voronoi & dewatering',
      },
      {
        id: 'spde',
        label: 'Model B · Spatial SPDE & GIS',
        subtitle: 'Anisotropic plume kriging, variogram fit, PRBs & GeoJSON',
      },
      {
        id: 'portfolio',
        label: 'Natural Earth Global Atlas',
        subtitle: '9 benchmark sites across 6 continents & 7 rule graphs',
      },
    ],
  },
  {
    id: 'stewardship',
    label: 'Remediation',
    shortLabel: 'Remediation',
    items: [
      {
        id: 'remediation',
        label: 'Engineering Suite · 8 Solvers',
        subtitle: 'P&T, NAPL, PFAS, SVE, Vapor Intrusion, ISCO/ISCR, Aquifer & Cap/PRB',
      },
      {
        id: 'geochem_gsr',
        label: 'Geochem & GSR Studio',
        subtitle: 'Domenico, Piper/Stiff, SSL/DAF, thermal/AS, Scope 1–3 GSR & LTMO',
      },
      {
        id: 'csm',
        label: 'Model D · Causal CSM',
        subtitle: 'Exact 2⁴ Shapley source-pathway-receptor attribution',
      },
      {
        id: 'twin',
        label: 'Model E · 50-Yr Digital Twin',
        subtitle: 'Animated breakthrough playback, Sobol indices & stopping rules',
      },
    ],
  },
  {
    id: 'frontier',
    label: 'Frontier',
    shortLabel: 'Frontier',
    items: [
      {
        id: 'frontier',
        label: 'Frontier Lab · Conformal & Federated',
        subtitle: 'Split-conformal, covariate-shift DP federation & 3D transport',
      },
      {
        id: 'nexus',
        label: 'Nexus v2 · Decision Studio',
        subtitle: 'Inverse design, multi-site portfolio & copilot synthesis',
      },
    ],
  },
];

const VALID_MODULES: ActiveModuleId[] = [
  'home',
  'field_risk',
  'remediation',
  'geochem_gsr',
  'subsurface_3d',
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
  sharedBranding?: { firmName?: string; projectRef?: string; brandAccent?: string };
  sharedCallouts?: ShareableCallout[];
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
  const readOnly = Boolean(hashState?.readOnly) || sp.get('view') === 'readonly';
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

  return {
    module,
    siteId,
    jurisdictionId,
    presetId,
    readOnly,
    auditReadings,
    sharedBranding:
      hashState?.firmName || hashState?.projectRef || hashState?.brandAccent
        ? {
            firmName: hashState.firmName,
            projectRef: hashState.projectRef,
            brandAccent: hashState.brandAccent,
          }
        : undefined,
    sharedCallouts: Array.isArray(hashState?.callouts) ? hashState.callouts : undefined,
  };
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
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [splitCompareOpen, setSplitCompareOpen] = useState(false);
  const [exportHubOpen, setExportHubOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [hhraMcdaOpen, setHhraMcdaOpen] = useState(false);
  const [fieldOpsOpen, setFieldOpsOpen] = useState(false);
  const [reviewLogOpen, setReviewLogOpen] = useState(false);
  const [fieldRiskTab, setFieldRiskTab] = useState<FieldRiskTab>('mna');
  const [remediationTab, setRemediationTab] = useState<RemediationTab>('pt');
  const [geochemGsrTab, setGeochemGsrTab] = useState<GeochemGsrTab>('domenico');
  const [subsurface3dTab, setSubsurface3dTab] = useState<Subsurface3dTab>('flow_2d');
  const [fieldDeliverablesOpen, setFieldDeliverablesOpen] = useState(false);
  const [fieldDeliverablesTab, setFieldDeliverablesTab] = useState<FieldDeliverablesTab>('borehole_log');
  const [executiveClosureOpen, setExecutiveClosureOpen] = useState(false);
  const [executiveClosureTab, setExecutiveClosureTab] = useState<ExecutiveClosureTab>('liability');
  const [practitionerOpen, setPractitionerOpen] = useState(false);
  const [practitionerTab, setPractitionerTab] = useState<PractitionerTab>('edd');
  const [regulatoryQaOpen, setRegulatoryQaOpen] = useState(false);
  const [regulatoryQaTab, setRegulatoryQaTab] = useState<RegulatoryQaTab>('proucl');
  const [visualDeskOpen, setVisualDeskOpen] = useState(false);
  const [visualDeskTab, setVisualDeskTab] = useState<VisualDeskTab>('csm');
  const [coupledAquiferK, setCoupledAquiferK] = useState<{
    kMDay: number;
    tM2Day: number;
    sourceLabel: string;
  } | null>(null);
  const [coupledProuclUcl, setCoupledProuclUcl] = useState<{
    ucl95: number;
    method: string;
  } | null>(null);
  const [coupledBoqItems, setCoupledBoqItems] = useState<BoqPushPayload[]>([]);
  const [coupledGradient, setCoupledGradient] = useState<{
    gradientI: number;
    bearingDeg: number;
    compass: string;
    sourceLabel: string;
  } | null>(null);
  const [coupledPlumeLengthM, setCoupledPlumeLengthM] = useState<number | null>(null);
  const [coupledGsr, setCoupledGsr] = useState<{
    totalTco2e: number;
    remedyLabel: string;
    shadowCost: number;
  } | null>(null);
  const [coupledLtmo, setCoupledLtmo] = useState<{
    tenYrSavings: number;
    droppedWells: number;
  } | null>(null);
  const [coupledCapturePct, setCoupledCapturePct] = useState<number | null>(null);
  const [coupledMassDischargeGDay, setCoupledMassDischargeGDay] = useState<number | null>(null);
  const [coupledLiabilityP80K, setCoupledLiabilityP80K] = useState<number | null>(null);
  const [coupledScheduleMo, setCoupledScheduleMo] = useState<number | null>(null);
  const [importedWellHeads, setImportedWellHeads] = useState<WellHeadObservation[] | null>(null);
  const [importedIonSamples, setImportedIonSamples] = useState<WaterSampleIons[] | null>(null);
  const [whatIfDockOpen, setWhatIfDockOpen] = useState(false);
  const [focusedMode, setFocusedMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('telluris_focused_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [fieldLogVersion, setFieldLogVersion] = useState(0);
  const [playbookVersion, setPlaybookVersion] = useState(0);
  const [fieldPadOpen, setFieldPadOpen] = useState(false);
  const [bookmarksPlaybooksOpen, setBookmarksPlaybooksOpen] = useState(false);
  const [bookmarksPlaybooksTab, setBookmarksPlaybooksTab] = useState<'playbooks' | 'bookmarks'>('playbooks');
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [privacyModalTab, setPrivacyModalTab] = useState<PrivacyModalTab>('overview');
  const [dataMgmtOpen, setDataMgmtOpen] = useState(false);
  const [dataMgmtTab, setDataMgmtTab] = useState<DataManagementTab>('inventory');
  const [privacySettings, setPrivacySettings] = useState<PrivacySettings>(() => loadPrivacySettings());
  const [vaultUnlockedState, setVaultUnlockedState] = useState<boolean>(() => isVaultUnlocked());

  const openPrivacyCenter = useCallback((tab: PrivacyModalTab = 'overview') => {
    setPrivacyModalTab(tab);
    setPrivacyModalOpen(true);
  }, []);

  const openDataManagement = useCallback((tab: DataManagementTab = 'inventory') => {
    setDataMgmtTab(tab);
    setDataMgmtOpen(true);
  }, []);

  // Commit initial SHA-512 session storage seal and enforce idle auto-lock on Quantum Vault
  useEffect(() => {
    void commitWorkspaceIntegritySeal();
    const onVaultChange = () => setVaultUnlockedState(isVaultUnlocked());
    const onPrivacyChange = () => setPrivacySettings(loadPrivacySettings());
    window.addEventListener('telluris:vault-state-changed', onVaultChange);
    window.addEventListener('telluris:privacy-changed', onPrivacyChange);
    return () => {
      window.removeEventListener('telluris:vault-state-changed', onVaultChange);
      window.removeEventListener('telluris:privacy-changed', onPrivacyChange);
    };
  }, []);

  useEffect(() => {
    if (!vaultUnlockedState || privacySettings.autoLockMinutes <= 0) return;
    const timeoutMs = privacySettings.autoLockMinutes * 60_000;
    let timer = window.setTimeout(() => {
      lockVaultSession();
    }, timeoutMs);
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        lockVaultSession();
      }, timeoutMs);
    };
    window.addEventListener('pointerdown', resetTimer, { passive: true });
    window.addEventListener('keydown', resetTimer, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [vaultUnlockedState, privacySettings.autoLockMinutes]);

  const [mobileOpenPillar, setMobileOpenPillar] = useState<PillarId | null>(null);
  const [clientCallouts, setClientCallouts] = useState<ClientCalloutPin[]>(() => {
    const stored = loadClientCallouts();
    if (initial.sharedCallouts && initial.sharedCallouts.length > 0) {
      return initial.sharedCallouts.slice(0, 8).map((c, i) => ({
        id: `shared-${i}`,
        title: c.title,
        body: c.body,
        module: c.module ?? initial.module,
        createdAt: new Date().toISOString().slice(0, 10),
      }));
    }
    return stored;
  });
  const [calloutFormOpen, setCalloutFormOpen] = useState(false);
  const [newCalloutTitle, setNewCalloutTitle] = useState('');
  const [newCalloutBody, setNewCalloutBody] = useState('');
  const [fieldMode, setFieldMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('telluris_field_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [openPillar, setOpenPillar] = useState<PillarId | null>(null);
  const [railsCollapsed, setRailsCollapsed] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [showDiffBar, setShowDiffBar] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toolsRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const bundleInputRef = useRef<HTMLInputElement | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Hydrate shared firm branding from permalink if present
  useEffect(() => {
    if (!initial.sharedBranding) return;
    const current = loadFirmBranding();
    saveFirmBranding({
      ...current,
      firmName: initial.sharedBranding.firmName ?? current.firmName,
      projectRef: initial.sharedBranding.projectRef ?? current.projectRef,
      brandAccent: initial.sharedBranding.brandAccent ?? current.brandAccent,
    });
  }, [initial.sharedBranding]);

  // Persist pinned client callouts to localStorage
  useEffect(() => {
    saveClientCallouts(clientCallouts);
  }, [clientCallouts]);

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
    if (!openPillar) return;
    const onDocClick = (e: MouseEvent) => {
      if (openPillar && navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenPillar(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenPillar(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [openPillar]);

  const toggleFieldMode = useCallback(() => {
    setFieldMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('telluris_field_mode', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const openRemediationDesign = useCallback(
    (tab: RemediationTab = 'pt') => {
      setRemediationTab(tab);
      navigateModule('remediation');
    },
    [navigateModule]
  );

  const openGeochemGsr = useCallback(
    (tab: GeochemGsrTab = 'domenico') => {
      setGeochemGsrTab(tab);
      navigateModule('geochem_gsr');
    },
    [navigateModule]
  );

  const openSubsurface3d = useCallback(
    (tab: Subsurface3dTab = 'flow_2d') => {
      setSubsurface3dTab(tab);
      navigateModule('subsurface_3d');
    },
    [navigateModule]
  );

  const openFieldDeliverables = useCallback((tab: FieldDeliverablesTab = 'borehole_log') => {
    setFieldDeliverablesTab(tab);
    setFieldDeliverablesOpen(true);
  }, []);

  const openExecutiveClosure = useCallback((tab: ExecutiveClosureTab = 'liability') => {
    setExecutiveClosureTab(tab);
    setExecutiveClosureOpen(true);
  }, []);

  const openPractitionerStudio = useCallback((tab: PractitionerTab = 'edd') => {
    setPractitionerTab(tab);
    setPractitionerOpen(true);
  }, []);

  const openRegulatoryQaStudio = useCallback((tab: RegulatoryQaTab = 'proucl') => {
    setRegulatoryQaTab(tab);
    setRegulatoryQaOpen(true);
  }, []);

  const openVisualDesk = useCallback((tab: VisualDeskTab = 'csm') => {
    setVisualDeskTab(tab);
    setVisualDeskOpen(true);
  }, []);

  useEffect(() => {
    setCoupledAquiferK(null);
    setCoupledProuclUcl(null);
    setCoupledBoqItems([]);
    setCoupledGradient(null);
    setCoupledPlumeLengthM(null);
    setCoupledGsr(null);
    setCoupledLtmo(null);
    setCoupledCapturePct(null);
    setCoupledMassDischargeGDay(null);
    setCoupledLiabilityP80K(null);
    setCoupledScheduleMo(null);
    setImportedWellHeads(null);
    setImportedIonSamples(null);
  }, [siteId]);

  const handlePushAquiferKT = useCallback(
    (kMDay: number, tM2Day: number, sourceLabel: string) => {
      setCoupledAquiferK({ kMDay, tM2Day, sourceLabel });
      showToast(`Coupled Aquifer K = ${kMDay.toFixed(2)} m/d (T = ${tM2Day.toFixed(1)} m²/d) into P&T Capture Designer.`);
    },
    [showToast]
  );

  const handlePushProUcl = useCallback(
    (ucl95: number, method: string) => {
      setCoupledProuclUcl({ ucl95, method });
      showToast(`Coupled ProUCL 95% UCL (${ucl95.toFixed(2)} µg/L, ${method}) into Regulatory Screening Matrix.`);
    },
    [showToast]
  );

  const handlePushBoqItem = useCallback(
    (item: BoqPushPayload) => {
      setCoupledBoqItems((prev) => [...prev, item]);
      showToast(`Added "${item.description}" into Remediation BoQ Estimator.`);
    },
    [showToast]
  );

  const handlePushGradient = useCallback(
    (gradientI: number, bearingDeg: number, compass: string, sourceLabel: string) => {
      setCoupledGradient({ gradientI, bearingDeg, compass, sourceLabel });
      showToast(`Coupled Hydraulic Gradient i = ${gradientI.toFixed(5)} (${bearingDeg.toFixed(0)}° ${compass}) across P&T, Domenico, SSL/DAF & CSM.`);
    },
    [showToast]
  );

  const handlePushPlumeLength = useCallback(
    (plumeLengthM: number) => {
      setCoupledPlumeLengthM(plumeLengthM);
      showToast(`Coupled Domenico 3D Plume reach (${plumeLengthM.toFixed(0)} m) into Command Home & PE Calc Brief.`);
    },
    [showToast]
  );

  const handlePushGsrCarbon = useCallback(
    (totalTco2e: number, remedyLabel: string, shadowCost: number) => {
      setCoupledGsr({ totalTco2e, remedyLabel, shadowCost });
      showToast(`Coupled GSR Carbon (${totalTco2e.toFixed(1)} tCO₂e · ${remedyLabel}) into Portfolio, Snapshots & PE Calc Brief.`);
    },
    [showToast]
  );

  const handlePushLtmoSavings = useCallback(
    (tenYrSavings: number, droppedWells: number) => {
      setCoupledLtmo({ tenYrSavings, droppedWells });
      showToast(`Coupled LTMO 10-Yr O&M Savings (${(tenYrSavings / 1000).toFixed(1)}k, ${droppedWells} wells optimized) across Portfolio & Snapshots.`);
    },
    [showToast]
  );

  const handlePushCaptureEfficiency = useCallback(
    (capturePct: number, fluxGDay: number) => {
      setCoupledCapturePct(capturePct);
      setCoupledMassDischargeGDay(fluxGDay);
      showToast(`Coupled 2D Plume Capture (${capturePct.toFixed(1)}%, flux ${fluxGDay.toFixed(1)} g/d) into Command Home, Snapshots & PE PDF.`);
    },
    [showToast]
  );

  const handlePushMassDischarge = useCallback(
    (massDischargeGDay: number, fluxAvgConcUgL: number) => {
      setCoupledMassDischargeGDay(massDischargeGDay);
      showToast(`Coupled Transect Mass Discharge (${massDischargeGDay.toFixed(1)} g/d, C_f = ${fluxAvgConcUgL.toFixed(1)} µg/L) into PE Calc Brief.`);
    },
    [showToast]
  );

  const handlePushLiabilityP80 = useCallback(
    (p80K: number, aroNpvP80K: number, adequacyStatus: string) => {
      setCoupledLiabilityP80K(aroNpvP80K);
      showToast(`Coupled ASTM E2137 P80 Reserve (${Math.round(p80K)}k, ARO NPV ${Math.round(aroNpvP80K)}k · ${adequacyStatus}) across Workbench.`);
    },
    [showToast]
  );

  const handlePushScheduleMonths = useCallback(
    (totalMonths: number, permitDelayMo: number) => {
      setCoupledScheduleMo(totalMonths);
      showToast(`Coupled Critical Path Schedule (${totalMonths} mo, +${permitDelayMo} mo permit stress) into Command Home, Snapshots & PE PDF.`);
    },
    [showToast]
  );

  const handleTriggerFavorite = useCallback(
    (toolId: FavoriteToolId) => {
      switch (toolId) {
        case 'remediation_pt':
          openRemediationDesign('pt');
          break;
        case 'remediation_vi':
          openRemediationDesign('vi');
          break;
        case 'remediation_isco':
          openRemediationDesign('isco');
          break;
        case 'remediation_aquifer':
          openRemediationDesign('aquifer');
          break;
        case 'flow_2d':
          openSubsurface3d('flow_2d');
          break;
        case 'block_3d':
          openSubsurface3d('block_3d');
          break;
        case 'voronoi_transect':
          openSubsurface3d('voronoi_transect');
          break;
        case 'domenico_plume':
          openGeochemGsr('domenico');
          break;
        case 'piper_redox':
          openGeochemGsr('piper');
          break;
        case 'gsr_carbon':
          openGeochemGsr('gsr');
          break;
        case 'ltmo_opt':
          openGeochemGsr('ltmo');
          break;
        case 'grad_contour':
          openGeochemGsr('gradient');
          break;
        case 'liability_e2137':
          openExecutiveClosure('liability');
          break;
        case 'gantt_bids':
          openExecutiveClosure('gantt');
          break;
        case 'plate_composer':
          openExecutiveClosure('plate_composer');
          break;
        case 'proucl':
          openRegulatoryQaStudio('proucl');
          break;
        case 'parcc_qa':
          openRegulatoryQaStudio('parcc');
          break;
        case 'waste_tclp':
          openRegulatoryQaStudio('waste');
          break;
        case 'rap_pdf':
          openRegulatoryQaStudio('rap');
          break;
        case 'csm_builder':
          openVisualDesk('csm');
          break;
        case 'portfolio_matrix':
          openVisualDesk('portfolio');
          break;
        case 'chem_desk':
          openVisualDesk('chem_desk');
          break;
        case 'edd_importer':
          openPractitionerStudio('edd');
          break;
        case 'boq_estimator':
          openPractitionerStudio('boq');
          break;
        case 'borehole_log':
          openFieldDeliverables('borehole_log');
          break;
        case 'hydrograph_overlay':
          openFieldDeliverables('hydrograph');
          break;
        case 'calc_brief_pdf':
          openFieldDeliverables('calc_brief');
          break;
        case 'field_pad':
          setFieldPadOpen(true);
          break;
      }
    },
    [
      openRemediationDesign,
      openSubsurface3d,
      openGeochemGsr,
      openExecutiveClosure,
      openFieldDeliverables,
      openRegulatoryQaStudio,
      openVisualDesk,
      openPractitionerStudio,
    ]
  );

  const toggleFocusedMode = useCallback(() => {
    setFocusedMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('telluris_focused_mode', String(next));
      } catch {
        // Ignore storage errors
      }
      setPersonaMode(next ? 'executive' : 'research');
      return next;
    });
  }, []);

  const handleApplyWhatIf = useCallback(
    (overrides: Partial<NarrativePreset['overrides']>) => {
      setInverseOverrides((prev) => ({ ...(prev ?? {}), ...overrides }));
      setPresetRevision((r) => r + 1);
      showToast('Applied What-If sensitivity levers across active workbench models.');
    },
    [showToast]
  );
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
    const themeMeta = document.getElementById('telluris-theme-color');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'dark' ? '#141414' : '#f4f1ea');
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
      } else if (!isEditing && e.ctrlKey && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (!isEditing && !e.metaKey && !e.ctrlKey && !e.altKey && e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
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
      twin,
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

  const needsSnapshot = showDiffBar || cloudDrawerOpen || outputModalOpen || exportHubOpen;
  const activeSnapshot = useMemo(
    () => (needsSnapshot ? computeActiveSnapshot() : null),
    [needsSnapshot, computeActiveSnapshot]
  );

  const handleCopyBrandedPermalink = useCallback(
    (forceReadOnly?: boolean) => {
      if (typeof window === 'undefined') return;
      const branding = loadFirmBranding(site.code);
      const hash = encodeScenarioPermalink({
        siteId,
        jurisdictionId,
        module: activeModule,
        presetId,
        personaMode: forceReadOnly ? 'executive' : personaMode,
        firmName: branding.firmName,
        projectRef: branding.projectRef,
        brandAccent: branding.brandAccent,
        readOnly: forceReadOnly ?? isReadOnlyView,
        callouts: clientCallouts.slice(0, 6).map((c) => ({
          title: c.title,
          body: c.body,
          module: c.module,
        })),
      });
      const url = `${window.location.origin}${window.location.pathname}${hash}`;
      window.history.replaceState(null, '', hash);
      navigator.clipboard?.writeText(url).catch(() => {});
      setLinkCopied(true);
      setCopiedLink(true);
      showToast(
        forceReadOnly
          ? 'Copied branded Client Briefing link with pinned callouts.'
          : 'Copied shareable branded scenario permalink.'
      );
      window.setTimeout(() => {
        setLinkCopied(false);
        setCopiedLink(false);
      }, 2000);
    },
    [site.code, siteId, jurisdictionId, activeModule, presetId, personaMode, isReadOnlyView, clientCallouts, showToast]
  );

  // Active pillar + sibling module lookup for the breadcrumb quick-switch strip
  const activePillarMeta = useMemo(() => {
    for (const pillar of NAV_PILLARS) {
      const idx = pillar.items.findIndex((i) => i.id === displayedModule);
      if (idx !== -1) {
        const current = pillar.items[idx];
        const sibling = pillar.items.find((i) => i.id !== displayedModule) ?? null;
        return { pillar, current, sibling };
      }
    }
    return null;
  }, [displayedModule]);

  // Fast cached CVaR check for live Bar 2 parameter delta badge across site / rule-graph / preset shifts
  const liveDeltaMetrics = useMemo(() => {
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
    return {
      key: `${coupledSite.id}|${jurisdiction.id}|${presetId}`,
      directCost: cvar.currentNode.directCostAud,
      cvar95: cvar.currentNode.cvarAud,
    };
  }, [coupledSite, jurisdiction, activePreset, presetId]);

  const prevDeltaRef = useRef<{ key: string; directCost: number; cvar95: number } | null>(null);
  const [contextDelta, setContextDelta] = useState<{
    deltaCost: number;
    deltaCvar: number;
  } | null>(null);

  useEffect(() => {
    const prev = prevDeltaRef.current;
    if (prev && prev.key !== liveDeltaMetrics.key) {
      setContextDelta({
        deltaCost: liveDeltaMetrics.directCost - prev.directCost,
        deltaCvar: liveDeltaMetrics.cvar95 - prev.cvar95,
      });
    }
    prevDeltaRef.current = liveDeltaMetrics;
  }, [liveDeltaMetrics]);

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

  const openFieldRisk = useCallback(
    (tab: FieldRiskTab = 'mna') => {
      setFieldRiskTab(tab);
      navigateModule('field_risk');
    },
    [navigateModule]
  );

  const handleDownloadFullAuditZip = useCallback(async () => {
    const snap = activeSnapshot ?? computeActiveSnapshot();
    const branding = loadFirmBranding(coupledSite.code);
    const portableBundle = buildPortableRunBundle({
      module: activeModule,
      siteId,
      jurisdictionId,
      presetId,
      cascadeState,
      customSites,
      customJurisdictions,
    });
    const zipName = await downloadFullAuditPackageZip({
      site: coupledSite,
      jurisdiction,
      receipt: runReceipt,
      firmName: branding.firmName,
      projectRef: branding.projectRef,
      reviewerName: branding.reviewerName,
      accreditationId: branding.accreditationId,
      brandAccent: branding.brandAccent,
      cascadeState,
      cvar: snap.cvar,
      twin: snap.twin,
      evsi: snap.evsi,
      metrics: snap.metrics,
      snapshotJson: JSON.stringify(portableBundle, null, 2),
    });
    showToast(`Downloaded Full Statutory Audit Bundle (${zipName})`);
  }, [
    activeSnapshot,
    computeActiveSnapshot,
    coupledSite,
    jurisdiction,
    runReceipt,
    activeModule,
    siteId,
    jurisdictionId,
    presetId,
    cascadeState,
    customSites,
    customJurisdictions,
    showToast,
  ]);

  const handleRestoreBookmark = useCallback(
    (bm: ScenarioBookmark) => {
      setVisitedModules((v) => (v[bm.activeModule] ? v : { ...v, [bm.activeModule]: true }));
      setSiteId(bm.siteId);
      setJurisdictionId(bm.jurisdictionId);
      setActiveModule(bm.activeModule);
      setCascadeState((prev) => ({ ...prev, coupled: bm.coupledCascade }));
      setInverseOverrides({ ...bm.controls });
      setPresetRevision((r) => r + 1);
      setBookmarksPlaybooksOpen(false);
      showToast(`Restored scenario bookmark "${bm.name}"`);
    },
    [showToast]
  );

  const handleExecutePlaybookTarget = useCallback(
    (target: PlaybookActionTarget) => {
      setBookmarksPlaybooksOpen(false);
      if (target.kind === 'module') {
        navigateModule(target.moduleId);
        return;
      }
      switch (target.studio) {
        case 'wizard':
          setWizardOpen(true);
          break;
        case 'field_ops':
          setFieldOpsOpen(true);
          break;
        case 'field_pad':
          setFieldPadOpen(true);
          break;
        case 'finance':
          openFieldRisk('gantt');
          break;
        case 'publish':
          setOutputModalOpen(true);
          break;
        case 'export_hub':
          setExportHubOpen(true);
          break;
        case 'review':
          setReviewLogOpen(true);
          break;
      }
    },
    [navigateModule, openFieldRisk]
  );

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
      data-field-mode={fieldMode ? 'true' : 'false'}
      data-focused-mode={focusedMode ? 'true' : 'false'}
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
      <header className="sticky top-0 z-30 bg-[#f4f1ea] dark:bg-[#141414] border-b border-[#cfc8bc] dark:border-[#262626]">
        {isContextSyncing && (
          <div className="absolute top-0 left-0 right-0 h-[2px] overflow-hidden bg-transparent pointer-events-none">
            <div className="h-full w-1/2 bg-[#dc2626] telluris-loading-bar" />
          </div>
        )}
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 h-14 flex items-center justify-between gap-2 lg:gap-4">
          {/* Brand */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              navigateModule('home');
            }}
            className="font-editorial text-base sm:text-lg font-bold tracking-tight text-[#18181b] dark:text-[#f3f1ec] whitespace-nowrap shrink-0"
          >
            Telluris CLM
          </a>

          {/* Grouped Navigation: Home + 4 Balanced Pillar Dropdowns */}
          <nav
            ref={navRef}
            aria-label="Scientific Models"
            className="hidden lg:flex items-center gap-1 xl:gap-1.5 min-w-0"
          >
            <button
              type="button"
              aria-current={displayedModule === 'home' ? 'page' : undefined}
              onMouseEnter={() => prefetchModule('home')}
              onFocus={() => prefetchModule('home')}
              onClick={() => {
                navigateModule('home');
                setOpenPillar(null);
              }}
              className={`h-8 px-2.5 xl:px-3 inline-flex items-center rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                displayedModule === 'home'
                  ? 'bg-[#b91c1c] text-white shadow-xs'
                  : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc] dark:hover:bg-[#222222]'
              }`}
            >
              Home
            </button>

            {NAV_PILLARS.map((pillar, pillarIdx) => {
              const activeChild = pillar.items.find((i) => i.id === displayedModule);
              const isOpen = openPillar === pillar.id;
              const alignRight = pillarIdx >= 2;
              return (
                <div key={pillar.id} className="relative">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onMouseEnter={() => pillar.items.forEach((i) => prefetchModule(i.id))}
                    onClick={() => setOpenPillar((curr) => (curr === pillar.id ? null : pillar.id))}
                    className={`h-8 inline-flex items-center gap-1 px-2.5 xl:px-3 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      activeChild
                        ? 'bg-[#b91c1c] text-white shadow-xs'
                        : isOpen
                        ? 'bg-[#e8e3dc] dark:bg-[#222222] text-[#18181b] dark:text-white'
                        : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc] dark:hover:bg-[#222222]'
                    }`}
                  >
                    <span>{pillar.label}</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {isOpen && (
                    <div
                      className={`absolute ${
                        alignRight ? 'right-0' : 'left-0'
                      } mt-2 w-76 rounded-lg border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f8f5ef] dark:bg-[#18181b] shadow-xl p-1.5 z-50 space-y-1`}
                    >
                      {pillar.items.map((item) => {
                        const isItemActive = displayedModule === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              navigateModule(item.id);
                              setOpenPillar(null);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-md transition-colors cursor-pointer ${
                              isItemActive
                                ? 'bg-[#b91c1c] text-white'
                                : 'hover:bg-[#e8e3dc] dark:hover:bg-[#262626] text-[#18181b] dark:text-[#f3f1ec]'
                            }`}
                          >
                            <div className="text-xs font-semibold">{item.label}</div>
                            <div
                              className={`text-[11px] mt-0.5 leading-snug ${
                                isItemActive
                                  ? 'text-white/85'
                                  : 'text-[#645f57] dark:text-[#9c968d]'
                              }`}
                            >
                              {item.subtitle}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Right Action Cluster: Unified h-8 Baseline */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div ref={toolsRef} className="relative">
              <button
                type="button"
                onClick={() => setToolsOpen((v) => !v)}
                className={`h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                  toolsOpen
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] border-[#18181b] dark:border-[#f3f1ec]'
                    : 'bg-[#f8f5ef] dark:bg-[#1a1a1a] text-[#18181b] dark:text-[#f3f1ec] border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c]'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tools</span>
              </button>
            </div>

            {/* Compact Segmented Utility Group: Privacy Shield · Permalink · Theme */}
            <div className="inline-flex items-center h-8 rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f8f5ef] dark:bg-[#1a1a1a] divide-x divide-[#cfc8bc] dark:divide-[#2e2e2e] overflow-hidden">
              <button
                type="button"
                onClick={() => openPrivacyCenter('quantum_shield')}
                title="Privacy & Quantum Security Center (ML-KEM-1024 · AES-256-GCM)"
                aria-label="Privacy and Quantum Security Center"
                className={`w-8 h-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                  privacySettings.strictlyLocalOnly || vaultUnlockedState
                    ? 'bg-[#0f766e]/15 text-[#0f766e] dark:text-[#34d399]'
                    : 'text-[#524d46] dark:text-[#d4cfc7] hover:bg-[#e8e3dc] dark:hover:bg-[#262626]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleCopyBrandedPermalink()}
                title="Copy branded shareable scenario permalink"
                aria-label="Copy shareable scenario link"
                className="w-8 h-full inline-flex items-center justify-center text-[#524d46] dark:text-[#d4cfc7] hover:bg-[#e8e3dc] dark:hover:bg-[#262626] transition-colors cursor-pointer"
              >
                {linkCopied ? <Check className="w-3.5 h-3.5 text-[#0f766e]" /> : <Link2 className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => handleToggleTheme()}
                title={`Switch to ${theme === 'dark' ? 'Cream' : 'Dark'} theme`}
                aria-label={`Switch to ${theme === 'dark' ? 'Cream' : 'Dark'} theme`}
                className="w-8 h-full inline-flex items-center justify-center text-[#524d46] dark:text-[#d4cfc7] hover:bg-[#e8e3dc] dark:hover:bg-[#262626] transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden sm:inline-flex items-center gap-1 h-8 px-2 text-xs font-mono font-medium bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded-md hover:border-[#b91c1c] transition-colors cursor-pointer"
              title="Command Palette (Cmd+K / Ctrl+K)"
            >
              <Command className="w-3 h-3" />K
            </button>

            <button
              type="button"
              onClick={() => setExportHubOpen(true)}
              className="h-8 px-2.5 sm:px-3.5 inline-flex items-center text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#b91c1c] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="sm:hidden">Export</span>
              <span className="hidden sm:inline">Export Hub</span>
            </button>
          </div>
        </div>

        {/* Grouped Mobile/Tablet Pillar Switcher (Clean 5-Slot Layout) */}
        <div className="lg:hidden border-t border-[#cfc8bc] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#141414]">
          <div className="px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto touch-scroll-x">
            <button
              type="button"
              aria-current={displayedModule === 'home' ? 'page' : undefined}
              onClick={() => {
                navigateModule('home');
                setMobileOpenPillar(null);
              }}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 ${
                displayedModule === 'home'
                  ? 'bg-[#b91c1c] text-white'
                  : 'text-[#524d46] dark:text-[#a8a298] hover:bg-[#e8e3dc] dark:hover:bg-[#222222]'
              }`}
            >
              Home
            </button>
            {NAV_PILLARS.map((pillar) => {
              const hasActive = pillar.items.some((i) => i.id === displayedModule);
              const expanded = mobileOpenPillar === pillar.id;
              return (
                <button
                  key={pillar.id}
                  type="button"
                  aria-expanded={expanded}
                  onTouchStart={() => pillar.items.forEach((i) => prefetchModule(i.id))}
                  onClick={() =>
                    setMobileOpenPillar((curr) => (curr === pillar.id ? null : pillar.id))
                  }
                  className={`min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                    hasActive
                      ? 'bg-[#b91c1c] text-white'
                      : expanded
                      ? 'bg-[#e8e3dc] dark:bg-[#222222] text-[#18181b] dark:text-white'
                      : 'text-[#524d46] dark:text-[#a8a298] hover:bg-[#e8e3dc] dark:hover:bg-[#222222]'
                  }`}
                >
                  <span>{pillar.shortLabel}</span>
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${expanded ? 'rotate-180' : ''}`}
                  />
                </button>
              );
            })}
          </div>
          {mobileOpenPillar && (
            <div className="px-3 pb-2 pt-1 border-t border-[#ddd6ca] dark:border-[#242424] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {NAV_PILLARS.find((p) => p.id === mobileOpenPillar)?.items.map((item) => {
                const isItemActive = displayedModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      navigateModule(item.id);
                      setMobileOpenPillar(null);
                    }}
                    className={`min-h-[44px] text-left px-3 py-2 rounded-md border text-xs ${
                      isItemActive
                        ? 'bg-[#b91c1c] text-white border-[#b91c1c]'
                        : 'bg-[#faf8f4] dark:bg-[#1a1a1a] text-[#18181b] dark:text-[#f3f1ec] border-[#cfc8bc] dark:border-[#2e2e2e]'
                    }`}
                  >
                    <div className="font-semibold">{item.label}</div>
                    <div
                      className={`text-[11px] truncate ${
                        isItemActive ? 'text-white/85' : 'text-[#645f57] dark:text-[#9c968d]'
                      }`}
                    >
                      {item.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {/* Bar 2: Slim Context Ribbon (Site · Rule Graph · Preset · Mode/Cascade) */}
      <div className="bg-[#efebe3] dark:bg-[#121212] border-b border-[#cfc8bc] dark:border-[#242424]">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 py-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0">
            {/* Benchmark Site Selector */}
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="global-site"
                className="text-[11px] font-medium text-[#645f57] dark:text-[#9c968d] whitespace-nowrap"
              >
                Site
              </label>
              <select
                id="global-site"
                value={site.id}
                onChange={(e) => setSiteId(e.target.value as BenchmarkSiteId)}
                disabled={isReadOnlyView}
                className="h-7 max-w-[165px] sm:max-w-[205px] xl:max-w-[235px] truncate text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded px-2 focus:outline-none focus:border-[#b91c1c] disabled:opacity-60"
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
                className="text-[11px] font-medium text-[#645f57] dark:text-[#9c968d] whitespace-nowrap"
              >
                <span className="hidden xl:inline">Rule Graph</span>
                <span className="xl:hidden">Rule</span>
              </label>
              <select
                id="global-jurisdiction"
                value={jurisdiction.id}
                onChange={(e) => setJurisdictionId(e.target.value as JurisdictionId)}
                disabled={isReadOnlyView}
                className="h-7 max-w-[135px] sm:max-w-[160px] xl:max-w-[180px] truncate text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded px-2 focus:outline-none focus:border-[#b91c1c] disabled:opacity-60"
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
                className="text-[11px] font-medium text-[#645f57] dark:text-[#9c968d] whitespace-nowrap"
              >
                Preset
              </label>
              <select
                id="global-preset"
                value={presetId}
                onChange={(e) => applyNarrativePreset(e.target.value as NarrativePresetId)}
                className="h-7 max-w-[125px] sm:max-w-[150px] truncate text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded px-2 focus:outline-none focus:border-[#b91c1c]"
              >
                {NARRATIVE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            {/* Live Parameter Delta Badge (shown after Site / Rule Graph / Preset change) */}
            {contextDelta && (Math.abs(contextDelta.deltaCost) >= 100 || Math.abs(contextDelta.deltaCvar) >= 100) && (
              <button
                type="button"
                onClick={() => setSplitCompareOpen(true)}
                title="Change from previous context — click to open Live Split-Screen Comparison"
                className="h-7 inline-flex items-center gap-1.5 px-2 text-[11px] font-mono tabular-nums rounded border border-[#cfc8bc] dark:border-[#303030] bg-[#f8f5ef] dark:bg-[#1a1a1a] hover:border-[#1d4e89] cursor-pointer"
              >
                <span className="text-[#645f57] dark:text-[#9c968d]">Δ</span>
                <span
                  className={
                    contextDelta.deltaCost <= 0
                      ? 'text-[#0f766e] dark:text-[#34d399] font-semibold'
                      : 'text-[#9f1d35] dark:text-[#f87171] font-semibold'
                  }
                >
                  Cost {contextDelta.deltaCost >= 0 ? '+' : ''}
                  {(contextDelta.deltaCost / 1000).toFixed(1)}k
                </span>
                <span className="text-[#cfc8bc] dark:text-[#333]">|</span>
                <span
                  className={
                    contextDelta.deltaCvar <= 0
                      ? 'text-[#0f766e] dark:text-[#34d399] font-semibold'
                      : 'text-[#9f1d35] dark:text-[#f87171] font-semibold'
                  }
                >
                  CVaR {contextDelta.deltaCvar >= 0 ? '+' : ''}
                  {(contextDelta.deltaCvar / 1000).toFixed(1)}k
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs shrink-0">
            {/* Undo / Redo */}
            <div className="inline-flex items-center h-7 border border-[#cfc8bc] dark:border-[#2e2e2e] rounded overflow-hidden bg-[#f8f5ef] dark:bg-[#1a1a1a] divide-x divide-[#cfc8bc] dark:divide-[#2e2e2e]">
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyPast.length === 0}
                title="Undo (Cmd+Z)"
                aria-label="Undo"
                className="w-7 h-full inline-flex items-center justify-center text-[#524d46] dark:text-[#a8a298] hover:bg-[#e8e3dc] dark:hover:bg-[#262626] disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={historyFuture.length === 0}
                title="Redo (Cmd+Shift+Z)"
                aria-label="Redo"
                className="w-7 h-full inline-flex items-center justify-center text-[#524d46] dark:text-[#a8a298] hover:bg-[#e8e3dc] dark:hover:bg-[#262626] disabled:opacity-35 cursor-pointer"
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
            <div className="hidden sm:inline-flex items-center h-7 border border-[#cfc8bc] dark:border-[#2e2e2e] rounded overflow-hidden bg-[#f8f5ef] dark:bg-[#1a1a1a] divide-x divide-[#cfc8bc] dark:divide-[#2e2e2e]">
              <button
                type="button"
                onClick={handleExportPortableBundle}
                title="Export deterministic .telluris.json peer-review bundle"
                className="h-full inline-flex items-center gap-1 px-2 text-[11px] font-medium hover:bg-[#e8e3dc] dark:hover:bg-[#262626] cursor-pointer"
              >
                <Save className="w-3 h-3" />
                <span>Save</span>
              </button>
              <button
                type="button"
                onClick={() => bundleInputRef.current?.click()}
                title="Load .telluris.json bundle or Lab EDD CSV"
                className="h-full inline-flex items-center gap-1 px-2 text-[11px] font-medium hover:bg-[#e8e3dc] dark:hover:bg-[#262626] cursor-pointer"
              >
                <FolderUp className="w-3 h-3" />
                <span>Load</span>
              </button>
            </div>

            {/* Collapsible Left Control Rail Toggle (visible on scientific modules) */}
            {activeModule !== 'home' && activeModule !== 'portfolio' && (
              <button
                type="button"
                onClick={() => setRailsCollapsed((v) => !v)}
                title={railsCollapsed ? 'Show left parameter rail' : 'Collapse left parameter rail for full-width figures'}
                className={`h-7 inline-flex items-center gap-1 px-2 text-[11px] font-medium border rounded transition-colors cursor-pointer ${
                  railsCollapsed
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] border-[#18181b] dark:border-[#f3f1ec]'
                    : 'bg-[#f8f5ef] dark:bg-[#1a1a1a] text-[#524d46] dark:text-[#a8a298] border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c]'
                }`}
              >
                {railsCollapsed ? (
                  <>
                    <PanelLeftOpen className="w-3 h-3" />
                    <span className="hidden 2xl:inline">Show Rail</span>
                  </>
                ) : (
                  <>
                    <PanelLeftClose className="w-3 h-3" />
                    <span className="hidden 2xl:inline">Hide Rail</span>
                  </>
                )}
              </button>
            )}

            <div
              role="group"
              aria-label="Audience Persona Mode"
              className="inline-flex items-center h-7 p-0.5 bg-[#e2dcd2] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded"
            >
              <button
                type="button"
                onClick={() => handleTogglePersona('research')}
                className={`h-full inline-flex items-center gap-1 px-2 text-[11px] font-medium rounded-xs transition-colors cursor-pointer ${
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
                className={`h-full inline-flex items-center gap-1 px-2 text-[11px] font-medium rounded-xs transition-colors cursor-pointer ${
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
              onClick={() => setWhatIfDockOpen((v) => !v)}
              title="Toggle Live What-If Sensitivity Dock (LOR, γ, rainfall, cutoff)"
              className={`h-7 inline-flex items-center gap-1 px-2 text-[11px] font-medium border rounded transition-colors cursor-pointer ${
                whatIfDockOpen
                  ? 'bg-[#9f1d35] text-white border-[#9f1d35]'
                  : 'text-[#524d46] dark:text-[#a8a298] bg-[#f8f5ef] dark:bg-[#1a1a1a] border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#9f1d35]'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span className="hidden xl:inline">What-If</span>
            </button>

            <button
              type="button"
              onClick={toggleFocusedMode}
              title="Toggle Focused Consulting Mode (streamlines academic chrome for consulting workflows)"
              className={`h-7 inline-flex items-center gap-1 px-2 text-[11px] font-medium border rounded transition-colors cursor-pointer ${
                focusedMode
                  ? 'bg-[#0f766e] text-white border-[#0f766e]'
                  : 'text-[#524d46] dark:text-[#a8a298] bg-[#f8f5ef] dark:bg-[#1a1a1a] border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#0f766e]'
              }`}
            >
              <Focus className="w-3 h-3" />
              <span className="hidden 2xl:inline">{focusedMode ? 'Focused: ON' : 'Focused'}</span>
            </button>

            <button
              type="button"
              onClick={toggleFieldMode}
              title="Toggle Compact Field-Tablet Inspection Mode (larger touch targets & sliders)"
              className={`h-7 inline-flex items-center gap-1 px-2 text-[11px] font-medium border rounded transition-colors cursor-pointer ${
                fieldMode
                  ? 'bg-[#1d4e89] text-white border-[#1d4e89]'
                  : 'text-[#524d46] dark:text-[#a8a298] bg-[#f8f5ef] dark:bg-[#1a1a1a] border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#1d4e89]'
              }`}
            >
              <Tablet className="w-3 h-3" />
              <span className="hidden 2xl:inline">{fieldMode ? 'Field: ON' : 'Field'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCascadeState((prev) => ({ ...prev, coupled: !prev.coupled }))}
              className={`h-7 inline-flex items-center gap-1 px-2 text-[11px] font-medium border rounded transition-colors whitespace-nowrap cursor-pointer ${
                cascadeState.coupled
                  ? 'bg-[#eef5f3] dark:bg-[#11221e] text-[#0f766e] dark:text-[#34d399] border-[#9fd0c4] dark:border-[#1e3d36]'
                  : 'text-[#645f57] dark:text-[#9c968d] bg-[#f8f5ef] dark:bg-[#1a1a1a] border-[#cfc8bc] dark:border-[#2e2e2e]'
              }`}
              title="Link Models A–C outputs live into Models D & E"
            >
              <GitBranch className="w-3 h-3" />
              <span className="hidden 2xl:inline">
                {cascadeState.coupled ? 'Cascade: Linked' : 'Independent'}
              </span>
              <span className="2xl:hidden">
                {cascadeState.coupled ? 'Linked' : 'Solo'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Sibling-Module Breadcrumb & Quick-Switch Strip (visible on non-Home modules) */}
      {activePillarMeta && (
        <div className="bg-[#f4f1ea] dark:bg-[#151515] border-b border-[#d6d0c4] dark:border-[#242424]">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => navigateModule('home')}
                className="text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white font-medium whitespace-nowrap cursor-pointer"
              >
                Home
              </button>
              <ChevronRight className="w-3 h-3 text-[#8c867e] shrink-0" />
              <span className="text-[#645f57] dark:text-[#9c968d] whitespace-nowrap">
                {activePillarMeta.pillar.label}
              </span>
              <ChevronRight className="w-3 h-3 text-[#8c867e] shrink-0" />
              <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec] truncate">
                {activePillarMeta.current.label}
              </span>
              {activePillarMeta.sibling && (
                <button
                  type="button"
                  onMouseEnter={() => prefetchModule(activePillarMeta.sibling!.id)}
                  onClick={() => navigateModule(activePillarMeta.sibling!.id)}
                  className="ml-1.5 h-6 inline-flex items-center gap-1 px-2 text-[11px] font-medium rounded border border-[#cfc8bc] dark:border-[#303030] bg-white dark:bg-[#1c1c1c] text-[#1d4e89] dark:text-[#93c5fd] hover:border-[#1d4e89] whitespace-nowrap cursor-pointer"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>{activePillarMeta.sibling.label}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setHhraMcdaOpen(true)}
                className="hidden xl:inline-flex items-center gap-1 h-6 px-2 text-[11px] font-medium rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] text-[#524d46] dark:text-[#b6b0a6] hover:border-[#b91c1c] whitespace-nowrap cursor-pointer"
              >
                <HeartPulse className="w-3 h-3 text-[#b91c1c] dark:text-[#f87171]" />
                HHRA
              </button>
              <button
                type="button"
                onClick={() => setFieldOpsOpen(true)}
                className="hidden xl:inline-flex items-center gap-1 h-6 px-2 text-[11px] font-medium rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] text-[#524d46] dark:text-[#b6b0a6] hover:border-[#0f766e] whitespace-nowrap cursor-pointer"
              >
                <ClipboardList className="w-3 h-3 text-[#0f766e] dark:text-[#34d399]" />
                CoC
              </button>
              <button
                type="button"
                onClick={() => setReviewLogOpen(true)}
                className="hidden sm:inline-flex items-center gap-1 h-6 px-2 text-[11px] font-medium rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] text-[#524d46] dark:text-[#b6b0a6] hover:border-[#0f766e] whitespace-nowrap cursor-pointer"
              >
                <CheckSquare className="w-3 h-3 text-[#0f766e] dark:text-[#34d399]" />
                Review Log
              </button>
              <button
                type="button"
                onClick={() => setTimelineOpen(true)}
                className="hidden md:inline-flex items-center gap-1 h-6 px-2 text-[11px] font-medium rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] text-[#524d46] dark:text-[#b6b0a6] hover:border-[#7a1632] whitespace-nowrap cursor-pointer"
              >
                <History className="w-3 h-3 text-[#7a1632] dark:text-[#f87171]" />
                Timeline
              </button>
              <button
                type="button"
                onClick={() => setSplitCompareOpen(true)}
                className="hidden sm:inline-flex items-center gap-1 h-6 px-2 text-[11px] font-medium rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] text-[#524d46] dark:text-[#b6b0a6] hover:border-[#1d4e89] whitespace-nowrap cursor-pointer"
              >
                <Columns2 className="w-3 h-3 text-[#1d4e89] dark:text-[#93c5fd]" />
                Compare
              </button>
              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                title="Keyboard Shortcuts (?)"
                aria-label="Keyboard Shortcuts"
                className="h-6 w-6 inline-flex items-center justify-center text-[11px] font-mono rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] text-[#524d46] dark:text-[#b6b0a6] hover:border-[#18181b] dark:hover:border-white cursor-pointer"
              >
                ?
              </button>
            </div>
          </div>
        </div>
      )}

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
        {/* Interactive Client Read-Only Briefing Mode with Pinned Executive Callouts */}
        {isReadOnlyView && (() => {
          const branding = loadFirmBranding(site.code);
          return (
            <div
              className="mb-5 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#faf8f4] dark:bg-[#141414] overflow-hidden shadow-xs"
              style={{ borderTopWidth: '3px', borderTopColor: branding.brandAccent }}
            >
              <div className="px-4 py-3 bg-[#f4f1ea] dark:bg-[#18181b] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-[#18181b] dark:text-[#f3f1ec]">
                  <Lock className="w-3.5 h-3.5 shrink-0 text-[#0f766e] dark:text-[#34d399]" />
                  <span className="font-semibold">{branding.firmName}</span>
                  <span className="text-[#8c867e]">·</span>
                  <span className="font-mono text-[11px] text-[#524d46] dark:text-[#a8a298]">
                    {branding.projectRef} · {site.code} ({jurisdiction.frameworkCode}) · {runReceipt}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCalloutFormOpen((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#1d4e89]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Pin Callout Note
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyBrandedPermalink(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#0f766e]"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Copy Briefing Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportHubOpen(true)}
                    className="px-3 py-1.5 text-xs font-medium bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] rounded hover:opacity-90"
                  >
                    Export Hub
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsReadOnlyView(false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0f766e] dark:text-[#34d399] border border-[#0f766e]/40 rounded hover:bg-[#0f766e]/10"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Exit Briefing
                  </button>
                </div>
              </div>

              {calloutFormOpen && (
                <div className="px-4 py-3 border-t border-[#e2dcd2] dark:border-[#262626] bg-white dark:bg-[#161616] grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center text-xs">
                  <input
                    type="text"
                    value={newCalloutTitle}
                    onChange={(e) => setNewCalloutTitle(e.target.value)}
                    placeholder="Callout heading (e.g. Board Decision: Reuse Saves 34% CapEx)"
                    className="md:col-span-4 px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] text-[#18181b] dark:text-[#f3f1ec]"
                  />
                  <input
                    type="text"
                    value={newCalloutBody}
                    onChange={(e) => setNewCalloutBody(e.target.value)}
                    placeholder="Concise executive takeaway or auditor condition..."
                    className="md:col-span-6 px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] text-[#18181b] dark:text-[#f3f1ec]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCalloutTitle.trim() && !newCalloutBody.trim()) return;
                      setClientCallouts((prev) => [
                        ...prev.slice(0, 7),
                        {
                          id: `pin-${Date.now().toString(36)}`,
                          title: newCalloutTitle.trim() || `Note on ${activeModule.toUpperCase()}`,
                          body: newCalloutBody.trim() || 'Executive review highlight.',
                          module: activeModule,
                          createdAt: new Date().toISOString().slice(0, 10),
                        },
                      ]);
                      setNewCalloutTitle('');
                      setNewCalloutBody('');
                      setCalloutFormOpen(false);
                    }}
                    className="md:col-span-2 px-3 py-1.5 font-semibold rounded bg-[#0f766e] text-white hover:opacity-90"
                  >
                    Pin Note
                  </button>
                </div>
              )}

              {clientCallouts.length > 0 && (
                <div className="px-4 py-3 border-t border-[#e2dcd2] dark:border-[#262626] grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {clientCallouts.map((pin) => (
                    <div
                      key={pin.id}
                      className="p-2.5 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#18181b] flex items-start justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                          <Pin className="w-3 h-3 text-[#9f1d35] dark:text-[#f87171] shrink-0" />
                          <span className="truncate">{pin.title}</span>
                        </div>
                        <p className="text-[11px] text-[#524d46] dark:text-[#a8a298] mt-1 leading-snug">
                          {pin.body}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setClientCallouts((prev) => prev.filter((c) => c.id !== pin.id))
                        }
                        className="p-1 text-[#8c867e] hover:text-[#b91c1c] shrink-0"
                        aria-label={`Remove callout ${pin.title}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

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
              onOpenTimeline={() => setTimelineOpen(true)}
              onOpenSplitCompare={() => setSplitCompareOpen(true)}
              onOpenExportHub={() => setExportHubOpen(true)}
              onOpenHhraMcda={() => setHhraMcdaOpen(true)}
              onOpenFieldOps={() => setFieldOpsOpen(true)}
              onOpenReviewLog={() => setReviewLogOpen(true)}
              onOpenToolsDrawer={() => setToolsOpen(true)}
              onOpenFieldRisk={() => openFieldRisk('mna')}
              onOpenPlaybooks={() => {
                setBookmarksPlaybooksTab('playbooks');
                setBookmarksPlaybooksOpen(true);
              }}
              onTriggerFavorite={handleTriggerFavorite}
              onOpenGeochemGsr={openGeochemGsr}
              onOpenFieldDeliverables={openFieldDeliverables}
              onOpenSubsurface3d={openSubsurface3d}
              onOpenExecutiveClosure={openExecutiveClosure}
              coupledGradient={coupledGradient}
              coupledGsr={coupledGsr}
              coupledLtmo={coupledLtmo}
              coupledPlumeLengthM={coupledPlumeLengthM}
              coupledCapturePct={coupledCapturePct}
              coupledMassDischargeGDay={coupledMassDischargeGDay}
              coupledLiabilityP80K={coupledLiabilityP80K}
              coupledScheduleMo={coupledScheduleMo}
              playbookVersion={playbookVersion}
            />
          </KeepAliveSlot>
        )}

        {visitedModules.field_risk && (
          <KeepAliveSlot active={activeModule === 'field_risk'}>
            <FieldRiskHubModule
              site={deferredCoupledSite}
              jurisdiction={deferredJurisdiction}
              baseDirectCost={liveDeltaMetrics.directCost}
              initialTab={fieldRiskTab}
              fieldLogVersion={fieldLogVersion}
              onOpenFieldPad={() => setFieldPadOpen(true)}
              onOpenFieldOps={() => setFieldOpsOpen(true)}
              onOpenRemediationDesign={openRemediationDesign}
              onOpenPractitionerStudio={openPractitionerStudio}
            />
          </KeepAliveSlot>
        )}

        {visitedModules.remediation && (
          <KeepAliveSlot active={activeModule === 'remediation'}>
            <RemediationDesignModule
              site={deferredCoupledSite}
              jurisdiction={deferredJurisdiction}
              receipt={runReceipt}
              initialTab={remediationTab}
              focusedMode={focusedMode}
              coupledAquiferK={coupledAquiferK}
              coupledGradient={coupledGradient}
              onPushAquiferKT={handlePushAquiferKT}
              onPushBoqItem={handlePushBoqItem}
              onOpenChemDesk={() => openVisualDesk('chem_desk')}
              onOpenPractitionerStudio={openPractitionerStudio}
              onOpenFieldRisk={openFieldRisk}
            />
          </KeepAliveSlot>
        )}

        {visitedModules.geochem_gsr && (
          <KeepAliveSlot active={activeModule === 'geochem_gsr'}>
            <GeochemSustainabilityModule
              site={deferredCoupledSite}
              jurisdiction={deferredJurisdiction}
              receipt={runReceipt}
              initialTab={geochemGsrTab}
              focusedMode={focusedMode}
              coupledAquiferK={coupledAquiferK}
              coupledGradient={coupledGradient}
              importedWellHeads={importedWellHeads}
              importedIonSamples={importedIonSamples}
              onPushGradient={handlePushGradient}
              onPushPlumeLength={handlePushPlumeLength}
              onPushGsrCarbon={handlePushGsrCarbon}
              onPushLtmoSavings={handlePushLtmoSavings}
              onPushBoqItem={handlePushBoqItem}
              onOpenFieldDeliverables={openFieldDeliverables}
            />
          </KeepAliveSlot>
        )}

        {visitedModules.subsurface_3d && (
          <KeepAliveSlot active={activeModule === 'subsurface_3d'}>
            <SubsurfaceFlow3dModule
              site={deferredCoupledSite}
              jurisdiction={deferredJurisdiction}
              receipt={runReceipt}
              initialTab={subsurface3dTab}
              focusedMode={focusedMode}
              coupledAquiferK={coupledAquiferK}
              coupledGradient={coupledGradient}
              onPushCaptureEfficiency={handlePushCaptureEfficiency}
              onPushMassDischarge={handlePushMassDischarge}
              onPushBoqItem={handlePushBoqItem}
              onOpenExecutiveClosure={openExecutiveClosure}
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
              onOpenFieldRisk={openFieldRisk}
              onOpenFieldPad={() => setFieldPadOpen(true)}
              onOpenRemediationDesign={openRemediationDesign}
              onOpenPractitionerStudio={openPractitionerStudio}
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
              onOpenFieldRisk={openFieldRisk}
              onOpenRemediationDesign={openRemediationDesign}
              onOpenPractitionerStudio={openPractitionerStudio}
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
              onOpenFieldRisk={openFieldRisk}
              onOpenRemediationDesign={openRemediationDesign}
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
          <div className="flex flex-wrap items-center gap-3">
            <span>Telluris CLM · Causal-Stochastic Contaminated Land Decision Science Workbench</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <button
              type="button"
              onClick={() => openPrivacyCenter('overview')}
              className="inline-flex items-center gap-1 hover:text-[#18181b] dark:hover:text-white underline-offset-2 hover:underline cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
              Privacy &amp; Quantum Shield
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => openDataManagement('inventory')}
              className="inline-flex items-center gap-1 hover:text-[#18181b] dark:hover:text-white underline-offset-2 hover:underline cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-[#9a7332] dark:text-[#d4a853]" />
              Data Management &amp; Vault
            </button>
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

      {timelineOpen && (
        <Suspense fallback={null}>
          <SiteTimelineModal
            isOpen={timelineOpen}
            onClose={() => setTimelineOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            currentReceipt={runReceipt}
            currentMeanConc={coupledSite.baseGwCriterion * jurisdiction.gwThresholdMultiplier * 1.12}
            currentCensoringPct={
              (cascadeState.gwSeriesOverride?.empiricalCensoringRate ??
                activePreset.overrides?.censoringFraction ??
                0.42) * 100
            }
          />
        </Suspense>
      )}

      {splitCompareOpen && (
        <Suspense fallback={null}>
          <SplitCompareModal
            isOpen={splitCompareOpen}
            onClose={() => setSplitCompareOpen(false)}
            initialSiteId={siteId}
            initialRuleGraphId={jurisdictionId}
            onLoadIntoWorkbench={(nextSiteId, nextJurId) => {
              setSiteId(nextSiteId);
              setJurisdictionId(nextJurId);
              showToast('Loaded compared scenario into active workbench.');
            }}
          />
        </Suspense>
      )}

      {exportHubOpen && activeSnapshot && (
        <Suspense fallback={null}>
          <UnifiedExportHubModal
            open={exportHubOpen}
            onClose={() => setExportHubOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            receipt={runReceipt}
            cvar={activeSnapshot.cvar}
            twin={activeSnapshot.twin}
            onOpenAuditPdfModal={() => setOutputModalOpen(true)}
            onDownloadOverleafZip={handleQuickOverleafZip}
            onDownloadFullAuditZip={handleDownloadFullAuditZip}
            onExportTellurisBundle={handleExportPortableBundle}
            onCopyBrandedPermalink={handleCopyBrandedPermalink}
            onEnterClientBriefing={() => {
              setPersonaMode('executive');
              setIsReadOnlyView(true);
            }}
          />
        </Suspense>
      )}

      {shortcutsOpen && (
        <Suspense fallback={null}>
          <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        </Suspense>
      )}

      {toolsOpen && (
        <Suspense fallback={null}>
          <ToolsDrawerModal
            open={toolsOpen}
            onClose={() => setToolsOpen(false)}
            isClientBriefing={isReadOnlyView}
            showDiffBar={showDiffBar}
            isSignedIn={Boolean(authUser)}
            whatIfDockOpen={whatIfDockOpen}
            focusedMode={focusedMode}
            onToggleWhatIfDock={() => setWhatIfDockOpen((v) => !v)}
            onToggleFocusedMode={toggleFocusedMode}
            onOpenRemediationDesign={openRemediationDesign}
            onOpenGeochemGsr={openGeochemGsr}
            onOpenSubsurface3d={openSubsurface3d}
            onOpenExecutiveClosure={openExecutiveClosure}
            onOpenPrivacyCenter={openPrivacyCenter}
            onOpenDataManagement={openDataManagement}
            onOpenFieldDeliverables={openFieldDeliverables}
            onOpenPractitionerStudio={openPractitionerStudio}
            onOpenRegulatoryQaStudio={openRegulatoryQaStudio}
            onOpenVisualDesk={openVisualDesk}
            onOpenFieldRisk={() => openFieldRisk('mna')}
            onOpenFieldPad={() => setFieldPadOpen(true)}
            onOpenPlaybooks={() => {
              setBookmarksPlaybooksTab('playbooks');
              setBookmarksPlaybooksOpen(true);
            }}
            onOpenBookmarks={() => {
              setBookmarksPlaybooksTab('bookmarks');
              setBookmarksPlaybooksOpen(true);
            }}
            onDownloadFullAuditZip={() => {
              void handleDownloadFullAuditZip();
            }}
            onOpenHhraMcda={() => setHhraMcdaOpen(true)}
            onOpenFieldOps={() => setFieldOpsOpen(true)}
            onOpenReviewLog={() => setReviewLogOpen(true)}
            onOpenWizard={() => setWizardOpen(true)}
            onOpenLabQa={() => setLabQaOpen(true)}
            onOpenSiteTimeline={() => setTimelineOpen(true)}
            onOpenSplitCompare={() => setSplitCompareOpen(true)}
            onOpenStressLab={() => setStressLabOpen(true)}
            onOpenCustomData={() => setCustomDataOpen(true)}
            onOpenMatrixStudio={() => setMatrixStudioOpen(true)}
            onOpenQuickCalc={() => setQuickCalcOpen(true)}
            onOpenParity={() => openDrawer('parity')}
            onOpenUnifiedExport={() => setExportHubOpen(true)}
            onOpenOutputPublish={() => setOutputModalOpen(true)}
            onToggleClientBriefing={() => {
              setPersonaMode('executive');
              setIsReadOnlyView((v) => !v);
            }}
            onOpenCloudWorkspaces={() => setCloudDrawerOpen(true)}
            onToggleDiffBar={() => setShowDiffBar((v) => !v)}
            onCopyPermalink={() => handleCopyBrandedPermalink()}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onOpenSpotlightTour={() => setTourOpen(true)}
            onOpenTechnicalTour={() => setWalkthroughOpen(true)}
            onExportOverleafKit={handleQuickOverleafZip}
          />
        </Suspense>
      )}

      {hhraMcdaOpen && (
        <Suspense fallback={null}>
          <HhraMcdaStudioModal
            open={hhraMcdaOpen}
            onClose={() => setHhraMcdaOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            baseDirectCost={liveDeltaMetrics.directCost}
          />
        </Suspense>
      )}

      {fieldOpsOpen && (
        <Suspense fallback={null}>
          <FieldOpsPlannerModal
            open={fieldOpsOpen}
            onClose={() => setFieldOpsOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            receipt={runReceipt}
          />
        </Suspense>
      )}

      {fieldPadOpen && (
        <Suspense fallback={null}>
          <FieldBoreholePadModal
            open={fieldPadOpen}
            onClose={() => setFieldPadOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            onLogsUpdated={() => setFieldLogVersion((v) => v + 1)}
          />
        </Suspense>
      )}

      {bookmarksPlaybooksOpen && (
        <Suspense fallback={null}>
          <BookmarksAndPlaybooksDrawer
            open={bookmarksPlaybooksOpen}
            initialTab={bookmarksPlaybooksTab}
            onClose={() => setBookmarksPlaybooksOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            activeModule={activeModule}
            coupledCascade={cascadeState.coupled}
            currentControls={{
              censoringFraction: effectivePresetOverrides.censoringFraction ?? 0.42,
              selectionBiasRho: effectivePresetOverrides.selectionBiasRho ?? 0.55,
              riskAversionGamma: effectivePresetOverrides.riskAversionGamma ?? 0.6,
              lorMultiplier: effectivePresetOverrides.lorMultiplier ?? 1.0,
              wassersteinRadius: effectivePresetOverrides.wassersteinRadius ?? 0.0,
              rainfallDeltaPct: effectivePresetOverrides.rainfallDeltaPct ?? 0.2,
              remediationCutoffYr: effectivePresetOverrides.remediationCutoffYr ?? 15,
              controlDecayHazard: effectivePresetOverrides.controlDecayHazard ?? 0.022,
              perchedWaterRise: effectivePresetOverrides.perchedWaterRise ?? true,
              capIntegrityDecay: effectivePresetOverrides.capIntegrityDecay ?? false,
            }}
            onRestoreBookmark={handleRestoreBookmark}
            onExecutePlaybookTarget={handleExecutePlaybookTarget}
            onProgressChanged={() => setPlaybookVersion((v) => v + 1)}
          />
        </Suspense>
      )}

      {reviewLogOpen && (
        <Suspense fallback={null}>
          <ModuleReviewDrawer
            open={reviewLogOpen}
            onClose={() => setReviewLogOpen(false)}
            site={coupledSite}
            activeModule={activeModule}
            receipt={runReceipt}
            onNavigateModule={navigateModule}
          />
        </Suspense>
      )}

      {practitionerOpen && (
        <Suspense fallback={null}>
          <PractitionerWorkflowsModal
            open={practitionerOpen}
            initialTab={practitionerTab}
            onClose={() => setPractitionerOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            baseDirectCost={liveDeltaMetrics.directCost}
            receipt={runReceipt}
            coupledProuclUcl={coupledProuclUcl}
            coupledBoqItems={coupledBoqItems}
            onPushedFieldLogs={() => {
              setFieldLogVersion((v) => v + 1);
              showToast('Pushed normalized EDD well statistics into Field Borehole Logs.');
            }}
          />
        </Suspense>
      )}

      {regulatoryQaOpen && (
        <Suspense fallback={null}>
          <RegulatoryQaStudioModal
            open={regulatoryQaOpen}
            initialTab={regulatoryQaTab}
            onClose={() => setRegulatoryQaOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            baseDirectCost={liveDeltaMetrics.directCost}
            receipt={runReceipt}
            onPushProUcl={handlePushProUcl}
            onPushBoqItem={handlePushBoqItem}
          />
        </Suspense>
      )}

      {visualDeskOpen && (
        <Suspense fallback={null}>
          <CsmPortfolioAndDeskModal
            open={visualDeskOpen}
            initialTab={visualDeskTab}
            onClose={() => setVisualDeskOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            allSites={allSitesList}
            activeModule={activeModule}
            receipt={runReceipt}
            directCost={liveDeltaMetrics.directCost}
            cvar95={liveDeltaMetrics.cvar95}
            coupledK_mDay={coupledAquiferK?.kMDay ?? null}
            coupledProuclUcl={coupledProuclUcl?.ucl95 ?? null}
            coupledBoqExtrasCount={coupledBoqItems.length}
            coupledGradientI={coupledGradient?.gradientI ?? null}
            coupledBearingDeg={coupledGradient?.bearingDeg ?? null}
            coupledGsrTco2e={coupledGsr?.totalTco2e ?? null}
            coupledLtmoSavings={coupledLtmo?.tenYrSavings ?? null}
            coupledCapturePct={coupledCapturePct}
            coupledMassDischargeGDay={coupledMassDischargeGDay}
            coupledLiabilityP80K={coupledLiabilityP80K}
            coupledScheduleMo={coupledScheduleMo}
            onSelectSite={(id) => {
              setSiteId(id);
              showToast('Switched active benchmark site from Portfolio Allocator.');
            }}
            onRestoreSnapshotContext={(sId, jId, mod) => {
              setSiteId(sId);
              setJurisdictionId(jId);
              navigateModule(mod);
              showToast('Restored site, jurisdiction & module from offline project snapshot.');
            }}
          />
        </Suspense>
      )}

      {fieldDeliverablesOpen && (
        <Suspense fallback={null}>
          <FieldDeliverablesStudioModal
            open={fieldDeliverablesOpen}
            initialTab={fieldDeliverablesTab}
            onClose={() => setFieldDeliverablesOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            receipt={runReceipt}
            coupledMetrics={{
              directCost: liveDeltaMetrics.directCost,
              cvar95: liveDeltaMetrics.cvar95,
              aquiferK_mDay: coupledAquiferK?.kMDay ?? null,
              proucl95Ucl: coupledProuclUcl?.ucl95 ?? null,
              gradientI: coupledGradient?.gradientI ?? null,
              bearingDeg: coupledGradient?.bearingDeg ?? null,
              gsrTco2e: coupledGsr?.totalTco2e ?? null,
              ltmo10YrSavings: coupledLtmo?.tenYrSavings ?? null,
              plumeLengthM: coupledPlumeLengthM,
              captureEfficiencyPct: coupledCapturePct,
              massDischargeGDay: coupledMassDischargeGDay,
              liabilityP80K: coupledLiabilityP80K,
              scheduleMonths: coupledScheduleMo,
            }}
            onApplyRoutedWellHeads={(heads) => {
              setImportedWellHeads(heads);
              showToast(`Loaded ${heads.length} well gauging heads into Potentiometric Gradient Triangulator.`);
            }}
            onApplyRoutedIonSamples={(samples) => {
              setImportedIonSamples(samples);
              showToast(`Loaded ${samples.length} major-ion water samples into Piper & Redox Lab.`);
            }}
            onOpenGeochemTab={(t) => {
              setFieldDeliverablesOpen(false);
              openGeochemGsr(t);
            }}
          />
        </Suspense>
      )}

      {executiveClosureOpen && (
        <Suspense fallback={null}>
          <ExecutiveClosureStudioModal
            open={executiveClosureOpen}
            initialTab={executiveClosureTab}
            onClose={() => setExecutiveClosureOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            receipt={runReceipt}
            baseDirectCost={liveDeltaMetrics.directCost}
            coupledGsrTco2e={coupledGsr?.totalTco2e ?? null}
            coupledLtmoSavings={coupledLtmo?.tenYrSavings ?? null}
            coupledCapturePct={coupledCapturePct}
            onPushLiabilityP80={handlePushLiabilityP80}
            onPushScheduleMonths={handlePushScheduleMonths}
          />
        </Suspense>
      )}

      {whatIfDockOpen && (
        <Suspense fallback={null}>
          <LiveWhatIfDock
            open={whatIfDockOpen}
            onClose={() => setWhatIfDockOpen(false)}
            site={coupledSite}
            jurisdiction={jurisdiction}
            currentOverrides={effectivePresetOverrides}
            onApplyToWorkbench={handleApplyWhatIf}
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
            onOpenTimeline={() => setTimelineOpen(true)}
            onOpenSplitCompare={() => setSplitCompareOpen(true)}
            onOpenExportHub={() => setExportHubOpen(true)}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onOpenHhraMcda={() => setHhraMcdaOpen(true)}
            onOpenFieldOps={() => setFieldOpsOpen(true)}
            onOpenFieldPad={() => setFieldPadOpen(true)}
            onOpenPlaybooks={() => {
              setBookmarksPlaybooksTab('playbooks');
              setBookmarksPlaybooksOpen(true);
            }}
            onOpenBookmarks={() => {
              setBookmarksPlaybooksTab('bookmarks');
              setBookmarksPlaybooksOpen(true);
            }}
            onDownloadFullAuditZip={() => {
              void handleDownloadFullAuditZip();
            }}
            onOpenReviewLog={() => setReviewLogOpen(true)}
            onOpenRemediationDesign={openRemediationDesign}
            onOpenGeochemGsr={openGeochemGsr}
            onOpenSubsurface3d={openSubsurface3d}
            onOpenExecutiveClosure={openExecutiveClosure}
            onOpenPrivacyCenter={openPrivacyCenter}
            onOpenDataManagement={openDataManagement}
            onOpenFieldDeliverables={openFieldDeliverables}
            onOpenPractitionerStudio={openPractitionerStudio}
            onOpenRegulatoryQaStudio={openRegulatoryQaStudio}
            onOpenVisualDesk={openVisualDesk}
            whatIfDockOpen={whatIfDockOpen}
            onToggleWhatIfDock={() => setWhatIfDockOpen((v) => !v)}
            focusedMode={focusedMode}
            onToggleFocusedMode={toggleFocusedMode}
            site={coupledSite}
            allJurisdictions={allJurisdictionsList}
            onSelectJurisdiction={handleSelectJurisdiction}
            onRestoreBookmark={handleRestoreBookmark}
            isClientBriefing={isReadOnlyView}
            onToggleClientBriefing={() => {
              setPersonaMode('executive');
              setIsReadOnlyView((v) => !v);
            }}
            fieldMode={fieldMode}
            onToggleFieldMode={toggleFieldMode}
            onOpenCloudWorkspaces={() => setCloudDrawerOpen(true)}
            onOpenQuickCalc={() => setQuickCalcOpen(true)}
            onOpenWalkthrough={() => setWalkthroughOpen(true)}
            onOpenVerification={() => openDrawer('verification')}
            onOpenParity={() => openDrawer('parity')}
            onDownloadOverleafZip={handleQuickOverleafZip}
          />
        </Suspense>
      )}

      {privacyModalOpen && (
        <Suspense fallback={null}>
          <PrivacyModal
            open={privacyModalOpen}
            onClose={() => setPrivacyModalOpen(false)}
            initialTab={privacyModalTab}
            isSignedIn={Boolean(authUser)}
            userEmail={authUser?.email ?? null}
            onOpenDataManagement={(t) => openDataManagement(t)}
            onSettingsChanged={(next) => setPrivacySettings(next)}
          />
        </Suspense>
      )}

      {dataMgmtOpen && (
        <Suspense fallback={null}>
          <DataManagementModal
            open={dataMgmtOpen}
            onClose={() => setDataMgmtOpen(false)}
            initialTab={dataMgmtTab}
            isSignedIn={Boolean(authUser)}
            userEmail={authUser?.email ?? null}
            onOpenPrivacyCenter={(t) => openPrivacyCenter(t)}
            onWorkspaceDataMutated={() => {
              setFieldLogVersion((v) => v + 1);
              setPlaybookVersion((v) => v + 1);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

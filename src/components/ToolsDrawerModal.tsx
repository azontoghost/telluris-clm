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
  Droplets,
  Eye,
  FileCheck2,
  FileCode2,
  FileSpreadsheet,
  Focus,
  FlaskConical,
  GitCompare,
  Globe2,
  HeartPulse,
  History,
  Keyboard,
  Layers,
  Link2,
  Package,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  TrendingDown,
  Upload,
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
  whatIfDockOpen?: boolean;
  focusedMode?: boolean;
  onToggleWhatIfDock?: () => void;
  onToggleFocusedMode?: () => void;
  onOpenRemediationDesign?: (
    tab?: 'pt' | 'napl' | 'pfas' | 'sve' | 'vi' | 'isco' | 'aquifer' | 'cap_prb'
  ) => void;
  onOpenPractitionerStudio?: (tab?: 'edd' | 'lithology' | 'screening' | 'boq') => void;
  onOpenRegulatoryQaStudio?: (tab?: 'proucl' | 'parcc' | 'waste' | 'rap') => void;
  onOpenVisualDesk?: (tab?: 'csm' | 'portfolio' | 'chem_desk' | 'snapshots') => void;
  onOpenGeochemGsr?: (
    tab?: 'domenico' | 'piper' | 'ssl_daf' | 'thermal_as' | 'gsr' | 'ltmo' | 'gradient' | 'era'
  ) => void;
  onOpenFieldDeliverables?: (tab?: 'borehole_log' | 'hydrograph' | 'calc_brief' | 'batch_drop') => void;
  onOpenSubsurface3d?: (
    tab?: 'flow_2d' | 'block_3d' | 'voronoi_transect' | 'dewatering' | 'landfill_gas' | 'mass_flux_saff'
  ) => void;
  onOpenExecutiveClosure?: (
    tab?: 'liability' | 'gantt' | 'visl' | 'audit_tracker' | 'tradeoff' | 'plate_composer'
  ) => void;
  onOpenPrivacyCenter?: (tab?: 'overview' | 'controls' | 'quantum_shield') => void;
  onOpenDataManagement?: (tab?: 'inventory' | 'vault' | 'backup' | 'erasure') => void;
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
  whatIfDockOpen = false,
  focusedMode = false,
  onToggleWhatIfDock,
  onToggleFocusedMode,
  onOpenRemediationDesign,
  onOpenPractitionerStudio,
  onOpenRegulatoryQaStudio,
  onOpenVisualDesk,
  onOpenGeochemGsr,
  onOpenFieldDeliverables,
  onOpenSubsurface3d,
  onOpenExecutiveClosure,
  onOpenPrivacyCenter,
  onOpenDataManagement,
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
      ...(onOpenSubsurface3d
        ? [
            {
              id: 'subsurface-flow-2d',
              label: '2D Finite-Difference Flow & Plume Sandbox',
              description:
                'Interactive MODFLOW/MT3DMS-style steady head + upwind plume capture with placeable wells & slurry wall.',
              category: 'Analysis & Stress-Tests' as const,
              keywords: '2d flow modflow mt3dms finite difference sandbox slurry wall capture wells',
              badge: 'NEW',
              icon: <Droplets className="w-4 h-4 text-[#1d4e89] dark:text-[#60a5fa]" />,
              onTrigger: () => onOpenSubsurface3d('flow_2d'),
            },
            {
              id: 'subsurface-block-3d',
              label: 'Interactive 3D Subsurface Block & Plume Explorer',
              description:
                'Drag-to-orbit 3D stratigraphy, water table mesh, well screens, X/Y cutaway slices & SVG/300-DPI PNG.',
              category: 'Analysis & Stress-Tests' as const,
              keywords: '3d block stratigraphy plume isosurface orbit cutaway leapfrog svg png',
              badge: 'NEW',
              icon: <Layers className="w-4 h-4 text-[#9f1d35] dark:text-[#f87171]" />,
              onTrigger: () => onOpenSubsurface3d('block_3d'),
            },
            {
              id: 'subsurface-voronoi-transect',
              label: 'Voronoi Thiessen Mass Map & A–A′ Transect Digitizer',
              description:
                'Click-to-slice well map extracting concentration profile, Thiessen mass kg & kriging LOO residuals.',
              category: 'Analysis & Stress-Tests' as const,
              keywords: 'voronoi thiessen mass transect profile digitizer kriging residual well map',
              badge: 'NEW',
              icon: <Compass className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
              onTrigger: () => onOpenSubsurface3d('voronoi_transect'),
            },
            {
              id: 'subsurface-dewatering',
              label: 'Excavation Dewatering & Geotechnical Settlement Solver',
              description:
                'Dupuit-Thiem inflow, wellpoints, Terzaghi 1D clay settlement, batter cut-fill haulage & BoQ push.',
              category: 'Risk & Field Ops' as const,
              keywords: 'dewatering dupuit thiem settlement terzaghi excavation earthworks haulage geotech',
              badge: 'NEW',
              icon: <Calculator className="w-4 h-4 text-[#9a7332]" />,
              onTrigger: () => onOpenSubsurface3d('dewatering'),
            },
            {
              id: 'subsurface-landgem-ssd',
              label: 'Landfill Gas (LandGEM), Barometric Pumping & SSD Suite',
              description:
                '40-yr LandGEM methane curve, barometric LEL trigger & sub-slab depressurization blower sizing.',
              category: 'Risk & Field Ops' as const,
              keywords: 'landfill gas landgem methane lel barometric sub-slab depressurization ssd blower',
              badge: 'NEW',
              icon: <Activity className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />,
              onTrigger: () => onOpenSubsurface3d('landfill_gas'),
            },
            {
              id: 'subsurface-mass-flux-saff',
              label: 'Transect Mass Flux & PFAS SAFF / SCWO Destruction',
              description:
                'High-res transect mass discharge (g/d), 80/20 high-K flux share, multi-stage SAFF & SCWO caustic balance.',
              category: 'Analysis & Stress-Tests' as const,
              keywords: 'mass flux transect discharge pfas saff foam fractionation scwo destruction',
              badge: 'NEW',
              icon: <FlaskConical className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
              onTrigger: () => onOpenSubsurface3d('mass_flux_saff'),
            },
          ]
        : []),
      ...(onOpenExecutiveClosure
        ? [
            {
              id: 'exec-liability-e2137',
              label: 'ASTM E2137 Monte Carlo Environmental Liability Reserve',
              description:
                '2,000-iteration P10/P50/P80/P90 cost-to-closure, ARO NPV discounting & ASC 410-30 adequacy ledger.',
              category: 'Governance & Exports' as const,
              keywords: 'astm e2137 liability reserve monte carlo p80 aro npv asc 410 closure cost',
              badge: 'NEW',
              icon: <TrendingDown className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
              onTrigger: () => onOpenExecutiveClosure('liability'),
            },
            {
              id: 'exec-gantt-bids',
              label: 'Remediation Critical Path Gantt & 3-Bid Leveling',
              description:
                'Phased CPM schedule with permit-delay stress carrying cost & 3-contractor exclusion-plugged bid leveling.',
              category: 'Governance & Exports' as const,
              keywords: 'gantt critical path cpm schedule permit delay contractor bid leveling tender',
              badge: 'NEW',
              icon: <Clock className="w-4 h-4 text-[#1d4e89] dark:text-[#60a5fa]" />,
              onTrigger: () => onOpenExecutiveClosure('gantt'),
            },
            {
              id: 'exec-visl-osha',
              label: 'US EPA VISL Vapor Screening & OSHA Trench Safety',
              description:
                'Indoor air, sub-slab & GW VISL screening table plus trench worker PEL/STEL/LEL & PPE blower sizing.',
              category: 'Risk & Field Ops' as const,
              keywords: 'visl epa vapor intrusion screening osha trench worker pel stel ppe blower',
              badge: 'NEW',
              icon: <ShieldCheck className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />,
              onTrigger: () => onOpenExecutiveClosure('visl'),
            },
            {
              id: 'exec-audit-tracker',
              label: 'Agency Comment-Response & Closure Audit Matrix',
              description:
                'Editable regulator comment log, technical response drafting, closure readiness % & CSV export.',
              category: 'Governance & Exports' as const,
              keywords: 'agency comment response auditor tracker closure matrix statutory compliance csv',
              badge: 'NEW',
              icon: <CheckSquare className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
              onTrigger: () => onOpenExecutiveClosure('audit_tracker'),
            },
            {
              id: 'exec-tradeoff-tornado',
              label: 'Multi-Remedy Radar Trade-Off & NPV Tornado Studio',
              description:
                '5-remedy spider radar across Cost, Speed, Carbon, Eco & Audit plus ±25% sensitivity tornado chart.',
              category: 'Analysis & Stress-Tests' as const,
              keywords: 'radar spider remedy trade off tornado sensitivity npv mcda',
              badge: 'NEW',
              icon: <GitCompare className="w-4 h-4 text-[#6b21a8] dark:text-[#c084fc]" />,
              onTrigger: () => onOpenExecutiveClosure('tradeoff'),
            },
            {
              id: 'exec-plate-composer',
              label: 'Multi-Panel 300-DPI Publication Figure Composer',
              description:
                'Compose 1×2 or 2×2 journal plates with panel labels (a)–(d), scale bar, north arrow & SVG/300-DPI PNG.',
              category: 'Governance & Exports' as const,
              keywords: 'publication figure composer plate 300 dpi png svg journal multi panel',
              badge: 'NEW',
              icon: <Download className="w-4 h-4 text-[#9f1d35] dark:text-[#f87171]" />,
              onTrigger: () => onOpenExecutiveClosure('plate_composer'),
            },
          ]
        : []),
      ...(onOpenRemediationDesign
        ? [
            {
              id: 'remediation-design',
              label: 'Subsurface & Remediation Suite (P&T, NAPL, PFAS, SVE, VI, ISCO)',
              description:
                '8 deterministic solvers: P&T capture, NAPL, PFAS train, SVE ROI, Vapor Intrusion (J&E), ISCO/ISCR, Aquifer K/T/S & Cap/PRB.',
              category: 'Risk & Field Ops' as const,
              keywords:
                'pump treat capture theis lnapl dnapl pfas gac sve vapor intrusion johnson ettinger isco iscr persulfate aquifer slug cooper jacob cap prb',
              badge: '8 SOLVERS',
              icon: <Droplets className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />,
              onTrigger: () => onOpenRemediationDesign('pt'),
            },
            {
              id: 'vapor-intrusion-je',
              label: 'Vapor Intrusion (Johnson–Ettinger) & SSD Designer',
              description:
                'Multi-layer vadose diffusion, crack advection, US EPA VISL cancer/HQ & Sub-Slab Depressurization sizing.',
              category: 'Risk & Field Ops' as const,
              keywords: 'vapor intrusion johnson ettinger visl ssd sub slab depressurization indoor air henry',
              badge: 'NEW',
              icon: <FlaskConical className="w-4 h-4 text-[#9f1d35]" />,
              onTrigger: () => onOpenRemediationDesign('vi'),
            },
            {
              id: 'aquifer-test-kts',
              label: 'Aquifer Slug & Pumping Test (K / T / S) Analyzer',
              description:
                'Fit Cooper–Jacob pumping drawdown or Bouwer–Rice slug recovery curves & push solved K/T live to P&T.',
              category: 'Analysis & Stress-Tests' as const,
              keywords: 'aquifer test slug pumping cooper jacob bouwer rice hydraulic conductivity transmissivity storativity',
              badge: 'NEW',
              icon: <Activity className="w-4 h-4 text-[#1d4e89]" />,
              onTrigger: () => onOpenRemediationDesign('aquifer'),
            },
          ]
        : []),
      ...(onOpenGeochemGsr
        ? [
            {
              id: 'geochem-domenico',
              label: 'Domenico 3D Plume & Chlorinated Decay Chain Solver',
              description:
                '2D horizontal plume contours & sequential PCE → TCE → cis-DCE → Vinyl Chloride Bateman decay.',
              category: 'Analysis & Stress-Tests' as const,
              keywords: 'domenico 3d plume transport chlorinated decay pce tce dce vc bateman dispersion',
              badge: 'NEW',
              icon: <Activity className="w-4 h-4 text-[#1d4e89]" />,
              onTrigger: () => onOpenGeochemGsr('domenico'),
            },
            {
              id: 'geochem-piper',
              label: 'Piper Trilinear, Stiff Polygons & Redox Facies Lab',
              description:
                'Major ion charge-balance error (CBE%), Piper & Stiff diagrams, LSI scaling & TEAP redox zones.',
              category: 'Analysis & Stress-Tests' as const,
              keywords: 'piper trilinear stiff polygon redox cbe charge balance lsi hydrochemistry facies',
              icon: <FlaskConical className="w-4 h-4 text-[#0f766e]" />,
              onTrigger: () => onOpenGeochemGsr('piper'),
            },
            {
              id: 'geochem-ssl-thermal',
              label: 'EPA SSL Soil-to-GW Leaching & Thermal / Air Sparging Designer',
              description:
                '3-phase partitioning SSL & Summers DAF plus ERH/TCH boiling energy balance & air sparging ROI.',
              category: 'Risk & Field Ops' as const,
              keywords: 'ssl soil screening level daf leaching thermal erh tch air sparging biosparging',
              icon: <Droplets className="w-4 h-4 text-[#9f1d35]" />,
              onTrigger: () => onOpenGeochemGsr('ssl_daf'),
            },
            {
              id: 'gsr-ltmo-gradient',
              label: 'GSR Carbon Footprint, LTMO Network & Potentiometric Gradient',
              description:
                'ASTM E2893 Scope 1-2-3 carbon, MAROS well redundancy/frequency & multi-well OLS gradient contours.',
              category: 'Governance & Exports' as const,
              keywords: 'gsr green sustainable carbon footprint co2 ltmo monitoring optimization potentiometric gradient contour era ssd hc5',
              badge: '4 TOOLS',
              icon: <Compass className="w-4 h-4 text-[#0f766e]" />,
              onTrigger: () => onOpenGeochemGsr('gsr'),
            },
          ]
        : []),
      ...(onOpenFieldDeliverables
        ? [
            {
              id: 'deliverables-well-log',
              label: 'USCS Borehole & Monitoring Well Construction Log Generator',
              description:
                'Graphic USCS lithology, PID curve, SPT blow counts & annular completion SVG/PNG/PDF export.',
              category: 'Risk & Field Ops' as const,
              keywords: 'borehole log monitoring well construction uscs lithology pid spt screen bentonite pdf',
              badge: 'PDF/SVG',
              icon: <Layers className="w-4 h-4 text-[#8a5a00]" />,
              onTrigger: () => onOpenFieldDeliverables('borehole_log'),
            },
            {
              id: 'deliverables-hydrograph',
              label: 'Multi-Well Hydrograph & Plume Trend Overlay Studio',
              description:
                'Overlay up to 6 wells concentration, GW elevation & rainfall with Sen slope & half-life table.',
              category: 'Analysis & Stress-Tests' as const,
              keywords: 'hydrograph time series multi well overlay sen slope half life rainfall trend',
              icon: <TrendingDown className="w-4 h-4 text-[#1d4e89]" />,
              onTrigger: () => onOpenFieldDeliverables('hydrograph'),
            },
            {
              id: 'deliverables-calc-brief',
              label: 'Formal PE/CPSS Engineering Calculation Package PDF Builder',
              description:
                'Compile governing equations, live coupled parameters, assumptions & reviewer sign-off PDF.',
              category: 'Governance & Exports' as const,
              keywords: 'engineering calculation package brief pdf pe cpss sign off equations audit',
              icon: <FileCheck2 className="w-4 h-4 text-[#9f1d35]" />,
              onTrigger: () => onOpenFieldDeliverables('calc_brief'),
            },
            {
              id: 'deliverables-batch-csv',
              label: 'Batch Drag-and-Drop Multi-File CSV Auto-Router',
              description:
                'Drop multiple gauging, ion & monitoring CSVs simultaneously to auto-route with KPI diffing.',
              category: 'Intake & QA/QC' as const,
              keywords: 'batch drag drop csv auto router import well gauging ions hydrograph',
              icon: <Upload className="w-4 h-4 text-[#0f766e]" />,
              onTrigger: () => onOpenFieldDeliverables('batch_drop'),
            },
          ]
        : []),
      ...(onOpenRegulatoryQaStudio
        ? [
            {
              id: 'proucl-ucl-utl',
              label: 'EPA ProUCL Censored 95% UCL & Background UTL Studio',
              description:
                'Kaplan–Meier, Log-Normal ROS, Gamma/Chebyshev 95% UCLs, 95/95 UTL & Mann–Whitney background test.',
              category: 'Intake & QA/QC' as const,
              keywords: 'proucl ucl 95 utl background kaplan meier ros gamma chebyshev censored mann whitney',
              badge: 'NEW',
              icon: <Calculator className="w-4 h-4 text-[#0f766e]" />,
              onTrigger: () => onOpenRegulatoryQaStudio('proucl'),
            },
            {
              id: 'parcc-qa-validator',
              label: 'Lab QA/QC PARCC Validator (Duplicates, Spikes & Blanks)',
              description:
                'Field duplicate RPD, MS/MSD recovery, 5× blank rule & holding-time checks with automated EPA qualifiers.',
              category: 'Intake & QA/QC' as const,
              keywords: 'parcc qaqc duplicate rpd matrix spike msd trip blank holding time qualifier epa',
              badge: 'NEW',
              icon: <CheckSquare className="w-4 h-4 text-[#1d4e89]" />,
              onTrigger: () => onOpenRegulatoryQaStudio('parcc'),
            },
            {
              id: 'waste-tclp-classifier',
              label: 'TCLP / ASLP Waste Classification & Disposal Coster',
              description:
                'Classify General, Restricted & Hazardous/Immobilized waste across SCC total and TCLP leachate limits.',
              category: 'Governance & Exports' as const,
              keywords: 'waste classification tclp aslp scc hazardous restricted solid rcra disposal',
              badge: 'NEW',
              icon: <ShieldCheck className="w-4 h-4 text-[#9f1d35]" />,
              onTrigger: () => onOpenRegulatoryQaStudio('waste'),
            },
            {
              id: 'rap-pdf-builder',
              label: 'Phase II ESA & Remediation Action Plan (RAP) PDF Builder',
              description:
                'Assemble multi-page statutory Phase II ESA & RAP report with live ProUCL, PARCC & waste KPIs.',
              category: 'Governance & Exports' as const,
              keywords: 'phase ii esa rap remediation action plan pdf report statutory deliverable',
              badge: 'NEW',
              icon: <FileCheck2 className="w-4 h-4 text-[#b91c1c]" />,
              onTrigger: () => onOpenRegulatoryQaStudio('rap'),
            },
          ]
        : []),
      ...(onOpenVisualDesk
        ? [
            {
              id: 'csm-2d-builder',
              label: 'Editable 2D Conceptual Site Model (CSM) Diagram Builder',
              description:
                'Interactive hydrostratigraphic cross-section canvas with draggable sources, buildings, wells & SVG/PNG export.',
              category: 'Risk & Field Ops' as const,
              keywords: 'csm conceptual site model 2d diagram cross section plume source receptor svg png',
              badge: 'NEW',
              icon: <Layers className="w-4 h-4 text-[#1d4e89]" />,
              onTrigger: () => onOpenVisualDesk('csm'),
            },
            {
              id: 'portfolio-capital-matrix',
              label: 'Multi-Site Portfolio Risk Matrix & Capital Allocator',
              description:
                'Rank all sites by risk reduction per 100k under a capital cap with multi-site Board Pack PDF export.',
              category: 'Analysis & Stress-Tests' as const,
              keywords: 'portfolio risk matrix capital allocator budget multi site board pack pdf',
              badge: 'NEW',
              icon: <Globe2 className="w-4 h-4 text-[#0f766e]" />,
              onTrigger: () => onOpenVisualDesk('portfolio'),
            },
            {
              id: 'chem-unit-desk',
              label: 'Chemical Properties & Hydrogeologic Unit Converter Desk',
              description:
                '14-analyte Koc/Henry/solubility database, live Retardation R solver & bidirectional K/conc/flow converters.',
              category: 'Workspace & Tours' as const,
              keywords: 'chemical properties koc henry retardation unit converter m/d cm/s ug/l ng/l gpm',
              badge: 'NEW',
              icon: <FlaskConical className="w-4 h-4 text-[#8a5a00]" />,
              onTrigger: () => onOpenVisualDesk('chem_desk'),
            },
            {
              id: 'offline-snapshots-diff',
              label: 'Offline Versioned Project Snapshots & Diff Archive (.zip)',
              description:
                'Save immutable offline workspace versions, inspect side-by-side numeric diffs & download .zip archives.',
              category: 'Workspace & Tours' as const,
              keywords: 'snapshots offline version diff archive zip backup history restore',
              badge: 'NEW',
              icon: <Archive className="w-4 h-4 text-[#1d4e89]" />,
              onTrigger: () => onOpenVisualDesk('snapshots'),
            },
          ]
        : []),
      ...(onOpenPractitionerStudio
        ? [
            {
              id: 'universal-edd',
              label: 'Universal Lab EDD Importer (AGS / ESdat / EQuIS)',
              description:
                'Auto-map lab CSV columns, parse </U/J flags, normalize ng/L–mg/L units, compute 95% UCL & push to wells.',
              category: 'Intake & QA/QC' as const,
              keywords: 'edd ags esdat equis csv import lab unit normalize ucl95 qualifier',
              badge: 'NEW',
              icon: <Upload className="w-4 h-4 text-[#1d4e89] dark:text-[#60a5fa]" />,
              onTrigger: () => onOpenPractitionerStudio('edd'),
            },
            {
              id: 'lithology-fence',
              label: 'Lithology Log & Stratigraphic Fence Builder',
              description:
                'Edit USCS soil/rock boring horizons, water table & well screens with exportable SVG/PNG fence diagram.',
              category: 'Risk & Field Ops' as const,
              keywords: 'lithology borehole log uscs fence diagram stratigraphy cross section screen pid',
              badge: 'NEW',
              icon: <Layers className="w-4 h-4 text-[#9a7332]" />,
              onTrigger: () => onOpenPractitionerStudio('lithology'),
            },
            {
              id: 'screening-matrix',
              label: 'Multi-Pathway Regulatory Screening Matrix',
              description:
                'Compare mean, 95% UCL & max against potable, eco, recreational, soil & vapor limits with CSV export.',
              category: 'Governance & Exports' as const,
              keywords: 'screening matrix compliance limit ucl95 exceedance potable ecological soil vapor',
              badge: 'NEW',
              icon: <ShieldCheck className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
              onTrigger: () => onOpenPractitionerStudio('screening'),
            },
            {
              id: 'boq-estimator',
              label: 'Remediation Bill of Quantities (BoQ) Estimator',
              description:
                'Itemized drilling, lab, earthworks, treatment & audit schedule with contingency & direct PDF/CSV export.',
              category: 'Governance & Exports' as const,
              keywords: 'boq bill of quantities cost estimate drilling earthworks tender schedule pdf csv',
              badge: 'NEW',
              icon: <FileSpreadsheet className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />,
              onTrigger: () => onOpenPractitionerStudio('boq'),
            },
          ]
        : []),
      ...(onToggleWhatIfDock
        ? [
            {
              id: 'live-what-if-dock',
              label: 'Live Global What-If Sensitivity Dock',
              description:
                'Drag 4 master levers (LOR, γ, rainfall, cutoff) from any module with real-time Cost, CVaR & Arrival deltas.',
              category: 'Workspace & Tours' as const,
              keywords: 'what if sensitivity dock live sliders lever cost cvar arrival delta',
              statusTag: whatIfDockOpen ? 'ON' : 'OFF',
              icon: <SlidersHorizontal className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />,
              onTrigger: onToggleWhatIfDock,
            },
          ]
        : []),
      ...(onToggleFocusedMode
        ? [
            {
              id: 'focused-consulting-mode',
              label: 'Focused Consulting Mode',
              description:
                'Hide dense academic research chrome for calm day-to-day consulting workflows with 1-click full restore.',
              category: 'Workspace & Tours' as const,
              keywords: 'focused calm consulting mode simplify hide academic chrome executive',
              statusTag: focusedMode ? 'ON' : 'OFF',
              icon: <Focus className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
              onTrigger: onToggleFocusedMode,
            },
          ]
        : []),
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
      ...(onOpenPrivacyCenter
        ? [
            {
              id: 'privacy-quantum-shield',
              label: 'Privacy & Quantum Security Center',
              description:
                'Configure local-only mode, PII redaction, retention policy & run live ML-KEM-1024 / ML-DSA-87 self-tests.',
              category: 'Governance & Exports' as const,
              keywords: 'privacy security quantum ml-kem ml-dsa aes encryption shield hacking gdpr',
              badge: 'PQ-256',
              icon: <ShieldCheck className="w-4 h-4 text-[#0f766e] dark:text-[#34d399]" />,
              onTrigger: () => onOpenPrivacyCenter('overview'),
            },
          ]
        : []),
      ...(onOpenDataManagement
        ? [
            {
              id: 'data-management-vault',
              label: 'Data Management & Quantum Vault',
              description:
                'Inspect storage bytes, lock sensitive records with AES-256-GCM, export ML-DSA-87 backups, or erase cloud/local data.',
              category: 'Governance & Exports' as const,
              keywords: 'data management storage vault encrypt backup restore erase delete gdpr cloud',
              badge: 'VAULT',
              icon: <Database className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />,
              onTrigger: () => onOpenDataManagement('inventory'),
            },
          ]
        : []),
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
      whatIfDockOpen,
      focusedMode,
      onToggleWhatIfDock,
      onToggleFocusedMode,
      onOpenRemediationDesign,
      onOpenPractitionerStudio,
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
      onOpenPrivacyCenter,
      onOpenDataManagement,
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

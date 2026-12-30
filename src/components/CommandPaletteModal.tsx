import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActiveModuleId, NARRATIVE_PRESETS, NarrativePresetId } from '../utils/reproducibility';
import type { BenchmarkSite, JurisdictionId, RegulatoryRuleGraph } from '../data/benchmarks';
import { loadScenarioBookmarks, type ScenarioBookmark } from '../utils/workspaceWorkflowStore';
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
  Droplets,
  Eye,
  FileCheck2,
  FileCode2,
  FileSpreadsheet,
  FlaskConical,
  Focus,
  GitBranch,
  GitCompare,
  Globe2,
  GraduationCap,
  HeartPulse,
  History,
  Keyboard,
  LayoutDashboard,
  Layers,
  MapPin,
  Moon,
  Scale,
  Search,
  ShieldCheck,
  Sigma,
  SlidersHorizontal,
  Sun,
  Tablet,
  TrendingDown,
  Upload,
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
  whatIfDockOpen?: boolean;
  onToggleWhatIfDock?: () => void;
  focusedMode?: boolean;
  onToggleFocusedMode?: () => void;
  site?: BenchmarkSite;
  allJurisdictions?: RegulatoryRuleGraph[];
  onSelectJurisdiction?: (jId: JurisdictionId) => void;
  onRestoreBookmark?: (bm: ScenarioBookmark) => void;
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
  whatIfDockOpen = false,
  onToggleWhatIfDock,
  focusedMode = false,
  onToggleFocusedMode,
  site,
  allJurisdictions = [],
  onSelectJurisdiction,
  onRestoreBookmark,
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
        id: 'mod-remediation',
        category: 'Models',
        label: 'Subsurface & Remediation Engineering Suite (8 Solvers)',
        detail: 'P&T Capture, NAPL, PFAS Train, SVE, Vapor Intrusion (J&E), ISCO/ISCR, Aquifer K/T/S & Cap/PRB',
        icon: <Droplets className="w-3.5 h-3.5 text-[#b91c1c]" />,
        run: () =>
          onOpenRemediationDesign ? onOpenRemediationDesign('pt') : onSelectModule('remediation'),
      },
      ...(onOpenRemediationDesign
        ? [
            {
              id: 'rem-vi',
              category: 'Subsurface Engineering',
              label: 'Vapor Intrusion (Johnson–Ettinger) & SSD Mitigation Solver',
              detail: 'Eq. R.5 · Vadose diffusion, crack advection Pe, VISL cancer/HQ & SSD fan sizing',
              icon: <Sigma className="w-3.5 h-3.5 text-[#9f1d35]" />,
              run: () => onOpenRemediationDesign('vi'),
            },
            {
              id: 'rem-isco',
              category: 'Subsurface Engineering',
              label: 'ISCO / ISCR Chemical Amendment & NOD Dosing Calculator',
              detail: 'Eq. R.6 · Persulfate, permanganate, Fenton, mZVI & EVO stoichiometry + DPT grid',
              icon: <FlaskConical className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenRemediationDesign('isco'),
            },
            {
              id: 'rem-aquifer',
              category: 'Subsurface Engineering',
              label: 'Aquifer Slug (Bouwer–Rice) & Pumping Test (Cooper–Jacob) Analyzer',
              detail: 'Eq. R.7 · Solve K, T, S from time-drawdown pairs & push live to P&T Studio',
              icon: <Activity className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: () => onOpenRemediationDesign('aquifer'),
            },
            {
              id: 'rem-cap-prb',
              category: 'Subsurface Engineering',
              label: 'Multi-Layer Landfill Cap & ZVI PRB Passivation Longevity',
              detail: 'Eq. R.8 · Giroud–Bonaparte defect percolation & 30-yr Kozeny–Carman iron fouling',
              icon: <Layers className="w-3.5 h-3.5 text-[#8a5a00]" />,
              run: () => onOpenRemediationDesign('cap_prb'),
            },
          ]
        : []),
      ...(onOpenGeochemGsr
        ? [
            {
              id: 'geo-domenico',
              category: 'Geochemistry & Sustainability',
              label: 'Domenico 3D Analytical Plume & Chlorinated Decay Chain',
              detail: 'Eq. G.1 · 2D horizontal plume contours & PCE → TCE → cis-DCE → VC Bateman chain',
              icon: <Activity className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: () => onOpenGeochemGsr('domenico'),
            },
            {
              id: 'geo-piper',
              category: 'Geochemistry & Sustainability',
              label: 'Piper Trilinear, Stiff Polygons & TEAP Redox Facies Lab',
              detail: 'Eq. G.2 · Ionic CBE%, Piper diamond, Stiff polygons, LSI & reductive dechlorination score',
              icon: <FlaskConical className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenGeochemGsr('piper'),
            },
            {
              id: 'geo-ssl',
              category: 'Geochemistry & Sustainability',
              label: 'US EPA SSL Soil-to-Groundwater Leaching & DAF Calculator',
              detail: 'Eq. G.3 · 3-phase equilibrium partitioning & site-specific mixing-zone DAF',
              icon: <Droplets className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenGeochemGsr('ssl_daf'),
            },
            {
              id: 'geo-thermal',
              category: 'Geochemistry & Sustainability',
              label: 'Thermal Remediation (ERH/TCH) & Air Sparging Designer',
              detail: 'Eq. G.4 · Sensible + steam boiling energy (kWh/m³), heater spacing & sparge O₂ transfer',
              icon: <Sigma className="w-3.5 h-3.5 text-[#9f1d35]" />,
              run: () => onOpenGeochemGsr('thermal_as'),
            },
            {
              id: 'geo-gsr',
              category: 'Geochemistry & Sustainability',
              label: 'Green & Sustainable Remediation (GSR) Carbon Footprint Engine',
              detail: 'Eq. G.5 · ASTM E2893 Scope 1/2/3 tCO₂e, energy GJ & social cost of carbon across 5 remedies',
              icon: <Globe2 className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenGeochemGsr('gsr'),
            },
            {
              id: 'geo-ltmo',
              category: 'Geochemistry & Sustainability',
              label: 'Long-Term Monitoring Optimization (LTMO) Well & Frequency Engine',
              detail: 'Eq. G.6 · Spatial kriging redundancy index, frequency stepping & 10-yr O&M savings',
              icon: <GitBranch className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: () => onOpenGeochemGsr('ltmo'),
            },
            {
              id: 'geo-gradient',
              category: 'Geochemistry & Sustainability',
              label: 'Potentiometric Contour & Multi-Well Hydraulic Gradient Triangulator',
              detail: 'Eq. G.7 · Exact planar OLS gradient i, flow azimuth bearing & equipotential contours',
              icon: <Compass className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenGeochemGsr('gradient'),
            },
            {
              id: 'geo-era',
              category: 'Geochemistry & Sustainability',
              label: 'Ecological Risk Assessment (ERA) SSD HC5 & Sediment EqP Studio',
              detail: 'Eq. G.8 · Log-normal Species Sensitivity Distribution HC5, EqP porewater & avian HQ',
              icon: <ShieldCheck className="w-3.5 h-3.5 text-[#8a5a00]" />,
              run: () => onOpenGeochemGsr('era'),
            },
          ]
        : []),
      ...(onOpenFieldDeliverables
        ? [
            {
              id: 'deliv-well-log',
              category: 'Field Deliverables',
              label: 'USCS Borehole & Monitoring Well Construction Log Generator',
              detail: 'Editable lithology, PID curve, SPT N & annular seal diagram with SVG/PNG/PDF export',
              icon: <Layers className="w-3.5 h-3.5 text-[#8a5a00]" />,
              run: () => onOpenFieldDeliverables('borehole_log'),
            },
            {
              id: 'deliv-hydrograph',
              category: 'Field Deliverables',
              label: 'Multi-Well Concentration & Hydrograph Time-Series Overlay',
              detail: '6-well dual-axis overlay with rainfall correlation, Sen slope & first-order half-life',
              icon: <TrendingDown className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: () => onOpenFieldDeliverables('hydrograph'),
            },
            {
              id: 'deliv-calc-brief',
              category: 'Field Deliverables',
              label: 'Formal PE/CPSS Engineering Calculation Package PDF Builder',
              detail: 'Multi-page Calculation Brief PDF bundling equations, live coupled metrics & sign-off block',
              icon: <FileCheck2 className="w-3.5 h-3.5 text-[#9f1d35]" />,
              run: () => onOpenFieldDeliverables('calc_brief'),
            },
            {
              id: 'deliv-batch-csv',
              category: 'Field Deliverables',
              label: 'Batch Drag-and-Drop Multi-File CSV Auto-Router',
              detail: 'Drop multiple well-gauging, ion & time-series CSVs to auto-route with KPI diffing',
              icon: <Upload className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenFieldDeliverables('batch_drop'),
            },
          ]
        : []),
      ...(onOpenRegulatoryQaStudio
        ? [
            {
              id: 'qa-proucl',
              category: 'Regulatory & QA/QC',
              label: 'EPA ProUCL Censored 95% UCL & Background 95/95 UTL Studio',
              detail: 'Eq. Q.1 · Kaplan–Meier, ROS Q-Q, Gamma/Chebyshev UCL & Mann–Whitney test',
              icon: <Calculator className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenRegulatoryQaStudio('proucl'),
            },
            {
              id: 'qa-parcc',
              category: 'Regulatory & QA/QC',
              label: 'Lab QA/QC PARCC Validator (Duplicates, Spikes, Blanks, Hold Times)',
              detail: 'Eq. Q.2 · Automated EPA J/UJ/U/R flags, completeness % & CSV audit export',
              icon: <CheckSquare className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: () => onOpenRegulatoryQaStudio('parcc'),
            },
            {
              id: 'qa-waste',
              category: 'Regulatory & QA/QC',
              label: 'Waste Classification & TCLP / ASLP Leachability Engine',
              detail: 'Eq. Q.3 · General vs Restricted vs Hazardous SCC/TCLP rules & disposal costing',
              icon: <Scale className="w-3.5 h-3.5 text-[#9f1d35]" />,
              run: () => onOpenRegulatoryQaStudio('waste'),
            },
            {
              id: 'qa-rap',
              category: 'Regulatory & QA/QC',
              label: 'Phase II ESA & Remediation Action Plan (RAP) Multi-Page PDF Builder',
              detail: 'Deterministic statutory report assembler with live ProUCL, PARCC & BoQ KPIs',
              icon: <FileCheck2 className="w-3.5 h-3.5 text-[#b91c1c]" />,
              run: () => onOpenRegulatoryQaStudio('rap'),
            },
          ]
        : []),
      ...(onOpenVisualDesk
        ? [
            {
              id: 'vis-csm',
              category: 'Visual & Portfolio',
              label: 'Interactive 2D Conceptual Site Model (CSM) Diagram Builder',
              detail: 'Editable cross-section sources, buildings, wells, barriers & SVG/PNG export',
              icon: <Layers className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: () => onOpenVisualDesk('csm'),
            },
            {
              id: 'vis-portfolio',
              category: 'Visual & Portfolio',
              label: 'Multi-Site Portfolio Risk Matrix & Capital Budget Allocator',
              detail: 'Optimize funding across all sites under capital cap + Board Pack PDF export',
              icon: <Globe2 className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenVisualDesk('portfolio'),
            },
            {
              id: 'vis-chem',
              category: 'Visual & Portfolio',
              label: 'Chemical Properties Database & Hydrogeologic Unit Converter Desk',
              detail: 'Eq. H.1 · 14-analyte Koc/Henry/Retardation R & bidirectional K/conc/flow units',
              icon: <FlaskConical className="w-3.5 h-3.5 text-[#8a5a00]" />,
              run: () => onOpenVisualDesk('chem_desk'),
            },
            {
              id: 'vis-snapshots',
              category: 'Visual & Portfolio',
              label: 'Offline Versioned Project Snapshots & Side-by-Side Diff Archive',
              detail: 'Save named workspace snapshots, diff metrics & export offline .zip archive',
              icon: <Archive className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: () => onOpenVisualDesk('snapshots'),
            },
          ]
        : []),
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
      ...(onOpenPractitionerStudio
        ? [
            {
              id: 'tool-edd-importer',
              category: 'Practitioner Data & BoQ',
              label: 'Open Universal Lab EDD Importer (AGS 4.0 / ESdat / EQuIS)',
              detail: 'Auto-map lab CSV columns, parse </U/J flags, normalize units & push 95% UCLs to wells',
              icon: <Upload className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: () => onOpenPractitionerStudio('edd'),
            },
            {
              id: 'tool-lithology-fence',
              category: 'Practitioner Data & BoQ',
              label: 'Open Multi-Well Lithology Log & Stratigraphic Fence Diagram',
              detail: 'Edit USCS soil horizons, K values, PID & screens with exportable vector SVG/PNG fence',
              icon: <Layers className="w-3.5 h-3.5 text-[#9a7332]" />,
              run: () => onOpenPractitionerStudio('lithology'),
            },
            {
              id: 'tool-screening-matrix',
              category: 'Practitioner Data & BoQ',
              label: 'Open Multi-Pathway Regulatory Screening Matrix (95% UCL)',
              detail: 'Compare site mean/UCL/max against potable, eco, soil & vapor limits with CSV export',
              icon: <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenPractitionerStudio('screening'),
            },
            {
              id: 'tool-boq-estimator',
              category: 'Practitioner Data & BoQ',
              label: 'Open Remediation Bill of Quantities (BoQ) Cost Estimator',
              detail: 'Itemized drilling, lab, earthworks, plant & audit costs with contingency & PDF/CSV export',
              icon: <FileSpreadsheet className="w-3.5 h-3.5 text-[#b91c1c]" />,
              run: () => onOpenPractitionerStudio('boq'),
            },
          ]
        : []),
      ...(onOpenSubsurface3d
        ? [
            {
              id: 'cmd-flow-2d',
              category: 'Subsurface 3D & Flow',
              label: '2D Finite-Difference Groundwater Flow & Plume Sandbox',
              detail: 'Steady SOR head contours, placeable wells, low-K slurry wall & capture efficiency',
              icon: <Layers className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: () => onOpenSubsurface3d('flow_2d'),
            },
            {
              id: 'cmd-block-3d',
              category: 'Subsurface 3D & Flow',
              label: 'Interactive 3D Subsurface Stratigraphy & Plume Block Explorer',
              detail: 'Drag-to-orbit 3D USCS block, water table mesh, X/Y cutaway & SVG/300-DPI PNG',
              icon: <Layers className="w-3.5 h-3.5 text-[#9f1d35]" />,
              run: () => onOpenSubsurface3d('block_3d'),
            },
            {
              id: 'cmd-voronoi-transect',
              category: 'Subsurface 3D & Flow',
              label: 'Voronoi Thiessen Mass Map & A–A′ Transect Digitizer',
              detail: 'Click-to-slice cross-section concentration profile, Thiessen mass kg & LOO residuals',
              icon: <Compass className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenSubsurface3d('voronoi_transect'),
            },
            {
              id: 'cmd-dewatering',
              category: 'Subsurface 3D & Flow',
              label: 'Excavation Dewatering, Settlement & Earthworks Solver',
              detail: 'Dupuit-Thiem inflow, Terzaghi 1D consolidation settlement, swell haulage & BoQ push',
              icon: <Calculator className="w-3.5 h-3.5 text-[#9a7332]" />,
              run: () => onOpenSubsurface3d('dewatering'),
            },
            {
              id: 'cmd-landgem-ssd',
              category: 'Subsurface 3D & Flow',
              label: 'Landfill Gas (LandGEM), Barometric Pumping & SSD Blower',
              detail: '40-yr LandGEM methane curve, %LEL risk trigger & sub-slab depressurization sizing',
              icon: <FlaskConical className="w-3.5 h-3.5 text-[#b91c1c]" />,
              run: () => onOpenSubsurface3d('landfill_gas'),
            },
            {
              id: 'cmd-mass-flux-saff',
              category: 'Subsurface 3D & Flow',
              label: 'Transect Mass Flux Integrator & PFAS SAFF / SCWO Train',
              detail: '80/20 high-K flux zone share, multi-stage foam fractionation & SCWO caustic balance',
              icon: <FlaskConical className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenSubsurface3d('mass_flux_saff'),
            },
          ]
        : []),
      ...(onOpenExecutiveClosure
        ? [
            {
              id: 'cmd-liability-e2137',
              category: 'Executive Closure',
              label: 'ASTM E2137 Monte Carlo Environmental Liability Reserve & ARO',
              detail: '2,000-iteration P10/P50/P80/P90 reserve, ARO NPV discounting & ASC 410-30 adequacy',
              icon: <FileSpreadsheet className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenExecutiveClosure('liability'),
            },
            {
              id: 'cmd-gantt-bids',
              category: 'Executive Closure',
              label: 'Remediation Critical Path Gantt & 3-Bid Contractor Leveling',
              detail: 'CPM schedule, permit-delay carrying cost & automated exclusion-plugged bid leveling',
              icon: <History className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: () => onOpenExecutiveClosure('gantt'),
            },
            {
              id: 'cmd-visl-osha',
              category: 'Executive Closure',
              label: 'US EPA VISL Vapor Screening & OSHA Trench Worker Safety',
              detail: 'Indoor air/sub-slab/GW VISL screening + trench breathing-zone PEL/LEL & PPE sizing',
              icon: <ShieldCheck className="w-3.5 h-3.5 text-[#b91c1c]" />,
              run: () => onOpenExecutiveClosure('visl'),
            },
            {
              id: 'cmd-audit-tracker',
              category: 'Executive Closure',
              label: 'Agency Comment-Response & Closure Audit Matrix',
              detail: 'Structured statutory comment log, technical responses, readiness % & CSV export',
              icon: <CheckSquare className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenExecutiveClosure('audit_tracker'),
            },
            {
              id: 'cmd-tradeoff-tornado',
              category: 'Executive Closure',
              label: 'Multi-Remedy Radar Trade-Off & NPV Tornado Sensitivity',
              detail: '5-remedy spider comparison + ±25% one-way deterministic NPV tornado chart',
              icon: <GitCompare className="w-3.5 h-3.5 text-[#6b21a8]" />,
              run: () => onOpenExecutiveClosure('tradeoff'),
            },
            {
              id: 'cmd-plate-composer',
              category: 'Executive Closure',
              label: 'Multi-Panel 300-DPI Publication Figure Composer',
              detail: 'Compose 1×2 or 2×2 journal plates with (a)–(d) labels, scale bar & SVG/300-DPI PNG',
              icon: <FileCode2 className="w-3.5 h-3.5 text-[#9f1d35]" />,
              run: () => onOpenExecutiveClosure('plate_composer'),
            },
          ]
        : []),
      ...(onOpenPrivacyCenter
        ? [
            {
              id: 'cmd-privacy-center',
              category: 'Privacy & Security',
              label: 'Privacy & Quantum Security Center',
              detail: 'Data boundary map, strictly local-only mode, PII redaction & retention settings',
              icon: <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: () => onOpenPrivacyCenter('overview'),
            },
            {
              id: 'cmd-quantum-selftest',
              category: 'Privacy & Security',
              label: 'Run Post-Quantum & Anti-Hacking Shield Self-Test',
              detail: 'Live NIST FIPS 203 ML-KEM-1024, FIPS 204 ML-DSA-87, AES-256-GCM & SHA-512 checks',
              icon: <ShieldCheck className="w-3.5 h-3.5 text-[#b91c1c]" />,
              run: () => onOpenPrivacyCenter('quantum_shield'),
            },
          ]
        : []),
      ...(onOpenDataManagement
        ? [
            {
              id: 'cmd-data-inventory',
              category: 'Privacy & Security',
              label: 'Data Management & Storage Inventory',
              detail: 'Inspect local storage footprint, export categories, or apply retention pruning',
              icon: <Database className="w-3.5 h-3.5 text-[#1d4e89]" />,
              run: () => onOpenDataManagement('inventory'),
            },
            {
              id: 'cmd-quantum-vault',
              category: 'Privacy & Security',
              label: 'Post-Quantum Encrypted Vault & Sealed Backup',
              detail: 'Encrypt sensitive local records with AES-256-GCM or export ML-DSA-87 signed archives',
              icon: <Database className="w-3.5 h-3.5 text-[#9a7332]" />,
              run: () => onOpenDataManagement('vault'),
            },
            {
              id: 'cmd-gdpr-erasure',
              category: 'Privacy & Security',
              label: 'Cloud Data Export & Right to Erasure (GDPR Art. 17)',
              detail: 'Export or permanently delete cloud Firestore dossiers and local browser records',
              icon: <Database className="w-3.5 h-3.5 text-[#b91c1c]" />,
              run: () => onOpenDataManagement('erasure'),
            },
          ]
        : []),
      ...(onToggleWhatIfDock
        ? [
            {
              id: 'tool-what-if-dock',
              category: 'Preferences',
              label: whatIfDockOpen
                ? 'Close Live Global What-If Sensitivity Dock'
                : 'Open Live Global What-If Sensitivity Dock',
              detail: 'Adjust LOR, γ, rainfall & cutoff year from any tab with live Cost, CVaR & Arrival deltas',
              icon: <SlidersHorizontal className="w-3.5 h-3.5 text-[#b91c1c]" />,
              run: onToggleWhatIfDock,
            },
          ]
        : []),
      ...(onToggleFocusedMode
        ? [
            {
              id: 'pref-focused-mode',
              category: 'Preferences',
              label: focusedMode
                ? 'Exit Focused Consulting Mode (Show Full Workbench)'
                : 'Enable Focused Consulting Mode (Calm Day-to-Day View)',
              detail: 'Hide dense research chrome while retaining all consulting solvers and deliverables',
              icon: <Focus className="w-3.5 h-3.5 text-[#0f766e]" />,
              run: onToggleFocusedMode,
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

    const wellActions: CommandAction[] = (site?.wells ?? []).map((w) => ({
      id: `well-${w.id}`,
      category: 'Monitoring Wells',
      label: `Well ${w.id} · ${w.label}`,
      detail: `${w.aquiferUnit} · Depth ${w.depthM} m · Jump to Spatial SPDE & MNA diagnostics`,
      icon: <MapPin className="w-3.5 h-3.5 text-[#0f766e]" />,
      run: () => onSelectModule('spde'),
    }));

    const ruleActions: CommandAction[] = onSelectJurisdiction
      ? allJurisdictions.map((j) => ({
          id: `jur-${j.id}`,
          category: 'Rule Graphs',
          label: `Rule Graph: ${j.name} (${j.frameworkCode})`,
          detail: `${j.region} · ${j.currency} · Notice: ${j.noticeInstrument} · Penalty ${j.statutoryPenaltyK}k`,
          icon: <Scale className="w-3.5 h-3.5 text-[#1d4e89]" />,
          run: () => onSelectJurisdiction(j.id),
        }))
      : [];

    const formulaActions: CommandAction[] = [
      {
        id: 'eq-tobit',
        category: 'Formulas & Equations',
        label: 'Equation (A.1) · Tobit-CF Staggered Event-Study ATT',
        detail: 'Left-censored (<LOR) control-function bias recovery · Jump to Model A',
        icon: <Sigma className="w-3.5 h-3.5 text-[#9a7332]" />,
        run: () => onSelectModule('econometrics'),
      },
      {
        id: 'eq-cvar',
        category: 'Formulas & Equations',
        label: 'Equation (C.1) · Wasserstein DRO-CVaR Stockpile LP',
        detail: 'Rockafellar–Uryasev 95% tail clawback reserve & EVSI · Jump to Model C',
        icon: <Sigma className="w-3.5 h-3.5 text-[#9a7332]" />,
        run: () => onSelectModule('cvar'),
      },
      {
        id: 'eq-shapley',
        category: 'Formulas & Equations',
        label: 'Equation (D.1) · Exact 2⁴ Shapley-SPR Pathway Attribution',
        detail: 'Causal Conceptual Site Model pathway marginals · Jump to Model D',
        icon: <Sigma className="w-3.5 h-3.5 text-[#9a7332]" />,
        run: () => onSelectModule('csm'),
      },
      {
        id: 'eq-ade',
        category: 'Formulas & Equations',
        label: 'Equation (E.1) · Ogata–Banks Advection-Dispersion Breakthrough',
        detail: '50-year receptor arrival & institutional survival S_I(t) · Jump to Model E',
        icon: <Sigma className="w-3.5 h-3.5 text-[#9a7332]" />,
        run: () => onSelectModule('twin'),
      },
      {
        id: 'eq-theis',
        category: 'Formulas & Equations',
        label: 'Equation (R.1) · Theis Superposition & Capture Width W = Q/(Kbi)',
        detail: 'Pump-and-treat stagnation envelope & drawdown · Jump to Remediation Design',
        icon: <Sigma className="w-3.5 h-3.5 text-[#9a7332]" />,
        run: () =>
          onOpenRemediationDesign ? onOpenRemediationDesign('pt') : onSelectModule('remediation'),
      },
      {
        id: 'eq-napl',
        category: 'Formulas & Equations',
        label: 'Equation (R.2) · ASTM E2856 NAPL Transmissivity T_n',
        detail: 'Brooks–Corey relative permeability & ITRC 0.1 ft²/d endpoint · Jump to NAPL Designer',
        icon: <Sigma className="w-3.5 h-3.5 text-[#9a7332]" />,
        run: () =>
          onOpenRemediationDesign ? onOpenRemediationDesign('napl') : onSelectModule('remediation'),
      },
      {
        id: 'eq-mann-kendall',
        category: 'Formulas & Equations',
        label: 'Equation (F.1) · Mann–Kendall S & Theil–Sen Half-Life t½',
        detail: 'EPA OSWER 9200.4-17P MNA trend test · Jump to Field & Risk Hub',
        icon: <Sigma className="w-3.5 h-3.5 text-[#9a7332]" />,
        run: () => onSelectModule('field_risk'),
      },
    ];

    const bookmarkActions: CommandAction[] = onRestoreBookmark
      ? loadScenarioBookmarks().map((bm) => ({
          id: `bm-${bm.id}`,
          category: 'Saved Bookmarks',
          label: `Bookmark: ${bm.name}`,
          detail: `${bm.siteId} · ${bm.jurisdictionId} · ${bm.notes || 'Restore saved scenario state'}`,
          icon: <Bookmark className="w-3.5 h-3.5 text-[#9a7332]" />,
          run: () => onRestoreBookmark(bm),
        }))
      : [];

    return [
      ...tools,
      ...navs,
      ...bookmarkActions,
      ...wellActions,
      ...ruleActions,
      ...formulaActions,
      ...presets,
    ];
  }, [
    open,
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
    onOpenRemediationDesign,
    onOpenPractitionerStudio,
    whatIfDockOpen,
    onToggleWhatIfDock,
    focusedMode,
    onToggleFocusedMode,
    site,
    allJurisdictions,
    onSelectJurisdiction,
    onRestoreBookmark,
    isClientBriefing,
    onToggleClientBriefing,
    fieldMode,
    onToggleFieldMode,
    onOpenCloudWorkspaces,
    onOpenQuickCalc,
    onOpenWalkthrough,
    onOpenVerification,
    onOpenParity,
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

export type JurisdictionId =
  | 'tasmania'
  | 'us_epa'
  | 'eu_wfd'
  | 'nsw_epa'
  | 'uk_ea'
  | 'jp_scc'
  | 'za_nemwa';

export type BenchmarkSiteId =
  | 'site_afff_pfas'
  | 'site_smelter_pb'
  | 'site_tank_btex'
  | 'site_cape_fear_pfas'
  | 'site_antwerp_pfas'
  | 'site_thames_pah'
  | 'site_tokyo_tce'
  | 'site_witwatersrand_amd'
  | 'site_cubatao_pah';

export type ContinentName =
  | 'Oceania'
  | 'North America'
  | 'Europe'
  | 'Asia'
  | 'Africa'
  | 'South America';

export interface RegulatoryRuleGraph {
  id: JurisdictionId;
  name: string;
  shortName: string;
  frameworkCode: string;
  region: string;
  currency: string;
  /** Groundwater compliance threshold multiplier relative to site baseline */
  gwThresholdMultiplier: number;
  /** Soil beneficial reuse threshold multiplier relative to site baseline */
  soilReuseMultiplier: number;
  /** Whether mass-balance blending dilution is legally permitted */
  blendingPermitted: boolean;
  blendingLegalNote: string;
  /** Mandatory institutional stewardship review horizon (years) */
  reviewHorizonYears: number;
  /** Statutory non-compliance / clawback penalty Phi ($k USD-equivalent) */
  statutoryPenaltyK: number;
  /** Notice instrument name (e.g., SMN, ROD, Remediation Order) */
  noticeInstrument: string;
  /** Target journals / policy alignment note */
  policyBasis: string;
}

export interface MonitoringWellDef {
  id: string;
  label: string;
  /** Normalized grid coordinates in meters: x in [0, 360], y in [0, 240] */
  x: number;
  y: number;
  aquiferUnit: string;
  /** Base true log-concentration factor */
  depthM: number;
  isReceptor?: boolean;
}

export interface BenchmarkSite {
  id: BenchmarkSiteId;
  code: string;
  name: string;
  country: string;
  continent: ContinentName;
  /** WGS84 longitude (deg E) for Natural Earth projection */
  lon: number;
  /** WGS84 latitude (deg N) for Natural Earth projection */
  lat: number;
  defaultJurisdiction: JurisdictionId;
  analyte: string;
  analyteFormula: string;
  gwUnit: string;
  soilUnit: string;
  /** Stockpile CVaR concentration scaling factor relative to canonical PFAS benchmark */
  cvarScaleFactor: number;
  /** Unit displayed on CVaR stockpile charts */
  cvarUnit: 'μg/kg' | 'mg/kg';
  /** Domain-specific Causal CSM source & receptor labels */
  sourceLabels: [string, string, string];
  receptorLabels: [string, string, string];
  /** Base regulatory groundwater criterion (scaled by jurisdiction) */
  baseGwCriterion: number;
  /** Base soil beneficial reuse threshold (scaled by jurisdiction) */
  baseSoilCriterion: number;
  /** Lab Limit of Reporting (LOR) */
  baseLor: number;
  /** Known ground-truth physical parameters for falsifiability checks */
  groundTruth: {
    truePostSmnAtt: number; // True log-point drop after SMN
    seepageVelocityMYr: number;
    hydraulicBearingDeg: number;
    longitudinalDispersivityM: number;
    transverseDispersivityM: number;
    decayRateYr: number;
    sourceX: number;
    sourceY: number;
    sourceStrength: number;
    stockpileVolumeM3: number;
    stockpileMeanConc: number;
    stockpileCv: number;
    medianArrivalYrBaseline: number;
  };
  wells: MonitoringWellDef[];
  description: string;
}

export const JURISDICTIONS: Record<JurisdictionId, RegulatoryRuleGraph> = {
  tasmania: {
    id: 'tasmania',
    name: 'Tasmania EMPCA / PFAS NEMP 3.0',
    shortName: 'Tasmania (EMPCA)',
    frameworkCode: 'EMPCA 1994 · NEMP 3.0',
    region: 'Tasmania, Australia',
    currency: 'AUD',
    gwThresholdMultiplier: 1.0,
    soilReuseMultiplier: 1.0,
    blendingPermitted: false,
    blendingLegalNote: 'Dilution/blending solely to meet fill class thresholds is prohibited under EPA Tasmania IB105.',
    reviewHorizonYears: 5,
    statutoryPenaltyK: 285,
    noticeInstrument: 'Site Management Notice (SMN)',
    policyBasis: 'EMPCA s.74B Site Management Notices, NEPM HILs/EILs, and Heads of EPA PFAS NEMP 3.0.',
  },
  nsw_epa: {
    id: 'nsw_epa',
    name: 'NSW EPA CLM Act / Resource Recovery',
    shortName: 'NSW EPA (CLM)',
    frameworkCode: 'CLM Act 1997 · ENM/VENM',
    region: 'New South Wales, Australia',
    currency: 'AUD',
    gwThresholdMultiplier: 1.05,
    soilReuseMultiplier: 0.92,
    blendingPermitted: true,
    blendingLegalNote: 'Controlled blending allowed strictly inside licensed Resource Recovery Orders with statistical 95% UCL.',
    reviewHorizonYears: 5,
    statutoryPenaltyK: 340,
    noticeInstrument: 'Management Order (CLM s.14)',
    policyBasis: 'NSW Contaminated Land Management Act, Excavated Natural Material (ENM) Orders, and NEPM Schedule B1.',
  },
  us_epa: {
    id: 'us_epa',
    name: 'US EPA CERCLA / 2024 PFAS MCL',
    shortName: 'US EPA (CERCLA)',
    frameworkCode: '40 CFR 300 · MCL 4 ng/L',
    region: 'United States Federal',
    currency: 'USD',
    gwThresholdMultiplier: 0.72,
    soilReuseMultiplier: 0.85,
    blendingPermitted: false,
    blendingLegalNote: 'RCRA Land Disposal Restrictions prohibit impermissible dilution prior to beneficial placement.',
    reviewHorizonYears: 5,
    statutoryPenaltyK: 520,
    noticeInstrument: 'Record of Decision (ROD) / UAO',
    policyBasis: 'CERCLA 5-Year Review mandates, EPA Final PFAS Drinking Water MCLs, and RCRA corrective action.',
  },
  eu_wfd: {
    id: 'eu_wfd',
    name: 'EU Soil Monitoring Law & WFD',
    shortName: 'EU (WFD / SML)',
    frameworkCode: 'Dir. 2000/60/EC · SML',
    region: 'European Union (27 Member States)',
    currency: 'EUR',
    gwThresholdMultiplier: 0.85,
    soilReuseMultiplier: 1.05,
    blendingPermitted: true,
    blendingLegalNote: 'Controlled geotechnical homogenization permitted under national End-of-Waste (EoW) mass-balance caps.',
    reviewHorizonYears: 6,
    statutoryPenaltyK: 390,
    noticeInstrument: 'Remediation Directive Order',
    policyBasis: 'EU Water Framework Directive 6-year River Basin Management cycles and Soil Monitoring Directive risk registers.',
  },
  uk_ea: {
    id: 'uk_ea',
    name: 'UK Environment Agency Part 2A / CLEA',
    shortName: 'UK EA (Part 2A)',
    frameworkCode: 'EPA 1990 Pt 2A · CL:AIRE DoWCoP',
    region: 'United Kingdom',
    currency: 'GBP',
    gwThresholdMultiplier: 0.88,
    soilReuseMultiplier: 0.96,
    blendingPermitted: true,
    blendingLegalNote: 'CL:AIRE Definition of Waste Code of Practice permits verified site-hub treatment under Materials Management Plans.',
    reviewHorizonYears: 5,
    statutoryPenaltyK: 365,
    noticeInstrument: 'Remediation Notice (Pt 2A)',
    policyBasis: 'UK Environmental Protection Act Part 2A Statutory Guidance, CLEA Category 4 Screening Levels, and DoWCoP.',
  },
  jp_scc: {
    id: 'jp_scc',
    name: 'Japan Soil Contamination Countermeasures',
    shortName: 'Japan (SCCA)',
    frameworkCode: 'Act No. 53 · MOE Std',
    region: 'Japan',
    currency: 'USD',
    gwThresholdMultiplier: 0.78,
    soilReuseMultiplier: 0.88,
    blendingPermitted: false,
    blendingLegalNote: 'MOE Soil Contamination Countermeasures Act prohibits dilution of designated hazardous fill prior to off-site transport.',
    reviewHorizonYears: 5,
    statutoryPenaltyK: 430,
    noticeInstrument: 'Designated Area Remediation Order',
    policyBasis: 'Japan Soil Contamination Countermeasures Act (SCCA) leaching standards and groundwater monitoring mandates.',
  },
  za_nemwa: {
    id: 'za_nemwa',
    name: 'South Africa NEM:WA Part 8 Remediation',
    shortName: 'South Africa (NEM:WA)',
    frameworkCode: 'Act 59/2008 Pt 8 · SSV',
    region: 'South Africa',
    currency: 'USD',
    gwThresholdMultiplier: 1.12,
    soilReuseMultiplier: 1.08,
    blendingPermitted: false,
    blendingLegalNote: 'NEM:WA National Norms & Standards for Remediation prohibit unpermitted dilution of Type 1/2 hazardous tailings.',
    reviewHorizonYears: 5,
    statutoryPenaltyK: 240,
    noticeInstrument: 'Remediation Order (s.38)',
    policyBasis: 'South Africa National Environmental Management: Waste Act Part 8 Soil Screening Values (SSV1/SSV2) and Acid Mine Drainage directives.',
  },
};

export const BENCHMARK_SITES: Record<BenchmarkSiteId, BenchmarkSite> = {
  site_afff_pfas: {
    id: 'site_afff_pfas',
    code: 'BM-01',
    name: 'Hobart AFFF Fire-Training Pad',
    country: 'Australia',
    continent: 'Oceania',
    lon: 147.50,
    lat: -42.83,
    defaultJurisdiction: 'tasmania',
    analyte: 'PFOS + PFHxS',
    analyteFormula: 'C₈HF₁₇O₃S / C₆HF₁₃O₃S',
    gwUnit: 'μg/L',
    soilUnit: 'mg/kg',
    cvarScaleFactor: 1.0,
    cvarUnit: 'μg/kg',
    sourceLabels: ['AFFF Training Pad', 'Firewater Lagoon', 'Stockpile Lot M-04'],
    receptorLabels: ['Estuarine Wetland', 'Down-Gradient Bore', 'On-Site Utility Crew'],
    baseGwCriterion: 0.07,
    baseSoilCriterion: 0.01,
    baseLor: 0.01,
    groundTruth: {
      truePostSmnAtt: -0.44,
      seepageVelocityMYr: 22.5,
      hydraulicBearingDeg: 14,
      longitudinalDispersivityM: 18.0,
      transverseDispersivityM: 4.5,
      decayRateYr: 0.015,
      sourceX: 72,
      sourceY: 112,
      sourceStrength: 4.6,
      stockpileVolumeM3: 300,
      stockpileMeanConc: 0.014,
      stockpileCv: 0.58,
      medianArrivalYrBaseline: 18.4,
    },
    wells: [
      { id: 'MW-01', label: 'Source Pad North', x: 64, y: 92, aquiferUnit: 'Alluvial Sand', depthM: 6.5 },
      { id: 'MW-02', label: 'Source Core', x: 84, y: 118, aquiferUnit: 'Alluvial Sand', depthM: 7.2 },
      { id: 'MW-03', label: 'Lagoon Berm', x: 112, y: 148, aquiferUnit: 'Silty Clay', depthM: 8.0 },
      { id: 'MW-04', label: 'Mid-Plume Axis', x: 148, y: 122, aquiferUnit: 'Alluvial Sand', depthM: 7.8 },
      { id: 'MW-05', label: 'North Flank', x: 142, y: 66, aquiferUnit: 'Weathered Basalt', depthM: 11.4 },
      { id: 'MW-06', label: 'South Trench', x: 165, y: 178, aquiferUnit: 'Fill / Clay', depthM: 6.2 },
      { id: 'MW-07', label: 'Transition Bore', x: 204, y: 130, aquiferUnit: 'Alluvial Sand', depthM: 9.1 },
      { id: 'MW-08', label: 'Up-Gradient Ref', x: 26, y: 120, aquiferUnit: 'Alluvial Sand', depthM: 6.8 },
      { id: 'MW-09', label: 'Distal North', x: 248, y: 88, aquiferUnit: 'Weathered Basalt', depthM: 12.1 },
      { id: 'MW-10', label: 'Compliance Boundary', x: 274, y: 144, aquiferUnit: 'Alluvial Sand', depthM: 9.6 },
      { id: 'MW-11', label: 'South Perimeter', x: 256, y: 204, aquiferUnit: 'Silty Clay', depthM: 8.4 },
      { id: 'MW-12', label: 'Estuarine Receptor', x: 326, y: 158, aquiferUnit: 'Estuarine Sand', depthM: 5.5, isReceptor: true },
    ],
    description:
      'Tasmanian AFFF training benchmark over shallow alluvial sand with 42% left-censored non-detects below 0.01 μg/L LOR and slow PFOS retardation.',
  },
  site_smelter_pb: {
    id: 'site_smelter_pb',
    code: 'BM-02',
    name: 'Port Pirie / Zeehan Smelter Slag',
    country: 'Australia',
    continent: 'Oceania',
    lon: 138.01,
    lat: -33.18,
    defaultJurisdiction: 'nsw_epa',
    analyte: 'Dissolved Pb / As',
    analyteFormula: 'Pb²⁺ / As(III,V)',
    gwUnit: 'μg/L',
    soilUnit: 'mg/kg',
    cvarScaleFactor: 28.0,
    cvarUnit: 'mg/kg',
    sourceLabels: ['Smelter Slag Heap', 'Acid Process Sump', 'Stockpile Lot S-02'],
    receptorLabels: ['Irrigation Bore', 'Surface Creek Biota', 'Maintenance Workers'],
    baseGwCriterion: 10.0,
    baseSoilCriterion: 300.0,
    baseLor: 1.0,
    groundTruth: {
      truePostSmnAtt: -0.58,
      seepageVelocityMYr: 13.5,
      hydraulicBearingDeg: -10,
      longitudinalDispersivityM: 12.5,
      transverseDispersivityM: 3.8,
      decayRateYr: 0.045,
      sourceX: 82,
      sourceY: 136,
      sourceStrength: 420.0,
      stockpileVolumeM3: 850,
      stockpileMeanConc: 345.0,
      stockpileCv: 0.44,
      medianArrivalYrBaseline: 26.2,
    },
    wells: [
      { id: 'MW-01', label: 'Slag Heap West', x: 68, y: 146, aquiferUnit: 'Fill / Slag', depthM: 5.4 },
      { id: 'MW-02', label: 'Furnace Apron', x: 96, y: 126, aquiferUnit: 'Fill / Slag', depthM: 6.1 },
      { id: 'MW-03', label: 'Acid Sump', x: 118, y: 162, aquiferUnit: 'Fractured Siltstone', depthM: 9.3 },
      { id: 'MW-04', label: 'Mid-Aquifer', x: 158, y: 124, aquiferUnit: 'Fractured Siltstone', depthM: 10.8 },
      { id: 'MW-05', label: 'North Ridge', x: 152, y: 74, aquiferUnit: 'Siltstone', depthM: 13.0 },
      { id: 'MW-06', label: 'Drainage Culvert', x: 174, y: 184, aquiferUnit: 'Fill / Clay', depthM: 4.9 },
      { id: 'MW-07', label: 'Central Plume', x: 212, y: 114, aquiferUnit: 'Fractured Siltstone', depthM: 11.2 },
      { id: 'MW-08', label: 'Background Bore', x: 28, y: 140, aquiferUnit: 'Siltstone', depthM: 12.5 },
      { id: 'MW-09', label: 'North Boundary', x: 256, y: 80, aquiferUnit: 'Siltstone', depthM: 13.8 },
      { id: 'MW-10', label: 'Down-Gradient Gate', x: 282, y: 108, aquiferUnit: 'Alluvial Terrace', depthM: 8.7 },
      { id: 'MW-11', label: 'South Buffer', x: 262, y: 192, aquiferUnit: 'Clay Till', depthM: 7.5 },
      { id: 'MW-12', label: 'Irrigation Bore', x: 328, y: 98, aquiferUnit: 'Alluvial Terrace', depthM: 14.2, isReceptor: true },
    ],
    description:
      'Legacy metallurgical slag embankment with pH-sensitive Pb/As leaching, heterogeneous stockpile lots (850 m³), and fractured siltstone preferential flow.',
  },
  site_tank_btex: {
    id: 'site_tank_btex',
    code: 'BM-03',
    name: 'Rotterdam Botlek Fuel Terminal',
    country: 'Netherlands',
    continent: 'Europe',
    lon: 4.28,
    lat: 51.88,
    defaultJurisdiction: 'eu_wfd',
    analyte: 'Benzene (BTEX)',
    analyteFormula: 'C₆H₆ / TPH C₆–C₁₀',
    gwUnit: 'μg/L',
    soilUnit: 'mg/kg',
    cvarScaleFactor: 0.4,
    cvarUnit: 'μg/kg',
    sourceLabels: ['Fuel Tank Bund A', 'Gantry Manifold', 'Excavated Soil Lot'],
    receptorLabels: ['Foreshore Seep', 'Coastal Aquifer', 'Trench Utility Crew'],
    baseGwCriterion: 1.0,
    baseSoilCriterion: 1.0,
    baseLor: 0.2,
    groundTruth: {
      truePostSmnAtt: -0.71,
      seepageVelocityMYr: 28.0,
      hydraulicBearingDeg: 6,
      longitudinalDispersivityM: 21.0,
      transverseDispersivityM: 5.2,
      decayRateYr: 0.11,
      sourceX: 66,
      sourceY: 118,
      sourceStrength: 62.0,
      stockpileVolumeM3: 480,
      stockpileMeanConc: 1.25,
      stockpileCv: 0.65,
      medianArrivalYrBaseline: 12.8,
    },
    wells: [
      { id: 'MW-01', label: 'Tank Bund A', x: 58, y: 104, aquiferUnit: 'Coastal Dune Sand', depthM: 4.2 },
      { id: 'MW-02', label: 'Gantry Manifold', x: 84, y: 124, aquiferUnit: 'Coastal Dune Sand', depthM: 4.6 },
      { id: 'MW-03', label: 'Interceptor Pit', x: 118, y: 142, aquiferUnit: 'Coastal Dune Sand', depthM: 4.8 },
      { id: 'MW-04', label: 'Plume Core', x: 152, y: 122, aquiferUnit: 'Coastal Dune Sand', depthM: 5.1 },
      { id: 'MW-05', label: 'North Forecourt', x: 146, y: 68, aquiferUnit: 'Coastal Dune Sand', depthM: 5.5 },
      { id: 'MW-06', label: 'Service Corridor', x: 170, y: 174, aquiferUnit: 'Backfill Sand', depthM: 3.9 },
      { id: 'MW-07', label: 'Mid-Dune', x: 208, y: 128, aquiferUnit: 'Coastal Dune Sand', depthM: 5.4 },
      { id: 'MW-08', label: 'Inland Control', x: 24, y: 118, aquiferUnit: 'Coastal Dune Sand', depthM: 5.8 },
      { id: 'MW-09', label: 'North Seawall', x: 254, y: 84, aquiferUnit: 'Coastal Dune Sand', depthM: 4.9 },
      { id: 'MW-10', label: 'Tidal Sentinel', x: 278, y: 134, aquiferUnit: 'Tidal Sand', depthM: 4.1 },
      { id: 'MW-11', label: 'South Berm', x: 258, y: 196, aquiferUnit: 'Peat / Sand', depthM: 4.4 },
      { id: 'MW-12', label: 'Foreshore Seep', x: 330, y: 140, aquiferUnit: 'Tidal Sand', depthM: 3.2, isReceptor: true },
    ],
    description:
      'High-advection North Sea port sand plume with active natural biodegradation (λ = 0.11 yr⁻¹), volatile trench vapor risk, and tidal recharge.',
  },
  site_cape_fear_pfas: {
    id: 'site_cape_fear_pfas',
    code: 'BM-04',
    name: 'Cape Fear Fluorochemical Plume',
    country: 'United States',
    continent: 'North America',
    lon: -78.88,
    lat: 34.84,
    defaultJurisdiction: 'us_epa',
    analyte: 'PFOA + GenX (HFPO-DA)',
    analyteFormula: 'C₈HF₁₅O₂ / C₆HF₁₁O₃',
    gwUnit: 'μg/L',
    soilUnit: 'mg/kg',
    cvarScaleFactor: 1.35,
    cvarUnit: 'μg/kg',
    sourceLabels: ['Fluoropolymer Stack Deposition', 'Outfall Seepage Basin', 'Dredged Sediment Cell'],
    receptorLabels: ['Cape Fear River Intake', 'Domestic Surficial Wells', 'Plant Perimeter Crew'],
    baseGwCriterion: 0.004,
    baseSoilCriterion: 0.008,
    baseLor: 0.002,
    groundTruth: {
      truePostSmnAtt: -0.51,
      seepageVelocityMYr: 26.0,
      hydraulicBearingDeg: 18,
      longitudinalDispersivityM: 22.0,
      transverseDispersivityM: 5.8,
      decayRateYr: 0.006,
      sourceX: 68,
      sourceY: 108,
      sourceStrength: 0.42,
      stockpileVolumeM3: 420,
      stockpileMeanConc: 0.019,
      stockpileCv: 0.72,
      medianArrivalYrBaseline: 14.2,
    },
    wells: [
      { id: 'MW-01', label: 'Stack Fallout North', x: 60, y: 88, aquiferUnit: 'Surficial Sand', depthM: 5.8 },
      { id: 'MW-02', label: 'Process Basin Core', x: 82, y: 114, aquiferUnit: 'Surficial Sand', depthM: 6.4 },
      { id: 'MW-03', label: 'Clay Confining Window', x: 116, y: 144, aquiferUnit: 'Black Creek Sand', depthM: 14.2 },
      { id: 'MW-04', label: 'Mid-Plume Axis', x: 150, y: 120, aquiferUnit: 'Surficial Sand', depthM: 7.5 },
      { id: 'MW-05', label: 'North Ridge Well', x: 144, y: 64, aquiferUnit: 'Surficial Sand', depthM: 8.1 },
      { id: 'MW-06', label: 'Seepage Trench', x: 170, y: 176, aquiferUnit: 'Alluvial Silt', depthM: 5.2 },
      { id: 'MW-07', label: 'Deep Transition', x: 208, y: 132, aquiferUnit: 'Black Creek Sand', depthM: 16.5 },
      { id: 'MW-08', label: 'Up-Gradient Control', x: 24, y: 112, aquiferUnit: 'Surficial Sand', depthM: 6.9 },
      { id: 'MW-09', label: 'Domestic Cluster N', x: 252, y: 86, aquiferUnit: 'Surficial Sand', depthM: 9.0 },
      { id: 'MW-10', label: 'Barrier Wall Gate', x: 278, y: 146, aquiferUnit: 'Surficial Sand', depthM: 8.8 },
      { id: 'MW-11', label: 'South Terrace', x: 260, y: 200, aquiferUnit: 'Alluvial Silt', depthM: 7.4 },
      { id: 'MW-12', label: 'River Intake Receptor', x: 328, y: 162, aquiferUnit: 'River Alluvium', depthM: 4.8, isReceptor: true },
    ],
    description:
      'North Carolina coastal-plain fluorochemical benchmark subject to 4 ng/L US EPA PFAS MCLs, 55% left-censoring near ultra-trace LOR, and persistent GenX mobility.',
  },
  site_antwerp_pfas: {
    id: 'site_antwerp_pfas',
    code: 'BM-05',
    name: 'Zwijndrecht PFAS Corridor',
    country: 'Belgium',
    continent: 'Europe',
    lon: 4.33,
    lat: 51.22,
    defaultJurisdiction: 'eu_wfd',
    analyte: 'PFOS / PFBS / PFBA',
    analyteFormula: 'C₈HF₁₇O₃S / C₄HF₉O₃S',
    gwUnit: 'μg/L',
    soilUnit: 'mg/kg',
    cvarScaleFactor: 1.6,
    cvarUnit: 'μg/kg',
    sourceLabels: ['Fluorochemical Plant Pad', 'Polder Drainage Ditch', 'Oosterweel Excavated Spoil'],
    receptorLabels: ['Scheldt Estuary Marsh', 'Polder Shallow Wells', 'Tunnel Excavation Crew'],
    baseGwCriterion: 0.1,
    baseSoilCriterion: 0.008,
    baseLor: 0.015,
    groundTruth: {
      truePostSmnAtt: -0.49,
      seepageVelocityMYr: 19.0,
      hydraulicBearingDeg: 10,
      longitudinalDispersivityM: 16.5,
      transverseDispersivityM: 4.2,
      decayRateYr: 0.01,
      sourceX: 74,
      sourceY: 116,
      sourceStrength: 7.4,
      stockpileVolumeM3: 600,
      stockpileMeanConc: 0.022,
      stockpileCv: 0.62,
      medianArrivalYrBaseline: 19.6,
    },
    wells: [
      { id: 'MW-01', label: 'Plant North Pad', x: 64, y: 94, aquiferUnit: 'Quaternary Polder Sand', depthM: 5.5 },
      { id: 'MW-02', label: 'Legacy Lagoon', x: 86, y: 120, aquiferUnit: 'Quaternary Polder Sand', depthM: 6.2 },
      { id: 'MW-03', label: 'Boom Clay Contact', x: 114, y: 150, aquiferUnit: 'Silty Clay', depthM: 11.0 },
      { id: 'MW-04', label: 'Ring Road Axis', x: 152, y: 124, aquiferUnit: 'Quaternary Polder Sand', depthM: 6.8 },
      { id: 'MW-05', label: 'North Polder', x: 146, y: 68, aquiferUnit: 'Polder Peat/Sand', depthM: 5.9 },
      { id: 'MW-06', label: 'Spoil Mound Sump', x: 168, y: 180, aquiferUnit: 'Fill / Clay', depthM: 4.5 },
      { id: 'MW-07', label: 'Mid-Corridor', x: 206, y: 132, aquiferUnit: 'Quaternary Polder Sand', depthM: 7.4 },
      { id: 'MW-08', label: 'Up-Gradient Ref', x: 26, y: 118, aquiferUnit: 'Quaternary Polder Sand', depthM: 6.0 },
      { id: 'MW-09', label: 'Residential Edge N', x: 250, y: 86, aquiferUnit: 'Quaternary Polder Sand', depthM: 6.5 },
      { id: 'MW-10', label: 'OVAM Compliance Gate', x: 276, y: 142, aquiferUnit: 'Quaternary Polder Sand', depthM: 7.1 },
      { id: 'MW-11', label: 'South Dike', x: 258, y: 198, aquiferUnit: 'Polder Clay', depthM: 5.3 },
      { id: 'MW-12', label: 'Scheldt Tidal Marsh', x: 326, y: 154, aquiferUnit: 'Estuarine Alluvium', depthM: 4.2, isReceptor: true },
    ],
    description:
      'Flemish polder PFAS earthworks benchmark (600 m³ corridor spoil) testing EU Soil Monitoring Law mass-balance caps and short/long-chain copula exceedance.',
  },
  site_thames_pah: {
    id: 'site_thames_pah',
    code: 'BM-06',
    name: 'Lower Thames Gasworks Coal Tar',
    country: 'United Kingdom',
    continent: 'Europe',
    lon: -0.01,
    lat: 51.51,
    defaultJurisdiction: 'uk_ea',
    analyte: 'Naphthalene / Benzo[a]pyrene',
    analyteFormula: 'C₁₀H₈ / C₂₀H₁₂',
    gwUnit: 'μg/L',
    soilUnit: 'mg/kg',
    cvarScaleFactor: 6.5,
    cvarUnit: 'mg/kg',
    sourceLabels: ['Gasholder Tar Well', 'Purifier Oxide Pit', 'Screened Made-Ground Lot'],
    receptorLabels: ['Lower Lea Estuary', 'Chalk Basal Aquifer', 'Redevelopment Groundworkers'],
    baseGwCriterion: 2.0,
    baseSoilCriterion: 5.0,
    baseLor: 0.25,
    groundTruth: {
      truePostSmnAtt: -0.62,
      seepageVelocityMYr: 17.5,
      hydraulicBearingDeg: -6,
      longitudinalDispersivityM: 14.5,
      transverseDispersivityM: 4.0,
      decayRateYr: 0.068,
      sourceX: 76,
      sourceY: 126,
      sourceStrength: 88.0,
      stockpileVolumeM3: 520,
      stockpileMeanConc: 11.4,
      stockpileCv: 0.56,
      medianArrivalYrBaseline: 21.1,
    },
    wells: [
      { id: 'MW-01', label: 'Gasholder Base 1', x: 66, y: 110, aquiferUnit: 'Made Ground', depthM: 4.8 },
      { id: 'MW-02', label: 'Tar Tank Sump', x: 88, y: 132, aquiferUnit: 'River Terrace Gravel', depthM: 7.4 },
      { id: 'MW-03', label: 'Oxide Box Trench', x: 116, y: 154, aquiferUnit: 'Alluvium / Peat', depthM: 6.0 },
      { id: 'MW-04', label: 'Mid-Gravel Axis', x: 154, y: 122, aquiferUnit: 'River Terrace Gravel', depthM: 8.2 },
      { id: 'MW-05', label: 'North Wharf', x: 148, y: 70, aquiferUnit: 'River Terrace Gravel', depthM: 7.9 },
      { id: 'MW-06', label: 'South Sewer Line', x: 172, y: 178, aquiferUnit: 'Made Ground', depthM: 4.2 },
      { id: 'MW-07', label: 'Deep Chalk Sentinel', x: 210, y: 118, aquiferUnit: 'Upper Chalk', depthM: 22.5 },
      { id: 'MW-08', label: 'Up-Gradient Ref', x: 26, y: 128, aquiferUnit: 'River Terrace Gravel', depthM: 7.1 },
      { id: 'MW-09', label: 'North Boundary', x: 254, y: 82, aquiferUnit: 'River Terrace Gravel', depthM: 7.6 },
      { id: 'MW-10', label: 'DoWCoP Hub Gate', x: 280, y: 116, aquiferUnit: 'River Terrace Gravel', depthM: 8.0 },
      { id: 'MW-11', label: 'South Embankment', x: 260, y: 192, aquiferUnit: 'Alluvium / Clay', depthM: 5.5 },
      { id: 'MW-12', label: 'Tidal Lea Receptor', x: 328, y: 112, aquiferUnit: 'River Terrace Gravel', depthM: 6.4, isReceptor: true },
    ],
    description:
      'Historic London gasworks brownfield over River Terrace Gravels and Chalk, benchmarked against UK Part 2A / CL:AIRE DoWCoP Materials Management reuse.',
  },
  site_tokyo_tce: {
    id: 'site_tokyo_tce',
    code: 'BM-07',
    name: 'Tokyo Bay Chlorinated Solvent Site',
    country: 'Japan',
    continent: 'Asia',
    lon: 139.77,
    lat: 35.55,
    defaultJurisdiction: 'jp_scc',
    analyte: 'TCE / PCE / Vinyl Chloride',
    analyteFormula: 'C₂HCl₃ / C₂Cl₄',
    gwUnit: 'μg/L',
    soilUnit: 'mg/kg',
    cvarScaleFactor: 0.85,
    cvarUnit: 'mg/kg',
    sourceLabels: ['Degreasing DNAPL Pit', 'Solvent Recovery Drain', 'Excavated Silt Lot'],
    receptorLabels: ['Bayfront Canal Seep', 'Confined Sand Aquifer', 'Sub-Slab Vapor Receptor'],
    baseGwCriterion: 10.0,
    baseSoilCriterion: 0.03,
    baseLor: 0.5,
    groundTruth: {
      truePostSmnAtt: -0.66,
      seepageVelocityMYr: 24.5,
      hydraulicBearingDeg: 12,
      longitudinalDispersivityM: 19.5,
      transverseDispersivityM: 4.8,
      decayRateYr: 0.052,
      sourceX: 70,
      sourceY: 114,
      sourceStrength: 290.0,
      stockpileVolumeM3: 540,
      stockpileMeanConc: 0.068,
      stockpileCv: 0.69,
      medianArrivalYrBaseline: 15.8,
    },
    wells: [
      { id: 'MW-01', label: 'Degreaser Bay N', x: 62, y: 94, aquiferUnit: 'Reclaimed Fill', depthM: 5.2 },
      { id: 'MW-02', label: 'DNAPL Core Sump', x: 84, y: 118, aquiferUnit: 'Yurakucho Sand', depthM: 9.8 },
      { id: 'MW-03', label: 'Aquitard Pinch', x: 114, y: 146, aquiferUnit: 'Marine Clay', depthM: 14.5 },
      { id: 'MW-04', label: 'Mid-Plume Axis', x: 150, y: 122, aquiferUnit: 'Yurakucho Sand', depthM: 10.4 },
      { id: 'MW-05', label: 'North Industrial Lot', x: 144, y: 66, aquiferUnit: 'Yurakucho Sand', depthM: 9.6 },
      { id: 'MW-06', label: 'Utility Culvert', x: 168, y: 178, aquiferUnit: 'Reclaimed Fill', depthM: 4.6 },
      { id: 'MW-07', label: 'Deep Sand Well', x: 206, y: 130, aquiferUnit: 'Tokyo Gravel Layer', depthM: 19.2 },
      { id: 'MW-08', label: 'Inland Control', x: 26, y: 116, aquiferUnit: 'Yurakucho Sand', depthM: 9.0 },
      { id: 'MW-09', label: 'North Quay', x: 250, y: 88, aquiferUnit: 'Yurakucho Sand', depthM: 8.8 },
      { id: 'MW-10', label: 'SCCA Boundary Bore', x: 276, y: 144, aquiferUnit: 'Yurakucho Sand', depthM: 9.4 },
      { id: 'MW-11', label: 'South Revetment', x: 258, y: 200, aquiferUnit: 'Marine Clay', depthM: 11.2 },
      { id: 'MW-12', label: 'Bay Canal Receptor', x: 326, y: 156, aquiferUnit: 'Reclaimed Fill', depthM: 5.8, isReceptor: true },
    ],
    description:
      'Industrial reclaimed-land TCE/PCE DNAPL plume along Tokyo Bay under Japan SCCA strict anti-dilution rules with anaerobic dechlorination to vinyl chloride.',
  },
  site_witwatersrand_amd: {
    id: 'site_witwatersrand_amd',
    code: 'BM-08',
    name: 'Witwatersrand AMD Tailings Basin',
    country: 'South Africa',
    continent: 'Africa',
    lon: 28.05,
    lat: -26.20,
    defaultJurisdiction: 'za_nemwa',
    analyte: 'Dissolved U / As / Cr(VI)',
    analyteFormula: 'UO₂²⁺ / AsO₄³⁻ / CrO₄²⁻',
    gwUnit: 'μg/L',
    soilUnit: 'mg/kg',
    cvarScaleFactor: 19.5,
    cvarUnit: 'mg/kg',
    sourceLabels: ['Gold Tailings Storage', 'Acid Toe Seepage Dam', 'Reclaimed Slimes Lot'],
    receptorLabels: ['Dolomite Karst Aquifer', 'Blesbokspruit Wetland', 'Peri-Urban Community'],
    baseGwCriterion: 15.0,
    baseSoilCriterion: 120.0,
    baseLor: 1.5,
    groundTruth: {
      truePostSmnAtt: -0.39,
      seepageVelocityMYr: 16.0,
      hydraulicBearingDeg: -14,
      longitudinalDispersivityM: 15.5,
      transverseDispersivityM: 4.4,
      decayRateYr: 0.022,
      sourceX: 78,
      sourceY: 138,
      sourceStrength: 510.0,
      stockpileVolumeM3: 1200,
      stockpileMeanConc: 168.0,
      stockpileCv: 0.52,
      medianArrivalYrBaseline: 22.8,
    },
    wells: [
      { id: 'MW-01', label: 'Tailings Foot West', x: 66, y: 148, aquiferUnit: 'Weathered Quartzite', depthM: 8.5 },
      { id: 'MW-02', label: 'Toe Drain Core', x: 92, y: 128, aquiferUnit: 'Weathered Quartzite', depthM: 9.2 },
      { id: 'MW-03', label: 'Pyrite Sump', x: 118, y: 164, aquiferUnit: 'Fractured Dolomite', depthM: 15.4 },
      { id: 'MW-04', label: 'Mid-Karst Axis', x: 156, y: 124, aquiferUnit: 'Fractured Dolomite', depthM: 18.0 },
      { id: 'MW-05', label: 'North Ridge', x: 150, y: 74, aquiferUnit: 'Quartzite', depthM: 14.2 },
      { id: 'MW-06', label: 'Seepage Canal', x: 174, y: 184, aquiferUnit: 'Alluvial Silt', depthM: 6.4 },
      { id: 'MW-07', label: 'Karst Conduit', x: 212, y: 112, aquiferUnit: 'Fractured Dolomite', depthM: 21.6 },
      { id: 'MW-08', label: 'Background Control', x: 28, y: 140, aquiferUnit: 'Quartzite', depthM: 13.5 },
      { id: 'MW-09', label: 'North Perimeter', x: 256, y: 80, aquiferUnit: 'Fractured Dolomite', depthM: 17.8 },
      { id: 'MW-10', label: 'NEM:WA Gate Bore', x: 282, y: 106, aquiferUnit: 'Fractured Dolomite', depthM: 19.0 },
      { id: 'MW-11', label: 'South Buffer', x: 262, y: 194, aquiferUnit: 'Alluvial Clay', depthM: 9.8 },
      { id: 'MW-12', label: 'Wetland / Karst Bore', x: 328, y: 94, aquiferUnit: 'Fractured Dolomite', depthM: 16.5, isReceptor: true },
    ],
    description:
      'High-volume (1,200 m³) Witwatersrand acid mine drainage tailings benchmark featuring low-pH metal/radionuclide mobilization into karstic dolomite.',
  },
  site_cubatao_pah: {
    id: 'site_cubatao_pah',
    code: 'BM-09',
    name: 'Cubatão Petrochemical Estuary',
    country: 'Brazil',
    continent: 'South America',
    lon: -46.42,
    lat: -23.89,
    defaultJurisdiction: 'us_epa',
    analyte: 'Benzo[a]pyrene / Hg',
    analyteFormula: 'C₂₀H₁₂ / Hg²⁺',
    gwUnit: 'μg/L',
    soilUnit: 'mg/kg',
    cvarScaleFactor: 4.2,
    cvarUnit: 'mg/kg',
    sourceLabels: ['Chlor-Alkali Sludge Pit', 'Petrochemical Tank Farm', 'Dredged Mangrove Spoil'],
    receptorLabels: ['Santos Mangrove Estuary', 'Shallow Coastal Wells', 'Port Maintenance Crew'],
    baseGwCriterion: 0.7,
    baseSoilCriterion: 3.5,
    baseLor: 0.15,
    groundTruth: {
      truePostSmnAtt: -0.54,
      seepageVelocityMYr: 31.0,
      hydraulicBearingDeg: 16,
      longitudinalDispersivityM: 23.0,
      transverseDispersivityM: 6.1,
      decayRateYr: 0.038,
      sourceX: 68,
      sourceY: 110,
      sourceStrength: 44.0,
      stockpileVolumeM3: 720,
      stockpileMeanConc: 6.4,
      stockpileCv: 0.61,
      medianArrivalYrBaseline: 11.4,
    },
    wells: [
      { id: 'MW-01', label: 'Sludge Cell North', x: 60, y: 92, aquiferUnit: 'Estuarine Sand', depthM: 4.5 },
      { id: 'MW-02', label: 'Cracker Unit Sump', x: 84, y: 118, aquiferUnit: 'Estuarine Sand', depthM: 5.1 },
      { id: 'MW-03', label: 'Mangrove Clay Lens', x: 114, y: 148, aquiferUnit: 'Organic Clay', depthM: 6.8 },
      { id: 'MW-04', label: 'Mid-Plume Axis', x: 150, y: 124, aquiferUnit: 'Estuarine Sand', depthM: 5.8 },
      { id: 'MW-05', label: 'Serra Foothill Bore', x: 144, y: 66, aquiferUnit: 'Colluvial Sand', depthM: 8.2 },
      { id: 'MW-06', label: 'Storm Drain Trench', x: 168, y: 178, aquiferUnit: 'Fill / Silt', depthM: 3.8 },
      { id: 'MW-07', label: 'Transition Sand', x: 206, y: 134, aquiferUnit: 'Estuarine Sand', depthM: 6.2 },
      { id: 'MW-08', label: 'Up-Gradient Ref', x: 24, y: 112, aquiferUnit: 'Colluvial Sand', depthM: 7.4 },
      { id: 'MW-09', label: 'North Channel', x: 250, y: 88, aquiferUnit: 'Estuarine Sand', depthM: 5.6 },
      { id: 'MW-10', label: 'CETESB Sentinel', x: 276, y: 148, aquiferUnit: 'Estuarine Sand', depthM: 5.2 },
      { id: 'MW-11', label: 'South Mangrove Edge', x: 258, y: 202, aquiferUnit: 'Organic Clay', depthM: 4.9 },
      { id: 'MW-12', label: 'Santos Estuary Seep', x: 328, y: 162, aquiferUnit: 'Tidal Sand', depthM: 3.4, isReceptor: true },
    ],
    description:
      'High-recharge tropical petrochemical and chlor-alkali estuary in São Paulo with rapid monsoon-driven advection (31 m/yr) toward mangrove receptors.',
  },
};

export interface ParquetContract {
  artifact: string;
  layer: string;
  producer: string;
  consumers: string[];
  responsibility: string;
  rowGrain: string;
  columns: { name: string; type: string; nullable: boolean; desc: string }[];
}

export const PARQUET_CONTRACTS: ParquetContract[] = [
  {
    artifact: 'site_samples.parquet',
    layer: '01. Ingestion & Harmonization',
    producer: 'Python (polars / pyarrow)',
    consumers: ['Stata', 'R', 'Python'],
    responsibility: 'NATA EDWizard/lab CSV parsers, unit normalization (μg/L, mg/kg), LOR flags, and HIL/EIL/PFAS NEMP tagging.',
    rowGrain: '1 row per (site_id, well_id, round_t, analyte_cas)',
    columns: [
      { name: 'site_id', type: 'string', nullable: false, desc: 'Immutable site registry identifier' },
      { name: 'well_id', type: 'string', nullable: false, desc: 'Monitoring bore / stockpile lot ID' },
      { name: 'round_t', type: 'int32', nullable: false, desc: 'Sampling round index (quarterly)' },
      { name: 'conc_norm', type: 'float64', nullable: false, desc: 'Normalized value (LOR if censored)' },
      { name: 'lor_limit', type: 'float64', nullable: false, desc: 'Laboratory limit of reporting' },
      { name: 'is_left_censored', type: 'bool', nullable: false, desc: 'True when result < LOR' },
      { name: 'lab_turnaround_days', type: 'int16', nullable: true, desc: 'Instrumental variable for reporting lag' },
    ],
  },
  {
    artifact: 'criteria_lookup.parquet',
    layer: '01. Ingestion & Harmonization',
    producer: 'Python (Rule Graph Compiler)',
    consumers: ['Stata', 'R', 'Python'],
    responsibility: 'Parameterized Regulatory Rule Graph across Tasmania EMPCA, US EPA, EU WFD, and NSW CLM.',
    rowGrain: '1 row per (jurisdiction_id, analyte_cas, media_class)',
    columns: [
      { name: 'jurisdiction_id', type: 'string', nullable: false, desc: 'Regulatory regime key' },
      { name: 'threshold_val', type: 'float64', nullable: false, desc: 'Statutory HIL / EIL / MCL criterion' },
      { name: 'blending_legal', type: 'bool', nullable: false, desc: 'Mass-balance blending legality flag' },
      { name: 'review_horizon_yr', type: 'int16', nullable: false, desc: 'Mandatory stewardship audit cycle' },
      { name: 'penalty_phi_aud', type: 'float64', nullable: false, desc: 'Statutory clawback penalty parameter' },
    ],
  },
  {
    artifact: 'smn_effects.parquet',
    layer: '02. Causal & Compliance Econometrics',
    producer: 'Stata (xttobit / eventstudyinteract) + R (did / fixest)',
    consumers: ['Python', 'Reporting'],
    responsibility: 'Censored staggered DiD dynamic ATT(k), control-function residuals, and cross-engine parity checks.',
    rowGrain: '1 row per (estimator, event_time_k)',
    columns: [
      { name: 'estimator', type: 'string', nullable: false, desc: 'tobit_cf_did | twfe_raw | naive_half_lor' },
      { name: 'event_time_k', type: 'int16', nullable: false, desc: 'Quarters relative to notice G_i' },
      { name: 'tau_hat', type: 'float64', nullable: false, desc: 'Estimated log-concentration effect' },
      { name: 'se_cluster', type: 'float64', nullable: false, desc: 'Site-clustered / bootstrap SE' },
      { name: 'first_stage_f', type: 'float64', nullable: true, desc: 'Kleibergen-Paap instrument F-stat' },
    ],
  },
  {
    artifact: 'plume_draws.parquet',
    layer: '03. Spatial & CSM Inference',
    producer: 'R (inlabru / fmesher) + Python (JAX / PyMC)',
    consumers: ['Python', 'Digital Twin'],
    responsibility: 'Posterior predictive draws from Advection-Dispersion Prior SPDE with Tobit-Bernoulli hurdle likelihood.',
    rowGrain: '1 row per (grid_cell_id, round_t, posterior_draw)',
    columns: [
      { name: 'easting_m', type: 'float32', nullable: false, desc: 'Local site grid Easting (m)' },
      { name: 'northing_m', type: 'float32', nullable: false, desc: 'Local site grid Northing (m)' },
      { name: 'u_mean', type: 'float64', nullable: false, desc: 'Posterior mean concentration' },
      { name: 'u_sd', type: 'float64', nullable: false, desc: 'Calibrated posterior SD' },
      { name: 'p_exceed_crit', type: 'float32', nullable: false, desc: 'Pr(u(s,t) >= C_crit)' },
    ],
  },
  {
    artifact: 'csm_posteriors.parquet',
    layer: '03. Spatial & CSM Inference',
    producer: 'Python (NumPyro / Graph-VI) + R',
    consumers: ['Digital Twin', 'Audit Log'],
    responsibility: 'Updated SPR DAG edge posteriors, exact Shapley-SPR pathway attributions, and dormancy breach flags.',
    rowGrain: '1 row per (round_t, edge_src, edge_dst)',
    columns: [
      { name: 'edge_id', type: 'string', nullable: false, desc: 'Directed SPR edge identifier' },
      { name: 'posterior_weight', type: 'float64', nullable: false, desc: 'Updated activation probability [0,1]' },
      { name: 'shapley_share', type: 'float64', nullable: false, desc: 'Shapley-SPR receptor risk share' },
      { name: 'dormancy_breach', type: 'bool', nullable: false, desc: 'Flag when incomplete linkage activates' },
    ],
  },
  {
    artifact: 'stockpile_plans.parquet',
    layer: '04. Reuse & Digital Twin Engine',
    producer: 'Python (cvxpy / scipy)',
    consumers: ['Certificates', 'Audit Log'],
    responsibility: 'CVaR-optimal stockpile allocations, shadow prices, and mass-balance compliance certificates.',
    rowGrain: '1 row per (stockpile_id, risk_gamma, destination_r)',
    columns: [
      { name: 'destination_r', type: 'string', nullable: false, desc: 'clean_fill | reuse | containment | landfill' },
      { name: 'alloc_m3', type: 'float64', nullable: false, desc: 'Optimal allocated volume x_{m,r}' },
      { name: 'shadow_price_aud', type: 'float64', nullable: false, desc: 'Dual variable marginal value ($/m³)' },
      { name: 'cvar_tail_aud', type: 'float64', nullable: false, desc: 'CVaR_{1-alpha} liability contribution' },
    ],
  },
  {
    artifact: 'pareto_frontier.parquet',
    layer: '04. Reuse & Digital Twin Engine',
    producer: 'Python (scipy.optimize.linprog / HiGHS)',
    consumers: ['R (ggplot2 / patchwork)', 'Stata (plot_pareto_frontier.do)', 'pytest'],
    responsibility: 'Multi-regime LOR censoring sensitivity Pareto frontier with Tobit-lognormal CVaR, dual shadow prices, and knee flags.',
    rowGrain: '1 row per (censoring_regime, gamma)',
    columns: [
      { name: 'censoring_regime', type: 'string', nullable: false, desc: 'baseline_lor | lor_1.5x | lor_2.0x' },
      { name: 'censoring_rate', type: 'float64', nullable: false, desc: 'Empirical non-detect share in [0, 1]' },
      { name: 'gamma', type: 'float64', nullable: false, desc: 'Risk-aversion / shadow-liability weight' },
      { name: 'direct_cost_aud', type: 'float64', nullable: false, desc: 'Direct haulage, treatment & gate cost' },
      { name: 'cvar_95_aud', type: 'float64', nullable: false, desc: 'Rockafellar-Uryasev 95% CVaR tail liability' },
      { name: 'shadow_price_beneficial_reuse', type: 'float64', nullable: true, desc: 'Dual multiplier on blending cap (AUD/m³ per μg/kg)' },
      { name: 'is_knee', type: 'bool', nullable: false, desc: 'Pareto knee indicator (max normalized distance)' },
    ],
  },
  {
    artifact: 'scenario_curves.parquet',
    layer: '04. Reuse & Digital Twin Engine',
    producer: 'Python (POD-Galerkin / FNO Surrogate)',
    consumers: ['Stewardship Review'],
    responsibility: '50-year counterfactual receptor curves, first-passage arrival distributions, and 5-year review scores.',
    rowGrain: '1 row per (scenario_id, year_t)',
    columns: [
      { name: 'year_t', type: 'int16', nullable: false, desc: 'Stewardship year [0..50]' },
      { name: 'c_p50', type: 'float64', nullable: false, desc: 'Median receptor concentration' },
      { name: 'c_p90', type: 'float64', nullable: false, desc: '90th percentile upper bound' },
      { name: 'p_first_passage', type: 'float64', nullable: false, desc: 'Pr(T_arrive <= year_t)' },
      { name: 'stewardship_risk', type: 'float64', nullable: false, desc: 'Composite hazard x velocity score' },
    ],
  },
];

export const MAKEFILE_CONTENT = `SHELL := /bin/bash
.DEFAULT_GOAL := all

# Configurable toolchains (override on CLI, e.g. make STATA=stata-mp CONFIG_YAML=config/site_regime.yaml)
PYTHON      ?= python3
PYTEST      ?= pytest
RSCRIPT     ?= Rscript
STATA       ?= stata-se
CONFIG_YAML ?= config/telluris_cvar.yaml

# Source files
PY_SOLVER   := src/python/telluris_cvar_pareto.py
PY_SENS     := src/python/telluris_cvar_sensitivity.py
PY_TESTS    := tests/test_telluris_cvar_pareto.py
PY_DEPS     := $(PY_SOLVER) $(PY_SENS) $(CONFIG_YAML)
R_SCRIPT    := src/r/plot_pareto_frontier.R
STATA_DO    := src/stata/plot_pareto_frontier.do

# Output artifacts
PARQUET_OUT := outputs/pareto_frontier.parquet
CSV_OUT     := outputs/pareto_frontier.csv
R_PDF       := figures/fig_telluris_cvar_pareto.pdf
R_PNG       := figures/fig_telluris_cvar_pareto.png
R_TEX       := tables/tab_telluris_pareto.tex
STATA_PDF   := figures/fig_stata_cvar_pareto_panels.pdf
STATA_TEX   := tables/tab_stata_pareto.tex

.PHONY: all export test r-plot stata-plot figures clean help

all: test figures

## export: Generate multi-regime censoring-rate Pareto Parquet & CSV contracts from YAML config
export: $(PARQUET_OUT)

$(PARQUET_OUT): $(PY_DEPS)
	@mkdir -p outputs figures tables
	PYTHONPATH=src/python $(PYTHON) $(PY_SENS) --config $(CONFIG_YAML) --out-dir outputs

## test: Run pytest mass-balance, knee-uniqueness, and per-regime monotonicity checks
test: $(PY_SOLVER) $(PY_SENS) $(PY_TESTS)
	PYTHONPATH=src/python $(PYTEST) -v $(PY_TESTS)

## figures: Build both R facet plots and Stata combined Pareto graphs
figures: r-plot stata-plot

## r-plot: Generate R ggplot2/patchwork facet figure and LaTeX table
r-plot: $(R_PDF)

$(R_PDF): $(PARQUET_OUT) $(R_SCRIPT)
	@mkdir -p figures tables
	$(RSCRIPT) $(R_SCRIPT)

## stata-plot: Generate Stata combined censoring-panel graph and LaTeX table
stata-plot: $(STATA_PDF)

$(STATA_PDF): $(PARQUET_OUT) $(STATA_DO)
	@mkdir -p figures tables
	$(STATA) -b do $(STATA_DO)
	@test -f plot_pareto_frontier.log && mv plot_pareto_frontier.log figures/_stata_plot.log || true

## clean: Remove generated Parquet/CSV outputs, temporary regime dirs, figures, and tables
clean:
	rm -rf outputs/_tmp_regimes $(PARQUET_OUT) $(CSV_OUT) $(R_PDF) $(R_PNG) $(R_TEX) $(STATA_PDF) $(STATA_TEX) figures/_stata_plot.log figures/_pareto_tmp.dta

## help: Show available targets
help:
	@grep -E '^## ' $(MAKEFILE_LIST) | sed 's/^## /make /'`;

export const POLYGLOT_SNIPPETS = {
  yaml: `# config/telluris_cvar.yaml — Validated Telluris CLM Stockpile & EMPCA/NEMP Schema
schema_version: 1
jurisdiction:
  framework: "EMPCA_TAS_PFAS_NEMP"
  currency: "AUD"

solver:
  alpha: 0.95
  gamma_zero_included: true
  gamma_min: 0.05
  gamma_max: 5.0
  gamma_steps: 14
  n_scenarios: 500
  seed: 42
  out_dir: "outputs"

destinations:
  - name: "beneficial_reuse"
    threshold_ug_kg: 5.0
    blend_cap_ug_kg: 5.0
    clawback_rate_aud_m3: 18.0
  - name: "encapsulated_fill"
    threshold_ug_kg: 15.0
    blend_cap_ug_kg: 15.0
    clawback_rate_aud_m3: 6.5
  - name: "landfill"
    threshold_ug_kg: null        # null -> np.inf (unbounded disposal ceiling)
    blend_cap_ug_kg: null        # null -> no blending mass-balance cap
    clawback_rate_aud_m3: 0.0

lor_multipliers:
  baseline_lor: 1.0
  lor_1.5x: 1.5
  lor_2.0x: 2.0

stockpile:
  sub_lots:
    - id: "L1_upper_bench"
      volume_m3: 100.0
      direct_cost_aud_m3: [42.0, 75.0, 165.0]
      eligibility: [1, 1, 1]
      samples:
        obs: [1.0, 1.0, 2.0, 1.6, 2.4, 1.5]
        lor: [1.0, 1.0, 2.0, 1.0, 1.0, 1.5]
        detected: [0, 0, 0, 1, 1, 0]
    - id: "L2_mid_stockpile"
      volume_m3: 100.0
      direct_cost_aud_m3: [58.0, 88.0, 170.0]
      eligibility: [1, 1, 1]
      samples:
        obs: [2.0, 4.8, 6.2, 5.5, 9.1, 2.0]
        lor: [2.0, 1.0, 1.0, 1.0, 1.0, 2.0]
        detected: [0, 1, 1, 1, 1, 0]
    - id: "L3_drainage_base"
      volume_m3: 100.0
      direct_cost_aud_m3: [115.0, 118.0, 185.0]
      eligibility: [0, 1, 1]
      samples:
        obs: [12.4, 18.0, 24.5, 16.2, 28.0]
        lor: [1.0, 1.0, 1.0, 1.0, 1.0]
        detected: [1, 1, 1, 1, 1]

  base_risk_aud_m3:
    - [4.0, 2.0, 1.0]
    - [10.0, 5.0, 1.5]
    - [40.0, 14.0, 2.0]`,

  sensitivity: `# src/python/telluris_cvar_sensitivity.py — YAML-Driven CLI & Multi-Regime Exporter
from __future__ import annotations

import argparse
from pathlib import Path
import numpy as np
import pandas as pd
import yaml

from telluris_cvar_pareto import compute_pareto_frontier


def _apply_lor_multiplier(lot_samples: list[dict], lor_mult: float) -> tuple[list[dict], float]:
    """Scales LORs by lor_mult, re-flags non-detects, and returns empirical censoring rate."""
    scaled_lots, total_obs, total_censored = [], 0, 0
    for lot in lot_samples:
        obs = np.asarray(lot["obs"], dtype=float)
        lor = np.asarray(lot["lor"], dtype=float) * float(lor_mult)
        det = np.asarray(lot["detected"], dtype=bool).copy()
        still_detected = det & (obs > lor)
        censored_mask = ~still_detected
        obs_out = np.where(censored_mask, lor, obs)
        total_obs += obs.size
        total_censored += int(np.sum(censored_mask))
        scaled_lots.append({"obs": obs_out, "lor": lor, "detected": still_detected.astype(int)})
    return scaled_lots, float(total_censored / max(total_obs, 1))


def load_sensitivity_config(config_path: str | Path) -> dict:
    """Loads and validates the Telluris CLM YAML configuration."""
    path = Path(config_path)
    if not path.exists():
        raise FileNotFoundError(f"YAML config not found: {path}")
    with path.open("r", encoding="utf-8") as fh:
        cfg = yaml.safe_load(fh)
    destinations = cfg.get("destinations") or []
    stockpile = cfg.get("stockpile") or {}
    sub_lots = stockpile.get("sub_lots") or []
    lor_mults = cfg.get("lor_multipliers") or {}
    B, R = len(sub_lots), len(destinations)
    dest_names = [str(d["name"]) for d in destinations]
    dest_thresholds = np.array(
        [np.inf if d.get("threshold_ug_kg") is None else float(d["threshold_ug_kg"]) for d in destinations],
        dtype=float,
    )
    clawback_rate = np.array([float(d.get("clawback_rate_aud_m3", 0.0)) for d in destinations], dtype=float)
    blend_caps = {
        idx: float(d["blend_cap_ug_kg"])
        for idx, d in enumerate(destinations)
        if d.get("blend_cap_ug_kg") is not None
    }
    volumes = np.array([float(lot["volume_m3"]) for lot in sub_lots], dtype=float)
    direct_cost = np.array([lot["direct_cost_aud_m3"] for lot in sub_lots], dtype=float)
    eligibility = np.array([lot["eligibility"] for lot in sub_lots], dtype=int)
    base_risk = np.array(stockpile["base_risk_aud_m3"], dtype=float)
    assert direct_cost.shape == (B, R) and eligibility.shape == (B, R) and base_risk.shape == (B, R)
    lot_samples = [
        {
            "obs": np.asarray(lot["samples"]["obs"], dtype=float),
            "lor": np.asarray(lot["samples"]["lor"], dtype=float),
            "detected": np.asarray(lot["samples"]["detected"], dtype=int),
        }
        for lot in sub_lots
    ]
    solver = cfg.get("solver", {})
    grid = np.geomspace(float(solver.get("gamma_min", 0.05)), float(solver.get("gamma_max", 5.0)), int(solver.get("gamma_steps", 14)))
    gammas = np.concatenate([[0.0], grid]) if bool(solver.get("gamma_zero_included", True)) else grid
    return {
        "volumes": volumes, "lot_samples": lot_samples, "direct_cost": direct_cost,
        "eligibility": eligibility, "dest_names": dest_names, "dest_thresholds": dest_thresholds,
        "base_risk": base_risk, "clawback_rate": clawback_rate, "blend_caps": blend_caps,
        "gammas": gammas, "lor_multipliers": {str(k): float(v) for k, v in lor_mults.items()},
        "n_scenarios": int(solver.get("n_scenarios", 500)), "alpha": float(solver.get("alpha", 0.95)),
        "seed": int(solver.get("seed", 42)), "out_dir": str(solver.get("out_dir", "outputs")),
    }


def export_censoring_sensitivity_from_config(
    config_path: str | Path, out_dir: str | None = None, n_scenarios: int | None = None, seed: int | None = None
) -> pd.DataFrame:
    cfg = load_sensitivity_config(config_path)
    target_out = Path(out_dir if out_dir is not None else cfg["out_dir"])
    target_out.mkdir(parents=True, exist_ok=True)
    scenarios = int(n_scenarios if n_scenarios is not None else cfg["n_scenarios"])
    base_seed = int(seed if seed is not None else cfg["seed"])
    panels = []
    for idx, (regime_label, mult) in enumerate(cfg["lor_multipliers"].items()):
        scaled_lots, cens_rate = _apply_lor_multiplier(cfg["lot_samples"], mult)
        df_regime = compute_pareto_frontier(
            volumes=cfg["volumes"], lot_samples=scaled_lots, direct_cost=cfg["direct_cost"],
            eligibility=cfg["eligibility"], dest_names=cfg["dest_names"], dest_thresholds=cfg["dest_thresholds"],
            base_risk=cfg["base_risk"], clawback_rate=cfg["clawback_rate"], blend_caps=cfg["blend_caps"],
            gammas=cfg["gammas"], n_scenarios=scenarios, alpha=cfg["alpha"],
            seed=base_seed + idx * 100, out_dir=str(target_out / "_tmp_regimes"),
        )
        df_regime["lor_multiplier"] = float(mult)
        df_regime["censoring_rate"] = cens_rate
        df_regime["censoring_regime"] = regime_label
        panels.append(df_regime)
    panel_df = pd.concat(panels, ignore_index=True)
    panel_df.to_csv(target_out / "pareto_frontier.csv", index=False)
    try:
        panel_df.to_parquet(target_out / "pareto_frontier.parquet", index=False)
    except ImportError:
        pass
    return panel_df


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Run Telluris CLM Tobit-CVaR censoring sensitivity export from YAML config.")
    parser.add_argument("--config", default="config/telluris_cvar.yaml", help="Path to YAML configuration file")
    parser.add_argument("--out-dir", default=None, help="Override output directory")
    parser.add_argument("--n-scenarios", type=int, default=None, help="Override Tobit-MC draw count")
    parser.add_argument("--seed", type=int, default=None, help="Override base RNG seed")
    return parser


def main(argv: list[str] | None = None) -> None:
    args = build_parser().parse_args(argv)
    df = export_censoring_sensitivity_from_config(
        config_path=args.config, out_dir=args.out_dir, n_scenarios=args.n_scenarios, seed=args.seed
    )
    print(f"Exported {len(df)} Pareto rows across {df['censoring_regime'].nunique()} censoring regimes.")


if __name__ == "__main__":
    main()`,

  python: `# src/python/telluris_cvar_pareto.py — Tobit-Lognormal + Rockafellar-Uryasev LP
import numpy as np
from scipy.optimize import minimize, linprog
from scipy.stats import norm

def fit_tobit_lognormal_posterior(obs, lor, detected, n_draws=500, seed=42):
    rng = np.random.default_rng(seed)
    det_mask = detected.astype(bool)
    log_y = np.log(np.maximum(obs[det_mask], 1e-12))
    log_lor = np.log(np.maximum(lor[~det_mask], 1e-12))

    def neg_log_posterior(theta):
        mu, log_sig = theta
        sig = np.exp(log_sig)
        nlp = -(np.sum(norm.logpdf((log_y - mu) / sig) - log_sig) if log_y.size else 0.0)
        nlp -= (np.sum(norm.logcdf((log_lor - mu) / sig)) if log_lor.size else 0.0)
        nlp -= norm.logpdf(mu, 0.0, 2.5) + norm.logpdf(log_sig, -0.2, 1.0)
        return float(nlp)

    opt = minimize(neg_log_posterior, [0.5, -0.2], method="BFGS")
    cov_hat = opt.hess_inv if isinstance(opt.hess_inv, np.ndarray) else np.eye(2) * 0.1
    param_draws = rng.multivariate_normal(opt.x, 0.5 * (cov_hat + cov_hat.T), size=n_draws)
    return np.exp(param_draws[:, 0] + np.exp(param_draws[:, 1]) * rng.standard_normal(n_draws))

# Rockafellar-Uryasev LP: min sum(c*x) + gamma * sum(eta_r + 1/((1-alpha)*S) * sum(z_{s,r}))
# Solved via scipy.optimize.linprog(..., method="highs") with blending shadow prices -res.ineqlin.marginals`,

  r: `# src/r/plot_pareto_frontier.R — Publication Figure (300 DPI)
library(arrow); library(dplyr); library(ggplot2); library(patchwork); library(scales)

df <- read_parquet("outputs/pareto_frontier.parquet") %>%
  arrange(censoring_rate, gamma) %>%
  group_by(censoring_regime) %>%
  mutate(
    dcost = direct_cost_aud - lag(direct_cost_aud),
    dcvar = cvar_95_aud - lag(cvar_95_aud),
    hedge_ratio = if_else(!is.na(dcost) & dcost > 1e-6, -dcvar / dcost, NA_real_),
    panel_label = sprintf("%s (cens=%.0f%%)", censoring_regime, 100 * censoring_rate)
  ) %>% ungroup()

knee_df <- df %>% filter(is_knee)

p_frontier <- ggplot(df, aes(x = direct_cost_aud, y = cvar_95_aud)) +
  geom_path(linewidth = 0.95, color = "#1d4e89") +
  geom_point(shape = 21, fill = "#ffffff", color = "#1d4e89", stroke = 1.1, size = 2.4) +
  geom_point(data = knee_df, shape = 21, size = 4.2, stroke = 1.3, fill = "#ffffff", color = "#b07d2b") +
  facet_wrap(~ reorder(panel_label, censoring_rate), scales = "free") +
  labs(title = "A. Direct Cost vs. 95% Tail-Liability CVaR Frontier",
       x = "Direct Haulage, Treatment & Disposal Cost (AUD)", y = "95% CVaR (AUD)") +
  theme_classic(base_size = 10.5, base_family = "Georgia") +
  theme(panel.background = element_rect(fill = "#ffffff"),
        plot.background = element_rect(fill = "#ffffff"),
        axis.line = element_line(color = "#94a3b8", linewidth = 0.45),
        panel.grid.major.y = element_line(color = "#e2e8f0", linewidth = 0.35))
ggsave("figures/fig_telluris_cvar_pareto.png", p_frontier, width = 8.4, height = 4.8, dpi = 300, bg = "#ffffff")`,

  stata: `* src/stata/plot_pareto_frontier.do — Parquet Bridge, Multi-Regime Frontier & SMN DiD
version 18.0
python:
import pandas as pd
pd.read_parquet("outputs/pareto_frontier.parquet").to_stata("figures/_pareto_tmp.dta", write_index=False, version=118)
end

use "figures/_pareto_tmp.dta", clear
bysort censoring_regime (gamma): gen d_cost = direct_cost_aud - direct_cost_aud[_n-1]
bysort censoring_regime (gamma): gen d_cvar = cvar_95_aud - cvar_95_aud[_n-1]
gen hedge_ratio = -d_cvar / d_cost if d_cost > 1e-6 & !missing(d_cost)

* Companion Stage-2 Censored Staggered DiD on site notices:
* xttobit log_conc ib(-1).rel_k c.mills_lambda i.round_t, ll(log_lor) vce(bootstrap, reps(500) cluster(site_id))`,

  pytest: `# tests/test_telluris_cvar_pareto.py — Multi-Regime Contract & Invariant Guardrails
from pathlib import Path
import numpy as np
import pandas as pd
import pytest

from telluris_cvar_pareto import fit_tobit_lognormal_posterior
from telluris_cvar_sensitivity import export_censoring_sensitivity_frontier


@pytest.fixture(scope="module")
def sensitivity_panel(tmp_path_factory: pytest.TempPathFactory):
    """Generates a multi-regime 300 m3 PFAS stockpile Pareto panel across LOR multipliers."""
    out_dir = tmp_path_factory.mktemp("telluris_panel")
    volumes = np.array([100.0, 100.0, 100.0], dtype=float)
    dest_names = ["beneficial_reuse", "encapsulated_fill", "landfill"]
    lot_samples = [
        {"obs": [1.0, 1.0, 2.0, 1.6, 2.4, 1.5], "lor": [1.0, 1.0, 2.0, 1.0, 1.0, 1.5], "detected": [0, 0, 0, 1, 1, 0]},
        {"obs": [2.0, 4.8, 6.2, 5.5, 9.1, 2.0], "lor": [2.0, 1.0, 1.0, 1.0, 1.0, 2.0], "detected": [0, 1, 1, 1, 1, 0]},
        {"obs": [12.4, 18.0, 24.5, 16.2, 28.0], "lor": [1.0, 1.0, 1.0, 1.0, 1.0], "detected": [1, 1, 1, 1, 1]},
    ]
    direct_cost = np.array([[42.0, 75.0, 165.0], [58.0, 88.0, 170.0], [115.0, 118.0, 185.0]])
    eligibility = np.array([[1, 1, 1], [1, 1, 1], [0, 1, 1]])
    dest_thresholds = np.array([5.0, 15.0, np.inf])
    base_risk = np.array([[4.0, 2.0, 1.0], [10.0, 5.0, 1.5], [40.0, 14.0, 2.0]])
    clawback_rate = np.array([18.0, 6.5, 0.0])
    gammas = np.concatenate([[0.0], np.geomspace(0.05, 5.0, 10)])
    lor_multipliers = {"baseline_lor": 1.0, "lor_1.5x": 1.5, "lor_2.0x": 2.0}

    df = export_censoring_sensitivity_frontier(
        volumes=volumes, lot_samples=lot_samples, direct_cost=direct_cost, eligibility=eligibility,
        dest_names=dest_names, dest_thresholds=dest_thresholds, base_risk=base_risk,
        clawback_rate=clawback_rate, blend_caps={0: 5.0, 1: 15.0}, gammas=gammas,
        lor_multipliers=lor_multipliers, n_scenarios=250, alpha=0.95, seed=42, out_dir=str(out_dir),
    )
    return df, volumes.sum(), dest_names, out_dir


def test_panel_schema_and_censoring_rates(sensitivity_panel):
    df, _, _, out_dir = sensitivity_panel
    required_cols = {"censoring_regime", "censoring_rate", "gamma", "direct_cost_aud", "cvar_95_aud", "is_knee"}
    assert required_cols.issubset(df.columns)
    regime_rates = df.groupby("censoring_regime", sort=False)["censoring_rate"].agg(["nunique", "mean"])
    assert (regime_rates["nunique"] == 1).all()
    ordered_rates = df[["censoring_regime", "lor_multiplier", "censoring_rate"]].drop_duplicates().sort_values("lor_multiplier")["censoring_rate"].to_numpy()
    assert np.all(np.diff(ordered_rates) >= -1e-12)
    assert (out_dir / "pareto_frontier.csv").exists()


@pytest.mark.parametrize("regime", ["baseline_lor", "lor_1.5x", "lor_2.0x"])
def test_volume_conservation_within_regime(sensitivity_panel, regime: str):
    df, total_volume, dest_names, _ = sensitivity_panel
    panel = df[df["censoring_regime"] == regime]
    vol_cols = [f"vol_{name}_m3" for name in dest_names]
    assert (panel[vol_cols].to_numpy() >= -1e-7).all()
    np.testing.assert_allclose(panel[vol_cols].sum(axis=1).to_numpy(), total_volume, rtol=1e-6, atol=1e-5)


@pytest.mark.parametrize("regime", ["baseline_lor", "lor_1.5x", "lor_2.0x"])
def test_pareto_monotonicity_within_regime(sensitivity_panel, regime: str):
    df, _, _, _ = sensitivity_panel
    panel = df[df["censoring_regime"] == regime].sort_values("gamma").reset_index(drop=True)
    tol = 1e-4
    assert np.all(np.diff(panel["direct_cost_aud"].to_numpy()) >= -tol * max(1.0, panel["direct_cost_aud"].max()))
    assert np.all(np.diff(panel["cvar_95_aud"].to_numpy()) <= tol * max(1.0, panel["cvar_95_aud"].max()))


@pytest.mark.parametrize("regime", ["baseline_lor", "lor_1.5x", "lor_2.0x"])
def test_single_knee_point_within_regime(sensitivity_panel, regime: str):
    df, _, _, _ = sensitivity_panel
    assert int(df[df["censoring_regime"] == regime]["is_knee"].sum()) == 1


def test_tobit_posterior_handles_all_non_detects():
    fit = fit_tobit_lognormal_posterior(
        obs=np.array([1.0, 1.0, 2.0, 1.5]), lor=np.array([1.0, 1.0, 2.0, 1.5]),
        detected=np.array([0, 0, 0, 0]), n_draws=200, seed=7,
    )
    assert np.all(np.isfinite(fit["conc_draws"])) and np.all(fit["conc_draws"] > 0.0)
    assert fit["p95"] >= fit["posterior_mean"]`,
};

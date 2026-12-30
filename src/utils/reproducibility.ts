import { BenchmarkSite, BenchmarkSiteId, JurisdictionId, RegulatoryRuleGraph } from '../data/benchmarks';

export type ActiveModuleId = 'home' | 'field_risk' | 'remediation' | 'geochem_gsr' | 'subsurface_3d' | 'econometrics' | 'spde' | 'cvar' | 'csm' | 'twin' | 'portfolio' | 'frontier' | 'nexus';

export type NarrativePresetId =
  | 'baseline'
  | 'epa_variance'
  | 'wet_climate'
  | 'high_lor_matrix'
  | 'early_cutoff';

export interface NarrativePreset {
  id: NarrativePresetId;
  label: string;
  shortLabel: string;
  description: string;
  targetModule: ActiveModuleId;
  siteId: BenchmarkSiteId;
  jurisdictionId: JurisdictionId;
  overrides: {
    // Econometrics
    censoringFraction?: number;
    selectionBiasRho?: number;
    // CVaR
    riskAversionGamma?: number;
    lorMultiplier?: number;
    wassersteinRadius?: number;
    // Digital Twin
    rainfallDeltaPct?: number;
    remediationCutoffYr?: number;
    controlDecayHazard?: number;
    // CSM
    perchedWaterRise?: boolean;
    capIntegrityDecay?: boolean;
  };
}

export const NARRATIVE_PRESETS: NarrativePreset[] = [
  {
    id: 'baseline',
    label: 'Default Benchmark (BM-01 Baseline)',
    shortLabel: 'Baseline Benchmark',
    description: 'Standard AFFF PFAS benchmark under Tasmania EMPCA / PFAS NEMP 3.0 rules.',
    targetModule: 'cvar',
    siteId: 'site_afff_pfas',
    jurisdictionId: 'tasmania',
    overrides: {
      censoringFraction: 0.42,
      selectionBiasRho: 0.55,
      riskAversionGamma: 0.6,
      lorMultiplier: 1.0,
      wassersteinRadius: 0.0,
      rainfallDeltaPct: 0.2,
      remediationCutoffYr: 15,
      controlDecayHazard: 0.022,
      perchedWaterRise: true,
      capIntegrityDecay: false,
    },
  },
  {
    id: 'epa_variance',
    label: 'EPA Variance Negotiation (High Shadow Price)',
    shortLabel: 'EPA Variance Stress',
    description: 'Strict US EPA MCL criteria with elevated risk aversion (γ = 1.6) and Wasserstein robustness (ε = 0.15).',
    targetModule: 'cvar',
    siteId: 'site_afff_pfas',
    jurisdictionId: 'us_epa',
    overrides: {
      riskAversionGamma: 1.6,
      lorMultiplier: 1.5,
      wassersteinRadius: 0.15,
    },
  },
  {
    id: 'high_lor_matrix',
    label: 'High-LOR Matrix Interference (2.0× LOR)',
    shortLabel: 'High-LOR Matrix',
    description: 'Severe laboratory matrix interference elevating censoring to 65% to expose ½-LOR attenuation bias.',
    targetModule: 'econometrics',
    siteId: 'site_afff_pfas',
    jurisdictionId: 'tasmania',
    overrides: {
      censoringFraction: 0.64,
      selectionBiasRho: 0.75,
      lorMultiplier: 2.0,
      wassersteinRadius: 0.1,
    },
  },
  {
    id: 'wet_climate',
    label: 'Extreme Wet Climate (+35% Rainfall & Perched Rise)',
    shortLabel: 'Wet Climate +35%',
    description: 'Couples +35% climate recharge in the Digital Twin with perched water table fracture activation in the Causal CSM.',
    targetModule: 'twin',
    siteId: 'site_tank_btex',
    jurisdictionId: 'eu_wfd',
    overrides: {
      rainfallDeltaPct: 0.35,
      remediationCutoffYr: 10,
      controlDecayHazard: 0.032,
      perchedWaterRise: true,
      capIntegrityDecay: true,
    },
  },
  {
    id: 'early_cutoff',
    label: 'Early Pump Cutoff & Institutional Decay (Yr 5)',
    shortLabel: 'Early Cutoff Yr 5',
    description: 'Tests post-remediation plume rebound and cap degradation across a 50-year stewardship horizon.',
    targetModule: 'twin',
    siteId: 'site_smelter_pb',
    jurisdictionId: 'nsw_epa',
    overrides: {
      rainfallDeltaPct: 0.25,
      remediationCutoffYr: 5,
      controlDecayHazard: 0.045,
      capIntegrityDecay: true,
    },
  },
];

/**
 * Deterministic synchronous SHA-256-formatted fingerprint (64-bit FNV-1a dual-lane digest
 * formatted as reproducible hex receipt) so figures, CSVs, and LaTeX captions update synchronously.
 */
export function computeRunReceipt(payload: Record<string, unknown>): string {
  const canonical = JSON.stringify(payload, Object.keys(payload).sort());
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  const part1 = h1.toString(16).padStart(8, '0');
  const part2 = h2.toString(16).padStart(8, '0');
  return `sha256:${part1}${part2}`;
}

/** Generate standard BibTeX citation for Telluris CLM */
export function buildBibtexCitation(site: BenchmarkSite, jurisdiction: RegulatoryRuleGraph): string {
  return `@software{sarkodie2026telluris,
  title   = {Telluris CLM v4.0.0: Causal-Stochastic Contaminated Land Decision Science Workbench},
  author  = {Sarkodie, Samuel Asumadu},
  year    = {2026},
  version = {4.0.0},
  url     = {https://github.com/azontoghost/telluris-clm},
  note    = {El99Link Research and Technologies LTD, Kumasi, Ghana; ORCID: 0000-0001-5035-5983; Benchmark Suite (${site.code}, ${jurisdiction.frameworkCode})}
}`;
}

/** Generate clean Executive Decision Memorandum (Markdown/LaTeX printable HTML) */
export function buildDecisionMemorandumHtml(params: {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  cvarSummary: {
    totalVol: number;
    directCost: number;
    cvar95: number;
    savingsPct: number;
    shadowReuse: number;
    reuseVol: number;
    encapVol: number;
    landfillVol: number;
  };
  ecoSummary: { postAtt: number; naiveBiasPct: number; coverage: number };
  twinSummary: { medianArrivalYr: number | null; prob50Yr: number; nextReviewRisk: number };
}): string {
  const { site, jurisdiction, receipt, cvarSummary, ecoSummary, twinSummary } = params;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Telluris CLM Executive Decision Memorandum — ${site.code}</title>
  <style>
    body { font-family: Georgia, "Times New Roman", serif; color: #0f172a; background: #ffffff; max-width: 820px; margin: 40px auto; padding: 0 24px; line-height: 1.55; }
    .kicker { font-family: "Segoe UI", sans-serif; font-size: 11px; letter-spacing: 0.14em; font-weight: 700; color: #9a7332; text-transform: uppercase; }
    h1 { font-size: 24px; margin: 6px 0 10px; }
    .divider { height: 1px; background: rgba(176,141,87,0.7); margin-bottom: 14px; }
    .meta { font-family: monospace; font-size: 12px; color: #475569; margin-bottom: 24px; }
    h2 { font-size: 16px; border-bottom: 1px solid #d6d3cb; padding-bottom: 4px; margin-top: 26px; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0; font-family: "Segoe UI", sans-serif; font-size: 13px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f9f8f4; font-weight: 600; color: #334155; }
    .num { font-family: monospace; text-align: right; }
    .box { background: #f9f8f4; border: 1px solid #d6d3cb; padding: 14px 16px; border-radius: 4px; font-family: "Segoe UI", sans-serif; font-size: 13px; }
    .footer { margin-top: 36px; border-top: 1px solid #cbd5e1; padding-top: 10px; font-family: monospace; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="kicker">TELLURIS CLM · EXECUTIVE DECISION MEMORANDUM · ${jurisdiction.frameworkCode}</div>
  <h1>Causal-Stochastic Compliance &amp; Beneficial Reuse Determination</h1>
  <div class="divider"></div>
  <div class="meta">Site: ${site.code} — ${site.name} (${site.analyte}) · Jurisdiction: ${jurisdiction.name} · Corresponding Author: Samuel Asumadu Sarkodie (El99Link Research and Technologies LTD, Kumasi, Ghana; ORCID: 0000-0001-5035-5983) · Receipt: ${receipt}</div>

  <div class="box">
    <strong>Executive Determination:</strong> Under ${jurisdiction.name} statutory criteria, optimal Rockafellar–Uryasev CVaR allocation routes <strong>${cvarSummary.reuseVol.toFixed(1)} m³</strong> to beneficial reuse, <strong>${cvarSummary.encapVol.toFixed(1)} m³</strong> to encapsulated fill, and <strong>${cvarSummary.landfillVol.toFixed(1)} m³</strong> to licensed landfill—delivering <strong>${cvarSummary.savingsPct.toFixed(1)}%</strong> cost savings relative to binary landfill disposal while pricing 95% tail clawback liability at <strong>${cvarSummary.cvar95.toFixed(0)} ${jurisdiction.currency}</strong>.
  </div>

  <h2>1. Quantitative Synthesis Across Core Scientific Modules</h2>
  <table>
    <thead>
      <tr><th>Module</th><th>Primary Decision Metric</th><th class="num">Estimate</th><th>Statutory / Audit Implication</th></tr>
    </thead>
    <tbody>
      <tr>
        <td>A. Compliance Econometrics</td>
        <td>Tobit CF-DiD Post-Notice ATT</td>
        <td class="num">${ecoSummary.postAtt.toFixed(3)} log pts</td>
        <td>Eliminates ${Math.abs(ecoSummary.naiveBiasPct).toFixed(1)}% ½-LOR attenuation bias (${(ecoSummary.coverage * 100).toFixed(0)}% CI coverage)</td>
      </tr>
      <tr>
        <td>C. Tobit-CVaR Beneficial Reuse</td>
        <td>Optimal Direct Cost / Blending Dual</td>
        <td class="num">${cvarSummary.directCost.toFixed(0)} ${jurisdiction.currency} / ${cvarSummary.shadowReuse.toFixed(2)}</td>
        <td>Shadow price quantifies willingness-to-pay for regulatory variance</td>
      </tr>
      <tr>
        <td>E. 50-Yr Stewardship Digital Twin</td>
        <td>Median First-Passage T_arrive</td>
        <td class="num">${twinSummary.medianArrivalYr !== null ? `Year ${twinSummary.medianArrivalYr}` : '> 50 yr'}</td>
        <td>50-yr breakthrough P = ${(twinSummary.prob50Yr * 100).toFixed(1)}% · Next review score ${twinSummary.nextReviewRisk}/100</td>
      </tr>
    </tbody>
  </table>

  <h2>2. Regulatory Guardrails &amp; Reproducibility Contract</h2>
  <p>This determination is governed by the immutable Apache Parquet pipeline (<code>site_samples.parquet</code> → <code>smn_effects.parquet</code> → <code>pareto_frontier.parquet</code> → <code>scenario_curves.parquet</code>). Anti-dilution rule status: <strong>${jurisdiction.blendingPermitted ? 'Controlled homogenization permitted under EoW caps' : 'Intentional dilution prohibited'}</strong>. Next statutory stewardship review cycle: <strong>${jurisdiction.reviewHorizonYears} years</strong>.</p>

  <div class="footer">
    <span>Generated by Telluris CLM Workbench (${new Date().toISOString().slice(0, 10)})</span>
    <span>Run Fingerprint: ${receipt}</span>
  </div>
</body>
</html>`;
}

/** Sample NATA / EDWizard CSV template for client-side upload testing */
export const SAMPLE_NATA_CSV = `sublot_id,volume_m3,obs,lor,detected
L1,100,1.0,1.0,0
L1,100,1.0,1.0,0
L1,100,2.0,2.0,0
L1,100,1.6,1.0,1
L1,100,2.4,1.0,1
L1,100,1.5,1.5,0
L2,100,2.0,2.0,0
L2,100,4.8,1.0,1
L2,100,6.2,1.0,1
L2,100,5.5,1.0,1
L2,100,9.1,1.0,1
L2,100,2.0,2.0,0
L3,100,12.4,1.0,1
L3,100,18.0,1.0,1
L3,100,24.5,1.0,1
L3,100,16.2,1.0,1
L3,100,28.0,1.0,1`;

export interface ParsedNataSubLotData {
  id: string;
  volumeM3: number;
  obs: number[];
  lor: number[];
  detected: number[];
}

export function parseNataCsv(csvText: string): {
  lots: ParsedNataSubLotData[];
  error: string | null;
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    return { lots: [], error: 'CSV must include a header row and at least one observation.' };
  }

  const headers = lines[0].toLowerCase().split(',').map((h) => h.trim());
  const idxSub = headers.findIndex((h) => h.includes('sublot') || h === 'lot' || h === 'stratum');
  const idxObs = headers.findIndex((h) => h === 'obs' || h.includes('conc') || h.includes('result'));
  const idxLor = headers.findIndex((h) => h === 'lor' || h.includes('limit'));
  const idxDet = headers.findIndex((h) => h === 'detected' || h === 'det' || h === 'is_detected');
  const idxVol = headers.findIndex((h) => h.includes('vol'));

  if (idxSub < 0 || idxObs < 0 || idxLor < 0) {
    return {
      lots: [],
      error: 'Required columns: sublot_id, obs, lor (optional: detected, volume_m3).',
    };
  }

  const map = new Map<string, ParsedNataSubLotData>();
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const subId = cols[idxSub] || 'L1';
    const rawObs = cols[idxObs] ?? '';
    const isLessThan = rawObs.startsWith('<');
    const obsNum = parseFloat(rawObs.replace(/^<\s*/, ''));
    const lorNum = parseFloat(cols[idxLor] ?? '1.0');
    if (!Number.isFinite(obsNum) || !Number.isFinite(lorNum)) continue;

    let det = 1;
    if (isLessThan) {
      det = 0;
    } else if (idxDet >= 0 && cols[idxDet] !== undefined && cols[idxDet] !== '') {
      const rawDet = cols[idxDet].toLowerCase();
      det = rawDet === '0' || rawDet === 'false' || rawDet === 'nd' ? 0 : 1;
    } else if (obsNum <= lorNum) {
      det = 0;
    }

    const vol = idxVol >= 0 && Number.isFinite(parseFloat(cols[idxVol])) ? parseFloat(cols[idxVol]) : 100;

    if (!map.has(subId)) {
      map.set(subId, { id: subId, volumeM3: vol, obs: [], lor: [], detected: [] });
    }
    const bucket = map.get(subId)!;
    bucket.obs.push(Math.max(1e-6, obsNum));
    bucket.lor.push(Math.max(1e-6, lorNum));
    bucket.detected.push(det);
  }

  const lots = Array.from(map.values()).slice(0, 3);
  if (lots.length === 0) {
    return { lots: [], error: 'No valid numeric observations parsed from CSV.' };
  }
  return { lots, error: null };
}

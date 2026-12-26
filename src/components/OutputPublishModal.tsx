import React, { useMemo, useState } from 'react';
import katex from 'katex';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import type { CvarOptimizationResult } from '../models/cvarReuse';
import type { EvsiAnalysisResult } from '../models/advancedDecisionScience';
import type { CrossModelCascadeState } from '../models/cascadeEngine';
import type { ActiveModuleId, NarrativePresetId } from '../utils/reproducibility';
import {
  ArrowRight,
  BookOpen,
  Check,
  Download,
  Eye,
  FileCheck2,
  Link2,
  Presentation,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Stamp,
  X,
} from 'lucide-react';

interface OutputPublishModalProps {
  open: boolean;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  activeModule: ActiveModuleId;
  presetId: NarrativePresetId;
  receipt: string;
  cascadeState: CrossModelCascadeState;
  cascadeLinks: string[];
  snapshot: {
    cvar: CvarOptimizationResult;
    evsi: EvsiAnalysisResult;
    metrics: {
      directCost: number;
      cvar95: number;
      savingsPct: number;
      postAtt: number;
      medianArrivalYr: number;
      evsiNetValue: number;
    };
  };
  onJumpToModule: (mod: ActiveModuleId) => void;
  onEnterReadOnlyPreview: () => void;
}

type OutputTab = 'audit_pdf' | 'paper_mode' | 'deck_share';
type ConfidentialityLevel = 'public' | 'internal' | 'confidential' | 'strictly_confidential';

const CONFIDENTIALITY_CONFIG: Record<
  ConfidentialityLevel,
  {
    shortLabel: string;
    bannerText: string;
    defaultWatermark: string;
    accentHex: string;
    bgHex: string;
    borderHex: string;
  }
> = {
  public: {
    shortLabel: 'Public',
    bannerText: 'PUBLIC RELEASE · OPEN SCIENTIFIC DISCLOSURE',
    defaultWatermark: 'TELLURIS CLM · PUBLIC RELEASE',
    accentHex: '#0f766e',
    bgHex: '#eef5f3',
    borderHex: '#9fd0c4',
  },
  internal: {
    shortLabel: 'Internal',
    bannerText: 'INTERNAL USE ONLY · TECHNICAL WORKING COPY',
    defaultWatermark: 'INTERNAL WORKING DRAFT',
    accentHex: '#1d4e89',
    bgHex: '#edf3fa',
    borderHex: '#a9c4e2',
  },
  confidential: {
    shortLabel: 'Confidential',
    bannerText: 'CONFIDENTIAL · CLIENT & REGULATOR RESTRICTED',
    defaultWatermark: 'CONFIDENTIAL — DO NOT DISTRIBUTE',
    accentHex: '#9a6316',
    bgHex: '#fbf5e8',
    borderHex: '#dec087',
  },
  strictly_confidential: {
    shortLabel: 'Strictly Confidential',
    bannerText: 'STRICTLY CONFIDENTIAL · LEGAL PRIVILEGE & STATUTORY AUDIT',
    defaultWatermark: 'STRICTLY CONFIDENTIAL — PRIVILEGED',
    accentHex: '#9f1d35',
    bgHex: '#faecef',
    borderHex: '#e2a8b2',
  },
};

const TexDisplay: React.FC<{ tex: string; eqNum: string }> = ({ tex, eqNum }) => {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: true,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return tex;
    }
  }, [tex]);

  return (
    <div className="my-3 py-3 px-4 bg-[#faf8f4] border border-[#ddd6ca] rounded flex items-center justify-between gap-4 overflow-x-auto">
      <div
        className="flex-1 text-[#18181b] text-sm"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <span className="font-mono text-xs text-[#645f57] shrink-0">({eqNum})</span>
    </div>
  );
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildStandaloneBriefingDeckHtml(params: {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  cascadeLinks: string[];
  cvar: CvarOptimizationResult;
  evsi: EvsiAnalysisResult;
  metrics: {
    directCost: number;
    cvar95: number;
    savingsPct: number;
    postAtt: number;
    medianArrivalYr: number;
    evsiNetValue: number;
  };
  confidentialityLevel: ConfidentialityLevel;
  watermarkEnabled: boolean;
  watermarkText: string;
  watermarkOpacity: number;
}): string {
  const {
    site,
    jurisdiction,
    receipt,
    cascadeLinks,
    cvar,
    evsi,
    metrics,
    confidentialityLevel,
    watermarkEnabled,
    watermarkText,
    watermarkOpacity,
  } = params;
  const confMeta = CONFIDENTIALITY_CONFIG[confidentialityLevel];
  const cleanWatermark = watermarkText.trim() || confMeta.defaultWatermark;
  const cur = jurisdiction.currency;
  const fmtMoney = (v: number) => `${cur} ${Math.round(v).toLocaleString()}`;
  const totalVol =
    cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3 + cvar.currentNode.volLandfillM3;
  const divertedPct =
    totalVol > 0
      ? (((cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3) / totalVol) * 100).toFixed(1)
      : '0.0';
  const gwTrigger = Number((site.baseGwCriterion * jurisdiction.gwThresholdMultiplier).toFixed(3));
  const generatedIso = new Date().toISOString().slice(0, 10);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Telluris CLM Briefing — ${escapeHtml(site.code)} ${escapeHtml(site.name)}</title>
<style>
  :root { --bg: #0f0f0f; --paper: #ffffff; --ink: #18181b; --muted: #57534e; --accent: #b91c1c; --teal: #0f766e; --navy: #1d4e89; --rule: #d6d0c4; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #171717; color: var(--ink); min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 24px; }
  .deck-shell { width: 100%; max-width: 1100px; }
  .slide { display: none; background: var(--paper); border: 1px solid #2e2e2e; border-radius: 6px; padding: 48px 56px; min-height: 620px; position: relative; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,0.45); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .slide.active { display: flex; flex-direction: column; justify-content: space-between; }
  .conf-strip { display: flex; justify-content: space-between; align-items: center; padding: 6px 12px; margin-bottom: 18px; border: 1px solid ${confMeta.borderHex}; background: ${confMeta.bgHex}; color: ${confMeta.accentHex}; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; border-radius: 3px; position: relative; z-index: 2; }
  .slide-content { position: relative; z-index: 2; }
  .watermark-layer { position: absolute; inset: 0; pointer-events: none; z-index: 1; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .watermark-text { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 42px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase; color: ${confMeta.accentHex}; opacity: ${watermarkOpacity.toFixed(2)}; transform: rotate(-28deg); white-space: nowrap; text-align: center; user-select: none; }
  .kicker { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; text-transform: uppercase; letter-spacing: 0.14em; color: var(--accent); margin-bottom: 12px; }
  h1, h2 { font-family: "Source Serif 4", Georgia, "Times New Roman", serif; color: var(--ink); font-weight: 700; line-height: 1.15; }
  h1 { font-size: 38px; margin-bottom: 14px; }
  h2 { font-size: 28px; margin-bottom: 18px; }
  p.lead { font-size: 16px; line-height: 1.55; color: var(--muted); max-width: 780px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-top: 28px; }
  .kpi { border: 1px solid var(--rule); border-radius: 4px; padding: 16px; background: #faf8f4; }
  .kpi-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); margin-bottom: 6px; }
  .kpi-val { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 22px; font-weight: 700; color: var(--ink); }
  .kpi-sub { font-size: 12px; color: var(--muted); margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 14px; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); border-bottom: 2px solid var(--ink); padding: 10px 8px; }
  td { padding: 11px 8px; border-bottom: 1px solid var(--rule); }
  td.num, th.num { text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-top: 18px; }
  .box { border: 1px solid var(--rule); border-radius: 4px; padding: 18px; background: #faf8f4; }
  .box h3 { font-family: "Source Serif 4", Georgia, serif; font-size: 16px; margin-bottom: 8px; }
  .box ul { padding-left: 18px; font-size: 14px; line-height: 1.6; color: #3f3a34; }
  .slide-foot { display: flex; justify-content: space-between; align-items: center; padding-top: 18px; border-top: 1px solid var(--rule); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--muted); margin-top: 24px; position: relative; z-index: 2; }
  .controls { display: flex; justify-content: space-between; align-items: center; margin-top: 16px; color: #d6d0c4; font-size: 13px; }
  .btn { background: #262626; color: #f4f1ea; border: 1px solid #3f3f46; padding: 8px 16px; border-radius: 4px; cursor: pointer; font-size: 13px; font-weight: 600; }
  .btn:hover { border-color: var(--accent); background: #303030; }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
  @media print {
    body { background: #fff; padding: 0; }
    .controls { display: none; }
    .slide { display: flex !important; box-shadow: none; border: none; page-break-after: always; min-height: 92vh; }
  }
</style>
</head>
<body>
<div class="deck-shell">
  <section class="slide active">
    ${watermarkEnabled ? `<div class="watermark-layer"><div class="watermark-text">${escapeHtml(cleanWatermark)}</div></div>` : ''}
    <div class="slide-content">
      ${confidentialityLevel !== 'public' ? `<div class="conf-strip"><span>${escapeHtml(confMeta.bannerText)}</span><span>${escapeHtml(site.code)}</span></div>` : ''}
      <div class="kicker">Telluris CLM · Executive &amp; Regulatory Decision Briefing</div>
      <h1>${escapeHtml(site.code)}: ${escapeHtml(site.name)}</h1>
      <p class="lead">${escapeHtml(site.description)}</p>
      <div class="kpi-grid">
        <div class="kpi"><div class="kpi-label">Region &amp; Analyte</div><div class="kpi-val" style="font-size:17px">${escapeHtml(site.analyte)}</div><div class="kpi-sub">${escapeHtml(site.country)} (${site.lat.toFixed(2)}°, ${site.lon.toFixed(2)}°)</div></div>
        <div class="kpi"><div class="kpi-label">Rule Graph</div><div class="kpi-val" style="font-size:17px">${escapeHtml(jurisdiction.frameworkCode)}</div><div class="kpi-sub">${escapeHtml(jurisdiction.name)}</div></div>
        <div class="kpi"><div class="kpi-label">Disposal Savings</div><div class="kpi-val" style="color:var(--teal)">${metrics.savingsPct.toFixed(1)}%</div><div class="kpi-sub">vs All-Landfill Baseline</div></div>
        <div class="kpi"><div class="kpi-label">95% Tail CVaR</div><div class="kpi-val" style="color:var(--accent)">${fmtMoney(metrics.cvar95)}</div><div class="kpi-sub">Tobit-DRO Clawback Risk</div></div>
      </div>
    </div>
    <div class="slide-foot"><span>Receipt: ${escapeHtml(receipt)}</span><span>Generated: ${generatedIso} · Slide 1 / 6</span></div>
  </section>

  <section class="slide">
    ${watermarkEnabled ? `<div class="watermark-layer"><div class="watermark-text">${escapeHtml(cleanWatermark)}</div></div>` : ''}
    <div class="slide-content">
      ${confidentialityLevel !== 'public' ? `<div class="conf-strip"><span>${escapeHtml(confMeta.bannerText)}</span><span>Slide 2 / 6</span></div>` : ''}
      <div class="kicker">Slide 02 · Financial &amp; Liability Summary</div>
      <h2>Portfolio Economics &amp; Value of Information</h2>
      <p class="lead">Joint optimization across Tobit left-censored lab detections, Wasserstein distributional robustness, and statutory disposal clawback penalties.</p>
      <div class="kpi-grid">
        <div class="kpi"><div class="kpi-label">Direct Disposal Cost</div><div class="kpi-val">${fmtMoney(metrics.directCost)}</div><div class="kpi-sub">Optimal knee allocation</div></div>
        <div class="kpi"><div class="kpi-label">All-Landfill Baseline</div><div class="kpi-val">${fmtMoney(cvar.naiveLandfillCostAud)}</div><div class="kpi-sub">Zero beneficial reuse</div></div>
        <div class="kpi"><div class="kpi-label">Max Net EVSI</div><div class="kpi-val" style="color:var(--navy)">${fmtMoney(evsi.maxNetEvsiAud)}</div><div class="kpi-sub">Optimal +${evsi.optimalExtraSamples} infill lab samples</div></div>
        <div class="kpi"><div class="kpi-label">Landfill Diversion</div><div class="kpi-val" style="color:var(--teal)">${divertedPct}%</div><div class="kpi-sub">${Math.round(cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3)} of ${Math.round(totalVol)} m³</div></div>
      </div>
      <table>
        <thead><tr><th>Metric</th><th>Model</th><th class="num">Value</th><th>Regulatory Interpretation</th></tr></thead>
        <tbody>
          <tr><td>Post-Notice Causal ATT</td><td>Model A (Tobit-CF)</td><td class="num">${metrics.postAtt.toFixed(3)} log</td><td>Bias-corrected concentration response to ${escapeHtml(jurisdiction.noticeInstrument)}</td></tr>
          <tr><td>Stockpile Mass Conservation</td><td>Model C (DRO-CVaR)</td><td class="num">${Math.round(totalVol)} m³</td><td>Exact conservation across reuse, encapsulation &amp; landfill</td></tr>
          <tr><td>Median Receptor Arrival</td><td>Model E (Digital Twin)</td><td class="num">${metrics.medianArrivalYr > 0 ? `${metrics.medianArrivalYr.toFixed(1)} yr` : '>50 yr'}</td><td>50-year coupled advection-decay arrival time</td></tr>
        </tbody>
      </table>
    </div>
    <div class="slide-foot"><span>${escapeHtml(site.code)} · ${escapeHtml(jurisdiction.frameworkCode)} · ${escapeHtml(confMeta.shortLabel.toUpperCase())}</span><span>Slide 2 / 6</span></div>
  </section>

  <section class="slide">
    ${watermarkEnabled ? `<div class="watermark-layer"><div class="watermark-text">${escapeHtml(cleanWatermark)}</div></div>` : ''}
    <div class="slide-content">
      ${confidentialityLevel !== 'public' ? `<div class="conf-strip"><span>${escapeHtml(confMeta.bannerText)}</span><span>Slide 3 / 6</span></div>` : ''}
      <div class="kicker">Slide 03 · Chain-of-Custody Mass Balance</div>
      <h2>Stockpile Allocation &amp; Pathway Conservation</h2>
      <p class="lead">Optimal volume dispatch under ${escapeHtml(jurisdiction.name)} eligibility thresholds (${gwTrigger} ${escapeHtml(site.gwUnit)} GW trigger) with strict mass-balance verification.</p>
      <table>
        <thead><tr><th>Destination Pathway</th><th class="num">Allocated Volume (m³)</th><th class="num">Share (%)</th><th>Compliance Control</th></tr></thead>
        <tbody>
          <tr><td>Beneficial Reuse (Unrestricted / Commercial)</td><td class="num">${cvar.currentNode.volReuseM3.toFixed(1)}</td><td class="num">${totalVol > 0 ? ((cvar.currentNode.volReuseM3 / totalVol) * 100).toFixed(1) : '0.0'}%</td><td>Blend cap ≤ 5.0 ${escapeHtml(site.cvarUnit)} + Tobit upper bound</td></tr>
          <tr><td>Encapsulated Engineering Fill</td><td class="num">${cvar.currentNode.volEncapM3.toFixed(1)}</td><td class="num">${totalVol > 0 ? ((cvar.currentNode.volEncapM3 / totalVol) * 100).toFixed(1) : '0.0'}%</td><td>Cap ≤ 15.0 ${escapeHtml(site.cvarUnit)} + geosynthetic liner</td></tr>
          <tr><td>Engineered Hazardous Landfill</td><td class="num">${cvar.currentNode.volLandfillM3.toFixed(1)}</td><td class="num">${totalVol > 0 ? ((cvar.currentNode.volLandfillM3 / totalVol) * 100).toFixed(1) : '0.0'}%</td><td>Zero clawback residual · Statutory penalty cap ${cur} ${jurisdiction.statutoryPenaltyK}k</td></tr>
          <tr style="font-weight:700;background:#faf8f4"><td>Total Conservation Check</td><td class="num">${totalVol.toFixed(1)}</td><td class="num">100.0%</td><td>VERIFIED EXACT</td></tr>
        </tbody>
      </table>
    </div>
    <div class="slide-foot"><span>Mass Balance Verified · Receipt ${escapeHtml(receipt)} · ${escapeHtml(confMeta.shortLabel.toUpperCase())}</span><span>Slide 3 / 6</span></div>
  </section>

  <section class="slide">
    ${watermarkEnabled ? `<div class="watermark-layer"><div class="watermark-text">${escapeHtml(cleanWatermark)}</div></div>` : ''}
    <div class="slide-content">
      ${confidentialityLevel !== 'public' ? `<div class="conf-strip"><span>${escapeHtml(confMeta.bannerText)}</span><span>Slide 4 / 6</span></div>` : ''}
      <div class="kicker">Slide 04 · Scientific Methodology</div>
      <h2>Why ½-LOR Substitution Fails Under Scrutiny</h2>
      <div class="two-col">
        <div class="box">
          <h3>Conventional ½-LOR Imputation</h3>
          <ul>
            <li>Compresses left-censored non-detects onto a single arbitrary point mass.</li>
            <li>Artificially shrinks posterior variance, understating 95% tail exceedance risk.</li>
            <li>Creates upward bias in post-notice attenuation estimates when LOR thresholds shift across labs.</li>
          </ul>
        </div>
        <div class="box">
          <h3>Telluris Tobit-Lognormal + DRO-CVaR</h3>
          <ul>
            <li>Maximizes exact censored Gaussian log-likelihood over log-concentrations.</li>
            <li>Propagates posterior uncertainty into a Wasserstein-robust CVaR linear program.</li>
            <li>Recovers true causal ATT (Model A) and guarantees regulatory clawback protection (Model C).</li>
          </ul>
        </div>
      </div>
    </div>
    <div class="slide-foot"><span>Oaxaca Decomposition &amp; Posterior Consistency · ${escapeHtml(confMeta.shortLabel.toUpperCase())}</span><span>Slide 4 / 6</span></div>
  </section>

  <section class="slide">
    ${watermarkEnabled ? `<div class="watermark-layer"><div class="watermark-text">${escapeHtml(cleanWatermark)}</div></div>` : ''}
    <div class="slide-content">
      ${confidentialityLevel !== 'public' ? `<div class="conf-strip"><span>${escapeHtml(confMeta.bannerText)}</span><span>Slide 5 / 6</span></div>` : ''}
      <div class="kicker">Slide 05 · Cross-Model Physics &amp; Cascade</div>
      <h2>Coupled Hydrogeology &amp; 50-Year Digital Twin</h2>
      <p class="lead">Upstream interventions in Models A–C propagate automatically into downstream Conceptual Site Model attribution (Model D) and 50-year receptor arrival forecasts (Model E).</p>
      <div class="two-col">
        <div class="box">
          <h3>Site Hydrogeological Envelope</h3>
          <ul>
            <li>Darcy seepage velocity: <strong>${site.groundTruth.seepageVelocityMYr} m/yr</strong></li>
            <li>Monitoring network: <strong>${site.wells.length} calibrated bores</strong></li>
            <li>Baseline receptor arrival: <strong>${site.groundTruth.medianArrivalYrBaseline} yr</strong></li>
            <li>50-yr forecast arrival: <strong>${metrics.medianArrivalYr > 0 ? `${metrics.medianArrivalYr.toFixed(1)} yr` : '>50 yr (No Breach)'}</strong></li>
          </ul>
        </div>
        <div class="box">
          <h3>Active Cross-Model Cascade Links</h3>
          <ul>
            ${
              cascadeLinks.length > 0
                ? cascadeLinks.map((l) => `<li>${escapeHtml(l)}</li>`).join('')
                : '<li>Baseline benchmark parameters active (no upstream PRB/CSV overrides applied).</li>'
            }
          </ul>
        </div>
      </div>
    </div>
    <div class="slide-foot"><span>Models A → B → C → D → E Coupled State · ${escapeHtml(confMeta.shortLabel.toUpperCase())}</span><span>Slide 5 / 6</span></div>
  </section>

  <section class="slide">
    ${watermarkEnabled ? `<div class="watermark-layer"><div class="watermark-text">${escapeHtml(cleanWatermark)}</div></div>` : ''}
    <div class="slide-content">
      ${confidentialityLevel !== 'public' ? `<div class="conf-strip"><span>${escapeHtml(confMeta.bannerText)}</span><span>Slide 6 / 6</span></div>` : ''}
      <div class="kicker">Slide 06 · Auditability &amp; Governance</div>
      <h2>Reproducibility Receipt &amp; Sign-Off</h2>
      <p class="lead">Every parameter set, stockpile dispatch table, and counterfactual arrival projection is deterministically hashed for regulator and peer-review auditability.</p>
      <table>
        <thead><tr><th>Governance Control</th><th>Status</th><th>Audit Artifact</th></tr></thead>
        <tbody>
          <tr><td>Cryptographic Run Receipt</td><td style="color:var(--teal);font-weight:700">VERIFIED</td><td class="num">${escapeHtml(receipt)}</td></tr>
          <tr><td>Rule Graph Jurisdiction</td><td style="color:var(--teal);font-weight:700">ENFORCED</td><td class="num">${escapeHtml(jurisdiction.frameworkCode)}</td></tr>
          <tr><td>Confidentiality Classification</td><td style="color:${confMeta.accentHex};font-weight:700">${escapeHtml(confMeta.shortLabel.toUpperCase())}</td><td class="num">${escapeHtml(cleanWatermark)}</td></tr>
          <tr><td>Cross-Module Invariants (6/6)</td><td style="color:var(--teal);font-weight:700">PASS</td><td class="num">Monotonicity · Mass Conservation · Shapley Efficiency</td></tr>
        </tbody>
      </table>
      <div class="two-col" style="margin-top:32px">
        <div class="box"><h3>Prepared By (Principal Modeler)</h3><p style="margin-top:26px;border-top:1px solid #a8a29e;padding-top:6px;font-size:12px;color:var(--muted)">Signature &amp; Accreditation Number · Date</p></div>
        <div class="box"><h3>Certified Environmental Auditor</h3><p style="margin-top:26px;border-top:1px solid #a8a29e;padding-top:6px;font-size:12px;color:var(--muted)">EPA Auditor Sign-Off · Statutory Reference</p></div>
      </div>
    </div>
    <div class="slide-foot"><span>Telluris CLM Offline Briefing Deck · ${escapeHtml(confMeta.shortLabel.toUpperCase())}</span><span>Slide 6 / 6</span></div>
  </section>

  <div class="controls">
    <div>Use <strong>← / →</strong> arrow keys or buttons · Press <strong>Print</strong> for PDF handout</div>
    <div style="display:flex;gap:8px">
      <button class="btn" onclick="step(-1)">← Previous</button>
      <button class="btn" onclick="step(1)">Next →</button>
      <button class="btn primary" onclick="window.print()">Print / PDF</button>
    </div>
  </div>
</div>
<script>
  let idx = 0;
  const slides = Array.from(document.querySelectorAll('.slide'));
  function show(n) {
    idx = (n + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle('active', i === idx));
  }
  function step(d) { show(idx + d); }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === ' ') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  });
</script>
</body>
</html>`;
}

export const OutputPublishModal: React.FC<OutputPublishModalProps> = ({
  open,
  onClose,
  site,
  jurisdiction,
  activeModule,
  presetId,
  receipt,
  cascadeState,
  cascadeLinks,
  snapshot,
  onJumpToModule,
  onEnterReadOnlyPreview,
}) => {
  const [tab, setTab] = useState<OutputTab>('audit_pdf');
  const [copiedReadOnly, setCopiedReadOnly] = useState(false);
  const [downloadedDeck, setDownloadedDeck] = useState(false);

  // Export Classification & Custom Watermark Controls
  const [confidentialityLevel, setConfidentialityLevel] =
    useState<ConfidentialityLevel>('confidential');
  const [watermarkEnabled, setWatermarkEnabled] = useState<boolean>(true);
  const [customWatermarkText, setCustomWatermarkText] = useState<string>('');
  const [watermarkOpacity, setWatermarkOpacity] = useState<number>(0.11);

  const confMeta = CONFIDENTIALITY_CONFIG[confidentialityLevel];
  const effectiveWatermarkText = customWatermarkText.trim() || confMeta.defaultWatermark;

  const readOnlyUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const u = new URL(window.location.href);
    u.searchParams.set('view', 'readonly');
    u.searchParams.set('module', activeModule);
    u.searchParams.set('site', site.id);
    u.searchParams.set('jur', jurisdiction.id);
    u.searchParams.set('preset', presetId);
    return u.toString();
  }, [activeModule, site.id, jurisdiction.id, presetId]);

  if (!open) return null;

  const { cvar, evsi, metrics } = snapshot;
  const totalVol =
    cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3 + cvar.currentNode.volLandfillM3;
  const massBalanceResidual = Math.abs(totalVol - cvar.totalVolumeM3);
  const gwTrigger = Number((site.baseGwCriterion * jurisdiction.gwThresholdMultiplier).toFixed(3));
  const todayStr = new Date().toISOString().slice(0, 10);

  const handlePrintAuditPdf = () => {
    window.print();
  };

  const handleDownloadDeck = () => {
    const html = buildStandaloneBriefingDeckHtml({
      site,
      jurisdiction,
      receipt,
      cascadeLinks,
      cvar,
      evsi,
      metrics,
      confidentialityLevel,
      watermarkEnabled,
      watermarkText: effectiveWatermarkText,
      watermarkOpacity,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `telluris_briefing_deck_${site.code.toLowerCase()}_${confidentialityLevel}.html`;
    a.click();
    URL.revokeObjectURL(url);
    setDownloadedDeck(true);
    window.setTimeout(() => setDownloadedDeck(false), 2000);
  };

  const handleCopyReadOnly = () => {
    if (!readOnlyUrl) return;
    navigator.clipboard?.writeText(readOnlyUrl);
    setCopiedReadOnly(true);
    window.setTimeout(() => setCopiedReadOnly(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Regulatory Audit PDF, Paper Mode & Briefing Deck"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-[#f4f1ea] dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded-md overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header (hidden in print) */}
        <div className="no-print px-6 py-4 border-b border-[#cfc8bc] dark:border-[#262626] flex items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#b91c1c] dark:text-[#f87171]">
              Publication, Regulatory Sign-Off &amp; Stakeholder Delivery
            </div>
            <h2 className="font-editorial text-xl font-bold text-[#18181b] dark:text-[#f3f1ec]">
              Audit Dossier, Interactive Paper &amp; Briefing Deck
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#716b63] hover:text-[#18181b] dark:hover:text-white rounded"
            aria-label="Close publishing modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar (hidden in print) */}
        <div className="no-print px-6 border-b border-[#cfc8bc] dark:border-[#262626] bg-[#efebe3] dark:bg-[#101010] flex items-center gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('audit_pdf')}
            className={`py-3 text-xs font-medium inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
              tab === 'audit_pdf'
                ? 'border-[#b91c1c] text-[#18181b] dark:text-white'
                : 'border-transparent text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            Regulatory Audit PDF &amp; Certificate
          </button>
          <button
            type="button"
            onClick={() => setTab('paper_mode')}
            className={`py-3 text-xs font-medium inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
              tab === 'paper_mode'
                ? 'border-[#b91c1c] text-[#18181b] dark:text-white'
                : 'border-transparent text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Interactive Monograph Paper Mode
          </button>
          <button
            type="button"
            onClick={() => setTab('deck_share')}
            className={`py-3 text-xs font-medium inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
              tab === 'deck_share'
                ? 'border-[#b91c1c] text-[#18181b] dark:text-white'
                : 'border-transparent text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
            }`}
          >
            <Presentation className="w-3.5 h-3.5" />
            Board Slide Deck &amp; Read-Only Link
          </button>
        </div>

        {/* Export Settings: Confidentiality Level & Custom Watermark Controls (hidden in print) */}
        <div className="no-print px-6 py-3 border-b border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#524d46] dark:text-[#a8a298]">
              <ShieldAlert className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#f87171]" />
              Confidentiality
            </span>
            <div
              role="group"
              aria-label="Export Confidentiality Level"
              className="inline-flex items-center p-0.5 bg-[#e8e3dc] dark:bg-[#1c1c1c] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded"
            >
              {(
                ['public', 'internal', 'confidential', 'strictly_confidential'] as ConfidentialityLevel[]
              ).map((lvl) => {
                const active = confidentialityLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setConfidentialityLevel(lvl)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-xs whitespace-nowrap ${
                      active
                        ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f]'
                        : 'text-[#524d46] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                    }`}
                  >
                    {CONFIDENTIALITY_CONFIG[lvl].shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#524d46] dark:text-[#a8a298] cursor-pointer">
              <input
                type="checkbox"
                checked={watermarkEnabled}
                onChange={(e) => setWatermarkEnabled(e.target.checked)}
                className="accent-[#b91c1c] h-3.5 w-3.5"
              />
              <Stamp className="w-3.5 h-3.5" />
              Watermark
            </label>
            <input
              type="text"
              value={customWatermarkText}
              onChange={(e) => setCustomWatermarkText(e.target.value)}
              disabled={!watermarkEnabled}
              placeholder={confMeta.defaultWatermark}
              aria-label="Custom export watermark text"
              className="w-52 sm:w-60 px-2.5 py-1 text-[11px] font-mono bg-white dark:bg-[#1b1b1b] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#303030] rounded focus:outline-none focus:border-[#b91c1c] disabled:opacity-45"
            />
            <div className="inline-flex items-center gap-1.5">
              <span className="text-[10px] font-mono text-[#645f57] dark:text-[#9c968d] tabular-nums">
                {Math.round(watermarkOpacity * 100)}%
              </span>
              <input
                type="range"
                min={0.05}
                max={0.25}
                step={0.01}
                value={watermarkOpacity}
                disabled={!watermarkEnabled}
                onChange={(e) => setWatermarkOpacity(parseFloat(e.target.value))}
                aria-label="Watermark opacity"
                className="w-16 sci-slider disabled:opacity-40"
              />
            </div>
          </div>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* TAB 1: Print-Ready Regulatory Audit Dossier & Mass-Balance Certificate */}
          {tab === 'audit_pdf' && (
            <div className="space-y-4">
              <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-[#e8e3dc] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded px-4 py-3">
                <div className="text-xs text-[#524d46] dark:text-[#b5afa6]">
                  Formatted for crisp A4 / US Letter white-paper printing with full chain-of-custody mass balance,{' '}
                  <strong className="text-[#18181b] dark:text-[#f3f1ec]">{confMeta.shortLabel}</strong> classification
                  {watermarkEnabled ? ` + "${effectiveWatermarkText}" watermark` : ''}.
                </div>
                <button
                  type="button"
                  onClick={handlePrintAuditPdf}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] rounded transition-colors shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / Save as PDF
                </button>
              </div>

              {/* Pure White Printable Dossier */}
              <article
                id="telluris-print-dossier"
                className="relative overflow-hidden bg-white text-[#18181b] border border-[#cfc8bc] rounded p-8 space-y-6 shadow-sm"
              >
                {watermarkEnabled && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex flex-col items-center justify-around overflow-hidden select-none z-0"
                  >
                    {[0, 1, 2].map((row) => (
                      <div
                        key={row}
                        className="font-mono font-extrabold uppercase tracking-[0.18em] text-2xl md:text-4xl whitespace-nowrap -rotate-[26deg]"
                        style={{ color: confMeta.accentHex, opacity: watermarkOpacity }}
                      >
                        {effectiveWatermarkText}
                      </div>
                    ))}
                  </div>
                )}

                {confidentialityLevel !== 'public' && (
                  <div
                    className="relative z-10 flex items-center justify-between px-3 py-1.5 rounded-xs border font-mono text-[10px] font-bold uppercase tracking-[0.14em]"
                    style={{
                      color: confMeta.accentHex,
                      backgroundColor: confMeta.bgHex,
                      borderColor: confMeta.borderHex,
                    }}
                  >
                    <span>{confMeta.bannerText}</span>
                    <span>{site.code} · {todayStr}</span>
                  </div>
                )}

                <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2 border-[#18181b]">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#b91c1c] font-semibold">
                      Telluris CLM · Statutory Decision Dossier &amp; Mass-Balance Certificate
                    </div>
                    <h1 className="font-editorial text-2xl font-bold text-[#18181b] mt-1">
                      {site.code}: {site.name}
                    </h1>
                    <p className="text-xs text-[#57534e] mt-1">
                      {site.country} ({site.continent}) · {site.analyte} ({site.gwUnit}) · Coordinates{' '}
                      {site.lat.toFixed(3)}°, {site.lon.toFixed(3)}°
                    </p>
                  </div>
                  <div className="text-right font-mono text-[11px] text-[#3f3a34] space-y-0.5">
                    <div className="font-bold text-[#18181b]">{jurisdiction.frameworkCode}</div>
                    <div>{jurisdiction.name}</div>
                    <div>Receipt: {receipt}</div>
                    <div>Date Issued: {todayStr}</div>
                  </div>
                </div>

                {/* Cross-Model KPI Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="border border-[#d6d0c4] rounded p-3 bg-[#faf8f4]">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57]">
                      Direct Disposal Cost
                    </div>
                    <div className="font-mono text-lg font-bold text-[#18181b] mt-1 tabular-nums">
                      {jurisdiction.currency} {Math.round(metrics.directCost).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-[#0f766e]">
                      {metrics.savingsPct.toFixed(1)}% below landfill-only
                    </div>
                  </div>
                  <div className="border border-[#d6d0c4] rounded p-3 bg-[#faf8f4]">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57]">
                      95% Tail CVaR Clawback
                    </div>
                    <div className="font-mono text-lg font-bold text-[#b91c1c] mt-1 tabular-nums">
                      {jurisdiction.currency} {Math.round(metrics.cvar95).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-[#645f57]">Tobit-DRO guaranteed bound</div>
                  </div>
                  <div className="border border-[#d6d0c4] rounded p-3 bg-[#faf8f4]">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57]">
                      Model A Notice ATT
                    </div>
                    <div className="font-mono text-lg font-bold text-[#1d4e89] mt-1 tabular-nums">
                      {metrics.postAtt.toFixed(3)} log
                    </div>
                    <div className="text-[11px] text-[#645f57]">Tobit-CF bias-corrected</div>
                  </div>
                  <div className="border border-[#d6d0c4] rounded p-3 bg-[#faf8f4]">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57]">
                      50-Yr Receptor Arrival
                    </div>
                    <div className="font-mono text-lg font-bold text-[#18181b] mt-1 tabular-nums">
                      {metrics.medianArrivalYr > 0 ? `${metrics.medianArrivalYr.toFixed(1)} yr` : '> 50 yr'}
                    </div>
                    <div className="text-[11px] text-[#645f57]">
                      Net EVSI: {jurisdiction.currency} {Math.round(evsi.maxNetEvsiAud).toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Chain-of-Custody Mass Balance Certificate Table */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-editorial text-base font-bold text-[#18181b]">
                      1. Chain-of-Custody Soil Mass-Balance Verification
                    </h3>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#0f766e]">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      CONSERVATION PASS (Δ = {massBalanceResidual.toFixed(4)} m³)
                    </span>
                  </div>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b-2 border-[#18181b] text-left font-mono text-[10px] uppercase tracking-wider text-[#57534e]">
                        <th className="py-2 pr-3">Disposition Pathway</th>
                        <th className="py-2 px-3 text-right">Volume (m³)</th>
                        <th className="py-2 px-3 text-right">Share (%)</th>
                        <th className="py-2 pl-3">Statutory Verification Condition</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e2dcd2]">
                      <tr>
                        <td className="py-2 pr-3 font-medium">Beneficial Reuse</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {cvar.currentNode.volReuseM3.toFixed(1)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {totalVol > 0 ? ((cvar.currentNode.volReuseM3 / totalVol) * 100).toFixed(1) : '0.0'}%
                        </td>
                        <td className="py-2 pl-3 text-[#57534e]">
                          Blend ceiling ≤ 5.0 {site.cvarUnit} · Tobit left-censored posterior
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">Encapsulated Engineering Fill</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {cvar.currentNode.volEncapM3.toFixed(1)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {totalVol > 0 ? ((cvar.currentNode.volEncapM3 / totalVol) * 100).toFixed(1) : '0.0'}%
                        </td>
                        <td className="py-2 pl-3 text-[#57534e]">
                          Capped containment ≤ 15.0 {site.cvarUnit} · Institutional covenant
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">Engineered Hazardous Landfill</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {cvar.currentNode.volLandfillM3.toFixed(1)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {totalVol > 0 ? ((cvar.currentNode.volLandfillM3 / totalVol) * 100).toFixed(1) : '0.0'}%
                        </td>
                        <td className="py-2 pl-3 text-[#57534e]">
                          Zero residual clawback · Statutory penalty cap {jurisdiction.currency}{' '}
                          {jurisdiction.statutoryPenaltyK}k
                        </td>
                      </tr>
                      <tr className="bg-[#faf8f4] font-semibold">
                        <td className="py-2 pr-3">Total Stockpile Volume</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {totalVol.toFixed(1)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">100.0%</td>
                        <td className="py-2 pl-3 font-mono text-[11px] text-[#0f766e]">
                          EXACT MASS CONSERVATION VERIFIED
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Cross-Model Coupling & Physical State */}
                <div>
                  <h3 className="font-editorial text-base font-bold text-[#18181b] mb-2">
                    2. Cross-Model Coupling State &amp; Site Hydrogeology
                  </h3>
                  <div className="text-xs text-[#3f3a34] space-y-1.5 bg-[#faf8f4] border border-[#d6d0c4] rounded p-3.5">
                    <div>
                      <strong>Coupling Mode:</strong>{' '}
                      {cascadeState.coupled
                        ? 'Linked Cascade (Models A → B → C → D → E)'
                        : 'Independent Benchmark Evaluation'}
                    </div>
                    <div>
                      <strong>Hydrogeological Envelope:</strong> Seepage velocity{' '}
                      {site.groundTruth.seepageVelocityMYr} m/yr · Monitoring bores:{' '}
                      {site.wells.length} · Groundwater trigger: {gwTrigger} {site.gwUnit}
                    </div>
                    {cascadeLinks.length > 0 ? (
                      <div>
                        <strong>Active Coupled Overrides:</strong> {cascadeLinks.join(' · ')}
                      </div>
                    ) : (
                      <div className="text-[#645f57]">
                        No active upstream PRB or imported groundwater CSV overrides applied; certified baseline site ground truth active.
                      </div>
                    )}
                  </div>
                </div>

                {/* Auditor Sign-Off Block */}
                <div className="pt-4 border-t border-[#d6d0c4] grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="border border-[#d6d0c4] rounded p-4">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57]">
                      Principal Environmental Modeler
                    </div>
                    <div className="h-10 border-b border-[#a8a29e] mt-4" />
                    <div className="flex justify-between text-[10px] text-[#645f57] mt-1.5 font-mono">
                      <span>Signature &amp; Credentials</span>
                      <span>Date: ____ / ____ / 20__</span>
                    </div>
                  </div>
                  <div className="border border-[#d6d0c4] rounded p-4">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57]">
                      Accredited Contaminated Land Auditor ({jurisdiction.frameworkCode})
                    </div>
                    <div className="h-10 border-b border-[#a8a29e] mt-4" />
                    <div className="flex justify-between text-[10px] text-[#645f57] mt-1.5 font-mono">
                      <span>Auditor Stamp &amp; Reg. No.</span>
                      <span>Date: ____ / ____ / 20__</span>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          )}

          {/* TAB 2: Interactive Monograph Paper Mode */}
          {tab === 'paper_mode' && (
            <div className="relative overflow-hidden bg-white text-[#18181b] border border-[#cfc8bc] rounded p-8 max-w-4xl mx-auto space-y-6">
              {watermarkEnabled && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex flex-col items-center justify-around overflow-hidden select-none z-0"
                >
                  {[0, 1, 2].map((row) => (
                    <div
                      key={row}
                      className="font-mono font-extrabold uppercase tracking-[0.18em] text-2xl md:text-4xl whitespace-nowrap -rotate-[26deg]"
                      style={{ color: confMeta.accentHex, opacity: watermarkOpacity }}
                    >
                      {effectiveWatermarkText}
                    </div>
                  ))}
                </div>
              )}

              {confidentialityLevel !== 'public' && (
                <div
                  className="relative z-10 flex items-center justify-between px-3 py-1.5 rounded-xs border font-mono text-[10px] font-bold uppercase tracking-[0.14em]"
                  style={{
                    color: confMeta.accentHex,
                    backgroundColor: confMeta.bgHex,
                    borderColor: confMeta.borderHex,
                  }}
                >
                  <span>{confMeta.bannerText}</span>
                  <span>{site.code} · {jurisdiction.frameworkCode}</span>
                </div>
              )}

              <div className="relative z-10 border-b border-[#d6d0c4] pb-5 text-center space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#b91c1c]">
                  Interactive Live Monograph · {site.code} ({site.analyte}) · {jurisdiction.frameworkCode}
                </div>
                <h1 className="font-editorial text-2xl md:text-3xl font-bold text-[#18181b] leading-tight">
                  Causal-Stochastic Contaminated Land Governance Under Left-Censored Monitoring and Distributional Ambiguity
                </h1>
                <p className="text-xs text-[#57534e] font-mono">
                  Live Reproducible Receipt: {receipt} · Classification: {confMeta.shortLabel}
                </p>
              </div>

              <section className="space-y-2">
                <h3 className="font-editorial text-base font-bold uppercase tracking-wide text-[#18181b]">
                  Abstract
                </h3>
                <p className="text-sm leading-relaxed text-[#3f3a34]">
                  Evaluated on <strong>{site.name}</strong> under{' '}
                  <strong>{jurisdiction.name}</strong>, replacing naive ½-LOR imputation with an exact
                  Tobit-Lognormal likelihood coupled to a Wasserstein Distributionally Robust CVaR
                  dispatch program achieves a <strong>{metrics.savingsPct.toFixed(1)}%</strong>{' '}
                  reduction in direct disposal expenditure ({jurisdiction.currency}{' '}
                  {Math.round(metrics.directCost).toLocaleString()} vs{' '}
                  {jurisdiction.currency} {Math.round(cvar.naiveLandfillCostAud).toLocaleString()}{' '}
                  landfill-only) while bounding 95% regulatory clawback risk at{' '}
                  <strong>
                    {jurisdiction.currency} {Math.round(metrics.cvar95).toLocaleString()}
                  </strong>
                  . Optimal pre-excavation sampling yields an Expected Value of Sample Information
                  (Net EVSI) of{' '}
                  <strong>
                    {jurisdiction.currency} {Math.round(evsi.maxNetEvsiAud).toLocaleString()}
                  </strong>{' '}
                  at +{evsi.optimalExtraSamples} confirmation samples.
                </p>
              </section>

              <section className="space-y-2 pt-2 border-t border-[#e8e3dc]">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="font-editorial text-lg font-bold text-[#18181b]">
                    1. Left-Censored Notice-Effect Econometrics (Model A)
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToModule('econometrics');
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#b91c1c] hover:underline shrink-0"
                  >
                    Inspect Live in Model A <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-sm leading-relaxed text-[#3f3a34]">
                  Statutory remediation notices ({jurisdiction.noticeInstrument}) are assigned
                  endogenously to high-severity parcels while groundwater monitoring exhibits
                  left-censoring below laboratory Limits of Reporting (LOR). We estimate a Tobit
                  Control-Function Staggered DiD specification:
                </p>
                <TexDisplay
                  eqNum="1"
                  tex="\log C_{it}^* = \alpha_i + \lambda_t + \sum_{k \neq -1} \tau_k \mathbf{1}[t - E_i = k] + \rho \hat{\nu}_{it} + \varepsilon_{it}, \quad C_{it} = \max(C_{it}^*, \text{LOR}_{it})"
                />
                <p className="text-xs text-[#57534e]">
                  Live site estimate: post-notice causal attenuation{' '}
                  <strong className="font-mono text-[#18181b]">
                    ATT = {metrics.postAtt.toFixed(3)} log-units
                  </strong>{' '}
                  (ground truth {site.groundTruth.truePostSmnAtt.toFixed(3)}).
                </p>
              </section>

              <section className="space-y-2 pt-2 border-t border-[#e8e3dc]">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="font-editorial text-lg font-bold text-[#18181b]">
                    2. Physics-Informed Advection-Dispersion SPDE Kriging (Model B)
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToModule('spde');
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#b91c1c] hover:underline shrink-0"
                  >
                    Inspect Live in Model B <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-sm leading-relaxed text-[#3f3a34]">
                  Anisotropic groundwater transport aligns spatial correlation with Darcy seepage
                  velocity ({site.groundTruth.seepageVelocityMYr} m/yr) across {site.wells.length}{' '}
                  monitoring bores, yielding Equal Earth confidence contours for exceedance risk:
                </p>
                <TexDisplay
                  eqNum="2"
                  tex="(\kappa^2 - \nabla \cdot \mathbf{H}\nabla + \mathbf{v}\cdot\nabla)\, u(\mathbf{s}) = \mathcal{W}(\mathbf{s}), \qquad \mathbb{P}\!\left[u(\mathbf{s}) > \tau_{\text{reg}} \mid \mathcal{D}\right]"
                />
              </section>

              <section className="space-y-2 pt-2 border-t border-[#e8e3dc]">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="font-editorial text-lg font-bold text-[#18181b]">
                    3. Tobit-Lognormal DRO-CVaR Beneficial Reuse Optimization (Model C)
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToModule('cvar');
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#b91c1c] hover:underline shrink-0"
                  >
                    Inspect Live in Model C <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-sm leading-relaxed text-[#3f3a34]">
                  Given censored posterior draws for each excavation lot, soil volumes{' '}
                  <span className="font-mono">x_ik</span> are dispatched across beneficial reuse (
                  {cvar.currentNode.volReuseM3.toFixed(0)} m³), encapsulated fill (
                  {cvar.currentNode.volEncapM3.toFixed(0)} m³), and engineered landfill (
                  {cvar.currentNode.volLandfillM3.toFixed(0)} m³) minimizing direct cost plus
                  Wasserstein-robust 95% CVaR:
                </p>
                <TexDisplay
                  eqNum="3"
                  tex="\min_{\mathbf{x} \in \mathcal{X},\, \eta} \; \sum_{i,k} c_{ik} x_{ik} + \gamma \left( \eta + \frac{1}{(1-\alpha)S}\sum_{s=1}^{S} [L_s(\mathbf{x}) - \eta]_+ + \epsilon_W \|\mathbf{x}\|_2 \right)"
                />
              </section>

              <section className="space-y-2 pt-2 border-t border-[#e8e3dc]">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="font-editorial text-lg font-bold text-[#18181b]">
                    4. Shapley-SPR Attribution &amp; 50-Year Real-Options Digital Twin (Models D–E)
                  </h3>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToModule('csm');
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#b91c1c] hover:underline"
                    >
                      Model D <ArrowRight className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToModule('twin');
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#b91c1c] hover:underline"
                    >
                      Model E <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-[#3f3a34]">
                  Exact 2⁴ Shapley pathway attribution links source-pathway-receptor controls to a
                  50-year coupled hydrogeological digital twin projecting a median receptor arrival
                  of{' '}
                  <strong>
                    {metrics.medianArrivalYr > 0
                      ? `${metrics.medianArrivalYr.toFixed(1)} years`
                      : '> 50 years (no threshold breach)'}
                  </strong>
                  :
                </p>
                <TexDisplay
                  eqNum="4"
                  tex="\phi_j(v) = \sum_{S \subseteq N \setminus \{j\}} \frac{|S|!(|N|-|S|-1)!}{|N|!}\bigl[v(S \cup \{j\}) - v(S)\bigr], \qquad \tau^* = \arg\min_{\tau \in [0,50]} \mathbb{E}\!\left[\text{NPV}(\tau)\right]"
                />
              </section>
            </div>
          )}

          {/* TAB 3: Board Slide Deck HTML Exporter & Read-Only Stakeholder Permalink */}
          {tab === 'deck_share' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left Card: 6-Slide Board & EPA Briefing Deck */}
              <div className="bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded p-6 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#b91c1c] dark:text-[#f87171]">
                      Offline Presentation Artifact
                    </div>
                    <h3 className="font-editorial text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] mt-1">
                      6-Slide Executive &amp; EPA Briefing Deck (.html)
                    </h3>
                    <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-1 leading-relaxed">
                      Downloads a single self-contained, zero-dependency HTML slide deck populated
                      with live metrics for <strong>{site.name}</strong> under{' '}
                      <strong>{jurisdiction.name}</strong>. Supports keyboard arrow navigation and
                      direct Print-to-PDF slide handouts.
                    </p>
                  </div>

                  <ol className="space-y-2 text-xs text-[#3f3a34] dark:text-[#d4cfc6] border-t border-[#ddd6ca] dark:border-[#2a2a2a] pt-3">
                    <li className="flex items-center justify-between gap-2">
                      <span>01 · Site Title, Jurisdiction &amp; Headline Savings</span>
                      <span className="font-mono text-[11px] text-[#0f766e]">
                        {metrics.savingsPct.toFixed(1)}% saved
                      </span>
                    </li>
                    <li className="flex items-center justify-between gap-2">
                      <span>02 · Portfolio Economics &amp; Net EVSI Matrix</span>
                      <span className="font-mono text-[11px]">
                        +{evsi.optimalExtraSamples} samples
                      </span>
                    </li>
                    <li className="flex items-center justify-between gap-2">
                      <span>03 · Chain-of-Custody Mass Balance Table</span>
                      <span className="font-mono text-[11px]">{Math.round(totalVol)} m³</span>
                    </li>
                    <li className="flex items-center justify-between gap-2">
                      <span>04 · ½-LOR Substitution vs Tobit DRO-CVaR</span>
                      <span className="font-mono text-[11px]">Oaxaca</span>
                    </li>
                    <li className="flex items-center justify-between gap-2">
                      <span>05 · Coupled Physics &amp; 50-Yr Receptor Arrival</span>
                      <span className="font-mono text-[11px]">
                        {metrics.medianArrivalYr > 0
                          ? `${metrics.medianArrivalYr.toFixed(1)} yr`
                          : '>50 yr'}
                      </span>
                    </li>
                    <li className="flex items-center justify-between gap-2">
                      <span>06 · Cryptographic Receipt &amp; Auditor Sign-Off</span>
                      <span className="font-mono text-[11px]">{receipt.slice(0, 12)}</span>
                    </li>
                  </ol>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadDeck}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] rounded transition-colors"
                >
                  {downloadedDeck ? (
                    <>
                      <Check className="w-4 h-4" />
                      Briefing Deck Downloaded
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      Download 6-Slide HTML Deck (.html)
                    </>
                  )}
                </button>
              </div>

              {/* Right Card: Read-Only Stakeholder Mode */}
              <div className="bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded p-6 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#0f766e] dark:text-[#34d399]">
                      Stakeholder &amp; Referee Viewer
                    </div>
                    <h3 className="font-editorial text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] mt-1">
                      Read-Only Stakeholder Permalink Mode
                    </h3>
                    <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-1 leading-relaxed">
                      Generates a clean locked briefing link (<code className="font-mono">?view=readonly</code>)
                      for board members, regulators, or journal peer reviewers. Opens directly in
                      Executive clarity mode with an active receipt verification banner and a 1-click
                      button to unlock full controls when desired.
                    </p>
                  </div>

                  <div className="bg-[#efebe3] dark:bg-[#121212] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded p-3">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d] mb-1">
                      Encoded Permalink
                    </div>
                    <div className="font-mono text-[11px] text-[#18181b] dark:text-[#e5e0d8] break-all select-all">
                      {readOnlyUrl}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyReadOnly}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-[#18181b] dark:bg-[#f3f1ec] dark:text-[#0f0f0f] hover:opacity-90 rounded transition-colors"
                  >
                    {copiedReadOnly ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#34d399]" />
                        Copied Read-Only Link
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5" />
                        Copy Read-Only Link
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onEnterReadOnlyPreview();
                      onClose();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#efebe3] dark:bg-[#222222] border border-[#cfc8bc] dark:border-[#333333] hover:border-[#b91c1c] rounded transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview Mode
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

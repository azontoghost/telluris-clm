import React, { useEffect, useMemo, useState } from 'react';
import {
  BenchmarkSite,
  JURISDICTIONS,
  MAKEFILE_CONTENT,
  PARQUET_CONTRACTS,
  POLYGLOT_SNIPPETS,
  RegulatoryRuleGraph,
} from '../data/benchmarks';
import { solveCvarReuse } from '../models/cvarReuse';
import { runEconometricsModel } from '../models/econometrics';
import { runDigitalTwin } from '../models/digitalTwin';
import {
  computeEvsiAnalysis,
  runCrossModuleVerificationSuite,
} from '../models/advancedDecisionScience';
import { buildBibtexCitation, buildDecisionMemorandumHtml } from '../utils/reproducibility';
import { downloadOverleafStarterZip } from '../utils/overleafZipKit';
import { runLiveParityAndExternalValidation } from '../utils/parityVerifier';
import {
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileText,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';

export type DrawerTab =
  | 'manuscript'
  | 'verification'
  | 'parity'
  | 'contracts'
  | 'makefile'
  | 'polyglot'
  | 'rule_graph';

interface PipelineContractsDrawerProps {
  open: boolean;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  initialTab?: DrawerTab;
}

export const PipelineContractsDrawer: React.FC<PipelineContractsDrawerProps> = ({
  open,
  onClose,
  site,
  jurisdiction,
  receipt,
  initialTab = 'manuscript',
}) => {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [selectedArtifact, setSelectedArtifact] = useState<string>('pareto_frontier.parquet');
  const [codeLang, setCodeLang] = useState<'yaml' | 'sensitivity' | 'python' | 'r' | 'stata' | 'pytest'>('yaml');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showMemoPreview, setShowMemoPreview] = useState(false);
  const [zipping, setZipping] = useState(false);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const kitArtifacts = useMemo(() => {
    if (!open) return null;
    const cvar = solveCvarReuse(site, jurisdiction, {
      volumeScale: 1.0,
      riskAversionGamma: 0.6,
      alpha: 0.95,
      lorMultiplier: 1.0,
      reuseBlendCap: 5.0,
      encapBlendCap: 15.0,
      allowL3Reuse: false,
      enforceBlendingCaps: true,
      wassersteinRadius: 0.05,
    });
    const evsi = computeEvsiAnalysis(cvar, 0.6);
    const verification = runCrossModuleVerificationSuite(site, jurisdiction);
    const eco = runEconometricsModel(site, jurisdiction, {
      censoringFraction: 0.42,
      selectionBiasRho: 0.55,
      instrumentStrengthF: 26,
      showGroundTruth: true,
    });
    const twin = runDigitalTwin(site, jurisdiction, {
      rainfallDeltaPct: 0.2,
      pumpingRateM3Day: 80,
      remediationCutoffYr: 15,
      controlDecayHazard: 0.022,
    });
    const bibtex = buildBibtexCitation(site, jurisdiction);
    const memoHtml = buildDecisionMemorandumHtml({
      site,
      jurisdiction,
      receipt,
      cvarSummary: {
        totalVol: cvar.totalVolumeM3,
        directCost: cvar.currentNode.directCostAud,
        cvar95: cvar.currentNode.cvarAud,
        savingsPct: cvar.savingsPct,
        shadowReuse: cvar.currentNode.shadowPriceReuse,
        reuseVol: cvar.currentNode.volReuseM3,
        encapVol: cvar.currentNode.volEncapM3,
        landfillVol: cvar.currentNode.volLandfillM3,
      },
      ecoSummary: {
        postAtt: eco.summaries[0].postAtt,
        naiveBiasPct: eco.summaries[2].biasPct,
        coverage: eco.summaries[0].ci95Coverage,
      },
      twinSummary: {
        medianArrivalYr: twin.medianArrivalYr,
        prob50Yr: twin.probExceedWithin50Yr,
        nextReviewRisk: twin.nextReviewRiskScore,
      },
    });
    const parityRows = runLiveParityAndExternalValidation();
    return { cvar, evsi, verification, eco, twin, bibtex, memoHtml, parityRows };
  }, [open, site, jurisdiction, receipt]);

  if (!open || !kitArtifacts) return null;

  const activeContract =
    PARQUET_CONTRACTS.find((c) => c.artifact === selectedArtifact) ?? PARQUET_CONTRACTS[0];

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleDownloadMemoHtml = () => {
    const blob = new Blob([kitArtifacts.memoHtml], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `telluris_decision_memo_${site.code.toLowerCase()}_${jurisdiction.id}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadOverleafZip = async () => {
    if (zipping) return;
    setZipping(true);
    try {
      await downloadOverleafStarterZip({
        site,
        jurisdiction,
        receipt,
        cvar: kitArtifacts.cvar,
        evsi: kitArtifacts.evsi,
        verification: kitArtifacts.verification,
      });
    } finally {
      setZipping(false);
    }
  };

  const handleDownloadAuditCert = () => {
    const cert = {
      platform: 'Telluris CLM',
      receipt,
      generatedAt: new Date().toISOString(),
      site: { code: site.code, name: site.name, analyte: site.analyte },
      jurisdiction: { id: jurisdiction.id, frameworkCode: jurisdiction.frameworkCode },
      passedCount: kitArtifacts.verification.filter((v) => v.passed).length,
      totalCount: kitArtifacts.verification.length,
      invariants: kitArtifacts.verification,
    };
    const blob = new Blob([JSON.stringify(cert, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `telluris_audit_certificate_${site.code.toLowerCase()}_${jurisdiction.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportBundle = () => {
    const bundle = {
      platform: 'Telluris CLM',
      runReceipt: receipt,
      exportedAt: new Date().toISOString(),
      bibtex: kitArtifacts.bibtex,
      latexParetoTable: kitArtifacts.cvar.latexTable,
      verificationSuite: kitArtifacts.verification,
      benchmarkSite: {
        code: site.code,
        name: site.name,
        analyte: site.analyte,
        groundTruth: site.groundTruth,
      },
      regulatoryRuleGraph: jurisdiction,
      parquetContracts: PARQUET_CONTRACTS,
      makefile: MAKEFILE_CONTENT,
      scripts: POLYGLOT_SNIPPETS,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `telluris_clm_manuscript_kit_${site.code.toLowerCase()}_${jurisdiction.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const passedInvariants = kitArtifacts.verification.filter((v) => v.passed).length;
  const passedParity = kitArtifacts.parityRows.filter((p) => p.passed).length;

  const handleDownloadParityJson = () => {
    const payload = {
      platform: 'Telluris CLM',
      receipt,
      verifiedAtIso: new Date().toISOString(),
      passed: passedParity,
      total: kitArtifacts.parityRows.length,
      checks: kitArtifacts.parityRows,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `telluris_parity_validation_${site.code.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Reproducible Polyglot Architecture and Export Bundle"
    >
      <div className="w-full max-w-4xl bg-[#f4f1ea] dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec] h-full border-l border-[#cfc8bc] dark:border-[#2a2a2a] flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-[#cfc8bc] dark:border-[#2a2a2a] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-bold text-[#18181b] dark:text-[#f3f1ec]">
              Reproducible Polyglot Architecture &amp; Apache Parquet Contracts
            </h2>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
              {site.code}: {site.name} · {jurisdiction.name}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleDownloadOverleafZip()}
              disabled={zipping}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#b91c1c] rounded transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Archive className="w-3.5 h-3.5" />
              {zipping ? 'Building ZIP…' : 'Overleaf / Zenodo (.zip)'}
            </button>
            <button
              type="button"
              onClick={handleExportBundle}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1f1f1f] border border-[#cfc8bc] dark:border-[#333333] hover:border-[#b91c1c] rounded transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close panel"
              className="p-2 text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white rounded hover:bg-[#e8e3dc] dark:hover:bg-[#222222] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Drawer Segmented Navigation */}
        <div className="px-6 py-3 bg-[#ece7de] dark:bg-[#111111] border-b border-[#cfc8bc] dark:border-[#2a2a2a] flex items-center gap-1 overflow-x-auto shrink-0">
          {(
            [
              ['manuscript', 'Export Kit & Templates'],
              ['verification', `Verification Suite (${passedInvariants}/${kitArtifacts.verification.length})`],
              ['parity', `Cross-Lang Parity (${passedParity}/${kitArtifacts.parityRows.length})`],
              ['contracts', 'Parquet Contracts (8)'],
              ['makefile', 'Makefile DAG'],
              ['polyglot', 'Python / R / Stata / pytest'],
              ['rule_graph', 'Regulatory Rule Graph'],
            ] as [DrawerTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'bg-[#b91c1c] text-white'
                  : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'parity' && (
            <div className="space-y-5">
              <div className="p-4 rounded-md border border-[#cfc8bc] dark:border-[#2b2b2b] bg-[#f8f5ef] dark:bg-[#1a1a1a] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0f766e] dark:text-[#34d399] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    Cross-Language Numerical Parity &amp; External Validation ({passedParity}/{kitArtifacts.parityRows.length})
                  </div>
                  <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-1">
                    Verified live in-browser against <code className="font-mono">benchmarks/parity_vectors.json</code> (TS · Python · R · Rust/WASM) and published Helsel NADA2 / US EPA Superfund references.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadParityJson}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0f766e] hover:bg-[#0d5f59] rounded shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Parity Report (.json)
                </button>
              </div>

              <div className="border border-[#cfc8bc] dark:border-[#2a2a2a] rounded overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#ece7de] dark:bg-[#1b1b1b] text-[#524d46] dark:text-[#a8a298] border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
                    <tr>
                      <th className="px-3 py-2">ID</th>
                      <th className="px-3 py-2">Benchmark / Reference</th>
                      <th className="px-3 py-2">Expected</th>
                      <th className="px-3 py-2">Computed Live</th>
                      <th className="px-3 py-2 text-right">|Residual|</th>
                      <th className="px-3 py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e0d9ce] dark:divide-[#262626] bg-white dark:bg-[#161616]">
                    {kitArtifacts.parityRows.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2.5 font-mono font-semibold text-[#b91c1c] dark:text-[#f87171]">
                          {row.id}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-[#18181b] dark:text-[#f3f1ec]">
                            {row.name}
                          </div>
                          <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                            {row.suite} · {row.referenceSource}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px]">{row.expected}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-[#1d4e89] dark:text-[#60a5fa]">
                          {row.computed}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[11px]">
                          {row.absResidual.toExponential(1)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-[11px]">
                          {row.passed ? (
                            <span className="inline-flex items-center gap-1 text-[#0f766e] dark:text-[#34d399] font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> PASS
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#b91c1c] font-semibold">
                              <XCircle className="w-3.5 h-3.5" /> FAIL
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {tab === 'verification' && (
            <div className="space-y-5">
              <div className="p-4 rounded-md border border-[#cfc8bc] dark:border-[#2b2b2b] bg-[#f8f5ef] dark:bg-[#1a1a1a] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0f766e] dark:text-[#34d399] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    Cross-Module Mathematical Invariant Verification (Models A–E)
                  </div>
                  <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-1">
                    Live falsifiability audit for {site.code} under {jurisdiction.name} ({passedInvariants}/{kitArtifacts.verification.length} passed · {receipt}).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadAuditCert}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0f766e] hover:bg-[#0d5f59] rounded transition-colors shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Audit Certificate (.json)
                </button>
              </div>

              <div className="border border-[#cfc8bc] dark:border-[#2a2a2a] rounded overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#ece7de] dark:bg-[#1d1d1d] border-b border-[#cfc8bc] dark:border-[#2a2a2a] text-[#524d46] dark:text-[#a8a298]">
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium">Module</th>
                      <th className="py-2.5 px-3 font-medium">Mathematical Invariant</th>
                      <th className="py-2.5 px-3 font-medium text-right">Measured</th>
                      <th className="py-2.5 px-3 font-medium text-right">Tolerance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#d8d2c7] dark:divide-[#262626]">
                    {kitArtifacts.verification.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 px-3">
                          {item.passed ? (
                            <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#0f766e] dark:text-[#34d399]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              PASS
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#b91c1c] dark:text-[#f87171]">
                              <XCircle className="w-3.5 h-3.5" />
                              FAIL
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#18181b] dark:text-[#f3f1ec] whitespace-nowrap">
                          {item.module}
                        </td>
                        <td className="py-2.5 px-3 text-[#524d46] dark:text-[#a8a298]">
                          {item.invariant}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-right text-[#18181b] dark:text-[#f3f1ec] whitespace-nowrap">
                          {item.measured}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-right text-[#645f57] dark:text-[#9c968d] whitespace-nowrap">
                          {item.tolerance}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {tab === 'manuscript' && (
            <div className="space-y-6">
              {/* SHA-256 Deterministic Run Receipt */}
              <div className="p-4 rounded-md border border-[#cfc8bc] dark:border-[#2b2b2b] bg-[#f8f5ef] dark:bg-[#1a1a1a] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9a7332]">
                    Deterministic Reproducibility Receipt
                  </div>
                  <div className="font-mono text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
                    {receipt}
                  </div>
                  <div className="text-[11px] text-[#645f57] dark:text-[#9c968d] mt-0.5">
                    Stamped onto every 300 DPI monograph figure, CSV export, and Executive Decision Memorandum.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('receipt', receipt)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#efebe3] dark:bg-[#242424] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c] transition-colors"
                >
                  {copiedKey === 'receipt' ? (
                    <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'receipt' ? 'Copied' : 'Copy Receipt'}
                </button>
              </div>

              {/* Executive Decision Memorandum */}
              <div className="p-5 rounded-md border border-[#cfc8bc] dark:border-[#2b2b2b] bg-[#f8f5ef] dark:bg-[#1a1a1a] space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                      <FileText className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />
                      <span>Executive Decision Memorandum (Print-to-PDF Ready HTML)</span>
                    </div>
                    <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-1 leading-relaxed">
                      Synthesizes Model A CF-DiD compliance attenuation, Model C Tobit DRO-CVaR stockpile routing &amp; shadow prices, and Model E 50-year arrival risk for {site.code} under {jurisdiction.name}.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowMemoPreview((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#efebe3] dark:bg-[#242424] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c] transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {showMemoPreview ? 'Hide Preview' : 'Preview'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadMemoHtml}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#b91c1c] rounded transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Memo (.html)
                    </button>
                  </div>
                </div>
                {showMemoPreview && (
                  <div className="border border-[#d6d3cb] rounded bg-white overflow-hidden">
                    <iframe
                      title="Executive Decision Memorandum Preview"
                      srcDoc={kitArtifacts.memoHtml}
                      className="w-full h-[380px] bg-white"
                      sandbox="allow-same-origin"
                    />
                  </div>
                )}
              </div>

              {/* BibTeX Citation */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    BibTeX Software Citation
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('bibtex', kitArtifacts.bibtex)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#f8f5ef] dark:bg-[#1e1e1e] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#333333] rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] transition-colors"
                  >
                    {copiedKey === 'bibtex' ? (
                      <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === 'bibtex' ? 'Copied BibTeX' : 'Copy BibTeX'}
                  </button>
                </div>
                <pre className="p-4 bg-[#0b0b0b] text-[#f3f1ec] border border-[#2a2a2a] rounded text-xs font-mono overflow-x-auto leading-relaxed">
                  {kitArtifacts.bibtex}
                </pre>
              </div>
            </div>
          )}
          {tab === 'contracts' && (
            <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-6">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[#645f57] dark:text-[#9c968d] mb-2">
                  Immutable Artifacts
                </div>
                {PARQUET_CONTRACTS.map((contract) => (
                  <button
                    key={contract.artifact}
                    type="button"
                    onClick={() => setSelectedArtifact(contract.artifact)}
                    className={`w-full text-left px-3 py-2.5 rounded border text-xs transition-colors ${
                      selectedArtifact === contract.artifact
                        ? 'border-[#b91c1c] dark:border-[#dc2626] bg-[#b91c1c]/10 text-[#18181b] dark:text-white'
                        : 'border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1a1a1a] text-[#3f3f46] dark:text-[#d4d0c8] hover:bg-[#e8e3dc] dark:hover:bg-[#222222]'
                    }`}
                  >
                    <div className="font-mono font-medium truncate">{contract.artifact}</div>
                    <div className="text-[11px] text-[#645f57] dark:text-[#9c968d] mt-0.5 truncate">
                      {contract.layer}
                    </div>
                  </button>
                ))}
              </div>

              <div className="space-y-5 min-w-0">
                <div className="pb-4 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
                  <div className="text-xs text-[#645f57] dark:text-[#9c968d]">{activeContract.layer}</div>
                  <h3 className="text-lg font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
                    {activeContract.artifact}
                  </h3>
                  <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-2 leading-relaxed">
                    {activeContract.responsibility}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#524d46] dark:text-[#a8a298]">
                    <span>
                      Producer: <strong className="text-[#18181b] dark:text-[#f3f1ec]">{activeContract.producer}</strong>
                    </span>
                    <span>
                      Consumers:{' '}
                      <strong className="text-[#18181b] dark:text-[#f3f1ec]">
                        {activeContract.consumers.join(' · ')}
                      </strong>
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-mono text-[#716b63] dark:text-[#8c867e]">
                    Grain: {activeContract.rowGrain}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec] mb-2">
                    Apache Arrow Schema Definition
                  </div>
                  <div className="border border-[#cfc8bc] dark:border-[#2a2a2a] rounded overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#ece7de] dark:bg-[#1d1d1d] border-b border-[#cfc8bc] dark:border-[#2a2a2a] text-[#524d46] dark:text-[#a8a298]">
                          <th className="py-2 px-3 font-medium">Column</th>
                          <th className="py-2 px-3 font-medium">Arrow Type</th>
                          <th className="py-2 px-3 font-medium">Nullable</th>
                          <th className="py-2 px-3 font-medium">Description</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#d8d2c7] dark:divide-[#262626]">
                        {activeContract.columns.map((col) => (
                          <tr key={col.name}>
                            <td className="py-2 px-3 font-mono font-medium text-[#18181b] dark:text-[#f3f1ec]">
                              {col.name}
                            </td>
                            <td className="py-2 px-3 font-mono text-[#b91c1c] dark:text-[#f87171]">
                              {col.type}
                            </td>
                            <td className="py-2 px-3 font-mono text-[#645f57] dark:text-[#9c968d]">
                              {col.nullable ? 'true' : 'false'}
                            </td>
                            <td className="py-2 px-3 text-[#524d46] dark:text-[#a8a298]">
                              {col.desc}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'makefile' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs text-[#524d46] dark:text-[#a8a298]">
                  Deterministic end-to-end build DAG connecting Python ingestion, Stata/R econometrics, R SPDE kriging, Python Tobit-CVaR LP, 300 DPI monograph figures, and pytest contract verification.
                </p>
                <button
                  type="button"
                  onClick={() => handleCopy('makefile', MAKEFILE_CONTENT)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1e1e1e] border border-[#cfc8bc] dark:border-[#333333] rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] transition-colors shrink-0"
                >
                  {copiedKey === 'makefile' ? (
                    <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'makefile' ? 'Copied' : 'Copy Makefile'}
                </button>
              </div>
              <pre className="p-4 bg-[#0b0b0b] text-[#f3f1ec] border border-[#2a2a2a] rounded text-xs font-mono overflow-x-auto leading-relaxed">
                {MAKEFILE_CONTENT}
              </pre>
            </div>
          )}

          {tab === 'polyglot' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#e8e3dc] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded-md">
                  {(
                    [
                      ['yaml', 'YAML Config'],
                      ['sensitivity', 'Python CLI (Sensitivity)'],
                      ['python', 'Python (Tobit-CVaR LP)'],
                      ['pytest', 'pytest (Multi-Regime)'],
                      ['r', 'R (Monograph 300 DPI)'],
                      ['stata', 'Stata (.do Bridge)'],
                    ] as ['yaml' | 'sensitivity' | 'python' | 'r' | 'stata' | 'pytest', string][]
                  ).map(([lang, label]) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setCodeLang(lang)}
                      className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        codeLang === lang
                          ? 'bg-[#b91c1c] text-white'
                          : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(codeLang, POLYGLOT_SNIPPETS[codeLang])}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1e1e1e] border border-[#cfc8bc] dark:border-[#333333] rounded hover:bg-[#e8e3dc] dark:hover:bg-[#262626] transition-colors"
                >
                  {copiedKey === codeLang ? (
                    <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === codeLang ? 'Copied' : 'Copy Script'}
                </button>
              </div>
              <pre className="p-4 bg-[#0b0b0b] text-[#f3f1ec] border border-[#2a2a2a] rounded text-xs font-mono overflow-x-auto leading-relaxed">
                {POLYGLOT_SNIPPETS[codeLang]}
              </pre>
            </div>
          )}

          {tab === 'rule_graph' && (
            <div className="space-y-4">
              <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                Rather than hardcoding Tasmania EMPCA rules, Telluris CLM parameterizes statutory thresholds, blending legality flags, audit horizons, and clawback penalties as an immutable Regulatory Rule Graph (<code className="font-mono">criteria_lookup.parquet</code>) for direct international portability.
              </p>
              <div className="border border-[#cfc8bc] dark:border-[#2a2a2a] rounded overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#ece7de] dark:bg-[#1d1d1d] border-b border-[#cfc8bc] dark:border-[#2a2a2a] text-[#524d46] dark:text-[#a8a298]">
                      <th className="py-2.5 px-4 font-medium">Jurisdiction</th>
                      <th className="py-2.5 px-3 font-medium">Instrument</th>
                      <th className="py-2.5 px-3 font-medium text-right">GW Scale</th>
                      <th className="py-2.5 px-3 font-medium text-right">Blending</th>
                      <th className="py-2.5 px-3 font-medium text-right">Audit Cycle</th>
                      <th className="py-2.5 px-4 font-medium text-right">Penalty Φ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#d8d2c7] dark:divide-[#262626]">
                    {Object.values(JURISDICTIONS).map((j) => (
                      <tr
                        key={j.id}
                        className={j.id === jurisdiction.id ? 'bg-[#b91c1c]/10' : ''}
                      >
                        <td className="py-3 px-4 font-medium text-[#18181b] dark:text-[#f3f1ec]">
                          {j.name}
                          {j.id === jurisdiction.id && (
                            <span className="ml-2 text-[#b91c1c] dark:text-[#f87171] font-mono text-[11px]">
                              Active
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-[#524d46] dark:text-[#a8a298]">
                          {j.noticeInstrument}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-right">
                          {j.gwThresholdMultiplier.toFixed(2)}×
                        </td>
                        <td className="py-3 px-3 text-right">
                          {j.blendingPermitted ? (
                            <span className="text-[#0f766e] dark:text-[#34d399] font-medium">
                              Permitted (EoW)
                            </span>
                          ) : (
                            <span className="text-[#9f1d35] dark:text-[#f87171] font-medium">
                              Prohibited
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-right">
                          {j.reviewHorizonYears} yr
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-right text-[#18181b] dark:text-[#f3f1ec]">
                          {j.statutoryPenaltyK}k {j.currency}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

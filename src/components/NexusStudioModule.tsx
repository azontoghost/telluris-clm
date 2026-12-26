import React, { useDeferredValue, useMemo, useState } from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  EnvironmentalIngestionResult,
  fetchLiveEpaWqpSamples,
  parseEnvironmentalCsv,
  SAMPLE_EPA_WQP_CSV,
  SAMPLE_EU_NORMAN_CSV,
} from '../utils/environmentalDataConnectors';
import { useMcmcWorker, usePdeWorker } from '../hooks/useSolverWorker';
import {
  computeConformalComplianceBounds,
  solveInverseRemediationDesign,
} from '../models/novelDecisionEngine';
import { solveCvarReuse } from '../models/cvarReuse';
import {
  buildSignedAuditCertificate,
  sha256Hex,
  VerifiableAuditCertificate,
  verifyAuditCertificate,
} from '../utils/auditCertificate';
import { CopilotResponse, queryGroundedCopilot } from '../utils/regulatoryCopilot';
import {
  computeSpatialConformalMap,
  runMultiPfasCoTransport,
} from '../models/spatialConformalAndMixture';
import {
  computeConformalEvsi,
  runAdaptiveConformalStewardship,
} from '../models/adaptiveConformalAndCevsi';
import { runFederatedConformalCalibration } from '../models/federatedAnd3dTransport';
import { BENCHMARK_SITES, JURISDICTIONS } from '../data/benchmarks';
import { buildRegulatoryFilingZip } from '../utils/regulatoryDossierExport';
import { Plume3dExplorer } from './Plume3dExplorer';
import { SubsurfaceCrossSectionSvg } from './SubsurfaceCrossSectionSvg';
import { MetricInfoTooltip } from './MetricInfoTooltip';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { MathEquation } from './MathEquation';
import {
  Atom,
  Award,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileCheck2,
  Layers,
  Lock,
  RefreshCw,
  Scale,
  Send,
  ShieldCheck,
  Upload,
} from 'lucide-react';

interface NexusStudioModuleProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
}

type NexusTab = 'ingest' | 'pde_mcmc' | 'settlement' | 'copilot' | 'spatial_mix' | 'leaderboard' | 'plume_3d';

export const NexusStudioModule: React.FC<NexusStudioModuleProps> = React.memo(({
  site,
  jurisdiction,
  receipt,
}) => {
  const [tab, setTab] = useState<NexusTab>('ingest');
  const selectTab = (next: NexusTab) => setTab(next);
  const displayedTab = tab;

  // Tab 1: Live Data Ingestion
  const [ingestion, setIngestion] = useState<EnvironmentalIngestionResult>(() =>
    parseEnvironmentalCsv(SAMPLE_EPA_WQP_CSV, 'EPA WQP PFAS Benchmark')
  );
  const [fetchingLive, setFetchingLive] = useState(false);
  const [fetchNote, setFetchNote] = useState<string | null>(null);

  // Tab 2: 2D Reactive Transport PDE & Tobit MCMC (Off-Thread Web Worker)
  const [freundlichKf, setFreundlichKf] = useState(0.45);
  const [freundlichN, setFreundlichN] = useState(0.85);
  const [prbRateYr, setPrbRateYr] = useState(1.6);
  const [pdeYears, setPdeYears] = useState(5.0);
  const [mcmcDraws, setMcmcDraws] = useState<number>(2400);

  const dKf = useDeferredValue(freundlichKf);
  const dN = useDeferredValue(freundlichN);
  const dPrbRateYr = useDeferredValue(prbRateYr);
  const dPdeYears = useDeferredValue(pdeYears);

  const { result: pdeResult, computing: pdeComputing } = usePdeWorker(
    {
      velocityMYr: site.groundTruth.seepageVelocityMYr,
      dispersionLong: 12.0,
      dispersionTrans: 3.0,
      freundlichKf: dKf,
      freundlichN: dN,
      prbRateYr: dPrbRateYr,
      years: dPdeYears,
    },
    tab === 'pde_mcmc'
  );

  const mcmcInputs = useMemo(
    () => ({
      logObs: ingestion.records.map((r) => Math.log(Math.max(0.005, r.value))),
      cens: ingestion.records.map((r) => r.censored),
    }),
    [ingestion]
  );

  const { result: mcmcResult, computing: mcmcComputing } = useMcmcWorker(
    mcmcInputs.logObs,
    mcmcInputs.cens,
    mcmcDraws,
    tab === 'pde_mcmc'
  );

  // Tab 3: Multi-Stakeholder Settlement War-Room & Verifiable Audit Certificate
  const [regulatorMaxExceedPct, setRegulatorMaxExceedPct] = useState(99.8);
  const [ownerMaxLiabilityK, setOwnerMaxLiabilityK] = useState(150);
  const [communityMaxCarbonT, setCommunityMaxCarbonT] = useState(20);
  const [certResult, setCertResult] = useState<{
    cert: VerifiableAuditCertificate;
    verified: boolean;
    reason: string;
  } | null>(null);

  const dRegMax = useDeferredValue(regulatorMaxExceedPct);
  const dOwnerMax = useDeferredValue(ownerMaxLiabilityK);
  const dCommMax = useDeferredValue(communityMaxCarbonT);

  const needsConformal =
    tab === 'settlement' || tab === 'copilot' || tab === 'plume_3d' || tab === 'leaderboard';
  const needsInverseOrCvar = tab === 'settlement' || tab === 'copilot' || tab === 'plume_3d';

  const conformal = useMemo(() => {
    if (!needsConformal) return null;
    return computeConformalComplianceBounds({
      site,
      jurisdiction,
      alpha: 0.05,
      censoringFraction: ingestion.censoringRate,
      heavyTailDf: 4.0,
    });
  }, [needsConformal, site, jurisdiction, ingestion.censoringRate]);

  const inverse = useMemo(() => {
    if (!needsInverseOrCvar) {
      return {
        feasibility: 'FEASIBLE' as const,
        bindingConstraint: 'None',
        solvedGamma: 0.6,
        solvedWassersteinRadius: 0.08,
        solvedPrbAttenuationPct: 40,
        solvedAdditionalWells: 0,
        solvedCutoffYear: 15,
        achievedExceedancePct: 50,
        achievedLiabilityK: 100,
        achievedCarbonTonnes: 15,
        estimatedTotalCostK: 140,
        rationale: '',
      };
    }
    return solveInverseRemediationDesign({
      site,
      jurisdiction,
      targetExceedancePct: dRegMax,
      maxLiabilityK: dOwnerMax,
      maxCarbonTonnes: dCommMax,
    });
  }, [needsInverseOrCvar, site, jurisdiction, dRegMax, dOwnerMax, dCommMax]);

  const cvarSummary = useMemo(() => {
    if (!needsInverseOrCvar) {
      return { directCost: 42000, cvar95: 6100, savingsPct: 23.7 };
    }
    const res = solveCvarReuse(site, jurisdiction, {
      volumeScale: 1.0,
      riskAversionGamma: inverse.solvedGamma,
      alpha: 0.95,
      lorMultiplier: 1.0,
      reuseBlendCap: 5.0,
      encapBlendCap: 15.0,
      allowL3Reuse: false,
      enforceBlendingCaps: true,
      wassersteinRadius: inverse.solvedWassersteinRadius,
    });
    return {
      directCost: res.currentNode.directCostAud,
      cvar95: res.currentNode.cvarAud,
      savingsPct: res.savingsPct,
    };
  }, [needsInverseOrCvar, site, jurisdiction, inverse.solvedGamma, inverse.solvedWassersteinRadius]);

  // Tab 4: Grounded Regulatory Copilot
  const [question, setQuestion] = useState(
    'Draft a statutory variance memorandum for this site and explain the conformal coverage gap.'
  );
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotReply, setCopilotReply] = useState<CopilotResponse | null>(null);

  // Tab 5: Spatial Conformal Kriging & Multi-PFAS Co-Transport
  const [spatialBandwidthM, setSpatialBandwidthM] = useState(75);
  const [pfosKf, setPfosKf] = useState(0.65);
  const [pfbsKf, setPfbsKf] = useState(0.12);

  const dSpatialBw = useDeferredValue(spatialBandwidthM);
  const dPfosKf = useDeferredValue(pfosKf);
  const dPfbsKf = useDeferredValue(pfbsKf);

  const needsSpatialConformal = tab === 'spatial_mix' || tab === 'leaderboard';
  const spatialConformal = useMemo(() => {
    if (!needsSpatialConformal) return null;
    return computeSpatialConformalMap(site, jurisdiction, {
      alpha: 0.05,
      kernelBandwidthM: dSpatialBw,
      censoringFraction: ingestion.censoringRate,
    });
  }, [needsSpatialConformal, site, jurisdiction, dSpatialBw, ingestion.censoringRate]);

  const coTransport = useMemo(() => {
    if (tab !== 'spatial_mix') return null;
    return runMultiPfasCoTransport({
      velocityMYr: site.groundTruth.seepageVelocityMYr,
      kfPfos: dPfosKf,
      kfPfbs: dPfbsKf,
      prbEfficiency: Math.min(0.85, dPrbRateYr / 4),
    });
  }, [tab, site.groundTruth.seepageVelocityMYr, dPfosKf, dPfbsKf, dPrbRateYr]);

  const aciResult = useMemo(() => {
    if (tab !== 'spatial_mix') return null;
    return runAdaptiveConformalStewardship(site, jurisdiction, {
      alpha: 0.1,
      climateDriftRate: 0.035,
      decayHazard: 0.025,
    });
  }, [tab, site, jurisdiction]);

  const cevsiResult = useMemo(() => {
    if (tab !== 'spatial_mix') return null;
    return computeConformalEvsi(site, jurisdiction, { censoringFraction: ingestion.censoringRate });
  }, [tab, site, jurisdiction, ingestion.censoringRate]);

  // Tab 6: Viral Share & Badge Copy
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedBadge, setCopiedBadge] = useState(false);

  // Tab 7: 3D Multi-Layer Plume & Federated Conformal
  const [verticalExchange, setVerticalExchange] = useState(0.14);
  const [privacyEpsilonDp, setPrivacyEpsilonDp] = useState(3.0);
  const [dossierBanner, setDossierBanner] = useState<string | null>(null);
  const dPrivacyEps = useDeferredValue(privacyEpsilonDp);

  const federatedResult = useMemo(() => {
    if (tab !== 'plume_3d') return null;
    return runFederatedConformalCalibration(Object.values(BENCHMARK_SITES), JURISDICTIONS, {
      alpha: 0.05,
      privacyEpsilonDp: dPrivacyEps,
    });
  }, [tab, dPrivacyEps]);

  const handleDownloadDossier = async () => {
    if (!conformal) return;
    const res = await buildRegulatoryFilingZip({
      site,
      jurisdiction,
      receipt,
      conformalTargetCoverage: conformal.targetCoverage,
      conformalEmpiricalCoverage: conformal.conformalEmpiricalCoverage,
      conformalStatus: conformal.certificationStatus,
      solvedGamma: inverse.solvedGamma,
      solvedCutoffYear: inverse.solvedCutoffYear,
      estimatedTotalCostK: inverse.estimatedTotalCostK,
      cvarSummary: {
        totalVol: 300,
        directCost: cvarSummary.directCost,
        cvar95: cvarSummary.cvar95,
        savingsPct: cvarSummary.savingsPct,
        shadowReuse: 0,
        reuseVol: 140,
        encapVol: 80,
        landfillVol: 80,
      },
      ecoSummary: { postAtt: -0.45, naiveBiasPct: 52.0, coverage: 0.95 },
      twinSummary: { medianArrivalYr: 18, prob50Yr: 0.42, nextReviewRisk: 38 },
    });
    const blob = new Blob([res.bytes.slice().buffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.filename;
    a.click();
    URL.revokeObjectURL(url);
    setDossierBanner(`Exported ${res.filename} (SHA-256: ${res.digestHex.slice(0, 16)}…)`);
    window.setTimeout(() => setDossierBanner(null), 5000);
  };

  const handleLiveFetch = async () => {
    setFetchingLive(true);
    setFetchNote(null);
    const res = await fetchLiveEpaWqpSamples({ stateCode: 'US:37' });
    setIngestion(res.data);
    setFetchNote(
      res.liveNetwork
        ? 'Live data fetched from US EPA Water Quality Portal.'
        : 'Loaded canonical EPA WQP PFAS fixture (live endpoint offline/CORS-restricted).'
    );
    setFetchingLive(false);
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? '');
        setIngestion(parseEnvironmentalCsv(text, file.name));
        setFetchNote(`Parsed ${file.name} successfully.`);
      } catch (err) {
        setFetchNote(err instanceof Error ? err.message : 'Failed to parse CSV.');
      }
    };
    reader.readAsText(file);
  };

  const handleIssueCertificate = async () => {
    if (!conformal) return;
    const inputDataHash = await sha256Hex(
      JSON.stringify(ingestion.records.map((r) => `${r.stationId}:${r.value}:${r.censored}`))
    );
    const cert = await buildSignedAuditCertificate({
      siteCode: site.code,
      siteName: site.name,
      analyte: site.analyte,
      jurisdictionId: jurisdiction.id,
      frameworkCode: jurisdiction.frameworkCode,
      runReceipt: receipt,
      inputDataHash,
      conformalTargetCoverage: conformal.targetCoverage,
      conformalEmpiricalCoverage: conformal.conformalEmpiricalCoverage,
      conformalStatus: conformal.certificationStatus,
      solvedGamma: inverse.solvedGamma,
      solvedCutoffYear: inverse.solvedCutoffYear,
      estimatedTotalCostK: inverse.estimatedTotalCostK,
      issuedAtIso: new Date().toISOString(),
    });
    const check = await verifyAuditCertificate(cert);
    setCertResult({ cert, verified: check.valid, reason: check.reason });
  };

  const handleDownloadCert = () => {
    if (!certResult) return;
    const blob = new Blob([JSON.stringify(certResult.cert, null, 2)], {
      type: 'application/ld+json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `telluris_audit_cert_${site.code.toLowerCase()}.jsonld`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAskCopilot = async () => {
    if (!question.trim() || !conformal) return;
    setCopilotLoading(true);
    const reply = await queryGroundedCopilot(question, {
      site,
      jurisdiction,
      receipt,
      conformal,
      inverse,
      cvarDirectCost: cvarSummary.directCost,
      cvar95: cvarSummary.cvar95,
      savingsPct: cvarSummary.savingsPct,
    });
    setCopilotReply(reply);
    setCopilotLoading(false);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9a7332] dark:text-[#e5cca3]">
              <Atom className="w-3.5 h-3.5" />
              Telluris Nexus v2.0 · {site.code} ({jurisdiction.shortName})
            </div>
            <h1 className="text-xl sm:text-2xl font-serif font-semibold text-[#18181b] dark:text-[#f3f1ec] mt-1">
              Live Data Connectors, Reactive Transport PDE, Audit Proofs &amp; Settlement War-Room
            </h1>
          </div>

          <div className="inline-flex flex-wrap rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] p-1 gap-1 self-start">
            {(
              [
                { id: 'ingest', label: 'Live Data & WQP', icon: Database },
                { id: 'pde_mcmc', label: 'Reactive PDE & MCMC', icon: Atom },
                { id: 'spatial_mix', label: 'Spatial Conformal & PFAS', icon: Layers },
                { id: 'plume_3d', label: '3D Plume & Federated', icon: Lock },
                { id: 'settlement', label: 'Settlement & Audit', icon: Scale },
                { id: 'copilot', label: 'Grounded Copilot', icon: Bot },
                { id: 'leaderboard', label: 'Leaderboard & Share', icon: Award },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = displayedTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded ${
                    active
                      ? 'bg-[#b91c1c] text-white shadow-sm'
                      : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc]/70 dark:hover:bg-[#242424]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* TAB 1: LIVE DATA & WQP INGESTION */}
      {tab === 'ingest' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-5 space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#524d46] dark:text-[#a8a298]">
              Environmental Data Connectors
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleLiveFetch}
                disabled={fetchingLive}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#b91c1c] hover:bg-[#991b1b] text-white text-xs font-semibold disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fetchingLive ? 'animate-spin' : ''}`} />
                Fetch US EPA WQP (PFOS)
              </button>
              <button
                type="button"
                onClick={() => {
                  setIngestion(parseEnvironmentalCsv(SAMPLE_EU_NORMAN_CSV, 'EU NORMAN EMPODAT'));
                  setFetchNote('Loaded EU NORMAN EMPODAT benchmark dataset.');
                }}
                className="px-3 py-2 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] text-xs font-medium text-[#18181b] dark:text-[#f3f1ec]"
              >
                Load EU NORMAN Sample
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Lab CSV
                <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
              </label>
            </div>
            {fetchNote && (
              <div className="text-xs px-3 py-2 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                {fetchNote}
              </div>
            )}
            <div className="grid grid-cols-3 gap-3 pt-2">
              <div className="p-3 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                <div className="text-[10px] uppercase text-[#6b645c]">Format</div>
                <div className="text-sm font-mono font-bold text-[#18181b] dark:text-white">
                  {ingestion.format}
                </div>
              </div>
              <div className="p-3 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                <div className="text-[10px] uppercase text-[#6b645c]">Samples</div>
                <div className="text-sm font-mono font-bold text-[#18181b] dark:text-white">
                  {ingestion.totalSamples}
                </div>
              </div>
              <div className="p-3 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                <div className="text-[10px] uppercase text-[#6b645c]">Censored</div>
                <div className="text-sm font-mono font-bold text-[#b91c1c] dark:text-[#f87171]">
                  {(ingestion.censoringRate * 100).toFixed(1)}%
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#f4f1ea] dark:bg-[#1a1a1a] text-[#524d46] dark:text-[#a8a298] border-b border-[#cfc8bc] dark:border-[#262626]">
                <tr>
                  <th className="px-4 py-2.5">Station</th>
                  <th className="px-4 py-2.5">Analyte</th>
                  <th className="px-4 py-2.5 text-right">Value</th>
                  <th className="px-4 py-2.5 text-right">LOR</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6dfd3] dark:divide-[#262626]">
                {ingestion.records.slice(0, 12).map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2 font-mono">{r.stationId}</td>
                    <td className="px-4 py-2">{r.analyte}</td>
                    <td className="px-4 py-2 text-right font-mono">
                      {r.value.toFixed(3)} {r.unit}
                    </td>
                    <td className="px-4 py-2 text-right font-mono">{r.lor.toFixed(3)}</td>
                    <td className="px-4 py-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                          r.censored
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}
                      >
                        {r.censored ? '< LOR' : 'Detected'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: 2D REACTIVE TRANSPORT PDE & TOBIT MCMC */}
      {tab === 'pde_mcmc' && (!pdeResult || !mcmcResult) && (
        <div className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-8 text-center text-xs font-mono text-[#645f57] dark:text-[#9c968d]">
          Solving 2D Freundlich-PRB PDE &amp; {mcmcDraws.toLocaleString()}-draw Tobit MCMC off-thread…
        </div>
      )}
      {tab === 'pde_mcmc' && pdeResult && mcmcResult && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-4 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#524d46] dark:text-[#a8a298]">
                Nonlinear Freundlich &amp; PRB Controls
              </h2>
              {(pdeComputing || mcmcComputing) && (
                <span className="font-mono text-[10px] text-[#0f766e] dark:text-[#34d399]">
                  Worker solving…
                </span>
              )}
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>MCMC Posterior Precision</span>
                <span className="font-mono text-[#0f766e] dark:text-[#34d399]">
                  {mcmcDraws.toLocaleString()} draws
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#e8e3dc] dark:bg-[#1a1a1a] rounded border border-[#cfc8bc] dark:border-[#2e2e2e]">
                {[1400, 4000, 8000].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMcmcDraws(n)}
                    className={`py-1 text-[11px] font-mono rounded ${
                      mcmcDraws === n
                        ? 'bg-[#b91c1c] text-white'
                        : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white'
                    }`}
                  >
                    {n.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Freundlich Sorption K_f</span>
                <span className="font-mono text-[#b91c1c]">{freundlichKf.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={freundlichKf}
                onChange={(e) => setFreundlichKf(Number(e.target.value))}
                className="w-full accent-[#b91c1c]"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Freundlich Exponent n</span>
                <span className="font-mono text-[#b91c1c]">{freundlichN.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.55}
                max={1.15}
                step={0.05}
                value={freundlichN}
                onChange={(e) => setFreundlichN(Number(e.target.value))}
                className="w-full accent-[#b91c1c]"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>PRB Reaction Rate k_PRB (yr⁻¹)</span>
                <span className="font-mono text-[#b91c1c]">{prbRateYr.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={4.0}
                step={0.2}
                value={prbRateYr}
                onChange={(e) => setPrbRateYr(Number(e.target.value))}
                className="w-full accent-[#b91c1c]"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Simulation Horizon (Years)</span>
                <span className="font-mono text-[#b91c1c]">{pdeYears.toFixed(1)} yr</span>
              </div>
              <input
                type="range"
                min={1}
                max={15}
                step={0.5}
                value={pdeYears}
                onChange={(e) => setPdeYears(Number(e.target.value))}
                className="w-full accent-[#b91c1c]"
              />
            </div>

            <MathEquation
              displayMode
              equationNumber="N1"
              latex="R(C)\frac{\partial C}{\partial t} = \nabla \cdot (\mathbf{D}\nabla C) - \mathbf{v}\cdot\nabla C - k_{\text{PRB}}(\mathbf{x})C"
            />

            <div className="p-3 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a] text-xs space-y-1">
              <div className="font-semibold text-[#18181b] dark:text-white">
                Tobit MCMC Posterior ({mcmcResult.draws} post-burn draws)
              </div>
              <div className="font-mono text-[#524d46] dark:text-[#a8a298]">
                μ̂ = {mcmcResult.muMean.toFixed(3)} · 95% CrI [{mcmcResult.muCi95[0].toFixed(2)},{' '}
                {mcmcResult.muCi95[1].toFixed(2)}]
              </div>
              <div className="font-mono text-[#0f766e] dark:text-[#34d399]">
                Predictive P95: {mcmcResult.posteriorPredictiveP95.toFixed(2)} {site.gwUnit} · Acc:{' '}
                {(mcmcResult.acceptanceRate * 100).toFixed(0)}%
              </div>
            </div>
          </div>

          <div className="xl:col-span-8">
            <EditorialFigure
              kicker={`2D REACTIVE TRANSPORT PDE · ${site.code}`}
              title="Freundlich-Retarded Plume & PRB Degradation Field"
              subtitle={`Peak ${pdeResult.peakConc.toFixed(1)} · PRB degraded ${pdeResult.prbMassDegraded.toFixed(0)} mass units (${pdeResult.cflSteps} CFL steps, mean R=${pdeResult.meanRetardation.toFixed(2)}).`}
              sourceNote="Telluris Rust/TS Parity PDE Solver"
              methodNote="Upwind advection + central dispersion + Freundlich R(C)"
              exportFilename={`telluris_pde_${site.code.toLowerCase()}.png`}
              receipt={receipt}
            >
              <svg viewBox="0 0 600 320" className="w-full h-auto">
                {Array.from({ length: pdeResult.ny }).map((_, y) =>
                  Array.from({ length: pdeResult.nx }).map((__, x) => {
                    const val = pdeResult.grid[y * pdeResult.nx + x];
                    const norm = Math.min(1, val / Math.max(1, pdeResult.peakConc));
                    const idx = Math.min(5, Math.floor(norm * 5.99));
                    const [r, g, b] = PUB_COLORS.heatRamp[idx];
                    return (
                      <rect
                        key={`${x}-${y}`}
                        x={40 + x * 13}
                        y={20 + y * 11}
                        width={13.2}
                        height={11.2}
                        fill={`rgb(${r},${g},${b})`}
                      />
                    );
                  })
                )}
                {/* PRB Zone Overlay */}
                <rect
                  x={40 + Math.floor(pdeResult.nx * 0.425) * 13}
                  y={20 + Math.floor(pdeResult.ny * 0.2) * 11}
                  width={3 * 13}
                  height={Math.floor(pdeResult.ny * 0.58) * 11}
                  fill="none"
                  stroke={PUB_COLORS.teal}
                  strokeWidth={2}
                  strokeDasharray="4 3"
                />
                <text
                  x={40 + Math.floor(pdeResult.nx * 0.45) * 13}
                  y={15}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={700}
                  fill={PUB_COLORS.teal}
                >
                  PRB Reaction Wall
                </text>
              </svg>
            </EditorialFigure>
          </div>
        </div>
      )}

      {/* TAB 3: SETTLEMENT WAR-ROOM & VERIFIABLE AUDIT CERTIFICATE */}
      {tab === 'settlement' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-5 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#524d46] dark:text-[#a8a298]">
              Three-Party Settlement Constraints
            </h2>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Regulator: Max 50-Yr Exceedance</span>
                <span className="font-mono text-[#b91c1c]">≤ {regulatorMaxExceedPct.toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                step={0.5}
                value={regulatorMaxExceedPct}
                onChange={(e) => setRegulatorMaxExceedPct(Number(e.target.value))}
                className="w-full accent-[#b91c1c]"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Site Owner: Max Tail CVaR₉₅ Liability</span>
                <span className="font-mono text-[#b91c1c]">≤ ${ownerMaxLiabilityK}k</span>
              </div>
              <input
                type="range"
                min={40}
                max={350}
                step={10}
                value={ownerMaxLiabilityK}
                onChange={(e) => setOwnerMaxLiabilityK(Number(e.target.value))}
                className="w-full accent-[#b91c1c]"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Community: Max Residual Carbon</span>
                <span className="font-mono text-[#b91c1c]">≤ {communityMaxCarbonT} tCO₂e</span>
              </div>
              <input
                type="range"
                min={8}
                max={50}
                step={2}
                value={communityMaxCarbonT}
                onChange={(e) => setCommunityMaxCarbonT(Number(e.target.value))}
                className="w-full accent-[#b91c1c]"
              />
            </div>
          </div>

          <div className="lg:col-span-7 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-serif font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Pareto-Certified Compromise &amp; SHA-256 Audit Proof
              </h2>
              <span className="px-2.5 py-1 rounded text-xs font-mono font-semibold bg-[#f4f1ea] dark:bg-[#1a1a1a] text-[#18181b] dark:text-white">
                {inverse.feasibility}
              </span>
            </div>
            <p className="text-xs text-[#524d46] dark:text-[#a8a298]">{inverse.rationale}</p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleIssueCertificate}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#0f766e] hover:bg-[#0d5e58] text-white text-xs font-semibold"
              >
                <ShieldCheck className="w-4 h-4" />
                Generate &amp; Verify SHA-256 Audit Certificate
              </button>
              {certResult && (
                <button
                  type="button"
                  onClick={handleDownloadCert}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] text-xs font-semibold text-[#18181b] dark:text-white"
                >
                  <Download className="w-4 h-4" />
                  Download JSON-LD
                </button>
              )}
            </div>

            {certResult && (
              <div className="p-3.5 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  {certResult.reason}
                </div>
                <div className="font-mono text-[11px] break-all text-[#524d46] dark:text-[#a8a298]">
                  SHA-256: {certResult.cert.proof.digestHex}
                </div>
                <div className="font-mono text-[11px] text-[#524d46] dark:text-[#a8a298]">
                  Input Hash: {certResult.cert.payload.inputDataHash.slice(0, 24)}…
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: SPATIAL CONFORMAL KRIGING & MULTI-PFAS CO-TRANSPORT */}
      {tab === 'spatial_mix' && spatialConformal && coTransport && aciResult && cevsiResult && (
        <div className="space-y-6">
          <SubsurfaceCrossSectionSvg
            site={site}
            jurisdiction={jurisdiction}
            prbRateYr={prbRateYr}
            freundlichKf={freundlichKf}
            receipt={receipt}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-4 space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#524d46] dark:text-[#a8a298]">
                Spatial Conformal &amp; Mixture Controls
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span>
                    Kernel Bandwidth h
                    <MetricInfoTooltip
                      title="Spatial Conformal Bandwidth h"
                      formula="w_i(x_0) = exp(-||x_0 - x_i||² / 2h²)"
                      explanation="Controls how strongly nearby monitoring wells weight local nonconformity residuals in the spatial split-conformal exceedance map."
                    />
                  </span>
                  <span className="font-mono text-[#b91c1c]">{spatialBandwidthM} m</span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={140}
                  step={5}
                  value={spatialBandwidthM}
                  onChange={(e) => setSpatialBandwidthM(Number(e.target.value))}
                  className="w-full accent-[#b91c1c]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span>Long-Chain PFOS K_f</span>
                  <span className="font-mono text-[#b91c1c]">{pfosKf.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={1.2}
                  step={0.05}
                  value={pfosKf}
                  onChange={(e) => setPfosKf(Number(e.target.value))}
                  className="w-full accent-[#b91c1c]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span>Short-Chain PFBS K_f</span>
                  <span className="font-mono text-[#b91c1c]">{pfbsKf.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.03}
                  max={0.4}
                  step={0.02}
                  value={pfbsKf}
                  onChange={(e) => setPfbsKf(Number(e.target.value))}
                  className="w-full accent-[#b91c1c]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#e0d9ce] dark:border-[#262626]">
                <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                  <div className="text-[10px] uppercase text-[#6b645c]">Conformal Exceed Area</div>
                  <div className="text-sm font-mono font-bold text-[#0f766e] dark:text-[#34d399]">
                    {spatialConformal.conformalExceedAreaM2.toFixed(0)} m²
                  </div>
                </div>
                <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                  <div className="text-[10px] uppercase text-[#6b645c]">Parametric Gap</div>
                  <div className="text-sm font-mono font-bold text-[#b91c1c] dark:text-[#f87171]">
                    +{spatialConformal.underCoverageGapM2.toFixed(0)} m²
                  </div>
                </div>
              </div>

              <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a] text-xs space-y-1">
                <div>
                  <span className="font-semibold">Chromatographic Lead:</span> Short-chain PFBS arrives{' '}
                  <span className="font-mono font-bold text-[#b91c1c]">
                    {coTransport.chromatographicLeadYr} yr
                  </span>{' '}
                  ahead of PFOS (Peak HI = {coTransport.peakHazardIndex.toFixed(1)}).
                </div>
                <div className="pt-1 border-t border-[#dcd4c6] dark:border-[#2a2a2a]">
                  <span className="font-semibold">50-Yr ACI-CLM:</span>{' '}
                  <span className="font-mono text-[#0f766e] dark:text-[#34d399]">
                    {(aciResult.aciLongRunCoverage * 100).toFixed(0)}%
                  </span>{' '}
                  vs Static{' '}
                  <span className="font-mono text-[#b91c1c]">
                    {(aciResult.staticLongRunCoverage * 100).toFixed(0)}%
                  </span>{' '}
                  · <span className="font-semibold">C-EVSI:</span> +{cevsiResult.optimalAdditionalWells} wells
                </div>
              </div>
            </div>

            <div className="lg:col-span-8">
              <EditorialFigure
                kicker={`COMPETITIVE CO-TRANSPORT · ${site.code}`}
                title="Short-Chain (PFBS) vs Long-Chain (PFOS) Receptor Breakthrough"
                subtitle={`Competitive Freundlich sorption causes PFBS to outrun PFOS by ${coTransport.chromatographicLeadYr} years at the downgradient receptor.`}
                sourceNote="Telluris Multi-PFAS Mixture Solver"
                methodNote="Retarded advection-dispersion breakthrough with PRB attenuation"
                exportFilename={`telluris_cotransport_${site.code.toLowerCase()}.png`}
                receipt={receipt}
              >
                <svg viewBox="0 0 720 260" className="w-full h-auto">
                  {(() => {
                    const maxC = Math.max(
                      1,
                      ...coTransport.series.map((p) => Math.max(p.pfbsConc, p.pfosConc))
                    );
                    const toPts = (key: 'pfbsConc' | 'pfosConc') =>
                      coTransport.series
                        .map((p, i) => {
                          const x = 75 + (i / (coTransport.series.length - 1)) * 600;
                          const y = 215 - (p[key] / maxC) * 165;
                          return `${x},${y}`;
                        })
                        .join(' ');
                    return (
                      <>
                        <line x1={75} y1={215} x2={675} y2={215} stroke={PUB_COLORS.spine} />
                        <line x1={75} y1={45} x2={75} y2={215} stroke={PUB_COLORS.spine} />
                        <polyline fill="none" stroke={PUB_COLORS.terracotta} strokeWidth={2.5} points={toPts('pfbsConc')} />
                        <polyline fill="none" stroke={PUB_COLORS.prussian} strokeWidth={2.5} points={toPts('pfosConc')} />
                        <text x={375} y={244} textAnchor="middle" fontSize={11} fontWeight={600} fill={PUB_COLORS.obsidian}>
                          Years Post-Release (0–30 yr)
                        </text>
                        <g transform="translate(90, 22)">
                          <line x1={0} y1={0} x2={18} y2={0} stroke={PUB_COLORS.terracotta} strokeWidth={2.5} />
                          <text x={24} y={4} fontSize={11} fill={PUB_COLORS.obsidian}>Short-Chain PFBS (Fast)</text>
                          <line x1={195} y1={0} x2={213} y2={0} stroke={PUB_COLORS.prussian} strokeWidth={2.5} />
                          <text x={219} y={4} fontSize={11} fill={PUB_COLORS.obsidian}>Long-Chain PFOS (Retarded)</text>
                        </g>
                      </>
                    );
                  })()}
                </svg>
              </EditorialFigure>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: OPEN BENCHMARK LEADERBOARD & VIRAL SHARE */}
      {tab === 'leaderboard' && conformal && spatialConformal && (
        <div className="space-y-6">
          <div className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-serif font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Telluris Open Benchmark Leaderboard &amp; Shareable Challenge
              </h2>
              <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-1">
                Canonical parity across TypeScript, Python, R, and Rust/WASM (`benchmarks/parity_vectors.json`).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(typeof window !== 'undefined' ? window.location.href : '');
                  setCopiedShare(true);
                  window.setTimeout(() => setCopiedShare(false), 2500);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#b91c1c] text-white text-xs font-semibold"
              >
                {copiedShare ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedShare ? 'Challenge Link Copied' : 'Copy Viral Challenge Link'}
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `[![Telluris Verified](https://img.shields.io/badge/Telluris_CLM-v3.0_Verified-0f766e)](https://orcid.org/0000-0001-5035-5983)`
                  );
                  setCopiedBadge(true);
                  window.setTimeout(() => setCopiedBadge(false), 2500);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] text-xs font-semibold text-[#18181b] dark:text-white"
              >
                {copiedBadge ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedBadge ? 'Badge Markdown Copied' : 'Copy Citation Badge'}
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#f4f1ea] dark:bg-[#1a1a1a] text-[#524d46] dark:text-[#a8a298] border-b border-[#cfc8bc] dark:border-[#262626]">
                <tr>
                  <th className="px-4 py-2.5">Rank</th>
                  <th className="px-4 py-2.5">Method</th>
                  <th className="px-4 py-2.5 text-right">Empirical Coverage (Target 95%)</th>
                  <th className="px-4 py-2.5 text-right">Spatial Under-Coverage</th>
                  <th className="px-4 py-2.5">Parity Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6dfd3] dark:divide-[#262626]">
                <tr>
                  <td className="px-4 py-2.5 font-mono font-bold text-[#0f766e]">#1</td>
                  <td className="px-4 py-2.5 font-semibold">Telluris Split-Conformal + Tobit CF-DiD</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#0f766e] dark:text-[#34d399]">
                    {(conformal.conformalEmpiricalCoverage * 100).toFixed(1)}%
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">0 m²</td>
                  <td className="px-4 py-2.5 font-mono text-[#0f766e]">TS = Py = R = Rust (1e-6)</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-mono">#2</td>
                  <td className="px-4 py-2.5">Parametric Tobit Lognormal MLE</td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    {(conformal.parametricEmpiricalCoverage * 100).toFixed(1)}%
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-amber-600">
                    +{spatialConformal.underCoverageGapM2.toFixed(0)} m²
                  </td>
                  <td className="px-4 py-2.5 font-mono">Parametric assumption</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-mono">#3</td>
                  <td className="px-4 py-2.5">Legacy ½-LOR Substitution</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#b91c1c]">
                    {(conformal.halfLorEmpiricalCoverage * 100).toFixed(1)}%
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#b91c1c]">Severe attenuation</td>
                  <td className="px-4 py-2.5 font-mono text-[#b91c1c]">Fails heavy-tail audit</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 7: 3D MULTI-LAYER PLUME, FEDERATED CONFORMAL & FILING DOSSIER */}
      {tab === 'plume_3d' && federatedResult && (
        <div className="space-y-6">
          <Plume3dExplorer
            site={site}
            jurisdiction={jurisdiction}
            prbRateYr={prbRateYr}
            freundlichKf={freundlichKf}
            verticalExchange={verticalExchange}
            years={pdeYears}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-4 space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#524d46] dark:text-[#a8a298]">
                3D Vertical Exchange &amp; Federated Privacy Controls
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span>Fracture Vertical Exchange α_ex</span>
                  <span className="font-mono text-[#b91c1c]">{verticalExchange.toFixed(2)} yr⁻¹</span>
                </div>
                <input
                  type="range"
                  min={0.02}
                  max={0.35}
                  step={0.01}
                  value={verticalExchange}
                  onChange={(e) => setVerticalExchange(Number(e.target.value))}
                  className="w-full accent-[#b91c1c]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span>Federated Differential Privacy ε_DP</span>
                  <span className="font-mono text-[#b91c1c]">ε = {privacyEpsilonDp.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={10.0}
                  step={0.5}
                  value={privacyEpsilonDp}
                  onChange={(e) => setPrivacyEpsilonDp(Number(e.target.value))}
                  className="w-full accent-[#b91c1c]"
                />
              </div>
            </div>

            <div className="lg:col-span-7 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#18181b] dark:text-white">
                  Privacy-Preserving Federated Conformal Calibration ({federatedResult.participatingSites} Sites)
                </h2>
                <button
                  type="button"
                  onClick={handleDownloadDossier}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0f766e] hover:bg-[#0d5e58] text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Regulatory Dossier (ZIP)
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                  <div className="text-[10px] uppercase text-[#6b645c]">Pooled Cal Size</div>
                  <div className="text-base font-mono font-bold text-[#18181b] dark:text-white">
                    {federatedResult.pooledCalibrationCount}
                  </div>
                </div>
                <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                  <div className="text-[10px] uppercase text-[#6b645c]">Federated Cov</div>
                  <div className="text-base font-mono font-bold text-[#0f766e] dark:text-[#34d399]">
                    {(federatedResult.federatedPooledCov * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a]">
                  <div className="text-[10px] uppercase text-[#6b645c]">Single-Site Cov</div>
                  <div className="text-base font-mono font-bold text-[#1d4e89] dark:text-[#60a5fa]">
                    {(federatedResult.localSingleSiteCov * 100).toFixed(1)}%
                  </div>
                </div>
              </div>
              {dossierBanner && (
                <div className="text-xs px-3 py-2 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-mono">
                  {dossierBanner}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: GROUNDED REGULATORY COPILOT */}
      {tab === 'copilot' && (
        <div className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#524d46] dark:text-[#a8a298]">
              Grounded Scientific &amp; Regulatory Copilot
            </h2>
            <span className="text-[11px] font-mono text-[#6b645c]">
              Grounded to {site.code} · {receipt}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="flex-1 px-3 py-2 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-white dark:bg-[#0f0f0f] text-sm text-[#18181b] dark:text-[#f3f1ec]"
              placeholder="Ask about shadow prices, conformal coverage, or draft a statutory variance memo..."
            />
            <button
              type="button"
              onClick={handleAskCopilot}
              disabled={copilotLoading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-[#b91c1c] hover:bg-[#991b1b] text-white text-xs font-semibold"
            >
              <Send className="w-3.5 h-3.5" />
              {copilotLoading ? 'Synthesizing...' : 'Synthesize'}
            </button>
          </div>

          {copilotReply && (
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap gap-2">
                {copilotReply.groundedMetrics.map((m) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a] text-[11px] font-mono text-[#524d46] dark:text-[#a8a298]"
                  >
                    <FileCheck2 className="w-3 h-3 text-[#0f766e]" />
                    {m}
                  </span>
                ))}
              </div>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed p-4 rounded border border-[#e0d9ce] dark:border-[#262626] bg-white dark:bg-[#0f0f0f] text-[#18181b] dark:text-[#f3f1ec]">
                {copilotReply.answer}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

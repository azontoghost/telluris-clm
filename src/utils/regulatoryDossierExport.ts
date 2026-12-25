import JSZip from 'jszip';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { buildSignedAuditCertificate, sha256Hex, verifyAuditCertificate } from './auditCertificate';
import { buildDecisionMemorandumHtml } from './reproducibility';

export async function buildRegulatoryFilingZip(params: {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  conformalTargetCoverage: number;
  conformalEmpiricalCoverage: number;
  conformalStatus: string;
  solvedGamma: number;
  solvedCutoffYear: number;
  estimatedTotalCostK: number;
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
}): Promise<{ bytes: Uint8Array; filename: string; digestHex: string; verified: boolean }> {
  const { site, jurisdiction, receipt } = params;
  const memoHtml = buildDecisionMemorandumHtml({
    site,
    jurisdiction,
    receipt,
    cvarSummary: params.cvarSummary,
    ecoSummary: params.ecoSummary,
    twinSummary: params.twinSummary,
  });

  const inputDataHash = await sha256Hex(`${site.code}:${jurisdiction.id}:${receipt}`);
  const cert = await buildSignedAuditCertificate({
    siteCode: site.code,
    siteName: site.name,
    analyte: site.analyte,
    jurisdictionId: jurisdiction.id,
    frameworkCode: jurisdiction.frameworkCode,
    runReceipt: receipt,
    inputDataHash,
    conformalTargetCoverage: params.conformalTargetCoverage,
    conformalEmpiricalCoverage: params.conformalEmpiricalCoverage,
    conformalStatus: params.conformalStatus,
    solvedGamma: params.solvedGamma,
    solvedCutoffYear: params.solvedCutoffYear,
    estimatedTotalCostK: params.estimatedTotalCostK,
    issuedAtIso: new Date().toISOString(),
  });
  const check = await verifyAuditCertificate(cert);

  const zip = new JSZip();
  zip.file('decision_memorandum.html', memoHtml);
  zip.file('audit_certificate.jsonld', JSON.stringify(cert, null, 2));
  zip.file(
    'summary_metrics.json',
    JSON.stringify(
      {
        platform: 'Telluris CLM v4.0.0',
        site: site.code,
        jurisdiction: jurisdiction.frameworkCode,
        receipt,
        auditVerified: check.valid,
        auditDigestSha256: cert.proof.digestHex,
        cvarSummary: params.cvarSummary,
        ecoSummary: params.ecoSummary,
        twinSummary: params.twinSummary,
      },
      null,
      2
    )
  );

  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const filename = `telluris_regulatory_dossier_${site.code.toLowerCase()}_${jurisdiction.id}.zip`;
  return { bytes, filename, digestHex: cert.proof.digestHex, verified: check.valid };
}

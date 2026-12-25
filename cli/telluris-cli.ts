import fs from 'node:fs';
import { BENCHMARK_SITES, BenchmarkSiteId, JURISDICTIONS, JurisdictionId } from '../src/data/benchmarks';
import { runEconometricsModel } from '../src/models/econometrics';
import { solveCvarReuse } from '../src/models/cvarReuse';
import {
  computeConformalComplianceBounds,
  solveInverseRemediationDesign,
} from '../src/models/novelDecisionEngine';
import {
  computeSpatialConformalMap,
  runMultiPfasCoTransport,
} from '../src/models/spatialConformalAndMixture';
import {
  buildSignedAuditCertificate,
  sha256Hex,
  verifyAuditCertificate,
} from '../src/utils/auditCertificate';
import { parseEnvironmentalCsv } from '../src/utils/environmentalDataConnectors';
import { computeRunReceipt } from '../src/utils/reproducibility';

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : undefined;
}

async function main() {
  const siteId = (getArg('--site') ?? 'site_afff_pfas') as BenchmarkSiteId;
  const jurId = (getArg('--jurisdiction') ?? 'tasmania') as JurisdictionId;
  const csvPath = getArg('--csv');
  const outPath = getArg('--out');

  const site = BENCHMARK_SITES[siteId] ?? BENCHMARK_SITES.site_afff_pfas;
  const jur = JURISDICTIONS[jurId] ?? JURISDICTIONS.tasmania;

  let censoringFraction = 0.45;
  let customLots = undefined;
  let inputRaw = `${site.code}:${jur.id}`;
  if (csvPath && fs.existsSync(csvPath)) {
    inputRaw = fs.readFileSync(csvPath, 'utf-8');
    const ingested = parseEnvironmentalCsv(inputRaw, csvPath);
    censoringFraction = ingested.censoringRate;
    customLots = ingested.subLots;
  }

  const receipt = computeRunReceipt({
    siteId: site.id,
    jurisdictionId: jur.id,
    module: 'nexus',
    presetId: 'baseline',
  });

  const eco = runEconometricsModel(site, jur, {
    censoringFraction,
    selectionBiasRho: 0.55,
    instrumentStrengthF: 26,
    showGroundTruth: true,
  });

  const cvar = solveCvarReuse(site, jur, {
    volumeScale: 1.0,
    riskAversionGamma: 0.6,
    alpha: 0.95,
    lorMultiplier: 1.0,
    reuseBlendCap: 5.0,
    encapBlendCap: 15.0,
    allowL3Reuse: false,
    enforceBlendingCaps: true,
    wassersteinRadius: 0.08,
    customLots,
  });

  const conformal = computeConformalComplianceBounds({
    site,
    jurisdiction: jur,
    alpha: 0.05,
    censoringFraction,
    heavyTailDf: 4.0,
  });

  const spatialConformal = computeSpatialConformalMap(site, jur, {
    alpha: 0.05,
    kernelBandwidthM: 75,
    censoringFraction,
  });

  const coTransport = runMultiPfasCoTransport({
    velocityMYr: site.groundTruth.seepageVelocityMYr,
    kfPfos: 0.65,
    kfPfbs: 0.12,
    prbEfficiency: 0.4,
  });

  const inverse = solveInverseRemediationDesign({
    site,
    jurisdiction: jur,
    targetExceedancePct: 99.8,
    maxLiabilityK: 150,
    maxCarbonTonnes: 20,
  });

  const inputDataHash = await sha256Hex(inputRaw);
  const certificate = await buildSignedAuditCertificate({
    siteCode: site.code,
    siteName: site.name,
    analyte: site.analyte,
    jurisdictionId: jur.id,
    frameworkCode: jur.frameworkCode,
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
  const verification = await verifyAuditCertificate(certificate);

  const report = {
    tellurisVersion: '3.0.0',
    site: { code: site.code, name: site.name, analyte: site.analyte },
    jurisdiction: { id: jur.id, frameworkCode: jur.frameworkCode },
    receipt,
    econometrics: {
      tobitCfBiasPct: eco.summaries[0].biasPct,
      halfLorBiasPct: eco.summaries[2].biasPct,
    },
    cvar: {
      directCost: cvar.currentNode.directCostAud,
      cvar95: cvar.currentNode.cvarAud,
      savingsPct: cvar.savingsPct,
    },
    conformal: {
      empiricalCoverage: conformal.conformalEmpiricalCoverage,
      halfLorCoverage: conformal.halfLorEmpiricalCoverage,
      status: conformal.certificationStatus,
    },
    spatialConformal: {
      conformalExceedAreaM2: spatialConformal.conformalExceedAreaM2,
      underCoverageGapM2: spatialConformal.underCoverageGapM2,
    },
    coTransport: {
      chromatographicLeadYr: coTransport.chromatographicLeadYr,
      peakHazardIndex: coTransport.peakHazardIndex,
    },
    inverseDesign: inverse,
    auditCertificateVerified: verification.valid,
    auditDigestSha256: certificate.proof.digestHex,
  };

  const json = JSON.stringify(report, null, 2);
  if (outPath) {
    fs.writeFileSync(outPath, json, 'utf-8');
  }
  console.log(json);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

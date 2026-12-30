import test from 'node:test';
import assert from 'node:assert/strict';

import { BENCHMARK_SITES, JURISDICTIONS } from '../src/data/benchmarks';
import { runEconometricsModel } from '../src/models/econometrics';
import { normalCdf, solveSpatialSpde } from '../src/models/spdeKriging';
import { solveCvarReuse } from '../src/models/cvarReuse';
import { runCausalCsm } from '../src/models/causalCsm';
import { runDigitalTwin } from '../src/models/digitalTwin';
import { runCrossModuleVerificationSuite } from '../src/models/advancedDecisionScience';
import {
  computeConformalComplianceBounds,
  solveGlobalPortfolioAllocation,
  solveInverseRemediationDesign,
} from '../src/models/novelDecisionEngine';
import {
  parseEnvironmentalCsv,
  SAMPLE_EPA_WQP_CSV,
  SAMPLE_EU_NORMAN_CSV,
} from '../src/utils/environmentalDataConnectors';
import {
  runMcmcTobitPosterior,
  runReactiveTransportPde,
} from '../src/models/reactiveTransportEngine';
import {
  buildSignedAuditCertificate,
  sha256Hex,
  verifyAuditCertificate,
} from '../src/utils/auditCertificate';
import { queryGroundedCopilot } from '../src/utils/regulatoryCopilot';
import {
  runCovariateShiftFederatedConformal,
  runSobolSensitivity,
} from '../src/models/sobolAndDecayChain';
import { buildSpatialExceedanceGeoJson } from '../src/utils/gisExport';
import {
  decodeScenarioPermalink,
  encodeScenarioPermalink,
} from '../src/utils/permalinkCodec';
import {
  propagateIsothermUncertaintyTo3dFvm,
  runDynamicAmr3dFvm,
  runHeterogeneousFederatedScoring,
} from '../src/models/nextGenAcceleration';
import {
  GEOCHEM_SPECIATION_WGSL,
  runWebGpuGeochemSpeciation,
} from '../src/utils/webgpuSpeciation';
import {
  computeSpatialConformalMap,
  runMultiPfasCoTransport,
} from '../src/models/spatialConformalAndMixture';
import { computeScenarioDiff } from '../src/utils/scenarioStore';
import { execFileSync } from 'node:child_process';
import {
  computeConformalEvsi,
  runAdaptiveConformalStewardship,
} from '../src/models/adaptiveConformalAndCevsi';
import {
  run3dMultiLayerTransport,
  runFederatedConformalCalibration,
} from '../src/models/federatedAnd3dTransport';
import { WorkspaceTimeline } from '../src/utils/workspaceHistoryStore';
import { buildRegulatoryFilingZip } from '../src/utils/regulatoryDossierExport';

const site = BENCHMARK_SITES.site_afff_pfas;
const jur = JURISDICTIONS.tasmania;

test('1. Econometrics: 1/2-LOR substitution exhibits larger bias than Tobit CF-DiD under censoring', () => {
  const res = runEconometricsModel(site, jur, {
    censoringFraction: 0.55,
    selectionBiasRho: 0.6,
    instrumentStrengthF: 26,
    showGroundTruth: true,
  });
  const tobitCf = res.summaries[0];
  const halfLor = res.summaries[2];
  assert.ok(tobitCf && halfLor, 'Expected estimator summaries');
  assert.ok(
    Math.abs(halfLor.biasPct) > Math.abs(tobitCf.biasPct),
    `Expected |1/2-LOR bias| (${Math.abs(halfLor.biasPct)}) > |Tobit CF bias| (${Math.abs(tobitCf.biasPct)})`
  );
  assert.ok(res.censoredObsCount > 0);
});

test('2. Spatial SPDE: normalCdf monotonic and PRB barrier reduces downgradient concentration', () => {
  const cdfs = [-6, -2, 0, 2, 6].map((z) => normalCdf(z));
  for (let i = 1; i < cdfs.length; i++) {
    assert.ok(cdfs[i] > cdfs[i - 1], 'normalCdf must be strictly monotonic');
  }

  const base = solveSpatialSpde(site, jur, {
    roundT: 7,
    velocityMYr: 22,
    bearingDeg: 10,
    anisotropyRatio: 4.0,
    decayRateYr: 0.03,
    hurdleWeight: 0.5,
  });
  assert.equal(base.cols, 72);
  assert.equal(base.rows, 48);
  assert.equal(base.meanGrid.length, base.cols * base.rows);

  const withPrb = solveSpatialSpde(site, jur, {
    roundT: 7,
    velocityMYr: 22,
    bearingDeg: 10,
    anisotropyRatio: 4.0,
    decayRateYr: 0.03,
    hurdleWeight: 0.5,
    barriers: [
      { id: 'PRB-TEST', x1: 150, y1: 60, x2: 150, y2: 190, efficiency: 0.8 },
    ],
  });

  assert.ok(
    withPrb.plumeAreaExceedM2 <= base.plumeAreaExceedM2,
    'PRB barrier should reduce or preserve exceedance footprint'
  );
});

test('3. CVaR Reuse: mass-balance conservation, non-negative CVaR, sorted frontier, positive savings', () => {
  const res = solveCvarReuse(site, jur, {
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

  const sumVol =
    res.currentNode.volReuseM3 + res.currentNode.volEncapM3 + res.currentNode.volLandfillM3;
  assert.ok(Math.abs(sumVol - res.totalVolumeM3) < 1e-3, 'Mass balance must be conserved');
  assert.ok(res.currentNode.cvarAud >= 0, 'CVaR must be non-negative');
  assert.ok(res.savingsPct > 0, 'Optimal reuse routing should save money vs all-landfill');

  for (let i = 1; i < res.frontier.length; i++) {
    assert.ok(
      res.frontier[i].gamma >= res.frontier[i - 1].gamma,
      'Frontier must be sorted by gamma'
    );
  }
});

test('4. Causal CSM: Shapley attributions valid and perched water rise elevates receptor risk', () => {
  const dormant = runCausalCsm(site, jur, {
    samplingRound: 6,
    perchedWaterRise: false,
    utilityTrenchExcavation: false,
    capIntegrityDecay: false,
    extractionPermitGranted: false,
  });
  const active = runCausalCsm(site, jur, {
    samplingRound: 6,
    perchedWaterRise: true,
    utilityTrenchExcavation: false,
    capIntegrityDecay: false,
    extractionPermitGranted: false,
  });

  assert.ok(dormant.shapleyAttributions.length > 0);
  for (const attr of active.shapleyAttributions) {
    assert.ok(attr.shapleySharePct >= 0, 'Shapley attribution share must be non-negative');
  }
  assert.ok(
    active.compositeReceptorRisk >= dormant.compositeReceptorRisk,
    'Perched water rise must elevate composite receptor risk'
  );
});

test('5. Digital Twin: higher rainfall and control decay increase 50-year exceedance probability', () => {
  const mild = runDigitalTwin(site, jur, {
    rainfallDeltaPct: -0.1,
    pumpingRateM3Day: 140,
    remediationCutoffYr: 25,
    controlDecayHazard: 0.01,
  });
  const stressed = runDigitalTwin(site, jur, {
    rainfallDeltaPct: 0.35,
    pumpingRateM3Day: 140,
    remediationCutoffYr: 25,
    controlDecayHazard: 0.05,
  });

  assert.ok(
    stressed.probExceedWithin50Yr >= mild.probExceedWithin50Yr,
    'Higher rainfall & decay hazard must increase 50-yr exceedance risk'
  );
  assert.ok(stressed.peakRiskScore >= mild.peakRiskScore);
});

test('6. Cross-Module Verification Suite: all built-in invariants pass', () => {
  const suite = runCrossModuleVerificationSuite(site, jur);
  assert.ok(suite.length > 0);
  for (const item of suite) {
    assert.equal(item.passed, true, `Invariant failed: ${item.invariant} — ${item.measured}`);
  }
});

test('7. Conformal Certification: finite-sample empirical coverage meets target under heavy-tailed shocks', () => {
  const conf = computeConformalComplianceBounds({
    site,
    jurisdiction: jur,
    alpha: 0.05,
    censoringFraction: 0.5,
    heavyTailDf: 4.0,
    calibrationSize: 160,
  });
  assert.ok(
    conf.conformalEmpiricalCoverage >= conf.targetCoverage - 0.05,
    `Expected conformal coverage (${conf.conformalEmpiricalCoverage}) >= ${conf.targetCoverage - 0.05}`
  );
  assert.ok(
    conf.conformalEmpiricalCoverage >= conf.halfLorEmpiricalCoverage,
    'Conformal coverage should dominate naive 1/2-LOR under heavy-tailed shocks'
  );
  assert.equal(conf.coverageCurve.length, 6);
});

test('8. Global Portfolio Optimizer: covers all 9 sites and reduces residual CVaR monotonically with budget', () => {
  const allSites = Object.values(BENCHMARK_SITES);
  const lowBudget = solveGlobalPortfolioAllocation({
    sites: allSites,
    jurisdictions: JURISDICTIONS,
    globalBudgetM: 0.3,
    carbonPricePerTonne: 85,
    equityWeight: 0.5,
  });
  const highBudget = solveGlobalPortfolioAllocation({
    sites: allSites,
    jurisdictions: JURISDICTIONS,
    globalBudgetM: 2.5,
    carbonPricePerTonne: 85,
    equityWeight: 0.5,
  });

  assert.equal(lowBudget.sites.length, 9);
  assert.ok(lowBudget.totalAllocatedM <= 0.3 + 1e-6);
  assert.ok(
    highBudget.totalResidualCvarM <= lowBudget.totalResidualCvarM,
    'Higher capital budget must reduce residual portfolio CVaR'
  );
});

test('9. Inverse-Design Solver: returns bounded design and flags infeasible extreme constraints', () => {
  const feasible = solveInverseRemediationDesign({
    site,
    jurisdiction: jur,
    targetExceedancePct: 99.8,
    maxLiabilityK: 150,
    maxCarbonTonnes: 20,
  });
  assert.notEqual(feasible.feasibility, 'INFEASIBLE');
  assert.ok(feasible.solvedGamma >= 0);
  assert.ok(feasible.solvedCutoffYear >= 8);

  const impossible = solveInverseRemediationDesign({
    site,
    jurisdiction: jur,
    targetExceedancePct: 0.01,
    maxLiabilityK: 0.1,
    maxCarbonTonnes: 0.1,
  });
  assert.equal(impossible.feasibility, 'INFEASIBLE');
});

test('10. Live Data Connectors: auto-detects EPA WQP & EU NORMAN formats and left-censored records', () => {
  const wqp = parseEnvironmentalCsv(SAMPLE_EPA_WQP_CSV, 'WQP');
  assert.equal(wqp.format, 'EPA_WQP');
  assert.ok(wqp.censoredCount > 0);
  assert.equal(wqp.subLots.length, 3);

  const norman = parseEnvironmentalCsv(SAMPLE_EU_NORMAN_CSV, 'NORMAN');
  assert.equal(norman.format, 'EU_NORMAN');
  assert.ok(norman.censoredCount > 0);
});

test('11. Reactive Transport PDE: non-negative concentration, Freundlich retardation, and PRB mass removal', () => {
  const noPrb = runReactiveTransportPde({
    velocityMYr: 18,
    dispersionLong: 12,
    dispersionTrans: 3,
    freundlichKf: 0.45,
    freundlichN: 0.85,
    prbRateYr: 0.0,
    years: 5.0,
  });
  const withPrb = runReactiveTransportPde({
    velocityMYr: 18,
    dispersionLong: 12,
    dispersionTrans: 3,
    freundlichKf: 0.45,
    freundlichN: 0.85,
    prbRateYr: 1.6,
    years: 5.0,
  });
  assert.ok(withPrb.peakConc >= 0);
  assert.ok(withPrb.meanRetardation > 1.0);
  assert.ok(withPrb.prbMassDegraded > 0);
  assert.ok(withPrb.totalMass < noPrb.totalMass);
});

test('12. Tobit MCMC Posterior: produces finite posterior parameters and ordered 95% credible interval', () => {
  const logObs = [-3.9, -3.9, -3.1, -1.7, -0.8, 0.14, 1.03, -3.0, 1.52];
  const censored = [true, true, false, false, false, false, false, true, false];
  const res = runMcmcTobitPosterior(logObs, censored, 1200);
  assert.ok(Number.isFinite(res.muMean));
  assert.ok(res.sigmaMean > 0);
  assert.ok(res.muCi95[0] <= res.muMean && res.muMean <= res.muCi95[1]);
  assert.ok(res.acceptanceRate > 0.05 && res.acceptanceRate < 0.95);
});

test('13. Verifiable Audit Certificate: valid SHA-256 passes and tampered payload fails', async () => {
  const inputHash = await sha256Hex('sample-data');
  const cert = await buildSignedAuditCertificate({
    siteCode: site.code,
    siteName: site.name,
    analyte: site.analyte,
    jurisdictionId: jur.id,
    frameworkCode: jur.frameworkCode,
    runReceipt: 'sha256:abcdef1234567890',
    inputDataHash: inputHash,
    conformalTargetCoverage: 0.95,
    conformalEmpiricalCoverage: 0.96,
    conformalStatus: 'CERTIFIED_COMPLIANT',
    solvedGamma: 0.6,
    solvedCutoffYear: 15,
    estimatedTotalCostK: 140,
    issuedAtIso: '2026-12-25T00:00:00.000Z',
  });
  const ok = await verifyAuditCertificate(cert);
  assert.equal(ok.valid, true);

  const tampered = { ...cert, payload: { ...cert.payload, estimatedTotalCostK: 1.0 } };
  const bad = await verifyAuditCertificate(tampered);
  assert.equal(bad.valid, false);
});

test('14. Grounded Copilot: local synthesizer returns grounded response with site metrics', async () => {
  const conformal = computeConformalComplianceBounds({
    site,
    jurisdiction: jur,
    alpha: 0.05,
    censoringFraction: 0.45,
    heavyTailDf: 4.0,
  });
  const inverse = solveInverseRemediationDesign({
    site,
    jurisdiction: jur,
    targetExceedancePct: 99.8,
    maxLiabilityK: 150,
    maxCarbonTonnes: 20,
  });
  const reply = await queryGroundedCopilot('Draft a statutory variance memorandum', {
    site,
    jurisdiction: jur,
    receipt: 'sha256:test',
    conformal,
    inverse,
    cvarDirectCost: 42000,
    cvar95: 103000,
    savingsPct: 34.5,
  });
  assert.equal(reply.mode, 'local-synthesizer');
  assert.ok(reply.answer.includes(site.code));
  assert.ok(reply.groundedMetrics.length >= 3);
});

test('15. Spatial Conformal Kriging: valid grid dimensions, non-negative bounds, and under-coverage gap', () => {
  const res = computeSpatialConformalMap(site, jur, {
    alpha: 0.05,
    kernelBandwidthM: 75,
    censoringFraction: 0.5,
  });
  assert.equal(res.cols, 36);
  assert.equal(res.rows, 24);
  assert.equal(res.conformalGrid.length, 36 * 24);
  assert.ok(res.conformalGrid.every((v) => v >= 0));
  assert.ok(res.conformalExceedAreaM2 >= res.parametricExceedAreaM2);
});

test('16. Multi-PFAS Co-Transport: short-chain PFBS arrives ahead of long-chain PFOS', () => {
  const res = runMultiPfasCoTransport({
    velocityMYr: 22,
    kfPfos: 0.65,
    kfPfbs: 0.12,
    prbEfficiency: 0.35,
  });
  assert.equal(res.series.length, 30);
  assert.ok(res.chromatographicLeadYr > 0, 'PFBS must lead PFOS chromatographically');
  assert.ok(res.peakHazardIndex > 0);
});

test('17. Scenario A/B Diff: computes exact deltas between pinned snapshots', () => {
  const diff = computeScenarioDiff(
    {
      label: 'Baseline A',
      siteCode: 'BM-01',
      jurisdictionCode: 'EMPCA',
      directCost: 50000,
      cvar95: 120000,
      savingsPct: 30,
      postAtt: -0.4,
      receipt: 'sha256:a',
      pinnedAtIso: '2026-12-25T00:00:00Z',
    },
    {
      label: 'Intervention B',
      siteCode: 'BM-01',
      jurisdictionCode: 'EMPCA',
      directCost: 42000,
      cvar95: 85000,
      savingsPct: 41,
      postAtt: -0.55,
      receipt: 'sha256:b',
      pinnedAtIso: '2026-12-25T00:01:00Z',
    }
  );
  assert.equal(diff.deltaCost, -8000);
  assert.equal(diff.deltaCvar95, -35000);
  assert.equal(diff.deltaSavingsPct, 11);
});

test('18. Headless Batch CLI: emits verified JSON report with SHA-256 audit certificate', () => {
  const out = execFileSync(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['tsx', 'cli/telluris-cli.ts', '--site', 'site_afff_pfas', '--jurisdiction', 'tasmania'],
    { encoding: 'utf-8', shell: process.platform === 'win32' }
  );
  const parsed = JSON.parse(out);
  assert.equal(parsed.tellurisVersion, '3.0.0');
  assert.equal(parsed.auditCertificateVerified, true);
  assert.ok(typeof parsed.auditDigestSha256 === 'string' && parsed.auditDigestSha256.length === 64);
});

test('19. ACI-CLM: Adaptive Conformal Inference tracks target coverage under non-stationary drift', () => {
  const aci = runAdaptiveConformalStewardship(site, jur, {
    alpha: 0.1,
    climateDriftRate: 0.035,
    decayHazard: 0.025,
    horizonYears: 50,
  });
  assert.equal(aci.series.length, 50);
  assert.ok(
    aci.aciLongRunCoverage >= aci.staticLongRunCoverage,
    'ACI-CLM must match or exceed static conformal coverage under drift'
  );
  assert.ok(aci.aciCoverageError < 0.12, 'ACI long-run coverage error should remain bounded');
});

test('20. C-EVSI: conformal width shrinks monotonically with extra wells and returns optimal stopping count', () => {
  const cevsi = computeConformalEvsi(site, jur, { censoringFraction: 0.45 });
  assert.ok(cevsi.curve.length >= 5);
  for (let i = 1; i < cevsi.curve.length; i++) {
    assert.ok(
      cevsi.curve[i].conformalWidth < cevsi.curve[i - 1].conformalWidth,
      'Conformal interval width must strictly decrease with more monitoring wells'
    );
  }
  assert.ok(cevsi.optimalAdditionalWells >= 0);
});

test('21. 3D Multi-Layer Transport: 3 non-negative layers, PRB attenuation, and vertical leakage', () => {
  const noPrb = run3dMultiLayerTransport({
    velocityMYr: 18,
    freundlichKf: 0.4,
    prbRateYr: 0.0,
    verticalExchangeRate: 0.14,
    years: 5,
  });
  const withPrb = run3dMultiLayerTransport({
    velocityMYr: 18,
    freundlichKf: 0.4,
    prbRateYr: 2.0,
    verticalExchangeRate: 0.14,
    years: 5,
  });
  assert.equal(withPrb.layers.length, 3);
  assert.ok(withPrb.prbCapturedMass > 0);
  assert.ok(withPrb.interLayerMassFlux > 0);
  assert.ok(withPrb.layerTotalMass[1] < noPrb.layerTotalMass[1]);
});

test('22. Federated Conformal Calibration: pools 9 sites with differential privacy noise', () => {
  const fed = runFederatedConformalCalibration(Object.values(BENCHMARK_SITES), JURISDICTIONS, {
    alpha: 0.05,
    privacyEpsilonDp: 3.0,
  });
  assert.equal(fed.participatingSites, 9);
  assert.ok(fed.pooledCalibrationCount > 200);
  assert.ok(fed.federatedPooledCov >= 0.88);
});

test('23. WorkspaceTimeline: push, undo, and redo preserve state history', () => {
  const tl = new WorkspaceTimeline({ site: 'BM-01', gamma: 0.6 });
  tl.push({ site: 'BM-04', gamma: 1.2 });
  tl.push({ site: 'BM-05', gamma: 1.8 });
  assert.equal(tl.canUndo(), true);
  assert.equal(tl.undo().site, 'BM-04');
  assert.equal(tl.undo().site, 'BM-01');
  assert.equal(tl.canRedo(), true);
  assert.equal(tl.redo().site, 'BM-04');
});

test('24. Regulatory Filing Dossier ZIP: emits valid verified archive with SHA-256 certificate', async () => {
  const res = await buildRegulatoryFilingZip({
    site,
    jurisdiction: jur,
    receipt: 'sha256:test1234',
    conformalTargetCoverage: 0.95,
    conformalEmpiricalCoverage: 0.96,
    conformalStatus: 'CERTIFIED_COMPLIANT',
    solvedGamma: 0.6,
    solvedCutoffYear: 15,
    estimatedTotalCostK: 140,
    cvarSummary: {
      totalVol: 300,
      directCost: 42000,
      cvar95: 6100,
      savingsPct: 23.7,
      shadowReuse: 0,
      reuseVol: 140,
      encapVol: 80,
      landfillVol: 80,
    },
    ecoSummary: { postAtt: -0.45, naiveBiasPct: 52.4, coverage: 0.95 },
    twinSummary: { medianArrivalYr: 18, prob50Yr: 0.42, nextReviewRisk: 38 },
  });
  assert.equal(res.verified, true);
  assert.ok(res.bytes.length > 500);
  assert.equal(res.digestHex.length, 64);
});

test('25. Global Sobol Sensitivity: valid first-order and total-effect indices and dominant driver', () => {
  const res = runSobolSensitivity(site, jur, 24);
  assert.equal(res.drivers.length, 4);
  assert.ok(res.dominantDriver.length > 0);
  for (const d of res.drivers) {
    assert.ok(d.firstOrderSi >= 0 && d.firstOrderSi <= 1);
    assert.ok(d.totalEffectSTi >= d.firstOrderSi && d.totalEffectSTi <= 1);
  }
});

test('26. Covariate-Shift Federated Conformal: importance weights yield valid ESS and coverage', () => {
  const res = runCovariateShiftFederatedConformal({
    targetSiteId: 'site_afff_pfas',
    alpha: 0.05,
    privacyEpsilonDp: 2.0,
  });
  assert.ok(res.effectiveSampleSize > 10 && res.effectiveSampleSize <= res.pooledSketches);
  assert.ok(res.weightedConformalQuantile > 0);
  assert.ok(res.weightedEmpiricalCoverage >= 0.80);
});

test('27. RFC 7946 GeoJSON Export: produces valid WGS84 FeatureCollection with wells and exceedance cells', () => {
  const spde = solveSpatialSpde(site, jur, {
    roundT: 7,
    velocityMYr: 18,
    bearingDeg: 45,
    anisotropyRatio: 4,
    decayRateYr: 0.02,
    hurdleWeight: 0.85,
  });
  const fc = buildSpatialExceedanceGeoJson({
    site,
    grid: spde.meanGrid,
    cols: spde.cols,
    rows: spde.rows,
    widthM: spde.widthM,
    heightM: spde.heightM,
    criterion: spde.criterion,
    layerLabel: 'mean',
  });
  assert.equal(fc.type, 'FeatureCollection');
  assert.ok(fc.features.some((f) => f.geometry.type === 'Point'));
  assert.ok(fc.features.some((f) => f.geometry.type === 'Polygon'));
});

test('28. Shareable Permalink Codec: lossless round-trip and malformed hash safety', () => {
  const hash = encodeScenarioPermalink({
    siteId: 'site_cape_fear_pfas',
    jurisdictionId: 'us_epa',
    module: 'spde',
    presetId: 'baseline',
    personaMode: 'executive',
  });
  assert.ok(hash.startsWith('#s='));
  const decoded = decodeScenarioPermalink(hash);
  assert.equal(decoded?.siteId, 'site_cape_fear_pfas');
  assert.equal(decoded?.jurisdictionId, 'us_epa');
  assert.equal(decoded?.module, 'spde');
  assert.equal(decodeScenarioPermalink('#s=!!!invalid!!!'), null);
});

test('29. Heterogeneous Federated Scoring: cross-jurisdiction studentized scores yield valid ESS and coverage', () => {
  const res = runHeterogeneousFederatedScoring({
    targetSiteId: 'site_afff_pfas',
    alpha: 0.05,
    privacyEpsilonDp: 2.5,
  });
  assert.ok(res.effectiveSampleSize > 10 && res.effectiveSampleSize <= res.pooledSketches);
  assert.ok(Number.isFinite(res.heterogeneousWeightedQuantile));
  assert.ok(res.weightedEmpiricalCoverage >= 0.85);
});

test('30. Dynamic AMR 3D FVM: splits high-gradient cells while conserving mass', () => {
  const res = runDynamicAmr3dFvm({
    nx: 10,
    ny: 6,
    nz: 3,
    prbRateYr: 0.0,
    gradThreshold: 0.4,
    years: 3.0,
  });
  assert.ok(res.splitEvents > 0);
  assert.ok(res.refinedCells > res.initialCells);
  assert.ok(res.massBalanceRelErr < 1e-6);
});

test('31. WebGPU WGSL Geochem Speciation: valid compute shader and exact phase mass balance', async () => {
  assert.ok(GEOCHEM_SPECIATION_WGSL.includes('@compute @workgroup_size(64)'));
  const res = await runWebGpuGeochemSpeciation({
    gridCells: 128,
    totalConcUgL: 45,
    docMgL: 6.5,
    foc: 0.012,
    airWaterSaturation: 0.35,
    freundlichKf: 0.42,
    freundlichN: 0.85,
  });
  assert.ok(res.wgslShaderLines > 20);
  assert.ok(res.maxMassBalanceErr < 1e-6);
  assert.ok(res.meanRetardation >= 1.0);
});

test('32. Kf Isotherm Uncertainty Propagation: ordered P05 <= P50 <= P95 3D FVM quantiles', () => {
  const res = propagateIsothermUncertaintyTo3dFvm({ nDraws: 10, years: 3 });
  assert.equal(res.nDraws, 10);
  assert.ok(res.fittedKf > 0 && res.fittedN > 0);
  assert.ok(res.deepBreakthroughP05 <= res.deepBreakthroughP50 && res.deepBreakthroughP50 <= res.deepBreakthroughP95);
  assert.ok(res.perchedMassP05 <= res.perchedMassP50 && res.perchedMassP50 <= res.perchedMassP95);
});

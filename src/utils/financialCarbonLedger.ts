import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { CvarOptimizationResult } from '../models/cvarReuse';
import { DigitalTwinResult } from '../models/digitalTwin';
import { buildMultiSheetExcelXml } from './gisExport';

export interface LifecycleLedgerParams {
  /** Real discount rate (e.g. 0.05 = 5%) */
  discountRate: number;
  /** Average haulage distance to licensed hazardous landfill (km round trip) */
  landfillHaulKm: number;
  /** Internal carbon price per tonne CO2e */
  carbonPricePerTonne: number;
  /** Annual active monitoring & O&M expenditure (in local currency) */
  annualOmCost: number;
  /** Stewardship horizon (years) */
  horizonYears: number;
}

export interface PathwayCarbonBreakdown {
  pathway: string;
  volumeM3: number;
  capex: number;
  co2eTonnes: number;
  carbonShadowCost: number;
}

export interface LifecycleLedgerResult {
  npvTotal: number;
  npvCapex: number;
  npvOm: number;
  npvRiskReserve: number;
  landfillOnlyNpv: number;
  netNpvSavings: number;
  totalCo2eTonnes: number;
  landfillOnlyCo2eTonnes: number;
  co2eAbatedTonnes: number;
  co2eAbatementPct: number;
  carbonShadowCostTotal: number;
  breakdowns: PathwayCarbonBreakdown[];
  yearlyCashflow: {
    year: number;
    undiscountedCost: number;
    discountedCost: number;
    cumulativeNpv: number;
    annualCo2eTonnes: number;
  }[];
}

/**
 * Computes a 30-year Remediation Financial NPV & Scope 1–3 Carbon Lifecycle Ledger
 * comparing the DRO-CVaR soil routing allocation against a dig-and-dump landfill baseline.
 */
export function computeLifecycleCarbonLedger(
  cvar: CvarOptimizationResult,
  params: LifecycleLedgerParams
): LifecycleLedgerResult {
  const r = Math.max(0.005, Math.min(0.15, params.discountRate));
  const haulKm = Math.max(10, Math.min(400, params.landfillHaulKm));
  const carbonPrice = Math.max(0, params.carbonPricePerTonne);
  const horizon = Math.max(5, Math.min(50, Math.round(params.horizonYears)));

  const vReuse = cvar.currentNode.volReuseM3;
  const vEncap = cvar.currentNode.volEncapM3;
  const vLandfill = cvar.currentNode.volLandfillM3;
  const vTotal = Math.max(1, vReuse + vEncap + vLandfill);

  // Scope 1-3 emission factors (t CO2e per m3 soil):
  // - Beneficial reuse on-site / local screening: 0.014 t CO2e/m3
  // - Encapsulated engineering fill (geomembrane + compaction): 0.036 t CO2e/m3
  // - Off-site hazardous landfill (excavation + heavy truck haulage + cell liner + import virgin backfill):
  //   0.048 base + 0.00042 * haulKm
  const efReuse = 0.014;
  const efEncap = 0.036;
  const efLandfill = 0.048 + 0.00042 * haulKm;

  const co2Reuse = vReuse * efReuse;
  const co2Encap = vEncap * efEncap;
  const co2Landfill = vLandfill * efLandfill;
  const annualOmCo2 = 1.85; // monitoring bores, lab freight & periodic pumping grid power

  const totalCo2eTonnes = co2Reuse + co2Encap + co2Landfill + annualOmCo2 * horizon;
  const landfillOnlyCo2eTonnes = vTotal * efLandfill + annualOmCo2 * 0.35 * horizon;
  const co2eAbatedTonnes = Math.max(0, landfillOnlyCo2eTonnes - totalCo2eTonnes);
  const co2eAbatementPct =
    landfillOnlyCo2eTonnes > 1e-6 ? (co2eAbatedTonnes / landfillOnlyCo2eTonnes) * 100 : 0;

  // CapEx breakdown proportional to pathway costs
  const capexTotal = cvar.currentNode.directCostAud;
  const costReuseShare = vReuse * 45;
  const costEncapShare = vEncap * 135;
  const costLandfillShare = vLandfill * 340;
  const rawCostSum = Math.max(1, costReuseShare + costEncapShare + costLandfillShare);

  const breakdowns: PathwayCarbonBreakdown[] = [
    {
      pathway: 'Beneficial Reuse (On-Site / Local)',
      volumeM3: vReuse,
      capex: capexTotal * (costReuseShare / rawCostSum),
      co2eTonnes: co2Reuse,
      carbonShadowCost: co2Reuse * carbonPrice,
    },
    {
      pathway: 'Encapsulated Engineering Fill',
      volumeM3: vEncap,
      capex: capexTotal * (costEncapShare / rawCostSum),
      co2eTonnes: co2Encap,
      carbonShadowCost: co2Encap * carbonPrice,
    },
    {
      pathway: `Licensed Hazardous Landfill (${haulKm} km)`,
      volumeM3: vLandfill,
      capex: capexTotal * (costLandfillShare / rawCostSum),
      co2eTonnes: co2Landfill,
      carbonShadowCost: co2Landfill * carbonPrice,
    },
  ];

  // Present Value of O&M + Risk Reserve + Carbon Shadow Price
  let npvOm = 0;
  let cumNpv = capexTotal;
  const yearlyCashflow: LifecycleLedgerResult['yearlyCashflow'] = [
    {
      year: 0,
      undiscountedCost: capexTotal,
      discountedCost: capexTotal,
      cumulativeNpv: capexTotal,
      annualCo2eTonnes: co2Reuse + co2Encap + co2Landfill,
    },
  ];

  const npvRiskReserve = cvar.currentNode.cvarAud / Math.pow(1 + r, 5);
  for (let yr = 1; yr <= horizon; yr++) {
    const df = Math.pow(1 + r, yr);
    const omYr = params.annualOmCost * (yr <= 10 ? 1.0 : 0.65);
    const riskProvisionYr = yr === 5 ? cvar.currentNode.cvarAud : 0;
    const totalYr = omYr + riskProvisionYr;
    const pvYr = totalYr / df;
    npvOm += omYr / df;
    cumNpv += pvYr;
    yearlyCashflow.push({
      year: yr,
      undiscountedCost: totalYr,
      discountedCost: pvYr,
      cumulativeNpv: cumNpv,
      annualCo2eTonnes: annualOmCo2,
    });
  }

  const carbonShadowCostTotal = totalCo2eTonnes * carbonPrice;
  const npvTotal = capexTotal + npvOm + npvRiskReserve;
  const landfillOnlyNpv = cvar.naiveLandfillCostAud + npvOm * 0.35;
  const netNpvSavings = landfillOnlyNpv - npvTotal;

  return {
    npvTotal,
    npvCapex: capexTotal,
    npvOm,
    npvRiskReserve,
    landfillOnlyNpv,
    netNpvSavings,
    totalCo2eTonnes,
    landfillOnlyCo2eTonnes,
    co2eAbatedTonnes,
    co2eAbatementPct,
    carbonShadowCostTotal,
    breakdowns,
    yearlyCashflow,
  };
}

/**
 * Generates and downloads a 4-sheet Excel (.xls SpreadsheetML) workbook containing:
 * 1. Executive Summary & Reproducibility Metadata
 * 2. DRO-CVaR Sub-Lot Routing Schedule
 * 3. 30-Year Financial NPV & Scope 1-3 Carbon Ledger
 * 4. 50-Year Digital Twin Breakthrough Trajectory (optional)
 */
export interface ConsultingExcelParams {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  cvar: CvarOptimizationResult;
  ledger: LifecycleLedgerResult;
  twin?: DigitalTwinResult;
  firmName?: string;
  projectRef?: string;
}

export function buildConsultingExcelXml(params: ConsultingExcelParams): {
  xml: string;
  filename: string;
} {
  const { site, jurisdiction, receipt, cvar, ledger, twin, firmName, projectRef } = params;
  const cur = jurisdiction.currency;

  const summaryRows: (string | number)[][] = [
    ['Telluris CLM — Statutory Remediation Financial & Mass-Balance Workbook', ''],
    ['Consultancy / Firm', firmName || 'Telluris Environmental Advisory'],
    ['Project Reference', projectRef || `PRJ-${site.code}-2025`],
    ['Site', `${site.code} — ${site.name} (${site.country})`],
    ['Analyte & Matrix', `${site.analyte} (${site.gwUnit} GW / ${site.cvarUnit} Soil)`],
    ['Regulatory Rule Graph', `${jurisdiction.name} (${jurisdiction.frameworkCode})`],
    ['Reproducibility Receipt', receipt],
    ['', ''],
    ['KPI Metric', `Value (${cur} / t CO2e)`],
    ['Optimal Direct Soil CapEx', Math.round(cvar.currentNode.directCostAud)],
    ['All-Landfill Baseline Cost', Math.round(cvar.naiveLandfillCostAud)],
    ['Direct CapEx Savings (%)', Number(cvar.savingsPct.toFixed(2))],
    ['95% Tail CVaR Clawback Reserve', Math.round(cvar.currentNode.cvarAud)],
    ['30-Year Total Remediation NPV', Math.round(ledger.npvTotal)],
    ['Net Lifecycle NPV Savings vs Landfill', Math.round(ledger.netNpvSavings)],
    ['Lifecycle Scope 1-3 Carbon (t CO2e)', Number(ledger.totalCo2eTonnes.toFixed(2))],
    ['Carbon Abated vs Dig-and-Dump (t CO2e)', Number(ledger.co2eAbatedTonnes.toFixed(2))],
    ['Carbon Shadow Cost', Math.round(ledger.carbonShadowCostTotal)],
  ];

  const routingRows: (string | number)[][] = [
    [
      'Sub-Lot ID',
      'Label',
      'Volume (m3)',
      `Tobit Posterior Mean (${site.cvarUnit})`,
      `P95 (${site.cvarUnit})`,
      '<LOR Rate (%)',
      'Reuse (m3)',
      'Encap Fill (m3)',
      'Landfill (m3)',
      `Direct Cost (${cur})`,
    ],
    ...cvar.subLotAllocations.map((a) => [
      a.lotId,
      a.label,
      Number(a.volumeM3.toFixed(1)),
      Number(a.posteriorMean.toFixed(3)),
      Number(a.p95.toFixed(3)),
      Number((a.censoringRate * 100).toFixed(1)),
      Number(a.xReuse.toFixed(1)),
      Number(a.xEncap.toFixed(1)),
      Number(a.xLandfill.toFixed(1)),
      Math.round(a.directCostAud),
    ]),
  ];

  const ledgerRows: (string | number)[][] = [
    [
      'Year',
      `Undiscounted Cashflow (${cur})`,
      `Discounted PV (${cur})`,
      `Cumulative NPV (${cur})`,
      'Annual Scope 1-3 CO2e (t)',
    ],
    ...ledger.yearlyCashflow.map((row) => [
      row.year,
      Math.round(row.undiscountedCost),
      Math.round(row.discountedCost),
      Math.round(row.cumulativeNpv),
      Number(row.annualCo2eTonnes.toFixed(2)),
    ]),
  ];

  const sheets: { name: string; rows: (string | number)[][] }[] = [
    { name: 'Executive Summary', rows: summaryRows },
    { name: 'Soil Routing Schedule', rows: routingRows },
    { name: '30Yr NPV & Carbon', rows: ledgerRows },
  ];

  if (twin) {
    sheets.push({
      name: '50Yr Breakthrough',
      rows: [
        [
          'Year',
          `P10 (${site.gwUnit})`,
          `P50 (${site.gwUnit})`,
          `P90 (${site.gwUnit})`,
          `Effective C_crit (${site.gwUnit})`,
          'Control Survival (%)',
          'Stewardship Risk Score',
        ],
        ...twin.series.map((pt) => [
          pt.year,
          Number(pt.scenarioP10.toFixed(4)),
          Number(pt.scenarioP50.toFixed(4)),
          Number(pt.scenarioP90.toFixed(4)),
          Number(pt.effectiveCriterion.toFixed(4)),
          Number((pt.controlSurvival * 100).toFixed(1)),
          Number(pt.stewardshipRiskScore.toFixed(1)),
        ]),
      ],
    });
  }

  const xml = buildMultiSheetExcelXml(sheets);
  return { xml, filename: `${site.code}_Telluris_Financial_MassBalance.xls` };
}

export function downloadConsultingExcelWorkbook(params: ConsultingExcelParams): void {
  const { xml, filename } = buildConsultingExcelXml(params);
  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

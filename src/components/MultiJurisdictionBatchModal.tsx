import React, { useMemo, useRef, useState } from 'react';
import {
  BENCHMARK_SITES,
  BenchmarkSite,
  JurisdictionId,
  RegulatoryRuleGraph,
} from '../data/benchmarks';
import { solveCvarReuse } from '../models/cvarReuse';
import { runDigitalTwin } from '../models/digitalTwin';
import { computeEvsiAnalysis } from '../models/advancedDecisionScience';
import {
  ArrowRight,
  BookmarkCheck,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Globe2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

export interface FirmTemplate {
  id: string;
  name: string;
  jurisdictionId: JurisdictionId;
  riskAversionGamma: number;
  wassersteinRadius: number;
  carbonPricePerTonne: number;
  unitCostMultiplier: number;
  notes: string;
}

const DEFAULT_TEMPLATES: FirmTemplate[] = [
  {
    id: 'tpl_epa_superfund',
    name: 'US Superfund Conservative PFAS',
    jurisdictionId: 'us_epa',
    riskAversionGamma: 1.4,
    wassersteinRadius: 0.14,
    carbonPricePerTonne: 95,
    unitCostMultiplier: 1.15,
    notes: 'Strict 4 ppt MCL alignment with elevated tail clawback hedging.',
  },
  {
    id: 'tpl_au_nemp',
    name: 'AU PFAS NEMP 3.0 Beneficial Reuse',
    jurisdictionId: 'tasmania',
    riskAversionGamma: 0.65,
    wassersteinRadius: 0.06,
    carbonPricePerTonne: 75,
    unitCostMultiplier: 1.0,
    notes: 'Balanced reuse arbitrage targeting ≥60% landfill diversion.',
  },
  {
    id: 'tpl_eu_circular',
    name: 'EU Circular Soil Directive (Low Carbon)',
    jurisdictionId: 'eu_wfd',
    riskAversionGamma: 0.9,
    wassersteinRadius: 0.1,
    carbonPricePerTonne: 130,
    unitCostMultiplier: 1.08,
    notes: 'High EU ETS carbon shadow pricing prioritizing on-site encapsulation.',
  },
];

const SAMPLE_BATCH_CSV = `site_code,site_name,analyte,volume_m3,censoring_pct,seepage_m_yr,jurisdiction_id
PORT-01,North Runway Fire Pad,PFOS+PFHxS,650,48,22,tasmania
PORT-02,East Tank Farm B4,BTEX,420,35,14,us_epa
PORT-03,Old Smelter Slag Yard,Pb/As,980,28,9,nsw_epa
PORT-04,Dockyard Solvent Pit,TCE/PCE,540,56,28,eu_wfd
PORT-05,Regional Depot Stockpile,PFOS+PFHxS,380,62,19,uk_clea
PORT-06,Rail Corridor Ballast,PAHs,720,41,12,canada_ccme
PORT-07,Chemical Wharf Sump,PFAS Total,860,52,25,us_epa
PORT-08,Foundry Sand Mound,Cr(VI),490,33,11,japan_swca`;

interface BatchRowResult {
  code: string;
  name: string;
  analyte: string;
  volumeM3: number;
  jurisdictionCode: string;
  directCost: number;
  cvar95: number;
  savingsPct: number;
  evsiNetAud: number;
  avoidedCo2T: number;
  priorityScore: number;
}

function loadFirmTemplates(): FirmTemplate[] {
  if (typeof window === 'undefined') return DEFAULT_TEMPLATES;
  try {
    const raw = window.localStorage.getItem('telluris_firm_templates');
    if (!raw) return DEFAULT_TEMPLATES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_TEMPLATES;
  } catch {
    return DEFAULT_TEMPLATES;
  }
}

interface MultiJurisdictionBatchModalProps {
  open: boolean;
  onClose: () => void;
  site: BenchmarkSite;
  activeJurisdiction: RegulatoryRuleGraph;
  allJurisdictions: RegulatoryRuleGraph[];
  onSelectJurisdiction: (jId: JurisdictionId) => void;
  onApplyFirmTemplate: (tpl: FirmTemplate) => void;
}

type StudioTab = 'matrix' | 'batch' | 'templates';

export const MultiJurisdictionBatchModal: React.FC<MultiJurisdictionBatchModalProps> = ({
  open,
  onClose,
  site,
  activeJurisdiction,
  allJurisdictions,
  onSelectJurisdiction,
  onApplyFirmTemplate,
}) => {
  const [tab, setTab] = useState<StudioTab>('matrix');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [batchCsv, setBatchCsv] = useState(SAMPLE_BATCH_CSV);
  const [templates, setTemplates] = useState<FirmTemplate[]>(() => loadFirmTemplates());
  const [newTplName, setNewTplName] = useState('');
  const [newTplGamma, setNewTplGamma] = useState(0.8);
  const [newTplEps, setNewTplEps] = useState(0.08);
  const [newTplCarbon, setNewTplCarbon] = useState(90);
  const [newTplMult, setNewTplMult] = useState(1.0);
  const [newTplNotes, setNewTplNotes] = useState('');
  const [appliedTplId, setAppliedTplId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const matrixRows = useMemo(() => {
    if (!open || tab !== 'matrix') return [];
    return allJurisdictions.map((jur) => {
      const cvar = solveCvarReuse(site, jur, {
        volumeScale: 1.0,
        riskAversionGamma: 0.65,
        alpha: 0.95,
        lorMultiplier: 1.0,
        reuseBlendCap: 5.0,
        encapBlendCap: 15.0,
        allowL3Reuse: false,
        enforceBlendingCaps: true,
        wassersteinRadius: 0.06,
      });
      const twin = runDigitalTwin(site, jur, {
        rainfallDeltaPct: 0.2,
        pumpingRateM3Day: 80,
        remediationCutoffYr: 15,
        controlDecayHazard: 0.022,
      });
      const divertedPct =
        ((cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3) /
          Math.max(1, cvar.totalVolumeM3)) *
        100;
      const gwCriterion = site.baseGwCriterion * jur.gwThresholdMultiplier;
      const status: 'Clears' | 'Watch' | 'Strict' =
        divertedPct >= 55 && twin.probExceedWithin50Yr < 0.65
          ? 'Clears'
          : divertedPct >= 30
            ? 'Watch'
            : 'Strict';

      return {
        jur,
        gwCriterion,
        directCost: cvar.currentNode.directCostAud,
        cvar95: cvar.currentNode.cvarAud,
        savingsPct: cvar.savingsPct,
        divertedPct,
        medianArrivalYr: twin.medianArrivalYr,
        prob50Yr: twin.probExceedWithin50Yr,
        status,
      };
    });
  }, [open, tab, site, allJurisdictions]);

  const batchResults = useMemo<BatchRowResult[]>(() => {
    if (!open || tab !== 'batch') return [];
    const lines = batchCsv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) return [];

    const baseSite = Object.values(BENCHMARK_SITES)[0];
    const jurMap = new Map(allJurisdictions.map((j) => [j.id, j]));
    const rows: BatchRowResult[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      if (cols.length < 4) continue;
      const code = cols[0] || `SITE-${String(i).padStart(2, '0')}`;
      const name = cols[1] || `Portfolio Site ${i}`;
      const analyte = cols[2] || 'PFOS+PFHxS';
      const volumeM3 = Math.max(50, Number(cols[3]) || 300);
      const censoringPct = Math.min(85, Math.max(5, Number(cols[4]) || 40));
      const seepage = Math.max(2, Number(cols[5]) || 16);
      const jur = jurMap.get(cols[6] as JurisdictionId) ?? activeJurisdiction;

      const syntheticSite: BenchmarkSite = {
        ...baseSite,
        id: `batch_${i}` as BenchmarkSite['id'],
        code,
        name,
        analyte,
        groundTruth: {
          ...baseSite.groundTruth,
          seepageVelocityMYr: seepage,
          truePostSmnAtt: -0.45 * (1 - censoringPct / 220),
        },
      };

      const scale = volumeM3 / 300;
      const cvar = solveCvarReuse(syntheticSite, jur, {
        volumeScale: scale,
        riskAversionGamma: 0.7,
        alpha: 0.95,
        lorMultiplier: 0.8 + censoringPct / 100,
        reuseBlendCap: 5.0,
        encapBlendCap: 15.0,
        allowL3Reuse: false,
        enforceBlendingCaps: true,
        wassersteinRadius: 0.06,
      });
      const evsi = computeEvsiAnalysis(cvar, 0.7, 580);
      const divertedM3 = cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3;
      const avoidedCo2T = divertedM3 * 0.048;
      const savingsAud = Math.max(0, cvar.naiveLandfillCostAud - cvar.currentNode.directCostAud);
      const priorityScore =
        (savingsAud + Math.max(0, evsi.maxNetEvsiAud) + avoidedCo2T * 90) /
        Math.max(1000, cvar.currentNode.directCostAud);

      rows.push({
        code,
        name,
        analyte,
        volumeM3,
        jurisdictionCode: jur.frameworkCode,
        directCost: cvar.currentNode.directCostAud,
        cvar95: cvar.currentNode.cvarAud,
        savingsPct: cvar.savingsPct,
        evsiNetAud: evsi.maxNetEvsiAud,
        avoidedCo2T,
        priorityScore,
      });
    }

    return rows.sort((a, b) => b.priorityScore - a.priorityScore);
  }, [open, tab, batchCsv, allJurisdictions, activeJurisdiction]);

  if (!open) return null;

  const flashCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const downloadCsvFile = (filename: string, csvText: string) => {
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportMatrixCsv = () => {
    const header =
      'Jurisdiction,Framework,Currency,GW_Criterion,Direct_Cost,CVaR95,Savings_Pct,Diverted_Pct,Median_Arrival_Yr,Status';
    const body = matrixRows.map(
      (r) =>
        `"${r.jur.name}","${r.jur.frameworkCode}",${r.jur.currency},${r.gwCriterion.toFixed(4)},${Math.round(
          r.directCost
        )},${Math.round(r.cvar95)},${r.savingsPct.toFixed(1)},${r.divertedPct.toFixed(1)},${
          r.medianArrivalYr ?? '>50'
        },${r.status}`
    );
    downloadCsvFile(
      `telluris_jurisdiction_matrix_${site.code.toLowerCase()}.csv`,
      [header, ...body].join('\n')
    );
  };

  const handleCopyMatrixLatex = () => {
    const lines = [
      '\\begin{table}[htbp]',
      '\\centering',
      `\\caption{Multi-Jurisdiction Regulatory Matrix for ${site.code} (${site.name}).}`,
      '\\begin{tabular}{llrrrrr}',
      '\\toprule',
      'Framework & Currency & Direct Cost & $\\text{CVaR}_{0.95}$ & Diverted (\\%) & Arrival (yr) & Status \\\\',
      '\\midrule',
      ...matrixRows.map(
        (r) =>
          `${r.jur.frameworkCode} & ${r.jur.currency} & ${Math.round(
            r.directCost
          ).toLocaleString()} & ${Math.round(r.cvar95).toLocaleString()} & ${r.divertedPct.toFixed(
            1
          )} & ${r.medianArrivalYr ?? '$>50$'} & ${r.status} \\\\`
      ),
      '\\bottomrule',
      '\\end{tabular}',
      '\\end{table}',
    ];
    flashCopy('matrix_tex', lines.join('\n'));
  };

  const handleExportBatchCsv = () => {
    const header =
      'Rank,Code,Site,Analyte,Volume_m3,Framework,Direct_Cost,CVaR95,Savings_Pct,Net_EVSI,Avoided_CO2e_t,Priority_Index';
    const body = batchResults.map(
      (r, idx) =>
        `${idx + 1},${r.code},"${r.name}","${r.analyte}",${r.volumeM3},"${r.jurisdictionCode}",${Math.round(
          r.directCost
        )},${Math.round(r.cvar95)},${r.savingsPct.toFixed(1)},${Math.round(
          r.evsiNetAud
        )},${r.avoidedCo2T.toFixed(1)},${r.priorityScore.toFixed(2)}`
    );
    downloadCsvFile('telluris_batch_portfolio_ranking.csv', [header, ...body].join('\n'));
  };

  const handleSaveTemplate = () => {
    const cleanName = newTplName.trim();
    if (!cleanName) return;
    const next: FirmTemplate = {
      id: `tpl_${Date.now()}`,
      name: cleanName,
      jurisdictionId: activeJurisdiction.id,
      riskAversionGamma: newTplGamma,
      wassersteinRadius: newTplEps,
      carbonPricePerTonne: newTplCarbon,
      unitCostMultiplier: newTplMult,
      notes: newTplNotes.trim() || `Saved from ${activeJurisdiction.frameworkCode} active context.`,
    };
    const updated = [next, ...templates];
    setTemplates(updated);
    try {
      window.localStorage.setItem('telluris_firm_templates', JSON.stringify(updated));
    } catch {
      // Ignore storage errors
    }
    setNewTplName('');
    setNewTplNotes('');
  };

  const handleDeleteTemplate = (id: string) => {
    const updated = templates.filter((t) => t.id !== id);
    setTemplates(updated);
    try {
      window.localStorage.setItem('telluris_firm_templates', JSON.stringify(updated));
    } catch {
      // Ignore storage errors
    }
  };

  const handleUploadBatchFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setBatchCsv(String(reader.result ?? ''));
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Multi-Jurisdiction Matrix, Batch Portfolio Ranker and Firm Templates"
    >
      <div className="w-full max-w-6xl max-h-[92vh] flex flex-col bg-[#f4f1ea] dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#cfc8bc] dark:border-[#262626] bg-[#efebe3] dark:bg-[#121212] flex items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono text-[#9a7332] dark:text-[#d4a853]">
              Enterprise Productivity &amp; Cross-Jurisdiction Screening · {site.code} ({site.name})
            </div>
            <h2 className="font-editorial text-lg font-bold">
              Multi-Jurisdiction Matrix, Batch Portfolio Upload &amp; Firm Templates
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close studio"
            className="p-2 rounded text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc] dark:hover:bg-[#222222]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-6 py-2.5 border-b border-[#cfc8bc] dark:border-[#262626] flex flex-wrap items-center gap-2 bg-[#f8f5ef] dark:bg-[#161616]">
          {(
            [
              ['matrix', `Multi-Jurisdiction Matrix (${allJurisdictions.length})`, Globe2],
              ['batch', 'Batch Portfolio CSV Ranker', FileSpreadsheet],
              ['templates', `Firm Templates (${templates.length})`, BookmarkCheck],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded ${
                tab === id
                  ? 'bg-[#b91c1c] text-white'
                  : 'text-[#524d46] dark:text-[#a8a298] hover:bg-[#e8e3dc] dark:hover:bg-[#222222]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {tab === 'matrix' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#524d46] dark:text-[#a8a298]">
                  Simultaneous evaluation of <strong>{site.code}</strong> ({site.analyte}) across all{' '}
                  {allJurisdictions.length} regulatory rule graphs (γ = 0.65, ε = 0.06, 50-year stewardship twin).
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyMatrixLatex}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#333333] bg-[#f8f5ef] dark:bg-[#1b1b1b] hover:border-[#b91c1c]"
                  >
                    {copiedKey === 'matrix_tex' ? (
                      <Check className="w-3.5 h-3.5 text-[#0f766e]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === 'matrix_tex' ? 'LaTeX Copied' : 'Copy LaTeX Table'}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportMatrixCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded text-white bg-[#b91c1c] hover:bg-[#991b1b]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#171717]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#f4f1ea] dark:bg-[#1b1b1b] text-[#524d46] dark:text-[#a8a298] border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
                    <tr>
                      <th className="px-3.5 py-2.5">Jurisdiction</th>
                      <th className="px-3.5 py-2.5 text-right">GW Criterion</th>
                      <th className="px-3.5 py-2.5 text-right">Direct Cost</th>
                      <th className="px-3.5 py-2.5 text-right">Tail CVaR₉₅</th>
                      <th className="px-3.5 py-2.5 text-right">Diverted</th>
                      <th className="px-3.5 py-2.5 text-right">50-Yr Arrival</th>
                      <th className="px-3.5 py-2.5">Compliance</th>
                      <th className="px-3.5 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e6dfd3] dark:divide-[#262626]">
                    {matrixRows.map((row) => {
                      const isCurrent = row.jur.id === activeJurisdiction.id;
                      return (
                        <tr
                          key={row.jur.id}
                          className={
                            isCurrent
                              ? 'bg-[#b91c1c]/5 dark:bg-[#b91c1c]/10'
                              : 'hover:bg-[#f8f5ef] dark:hover:bg-[#1d1d1d]'
                          }
                        >
                          <td className="px-3.5 py-2.5">
                            <div className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                              {row.jur.name}
                              {isCurrent && (
                                <span className="ml-2 font-mono text-[10px] text-[#b91c1c] dark:text-[#f87171]">
                                  ACTIVE
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                              {row.jur.frameworkCode} · {row.jur.currency}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                            {row.gwCriterion.toFixed(3)} {site.gwUnit}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-medium">
                            {row.jur.currency} {Math.round(row.directCost).toLocaleString()}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#1d4e89] dark:text-[#60a5fa]">
                            {Math.round(row.cvar95).toLocaleString()}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#0f766e] dark:text-[#34d399]">
                            {row.divertedPct.toFixed(1)}%
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                            {row.medianArrivalYr !== null ? `Yr ${row.medianArrivalYr}` : '>50 yr'}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-[11px]">
                            <span
                              className={
                                row.status === 'Clears'
                                  ? 'text-[#0f766e] dark:text-[#34d399] font-semibold'
                                  : row.status === 'Watch'
                                    ? 'text-[#9a7332] dark:text-[#fbbf24] font-semibold'
                                    : 'text-[#b91c1c] dark:text-[#f87171] font-semibold'
                              }
                            >
                              {row.status === 'Clears'
                                ? '● Clears'
                                : row.status === 'Watch'
                                  ? '▲ Watch'
                                  : '✖ Strict'}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectJurisdiction(row.jur.id);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 text-[#b91c1c] dark:text-[#f87171] font-medium hover:underline"
                            >
                              Switch <ArrowRight className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'batch' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#524d46] dark:text-[#a8a298]">
                  Upload or paste a multi-site CSV to batch-solve DRO-CVaR savings, EVSI sampling value, and avoided CO₂e ranked by capital efficiency.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleUploadBatchFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#333333] bg-[#f8f5ef] dark:bg-[#1b1b1b] hover:border-[#b91c1c]"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload Portfolio CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleExportBatchCsv}
                    disabled={batchResults.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded text-white bg-[#b91c1c] hover:bg-[#991b1b] disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Ranked CSV
                  </button>
                </div>
              </div>

              <textarea
                rows={4}
                value={batchCsv}
                onChange={(e) => setBatchCsv(e.target.value)}
                className="w-full p-3 text-xs font-mono bg-white dark:bg-[#191919] border border-[#cfc8bc] dark:border-[#333333] rounded focus:outline-none focus:border-[#b91c1c]"
              />

              <div className="overflow-x-auto rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#171717]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#f4f1ea] dark:bg-[#1b1b1b] text-[#524d46] dark:text-[#a8a298] border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
                    <tr>
                      <th className="px-3 py-2">Rank</th>
                      <th className="px-3 py-2">Site</th>
                      <th className="px-3 py-2">Framework</th>
                      <th className="px-3 py-2 text-right">Volume</th>
                      <th className="px-3 py-2 text-right">Direct Cost</th>
                      <th className="px-3 py-2 text-right">Savings %</th>
                      <th className="px-3 py-2 text-right">Net EVSI</th>
                      <th className="px-3 py-2 text-right">Avoided CO₂e</th>
                      <th className="px-3 py-2 text-right">Priority</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e6dfd3] dark:divide-[#262626]">
                    {batchResults.map((row, idx) => (
                      <tr key={`${row.code}-${idx}`} className="hover:bg-[#f8f5ef] dark:hover:bg-[#1d1d1d]">
                        <td className="px-3 py-2 font-mono font-bold text-[#b91c1c] dark:text-[#f87171]">
                          #{idx + 1}
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-mono font-semibold mr-1.5">{row.code}</span>
                          {row.name}
                          <span className="ml-1.5 text-[11px] text-[#645f57] dark:text-[#9c968d]">
                            · {row.analyte}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px]">{row.jurisdictionCode}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {row.volumeM3.toLocaleString()} m³
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          ${Math.round(row.directCost).toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-[#0f766e] dark:text-[#34d399]">
                          {row.savingsPct.toFixed(1)}%
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          ${Math.round(row.evsiNetAud).toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {row.avoidedCo2T.toFixed(1)} t
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-[#1d4e89] dark:text-[#60a5fa]">
                          {row.priorityScore.toFixed(2)}×
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'templates' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 p-4 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#181818] space-y-3">
                <div className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  Create Reusable Firm Template ({activeJurisdiction.frameworkCode})
                </div>
                <div>
                  <label className="block text-[11px] text-[#645f57] dark:text-[#9c968d] mb-1">
                    Template Name
                  </label>
                  <input
                    type="text"
                    value={newTplName}
                    onChange={(e) => setNewTplName(e.target.value)}
                    placeholder="e.g., NSW Tier-1 Defence PFAS Standard"
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121212] border border-[#cfc8bc] dark:border-[#333333] rounded"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[#645f57] dark:text-[#9c968d] mb-1">
                      Risk Aversion γ
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={0.1}
                      max={3}
                      value={newTplGamma}
                      onChange={(e) => setNewTplGamma(Number(e.target.value) || 0.6)}
                      className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-[#121212] border border-[#cfc8bc] dark:border-[#333333] rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#645f57] dark:text-[#9c968d] mb-1">
                      Wasserstein ε
                    </label>
                    <input
                      type="number"
                      step={0.02}
                      min={0}
                      max={0.4}
                      value={newTplEps}
                      onChange={(e) => setNewTplEps(Number(e.target.value) || 0.05)}
                      className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-[#121212] border border-[#cfc8bc] dark:border-[#333333] rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#645f57] dark:text-[#9c968d] mb-1">
                      Carbon ($/tCO₂e)
                    </label>
                    <input
                      type="number"
                      step={5}
                      min={0}
                      max={300}
                      value={newTplCarbon}
                      onChange={(e) => setNewTplCarbon(Number(e.target.value) || 85)}
                      className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-[#121212] border border-[#cfc8bc] dark:border-[#333333] rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#645f57] dark:text-[#9c968d] mb-1">
                      Unit Cost Mult.
                    </label>
                    <input
                      type="number"
                      step={0.05}
                      min={0.5}
                      max={2.5}
                      value={newTplMult}
                      onChange={(e) => setNewTplMult(Number(e.target.value) || 1.0)}
                      className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-[#121212] border border-[#cfc8bc] dark:border-[#333333] rounded"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-[#645f57] dark:text-[#9c968d] mb-1">
                    Methodology Notes
                  </label>
                  <input
                    type="text"
                    value={newTplNotes}
                    onChange={(e) => setNewTplNotes(e.target.value)}
                    placeholder="Optional internal audit note..."
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121212] border border-[#cfc8bc] dark:border-[#333333] rounded"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSaveTemplate}
                  disabled={!newTplName.trim()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] rounded disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save Firm Template
                </button>
              </div>

              <div className="lg:col-span-7 space-y-3">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="p-4 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#171717] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                        {tpl.name}
                      </div>
                      <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d] mt-0.5">
                        {tpl.jurisdictionId} · γ={tpl.riskAversionGamma.toFixed(2)} · ε=
                        {tpl.wassersteinRadius.toFixed(2)} · ${tpl.carbonPricePerTonne}/tCO₂e ·{' '}
                        {tpl.unitCostMultiplier.toFixed(2)}× cost
                      </div>
                      <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-1">{tpl.notes}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onApplyFirmTemplate(tpl);
                          setAppliedTplId(tpl.id);
                          window.setTimeout(() => setAppliedTplId(null), 1500);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#18181b] dark:bg-[#f3f1ec] dark:text-[#0f0f0f] rounded hover:opacity-90"
                      >
                        {appliedTplId === tpl.id ? 'Applied!' : 'Apply'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(tpl.id)}
                        aria-label={`Delete ${tpl.name}`}
                        className="p-1.5 text-[#645f57] hover:text-[#b91c1c] rounded border border-transparent hover:border-[#cfc8bc] dark:hover:border-[#333333]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Upload,
  Layers,
  ShieldCheck,
  FileSpreadsheet,
  Download,
  Check,
  AlertTriangle,
  Plus,
  Trash2,
  ArrowRight,
  FileCheck2,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  computeBoqSummary,
  computeRegulatoryScreeningMatrix,
  getDefaultBoqItems,
  getDefaultLithologyTransect,
  parseUniversalEddCsv,
  SAMPLE_EDD_TEMPLATES,
  USCS_META,
  type BoqLineItem,
  type BoreholeLithologyProfile,
  type EddColumnMap,
  type UscsLithologyCode,
} from '../models/practitionerWorkflows';
import { appendFieldBoreLog } from '../utils/workspaceWorkflowStore';
import { EditorialFigure } from './EditorialFigure';
import { MathEquation } from './MathEquation';

import type { BoqPushPayload } from './SubsurfaceGeochemTabs';

export type PractitionerTab = 'edd' | 'lithology' | 'screening' | 'boq';

interface PractitionerWorkflowsModalProps {
  open: boolean;
  initialTab?: PractitionerTab;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  baseDirectCost: number;
  receipt: string;
  coupledProuclUcl?: { ucl95: number; method: string } | null;
  coupledBoqItems?: BoqPushPayload[];
  onPushedFieldLogs?: () => void;
}

export const PractitionerWorkflowsModal: React.FC<PractitionerWorkflowsModalProps> = ({
  open,
  initialTab = 'edd',
  onClose,
  site,
  jurisdiction,
  baseDirectCost,
  receipt,
  coupledProuclUcl = null,
  coupledBoqItems = [],
  onPushedFieldLogs,
}) => {
  const [tab, setTab] = useState<PractitionerTab>(initialTab);

  // Tab 1: Universal EDD Importer
  const [rawCsv, setRawCsv] = useState<string>(SAMPLE_EDD_TEMPLATES.esdat.csv);
  const [colOverride, setColOverride] = useState<Partial<EddColumnMap>>({});
  const [pushedCount, setPushedCount] = useState<number | null>(null);

  // Tab 2: Lithology & Fence Diagram
  const [transect, setTransect] = useState<BoreholeLithologyProfile[]>(() =>
    getDefaultLithologyTransect(site)
  );
  const [selectedBoreIdx, setSelectedBoreIdx] = useState(0);
  const [fenceHoverWell, setFenceHoverWell] = useState<string | null>(null);

  // Tab 4: BoQ Estimator
  const [boqItems, setBoqItems] = useState<BoqLineItem[]>(() =>
    getDefaultBoqItems(site, baseDirectCost)
  );
  const [contingencyPct, setContingencyPct] = useState<number>(15);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    setTransect(getDefaultLithologyTransect(site));
    setSelectedBoreIdx(0);
    const baseItems = getDefaultBoqItems(site, baseDirectCost);
    const mapCategory = (cat: BoqPushPayload['category']): BoqLineItem['category'] => {
      switch (cat) {
        case 'Drilling & Wells':
          return 'Drilling & Wells';
        case 'Laboratory & Sampling':
          return 'Laboratory & QA/QC';
        case 'Reporting & Audit':
          return 'Engineering & Audit';
        case 'Mobilization':
          return 'Earthworks & Disposal';
        case 'Remediation CapEx':
        default:
          return 'Treatment Plant';
      }
    };
    const extras: BoqLineItem[] = coupledBoqItems.map((it, idx) => ({
      id: `coupled-boq-${idx}`,
      category: mapCategory(it.category),
      item: `[Coupled] ${it.description}`,
      unit: it.unit,
      quantity: it.quantity,
      unitRate: it.unitRate,
    }));
    setBoqItems([...baseItems, ...extras]);
  }, [site, baseDirectCost, coupledBoqItems]);

  const parsedEdd = useMemo(
    () => parseUniversalEddCsv(rawCsv, colOverride),
    [rawCsv, colOverride]
  );

  const effectiveUclOverride =
    coupledProuclUcl?.ucl95 ?? (parsedEdd.overallUcl95UgL > 0 ? parsedEdd.overallUcl95UgL : null);

  const screeningRows = useMemo(
    () => computeRegulatoryScreeningMatrix(site, jurisdiction, effectiveUclOverride),
    [site, jurisdiction, effectiveUclOverride]
  );

  const boqSummary = useMemo(
    () => computeBoqSummary(boqItems, contingencyPct),
    [boqItems, contingencyPct]
  );

  if (!open) return null;

  const cur = jurisdiction.currency;

  const handleUploadEddFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      setColOverride({});
      setRawCsv(String(reader.result ?? ''));
    };
    reader.readAsText(f);
  };

  const handlePushEddToSiteWells = () => {
    let pushed = 0;
    parsedEdd.wellSummaries.forEach((ws) => {
      const matchedWell =
        site.wells.find((w) => w.id.toLowerCase() === ws.wellId.toLowerCase()) ??
        site.wells[pushed % Math.max(1, site.wells.length)];
      if (!matchedWell) return;
      appendFieldBoreLog({
        siteId: site.id,
        wellId: matchedWell.id,
        wellLabel: `${matchedWell.label} (EDD ${ws.wellId})`,
        sampledAtIso: new Date().toISOString(),
        samplerInitials: 'EDD',
        depthToWaterM: Number((matchedWell.depthM * 0.35).toFixed(2)),
        ph: 7.0,
        ecUsCm: 780,
        doMgL: 2.1,
        orpMv: 45,
        concentration: ws.latestConcUgL,
        unit: site.gwUnit,
        notes: `Imported from ${parsedEdd.formatDetected} EDD (${ws.nTotal} samples, ${ws.censoringPct}% <LOR, 95% UCL ${ws.ucl95UgL} ug/L)`,
      });
      pushed++;
    });
    setPushedCount(pushed);
    onPushedFieldLogs?.();
    window.setTimeout(() => setPushedCount(null), 3200);
  };

  const handleExportScreeningCsv = () => {
    const header = 'Pathway,Medium,Standard,Unit,Mean,UCL95,Max,Limit,UCL_Ratio,Max_Ratio,Status';
    const lines = screeningRows.map((r) =>
      [
        `"${r.pathway}"`,
        r.medium,
        `"${r.standardRef}"`,
        r.unit,
        r.siteMean,
        r.siteUcl95,
        r.siteMax,
        r.limitValue,
        r.exceedanceRatioUcl,
        r.exceedanceRatioMax,
        r.status,
      ].join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${site.code}_Regulatory_Screening_Matrix.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportBoqCsv = () => {
    const header = `Category,Line Item,Unit,Quantity,Unit Rate (${cur}),Subtotal (${cur})`;
    const lines = boqSummary.items.map((it) =>
      [`"${it.category}"`, `"${it.item}"`, it.unit, it.quantity, it.unitRate, it.subtotal].join(',')
    );
    lines.push(`"SUMMARY","Direct Subtotal","","","",${boqSummary.directSubtotal}`);
    lines.push(`"SUMMARY","Contingency (${contingencyPct}%)","","","",${boqSummary.contingencyAmt}`);
    lines.push(`"SUMMARY","Grand Total (${cur})","","","",${boqSummary.grandTotal}`);
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${site.code}_Remediation_BoQ.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBoqPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFillColor(24, 24, 27);
    doc.rect(0, 0, 210, 24, 'F');
    doc.setTextColor(248, 250, 252);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(`Remediation Bill of Quantities (BoQ) — ${site.code}`, 14, 11);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.text(`${site.name} | ${jurisdiction.frameworkCode} | Currency: ${cur} | ${receipt}`, 14, 18);

    let y = 32;
    doc.setTextColor(24, 24, 27);
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setFillColor(241, 245, 249);
    doc.rect(14, y, 182, 6, 'F');
    doc.text('CATEGORY', 16, y + 4);
    doc.text('ITEM', 52, y + 4);
    doc.text('QTY', 132, y + 4, { align: 'right' });
    doc.text('RATE', 160, y + 4, { align: 'right' });
    doc.text(`SUBTOTAL (${cur})`, 194, y + 4, { align: 'right' });
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    boqSummary.items.forEach((it) => {
      if (y > 268) {
        doc.addPage();
        y = 18;
      }
      doc.text(it.category.slice(0, 18), 16, y + 3.5);
      doc.text(it.item.slice(0, 44), 52, y + 3.5);
      doc.setFont('courier', 'normal');
      doc.text(`${it.quantity} ${it.unit}`, 132, y + 3.5, { align: 'right' });
      doc.text(it.unitRate.toLocaleString(), 160, y + 3.5, { align: 'right' });
      doc.setFont('courier', 'bold');
      doc.text(it.subtotal.toLocaleString(), 194, y + 3.5, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setDrawColor(226, 232, 240);
      doc.line(14, y + 5.5, 196, y + 5.5);
      y += 6.2;
    });

    y += 4;
    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    doc.text(`Direct Subtotal: ${cur} ${boqSummary.directSubtotal.toLocaleString()}`, 194, y, { align: 'right' });
    y += 5.5;
    doc.text(`Contingency (${contingencyPct}%): ${cur} ${boqSummary.contingencyAmt.toLocaleString()}`, 194, y, { align: 'right' });
    y += 6.5;
    doc.setTextColor(185, 28, 28);
    doc.setFontSize(11);
    doc.text(`TOTAL ESTIMATE: ${cur} ${boqSummary.grandTotal.toLocaleString()}`, 194, y, { align: 'right' });
    doc.save(`${site.code}_Remediation_BoQ.pdf`);
  };

  const activeBore = transect[selectedBoreIdx] ?? transect[0];

  const updateLayerField = (
    layerId: string,
    field: 'uscs' | 'toM' | 'kMDay' | 'pidPpm',
    value: string | number
  ) => {
    setTransect((prev) =>
      prev.map((b, idx) => {
        if (idx !== selectedBoreIdx) return b;
        const nextLayers = b.layers.map((l) =>
          l.id === layerId ? { ...l, [field]: value } : l
        );
        // Re-chain fromM seamlessly
        for (let i = 1; i < nextLayers.length; i++) {
          nextLayers[i] = {
            ...nextLayers[i],
            fromM: nextLayers[i - 1].toM,
            toM: Math.max(nextLayers[i - 1].toM + 0.5, nextLayers[i].toM),
          };
        }
        return { ...b, layers: nextLayers };
      })
    );
  };

  const tabs: { id: PractitionerTab; label: string; icon: React.ReactNode }[] = [
    { id: 'edd', label: 'Universal EDD Importer', icon: <Upload className="w-3.5 h-3.5" /> },
    { id: 'lithology', label: 'Lithology & Fence Diagram', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'screening', label: 'Regulatory Screening Matrix', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: 'boq', label: 'Bill of Quantities (BoQ)', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Practitioner Data & Engineering Deliverable Studio"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-md border border-[#cfc8bc] dark:border-[#2d2d2d] bg-[#faf8f4] dark:bg-[#141414] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#d6d0c4] dark:border-[#282828] bg-[#f4f1ea] dark:bg-[#181818]">
          <div className="min-w-0">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#9a7332]">
              Practitioner Field-to-Deliverable Suite · {site.code} · {jurisdiction.frameworkCode}
            </div>
            <h2 className="font-editorial text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] truncate">
              Universal EDD, Stratigraphic Fence, Screening Comparator &amp; BoQ Studio
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded border border-[#cfc8bc] dark:border-[#333] text-[#645f57] hover:text-[#18181b] dark:hover:text-white shrink-0"
            aria-label="Close Practitioner Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="flex flex-wrap items-center gap-1.5 px-5 py-2.5 border-b border-[#d6d0c4] dark:border-[#282828] bg-white dark:bg-[#161616]">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
                tab === t.id
                  ? 'bg-[#b91c1c] text-white border-[#b91c1c]'
                  : 'bg-[#faf8f4] dark:bg-[#1d1d1d] text-[#524d46] dark:text-[#b5b0a6] border-[#d6d0c4] dark:border-[#2e2e2e] hover:border-[#b91c1c]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* =============================================================== */}
          {/* TAB 1: UNIVERSAL LAB EDD IMPORTER                               */}
          {/* =============================================================== */}
          {tab === 'edd' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    Load Sample Format:
                  </span>
                  {(Object.keys(SAMPLE_EDD_TEMPLATES) as ('esdat' | 'equis' | 'ags4')[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setColOverride({});
                        setRawCsv(SAMPLE_EDD_TEMPLATES[k].csv);
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium rounded border border-[#cfc8bc] dark:border-[#333] bg-[#f4f1ea] dark:bg-[#1d1d1d] hover:border-[#1d4e89] text-[#18181b] dark:text-[#f3f1ec] whitespace-nowrap"
                    >
                      {k.toUpperCase()}
                    </button>
                  ))}
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded border border-[#1d4e89] text-[#1d4e89] dark:text-[#93c5fd] cursor-pointer whitespace-nowrap">
                    <Upload className="w-3 h-3" />
                    Upload CSV
                    <input type="file" accept=".csv,.txt" className="hidden" onChange={handleUploadEddFile} />
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#f4f1ea] dark:bg-[#1e1e1e] text-[#0f766e] dark:text-[#34d399]">
                    Detected: {parsedEdd.formatDetected}
                  </span>
                  <button
                    type="button"
                    onClick={handlePushEddToSiteWells}
                    disabled={parsedEdd.wellSummaries.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-[#0f766e] hover:bg-[#0d5f59] text-white disabled:opacity-50 whitespace-nowrap"
                  >
                    {pushedCount !== null ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Pushed {pushedCount} Wells to MNA/Field Logs
                      </>
                    ) : (
                      <>
                        Push Normalized Wells to Active Site
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 space-y-2.5">
                  <label className="block text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    Raw Lab EDD CSV (AGS 4.0 / ESdat / EQuIS)
                  </label>
                  <textarea
                    value={rawCsv}
                    onChange={(e) => setRawCsv(e.target.value)}
                    rows={9}
                    className="w-full rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#111] p-2.5 font-mono text-[11px] text-[#18181b] dark:text-[#f3f1ec] focus:outline-none focus:border-[#b91c1c]"
                  />

                  {parsedEdd.headers.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#181818]">
                      {(
                        [
                          ['wellCol', 'Well ID'],
                          ['dateCol', 'Date'],
                          ['analyteCol', 'Analyte'],
                          ['valueCol', 'Result'],
                          ['unitCol', 'Unit'],
                          ['qualifierCol', 'Qualifier'],
                        ] as [keyof EddColumnMap, string][]
                      ).map(([field, lbl]) => (
                        <div key={field} className="space-y-0.5">
                          <label className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                            {lbl}
                          </label>
                          <select
                            value={parsedEdd.columnMap[field]}
                            onChange={(e) =>
                              setColOverride((prev) => ({ ...prev, [field]: e.target.value }))
                            }
                            className="w-full rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] px-1.5 py-1 text-[11px] text-[#18181b] dark:text-[#f3f1ec]"
                          >
                            {parsedEdd.headers.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}

                  {parsedEdd.warnings.length > 0 && (
                    <div className="space-y-1">
                      {parsedEdd.warnings.map((w, i) => (
                        <div
                          key={i}
                          className="flex items-start gap-2 text-[11px] px-2.5 py-1.5 rounded border border-amber-600/35 bg-amber-500/10 text-[#18181b] dark:text-[#f3f1ec]"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 space-y-3">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#181818]">
                      <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                        Parsed Records
                      </div>
                      <div className="font-mono tabular-nums text-lg font-bold text-[#18181b] dark:text-[#f3f1ec]">
                        {parsedEdd.rows.length} ({parsedEdd.wellSummaries.length} wells)
                      </div>
                    </div>
                    <div className="p-3 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#181818]">
                      <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                        Left-Censored (&lt;/U/UJ)
                      </div>
                      <div className="font-mono tabular-nums text-lg font-bold text-[#b91c1c] dark:text-[#f87171]">
                        {parsedEdd.overallCensoringPct}%
                      </div>
                    </div>
                    <div className="p-3 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#181818]">
                      <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                        Normalized 95% UCL
                      </div>
                      <div className="font-mono tabular-nums text-lg font-bold text-[#0f766e] dark:text-[#34d399]">
                        {parsedEdd.overallUcl95UgL} µg/L
                      </div>
                    </div>
                  </div>

                  <div className="rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#171717] overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-[#d6d0c4] dark:border-[#2a2a2a] text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                          <th className="px-3 py-2">Well</th>
                          <th className="px-2.5 py-2 text-right">n</th>
                          <th className="px-2.5 py-2 text-right">&lt;LOR %</th>
                          <th className="px-2.5 py-2 text-right">Mean (µg/L)</th>
                          <th className="px-2.5 py-2 text-right">95% UCL</th>
                          <th className="px-2.5 py-2 text-right">Latest</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ece6dc] dark:divide-[#242424] font-mono tabular-nums">
                        {parsedEdd.wellSummaries.map((ws) => (
                          <tr key={ws.wellId}>
                            <td className="px-3 py-2 font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                              {ws.wellId}
                            </td>
                            <td className="px-2.5 py-2 text-right">{ws.nTotal}</td>
                            <td className="px-2.5 py-2 text-right">{ws.censoringPct}%</td>
                            <td className="px-2.5 py-2 text-right">{ws.meanUgL}</td>
                            <td className="px-2.5 py-2 text-right font-semibold text-[#0f766e] dark:text-[#34d399]">
                              {ws.ucl95UgL}
                            </td>
                            <td className="px-2.5 py-2 text-right">{ws.latestConcUgL.toFixed(3)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: MULTI-WELL LITHOLOGY & STRATIGRAPHIC FENCE DIAGRAM       */}
          {/* =============================================================== */}
          {tab === 'lithology' && activeBore && (
            <div className="space-y-4">
              <EditorialFigure
                kicker="Hydrogeological Cross-Section"
                title={`Stratigraphic Fence Diagram & Well Screen Correlation (${site.code})`}
                subtitle="Correlates USCS soil/rock strata, potentiometric water table (blue dashed), well screens (hatched casing), and headspace PID vapor readings. Export as vector SVG or 300 DPI PNG."
                sourceNote={`USCS Lithology Transect · ${transect.length} calibrated monitoring bores`}
                methodNote="Depth (m bgl) · Editable Horizon Contacts"
                exportFilename={`${site.code}_stratigraphic_fence`}
                receipt={receipt}
              >
                {(() => {
                  const W = 760;
                  const H = 300;
                  const padL = 52;
                  const padR = 36;
                  const padT = 36;
                  const padB = 34;
                  const plotW = W - padL - padR;
                  const plotH = H - padT - padB;
                  const maxDepth = Math.max(
                    12,
                    ...transect.flatMap((b) => b.layers.map((l) => l.toM))
                  );
                  const maxDist = Math.max(60, transect[transect.length - 1]?.distanceAlongTransectM ?? 200);
                  const toX = (dist: number) => padL + (dist / maxDist) * plotW;
                  const toY = (depth: number) => padT + (depth / maxDepth) * plotH;

                  // Correlate layer i across adjacent bores
                  const nLayers = transect[0]?.layers.length ?? 0;
                  const wtPoints = transect
                    .map((b) => `${toX(b.distanceAlongTransectM).toFixed(1)},${toY(b.waterTableDepthM).toFixed(1)}`)
                    .join(' ');

                  return (
                    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                      {/* Correlated strata polygons between adjacent wells */}
                      {Array.from({ length: nLayers }).map((_, lIdx) =>
                        transect.slice(0, -1).map((b1, bIdx) => {
                          const b2 = transect[bIdx + 1];
                          const l1 = b1.layers[lIdx];
                          const l2 = b2.layers[lIdx];
                          if (!l1 || !l2) return null;
                          const meta = USCS_META[l1.uscs];
                          const pts = [
                            `${toX(b1.distanceAlongTransectM)},${toY(l1.fromM)}`,
                            `${toX(b2.distanceAlongTransectM)},${toY(l2.fromM)}`,
                            `${toX(b2.distanceAlongTransectM)},${toY(l2.toM)}`,
                            `${toX(b1.distanceAlongTransectM)},${toY(l1.toM)}`,
                          ].join(' ');
                          return (
                            <polygon
                              key={`${bIdx}-${lIdx}`}
                              points={pts}
                              fill={meta.fill}
                              fillOpacity={0.78}
                              stroke={meta.stroke}
                              strokeWidth="0.8"
                            />
                          );
                        })
                      )}

                      {/* Water Table Line */}
                      <polyline
                        points={wtPoints}
                        fill="none"
                        stroke="#1d4e89"
                        strokeWidth="2.2"
                        strokeDasharray="6 3"
                      />

                      {/* Borehole Columns & Screens */}
                      {transect.map((b, idx) => {
                        const cx = toX(b.distanceAlongTransectM);
                        const colW = 14;
                        const isSel = idx === selectedBoreIdx || fenceHoverWell === b.wellId;
                        return (
                          <g
                            key={b.wellId}
                            className="cursor-pointer"
                            onClick={() => setSelectedBoreIdx(idx)}
                            onMouseEnter={() => setFenceHoverWell(b.wellId)}
                            onMouseLeave={() => setFenceHoverWell(null)}
                          >
                            {b.layers.map((l) => (
                              <rect
                                key={l.id}
                                x={cx - colW / 2}
                                y={toY(l.fromM)}
                                width={colW}
                                height={Math.max(2, toY(l.toM) - toY(l.fromM))}
                                fill={USCS_META[l.uscs].fill}
                                stroke={isSel ? '#b91c1c' : '#334155'}
                                strokeWidth={isSel ? '1.6' : '0.9'}
                              />
                            ))}
                            {/* Well Screen Bar */}
                            <rect
                              x={cx - 3}
                              y={toY(b.screenTopM)}
                              width={6}
                              height={Math.max(6, toY(b.screenBottomM) - toY(b.screenTopM))}
                              fill="#0f172a"
                              fillOpacity={0.85}
                            />
                            {/* Water table triangle */}
                            <polygon
                              points={`${cx - 5},${toY(b.waterTableDepthM) - 5} ${cx + 5},${toY(b.waterTableDepthM) - 5} ${cx},${toY(b.waterTableDepthM)}`}
                              fill="#1d4e89"
                            />
                            <text
                              x={cx}
                              y={padT - 14}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="700"
                              fill={isSel ? '#b91c1c' : '#0f172a'}
                              fontFamily="IBM Plex Mono, monospace"
                            >
                              {b.wellId}
                            </text>
                            <text
                              x={cx}
                              y={padT - 4}
                              textAnchor="middle"
                              fontSize="8.5"
                              fill="#64748b"
                              fontFamily="IBM Plex Mono, monospace"
                            >
                              WT {b.waterTableDepthM}m
                            </text>
                          </g>
                        );
                      })}

                      {/* Depth Axis */}
                      {[0, 3, 6, 9, 12, Math.round(maxDepth)].map((d) => {
                        if (d > maxDepth) return null;
                        return (
                          <text key={d} x={padL - 8} y={toY(d) + 3} textAnchor="end" fontSize="9" fill="#64748b" fontFamily="IBM Plex Mono, monospace">
                            {d} m
                          </text>
                        );
                      })}
                      <text x={15} y={padT + plotH / 2} textAnchor="middle" fontSize="9.5" fill="#475569" transform={`rotate(-90 15 ${padT + plotH / 2})`}>
                        Depth (m bgl)
                      </text>
                    </svg>
                  );
                })()}
              </EditorialFigure>

              {/* Editable Boring Log Panel */}
              <div className="rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#181818] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec] mr-1">
                      Edit Borehole Log:
                    </span>
                    {transect.map((b, idx) => (
                      <button
                        key={b.wellId}
                        type="button"
                        onClick={() => setSelectedBoreIdx(idx)}
                        className={`px-2.5 py-1 rounded text-xs font-mono border ${
                          idx === selectedBoreIdx
                            ? 'bg-[#b91c1c] text-white border-[#b91c1c]'
                            : 'bg-white dark:bg-[#141414] text-[#524d46] dark:text-[#a8a298] border-[#cfc8bc] dark:border-[#333]'
                        }`}
                      >
                        {b.wellId}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <label className="flex items-center gap-1.5">
                      <span className="text-[#645f57] dark:text-[#9c968d]">WT Depth (m):</span>
                      <input
                        type="number"
                        step="0.1"
                        min="0.5"
                        max="15"
                        value={activeBore.waterTableDepthM}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setTransect((prev) =>
                            prev.map((b, i) =>
                              i === selectedBoreIdx ? { ...b, waterTableDepthM: v } : b
                            )
                          );
                        }}
                        className="w-16 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] px-1.5 py-0.5 font-mono text-xs"
                      />
                    </label>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[#d6d0c4] dark:border-[#2c2c2c] text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                        <th className="py-1.5 pr-3">From (m)</th>
                        <th className="py-1.5 pr-3">To (m)</th>
                        <th className="py-1.5 pr-3">USCS Class</th>
                        <th className="py-1.5 pr-3">K (m/d)</th>
                        <th className="py-1.5">PID (ppm)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e2dcd2] dark:divide-[#252525] font-mono">
                      {activeBore.layers.map((l) => (
                        <tr key={l.id}>
                          <td className="py-1.5 pr-3">{l.fromM.toFixed(1)}</td>
                          <td className="py-1.5 pr-3">
                            <input
                              type="number"
                              step="0.2"
                              value={l.toM}
                              onChange={(e) => updateLayerField(l.id, 'toM', Number(e.target.value))}
                              className="w-16 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] px-1.5 py-0.5 text-xs"
                            />
                          </td>
                          <td className="py-1.5 pr-3">
                            <select
                              value={l.uscs}
                              onChange={(e) =>
                                updateLayerField(l.id, 'uscs', e.target.value as UscsLithologyCode)
                              }
                              className="rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] px-2 py-0.5 font-sans text-xs"
                            >
                              {(Object.keys(USCS_META) as UscsLithologyCode[]).map((code) => (
                                <option key={code} value={code}>
                                  {code} — {USCS_META[code].name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-1.5 pr-3">
                            <input
                              type="number"
                              step="0.1"
                              value={l.kMDay}
                              onChange={(e) => updateLayerField(l.id, 'kMDay', Number(e.target.value))}
                              className="w-20 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] px-1.5 py-0.5 text-xs"
                            />
                          </td>
                          <td className="py-1.5">
                            <input
                              type="number"
                              step="1"
                              value={l.pidPpm}
                              onChange={(e) => updateLayerField(l.id, 'pidPpm', Number(e.target.value))}
                              className="w-20 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#121212] px-1.5 py-0.5 text-xs"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: MULTI-PATHWAY REGULATORY SCREENING COMPARATOR MATRIX     */}
          {/* =============================================================== */}
          {tab === 'screening' && (
            <div className="space-y-4">
              <MathEquation
                displayMode
                equationNumber="(Eq. P.1)"
                label="95% Upper Confidence Limit (UCL) Compliance Screening Ratio"
                latex={
                  '\\mathrm{UCL}_{0.95} = \\bar{C}_{\\mathrm{ROS}} + t_{0.95,\\,n-1}\\frac{s_C}{\\sqrt{n}}, \\qquad \\mathrm{ER}_{p} = \\frac{\\mathrm{UCL}_{0.95}}{C_{\\mathrm{limit},\\,p}(\\Phi_j)}'
                }
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#524d46] dark:text-[#a8a298]">
                  Screens site mean, 95% UCL, and maximum concentrations across 6 exposure pathways scaled to{' '}
                  <strong className="text-[#18181b] dark:text-[#f3f1ec]">{jurisdiction.name}</strong>.
                </p>
                <button
                  type="button"
                  onClick={handleExportScreeningCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border border-[#cfc8bc] dark:border-[#333] bg-[#f4f1ea] dark:bg-[#1e1e1e] hover:border-[#0f766e] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#0f766e]" />
                  Export Screening CSV
                </button>
              </div>

              <div className="rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#171717] overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[#d6d0c4] dark:border-[#2a2a2a] text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                      <th className="px-3.5 py-2.5">Exposure Pathway</th>
                      <th className="px-3 py-2.5">Medium</th>
                      <th className="px-3 py-2.5 text-right">Mean</th>
                      <th className="px-3 py-2.5 text-right">95% UCL</th>
                      <th className="px-3 py-2.5 text-right">Max</th>
                      <th className="px-3 py-2.5 text-right">Limit</th>
                      <th className="px-3 py-2.5 text-right">UCL / Limit</th>
                      <th className="px-3 py-2.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ece6dc] dark:divide-[#242424]">
                    {screeningRows.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                            {row.pathway}
                          </div>
                          <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">
                            {row.standardRef} ({row.unit})
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] font-mono">{row.medium}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.siteMean}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold">
                          {row.siteUcl95}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.siteMax}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.limitValue}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums font-bold">
                          {row.exceedanceRatioUcl.toFixed(2)}×
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${
                              row.status === 'EXCEED'
                                ? 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-600/35'
                                : row.status === 'MARGINAL'
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-600/35'
                                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-600/35'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 4: REMEDIATION BILL OF QUANTITIES (BoQ) COST ESTIMATOR      */}
          {/* =============================================================== */}
          {tab === 'boq' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#181818]">
                  <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                    Direct Works Subtotal
                  </div>
                  <div className="font-mono tabular-nums text-xl font-bold text-[#18181b] dark:text-[#f3f1ec]">
                    {cur} {boqSummary.directSubtotal.toLocaleString()}
                  </div>
                </div>
                <div className="p-3.5 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#181818]">
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                    <span>Contingency Reserve</span>
                    <span>{contingencyPct}%</span>
                  </div>
                  <div className="font-mono tabular-nums text-xl font-bold text-[#1d4e89] dark:text-[#60a5fa]">
                    {cur} {boqSummary.contingencyAmt.toLocaleString()}
                  </div>
                  <input
                    type="range"
                    className="sci-slider mt-1"
                    min={5}
                    max={35}
                    step={1}
                    value={contingencyPct}
                    onChange={(e) => setContingencyPct(Number(e.target.value))}
                  />
                </div>
                <div className="p-3.5 rounded border border-[#b91c1c]/40 bg-[#b91c1c]/5">
                  <div className="text-[10px] font-mono uppercase text-[#b91c1c] dark:text-[#f87171]">
                    Total Engineer&apos;s Estimate
                  </div>
                  <div className="font-mono tabular-nums text-xl font-bold text-[#b91c1c] dark:text-[#f87171]">
                    {cur} {boqSummary.grandTotal.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setBoqItems((prev) => [
                      ...prev,
                      {
                        id: `custom-${Date.now()}`,
                        category: 'Engineering & Audit',
                        item: 'Additional Field Verification & Reporting Allowance',
                        unit: 'LS',
                        quantity: 1,
                        unitRate: 12000,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#333] bg-[#f4f1ea] dark:bg-[#1d1d1d] hover:border-[#1d4e89] whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Line Item
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportBoqCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#333] bg-[#f4f1ea] dark:bg-[#1d1d1d] hover:border-[#0f766e] whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#0f766e]" />
                    Export BoQ CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadBoqPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-[#b91c1c] hover:bg-[#991b1b] text-white whitespace-nowrap"
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    Download BoQ PDF
                  </button>
                </div>
              </div>

              <div className="rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#171717] overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[#d6d0c4] dark:border-[#2a2a2a] text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Description</th>
                      <th className="px-2 py-2 text-right">Qty</th>
                      <th className="px-2 py-2">Unit</th>
                      <th className="px-2 py-2 text-right">Rate ({cur})</th>
                      <th className="px-3 py-2 text-right">Subtotal</th>
                      <th className="px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ece6dc] dark:divide-[#242424]">
                    {boqSummary.items.map((it) => (
                      <tr key={it.id}>
                        <td className="px-3 py-1.5 text-[11px] font-mono text-[#645f57] dark:text-[#9c968d] whitespace-nowrap">
                          {it.category}
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            type="text"
                            value={it.item}
                            onChange={(e) =>
                              setBoqItems((prev) =>
                                prev.map((r) => (r.id === it.id ? { ...r, item: e.target.value } : r))
                              )
                            }
                            className="w-full min-w-[200px] bg-transparent border-b border-transparent focus:border-[#b91c1c] focus:outline-none text-[#18181b] dark:text-[#f3f1ec]"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            value={it.quantity}
                            onChange={(e) =>
                              setBoqItems((prev) =>
                                prev.map((r) =>
                                  r.id === it.id ? { ...r, quantity: Number(e.target.value) } : r
                                )
                              )
                            }
                            className="w-16 text-right font-mono rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] px-1.5 py-0.5"
                          />
                        </td>
                        <td className="px-2 py-1.5 font-mono text-[11px]">{it.unit}</td>
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            value={it.unitRate}
                            onChange={(e) =>
                              setBoqItems((prev) =>
                                prev.map((r) =>
                                  r.id === it.id ? { ...r, unitRate: Number(e.target.value) } : r
                                )
                              )
                            }
                            className="w-24 text-right font-mono rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] px-1.5 py-0.5"
                          />
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums font-semibold">
                          {it.subtotal.toLocaleString()}
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => setBoqItems((prev) => prev.filter((r) => r.id !== it.id))}
                            className="p-1 text-[#716b63] hover:text-[#b91c1c]"
                            aria-label="Remove BoQ row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

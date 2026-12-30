import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  downloadBoreholeLogPdf,
  downloadEngineeringCalcPackagePdf,
  getDefaultHydrographDataset,
  getDefaultWellCompletion,
  getSampleBatchCsvFiles,
  routeCsvFileContent,
  USCS_META,
  type BatchRoutedFile,
  type CalcBriefCoupledMetrics,
  type CalcBriefMetadata,
  type CalcBriefSectionSelection,
  type HydrographDataset,
  type UscsCode,
  type WellCompletionSpec,
} from '../models/deliverablesBoreholeHydrograph';
import type { WaterSampleIons } from '../models/geochemFateAndThermal';
import type { WellHeadObservation } from '../models/sustainabilityEcoLtmoGradient';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';

export type FieldDeliverablesTab = 'borehole_log' | 'hydrograph' | 'calc_brief' | 'batch_drop';

interface FieldDeliverablesStudioModalProps {
  open: boolean;
  initialTab?: FieldDeliverablesTab;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  coupledMetrics: CalcBriefCoupledMetrics;
  onApplyRoutedWellHeads?: (heads: WellHeadObservation[]) => void;
  onApplyRoutedIonSamples?: (samples: WaterSampleIons[]) => void;
  onOpenGeochemTab?: (tab: 'gradient' | 'piper') => void;
}

const WELL_COLORS = [
  PUB_COLORS.prussian,
  PUB_COLORS.claret,
  PUB_COLORS.teal,
  PUB_COLORS.gold,
  PUB_COLORS.plum,
  PUB_COLORS.terracotta,
];

export const FieldDeliverablesStudioModal: React.FC<FieldDeliverablesStudioModalProps> = ({
  open,
  initialTab = 'borehole_log',
  onClose,
  site,
  jurisdiction,
  receipt,
  coupledMetrics,
  onApplyRoutedWellHeads,
  onApplyRoutedIonSamples,
  onOpenGeochemTab,
}) => {
  const [tab, setTab] = useState<FieldDeliverablesTab>(initialTab);
  const [notice, setNotice] = useState<string | null>(null);

  // Tab 1: USCS Borehole & Well Construction Log
  const [wellSpec, setWellSpec] = useState<WellCompletionSpec>(() => getDefaultWellCompletion(site));

  // Tab 2: Multi-Well Hydrograph Overlay
  const [hydroData, setHydroData] = useState<HydrographDataset>(() => getDefaultHydrographDataset(site));
  const [enabledWells, setEnabledWells] = useState<Record<string, boolean>>({});
  const [showElevation, setShowElevation] = useState<boolean>(true);
  const [showRainfall, setShowRainfall] = useState<boolean>(true);

  // Tab 3: PE/CPSS Calculation Brief PDF Builder
  const [calcMeta, setCalcMeta] = useState<CalcBriefMetadata>(() => ({
    documentNumber: `CALC-${site.code}-001`,
    revision: 'Rev-A',
    preparedBy: 'Lead Hydrogeologist, CEnvP / PE',
    checkedBy: 'Senior Technical Reviewer, CPEng',
    approvedBy: 'Principal Contaminated Land Auditor',
    clientOrg: 'Environmental Remediation Directorate',
    purpose: `Deterministic engineering calculations supporting remedial design, plume delineation, carbon footprinting, and long-term monitoring optimization at ${site.name} (${site.code}) under ${jurisdiction.frameworkCode}.`,
    assumptions:
      'Homogeneous isotropic equivalent porous medium at local scale; equilibrium linear partitioning where f_oc > 0.0005; first-order sequential chlorinated dechlorination kinetics; ASTM E2893 Scope 1–3 emission factors.',
  }));
  const [calcSections, setCalcSections] = useState<CalcBriefSectionSelection>({
    domenico: true,
    hydrochem: true,
    sslDaf: true,
    thermalAs: true,
    gsr: true,
    ltmo: true,
    gradient: true,
    era: true,
  });

  // Tab 4: Batch Multi-File CSV Auto-Router
  const [routedFiles, setRoutedFiles] = useState<BatchRoutedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    setWellSpec(getDefaultWellCompletion(site));
    const hd = getDefaultHydrographDataset(site);
    setHydroData(hd);
    const map: Record<string, boolean> = {};
    hd.wellIds.forEach((w, idx) => {
      map[w] = idx < 4;
    });
    setEnabledWells(map);
    setCalcMeta((prev) => ({
      ...prev,
      documentNumber: `CALC-${site.code}-001`,
      purpose: `Deterministic engineering calculations supporting remedial design, plume delineation, carbon footprinting, and long-term monitoring optimization at ${site.name} (${site.code}) under ${jurisdiction.frameworkCode}.`,
    }));
  }, [site, jurisdiction]);

  const activeHydroWells = useMemo(
    () => hydroData.wellIds.filter((w) => enabledWells[w] !== false),
    [hydroData.wellIds, enabledWells]
  );

  if (!open) return null;

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((c) => (c === msg ? null : c)), 4000);
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const results: BatchRoutedFile[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      const text = await f.text();
      results.push(routeCsvFileContent(f.name, text));
    }
    setRoutedFiles((prev) => [...results, ...prev]);
    flash(`Auto-routed ${results.length} CSV file(s) with schema detection.`);
  };

  const handleLoadSampleBatch = () => {
    const samples = getSampleBatchCsvFiles(site);
    const parsed = samples.map((s) => routeCsvFileContent(s.filename, s.content));
    setRoutedFiles(parsed);
    flash(`Loaded & auto-classified ${parsed.length} field/lab CSV files.`);
  };

  const handleApplyAllRouted = () => {
    let appliedCount = 0;
    routedFiles.forEach((rf) => {
      if (rf.route === 'gradient_wells' && rf.wellHeads && onApplyRoutedWellHeads) {
        onApplyRoutedWellHeads(rf.wellHeads);
        appliedCount++;
      } else if (rf.route === 'hydrochem_ions' && rf.ionSamples && onApplyRoutedIonSamples) {
        onApplyRoutedIonSamples(rf.ionSamples);
        appliedCount++;
      } else if (rf.route === 'hydrograph_ts' && rf.hydrograph) {
        setHydroData(rf.hydrograph);
        const map: Record<string, boolean> = {};
        rf.hydrograph.wellIds.forEach((w) => {
          map[w] = true;
        });
        setEnabledWells(map);
        appliedCount++;
      }
    });
    flash(`Applied ${appliedCount} routed dataset(s) live into Gradient, Piper/Redox & Hydrograph Overlay.`);
  };

  const handleDownloadHydrographCsv = () => {
    const headers = ['Date', 'Rainfall_mm', ...hydroData.wellIds.flatMap((w) => [`${w}_Conc`, `${w}_WL_mAHD`])];
    const rows = hydroData.points.map((p) =>
      [p.dateLabel, p.rainfallMm, ...hydroData.wellIds.flatMap((w) => [p.concByWell[w] ?? '', p.wlByWell[w] ?? ''])].join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Telluris_Hydrograph_${site.code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Exported multi-well hydrograph CSV.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-[#faf8f4] dark:bg-[#121212] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded-lg shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#18181b] flex items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
              Field Deliverables & Multi-File Ingestion Studio · {site.code} · {jurisdiction.frameworkCode}
            </div>
            <h2 className="font-serif text-lg sm:text-xl font-bold">
              Well Logs, Multi-Well Hydrographs, PE Calc Brief & Batch CSV Router
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded hover:bg-[#f4f1ea] dark:hover:bg-[#262626]"
            aria-label="Close Field Deliverables Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="px-5 py-2.5 border-b border-[#e2dcd2] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#161616] flex flex-wrap gap-1.5">
          {(
            [
              ['borehole_log', 'USCS Borehole & Well Log', <Layers key="1" className="w-3.5 h-3.5" />],
              ['hydrograph', 'Multi-Well Hydrograph Overlay', <Activity key="2" className="w-3.5 h-3.5" />],
              ['calc_brief', 'PE/CPSS Calc Package PDF', <FileText key="3" className="w-3.5 h-3.5" />],
              ['batch_drop', 'Batch Multi-CSV Auto-Router', <FileSpreadsheet key="4" className="w-3.5 h-3.5" />],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap ${
                tab === id
                  ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#121212]'
                  : 'bg-white dark:bg-[#202020] text-[#45413b] dark:text-[#b5b0a6] border border-[#d6d0c4] dark:border-[#2c2c2c]'
              }`}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>

        {notice && (
          <div className="mx-5 mt-3 px-3.5 py-2 rounded border border-[#0f766e]/40 bg-[#f0fdfa] dark:bg-[#0f2926] text-xs font-medium text-[#0f766e] dark:text-[#5eead4] flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {notice}
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* =============================================================== */}
          {/* TAB 1: USCS BOREHOLE & MONITORING WELL CONSTRUCTION LOG         */}
          {/* =============================================================== */}
          {tab === 'borehole_log' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-5 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-sm">Well Completion & Lithology</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const fn = downloadBoreholeLogPdf(wellSpec, site, receipt);
                      flash(`Downloaded publication borehole & well log PDF (${fn}).`);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#9f1d35] text-white font-semibold text-[11px]"
                  >
                    <Download className="w-3.5 h-3.5" /> Export Well Log PDF
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11px] text-[#645f57]">Borehole / Well ID</span>
                    <input
                      type="text"
                      value={wellSpec.boreholeId}
                      onChange={(e) => setWellSpec((p) => ({ ...p, boreholeId: e.target.value }))}
                      className="mt-0.5 w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#645f57]">Static Water Level (m bgl)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={wellSpec.staticWaterLevelM}
                      onChange={(e) => setWellSpec((p) => ({ ...p, staticWaterLevelM: Number(e.target.value) }))}
                      className="mt-0.5 w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#645f57]">Screen Top (m bgl)</span>
                    <input
                      type="number"
                      step="0.5"
                      value={wellSpec.screenTopM}
                      onChange={(e) => setWellSpec((p) => ({ ...p, screenTopM: Number(e.target.value) }))}
                      className="mt-0.5 w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#645f57]">Screen Bottom (m bgl)</span>
                    <input
                      type="number"
                      step="0.5"
                      value={wellSpec.screenBottomM}
                      onChange={(e) => setWellSpec((p) => ({ ...p, screenBottomM: Number(e.target.value) }))}
                      className="mt-0.5 w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                    />
                  </label>
                </div>

                <div className="pt-2 border-t border-[#e5e0d5] dark:border-[#2a2a2a] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Stratigraphic Intervals (USCS / PID / SPT)</span>
                    <button
                      type="button"
                      onClick={() =>
                        setWellSpec((p) => {
                          const lastB = p.strata[p.strata.length - 1]?.bottomM ?? 0;
                          return {
                            ...p,
                            totalDepthM: Math.max(p.totalDepthM, lastB + 2),
                            strata: [
                              ...p.strata,
                              {
                                id: `st-${Date.now()}`,
                                topM: lastB,
                                bottomM: lastB + 2,
                                uscs: 'SP',
                                description: 'Medium sand stratum',
                                moisture: 'Saturated',
                                pidPpm: 12,
                                sptN: 18,
                              },
                            ],
                          };
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-[#f4f1ea] dark:bg-[#222]"
                    >
                      <Plus className="w-3 h-3" /> Add Layer
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                    {wellSpec.strata.map((st) => (
                      <div
                        key={st.id}
                        className="p-2 rounded border border-[#e5e0d5] dark:border-[#2a2a2a] bg-[#faf8f4] dark:bg-[#141414] grid grid-cols-12 gap-1.5 items-center"
                      >
                        <select
                          value={st.uscs}
                          onChange={(e) =>
                            setWellSpec((p) => ({
                              ...p,
                              strata: p.strata.map((r) => (r.id === st.id ? { ...r, uscs: e.target.value as UscsCode } : r)),
                            }))
                          }
                          className="col-span-3 px-1 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] font-mono text-[11px]"
                        >
                          {(Object.keys(USCS_META) as UscsCode[]).map((code) => (
                            <option key={code} value={code}>{code}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="0.2"
                          value={st.bottomM}
                          onChange={(e) =>
                            setWellSpec((p) => ({
                              ...p,
                              strata: p.strata.map((r) => (r.id === st.id ? { ...r, bottomM: Number(e.target.value) } : r)),
                            }))
                          }
                          title="Bottom depth (m)"
                          className="col-span-3 px-1 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] font-mono text-right text-[11px]"
                        />
                        <input
                          type="number"
                          step="1"
                          value={st.pidPpm}
                          onChange={(e) =>
                            setWellSpec((p) => ({
                              ...p,
                              strata: p.strata.map((r) => (r.id === st.id ? { ...r, pidPpm: Number(e.target.value) } : r)),
                            }))
                          }
                          title="PID (ppm)"
                          className="col-span-3 px-1 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] font-mono text-right text-[11px]"
                        />
                        <input
                          type="number"
                          step="1"
                          value={st.sptN}
                          onChange={(e) =>
                            setWellSpec((p) => ({
                              ...p,
                              strata: p.strata.map((r) => (r.id === st.id ? { ...r, sptN: Number(e.target.value) } : r)),
                            }))
                          }
                          title="SPT N"
                          className="col-span-2 px-1 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] font-mono text-right text-[11px]"
                        />
                        {wellSpec.strata.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setWellSpec((p) => ({ ...p, strata: p.strata.filter((r) => r.id !== st.id) }))
                            }
                            className="col-span-1 text-[#8c867e] hover:text-[#9f1d35]"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <EditorialFigure
                  kicker={`USCS BOREHOLE & WELL CONSTRUCTION LOG · ${wellSpec.boreholeId}`}
                  title={`${wellSpec.boreholeId} Lithology, PID Vapor Profile, SPT Blow Counts & Well Schematic`}
                  subtitle={`Ground Elev ${wellSpec.groundElevM} m AHD · SWL ${wellSpec.staticWaterLevelM} m bgl · ${wellSpec.casingDiameterMm} mm uPVC Screen ${wellSpec.screenTopM}–${wellSpec.screenBottomM} m.`}
                  sourceNote={`Telluris CLM Borehole Log Engine · ${receipt}`}
                  methodNote="ASTM D2487 USCS Graphic Lithology & Annular Completion Diagram"
                  exportFilename={`fig_borehole_log_${wellSpec.boreholeId.toLowerCase()}`}
                >
                  {(() => {
                    const W = 700;
                    const H = 370;
                    const topY = 30;
                    const botY = 345;
                    const maxD = Math.max(4, wellSpec.totalDepthM, ...wellSpec.strata.map((s) => s.bottomM));
                    const yAt = (d: number) => topY + (Math.min(maxD, Math.max(0, d)) / maxD) * (botY - topY);
                    const maxPid = Math.max(50, ...wellSpec.strata.map((s) => s.pidPpm));
                    const pidPath = wellSpec.strata
                      .map((s, i) => {
                        const ym = yAt((s.topM + s.bottomM) / 2);
                        const xp = 392 + (s.pidPpm / maxPid) * 86;
                        return `${i === 0 ? 'M' : 'L'} ${xp.toFixed(1)} ${ym.toFixed(1)}`;
                      })
                      .join(' ');
                    return (
                      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                        {/* Column headers */}
                        <rect x={16} y={8} width={668} height={22} fill="#f4f1ea" stroke="#cfc8bc" />
                        <text x={36} y={22} textAnchor="middle" fontSize={9} fontWeight={700} fill="#18181b">Depth</text>
                        <text x={82} y={22} textAnchor="middle" fontSize={9} fontWeight={700} fill="#18181b">USCS</text>
                        <text x={242} y={22} textAnchor="middle" fontSize={9} fontWeight={700} fill="#18181b">Lithologic Description</text>
                        <text x={436} y={22} textAnchor="middle" fontSize={9} fontWeight={700} fill="#18181b">PID (ppm)</text>
                        <text x={516} y={22} textAnchor="middle" fontSize={9} fontWeight={700} fill="#18181b">SPT N</text>
                        <text x={616} y={22} textAnchor="middle" fontSize={9} fontWeight={700} fill="#18181b">Well Completion</text>

                        {/* Outer frame */}
                        <rect x={16} y={topY} width={668} height={botY - topY} fill="#ffffff" stroke="#cfc8bc" />
                        {[56, 108, 386, 488, 546].map((x) => (
                          <line key={x} x1={x} y1={8} x2={x} y2={botY} stroke="#cfc8bc" />
                        ))}

                        {/* Strata bands */}
                        {wellSpec.strata.map((st) => {
                          const y1 = yAt(st.topM);
                          const y2 = yAt(st.bottomM);
                          const h = Math.max(4, y2 - y1);
                          const meta = USCS_META[st.uscs];
                          return (
                            <g key={st.id}>
                              <rect x={56} y={y1} width={52} height={h} fill={meta.fill} stroke="#94a3b8" strokeWidth={0.7} />
                              <text x={82} y={y1 + h / 2 + 3} textAnchor="middle" fontSize={9} fontWeight={700} fill="#18181b">
                                {st.uscs}
                              </text>
                              <line x1={16} y1={y2} x2={546} y2={y2} stroke="#e2dcd2" />
                              <text x={36} y={y1 + 12} textAnchor="middle" fontSize={8.5} fill="#524d46">
                                {st.topM.toFixed(1)}–{st.bottomM.toFixed(1)}
                              </text>
                              <text x={114} y={y1 + Math.min(14, h - 3)} fontSize={8.5} fill="#18181b">
                                {st.description.slice(0, 44)}
                              </text>
                              <text x={516} y={y1 + h / 2 + 3} textAnchor="middle" fontSize={9} fontWeight={700} fill="#1d4e89">
                                N={st.sptN}
                              </text>
                            </g>
                          );
                        })}

                        {/* PID curve */}
                        <path d={pidPath} fill="none" stroke={PUB_COLORS.claret} strokeWidth={2.2} />
                        {wellSpec.strata.map((s) => {
                          const ym = yAt((s.topM + s.bottomM) / 2);
                          const xp = 392 + (s.pidPpm / maxPid) * 86;
                          return (
                            <g key={s.id}>
                              <circle cx={xp} cy={ym} r={3.2} fill={PUB_COLORS.claret} />
                              <text x={Math.min(460, xp + 4)} y={ym + 3} fontSize={7.5} fill={PUB_COLORS.claret}>
                                {s.pidPpm}
                              </text>
                            </g>
                          );
                        })}

                        {/* Annular Well Construction */}
                        {/* Grout */}
                        <rect x={582} y={yAt(0)} width={68} height={Math.max(2, yAt(wellSpec.groutBottomM) - yAt(0))} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.8} />
                        {/* Bentonite seal */}
                        <rect x={582} y={yAt(wellSpec.bentoniteSealTopM)} width={68} height={Math.max(2, yAt(wellSpec.bentoniteSealBottomM) - yAt(wellSpec.bentoniteSealTopM))} fill="#84a98c" stroke="#475569" strokeWidth={0.8} />
                        {/* Filter sand pack */}
                        <rect x={582} y={yAt(wellSpec.filterPackTopM)} width={68} height={Math.max(2, yAt(wellSpec.filterPackBottomM) - yAt(wellSpec.filterPackTopM))} fill="#e9d8a6" stroke="#9a7332" strokeWidth={0.8} />
                        {/* Blank PVC riser */}
                        <rect x={604} y={yAt(0)} width={24} height={Math.max(2, yAt(wellSpec.screenTopM) - yAt(0))} fill="#ffffff" stroke="#18181b" strokeWidth={1.3} />
                        {/* Slotted PVC screen */}
                        <rect x={604} y={yAt(wellSpec.screenTopM)} width={24} height={Math.max(2, yAt(wellSpec.screenBottomM) - yAt(wellSpec.screenTopM))} fill="#dbeafe" stroke="#1d4e89" strokeWidth={1.4} />
                        {Array.from({ length: 14 }).map((_, k) => {
                          const ys = yAt(wellSpec.screenTopM) + 6 + k * ((yAt(wellSpec.screenBottomM) - yAt(wellSpec.screenTopM) - 10) / 14);
                          return <line key={k} x1={607} y1={ys} x2={625} y2={ys} stroke="#1d4e89" strokeWidth={1} />;
                        })}
                        {/* Static Water Level */}
                        <line x1={554} y1={yAt(wellSpec.staticWaterLevelM)} x2={676} y2={yAt(wellSpec.staticWaterLevelM)} stroke={PUB_COLORS.prussian} strokeWidth={1.8} strokeDasharray="4 2" />
                        <text x={556} y={yAt(wellSpec.staticWaterLevelM) - 4} fontSize={8.5} fontWeight={700} fill={PUB_COLORS.prussian}>
                          ▼ SWL {wellSpec.staticWaterLevelM} m
                        </text>

                        {/* Legend strip */}
                        <text x={20} y={362} fontSize={8.5} fill="#524d46">
                          Annulus: ■ Gray = Cement Grout (0–{wellSpec.groutBottomM}m) · ■ Green = Bentonite ({wellSpec.bentoniteSealTopM}–{wellSpec.bentoniteSealBottomM}m) · ■ Sand = Filter Pack ({wellSpec.filterPackTopM}–{wellSpec.filterPackBottomM}m) · Blue = Slotted Screen
                        </text>
                      </svg>
                    );
                  })()}
                </EditorialFigure>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: MULTI-WELL CONCENTRATION & HYDROGRAPH OVERLAY STUDIO     */}
          {/* =============================================================== */}
          {tab === 'hydrograph' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-3 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold mr-1">Overlay Wells:</span>
                  {hydroData.wellIds.map((wid, idx) => {
                    const on = enabledWells[wid] !== false;
                    return (
                      <button
                        key={wid}
                        type="button"
                        onClick={() => setEnabledWells((p) => ({ ...p, [wid]: !on }))}
                        className={`px-2.5 py-1 rounded font-mono text-[11px] border ${
                          on
                            ? 'text-white border-transparent font-semibold'
                            : 'bg-[#f4f1ea] dark:bg-[#222] text-[#645f57] border-[#d6d0c4] dark:border-[#333]'
                        }`}
                        style={on ? { backgroundColor: WELL_COLORS[idx % WELL_COLORS.length] } : undefined}
                      >
                        {wid}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={showElevation} onChange={(e) => setShowElevation(e.target.checked)} />
                    <span>GW Elevation</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={showRainfall} onChange={(e) => setShowRainfall(e.target.checked)} />
                    <span>Rainfall Bars</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleDownloadHydrographCsv}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#121212] font-semibold text-[11px]"
                  >
                    <Download className="w-3 h-3" /> Export CSV
                  </button>
                </div>
              </div>

              <EditorialFigure
                kicker={`MULTI-WELL HYDROGRAPH & PLUME TREND OVERLAY · ${site.code}`}
                title="Multi-Well Contaminant Concentration, Groundwater Elevation & Rainfall Correlation"
                subtitle={`Quarterly overlay across ${activeHydroWells.length} selected wells (${hydroData.points.length} events) against regulatory threshold (${site.baseGwCriterion} ${site.gwUnit}).`}
                sourceNote={`Telluris CLM Hydrograph Overlay Studio · ${receipt}`}
                methodNote="Theil–Sen Non-Parametric Slope, First-Order Half-Life & Mann–Kendall Trend"
                exportFilename={`fig_multiwell_hydrograph_${site.code.toLowerCase()}`}
              >
                {(() => {
                  const W = 740;
                  const H = 260;
                  const padL = 56;
                  const padR = 52;
                  const padT = 18;
                  const padB = 36;
                  const pw = W - padL - padR;
                  const ph = H - padT - padB;
                  const n = Math.max(2, hydroData.points.length);
                  const maxC = Math.max(
                    site.baseGwCriterion * 1.5,
                    ...hydroData.points.flatMap((p) => activeHydroWells.map((w) => p.concByWell[w] ?? 0))
                  ) * 1.1;
                  const maxR = Math.max(100, ...hydroData.points.map((p) => p.rainfallMm));
                  const allWl = hydroData.points.flatMap((p) => activeHydroWells.map((w) => p.wlByWell[w] ?? 22));
                  const minWl = Math.min(...allWl) - 0.5;
                  const maxWl = Math.max(...allWl) + 0.5;

                  const toX = (i: number) => padL + (i / (n - 1)) * pw;
                  const toYC = (c: number) => padT + ph - (c / maxC) * ph;
                  const toYWl = (wl: number) => padT + ph - ((wl - minWl) / Math.max(0.5, maxWl - minWl)) * ph;

                  return (
                    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                      <rect x={padL} y={padT} width={pw} height={ph} fill="#faf8f4" stroke="#cfc8bc" />
                      {/* Rainfall bars */}
                      {showRainfall &&
                        hydroData.points.map((p, idx) => {
                          const bh = (p.rainfallMm / maxR) * (ph * 0.35);
                          return (
                            <rect
                              key={p.dateLabel}
                              x={toX(idx) - 8}
                              y={padT + ph - bh}
                              width={16}
                              height={bh}
                              fill="#93c5fd"
                              fillOpacity={0.35}
                            />
                          );
                        })}

                      {/* Regulatory threshold line */}
                      <line
                        x1={padL}
                        y1={toYC(site.baseGwCriterion)}
                        x2={padL + pw}
                        y2={toYC(site.baseGwCriterion)}
                        stroke={PUB_COLORS.claret}
                        strokeDasharray="5 3"
                        strokeWidth={1.5}
                      />

                      {/* Concentration curves */}
                      {activeHydroWells.map((w) => {
                        const colorIdx = hydroData.wellIds.indexOf(w);
                        const col = WELL_COLORS[colorIdx % WELL_COLORS.length];
                        const path = hydroData.points
                          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toYC(p.concByWell[w] ?? 0).toFixed(1)}`)
                          .join(' ');
                        const wlPath = hydroData.points
                          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toYWl(p.wlByWell[w] ?? 22).toFixed(1)}`)
                          .join(' ');
                        return (
                          <g key={w}>
                            <path d={path} fill="none" stroke={col} strokeWidth={2.2} />
                            {showElevation && (
                              <path d={wlPath} fill="none" stroke={col} strokeWidth={1.2} strokeDasharray="3 3" strokeOpacity={0.6} />
                            )}
                          </g>
                        );
                      })}

                      {/* X tick labels */}
                      {hydroData.points.map((p, idx) =>
                        idx % 2 === 0 ? (
                          <text key={p.dateLabel} x={toX(idx)} y={H - 12} textAnchor="middle" fontSize={8.5} fill="#524d46">
                            {p.dateLabel}
                          </text>
                        ) : null
                      )}
                      <text x={14} y={padT + ph / 2} textAnchor="middle" fontSize={9.5} fill="#524d46" fontWeight={600} transform={`rotate(-90 14 ${padT + ph / 2})`}>
                        Conc ({site.gwUnit})
                      </text>
                      <text x={W - 14} y={padT + ph / 2} textAnchor="middle" fontSize={9} fill="#1d4e89" fontWeight={600} transform={`rotate(90 ${W - 14} ${padT + ph / 2})`}>
                        GW Elev (m AHD)
                      </text>
                    </svg>
                  );
                })()}
              </EditorialFigure>

              {/* Trend statistics table */}
              <div className="bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#f4f1ea] dark:bg-[#202020] text-[#524d46] dark:text-[#a8a298] border-b border-[#d6d0c4] dark:border-[#2c2c2c]">
                    <tr>
                      <th className="py-2 px-3">Monitoring Well</th>
                      <th className="py-2 px-3 text-right">Latest ({site.gwUnit})</th>
                      <th className="py-2 px-3 text-right">Sen&apos;s Slope (/yr)</th>
                      <th className="py-2 px-3 text-right">Half-Life t₁/₂</th>
                      <th className="py-2 px-3 text-right">Mann–Kendall S</th>
                      <th className="py-2 px-3">Trend Verdict</th>
                      <th className="py-2 px-3 text-right">Rain–WL Corr r</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ece7dc] dark:divide-[#262626] font-mono tabular-nums">
                    {hydroData.stats.map((st) => (
                      <tr key={st.wellId}>
                        <td className="py-2 px-3 font-semibold">{st.wellId}</td>
                        <td className="py-2 px-3 text-right">{st.latestConc}</td>
                        <td className="py-2 px-3 text-right">{st.sensSlopePerYr > 0 ? `+${st.sensSlopePerYr}` : st.sensSlopePerYr}</td>
                        <td className="py-2 px-3 text-right">{st.halfLifeYr ? `${st.halfLifeYr} yr` : '—'}</td>
                        <td className="py-2 px-3 text-right">{st.mannKendallS}</td>
                        <td className={`py-2 px-3 font-sans font-semibold ${
                          st.trendClass === 'Decreasing'
                            ? 'text-[#0f766e] dark:text-[#34d399]'
                            : st.trendClass === 'Increasing'
                            ? 'text-[#9f1d35] dark:text-[#f87171]'
                            : 'text-[#645f57]'
                        }`}>
                          {st.trendClass}
                        </td>
                        <td className="py-2 px-3 text-right">{st.rainWlLagCorrR}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: FORMAL PE / CPSS ENGINEERING CALCULATION PACKAGE PDF     */}
          {/* =============================================================== */}
          {tab === 'calc_brief' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3 text-xs">
                <h3 className="font-semibold text-sm">Document Control & Sign-Off Metadata</h3>
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      ['Document Number', 'documentNumber'],
                      ['Revision', 'revision'],
                      ['Client / Regulatory Authority', 'clientOrg'],
                      ['Prepared By (PE / CEnvP)', 'preparedBy'],
                      ['Checked By (Independent QA)', 'checkedBy'],
                      ['Approved By (Principal Auditor)', 'approvedBy'],
                    ] as const
                  ).map(([lbl, k]) => (
                    <label key={k} className="block">
                      <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">{lbl}</span>
                      <input
                        type="text"
                        value={calcMeta[k]}
                        onChange={(e) => setCalcMeta((p) => ({ ...p, [k]: e.target.value }))}
                        className="mt-0.5 w-full px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                      />
                    </label>
                  ))}
                </div>

                <label className="block">
                  <span className="text-[11px] text-[#645f57]">Calculation Purpose & Scope</span>
                  <textarea
                    rows={2}
                    value={calcMeta.purpose}
                    onChange={(e) => setCalcMeta((p) => ({ ...p, purpose: e.target.value }))}
                    className="mt-0.5 w-full p-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] text-[#645f57]">Key Engineering Assumptions & Limitations</span>
                  <textarea
                    rows={2}
                    value={calcMeta.assumptions}
                    onChange={(e) => setCalcMeta((p) => ({ ...p, assumptions: e.target.value }))}
                    className="mt-0.5 w-full p-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                  />
                </label>

                <div className="pt-2 border-t border-[#e5e0d5] dark:border-[#2a2a2a]">
                  <div className="font-semibold mb-2">Included Calculation Modules & Equations</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['domenico', '(Eq. G.1) Domenico 3D Plume & Decay'],
                        ['hydrochem', '(Eq. G.2) Piper, Stiff, CBE% & LSI'],
                        ['sslDaf', '(Eq. G.3) EPA SSL Leaching & DAF'],
                        ['thermalAs', '(Eq. G.4) Thermal ERH/TCH & Air Sparging'],
                        ['gsr', '(Eq. G.5) ASTM E2893 GSR Carbon Footprint'],
                        ['ltmo', '(Eq. G.6) LTMO Spatial Redundancy & Savings'],
                        ['gradient', '(Eq. G.7) Potentiometric Hydraulic Gradient'],
                        ['era', '(Eq. G.8) Eco-Risk SSD HC5 & Sediment EqP'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <label key={k} className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={calcSections[k]}
                          onChange={(e) => setCalcSections((p) => ({ ...p, [k]: e.target.checked }))}
                        />
                        <span>{lbl}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3 text-xs">
                <h3 className="font-semibold text-sm">Live Coupled Parameters Included in PDF</h3>
                <div className="space-y-1.5 font-mono tabular-nums text-[11px]">
                  <div className="flex justify-between py-1 border-b border-[#ece7dc] dark:border-[#262626]">
                    <span>Direct Cost / 95% CVaR</span>
                    <strong>{jurisdiction.currency} {(coupledMetrics.directCost / 1000).toFixed(0)}k / {(coupledMetrics.cvar95 / 1000).toFixed(0)}k</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#ece7dc] dark:border-[#262626]">
                    <span>Coupled Aquifer K</span>
                    <strong>{coupledMetrics.aquiferK_mDay ? `${coupledMetrics.aquiferK_mDay.toFixed(2)} m/d` : 'Default (4.5 m/d)'}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#ece7dc] dark:border-[#262626]">
                    <span>Hydraulic Gradient i</span>
                    <strong>{coupledMetrics.gradientI ? `${coupledMetrics.gradientI.toFixed(5)} @ ${coupledMetrics.bearingDeg?.toFixed(1)}°` : 'Default (0.0085)'}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#ece7dc] dark:border-[#262626]">
                    <span>ProUCL 95% UCL</span>
                    <strong>{coupledMetrics.proucl95Ucl ? `${coupledMetrics.proucl95Ucl.toFixed(2)} ${site.gwUnit}` : 'Default site UCL'}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#ece7dc] dark:border-[#262626]">
                    <span>Domenico Plume Reach</span>
                    <strong>{coupledMetrics.plumeLengthM ? `${coupledMetrics.plumeLengthM} m` : '185 m'}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#ece7dc] dark:border-[#262626]">
                    <span>GSR Carbon Footprint</span>
                    <strong>{coupledMetrics.gsrTco2e ? `${coupledMetrics.gsrTco2e.toFixed(1)} tCO₂e` : '61.2 tCO₂e'}</strong>
                  </div>
                  <div className="flex justify-between py-1">
                    <span>LTMO 10-Yr O&M Savings</span>
                    <strong>{coupledMetrics.ltmo10YrSavings ? `${jurisdiction.currency} ${(coupledMetrics.ltmo10YrSavings / 1000).toFixed(1)}k` : `${jurisdiction.currency} 142.0k`}</strong>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const fn = downloadEngineeringCalcPackagePdf(
                      site,
                      jurisdiction,
                      receipt,
                      calcMeta,
                      calcSections,
                      coupledMetrics
                    );
                    flash(`Generated and downloaded formal Engineering Calculation Package (${fn}).`);
                  }}
                  className="w-full py-2.5 px-4 rounded bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#121212] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90"
                >
                  <Download className="w-4 h-4" />
                  Download Formal Calculation Package PDF
                </button>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 4: BATCH DRAG-AND-DROP MULTI-FILE CSV AUTO-ROUTER           */}
          {/* =============================================================== */}
          {tab === 'batch_drop' && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleFiles(e.dataTransfer.files);
                }}
                className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
                  isDragging
                    ? 'border-[#0f766e] bg-[#f0fdfa] dark:bg-[#0f2926]'
                    : 'border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#18181b]'
                }`}
              >
                <Upload className="w-7 h-7 mx-auto text-[#1d4e89] dark:text-[#93c5fd] mb-2" />
                <div className="text-sm font-semibold">
                  Drag & Drop Multiple Lab or Field CSV Files Simultaneously
                </div>
                <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-1 max-w-xl mx-auto">
                  Automatically detects Well Gauging (TOC/DTW), Major Ion Geochemistry (Ca/Mg/Na/Cl/HCO₃), Quarterly Hydrograph Time-Series, and Censored Concentration Arrays (&lt;LOR).
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".csv,.txt"
                    className="hidden"
                    onChange={(e) => void handleFiles(e.target.files)}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#121212] text-xs font-semibold"
                  >
                    Select Multiple CSV Files
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSampleBatch}
                    className="px-3.5 py-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#202020] text-xs font-semibold hover:border-[#1d4e89]"
                  >
                    Load 3 Sample Field & Lab CSVs
                  </button>
                </div>
              </div>

              {routedFiles.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold">
                      Detected Batch Routing Queue ({routedFiles.length} file{routedFiles.length > 1 ? 's' : ''})
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyAllRouted}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#0f766e] hover:bg-[#115e59] text-white text-xs font-semibold"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Apply All Routed Datasets Live
                    </button>
                  </div>

                  <div className="bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#f4f1ea] dark:bg-[#202020] text-[#524d46] dark:text-[#a8a298] border-b border-[#d6d0c4] dark:border-[#2c2c2c]">
                        <tr>
                          <th className="py-2 px-3">Filename</th>
                          <th className="py-2 px-3">Auto-Detected Target Studio</th>
                          <th className="py-2 px-3">Before</th>
                          <th className="py-2 px-3">After (Diff)</th>
                          <th className="py-2 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ece7dc] dark:divide-[#262626]">
                        {routedFiles.map((rf) => (
                          <tr key={rf.id}>
                            <td className="py-2 px-3 font-mono font-semibold">{rf.filename}</td>
                            <td className="py-2 px-3">
                              <div className="font-semibold text-[#1d4e89] dark:text-[#93c5fd]">{rf.routeLabel}</div>
                              <div className="text-[11px] text-[#645f57]">{rf.summary}</div>
                            </td>
                            <td className="py-2 px-3 font-mono text-[11px] text-[#645f57]">{rf.beforeMetric}</td>
                            <td className="py-2 px-3 font-mono text-[11px] font-semibold text-[#0f766e] dark:text-[#34d399]">
                              {rf.afterMetric}
                            </td>
                            <td className="py-2 px-3 text-right">
                              {rf.route === 'gradient_wells' && onOpenGeochemTab && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (rf.wellHeads) onApplyRoutedWellHeads?.(rf.wellHeads);
                                    onClose();
                                    onOpenGeochemTab('gradient');
                                  }}
                                  className="text-[#1d4e89] dark:text-[#93c5fd] font-semibold hover:underline"
                                >
                                  Open Gradient
                                </button>
                              )}
                              {rf.route === 'hydrochem_ions' && onOpenGeochemTab && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (rf.ionSamples) onApplyRoutedIonSamples?.(rf.ionSamples);
                                    onClose();
                                    onOpenGeochemTab('piper');
                                  }}
                                  className="text-[#1d4e89] dark:text-[#93c5fd] font-semibold hover:underline"
                                >
                                  Open Piper Lab
                                </button>
                              )}
                              {rf.route === 'hydrograph_ts' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (rf.hydrograph) {
                                      setHydroData(rf.hydrograph);
                                      const map: Record<string, boolean> = {};
                                      rf.hydrograph.wellIds.forEach((w) => {
                                        map[w] = true;
                                      });
                                      setEnabledWells(map);
                                    }
                                    setTab('hydrograph');
                                  }}
                                  className="text-[#1d4e89] dark:text-[#93c5fd] font-semibold hover:underline"
                                >
                                  View Hydrograph
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

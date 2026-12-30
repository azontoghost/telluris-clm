import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  Download,
  Image as ImageIcon,
  Plus,
  Scale,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  computeClosureReadiness,
  computeGanttAndBids,
  computeLiabilityReserve,
  computeVislAndTrenchSafety,
  getDefaultBidItems,
  getDefaultGanttTasks,
  getDefaultLiabilityParams,
  getDefaultVislTrenchParams,
  loadAgencyComments,
  saveAgencyComments,
  VISL_CHEMICALS,
  type AgencyAuditComment,
  type AuditCommentSeverity,
  type AuditCommentStatus,
  type BidLineItem,
  type GanttTaskInput,
  type LiabilityReserveParams,
  type VislTrenchParams,
} from '../models/liabilityScheduleVislAudit';
import {
  buildStandalonePlateCaption,
  computeRemedyTradeoffAndTornado,
  exportSvgElementToFile,
  PLATE_PANEL_CATALOG,
  type PlatePanelId,
} from '../models/visual3dTransectAndComposer';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { FormulaInspectorCard } from './FormulaInspectorCard';
import { MathEquation } from './MathEquation';

export type ExecutiveClosureTab =
  | 'liability'
  | 'gantt'
  | 'visl'
  | 'audit_tracker'
  | 'tradeoff'
  | 'plate_composer';

interface ExecutiveClosureStudioModalProps {
  open: boolean;
  initialTab?: ExecutiveClosureTab;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  baseDirectCost: number;
  coupledGsrTco2e?: number | null;
  coupledLtmoSavings?: number | null;
  coupledCapturePct?: number | null;
  onPushLiabilityP80?: (p80K: number, aroNpvP80K: number, adequacyStatus: string) => void;
  onPushScheduleMonths?: (totalMonths: number, permitDelayMo: number) => void;
}

export const ExecutiveClosureStudioModal: React.FC<ExecutiveClosureStudioModalProps> = ({
  open,
  initialTab = 'liability',
  onClose,
  site,
  jurisdiction,
  receipt,
  baseDirectCost,
  coupledGsrTco2e = null,
  coupledLtmoSavings = null,
  coupledCapturePct = null,
  onPushLiabilityP80,
  onPushScheduleMonths,
}) => {
  const [tab, setTab] = useState<ExecutiveClosureTab>(initialTab);
  const plateSvgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  // 1. ASTM E2137 Monte Carlo Liability Reserve
  const [liabParams, setLiabParams] = useState<LiabilityReserveParams>(() =>
    getDefaultLiabilityParams(site, baseDirectCost, coupledLtmoSavings)
  );

  // 2. Gantt CPM & 3-Bid Leveling
  const [ganttTasks, setGanttTasks] = useState<GanttTaskInput[]>(() => getDefaultGanttTasks());
  const [permitDelayMo, setPermitDelayMo] = useState<number>(2);
  const [monthlyCarryingCostK, setMonthlyCarryingCostK] = useState<number>(18);
  const [bidItems, setBidItems] = useState<BidLineItem[]>(() => getDefaultBidItems(baseDirectCost));
  const [techScores, setTechScores] = useState<[number, number, number]>([84, 92, 74]);

  // 3. US EPA VISL & OSHA Trench Safety
  const [vislParams, setVislParams] = useState<VislTrenchParams>(() => getDefaultVislTrenchParams(site));

  // 4. Agency Comment-Response & Audit Tracker
  const [comments, setComments] = useState<AgencyAuditComment[]>(() =>
    loadAgencyComments(site, jurisdiction)
  );
  const [newAgency, setNewAgency] = useState(jurisdiction.shortName);
  const [newClause, setNewClause] = useState(`${jurisdiction.frameworkCode} §7.1`);
  const [newSeverity, setNewSeverity] = useState<AuditCommentSeverity>('Technical');
  const [newCommentText, setNewCommentText] = useState('');

  // 5. Multi-Remedy Radar & Tornado Sensitivity
  const [weights, setWeights] = useState({ cost: 30, speed: 20, carbon: 20, eco: 15, certainty: 15 });

  // 6. Multi-Panel 300-DPI Plate Composer
  const [plateLayout, setPlateLayout] = useState<'2x2' | '1x2'>('2x2');
  const [selectedPanels, setSelectedPanels] = useState<PlatePanelId[]>([
    'block_3d',
    'flow_2d',
    'liability_scurve',
    'tornado_npv',
  ]);
  const [plateTitle, setPlateTitle] = useState(
    `${site.name} (${site.code}) — Integrated Subsurface & Closure Decision Plate`
  );

  // Sync defaults when site changes
  useEffect(() => {
    setLiabParams(getDefaultLiabilityParams(site, baseDirectCost, coupledLtmoSavings));
    setBidItems(getDefaultBidItems(baseDirectCost));
    setVislParams(getDefaultVislTrenchParams(site));
    setComments(loadAgencyComments(site, jurisdiction));
    setPlateTitle(`${site.name} (${site.code}) — Integrated Subsurface & Closure Decision Plate`);
  }, [site, jurisdiction, baseDirectCost, coupledLtmoSavings]);

  useEffect(() => {
    saveAgencyComments(site.id, comments);
  }, [site.id, comments]);

  // Computations
  const liabRes = useMemo(() => computeLiabilityReserve(liabParams, 2137), [liabParams]);
  const ganttRes = useMemo(
    () => computeGanttAndBids(ganttTasks, permitDelayMo, monthlyCarryingCostK, bidItems, techScores),
    [ganttTasks, permitDelayMo, monthlyCarryingCostK, bidItems, techScores]
  );
  const vislRes = useMemo(() => computeVislAndTrenchSafety(vislParams), [vislParams]);
  const readiness = useMemo(() => computeClosureReadiness(comments), [comments]);
  const tradeoffRes = useMemo(
    () => computeRemedyTradeoffAndTornado(baseDirectCost, weights, coupledGsrTco2e),
    [baseDirectCost, weights, coupledGsrTco2e]
  );

  const activePanels = plateLayout === '1x2' ? selectedPanels.slice(0, 2) : selectedPanels.slice(0, 4);
  const plateCaption = useMemo(
    () => buildStandalonePlateCaption(site, jurisdiction, receipt, activePanels),
    [site, jurisdiction, receipt, activePanels]
  );

  if (!open) return null;

  const TABS: { id: ExecutiveClosureTab; label: string; icon: React.ReactNode }[] = [
    { id: 'liability', label: 'ASTM E2137 Reserve', icon: <DollarSign className="w-3.5 h-3.5" /> },
    { id: 'gantt', label: 'Gantt CPM & Bids', icon: <CalendarClock className="w-3.5 h-3.5" /> },
    { id: 'visl', label: 'EPA VISL & OSHA', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
    { id: 'audit_tracker', label: `Audit Tracker (${readiness.readinessPct}%)`, icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
    { id: 'tradeoff', label: 'Radar & Tornado', icon: <Scale className="w-3.5 h-3.5" /> },
    { id: 'plate_composer', label: '300-DPI Plate Composer', icon: <ImageIcon className="w-3.5 h-3.5" /> },
  ];

  const downloadAuditCsv = () => {
    const header = 'ID,Agency,Clause,Severity,Status,Updated,LinkedModule,Comment,Response';
    const rows = comments.map((c) =>
      [c.id, c.agency, c.clauseRef, c.severity, c.status, c.updatedDate, c.linkedModule, c.comment, c.response]
        .map((s) => `"${String(s).replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${site.code}_Agency_Comment_Response_Matrix.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Helper to render mini vector panel inside the Multi-Panel 300-DPI Plate Composer
  const renderPlateSubpanel = (panelId: PlatePanelId, x: number, y: number, w: number, h: number, letter: string) => {
    const meta = PLATE_PANEL_CATALOG.find((m) => m.id === panelId);
    const innerX = x + 16;
    const innerY = y + 32;
    const iw = w - 32;
    const ih = h - 48;

    return (
      <g key={`${panelId}-${letter}`}>
        <rect x={x} y={y} width={w} height={h} rx={4} fill="#ffffff" stroke="#cfc8bc" strokeWidth={1.1} />
        <text x={x + 12} y={y + 18} className="fill-[#18181b] text-[11px] font-mono font-bold">
          ({letter}) {meta?.title ?? panelId}
        </text>

        {panelId === 'liability_scurve' && (() => {
          const maxC = Math.max(1, ...liabRes.histogramBins.map((b) => b.count));
          const bw = iw / liabRes.histogramBins.length;
          const sPts = liabRes.histogramBins
            .map((b, i) => `${(innerX + (i + 0.5) * bw).toFixed(1)},${(innerY + ih - (b.cumPct / 100) * ih).toFixed(1)}`)
            .join(' ');
          return (
            <>
              {liabRes.histogramBins.map((b, i) => {
                const bh = (b.count / maxC) * (ih * 0.82);
                return (
                  <rect
                    key={i}
                    x={innerX + i * bw + 1.5}
                    y={innerY + ih - bh}
                    width={Math.max(4, bw - 3)}
                    height={bh}
                    fill={PUB_COLORS.prussian}
                    fillOpacity={0.35}
                  />
                );
              })}
              <polyline points={sPts} fill="none" stroke={PUB_COLORS.claret} strokeWidth={2} />
              <text x={innerX + iw} y={innerY + 12} textAnchor="end" className="fill-[#9f1d35] text-[9.5px] font-mono font-bold">
                P80 = {jurisdiction.currency} {Math.round(liabRes.p80K)}k · ARO NPV = {Math.round(liabRes.aroNpvP80K)}k
              </text>
            </>
          );
        })()}

        {panelId === 'tornado_npv' && (() => {
          const maxSwing = Math.max(10, ...tradeoffRes.tornadoRows.map((r) => Math.max(Math.abs(r.lowNpvDeltaK), Math.abs(r.highNpvDeltaK))));
          const midX = innerX + iw * 0.58;
          const halfW = iw * 0.36;
          const rowH = ih / tradeoffRes.tornadoRows.length;
          return (
            <>
              <line x1={midX} y1={innerY} x2={midX} y2={innerY + ih} stroke="#524d46" strokeWidth={1} />
              {tradeoffRes.tornadoRows.map((r, i) => {
                const ry = innerY + i * rowH + 4;
                const bh = Math.max(8, rowH - 8);
                const wLo = (Math.abs(r.lowNpvDeltaK) / maxSwing) * halfW;
                const wHi = (Math.abs(r.highNpvDeltaK) / maxSwing) * halfW;
                return (
                  <g key={r.parameter}>
                    <text x={innerX} y={ry + bh * 0.75} className="fill-[#524d46] text-[8.5px] font-mono">
                      {r.parameter.slice(0, 22)}
                    </text>
                    <rect x={midX - wLo} y={ry} width={wLo} height={bh} fill={PUB_COLORS.teal} fillOpacity={0.8} />
                    <rect x={midX} y={ry} width={wHi} height={bh} fill={PUB_COLORS.claret} fillOpacity={0.8} />
                  </g>
                );
              })}
            </>
          );
        })()}

        {panelId === 'remedy_radar' && (() => {
          const rcx = innerX + iw / 2;
          const rcy = innerY + ih / 2 + 4;
          const rad = Math.min(iw, ih) * 0.38;
          const axisLabels = ['Cost', 'Speed', 'Carbon', 'Eco', 'Audit'];
          const angleOf = (k: number) => -Math.PI / 2 + (k * 2 * Math.PI) / 5;
          return (
            <>
              {[0.33, 0.66, 1.0].map((s) => (
                <polygon
                  key={s}
                  points={axisLabels
                    .map((_, k) => `${(rcx + Math.cos(angleOf(k)) * rad * s).toFixed(1)},${(rcy + Math.sin(angleOf(k)) * rad * s).toFixed(1)}`)
                    .join(' ')}
                  fill="none"
                  stroke="#d6d0c4"
                />
              ))}
              {axisLabels.map((lbl, k) => (
                <text
                  key={lbl}
                  x={rcx + Math.cos(angleOf(k)) * (rad + 14)}
                  y={rcy + Math.sin(angleOf(k)) * (rad + 12)}
                  textAnchor="middle"
                  className="fill-[#524d46] text-[9px] font-mono font-bold"
                >
                  {lbl}
                </text>
              ))}
              {tradeoffRes.remedies.slice(0, 3).map((rem) => {
                const vals = [
                  rem.axes.costEfficiency,
                  rem.axes.speedToClosure,
                  rem.axes.lowCarbon,
                  rem.axes.ecologicalSafety,
                  rem.axes.auditCertainty,
                ];
                return (
                  <polygon
                    key={rem.id}
                    points={vals
                      .map((v, k) => `${(rcx + Math.cos(angleOf(k)) * rad * (v / 100)).toFixed(1)},${(rcy + Math.sin(angleOf(k)) * rad * (v / 100)).toFixed(1)}`)
                      .join(' ')}
                    fill={rem.color}
                    fillOpacity={0.14}
                    stroke={rem.color}
                    strokeWidth={1.7}
                  />
                );
              })}
            </>
          );
        })()}

        {(panelId === 'block_3d' || panelId === 'flow_2d' || panelId === 'voronoi_transect') && (() => {
          // Crisp stylized engineering diagram synced to active site & coupled metrics
          return (
            <>
              <rect x={innerX} y={innerY} width={iw} height={ih} fill="#f4f1ea" stroke="#d6d0c4" />
              {panelId === 'block_3d' && (
                <>
                  <polygon points={`${innerX + 28},${innerY + ih - 24} ${innerX + iw - 54},${innerY + ih - 12} ${innerX + iw - 24},${innerY + ih - 52} ${innerX + 58},${innerY + ih - 62}`} fill="#64748b" fillOpacity={0.75} />
                  <polygon points={`${innerX + 28},${innerY + ih - 58} ${innerX + iw - 54},${innerY + ih - 44} ${innerX + iw - 24},${innerY + ih - 84} ${innerX + 58},${innerY + ih - 94}`} fill="#e9d8a6" fillOpacity={0.85} stroke="#444" strokeWidth={0.7} />
                  <ellipse cx={innerX + iw * 0.48} cy={innerY + ih * 0.56} rx={iw * 0.28} ry={ih * 0.14} fill={PUB_COLORS.claret} fillOpacity={0.45} stroke="#7a1632" />
                  <text x={innerX + 8} y={innerY + 15} className="fill-[#18181b] text-[9.5px] font-mono">
                    Stratigraphic Block · {site.analyte} Plume Shell
                  </text>
                </>
              )}
              {panelId === 'flow_2d' && (
                <>
                  {[0.18, 0.34, 0.5, 0.66, 0.82].map((f, idx) => (
                    <line key={idx} x1={innerX + iw * f} y1={innerY} x2={innerX + iw * f} y2={innerY + ih} stroke={PUB_COLORS.prussian} strokeOpacity={0.45} strokeDasharray="3 2" />
                  ))}
                  <ellipse cx={innerX + iw * 0.42} cy={innerY + ih * 0.52} rx={iw * 0.3} ry={ih * 0.24} fill="#e09a52" fillOpacity={0.45} />
                  <ellipse cx={innerX + iw * 0.32} cy={innerY + ih * 0.52} rx={iw * 0.16} ry={ih * 0.14} fill={PUB_COLORS.claret} fillOpacity={0.65} />
                  <circle cx={innerX + iw * 0.66} cy={innerY + ih * 0.42} r={5} fill={PUB_COLORS.claret} stroke="#fff" />
                  <circle cx={innerX + iw * 0.66} cy={innerY + ih * 0.64} r={5} fill={PUB_COLORS.claret} stroke="#fff" />
                  <text x={innerX + 8} y={innerY + 15} className="fill-[#18181b] text-[9.5px] font-mono">
                    2D SOR Head + Capture: {coupledCapturePct ? `${coupledCapturePct.toFixed(1)}%` : '89.4%'}
                  </text>
                </>
              )}
              {panelId === 'voronoi_transect' && (
                <>
                  <line x1={innerX + iw * 0.35} y1={innerY} x2={innerX + iw * 0.38} y2={innerY + ih} stroke="#524d46" />
                  <line x1={innerX + iw * 0.68} y1={innerY} x2={innerX + iw * 0.64} y2={innerY + ih} stroke="#524d46" />
                  <line x1={innerX} y1={innerY + ih * 0.52} x2={innerX + iw} y2={innerY + ih * 0.48} stroke="#524d46" />
                  <line x1={innerX + 24} y1={innerY + 26} x2={innerX + iw - 24} y2={innerY + ih - 24} stroke={PUB_COLORS.claret} strokeWidth={2} strokeDasharray="5 3" />
                  <text x={innerX + 8} y={innerY + 15} className="fill-[#18181b] text-[9.5px] font-mono">
                    Voronoi Cells &amp; A–A′ Mass Transect
                  </text>
                </>
              )}
            </>
          );
        })()}
      </g>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Executive Closure Command Center"
    >
      <div className="w-full max-w-[1260px] max-h-[92vh] rounded-xl border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f8f5ef] dark:bg-[#141414] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#d6d0c4] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#18181b] flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
              Executive Closure Command Center · {site.code} · {jurisdiction.frameworkCode}
            </div>
            <h2 className="font-editorial text-lg font-bold text-[#18181b] dark:text-[#f3f1ec]">
              Liability Reserves, Critical Path Gantt, EPA VISL/OSHA, Audit Tracker &amp; 300-DPI Plate Composer
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md border border-[#cfc8bc] dark:border-[#333] text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white"
            aria-label="Close Executive Closure Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="px-5 py-2 border-b border-[#e2dcd2] dark:border-[#242424] flex flex-wrap items-center gap-1.5 bg-[#faf8f4] dark:bg-[#161616]">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === t.id
                  ? 'bg-[#9f1d35] text-white'
                  : 'text-[#524d46] dark:text-[#a8a298] hover:bg-[#e8e3dc] dark:hover:bg-[#242424]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* ================= TAB 1: ASTM E2137 LIABILITY RESERVE ================= */}
          {tab === 'liability' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] p-4 space-y-3 text-xs">
                  <div className="font-mono uppercase tracking-wider font-bold text-[#18181b] dark:text-[#f3f1ec]">
                    ARO Discounting &amp; Probabilistic Cost Lines (N = 2,000)
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#645f57] dark:text-[#9c968d]">Discount r_d (%)</span>
                      <input
                        type="number"
                        step="0.25"
                        value={liabParams.discountRatePct}
                        onChange={(e) => setLiabParams((p) => ({ ...p, discountRatePct: Number(e.target.value) || 0 }))}
                        className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#645f57] dark:text-[#9c968d]">Escalation g (%)</span>
                      <input
                        type="number"
                        step="0.25"
                        value={liabParams.escalationRatePct}
                        onChange={(e) => setLiabParams((p) => ({ ...p, escalationRatePct: Number(e.target.value) || 0 }))}
                        className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#645f57] dark:text-[#9c968d]">Booked ARO ($k)</span>
                      <input
                        type="number"
                        step="25"
                        value={liabParams.bookedReserveK}
                        onChange={(e) => setLiabParams((p) => ({ ...p, bookedReserveK: Number(e.target.value) || 0 }))}
                        className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5 max-h-60 overflow-y-auto pt-1">
                    {liabParams.lines.map((ln) => (
                      <div
                        key={ln.id}
                        className="p-2 rounded border border-[#e2dcd2] dark:border-[#2c2c2c] bg-[#faf8f4] dark:bg-[#141414] space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">{ln.label}</span>
                          <span className="font-mono text-[10px] text-[#645f57] dark:text-[#9c968d]">
                            Yr {ln.timingYears} · P={ln.probabilityPct}%
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          <input
                            type="number"
                            value={ln.lowK}
                            title="Low ($k)"
                            onChange={(e) =>
                              setLiabParams((p) => ({
                                ...p,
                                lines: p.lines.map((x) => (x.id === ln.id ? { ...x, lowK: Number(e.target.value) || 0 } : x)),
                              }))
                            }
                            className="px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#18181b] font-mono text-right"
                          />
                          <input
                            type="number"
                            value={ln.modeK}
                            title="Mode ($k)"
                            onChange={(e) =>
                              setLiabParams((p) => ({
                                ...p,
                                lines: p.lines.map((x) => (x.id === ln.id ? { ...x, modeK: Number(e.target.value) || 0 } : x)),
                              }))
                            }
                            className="px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#18181b] font-mono text-right font-semibold"
                          />
                          <input
                            type="number"
                            value={ln.highK}
                            title="High ($k)"
                            onChange={(e) =>
                              setLiabParams((p) => ({
                                ...p,
                                lines: p.lines.map((x) => (x.id === ln.id ? { ...x, highK: Number(e.target.value) || 0 } : x)),
                              }))
                            }
                            className="px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#18181b] font-mono text-right"
                          />
                          <input
                            type="number"
                            min={5}
                            max={100}
                            value={ln.probabilityPct}
                            title="Trigger Prob (%)"
                            onChange={(e) =>
                              setLiabParams((p) => ({
                                ...p,
                                lines: p.lines.map((x) =>
                                  x.id === ln.id ? { ...x, probabilityPct: Math.min(100, Math.max(5, Number(e.target.value) || 5)) } : x
                                ),
                              }))
                            }
                            className="px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#18181b] font-mono text-right"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {onPushLiabilityP80 && (
                    <button
                      type="button"
                      onClick={() =>
                        onPushLiabilityP80(liabRes.p80K, liabRes.aroNpvP80K, liabRes.adequacyStatus)
                      }
                      className="w-full py-2 px-3 rounded bg-[#0f766e] text-white font-semibold hover:opacity-90"
                    >
                      Couple P80 Reserve ({jurisdiction.currency} {Math.round(liabRes.aroNpvP80K)}k NPV) to Portfolio, Snapshots &amp; PE PDF
                    </button>
                  )}
                </div>

                <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] p-3.5">
                  <MathEquation
                    latex={String.raw`\text{ARO}_{\text{NPV}}^{(m)} = \sum_{j=1}^{K} \mathbb{I}_j^{(m)} \cdot C_j^{(m)} \left(\frac{1+g}{1+r_d}\right)^{t_j}, \qquad \text{Reserve}_{P80} = F_{\text{ARO}}^{-1}(0.80)`}
                    displayMode
                    equationNumber="(Eq. C.1)"
                  />
                </div>
              </div>

              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <FormulaInspectorCard
                    label="Expected (P50)"
                    value={`${jurisdiction.currency} ${Math.round(liabRes.p50K).toLocaleString()}k`}
                    sublabel="Median undiscounted escalated cost"
                    formulaExpr="C_{P50} = F_{C}^{-1}(0.50)"
                    inputs={[{ symbol: 'P10', label: 'P10 Optimistic', value: `${Math.round(liabRes.p10K)}k` }]}
                    sensitivityDriver="Source zone CapEx & disposal unit rate"
                    sourceModel="ASTM E2137 Monte Carlo"
                  />
                  <FormulaInspectorCard
                    label="P80 Reserve Target"
                    value={`${jurisdiction.currency} ${Math.round(liabRes.p80K).toLocaleString()}k`}
                    sublabel="80th percentile Monte Carlo"
                    valueClassName="text-[#b91c1c] dark:text-[#f87171]"
                    formulaExpr="C_{P80} = F_{C}^{-1}(0.80)"
                    inputs={[{ symbol: 'P90', label: 'P90 Tail', value: `${Math.round(liabRes.p90K)}k` }]}
                    sensitivityDriver="Off-site VI / rebound contingency probability"
                    sourceModel="ASTM E2137 Monte Carlo"
                  />
                  <FormulaInspectorCard
                    label="ARO NPV (P80)"
                    value={`${jurisdiction.currency} ${Math.round(liabRes.aroNpvP80K).toLocaleString()}k`}
                    sublabel="Discounted at r_d, escalated at g"
                    formulaExpr="\text{ARO}_{\text{NPV}} = \sum C_j \left(\frac{1+g}{1+r_d}\right)^{t_j}"
                    inputs={[{ symbol: 'NPV50', label: 'ARO NPV (P50)', value: `${Math.round(liabRes.aroNpvP50K)}k` }]}
                    sensitivityDriver="Credit-adjusted risk-free rate r_d & spend timing"
                    sourceModel="ASC 410-30 ARO Engine"
                  />
                  <FormulaInspectorCard
                    label="Reserve Adequacy"
                    value={liabRes.reserveGapVsP80K > 0 ? `-${Math.round(liabRes.reserveGapVsP80K)}k` : `+${Math.round(-liabRes.reserveGapVsP80K)}k`}
                    sublabel="Booked minus ARO NPV (P80)"
                    valueClassName={liabRes.reserveGapVsP80K <= 0 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}
                    formulaExpr="\Delta R = R_{\text{booked}} - \text{ARO}_{\text{NPV}}(P80)"
                    inputs={[{ symbol: 'Tier', label: 'ASC 410-30 Tier', value: liabRes.adequacyStatus }]}
                    sensitivityDriver="Booked reserve vs P80 discounted liability"
                    sourceModel="ASC 410-30 Audit Check"
                  />
                </div>

                <EditorialFigure
                  kicker="Figure C.1 · ASTM E2137 Reserve Distribution"
                  title="ASTM E2137 Probabilistic Cost-to-Closure Histogram & Cumulative S-Curve"
                  subtitle={`2,000 seeded triangular Monte Carlo draws. Top variance driver: ${liabRes.lineDrivers[0]?.label ?? 'Source CapEx'} (${liabRes.lineDrivers[0]?.varianceSharePct.toFixed(0) ?? 0}% of variance).`}
                  sourceNote={`Telluris CLM Liability Reserve Engine · ${site.name} (${jurisdiction.name})`}
                  methodNote={`ASTM E2137 Expected Value / Monte Carlo methodology; Receipt ${receipt}.`}
                  exportFilename={`telluris-e2137-liability-${site.id}`}
                  receipt={receipt}
                >
                  <svg viewBox="0 0 600 250" className="w-full h-auto">
                    {(() => {
                      const padL = 48;
                      const padR = 44;
                      const padT = 18;
                      const padB = 38;
                      const pw = 600 - padL - padR;
                      const ph = 250 - padT - padB;
                      const maxCnt = Math.max(1, ...liabRes.histogramBins.map((b) => b.count));
                      const bw = pw / liabRes.histogramBins.length;
                      const sPts = liabRes.histogramBins
                        .map((b, i) => `${(padL + (i + 0.5) * bw).toFixed(1)},${(padT + ph - (b.cumPct / 100) * ph).toFixed(1)}`)
                        .join(' ');
                      return (
                        <>
                          {liabRes.histogramBins.map((b, i) => {
                            const bh = (b.count / maxCnt) * (ph * 0.85);
                            return (
                              <g key={i}>
                                <rect
                                  x={padL + i * bw + 2}
                                  y={padT + ph - bh}
                                  width={Math.max(8, bw - 4)}
                                  height={bh}
                                  fill={PUB_COLORS.prussian}
                                  fillOpacity={0.38}
                                />
                                {i % 2 === 0 && (
                                  <text x={padL + (i + 0.5) * bw} y={padT + ph + 14} textAnchor="middle" className="fill-[#645f57] dark:fill-[#9c968d] text-[9px] font-mono">
                                    {b.label}
                                  </text>
                                )}
                              </g>
                            );
                          })}
                          <line x1={padL} y1={padT + ph * 0.2} x2={padL + pw} y2={padT + ph * 0.2} stroke={PUB_COLORS.claret} strokeDasharray="4 3" />
                          <text x={padL + pw - 4} y={padT + ph * 0.2 - 4} textAnchor="end" className="fill-[#9f1d35] text-[9.5px] font-mono font-bold">
                            P80 = {jurisdiction.currency} {Math.round(liabRes.p80K)}k
                          </text>
                          <polyline points={sPts} fill="none" stroke={PUB_COLORS.claret} strokeWidth={2.4} />
                          <line x1={padL} y1={padT} x2={padL} y2={padT + ph} stroke="#524d46" />
                          <line x1={padL} y1={padT + ph} x2={padL + pw} y2={padT + ph} stroke="#524d46" />
                          <text x={padL + pw / 2} y={242} textAnchor="middle" className="fill-[#524d46] dark:fill-[#a8a298] text-[10px] font-mono">
                            Escalated Cost-to-Closure ({jurisdiction.currency} $k) · Red Curve = Cumulative Probability (0–100%)
                          </text>
                        </>
                      );
                    })()}
                  </svg>
                </EditorialFigure>
              </div>
            </div>
          )}

          {/* ================= TAB 2: GANTT CRITICAL PATH & 3-BID LEVELING ================= */}
          {tab === 'gantt' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-4 rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] p-4 space-y-3 text-xs">
                  <div className="font-mono uppercase tracking-wider font-bold text-[#18181b] dark:text-[#f3f1ec]">
                    Permit Delay Stress &amp; Schedule Controls
                  </div>
                  <label className="block space-y-1">
                    <div className="flex justify-between font-mono text-[11px]">
                      <span>Agency Permit Delay Sensitivity</span>
                      <span className="text-[#9f1d35] dark:text-[#f87171]">+{permitDelayMo} mo</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={12}
                      step={1}
                      value={permitDelayMo}
                      onChange={(e) => setPermitDelayMo(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                      Monthly Site Carrying Cost ({jurisdiction.currency} $k/mo)
                    </span>
                    <input
                      type="number"
                      step={2}
                      value={monthlyCarryingCostK}
                      onChange={(e) => setMonthlyCarryingCostK(Math.max(1, Number(e.target.value) || 10))}
                      className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2 pt-1 font-mono">
                    <div className="p-2 rounded bg-[#faf8f4] dark:bg-[#141414] border border-[#e2dcd2] dark:border-[#2c2c2c]">
                      <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">Critical Path</div>
                      <div className="text-sm font-bold text-[#18181b] dark:text-[#f3f1ec]">{ganttRes.totalDurationMo} mo</div>
                    </div>
                    <div className="p-2 rounded bg-[#faf8f4] dark:bg-[#141414] border border-[#e2dcd2] dark:border-[#2c2c2c]">
                      <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">Delay Carrying Cost</div>
                      <div className="text-sm font-bold text-[#9f1d35] dark:text-[#f87171]">
                        +{jurisdiction.currency} {ganttRes.permitDelayCarryingCostK}k
                      </div>
                    </div>
                  </div>
                  {onPushScheduleMonths && (
                    <button
                      type="button"
                      onClick={() => onPushScheduleMonths(ganttRes.totalDurationMo, permitDelayMo)}
                      className="w-full py-2 px-3 rounded bg-[#0f766e] text-white font-semibold hover:opacity-90"
                    >
                      Couple Critical Path ({ganttRes.totalDurationMo} mo) to PE Calc Brief &amp; Command Home
                    </button>
                  )}
                  <MathEquation
                    latex={String.raw`\text{ES}_j = \max_{i \in \text{pred}(j)} \text{EF}_i, \qquad \text{TF}_j = \text{LS}_j - \text{ES}_j = 0 \iff j \in \text{CP}`}
                    displayMode
                    equationNumber="(Eq. C.2)"
                  />
                </div>

                <div className="lg:col-span-8">
                  <EditorialFigure
                    kicker="Figure C.2 · Critical Path Schedule"
                    title="Remediation Critical Path Method (CPM) Gantt Schedule"
                    subtitle={`Critical Path: ${ganttRes.criticalPathLabels.join(' → ')} (${ganttRes.totalDurationMo} months total including +${permitDelayMo} mo permit stress).`}
                    sourceNote={`Telluris CLM Schedule & Bid Leveling Engine · ${site.name}`}
                    methodNote={`Forward/backward DAG critical path algorithm; Receipt ${receipt}.`}
                    exportFilename={`telluris-cpm-gantt-${site.id}`}
                    receipt={receipt}
                  >
                    <svg viewBox="0 0 640 245" className="w-full h-auto">
                      {(() => {
                        const padL = 205;
                        const padR = 24;
                        const padT = 16;
                        const pw = 640 - padL - padR;
                        const rowH = 24;
                        const maxMo = Math.max(12, ganttRes.totalDurationMo);
                        return (
                          <>
                            {ganttRes.tasks.map((t, idx) => {
                              const y = padT + idx * rowH;
                              const x0 = padL + (t.es / maxMo) * pw;
                              const bw = Math.max(6, (t.effectiveDurationMo / maxMo) * pw);
                              return (
                                <g key={t.id}>
                                  <text x={padL - 8} y={y + 15} textAnchor="end" className="fill-[#18181b] dark:fill-[#f3f1ec] text-[10px] font-mono">
                                    {t.id} · {t.phase.slice(0, 26)}
                                  </text>
                                  <rect
                                    x={x0}
                                    y={y + 4}
                                    width={bw}
                                    height={14}
                                    rx={2}
                                    fill={t.isCritical ? PUB_COLORS.claret : PUB_COLORS.teal}
                                    fillOpacity={0.85}
                                  />
                                  <text x={x0 + bw + 4} y={y + 14} className="fill-[#524d46] dark:fill-[#a8a298] text-[9px] font-mono">
                                    {t.effectiveDurationMo}m {t.floatMo > 0 ? `(F=${t.floatMo}m)` : 'CP'}
                                  </text>
                                </g>
                              );
                            })}
                            <line x1={padL} y1={padT + ganttRes.tasks.length * rowH + 6} x2={padL + pw} y2={padT + ganttRes.tasks.length * rowH + 6} stroke="#524d46" />
                            <text x={padL + pw / 2} y={236} textAnchor="middle" className="fill-[#524d46] dark:fill-[#a8a298] text-[10px] font-mono">
                              Project Timeline (Months 0 to {maxMo}) · Crimson = Critical Path (Float = 0) · Teal = Non-Critical
                            </text>
                          </>
                        );
                      })()}
                    </svg>
                  </EditorialFigure>
                </div>
              </div>

              {/* 3-Bid Contractor Leveling Matrix */}
              <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-mono uppercase tracking-wider font-bold text-[#18181b] dark:text-[#f3f1ec]">
                    3-Bid Contractor Leveling Matrix (Automated Exclusion Plug-In + 60/40 Commercial/Technical Weighting)
                  </h3>
                  <span className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                    Engineer&apos;s Estimate: {jurisdiction.currency} {ganttRes.engineerTotalK.toLocaleString()}k
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#d6d0c4] dark:border-[#2e2e2e] text-left font-mono text-[10px] uppercase text-[#645f57] dark:text-[#9c968d]">
                        <th className="py-2 pr-3">Bidder</th>
                        <th className="py-2 px-2 text-right">Raw Bid ($k)</th>
                        <th className="py-2 px-2 text-right">Exclusion Plug ($k)</th>
                        <th className="py-2 px-2 text-right">Leveled Total ($k)</th>
                        <th className="py-2 px-2 text-right">vs. Eng. Est.</th>
                        <th className="py-2 px-2 text-right">Tech Score</th>
                        <th className="py-2 px-2 text-right">Weighted Score</th>
                        <th className="py-2 pl-2 text-right">Rank</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ganttRes.bidSummary.map((b, idx) => (
                        <tr key={b.bidder} className="border-b border-[#ebe6dc] dark:border-[#242424]">
                          <td className="py-2 pr-3 font-semibold text-[#18181b] dark:text-[#f3f1ec]">{b.bidder}</td>
                          <td className="py-2 px-2 text-right font-mono">{b.rawTotalK.toFixed(0)}k</td>
                          <td className="py-2 px-2 text-right font-mono text-[#9f1d35] dark:text-[#f87171]">
                            {b.plugInK > 0 ? `+${b.plugInK.toFixed(0)}k` : '—'}
                          </td>
                          <td className="py-2 px-2 text-right font-mono font-bold">{b.leveledTotalK.toFixed(0)}k</td>
                          <td className="py-2 px-2 text-right font-mono">
                            {b.varianceVsEngPct >= 0 ? `+${b.varianceVsEngPct.toFixed(1)}%` : `${b.varianceVsEngPct.toFixed(1)}%`}
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              min={40}
                              max={100}
                              value={techScores[idx]}
                              onChange={(e) => {
                                const val = Math.max(40, Math.min(100, Number(e.target.value) || 75));
                                setTechScores((prev) => {
                                  const next: [number, number, number] = [...prev] as [number, number, number];
                                  next[idx] = val;
                                  return next;
                                });
                              }}
                              className="w-14 px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono text-right"
                            />
                          </td>
                          <td className="py-2 px-2 text-right font-mono font-bold text-[#0f766e] dark:text-[#34d399]">
                            {b.weightedScore.toFixed(1)}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono font-bold">#{b.rank}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 3: US EPA VISL & OSHA TRENCH SAFETY ================= */}
          {tab === 'visl' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] p-4 space-y-3 text-xs">
                  <div className="font-mono uppercase tracking-wider font-bold text-[#18181b] dark:text-[#f3f1ec]">
                    US EPA VISL &amp; Trench Excavation Worker Exposure
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="col-span-2 space-y-1">
                      <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Volatile Contaminant</span>
                      <select
                        value={vislParams.chemicalId}
                        onChange={(e) => setVislParams((p) => ({ ...p, chemicalId: e.target.value }))}
                        className="w-full px-2 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                      >
                        {VISL_CHEMICALS.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} (CAS {c.cas}, H′={c.henryDimless})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Receptor Land Use</span>
                      <select
                        value={vislParams.scenario}
                        onChange={(e) =>
                          setVislParams((p) => ({ ...p, scenario: e.target.value as 'residential' | 'commercial' }))
                        }
                        className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                      >
                        <option value="residential">Residential (24h/350d)</option>
                        <option value="commercial">Commercial / Industrial</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Measured GW (µg/L)</span>
                      <input
                        type="number"
                        step="1"
                        value={vislParams.measuredGwUgL}
                        onChange={(e) => setVislParams((p) => ({ ...p, measuredGwUgL: Number(e.target.value) || 0 }))}
                        className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Sub-Slab Gas (µg/m³)</span>
                      <input
                        type="number"
                        step="10"
                        value={vislParams.measuredSubSlabUgM3}
                        onChange={(e) => setVislParams((p) => ({ ...p, measuredSubSlabUgM3: Number(e.target.value) || 0 }))}
                        className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Trench Blower (m³/min)</span>
                      <input
                        type="number"
                        step="2"
                        value={vislParams.forcedBlowerM3Min}
                        onChange={(e) => setVislParams((p) => ({ ...p, forcedBlowerM3Min: Math.max(0, Number(e.target.value) || 0) }))}
                        className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Trench Depth (m)</span>
                      <input
                        type="number"
                        step="0.2"
                        value={vislParams.trenchDepthM}
                        onChange={(e) => setVislParams((p) => ({ ...p, trenchDepthM: Math.max(1, Number(e.target.value) || 2) }))}
                        className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Ambient Wind (m/s)</span>
                      <input
                        type="number"
                        step="0.2"
                        value={vislParams.windSpeedMS}
                        onChange={(e) => setVislParams((p) => ({ ...p, windSpeedMS: Math.max(0.1, Number(e.target.value) || 0.5) }))}
                        className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                      />
                    </label>
                  </div>
                </div>

                <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] p-3.5">
                  <MathEquation
                    latex={String.raw`\text{VISL}_{\text{sg}} = \frac{C_{\text{ia}}}{\alpha_{\text{ss}}}, \qquad \text{VISL}_{\text{gw}} = \frac{C_{\text{ia}}}{1000\,\alpha_{\text{gw}} H'}, \qquad C_{\text{trench}} = \frac{E_{\text{floor}}}{Q_{\text{nat}} + Q_{\text{blower}}}`}
                    displayMode
                    equationNumber="(Eq. C.3)"
                  />
                </div>
              </div>

              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <FormulaInspectorCard
                    label="Indoor Air VISL"
                    value={`${vislRes.vislIndoorAirUgM3.toFixed(2)} µg/m³`}
                    sublabel={`Basis: ${vislRes.basis}`}
                    formulaExpr="C_{\text{ia}} = \min\left(\frac{\text{TR}}{\text{IUR}},\; \text{THQ}\cdot\text{RfC}\right)"
                    inputs={[{ symbol: 'TR/HQ', label: 'Target CR / HQ', value: '1e-6 / 1.0' }]}
                    sensitivityDriver="IUR vs RfC toxicity value & receptor exposure duration"
                    sourceModel="US EPA VISL Calculator"
                  />
                  <FormulaInspectorCard
                    label="Sub-Slab VISL"
                    value={`${vislRes.vislSubSlabUgM3.toFixed(1)} µg/m³`}
                    sublabel="Generic slab attenuation α_ss = 0.03"
                    valueClassName={vislRes.subSlabExceedanceRatio <= 1 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}
                    formulaExpr="\text{VISL}_{\text{sg}} = \frac{C_{\text{ia}}}{\alpha_{\text{ss}}}"
                    inputs={[{ symbol: 'Ratio', label: 'Site Ratio', value: `${vislRes.subSlabExceedanceRatio.toFixed(1)}×` }]}
                    sensitivityDriver="Slab attenuation factor α_ss"
                    sourceModel="US EPA VISL (2015 OSWER)"
                  />
                  <FormulaInspectorCard
                    label="Groundwater VISL"
                    value={`${vislRes.vislGroundwaterUgL.toFixed(2)} µg/L`}
                    sublabel="Henry's Law GW-to-IA screening"
                    valueClassName={vislRes.gwExceedanceRatio <= 1 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}
                    formulaExpr="\text{VISL}_{\text{gw}} = \frac{C_{\text{ia}}}{1000\,\alpha_{\text{gw}} H'}"
                    inputs={[{ symbol: 'Ratio', label: 'Site Ratio', value: `${vislRes.gwExceedanceRatio.toFixed(1)}×` }]}
                    sensitivityDriver="Dimensionless Henry's constant H' & α_gw"
                    sourceModel="US EPA VISL (2015 OSWER)"
                  />
                  <FormulaInspectorCard
                    label="Trench Breathing Zone"
                    value={`${vislRes.trenchConcPpm.toFixed(2)} ppm`}
                    sublabel="Steady-state trench box concentration"
                    valueClassName={vislRes.pelFractionPct < 50 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}
                    formulaExpr="C_{\text{ppm}} = C_{\text{mg/m}^3} \cdot \frac{24.45}{\text{MW}}"
                    inputs={[
                      { symbol: 'PEL', label: 'OSHA PEL', value: `${vislRes.chem.oshaPelPpm} ppm` },
                      { symbol: '%PEL', label: 'PEL Usage', value: `${vislRes.pelFractionPct.toFixed(1)}%` },
                    ]}
                    sensitivityDriver="Forced blower ventilation Q_blower & groundwater conc."
                    sourceModel="OSHA 29 CFR 1910.1000"
                  />
                  <FormulaInspectorCard
                    label="Required OSHA PPE"
                    value={vislRes.recommendedPpe.split(' ')[0] + ' ' + vislRes.recommendedPpe.split(' ')[1]}
                    sublabel={vislRes.recommendedPpe}
                    valueClassName={vislRes.recommendedPpe.startsWith('Level D') ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}
                    formulaExpr="Q_{\min} = \max\left(0,\; \frac{E_{\text{floor}}}{0.5\,C_{\text{PEL}}} - Q_{\text{nat}}\right)"
                    inputs={[{ symbol: 'Q_min', label: 'Min Safe Blower', value: `${vislRes.minRequiredBlowerM3Min.toFixed(1)} m³/min` }]}
                    sensitivityDriver="OSHA PEL/STEL & 10% LEL explosion threshold"
                    sourceModel="OSHA HAZWOPER 1910.120"
                  />
                  <FormulaInspectorCard
                    label="VISL Screening Verdict"
                    value={vislRes.vislStatus.split(' ')[0]}
                    sublabel={vislRes.vislStatus}
                    valueClassName={vislRes.vislStatus.startsWith('Pass') ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}
                    formulaExpr="\text{HQ}_{\text{VI}} = \max\left(\frac{C_{\text{gw}}}{\text{VISL}_{\text{gw}}},\; \frac{C_{\text{ss}}}{\text{VISL}_{\text{sg}}}\right)"
                    inputs={[{ symbol: '%LEL', label: 'Trench %LEL', value: `${vislRes.lelFractionPct.toFixed(3)}%` }]}
                    sensitivityDriver="Maximum of GW and sub-slab exceedance ratios"
                    sourceModel="US EPA OSWER VI Guide"
                  />
                </div>

                <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] p-4 space-y-2 text-xs">
                  <div className="font-mono uppercase tracking-wider font-bold text-[#18181b] dark:text-[#f3f1ec]">
                    US EPA VISL Multi-Chemical Quick Screening Table ({vislParams.scenario})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#d6d0c4] dark:border-[#2e2e2e] font-mono text-[10px] uppercase text-[#645f57] dark:text-[#9c968d]">
                          <th className="py-1.5 text-left">Analyte</th>
                          <th className="py-1.5 text-right">H′ (20°C)</th>
                          <th className="py-1.5 text-right">Indoor Air (µg/m³)</th>
                          <th className="py-1.5 text-right">Sub-Slab (µg/m³)</th>
                          <th className="py-1.5 text-right">GW VISL (µg/L)</th>
                          <th className="py-1.5 text-right">OSHA PEL (ppm)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {VISL_CHEMICALS.map((c) => {
                          const row = computeVislAndTrenchSafety({ ...vislParams, chemicalId: c.id });
                          return (
                            <tr
                              key={c.id}
                              onClick={() => setVislParams((p) => ({ ...p, chemicalId: c.id }))}
                              className={`border-b border-[#ebe6dc] dark:border-[#242424] cursor-pointer ${
                                c.id === vislParams.chemicalId ? 'bg-[#f4f1ea] dark:bg-[#222] font-semibold' : ''
                              }`}
                            >
                              <td className="py-1.5">{c.name}</td>
                              <td className="py-1.5 text-right font-mono">{c.henryDimless.toFixed(3)}</td>
                              <td className="py-1.5 text-right font-mono">{row.vislIndoorAirUgM3.toFixed(2)}</td>
                              <td className="py-1.5 text-right font-mono">{row.vislSubSlabUgM3.toFixed(1)}</td>
                              <td className="py-1.5 text-right font-mono text-[#0f766e] dark:text-[#34d399]">
                                {row.vislGroundwaterUgL.toFixed(2)}
                              </td>
                              <td className="py-1.5 text-right font-mono">{c.oshaPelPpm}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 4: AGENCY COMMENT-RESPONSE & AUDIT TRACKER ================= */}
          {tab === 'audit_tracker' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div>
                    <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">Closure Readiness</div>
                    <div className="font-mono text-lg font-bold text-[#0f766e] dark:text-[#34d399]">{readiness.readinessPct}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">Resolved / Total</div>
                    <div className="font-mono text-lg font-bold text-[#18181b] dark:text-[#f3f1ec]">
                      {readiness.resolvedOrVerified}/{readiness.total}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">Open Mandatory</div>
                    <div className={`font-mono text-lg font-bold ${readiness.openMandatory > 0 ? 'text-[#9f1d35] dark:text-[#f87171]' : 'text-[#0f766e] dark:text-[#34d399]'}`}>
                      {readiness.openMandatory}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={downloadAuditCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#111] text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> Export Comment-Response CSV
                </button>
              </div>

              {/* Add new agency comment */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2 p-3 rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] text-xs">
                <input
                  type="text"
                  value={newAgency}
                  onChange={(e) => setNewAgency(e.target.value)}
                  placeholder="Agency / Auditor"
                  className="md:col-span-2 px-2 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                />
                <input
                  type="text"
                  value={newClause}
                  onChange={(e) => setNewClause(e.target.value)}
                  placeholder="Clause Ref"
                  className="md:col-span-2 px-2 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                />
                <select
                  value={newSeverity}
                  onChange={(e) => setNewSeverity(e.target.value as AuditCommentSeverity)}
                  className="md:col-span-2 px-2 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                >
                  <option value="Mandatory">Mandatory</option>
                  <option value="Technical">Technical</option>
                  <option value="Editorial">Editorial</option>
                </select>
                <input
                  type="text"
                  value={newCommentText}
                  onChange={(e) => setNewCommentText(e.target.value)}
                  placeholder="Enter statutory review comment or closure condition..."
                  className="md:col-span-4 px-2 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCommentText.trim()) return;
                    setComments((prev) => [
                      {
                        id: `ac-${Date.now().toString(36)}`,
                        agency: newAgency.trim() || jurisdiction.shortName,
                        clauseRef: newClause.trim() || 'Clause',
                        severity: newSeverity,
                        comment: newCommentText.trim(),
                        response: '',
                        linkedModule: 'Telluris Workbench',
                        status: 'Open',
                        updatedDate: new Date().toISOString().slice(0, 10),
                      },
                      ...prev,
                    ]);
                    setNewCommentText('');
                  }}
                  className="md:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded bg-[#0f766e] text-white font-semibold hover:opacity-90"
                >
                  <Plus className="w-3.5 h-3.5" /> Log Comment
                </button>
              </div>

              <div className="space-y-2.5">
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className="p-3.5 rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <span className="font-bold text-[#18181b] dark:text-[#f3f1ec]">{c.agency}</span>
                        <span className="text-[#645f57] dark:text-[#9c968d]">{c.clauseRef}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-semibold ${
                            c.severity === 'Mandatory'
                              ? 'bg-[#9f1d35]/15 text-[#9f1d35] dark:text-[#f87171]'
                              : 'bg-[#1d4e89]/15 text-[#1d4e89] dark:text-[#93c5fd]'
                          }`}
                        >
                          {c.severity}
                        </span>
                        <span className="text-[#0f766e] dark:text-[#34d399]">Evidence: {c.linkedModule}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={c.status}
                          onChange={(e) =>
                            setComments((prev) =>
                              prev.map((x) =>
                                x.id === c.id
                                  ? {
                                      ...x,
                                      status: e.target.value as AuditCommentStatus,
                                      updatedDate: new Date().toISOString().slice(0, 10),
                                    }
                                  : x
                              )
                            )
                          }
                          className="px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono text-[11px]"
                        >
                          <option value="Open">Open</option>
                          <option value="Drafted">Drafted</option>
                          <option value="Resolved">Resolved</option>
                          <option value="Verified">Verified</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setComments((prev) => prev.filter((x) => x.id !== c.id))}
                          className="text-[#8c867e] hover:text-[#b91c1c]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-[#18181b] dark:text-[#f3f1ec] font-medium">{c.comment}</p>
                    <textarea
                      rows={2}
                      value={c.response}
                      onChange={(e) =>
                        setComments((prev) =>
                          prev.map((x) => (x.id === c.id ? { ...x, response: e.target.value } : x))
                        )
                      }
                      placeholder="Draft formal engineering response referencing deterministic calculation receipt..."
                      className="w-full px-2.5 py-1.5 rounded border border-[#e2dcd2] dark:border-[#2e2e2e] bg-[#faf8f4] dark:bg-[#121212] text-[#524d46] dark:text-[#d6d3ce]"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= TAB 5: MULTI-REMEDY RADAR & TORNADO SENSITIVITY ================= */}
          {tab === 'tradeoff' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] p-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  {(
                    [
                      ['cost', 'Cost/NPV'],
                      ['speed', 'Speed'],
                      ['carbon', 'GSR Carbon'],
                      ['eco', 'Ecological'],
                      ['certainty', 'Audit Certainty'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <label key={k} className="flex items-center gap-1.5 font-mono">
                      <span className="text-[#645f57] dark:text-[#9c968d]">{lbl}:</span>
                      <input
                        type="range"
                        min={5}
                        max={50}
                        value={weights[k]}
                        onChange={(e) => setWeights((w) => ({ ...w, [k]: Number(e.target.value) }))}
                        className="w-16"
                      />
                      <span className="w-6 text-right">{weights[k]}</span>
                    </label>
                  ))}
                </div>
                <div className="font-mono font-bold text-[#0f766e] dark:text-[#34d399]">
                  Top Ranked Remedy: {tradeoffRes.winner.name} ({tradeoffRes.winner.compositeScore.toFixed(1)}/100)
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <EditorialFigure
                  kicker="Figure C.3a · Multi-Criteria Remedy Trade-Off"
                  title="5-Remedy Multi-Criteria Trade-Off Radar"
                  subtitle="Normalized 0–100 performance scores (outer rim = optimal) across Lifecycle Cost, Time-to-MCL, Low Carbon, Ecological Protection, and Audit Certainty."
                  sourceNote={`Telluris CLM Feasibility MCDA Studio · ${site.name}`}
                  methodNote={`Weighted MCDA normalization across 5 canonical remedies; Receipt ${receipt}.`}
                  exportFilename={`telluris-remedy-radar-${site.id}`}
                  receipt={receipt}
                >
                  <svg viewBox="0 0 420 310" className="w-full h-auto">
                    {(() => {
                      const cx = 210;
                      const cy = 150;
                      const rad = 104;
                      const labels = ['Cost Efficiency', 'Speed to MCL', 'Low Carbon', 'Eco Safety', 'Audit Certainty'];
                      const ang = (k: number) => -Math.PI / 2 + (k * 2 * Math.PI) / 5;
                      return (
                        <>
                          {[0.25, 0.5, 0.75, 1].map((r) => (
                            <polygon
                              key={r}
                              points={labels
                                .map((_, k) => `${(cx + Math.cos(ang(k)) * rad * r).toFixed(1)},${(cy + Math.sin(ang(k)) * rad * r).toFixed(1)}`)
                                .join(' ')}
                              fill="none"
                              stroke="#d6d0c4"
                            />
                          ))}
                          {labels.map((lbl, k) => (
                            <g key={lbl}>
                              <line x1={cx} y1={cy} x2={cx + Math.cos(ang(k)) * rad} y2={cy + Math.sin(ang(k)) * rad} stroke="#e2dcd2" />
                              <text
                                x={cx + Math.cos(ang(k)) * (rad + 18)}
                                y={cy + Math.sin(ang(k)) * (rad + 15)}
                                textAnchor="middle"
                                className="fill-[#524d46] dark:fill-[#a8a298] text-[9.5px] font-mono font-bold"
                              >
                                {lbl}
                              </text>
                            </g>
                          ))}
                          {tradeoffRes.remedies.map((rem) => {
                            const vals = [
                              rem.axes.costEfficiency,
                              rem.axes.speedToClosure,
                              rem.axes.lowCarbon,
                              rem.axes.ecologicalSafety,
                              rem.axes.auditCertainty,
                            ];
                            return (
                              <polygon
                                key={rem.id}
                                points={vals
                                  .map((v, k) => `${(cx + Math.cos(ang(k)) * rad * (v / 100)).toFixed(1)},${(cy + Math.sin(ang(k)) * rad * (v / 100)).toFixed(1)}`)
                                  .join(' ')}
                                fill={rem.color}
                                fillOpacity={rem.id === tradeoffRes.winner.id ? 0.22 : 0.08}
                                stroke={rem.color}
                                strokeWidth={rem.id === tradeoffRes.winner.id ? 2.5 : 1.3}
                              />
                            );
                          })}
                          {/* Legend */}
                          <g transform="translate(16, 294)">
                            {tradeoffRes.remedies.map((rem, idx) => (
                              <g key={rem.id} transform={`translate(${idx * 80}, 0)`}>
                                <rect x={0} y={-8} width={8} height={8} fill={rem.color} />
                                <text x={11} y={0} className="fill-[#524d46] dark:fill-[#a8a298] text-[8.5px] font-mono">
                                  {rem.name.split(' ')[0]}
                                </text>
                              </g>
                            ))}
                          </g>
                        </>
                      );
                    })()}
                  </svg>
                </EditorialFigure>

                <EditorialFigure
                  kicker="Figure C.3b · NPV Sensitivity Analysis"
                  title="One-Way NPV Sensitivity Tornado Chart (±25% Drivers)"
                  subtitle={`Deterministic Lifecycle NPV swing around ${tradeoffRes.winner.name} baseline (${jurisdiction.currency} ${Math.round(tradeoffRes.baseNpvK)}k).`}
                  sourceNote={`Telluris CLM Feasibility Tornado Studio · ${site.name}`}
                  methodNote={`Ceteris paribus ±25% parameter perturbation tornado; Receipt ${receipt}.`}
                  exportFilename={`telluris-npv-tornado-${site.id}`}
                  receipt={receipt}
                >
                  <svg viewBox="0 0 460 310" className="w-full h-auto">
                    {(() => {
                      const padL = 188;
                      const padR = 26;
                      const padT = 24;
                      const ph = 235;
                      const midX = padL + (460 - padL - padR) / 2;
                      const halfW = (460 - padL - padR) / 2 - 12;
                      const maxD = Math.max(
                        10,
                        ...tradeoffRes.tornadoRows.map((r) => Math.max(Math.abs(r.lowNpvDeltaK), Math.abs(r.highNpvDeltaK)))
                      );
                      const rowH = ph / tradeoffRes.tornadoRows.length;
                      return (
                        <>
                          <line x1={midX} y1={padT} x2={midX} y2={padT + ph} stroke="#524d46" strokeWidth={1.3} />
                          {tradeoffRes.tornadoRows.map((r, i) => {
                            const y = padT + i * rowH + 6;
                            const bh = Math.max(16, rowH - 14);
                            const wNeg = (Math.abs(Math.min(0, r.lowNpvDeltaK, r.highNpvDeltaK)) / maxD) * halfW;
                            const wPos = (Math.max(0, r.lowNpvDeltaK, r.highNpvDeltaK) / maxD) * halfW;
                            return (
                              <g key={r.parameter}>
                                <text x={padL - 8} y={y + bh * 0.7} textAnchor="end" className="fill-[#18181b] dark:fill-[#f3f1ec] text-[9.5px] font-mono">
                                  {r.parameter.slice(0, 28)}
                                </text>
                                <rect x={midX - wNeg} y={y} width={wNeg} height={bh} rx={2} fill={PUB_COLORS.teal} fillOpacity={0.85} />
                                <rect x={midX} y={y} width={wPos} height={bh} rx={2} fill={PUB_COLORS.claret} fillOpacity={0.85} />
                                <text x={midX - wNeg - 3} y={y + bh * 0.7} textAnchor="end" className="fill-[#0f766e] dark:fill-[#34d399] text-[8.5px] font-mono">
                                  -{Math.round(Math.abs(Math.min(0, r.lowNpvDeltaK, r.highNpvDeltaK)))}k
                                </text>
                                <text x={midX + wPos + 3} y={y + bh * 0.7} className="fill-[#9f1d35] dark:fill-[#f87171] text-[8.5px] font-mono">
                                  +{Math.round(Math.max(0, r.lowNpvDeltaK, r.highNpvDeltaK))}k
                                </text>
                              </g>
                            );
                          })}
                          <text x={midX} y={290} textAnchor="middle" className="fill-[#524d46] dark:fill-[#a8a298] text-[9.5px] font-mono">
                            Lifecycle NPV Swing ({jurisdiction.currency} $k) · Teal = Savings (-25%) · Crimson = Overrun (+25%)
                          </text>
                        </>
                      );
                    })()}
                  </svg>
                </EditorialFigure>
              </div>
            </div>
          )}

          {/* ================= TAB 6: MULTI-PANEL 300-DPI PUBLICATION FIGURE COMPOSER ================= */}
          {tab === 'plate_composer' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono uppercase font-bold text-[#18181b] dark:text-[#f3f1ec]">Layout:</span>
                    {(['2x2', '1x2'] as const).map((ly) => (
                      <button
                        key={ly}
                        type="button"
                        onClick={() => setPlateLayout(ly)}
                        className={`px-2.5 py-1 rounded font-mono font-semibold border ${
                          plateLayout === ly
                            ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#111] border-[#18181b]'
                            : 'border-[#cfc8bc] dark:border-[#333]'
                        }`}
                      >
                        {ly === '2x2' ? '2×2 Journal Plate (4 Panels)' : '1×2 Side-by-Side (2 Panels)'}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        plateSvgRef.current &&
                        exportSvgElementToFile(plateSvgRef.current, `${site.code}_Publication_Plate`, 'svg')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#222] font-semibold hover:border-[#0f766e]"
                    >
                      <Download className="w-3.5 h-3.5" /> Download Vector SVG
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        plateSvgRef.current &&
                        exportSvgElementToFile(plateSvgRef.current, `${site.code}_Publication_Plate`, 'png300')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#9f1d35] text-white font-semibold hover:opacity-90"
                    >
                      <Download className="w-3.5 h-3.5" /> Export 300-DPI PNG
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                  <input
                    type="text"
                    value={plateTitle}
                    onChange={(e) => setPlateTitle(e.target.value)}
                    className="md:col-span-6 px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-semibold"
                  />
                  <div className="md:col-span-6 flex flex-wrap gap-1.5">
                    {PLATE_PANEL_CATALOG.map((pm) => {
                      const active = selectedPanels.includes(pm.id);
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => {
                            setSelectedPanels((prev) => {
                              if (prev.includes(pm.id)) {
                                return prev.length > 2 ? prev.filter((x) => x !== pm.id) : prev;
                              }
                              return [...prev.slice(0, 3), pm.id];
                            });
                          }}
                          className={`px-2 py-1 rounded text-[11px] font-mono border ${
                            active
                              ? 'bg-[#0f766e] text-white border-[#0f766e]'
                              : 'border-[#cfc8bc] dark:border-[#333] text-[#524d46] dark:text-[#a8a298]'
                          }`}
                        >
                          {pm.title.split(' ').slice(0, 3).join(' ')}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Composed Multi-Panel Publication SVG */}
              <div className="rounded-lg border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#faf8f4] p-3 overflow-x-auto">
                <svg
                  ref={plateSvgRef}
                  viewBox={plateLayout === '2x2' ? '0 0 960 640' : '0 0 960 365'}
                  className="w-full h-auto bg-[#faf8f4]"
                >
                  <rect x={0} y={0} width={960} height={plateLayout === '2x2' ? 640 : 365} fill="#faf8f4" />
                  <text x={24} y={28} className="fill-[#18181b] text-[15px] font-bold" style={{ fontFamily: 'Georgia, serif' }}>
                    {plateTitle}
                  </text>
                  <text x={936} y={28} textAnchor="end" className="fill-[#645f57] text-[10px] font-mono">
                    {jurisdiction.frameworkCode} · {receipt}
                  </text>

                  {activePanels.map((pid, idx) => {
                    const col = idx % 2;
                    const row = Math.floor(idx / 2);
                    const px = 24 + col * 462;
                    const py = 44 + row * 274;
                    return renderPlateSubpanel(pid, px, py, 450, 260, ['a', 'b', 'c', 'd'][idx]);
                  })}

                  {/* Scale bar, North Arrow & Publication Caption */}
                  {(() => {
                    const footY = plateLayout === '2x2' ? 608 : 332;
                    return (
                      <g>
                        <line x1={24} y1={footY - 8} x2={936} y2={footY - 8} stroke="#d6d0c4" />
                        <text x={24} y={footY + 8} className="fill-[#524d46] text-[9.5px] font-mono">
                          {plateCaption.slice(0, 128)}
                        </text>
                        <line x1={820} y1={footY + 5} x2={890} y2={footY + 5} stroke="#18181b" strokeWidth={2} />
                        <text x={855} y={footY + 17} textAnchor="middle" className="fill-[#18181b] text-[8.5px] font-mono">
                          Scale: 100 m
                        </text>
                        <text x={922} y={footY + 12} textAnchor="middle" className="fill-[#18181b] text-[11px] font-mono font-bold">
                          N ↑
                        </text>
                      </g>
                    );
                  })()}
                </svg>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

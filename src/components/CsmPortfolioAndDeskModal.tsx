import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  FlaskConical,
  GitCompare,
  Layers,
  PieChart,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { BenchmarkSite, BenchmarkSiteId, JurisdictionId, RegulatoryRuleGraph } from '../data/benchmarks';
import type { ActiveModuleId } from '../utils/reproducibility';
import {
  CHEMICAL_PROPERTIES_DB,
  computePortfolioCapitalAllocation,
  computeRetardationFactor,
  deleteProjectSnapshot,
  downloadPortfolioBoardPackPdf,
  downloadSnapshotsArchiveZip,
  getDefaultCsmDiagram,
  loadProjectSnapshots,
  saveProjectSnapshot,
  type CsmDiagramState,
  type CsmElementKind,
  type ProjectSnapshot,
} from '../models/portfolioCsmAndSnapshots';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { MathEquation } from './MathEquation';

export type VisualDeskTab = 'csm' | 'portfolio' | 'chem_desk' | 'snapshots';

interface CsmPortfolioAndDeskModalProps {
  open: boolean;
  initialTab?: VisualDeskTab;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  allSites: BenchmarkSite[];
  activeModule: ActiveModuleId;
  receipt: string;
  directCost: number;
  cvar95: number;
  coupledK_mDay: number | null;
  coupledProuclUcl: number | null;
  coupledBoqExtrasCount: number;
  coupledGradientI?: number | null;
  coupledBearingDeg?: number | null;
  coupledGsrTco2e?: number | null;
  coupledLtmoSavings?: number | null;
  coupledCapturePct?: number | null;
  coupledMassDischargeGDay?: number | null;
  coupledLiabilityP80K?: number | null;
  coupledScheduleMo?: number | null;
  onSelectSite?: (siteId: BenchmarkSiteId) => void;
  onRestoreSnapshotContext?: (siteId: BenchmarkSiteId, jurId: JurisdictionId, mod: ActiveModuleId) => void;
}

export const CsmPortfolioAndDeskModal: React.FC<CsmPortfolioAndDeskModalProps> = ({
  open,
  initialTab = 'csm',
  onClose,
  site,
  jurisdiction,
  allSites,
  activeModule,
  receipt,
  directCost,
  cvar95,
  coupledK_mDay,
  coupledProuclUcl,
  coupledBoqExtrasCount,
  coupledGradientI = null,
  coupledBearingDeg = null,
  coupledGsrTco2e = null,
  coupledLtmoSavings = null,
  coupledCapturePct = null,
  coupledMassDischargeGDay = null,
  coupledLiabilityP80K = null,
  coupledScheduleMo = null,
  onSelectSite,
  onRestoreSnapshotContext,
}) => {
  const [activeTab, setActiveTab] = useState<VisualDeskTab>(initialTab);
  const [csm, setCsm] = useState<CsmDiagramState>(() => getDefaultCsmDiagram(site));
  const [selectedElId, setSelectedElId] = useState<string>('src-1');

  // Portfolio state
  const [capitalBudget, setCapitalBudget] = useState(1450000);
  const [hoverPortIdx, setHoverPortIdx] = useState<number | null>(null);

  // Chemical Desk & Unit Converter state
  const [chemQuery, setChemQuery] = useState('');
  const [selectedChemId, setSelectedChemId] = useState('tce');
  const [foc, setFoc] = useState(0.005);
  const [rhoB, setRhoB] = useState(1.65);
  const [porosity, setPorosity] = useState(0.32);
  const [kValMDay, setKValMDay] = useState(4.5);
  const [concUgL, setConcUgL] = useState(25);
  const [flowM3Day, setFlowM3Day] = useState(120);
  const [vacKPa, setVacKPa] = useState(12);

  // Offline Snapshots state
  const [snapshots, setSnapshots] = useState<ProjectSnapshot[]>(() => loadProjectSnapshots());
  const [snapLabel, setSnapLabel] = useState('');
  const [snapNotes, setSnapNotes] = useState('');
  const [diffAId, setDiffAId] = useState<string>('');
  const [diffBId, setDiffBId] = useState<string>('');

  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open && initialTab) setActiveTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    setCsm(getDefaultCsmDiagram(site));
    setSelectedElId('src-1');
  }, [site]);

  const portfolio = useMemo(
    () => computePortfolioCapitalAllocation(allSites, jurisdiction, capitalBudget),
    [allSites, jurisdiction, capitalBudget]
  );

  const selectedChem = useMemo(
    () => CHEMICAL_PROPERTIES_DB.find((c) => c.id === selectedChemId) ?? CHEMICAL_PROPERTIES_DB[0],
    [selectedChemId]
  );
  const filteredChems = useMemo(() => {
    const q = chemQuery.trim().toLowerCase();
    if (!q) return CHEMICAL_PROPERTIES_DB;
    return CHEMICAL_PROPERTIES_DB.filter(
      (c) => c.name.toLowerCase().includes(q) || c.family.toLowerCase().includes(q) || c.cas.includes(q)
    );
  }, [chemQuery]);
  const retard = useMemo(
    () => computeRetardationFactor(selectedChem.kocLKg, foc, rhoB, porosity),
    [selectedChem.kocLKg, foc, rhoB, porosity]
  );

  if (!open) return null;

  const cur = jurisdiction.currency;
  const flash = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg((c) => (c === msg ? null : c)), 3200);
  };

  const tabs: { id: VisualDeskTab; label: string; icon: React.ReactNode }[] = [
    { id: 'csm', label: '2D CSM Diagram Builder', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'portfolio', label: 'Portfolio Risk & Capital', icon: <PieChart className="w-3.5 h-3.5" /> },
    { id: 'chem_desk', label: 'Chem & Unit Converter', icon: <FlaskConical className="w-3.5 h-3.5" /> },
    { id: 'snapshots', label: `Offline Snapshots (${snapshots.length})`, icon: <Archive className="w-3.5 h-3.5" /> },
  ];

  const selectedEl = csm.elements.find((e) => e.id === selectedElId) ?? csm.elements[0];
  const snapA = snapshots.find((s) => s.id === diffAId) ?? snapshots[0];
  const snapB = snapshots.find((s) => s.id === diffBId) ?? snapshots[1];

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-6xl max-h-[92vh] bg-[#f4f1ea] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#18181b] text-[#f3f1ec] flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#d6b16a]">
              Visual CSM Craft, Portfolio Capital Allocation, Chemical Reference &amp; Offline Archive
            </div>
            <h2 className="font-editorial text-lg font-bold">
              2D CSM Builder, Multi-Site Capital Matrix, Chem Desk &amp; Versioned Snapshots
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-white/10 text-[#d6d2c9]"
            aria-label="Close studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="px-5 py-2.5 bg-[#ece7de] dark:bg-[#1a1a1a] border-b border-[#cfc8bc] dark:border-[#2a2a2a] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                  activeTab === t.id
                    ? 'bg-[#1d4e89] text-white'
                    : 'bg-[#faf8f4] dark:bg-[#222] text-[#3f3a34] dark:text-[#d6d2c9] border border-[#cfc8bc] dark:border-[#333] hover:border-[#1d4e89]'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
          {statusMsg && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#eef5f3] dark:bg-[#11221e] text-[#0f766e] dark:text-[#34d399] text-xs font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {statusMsg}
            </div>
          )}
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* ================================================================= */}
          {/* TAB 1: INTERACTIVE 2D CONCEPTUAL SITE MODEL (CSM) BUILDER         */}
          {/* ================================================================= */}
          {activeTab === 'csm' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-4 space-y-3 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 text-xs">
                <div className="flex items-center justify-between border-b border-[#e2dcd2] dark:border-[#2a2a2a] pb-2">
                  <span className="font-bold uppercase tracking-wider text-[11px]">Stratigraphy &amp; Plume</span>
                  <button
                    type="button"
                    onClick={() => setCsm(getDefaultCsmDiagram(site))}
                    className="inline-flex items-center gap-1 text-[11px] text-[#1d4e89] hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>

                <label className="block">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span>Water Table Depth</span>
                    <strong>{csm.waterTableDepthM.toFixed(1)} m bgl</strong>
                  </div>
                  <input
                    type="range"
                    min={1.2}
                    max={7.5}
                    step={0.2}
                    value={csm.waterTableDepthM}
                    onChange={(e) => setCsm((p) => ({ ...p, waterTableDepthM: Number(e.target.value) }))}
                    className="w-full accent-[#1d4e89]"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span>Aquitard Top Depth</span>
                    <strong>{csm.aquitardTopM.toFixed(1)} m bgl</strong>
                  </div>
                  <input
                    type="range"
                    min={6.0}
                    max={12.0}
                    step={0.2}
                    value={csm.aquitardTopM}
                    onChange={(e) => setCsm((p) => ({ ...p, aquitardTopM: Number(e.target.value) }))}
                    className="w-full accent-[#8a5a00]"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span>Dissolved Plume Extent</span>
                    <strong>{csm.plumeLengthPct}% transect</strong>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={85}
                    step={2}
                    value={csm.plumeLengthPct}
                    onChange={(e) => setCsm((p) => ({ ...p, plumeLengthPct: Number(e.target.value) }))}
                    className="w-full accent-[#9f1d35]"
                  />
                </label>

                <label className="flex items-center justify-between py-1">
                  <span className="font-medium">Show Vadose Vapor Plume</span>
                  <input
                    type="checkbox"
                    checked={csm.vaporPlumeActive}
                    onChange={(e) => setCsm((p) => ({ ...p, vaporPlumeActive: e.target.checked }))}
                    className="accent-[#9f1d35]"
                  />
                </label>

                <div className="border-t border-[#e2dcd2] dark:border-[#2a2a2a] pt-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold uppercase tracking-wider text-[11px]">CSM Features</span>
                    <button
                      type="button"
                      onClick={() => {
                        const id = `el-${Date.now().toString(36)}`;
                        setCsm((p) => ({
                          ...p,
                          elements: [
                            ...p.elements,
                            { id, kind: 'well' as CsmElementKind, label: `MW-0${p.elements.length}`, xPct: 50, depthM: 7.0, active: true },
                          ],
                        }));
                        setSelectedElId(id);
                      }}
                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0f766e] hover:underline"
                    >
                      <Plus className="w-3 h-3" /> Add Well
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {csm.elements.map((el) => (
                      <button
                        key={el.id}
                        type="button"
                        onClick={() => setSelectedElId(el.id)}
                        className={`px-2 py-1 rounded text-[10px] font-semibold border ${
                          selectedEl?.id === el.id
                            ? 'bg-[#18181b] text-white border-[#18181b]'
                            : 'bg-[#f4f1ea] dark:bg-[#222] border-[#cfc8bc] dark:border-[#333]'
                        }`}
                      >
                        {el.label}
                      </button>
                    ))}
                  </div>

                  {selectedEl && (
                    <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#202020] space-y-2">
                      <input
                        type="text"
                        value={selectedEl.label}
                        onChange={(e) =>
                          setCsm((p) => ({
                            ...p,
                            elements: p.elements.map((el) =>
                              el.id === selectedEl.id ? { ...el, label: e.target.value } : el
                            ),
                          }))
                        }
                        className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#161616] text-xs font-semibold"
                      />
                      <label className="block">
                        <div className="flex justify-between font-mono text-[10px]">
                          <span>Horizontal Position (X)</span>
                          <strong>{selectedEl.xPct}%</strong>
                        </div>
                        <input
                          type="range"
                          min={8}
                          max={92}
                          value={selectedEl.xPct}
                          onChange={(e) =>
                            setCsm((p) => ({
                              ...p,
                              elements: p.elements.map((el) =>
                                el.id === selectedEl.id ? { ...el, xPct: Number(e.target.value) } : el
                              ),
                            }))
                          }
                          className="w-full accent-[#1d4e89]"
                        />
                      </label>
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-1.5 text-[11px]">
                          <input
                            type="checkbox"
                            checked={selectedEl.active}
                            onChange={(e) =>
                              setCsm((p) => ({
                                ...p,
                                elements: p.elements.map((el) =>
                                  el.id === selectedEl.id ? { ...el, active: e.target.checked } : el
                                ),
                              }))
                            }
                          />
                          Visible in Figure
                        </label>
                        {csm.elements.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCsm((p) => ({
                                ...p,
                                elements: p.elements.filter((el) => el.id !== selectedEl.id),
                              }))
                            }
                            className="text-[11px] text-[#9f1d35] hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-8">
                <EditorialFigure
                  kicker={`2D CONCEPTUAL SITE MODEL (CSM) · ${site.code}${coupledGradientI ? ` · COUPLED i = ${coupledGradientI.toFixed(5)} @ ${coupledBearingDeg?.toFixed(0)}°` : ''}`}
                  title={csm.title}
                  subtitle="Interactive hydrostratigraphic cross-section showing source zone, dissolved/vapor pathways, engineered barriers, and downgradient receptors. Export as Vector SVG or 300/600 DPI PNG."
                  sourceNote={`Telluris CLM 2D CSM Builder · ${receipt}`}
                  methodNote="Source–Pathway–Receptor 2D Hydrostratigraphic Schematic"
                  exportFilename={`fig_2d_csm_${site.code.toLowerCase()}`}
                >
                  {(() => {
                    const W = 760;
                    const H = 360;
                    const surfaceY = 74;
                    const maxD = 15;
                    const toX = (pct: number) => 30 + (pct / 100) * (W - 60);
                    const toY = (d: number) => surfaceY + (d / maxD) * (H - surfaceY - 24);
                    const wtY = toY(csm.waterTableDepthM);
                    const aqY = toY(csm.aquitardTopM);
                    const bedY = toY(csm.bedrockTopM);
                    const src = csm.elements.find((e) => e.kind === 'source' && e.active);
                    const srcX = src ? toX(src.xPct) : toX(18);
                    const plumeEndX = Math.min(W - 36, srcX + (csm.plumeLengthPct / 100) * (W - 80));

                    return (
                      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                        {/* Sky */}
                        <rect x={0} y={0} width={W} height={surfaceY} fill="#f4f8fb" />
                        {/* Vadose Zone */}
                        <rect x={0} y={surfaceY} width={W} height={wtY - surfaceY} fill="#e8dcc4" />
                        {/* Saturated Sand Aquifer */}
                        <rect x={0} y={wtY} width={W} height={aqY - wtY} fill="#cfe3f0" />
                        {/* Clay Aquitard */}
                        <rect x={0} y={aqY} width={W} height={bedY - aqY} fill="#b8b0a4" />
                        {/* Bedrock */}
                        <rect x={0} y={bedY} width={W} height={H - bedY} fill="#78716c" />

                        {/* Vapor Plume */}
                        {csm.vaporPlumeActive && (
                          <ellipse
                            cx={srcX + 95}
                            cy={(surfaceY + wtY) / 2}
                            rx={125}
                            ry={Math.max(14, (wtY - surfaceY) * 0.44)}
                            fill="#d97706"
                            fillOpacity={0.22}
                            stroke="#b45309"
                            strokeDasharray="4 3"
                          />
                        )}

                        {/* Dissolved Groundwater Plume */}
                        <path
                          d={`M ${srcX} ${wtY + 4} Q ${(srcX + plumeEndX) / 2} ${wtY + 12} ${plumeEndX} ${wtY + 26} Q ${(srcX + plumeEndX) / 2} ${Math.min(aqY - 6, wtY + 58)} ${srcX} ${Math.min(aqY - 8, wtY + 42)} Z`}
                          fill="#9f1d35"
                          fillOpacity={0.34}
                          stroke="#9f1d35"
                          strokeWidth={1.6}
                        />

                        {/* Water Table Line */}
                        <line x1={0} y1={wtY} x2={W} y2={wtY} stroke="#1d4e89" strokeWidth={2} strokeDasharray="7 4" />
                        <text x={W - 14} y={wtY - 5} textAnchor="end" fontSize={9.5} fill="#1d4e89" fontWeight={700}>
                          ▼ Water Table ({csm.waterTableDepthM.toFixed(1)} m) → GW Flow
                        </text>

                        {/* Ground Surface */}
                        <line x1={0} y1={surfaceY} x2={W} y2={surfaceY} stroke="#3f3a34" strokeWidth={2} />

                        {/* Layer Labels */}
                        <text x={12} y={surfaceY + 16} fontSize={9} fill="#524d46" fontWeight={700}>VADOSE SAND / FILL</text>
                        <text x={12} y={wtY + 16} fontSize={9} fill="#1e3a5f" fontWeight={700}>SATURATED AQUIFER</text>
                        <text x={12} y={aqY + 15} fontSize={9} fill="#262626" fontWeight={700}>CLAY AQUITARD ({csm.aquitardTopM} m)</text>
                        <text x={12} y={bedY + 16} fontSize={9} fill="#f3f1ec" fontWeight={700}>BEDROCK ({csm.bedrockTopM} m)</text>

                        {/* Interactive CSM Elements */}
                        {csm.elements
                          .filter((el) => el.active)
                          .map((el) => {
                            const x = toX(el.xPct);
                            const sel = el.id === selectedEl?.id;
                            if (el.kind === 'source') {
                              return (
                                <g key={el.id} className="cursor-pointer" onClick={() => setSelectedElId(el.id)}>
                                  <rect x={x - 28} y={surfaceY - 14} width={56} height={26} rx={3} fill="#9f1d35" stroke={sel ? '#facc15' : '#fff'} strokeWidth={sel ? 2.5 : 1.2} />
                                  <text x={x} y={surfaceY - 20} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#9f1d35">
                                    {el.label}
                                  </text>
                                </g>
                              );
                            }
                            if (el.kind === 'building') {
                              return (
                                <g key={el.id} className="cursor-pointer" onClick={() => setSelectedElId(el.id)}>
                                  <rect x={x - 36} y={surfaceY - 38} width={72} height={38} fill="#e2dcd2" stroke={sel ? '#1d4e89' : '#3f3a34'} strokeWidth={sel ? 2.5 : 1.4} />
                                  <polygon points={`${x - 42},${surfaceY - 38} ${x},${surfaceY - 60} ${x + 42},${surfaceY - 38}`} fill="#645f57" />
                                  <text x={x} y={surfaceY - 16} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#18181b">
                                    {el.label}
                                  </text>
                                </g>
                              );
                            }
                            if (el.kind === 'barrier') {
                              return (
                                <g key={el.id} className="cursor-pointer" onClick={() => setSelectedElId(el.id)}>
                                  <rect x={x - 7} y={wtY - 6} width={14} height={aqY - wtY + 10} fill="#0f766e" fillOpacity={0.85} stroke={sel ? '#facc15' : '#fff'} strokeWidth={1.5} />
                                  <text x={x} y={surfaceY - 8} textAnchor="middle" fontSize={9} fontWeight={700} fill="#0f766e">
                                    {el.label}
                                  </text>
                                </g>
                              );
                            }
                            if (el.kind === 'receptor') {
                              return (
                                <g key={el.id} className="cursor-pointer" onClick={() => setSelectedElId(el.id)}>
                                  <path d={`M ${x - 34} ${surfaceY} Q ${x} ${wtY + 6} ${x + 34} ${surfaceY} Z`} fill="#2563eb" fillOpacity={0.65} stroke={sel ? '#facc15' : '#1d4e89'} strokeWidth={1.5} />
                                  <text x={x} y={surfaceY - 10} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#1d4e89">
                                    {el.label}
                                  </text>
                                </g>
                              );
                            }
                            // Monitoring well
                            const botY = Math.min(bedY - 4, toY(el.depthM));
                            return (
                              <g key={el.id} className="cursor-pointer" onClick={() => setSelectedElId(el.id)}>
                                <line x1={x} y1={surfaceY - 12} x2={x} y2={botY} stroke={sel ? '#b91c1c' : '#18181b'} strokeWidth={3} />
                                <line x1={x} y1={botY - 26} x2={x} y2={botY} stroke="#facc15" strokeWidth={2} strokeDasharray="3 2" />
                                <text x={x} y={surfaceY - 17} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#18181b">
                                  {el.label}
                                </text>
                              </g>
                            );
                          })}
                      </svg>
                    );
                  })()}
                </EditorialFigure>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: MULTI-SITE PORTFOLIO RISK MATRIX & CAPITAL ALLOCATOR       */}
          {/* ================================================================= */}
          {activeTab === 'portfolio' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4">
                <div className="md:col-span-5">
                  <div className="flex justify-between text-xs font-mono mb-1">
                    <span className="font-semibold">Portfolio Capital Budget Cap</span>
                    <strong className="text-[#1d4e89] dark:text-[#93c5fd]">
                      {cur} {capitalBudget.toLocaleString()}
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={300000}
                    max={Math.max(3500000, portfolio.totalPortfolioCost)}
                    step={50000}
                    value={capitalBudget}
                    onChange={(e) => setCapitalBudget(Number(e.target.value))}
                    className="w-full accent-[#1d4e89]"
                  />
                </div>
                <div className="md:col-span-4 grid grid-cols-2 gap-2 text-xs font-mono">
                  <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#202020]">
                    <div className="text-[10px] text-[#645f57]">Funded Sites</div>
                    <strong className="text-sm text-[#0f766e] dark:text-[#34d399]">
                      {portfolio.fundedCount} / {portfolio.totalSites}
                    </strong>
                  </div>
                  <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#202020]">
                    <div className="text-[10px] text-[#645f57]">Portfolio Risk Retired</div>
                    <strong className="text-sm text-[#b91c1c] dark:text-[#f87171]">
                      {portfolio.portfolioRiskReducedPct}%
                    </strong>
                  </div>
                </div>
                <div className="md:col-span-3 flex flex-col items-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const fname = downloadPortfolioBoardPackPdf(portfolio, jurisdiction, receipt);
                      flash(`Downloaded Multi-Site Board Pack (${fname})`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold bg-[#b91c1c] hover:bg-[#991b1b] text-white"
                  >
                    <Download className="w-3.5 h-3.5" /> Board Pack PDF
                  </button>
                  {(coupledGsrTco2e !== null || coupledLtmoSavings !== null) && (
                    <div className="text-[10px] font-mono text-[#0f766e] dark:text-[#34d399] text-right">
                      {coupledGsrTco2e !== null ? `GSR: ${coupledGsrTco2e.toFixed(1)} tCO₂e` : ''}
                      {coupledGsrTco2e !== null && coupledLtmoSavings !== null ? ' · ' : ''}
                      {coupledLtmoSavings !== null ? `LTMO 10y: -${cur} ${(coupledLtmoSavings / 1000).toFixed(0)}k` : ''}
                    </div>
                  )}
                </div>
              </div>

              <EditorialFigure
                kicker={`MULTI-SITE CAPITAL ALLOCATION · ${jurisdiction.frameworkCode}`}
                title="Portfolio Risk-vs-Cost Prioritization Quadrant & Optimal Funding Envelope"
                subtitle={`Teal bubbles indicate sites selected within the ${cur} ${(capitalBudget / 1e6).toFixed(2)}M capital cap by maximizing risk reduction per ${cur} 100k spent.`}
                sourceNote={`Telluris CLM Portfolio Allocator · ${receipt}`}
                methodNote="Greedy Risk-Efficiency Capital Allocation (pts per 100k)"
                exportFilename="fig_portfolio_capital_matrix"
              >
                {(() => {
                  const W = 740;
                  const H = 280;
                  const padL = 62;
                  const padR = 26;
                  const padT = 22;
                  const padB = 40;
                  const pw = W - padL - padR;
                  const ph = H - padT - padB;
                  const maxCost = Math.max(400000, ...portfolio.sites.map((s) => s.remediationCost)) * 1.12;
                  const toX = (c: number) => padL + (c / maxCost) * pw;
                  const toY = (r: number) => padT + ph - (r / 100) * ph;
                  const hov = hoverPortIdx !== null ? portfolio.sites[hoverPortIdx] : null;
                  return (
                    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                      <rect x={padL} y={padT} width={pw} height={ph} fill="#faf8f4" stroke="#cfc8bc" />
                      <line x1={padL} y1={toY(60)} x2={padL + pw} y2={toY(60)} stroke="#cfc8bc" strokeDasharray="4 4" />
                      <line x1={toX(280000)} y1={padT} x2={toX(280000)} y2={padT + ph} stroke="#cfc8bc" strokeDasharray="4 4" />
                      <text x={padL + 8} y={padT + 14} fontSize={9.5} fill="#0f766e" fontWeight={700}>IMMEDIATE ACTION</text>
                      <text x={padL + pw - 8} y={padT + 14} textAnchor="end" fontSize={9.5} fill="#9f1d35" fontWeight={700}>STRATEGIC OPTIMIZATION</text>

                      {portfolio.sites.map((s, idx) => (
                        <g
                          key={s.siteId}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoverPortIdx(idx)}
                          onMouseLeave={() => setHoverPortIdx(null)}
                          onClick={() => {
                            onSelectSite?.(s.siteId);
                            flash(`Switched active workbench site to ${s.code} (${s.name})`);
                          }}
                        >
                          <circle
                            cx={toX(s.remediationCost)}
                            cy={toY(s.riskScore)}
                            r={hoverPortIdx === idx ? 12 : 9}
                            fill={s.funded ? PUB_COLORS.teal : PUB_COLORS.claret}
                            fillOpacity={0.82}
                            stroke="#fff"
                            strokeWidth={1.6}
                          />
                          <text x={toX(s.remediationCost)} y={toY(s.riskScore) - 12} textAnchor="middle" fontSize={9} fontWeight={700} fill="#18181b">
                            {s.code}
                          </text>
                        </g>
                      ))}

                      <text x={padL + pw / 2} y={H - 8} textAnchor="middle" fontSize={10} fill="#524d46" fontWeight={600}>
                        Estimated Direct Remediation Cost ({cur})
                      </text>
                      <text x={16} y={padT + ph / 2} textAnchor="middle" fontSize={10} fill="#524d46" fontWeight={600} transform={`rotate(-90 16 ${padT + ph / 2})`}>
                        Composite Site Risk Score (0–100)
                      </text>

                      {hov && (
                        <g>
                          <rect x={padL + pw - 245} y={padT + ph - 52} width={238} height={46} rx={4} fill="#18181b" fillOpacity={0.93} />
                          <text x={padL + pw - 236} y={padT + ph - 36} fontSize={10} fill="#f3f1ec" fontWeight={700}>
                            {hov.code}: {hov.name} ({hov.funded ? 'FUNDED' : 'DEFERRED'})
                          </text>
                          <text x={padL + pw - 236} y={padT + ph - 22} fontSize={9.5} fill="#34d399">
                            Risk {hov.riskScore}/100 · Cost {cur} {(hov.remediationCost / 1000).toFixed(0)}k · {hov.riskReductionPer100k} pts/100k
                          </text>
                          <text x={padL + pw - 236} y={padT + ph - 10} fontSize={9} fill="#93c5fd">
                            Click bubble to load into workbench
                          </text>
                        </g>
                      )}
                    </svg>
                  );
                })()}
              </EditorialFigure>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: CHEMICAL PROPERTIES & HYDROGEOLOGIC UNIT CONVERTER DESK    */}
          {/* ================================================================= */}
          {activeTab === 'chem_desk' && (
            <div className="space-y-4">
              <MathEquation
                displayMode
                equationNumber="(Eq. H.1)"
                latex="R = 1 + \frac{\rho_b}{\theta}\,K_d = 1 + \frac{\rho_b}{\theta}\,K_{\mathrm{oc}}\,f_{\mathrm{oc}}, \qquad v_{\mathrm{solute}} = \frac{v_{\mathrm{gw}}}{R}"
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Bidirectional Hydrogeologic Unit Converter */}
                <div className="lg:col-span-5 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-3 text-xs">
                  <h3 className="font-bold uppercase tracking-wider text-[11px] text-[#1d4e89] dark:text-[#93c5fd]">
                    Bidirectional Hydrogeologic Unit Converter
                  </h3>

                  <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#202020] space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold">Hydraulic Conductivity K (m/d)</span>
                      <input
                        type="number"
                        step="any"
                        value={kValMDay}
                        onChange={(e) => setKValMDay(Number(e.target.value) || 0)}
                        className="w-24 px-2 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#161616] font-mono text-right"
                      />
                    </div>
                    <div className="font-mono text-[11px] text-[#524d46] dark:text-[#a8a298]">
                      = {((kValMDay * 100) / 86400).toExponential(2)} cm/s · {(kValMDay / 86400).toExponential(2)} m/s · {(kValMDay * 3.28084).toFixed(2)} ft/d
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#202020] space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold">Concentration (µg/L = ppb)</span>
                      <input
                        type="number"
                        step="any"
                        value={concUgL}
                        onChange={(e) => setConcUgL(Number(e.target.value) || 0)}
                        className="w-24 px-2 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#161616] font-mono text-right"
                      />
                    </div>
                    <div className="font-mono text-[11px] text-[#524d46] dark:text-[#a8a298]">
                      = {(concUgL * 1000).toLocaleString()} ng/L (ppt) · {(concUgL / 1000).toFixed(4)} mg/L (ppm)
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#202020] space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold">Extraction Flow Rate (m³/d)</span>
                      <input
                        type="number"
                        step="any"
                        value={flowM3Day}
                        onChange={(e) => setFlowM3Day(Number(e.target.value) || 0)}
                        className="w-24 px-2 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#161616] font-mono text-right"
                      />
                    </div>
                    <div className="font-mono text-[11px] text-[#524d46] dark:text-[#a8a298]">
                      = {(flowM3Day / 86.4).toFixed(3)} L/s · {(flowM3Day * 0.18345).toFixed(1)} US gpm · {((flowM3Day * 365) / 1000).toFixed(2)} ML/yr
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#202020] space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold">SVE Vacuum / Pressure (kPa)</span>
                      <input
                        type="number"
                        step="any"
                        value={vacKPa}
                        onChange={(e) => setVacKPa(Number(e.target.value) || 0)}
                        className="w-24 px-2 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#161616] font-mono text-right"
                      />
                    </div>
                    <div className="font-mono text-[11px] text-[#524d46] dark:text-[#a8a298]">
                      = {(vacKPa * 1000).toLocaleString()} Pa · {(vacKPa * 4.0146).toFixed(1)} inH₂O · {(vacKPa * 10).toFixed(1)} mbar
                    </div>
                  </div>

                  {/* Live Retardation Calculator */}
                  <div className="border-t border-[#e2dcd2] dark:border-[#2a2a2a] pt-3 space-y-2">
                    <div className="font-bold text-[11px] uppercase tracking-wider text-[#0f766e] dark:text-[#34d399]">
                      Live Retardation Factor R ({selectedChem.name})
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <label>
                        <span className="text-[10px] font-mono">f_oc</span>
                        <input
                          type="number"
                          step={0.001}
                          value={foc}
                          onChange={(e) => setFoc(Math.max(0.0001, Number(e.target.value) || 0.001))}
                          className="w-full px-1.5 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-transparent font-mono"
                        />
                      </label>
                      <label>
                        <span className="text-[10px] font-mono">ρ_b (kg/L)</span>
                        <input
                          type="number"
                          step={0.05}
                          value={rhoB}
                          onChange={(e) => setRhoB(Math.max(0.8, Number(e.target.value) || 1.6))}
                          className="w-full px-1.5 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-transparent font-mono"
                        />
                      </label>
                      <label>
                        <span className="text-[10px] font-mono">Porosity θ</span>
                        <input
                          type="number"
                          step={0.02}
                          value={porosity}
                          onChange={(e) => setPorosity(Math.max(0.05, Number(e.target.value) || 0.3))}
                          className="w-full px-1.5 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-transparent font-mono"
                        />
                      </label>
                    </div>
                    <div className="p-2.5 rounded bg-[#eef5f3] dark:bg-[#11221e] font-mono flex justify-between text-xs">
                      <span>K_d = <strong>{retard.kdLKg} L/kg</strong></span>
                      <span>Retardation R = <strong className="text-[#0f766e] dark:text-[#34d399]">{retard.retardationR}×</strong></span>
                    </div>
                  </div>
                </div>

                {/* 14-Analyte Reference Table */}
                <div className="lg:col-span-7 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded overflow-hidden flex flex-col">
                  <div className="p-3 border-b border-[#e2dcd2] dark:border-[#2a2a2a] flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">14 Priority Contaminant Physicochemical Database</span>
                    <input
                      type="text"
                      value={chemQuery}
                      onChange={(e) => setChemQuery(e.target.value)}
                      placeholder="Filter analyte or CAS..."
                      className="px-2.5 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] text-xs"
                    />
                  </div>
                  <div className="overflow-x-auto max-h-[390px] overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#f4f1ea] dark:bg-[#202020] font-mono text-[10px] uppercase sticky top-0">
                        <tr>
                          <th className="p-2">Analyte</th>
                          <th className="p-2">Family</th>
                          <th className="p-2">MW</th>
                          <th className="p-2">K_oc (L/kg)</th>
                          <th className="p-2">H&apos; (-)</th>
                          <th className="p-2">Sol (mg/L)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ece7de] dark:divide-[#262626] font-mono">
                        {filteredChems.map((c) => (
                          <tr
                            key={c.id}
                            onClick={() => setSelectedChemId(c.id)}
                            className={`cursor-pointer ${
                              c.id === selectedChemId
                                ? 'bg-[#1d4e89]/10 font-semibold'
                                : 'hover:bg-[#f4f1ea]/70 dark:hover:bg-[#222]'
                            }`}
                          >
                            <td className="p-2 font-sans font-semibold">{c.name}</td>
                            <td className="p-2 font-sans text-[11px]">{c.family}</td>
                            <td className="p-2">{c.mwGmol}</td>
                            <td className="p-2">{c.kocLKg.toLocaleString()}</td>
                            <td className="p-2">{c.henryDimless > 0 ? c.henryDimless : 'Non-vol'}</td>
                            <td className="p-2">{c.solubilityMgL}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 4: OFFLINE VERSIONED PROJECT SNAPSHOTS & DIFFING              */}
          {/* ================================================================= */}
          {activeTab === 'snapshots' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
                <label className="md:col-span-4 block">
                  <span className="font-semibold">New Snapshot Label</span>
                  <input
                    type="text"
                    value={snapLabel}
                    onChange={(e) => setSnapLabel(e.target.value)}
                    placeholder={`e.g. ${site.code} Pre-Audit Freeze`}
                    className="mt-1 w-full px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                  />
                </label>
                <label className="md:col-span-5 block">
                  <span className="font-semibold">Engineering Notes</span>
                  <input
                    type="text"
                    value={snapNotes}
                    onChange={(e) => setSnapNotes(e.target.value)}
                    placeholder="Key assumptions, aquifer test K, ProUCL status..."
                    className="mt-1 w-full px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                  />
                </label>
                <div className="md:col-span-3 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = saveProjectSnapshot({
                        label: snapLabel.trim() || `${site.code} Snapshot`,
                        siteId: site.id,
                        siteCode: site.code,
                        jurisdictionId: jurisdiction.id,
                        jurisdictionCode: jurisdiction.frameworkCode,
                        activeModule,
                        receipt,
                        directCost,
                        cvar95,
                        coupledK_mDay,
                        coupledProuclUcl,
                        coupledBoqExtrasCount,
                        coupledGradientI,
                        coupledBearingDeg,
                        coupledGsrTco2e,
                        coupledLtmoSavings,
                        coupledCapturePct,
                        coupledMassDischargeGDay,
                        coupledLiabilityP80K,
                        coupledScheduleMo,
                        notes: snapNotes.trim() || 'Offline deterministic snapshot.',
                      });
                      setSnapshots(next);
                      setSnapLabel('');
                      setSnapNotes('');
                      flash(`Saved offline snapshot ${next[0].versionTag}`);
                    }}
                    className="flex-1 py-1.5 px-3 rounded font-semibold bg-[#0f766e] hover:bg-[#115e59] text-white inline-flex items-center justify-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5" /> Save
                  </button>
                  <button
                    type="button"
                    disabled={snapshots.length === 0}
                    onClick={async () => {
                      const fname = await downloadSnapshotsArchiveZip(snapshots);
                      flash(`Exported ${snapshots.length} snapshots to ${fname}`);
                    }}
                    className="py-1.5 px-2.5 rounded font-semibold border border-[#cfc8bc] dark:border-[#333] hover:border-[#1d4e89] disabled:opacity-40 inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> .zip
                  </button>
                </div>
              </div>

              {/* Side-by-Side Diff Table */}
              {snapshots.length >= 2 && snapA && snapB && (
                <div className="bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold inline-flex items-center gap-1.5">
                      <GitCompare className="w-3.5 h-3.5 text-[#1d4e89]" />
                      Side-by-Side Snapshot Diff
                    </span>
                    <div className="flex items-center gap-2">
                      <select
                        value={snapA.id}
                        onChange={(e) => setDiffAId(e.target.value)}
                        className="px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] text-xs"
                      >
                        {snapshots.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.versionTag}: {s.label}
                          </option>
                        ))}
                      </select>
                      <span className="text-[#645f57]">vs</span>
                      <select
                        value={snapB.id}
                        onChange={(e) => setDiffBId(e.target.value)}
                        className="px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] text-xs"
                      >
                        {snapshots.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.versionTag}: {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 font-mono text-[11px]">
                    <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#202020]">
                      <div className="text-[10px] text-[#645f57]">Δ Direct Cost</div>
                      <strong className={snapA.directCost - snapB.directCost <= 0 ? 'text-[#0f766e]' : 'text-[#9f1d35]'}>
                        {snapA.directCost - snapB.directCost >= 0 ? '+' : ''}
                        {((snapA.directCost - snapB.directCost) / 1000).toFixed(1)}k
                      </strong>
                    </div>
                    <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#202020]">
                      <div className="text-[10px] text-[#645f57]">Δ 95% CVaR</div>
                      <strong className={snapA.cvar95 - snapB.cvar95 <= 0 ? 'text-[#0f766e]' : 'text-[#9f1d35]'}>
                        {snapA.cvar95 - snapB.cvar95 >= 0 ? '+' : ''}
                        {((snapA.cvar95 - snapB.cvar95) / 1000).toFixed(1)}k
                      </strong>
                    </div>
                    <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#202020]">
                      <div className="text-[10px] text-[#645f57]">Site / Rule Graph</div>
                      <strong>{snapA.siteCode} vs {snapB.siteCode}</strong>
                    </div>
                    <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#202020]">
                      <div className="text-[10px] text-[#645f57]">Coupled K / i / GSR</div>
                      <strong>
                        {snapA.coupledK_mDay ?? '—'} m/d · {snapA.coupledGsrTco2e ? `${snapA.coupledGsrTco2e}t` : '—'} vs {snapB.coupledK_mDay ?? '—'} m/d
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {/* Saved Snapshots List */}
              <div className="space-y-2">
                {snapshots.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#645f57] bg-white dark:bg-[#18181b] rounded border border-dashed border-[#cfc8bc] dark:border-[#333]">
                    No offline snapshots saved yet. Save your current workbench state above to enable versioned diffing and offline .zip handoff.
                  </div>
                ) : (
                  snapshots.map((s) => (
                    <div
                      key={s.id}
                      className="p-3 rounded bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-[#18181b] text-white font-mono text-[10px] font-bold">
                            {s.versionTag}
                          </span>
                          <span className="font-bold">{s.label}</span>
                          <span className="font-mono text-[11px] text-[#645f57]">
                            {s.siteCode} · {s.jurisdictionCode} · {s.createdAtIso.slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#524d46] dark:text-[#a8a298] mt-0.5">
                          {s.notes} · Cost: {cur} {(s.directCost / 1000).toFixed(1)}k · CVaR: {cur} {(s.cvar95 / 1000).toFixed(1)}k
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {onRestoreSnapshotContext && (
                          <button
                            type="button"
                            onClick={() => {
                              onRestoreSnapshotContext(s.siteId, s.jurisdictionId, s.activeModule);
                              flash(`Restored context from ${s.versionTag} (${s.label})`);
                            }}
                            className="px-2.5 py-1 rounded text-xs font-semibold bg-[#1d4e89] text-white hover:bg-[#163d6b]"
                          >
                            Restore
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSnapshots(deleteProjectSnapshot(s.id))}
                          className="p-1.5 text-[#8c867e] hover:text-[#9f1d35]"
                          aria-label="Delete snapshot"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

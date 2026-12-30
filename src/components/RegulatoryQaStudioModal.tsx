import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Scale,
  X,
} from 'lucide-react';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  computeProUclAndUtl,
  downloadPhase2RapPdf,
  evaluateQaQcBatch,
  evaluateWasteClassification,
  getDefaultProUclInputs,
  getDefaultQaQcSamples,
  getDefaultWasteInputs,
  parseCensoredSeries,
  type QaQcBatchSample,
  type WasteAnalyteInput,
} from '../models/regulatoryQaAndWaste';
import type { BoqPushPayload } from './SubsurfaceGeochemTabs';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { MathEquation } from './MathEquation';

export type RegulatoryQaTab = 'proucl' | 'parcc' | 'waste' | 'rap';

interface RegulatoryQaStudioModalProps {
  open: boolean;
  initialTab?: RegulatoryQaTab;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  baseDirectCost: number;
  receipt: string;
  onPushProUcl?: (ucl95: number, method: string) => void;
  onPushBoqItem?: (item: BoqPushPayload) => void;
}

export const RegulatoryQaStudioModal: React.FC<RegulatoryQaStudioModalProps> = ({
  open,
  initialTab = 'proucl',
  onClose,
  site,
  jurisdiction,
  baseDirectCost,
  receipt,
  onPushProUcl,
  onPushBoqItem,
}) => {
  const [activeTab, setActiveTab] = useState<RegulatoryQaTab>(initialTab);
  const [siteSeriesText, setSiteSeriesText] = useState(() => getDefaultProUclInputs(site).siteText);
  const [bgSeriesText, setBgSeriesText] = useState(() => getDefaultProUclInputs(site).bgText);
  const [qaSamples, setQaSamples] = useState<QaQcBatchSample[]>(() => getDefaultQaQcSamples(site));
  const [wasteInputs, setWasteInputs] = useState<WasteAnalyteInput[]>(() => getDefaultWasteInputs(site));
  const [stockpileTonnes, setStockpileTonnes] = useState(1450);

  // RAP Report Builder fields
  const [reportTitle, setReportTitle] = useState(`Phase II ESA & Remediation Action Plan — ${site.name}`);
  const [clientName, setClientName] = useState('Infrastructure & Environmental Stewardship Directorate');
  const [consultantFirm, setConsultantFirm] = useState('Telluris Environmental Engineering Pty Ltd');
  const [projectNumber, setProjectNumber] = useState(`TEL-${site.code}-2026`);
  const [execSummary, setExecSummary] = useState(
    `This Phase II Environmental Site Assessment (ESA) and Remediation Action Plan (RAP) establishes deterministic risk-based management for ${site.name} (${site.code}) under ${jurisdiction.name}. Left-censored analytical data (<LOR) were evaluated using EPA ProUCL Kaplan–Meier and ROS 95% UCL estimators against background 95/95 UTLs and statutory criteria.`
  );
  const [remStrategy, setRemStrategy] = useState(
    `The preferred remedial train integrates targeted source mass reduction, hydraulic/barrier containment where sentinel criteria are exceeded, and beneficial soil reuse optimization under DRO-CVaR tail-risk constraints to minimize landfill disposal and lifecycle Scope 1–3 emissions.`
  );
  const [ltmCommitment, setLtmCommitment] = useState(
    `Post-remediation validation comprises quarterly groundwater monitoring across sentinel bores for 24 months, nonparametric Mann–Kendall attenuation verification (EPA OSWER 9200.4-17P), PARCC QA/QC completeness >= 95%, and statutory institutional control audits every ${jurisdiction.reviewHorizonYears} years.`
  );

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [hoverRosIdx, setHoverRosIdx] = useState<number | null>(null);

  useEffect(() => {
    if (open && initialTab) setActiveTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    const def = getDefaultProUclInputs(site);
    setSiteSeriesText(def.siteText);
    setBgSeriesText(def.bgText);
    setQaSamples(getDefaultQaQcSamples(site));
    setWasteInputs(getDefaultWasteInputs(site));
    setReportTitle(`Phase II ESA & Remediation Action Plan — ${site.name}`);
    setProjectNumber(`TEL-${site.code}-2026`);
  }, [site]);

  const criterion = Number((site.baseGwCriterion * jurisdiction.gwThresholdMultiplier).toFixed(4));
  const cur = jurisdiction.currency;

  const proUcl = useMemo(
    () => computeProUclAndUtl(parseCensoredSeries(siteSeriesText), parseCensoredSeries(bgSeriesText), criterion),
    [siteSeriesText, bgSeriesText, criterion]
  );
  const qaSummary = useMemo(() => evaluateQaQcBatch(qaSamples), [qaSamples]);
  const wasteSummary = useMemo(
    () => evaluateWasteClassification(wasteInputs, stockpileTonnes, jurisdiction),
    [wasteInputs, stockpileTonnes, jurisdiction]
  );

  if (!open) return null;

  const flash = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg((c) => (c === msg ? null : c)), 3500);
  };

  const exportQaCsv = () => {
    const hdr = 'SampleID,Analyte,Primary,Duplicate,RPD%,MS%,MSD%,TripBlank,HoldDays,LimitDays,Qualifier,Rationale\n';
    const body = qaSummary.rows
      .map(
        (r) =>
          `"${r.sampleId}","${r.analyte}",${r.primaryResult},${r.duplicateResult ?? ''},${r.rpdPct ?? ''},${r.msRecoveryPct ?? ''},${r.msdRecoveryPct ?? ''},${r.tripBlankResult},${r.holdDaysElapsed},${r.holdLimitDays},"${r.assignedQualifier}","${r.rationale}"`
      )
      .join('\n');
    const blob = new Blob([hdr + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Telluris_PARCC_QAQC_${site.code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Downloaded PARCC QA/QC Validation Audit CSV.');
  };

  const tabs: { id: RegulatoryQaTab; label: string; icon: React.ReactNode }[] = [
    { id: 'proucl', label: 'ProUCL 95% UCL & UTL', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'parcc', label: 'Lab QA/QC PARCC', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
    { id: 'waste', label: 'TCLP / ASLP Waste Class', icon: <Scale className="w-3.5 h-3.5" /> },
    { id: 'rap', label: 'Phase II ESA & RAP PDF', icon: <FileText className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-6xl max-h-[92vh] bg-[#f4f1ea] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-5 py-3.5 bg-[#18181b] text-[#f3f1ec] flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#d6b16a]">
              Regulatory Statistics, Lab Validation &amp; Statutory Deliverables · {site.code} · {jurisdiction.frameworkCode}
            </div>
            <h2 className="font-editorial text-lg font-bold">
              ProUCL Censored Statistics, PARCC QA/QC, Waste Classification &amp; RAP Builder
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

        {/* Tab Ribbon */}
        <div className="px-5 py-2.5 bg-[#ece7de] dark:bg-[#1a1a1a] border-b border-[#cfc8bc] dark:border-[#2a2a2a] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                  activeTab === t.id
                    ? 'bg-[#b91c1c] text-white'
                    : 'bg-[#faf8f4] dark:bg-[#222] text-[#3f3a34] dark:text-[#d6d2c9] border border-[#cfc8bc] dark:border-[#333] hover:border-[#b91c1c]'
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

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* TAB 1: ProUCL 95% UCL & BACKGROUND UTL */}
          {activeTab === 'proucl' && (
            <div className="space-y-4">
              <MathEquation
                displayMode
                equationNumber="(Eq. Q.1)"
                latex="\mathrm{UCL}_{95}^{\mathrm{Gamma}} = \frac{2 n \hat{k}\,\bar{x}}{\chi^2_{0.05,\, 2n\hat{k}}}, \qquad \mathrm{UCL}_{95}^{\mathrm{Cheb}} = \hat{\mu}_{\mathrm{KM}} + \sqrt{\frac{1}{\alpha}-1}\,\frac{\hat{\sigma}_{\mathrm{KM}}}{\sqrt{n}}, \qquad \mathrm{UTL}_{95/95} = \bar{x}_{\mathrm{bg}} + K_{95,95}(n_{\mathrm{bg}})\,s_{\mathrm{bg}}"
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 space-y-3 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Site Monitoring Array ({site.gwUnit} — prefix non-detects with &lt;)
                    </label>
                    <textarea
                      rows={3}
                      value={siteSeriesText}
                      onChange={(e) => setSiteSeriesText(e.target.value)}
                      className="w-full p-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Upgradient / Background Reference Array ({site.gwUnit})
                    </label>
                    <textarea
                      rows={2}
                      value={bgSeriesText}
                      onChange={(e) => setBgSeriesText(e.target.value)}
                      className="w-full p-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#202020]">
                      <div className="text-[10px] text-[#645f57]">ProUCL Recommended 95% UCL</div>
                      <div className="text-base font-bold text-[#9f1d35] dark:text-[#f87171]">
                        {proUcl.recommendedUcl} {site.gwUnit}
                      </div>
                      <div className="text-[10px] text-[#645f57] mt-0.5">{proUcl.recommendedMethod}</div>
                    </div>
                    <div className="p-2.5 rounded bg-[#f4f1ea] dark:bg-[#202020]">
                      <div className="text-[10px] text-[#645f57]">Background 95/95 UTL</div>
                      <div className="text-base font-bold text-[#1d4e89] dark:text-[#93c5fd]">
                        {proUcl.backgroundUtl9595} {site.gwUnit}
                      </div>
                      <div className="text-[10px] text-[#645f57] mt-0.5">
                        Mann–Whitney p = {proUcl.mannWhitneyPVal}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs border-t border-[#e2dcd2] dark:border-[#2a2a2a] pt-2.5 space-y-1 font-mono">
                    <div className="flex justify-between">
                      <span>Kaplan–Meier Mean ± SD:</span>
                      <strong>{proUcl.kmMean} ± {proUcl.kmSd}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Log-Normal ROS Mean ± SD:</span>
                      <strong>{proUcl.rosMean} ± {proUcl.rosSd}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>95% Student-t / Gamma / Chebyshev:</span>
                      <strong>{proUcl.studentT95Ucl} / {proUcl.gamma95Ucl} / {proUcl.chebyshev95Ucl}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Left-Censoring Rate (&lt;LOR):</span>
                      <strong>{proUcl.censoringPct}% ({proUcl.nCensored}/{proUcl.nTotal})</strong>
                    </div>
                  </div>

                  {onPushProUcl && (
                    <button
                      type="button"
                      onClick={() => {
                        onPushProUcl(proUcl.recommendedUcl, proUcl.recommendedMethod);
                        flash(`Coupled ProUCL 95% UCL (${proUcl.recommendedUcl} ${site.gwUnit}) into Regulatory Screening Matrix.`);
                      }}
                      className="w-full py-2 px-3 rounded text-xs font-semibold bg-[#0f766e] hover:bg-[#115e59] text-white inline-flex items-center justify-center gap-1.5"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Push 95% UCL Live to Screening Matrix
                    </button>
                  )}
                </div>

                <div className="lg:col-span-7">
                  <EditorialFigure
                    kicker={`PROUCL CENSORED ROS Q-Q DIAGNOSTIC · ${site.code}`}
                    title="Regression on Order Statistics (ROS) Log-Normal Probability Plot"
                    subtitle={`Detected observations (blue) establish the OLS log-normal quantile slope used to reconstruct ${proUcl.nCensored} left-censored (<LOR) values (amber).`}
                    sourceNote={`Telluris CLM ProUCL Engine · ${receipt}`}
                    methodNote="US EPA ProUCL 5.2 Kaplan–Meier & Log-Normal ROS OLS"
                    exportFilename={`fig_proucl_ros_${site.code.toLowerCase()}`}
                  >
                    {(() => {
                      const W = 620;
                      const H = 270;
                      const padL = 56;
                      const padR = 24;
                      const padT = 20;
                      const padB = 38;
                      const pw = W - padL - padR;
                      const ph = H - padT - padB;
                      const pts = proUcl.rosPoints;
                      const minZ = pts.length ? Math.min(...pts.map((p) => p.zScore)) - 0.2 : -2;
                      const maxZ = pts.length ? Math.max(...pts.map((p) => p.zScore)) + 0.2 : 2;
                      const allY = pts.flatMap((p) => [p.logVal, p.fitted]);
                      const minY = allY.length ? Math.min(...allY) - 0.3 : -2;
                      const maxY = allY.length ? Math.max(...allY) + 0.3 : 2;
                      const toX = (z: number) => padL + ((z - minZ) / Math.max(0.1, maxZ - minZ)) * pw;
                      const toY = (v: number) => padT + ph - ((v - minY) / Math.max(0.1, maxY - minY)) * ph;
                      const linePath = pts
                        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.zScore).toFixed(1)} ${toY(p.fitted).toFixed(1)}`)
                        .join(' ');
                      const hov = hoverRosIdx !== null ? pts[hoverRosIdx] : null;
                      return (
                        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                          <rect x={padL} y={padT} width={pw} height={ph} fill="#faf8f4" stroke="#cfc8bc" />
                          <path d={linePath} fill="none" stroke={PUB_COLORS.claret} strokeWidth={2} strokeDasharray="5 3" />
                          {pts.map((p, i) => (
                            <circle
                              key={i}
                              cx={toX(p.zScore)}
                              cy={toY(p.logVal)}
                              r={hoverRosIdx === i ? 6 : 4.2}
                              fill={p.censored ? PUB_COLORS.gold : PUB_COLORS.prussian}
                              stroke="#fff"
                              strokeWidth={1.2}
                              className="cursor-pointer"
                              onMouseEnter={() => setHoverRosIdx(i)}
                              onMouseLeave={() => setHoverRosIdx(null)}
                            />
                          ))}
                          <text x={padL + pw / 2} y={H - 8} textAnchor="middle" fontSize={10} fill="#524d46" fontWeight={600}>
                            Normal Order Quantile z_i (Blom Plotting Position)
                          </text>
                          <text x={15} y={padT + ph / 2} textAnchor="middle" fontSize={10} fill="#524d46" fontWeight={600} transform={`rotate(-90 15 ${padT + ph / 2})`}>
                            ln(Concentration)
                          </text>
                          {hov && (
                            <g>
                              <rect x={padL + 10} y={padT + 8} width={215} height={36} rx={4} fill="#18181b" fillOpacity={0.92} />
                              <text x={padL + 18} y={padT + 22} fontSize={9.5} fill="#f3f1ec" fontWeight={700}>
                                {hov.censored ? 'Reconstructed <LOR' : 'Detected Sample'} · z = {hov.zScore}
                              </text>
                              <text x={padL + 18} y={padT + 36} fontSize={9.5} fill="#93c5fd">
                                Conc ≈ {Math.exp(hov.logVal).toFixed(3)} {site.gwUnit}
                              </text>
                            </g>
                          )}
                        </svg>
                      );
                    })()}
                  </EditorialFigure>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LAB QA/QC PARCC VALIDATOR */}
          {activeTab === 'parcc' && (
            <div className="space-y-4">
              <MathEquation
                displayMode
                equationNumber="(Eq. Q.2)"
                latex="\mathrm{RPD}_{\%} = \frac{|C_1 - C_2|}{\frac{1}{2}(C_1 + C_2)} \times 100\%, \qquad \%R_{\mathrm{MS}} = \frac{C_{\mathrm{spiked}} - C_{\mathrm{orig}}}{C_{\mathrm{added}}} \times 100\%, \qquad \mathrm{Completeness} = \frac{N_{\mathrm{usable}}}{N_{\mathrm{total}}} \times 100\%"
              />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c]">
                  <div className="text-[10px] font-mono uppercase text-[#645f57]">PARCC Completeness</div>
                  <div className="text-xl font-bold font-mono text-[#0f766e] dark:text-[#34d399]">
                    {qaSummary.completenessPct}%
                  </div>
                  <div className="text-[11px] text-[#645f57]">{qaSummary.usableCount}/{qaSummary.totalSamples} usable</div>
                </div>
                <div className="p-3 rounded bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c]">
                  <div className="text-[10px] font-mono uppercase text-[#645f57]">PARCC Audit Score</div>
                  <div className="text-xl font-bold font-mono">{qaSummary.parccScore} / 100</div>
                  <div className="text-[11px] text-[#645f57]">{qaSummary.overallVerdict}</div>
                </div>
                <div className="p-3 rounded bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c]">
                  <div className="text-[10px] font-mono uppercase text-[#645f57]">Qualified (J / UJ / U)</div>
                  <div className="text-xl font-bold font-mono text-[#b07d2b]">{qaSummary.qualifiedCount}</div>
                  <div className="text-[11px] text-[#645f57]">Estimated / blank-flagged</div>
                </div>
                <div className="p-3 rounded bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c]">
                  <div className="text-[10px] font-mono uppercase text-[#645f57]">Rejected (R)</div>
                  <div className="text-xl font-bold font-mono text-[#9f1d35] dark:text-[#f87171]">
                    {qaSummary.rejectedCount}
                  </div>
                  <div className="text-[11px] text-[#645f57]">Unusable — resample</div>
                </div>
              </div>

              <div className="bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded overflow-x-auto">
                <div className="px-4 py-2.5 border-b border-[#e2dcd2] dark:border-[#2a2a2a] flex items-center justify-between">
                  <span className="text-xs font-bold">Editable EPA National Functional Guidelines Batch Validator</span>
                  <button
                    type="button"
                    onClick={exportQaCsv}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-[#1d4e89] text-white hover:bg-[#163d6b]"
                  >
                    <Download className="w-3 h-3" /> Export PARCC CSV
                  </button>
                </div>
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#f4f1ea] dark:bg-[#202020] font-mono text-[10px] uppercase">
                    <tr>
                      <th className="p-2.5">Sample ID</th>
                      <th className="p-2.5">Primary</th>
                      <th className="p-2.5">Dup</th>
                      <th className="p-2.5">RPD %</th>
                      <th className="p-2.5">MS %</th>
                      <th className="p-2.5">Blank</th>
                      <th className="p-2.5">Hold (d)</th>
                      <th className="p-2.5">EPA Flag</th>
                      <th className="p-2.5">Audit Rationale</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ece7de] dark:divide-[#262626] font-mono">
                    {qaSummary.rows.map((r, idx) => (
                      <tr key={r.id}>
                        <td className="p-2 font-semibold">{r.sampleId}</td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="any"
                            value={r.primaryResult}
                            onChange={(e) => {
                              const v = Number(e.target.value) || 0;
                              setQaSamples((prev) => prev.map((s, i) => (i === idx ? { ...s, primaryResult: v } : s)));
                            }}
                            className="w-16 px-1 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-transparent"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="any"
                            value={r.duplicateResult ?? ''}
                            placeholder="—"
                            onChange={(e) => {
                              const v = e.target.value === '' ? null : Number(e.target.value);
                              setQaSamples((prev) => prev.map((s, i) => (i === idx ? { ...s, duplicateResult: v } : s)));
                            }}
                            className="w-16 px-1 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-transparent"
                          />
                        </td>
                        <td className="p-2">{r.rpdPct !== null ? `${r.rpdPct}%` : '—'}</td>
                        <td className="p-2">
                          <input
                            type="number"
                            value={r.msRecoveryPct ?? ''}
                            onChange={(e) => {
                              const v = e.target.value === '' ? null : Number(e.target.value);
                              setQaSamples((prev) => prev.map((s, i) => (i === idx ? { ...s, msRecoveryPct: v } : s)));
                            }}
                            className="w-14 px-1 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-transparent"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="any"
                            value={r.tripBlankResult}
                            onChange={(e) => {
                              const v = Number(e.target.value) || 0;
                              setQaSamples((prev) => prev.map((s, i) => (i === idx ? { ...s, tripBlankResult: v } : s)));
                            }}
                            className="w-14 px-1 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-transparent"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            value={r.holdDaysElapsed}
                            onChange={(e) => {
                              const v = Number(e.target.value) || 0;
                              setQaSamples((prev) => prev.map((s, i) => (i === idx ? { ...s, holdDaysElapsed: v } : s)));
                            }}
                            className="w-12 px-1 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-transparent"
                          />
                          /{r.holdLimitDays}
                        </td>
                        <td className="p-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              r.assignedQualifier === 'Pass'
                                ? 'bg-[#0f766e]/15 text-[#0f766e] dark:text-[#34d399]'
                                : r.assignedQualifier === 'R'
                                ? 'bg-[#9f1d35]/15 text-[#9f1d35] dark:text-[#f87171]'
                                : 'bg-[#b07d2b]/15 text-[#b07d2b] dark:text-[#fbbf24]'
                            }`}
                          >
                            {r.assignedQualifier}
                          </span>
                        </td>
                        <td className="p-2 font-sans text-[11px] text-[#524d46] dark:text-[#a8a298]">{r.rationale}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: WASTE CLASSIFICATION (TCLP / ASLP) */}
          {activeTab === 'waste' && (
            <div className="space-y-4">
              <MathEquation
                displayMode
                equationNumber="(Eq. Q.3)"
                latex="\mathrm{Class}(\mathbf{C}_{\mathrm{SCC}},\, \mathbf{C}_{\mathrm{TCLP}}) = \max_{j} \left\{ \mathbf{1}\!\left[C_{\mathrm{SCC},j} > \mathrm{SCC}_{2,j} \lor C_{\mathrm{TCLP},j} > \mathrm{TCLP}_{2,j}\right] \Rightarrow \mathrm{Hazardous} \right\}"
              />

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2 p-3.5 rounded bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c]">
                  <div className="text-[10px] font-mono uppercase text-[#645f57]">Governing Waste Classification</div>
                  <div className="text-base font-bold text-[#9f1d35] dark:text-[#f87171] mt-0.5">
                    {wasteSummary.governingClass}
                  </div>
                  <div className="text-xs text-[#645f57] mt-0.5">
                    Controlling analyte: <strong>{wasteSummary.governingAnalyte}</strong> ({jurisdiction.shortName})
                  </div>
                </div>
                <div className="p-3.5 rounded bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c]">
                  <div className="text-[10px] font-mono uppercase text-[#645f57]">Stockpile Mass &amp; Rate</div>
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      type="number"
                      value={stockpileTonnes}
                      onChange={(e) => setStockpileTonnes(Math.max(10, Number(e.target.value) || 100))}
                      className="w-24 px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono text-xs"
                    />
                    <span className="text-xs font-mono">t @ {cur} {wasteSummary.estimatedRatePerTonne}/t</span>
                  </div>
                </div>
                <div className="p-3.5 rounded bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c]">
                  <div className="text-[10px] font-mono uppercase text-[#645f57]">Total Off-Site Disposal</div>
                  <div className="text-lg font-bold font-mono text-[#1d4e89] dark:text-[#93c5fd]">
                    {cur} {wasteSummary.totalDisposalCost.toLocaleString()}
                  </div>
                  {wasteSummary.immobilizationSavingsPotential > 0 && (
                    <div className="text-[10px] text-[#0f766e] dark:text-[#34d399]">
                      Immobilization saves ~{cur} {(wasteSummary.immobilizationSavingsPotential / 1000).toFixed(0)}k
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded overflow-x-auto">
                <div className="px-4 py-2.5 border-b border-[#e2dcd2] dark:border-[#2a2a2a] flex items-center justify-between">
                  <span className="text-xs font-bold">Total (SCC mg/kg) vs. Leachate (TCLP / ASLP mg/L) Matrix</span>
                  {onPushBoqItem && (
                    <button
                      type="button"
                      onClick={() => {
                        onPushBoqItem({
                          description: `Off-Site Disposal — ${wasteSummary.governingClass} (${wasteSummary.governingAnalyte})`,
                          category: 'Remediation CapEx',
                          unit: 'tonne',
                          quantity: stockpileTonnes,
                          unitRate: wasteSummary.estimatedRatePerTonne,
                        });
                        flash(`Pushed ${stockpileTonnes} t ${wasteSummary.governingClass} to BoQ Estimator.`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-[#0f766e] text-white hover:bg-[#115e59]"
                    >
                      <ArrowUpRight className="w-3 h-3" /> Push Disposal Cost to BoQ
                    </button>
                  )}
                </div>
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#f4f1ea] dark:bg-[#202020] font-mono text-[10px] uppercase">
                    <tr>
                      <th className="p-2.5">Analyte</th>
                      <th className="p-2.5">Total SCC (mg/kg)</th>
                      <th className="p-2.5">Leachate TCLP (mg/L)</th>
                      <th className="p-2.5">RCRA Code</th>
                      <th className="p-2.5">Classification</th>
                      <th className="p-2.5">Limiting Rule</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ece7de] dark:divide-[#262626] font-mono">
                    {wasteSummary.rows.map((r, idx) => (
                      <tr key={r.id}>
                        <td className="p-2 font-sans font-semibold">{r.analyte}</td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="any"
                            value={r.totalMgKg}
                            onChange={(e) => {
                              const v = Number(e.target.value) || 0;
                              setWasteInputs((prev) => prev.map((w, i) => (i === idx ? { ...w, totalMgKg: v } : w)));
                            }}
                            className="w-24 px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-transparent"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="any"
                            value={r.leachateMgL}
                            onChange={(e) => {
                              const v = Number(e.target.value) || 0;
                              setWasteInputs((prev) => prev.map((w, i) => (i === idx ? { ...w, leachateMgL: v } : w)));
                            }}
                            className="w-24 px-1.5 py-0.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-transparent"
                          />
                        </td>
                        <td className="p-2">{r.rule.rcraCode ?? '—'}</td>
                        <td className="p-2 font-sans font-semibold">
                          <span
                            className={
                              r.assignedClass.startsWith('Hazardous')
                                ? 'text-[#9f1d35] dark:text-[#f87171]'
                                : r.assignedClass.startsWith('Restricted')
                                ? 'text-[#b07d2b] dark:text-[#fbbf24]'
                                : 'text-[#0f766e] dark:text-[#34d399]'
                            }
                          >
                            {r.assignedClass}
                          </span>
                        </td>
                        <td className="p-2 font-sans text-[11px] text-[#524d46] dark:text-[#a8a298]">
                          {r.limitingCriterion}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: PHASE II ESA & RAP MULTI-PAGE PDF REPORT BUILDER */}
          {activeTab === 'rap' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-white dark:bg-[#18181b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-4 text-xs">
                <label className="block">
                  <span className="font-semibold">Report Title</span>
                  <input
                    type="text"
                    value={reportTitle}
                    onChange={(e) => setReportTitle(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold">Client / Statutory Authority</span>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold">Consulting Firm</span>
                  <input
                    type="text"
                    value={consultantFirm}
                    onChange={(e) => setConsultantFirm(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold">Project Reference</span>
                  <input
                    type="text"
                    value={projectNumber}
                    onChange={(e) => setProjectNumber(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212] font-mono"
                  />
                </label>

                <label className="md:col-span-2 block">
                  <span className="font-semibold">1. Executive Summary &amp; Statutory Determination</span>
                  <textarea
                    rows={3}
                    value={execSummary}
                    onChange={(e) => setExecSummary(e.target.value)}
                    className="mt-1 w-full p-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                  />
                </label>
                <label className="md:col-span-2 block">
                  <span className="font-semibold">3. Preferred Remediation Action Plan (RAP)</span>
                  <textarea
                    rows={3}
                    value={remStrategy}
                    onChange={(e) => setRemStrategy(e.target.value)}
                    className="mt-1 w-full p-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                  />
                </label>
                <label className="md:col-span-2 block">
                  <span className="font-semibold">4. Long-Term Monitoring (LTM) &amp; Stewardship Commitments</span>
                  <textarea
                    rows={2}
                    value={ltmCommitment}
                    onChange={(e) => setLtmCommitment(e.target.value)}
                    className="mt-1 w-full p-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-[#faf8f4] dark:bg-[#121212]"
                  />
                </label>

                <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#e2dcd2] dark:border-[#2a2a2a]">
                  <div className="text-[11px] font-mono text-[#645f57]">
                    Auto-embeds live ProUCL 95% UCL ({proUcl.recommendedUcl}), PARCC ({qaSummary.completenessPct}%), Waste ({wasteSummary.governingClass}) &amp; {receipt}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const fname = downloadPhase2RapPdf({
                        reportTitle,
                        clientName,
                        consultantFirm,
                        projectNumber,
                        site,
                        jurisdiction,
                        receipt,
                        proUcl,
                        qaQc: qaSummary,
                        waste: wasteSummary,
                        baseDirectCost,
                        executiveSummaryText: execSummary,
                        remediationStrategyText: remStrategy,
                        monitoringCommitmentText: ltmCommitment,
                      });
                      flash(`Generated & downloaded ${fname}`);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-semibold bg-[#b91c1c] hover:bg-[#991b1b] text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Multi-Page Phase II ESA / RAP PDF
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

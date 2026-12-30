import React, { useEffect, useMemo, useState } from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { solveSpatialSpde } from '../models/spdeKriging';
import { optimizeLtmWellNetwork } from '../models/ltmOptimizerAndHydrograph';
import { loadFirmBranding } from '../utils/brandingStore';
import { downloadCocPdf } from '../utils/deliverablePdfAndZip';
import { CalendarDays, Check, ClipboardCheck, Download, FileDown, FlaskConical, X } from 'lucide-react';

interface FieldOpsPlannerModalProps {
  open: boolean;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
}

const QUARTERS = ['Q1 (Mar)', 'Q2 (Jun)', 'Q3 (Sep)', 'Q4 (Dec)'] as const;

export const FieldOpsPlannerModal: React.FC<FieldOpsPlannerModalProps> = ({
  open,
  onClose,
  site,
  jurisdiction,
  receipt,
}) => {
  const [selectedQuarterIdx, setSelectedQuarterIdx] = useState<number>(0);
  const [labName, setLabName] = useState<string>('ALS Environmental / NATA Accredited Lab');
  const [samplerName, setSamplerName] = useState<string>('Field Hydrogeologist');
  const [cocDownloaded, setCocDownloaded] = useState(false);
  const [cocPdfDownloaded, setCocPdfDownloaded] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const ltm = useMemo(() => {
    const spde = solveSpatialSpde(site, jurisdiction, {
      roundT: 6,
      velocityMYr: site.groundTruth.seepageVelocityMYr,
      bearingDeg: 0,
      anisotropyRatio: 3.5,
      decayRateYr: 0.035,
      hurdleWeight: 0.55,
      covarianceKernel: 'exponential',
    });
    return optimizeLtmWellNetwork(site, jurisdiction, spde.wells, 850, 5);
  }, [site, jurisdiction]);

  if (!open) return null;

  const branding = loadFirmBranding(site.code);
  const isWellDueInQuarter = (tier: string, qIdx: number) => {
    if (tier === 'quarterly') return true;
    if (tier === 'semi_annual') return qIdx === 0 || qIdx === 2;
    return qIdx === 0;
  };

  const activeQuarterWells = ltm.wells.filter((w) =>
    isWellDueInQuarter(w.tier, selectedQuarterIdx)
  );
  const qcBlankCount = Math.max(2, Math.ceil(activeQuarterWells.length * 0.2));
  const totalBottles = (activeQuarterWells.length + qcBlankCount) * 3;
  const isPfas = site.analyte.toLowerCase().includes('pfa') || site.analyte.toLowerCase().includes('pfo');
  const bottleSpec = isPfas
    ? '3× 250 mL HDPE (PFAS-Free, Unpreserved, Ice 4°C)'
    : '2× 40 mL Amber VOA + 1× 500 mL Glass (HCl / Ice 4°C)';

  const handleDownloadCocHtml = () => {
    const rowsHtml = [
      ...activeQuarterWells.map(
        (w, i) =>
          `<tr><td>${i + 1}</td><td style="font-family:monospace;font-weight:700">${w.wellId}</td><td>${w.label}</td><td>Groundwater</td><td>${bottleSpec}</td><td>${site.analyte} (${jurisdiction.frameworkCode})</td><td>____ : ____</td></tr>`
      ),
      `<tr><td>QA1</td><td style="font-family:monospace;font-weight:700">FD-01</td><td>Intra-Lab Blind Duplicate</td><td>QA/QC</td><td>${bottleSpec}</td><td>RPD Check (&lt;30%)</td><td>____ : ____</td></tr>`,
      `<tr><td>QA2</td><td style="font-family:monospace;font-weight:700">RB-01</td><td>Rinsate / Trip Blank</td><td>QA/QC</td><td>${bottleSpec}</td><td>Cross-Contam Check</td><td>____ : ____</td></tr>`,
    ].join('');

    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><title>Chain of Custody — ${site.code} ${QUARTERS[selectedQuarterIdx]}</title>
<style>
  body { font-family: "IBM Plex Sans", Arial, sans-serif; color: #18181b; padding: 28px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; border: 1px solid #18181b; padding: 12px; margin: 14px 0; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 12px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f4f1ea; text-transform: uppercase; font-size: 10px; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 22px; }
  .box { border: 1px solid #18181b; padding: 12px; font-size: 11px; min-height: 70px; }
</style></head><body>
  <div style="font-family:monospace;font-size:11px;color:#9f1d35;font-weight:700">${branding.firmName} · LABORATORY CHAIN-OF-CUSTODY (CoC)</div>
  <h1>${site.code}: ${site.name} — ${QUARTERS[selectedQuarterIdx]} Field Sampling Dispatch</h1>
  <div class="meta">
    <div><strong>Project Ref:</strong> ${branding.projectRef}</div>
    <div><strong>Receiving Lab:</strong> ${labName}</div>
    <div><strong>Sampler:</strong> ${samplerName}</div>
    <div><strong>Analyte Suite:</strong> ${site.analyte}</div>
    <div><strong>Rule Graph:</strong> ${jurisdiction.frameworkCode}</div>
    <div><strong>Run Receipt:</strong> ${receipt}</div>
  </div>
  <table>
    <thead><tr><th>#</th><th>Sample / Bore ID</th><th>Location</th><th>Matrix</th><th>Containers &amp; Preservation</th><th>Requested Analysis</th><th>Time Collected</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sign">
    <div class="box"><strong>Relinquished By (Field Sampler):</strong><br/><br/>Signature: ______________________ Date/Time: ____________</div>
    <div class="box"><strong>Received By (Laboratory Sample Control):</strong><br/><br/>Signature: ______________________ Cooler Temp (°C): _____</div>
  </div>
</body></html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${site.code}_CoC_${QUARTERS[selectedQuarterIdx].slice(0, 2)}.html`;
    a.click();
    URL.revokeObjectURL(url);
    setCocDownloaded(true);
    window.setTimeout(() => setCocDownloaded(false), 2000);
  };

  const handleDownloadCocPdf = () => {
    const today = new Date().toISOString().slice(0, 10);
    downloadCocPdf({
      site,
      jurisdiction,
      receipt,
      firmName: branding.firmName,
      projectRef: branding.projectRef,
      targetLab: labName,
      samplerName,
      samplingDate: `${today}_${QUARTERS[selectedQuarterIdx].slice(0, 2)}`,
      includeDuplicates: true,
      includeFieldBlanks: true,
      bottles: isPfas
        ? [
            {
              container: '250 mL HDPE (PFAS-Free)',
              preservative: 'Unpreserved, Chilled <= 4 C',
              holdTimeDays: 14,
              methodCode: 'US EPA 1633 / PFAS NEMP',
            },
            {
              container: '125 mL HDPE Filtered (0.45 um)',
              preservative: 'HNO3 pH < 2 (Geochem / Fe2+)',
              holdTimeDays: 180,
              methodCode: 'US EPA 6020B',
            },
          ]
        : [
            {
              container: '40 mL Amber VOA Glass (x2)',
              preservative: 'HCl pH < 2, Zero Headspace, 4 C',
              holdTimeDays: 14,
              methodCode: 'US EPA 8260D',
            },
            {
              container: '500 mL Amber Glass',
              preservative: 'Chilled <= 4 C (SVOC / PAH)',
              holdTimeDays: 7,
              methodCode: 'US EPA 8270E',
            },
          ],
      selectedWells: activeQuarterWells.map((w) => ({
        id: w.wellId,
        label: w.label,
        aquiferUnit: w.tier === 'quarterly' ? 'Primary Plume' : 'Perimeter',
        depthM: w.depthM,
        priority: w.tier === 'quarterly' ? 'Critical' : 'Routine',
        rationale: `LTM Optimizer tier: ${w.tier}`,
      })),
      totalBottles,
      estLabCost: (activeQuarterWells.length + qcBlankCount) * 385,
    });
    setCocPdfDownloaded(true);
    window.setTimeout(() => setCocPdfDownloaded(false), 2200);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="field-ops-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col bg-[#faf8f4] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded-md shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#f4f1ea] dark:bg-[#1a1a1a] border-b border-[#cfc8bc] dark:border-[#2c2c2c] flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#0f766e] dark:text-[#34d399]">
              Field Operations &amp; Statutory Sampling Compliance
            </div>
            <h2
              id="field-ops-title"
              className="font-editorial text-xl font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5"
            >
              Quarterly Sampling Calendar &amp; Chain-of-Custody (CoC) Planner · {site.code}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[#524d46] dark:text-[#a8a298] hover:bg-[#e5dfd4] dark:hover:bg-[#2a2a2a]"
            aria-label="Close sampling planner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Quarter Selector & CoC Metadata */}
          <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#f4f1ea] dark:bg-[#191919] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-[#1d4e89] dark:text-[#93c5fd] mr-1" />
              {QUARTERS.map((q, idx) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setSelectedQuarterIdx(idx)}
                  className={`px-3 py-1.5 rounded font-medium whitespace-nowrap ${
                    selectedQuarterIdx === idx
                      ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#111]'
                      : 'bg-white dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#333] text-[#524d46] dark:text-[#a8a298]'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={labName}
                onChange={(e) => setLabName(e.target.value)}
                aria-label="Receiving laboratory name"
                className="w-48 px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#141414] text-xs"
              />
              <input
                type="text"
                value={samplerName}
                onChange={(e) => setSamplerName(e.target.value)}
                aria-label="Field sampler name"
                className="w-36 px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#141414] text-xs"
              />
              <button
                type="button"
                onClick={handleDownloadCocPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded bg-[#9f1d35] text-white hover:opacity-90 whitespace-nowrap"
              >
                {cocPdfDownloaded ? <Check className="w-3.5 h-3.5" /> : <FileDown className="w-3.5 h-3.5" />}
                {cocPdfDownloaded ? 'CoC PDF Saved' : 'Download CoC PDF'}
              </button>
              <button
                type="button"
                onClick={handleDownloadCocHtml}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded bg-[#0f766e] text-white hover:opacity-90 whitespace-nowrap"
              >
                {cocDownloaded ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                {cocDownloaded ? 'CoC HTML Saved' : 'Export HTML CoC'}
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                Bores Due in {QUARTERS[selectedQuarterIdx]}
              </div>
              <div className="text-xl font-mono font-bold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                {activeQuarterWells.length} / {ltm.wells.length}
              </div>
              <div className="text-[11px] text-[#0f766e] dark:text-[#34d399]">
                Fed by SPDE LTM Optimizer
              </div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">QA/QC Field Blanks &amp; Dups</div>
              <div className="text-xl font-mono font-bold tabular-nums text-[#1d4e89] dark:text-[#93c5fd]">
                +{qcBlankCount} QA
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                10% Dup + Trip &amp; Rinsate
              </div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Bottle Order Estimate</div>
              <div className="text-xl font-mono font-bold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                {totalBottles} bottles
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d] truncate" title={bottleSpec}>
                {isPfas ? 'HDPE PFAS-Free' : 'Amber VOA + Glass'}
              </div>
            </div>
            <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Annual LTM Savings</div>
              <div className="text-xl font-mono font-bold tabular-nums text-[#0f766e] dark:text-[#34d399]">
                {ltm.savingsPct.toFixed(0)}% Cut
              </div>
              <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                {jurisdiction.currency} {Math.round(ltm.annualSavings).toLocaleString()}/yr saved
              </div>
            </div>
          </div>

          {/* Annual Calendar Matrix */}
          <div className="overflow-x-auto border border-[#cfc8bc] dark:border-[#2c2c2c] rounded bg-white dark:bg-[#18181b]">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-[#f4f1ea] dark:bg-[#1f1f1f] border-b border-[#cfc8bc] dark:border-[#2c2c2c] text-[11px] text-[#524d46] dark:text-[#a8a298]">
                  <th className="py-2.5 px-3 font-semibold">Bore ID</th>
                  <th className="py-2.5 px-3 font-semibold">Location &amp; Depth</th>
                  <th className="py-2.5 px-3 font-semibold">Tier</th>
                  {QUARTERS.map((q, idx) => (
                    <th
                      key={q}
                      className={`py-2.5 px-2 font-semibold text-center ${
                        selectedQuarterIdx === idx ? 'text-[#9f1d35] dark:text-[#f87171]' : ''
                      }`}
                    >
                      {q}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 font-semibold">Preservation Protocol</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5dfd4] dark:divide-[#262626]">
                {ltm.wells.map((w) => (
                  <tr key={w.wellId} className="hover:bg-[#faf8f4] dark:hover:bg-[#1e1e1e]">
                    <td className="py-2 px-3 font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                      {w.wellId}
                    </td>
                    <td className="py-2 px-3 text-[#524d46] dark:text-[#a8a298]">
                      {w.label} <span className="font-mono text-[10px]">({w.depthM}m)</span>
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap">
                      {w.tier === 'quarterly'
                        ? 'Quarterly'
                        : w.tier === 'semi_annual'
                        ? 'Semi-Annual'
                        : 'Annual'}
                    </td>
                    {QUARTERS.map((q, idx) => {
                      const due = isWellDueInQuarter(w.tier, idx);
                      return (
                        <td key={q} className="py-2 px-2 text-center font-mono">
                          {due ? (
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-xs bg-[#0f766e]/15 text-[#0f766e] dark:text-[#34d399] font-bold">
                              ✓
                            </span>
                          ) : (
                            <span className="text-[#c5bfb5] dark:text-[#383838]">—</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="py-2 px-3 text-[11px] text-[#645f57] dark:text-[#9c968d]">
                      <span className="inline-flex items-center gap-1">
                        <FlaskConical className="w-3 h-3 shrink-0" />
                        {isPfas ? 'HDPE PFAS-Free · 4°C' : 'Amber VOA · HCl · 4°C'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#645f57] dark:text-[#9c968d] pt-1">
            <span className="inline-flex items-center gap-1.5">
              <ClipboardCheck className="w-3.5 h-3.5 text-[#0f766e]" />
              CoC dispatch sheet includes blind duplicate (FD-01) and trip/rinsate blank (RB-01) lines automatically.
            </span>
            <button
              type="button"
              onClick={handleDownloadCocPdf}
              className="inline-flex items-center gap-1 font-medium text-[#18181b] dark:text-[#f3f1ec] hover:underline whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              {cocPdfDownloaded ? 'CoC PDF Downloaded' : 'Download Schedule PDF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

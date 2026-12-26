import React, { useEffect, useMemo, useState } from 'react';
import { fitTobitLognormalPosterior } from '../models/cvarReuse';
import { downloadBiasScorecardPng } from '../utils/scorecardExport';
import { computeRunReceipt } from '../utils/reproducibility';
import { ArrowRight, Calculator, Check, Copy, ImageDown, Link2, RotateCcw, X } from 'lucide-react';

interface QuickBiasCalculatorModalProps {
  open: boolean;
  onClose: () => void;
  currency: string;
  initialReadings?: string | null;
  onOpenFullSolver: () => void;
}

const DEFAULT_READINGS = '<1.0, <1.0, <2.0, 1.6, 2.4, <1.5, 4.8, 6.2, <2.0, 9.1';

export const QuickBiasCalculatorModal: React.FC<QuickBiasCalculatorModalProps> = ({
  open,
  onClose,
  currency,
  initialReadings = null,
  onOpenFullSolver,
}) => {
  const [rawInput, setRawInput] = useState(initialReadings || DEFAULT_READINGS);
  const [volumeM3, setVolumeM3] = useState(300);
  const [reuseCap, setReuseCap] = useState(5.0);
  const [reuseCost, setReuseCost] = useState(55);
  const [landfillCost, setLandfillCost] = useState(175);
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (initialReadings) {
      setRawInput(initialReadings);
    }
  }, [initialReadings]);

  const analysis = useMemo(() => {
    if (!open) return null;
    const tokens = rawInput
      .split(/[\n,;]+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    const obs: number[] = [];
    const lor: number[] = [];
    const detected: number[] = [];

    for (const tok of tokens) {
      const isNd = /^<|^nd\b/i.test(tok);
      const num = parseFloat(tok.replace(/^<\s*|^nd\s*/i, ''));
      if (!Number.isFinite(num) || num <= 0) continue;
      obs.push(num);
      lor.push(isNd ? num : Math.min(1.0, num));
      detected.push(isNd ? 0 : 1);
    }

    if (obs.length < 2) {
      return null;
    }

    const post = fitTobitLognormalPosterior('QUICK', 'Quick Stockpile', obs, lor, detected, 320, 42);
    const biasPct =
      post.posteriorMean > 0
        ? ((post.naiveHalfLorMean - post.posteriorMean) / post.posteriorMean) * 100
        : 0;
    const reuseEligibleTobit = post.posteriorMean <= reuseCap;
    const landfillTotal = volumeM3 * landfillCost;
    const reuseTotal = volumeM3 * reuseCost;
    const potentialSavings = reuseEligibleTobit ? Math.max(0, landfillTotal - reuseTotal) : 0;

    return {
      post,
      biasPct,
      reuseEligibleTobit,
      landfillTotal,
      reuseTotal,
      potentialSavings,
    };
  }, [open, rawInput, volumeM3, reuseCap, reuseCost, landfillCost]);

  if (!open) return null;

  const auditReceipt = computeRunReceipt({
    rawInput,
    volumeM3,
    reuseCap,
    reuseCost,
    landfillCost,
  });

  const handleCopySummary = () => {
    if (!analysis) return;
    const text = `Telluris CLM Quick ½-LOR Bias Diagnostic | n=${analysis.post.nObs} (${(
      analysis.post.censoringRate * 100
    ).toFixed(0)}% <LOR) | Naive ½-LOR Mean: ${analysis.post.naiveHalfLorMean.toFixed(
      2
    )} µg/kg vs. Tobit-Lognormal MAP Mean: ${analysis.post.posteriorMean.toFixed(
      2
    )} µg/kg (${analysis.biasPct >= 0 ? '+' : ''}${analysis.biasPct.toFixed(
      1
    )}% distortion) | Upper p95: ${analysis.post.p95.toFixed(
      2
    )} µg/kg | Est. Reuse Savings (${volumeM3} m³): ${analysis.potentialSavings.toLocaleString()} ${currency} | Receipt: ${auditReceipt}`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadScorecard = () => {
    if (!analysis) return;
    downloadBiasScorecardPng({
      nObs: analysis.post.nObs,
      nCensored: analysis.post.nCensored,
      censoringRate: analysis.post.censoringRate,
      tobitMean: analysis.post.posteriorMean,
      naiveHalfLorMean: analysis.post.naiveHalfLorMean,
      p95: analysis.post.p95,
      biasPct: analysis.biasPct,
      reuseCap,
      volumeM3,
      potentialSavings: analysis.potentialSavings,
      currency,
      reuseEligible: analysis.reuseEligibleTobit,
      receipt: auditReceipt,
    });
  };

  const handleCopyAuditPermalink = () => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('audit', encodeURIComponent(rawInput.trim()));
      navigator.clipboard?.writeText(url.toString());
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore URL serialization errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Half-LOR Bias and Reuse Savings Calculator"
    >
      <div className="w-full max-w-2xl bg-[#f4f1ea] dark:bg-[#151515] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded-md overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#cfc8bc] dark:border-[#2a2a2a] flex items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9a7332]">
              30-SECOND DIAGNOSTIC CALCULATOR
            </div>
            <h2 className="font-editorial text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />
              ½-LOR Censoring Bias &amp; Reuse Savings Estimator
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calculator"
            className="p-2 rounded text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc] dark:hover:bg-[#222222]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="quick-lor-input"
                className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]"
              >
                Paste NATA Lab Readings (µg/kg — prefix non-detects with <code className="font-mono">&lt;</code>)
              </label>
              <button
                type="button"
                onClick={() => setRawInput(DEFAULT_READINGS)}
                className="inline-flex items-center gap-1 text-[11px] text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white"
              >
                <RotateCcw className="w-3 h-3" />
                Reset sample
              </button>
            </div>
            <textarea
              id="quick-lor-input"
              rows={2}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder="<1.0, <1.0, 2.4, 5.1, <2.0, 8.3"
              className="w-full px-3 py-2 text-xs font-mono bg-[#f8f5ef] dark:bg-[#1d1d1d] border border-[#cfc8bc] dark:border-[#333333] rounded focus:outline-none focus:border-[#b91c1c]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] text-[#645f57] dark:text-[#9c968d] mb-1">
                Stockpile (m³)
              </label>
              <input
                type="number"
                min={10}
                step={50}
                value={volumeM3}
                onChange={(e) => setVolumeM3(Math.max(10, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#f8f5ef] dark:bg-[#1d1d1d] border border-[#cfc8bc] dark:border-[#333333] rounded"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#645f57] dark:text-[#9c968d] mb-1">
                Reuse Cap (µg/kg)
              </label>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={reuseCap}
                onChange={(e) => setReuseCap(Math.max(0.5, Number(e.target.value) || 0.5))}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#f8f5ef] dark:bg-[#1d1d1d] border border-[#cfc8bc] dark:border-[#333333] rounded"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#645f57] dark:text-[#9c968d] mb-1">
                Reuse Cost ({currency}/m³)
              </label>
              <input
                type="number"
                min={5}
                step={5}
                value={reuseCost}
                onChange={(e) => setReuseCost(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#f8f5ef] dark:bg-[#1d1d1d] border border-[#cfc8bc] dark:border-[#333333] rounded"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#645f57] dark:text-[#9c968d] mb-1">
                Landfill ({currency}/m³)
              </label>
              <input
                type="number"
                min={10}
                step={5}
                value={landfillCost}
                onChange={(e) => setLandfillCost(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#f8f5ef] dark:bg-[#1d1d1d] border border-[#cfc8bc] dark:border-[#333333] rounded"
              />
            </div>
          </div>

          {analysis ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
                  <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    Tobit-Lognormal Mean
                  </div>
                  <div className="font-mono tabular-nums text-lg font-bold text-[#1d4e89] dark:text-[#60a5fa] mt-0.5">
                    {analysis.post.posteriorMean.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-[#716b63] dark:text-[#8c867e]">
                    µg/kg · p95 = {analysis.post.p95.toFixed(1)}
                  </div>
                </div>
                <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
                  <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    Naive ½-LOR Mean
                  </div>
                  <div className="font-mono tabular-nums text-lg font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5">
                    {analysis.post.naiveHalfLorMean.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-[#716b63] dark:text-[#8c867e]">
                    {analysis.post.nCensored}/{analysis.post.nObs} censored ({(analysis.post.censoringRate * 100).toFixed(0)}%)
                  </div>
                </div>
                <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
                  <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    ½-LOR Bias Distortion
                  </div>
                  <div className="font-mono tabular-nums text-lg font-bold text-[#b91c1c] dark:text-[#f87171] mt-0.5">
                    {analysis.biasPct >= 0 ? '+' : ''}
                    {analysis.biasPct.toFixed(1)}%
                  </div>
                  <div className="text-[10px] text-[#716b63] dark:text-[#8c867e]">
                    vs. exact Tobit MAP
                  </div>
                </div>
                <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1b1b1b]">
                  <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    Est. Reuse Arbitrage
                  </div>
                  <div className="font-mono tabular-nums text-lg font-bold text-[#0f766e] dark:text-[#34d399] mt-0.5">
                    {analysis.potentialSavings > 0
                      ? `${Math.round(analysis.potentialSavings).toLocaleString()}`
                      : '0'}
                  </div>
                  <div className="text-[10px] text-[#716b63] dark:text-[#8c867e]">
                    {currency} vs. 100% landfill
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] text-xs text-[#3f3f46] dark:text-[#d4d0c8] leading-relaxed">
                {analysis.reuseEligibleTobit ? (
                  <>
                    <strong className="text-[#0f766e] dark:text-[#34d399]">
                      Beneficial Reuse Candidate:
                    </strong>{' '}
                    Tobit-Lognormal posterior mean ({analysis.post.posteriorMean.toFixed(2)} µg/kg) clears the {reuseCap} µg/kg cap, unlocking up to{' '}
                    <strong className="font-mono">
                      {Math.round(analysis.potentialSavings).toLocaleString()} {currency}
                    </strong>{' '}
                    in disposal savings—however, upper p95 tail ({analysis.post.p95.toFixed(1)} µg/kg) requires stochastic CVaR hedging against clawback risk.
                  </>
                ) : (
                  <>
                    <strong className="text-[#b91c1c] dark:text-[#f87171]">
                      Exceeds Direct Reuse Cap:
                    </strong>{' '}
                    Tobit-Lognormal mean ({analysis.post.posteriorMean.toFixed(2)} µg/kg) exceeds {reuseCap} µg/kg. Partition into strata and solve the multi-lot DRO-CVaR linear program to evaluate encapsulated fill or targeted sub-lot segregation.
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] text-xs text-[#645f57] dark:text-[#9c968d]">
              Enter at least 2 valid numeric readings (e.g. <code className="font-mono">&lt;1.0, 2.4, 6.2</code>) to fit the exact Tobit-Lognormal Laplace posterior.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#cfc8bc] dark:border-[#2a2a2a] bg-[#ece7de] dark:bg-[#111111] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadScorecard}
              disabled={!analysis}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1d4e89] hover:bg-[#163d6b] rounded disabled:opacity-40"
            >
              <ImageDown className="w-3.5 h-3.5" />
              Publication Card (PNG)
            </button>
            <button
              type="button"
              onClick={handleCopyAuditPermalink}
              disabled={!analysis}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1f1f1f] border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c] disabled:opacity-40"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              {copiedLink ? 'Audit Link Copied' : 'Share Link'}
            </button>
            <button
              type="button"
              onClick={handleCopySummary}
              disabled={!analysis}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1f1f1f] border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c] disabled:opacity-40"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied ? 'Copied' : 'Copy Text'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullSolver();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#b91c1c] rounded"
          >
            Open Full DRO-CVaR Solver
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

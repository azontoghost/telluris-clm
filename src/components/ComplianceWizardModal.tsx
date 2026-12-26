import React, { useMemo, useState } from 'react';
import {
  BENCHMARK_SITES,
  BenchmarkSiteId,
  JURISDICTIONS,
  JurisdictionId,
} from '../data/benchmarks';
import { solveCvarReuse } from '../models/cvarReuse';
import { computeEvsiAnalysis } from '../models/advancedDecisionScience';
import type { ActiveModuleId } from '../utils/reproducibility';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  ShieldCheck,
  Wand2,
  X,
} from 'lucide-react';

interface ComplianceWizardModalProps {
  open: boolean;
  onClose: () => void;
  currentSiteId: BenchmarkSiteId;
  currentJurisdictionId: JurisdictionId;
  onApplyRecommendation: (plan: {
    siteId: BenchmarkSiteId;
    jurisdictionId: JurisdictionId;
    censoringFraction: number;
    riskAversionGamma: number;
    wassersteinRadius: number;
    targetModule: ActiveModuleId;
    summaryNote: string;
  }) => void;
}

type RiskPosture = 'conservative' | 'balanced' | 'cost_optimal';

const POSTURE_MAP: Record<
  RiskPosture,
  { label: string; desc: string; gamma: number; eps: number }
> = {
  conservative: {
    label: 'Regulator / Conservative',
    desc: 'Prioritizes zero clawback liability and strong distributional robustness (γ=1.5, ε=0.14).',
    gamma: 1.5,
    eps: 0.14,
  },
  balanced: {
    label: 'Balanced Consultant (Recommended)',
    desc: 'Targets the Pareto knee combining substantial reuse savings with bounded 95% CVaR (γ=0.75, ε=0.06).',
    gamma: 0.75,
    eps: 0.06,
  },
  cost_optimal: {
    label: 'Capital-Constrained Reuse',
    desc: 'Maximizes landfill diversion subject to hard statutory caps and anti-dilution masks (γ=0.30, ε=0.03).',
    gamma: 0.3,
    eps: 0.03,
  },
};

export const ComplianceWizardModal: React.FC<ComplianceWizardModalProps> = ({
  open,
  onClose,
  currentSiteId,
  currentJurisdictionId,
  onApplyRecommendation,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [siteId, setSiteId] = useState<BenchmarkSiteId>(currentSiteId);
  const [jurisdictionId, setJurisdictionId] = useState<JurisdictionId>(currentJurisdictionId);
  const [readingsText, setReadingsText] = useState<string>(
    '<0.02, <0.02, <0.05, 0.14, 0.38, <0.02, 1.25, 2.80, <0.05, 0.62'
  );
  const [volumeM3, setVolumeM3] = useState<number>(450);
  const [posture, setPosture] = useState<RiskPosture>('balanced');

  const parsedLab = useMemo(() => {
    const tokens = readingsText
      .split(/[\s,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    let total = 0;
    let censored = 0;
    let halfLorSum = 0;
    let maxVal = 0;
    for (const tok of tokens) {
      const isLt = tok.startsWith('<');
      const num = parseFloat(isLt ? tok.slice(1) : tok);
      if (!Number.isFinite(num) || num <= 0) continue;
      total++;
      if (isLt) {
        censored++;
        halfLorSum += num * 0.5;
      } else {
        halfLorSum += num;
        if (num > maxVal) maxVal = num;
      }
    }
    const censRate = total > 0 ? censored / total : 0.42;
    return {
      total,
      censored,
      censRate,
      halfLorMean: total > 0 ? halfLorSum / total : 0,
      maxVal,
    };
  }, [readingsText]);

  const selectedSite = BENCHMARK_SITES[siteId] ?? BENCHMARK_SITES.site_afff_pfas;
  const selectedJur = JURISDICTIONS[jurisdictionId] ?? JURISDICTIONS.tasmania;
  const postureCfg = POSTURE_MAP[posture];

  const recommendation = useMemo(() => {
    if (!open) return null;
    const cvar = solveCvarReuse(selectedSite, selectedJur, {
      volumeScale: Math.max(0.4, volumeM3 / 300),
      riskAversionGamma: postureCfg.gamma,
      alpha: 0.95,
      lorMultiplier: 0.8 + parsedLab.censRate * 1.1,
      reuseBlendCap: 5.0,
      encapBlendCap: 15.0,
      allowL3Reuse: false,
      enforceBlendingCaps: !selectedJur.blendingPermitted,
      wassersteinRadius: postureCfg.eps,
    });
    const evsi = computeEvsiAnalysis(cvar, postureCfg.gamma, 580);
    const totalVol =
      cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3 + cvar.currentNode.volLandfillM3;
    const divertedPct =
      totalVol > 0
        ? ((cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3) / totalVol) * 100
        : 0;
    const targetModule: ActiveModuleId =
      parsedLab.censRate >= 0.52 ? 'econometrics' : 'cvar';
    return { cvar, evsi, divertedPct, targetModule };
  }, [open, selectedSite, selectedJur, volumeM3, postureCfg, parsedLab.censRate]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Guided Compliance Decision Wizard"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#f4f1ea] dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded-md overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#cfc8bc] dark:border-[#262626] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Wand2 className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#645f57] dark:text-[#9c968d]">
                Step {step} of 4 · Guided Compliance Decision Wizard
              </div>
              <h2 className="font-editorial text-lg font-bold">
                Configure Site, Censoring Risk &amp; Reuse Action Plan
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#716b63] hover:text-[#18181b] dark:hover:text-white rounded"
            aria-label="Close wizard"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="grid grid-cols-4 border-b border-[#cfc8bc] dark:border-[#262626] bg-[#efebe3] dark:bg-[#101010] text-[11px] font-medium">
          {[
            [1, '1. Site & Rule'],
            [2, '2. Lab <LOR'],
            [3, '3. Risk Posture'],
            [4, '4. Action Plan'],
          ].map(([n, lbl]) => (
            <button
              key={n}
              type="button"
              onClick={() => setStep(n as 1 | 2 | 3 | 4)}
              className={`py-2.5 px-3 text-center border-b-2 ${
                step === n
                  ? 'border-[#b91c1c] text-[#18181b] dark:text-white font-semibold'
                  : 'border-transparent text-[#645f57] dark:text-[#9c968d]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="wiz-site" className="block text-xs font-semibold mb-1.5">
                  Site / Contaminant Archetype
                </label>
                <select
                  id="wiz-site"
                  value={siteId}
                  onChange={(e) => setSiteId(e.target.value as BenchmarkSiteId)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-[#1b1b1b] border border-[#cfc8bc] dark:border-[#303030] rounded"
                >
                  {Object.values(BENCHMARK_SITES).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code}: {s.name} ({s.analyte} · {s.country})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-1.5">
                  {selectedSite.description}
                </p>
              </div>

              <div>
                <label htmlFor="wiz-jur" className="block text-xs font-semibold mb-1.5">
                  Statutory Regulatory Rule Graph
                </label>
                <select
                  id="wiz-jur"
                  value={jurisdictionId}
                  onChange={(e) => setJurisdictionId(e.target.value as JurisdictionId)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-[#1b1b1b] border border-[#cfc8bc] dark:border-[#303030] rounded"
                >
                  {Object.values(JURISDICTIONS).map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.name} ({j.frameworkCode})
                    </option>
                  ))}
                </select>
                <div className="mt-2 text-xs font-mono text-[#524d46] dark:text-[#a8a298]">
                  GW Trigger:{' '}
                  <strong>
                    {(selectedSite.baseGwCriterion * selectedJur.gwThresholdMultiplier).toFixed(3)}{' '}
                    {selectedSite.gwUnit}
                  </strong>{' '}
                  · Penalty Cap: {selectedJur.currency} {selectedJur.statutoryPenaltyK}k · Blending:{' '}
                  {selectedJur.blendingPermitted ? 'Permitted w/ Cap' : 'Strict Anti-Dilution'}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="wiz-readings" className="block text-xs font-semibold mb-1.5">
                  Paste Lab Sample Readings (prefix non-detects with &lt;, e.g. &lt;0.02)
                </label>
                <textarea
                  id="wiz-readings"
                  rows={4}
                  value={readingsText}
                  onChange={(e) => setReadingsText(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-[#1b1b1b] border border-[#cfc8bc] dark:border-[#303030] rounded"
                />
              </div>
              <div className="grid grid-cols-3 gap-3 p-3.5 rounded bg-[#faf7f1] dark:bg-[#1a1a1a] border border-[#d6cfc3] dark:border-[#2a2a2a] text-xs">
                <div>
                  <div className="text-[#645f57] dark:text-[#9c968d]">Samples Parsed</div>
                  <div className="font-mono text-lg font-semibold tabular-nums">
                    {parsedLab.total}
                  </div>
                </div>
                <div>
                  <div className="text-[#645f57] dark:text-[#9c968d]">Left-Censoring (&lt;LOR)</div>
                  <div
                    className={`font-mono text-lg font-semibold tabular-nums ${
                      parsedLab.censRate >= 0.4
                        ? 'text-[#b91c1c] dark:text-[#f87171]'
                        : 'text-[#0f766e] dark:text-[#34d399]'
                    }`}
                  >
                    {(parsedLab.censRate * 100).toFixed(0)}%
                  </div>
                </div>
                <div>
                  <div className="text-[#645f57] dark:text-[#9c968d]">Peak Detected</div>
                  <div className="font-mono text-lg font-semibold tabular-nums">
                    {parsedLab.maxVal.toFixed(2)}
                  </div>
                </div>
              </div>
              <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed flex items-start gap-2">
                <FlaskConical className="w-4 h-4 text-[#1d4e89] shrink-0 mt-0.5" />
                {parsedLab.censRate >= 0.35
                  ? 'High non-detect rate detected: Telluris will automatically couple exact Tobit-Lognormal MLE into Models A–C instead of biased ½-LOR substitution.'
                  : 'Moderate censoring detected: Tobit likelihood will safeguard upper tail quantiles while maintaining tight variance estimates.'}
              </p>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <div className="flex items-baseline justify-between mb-1.5">
                  <label htmlFor="wiz-vol" className="text-xs font-semibold">
                    Excavation Stockpile Volume
                  </label>
                  <span className="font-mono text-xs font-semibold tabular-nums">
                    {volumeM3.toLocaleString()} m³
                  </span>
                </div>
                <input
                  id="wiz-vol"
                  type="range"
                  min={150}
                  max={1800}
                  step={50}
                  value={volumeM3}
                  onChange={(e) => setVolumeM3(parseInt(e.target.value, 10))}
                  className="sci-slider"
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold">Decision Risk Posture</div>
                {(Object.keys(POSTURE_MAP) as RiskPosture[]).map((key) => {
                  const cfg = POSTURE_MAP[key];
                  const active = posture === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPosture(key)}
                      className={`w-full text-left p-3.5 rounded border ${
                        active
                          ? 'border-[#b91c1c] bg-[#faf7f1] dark:bg-[#1e1616]'
                          : 'border-[#d6cfc3] dark:border-[#2a2a2a] bg-white/60 dark:bg-[#181818]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">{cfg.label}</span>
                        <span className="font-mono text-[11px] text-[#645f57] dark:text-[#9c968d]">
                          γ={cfg.gamma.toFixed(2)} · ε={cfg.eps.toFixed(2)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#524d46] dark:text-[#a8a298] mt-1">
                        {cfg.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 4 && recommendation && (
            <div className="space-y-4">
              <div className="p-4 rounded bg-[#eef5f3] dark:bg-[#10201c] border border-[#9fd0c4] dark:border-[#1e3d36] space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0f766e] dark:text-[#34d399]">
                  <ShieldCheck className="w-4 h-4" />
                  Recommended Statutory Compliance &amp; Reuse Plan
                </div>
                <p className="text-xs text-[#27272a] dark:text-[#d4cfc6] leading-relaxed">
                  Under <strong>{selectedJur.name}</strong>, divert{' '}
                  <strong>{recommendation.divertedPct.toFixed(1)}%</strong> of the {volumeM3} m³
                  stockpile via DRO-CVaR dispatch, saving{' '}
                  <strong>
                    {selectedJur.currency}{' '}
                    {Math.round(recommendation.cvar.savingsVsLandfillAud).toLocaleString()}
                  </strong>{' '}
                  ({recommendation.cvar.savingsPct.toFixed(1)}%) vs all-landfill while capping 95%
                  clawback risk at{' '}
                  <strong>
                    {selectedJur.currency}{' '}
                    {Math.round(recommendation.cvar.currentNode.cvarAud).toLocaleString()}
                  </strong>
                  .
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded bg-[#faf7f1] dark:bg-[#1a1a1a] border border-[#d6cfc3] dark:border-[#2a2a2a]">
                  <div className="text-[#645f57] dark:text-[#9c968d]">Direct Disposal Cost</div>
                  <div className="font-mono text-base font-semibold mt-0.5 tabular-nums">
                    {selectedJur.currency}{' '}
                    {Math.round(recommendation.cvar.currentNode.directCostAud).toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded bg-[#faf7f1] dark:bg-[#1a1a1a] border border-[#d6cfc3] dark:border-[#2a2a2a]">
                  <div className="text-[#645f57] dark:text-[#9c968d]">Optimal Extra Samples</div>
                  <div className="font-mono text-base font-semibold mt-0.5 tabular-nums text-[#1d4e89] dark:text-[#60a5fa]">
                    +{recommendation.evsi.optimalExtraSamples} (Net {selectedJur.currency}{' '}
                    {Math.round(recommendation.evsi.maxNetEvsiAud).toLocaleString()})
                  </div>
                </div>
                <div className="p-3 rounded bg-[#faf7f1] dark:bg-[#1a1a1a] border border-[#d6cfc3] dark:border-[#2a2a2a] col-span-2 sm:col-span-1">
                  <div className="text-[#645f57] dark:text-[#9c968d]">Recommended Module</div>
                  <div className="font-mono text-base font-semibold mt-0.5">
                    {recommendation.targetModule === 'econometrics'
                      ? 'Model A (Bias Audit)'
                      : 'Model C (DRO-CVaR)'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#cfc8bc] dark:border-[#262626] bg-[#efebe3] dark:bg-[#101010] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#cfc8bc] dark:border-[#323232] disabled:opacity-40"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s))}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] rounded"
            >
              Next Step
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!recommendation) return;
                onApplyRecommendation({
                  siteId,
                  jurisdictionId,
                  censoringFraction: Math.max(0.1, Math.min(0.7, parsedLab.censRate)),
                  riskAversionGamma: postureCfg.gamma,
                  wassersteinRadius: postureCfg.eps,
                  targetModule: recommendation.targetModule,
                  summaryNote: `Applied Guided Plan for ${selectedSite.code} (${selectedJur.frameworkCode}, γ=${postureCfg.gamma.toFixed(2)})`,
                });
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0f766e] hover:bg-[#0d5f59] rounded"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Apply Plan &amp; Open Workbench
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

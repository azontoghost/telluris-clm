import React, { useMemo, useState } from 'react';
import { SlidersHorizontal, ChevronUp, ChevronDown, RotateCcw, Check, X } from 'lucide-react';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import type { NarrativePreset } from '../utils/reproducibility';
import { solveCvarReuse } from '../models/cvarReuse';
import { runDigitalTwin } from '../models/digitalTwin';

interface LiveWhatIfDockProps {
  open: boolean;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  currentOverrides: Partial<NarrativePreset['overrides']>;
  onApplyToWorkbench: (overrides: Partial<NarrativePreset['overrides']>) => void;
}

export const LiveWhatIfDock: React.FC<LiveWhatIfDockProps> = ({
  open,
  onClose,
  site,
  jurisdiction,
  currentOverrides,
  onApplyToWorkbench,
}) => {
  const [minimized, setMinimized] = useState(false);
  const [lorMult, setLorMult] = useState<number>(currentOverrides.lorMultiplier ?? 1.0);
  const [gamma, setGamma] = useState<number>(currentOverrides.riskAversionGamma ?? 0.6);
  const [rainDeltaPct, setRainDeltaPct] = useState<number>(
    Math.round((currentOverrides.rainfallDeltaPct ?? 0.2) * 100)
  );
  const [cutoffYr, setCutoffYr] = useState<number>(currentOverrides.remediationCutoffYr ?? 15);
  const [appliedFlash, setAppliedFlash] = useState(false);

  const baseline = useMemo(() => {
    const cvar = solveCvarReuse(site, jurisdiction, {
      volumeScale: 1.0,
      riskAversionGamma: currentOverrides.riskAversionGamma ?? 0.6,
      alpha: 0.95,
      lorMultiplier: currentOverrides.lorMultiplier ?? 1.0,
      reuseBlendCap: 5.0,
      encapBlendCap: 15.0,
      allowL3Reuse: false,
      enforceBlendingCaps: true,
      wassersteinRadius: currentOverrides.wassersteinRadius ?? 0.05,
    });
    const twin = runDigitalTwin(site, jurisdiction, {
      rainfallDeltaPct: currentOverrides.rainfallDeltaPct ?? 0.2,
      pumpingRateM3Day: 80,
      remediationCutoffYr: currentOverrides.remediationCutoffYr ?? 15,
      controlDecayHazard: currentOverrides.controlDecayHazard ?? 0.022,
    });
    return {
      cost: cvar.currentNode.directCostAud,
      cvar95: cvar.currentNode.cvarAud,
      arrivalYr: twin.medianArrivalYr ?? 55,
    };
  }, [site, jurisdiction, currentOverrides]);

  const live = useMemo(() => {
    const cvar = solveCvarReuse(site, jurisdiction, {
      volumeScale: 1.0,
      riskAversionGamma: gamma,
      alpha: 0.95,
      lorMultiplier: lorMult,
      reuseBlendCap: 5.0,
      encapBlendCap: 15.0,
      allowL3Reuse: false,
      enforceBlendingCaps: true,
      wassersteinRadius: currentOverrides.wassersteinRadius ?? 0.05,
    });
    const twin = runDigitalTwin(site, jurisdiction, {
      rainfallDeltaPct: rainDeltaPct / 100,
      pumpingRateM3Day: 80,
      remediationCutoffYr: cutoffYr,
      controlDecayHazard: currentOverrides.controlDecayHazard ?? 0.022,
    });
    const cost = cvar.currentNode.directCostAud;
    const cvar95 = cvar.currentNode.cvarAud;
    const arrivalYr = twin.medianArrivalYr ?? 55;
    const compliant = arrivalYr >= 50 && cvar95 < jurisdiction.statutoryPenaltyK * 500;
    return {
      cost,
      cvar95,
      arrivalYr,
      deltaCost: cost - baseline.cost,
      deltaCvar: cvar95 - baseline.cvar95,
      deltaArrival: arrivalYr - baseline.arrivalYr,
      compliant,
    };
  }, [site, jurisdiction, lorMult, gamma, rainDeltaPct, cutoffYr, currentOverrides, baseline]);

  if (!open) return null;

  const cur = jurisdiction.currency;

  const handleReset = () => {
    setLorMult(currentOverrides.lorMultiplier ?? 1.0);
    setGamma(currentOverrides.riskAversionGamma ?? 0.6);
    setRainDeltaPct(Math.round((currentOverrides.rainfallDeltaPct ?? 0.2) * 100));
    setCutoffYr(currentOverrides.remediationCutoffYr ?? 15);
  };

  const handleApply = () => {
    onApplyToWorkbench({
      lorMultiplier: lorMult,
      riskAversionGamma: gamma,
      rainfallDeltaPct: rainDeltaPct / 100,
      remediationCutoffYr: cutoffYr,
    });
    setAppliedFlash(true);
    window.setTimeout(() => setAppliedFlash(false), 1800);
  };

  return (
    <div
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-5xl rounded-md border border-[#b91c1c]/50 bg-[#faf8f4]/95 dark:bg-[#151515]/95 backdrop-blur-md shadow-2xl"
      role="region"
      aria-label="Live Global What-If Sensitivity Dock"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#1b1b1b] rounded-t-md">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#f87171]" />
          <span>Live What-If Sensitivity Dock</span>
          <span className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
            · {site.code} · {jurisdiction.frameworkCode}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#141414] hover:border-[#1d4e89] whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-[#0f766e] hover:bg-[#0d5f59] text-white whitespace-nowrap"
          >
            {appliedFlash ? <Check className="w-3 h-3" /> : null}
            {appliedFlash ? 'Applied' : 'Apply to Workbench'}
          </button>
          <button
            type="button"
            onClick={() => setMinimized((v) => !v)}
            className="p-1 rounded border border-[#cfc8bc] dark:border-[#333] text-[#645f57] hover:text-[#18181b] dark:hover:text-white"
            aria-label={minimized ? 'Expand What-If Dock' : 'Minimize What-If Dock'}
          >
            {minimized ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded border border-[#cfc8bc] dark:border-[#333] text-[#645f57] hover:text-[#b91c1c]"
            aria-label="Close What-If Dock"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* 4 Master Levers */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#524d46] dark:text-[#a8a298]">Lab LOR Multiplier</span>
                <span className="font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  {lorMult.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                className="sci-slider"
                min={0.5}
                max={2.5}
                step={0.05}
                value={lorMult}
                onChange={(e) => setLorMult(Number(e.target.value))}
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#524d46] dark:text-[#a8a298]">Risk Aversion γ</span>
                <span className="font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  {gamma.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                className="sci-slider"
                min={0}
                max={2.5}
                step={0.05}
                value={gamma}
                onChange={(e) => setGamma(Number(e.target.value))}
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#524d46] dark:text-[#a8a298]">Recharge / Rainfall ΔP</span>
                <span className="font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  {rainDeltaPct >= 0 ? `+${rainDeltaPct}%` : `${rainDeltaPct}%`}
                </span>
              </div>
              <input
                type="range"
                className="sci-slider"
                min={-30}
                max={45}
                step={5}
                value={rainDeltaPct}
                onChange={(e) => setRainDeltaPct(Number(e.target.value))}
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#524d46] dark:text-[#a8a298]">P&amp;T Stopping Cutoff</span>
                <span className="font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  Year {cutoffYr}
                </span>
              </div>
              <input
                type="range"
                className="sci-slider"
                min={5}
                max={35}
                step={1}
                value={cutoffYr}
                onChange={(e) => setCutoffYr(Number(e.target.value))}
              />
            </div>
          </div>

          {/* 4 Live Delta KPIs */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-2">
            <div className="p-2 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
              <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                Direct Cost
              </div>
              <div className="font-mono tabular-nums text-sm font-bold text-[#18181b] dark:text-[#f3f1ec]">
                {cur} {Math.round(live.cost).toLocaleString()}
              </div>
              <div
                className={`text-[10px] font-mono tabular-nums ${
                  live.deltaCost <= 0 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'
                }`}
              >
                {live.deltaCost >= 0 ? '+' : ''}
                {Math.round(live.deltaCost).toLocaleString()} vs active
              </div>
            </div>

            <div className="p-2 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
              <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                95% Tail CVaR
              </div>
              <div className="font-mono tabular-nums text-sm font-bold text-[#9f1d35] dark:text-[#f87171]">
                {cur} {Math.round(live.cvar95).toLocaleString()}
              </div>
              <div
                className={`text-[10px] font-mono tabular-nums ${
                  live.deltaCvar <= 0 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'
                }`}
              >
                {live.deltaCvar >= 0 ? '+' : ''}
                {Math.round(live.deltaCvar).toLocaleString()} vs active
              </div>
            </div>

            <div className="p-2 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
              <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                Receptor Arrival
              </div>
              <div className="font-mono tabular-nums text-sm font-bold text-[#1d4e89] dark:text-[#60a5fa]">
                {live.arrivalYr > 50 ? '> 50 yr' : `${live.arrivalYr.toFixed(1)} yr`}
              </div>
              <div className="text-[10px] font-mono tabular-nums text-[#645f57] dark:text-[#9c968d]">
                {live.deltaArrival >= 0 ? `+${live.deltaArrival.toFixed(1)}` : live.deltaArrival.toFixed(1)} yr shift
              </div>
            </div>

            <div className="p-2 rounded border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] flex flex-col justify-center">
              <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                Statutory Verdict
              </div>
              <div
                className={`font-mono text-xs font-bold mt-0.5 ${
                  live.compliant
                    ? 'text-[#0f766e] dark:text-[#34d399]'
                    : 'text-[#b91c1c] dark:text-[#f87171]'
                }`}
              >
                {live.compliant ? 'COMPLIANT BUFFER' : 'EXPOSURE WARNING'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

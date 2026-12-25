import React, { useState } from 'react';
import { ActiveModuleId, NarrativePresetId } from '../utils/reproducibility';
import { ArrowRight, BookOpenCheck, CheckCircle2, FileText, X } from 'lucide-react';

interface RefereeWalkthroughDrawerProps {
  open: boolean;
  onClose: () => void;
  onNavigateStep: (module: ActiveModuleId, presetId?: NarrativePresetId) => void;
  onOpenManuscriptKit: () => void;
  receipt: string;
}

interface TourStep {
  id: number;
  timeWindow: string;
  title: string;
  moduleLabel: string;
  targetModule: ActiveModuleId;
  presetId?: NarrativePresetId;
  claim: string;
  falsifiableCheck: string;
  actionLabel: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 1,
    timeWindow: '0:00 – 0:45',
    title: 'Expose ½-LOR Attenuation & Strategic Resampling Bias',
    moduleLabel: 'Model A · Econometrics',
    targetModule: 'econometrics',
    presetId: 'high_lor_matrix',
    claim:
      'Regulatory monitoring panels with 40–65% non-detects and endogenous notice resampling severely attenuate post-SMN compliance estimates under Naive ½-LOR OLS.',
    falsifiableCheck:
      'Inspect Panel B (Oaxaca Bias Decomposition) and verify CF-DiD maintains ~95% CI coverage while eliminating left-censoring and selection distortion.',
    actionLabel: 'Load High-LOR Stress & Open Econometrics',
  },
  {
    id: 2,
    timeWindow: '0:45 – 1:30',
    title: 'Test Advection-Dispersion SPDE & Counterfactual PRB Placement',
    moduleLabel: 'Model B · Spatial SPDE',
    targetModule: 'spde',
    claim:
      'Anisotropic advection-dispersion SPDE priors outperform isotropic kriging along the hydraulic gradient and quantify real-time remediation footprint savings.',
    falsifiableCheck:
      'Switch the canvas tool to "Draw PRB Barrier" or "Add Bore" to verify down-gradient exceedance area reduction (Δ Area m²) and local posterior SD collapse.',
    actionLabel: 'Open Interactive SPDE Canvas',
  },
  {
    id: 3,
    timeWindow: '1:30 – 2:15',
    title: 'Audit Wasserstein DRO-CVaR Frontier & Anti-Dilution Guardrails',
    moduleLabel: 'Model C · Reuse CVaR',
    targetModule: 'cvar',
    presetId: 'epa_variance',
    claim:
      'Rockafellar–Uryasev CVaR allocation with Type-1 Wasserstein robustness (ε_W) prices tail clawback liability and derives exact dual shadow prices on regulatory thresholds.',
    falsifiableCheck:
      'Confirm all 5/5 live pytest-equivalent contract checks pass, pin the baseline frontier, and vary ε_W or upload custom NATA lab CSV data.',
    actionLabel: 'Load EPA Variance Stress & Open CVaR',
  },
  {
    id: 4,
    timeWindow: '2:15 – 3:00',
    title: 'Inspect 50-Year Breakthrough Arrival & Global Regulatory Atlas',
    moduleLabel: 'Model E · Digital Twin & Atlas',
    targetModule: 'twin',
    presetId: 'wet_climate',
    claim:
      'Coupling +35% climate recharge with institutional control decay exposes post-cutoff plume rebound before the statutory 5-year review horizon.',
    falsifiableCheck:
      'Pin the baseline concentration curve, inspect T_arrive, then open the Manuscript Kit to export the SHA-256 stamped Decision Memorandum and BibTeX citation.',
    actionLabel: 'Load Wet Climate +35% & Open Digital Twin',
  },
];

export const RefereeWalkthroughDrawer: React.FC<RefereeWalkthroughDrawerProps> = ({
  open,
  onClose,
  onNavigateStep,
  onOpenManuscriptKit,
  receipt,
}) => {
  const [completedIds, setCompletedIds] = useState<number[]>([]);

  if (!open) return null;

  const handleTrigger = (step: TourStep) => {
    setCompletedIds((prev) => (prev.includes(step.id) ? prev : [...prev, step.id]));
    onNavigateStep(step.targetModule, step.presetId);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]">
      <div className="w-full max-w-xl bg-[#f4f1ea] dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec] border-l border-[#cfc8bc] dark:border-[#2a2a2a] h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#cfc8bc] dark:border-[#262626] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BookOpenCheck className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />
            <div>
              <h2 className="font-editorial text-lg font-bold leading-tight">
                3-Minute Referee Walkthrough
              </h2>
              <p className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                Falsifiability Protocol · Active Run {receipt}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc] dark:hover:bg-[#222222]"
            aria-label="Close walkthrough"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed">
            Follow this structured 4-step sequence to evaluate Telluris CLM’s statistical
            identification, spatial physics, stochastic optimization guardrails, and publication
            exports. Each button applies a reproducible stress-test preset and jumps directly to the
            active workbench stage.
          </p>

          <div className="space-y-3.5">
            {TOUR_STEPS.map((step) => {
              const done = completedIds.includes(step.id);
              return (
                <div
                  key={step.id}
                  className="bg-[#f8f5ef] dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#2b2b2b] rounded-md p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="text-[#b91c1c] dark:text-[#f87171] font-semibold">
                      STEP 0{step.id} · {step.timeWindow}
                    </span>
                    <span className="text-[#645f57] dark:text-[#9c968d] flex items-center gap-1">
                      {done && <CheckCircle2 className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />}
                      {step.moduleLabel}
                    </span>
                  </div>
                  <h3 className="font-editorial text-base font-bold text-[#18181b] dark:text-[#f3f1ec]">
                    {step.title}
                  </h3>
                  <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                    {step.claim}
                  </p>
                  <div className="text-[11px] bg-[#efebe3] dark:bg-[#141414] border border-[#d6d0c4] dark:border-[#262626] rounded px-3 py-2 text-[#475569] dark:text-[#c7c2b9]">
                    <strong className="text-[#18181b] dark:text-[#f3f1ec]">Referee Check:</strong>{' '}
                    {step.falsifiableCheck}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTrigger(step)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#b91c1c] rounded transition-colors"
                  >
                    {step.actionLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-6 py-4 border-t border-[#cfc8bc] dark:border-[#262626] bg-[#efebe3] dark:bg-[#121212] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onNavigateStep('portfolio');
              onClose();
            }}
            className="text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] hover:underline"
          >
            Jump to Natural Earth Global Atlas →
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenManuscriptKit();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#f8f5ef] dark:bg-[#1f1f1f] text-[#18181b] dark:text-[#f3f1ec] border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c] transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#f87171]" />
            Open Manuscript Kit &amp; Memo
          </button>
        </div>
      </div>
    </div>
  );
};

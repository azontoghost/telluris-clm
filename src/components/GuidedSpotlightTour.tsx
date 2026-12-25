import React, { useState } from 'react';
import { ActiveModuleId } from '../utils/reproducibility';
import { ArrowRight, Compass, X } from 'lucide-react';

interface GuidedSpotlightTourProps {
  open: boolean;
  onClose: () => void;
  onNavigateModule: (mod: ActiveModuleId) => void;
}

const TOUR_STEPS: {
  title: string;
  body: string;
  targetModule: ActiveModuleId;
  cta: string;
}[] = [
  {
    title: '1. Expose ½-LOR Attenuation Bias',
    body: 'Start in Econometrics to see how substituting ½-LOR for non-detects distorts treatment effects by >50%, while Tobit CF-DiD recovers ground truth.',
    targetModule: 'econometrics',
    cta: 'Open Econometrics',
  },
  {
    title: '2. Certify Conformal Bounds & Global Portfolio',
    body: 'In Frontier Lab, certify finite-sample compliance under heavy-tailed shocks, optimize capital across 9 global sites, and run the Inverse-Design solver.',
    targetModule: 'frontier',
    cta: 'Open Frontier Lab',
  },
  {
    title: '3. Explore 3D Multi-Layer Plumes & Federated Calibration',
    body: 'In Nexus v2/v4, orbit the 3-layer subsurface plume, ingest live EPA WQP / EU NORMAN CSVs, and run privacy-preserving federated conformal calibration.',
    targetModule: 'nexus',
    cta: 'Open Nexus Studio',
  },
  {
    title: '4. Export Tamper-Evident SHA-256 Filing Dossiers',
    body: 'Bundle your Executive Decision Memorandum, verified W3C JSON-LD SHA-256 audit certificate, and metrics into an audit-ready ZIP archive.',
    targetModule: 'nexus',
    cta: 'Go to Audit & Dossier',
  },
];

export const GuidedSpotlightTour: React.FC<GuidedSpotlightTourProps> = ({
  open,
  onClose,
  onNavigateModule,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  if (!open) return null;

  const step = TOUR_STEPS[stepIdx];

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-w-md w-full rounded-lg border border-[#cfc8bc] dark:border-[#333] bg-[#f8f5ef] dark:bg-[#141414] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#b91c1c] dark:text-[#f87171]">
            <Compass className="w-4 h-4" />
            Telluris Interactive Walkthrough ({stepIdx + 1}/{TOUR_STEPS.length})
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close walkthrough"
            className="text-[#6b645c] hover:text-[#18181b] dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h3 className="text-base font-serif font-semibold text-[#18181b] dark:text-white">
          {step.title}
        </h3>
        <p className="text-xs leading-relaxed text-[#524d46] dark:text-[#a8a298]">{step.body}</p>

        <div className="flex items-center justify-between pt-2 border-t border-[#e0d9ce] dark:border-[#262626]">
          <button
            type="button"
            onClick={() => {
              onNavigateModule(step.targetModule);
              onClose();
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f766e] dark:text-[#34d399] hover:underline"
          >
            {step.cta} <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => i - 1)}
                className="px-2.5 py-1 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] text-xs"
              >
                Back
              </button>
            )}
            {stepIdx < TOUR_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStepIdx((i) => i + 1)}
                className="px-3 py-1 rounded bg-[#b91c1c] text-white text-xs font-semibold"
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1 rounded bg-[#0f766e] text-white text-xs font-semibold"
              >
                Finish
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

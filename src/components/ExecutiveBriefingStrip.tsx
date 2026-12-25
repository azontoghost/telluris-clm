import React, { useState } from 'react';
import { ActiveModuleId, NarrativePresetId } from '../utils/reproducibility';
import { ArrowRight, ChevronDown, ChevronUp, Compass, Sparkles, Zap } from 'lucide-react';

interface ExecutiveBriefingStripProps {
  onSelectPreset: (presetId: NarrativePresetId, module?: ActiveModuleId) => void;
  onOpenModule: (module: ActiveModuleId) => void;
  onOpenQuickBias: () => void;
  onOpenTour?: () => void;
}

export const ExecutiveBriefingStrip: React.FC<ExecutiveBriefingStripProps> = ({
  onSelectPreset,
  onOpenModule,
  onOpenQuickBias,
  onOpenTour,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <section className="no-print mb-5 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#141414] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
          <Sparkles className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#f87171]" />
          <span>Guided Scientific Workflows</span>
          <span className="hidden sm:inline text-[#6b645c] dark:text-[#9c968d] font-normal">
            — Launch a one-click benchmark story or audit ½-LOR bias in 30 seconds
          </span>
        </div>
        <div className="flex items-center gap-2">
          {onOpenTour && (
            <button
              type="button"
              onClick={onOpenTour}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f8f5ef] dark:bg-[#1a1a1a] text-[11px] font-semibold text-[#18181b] dark:text-[#f3f1ec] hover:border-[#b91c1c]"
            >
              <Compass className="w-3 h-3 text-[#0f766e]" />
              Quick Tour
            </button>
          )}
          <button
            type="button"
            onClick={onOpenQuickBias}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#b91c1c] hover:bg-[#991b1b] text-white text-[11px] font-semibold transition-colors"
          >
            <Zap className="w-3 h-3" />
            30-Sec ½-LOR Challenge
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white"
          >
            {collapsed ? (
              <>
                Show <ChevronDown className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                Hide <ChevronUp className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
          <button
            type="button"
            onClick={() => onSelectPreset('high_lor_matrix', 'econometrics')}
            className="text-left p-3 rounded border border-[#dcd4c6] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1a1a1a] hover:border-[#b91c1c] transition-colors group"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#18181b] dark:text-white">
              <span>1. Expose ½-LOR Attenuation Bias</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#b91c1c] group-hover:translate-x-0.5 transition-transform" />
            </div>
            <p className="text-[11px] text-[#524d46] dark:text-[#a8a298] mt-1">
              See how 65% left-censoring distorts statutory compliance and how Tobit CF-DiD recovers truth.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenModule('frontier')}
            className="text-left p-3 rounded border border-[#dcd4c6] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1a1a1a] hover:border-[#b91c1c] transition-colors group"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#18181b] dark:text-white">
              <span>2. Certify Conformal Bounds &amp; Portfolio</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#b91c1c] group-hover:translate-x-0.5 transition-transform" />
            </div>
            <p className="text-[11px] text-[#524d46] dark:text-[#a8a298] mt-1">
              Guarantee finite-sample coverage under heavy-tailed shocks and optimize 9-site capital.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenModule('nexus')}
            className="text-left p-3 rounded border border-[#dcd4c6] dark:border-[#2a2a2a] bg-[#f8f5ef] dark:bg-[#1a1a1a] hover:border-[#b91c1c] transition-colors group"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#18181b] dark:text-white">
              <span>3. Live WQP, 2D PDE &amp; Audit Proof</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#b91c1c] group-hover:translate-x-0.5 transition-transform" />
            </div>
            <p className="text-[11px] text-[#524d46] dark:text-[#a8a298] mt-1">
              Ingest EPA WQP / NORMAN data, run Freundlich PDEs, and export SHA-256 audit certificates.
            </p>
          </button>
        </div>
      )}
    </section>
  );
};

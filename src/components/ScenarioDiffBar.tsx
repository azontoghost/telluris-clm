import React, { useState } from 'react';
import {
  computeScenarioDiff,
  loadPinnedScenarios,
  PinnedScenarioSnapshot,
  savePinnedScenario,
} from '../utils/scenarioStore';
import { GitCompare, Pin, Trash2 } from 'lucide-react';

interface ScenarioDiffBarProps {
  currentSnapshot: Omit<PinnedScenarioSnapshot, 'label' | 'pinnedAtIso'>;
}

export const ScenarioDiffBar: React.FC<ScenarioDiffBarProps> = ({ currentSnapshot }) => {
  const [pins, setPins] = useState<{
    a: PinnedScenarioSnapshot | null;
    b: PinnedScenarioSnapshot | null;
  }>(() => loadPinnedScenarios());

  const handlePin = (slot: 'a' | 'b') => {
    const snap: PinnedScenarioSnapshot = {
      ...currentSnapshot,
      label: slot === 'a' ? 'Baseline A' : 'Intervention B',
      pinnedAtIso: new Date().toISOString(),
    };
    savePinnedScenario(slot, snap);
    setPins((prev) => ({ ...prev, [slot]: snap }));
  };

  const handleClear = () => {
    savePinnedScenario('a', null);
    savePinnedScenario('b', null);
    setPins({ a: null, b: null });
  };

  const diff = pins.a && pins.b ? computeScenarioDiff(pins.a, pins.b) : null;

  return (
    <div className="no-print mb-5 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#524d46] dark:text-[#a8a298]">
          <GitCompare className="w-3.5 h-3.5 text-[#0f766e]" />
          Scenario A/B Diff:
        </span>
        <button
          type="button"
          onClick={() => handlePin('a')}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] hover:border-[#b91c1c] text-[#18181b] dark:text-[#f3f1ec]"
        >
          <Pin className="w-3 h-3" />
          {pins.a ? `A: ${pins.a.siteCode}` : 'Pin Baseline A'}
        </button>
        <button
          type="button"
          onClick={() => handlePin('b')}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] hover:border-[#b91c1c] text-[#18181b] dark:text-[#f3f1ec]"
        >
          <Pin className="w-3 h-3" />
          {pins.b ? `B: ${pins.b.siteCode}` : 'Pin Intervention B'}
        </button>
        {(pins.a || pins.b) && (
          <button
            type="button"
            onClick={handleClear}
            title="Clear pinned scenarios"
            className="p-1 text-[#6b645c] hover:text-[#b91c1c]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {diff ? (
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
          <span className={diff.deltaCost <= 0 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c]'}>
            ΔCost: {diff.deltaCost >= 0 ? '+' : ''}
            {diff.deltaCost.toFixed(0)}
          </span>
          <span className={diff.deltaCvar95 <= 0 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c]'}>
            ΔCVaR₉₅: {diff.deltaCvar95 >= 0 ? '+' : ''}
            {diff.deltaCvar95.toFixed(0)}
          </span>
          <span className={diff.deltaSavingsPct >= 0 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c]'}>
            ΔSavings: {diff.deltaSavingsPct >= 0 ? '+' : ''}
            {diff.deltaSavingsPct.toFixed(1)}%
          </span>
        </div>
      ) : (
        <span className="text-[11px] text-[#6b645c] dark:text-[#8c857b]">
          Pin two states across sites or jurisdictions to compare live deltas.
        </span>
      )}
    </div>
  );
};

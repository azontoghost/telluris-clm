import React, { useState } from 'react';
import { Calculator, ChevronDown, ChevronUp } from 'lucide-react';

export interface FormulaInputItem {
  symbol: string;
  label: string;
  value: string;
}

interface FormulaInspectorCardProps {
  label: string;
  value: string;
  sublabel: string;
  valueClassName?: string;
  formulaExpr: string;
  inputs: FormulaInputItem[];
  sensitivityDriver: string;
  sourceModel: string;
}

/**
 * Clickable KPI card with an embedded deterministic Live Formula & Assumption Inspector.
 * Clicking reveals the symbolic equation, live substituted inputs, and dominant sensitivity driver.
 */
export const FormulaInspectorCard: React.FC<FormulaInspectorCardProps> = ({
  label,
  value,
  sublabel,
  valueClassName = 'text-[#18181b] dark:text-[#f3f1ec]',
  formulaExpr,
  inputs,
  sensitivityDriver,
  sourceModel,
}) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="bg-[#faf8f4] dark:bg-[#1b1b1b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-3.5 flex flex-col justify-between transition-colors hover:border-[#1d4e89]/60">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="text-[11px] font-medium text-[#645f57] dark:text-[#9c968d] leading-snug">
            {label}
          </div>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            title="Inspect live formula, inputs & sensitivity driver"
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono border shrink-0 transition-colors ${
              expanded
                ? 'bg-[#1d4e89] text-white border-[#1d4e89]'
                : 'bg-white dark:bg-[#141414] text-[#524d46] dark:text-[#a8a298] border-[#cfc8bc] dark:border-[#333] hover:border-[#1d4e89]'
            }`}
          >
            <Calculator className="w-2.5 h-2.5" />
            <span>f(x)</span>
            {expanded ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
          </button>
        </div>
        <div className={`font-mono tabular-nums text-xl font-bold mt-1 ${valueClassName}`}>
          {value}
        </div>
        <div className="text-[11px] text-[#645f57] dark:text-[#9c968d] mt-0.5 leading-snug">
          {sublabel}
        </div>
      </div>

      {expanded && (
        <div className="mt-3 pt-2.5 border-t border-[#ddd6ca] dark:border-[#2e2e2e] space-y-2 text-[11px]">
          <div className="px-2 py-1.5 rounded bg-[#f4f1ea] dark:bg-[#141414] border border-[#e2dcd2] dark:border-[#282828] font-mono text-[10px] text-[#18181b] dark:text-[#e5e2dc] overflow-x-auto">
            {formulaExpr}
          </div>
          <div className="space-y-1">
            {inputs.map((inp) => (
              <div key={inp.symbol} className="flex items-center justify-between gap-2 text-[10px]">
                <span className="text-[#645f57] dark:text-[#9c968d] truncate">
                  <span className="font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    {inp.symbol}
                  </span>{' '}
                  {inp.label}
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#1d4e89] dark:text-[#93c5fd] shrink-0">
                  {inp.value}
                </span>
              </div>
            ))}
          </div>
          <div className="text-[10px] text-[#524d46] dark:text-[#a8a298] pt-1 border-t border-[#e8e3dc] dark:border-[#262626]">
            <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">Driver:</span>{' '}
            {sensitivityDriver} · <span className="font-mono">{sourceModel}</span>
          </div>
        </div>
      )}
    </div>
  );
};

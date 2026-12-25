import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface MetricInfoTooltipProps {
  title: string;
  formula?: string;
  explanation: string;
}

export const MetricInfoTooltip: React.FC<MetricInfoTooltipProps> = ({
  title,
  formula,
  explanation,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center align-middle ml-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        aria-label={`Explain ${title}`}
        className="text-[#6b645c] dark:text-[#9c968d] hover:text-[#b91c1c] dark:hover:text-[#f87171] transition-colors"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div
          role="tooltip"
          className="absolute z-40 bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-3 rounded-md border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#18181b] text-left shadow-lg pointer-events-none"
        >
          <div className="text-[11px] font-semibold text-[#18181b] dark:text-white">{title}</div>
          {formula && (
            <div className="text-[10px] font-mono text-[#b91c1c] dark:text-[#f87171] mt-0.5">
              {formula}
            </div>
          )}
          <p className="text-[11px] leading-snug text-[#524d46] dark:text-[#a8a298] mt-1">
            {explanation}
          </p>
        </div>
      )}
    </span>
  );
};

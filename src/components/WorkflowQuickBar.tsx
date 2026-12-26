import React, { useRef } from 'react';
import type { ActiveModuleId } from '../utils/reproducibility';
import {
  Download,
  Globe2,
  Redo2,
  ShieldAlert,
  TrendingUp,
  Undo2,
  Upload,
  Waves,
} from 'lucide-react';

interface WorkflowQuickBarProps {
  activeModule: ActiveModuleId;
  takeawayText: string;
  deltaSummary: string | null;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onJumpWorkflow: (target: 'bias' | 'stockpile' | 'plume' | 'matrix') => void;
  onExportBundle: () => void;
  onImportBundleText: (raw: string, filename: string) => void;
}

export const WorkflowQuickBar: React.FC<WorkflowQuickBarProps> = React.memo(({
  activeModule,
  takeawayText,
  deltaSummary,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onJumpWorkflow,
  onExportBundle,
  onImportBundleText,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onImportBundleText(String(reader.result ?? ''), file.name);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="bg-[#f8f5ef] dark:bg-[#151515] border-b border-[#dcd5c9] dark:border-[#242424]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs">
        {/* Left: 4 Concise Decision Journeys */}
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] font-medium text-[#645f57] dark:text-[#9c968d] mr-1 hidden xl:inline">
            Workflows:
          </span>
          <button
            type="button"
            onClick={() => onJumpWorkflow('bias')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap ${
              activeModule === 'econometrics'
                ? 'bg-[#e8e3dc] dark:bg-[#242424] text-[#18181b] dark:text-white'
                : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc]/70 dark:hover:bg-[#222222]'
            }`}
          >
            <ShieldAlert className="w-3 h-3 text-[#b91c1c] dark:text-[#f87171]" />
            Audit ½-LOR Bias
          </button>
          <button
            type="button"
            onClick={() => onJumpWorkflow('stockpile')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap ${
              activeModule === 'cvar'
                ? 'bg-[#e8e3dc] dark:bg-[#242424] text-[#18181b] dark:text-white'
                : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc]/70 dark:hover:bg-[#222222]'
            }`}
          >
            <TrendingUp className="w-3 h-3 text-[#0f766e] dark:text-[#34d399]" />
            Optimize Stockpile
          </button>
          <button
            type="button"
            onClick={() => onJumpWorkflow('plume')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap ${
              activeModule === 'twin'
                ? 'bg-[#e8e3dc] dark:bg-[#242424] text-[#18181b] dark:text-white'
                : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc]/70 dark:hover:bg-[#222222]'
            }`}
          >
            <Waves className="w-3 h-3 text-[#1d4e89] dark:text-[#60a5fa]" />
            50-Yr Plume
          </button>
          <button
            type="button"
            onClick={() => onJumpWorkflow('matrix')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc]/70 dark:hover:bg-[#222222]"
          >
            <Globe2 className="w-3 h-3 text-[#9a7332] dark:text-[#d4a853]" />
            7-Jurisdiction Matrix
          </button>
        </div>

        {/* Center: Dynamic Plain-English Takeaway & Live Delta */}
        <div className="hidden md:flex items-center gap-2 text-[11px] text-[#524d46] dark:text-[#a8a298] min-w-0 truncate">
          <span className="truncate">{takeawayText}</span>
          {deltaSummary && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-semibold text-[#0f766e] dark:text-[#34d399] whitespace-nowrap">
                {deltaSummary}
              </span>
            </>
          )}
        </div>

        {/* Right: Undo/Redo & Portable .telluris.json Bundle */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo parameter change (Cmd+Z / Ctrl+Z)"
            className="p-1.5 rounded text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc] dark:hover:bg-[#222222] disabled:opacity-35"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo parameter change (Cmd+Shift+Z)"
            className="p-1.5 rounded text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc] dark:hover:bg-[#222222] disabled:opacity-35"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <span className="h-3.5 w-px bg-[#cfc8bc] dark:bg-[#2e2e2e] mx-1" aria-hidden="true" />
          <button
            type="button"
            onClick={onExportBundle}
            title="Export deterministic .telluris.json run bundle"
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc] dark:hover:bg-[#222222]"
          >
            <Download className="w-3 h-3" />
            .telluris
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.telluris.json,.csv,text/csv,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title="Import .telluris.json bundle or Lab CSV (or drag & drop anywhere)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white hover:bg-[#e8e3dc] dark:hover:bg-[#222222]"
          >
            <Upload className="w-3 h-3" />
            Import
          </button>
        </div>
      </div>
    </div>
  );
});

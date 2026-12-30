import React, { useEffect, useState } from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { CvarOptimizationResult } from '../models/cvarReuse';
import { DigitalTwinResult } from '../models/digitalTwin';
import { solveSpatialSpde } from '../models/spdeKriging';
import {
  computeLifecycleCarbonLedger,
  downloadConsultingExcelWorkbook,
} from '../utils/financialCarbonLedger';
import { buildSpatialExceedanceGeoJson, downloadGeoJson } from '../utils/gisExport';
import { loadFirmBranding } from '../utils/brandingStore';
import {
  Check,
  Download,
  Eye,
  FileArchive,
  FileCheck2,
  FileJson,
  FileSpreadsheet,
  Globe2,
  Link2,
  X,
} from 'lucide-react';

interface UnifiedExportHubModalProps {
  open: boolean;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  cvar: CvarOptimizationResult;
  twin: DigitalTwinResult;
  onOpenAuditPdfModal: () => void;
  onDownloadOverleafZip: () => void;
  onExportTellurisBundle: () => void;
  onCopyBrandedPermalink: (readOnlyBriefing?: boolean) => void;
  onEnterClientBriefing: () => void;
  onDownloadFullAuditZip?: () => Promise<void> | void;
}

export const UnifiedExportHubModal: React.FC<UnifiedExportHubModalProps> = ({
  open,
  onClose,
  site,
  jurisdiction,
  receipt,
  cvar,
  twin,
  onOpenAuditPdfModal,
  onDownloadOverleafZip,
  onExportTellurisBundle,
  onCopyBrandedPermalink,
  onEnterClientBriefing,
  onDownloadFullAuditZip,
}) => {
  const [recentAction, setRecentAction] = useState<string | null>(null);
  const [zipBusy, setZipBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const branding = loadFirmBranding(site.code);
  const flash = (key: string) => {
    setRecentAction(key);
    window.setTimeout(() => setRecentAction((prev) => (prev === key ? null : prev)), 2000);
  };

  const handleExcelDownload = () => {
    const ledger = computeLifecycleCarbonLedger(cvar, {
      discountRate: 0.05,
      landfillHaulKm: 85,
      carbonPricePerTonne: 85,
      annualOmCost: 28000,
      horizonYears: 30,
    });
    downloadConsultingExcelWorkbook({
      site,
      jurisdiction,
      receipt,
      cvar,
      ledger,
      twin,
      firmName: branding.firmName,
      projectRef: branding.projectRef,
    });
    flash('excel');
  };

  const handleGeoJsonDownload = () => {
    const spde = solveSpatialSpde(site, jurisdiction, {
      roundT: 6,
      velocityMYr: site.groundTruth.seepageVelocityMYr,
      bearingDeg: 0,
      anisotropyRatio: 3.5,
      decayRateYr: 0.035,
      hurdleWeight: 0.55,
      covarianceKernel: 'exponential',
    });
    const fc = buildSpatialExceedanceGeoJson({
      site,
      grid: spde.meanGrid,
      cols: spde.cols,
      rows: spde.rows,
      widthM: spde.widthM,
      heightM: spde.heightM,
      criterion: spde.criterion,
      layerLabel: 'spde_posterior_mean',
    });
    downloadGeoJson(fc, `${site.code}_SPDE_Exceedance_WGS84.geojson`);
    flash('geojson');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unified-export-hub-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-[#faf8f4] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded-md shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#f4f1ea] dark:bg-[#1a1a1a] border-b border-[#cfc8bc] dark:border-[#2c2c2c] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#9f1d35] dark:text-[#f87171]">
              Unified Deliverable &amp; Reproducibility Export Hub
            </div>
            <h2
              id="unified-export-hub-title"
              className="font-editorial text-xl font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5"
            >
              {site.code} · {site.name} ({jurisdiction.frameworkCode})
            </h2>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-1 font-mono">
              Firm: {branding.firmName} · Ref: {branding.projectRef} · Receipt: {receipt}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[#524d46] dark:text-[#a8a298] hover:bg-[#e5dfd4] dark:hover:bg-[#2a2a2a]"
            aria-label="Close export hub"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Deliverable Grid */}
        <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 0. One-Click Full Statutory Audit Bundle (.zip) */}
          {onDownloadFullAuditZip && (
            <div className="md:col-span-2 p-4 rounded border border-[#9f1d35]/50 bg-[#fff9f8] dark:bg-[#1f1517] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#9f1d35] dark:text-[#fb7185]">
                  <FileArchive className="w-4 h-4 shrink-0" />
                  <span>One-Click Full Statutory Audit Package (.zip)</span>
                </div>
                <p className="text-xs text-[#524d46] dark:text-[#c4beb5] mt-1 leading-relaxed">
                  Assembles a single client- and regulator-ready archive containing: <strong>Statutory Audit Dossier (.pdf)</strong>, <strong>4-Sheet Financial &amp; Carbon Workbook (.xls)</strong>, <strong>WGS84 Plume &amp; Bores (.geojson)</strong>, <strong>CoC Bottle Schedule (.pdf)</strong>, <strong>Module Review Log (.json)</strong>, <strong>Field Borehole Logs (.csv)</strong>, and <strong>.telluris.json</strong>.
                </p>
              </div>
              <button
                type="button"
                disabled={zipBusy}
                onClick={async () => {
                  setZipBusy(true);
                  try {
                    await onDownloadFullAuditZip();
                    flash('full_zip');
                  } finally {
                    setZipBusy(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded bg-[#9f1d35] hover:bg-[#82162a] text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {recentAction === 'full_zip' ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                {zipBusy
                  ? 'Building Bundle...'
                  : recentAction === 'full_zip'
                  ? 'Full Audit Bundle Downloaded'
                  : 'Download Full Audit Bundle (.zip)'}
              </button>
            </div>
          )}

          {/* 1. Multi-Sheet Excel Workbook */}
          <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b] flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0f766e] dark:text-[#34d399]">
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>Multi-Sheet Financial &amp; Mass-Balance Excel</span>
              </div>
              <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-1.5 leading-relaxed">
                4-tab SpreadsheetML (<span className="font-mono">.xls</span>) workbook containing Executive Summary, DRO-CVaR Sub-Lot Soil Routing Schedule, 30-Year NPV &amp; Scope 1–3 Carbon Ledger, and 50-Year Breakthrough Trajectory.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExcelDownload}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded bg-[#0f766e] text-white hover:opacity-90"
            >
              {recentAction === 'excel' ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              {recentAction === 'excel' ? 'Excel Workbook Downloaded' : 'Download 4-Sheet Workbook (.xls)'}
            </button>
          </div>

          {/* 2. Branded Statutory Audit PDF & HTML */}
          <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b] flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#9f1d35] dark:text-[#f87171]">
                <FileCheck2 className="w-4 h-4 shrink-0" />
                <span>Firm-Branded Statutory Audit PDF &amp; Sign-Off</span>
              </div>
              <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-1.5 leading-relaxed">
                Configure consultancy header, confidentiality classification, custom diagonal watermark, and 6-item auditor sign-off checklist. Export print-ready PDF, standalone HTML report, or 6-slide briefing deck.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuditPdfModal();
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded bg-[#9f1d35] text-white hover:opacity-90"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              Open Branded Audit PDF &amp; Slide Builder
            </button>
          </div>

          {/* 3. RFC 7946 GIS GeoJSON */}
          <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b] flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1d4e89] dark:text-[#93c5fd]">
                <Globe2 className="w-4 h-4 shrink-0" />
                <span>QGIS / ArcGIS Plume &amp; Bore GeoJSON</span>
              </div>
              <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-1.5 leading-relaxed">
                RFC 7946 WGS84 <span className="font-mono">.geojson</span> layer with calibrated monitoring well coordinates and Spatial SPDE posterior exceedance cells above {jurisdiction.shortName} threshold.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGeoJsonDownload}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded border border-[#1d4e89] text-[#1d4e89] dark:text-[#93c5fd] hover:bg-[#eff6ff] dark:hover:bg-[#142234]"
            >
              {recentAction === 'geojson' ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              {recentAction === 'geojson' ? 'WGS84 GeoJSON Exported' : 'Download Plume & Wells (.geojson)'}
            </button>
          </div>

          {/* 4. Overleaf / Zenodo Manuscript Kit */}
          <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b] flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                <FileArchive className="w-4 h-4 shrink-0" />
                <span>Overleaf &amp; Zenodo Publication Kit (.zip)</span>
              </div>
              <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-1.5 leading-relaxed">
                Complete LaTeX manuscript starter bundle with <span className="font-mono">main.tex</span>, <span className="font-mono">references.bib</span>, <span className="font-mono">CITATION.cff</span>, and live parameter summary tables.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onDownloadOverleafZip();
                flash('zip');
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded border border-[#cfc8bc] dark:border-[#383838] bg-[#f4f1ea] dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#18181b] dark:hover:border-white"
            >
              {recentAction === 'zip' ? <Check className="w-3.5 h-3.5 text-[#0f766e]" /> : <Download className="w-3.5 h-3.5" />}
              {recentAction === 'zip' ? 'Overleaf Kit Downloaded' : 'Download Overleaf Starter (.zip)'}
            </button>
          </div>

          {/* 5. Portable .telluris.json Snapshot */}
          <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b] flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                <FileJson className="w-4 h-4 shrink-0" />
                <span>Reproducible .telluris.json Snapshot</span>
              </div>
              <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-1.5 leading-relaxed">
                Deterministic JSON bundle capturing site, jurisdiction, active module, preset, and cryptographic verification hash for air-gapped peer review and re-import.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onExportTellurisBundle();
                flash('json');
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded border border-[#cfc8bc] dark:border-[#383838] bg-[#f4f1ea] dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#18181b] dark:hover:border-white"
            >
              {recentAction === 'json' ? <Check className="w-3.5 h-3.5 text-[#0f766e]" /> : <Download className="w-3.5 h-3.5" />}
              {recentAction === 'json' ? 'Snapshot Downloaded' : 'Export .telluris.json Bundle'}
            </button>
          </div>

          {/* 6. Branded Client Read-Only Briefing Mode */}
          <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#f4f1ea] dark:bg-[#1c1c1c] flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#9a6316] dark:text-[#fbbf24]">
                <Eye className="w-4 h-4 shrink-0" />
                <span>Interactive Client Read-Only Briefing</span>
              </div>
              <p className="text-xs text-[#524d46] dark:text-[#a8a298] mt-1.5 leading-relaxed">
                Launch executive stakeholder mode with pinned callout notes and firm branding, or copy a self-contained permalink carrying your branding and callouts in the URL hash.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEnterClientBriefing();
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#111] hover:opacity-90"
              >
                <Eye className="w-3.5 h-3.5" />
                Enter Briefing Mode
              </button>
              <button
                type="button"
                onClick={() => {
                  onCopyBrandedPermalink(true);
                  flash('link');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded border border-[#cfc8bc] dark:border-[#383838] bg-white dark:bg-[#222] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#1d4e89]"
                title="Copy branded client read-only permalink with pinned callouts"
              >
                {recentAction === 'link' ? <Check className="w-3.5 h-3.5 text-[#0f766e]" /> : <Link2 className="w-3.5 h-3.5" />}
                {recentAction === 'link' ? 'Copied' : 'Copy Link'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

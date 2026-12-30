import React, { useEffect, useRef, useState } from 'react';
import { Download, FileCode2, Palette } from 'lucide-react';

/** Harmonized Publication Figure Palette (Nature / Econometrica / FT style) */
export const PUB_COLORS = {
  canvas: '#ffffff',
  alabaster: '#f9f8f4',
  alabasterBorder: '#d6d3cb',
  kickerGold: '#9a7332',
  hairlineGold: '#b08d57',
  obsidian: '#0f172a',
  prussian: '#1d4e89',
  teal: '#0f766e',
  gold: '#b07d2b',
  terracotta: '#c86d2d',
  claret: '#9f1d35',
  plum: '#6b3fa0',
  spine: '#94a3b8',
  grid: '#e2e8f0',
  subtitle: '#475569',
  footer: '#64748b',
  heatRamp: [
    [239, 234, 224], // #efeae0
    [229, 204, 163], // #e5cca3
    [217, 146, 82], // #d99252
    [181, 56, 60], // #b5383c
    [122, 22, 50], // #7a1632
    [59, 10, 28], // #3b0a1c
  ] as [number, number, number][],
};

type FigureFontMode = 'editorial' | 'latex' | 'technical';
type FigurePaletteMode = 'monograph' | 'okabe_ito' | 'grayscale';
type ExportDpi = 300 | 600;

const FONT_CONFIG: Record<
  FigureFontMode,
  { label: string; titleFont: string; bodyFont: string; cssClass: string }
> = {
  editorial: {
    label: 'Editorial Serif',
    titleFont: '"Source Serif 4", Georgia, serif',
    bodyFont: '"IBM Plex Sans", "Segoe UI", sans-serif',
    cssClass: '',
  },
  latex: {
    label: 'Classic LaTeX',
    titleFont: 'Georgia, "Times New Roman", serif',
    bodyFont: 'Georgia, "Times New Roman", serif',
    cssClass: 'fig-font-latex',
  },
  technical: {
    label: 'Technical Sans',
    titleFont: '"IBM Plex Sans", "Segoe UI", sans-serif',
    bodyFont: '"IBM Plex Mono", ui-monospace, monospace',
    cssClass: 'fig-font-technical',
  },
};

const PALETTE_CONFIG: Record<
  FigurePaletteMode,
  {
    label: string;
    cssClass: string;
    canvasFilter: string;
    kickerColor: string;
    hairlineColor: string;
    svgFilterDef: string;
  }
> = {
  monograph: {
    label: 'Monograph Claret',
    cssClass: '',
    canvasFilter: 'none',
    kickerColor: PUB_COLORS.kickerGold,
    hairlineColor: 'rgba(176, 141, 87, 0.65)',
    svgFilterDef: '',
  },
  okabe_ito: {
    label: 'Okabe-Ito Colorblind',
    cssClass: 'fig-palette-okabe',
    canvasFilter: 'hue-rotate(195deg) saturate(1.22) contrast(1.06)',
    kickerColor: '#0072b2',
    hairlineColor: 'rgba(0, 114, 178, 0.55)',
    svgFilterDef:
      '<filter id="tellurisPalette"><feColorMatrix type="hueRotate" values="195"/><feColorMatrix type="saturate" values="1.22"/></filter>',
  },
  grayscale: {
    label: 'Print Grayscale',
    cssClass: 'fig-palette-grayscale',
    canvasFilter: 'grayscale(100%) contrast(1.12)',
    kickerColor: '#334155',
    hairlineColor: 'rgba(71, 85, 105, 0.5)',
    svgFilterDef:
      '<filter id="tellurisPalette"><feColorMatrix type="saturate" values="0"/></filter>',
  },
};

interface EditorialFigureProps {
  kicker: string;
  title: string;
  subtitle: string;
  sourceNote: string;
  methodNote: string;
  exportFilename: string;
  receipt?: string;
  toolbarRight?: React.ReactNode;
  children: React.ReactNode;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Unified Publication Figure Frame (300/600 DPI PNG + Vector SVG exportable)
 * with custom Typography & Color-Palette Style Studio controls.
 */
export const EditorialFigure: React.FC<EditorialFigureProps> = ({
  kicker,
  title,
  subtitle,
  sourceNote,
  methodNote,
  exportFilename,
  receipt,
  toolbarRight,
  children,
}) => {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const styleMenuRef = useRef<HTMLDivElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [hasSvg, setHasSvg] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [fontMode, setFontMode] = useState<FigureFontMode>('editorial');
  const [paletteMode, setPaletteMode] = useState<FigurePaletteMode>('monograph');
  const [exportDpi, setExportDpi] = useState<ExportDpi>(300);

  useEffect(() => {
    const container = bodyRef.current;
    if (!container) return;
    setHasSvg(Boolean(container.querySelector('svg')));
  }, [children]);

  useEffect(() => {
    if (!styleOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (styleMenuRef.current && !styleMenuRef.current.contains(e.target as Node)) {
        setStyleOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStyleOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [styleOpen]);

  const activeFont = FONT_CONFIG[fontMode];
  const activePalette = PALETTE_CONFIG[paletteMode];

  const handleExportVectorSvg = () => {
    const container = bodyRef.current;
    if (!container) return;
    const svgEl = container.querySelector('svg');
    if (!svgEl) return;

    const vb = svgEl.getAttribute('viewBox');
    let svgW = 760;
    let svgH = 340;
    if (vb) {
      const parts = vb.split(/\s+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        svgW = parts[2];
        svgH = parts[3];
      }
    }

    const logicalW = 860;
    const padX = 36;
    const headerH = 104;
    const footerH = 44;
    const mediaDrawW = logicalW - padX * 2;
    const mediaDrawH = Math.round(mediaDrawW * (svgH / svgW));
    const logicalH = headerH + mediaDrawH + footerH + 24;
    const footerY = headerH + mediaDrawH + 28;

    const innerContent = svgEl.innerHTML;
    const rightFooter = receipt ? `${methodNote}  ·  ${receipt}` : methodNote;
    const filterAttr = activePalette.svgFilterDef ? ' filter="url(#tellurisPalette)"' : '';

    const wrappedSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${logicalW} ${logicalH}" width="${logicalW}" height="${logicalH}">
  ${activePalette.svgFilterDef ? `<defs>${activePalette.svgFilterDef}</defs>` : ''}
  <rect x="0" y="0" width="${logicalW}" height="${logicalH}" fill="#ffffff" />
  <text x="${padX}" y="30" fill="${activePalette.kickerColor}" font-family="${escapeXml(activeFont.bodyFont)}" font-size="9.5" font-weight="700" letter-spacing="1.4">${escapeXml(kicker.toUpperCase())}</text>
  <text x="${padX}" y="54" fill="${PUB_COLORS.obsidian}" font-family="${escapeXml(activeFont.titleFont)}" font-size="19" font-weight="700">${escapeXml(title)}</text>
  <line x1="${padX}" y1="66" x2="${logicalW - padX}" y2="66" stroke="${activePalette.kickerColor}" stroke-opacity="0.55" stroke-width="0.9" />
  <text x="${padX}" y="85" fill="${PUB_COLORS.subtitle}" font-family="${escapeXml(activeFont.bodyFont)}" font-size="10.5">${escapeXml(subtitle.slice(0, 128))}</text>
  <svg x="${padX}" y="${headerH}" width="${mediaDrawW}" height="${mediaDrawH}" viewBox="0 0 ${svgW} ${svgH}"${filterAttr}>
    ${innerContent}
  </svg>
  <line x1="${padX}" y1="${footerY - 14}" x2="${logicalW - padX}" y2="${footerY - 14}" stroke="#e2e8f0" stroke-width="0.8" />
  <text x="${padX}" y="${footerY}" fill="${PUB_COLORS.footer}" font-family="${escapeXml(activeFont.bodyFont)}" font-size="8.5">${escapeXml(sourceNote)}</text>
  <text x="${logicalW - padX}" y="${footerY}" text-anchor="end" fill="${PUB_COLORS.footer}" font-family="${escapeXml(activeFont.bodyFont)}" font-size="8.5">${escapeXml(rightFooter)}</text>
</svg>`;

    const blob = new Blob([wrappedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${exportFilename}_${paletteMode}_vector.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPng = async () => {
    const container = bodyRef.current;
    if (!container || exporting) return;
    setExporting(true);

    try {
      const logicalW = 860;
      const scale = exportDpi === 600 ? 6.0 : 3.0;
      const padX = 36;
      const headerH = 104;
      const footerH = 44;

      const svgEl = container.querySelector('svg');
      const canvasEl = container.querySelector('canvas');

      let mediaImg: HTMLImageElement | HTMLCanvasElement | null = null;
      let mediaDrawW = logicalW - padX * 2;
      let mediaDrawH = 380;

      if (canvasEl) {
        mediaImg = canvasEl;
        const aspect = canvasEl.height / Math.max(1, canvasEl.width);
        mediaDrawH = Math.round(mediaDrawW * aspect);
      } else if (svgEl) {
        const clone = svgEl.cloneNode(true) as SVGSVGElement;
        const vb = svgEl.getAttribute('viewBox');
        let svgW = 760;
        let svgH = 340;
        if (vb) {
          const parts = vb.split(/\s+/).map(Number);
          if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
            svgW = parts[2];
            svgH = parts[3];
          }
        }
        clone.setAttribute('width', String(svgW));
        clone.setAttribute('height', String(svgH));
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

        const serializer = new XMLSerializer();
        const svgStr = serializer.serializeToString(clone);
        const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);

        mediaImg = await new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
          };
          img.onerror = (err) => {
            URL.revokeObjectURL(url);
            reject(err);
          };
          img.src = url;
        });
        mediaDrawH = Math.round(mediaDrawW * (svgH / svgW));
      }

      const logicalH = headerH + mediaDrawH + footerH + 24;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = Math.round(logicalW * scale);
      outCanvas.height = Math.round(logicalH * scale);
      const ctx = outCanvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(scale, 0, 0, scale, 0, 0);

      // 1. Pure white editorial canvas
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, logicalW, logicalH);

      // 2. Top Header Band
      ctx.fillStyle = activePalette.kickerColor;
      ctx.font = `700 9.5px ${activeFont.bodyFont}`;
      ctx.fillText(kicker.toUpperCase().split('').join('\u200A'), padX, 30);

      // Main title
      ctx.fillStyle = PUB_COLORS.obsidian;
      ctx.font = `700 19px ${activeFont.titleFont}`;
      ctx.fillText(title, padX, 54);

      // Hairline divider
      ctx.strokeStyle = activePalette.hairlineColor;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(padX, 66);
      ctx.lineTo(logicalW - padX, 66);
      ctx.stroke();

      // Subtitle
      ctx.fillStyle = PUB_COLORS.subtitle;
      ctx.font = `400 10.5px ${activeFont.bodyFont}`;
      ctx.fillText(subtitle.slice(0, 125), padX, 85);

      // 3. Draw Figure Content with optional palette filter
      if (mediaImg) {
        ctx.save();
        if (activePalette.canvasFilter !== 'none' && 'filter' in ctx) {
          ctx.filter = activePalette.canvasFilter;
        }
        ctx.drawImage(mediaImg, padX, headerH, mediaDrawW, mediaDrawH);
        ctx.restore();
      }

      // 4. Bottom Micro-Footer
      const footerY = headerH + mediaDrawH + 28;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(padX, footerY - 14);
      ctx.lineTo(logicalW - padX, footerY - 14);
      ctx.stroke();

      ctx.fillStyle = PUB_COLORS.footer;
      ctx.font = `400 8.5px ${activeFont.bodyFont}`;
      ctx.textAlign = 'left';
      ctx.fillText(sourceNote, padX, footerY);
      ctx.textAlign = 'right';
      const rightFooter = receipt ? `${methodNote}  ·  ${receipt}` : methodNote;
      ctx.fillText(rightFooter, logicalW - padX, footerY);

      const link = document.createElement('a');
      link.download = `${exportFilename}_${paletteMode}_${exportDpi}dpi.png`;
      link.href = outCanvas.toDataURL('image/png');
      link.click();
    } catch {
      // Fallback: silent graceful recovery if browser restricts canvas export
    } finally {
      setExporting(false);
    }
  };

  const isCustomStyle = fontMode !== 'editorial' || paletteMode !== 'monograph' || exportDpi !== 300;

  return (
    <div className="dark:p-2 dark:bg-[#191919] dark:border dark:border-[#2a2a2a] dark:rounded-lg">
      <section
        className={`bg-white text-[#0f172a] border border-[#d6d3cb] dark:border-[#d6d3cb]/70 rounded-md overflow-hidden shadow-xs ${activeFont.cssClass}`}
      >
        {/* Editorial Top Header Band */}
        <div className="px-4 sm:px-6 pt-5 pb-3.5">
          {/* Row 1: Antique-gold kicker + right action toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div
              className="text-[11px] font-bold uppercase tracking-[0.14em] leading-snug"
              style={{ color: activePalette.kickerColor }}
            >
              {kicker}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {toolbarRight}

              {/* Figure Style Studio Popover */}
              <div ref={styleMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setStyleOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded transition-colors whitespace-nowrap shrink-0 ${
                    styleOpen || isCustomStyle
                      ? 'text-white bg-[#0f172a] border-[#0f172a]'
                      : 'text-[#0f172a] bg-[#f9f8f4] hover:bg-[#f1eee6] border-[#d6d3cb]'
                  }`}
                  title="Customize figure typography, colorblind/grayscale palette, and export DPI"
                >
                  <Palette className="w-3.5 h-3.5" />
                  Style
                </button>

                {styleOpen && (
                  <div className="absolute right-0 mt-1.5 w-64 rounded-lg border border-[#d6d3cb] bg-white text-[#0f172a] shadow-xl p-3 z-40 space-y-3 text-xs">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748b] mb-1.5">
                        Typography Pairing
                      </div>
                      <div className="grid grid-cols-1 gap-1">
                        {(Object.keys(FONT_CONFIG) as FigureFontMode[]).map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setFontMode(k)}
                            className={`px-2.5 py-1.5 rounded text-left text-[11px] font-medium border ${
                              fontMode === k
                                ? 'bg-[#0f172a] text-white border-[#0f172a]'
                                : 'bg-[#f9f8f4] text-[#0f172a] border-[#e2e8f0] hover:border-[#94a3b8]'
                            }`}
                          >
                            {FONT_CONFIG[k].label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748b] mb-1.5">
                        Color Palette Mode
                      </div>
                      <div className="grid grid-cols-1 gap-1">
                        {(Object.keys(PALETTE_CONFIG) as FigurePaletteMode[]).map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setPaletteMode(k)}
                            className={`px-2.5 py-1.5 rounded text-left text-[11px] font-medium border ${
                              paletteMode === k
                                ? 'bg-[#0f766e] text-white border-[#0f766e]'
                                : 'bg-[#f9f8f4] text-[#0f172a] border-[#e2e8f0] hover:border-[#94a3b8]'
                            }`}
                          >
                            {PALETTE_CONFIG[k].label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748b] mb-1.5">
                        Raster Export Resolution
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {([300, 600] as ExportDpi[]).map((dpi) => (
                          <button
                            key={dpi}
                            type="button"
                            onClick={() => setExportDpi(dpi)}
                            className={`px-2 py-1 rounded text-center font-mono text-[11px] font-semibold border ${
                              exportDpi === dpi
                                ? 'bg-[#9f1d35] text-white border-[#9f1d35]'
                                : 'bg-[#f9f8f4] text-[#0f172a] border-[#e2e8f0] hover:border-[#94a3b8]'
                            }`}
                          >
                            {dpi} DPI
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {hasSvg && (
                <button
                  type="button"
                  onClick={handleExportVectorSvg}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#0f172a] bg-[#f9f8f4] hover:bg-[#f1eee6] border border-[#d6d3cb] rounded transition-colors whitespace-nowrap shrink-0"
                  title="Export publication-framed vector SVG for LaTeX / Illustrator"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[#1d4e89]" />
                  SVG
                </button>
              )}
              <button
                type="button"
                onClick={handleExportPng}
                disabled={exporting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0f172a] bg-[#f9f8f4] hover:bg-[#f1eee6] border border-[#d6d3cb] rounded transition-colors whitespace-nowrap shrink-0"
                title={`Render monograph figure at ${exportDpi} DPI PNG`}
              >
                <Download className="w-3.5 h-3.5 text-[#9a7332]" />
                {exporting ? 'Rendering…' : `${exportDpi} DPI PNG`}
              </button>
            </div>
          </div>

          {/* Row 2: Full-width Monograph Title */}
          <h3
            className="w-full text-lg sm:text-[21px] font-bold text-[#0f172a] leading-snug mt-2"
            style={{ fontFamily: activeFont.titleFont }}
          >
            {title}
          </h3>

          {/* Crisp Full-Width Hairline Divider */}
          <div
            className="w-full h-[1px] my-2.5"
            style={{ backgroundColor: activePalette.hairlineColor }}
          />

          {/* Concise Muted-Slate Subtitle */}
          <p className="text-xs text-[#475569] leading-relaxed">{subtitle}</p>
        </div>

        {/* Pure White Figure Body */}
        <div
          ref={bodyRef}
          className={`px-4 sm:px-6 pb-4 bg-white overflow-x-auto ${activePalette.cssClass}`}
        >
          {children}
        </div>

        {/* Bottom Micro-Footer */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#f9f8f4] border-t border-[#d6d3cb]/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748b]">
          <span>{sourceNote}</span>
          <span className="flex items-center gap-2">
            <span>{methodNote}</span>
            {receipt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#475569]">{receipt}</span>
              </>
            )}
          </span>
        </div>
      </section>
    </div>
  );
};

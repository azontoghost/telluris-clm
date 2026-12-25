import React, { useEffect, useRef, useState } from 'react';
import { Download, FileCode2 } from 'lucide-react';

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
    [217, 146, 82],  // #d99252
    [181, 56, 60],   // #b5383c
    [122, 22, 50],   // #7a1632
    [59, 10, 28],    // #3b0a1c
  ] as [number, number, number][],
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
 * Unified Publication Figure Frame (300 DPI PNG + Vector SVG exportable).
 * Always renders on pure white (#ffffff) inside a subtle recessed dark-mode plate mat so charts
 * drop cleanly into LaTeX PDFs/reports from either Charcoal Dark or Editorial Cream workbench themes.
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
  const [exporting, setExporting] = useState(false);
  const [hasSvg, setHasSvg] = useState(false);

  useEffect(() => {
    const container = bodyRef.current;
    if (!container) return;
    setHasSvg(Boolean(container.querySelector('svg')));
  }, [children]);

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

    const wrappedSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${logicalW} ${logicalH}" width="${logicalW}" height="${logicalH}">
  <rect x="0" y="0" width="${logicalW}" height="${logicalH}" fill="#ffffff" />
  <text x="${padX}" y="30" fill="${PUB_COLORS.kickerGold}" font-family="IBM Plex Sans, Segoe UI, sans-serif" font-size="9.5" font-weight="700" letter-spacing="1.4">${escapeXml(kicker.toUpperCase())}</text>
  <text x="${padX}" y="54" fill="${PUB_COLORS.obsidian}" font-family="Source Serif 4, Georgia, serif" font-size="19" font-weight="700">${escapeXml(title)}</text>
  <line x1="${padX}" y1="66" x2="${logicalW - padX}" y2="66" stroke="#b08d57" stroke-opacity="0.65" stroke-width="0.9" />
  <text x="${padX}" y="85" fill="${PUB_COLORS.subtitle}" font-family="IBM Plex Sans, Segoe UI, sans-serif" font-size="10.5">${escapeXml(subtitle.slice(0, 128))}</text>
  <svg x="${padX}" y="${headerH}" width="${mediaDrawW}" height="${mediaDrawH}" viewBox="0 0 ${svgW} ${svgH}">
    ${innerContent}
  </svg>
  <line x1="${padX}" y1="${footerY - 14}" x2="${logicalW - padX}" y2="${footerY - 14}" stroke="#e2e8f0" stroke-width="0.8" />
  <text x="${padX}" y="${footerY}" fill="${PUB_COLORS.footer}" font-family="IBM Plex Sans, Segoe UI, sans-serif" font-size="8.5">${escapeXml(sourceNote)}</text>
  <text x="${logicalW - padX}" y="${footerY}" text-anchor="end" fill="${PUB_COLORS.footer}" font-family="IBM Plex Sans, Segoe UI, sans-serif" font-size="8.5">${escapeXml(rightFooter)}</text>
</svg>`;

    const blob = new Blob([wrappedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${exportFilename}_vector.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExport300DpiPng = async () => {
    const container = bodyRef.current;
    if (!container || exporting) return;
    setExporting(true);

    try {
      const logicalW = 860;
      const scale = 3.0; // 2580px wide -> 300+ DPI at 8.6"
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

      // 2. Top Header Band: antique-gold kicker
      ctx.fillStyle = PUB_COLORS.kickerGold;
      ctx.font = '700 9.5px "IBM Plex Sans", "Segoe UI", sans-serif';
      ctx.fillText(kicker.toUpperCase().split('').join('\u200A'), padX, 30);

      // Main editorial serif title
      ctx.fillStyle = PUB_COLORS.obsidian;
      ctx.font = '700 19px "Source Serif 4", Georgia, serif';
      ctx.fillText(title, padX, 54);

      // Full-width antique-gold hairline divider
      ctx.strokeStyle = 'rgba(176, 141, 87, 0.65)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(padX, 66);
      ctx.lineTo(logicalW - padX, 66);
      ctx.stroke();

      // Muted slate subtitle
      ctx.fillStyle = PUB_COLORS.subtitle;
      ctx.font = '400 10.5px "IBM Plex Sans", "Segoe UI", sans-serif';
      ctx.fillText(subtitle.slice(0, 125), padX, 85);

      // 3. Draw Figure Content
      if (mediaImg) {
        ctx.drawImage(mediaImg, padX, headerH, mediaDrawW, mediaDrawH);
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
      ctx.font = '400 8.5px "IBM Plex Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(sourceNote, padX, footerY);
      ctx.textAlign = 'right';
      const rightFooter = receipt ? `${methodNote}  ·  ${receipt}` : methodNote;
      ctx.fillText(rightFooter, logicalW - padX, footerY);

      const link = document.createElement('a');
      link.download = `${exportFilename}_300dpi.png`;
      link.href = outCanvas.toDataURL('image/png');
      link.click();
    } catch {
      // Fallback: silent graceful recovery if browser restricts canvas export
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="h-full flex flex-col dark:p-2 dark:bg-[#191919] dark:border dark:border-[#2a2a2a] dark:rounded-lg">
      <section className="flex-1 flex flex-col justify-between bg-white text-[#0f172a] border border-[#d6d3cb] dark:border-[#d6d3cb]/70 rounded-md overflow-hidden shadow-xs">
        {/* Editorial Top Header Band */}
        <div className="px-6 pt-5 pb-3.5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div
                className="text-[11px] font-bold uppercase tracking-[0.14em]"
                style={{ color: PUB_COLORS.kickerGold }}
              >
                {kicker}
              </div>
              <h3 className="font-editorial text-lg sm:text-[20px] font-bold text-[#0f172a] leading-snug mt-1">
                {title}
              </h3>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {toolbarRight}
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
                onClick={handleExport300DpiPng}
                disabled={exporting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0f172a] bg-[#f9f8f4] hover:bg-[#f1eee6] border border-[#d6d3cb] rounded transition-colors whitespace-nowrap shrink-0"
                title="Render monograph figure at 300 DPI PNG"
              >
                <Download className="w-3.5 h-3.5 text-[#9a7332]" />
                {exporting ? 'Rendering…' : '300 DPI PNG'}
              </button>
            </div>
          </div>

          {/* Crisp Full-Width Antique-Gold Hairline Divider */}
          <div
            className="w-full h-[1px] my-2.5"
            style={{ backgroundColor: 'rgba(176, 141, 87, 0.65)' }}
          />

          {/* Concise Muted-Slate Subtitle */}
          <p className="text-xs text-[#475569] leading-relaxed">{subtitle}</p>
        </div>

        {/* Pure White Figure Body */}
        <div ref={bodyRef} className="px-6 pb-4 bg-white">
          {children}
        </div>

        {/* Bottom Micro-Footer */}
        <div className="px-6 py-2.5 bg-[#f9f8f4] border-t border-[#d6d3cb]/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748b]">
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

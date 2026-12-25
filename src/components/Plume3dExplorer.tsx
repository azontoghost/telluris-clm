import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { run3dMultiLayerTransport } from '../models/federatedAnd3dTransport';
import { PUB_COLORS } from './EditorialFigure';
import { Download, Layers, RotateCcw } from 'lucide-react';

interface Plume3dExplorerProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  prbRateYr: number;
  freundlichKf: number;
  verticalExchange: number;
  years: number;
}

export const Plume3dExplorer: React.FC<Plume3dExplorerProps> = ({
  site,
  jurisdiction,
  prbRateYr,
  freundlichKf,
  verticalExchange,
  years,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [yawDeg, setYawDeg] = useState(32);
  const [pitchDeg, setPitchDeg] = useState(28);
  const [showLayers, setShowLayers] = useState<[boolean, boolean, boolean]>([true, true, true]);
  const draggingRef = useRef<{ x: number; y: number } | null>(null);

  const sim = useMemo(
    () =>
      run3dMultiLayerTransport({
        velocityMYr: site.groundTruth.seepageVelocityMYr,
        freundlichKf,
        prbRateYr,
        verticalExchangeRate: verticalExchange,
        years,
      }),
    [site.groundTruth.seepageVelocityMYr, freundlichKf, prbRateYr, verticalExchange, years]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const yaw = (yawDeg * Math.PI) / 180;
    const pitch = (pitchDeg * Math.PI) / 180;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const project = (x: number, y: number, z: number) => {
      const xr = x * cosY - y * sinY;
      const yr = x * sinY + y * cosY;
      const zp = z * cosP - yr * sinP;
      return {
        sx: W * 0.5 + xr * 1.15,
        sy: H * 0.54 - zp * 1.15 + yr * 0.25,
      };
    };

    const layerZ = [75, 0, -75];
    const maxGlobal = Math.max(1, ...sim.layerPeaks);

    // Draw from bottom layer (index 2) to top layer (index 0)
    for (let li = 2; li >= 0; li--) {
      if (!showLayers[li]) continue;
      const z = layerZ[li];
      const grid = sim.layers[li];

      // Subtle layer outline
      const c00 = project(-130, -85, z);
      const c10 = project(130, -85, z);
      const c11 = project(130, 85, z);
      const c01 = project(-130, 85, z);
      ctx.beginPath();
      ctx.moveTo(c00.sx, c00.sy);
      ctx.lineTo(c10.sx, c10.sy);
      ctx.lineTo(c11.sx, c11.sy);
      ctx.lineTo(c01.sx, c01.sy);
      ctx.closePath();
      ctx.fillStyle = 'rgba(248, 245, 239, 0.72)';
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Draw plume cells
      for (let r = 0; r < sim.ny; r++) {
        for (let c = 0; c < sim.nx; c++) {
          const val = grid[r * sim.nx + c];
          const norm = Math.min(1, val / maxGlobal);
          if (norm < 0.04) continue;
          const x = -125 + (c / (sim.nx - 1)) * 250;
          const y = -80 + (r / (sim.ny - 1)) * 160;
          const pt = project(x, y, z + norm * 16);
          const idx = Math.min(5, Math.floor(norm * 5.99));
          const [cr, cg, cb] = PUB_COLORS.heatRamp[idx];
          ctx.fillStyle = `rgba(${cr},${cg},${cb},${0.38 + norm * 0.58})`;
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, 4.2 + norm * 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Layer 2 PRB wall indicator
      if (li === 1) {
        const p1 = project(-15, -50, z);
        const p2 = project(-15, 50, z);
        const p3 = project(-15, 50, z + 22);
        const p4 = project(-15, -50, z + 22);
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.lineTo(p3.sx, p3.sy);
        ctx.lineTo(p4.sx, p4.sy);
        ctx.closePath();
        ctx.fillStyle = 'rgba(15, 118, 110, 0.38)';
        ctx.fill();
        ctx.strokeStyle = PUB_COLORS.teal;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Label
      const lblPt = project(-134, -85, z);
      ctx.fillStyle = PUB_COLORS.obsidian;
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(sim.layerLabels[li], lblPt.sx - 10, lblPt.sy - 6);
    }
  }, [sim, yawDeg, pitchDeg, showLayers]);

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `telluris_3d_plume_${site.code.toLowerCase()}.png`;
    a.click();
  };

  return (
    <div className="rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9a7332] dark:text-[#e5cca3] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" />
            Interactive 3D Multi-Layer Subsurface Plume ({site.code} · {jurisdiction.frameworkCode})
          </div>
          <p className="text-xs text-[#524d46] dark:text-[#a8a298]">
            Drag canvas to orbit · PRB captured {sim.prbCapturedMass.toFixed(0)} mass units · Deep breakthrough {sim.deepAquiferBreakthrough.toFixed(2)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setYawDeg(32);
              setPitchDeg(28);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] text-xs"
          >
            <RotateCcw className="w-3 h-3" /> Reset View
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] text-xs font-semibold"
          >
            <Download className="w-3 h-3" /> Export PNG
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {sim.layerLabels.map((lbl, idx) => (
          <label key={lbl} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#f4f1ea] dark:bg-[#1a1a1a] cursor-pointer">
            <input
              type="checkbox"
              checked={showLayers[idx]}
              onChange={() =>
                setShowLayers((prev) => prev.map((v, i) => (i === idx ? !v : v)) as [boolean, boolean, boolean])
              }
              className="accent-[#b91c1c]"
            />
            <span>{lbl}</span>
            <span className="font-mono text-[10px] text-[#6b645c]">
              (peak {sim.layerPeaks[idx].toFixed(1)})
            </span>
          </label>
        ))}
      </div>

      <div className="rounded border border-[#d6d3cb] overflow-hidden bg-white">
        <canvas
          ref={canvasRef}
          width={780}
          height={400}
          onMouseDown={(e) => {
            draggingRef.current = { x: e.clientX, y: e.clientY };
          }}
          onMouseMove={(e) => {
            if (!draggingRef.current) return;
            const dx = e.clientX - draggingRef.current.x;
            const dy = e.clientY - draggingRef.current.y;
            draggingRef.current = { x: e.clientX, y: e.clientY };
            setYawDeg((y) => y + dx * 0.45);
            setPitchDeg((p) => Math.max(8, Math.min(75, p + dy * 0.35)));
          }}
          onMouseUp={() => {
            draggingRef.current = null;
          }}
          onMouseLeave={() => {
            draggingRef.current = null;
          }}
          className="w-full h-auto cursor-grab active:cursor-grabbing block"
        />
      </div>
    </div>
  );
};

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { CovarianceKernel, PrbBarrier, solveSpatialSpde, SpdeLayerMode, SpdeParams } from '../models/spdeKriging';
import { MathEquation } from './MathEquation';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { SpdeEqualEarthOverlay } from './SpdeEqualEarthOverlay';
import {
  buildSampleSiteGeoJson,
  buildSpatialExceedanceGeoJson,
  downloadGeoJson,
  ImportedGeoJsonOverlay,
  parseGeoJsonOverlay,
} from '../utils/gisExport';
import {
  buildWellHydrographAndLog,
  optimizeLtmWellNetwork,
} from '../models/ltmOptimizerAndHydrograph';
import { computeMannKendallMna } from '../models/mnaRedoxEraGantt';
import { getLatestFieldConcOverrides } from '../utils/workspaceWorkflowStore';
import { Crosshair, Download, Globe2, Grid, Layers, MapPinPlus, Pause, Play, RotateCcw, Shield, SlidersHorizontal, Trash2, Upload, X } from 'lucide-react';

interface SpatialSpdeModuleProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt?: string;
  personaMode?: 'research' | 'executive';
  onCascadeUpdate?: (info: {
    prbCount: number;
    prbTotalLengthM: number;
    prbAreaReductionShare: number;
    customBoreCount: number;
  }) => void;
  onOpenFieldRisk?: (tab: 'mna' | 'redox' | 'era' | 'gantt') => void;
  onOpenFieldPad?: () => void;
  onOpenRemediationDesign?: (tab?: 'pt' | 'napl' | 'pfas' | 'sve') => void;
  onOpenPractitionerStudio?: (tab?: 'edd' | 'lithology' | 'screening' | 'boq') => void;
}

/**
 * Harmonized Monograph Sequential Heat / Risk Ramp on White:
 * #efeae0 -> #e5cca3 -> #d99252 -> #b5383c -> #7a1632 -> #3b0a1c
 */
function sampleMonographRamp(t: number, mode: SpdeLayerMode): [number, number, number] {
  const c = Math.max(0, Math.min(1, t));

  if (mode === 'delta') {
    // Diverging Prussian Blue (attenuating) -> Pure White -> Imperial Claret (advancing)
    if (c < 0.5) {
      const k = c * 2;
      return [
        Math.round(29 + k * (255 - 29)),
        Math.round(78 + k * (255 - 78)),
        Math.round(137 + k * (255 - 137)),
      ];
    } else {
      const k = (c - 0.5) * 2;
      return [
        Math.round(255 + k * (159 - 255)),
        Math.round(255 + k * (29 - 255)),
        Math.round(255 + k * (53 - 255)),
      ];
    }
  }

  if (mode === 'uncertainty') {
    // Alabaster -> Antique Gold -> Warm Terracotta -> Deep Burgundy
    const stops: [number, number, number][] = [
      [255, 255, 255],
      [239, 234, 224],
      [229, 204, 163],
      [176, 125, 43],
      [122, 22, 50],
    ];
    const scaled = c * (stops.length - 1);
    const idx = Math.min(stops.length - 2, Math.floor(scaled));
    const f = scaled - idx;
    return [
      Math.round(stops[idx][0] + f * (stops[idx + 1][0] - stops[idx][0])),
      Math.round(stops[idx][1] + f * (stops[idx + 1][1] - stops[idx][1])),
      Math.round(stops[idx][2] + f * (stops[idx + 1][2] - stops[idx][2])),
    ];
  }

  // Primary Sequential Heat/Risk Ramp: #efeae0 -> #e5cca3 -> #d99252 -> #b5383c -> #7a1632 -> #3b0a1c
  const stops = PUB_COLORS.heatRamp;
  const scaled = c * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const f = scaled - idx;
  return [
    Math.round(stops[idx][0] + f * (stops[idx + 1][0] - stops[idx][0])),
    Math.round(stops[idx][1] + f * (stops[idx + 1][1] - stops[idx][1])),
    Math.round(stops[idx][2] + f * (stops[idx + 1][2] - stops[idx][2])),
  ];
}

export const SpatialSpdeModule: React.FC<SpatialSpdeModuleProps> = React.memo(({
  site,
  jurisdiction,
  receipt,
  personaMode = 'research',
  onCascadeUpdate,
  onOpenFieldRisk,
  onOpenFieldPad,
  onOpenRemediationDesign,
  onOpenPractitionerStudio,
}) => {
  const defaultParams: SpdeParams = useMemo(
    () => ({
      roundT: 7,
      velocityMYr: site.groundTruth.seepageVelocityMYr,
      bearingDeg: site.groundTruth.hydraulicBearingDeg,
      anisotropyRatio: Number(
        (
          site.groundTruth.longitudinalDispersivityM /
          Math.max(1, site.groundTruth.transverseDispersivityM)
        ).toFixed(1)
      ),
      decayRateYr: site.groundTruth.decayRateYr,
      hurdleWeight: 0.85,
      covarianceKernel: 'exponential',
      customWells: [],
      barriers: [],
    }),
    [site]
  );

  const [params, setParams] = useState<SpdeParams>(defaultParams);
  const [mapView, setMapView] = useState<'equal_earth' | 'local_canvas'>('equal_earth');
  const [layer, setLayer] = useState<SpdeLayerMode>('mean');
  const [toolMode, setToolMode] = useState<'inspect' | 'add_bore' | 'draw_prb'>('inspect');
  const [prbEfficiency, setPrbEfficiency] = useState(0.78);
  const [draftBarrier, setDraftBarrier] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [showVectors, setShowVectors] = useState(true);
  const [showWells, setShowWells] = useState(true);
  const [showCriterionContour, setShowCriterionContour] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [splitScrubberPct, setSplitScrubberPct] = useState<number | null>(null);
  const [geoJsonOverlay, setGeoJsonOverlay] = useState<ImportedGeoJsonOverlay | null>(null);
  const [showGeoJsonImport, setShowGeoJsonImport] = useState(false);
  const [geoJsonText, setGeoJsonText] = useState('');
  const [geoJsonError, setGeoJsonError] = useState<string | null>(null);
  const [probe, setProbe] = useState<{
    xM: number;
    yM: number;
    mean: number;
    sd: number;
    delta: number;
    pExceed: number;
    naive: number;
  } | null>(null);

  useEffect(() => {
    setParams(defaultParams);
    setDraftBarrier(null);
    setGeoJsonOverlay(null);
    setGeoJsonError(null);
  }, [defaultParams]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setParams((p) => ({ ...p, roundT: p.roundT >= 12 ? 1 : p.roundT + 1 }));
    }, 650);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const deferredParams = useDeferredValue(params);

  const result = useMemo(
    () => solveSpatialSpde(site, jurisdiction, deferredParams),
    [site, jurisdiction, deferredParams]
  );

  const [selectedLogWellId, setSelectedLogWellId] = useState<string>('');
  const [ltmCostPerEvent, setLtmCostPerEvent] = useState<number>(850);
  const [ltmRmseTol, setLtmRmseTol] = useState<number>(5);

  const activeLogWellId =
    result.wells.some((w) => w.id === selectedLogWellId)
      ? selectedLogWellId
      : result.wells[0]?.id ?? '';

  const wellHydroLog = useMemo(() => {
    const w = result.wells.find((item) => item.id === activeLogWellId);
    if (!w) return null;
    return buildWellHydrographAndLog(site, w, w.posteriorMean, result.lor);
  }, [site, result.wells, result.lor, activeLogWellId]);

  const ltmPlan = useMemo(
    () =>
      optimizeLtmWellNetwork(site, jurisdiction, result.wells, ltmCostPerEvent, ltmRmseTol),
    [site, jurisdiction, result.wells, ltmCostPerEvent, ltmRmseTol]
  );

  useEffect(() => {
    if (!onCascadeUpdate) return;
    const barriers = params.barriers ?? [];
    const totalLen = barriers.reduce(
      (acc, b) => acc + Math.hypot(b.x2 - b.x1, b.y2 - b.y1),
      0
    );
    const reductionShare =
      result.unmitigatedAreaExceedM2 > 0
        ? Math.max(
            0,
            Math.min(
              0.75,
              (result.unmitigatedAreaExceedM2 - result.plumeAreaExceedM2) /
                result.unmitigatedAreaExceedM2
            )
          )
        : 0;
    onCascadeUpdate({
      prbCount: barriers.length,
      prbTotalLengthM: Math.round(totalLen),
      prbAreaReductionShare: reductionShare,
      customBoreCount: (params.customWells ?? []).length,
    });
  }, [
    params.barriers,
    params.customWells,
    result.unmitigatedAreaExceedM2,
    result.plumeAreaExceedM2,
    onCascadeUpdate,
  ]);

  const noPrbBaselineArea = result.unmitigatedAreaExceedM2;

  const totalPrbLengthM = (params.barriers ?? []).reduce(
    (acc, b) => acc + Math.hypot(b.x2 - b.x1, b.y2 - b.y1),
    0
  );
  const estPrbCapexK = totalPrbLengthM * 3.8; // ~$3.8k / linear m trench + ZVI/carbon wall
  const areaMitigatedM2 = Math.max(0, noPrbBaselineArea - result.plumeAreaExceedM2);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = 720;
    const H = 450;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const { cols, rows, meanGrid, sdGrid, deltaGrid, exceedProbGrid, naiveKrigingGrid } = result;
    const cellW = W / cols;
    const cellH = H / rows;

    const maxLog = Math.log10(Math.max(result.maxConc, result.criterion * 4) + result.lor);
    const minLog = Math.log10(result.lor * 0.25);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        let t = 0;
        if (layer === 'mean') {
          const lv = Math.log10(meanGrid[idx] + result.lor * 0.25);
          t = (lv - minLog) / Math.max(1e-6, maxLog - minLog);
        } else if (layer === 'naive_kriging') {
          const lv = Math.log10(naiveKrigingGrid[idx] + result.lor * 0.25);
          t = (lv - minLog) / Math.max(1e-6, maxLog - minLog);
        } else if (layer === 'uncertainty') {
          t = sdGrid[idx] / Math.max(1e-6, result.maxSd);
        } else if (layer === 'exceedance') {
          t = exceedProbGrid[idx];
        } else if (layer === 'delta') {
          const span = Math.max(result.criterion * 1.5, result.maxConc * 0.25);
          t = 0.5 + deltaGrid[idx] / (2 * span);
        }

        const [R, G, B] = sampleMonographRamp(t, layer);
        ctx.fillStyle = `rgb(${R},${G},${B})`;
        ctx.fillRect(c * cellW, r * cellH, cellW + 0.6, cellH + 0.6);
      }
    }

    // Subtle editorial graticules (every 60m)
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.lineWidth = 0.8;
    for (let xm = 60; xm < result.widthM; xm += 60) {
      const px = (xm / result.widthM) * W;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, H);
      ctx.stroke();
    }
    for (let ym = 60; ym < result.heightM; ym += 60) {
      const py = (ym / result.heightM) * H;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(W, py);
      ctx.stroke();
    }

    // Criterion iso-contour boundary (mean + 95% CI upper/lower bounds)
    if (showCriterionContour) {
      const activeGrid = layer === 'naive_kriging' ? naiveKrigingGrid : meanGrid;
      for (let r = 1; r < rows - 1; r++) {
        for (let c = 1; c < cols - 1; c++) {
          const idx = r * cols + c;
          // 95% CI Outer Envelope (u + 1.96*sd >= criterion) in Burnished Gold
          if (layer !== 'naive_kriging') {
            const upAbove = meanGrid[idx] + 1.96 * sdGrid[idx] >= result.criterion;
            if (
              upAbove &&
              (meanGrid[idx - 1] + 1.96 * sdGrid[idx - 1] < result.criterion ||
                meanGrid[idx + 1] + 1.96 * sdGrid[idx + 1] < result.criterion ||
                meanGrid[idx - cols] + 1.96 * sdGrid[idx - cols] < result.criterion ||
                meanGrid[idx + cols] + 1.96 * sdGrid[idx + cols] < result.criterion)
            ) {
              ctx.fillStyle = 'rgba(176, 125, 43, 0.85)';
              ctx.fillRect(c * cellW, r * cellH, 2.0, 2.0);
            }
          }
          // Posterior Mean Boundary in Deep Obsidian
          const above = activeGrid[idx] >= result.criterion;
          if (
            above &&
            (activeGrid[idx - 1] < result.criterion ||
              activeGrid[idx + 1] < result.criterion ||
              activeGrid[idx - cols] < result.criterion ||
              activeGrid[idx + cols] < result.criterion)
          ) {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
            ctx.fillRect(c * cellW, r * cellH, 2.4, 2.4);
          }
        }
      }
    }

    // Hydraulic advection streamlines in Prussian Blue
    if (showVectors) {
      const rad = (params.bearingDeg * Math.PI) / 180;
      const vx = Math.cos(rad);
      const vy = Math.sin(rad);
      const len = 12 + (params.velocityMYr / 45) * 14;
      ctx.strokeStyle = 'rgba(29, 78, 137, 0.45)';
      ctx.fillStyle = 'rgba(29, 78, 137, 0.45)';
      ctx.lineWidth = 1.1;

      for (let gx = 48; gx < W - 24; gx += 72) {
        for (let gy = 48; gy < H - 24; gy += 72) {
          const x2 = gx + vx * len;
          const y2 = gy + vy * len;
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 - vx * 5 - vy * 3, y2 - vy * 5 + vx * 3);
          ctx.lineTo(x2 - vx * 5 + vy * 3, y2 - vy * 5 - vx * 3);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Dotted Antique-Gold Site Compliance Boundary at E = 275m
    const boundX = (275 / result.widthM) * W;
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = PUB_COLORS.hairlineGold;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(boundX, 0);
    ctx.lineTo(boundX, H);
    ctx.stroke();
    ctx.restore();

    // Opaque white halo pill for boundary label
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = PUB_COLORS.hairlineGold;
    ctx.lineWidth = 0.85;
    ctx.fillRect(boundX - 142, 10, 134, 18);
    ctx.strokeRect(boundX - 142, 10, 134, 18);
    ctx.font = '600 9.5px "IBM Plex Mono", monospace';
    ctx.fillStyle = PUB_COLORS.kickerGold;
    ctx.fillText('Site Boundary (275m)', boundX - 135, 22);

    // Monitoring Wells
    if (showWells) {
      for (const w of result.wells) {
        const px = (w.x / result.widthM) * W;
        const py = (w.y / result.heightM) * H;

        if (w.isReceptor) {
          ctx.fillStyle = PUB_COLORS.claret;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.fillRect(px - 6, py - 6, 12, 12);
          ctx.strokeRect(px - 6, py - 6, 12, 12);
        } else if (w.isLeftCensored) {
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.strokeStyle = PUB_COLORS.obsidian;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, Math.PI * 2);
          ctx.fillStyle = PUB_COLORS.obsidian;
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        // Crisp white text halo so well labels stay legible over deep burgundy plume cores
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.strokeText(w.id, px + 8, py + 3);
        ctx.fillStyle = PUB_COLORS.obsidian;
        ctx.fillText(w.id, px + 8, py + 3);
      }
    }
    // Draw Permeable Reactive Barriers (PRB) in Deep Emerald Teal with white halo
    const activeBarriers = params.barriers ?? [];
    for (const b of activeBarriers) {
      const bx1 = (b.x1 / result.widthM) * W;
      const by1 = (b.y1 / result.heightM) * H;
      const bx2 = (b.x2 / result.widthM) * W;
      const by2 = (b.y2 / result.heightM) * H;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(bx1, by1);
      ctx.lineTo(bx2, by2);
      ctx.stroke();

      ctx.strokeStyle = PUB_COLORS.teal;
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      ctx.moveTo(bx1, by1);
      ctx.lineTo(bx2, by2);
      ctx.stroke();

      const midX = (bx1 + bx2) / 2;
      const midY = (by1 + by2) / 2;
      const label = `${b.id} (−${Math.round(b.efficiency * 100)}%)`;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = PUB_COLORS.teal;
      ctx.lineWidth = 0.9;
      ctx.fillRect(midX - 42, midY - 18, 84, 15);
      ctx.strokeRect(midX - 42, midY - 18, 84, 15);
      ctx.font = '600 9px "IBM Plex Mono", monospace';
      ctx.fillStyle = PUB_COLORS.teal;
      ctx.fillText(label, midX - 36, midY - 7.5);
      ctx.restore();
    }

    if (draftBarrier) {
      const bx1 = (draftBarrier.x1 / result.widthM) * W;
      const by1 = (draftBarrier.y1 / result.heightM) * H;
      const bx2 = (draftBarrier.x2 / result.widthM) * W;
      const by2 = (draftBarrier.y2 / result.heightM) * H;
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = PUB_COLORS.teal;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(bx1, by1);
      ctx.lineTo(bx2, by2);
      ctx.stroke();
      ctx.restore();
    }

    // Imported GeoJSON Polygons, LineStrings & Bores Overlay
    if (geoJsonOverlay) {
      ctx.save();
      for (const shape of geoJsonOverlay.shapes) {
        if (shape.pointsM.length < 2) continue;
        ctx.beginPath();
        shape.pointsM.forEach((pt, i) => {
          const sx = (pt.xM / result.widthM) * W;
          const sy = (pt.yM / result.heightM) * H;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        if (shape.kind === 'Polygon') {
          ctx.closePath();
          ctx.fillStyle = 'rgba(29, 78, 137, 0.08)';
          ctx.fill();
        }
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = PUB_COLORS.prussian;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);

        const firstPt = shape.pointsM[0];
        const lx = Math.min(W - 145, Math.max(8, (firstPt.xM / result.widthM) * W + 4));
        const ly = Math.max(16, (firstPt.yM / result.heightM) * H - 6);
        const tag = shape.label.slice(0, 24);
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.strokeStyle = PUB_COLORS.prussian;
        ctx.lineWidth = 0.85;
        ctx.fillRect(lx, ly - 11, Math.max(80, tag.length * 5.8 + 10), 14);
        ctx.strokeRect(lx, ly - 11, Math.max(80, tag.length * 5.8 + 10), 14);
        ctx.font = '600 9px "IBM Plex Mono", monospace';
        ctx.fillStyle = PUB_COLORS.prussian;
        ctx.fillText(tag, lx + 4, ly - 1);
      }

      for (const b of geoJsonOverlay.bores) {
        const px = (b.xM / result.widthM) * W;
        const py = (b.yM / result.heightM) * H;
        ctx.beginPath();
        ctx.moveTo(px, py - 6);
        ctx.lineTo(px + 6, py);
        ctx.lineTo(px, py + 6);
        ctx.lineTo(px - 6, py);
        ctx.closePath();
        ctx.fillStyle = PUB_COLORS.prussian;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.font = '600 9.5px "IBM Plex Mono", monospace';
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2.5;
        ctx.strokeText(b.id, px + 8, py + 3);
        ctx.fillStyle = PUB_COLORS.prussian;
        ctx.fillText(b.id, px + 8, py + 3);
      }
      ctx.restore();
    }
  }, [
    mapView,
    result,
    layer,
    showVectors,
    showWells,
    showCriterionContour,
    params.bearingDeg,
    params.velocityMYr,
    params.barriers,
    draftBarrier,
    geoJsonOverlay,
  ]);

  const toFieldCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { nx, ny, xM: nx * result.widthM, yM: ny * result.heightM };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { nx, ny, xM, yM } = toFieldCoords(e);
    const c = Math.max(0, Math.min(result.cols - 1, Math.floor(nx * result.cols)));
    const r = Math.max(0, Math.min(result.rows - 1, Math.floor(ny * result.rows)));
    const idx = r * result.cols + c;
    setProbe({
      xM,
      yM,
      mean: result.meanGrid[idx],
      sd: result.sdGrid[idx],
      delta: result.deltaGrid[idx],
      pExceed: result.exceedProbGrid[idx],
      naive: result.naiveKrigingGrid[idx],
    });
    if (draftBarrier && toolMode === 'draw_prb') {
      setDraftBarrier((prev) => (prev ? { ...prev, x2: xM, y2: yM } : null));
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { xM, yM } = toFieldCoords(e);
    if (toolMode === 'add_bore') {
      setParams((p) => {
        const existing = p.customWells ?? [];
        const nextNum = 13 + existing.length;
        return {
          ...p,
          customWells: [
            ...existing,
            {
              id: `MW-${nextNum}`,
              label: `Custom Bore (${Math.round(xM)}m, ${Math.round(yM)}m)`,
              x: xM,
              y: yM,
              aquiferUnit: 'Targeted Infill',
              depthM: 12,
            },
          ],
        };
      });
    } else if (toolMode === 'draw_prb') {
      setDraftBarrier({ x1: xM, y1: yM, x2: xM, y2: yM });
    }
  };

  const handleMouseUp = () => {
    if (draftBarrier && toolMode === 'draw_prb') {
      const len = Math.hypot(draftBarrier.x2 - draftBarrier.x1, draftBarrier.y2 - draftBarrier.y1);
      if (len >= 12) {
        setParams((p) => {
          const existing = p.barriers ?? [];
          const nextBarrier: PrbBarrier = {
            id: `PRB-${existing.length + 1}`,
            x1: draftBarrier.x1,
            y1: draftBarrier.y1,
            x2: draftBarrier.x2,
            y2: draftBarrier.y2,
            efficiency: prbEfficiency,
          };
          return { ...p, barriers: [...existing, nextBarrier] };
        });
      }
      setDraftBarrier(null);
    }
  };

  const censoredWellCount = result.wells.filter((w) => w.isLeftCensored).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
      {/* Left Physics & Likelihood Control Column */}
      <aside className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-5 space-y-6">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
          <div>
            <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              AP-SPDE Operator
            </h2>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
              Mesh: 72 × 48 cells · 360 × 240 m
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setParams(defaultParams);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#524d46] dark:text-[#c7c2b8] hover:text-[#18181b] dark:hover:text-white border border-[#cfc8bc] dark:border-[#333333] rounded hover:bg-[#e8e3dc] dark:hover:bg-[#222222] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>

        <div className="space-y-5">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="spde-round" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Monitoring Round (<MathEquation latex="t" />)
              </label>
              <div className="flex items-center gap-2">
                <span className="font-mono tabular-nums text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  R{String(params.roundT).padStart(2, '0')} / 12
                </span>
                <button
                  type="button"
                  onClick={() => setIsPlaying((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-[#b91c1c] dark:text-[#f87171] border border-[#b91c1c]/30 dark:border-[#dc2626]/40 bg-[#b91c1c]/10 rounded hover:bg-[#b91c1c]/20 transition-colors whitespace-nowrap shrink-0"
                >
                  {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  {isPlaying ? 'Pause' : 'Animate'}
                </button>
              </div>
            </div>
            <input
              id="spde-round"
              type="range"
              min={1}
              max={12}
              step={1}
              value={params.roundT}
              onChange={(e) => setParams((p) => ({ ...p, roundT: parseInt(e.target.value, 10) }))}
              className="sci-slider"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="spde-vel" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Seepage Velocity <MathEquation latex="|\mathbf{v}|" />
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                {params.velocityMYr.toFixed(1)} m/yr
              </span>
            </div>
            <input
              id="spde-vel"
              type="range"
              min={5}
              max={45}
              step={0.5}
              value={params.velocityMYr}
              onChange={(e) => setParams((p) => ({ ...p, velocityMYr: parseFloat(e.target.value) }))}
              className="sci-slider"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="spde-bearing" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Hydraulic Gradient Bearing (<MathEquation latex="\theta" />)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                {params.bearingDeg >= 0 ? `+${params.bearingDeg}` : params.bearingDeg}°
              </span>
            </div>
            <input
              id="spde-bearing"
              type="range"
              min={-35}
              max={35}
              step={1}
              value={params.bearingDeg}
              onChange={(e) => setParams((p) => ({ ...p, bearingDeg: parseInt(e.target.value, 10) }))}
              className="sci-slider"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="spde-aniso" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Dispersivity Ratio (<MathEquation latex="D_L / D_T" />)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                {params.anisotropyRatio.toFixed(1)}×
              </span>
            </div>
            <input
              id="spde-aniso"
              type="range"
              min={1.5}
              max={8.0}
              step={0.5}
              value={params.anisotropyRatio}
              onChange={(e) =>
                setParams((p) => ({ ...p, anisotropyRatio: parseFloat(e.target.value) }))
              }
              className="sci-slider"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="spde-decay" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                First-Order Decay (<MathEquation latex="\lambda_{\text{decay}}" />)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                {params.decayRateYr.toFixed(3)} yr⁻¹
              </span>
            </div>
            <input
              id="spde-decay"
              type="range"
              min={0.005}
              max={0.16}
              step={0.005}
              value={params.decayRateYr}
              onChange={(e) => setParams((p) => ({ ...p, decayRateYr: parseFloat(e.target.value) }))}
              className="sci-slider"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="spde-hurdle" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Tobit-Bernoulli Hurdle Weight
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#b91c1c] dark:text-[#f87171]">
                {(params.hurdleWeight * 100).toFixed(0)}%
              </span>
            </div>
            <input
              id="spde-hurdle"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={params.hurdleWeight}
              onChange={(e) => setParams((p) => ({ ...p, hurdleWeight: parseFloat(e.target.value) }))}
              className="sci-slider"
            />
            <p className="text-[11px] text-[#645f57] dark:text-[#9c968d] mt-1">
              Propagates reduced Fisher information from {censoredWellCount} left-censored (&lt;LOR) bores into posterior SD.
            </p>
          </div>

          {/* Custom Kriging Variogram Model Fitting (Exponential vs Gaussian Covariance) */}
          <div className="pt-4 border-t border-[#cfc8bc] dark:border-[#2a2a2a] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Kriging Variogram Kernel
              </span>
              <span className="font-mono text-[10px] text-[#645f57] dark:text-[#9c968d]">
                R² = {result.variogramFit.rSquared.toFixed(2)}
              </span>
            </div>
            <div
              role="group"
              aria-label="Kriging Variogram Covariance Function"
              className="grid grid-cols-2 gap-1 p-1 bg-[#e8e3dc] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md"
            >
              {(
                [
                  ['exponential', 'Exponential (ν=0.5)'],
                  ['gaussian', 'Gaussian (ν→∞)'],
                ] as [CovarianceKernel, string][]
              ).map(([kernelId, label]) => {
                const active = (params.covarianceKernel ?? 'exponential') === kernelId;
                return (
                  <button
                    key={kernelId}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setParams((p) =>
                        p.covarianceKernel === kernelId ? p : { ...p, covarianceKernel: kernelId }
                      )
                    }
                    className={`py-1.5 px-2 text-[11px] font-medium rounded whitespace-nowrap ${
                      active
                        ? 'bg-[#b91c1c] text-white'
                        : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Fitted Empirical vs Parametric Semivariogram Mini-Plot */}
            {(() => {
              const vf = result.variogramFit;
              const maxLag = Math.max(
                60,
                ...vf.curvePoints.map((pt) => pt.lagM),
                ...vf.empiricalBins.map((b) => b.lagM)
              );
              const maxGamma = Math.max(
                0.2,
                ...vf.curvePoints.map((pt) => Math.max(pt.activeGamma, pt.altGamma)),
                ...vf.empiricalBins.map((b) => b.semivariance)
              ) * 1.12;
              const vw = 264;
              const vh = 96;
              const px = (lag: number) => 24 + (lag / maxLag) * (vw - 32);
              const py = (g: number) => vh - 18 - (g / maxGamma) * (vh - 28);
              const activePath = vf.curvePoints
                .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${px(pt.lagM).toFixed(1)} ${py(pt.activeGamma).toFixed(1)}`)
                .join(' ');
              const altPath = vf.curvePoints
                .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${px(pt.lagM).toFixed(1)} ${py(pt.altGamma).toFixed(1)}`)
                .join(' ');

              return (
                <div className="rounded border border-[#d4cdc0] dark:border-[#2a2a2a] bg-white dark:bg-[#121212] p-2">
                  <svg
                    viewBox={`0 0 ${vw} ${vh}`}
                    className="w-full h-auto block"
                    role="img"
                    aria-label="Empirical and fitted kriging semivariogram"
                  >
                    <line x1={24} y1={vh - 18} x2={vw - 8} y2={vh - 18} stroke="#cbd5e1" strokeWidth={0.8} />
                    <line x1={24} y1={10} x2={24} y2={vh - 18} stroke="#cbd5e1" strokeWidth={0.8} />
                    <path
                      d={altPath}
                      fill="none"
                      stroke="#94a3b8"
                      strokeWidth={1.2}
                      strokeDasharray="3 2.5"
                    />
                    <path
                      d={activePath}
                      fill="none"
                      stroke={vf.kernel === 'gaussian' ? '#1d4e89' : '#b91c1c'}
                      strokeWidth={2}
                    />
                    {vf.empiricalBins.map((bin, idx) => (
                      <circle
                        key={idx}
                        cx={px(bin.lagM)}
                        cy={py(bin.semivariance)}
                        r={Math.min(4.2, 2.2 + Math.sqrt(bin.pairCount) * 0.45)}
                        fill="#0f172a"
                        fillOpacity={0.78}
                        stroke="#ffffff"
                        strokeWidth={0.7}
                      />
                    ))}
                    <text x={26} y={13} fontSize="8" fill="#64748b" fontFamily="IBM Plex Mono, monospace">
                      γ(h)
                    </text>
                    <text
                      x={vw - 8}
                      y={vh - 5}
                      textAnchor="end"
                      fontSize="8"
                      fill="#64748b"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      Lag h ({Math.round(maxLag)} m)
                    </text>
                  </svg>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono tabular-nums text-[#524d46] dark:text-[#a8a298]">
                    <span>a = {vf.fittedRangeM.toFixed(0)} m</span>
                    <span>c₀ = {vf.fittedNugget.toFixed(2)}</span>
                    <span>c₁ = {vf.fittedSill.toFixed(2)}</span>
                    <span>RMSE {vf.rmse.toFixed(2)}</span>
                  </div>
                </div>
              );
            })()}
            <p className="text-[11px] text-[#645f57] dark:text-[#9c968d] leading-relaxed">
              {(params.covarianceKernel ?? 'exponential') === 'exponential'
                ? 'Exponential C(h)=exp(−h/a) captures sharp short-range plume fronts and rougher local gradients.'
                : 'Gaussian C(h)=exp(−(h/a)²) enforces smooth diffusive continuity and tighter near-bore credible bounds.'}
            </p>
          </div>
        </div>

        {/* Interactive Field Intervention Tools (Add Bore / Draw PRB) */}
        <div className="pt-4 border-t border-[#cfc8bc] dark:border-[#2a2a2a] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
              Interactive Field Design
            </span>
            {((params.customWells?.length ?? 0) > 0 || (params.barriers?.length ?? 0) > 0) && (
              <button
                type="button"
                onClick={() => setParams((p) => ({ ...p, customWells: [], barriers: [] }))}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#b91c1c] dark:text-[#f87171] hover:underline"
              >
                <Trash2 className="w-3 h-3" />
                Clear ({(params.customWells?.length ?? 0) + (params.barriers?.length ?? 0)})
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#e8e3dc] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md">
            {(
              [
                ['inspect', 'Inspect', Crosshair],
                ['add_bore', 'Add Bore', MapPinPlus],
                ['draw_prb', 'Draw PRB', Shield],
              ] as const
            ).map(([id, lbl, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setToolMode(id)}
                className={`inline-flex items-center justify-center gap-1 py-1.5 px-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  toolMode === id
                    ? 'bg-[#b91c1c] text-white'
                    : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                {lbl}
              </button>
            ))}
          </div>
          {toolMode === 'draw_prb' && (
            <div>
              <div className="flex items-baseline justify-between mb-1">
                <label htmlFor="prb-eff" className="text-[11px] text-[#524d46] dark:text-[#a8a298]">
                  PRB Attenuation Efficiency
                </label>
                <span className="font-mono text-[11px] font-semibold text-[#0f766e] dark:text-[#34d399]">
                  {Math.round(prbEfficiency * 100)}%
                </span>
              </div>
              <input
                id="prb-eff"
                type="range"
                min={0.45}
                max={0.92}
                step={0.02}
                value={prbEfficiency}
                onChange={(e) => setPrbEfficiency(parseFloat(e.target.value))}
                className="sci-slider"
              />
            </div>
          )}
          <p className="text-[11px] text-[#645f57] dark:text-[#9c968d] leading-relaxed">
            {toolMode === 'inspect' && 'Hover over the SPDE plume to inspect posterior mean, SD, and naive kriging delta.'}
            {toolMode === 'add_bore' && 'Click anywhere on the plume to site a new monitoring bore (MW-13+) and collapse local posterior SD.'}
            {toolMode === 'draw_prb' && 'Click and drag across the plume path to install a Permeable Reactive Barrier and attenuate down-gradient flux.'}
          </p>

          {/* Active Custom Bores & PRB Segments Manager */}
          {((params.customWells?.length ?? 0) > 0 || (params.barriers?.length ?? 0) > 0) && (
            <div className="space-y-2 pt-2 border-t border-[#cfc8bc]/70 dark:border-[#2a2a2a]">
              {(params.barriers?.length ?? 0) > 0 && (
                <div className="p-2.5 rounded bg-[#f8f5ef] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2c2c2c] text-[11px] space-y-1">
                  <div className="flex justify-between font-mono">
                    <span className="text-[#645f57] dark:text-[#9c968d]">PRB Capex Est.</span>
                    <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                      {estPrbCapexK.toFixed(0)}k {jurisdiction.currency} ({totalPrbLengthM.toFixed(0)} m)
                    </span>
                  </div>
                  <div className="flex justify-between font-mono">
                    <span className="text-[#645f57] dark:text-[#9c968d]">Area Mitigated</span>
                    <span className="font-semibold text-[#0f766e] dark:text-[#34d399]">
                      −{areaMitigatedM2.toFixed(0)} m²
                      {areaMitigatedM2 > 1
                        ? ` (${((estPrbCapexK * 1000) / areaMitigatedM2).toFixed(0)}/m²)`
                        : ''}
                    </span>
                  </div>
                </div>
              )}

              <ul className="space-y-1 max-h-32 overflow-y-auto text-[11px]">
                {(params.customWells ?? []).map((w) => (
                  <li
                    key={w.id}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#f8f5ef] dark:bg-[#1e1e1e] border border-[#cfc8bc]/70 dark:border-[#2c2c2c]"
                  >
                    <span className="font-mono truncate">
                      {w.id} ({w.x.toFixed(0)}m, {w.y.toFixed(0)}m)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setParams((p) => ({
                          ...p,
                          customWells: (p.customWells ?? []).filter((cw) => cw.id !== w.id),
                        }))
                      }
                      className="text-[#716b63] hover:text-[#b91c1c]"
                      aria-label={`Remove bore ${w.id}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </li>
                ))}
                {(params.barriers ?? []).map((b) => {
                  const lenM = Math.hypot(b.x2 - b.x1, b.y2 - b.y1);
                  return (
                    <li
                      key={b.id}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#f8f5ef] dark:bg-[#1e1e1e] border border-[#0f766e]/40"
                    >
                      <span className="font-mono truncate text-[#0f766e] dark:text-[#34d399]">
                        {b.id} · {lenM.toFixed(0)}m ({Math.round(b.efficiency * 100)}%)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setParams((p) => ({
                            ...p,
                            barriers: (p.barriers ?? []).filter((br) => br.id !== b.id),
                          }))
                        }
                        className="text-[#716b63] hover:text-[#b91c1c]"
                        aria-label={`Remove barrier ${b.id}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-[#cfc8bc] dark:border-[#2a2a2a] space-y-2">
          <div className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">Viewport Layers</div>
          <label className="flex items-center justify-between text-xs text-[#3f3f46] dark:text-[#d4d0c8] cursor-pointer py-1">
            <span>Monitoring bores (● det / ○ &lt;LOR)</span>
            <input
              type="checkbox"
              checked={showWells}
              onChange={(e) => setShowWells(e.target.checked)}
              className="accent-[#b91c1c] h-4 w-4"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-[#3f3f46] dark:text-[#d4d0c8] cursor-pointer py-1">
            <span>Advection streamlines <MathEquation latex="\mathbf{v}(\mathbf{s},t)" /></span>
            <input
              type="checkbox"
              checked={showVectors}
              onChange={(e) => setShowVectors(e.target.checked)}
              className="accent-[#b91c1c] h-4 w-4"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-[#3f3f46] dark:text-[#d4d0c8] cursor-pointer py-1">
            <span>Criterion contour (<MathEquation latex="u \ge C_{\text{crit}}" />)</span>
            <input
              type="checkbox"
              checked={showCriterionContour}
              onChange={(e) => setShowCriterionContour(e.target.checked)}
              className="accent-[#b91c1c] h-4 w-4"
            />
          </label>
        </div>
      </aside>

      {/* Right Main Spatial Viewport & Table */}
      <div className="space-y-6 min-w-0">
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-5">
          <div className="pb-4 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
            <div className="text-xs text-[#645f57] dark:text-[#9c968d]">
              Model B · R inlabru / fmesher · Python JAX / PyMC · plume_draws.parquet
            </div>
            <h1 className="text-xl font-bold text-[#18181b] dark:text-[#f3f1ec] mt-1">
              Physics-Informed Advection-Dispersion Prior SPDE Kriging
            </h1>
          </div>

          {personaMode === 'executive' ? (
            <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#f8f5ef] dark:bg-[#141414] text-xs text-[#3f3f46] dark:text-[#d4d0c8] leading-relaxed">
              <strong className="text-[#18181b] dark:text-white">Executive Plume Footprint Summary:</strong>{' '}
              Active exceedance footprint covers{' '}
              <strong className="font-mono">{result.plumeAreaExceedM2.toFixed(0)} m²</strong> above{' '}
              {result.criterion.toFixed(2)} {site.gwUnit}. Use Add Bore or Draw PRB in the left rail to simulate targeted monitoring or reactive wall ROI in real time.
            </div>
          ) : (
            <MathEquation
              displayMode
              equationNumber="(2)"
              label="Linearized Advection-Dispersion SPDE Precision Operator with Tobit-Bernoulli Hurdle Likelihood"
              latex="\left(\frac{\partial}{\partial t} + \mathbf{v}(\mathbf{s},t)\cdot\nabla - \nabla\cdot(\mathbf{D}\nabla) + \lambda_{\text{decay}}\right) u(\mathbf{s},t) = \eta(\mathbf{s},t)"
            />
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-1">
            <div>
              <div className="text-xs text-[#645f57] dark:text-[#9c968d]">Exceedance Footprint</div>
              <div className="mt-1 flex items-baseline">
                <span className="text-2xl font-mono font-semibold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                  {result.plumeAreaExceedM2.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
                <span className="text-xs font-mono text-[#716b63] dark:text-[#8c867e] ml-1.5">m²</span>
              </div>
              <div className="text-xs font-mono text-[#645f57] dark:text-[#9c968d] mt-1">
                {(params.barriers?.length ?? 0) > 0 ? (
                  <span className="text-[#0f766e] dark:text-[#34d399]">
                    PRB Δ: −
                    {Math.max(0, result.unmitigatedAreaExceedM2 - result.plumeAreaExceedM2).toLocaleString(
                      undefined,
                      { maximumFractionDigits: 0 }
                    )}{' '}
                    m²
                  </span>
                ) : (
                  <>Above {result.criterion.toFixed(3)} {site.gwUnit}</>
                )}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#645f57] dark:text-[#9c968d]">Receptor Mean (MW-12)</div>
              <div className="mt-1 flex items-baseline">
                <span className="text-2xl font-mono font-semibold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                  {result.receptorMean.toFixed(3)}
                </span>
                <span className="text-xs font-mono text-[#716b63] dark:text-[#8c867e] ml-1.5">{site.gwUnit}</span>
              </div>
              <div className="text-xs font-mono text-[#645f57] dark:text-[#9c968d] mt-1">
                Round R{String(params.roundT).padStart(2, '0')} posterior
              </div>
            </div>

            <div>
              <div className="text-xs text-[#645f57] dark:text-[#9c968d]">P(Receptor ≥ C_crit)</div>
              <div className="mt-1 flex items-baseline">
                <span
                  className={`text-2xl font-mono font-semibold tabular-nums ${
                    result.receptorExceedProb > 0.5
                      ? 'text-[#9f1d35] dark:text-[#f87171]'
                      : result.receptorExceedProb > 0.2
                      ? 'text-[#b07d2b] dark:text-[#fbbf24]'
                      : 'text-[#0f766e] dark:text-[#34d399]'
                  }`}
                >
                  {(result.receptorExceedProb * 100).toFixed(1)}%
                </span>
              </div>
              <div className="text-xs text-[#645f57] dark:text-[#9c968d] mt-1">
                {result.receptorExceedProb > 0.5
                  ? '✖ Threshold breach likely'
                  : result.receptorExceedProb > 0.2
                  ? '▲ Watch frontier'
                  : '● Within tolerance'}
              </div>
            </div>

            <div>
              <div className="text-xs text-[#645f57] dark:text-[#9c968d]">Left-Censored Bores</div>
              <div className="mt-1 flex items-baseline">
                <span className="text-2xl font-mono font-semibold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                  {censoredWellCount}
                </span>
                <span className="text-xs font-mono text-[#716b63] dark:text-[#8c867e] ml-1.5">
                  / {result.wells.length} bores
                </span>
              </div>
              <div className="text-xs font-mono text-[#645f57] dark:text-[#9c968d] mt-1">
                LOR = {result.lor} {site.gwUnit}
              </div>
            </div>
          </div>
        </section>

        {/* Publication Map Plate */}
        <EditorialFigure
          kicker={
            mapView === 'equal_earth'
              ? `TELLURIS CLM · D3 EQUAL EARTH SPDE KRIGING OVERLAY · ROUND R${String(params.roundT).padStart(2, '0')}`
              : `TELLURIS CLM · SPATIO-TEMPORAL AP-SPDE FIELD · ROUND R${String(params.roundT).padStart(2, '0')}`
          }
          title={
            mapView === 'equal_earth'
              ? 'D3 Equal Earth SPDE Plume Contours & Boundary Confidence Intervals'
              : 'Anisotropic Advection-Dispersion Plume Posterior & Censored Bore Network'
          }
          subtitle={
            mapView === 'equal_earth'
              ? `d3.geoEqualEarth() (EPSG:8857) + d3-contour Marching Squares plume boundaries (u ± zσ ≥ ${result.criterion.toFixed(3)} ${site.gwUnit}) anchored at ${site.name} (${site.lat.toFixed(2)}°N, ${site.lon.toFixed(2)}°E).`
              : `Domain 360 m × 240 m (${site.analyte}, ${site.gwUnit}) with seepage velocity |v| = ${params.velocityMYr.toFixed(1)} m/yr, bearing ${params.bearingDeg}°, and Tobit-Bernoulli hurdle weighting across ${censoredWellCount} non-detect bores.`
          }
          sourceNote={`Source: Telluris CLM Spatial Benchmark (${site.code} · ${site.country}) · Criteria: ${result.criterion.toFixed(3)} ${site.gwUnit}`}
          methodNote={
            mapView === 'equal_earth'
              ? `D3 Equal Earth (world-atlas 110m) · ${
                  result.covarianceKernel === 'gaussian' ? 'Gaussian (ν→∞)' : 'Exponential (ν=0.5)'
                } variogram (a=${result.variogramFit.fittedRangeM.toFixed(0)} m)`
              : `SPDE precision prior · ${
                  result.covarianceKernel === 'gaussian' ? 'Gaussian (ν→∞)' : 'Exponential (ν=0.5)'
                } covariance kernel (a=${result.variogramFit.fittedRangeM.toFixed(0)} m, R²=${result.variogramFit.rSquared.toFixed(2)})`
          }
          exportFilename={`fig_spde_${mapView}_${site.code.toLowerCase()}_r${params.roundT}`}
          receipt={receipt}
          toolbarRight={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSplitScrubberPct((p) => (p === null ? 50 : null))}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                  splitScrubberPct !== null
                    ? 'bg-[#0f766e] text-white border-[#0f766e]'
                    : 'bg-[#f9f8f4] text-[#475569] border-[#d6d3cb] hover:text-[#0f172a]'
                }`}
                title="Compare Unmitigated vs. PRB-Mitigated plume footprint"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                PRB Split
              </button>
              <button
                type="button"
                onClick={() => setShowGeoJsonImport((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                  showGeoJsonImport || geoJsonOverlay
                    ? 'bg-[#1d4e89] text-white border-[#1d4e89]'
                    : 'bg-[#f9f8f4] text-[#0f172a] border-[#d6d3cb] hover:border-[#1d4e89]'
                }`}
                title="Import RFC 7946 GeoJSON site parcel boundaries, plumes, or bores"
              >
                <Upload className="w-3.5 h-3.5" />
                {geoJsonOverlay ? `GIS Layer (${geoJsonOverlay.totalFeatures})` : 'Import GeoJSON'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const fc = buildSpatialExceedanceGeoJson({
                    site,
                    grid: result.meanGrid,
                    cols: result.cols,
                    rows: result.rows,
                    widthM: result.widthM,
                    heightM: result.heightM,
                    criterion: result.criterion,
                    layerLabel: layer,
                  });
                  downloadGeoJson(fc, `${site.code}_spde_${layer}.geojson`);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-[#d6d3cb] bg-[#f9f8f4] text-[#0f172a] hover:border-[#b91c1c] transition-colors whitespace-nowrap shrink-0"
                title="Export WGS84 GeoJSON polygons and wells for QGIS / ArcGIS"
              >
                <Download className="w-3.5 h-3.5" />
                Export GeoJSON
              </button>
              <div
                role="group"
                aria-label="SPDE Map View Mode"
                className="inline-flex items-center p-0.5 bg-[#f9f8f4] border border-[#d6d3cb] rounded"
              >
                <button
                  type="button"
                  onClick={() => setMapView('equal_earth')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap shrink-0 ${
                    mapView === 'equal_earth'
                      ? 'bg-[#0f172a] text-white'
                      : 'text-[#475569] hover:text-[#0f172a]'
                  }`}
                >
                  <Globe2 className="w-3.5 h-3.5" />
                  D3 Equal Earth CI
                </button>
                <button
                  type="button"
                  onClick={() => setMapView('local_canvas')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap shrink-0 ${
                    mapView === 'local_canvas'
                      ? 'bg-[#0f172a] text-white'
                      : 'text-[#475569] hover:text-[#0f172a]'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                  Local Grid &amp; PRB
                </button>
              </div>
            </div>
          }
        >
          {/* GeoJSON Importer & Active GIS Layer Panel */}
          {(showGeoJsonImport || geoJsonOverlay) && (
            <div className="mb-3 p-3 rounded border border-[#1d4e89]/35 bg-[#f5f8fc] dark:bg-[#101824] space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-[#1d4e89] dark:text-[#93c5fd]">
                  <Layers className="w-3.5 h-3.5" />
                  <span>RFC 7946 GeoJSON Plume &amp; Bore Overlay</span>
                  {geoJsonOverlay && (
                    <span className="font-mono text-[10px] font-normal text-[#475569] dark:text-[#cbd5e1]">
                      · {geoJsonOverlay.filename} ({geoJsonOverlay.shapes.length} shapes, {geoJsonOverlay.bores.length} bores)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {geoJsonOverlay && geoJsonOverlay.bores.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setParams((p) => {
                          const existing = p.customWells ?? [];
                          const existingIds = new Set(existing.map((w) => w.id));
                          const merged = [
                            ...existing,
                            ...geoJsonOverlay.bores
                              .filter((b) => !existingIds.has(b.id))
                              .map((b) => ({
                                id: b.id,
                                label: b.label,
                                x: Math.round(b.xM),
                                y: Math.round(b.yM),
                                aquiferUnit: b.aquiferUnit,
                                depthM: b.depthM,
                              })),
                          ];
                          return { ...p, customWells: merged };
                        });
                        setMapView('local_canvas');
                      }}
                      className="px-2 py-1 text-[11px] font-semibold rounded bg-[#0f766e] text-white hover:bg-[#115e59]"
                    >
                      Merge {geoJsonOverlay.bores.length} Bores into Kriging
                    </button>
                  )}
                  {geoJsonOverlay && (
                    <button
                      type="button"
                      onClick={() => {
                        setGeoJsonOverlay(null);
                        setGeoJsonText('');
                        setGeoJsonError(null);
                      }}
                      className="px-2 py-1 text-[11px] rounded border border-[#cfc8bc] dark:border-[#333] text-[#524d46] dark:text-[#a8a298] hover:text-[#b91c1c]"
                    >
                      Clear Layer
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowGeoJsonImport(false)}
                    className="p-1 text-[#645f57] hover:text-[#18181b] dark:hover:text-white"
                    aria-label="Collapse GeoJSON panel"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {showGeoJsonImport && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#1d4e89]/40 bg-white dark:bg-[#18181b] text-[#1d4e89] dark:text-[#93c5fd] font-medium cursor-pointer hover:border-[#1d4e89]">
                      <Upload className="w-3.5 h-3.5" />
                      Upload .geojson / .json
                      <input
                        type="file"
                        accept=".geojson,.json,application/geo+json,application/json"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            const text = String(reader.result ?? '');
                            setGeoJsonText(text);
                            try {
                              const overlay = parseGeoJsonOverlay(text, site, result.widthM, result.heightM, file.name);
                              setGeoJsonOverlay(overlay);
                              setGeoJsonError(null);
                              setMapView('local_canvas');
                            } catch (err) {
                              setGeoJsonError(err instanceof Error ? err.message : 'Invalid GeoJSON file.');
                            }
                          };
                          reader.readAsText(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const sample = buildSampleSiteGeoJson(site);
                        setGeoJsonText(sample);
                        const overlay = parseGeoJsonOverlay(
                          sample,
                          site,
                          result.widthM,
                          result.heightM,
                          `${site.code}_field_survey.geojson`
                        );
                        setGeoJsonOverlay(overlay);
                        setGeoJsonError(null);
                        setMapView('local_canvas');
                      }}
                      className="px-2.5 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#18181b] text-[#18181b] dark:text-[#f3f1ec] hover:border-[#1d4e89]"
                    >
                      Load Sample Site Parcel &amp; Bores
                    </button>
                    {geoJsonText.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            const overlay = parseGeoJsonOverlay(
                              geoJsonText,
                              site,
                              result.widthM,
                              result.heightM,
                              'pasted_layer.geojson'
                            );
                            setGeoJsonOverlay(overlay);
                            setGeoJsonError(null);
                            setMapView('local_canvas');
                          } catch (err) {
                            setGeoJsonError(err instanceof Error ? err.message : 'Invalid GeoJSON syntax.');
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-[#1d4e89] text-white font-medium hover:bg-[#163d6b]"
                      >
                        Apply Pasted GeoJSON
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={geoJsonText}
                    onChange={(e) => setGeoJsonText(e.target.value)}
                    placeholder='Paste RFC 7946 GeoJSON FeatureCollection (Point bores, Polygon site parcel, or LineString PRB)...'
                    className="w-full px-2.5 py-1.5 font-mono text-[11px] rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec]"
                  />
                  {geoJsonError && (
                    <div className="text-[11px] text-[#9f1d35] dark:text-[#f87171] font-medium">
                      {geoJsonError}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {splitScrubberPct !== null && (
            <div className="mb-3 p-2.5 rounded border border-[#0f766e]/40 bg-[#f0fdfa] dark:bg-[#0d2220] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-3 font-mono tabular-nums">
                <span className="text-[#991b1b] dark:text-[#fca5a5] font-semibold">
                  Unmitigated: {result.unmitigatedAreaExceedM2.toLocaleString()} m²
                </span>
                <span className="text-[#645f57]">vs.</span>
                <span className="text-[#0f766e] dark:text-[#34d399] font-semibold">
                  PRB Active: {result.plumeAreaExceedM2.toLocaleString()} m²
                </span>
                <span className="text-[#524d46] dark:text-[#a8a298]">
                  (Blended: {Math.round(result.unmitigatedAreaExceedM2 * (1 - splitScrubberPct / 100) + result.plumeAreaExceedM2 * (splitScrubberPct / 100)).toLocaleString()} m²)
                </span>
              </div>
              <div className="flex items-center gap-2 min-w-[180px]">
                <span className="font-mono text-[10px] text-[#524d46] dark:text-[#a8a298]">0%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitScrubberPct}
                  onChange={(e) => setSplitScrubberPct(Number(e.target.value))}
                  aria-label="Before and after PRB split scrubber"
                  className="sci-slider"
                />
                <span className="font-mono text-[10px] text-[#0f766e] dark:text-[#34d399] font-semibold">
                  {splitScrubberPct}%
                </span>
              </div>
            </div>
          )}
          {mapView === 'equal_earth' ? (
            <SpdeEqualEarthOverlay
              site={site}
              result={result}
              barriers={params.barriers ?? []}
              bearingDeg={params.bearingDeg}
              velocityMYr={params.velocityMYr}
              showWells={showWells}
              showVectors={showVectors}
              toolMode={toolMode}
              onAddCustomBore={(xM, yM) => {
                setParams((p) => {
                  const existing = p.customWells ?? [];
                  const nextNum = 13 + existing.length;
                  return {
                    ...p,
                    customWells: [
                      ...existing,
                      {
                        id: `MW-${nextNum}`,
                        label: `Custom Bore (${Math.round(xM)}m, ${Math.round(yM)}m)`,
                        x: xM,
                        y: yM,
                        aquiferUnit: 'Targeted Infill',
                        depthM: 12,
                      },
                    ],
                  };
                });
              }}
            />
          ) : (
            <>
              {/* Layer Segmented Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-1 p-1 bg-[#f9f8f4] border border-[#d6d3cb] rounded overflow-x-auto">
                  {(
                    [
                      ['mean', 'Posterior Mean'],
                      ['uncertainty', 'Posterior SD'],
                      ['delta', 'Round Delta'],
                      ['exceedance', 'P(Exceedance)'],
                      ['naive_kriging', 'Naive Kriging'],
                    ] as [SpdeLayerMode, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLayer(id)}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                        layer === id
                          ? 'bg-[#0f172a] text-white'
                          : 'text-[#475569] hover:text-[#0f172a]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3 text-xs text-[#475569]">
                  <span>● Detected</span>
                  <span>○ &lt;LOR Censored</span>
                  <span style={{ color: PUB_COLORS.claret }} className="font-semibold">■ Receptor</span>
                </div>
              </div>

              <div className="relative border border-[#d6d3cb] rounded overflow-hidden bg-white">
                <canvas
                  ref={canvasRef}
                  onMouseMove={handleMouseMove}
                  onMouseDown={handleMouseDown}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={() => {
                    setProbe(null);
                    setDraftBarrier(null);
                  }}
                  className={`w-full h-auto block ${
                    toolMode === 'inspect' ? 'cursor-crosshair' : 'cursor-cell'
                  }`}
                />
              </div>

              {/* 3-Module Alabaster Bottom Dock (Slim Colorbar + Crosshair Telemetry) */}
              <div className="mt-3 p-3 rounded border border-[#d6d3cb] bg-[#f9f8f4] flex flex-wrap items-center justify-between gap-4 text-xs text-[#0f172a]">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[#64748b]">
                    {layer === 'delta'
                      ? 'Attenuating'
                      : layer === 'exceedance'
                      ? '0%'
                      : layer === 'uncertainty'
                      ? 'Low SD'
                      : `< ${result.lor}`}
                  </span>
                  <div
                    className="w-40 h-2.5 rounded-xs border border-[#d6d3cb]"
                    style={{
                      background:
                        layer === 'delta'
                          ? 'linear-gradient(to right, #1d4e89, #ffffff, #9f1d35)'
                          : layer === 'uncertainty'
                          ? 'linear-gradient(to right, #ffffff, #efeae0, #e5cca3, #b07d2b, #7a1632)'
                          : 'linear-gradient(to right, #efeae0, #e5cca3, #d99252, #b5383c, #7a1632, #3b0a1c)',
                    }}
                  />
                  <span className="font-mono text-[#64748b]">
                    {layer === 'delta'
                      ? 'Advancing'
                      : layer === 'exceedance'
                      ? '100%'
                      : layer === 'uncertainty'
                      ? `${result.maxSd.toFixed(2)} ${site.gwUnit}`
                      : `${result.maxConc.toFixed(2)} ${site.gwUnit}`}
                  </span>
                </div>

                <div className="font-mono tabular-nums text-[#0f172a]">
                  {probe ? (
                    <>
                      E: <strong>{probe.xM.toFixed(0)}m</strong> · N: <strong>{probe.yM.toFixed(0)}m</strong>
                      <span className="mx-2 text-[#cbd5e1]">|</span>
                      <span style={{ color: PUB_COLORS.prussian }}>
                        SPDE: <strong>{probe.mean.toFixed(3)}</strong> ± {(1.96 * probe.sd).toFixed(3)}
                      </span>
                      <span className="mx-2 text-[#cbd5e1]">|</span>
                      Naive: <strong>{probe.naive.toFixed(3)}</strong>
                      <span className="mx-2 text-[#cbd5e1]">|</span>
                      P(&gt;Crit): <strong style={{ color: PUB_COLORS.claret }}>{(probe.pExceed * 100).toFixed(0)}%</strong>
                    </>
                  ) : (
                    <span className="text-[#64748b]">
                      Hover crosshair over field to inspect posterior mean, credible interval &amp; naive kriging delta
                    </span>
                  )}
                </div>
              </div>
            </>
          )}
        </EditorialFigure>

        {/* Monitoring Bore Calibrated Round-Delta Table */}
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md overflow-hidden">
          <div className="px-6 py-4 border-b border-[#cfc8bc] dark:border-[#2a2a2a] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Monitoring Network Tobit-Hurdle Posteriors &amp; Calibrated Round Deltas
              </h3>
              <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
                Round R{String(params.roundT).padStart(2, '0')} vs R{String(Math.max(1, params.roundT - 1)).padStart(2, '0')} — 95% credible intervals suppress raw subtraction artifacts
              </p>
            </div>
            <span className="text-xs font-mono text-[#716b63] dark:text-[#9c968d]">Unit: {site.gwUnit}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#ece7de] dark:bg-[#1d1d1d] border-b border-[#cfc8bc] dark:border-[#2a2a2a] text-xs text-[#524d46] dark:text-[#a8a298]">
                  <th className="py-2.5 px-6 font-medium">Bore</th>
                  <th className="py-2.5 px-4 font-medium">Aquifer Unit</th>
                  <th className="py-2.5 px-4 font-medium text-right">Lab Result</th>
                  <th className="py-2.5 px-4 font-medium text-right">SPDE Mean ± SD</th>
                  <th className="py-2.5 px-4 font-medium text-right">Round Δ (95% CI)</th>
                  <th className="py-2.5 px-6 font-medium text-right">P(Exceeds)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d8d2c7] dark:divide-[#262626] text-xs">
                {result.wells.map((w) => {
                  const sigRising = w.deltaCiLow > 0;
                  const sigFalling = w.deltaCiHigh < 0;
                  return (
                    <tr
                      key={w.id}
                      onClick={() => setSelectedLogWellId(w.id)}
                      title="Click to inspect hydrograph & stratigraphy boring log"
                      className={`cursor-pointer hover:bg-[#ece7de]/60 dark:hover:bg-[#1f1f1f] transition-colors ${
                        activeLogWellId === w.id ? 'bg-[#e8e3dc]/80 dark:bg-[#232323]' : ''
                      }`}
                    >
                      <td className="py-2.5 px-6 font-mono font-medium text-[#18181b] dark:text-[#f3f1ec] whitespace-nowrap">
                        {w.id} <span className="font-sans font-normal text-[#645f57] dark:text-[#9c968d] ml-1">{w.label}</span>
                      </td>
                      <td className="py-2.5 px-4 text-[#524d46] dark:text-[#a8a298]">{w.aquiferUnit}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-[#3f3f46] dark:text-[#d4d0c8]">
                        {w.isLeftCensored ? `< ${result.lor.toFixed(2)}` : w.measuredConc.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-[#18181b] dark:text-[#f3f1ec]">
                        {w.posteriorMean.toFixed(3)}{' '}
                        <span className="text-[#716b63] dark:text-[#8c867e]">± {w.posteriorSd.toFixed(3)}</span>
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right whitespace-nowrap">
                        <span
                          className={
                            sigRising
                              ? 'text-[#9f1d35] dark:text-[#f87171] font-medium'
                              : sigFalling
                              ? 'text-[#0f766e] dark:text-[#34d399] font-medium'
                              : 'text-[#524d46] dark:text-[#a8a298]'
                          }
                        >
                          {w.deltaMean >= 0 ? '+' : ''}
                          {w.deltaMean.toFixed(3)}
                        </span>{' '}
                        <span className="text-[#716b63] dark:text-[#8c867e]">
                          [{w.deltaCiLow.toFixed(2)}, {w.deltaCiHigh.toFixed(2)}]
                        </span>
                      </td>
                      <td className="py-2.5 px-6 font-mono tabular-nums text-right">
                        <span
                          className={
                            w.exceedanceProb > 0.7
                              ? 'text-[#9f1d35] dark:text-[#f87171] font-semibold'
                              : w.exceedanceProb > 0.25
                              ? 'text-[#b07d2b] dark:text-[#fbbf24]'
                              : 'text-[#0f766e] dark:text-[#34d399]'
                          }
                        >
                          {(w.exceedanceProb * 100).toFixed(1)}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Well Hydrograph & Stratigraphy Boring Log Viewer */}
        {wellHydroLog && (
          <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
              <div>
                <h3 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  Monitoring Well Hydrograph &amp; Stratigraphy Boring Log
                </h3>
                <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
                  Dual-axis water-table elevation (mASL) vs. {site.analyte} concentration and borehole lithology screen interval
                </p>
              </div>
              <select
                value={activeLogWellId}
                onChange={(e) => setSelectedLogWellId(e.target.value)}
                aria-label="Select monitoring well for hydrograph and boring log"
                className="text-xs font-mono px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1b1b1b] text-[#18181b] dark:text-[#f3f1ec]"
              >
                {result.wells.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.id} — {w.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Dual-Axis Hydrograph SVG */}
              <div className="lg:col-span-7 p-4 rounded border border-[#d6d0c4] dark:border-[#2b2b2b] bg-white dark:bg-[#18181b] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    {wellHydroLog.wellId} Hydrograph (8 Quarters)
                  </span>
                  <div className="flex items-center gap-3 text-[11px] font-mono">
                    <span className="text-[#1d4e89] dark:text-[#93c5fd]">━ Water Table (mASL)</span>
                    <span className="text-[#9f1d35] dark:text-[#f87171]">● Conc ({site.gwUnit})</span>
                  </div>
                </div>
                <svg viewBox="0 0 460 190" className="w-full h-auto block">
                  <rect x={48} y={16} width={362} height={140} fill="none" stroke="#e2e8f0" strokeWidth={0.8} />
                  {(() => {
                    const pts = wellHydroLog.hydrograph;
                    const minWt = Math.min(...pts.map((p) => p.waterTableMasl)) - 0.5;
                    const maxWt = Math.max(...pts.map((p) => p.waterTableMasl)) + 0.5;
                    const maxC = Math.max(result.criterion * 1.3, ...pts.map((p) => p.conc * 1.15), 0.1);
                    const xAt = (i: number) => 66 + (i / Math.max(1, pts.length - 1)) * 326;
                    const yWt = (v: number) => 156 - ((v - minWt) / Math.max(0.2, maxWt - minWt)) * 134;
                    const yC = (v: number) => 156 - Math.min(1, v / maxC) * 134;
                    const critY = yC(result.criterion);
                    return (
                      <>
                        {/* Left Y ticks (Conc) */}
                        {[0, 0.5, 1].map((f) => (
                          <text
                            key={`c-${f}`}
                            x={42}
                            y={156 - f * 134 + 3}
                            textAnchor="end"
                            fontSize={8.5}
                            fontFamily="IBM Plex Mono, monospace"
                            fill="#9f1d35"
                          >
                            {(f * maxC).toFixed(2)}
                          </text>
                        ))}
                        {/* Right Y ticks (Water table mASL) */}
                        {[0, 0.5, 1].map((f) => (
                          <text
                            key={`wt-${f}`}
                            x={415}
                            y={156 - f * 134 + 3}
                            textAnchor="start"
                            fontSize={8.5}
                            fontFamily="IBM Plex Mono, monospace"
                            fill="#1d4e89"
                          >
                            {(minWt + f * (maxWt - minWt)).toFixed(1)}m
                          </text>
                        ))}
                        {/* Criterion line */}
                        <line
                          x1={48}
                          x2={410}
                          y1={critY}
                          y2={critY}
                          stroke={PUB_COLORS.claret}
                          strokeDasharray="4 3"
                          strokeWidth={1.1}
                        />
                        {/* Water table polyline */}
                        <polyline
                          fill="none"
                          stroke={PUB_COLORS.prussian}
                          strokeWidth={2}
                          points={pts.map((p, i) => `${xAt(i)},${yWt(p.waterTableMasl)}`).join(' ')}
                        />
                        {/* Concentration polyline & points */}
                        <polyline
                          fill="none"
                          stroke={PUB_COLORS.claret}
                          strokeWidth={2}
                          strokeDasharray="2 2"
                          points={pts.map((p, i) => `${xAt(i)},${yC(p.conc)}`).join(' ')}
                        />
                        {pts.map((p, i) => (
                          <g key={p.quarter}>
                            <circle
                              cx={xAt(i)}
                              cy={yC(p.conc)}
                              r={4}
                              fill={p.censored ? '#ffffff' : PUB_COLORS.claret}
                              stroke={PUB_COLORS.claret}
                              strokeWidth={1.5}
                            />
                            <text
                              x={xAt(i)}
                              y={174}
                              textAnchor="middle"
                              fontSize={8.5}
                              fontFamily="IBM Plex Mono, monospace"
                              fill="#64748b"
                            >
                              {p.quarter}
                            </text>
                          </g>
                        ))}
                      </>
                    );
                  })()}
                </svg>
                <div className="text-[11px] text-[#645f57] dark:text-[#9c968d] font-mono">
                  Hollow markers denote left-censored &lt;LOR samples · Surface Elev: {wellHydroLog.surfaceElevMasl.toFixed(2)} mASL
                </div>
              </div>

              {/* Stratigraphy Boring Log */}
              <div className="lg:col-span-5 p-4 rounded border border-[#d6d0c4] dark:border-[#2b2b2b] bg-white dark:bg-[#18181b] space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    Borehole Lithology &amp; Screen Log
                  </span>
                  <span className="font-mono text-[11px] text-[#0f766e] dark:text-[#34d399]">
                    Screen {wellHydroLog.screenTopM}–{wellHydroLog.screenBottomM} m bgl
                  </span>
                </div>
                <div className="space-y-1.5">
                  {wellHydroLog.lithology.map((layer) => {
                    const isScreened =
                      layer.toM >= wellHydroLog.screenTopM && layer.fromM <= wellHydroLog.screenBottomM;
                    return (
                      <div
                        key={`${layer.fromM}-${layer.toM}`}
                        className="flex items-stretch gap-2.5 text-xs border border-[#e5dfd4] dark:border-[#2a2a2a] rounded overflow-hidden"
                      >
                        <div
                          className="w-4 shrink-0"
                          style={{ backgroundColor: layer.colorHex }}
                          title={layer.uscsCode}
                        />
                        <div className="py-1.5 pr-2.5 flex-1 min-w-0 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-[#18181b] dark:text-[#f3f1ec] truncate">
                              {layer.soilType}{' '}
                              {isScreened && (
                                <span className="font-mono text-[10px] text-[#0f766e] dark:text-[#34d399]">
                                  [SCREENED]
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] font-mono text-[#645f57] dark:text-[#9c968d]">
                              USCS {layer.uscsCode} · K ≈ {layer.kMDay} m/d
                            </div>
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-[#524d46] dark:text-[#a8a298] shrink-0">
                            {layer.fromM.toFixed(1)}–{layer.toM.toFixed(1)} m
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Long-Term Monitoring (LTM) Well Network Optimizer */}
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
            <div>
              <h3 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Long-Term Monitoring (LTM) Well Network Optimizer
              </h3>
              <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
                Ranks every monitoring bore by marginal SPDE spatial information gain to trim redundant lab spend without sacrificing contour accuracy
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-2">
                <span className="text-[#645f57] dark:text-[#9c968d]">Cost/Event</span>
                <input
                  type="range"
                  min={400}
                  max={2200}
                  step={50}
                  value={ltmCostPerEvent}
                  onChange={(e) => setLtmCostPerEvent(Number(e.target.value))}
                  className="w-20 sci-slider"
                />
                <span className="font-mono font-semibold tabular-nums">
                  {jurisdiction.currency} {ltmCostPerEvent}
                </span>
              </label>
              <label className="flex items-center gap-2">
                <span className="text-[#645f57] dark:text-[#9c968d]">RMSE Tol.</span>
                <input
                  type="range"
                  min={2}
                  max={15}
                  step={1}
                  value={ltmRmseTol}
                  onChange={(e) => setLtmRmseTol(Number(e.target.value))}
                  className="w-20 sci-slider"
                />
                <span className="font-mono font-semibold tabular-nums">{ltmRmseTol}%</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded border border-[#d6d0c4] dark:border-[#2b2b2b] bg-[#faf8f4] dark:bg-[#1c1c1c]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Optimized Annual Lab Spend</div>
              <div className="text-lg font-mono font-bold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                {jurisdiction.currency} {Math.round(ltmPlan.optimizedAnnualCost).toLocaleString()}
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                vs {Math.round(ltmPlan.baselineAnnualCost).toLocaleString()} quarterly all-bore
              </div>
            </div>
            <div className="p-3 rounded border border-[#d6d0c4] dark:border-[#2b2b2b] bg-[#faf8f4] dark:bg-[#1c1c1c]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Annual Sampling Savings</div>
              <div className="text-lg font-mono font-bold tabular-nums text-[#0f766e] dark:text-[#34d399]">
                {jurisdiction.currency} {Math.round(ltmPlan.annualSavings).toLocaleString()} ({ltmPlan.savingsPct.toFixed(0)}%)
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Recurring yearly OpEx cut</div>
            </div>
            <div className="p-3 rounded border border-[#d6d0c4] dark:border-[#2b2b2b] bg-[#faf8f4] dark:bg-[#1c1c1c]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Spatial Accuracy Preserved</div>
              <div className="text-lg font-mono font-bold tabular-nums text-[#1d4e89] dark:text-[#93c5fd]">
                {ltmPlan.spatialRmsePreservedPct.toFixed(1)}%
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">SPDE contour retention</div>
            </div>
            <div className="p-3 rounded border border-[#d6d0c4] dark:border-[#2b2b2b] bg-[#faf8f4] dark:bg-[#1c1c1c]">
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Schedule Allocation</div>
              <div className="text-sm font-mono font-semibold tabular-nums text-[#18181b] dark:text-[#f3f1ec] mt-1">
                {ltmPlan.quarterlyCount} Qtr · {ltmPlan.semiAnnualCount} Semi · {ltmPlan.retireCount} Annual
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">Receptor bores locked Qtr</div>
            </div>
          </div>

          <div className="overflow-x-auto border border-[#d6d0c4] dark:border-[#2b2b2b] rounded bg-white dark:bg-[#18181b]">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-[#ece7de] dark:bg-[#1f1f1f] border-b border-[#cfc8bc] dark:border-[#2a2a2a] text-[11px] text-[#524d46] dark:text-[#a8a298]">
                  <th className="py-2 px-3 font-semibold">Bore</th>
                  <th className="py-2 px-3 font-semibold text-right">Info Gain</th>
                  <th className="py-2 px-3 font-semibold text-right">Nearest Neighbor</th>
                  <th className="py-2 px-3 font-semibold">Recommended Tier</th>
                  <th className="py-2 px-3 font-semibold text-right">Annual Cost</th>
                  <th className="py-2 px-3 font-semibold">Optimization Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5dfd4] dark:divide-[#262626]">
                {ltmPlan.wells.map((w) => (
                  <tr key={w.wellId} className="hover:bg-[#faf8f4] dark:hover:bg-[#1e1e1e]">
                    <td className="py-2 px-3 font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec] whitespace-nowrap">
                      {w.wellId}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-[#1d4e89] dark:text-[#93c5fd]">
                      {w.informationGainPct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-[#524d46] dark:text-[#a8a298]">
                      {w.nearestNeighborM.toFixed(0)} m
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap font-mono text-[11px] font-semibold">
                      {w.tier === 'quarterly' && (
                        <span className="text-[#9f1d35] dark:text-[#f87171]">● Keep Quarterly (4×/yr)</span>
                      )}
                      {w.tier === 'semi_annual' && (
                        <span className="text-[#1d4e89] dark:text-[#93c5fd]">◐ Semi-Annual (2×/yr)</span>
                      )}
                      {w.tier === 'retire_sentinel' && (
                        <span className="text-[#0f766e] dark:text-[#34d399]">○ Annual / Retire (1×/yr)</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
                      {jurisdiction.currency} {w.annualLabCost.toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-[#524d46] dark:text-[#a8a298]">{w.rationale}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Embedded MNA Mann-Kendall Trend & Field Logging Summary */}
        {(() => {
          const mnaSnap = computeMannKendallMna(
            site,
            jurisdiction,
            getLatestFieldConcOverrides(site.id)
          );
          return (
            <section className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#faf8f4] dark:bg-[#161616] flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#0f766e] dark:text-[#2dd4bf] font-semibold">
                  EPA OSWER 9200.4-17P MANN-KENDALL MNA ATTENUATION SCREENING
                </div>
                <div className="text-xs font-mono tabular-nums text-[#3f3a34] dark:text-[#d6d2c9] mt-0.5">
                  Feasibility: <strong>{mnaSnap.mnaFeasibilityScore}/100</strong> ·{' '}
                  <span className="text-[#0f766e] dark:text-[#2dd4bf]">{mnaSnap.decreasingCount} Decreasing</span> ·{' '}
                  <span>{mnaSnap.stableCount} Stable</span> ·{' '}
                  <span className="text-[#9f1d35] dark:text-[#fb7185]">{mnaSnap.increasingCount} Increasing</span> · Median t½:{' '}
                  <strong>{mnaSnap.medianHalfLifeYr ? `${mnaSnap.medianHalfLifeYr.toFixed(1)} yr` : 'N/A'}</strong>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenRemediationDesign && (
                  <button
                    type="button"
                    onClick={() => onOpenRemediationDesign('pt')}
                    className="px-3 py-1.5 rounded text-xs font-semibold border border-[#1d4e89] text-[#1d4e89] dark:text-[#93c5fd] hover:bg-[#1d4e89]/10 transition-colors whitespace-nowrap"
                  >
                    P&amp;T Capture Design
                  </button>
                )}
                {onOpenPractitionerStudio && (
                  <button
                    type="button"
                    onClick={() => onOpenPractitionerStudio('lithology')}
                    className="px-3 py-1.5 rounded text-xs font-semibold border border-[#8a5a00] text-[#8a5a00] dark:text-[#fbbf24] hover:bg-[#8a5a00]/10 transition-colors whitespace-nowrap"
                  >
                    Lithology Fence
                  </button>
                )}
                {onOpenFieldPad && (
                  <button
                    type="button"
                    onClick={onOpenFieldPad}
                    className="px-3 py-1.5 rounded text-xs font-semibold border border-[#0f766e] text-[#0f766e] dark:text-[#2dd4bf] hover:bg-[#0f766e]/10 transition-colors whitespace-nowrap"
                  >
                    Log Field Sonde Data
                  </button>
                )}
                {onOpenFieldRisk && (
                  <button
                    type="button"
                    onClick={() => onOpenFieldRisk('mna')}
                    className="px-3 py-1.5 rounded text-xs font-semibold bg-[#0f766e] hover:bg-[#115e59] text-white transition-colors whitespace-nowrap"
                  >
                    Open Full MNA &amp; Redox Hub →
                  </button>
                )}
              </div>
            </section>
          );
        })()}
      </div>
    </div>
  );
});

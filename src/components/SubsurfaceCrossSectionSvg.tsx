import React from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';

interface SubsurfaceCrossSectionSvgProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  prbRateYr: number;
  freundlichKf: number;
  receipt?: string;
}

export const SubsurfaceCrossSectionSvg: React.FC<SubsurfaceCrossSectionSvgProps> = ({
  site,
  jurisdiction,
  prbRateYr,
  freundlichKf,
  receipt,
}) => {
  const prbOpacity = Math.min(0.92, 0.25 + (prbRateYr / 4) * 0.67);
  const plumeReach = Math.max(210, 460 - prbRateYr * 48 - freundlichKf * 40);

  return (
    <EditorialFigure
      kicker={`2.5D HYDROGEOLOGIC CROSS-SECTION · ${site.code}`}
      title="Conceptual Stratigraphy, Vadose Source, PRB Wall & Receptor Capture"
      subtitle={`Darcy velocity ${site.groundTruth.seepageVelocityMYr.toFixed(1)} m/yr · Freundlich K_f=${freundlichKf.toFixed(2)} · PRB k=${prbRateYr.toFixed(1)} yr⁻¹ (${jurisdiction.frameworkCode}).`}
      sourceNote={`${site.code} — ${site.name}`}
      methodNote="2.5D stratified conceptual profile with reactive barrier attenuation"
      exportFilename={`telluris_cross_section_${site.code.toLowerCase()}.png`}
      receipt={receipt}
    >
      <svg viewBox="0 0 720 260" className="w-full h-auto">
        <defs>
          <linearGradient id="plumeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={PUB_COLORS.claret} stopOpacity={0.78} />
            <stop offset="55%" stopColor={PUB_COLORS.terracotta} stopOpacity={0.5} />
            <stop offset="100%" stopColor={PUB_COLORS.gold} stopOpacity={0.08} />
          </linearGradient>
        </defs>

        {/* Ground surface & sky */}
        <rect x={40} y={24} width={640} height={36} fill="#f8fafc" />
        <line x1={40} y1={60} x2={680} y2={60} stroke={PUB_COLORS.obsidian} strokeWidth={2} />

        {/* Vadose Zone */}
        <rect x={40} y={60} width={640} height={46} fill="#f5efe6" />
        <text x={52} y={78} fontSize={10} fill={PUB_COLORS.subtitle} fontWeight={600}>
          Vadose Zone (Unsaturated Fill &amp; Residual Source)
        </text>

        {/* Source Pad */}
        <rect x={95} y={48} width={90} height={14} fill={PUB_COLORS.claret} rx={2} />
        <text x={140} y={42} textAnchor="middle" fontSize={10} fontWeight={700} fill={PUB_COLORS.claret}>
          {site.analyte} Source
        </text>

        {/* Perched / Unconfined Aquifer */}
        <rect x={40} y={106} width={640} height={92} fill="#e6f0f7" />
        <line
          x1={40}
          y1={106}
          x2={680}
          y2={106}
          stroke={PUB_COLORS.prussian}
          strokeDasharray="6 4"
          strokeWidth={1.6}
        />
        <text x={52} y={122} fontSize={10} fill={PUB_COLORS.prussian} fontWeight={600}>
          Unconfined Aquifer (v = {site.groundTruth.seepageVelocityMYr.toFixed(1)} m/yr →)
        </text>

        {/* Plume Body */}
        <path
          d={`M 110 106 Q 140 165, ${plumeReach} 145 Q 240 120, 170 106 Z`}
          fill="url(#plumeGrad)"
        />

        {/* PRB Reactive Wall */}
        <rect
          x={350}
          y={94}
          width={22}
          height={104}
          fill={PUB_COLORS.teal}
          fillOpacity={prbOpacity}
          stroke={PUB_COLORS.teal}
          strokeWidth={1.5}
        />
        <text x={361} y={88} textAnchor="middle" fontSize={10} fontWeight={700} fill={PUB_COLORS.teal}>
          PRB Wall
        </text>

        {/* Downgradient Receptor Monitoring Well */}
        <rect x={575} y={46} width={8} height={142} fill="#cbd5e1" stroke={PUB_COLORS.obsidian} strokeWidth={1} />
        <rect x={575} y={136} width={8} height={40} fill={PUB_COLORS.prussian} fillOpacity={0.5} />
        <text x={579} y={38} textAnchor="middle" fontSize={10} fontWeight={700} fill={PUB_COLORS.obsidian}>
          Receptor Well
        </text>

        {/* Clay Aquitard */}
        <rect x={40} y={198} width={640} height={34} fill="#cbd5e1" />
        <text x={360} y={219} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={PUB_COLORS.obsidian}>
          Low-Permeability Clay Aquitard (Confining Base)
        </text>
      </svg>
    </EditorialFigure>
  );
};

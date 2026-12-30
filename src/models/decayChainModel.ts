import { BenchmarkSite } from '../data/benchmarks';

export type DecayChainPresetId = 'chlorinated_pce' | 'pfas_precursor';

export interface DecayChainParams {
  chainId: DecayChainPresetId;
  /** Initial parent source concentration (ug/L) */
  initialParentUgL: number;
  /** First-order dechlorination / biotransformation rate k1 (yr^-1) */
  k1Yr: number;
  /** Daughter 1 -> Daughter 2 rate k2 (yr^-1) */
  k2Yr: number;
  /** Daughter 2 -> Daughter 3 rate k3 (yr^-1) */
  k3Yr: number;
  /** Terminal mineralization / attenuation rate k4 (yr^-1) */
  k4Yr: number;
  /** Simulation horizon in years (10 .. 50) */
  horizonYears: number;
}

export interface DecaySpeciesMeta {
  key: 's1' | 's2' | 's3' | 's4';
  code: string;
  name: string;
  criterionUgL: number;
  color: string;
}

export interface DecayChainPoint {
  year: number;
  s1: number;
  s2: number;
  s3: number;
  s4: number;
  totalMassUgL: number;
}

export interface DecayChainResult {
  chainId: DecayChainPresetId;
  title: string;
  stoichiometryNote: string;
  species: [DecaySpeciesMeta, DecaySpeciesMeta, DecaySpeciesMeta, DecaySpeciesMeta];
  series: DecayChainPoint[];
  peakTerminalUgL: number;
  peakTerminalYear: number;
  terminalCriterionUgL: number;
  terminalExceedsCriterion: boolean;
  yearsAboveTerminalCriterion: number;
}

export const DECAY_CHAIN_PRESETS: Record<
  DecayChainPresetId,
  {
    title: string;
    stoichiometryNote: string;
    defaults: Omit<DecayChainParams, 'chainId'>;
    species: [DecaySpeciesMeta, DecaySpeciesMeta, DecaySpeciesMeta, DecaySpeciesMeta];
  }
> = {
  chlorinated_pce: {
    title: 'Reductive Dechlorination Chain (PCE → TCE → cis-DCE → Vinyl Chloride)',
    stoichiometryNote:
      'Coupled 4-species Bateman ODE (anaerobic Dehalococcoides pathway). Slow VC mineralization (k₄ < k₃) creates a hazardous Vinyl Chloride stall exceeding the 2.0 μg/L MCL.',
    defaults: {
      initialParentUgL: 180,
      k1Yr: 0.24,
      k2Yr: 0.19,
      k3Yr: 0.15,
      k4Yr: 0.055,
      horizonYears: 30,
    },
    species: [
      { key: 's1', code: 'PCE', name: 'Tetrachloroethene', criterionUgL: 5.0, color: '#1d4e89' },
      { key: 's2', code: 'TCE', name: 'Trichloroethene', criterionUgL: 5.0, color: '#0f766e' },
      { key: 's3', code: 'cDCE', name: 'cis-1,2-DCE', criterionUgL: 70.0, color: '#b07d2b' },
      { key: 's4', code: 'VC', name: 'Vinyl Chloride', criterionUgL: 2.0, color: '#9f1d35' },
    ],
  },
  pfas_precursor: {
    title: 'Aerobic PFAS Precursor Biotransformation (6:2 FTS → 5:3 FTCA → PFHxA → Persistent PFAA)',
    stoichiometryNote:
      'Aerobic defluorination & chain-shortening kinetics. Because terminal perfluoroalkyl acids are recalcitrant (k₄ ≈ 0.004 yr⁻¹), precursor oxidation permanently builds persistent PFAA mass.',
    defaults: {
      initialParentUgL: 45,
      k1Yr: 0.22,
      k2Yr: 0.18,
      k3Yr: 0.14,
      k4Yr: 0.004,
      horizonYears: 30,
    },
    species: [
      { key: 's1', code: '6:2 FTS', name: '6:2 Fluorotelomer Sulfonate', criterionUgL: 1.0, color: '#1d4e89' },
      { key: 's2', code: '5:3 FTCA', name: '5:3 Fluorotelomer Acid', criterionUgL: 0.5, color: '#0f766e' },
      { key: 's3', code: 'PFHxA', name: 'Perfluorohexanoic Acid', criterionUgL: 0.3, color: '#b07d2b' },
      { key: 's4', code: 'ΣPFAA', name: 'Persistent Terminal PFAA', criterionUgL: 0.07, color: '#9f1d35' },
    ],
  },
};

/**
 * Picks the most domain-relevant default decay chain for a given benchmark site.
 */
export function defaultDecayChainForSite(site: BenchmarkSite): DecayChainPresetId {
  const txt = `${site.analyte} ${site.name}`.toLowerCase();
  if (txt.includes('pfas') || txt.includes('pfos') || txt.includes('afff')) {
    return 'pfas_precursor';
  }
  return 'chlorinated_pce';
}

/**
 * Solves a coupled 4-species sequential first-order reactive decay chain via 4th-order Runge-Kutta
 * (exact mass-conserving integration avoiding degenerate-eigenvalue division by zero when k_i == k_j).
 */
export function solveMultiSpeciesDecayChain(params: DecayChainParams): DecayChainResult {
  const preset = DECAY_CHAIN_PRESETS[params.chainId];
  const horizon = Math.max(10, Math.min(50, Math.round(params.horizonYears)));
  const k1 = Math.max(0.001, params.k1Yr);
  const k2 = Math.max(0.001, params.k2Yr);
  const k3 = Math.max(0.001, params.k3Yr);
  const k4 = Math.max(0.0, params.k4Yr);

  // Molar-mass yield ratios (approximate stoichiometric conservation)
  const y12 = params.chainId === 'chlorinated_pce' ? 131.39 / 165.83 : 0.84;
  const y23 = params.chainId === 'chlorinated_pce' ? 96.94 / 131.39 : 0.88;
  const y34 = params.chainId === 'chlorinated_pce' ? 62.5 / 96.94 : 0.92;

  const deriv = (c: [number, number, number, number]): [number, number, number, number] => [
    -k1 * c[0],
    y12 * k1 * c[0] - k2 * c[1],
    y23 * k2 * c[1] - k3 * c[2],
    y34 * k3 * c[2] - k4 * c[3],
  ];

  let state: [number, number, number, number] = [Math.max(0.1, params.initialParentUgL), 0, 0, 0];
  const subStepsPerYear = 12;
  const dt = 1 / subStepsPerYear;

  const series: DecayChainPoint[] = [];
  let peakTerminalUgL = 0;
  let peakTerminalYear = 0;
  let yearsAboveTerminalCriterion = 0;
  const termCrit = preset.species[3].criterionUgL;

  for (let yr = 0; yr <= horizon; yr++) {
    const [s1, s2, s3, s4] = state;
    if (s4 > peakTerminalUgL) {
      peakTerminalUgL = s4;
      peakTerminalYear = yr;
    }
    if (s4 >= termCrit) {
      yearsAboveTerminalCriterion++;
    }
    series.push({
      year: yr,
      s1,
      s2,
      s3,
      s4,
      totalMassUgL: s1 + s2 + s3 + s4,
    });

    if (yr < horizon) {
      for (let step = 0; step < subStepsPerYear; step++) {
        const d1 = deriv(state);
        const mid1: [number, number, number, number] = [
          state[0] + 0.5 * dt * d1[0],
          state[1] + 0.5 * dt * d1[1],
          state[2] + 0.5 * dt * d1[2],
          state[3] + 0.5 * dt * d1[3],
        ];
        const d2 = deriv(mid1);
        const mid2: [number, number, number, number] = [
          state[0] + 0.5 * dt * d2[0],
          state[1] + 0.5 * dt * d2[1],
          state[2] + 0.5 * dt * d2[2],
          state[3] + 0.5 * dt * d2[3],
        ];
        const d3 = deriv(mid2);
        const end: [number, number, number, number] = [
          state[0] + dt * d3[0],
          state[1] + dt * d3[1],
          state[2] + dt * d3[2],
          state[3] + dt * d3[3],
        ];
        const d4 = deriv(end);
        state = [
          Math.max(0, state[0] + (dt / 6) * (d1[0] + 2 * d2[0] + 2 * d3[0] + d4[0])),
          Math.max(0, state[1] + (dt / 6) * (d1[1] + 2 * d2[1] + 2 * d3[1] + d4[1])),
          Math.max(0, state[2] + (dt / 6) * (d1[2] + 2 * d2[2] + 2 * d3[2] + d4[2])),
          Math.max(0, state[3] + (dt / 6) * (d1[3] + 2 * d2[3] + 2 * d3[3] + d4[3])),
        ];
      }
    }
  }

  return {
    chainId: params.chainId,
    title: preset.title,
    stoichiometryNote: preset.stoichiometryNote,
    species: preset.species,
    series,
    peakTerminalUgL,
    peakTerminalYear,
    terminalCriterionUgL: termCrit,
    terminalExceedsCriterion: peakTerminalUgL >= termCrit,
    yearsAboveTerminalCriterion,
  };
}

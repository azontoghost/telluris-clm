export interface PinnedScenarioSnapshot {
  label: string;
  siteCode: string;
  jurisdictionCode: string;
  directCost: number;
  cvar95: number;
  savingsPct: number;
  postAtt: number;
  receipt: string;
  pinnedAtIso: string;
}

export interface ScenarioDiffSummary {
  deltaCost: number;
  deltaCvar95: number;
  deltaSavingsPct: number;
  deltaPostAtt: number;
}

export function computeScenarioDiff(
  a: PinnedScenarioSnapshot,
  b: PinnedScenarioSnapshot
): ScenarioDiffSummary {
  return {
    deltaCost: b.directCost - a.directCost,
    deltaCvar95: b.cvar95 - a.cvar95,
    deltaSavingsPct: b.savingsPct - a.savingsPct,
    deltaPostAtt: b.postAtt - a.postAtt,
  };
}

const STORAGE_KEY_A = 'telluris_pin_a';
const STORAGE_KEY_B = 'telluris_pin_b';

export function loadPinnedScenarios(): {
  a: PinnedScenarioSnapshot | null;
  b: PinnedScenarioSnapshot | null;
} {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { a: null, b: null };
  }
  try {
    const rawA = window.localStorage.getItem(STORAGE_KEY_A);
    const rawB = window.localStorage.getItem(STORAGE_KEY_B);
    return {
      a: rawA ? (JSON.parse(rawA) as PinnedScenarioSnapshot) : null,
      b: rawB ? (JSON.parse(rawB) as PinnedScenarioSnapshot) : null,
    };
  } catch {
    return { a: null, b: null };
  }
}

export function savePinnedScenario(slot: 'a' | 'b', snap: PinnedScenarioSnapshot | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const key = slot === 'a' ? STORAGE_KEY_A : STORAGE_KEY_B;
  if (!snap) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify(snap));
  }
}

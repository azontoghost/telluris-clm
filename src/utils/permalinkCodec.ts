import type { BenchmarkSiteId, JurisdictionId } from '../data/benchmarks';
import type { ActiveModuleId, NarrativePresetId } from './reproducibility';

export interface ShareableCallout {
  title: string;
  body: string;
  module?: string;
}

export interface ShareableScenarioState {
  siteId: BenchmarkSiteId;
  jurisdictionId: JurisdictionId;
  module: ActiveModuleId;
  presetId: NarrativePresetId;
  personaMode: 'research' | 'executive';
  firmName?: string;
  projectRef?: string;
  brandAccent?: string;
  readOnly?: boolean;
  callouts?: ShareableCallout[];
}

export function encodeScenarioPermalink(state: ShareableScenarioState): string {
  const json = JSON.stringify(state);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `#s=${b64}`;
}

export function decodeScenarioPermalink(hash: string): Partial<ShareableScenarioState> | null {
  if (!hash || !hash.startsWith('#s=')) return null;
  try {
    const raw = hash.slice(3).replace(/-/g, '+').replace(/_/g, '/');
    const pad = raw + '='.repeat((4 - (raw.length % 4)) % 4);
    const bin = atob(pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (parsed && typeof parsed === 'object') {
      return parsed as Partial<ShareableScenarioState>;
    }
    return null;
  } catch {
    return null;
  }
}

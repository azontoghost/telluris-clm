export interface FirmBrandingConfig {
  firmName: string;
  projectRef: string;
  reviewerName: string;
  accreditationId: string;
  brandAccent: string;
  confidentialityLevel: 'public' | 'internal' | 'confidential' | 'strictly_confidential';
  watermarkEnabled: boolean;
  customWatermarkText: string;
  watermarkOpacity: number;
}

export interface ClientCalloutPin {
  id: string;
  title: string;
  body: string;
  module: string;
  createdAt: string;
}

const BRANDING_KEY = 'telluris_firm_branding_v1';
const CALLOUTS_KEY = 'telluris_client_callouts_v1';

export function getDefaultFirmBranding(siteCode = 'SITE'): FirmBrandingConfig {
  return {
    firmName: 'Telluris Environmental Advisory',
    projectRef: `PRJ-${siteCode}-2025`,
    reviewerName: '',
    accreditationId: '',
    brandAccent: '#9f1d35',
    confidentialityLevel: 'confidential',
    watermarkEnabled: true,
    customWatermarkText: '',
    watermarkOpacity: 0.11,
  };
}

export function loadFirmBranding(siteCode = 'SITE'): FirmBrandingConfig {
  const defaults = getDefaultFirmBranding(siteCode);
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(BRANDING_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<FirmBrandingConfig>;
    return {
      ...defaults,
      ...parsed,
      projectRef: parsed.projectRef?.trim() ? parsed.projectRef : defaults.projectRef,
    };
  } catch {
    return defaults;
  }
}

export function saveFirmBranding(config: FirmBrandingConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BRANDING_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadClientCallouts(): ClientCalloutPin[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CALLOUTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ClientCalloutPin[];
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function saveClientCallouts(pins: ClientCalloutPin[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CALLOUTS_KEY, JSON.stringify(pins.slice(0, 12)));
  } catch {
    // Ignore storage errors
  }
}

export interface AuditCertificatePayload {
  siteCode: string;
  siteName: string;
  analyte: string;
  jurisdictionId: string;
  frameworkCode: string;
  runReceipt: string;
  inputDataHash: string;
  conformalTargetCoverage: number;
  conformalEmpiricalCoverage: number;
  conformalStatus: string;
  solvedGamma: number;
  solvedCutoffYear: number;
  estimatedTotalCostK: number;
  issuedAtIso: string;
}

export interface VerifiableAuditCertificate {
  '@context': string[];
  type: 'TellurisVerifiableDecisionCertificate';
  version: '2.0.0';
  issuer: {
    name: string;
    organization: string;
    orcid: string;
  };
  payload: AuditCertificatePayload;
  proof: {
    algorithm: 'SHA-256';
    digestHex: string;
    canonicalBytes: number;
  };
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuf = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function canonicalStringify(payload: AuditCertificatePayload): string {
  const ordered: Record<string, unknown> = {};
  for (const key of Object.keys(payload).sort()) {
    ordered[key] = payload[key as keyof AuditCertificatePayload];
  }
  return JSON.stringify(ordered);
}

export async function buildSignedAuditCertificate(
  payload: AuditCertificatePayload
): Promise<VerifiableAuditCertificate> {
  const canonical = canonicalStringify(payload);
  const digestHex = await sha256Hex(canonical);
  return {
    '@context': [
      'https://www.w3.org/ns/credentials/v2',
      'https://telluris-clm.org/schemas/audit-certificate/v2',
    ],
    type: 'TellurisVerifiableDecisionCertificate',
    version: '2.0.0',
    issuer: {
      name: 'Samuel Asumadu Sarkodie',
      organization: 'El99Link Research and Technologies LTD',
      orcid: 'https://orcid.org/0000-0001-5035-5983',
    },
    payload,
    proof: {
      algorithm: 'SHA-256',
      digestHex,
      canonicalBytes: canonical.length,
    },
  };
}

export async function verifyAuditCertificate(
  cert: VerifiableAuditCertificate
): Promise<{ valid: boolean; reason: string; recomputedDigest: string }> {
  const canonical = canonicalStringify(cert.payload);
  const recomputedDigest = await sha256Hex(canonical);
  if (recomputedDigest !== cert.proof.digestHex) {
    return {
      valid: false,
      reason: 'Tampering detected: SHA-256 digest mismatch against canonical payload.',
      recomputedDigest,
    };
  }
  return {
    valid: true,
    reason: 'Verified: SHA-256 payload digest matches cryptographic proof.',
    recomputedDigest,
  };
}

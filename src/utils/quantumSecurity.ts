/**
 * Telluris CLM — Post-Quantum Cryptography & Anti-Hacking Defense Engine
 *
 * Implements real NIST FIPS 203 (ML-KEM-1024 / Kyber) key encapsulation,
 * NIST FIPS 204 (ML-DSA-87 / Dilithium) post-quantum digital signatures,
 * Web Crypto AES-256-GCM authenticated encryption (128-bit post-quantum security),
 * PBKDF2-SHA-512 (600,000 iterations) passphrase derivation, HKDF-SHA-512 hybrid
 * key combining, SHA-512 tamper-evident storage seals, and prototype-pollution guards.
 */

import { ml_kem1024 } from '@noble/post-quantum/ml-kem.js';
import { ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';
import {
  getAllTellurisLocalEntries,
  isSensitiveTellurisKey,
  PQ_VAULT_ENVELOPE_PREFIX,
  redactPiiFromExportEntries,
} from './privacyStore';

const VAULT_META_KEY = 'telluris_pq_vault_meta_v1';
const INTEGRITY_SEAL_SESSION_KEY = 'telluris_sha512_integrity_seal_v1';
const PBKDF2_ITERATIONS = 600_000;
const MAX_IMPORT_BYTES = 12 * 1024 * 1024; // 12 MB DoS guard
const MAX_JSON_DEPTH = 16;

// --- Base64 & Byte Helpers ---

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buf = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function utf8Encode(str: string): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(str);
  const buf = new ArrayBuffer(encoded.byteLength);
  const out = new Uint8Array(buf);
  out.set(encoded);
  return out;
}

function utf8Decode(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

function wipeBytes(buf: Uint8Array | null | undefined): void {
  if (!buf) return;
  try {
    buf.fill(0);
  } catch {
    // Ignore detached buffers
  }
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(length);
  const out = new Uint8Array(buf);
  crypto.getRandomValues(out);
  return out;
}

// --- Anti-Hacking: Prototype-Pollution & Injection Sanitizers ---

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function stripDangerousKeys<T>(input: T, depth = 0): T {
  if (depth > MAX_JSON_DEPTH) {
    throw new Error('Input payload exceeds safe nesting depth limit.');
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeys(item, depth + 1)) as unknown as T;
  }
  if (input !== null && typeof input === 'object') {
    const clean = Object.create(null) as Record<string, unknown>;
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      clean[k] = stripDangerousKeys(v, depth + 1);
    }
    return Object.assign({}, clean) as T;
  }
  return input;
}

export function safeJsonParse<T = unknown>(raw: string): T {
  if (typeof raw !== 'string' || raw.length > MAX_IMPORT_BYTES) {
    throw new Error('Payload exceeds maximum safe size (12 MB).');
  }
  const parsed = JSON.parse(raw);
  return stripDangerousKeys<T>(parsed);
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

// --- Passphrase Entropy & Strength Scoring (NIST SP 800-63B) ---

export interface PassphraseStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Weak' | 'Fair' | 'Strong' | 'Quantum-Grade';
  entropyBits: number;
  meetsMinimum: boolean;
  guidance: string;
}

export function evaluatePassphraseStrength(passphrase: string): PassphraseStrength {
  const len = passphrase.length;
  if (len === 0) {
    return {
      score: 0,
      label: 'Weak',
      entropyBits: 0,
      meetsMinimum: false,
      guidance: 'Enter at least 12 characters (passphrases of 4+ random words recommended).',
    };
  }
  let pool = 0;
  if (/[a-z]/.test(passphrase)) pool += 26;
  if (/[A-Z]/.test(passphrase)) pool += 26;
  if (/[0-9]/.test(passphrase)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(passphrase)) pool += 33;
  const uniqueChars = new Set(passphrase).size;
  const uniquenessPenalty = uniqueChars < Math.min(8, len * 0.5) ? 0.65 : 1;
  const entropyBits = Math.round(len * Math.log2(Math.max(2, pool)) * uniquenessPenalty);

  if (len < 12 || entropyBits < 48) {
    return {
      score: 1,
      label: 'Weak',
      entropyBits,
      meetsMinimum: false,
      guidance: 'Use at least 12 characters with mixed case, digits, or symbols (≥ 48 bits).',
    };
  }
  if (entropyBits < 72) {
    return {
      score: 2,
      label: 'Fair',
      entropyBits,
      meetsMinimum: true,
      guidance: 'Acceptable minimum; add length to exceed 96 bits for long-term archives.',
    };
  }
  if (entropyBits < 100) {
    return {
      score: 3,
      label: 'Strong',
      entropyBits,
      meetsMinimum: true,
      guidance: 'Strong passphrase protected by 600,000 PBKDF2-SHA-512 rounds + ML-KEM-1024.',
    };
  }
  return {
    score: 4,
    label: 'Quantum-Grade',
    entropyBits,
    meetsMinimum: true,
    guidance: 'High-entropy passphrase paired with CNSA 2.0 ML-KEM-1024 & AES-256-GCM.',
  };
}

// --- Web Crypto Core Primitives ---

export async function sha512Hex(data: Uint8Array<ArrayBuffer> | string): Promise<string> {
  const bytes = typeof data === 'string' ? utf8Encode(data) : data;
  const digest = await crypto.subtle.digest('SHA-512', bytes);
  return toHex(new Uint8Array(digest));
}

async function derivePbkdf2Bits(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations = PBKDF2_ITERATIONS
): Promise<Uint8Array<ArrayBuffer>> {
  const keyMat = await crypto.subtle.importKey(
    'raw',
    utf8Encode(passphrase),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-512',
    },
    keyMat,
    256
  );
  return new Uint8Array(bits);
}

async function combineHybridKeyHkdf(
  passphraseBits: Uint8Array<ArrayBuffer>,
  kemSharedSecret: Uint8Array<ArrayBuffer>,
  salt: Uint8Array<ArrayBuffer>,
  infoLabel: string
): Promise<CryptoKey> {
  const combinedBuf = new ArrayBuffer(passphraseBits.length + kemSharedSecret.length);
  const combined = new Uint8Array(combinedBuf);
  combined.set(passphraseBits, 0);
  combined.set(kemSharedSecret, passphraseBits.length);

  const hkdfKey = await crypto.subtle.importKey('raw', combined, 'HKDF', false, ['deriveKey']);
  wipeBytes(combined);

  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-512',
      salt,
      info: utf8Encode(infoLabel),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function importRawAesGcmKey(rawKey: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    rawKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function aesGcmEncrypt(
  key: CryptoKey,
  plaintext: Uint8Array<ArrayBuffer>,
  aadLabel: string
): Promise<{ ivB64: string; ctB64: string }> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: utf8Encode(aadLabel),
      tagLength: 128,
    },
    key,
    plaintext
  );
  return {
    ivB64: toBase64(iv),
    ctB64: toBase64(new Uint8Array(ct)),
  };
}

async function aesGcmDecrypt(
  key: CryptoKey,
  ivB64: string,
  ctB64: string,
  aadLabel: string
): Promise<Uint8Array<ArrayBuffer>> {
  const iv = fromBase64(ivB64);
  const ct = fromBase64(ctB64);
  const pt = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: utf8Encode(aadLabel),
      tagLength: 128,
    },
    key,
    ct
  );
  return new Uint8Array(pt);
}

// --- Post-Quantum Local Vault Metadata & In-Memory Session ---

export interface VaultMetadata {
  version: 1;
  suite: 'ML-KEM-1024 + ML-DSA-87 + AES-256-GCM + PBKDF2-SHA-512';
  createdIso: string;
  rotatedIso: string;
  iterations: number;
  saltB64: string;
  kemPublicKeyB64: string;
  dsaPublicKeyB64: string;
  /** Wrapped secret keys (kemSecret + dsaSecret + vaultMasterKey) encrypted with passphrase KEK */
  wrappedSecretsIvB64: string;
  wrappedSecretsCtB64: string;
  /** ML-KEM-1024 ciphertext encapsulating the hybrid vault transport secret */
  kemCipherTextB64: string;
  /** SHA-512 fingerprint of public keys */
  publicKeyFingerprint: string;
  atRestEncryptionActive: boolean;
}

interface UnlockedVaultSession {
  vaultAesKey: CryptoKey;
  kemPublicKey: Uint8Array<ArrayBuffer>;
  kemSecretKey: Uint8Array<ArrayBuffer>;
  dsaPublicKey: Uint8Array<ArrayBuffer>;
  dsaSecretKey: Uint8Array<ArrayBuffer>;
  unlockedAtMs: number;
}

let activeSession: UnlockedVaultSession | null = null;

export function getVaultMetadata(): VaultMetadata | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(VAULT_META_KEY);
    if (!raw) return null;
    const parsed = safeJsonParse<VaultMetadata>(raw);
    if (parsed.version !== 1 || !parsed.kemPublicKeyB64 || !parsed.dsaPublicKeyB64) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isVaultUnlocked(): boolean {
  return activeSession !== null;
}

export function lockVaultSession(): void {
  if (activeSession) {
    wipeBytes(activeSession.kemSecretKey);
    wipeBytes(activeSession.dsaSecretKey);
    activeSession = null;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('telluris:vault-state-changed', { detail: { unlocked: false } }));
  }
}

/**
 * Initializes (or rotates) a real NIST FIPS 203 ML-KEM-1024 + FIPS 204 ML-DSA-87
 * post-quantum identity & AES-256-GCM vault wrapped under the user's passphrase.
 */
export async function initializeOrRotateQuantumVault(
  passphrase: string
): Promise<VaultMetadata> {
  const strength = evaluatePassphraseStrength(passphrase);
  if (!strength.meetsMinimum) {
    throw new Error(strength.guidance);
  }

  const kemKeys = ml_kem1024.keygen();
  const dsaKeys = ml_dsa87.keygen();
  const { cipherText: kemCipherText, sharedSecret: kemSharedSecret } = ml_kem1024.encapsulate(
    kemKeys.publicKey
  );

  const salt = randomBytes(32);
  const pbkdf2Bits = await derivePbkdf2Bits(passphrase, salt, PBKDF2_ITERATIONS);
  const wrapKey = await importRawAesGcmKey(pbkdf2Bits);

  const vaultAesKey = await combineHybridKeyHkdf(
    pbkdf2Bits,
    kemSharedSecret,
    salt,
    'telluris-clm-pq-vault-v1'
  );

  const secretBundle = utf8Encode(
    JSON.stringify({
      kemSk: toBase64(kemKeys.secretKey),
      dsaSk: toBase64(dsaKeys.secretKey),
    })
  );
  const wrapped = await aesGcmEncrypt(wrapKey, secretBundle, 'telluris-pq-keywrap-v1');
  wipeBytes(secretBundle);
  wipeBytes(pbkdf2Bits);
  wipeBytes(kemSharedSecret);

  const pubFingerprintFull = await sha512Hex(
    `${toBase64(kemKeys.publicKey)}:${toBase64(dsaKeys.publicKey)}`
  );
  const nowIso = new Date().toISOString();
  const prevMeta = getVaultMetadata();

  const meta: VaultMetadata = {
    version: 1,
    suite: 'ML-KEM-1024 + ML-DSA-87 + AES-256-GCM + PBKDF2-SHA-512',
    createdIso: prevMeta?.createdIso ?? nowIso,
    rotatedIso: nowIso,
    iterations: PBKDF2_ITERATIONS,
    saltB64: toBase64(salt),
    kemPublicKeyB64: toBase64(kemKeys.publicKey),
    dsaPublicKeyB64: toBase64(dsaKeys.publicKey),
    wrappedSecretsIvB64: wrapped.ivB64,
    wrappedSecretsCtB64: wrapped.ctB64,
    kemCipherTextB64: toBase64(kemCipherText),
    publicKeyFingerprint: `sha512:${pubFingerprintFull.slice(0, 24)}`,
    atRestEncryptionActive: prevMeta?.atRestEncryptionActive ?? false,
  };

  window.localStorage.setItem(VAULT_META_KEY, JSON.stringify(meta));

  // Clear previous RAM secrets before installing new session
  lockVaultSession();
  activeSession = {
    vaultAesKey,
    kemPublicKey: kemKeys.publicKey,
    kemSecretKey: kemKeys.secretKey,
    dsaPublicKey: dsaKeys.publicKey,
    dsaSecretKey: dsaKeys.secretKey,
    unlockedAtMs: Date.now(),
  };

  window.dispatchEvent(new CustomEvent('telluris:vault-state-changed', { detail: { unlocked: true } }));
  return meta;
}

export async function unlockQuantumVault(passphrase: string): Promise<VaultMetadata> {
  const meta = getVaultMetadata();
  if (!meta) {
    throw new Error('No Quantum Vault exists yet. Create a vault passphrase first.');
  }
  const salt = fromBase64(meta.saltB64);
  const pbkdf2Bits = await derivePbkdf2Bits(passphrase, salt, meta.iterations || PBKDF2_ITERATIONS);
  const wrapKey = await importRawAesGcmKey(pbkdf2Bits);

  let unwrappedBytes: Uint8Array<ArrayBuffer>;
  try {
    unwrappedBytes = await aesGcmDecrypt(
      wrapKey,
      meta.wrappedSecretsIvB64,
      meta.wrappedSecretsCtB64,
      'telluris-pq-keywrap-v1'
    );
  } catch {
    wipeBytes(pbkdf2Bits);
    throw new Error('Incorrect passphrase or tampered vault key envelope.');
  }

  const parsed = safeJsonParse<{ kemSk: string; dsaSk: string }>(utf8Decode(unwrappedBytes));
  wipeBytes(unwrappedBytes);

  const kemSecretKey = fromBase64(parsed.kemSk);
  const dsaSecretKey = fromBase64(parsed.dsaSk);
  const kemCipherText = fromBase64(meta.kemCipherTextB64);

  // Decapsulate ML-KEM-1024 shared secret & reconstruct hybrid AES-256-GCM vault key
  const kemSharedSecret = ml_kem1024.decapsulate(kemCipherText, kemSecretKey);
  const vaultAesKey = await combineHybridKeyHkdf(
    pbkdf2Bits,
    kemSharedSecret,
    salt,
    'telluris-clm-pq-vault-v1'
  );
  wipeBytes(pbkdf2Bits);
  wipeBytes(kemSharedSecret);

  activeSession = {
    vaultAesKey,
    kemPublicKey: fromBase64(meta.kemPublicKeyB64),
    kemSecretKey,
    dsaPublicKey: fromBase64(meta.dsaPublicKeyB64),
    dsaSecretKey,
    unlockedAtMs: Date.now(),
  };

  window.dispatchEvent(new CustomEvent('telluris:vault-state-changed', { detail: { unlocked: true } }));
  return meta;
}

/**
 * Encrypts all sensitive `telluris_*` localStorage records in place using
 * AES-256-GCM with per-key AAD binding, then locks the in-memory vault keys.
 */
export async function encryptLocalStorageAtRest(): Promise<{ encryptedCount: number }> {
  if (!activeSession) {
    throw new Error('Unlock or initialize the Quantum Vault first.');
  }
  const meta = getVaultMetadata();
  if (!meta) throw new Error('Vault metadata missing.');

  let encryptedCount = 0;
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && isSensitiveTellurisKey(k)) keys.push(k);
  }

  for (const key of keys) {
    const val = window.localStorage.getItem(key);
    if (val === null || val.startsWith(PQ_VAULT_ENVELOPE_PREFIX)) continue;
    const { ivB64, ctB64 } = await aesGcmEncrypt(
      activeSession.vaultAesKey,
      utf8Encode(val),
      `telluris-ls:${key}`
    );
    const envelope = `${PQ_VAULT_ENVELOPE_PREFIX}${JSON.stringify({ v: 1, iv: ivB64, ct: ctB64 })}`;
    window.localStorage.setItem(key, envelope);
    encryptedCount += 1;
  }

  meta.atRestEncryptionActive = true;
  window.localStorage.setItem(VAULT_META_KEY, JSON.stringify(meta));
  await commitWorkspaceIntegritySeal();
  return { encryptedCount };
}

/**
 * Decrypts all AES-256-GCM sealed `telluris_*` localStorage records back into active workspace storage.
 */
export async function decryptLocalStorageAtRest(): Promise<{ decryptedCount: number }> {
  if (!activeSession) {
    throw new Error('Unlock the Quantum Vault with your passphrase first.');
  }
  const meta = getVaultMetadata();

  let decryptedCount = 0;
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith('telluris')) keys.push(k);
  }

  for (const key of keys) {
    const val = window.localStorage.getItem(key);
    if (!val || !val.startsWith(PQ_VAULT_ENVELOPE_PREFIX)) continue;
    const env = safeJsonParse<{ v: number; iv: string; ct: string }>(
      val.slice(PQ_VAULT_ENVELOPE_PREFIX.length)
    );
    const pt = await aesGcmDecrypt(
      activeSession.vaultAesKey,
      env.iv,
      env.ct,
      `telluris-ls:${key}`
    );
    window.localStorage.setItem(key, utf8Decode(pt));
    decryptedCount += 1;
  }

  if (meta) {
    meta.atRestEncryptionActive = false;
    window.localStorage.setItem(VAULT_META_KEY, JSON.stringify(meta));
  }
  await commitWorkspaceIntegritySeal();
  return { decryptedCount };
}

// --- Quantum-Sealed Portable Backup Bundles (ML-KEM-1024 + AES-256-GCM + ML-DSA-87) ---

export interface QuantumSealedBackupBundle {
  format: 'telluris-clm-pq-backup-v1';
  suite: 'ML-KEM-1024 + HKDF-SHA-512 + PBKDF2-SHA-512(600k) + AES-256-GCM + ML-DSA-87';
  createdIso: string;
  piiRedacted: boolean;
  entryCount: number;
  iterations: number;
  saltB64: string;
  kemPublicKeyB64: string;
  kemCipherTextB64: string;
  /** Encrypted ephemeral ML-KEM secret key (protected by passphrase PBKDF2-SHA-512) so any device with passphrase can decapsulate */
  wrappedKemSkIvB64: string;
  wrappedKemSkCtB64: string;
  payloadIvB64: string;
  payloadCtB64: string;
  sha512CipherDigest: string;
  dsaPublicKeyB64: string;
  mlDsa87SignatureB64: string;
}

export async function createQuantumSealedBackup(
  passphrase: string,
  redactPii: boolean
): Promise<QuantumSealedBackupBundle> {
  const strength = evaluatePassphraseStrength(passphrase);
  if (!strength.meetsMinimum) {
    throw new Error(strength.guidance);
  }

  const rawEntries = getAllTellurisLocalEntries();
  const entries = redactPii ? redactPiiFromExportEntries(rawEntries) : rawEntries;

  // Fresh ML-KEM-1024 encapsulation & ML-DSA-87 signing keypair (use active session DSA key if unlocked)
  const kemKeys = ml_kem1024.keygen();
  const { cipherText: kemCipherText, sharedSecret: kemSharedSecret } = ml_kem1024.encapsulate(
    kemKeys.publicKey
  );
  const dsaKeys = activeSession
    ? { publicKey: activeSession.dsaPublicKey, secretKey: activeSession.dsaSecretKey }
    : ml_dsa87.keygen();

  const salt = randomBytes(32);
  const pbkdf2Bits = await derivePbkdf2Bits(passphrase, salt, PBKDF2_ITERATIONS);
  const wrapKey = await importRawAesGcmKey(pbkdf2Bits);

  // Wrap ML-KEM-1024 secret key under passphrase KEK for portable cross-device recovery
  const wrappedKemSk = await aesGcmEncrypt(wrapKey, kemKeys.secretKey, 'telluris-backup-kemsk-v1');

  // Derive hybrid AES-256-GCM data encryption key from BOTH passphrase bits AND ML-KEM-1024 shared secret
  const hybridDataKey = await combineHybridKeyHkdf(
    pbkdf2Bits,
    kemSharedSecret,
    salt,
    'telluris-backup-payload-v1'
  );

  const payloadBytes = utf8Encode(
    JSON.stringify({
      exportedAt: new Date().toISOString(),
      entries,
    })
  );
  const encryptedPayload = await aesGcmEncrypt(
    hybridDataKey,
    payloadBytes,
    'telluris-backup-entries-v1'
  );

  wipeBytes(pbkdf2Bits);
  wipeBytes(kemSharedSecret);
  wipeBytes(kemKeys.secretKey);
  wipeBytes(payloadBytes);

  const createdIso = new Date().toISOString();
  const canonicalSignInput = [
    'telluris-clm-pq-backup-v1',
    createdIso,
    String(redactPii),
    toBase64(salt),
    toBase64(kemCipherText),
    encryptedPayload.ivB64,
    encryptedPayload.ctB64,
  ].join('|');

  const sha512CipherDigest = await sha512Hex(canonicalSignInput);
  const signature = ml_dsa87.sign(utf8Encode(canonicalSignInput), dsaKeys.secretKey);

  if (!activeSession) {
    wipeBytes(dsaKeys.secretKey);
  }

  return {
    format: 'telluris-clm-pq-backup-v1',
    suite: 'ML-KEM-1024 + HKDF-SHA-512 + PBKDF2-SHA-512(600k) + AES-256-GCM + ML-DSA-87',
    createdIso,
    piiRedacted: redactPii,
    entryCount: Object.keys(entries).length,
    iterations: PBKDF2_ITERATIONS,
    saltB64: toBase64(salt),
    kemPublicKeyB64: toBase64(kemKeys.publicKey),
    kemCipherTextB64: toBase64(kemCipherText),
    wrappedKemSkIvB64: wrappedKemSk.ivB64,
    wrappedKemSkCtB64: wrappedKemSk.ctB64,
    payloadIvB64: encryptedPayload.ivB64,
    payloadCtB64: encryptedPayload.ctB64,
    sha512CipherDigest,
    dsaPublicKeyB64: toBase64(dsaKeys.publicKey),
    mlDsa87SignatureB64: toBase64(signature),
  };
}

export async function restoreQuantumSealedBackup(
  rawJson: string,
  passphrase: string
): Promise<{ restoredKeys: number; signatureVerified: boolean; createdIso: string }> {
  const bundle = safeJsonParse<QuantumSealedBackupBundle>(rawJson);
  if (bundle.format !== 'telluris-clm-pq-backup-v1') {
    throw new Error('Unsupported archive format. Expected telluris-clm-pq-backup-v1.');
  }

  const canonicalSignInput = [
    bundle.format,
    bundle.createdIso,
    String(bundle.piiRedacted),
    bundle.saltB64,
    bundle.kemCipherTextB64,
    bundle.payloadIvB64,
    bundle.payloadCtB64,
  ].join('|');

  // Step 1: Verify SHA-512 digest
  const actualDigest = await sha512Hex(canonicalSignInput);
  if (actualDigest !== bundle.sha512CipherDigest) {
    throw new Error('Tamper detected: SHA-512 archive digest mismatch.');
  }

  // Step 2: Verify NIST FIPS 204 ML-DSA-87 post-quantum signature
  const sigValid = ml_dsa87.verify(
    fromBase64(bundle.mlDsa87SignatureB64),
    utf8Encode(canonicalSignInput),
    fromBase64(bundle.dsaPublicKeyB64)
  );
  if (!sigValid) {
    throw new Error('Tamper detected: ML-DSA-87 post-quantum digital signature verification failed.');
  }

  // Step 3: Unwrap ML-KEM-1024 secret key with passphrase & decapsulate shared secret
  const salt = fromBase64(bundle.saltB64);
  const pbkdf2Bits = await derivePbkdf2Bits(
    passphrase,
    salt,
    Math.min(2_000_000, Math.max(100_000, Number(bundle.iterations) || PBKDF2_ITERATIONS))
  );
  const wrapKey = await importRawAesGcmKey(pbkdf2Bits);

  let kemSk: Uint8Array<ArrayBuffer>;
  try {
    kemSk = await aesGcmDecrypt(
      wrapKey,
      bundle.wrappedKemSkIvB64,
      bundle.wrappedKemSkCtB64,
      'telluris-backup-kemsk-v1'
    );
  } catch {
    wipeBytes(pbkdf2Bits);
    throw new Error('Decryption failed: incorrect passphrase.');
  }

  const kemSharedSecret = ml_kem1024.decapsulate(fromBase64(bundle.kemCipherTextB64), kemSk);
  wipeBytes(kemSk);

  const hybridDataKey = await combineHybridKeyHkdf(
    pbkdf2Bits,
    kemSharedSecret,
    salt,
    'telluris-backup-payload-v1'
  );
  wipeBytes(pbkdf2Bits);
  wipeBytes(kemSharedSecret);

  const decryptedBytes = await aesGcmDecrypt(
    hybridDataKey,
    bundle.payloadIvB64,
    bundle.payloadCtB64,
    'telluris-backup-entries-v1'
  );
  const parsedPayload = safeJsonParse<{ entries: Record<string, string> }>(
    utf8Decode(decryptedBytes)
  );
  wipeBytes(decryptedBytes);

  let restoredKeys = 0;
  if (parsedPayload.entries && typeof parsedPayload.entries === 'object') {
    for (const [k, v] of Object.entries(parsedPayload.entries)) {
      if (!k.startsWith('telluris') || k.startsWith('telluris_pq_vault_meta')) continue;
      if (typeof v !== 'string') continue;
      window.localStorage.setItem(k, v);
      restoredKeys += 1;
    }
  }

  await commitWorkspaceIntegritySeal();
  return {
    restoredKeys,
    signatureVerified: true,
    createdIso: bundle.createdIso,
  };
}

// --- Tamper-Evident SHA-512 Workspace Storage Integrity Seal ---

export interface IntegritySealStatus {
  digestHex: string;
  shortDigest: string;
  keyCount: number;
  matchesCommittedSeal: boolean;
  committedAtIso: string | null;
}

export async function computeWorkspaceIntegritySeal(): Promise<IntegritySealStatus> {
  const entries = getAllTellurisLocalEntries();
  const sortedKeys = Object.keys(entries).sort();
  const canonical = sortedKeys.map((k) => `${k}=${entries[k]}`).join('\n');
  const digestHex = await sha512Hex(canonical);

  let committedDigest: string | null = null;
  let committedAtIso: string | null = null;
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const saved = window.sessionStorage.getItem(INTEGRITY_SEAL_SESSION_KEY);
      if (saved) {
        const parsed = safeJsonParse<{ digestHex: string; committedAtIso: string }>(saved);
        committedDigest = parsed.digestHex;
        committedAtIso = parsed.committedAtIso;
      }
    } catch {
      // Ignore
    }
  }

  return {
    digestHex,
    shortDigest: `sha512:${digestHex.slice(0, 20)}`,
    keyCount: sortedKeys.length,
    matchesCommittedSeal: committedDigest === null || committedDigest === digestHex,
    committedAtIso,
  };
}

export async function commitWorkspaceIntegritySeal(): Promise<IntegritySealStatus> {
  const current = await computeWorkspaceIntegritySeal();
  const nowIso = new Date().toISOString();
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.setItem(
        INTEGRITY_SEAL_SESSION_KEY,
        JSON.stringify({ digestHex: current.digestHex, committedAtIso: nowIso })
      );
    } catch {
      // Ignore
    }
  }
  return { ...current, matchesCommittedSeal: true, committedAtIso: nowIso };
}

// --- Live Cryptographic & Anti-Hacking Self-Test Suite ---

export interface SecuritySelfTestItem {
  id: string;
  name: string;
  standard: string;
  passed: boolean;
  latencyMs: number;
  detail: string;
}

export interface SecuritySelfTestReport {
  executedIso: string;
  allPassed: boolean;
  totalLatencyMs: number;
  tests: SecuritySelfTestItem[];
}

export async function runQuantumAndSecuritySelfTest(): Promise<SecuritySelfTestReport> {
  const suiteStart = performance.now();
  const tests: SecuritySelfTestItem[] = [];

  // 1. NIST FIPS 203 ML-KEM-1024 Key Encapsulation Round-Trip
  {
    const t0 = performance.now();
    try {
      const { publicKey, secretKey } = ml_kem1024.keygen();
      const { cipherText, sharedSecret } = ml_kem1024.encapsulate(publicKey);
      const recovered = ml_kem1024.decapsulate(cipherText, secretKey);
      const match = constantTimeEqual(sharedSecret, recovered);
      wipeBytes(secretKey);
      wipeBytes(sharedSecret);
      wipeBytes(recovered);
      tests.push({
        id: 'ml_kem_1024',
        name: 'ML-KEM-1024 Key Encapsulation',
        standard: 'NIST FIPS 203 (Level 5 / CNSA 2.0)',
        passed: match,
        latencyMs: performance.now() - t0,
        detail: match
          ? `Keygen (${publicKey.length}B pk), encapsulate (${cipherText.length}B ct) & 32B shared secret verified.`
          : 'Decapsulated shared secret mismatch.',
      });
    } catch (err) {
      tests.push({
        id: 'ml_kem_1024',
        name: 'ML-KEM-1024 Key Encapsulation',
        standard: 'NIST FIPS 203 (Level 5 / CNSA 2.0)',
        passed: false,
        latencyMs: performance.now() - t0,
        detail: err instanceof Error ? err.message : 'ML-KEM execution failed.',
      });
    }
  }

  // 2. NIST FIPS 204 ML-DSA-87 Digital Signature + Tamper Rejection
  {
    const t0 = performance.now();
    try {
      const { publicKey, secretKey } = ml_dsa87.keygen();
      const msg = utf8Encode('telluris-clm-quantum-integrity-check-v1');
      const tamperedMsg = utf8Encode('telluris-clm-quantum-integrity-check-v2');
      const sig = ml_dsa87.sign(msg, secretKey);
      const validOk = ml_dsa87.verify(sig, msg, publicKey);
      const tamperRejected = !ml_dsa87.verify(sig, tamperedMsg, publicKey);
      wipeBytes(secretKey);
      tests.push({
        id: 'ml_dsa_87',
        name: 'ML-DSA-87 Signature & Tamper Guard',
        standard: 'NIST FIPS 204 (Level 5 / CNSA 2.0)',
        passed: validOk && tamperRejected,
        latencyMs: performance.now() - t0,
        detail:
          validOk && tamperRejected
            ? `Signature (${sig.length}B) verified on authentic digest and rejected on modified payload.`
            : 'Signature or tamper check failed.',
      });
    } catch (err) {
      tests.push({
        id: 'ml_dsa_87',
        name: 'ML-DSA-87 Signature & Tamper Guard',
        standard: 'NIST FIPS 204 (Level 5 / CNSA 2.0)',
        passed: false,
        latencyMs: performance.now() - t0,
        detail: err instanceof Error ? err.message : 'ML-DSA execution failed.',
      });
    }
  }

  // 3. AES-256-GCM Authenticated Encryption + 1-Bit Tamper Rejection
  {
    const t0 = performance.now();
    try {
      const rawKey = randomBytes(32);
      const key = await importRawAesGcmKey(rawKey);
      const sample = utf8Encode('PFOS=14.2ug/L;site=AFFF-01');
      const { ivB64, ctB64 } = await aesGcmEncrypt(key, sample, 'self-test-aad');
      const dec = await aesGcmDecrypt(key, ivB64, ctB64, 'self-test-aad');
      const rtOk = constantTimeEqual(sample, dec);

      // Flip 1 bit in ciphertext and verify AEAD tag throws
      const ctBytes = fromBase64(ctB64);
      ctBytes[0] ^= 0x01;
      let tamperRejected = false;
      try {
        await aesGcmDecrypt(key, ivB64, toBase64(ctBytes), 'self-test-aad');
      } catch {
        tamperRejected = true;
      }
      wipeBytes(rawKey);
      tests.push({
        id: 'aes_256_gcm',
        name: 'AES-256-GCM AEAD & Bit-Flip Rejection',
        standard: 'NIST SP 800-38D (128-bit PQ Security)',
        passed: rtOk && tamperRejected,
        latencyMs: performance.now() - t0,
        detail:
          rtOk && tamperRejected
            ? '256-bit AEAD round-trip succeeded; 1-bit ciphertext mutation immediately rejected.'
            : 'AEAD verification failed.',
      });
    } catch (err) {
      tests.push({
        id: 'aes_256_gcm',
        name: 'AES-256-GCM AEAD & Bit-Flip Rejection',
        standard: 'NIST SP 800-38D (128-bit PQ Security)',
        passed: false,
        latencyMs: performance.now() - t0,
        detail: err instanceof Error ? err.message : 'Web Crypto AES-GCM unavailable.',
      });
    }
  }

  // 4. Prototype-Pollution & Unsafe URI Neutralization Check
  {
    const t0 = performance.now();
    const hostile = '{"safe":1,"__proto__":{"polluted":true},"constructor":{"bad":1}}';
    const parsed = safeJsonParse<Record<string, unknown>>(hostile);
    const noPollution =
      !('polluted' in ({} as Record<string, unknown>)) &&
      !Object.prototype.hasOwnProperty.call(parsed, '__proto__') &&
      !Object.prototype.hasOwnProperty.call(parsed, 'constructor') &&
      !isSafeHttpUrl('javascript:alert(1)') &&
      !isSafeHttpUrl('data:text/html,<script>alert(1)</script>') &&
      isSafeHttpUrl('https://telluris.example/report');
    tests.push({
      id: 'proto_xss_guard',
      name: 'Prototype-Pollution & URI Injection Guard',
      standard: 'OWASP ASVS v4.0 (V5 Input Validation)',
      passed: noPollution,
      latencyMs: performance.now() - t0,
      detail: noPollution
        ? 'Blocked __proto__/constructor injection and rejected javascript:/data: schemes.'
        : 'Sanitizer validation failed.',
    });
  }

  // 5. Secure Runtime Context, CSPRNG & SHA-512 Workspace Integrity
  {
    const t0 = performance.now();
    const seal = await computeWorkspaceIntegritySeal();
    const hasCrypto = typeof crypto !== 'undefined' && Boolean(crypto.subtle && crypto.getRandomValues);
    const passed = hasCrypto && seal.matchesCommittedSeal;
    tests.push({
      id: 'runtime_integrity',
      name: 'Web Crypto CSPRNG & SHA-512 Storage Seal',
      standard: 'FIPS 180-4 SHA-512 (256-bit PQ Collision)',
      passed,
      latencyMs: performance.now() - t0,
      detail: passed
        ? `CSPRNG active; ${seal.keyCount} workspace keys sealed (${seal.shortDigest}).`
        : 'Storage integrity seal mismatch or Web Crypto unavailable.',
    });
  }

  return {
    executedIso: new Date().toISOString(),
    allPassed: tests.every((t) => t.passed),
    totalLatencyMs: performance.now() - suiteStart,
    tests,
  };
}

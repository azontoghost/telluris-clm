import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Database,
  EyeOff,
  FileCheck2,
  Fingerprint,
  Lock,
  Play,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  X,
} from 'lucide-react';
import {
  type AutoLockMinutes,
  inspectLocalStorageInventory,
  loadPrivacySettings,
  type PrivacySettings,
  type RetentionWindowDays,
  savePrivacySettings,
} from '../utils/privacyStore';
import {
  commitWorkspaceIntegritySeal,
  computeWorkspaceIntegritySeal,
  getVaultMetadata,
  type IntegritySealStatus,
  isVaultUnlocked,
  runQuantumAndSecuritySelfTest,
  type SecuritySelfTestReport,
} from '../utils/quantumSecurity';

export type PrivacyModalTab = 'overview' | 'controls' | 'quantum_shield';

interface PrivacyModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: PrivacyModalTab;
  isSignedIn: boolean;
  userEmail?: string | null;
  onOpenDataManagement: (tab?: 'inventory' | 'vault' | 'backup' | 'erasure') => void;
  onSettingsChanged?: (settings: PrivacySettings) => void;
}

const RETENTION_OPTIONS: { value: RetentionWindowDays; label: string }[] = [
  { value: 0, label: 'Keep Indefinitely' },
  { value: 7, label: '7 Days' },
  { value: 30, label: '30 Days' },
  { value: 90, label: '90 Days' },
  { value: 365, label: '365 Days' },
];

const AUTOLOCK_OPTIONS: { value: AutoLockMinutes; label: string }[] = [
  { value: 5, label: '5 min' },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 0, label: 'Manual only' },
];

export const PrivacyModal: React.FC<PrivacyModalProps> = ({
  open,
  onClose,
  initialTab = 'overview',
  isSignedIn,
  userEmail,
  onOpenDataManagement,
  onSettingsChanged,
}) => {
  const [tab, setTab] = useState<PrivacyModalTab>(initialTab);
  const [settings, setSettings] = useState<PrivacySettings>(() => loadPrivacySettings());
  const [selfTest, setSelfTest] = useState<SecuritySelfTestReport | null>(null);
  const [runningTest, setRunningTest] = useState(false);
  const [sealStatus, setSealStatus] = useState<IntegritySealStatus | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setSettings(loadPrivacySettings());
      void computeWorkspaceIntegritySeal().then(setSealStatus);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const updateSetting = useCallback(
    <K extends keyof PrivacySettings>(key: K, value: PrivacySettings[K]) => {
      setSettings((prev) => {
        const next: PrivacySettings = {
          ...prev,
          [key]: value,
          lastReviewedIso: new Date().toISOString(),
        };
        savePrivacySettings(next);
        onSettingsChanged?.(next);
        return next;
      });
      setStatusNotice('Privacy preference saved and enforced immediately.');
    },
    [onSettingsChanged]
  );

  const handleRunSelfTest = useCallback(async () => {
    setRunningTest(true);
    setStatusNotice(null);
    try {
      const report = await runQuantumAndSecuritySelfTest();
      setSelfTest(report);
      const updatedSeal = await computeWorkspaceIntegritySeal();
      setSealStatus(updatedSeal);
    } finally {
      setRunningTest(false);
    }
  }, []);

  const handleResealIntegrity = useCallback(async () => {
    const sealed = await commitWorkspaceIntegritySeal();
    setSealStatus(sealed);
    setStatusNotice('SHA-512 workspace integrity seal updated for current session.');
  }, []);

  if (!open) return null;

  const inv = inspectLocalStorageInventory();
  const vaultMeta = getVaultMetadata();
  const vaultUnlocked = isVaultUnlocked();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-lg border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#f8f5ef] dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#cfc8bc] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#181818] flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#9a7332] dark:text-[#d4a853]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Privacy Governance · Post-Quantum &amp; Anti-Hacking Shield</span>
            </div>
            <h2 id="privacy-modal-title" className="text-lg font-serif font-bold tracking-tight">
              Privacy &amp; Security Center
            </h2>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d]">
              Transparent data boundaries, zero-telemetry architecture, and NIST CNSA 2.0 post-quantum cryptographic defenses.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Privacy Center"
            className="p-1.5 rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c] text-[#524d46] dark:text-[#a8a298] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 border-b border-[#cfc8bc] dark:border-[#262626] bg-[#f4f1ea]/70 dark:bg-[#161616] flex flex-wrap gap-2">
          {(
            [
              { id: 'overview', label: 'Privacy Notice & Data Map', icon: Shield },
              { id: 'controls', label: 'Privacy Controls', icon: Sliders },
              { id: 'quantum_shield', label: 'Quantum & Anti-Hacking Shield', icon: Cpu },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#b91c1c] text-[#18181b] dark:text-white font-semibold'
                    : 'border-transparent text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {statusNotice && (
            <div className="px-3.5 py-2.5 rounded-md border border-[#0f766e]/40 bg-[#0f766e]/10 text-[#0f766e] dark:text-[#34d399] flex items-center justify-between gap-2">
              <span className="font-medium">{statusNotice}</span>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                className="text-[11px] underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 1: PRIVACY NOTICE & DATA MAP */}
          {tab === 'overview' && (
            <div className="space-y-4">
              {/* Top Posture Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    Telemetry &amp; Trackers
                  </div>
                  <div className="mt-1 text-base font-bold text-[#0f766e] dark:text-[#34d399]">
                    Zero Third-Party Tracking
                  </div>
                  <p className="mt-1 text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    No advertising pixels, session recorders, behavioral analytics, or data brokers.
                  </p>
                </div>

                <div className="p-3.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    Compute &amp; Storage Boundary
                  </div>
                  <div className="mt-1 text-base font-bold">
                    {settings.strictlyLocalOnly ? '100% On-Device Locked' : 'Local-First + Opt-In Cloud'}
                  </div>
                  <p className="mt-1 text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    All engineering solvers run deterministically inside your browser sandbox.
                  </p>
                </div>

                <div className="p-3.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                    Post-Quantum Vault Status
                  </div>
                  <div className="mt-1 text-base font-bold flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-[#b91c1c] dark:text-[#f87171]" />
                    {vaultMeta
                      ? vaultMeta.atRestEncryptionActive
                        ? 'At-Rest AES-256-GCM Sealed'
                        : vaultUnlocked
                        ? 'Vault Ready (Unlocked)'
                        : 'Vault Configured (Locked)'
                      : 'Not Initialized'}
                  </div>
                  <p className="mt-1 text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    {inv.encryptedKeys} encrypted · {inv.plaintextSensitiveKeys} plaintext sensitive keys
                  </p>
                </div>
              </div>

              {/* Exact Data Processing Matrix */}
              <div className="rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#1d1d1d] font-mono text-[11px] uppercase tracking-wider font-semibold">
                  Data Flow &amp; Storage Boundary Disclosure
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#d6d0c4] dark:border-[#2a2a2a] text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                        <th className="py-2 px-3">Data Category</th>
                        <th className="py-2 px-3">Storage Location</th>
                        <th className="py-2 px-3">Cryptographic Protection</th>
                        <th className="py-2 px-3">User Control</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e8e3dc] dark:divide-[#262626]">
                      <tr>
                        <td className="py-2.5 px-3 font-medium">Custom Sites, Lab CSVs &amp; Field Logs</td>
                        <td className="py-2.5 px-3">Browser Local Storage only</td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">AES-256-GCM Vault + SHA-512 Seal</td>
                        <td className="py-2.5 px-3">Selective purge, retention, PQ export</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-medium">Firm Branding &amp; Reviewer Credentials</td>
                        <td className="py-2.5 px-3">Local Storage (+ Cloud if signed in)</td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">Owner-only Firestore rules + PII redact</td>
                        <td className="py-2.5 px-3">Auto-redact on export or local-only lock</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-medium">Saved Scenarios &amp; Compliance Timelines</td>
                        <td className="py-2.5 px-3">Local (+ Firestore when opted in)</td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">TLS 1.3 + Verified Email + Default-Deny</td>
                        <td className="py-2.5 px-3">Export JSON or GDPR Art. 17 cloud purge</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-medium">Post-Quantum Secret Keys (ML-KEM / ML-DSA)</td>
                        <td className="py-2.5 px-3">Wrapped envelope only; RAM while unlocked</td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">PBKDF2-SHA-512 (600k) + Zeroized on lock</td>
                        <td className="py-2.5 px-3">Rotate keys, idle auto-lock, instant wipe</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Statutory Rights Summary */}
              <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] space-y-2">
                <div className="font-semibold text-xs flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#0f766e]" />
                  <span>Your Data Protection Rights (GDPR, CCPA/CPRA, Australian Privacy Act)</span>
                </div>
                <p className="text-[#524d46] dark:text-[#a8a298] leading-relaxed">
                  You retain complete sovereignty over all contaminated-land site records, laboratory assays, and firm metadata. At any time you may inspect every stored key by byte size, export a portable GDPR archive (standard JSON or post-quantum encrypted), restrict processing to strictly on-device mode, or permanently erase all local and cloud records.
                </p>
                <div className="pt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDataManagement('inventory');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] font-semibold hover:opacity-90 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" />
                    Open Data Management &amp; Quantum Vault
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('quantum_shield')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c] font-medium cursor-pointer"
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    Run Quantum &amp; Anti-Hacking Self-Test
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRIVACY CONTROLS */}
          {tab === 'controls' && (
            <div className="space-y-3.5">
              <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-[#b91c1c]" />
                    Strictly Local-Only Mode (Zero Cloud Transmission)
                  </div>
                  <p className="text-[#645f57] dark:text-[#9c968d]">
                    Blocks all optional Firebase Firestore profile, branding, scenario, and timeline writes. Recommended for air-gapped or strictly confidential legal-privilege investigations.
                  </p>
                  {isSignedIn && userEmail && (
                    <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                      Active Google session: {userEmail}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.strictlyLocalOnly}
                  onClick={() => updateSetting('strictlyLocalOnly', !settings.strictlyLocalOnly)}
                  className={`shrink-0 px-3 py-1.5 rounded-md font-mono text-[11px] font-semibold border transition-colors cursor-pointer ${
                    settings.strictlyLocalOnly
                      ? 'bg-[#0f766e] text-white border-[#0f766e]'
                      : 'bg-[#f4f1ea] dark:bg-[#222222] text-[#524d46] dark:text-[#a8a298] border-[#cfc8bc] dark:border-[#333333]'
                  }`}
                >
                  {settings.strictlyLocalOnly ? 'ENABLED' : 'OFF'}
                </button>
              </div>

              <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <EyeOff className="w-3.5 h-3.5 text-[#1d4e89]" />
                    Redact PII &amp; Firm Identifiers in Exports
                  </div>
                  <p className="text-[#645f57] dark:text-[#9c968d]">
                    Automatically masks reviewer names, accreditation IDs, firm names, email addresses, and custom project references with <code className="font-mono">[REDACTED-PII]</code> when exporting workspace archives.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.redactPiiInExports}
                  onClick={() => updateSetting('redactPiiInExports', !settings.redactPiiInExports)}
                  className={`shrink-0 px-3 py-1.5 rounded-md font-mono text-[11px] font-semibold border transition-colors cursor-pointer ${
                    settings.redactPiiInExports
                      ? 'bg-[#0f766e] text-white border-[#0f766e]'
                      : 'bg-[#f4f1ea] dark:bg-[#222222] text-[#524d46] dark:text-[#a8a298] border-[#cfc8bc] dark:border-[#333333]'
                  }`}
                >
                  {settings.redactPiiInExports ? 'ENABLED' : 'OFF'}
                </button>
              </div>

              <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#9a7332]" />
                    Enforce Quantum-Sealed Backup Exports
                  </div>
                  <p className="text-[#645f57] dark:text-[#9c968d]">
                    Requires ML-KEM-1024 + AES-256-GCM + ML-DSA-87 encryption and signing on full workspace backups to guard against Harvest-Now-Decrypt-Later interception.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.requireQuantumSealedExports}
                  onClick={() =>
                    updateSetting('requireQuantumSealedExports', !settings.requireQuantumSealedExports)
                  }
                  className={`shrink-0 px-3 py-1.5 rounded-md font-mono text-[11px] font-semibold border transition-colors cursor-pointer ${
                    settings.requireQuantumSealedExports
                      ? 'bg-[#0f766e] text-white border-[#0f766e]'
                      : 'bg-[#f4f1ea] dark:bg-[#222222] text-[#524d46] dark:text-[#a8a298] border-[#cfc8bc] dark:border-[#333333]'
                  }`}
                >
                  {settings.requireQuantumSealedExports ? 'REQUIRED' : 'OPTIONAL'}
                </button>
              </div>

              <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="font-semibold">Auto-Clear Clipboard After Copying Cryptographic Data</div>
                  <p className="text-[#645f57] dark:text-[#9c968d]">
                    Overwrites clipboard contents 45 seconds after copying public key fingerprints or integrity receipts.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.autoClearClipboard}
                  onClick={() => updateSetting('autoClearClipboard', !settings.autoClearClipboard)}
                  className={`shrink-0 px-3 py-1.5 rounded-md font-mono text-[11px] font-semibold border transition-colors cursor-pointer ${
                    settings.autoClearClipboard
                      ? 'bg-[#0f766e] text-white border-[#0f766e]'
                      : 'bg-[#f4f1ea] dark:bg-[#222222] text-[#524d46] dark:text-[#a8a298] border-[#cfc8bc] dark:border-[#333333]'
                  }`}
                >
                  {settings.autoClearClipboard ? 'ENABLED' : 'OFF'}
                </button>
              </div>

              {/* Idle Auto-Lock & Retention Horizon */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] space-y-2">
                  <div className="font-semibold">Vault Idle Auto-Lock Timeout</div>
                  <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    Automatically zeroes in-memory ML-KEM/ML-DSA secret keys after workstation inactivity.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {AUTOLOCK_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateSetting('autoLockMinutes', opt.value)}
                        className={`px-2.5 py-1 rounded text-[11px] font-mono border cursor-pointer ${
                          settings.autoLockMinutes === opt.value
                            ? 'bg-[#b91c1c] text-white border-[#b91c1c]'
                            : 'bg-[#f4f1ea] dark:bg-[#222222] border-[#cfc8bc] dark:border-[#333333]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] space-y-2">
                  <div className="font-semibold">Local Retention Policy Horizon</div>
                  <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    Defines maximum age for timestamped local snapshots, field logs, and bookmarks.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {RETENTION_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateSetting('retentionDays', opt.value)}
                        className={`px-2.5 py-1 rounded text-[11px] font-mono border cursor-pointer ${
                          settings.retentionDays === opt.value
                            ? 'bg-[#b91c1c] text-white border-[#b91c1c]'
                            : 'bg-[#f4f1ea] dark:bg-[#222222] border-[#cfc8bc] dark:border-[#333333]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {settings.lastReviewedIso && (
                <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                  Last privacy configuration review: {new Date(settings.lastReviewedIso).toLocaleString()}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: QUANTUM & ANTI-HACKING SHIELD */}
          {tab === 'quantum_shield' && (
            <div className="space-y-4">
              {/* Cryptographic Stack Table */}
              <div className="rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#d6d0c4] dark:border-[#2a2a2a] bg-[#f4f1ea] dark:bg-[#1d1d1d] flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider font-semibold">
                    Post-Quantum &amp; Anti-Hacking Defense Architecture
                  </span>
                  <span className="font-mono text-[10px] text-[#0f766e] dark:text-[#34d399] font-semibold">
                    CNSA 2.0 / NIST Level 5
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#e8e3dc] dark:divide-[#262626]">
                  <div className="p-3.5 space-y-2.5">
                    <div className="font-semibold text-xs text-[#b91c1c] dark:text-[#f87171]">
                      Post-Quantum Cryptography (Shor &amp; Grover Defense)
                    </div>
                    <ul className="space-y-2 text-[11px] text-[#524d46] dark:text-[#a8a298]">
                      <li>
                        <strong className="text-[#18181b] dark:text-[#f3f1ec]">NIST FIPS 203 ML-KEM-1024:</strong>{' '}
                        Module-lattice key encapsulation resistant to Shor&apos;s quantum algorithm (protects archives from Harvest-Now-Decrypt-Later attacks).
                      </li>
                      <li>
                        <strong className="text-[#18181b] dark:text-[#f3f1ec]">NIST FIPS 204 ML-DSA-87:</strong>{' '}
                        Post-quantum lattice digital signatures authenticating exported archives against forgery.
                      </li>
                      <li>
                        <strong className="text-[#18181b] dark:text-[#f3f1ec]">AES-256-GCM + HKDF-SHA-512:</strong>{' '}
                        256-bit authenticated encryption retaining 128-bit effective security under Grover&apos;s quadratic quantum search, with per-record AAD binding.
                      </li>
                      <li>
                        <strong className="text-[#18181b] dark:text-[#f3f1ec]">PBKDF2-SHA-512 (600,000 rounds) + SHA-512:</strong>{' '}
                        Brute-force resistant passphrase KDF and 256-bit quantum-safe collision-resistant integrity digests.
                      </li>
                    </ul>
                  </div>

                  <div className="p-3.5 space-y-2.5">
                    <div className="font-semibold text-xs text-[#0f766e] dark:text-[#34d399]">
                      Active Anti-Hacking Hardening
                    </div>
                    <ul className="space-y-2 text-[11px] text-[#524d46] dark:text-[#a8a298]">
                      <li>
                        <strong className="text-[#18181b] dark:text-[#f3f1ec]">Prototype-Pollution &amp; Size Guards:</strong>{' '}
                        All imported archives strip <code className="font-mono">__proto__</code>, <code className="font-mono">constructor</code>, and <code className="font-mono">prototype</code> keys and cap depth/size.
                      </li>
                      <li>
                        <strong className="text-[#18181b] dark:text-[#f3f1ec]">XSS &amp; Math Sandbox Isolation:</strong>{' '}
                        Every KaTeX render enforces <code className="font-mono">trust: false</code> and macro expansion limits; untrusted URLs block <code className="font-mono">javascript:</code> and <code className="font-mono">data:</code> schemes.
                      </li>
                      <li>
                        <strong className="text-[#18181b] dark:text-[#f3f1ec]">RAM Secret Zeroization:</strong>{' '}
                        Decrypted ML-KEM/ML-DSA private key byte arrays are overwritten with zeros immediately on vault lock or idle timeout.
                      </li>
                      <li>
                        <strong className="text-[#18181b] dark:text-[#f3f1ec]">Default-Deny Cloud Rules &amp; Security Headers:</strong>{' '}
                        Firestore enforces default-deny, verified email, and strict owner isolation; HSTS, <code className="font-mono">nosniff</code>, strict Referrer-Policy, and Permissions-Policy are configured.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* SHA-512 Workspace Integrity Seal */}
              <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Fingerprint className="w-4 h-4 text-[#1d4e89]" />
                    <span>Tamper-Evident SHA-512 Storage Integrity Seal</span>
                  </div>
                  {sealStatus ? (
                    <div className="font-mono text-[11px] text-[#524d46] dark:text-[#a8a298]">
                      Digest: <span className="text-[#18181b] dark:text-[#f3f1ec]">{sealStatus.shortDigest}</span> ·{' '}
                      {sealStatus.keyCount} keys ·{' '}
                      <span
                        className={
                          sealStatus.matchesCommittedSeal
                            ? 'text-[#0f766e] dark:text-[#34d399] font-semibold'
                            : 'text-[#b91c1c] dark:text-[#f87171] font-semibold'
                        }
                      >
                        {sealStatus.matchesCommittedSeal
                          ? 'Seal Verified (No Unauthorized Tampering)'
                          : 'Storage Changed Since Last Seal'}
                      </span>
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#645f57]">Computing SHA-512 digest...</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleResealIntegrity()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#0f766e] text-xs font-medium cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Commit Fresh Seal
                </button>
              </div>

              {/* Live Cryptographic & Anti-Hacking Self-Test */}
              <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-xs">
                      Live Cryptographic &amp; Tamper-Rejection Self-Test
                    </div>
                    <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                      Executes real ML-KEM-1024 encapsulation, ML-DSA-87 signing, AES-256-GCM 1-bit flip rejection, and injection guard tests directly in your browser.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={runningTest}
                    onClick={() => void handleRunSelfTest()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#b91c1c] hover:bg-[#991b1b] text-white font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {runningTest ? 'Running Live Crypto Tests...' : 'Run Live Self-Test'}
                  </button>
                </div>

                {selfTest && (
                  <div className="space-y-2 pt-2 border-t border-[#e8e3dc] dark:divide-[#262626]">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span
                        className={
                          selfTest.allPassed
                            ? 'text-[#0f766e] dark:text-[#34d399] font-bold'
                            : 'text-[#b91c1c] font-bold'
                        }
                      >
                        {selfTest.allPassed
                          ? `ALL ${selfTest.tests.length} VERIFICATIONS PASSED`
                          : 'ONE OR MORE CHECKS FAILED'}
                      </span>
                      <span className="text-[#645f57] dark:text-[#9c968d]">
                        Total runtime: {selfTest.totalLatencyMs.toFixed(1)} ms
                      </span>
                    </div>

                    <div className="divide-y divide-[#e8e3dc] dark:divide-[#262626] border border-[#e8e3dc] dark:border-[#262626] rounded-md">
                      {selfTest.tests.map((item) => (
                        <div key={item.id} className="p-2.5 flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2">
                            {item.passed ? (
                              <CheckCircle2 className="w-4 h-4 text-[#0f766e] dark:text-[#34d399] shrink-0 mt-0.5" />
                            ) : (
                              <ShieldAlert className="w-4 h-4 text-[#b91c1c] shrink-0 mt-0.5" />
                            )}
                            <div>
                              <div className="font-semibold text-xs">
                                {item.name}{' '}
                                <span className="font-mono text-[10px] font-normal text-[#645f57] dark:text-[#9c968d]">
                                  · {item.standard}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#524d46] dark:text-[#a8a298]">
                                {item.detail}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono text-[10px] text-[#645f57] dark:text-[#9c968d] shrink-0">
                            {item.latencyMs.toFixed(1)} ms
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#cfc8bc] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#181818] flex flex-wrap items-center justify-between gap-3 text-[11px]">
          <span className="font-mono text-[#645f57] dark:text-[#9c968d]">
            FIPS 203 ML-KEM-1024 · FIPS 204 ML-DSA-87 · AES-256-GCM · SHA-512
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDataManagement('vault');
              }}
              className="px-3 py-1.5 rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c] font-medium cursor-pointer"
            >
              Manage Data &amp; Vault
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-md bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

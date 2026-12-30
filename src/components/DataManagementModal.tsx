import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  HardDrive,
  KeyRound,
  Lock,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  type CloudDataInventorySummary,
  deleteAllUserCloudData,
  exportAllUserCloudData,
  getUserCloudDataInventory,
  isFirebaseConfigured,
} from '../lib/firebase';
import {
  enforceRetentionPolicy,
  formatBytes,
  getAllTellurisLocalEntries,
  inspectLocalStorageInventory,
  loadPrivacySettings,
  purgeAllLocalTellurisData,
  purgeStorageCategory,
  redactPiiFromExportEntries,
  type StorageCategoryId,
  type StorageInventoryReport,
} from '../utils/privacyStore';
import {
  commitWorkspaceIntegritySeal,
  computeWorkspaceIntegritySeal,
  createQuantumSealedBackup,
  decryptLocalStorageAtRest,
  encryptLocalStorageAtRest,
  evaluatePassphraseStrength,
  getVaultMetadata,
  initializeOrRotateQuantumVault,
  type IntegritySealStatus,
  isVaultUnlocked,
  lockVaultSession,
  restoreQuantumSealedBackup,
  unlockQuantumVault,
  type VaultMetadata,
} from '../utils/quantumSecurity';

export type DataManagementTab = 'inventory' | 'vault' | 'backup' | 'erasure';

interface DataManagementModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: DataManagementTab;
  isSignedIn: boolean;
  userEmail?: string | null;
  onOpenPrivacyCenter: (tab?: 'overview' | 'controls' | 'quantum_shield') => void;
  onWorkspaceDataMutated?: () => void;
}

function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const DataManagementModal: React.FC<DataManagementModalProps> = ({
  open,
  onClose,
  initialTab = 'inventory',
  isSignedIn,
  userEmail,
  onOpenPrivacyCenter,
  onWorkspaceDataMutated,
}) => {
  const [tab, setTab] = useState<DataManagementTab>(initialTab);
  const [inventory, setInventory] = useState<StorageInventoryReport>(() =>
    inspectLocalStorageInventory()
  );
  const [vaultMeta, setVaultMeta] = useState<VaultMetadata | null>(() => getVaultMetadata());
  const [vaultUnlocked, setVaultUnlocked] = useState<boolean>(() => isVaultUnlocked());
  const [sealStatus, setSealStatus] = useState<IntegritySealStatus | null>(null);
  const [cloudInv, setCloudInv] = useState<CloudDataInventorySummary | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(false);

  // Inline states (zero window.alert / window.confirm)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmPurgeCat, setConfirmPurgeCat] = useState<StorageCategoryId | null>(null);

  // Vault passphrase inputs
  const [vaultPassphrase, setVaultPassphrase] = useState('');
  const [vaultPassphraseConfirm, setVaultPassphraseConfirm] = useState('');

  // Backup / Restore inputs
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [pendingArchiveText, setPendingArchiveText] = useState<string | null>(null);
  const [pendingArchiveName, setPendingArchiveName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Erasure typed confirmations
  const [localEraseInput, setLocalEraseInput] = useState('');
  const [cloudEraseInput, setCloudEraseInput] = useState('');

  const privacySettings = loadPrivacySettings();

  const refreshState = useCallback(async () => {
    setInventory(inspectLocalStorageInventory());
    setVaultMeta(getVaultMetadata());
    setVaultUnlocked(isVaultUnlocked());
    const seal = await computeWorkspaceIntegritySeal();
    setSealStatus(seal);
  }, []);

  const refreshCloudInventory = useCallback(async () => {
    if (!isFirebaseConfigured || !isSignedIn) {
      setCloudInv(null);
      return;
    }
    setLoadingCloud(true);
    try {
      const summary = await getUserCloudDataInventory();
      setCloudInv(summary);
    } catch {
      setCloudInv(null);
    } finally {
      setLoadingCloud(false);
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setFeedback(null);
      setConfirmPurgeCat(null);
      void refreshState();
      void refreshCloudInventory();
    }
  }, [open, initialTab, refreshState, refreshCloudInventory]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleExportCategory = useCallback(
    (categoryId: StorageCategoryId) => {
      const cat = inventory.categories.find((c) => c.id === categoryId);
      if (!cat) return;
      const entries: Record<string, string> = {};
      for (const k of cat.keys) {
        const val = window.localStorage.getItem(k);
        if (val !== null) entries[k] = val;
      }
      const finalEntries = privacySettings.redactPiiInExports
        ? redactPiiFromExportEntries(entries)
        : entries;
      downloadJsonFile(`telluris-${categoryId}-${new Date().toISOString().slice(0, 10)}.json`, {
        exportedAtIso: new Date().toISOString(),
        category: cat.label,
        piiRedacted: privacySettings.redactPiiInExports,
        entries: finalEntries,
      });
      setFeedback({ kind: 'ok', msg: `Exported "${cat.label}" (${cat.keys.length} keys).` });
    },
    [inventory, privacySettings.redactPiiInExports]
  );

  const handlePurgeCategory = useCallback(
    async (categoryId: StorageCategoryId) => {
      const removed = purgeStorageCategory(categoryId);
      setConfirmPurgeCat(null);
      await commitWorkspaceIntegritySeal();
      await refreshState();
      onWorkspaceDataMutated?.();
      setFeedback({ kind: 'ok', msg: `Removed ${removed} storage key(s) from selected category.` });
    },
    [refreshState, onWorkspaceDataMutated]
  );

  const handleEnforceRetention = useCallback(async () => {
    if (privacySettings.retentionDays <= 0) {
      setFeedback({
        kind: 'err',
        msg: 'Retention policy is currently set to Keep Indefinitely. Set a horizon in Privacy Controls first.',
      });
      return;
    }
    const res = enforceRetentionPolicy(privacySettings.retentionDays);
    await commitWorkspaceIntegritySeal();
    await refreshState();
    setFeedback({
      kind: 'ok',
      msg: `Retention policy (${privacySettings.retentionDays}d) enforced: pruned ${res.prunedRecords} expired record(s).`,
    });
  }, [privacySettings.retentionDays, refreshState]);

  const handleInitOrRotateVault = useCallback(async () => {
    if (vaultPassphrase !== vaultPassphraseConfirm) {
      setFeedback({ kind: 'err', msg: 'Passphrases do not match.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const meta = await initializeOrRotateQuantumVault(vaultPassphrase);
      setVaultPassphrase('');
      setVaultPassphraseConfirm('');
      await refreshState();
      setFeedback({
        kind: 'ok',
        msg: `ML-KEM-1024 + ML-DSA-87 Quantum Vault ready (${meta.publicKeyFingerprint}).`,
      });
    } catch (err) {
      setFeedback({ kind: 'err', msg: err instanceof Error ? err.message : 'Vault creation failed.' });
    } finally {
      setBusy(false);
    }
  }, [vaultPassphrase, vaultPassphraseConfirm, refreshState]);

  const handleUnlockVault = useCallback(async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await unlockQuantumVault(vaultPassphrase);
      setVaultPassphrase('');
      await refreshState();
      setFeedback({ kind: 'ok', msg: 'Quantum Vault unlocked in RAM. Private keys verified via ML-KEM-1024.' });
    } catch (err) {
      setFeedback({ kind: 'err', msg: err instanceof Error ? err.message : 'Unlock failed.' });
    } finally {
      setBusy(false);
    }
  }, [vaultPassphrase, refreshState]);

  const handleLockVault = useCallback(async () => {
    lockVaultSession();
    await refreshState();
    setFeedback({ kind: 'ok', msg: 'Vault locked and in-memory private key buffers zeroized.' });
  }, [refreshState]);

  const handleEncryptAtRest = useCallback(async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const { encryptedCount } = await encryptLocalStorageAtRest();
      lockVaultSession();
      await refreshState();
      setFeedback({
        kind: 'ok',
        msg: `Encrypted ${encryptedCount} sensitive storage key(s) with AES-256-GCM and wiped RAM keys.`,
      });
    } catch (err) {
      setFeedback({ kind: 'err', msg: err instanceof Error ? err.message : 'Encryption failed.' });
    } finally {
      setBusy(false);
    }
  }, [refreshState]);

  const handleDecryptAtRest = useCallback(async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const { decryptedCount } = await decryptLocalStorageAtRest();
      await refreshState();
      onWorkspaceDataMutated?.();
      setFeedback({
        kind: 'ok',
        msg: `Decrypted and restored ${decryptedCount} local workspace key(s).`,
      });
    } catch (err) {
      setFeedback({ kind: 'err', msg: err instanceof Error ? err.message : 'Decryption failed.' });
    } finally {
      setBusy(false);
    }
  }, [refreshState, onWorkspaceDataMutated]);

  const handleExportQuantumBackup = useCallback(async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const bundle = await createQuantumSealedBackup(
        backupPassphrase,
        privacySettings.redactPiiInExports
      );
      downloadJsonFile(
        `telluris-workspace-${new Date().toISOString().slice(0, 10)}.telluris-pqvault.json`,
        bundle
      );
      setBackupPassphrase('');
      setFeedback({
        kind: 'ok',
        msg: `Exported ML-KEM-1024 + AES-256-GCM + ML-DSA-87 signed archive (${bundle.entryCount} keys).`,
      });
    } catch (err) {
      setFeedback({ kind: 'err', msg: err instanceof Error ? err.message : 'Backup export failed.' });
    } finally {
      setBusy(false);
    }
  }, [backupPassphrase, privacySettings.redactPiiInExports]);

  const handleExportStandardGdprJson = useCallback(() => {
    if (privacySettings.requireQuantumSealedExports) {
      setFeedback({
        kind: 'err',
        msg: 'Quantum-Sealed Exports are enforced in Privacy Controls. Export a Quantum-Sealed archive above or relax the setting in Privacy Center.',
      });
      return;
    }
    const rawEntries = getAllTellurisLocalEntries();
    const entries = privacySettings.redactPiiInExports
      ? redactPiiFromExportEntries(rawEntries)
      : rawEntries;
    downloadJsonFile(`telluris-gdpr-export-${new Date().toISOString().slice(0, 10)}.json`, {
      format: 'telluris-gdpr-portability-v1',
      exportedAtIso: new Date().toISOString(),
      piiRedacted: privacySettings.redactPiiInExports,
      entries,
    });
    setFeedback({
      kind: 'ok',
      msg: `Exported standard GDPR portability JSON (${Object.keys(entries).length} keys).`,
    });
  }, [privacySettings.requireQuantumSealedExports, privacySettings.redactPiiInExports]);

  const handleSelectArchiveFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      setFeedback({ kind: 'err', msg: 'File exceeds the 12 MB safety limit.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPendingArchiveText(typeof reader.result === 'string' ? reader.result : null);
      setPendingArchiveName(file.name);
      setFeedback(null);
    };
    reader.readAsText(file);
  }, []);

  const handleRestoreQuantumArchive = useCallback(async () => {
    if (!pendingArchiveText) {
      setFeedback({ kind: 'err', msg: 'Select a .telluris-pqvault.json file first.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await restoreQuantumSealedBackup(pendingArchiveText, restorePassphrase);
      setPendingArchiveText(null);
      setPendingArchiveName(null);
      setRestorePassphrase('');
      await refreshState();
      onWorkspaceDataMutated?.();
      setFeedback({
        kind: 'ok',
        msg: `ML-DSA-87 signature & SHA-512 verified! Restored ${res.restoredKeys} workspace key(s) from ${new Date(res.createdIso).toLocaleDateString()}.`,
      });
    } catch (err) {
      setFeedback({ kind: 'err', msg: err instanceof Error ? err.message : 'Restore failed.' });
    } finally {
      setBusy(false);
    }
  }, [pendingArchiveText, restorePassphrase, refreshState, onWorkspaceDataMutated]);

  const handleExportCloudData = useCallback(async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const dump = await exportAllUserCloudData();
      downloadJsonFile(`telluris-cloud-data-${new Date().toISOString().slice(0, 10)}.json`, dump);
      setFeedback({ kind: 'ok', msg: 'Exported all authenticated cloud workspace records.' });
    } catch (err) {
      setFeedback({ kind: 'err', msg: err instanceof Error ? err.message : 'Cloud export failed.' });
    } finally {
      setBusy(false);
    }
  }, []);

  const handleEraseCloudData = useCallback(async () => {
    if (cloudEraseInput.trim().toUpperCase() !== 'ERASE CLOUD') {
      setFeedback({ kind: 'err', msg: 'Type "ERASE CLOUD" exactly to confirm permanent cloud deletion.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const { deletedDocs } = await deleteAllUserCloudData();
      setCloudEraseInput('');
      await refreshCloudInventory();
      setFeedback({
        kind: 'ok',
        msg: `GDPR Art. 17 Erasure completed: permanently deleted ${deletedDocs} cloud Firestore document(s).`,
      });
    } catch (err) {
      setFeedback({ kind: 'err', msg: err instanceof Error ? err.message : 'Cloud erasure failed.' });
    } finally {
      setBusy(false);
    }
  }, [cloudEraseInput, refreshCloudInventory]);

  const handleEraseLocalData = useCallback(async () => {
    if (localEraseInput.trim().toUpperCase() !== 'ERASE LOCAL') {
      setFeedback({ kind: 'err', msg: 'Type "ERASE LOCAL" exactly to confirm complete local wipe.' });
      return;
    }
    lockVaultSession();
    const removed = purgeAllLocalTellurisData(true);
    setLocalEraseInput('');
    await commitWorkspaceIntegritySeal();
    await refreshState();
    onWorkspaceDataMutated?.();
    setFeedback({
      kind: 'ok',
      msg: `Permanently erased ${removed} local workspace and vault key(s) from this browser.`,
    });
  }, [localEraseInput, refreshState, onWorkspaceDataMutated]);

  if (!open) return null;

  const vaultStrength = evaluatePassphraseStrength(vaultPassphrase);
  const backupStrength = evaluatePassphraseStrength(backupPassphrase);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-mgmt-modal-title"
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
              <Database className="w-3.5 h-3.5" />
              <span>Data Sovereignty · Post-Quantum Vault · GDPR Portability &amp; Erasure</span>
            </div>
            <h2 id="data-mgmt-modal-title" className="text-lg font-serif font-bold tracking-tight">
              Data Management &amp; Quantum Vault
            </h2>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d]">
              Inspect browser storage, encrypt sensitive site records at rest with ML-KEM-1024 + AES-256-GCM, export quantum-signed backups, or erase local &amp; cloud data.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Data Management"
            className="p-1.5 rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c] text-[#524d46] dark:text-[#a8a298] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-[#cfc8bc] dark:border-[#262626] bg-[#f4f1ea]/70 dark:bg-[#161616] flex flex-wrap gap-2">
          {(
            [
              { id: 'inventory', label: 'Storage Inventory', icon: HardDrive },
              { id: 'vault', label: 'Quantum Vault (At-Rest)', icon: KeyRound },
              { id: 'backup', label: 'Sealed Backup & Restore', icon: Download },
              { id: 'erasure', label: 'Cloud & Right to Erasure', icon: Trash2 },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setFeedback(null);
                }}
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

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {feedback && (
            <div
              className={`px-3.5 py-2.5 rounded-md border flex items-center justify-between gap-2 ${
                feedback.kind === 'ok'
                  ? 'border-[#0f766e]/40 bg-[#0f766e]/10 text-[#0f766e] dark:text-[#34d399]'
                  : 'border-[#b91c1c]/40 bg-[#b91c1c]/10 text-[#b91c1c] dark:text-[#f87171]'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                {feedback.kind === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.msg}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-[11px] underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 1: STORAGE INVENTORY */}
          {tab === 'inventory' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
                  <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                    Local Footprint
                  </div>
                  <div className="mt-1 text-base font-bold font-mono">
                    {formatBytes(inventory.totalBytes)}
                  </div>
                  <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">
                    {inventory.totalTellurisKeys} keys · {inventory.estimatedQuotaPct.toFixed(1)}% est. quota
                  </div>
                </div>
                <div className="p-3 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
                  <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                    AES-256-GCM Sealed
                  </div>
                  <div className="mt-1 text-base font-bold font-mono text-[#0f766e] dark:text-[#34d399]">
                    {inventory.encryptedKeys} keys
                  </div>
                  <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">
                    Protected at rest
                  </div>
                </div>
                <div className="p-3 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
                  <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                    Plaintext Sensitive
                  </div>
                  <div className="mt-1 text-base font-bold font-mono text-[#b91c1c] dark:text-[#f87171]">
                    {inventory.plaintextSensitiveKeys} keys
                  </div>
                  <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">
                    {inventory.plaintextSensitiveKeys > 0 ? 'Eligible for Vault Lock' : 'All sensitive keys sealed'}
                  </div>
                </div>
                <div className="p-3 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
                  <div className="text-[10px] font-mono uppercase text-[#645f57] dark:text-[#9c968d]">
                    SHA-512 Seal
                  </div>
                  <div className="mt-1 text-xs font-bold font-mono truncate">
                    {sealStatus?.shortDigest ?? 'Computing...'}
                  </div>
                  <div className="text-[10px] text-[#0f766e] dark:text-[#34d399]">
                    {sealStatus?.matchesCommittedSeal ? 'Integrity Verified' : 'Modified in session'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#645f57] dark:text-[#9c968d]">
                  Browser Storage Categories
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleEnforceRetention()}
                    className="px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c] text-[11px] font-medium cursor-pointer"
                  >
                    Enforce Retention ({privacySettings.retentionDays > 0 ? `${privacySettings.retentionDays}d` : 'Indefinite'})
                  </button>
                  <button
                    type="button"
                    onClick={() => void refreshState()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c] text-[11px] font-medium cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Refresh
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {inventory.categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="p-3.5 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 max-w-xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-xs">{cat.label}</span>
                        <span className="font-mono text-[10px] text-[#645f57] dark:text-[#9c968d]">
                          {cat.keys.length} key(s) · {formatBytes(cat.totalBytes)}
                        </span>
                        {cat.encryptedKeyCount > 0 && (
                          <span className="font-mono text-[10px] font-semibold text-[#0f766e] dark:text-[#34d399]">
                            · {cat.encryptedKeyCount} AES-256-GCM Sealed
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                        {cat.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={cat.keys.length === 0}
                        onClick={() => handleExportCategory(cat.id)}
                        className="px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#1d4e89] disabled:opacity-40 text-[11px] font-medium cursor-pointer"
                      >
                        Export JSON
                      </button>
                      {confirmPurgeCat === cat.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handlePurgeCategory(cat.id)}
                            className="px-2.5 py-1.5 rounded bg-[#b91c1c] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Confirm Purge
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmPurgeCat(null)}
                            className="px-2 py-1.5 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={cat.keys.length === 0}
                          onClick={() => setConfirmPurgeCat(cat.id)}
                          className="px-2.5 py-1.5 rounded border border-[#b91c1c]/40 text-[#b91c1c] dark:text-[#f87171] hover:bg-[#b91c1c]/10 disabled:opacity-40 text-[11px] font-medium cursor-pointer"
                        >
                          Purge
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: POST-QUANTUM ENCRYPTED VAULT (AT-REST) */}
          {tab === 'vault' && (
            <div className="space-y-4">
              <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    {vaultUnlocked ? (
                      <Unlock className="w-4 h-4 text-[#0f766e]" />
                    ) : (
                      <Lock className="w-4 h-4 text-[#b91c1c]" />
                    )}
                    <span>
                      {vaultMeta
                        ? vaultUnlocked
                          ? 'Quantum Vault Active (Unlocked in RAM)'
                          : 'Quantum Vault Configured (Locked)'
                        : 'No Quantum Vault Initialized Yet'}
                    </span>
                  </div>
                  {vaultMeta ? (
                    <div className="font-mono text-[11px] text-[#645f57] dark:text-[#9c968d]">
                      Suite: {vaultMeta.suite} · Fingerprint:{' '}
                      <span className="text-[#18181b] dark:text-[#f3f1ec]">{vaultMeta.publicKeyFingerprint}</span>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                      Generate a device-local NIST FIPS 203 ML-KEM-1024 + FIPS 204 ML-DSA-87 keypair wrapped under a strong passphrase (PBKDF2-SHA-512, 600,000 rounds).
                    </p>
                  )}
                </div>

                {vaultUnlocked && (
                  <button
                    type="button"
                    onClick={() => void handleLockVault()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] font-semibold cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Lock &amp; Wipe RAM Keys
                  </button>
                )}
              </div>

              {/* At-Rest Encryption Controls when Vault is Unlocked */}
              {vaultMeta && vaultUnlocked && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="p-4 rounded-md border border-[#0f766e]/40 bg-white dark:bg-[#1a1a1a] space-y-2.5">
                    <div className="font-semibold text-[#0f766e] dark:text-[#34d399]">
                      Seal Sensitive Browser Storage At Rest
                    </div>
                    <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                      Encrypts all {inventory.plaintextSensitiveKeys} plaintext sensitive storage keys in place with AES-256-GCM (AAD-bound per key) and immediately zeroes RAM keys.
                    </p>
                    <button
                      type="button"
                      disabled={busy || inventory.plaintextSensitiveKeys === 0}
                      onClick={() => void handleEncryptAtRest()}
                      className="w-full py-2 px-3 rounded-md bg-[#0f766e] text-white font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {busy ? 'Encrypting...' : `Encrypt ${inventory.plaintextSensitiveKeys} Sensitive Key(s) & Lock`}
                    </button>
                  </div>

                  <div className="p-4 rounded-md border border-[#1d4e89]/40 bg-white dark:bg-[#1a1a1a] space-y-2.5">
                    <div className="font-semibold text-[#1d4e89] dark:text-[#60a5fa]">
                      Decrypt &amp; Hydrate Active Workspace
                    </div>
                    <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                      Unseals all {inventory.encryptedKeys} AES-256-GCM encrypted records back into active Telluris workspace modules so you can resume editing.
                    </p>
                    <button
                      type="button"
                      disabled={busy || inventory.encryptedKeys === 0}
                      onClick={() => void handleDecryptAtRest()}
                      className="w-full py-2 px-3 rounded-md bg-[#1d4e89] text-white font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {busy ? 'Decrypting...' : `Decrypt ${inventory.encryptedKeys} Sealed Key(s)`}
                    </button>
                  </div>
                </div>
              )}

              {/* Unlock Existing Vault */}
              {vaultMeta && !vaultUnlocked && (
                <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] space-y-3">
                  <div className="font-semibold">Unlock Quantum Vault</div>
                  <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    Enter your passphrase to unwrap your ML-KEM-1024 secret key and derive the hybrid AES-256-GCM vault key in memory.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="password"
                      value={vaultPassphrase}
                      onChange={(e) => setVaultPassphrase(e.target.value)}
                      placeholder="Enter vault passphrase"
                      autoComplete="current-password"
                      className="flex-1 px-3 py-2 rounded-md border border-[#cfc8bc] dark:border-[#333333] bg-[#f8f5ef] dark:bg-[#111111] text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy || vaultPassphrase.length < 8}
                      onClick={() => void handleUnlockVault()}
                      className="px-4 py-2 rounded-md bg-[#b91c1c] text-white font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {busy ? 'Deriving 600k PBKDF2...' : 'Unlock Vault'}
                    </button>
                  </div>
                </div>
              )}

              {/* Initialize or Rotate Quantum Keys */}
              {(!vaultMeta || vaultUnlocked) && (
                <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] space-y-3">
                  <div className="font-semibold">
                    {vaultMeta ? 'Rotate Post-Quantum Keypair & Passphrase' : 'Create Post-Quantum Vault'}
                  </div>
                  <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    {vaultMeta
                      ? 'Note: Decrypt any at-rest encrypted storage keys before rotating keys, then re-encrypt under the new ML-KEM-1024 keypair.'
                      : 'Private keys are never stored in plaintext. Your passphrase is never saved anywhere — store it safely in a password manager.'}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="password"
                      value={vaultPassphrase}
                      onChange={(e) => setVaultPassphrase(e.target.value)}
                      placeholder="New passphrase (min 12 chars)"
                      autoComplete="new-password"
                      className="px-3 py-2 rounded-md border border-[#cfc8bc] dark:border-[#333333] bg-[#f8f5ef] dark:bg-[#111111] text-xs"
                    />
                    <input
                      type="password"
                      value={vaultPassphraseConfirm}
                      onChange={(e) => setVaultPassphraseConfirm(e.target.value)}
                      placeholder="Confirm passphrase"
                      autoComplete="new-password"
                      className="px-3 py-2 rounded-md border border-[#cfc8bc] dark:border-[#333333] bg-[#f8f5ef] dark:bg-[#111111] text-xs"
                    />
                  </div>

                  {/* Entropy Meter */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span>Strength: {vaultStrength.label}</span>
                      <span>{vaultStrength.entropyBits} bits estimated entropy</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#e8e3dc] dark:bg-[#262626] overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          vaultStrength.score <= 1
                            ? 'bg-[#b91c1c] w-1/4'
                            : vaultStrength.score === 2
                            ? 'bg-[#b45309] w-2/4'
                            : vaultStrength.score === 3
                            ? 'bg-[#1d4e89] w-3/4'
                            : 'bg-[#0f766e] w-full'
                        }`}
                      />
                    </div>
                    <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                      {vaultStrength.guidance}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={
                      busy ||
                      !vaultStrength.meetsMinimum ||
                      vaultPassphrase !== vaultPassphraseConfirm ||
                      (Boolean(vaultMeta) && inventory.encryptedKeys > 0)
                    }
                    onClick={() => void handleInitOrRotateVault()}
                    className="px-4 py-2 rounded-md bg-[#b91c1c] hover:bg-[#991b1b] text-white font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {busy
                      ? 'Generating ML-KEM-1024 & ML-DSA-87 Keys...'
                      : vaultMeta
                      ? 'Rotate ML-KEM-1024 + ML-DSA-87 Keys'
                      : 'Generate Quantum Vault Keys'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: QUANTUM-SEALED BACKUP & RESTORE */}
          {tab === 'backup' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Export Column */}
              <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] space-y-3">
                <div className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0f766e]" />
                  <span>Export Quantum-Sealed Workspace Archive</span>
                </div>
                <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                  Creates a portable <code className="font-mono">.telluris-pqvault.json</code> archive protected by fresh ML-KEM-1024 encapsulation + PBKDF2-SHA-512 (600k) + AES-256-GCM and authenticated with a NIST FIPS 204 ML-DSA-87 signature.
                </p>
                <div className="text-[11px] font-mono text-[#524d46] dark:text-[#a8a298]">
                  PII Redaction: {privacySettings.redactPiiInExports ? 'ACTIVE ([REDACTED-PII])' : 'OFF (Full Records)'}
                </div>
                <input
                  type="password"
                  value={backupPassphrase}
                  onChange={(e) => setBackupPassphrase(e.target.value)}
                  placeholder="Archive encryption passphrase (min 12 chars)"
                  autoComplete="new-password"
                  className="w-full px-3 py-2 rounded-md border border-[#cfc8bc] dark:border-[#333333] bg-[#f8f5ef] dark:bg-[#111111] text-xs"
                />
                <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                  Entropy: {backupStrength.entropyBits} bits ({backupStrength.label})
                </div>
                <button
                  type="button"
                  disabled={busy || !backupStrength.meetsMinimum}
                  onClick={() => void handleExportQuantumBackup()}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-[#0f766e] text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {busy ? 'Sealing with ML-KEM-1024 + ML-DSA-87...' : 'Export Quantum-Sealed Backup'}
                </button>

                <div className="pt-3 border-t border-[#e8e3dc] dark:border-[#262626] space-y-2">
                  <div className="text-[11px] font-semibold">Unencrypted GDPR Portability Export</div>
                  <button
                    type="button"
                    onClick={handleExportStandardGdprJson}
                    className="w-full py-1.5 px-3 rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c] text-[11px] font-medium cursor-pointer"
                  >
                    Export Plaintext GDPR JSON
                  </button>
                </div>
              </div>

              {/* Restore Column */}
              <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] space-y-3">
                <div className="font-semibold flex items-center gap-1.5">
                  <Upload className="w-4 h-4 text-[#1d4e89]" />
                  <span>Verify &amp; Restore Quantum-Sealed Archive</span>
                </div>
                <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                  Verifies SHA-512 integrity and ML-DSA-87 post-quantum signature before decapsulating ML-KEM-1024 and stripping any prototype-pollution payloads.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleSelectArchiveFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2.5 px-3 rounded-md border border-dashed border-[#9a7332] hover:bg-[#f4f1ea] dark:hover:bg-[#1d1d1d] font-mono text-[11px] cursor-pointer"
                >
                  {pendingArchiveName ? `Selected: ${pendingArchiveName}` : 'Choose .telluris-pqvault.json Archive'}
                </button>

                <input
                  type="password"
                  value={restorePassphrase}
                  onChange={(e) => setRestorePassphrase(e.target.value)}
                  placeholder="Enter archive passphrase"
                  autoComplete="current-password"
                  className="w-full px-3 py-2 rounded-md border border-[#cfc8bc] dark:border-[#333333] bg-[#f8f5ef] dark:bg-[#111111] text-xs"
                />

                <button
                  type="button"
                  disabled={busy || !pendingArchiveText || restorePassphrase.length < 8}
                  onClick={() => void handleRestoreQuantumArchive()}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-[#1d4e89] text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" />
                  {busy ? 'Verifying Signature & Decrypting...' : 'Verify Signature & Restore'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: CLOUD DATA & RIGHT TO ERASURE (GDPR ART. 17) */}
          {tab === 'erasure' && (
            <div className="space-y-4">
              {/* Cloud Firestore Section */}
              <div className="p-4 rounded-md border border-[#d6d0c4] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Cloud className="w-4 h-4 text-[#1d4e89]" />
                    <span>Cloud Workspace Data (Firebase Firestore)</span>
                  </div>
                  {isSignedIn && userEmail && (
                    <span className="font-mono text-[11px] text-[#645f57] dark:text-[#9c968d]">
                      {userEmail}
                    </span>
                  )}
                </div>

                {!isFirebaseConfigured ? (
                  <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    Cloud sync is not configured in this deployment. All workspace data resides strictly in your local browser.
                  </p>
                ) : !isSignedIn ? (
                  <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                    You are not currently signed in. Sign in with Google via the Cloud Workspace drawer to inspect, export, or erase cloud-stored dossiers.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {loadingCloud ? (
                      <div className="text-[11px] font-mono text-[#645f57]">Querying owner-scoped Firestore collections...</div>
                    ) : cloudInv ? (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center font-mono">
                        <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#222222]">
                          <div className="text-sm font-bold">{cloudInv.hasProfile ? 1 : 0}</div>
                          <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">Profile Doc</div>
                        </div>
                        <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#222222]">
                          <div className="text-sm font-bold">{cloudInv.hasFirmBranding ? 1 : 0}</div>
                          <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">Branding Doc</div>
                        </div>
                        <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#222222]">
                          <div className="text-sm font-bold">{cloudInv.savedScenarioCount}</div>
                          <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">Saved Scenarios</div>
                        </div>
                        <div className="p-2 rounded bg-[#f4f1ea] dark:bg-[#222222]">
                          <div className="text-sm font-bold">{cloudInv.siteTimelineCount}</div>
                          <div className="text-[10px] text-[#645f57] dark:text-[#9c968d]">Site Timelines</div>
                        </div>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleExportCloudData()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#1d4e89] font-medium cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export All Cloud Records (JSON)
                      </button>
                    </div>

                    <div className="pt-3 border-t border-[#e8e3dc] dark:border-[#262626] space-y-2">
                      <div className="text-[11px] font-semibold text-[#b91c1c] dark:text-[#f87171]">
                        Permanent Cloud Erasure (GDPR Art. 17)
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={cloudEraseInput}
                          onChange={(e) => setCloudEraseInput(e.target.value)}
                          placeholder='Type "ERASE CLOUD" to confirm'
                          className="flex-1 px-3 py-1.5 rounded-md border border-[#b91c1c]/40 bg-[#f8f5ef] dark:bg-[#111111] font-mono text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy || cloudEraseInput.trim().toUpperCase() !== 'ERASE CLOUD'}
                          onClick={() => void handleEraseCloudData()}
                          className="px-3.5 py-1.5 rounded-md bg-[#b91c1c] text-white font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Erase All Cloud Data
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Complete Local Wipe */}
              <div className="p-4 rounded-md border border-[#b91c1c]/40 bg-white dark:bg-[#1a1a1a] space-y-3">
                <div className="font-semibold text-[#b91c1c] dark:text-[#f87171] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Full Local Browser Wipe (Irreversible)</span>
                </div>
                <p className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                  Zeroes all in-memory cryptographic keys and deletes every Telluris site dataset, custom jurisdiction, snapshot, field log, agency audit comment, timeline, branding config, and vault key envelope from this browser.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={localEraseInput}
                    onChange={(e) => setLocalEraseInput(e.target.value)}
                    placeholder='Type "ERASE LOCAL" to confirm'
                    className="flex-1 px-3 py-1.5 rounded-md border border-[#b91c1c]/40 bg-[#f8f5ef] dark:bg-[#111111] font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={localEraseInput.trim().toUpperCase() !== 'ERASE LOCAL'}
                    onClick={() => void handleEraseLocalData()}
                    className="px-3.5 py-1.5 rounded-md bg-[#b91c1c] text-white font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Wipe All Local Data
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#cfc8bc] dark:border-[#262626] bg-[#f4f1ea] dark:bg-[#181818] flex flex-wrap items-center justify-between gap-3 text-[11px]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenPrivacyCenter('quantum_shield');
            }}
            className="inline-flex items-center gap-1.5 text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white font-medium cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e]" />
            Open Privacy &amp; Quantum Shield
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
  );
};

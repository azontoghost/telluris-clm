import { initializeApp, FirebaseApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BenchmarkSiteId, JurisdictionId } from '../data/benchmarks';
import { ActiveModuleId, NarrativePresetId } from '../utils/reproducibility';
import { loadPrivacySettings } from '../utils/privacyStore';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: env.VITE_FIREBASE_APP_ID ?? '',
  firestoreDatabaseId: env.VITE_FIREBASE_DATABASE_ID ?? '(default)',
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let app: FirebaseApp | null = null;
export let db: Firestore | null = null;
export let auth: Auth | null = null;
const googleProvider = isFirebaseConfigured ? new GoogleAuthProvider() : null;

if (isFirebaseConfigured) {
  try {
    app = initializeApp(firebaseConfig);
    db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
    auth = getAuth(app);
  } catch (err) {
    console.warn('Firebase initialization skipped:', err);
    app = null;
    db = null;
    auth = null;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function onAuthStateChanged(
  authInstance: Auth | null,
  callback: (user: User | null) => void
): () => void {
  if (!authInstance) {
    callback(null);
    return () => {};
  }
  return firebaseOnAuthStateChanged(authInstance, callback);
}

export type { User };

export async function signInWithGoogle(): Promise<User> {
  if (!auth || !googleProvider) {
    throw new Error(
      'Cloud workspace is not configured. Provide VITE_FIREBASE_* environment variables to enable cloud sync.'
    );
  }
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutWorkspace(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export const BLUEPRINT_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_\-]+$/,
  displayNameMax: 80,
  titleMax: 120,
  notesMax: 600,
  presetIdMax: 40,
  receiptPattern: /^sha256:[a-f0-9]+$/,
};

export interface SavedScenarioDoc {
  id: string;
  ownerId: string;
  title: string;
  notes: string;
  siteId: BenchmarkSiteId;
  jurisdictionId: JurisdictionId;
  moduleId: ActiveModuleId;
  presetId: NarrativePresetId;
  receipt: string;
  status: 'active' | 'archived';
  directCost: number;
  cvar95: number;
  savingsPct: number;
  postAtt: number;
  medianArrivalYr: number;
  evsiNetValue: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserWorkspaceProfile {
  ownerId: string;
  displayName: string;
  preferredPersona: 'research' | 'executive';
  preferredTheme: 'dark' | 'cream';
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, BLUEPRINT_LIMITS.idMaxLength);
  return cleaned.length > 0 ? cleaned : `sc_${Date.now()}`;
}

export async function upsertUserWorkspaceProfile(params: {
  displayName: string;
  preferredPersona: 'research' | 'executive';
  preferredTheme: 'dark' | 'cream';
}): Promise<void> {
  if (!db || !auth || loadPrivacySettings().strictlyLocalOnly) return;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = sanitizeId(user.uid);
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const safeName = (params.displayName.trim() || 'Researcher').slice(
    0,
    BLUEPRINT_LIMITS.displayNameMax
  );
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        displayName: safeName,
        preferredPersona: params.preferredPersona,
        preferredTheme: params.preferredTheme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: safeName,
        preferredPersona: params.preferredPersona,
        preferredTheme: params.preferredTheme,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserWorkspaceProfile(): Promise<UserWorkspaceProfile | null> {
  if (!db || !auth) return null;
  const user = auth.currentUser;
  if (!user) return null;
  const uid = sanitizeId(user.uid);
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ownerId: String(d.ownerId),
      displayName: String(d.displayName),
      preferredPersona: d.preferredPersona === 'executive' ? 'executive' : 'research',
      preferredTheme: d.preferredTheme === 'cream' ? 'cream' : 'dark',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listSavedScenarios(): Promise<SavedScenarioDoc[]> {
  if (!db || !auth) return [];
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'saved_scenarios';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(40));
    const snap = await getDocs(q);
    const items: SavedScenarioDoc[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const createdAtMs =
        d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
      const updatedAtMs =
        d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : createdAtMs;
      return {
        id: docSnap.id,
        ownerId: String(d.ownerId),
        title: String(d.title),
        notes: String(d.notes ?? ''),
        siteId: d.siteId as BenchmarkSiteId,
        jurisdictionId: d.jurisdictionId as JurisdictionId,
        moduleId: d.moduleId as ActiveModuleId,
        presetId: d.presetId as NarrativePresetId,
        receipt: String(d.receipt),
        status: d.status === 'archived' ? 'archived' : 'active',
        directCost: Number(d.directCost ?? 0),
        cvar95: Number(d.cvar95 ?? 0),
        savingsPct: Number(d.savingsPct ?? 0),
        postAtt: Number(d.postAtt ?? 0),
        medianArrivalYr: Number(d.medianArrivalYr ?? -1),
        evsiNetValue: Number(d.evsiNetValue ?? 0),
        createdAtMs,
        updatedAtMs,
      };
    });
    return items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSavedScenario(input: {
  title: string;
  notes: string;
  siteId: BenchmarkSiteId;
  jurisdictionId: JurisdictionId;
  moduleId: ActiveModuleId;
  presetId: NarrativePresetId;
  receipt: string;
  directCost: number;
  cvar95: number;
  savingsPct: number;
  postAtt: number;
  medianArrivalYr: number;
  evsiNetValue: number;
}): Promise<SavedScenarioDoc> {
  if (!db || !auth) {
    throw new Error('Cloud workspace is offline.');
  }
  if (loadPrivacySettings().strictlyLocalOnly) {
    throw new Error('Strictly Local-Only privacy mode is enabled. Disable it in Privacy Center to save to cloud.');
  }
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Google sign-in is required to save cloud scenarios.');
  }
  const uid = sanitizeId(user.uid);
  const scenarioId = sanitizeId(`sc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const safeTitle = (input.title.trim() || 'Untitled Scenario').slice(0, BLUEPRINT_LIMITS.titleMax);
  const safeNotes = input.notes.trim().slice(0, BLUEPRINT_LIMITS.notesMax);
  const safePreset = sanitizeId(input.presetId).slice(0, BLUEPRINT_LIMITS.presetIdMax);
  const safeReceipt = BLUEPRINT_LIMITS.receiptPattern.test(input.receipt)
    ? input.receipt
    : 'sha256:0000000000000000';

  const path = `saved_scenarios/${scenarioId}`;
  try {
    await setDoc(doc(db, 'saved_scenarios', scenarioId), {
      ownerId: uid,
      title: safeTitle,
      notes: safeNotes,
      siteId: input.siteId,
      jurisdictionId: input.jurisdictionId,
      moduleId: input.moduleId,
      presetId: safePreset,
      receipt: safeReceipt,
      status: 'active',
      directCost: Number.isFinite(input.directCost) ? input.directCost : 0,
      cvar95: Number.isFinite(input.cvar95) ? input.cvar95 : 0,
      savingsPct: Number.isFinite(input.savingsPct) ? input.savingsPct : 0,
      postAtt: Number.isFinite(input.postAtt) ? input.postAtt : 0,
      medianArrivalYr: Number.isFinite(input.medianArrivalYr) ? input.medianArrivalYr : -1,
      evsiNetValue: Number.isFinite(input.evsiNetValue) ? input.evsiNetValue : 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      id: scenarioId,
      ownerId: uid,
      title: safeTitle,
      notes: safeNotes,
      siteId: input.siteId,
      jurisdictionId: input.jurisdictionId,
      moduleId: input.moduleId,
      presetId: safePreset as NarrativePresetId,
      receipt: safeReceipt,
      status: 'active',
      directCost: input.directCost,
      cvar95: input.cvar95,
      savingsPct: input.savingsPct,
      postAtt: input.postAtt,
      medianArrivalYr: input.medianArrivalYr,
      evsiNetValue: input.evsiNetValue,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function archiveSavedScenario(scenarioId: string): Promise<void> {
  if (!db) return;
  const safeId = sanitizeId(scenarioId);
  const path = `saved_scenarios/${safeId}`;
  try {
    await updateDoc(doc(db, 'saved_scenarios', safeId), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavedScenario(scenarioId: string): Promise<void> {
  if (!db) return;
  const safeId = sanitizeId(scenarioId);
  const path = `saved_scenarios/${safeId}`;
  try {
    await deleteDoc(doc(db, 'saved_scenarios', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CloudFirmBrandingPayload {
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

export async function saveFirmBrandingToCloud(
  config: CloudFirmBrandingPayload
): Promise<boolean> {
  if (!db || !auth || loadPrivacySettings().strictlyLocalOnly) return false;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const uid = sanitizeId(user.uid);
  const path = `firm_branding/${uid}`;
  try {
    await setDoc(doc(db, 'firm_branding', uid), {
      ownerId: uid,
      firmName: config.firmName.trim().slice(0, 120) || 'Telluris Environmental Advisory',
      projectRef: config.projectRef.trim().slice(0, 60) || 'PRJ-TELLURIS',
      reviewerName: config.reviewerName.trim().slice(0, 100),
      accreditationId: config.accreditationId.trim().slice(0, 60),
      brandAccent: /^#[0-9a-fA-F]{6}$/.test(config.brandAccent) ? config.brandAccent : '#9f1d35',
      confidentialityLevel: config.confidentialityLevel,
      watermarkEnabled: Boolean(config.watermarkEnabled),
      customWatermarkText: config.customWatermarkText.trim().slice(0, 100),
      watermarkOpacity: Math.max(0.05, Math.min(0.3, Number(config.watermarkOpacity) || 0.11)),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadFirmBrandingFromCloud(): Promise<CloudFirmBrandingPayload | null> {
  if (!db || !auth) return null;
  const user = auth.currentUser;
  if (!user) return null;
  const uid = sanitizeId(user.uid);
  const path = `firm_branding/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'firm_branding', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    const lvl = d.confidentialityLevel;
    return {
      firmName: String(d.firmName ?? 'Telluris Environmental Advisory'),
      projectRef: String(d.projectRef ?? ''),
      reviewerName: String(d.reviewerName ?? ''),
      accreditationId: String(d.accreditationId ?? ''),
      brandAccent: String(d.brandAccent ?? '#9f1d35'),
      confidentialityLevel:
        lvl === 'public' || lvl === 'internal' || lvl === 'strictly_confidential'
          ? lvl
          : 'confidential',
      watermarkEnabled: Boolean(d.watermarkEnabled ?? true),
      customWatermarkText: String(d.customWatermarkText ?? ''),
      watermarkOpacity: Number(d.watermarkOpacity ?? 0.11),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncSiteTimelineToCloud(
  siteId: BenchmarkSiteId,
  roundsJson: string,
  roundCount: number
): Promise<boolean> {
  if (!db || !auth || loadPrivacySettings().strictlyLocalOnly) return false;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const uid = sanitizeId(user.uid);
  const docId = sanitizeId(`${uid}_${siteId}`);
  const path = `site_timelines/${docId}`;
  try {
    await setDoc(doc(db, 'site_timelines', docId), {
      ownerId: uid,
      siteId,
      roundCount: Math.max(0, Math.min(60, Math.round(roundCount))),
      roundsJson: roundsJson.slice(0, 48000),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSiteTimelineFromCloud(
  siteId: BenchmarkSiteId
): Promise<string | null> {
  if (!db || !auth) return null;
  const user = auth.currentUser;
  if (!user) return null;
  const uid = sanitizeId(user.uid);
  const docId = sanitizeId(`${uid}_${siteId}`);
  const path = `site_timelines/${docId}`;
  try {
    const snap = await getDoc(doc(db, 'site_timelines', docId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return typeof d.roundsJson === 'string' ? d.roundsJson : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface CloudDataInventorySummary {
  signedIn: boolean;
  emailVerified: boolean;
  hasProfile: boolean;
  hasFirmBranding: boolean;
  savedScenarioCount: number;
  siteTimelineCount: number;
}

export async function getUserCloudDataInventory(): Promise<CloudDataInventorySummary> {
  if (!db || !auth || !auth.currentUser) {
    return {
      signedIn: false,
      emailVerified: false,
      hasProfile: false,
      hasFirmBranding: false,
      savedScenarioCount: 0,
      siteTimelineCount: 0,
    };
  }
  const user = auth.currentUser;
  const uid = sanitizeId(user.uid);
  const [profileSnap, brandingSnap, scenariosSnap, timelinesSnap] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDoc(doc(db, 'firm_branding', uid)),
    getDocs(query(collection(db, 'saved_scenarios'), where('ownerId', '==', uid), limit(100))),
    getDocs(query(collection(db, 'site_timelines'), where('ownerId', '==', uid), limit(50))),
  ]);

  return {
    signedIn: true,
    emailVerified: Boolean(user.emailVerified),
    hasProfile: profileSnap.exists(),
    hasFirmBranding: brandingSnap.exists(),
    savedScenarioCount: scenariosSnap.size,
    siteTimelineCount: timelinesSnap.size,
  };
}

export async function exportAllUserCloudData(): Promise<Record<string, unknown>> {
  if (!db || !auth || !auth.currentUser) {
    throw new Error('Sign in with Google to export cloud workspace data.');
  }
  const user = auth.currentUser;
  const uid = sanitizeId(user.uid);
  const [profileSnap, brandingSnap, scenariosSnap, timelinesSnap] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDoc(doc(db, 'firm_branding', uid)),
    getDocs(query(collection(db, 'saved_scenarios'), where('ownerId', '==', uid), limit(100))),
    getDocs(query(collection(db, 'site_timelines'), where('ownerId', '==', uid), limit(50))),
  ]);

  return {
    exportedAtIso: new Date().toISOString(),
    accountUid: uid,
    profile: profileSnap.exists() ? profileSnap.data() : null,
    firmBranding: brandingSnap.exists() ? brandingSnap.data() : null,
    savedScenarios: scenariosSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    siteTimelines: timelinesSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  };
}

export async function deleteAllUserCloudData(): Promise<{
  deletedDocs: number;
}> {
  if (!db || !auth || !auth.currentUser) {
    throw new Error('Sign in with a verified account to erase cloud data.');
  }
  const user = auth.currentUser;
  if (!user.emailVerified) {
    throw new Error('Verified email required by Firestore security rules for deletion.');
  }
  const uid = sanitizeId(user.uid);
  let deletedDocs = 0;

  const scenariosSnap = await getDocs(
    query(collection(db, 'saved_scenarios'), where('ownerId', '==', uid), limit(100))
  );
  for (const s of scenariosSnap.docs) {
    await deleteDoc(doc(db, 'saved_scenarios', s.id));
    deletedDocs += 1;
  }

  const timelinesSnap = await getDocs(
    query(collection(db, 'site_timelines'), where('ownerId', '==', uid), limit(50))
  );
  for (const t of timelinesSnap.docs) {
    await deleteDoc(doc(db, 'site_timelines', t.id));
    deletedDocs += 1;
  }

  const brandingSnap = await getDoc(doc(db, 'firm_branding', uid));
  if (brandingSnap.exists()) {
    await deleteDoc(doc(db, 'firm_branding', uid));
    deletedDocs += 1;
  }

  const profileSnap = await getDoc(doc(db, 'users', uid));
  if (profileSnap.exists()) {
    await deleteDoc(doc(db, 'users', uid));
    deletedDocs += 1;
  }

  return { deletedDocs };
}


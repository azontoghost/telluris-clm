/**
 * Telluris CLM Firestore Security Rules Specification & Dirty Dozen Verification Matrix
 * Documents the 12 adversarial payloads tested against DRAFT_firestore.rules / firestore.rules.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED';
  blockingGate: string;
}

export const DIRTY_DOZEN_SECURITY_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated scenario create',
    operation: 'create',
    path: '/saved_scenarios/sc_01',
    expected: 'PERMISSION_DENIED',
    blockingGate: 'isVerifiedUser() requires request.auth != null',
  },
  {
    id: 2,
    name: 'Unverified email spoof',
    operation: 'create',
    path: '/saved_scenarios/sc_02',
    expected: 'PERMISSION_DENIED',
    blockingGate: 'request.auth.token.email_verified == true',
  },
  {
    id: 3,
    name: 'Owner UID spoofing on create',
    operation: 'create',
    path: '/saved_scenarios/sc_03',
    expected: 'PERMISSION_DENIED',
    blockingGate: 'isValidSavedScenario: data.ownerId == request.auth.uid',
  },
  {
    id: 4,
    name: 'Shadow/ghost field injection (isAdmin: true)',
    operation: 'create',
    path: '/saved_scenarios/sc_04',
    expected: 'PERMISSION_DENIED',
    blockingGate: 'data.keys().hasOnly([...]) rejects unknown keys',
  },
  {
    id: 5,
    name: 'Path ID poisoning (>128 chars or illegal symbols)',
    operation: 'create',
    path: '/saved_scenarios/bad..id',
    expected: 'PERMISSION_DENIED',
    blockingGate: 'isValidId(scenarioId) enforces size <= 128 and ^[a-zA-Z0-9_\\-]+$',
  },
  {
    id: 6,
    name: 'Notes / title resource exhaustion (>600 / >120 chars)',
    operation: 'create',
    path: '/saved_scenarios/sc_06',
    expected: 'PERMISSION_DENIED',
    blockingGate: 'data.notes.size() <= 600 && data.title.size() <= 120',
  },
  {
    id: 7,
    name: 'Malformed SHA-256 receipt pattern',
    operation: 'create',
    path: '/saved_scenarios/sc_07',
    expected: 'PERMISSION_DENIED',
    blockingGate: "data.receipt.matches('^sha256:[a-f0-9]+$')",
  },
  {
    id: 8,
    name: 'Client-forged createdAt timestamp',
    operation: 'create',
    path: '/saved_scenarios/sc_08',
    expected: 'PERMISSION_DENIED',
    blockingGate: 'incoming().createdAt == request.time',
  },
  {
    id: 9,
    name: 'Immortal field mutation (ownerId / receipt)',
    operation: 'update',
    path: '/saved_scenarios/sc_09',
    expected: 'PERMISSION_DENIED',
    blockingGate: 'affectedKeys().hasOnly([title, notes, updatedAt]) + equality checks',
  },
  {
    id: 10,
    name: 'Terminal archived state bypass',
    operation: 'update',
    path: '/saved_scenarios/sc_10',
    expected: 'PERMISSION_DENIED',
    blockingGate: "existing().status != 'archived'",
  },
  {
    id: 11,
    name: 'Cross-owner get / unscoped collection list scraping',
    operation: 'list',
    path: '/saved_scenarios',
    expected: 'PERMISSION_DENIED',
    blockingGate: 'allow list: if isSignedIn() && resource.data.ownerId == request.auth.uid',
  },
  {
    id: 12,
    name: 'Value type poisoning on allowlisted update key',
    operation: 'update',
    path: '/saved_scenarios/sc_12',
    expected: 'PERMISSION_DENIED',
    blockingGate: 'isValidSavedScenario(incoming()) wraps entire update block',
  },
];

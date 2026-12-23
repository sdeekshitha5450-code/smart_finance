/**
 * Security Rules Specification Verification Matrix for firestore.rules
 * Documents the 12 adversarial payloads from security_spec.md and maps each
 * to the exact Firestore security rule condition that enforces PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated user profile read',
    operation: 'get',
    path: '/users/uid1',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isSignedIn() && isVerifiedUser() && isOwner(userId)',
  },
  {
    id: 2,
    name: 'Unauthenticated user profile write',
    operation: 'create',
    path: '/users/uid1',
    payload: { uid: 'uid1', displayName: 'Attacker' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isSignedIn() && isVerifiedUser() && isOwner(userId)',
  },
  {
    id: 3,
    name: 'Cross-user profile read',
    operation: 'get',
    path: '/users/uid2',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwner(userId) enforces request.auth.uid == userId',
  },
  {
    id: 4,
    name: 'Cross-user PII read',
    operation: 'get',
    path: '/users/uid2/private/info',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwner(userId) on /users/{userId}/private/info',
  },
  {
    id: 5,
    name: 'Unverified email write',
    operation: 'create',
    path: '/users/uid1',
    payload: { uid: 'uid1', displayName: 'Unverified' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    id: 6,
    name: 'UID spoofing inside payload',
    operation: 'create',
    path: '/users/uid1',
    payload: { uid: 'uid2', displayName: 'Spoof' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidUserPublicProfile enforces data.uid == request.auth.uid && data.uid == userId',
  },
  {
    id: 7,
    name: 'Shadow field injection on create (isAdmin)',
    operation: 'create',
    path: '/users/uid1',
    payload: { uid: 'uid1', displayName: 'User', isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "data.keys().hasOnly(['uid', 'displayName', 'photoUrl', 'createdAt', 'updatedAt'])",
  },
  {
    id: 8,
    name: 'Shadow field injection on update (role)',
    operation: 'update',
    path: '/users/uid1',
    payload: { role: 'admin' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "incoming().diff(existing()).affectedKeys().hasOnly(['displayName', 'photoUrl', 'updatedAt'])",
  },
  {
    id: 9,
    name: 'Path variable poisoning',
    operation: 'get',
    path: '/users/bad$id!',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "isValidId(userId) enforces id.matches('^[a-zA-Z0-9_\\\\-]+$')",
  },
  {
    id: 10,
    name: 'Oversized displayName / photoUrl payload',
    operation: 'create',
    path: '/users/uid1',
    payload: { uid: 'uid1', displayName: 'x'.repeat(250), photoUrl: 'https://x.com/' + 'a'.repeat(600) },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'data.displayName.size() <= 100 && data.photoUrl.size() <= 500',
  },
  {
    id: 11,
    name: 'Immutable createdAt / uid mutation on update',
    operation: 'update',
    path: '/users/uid1',
    payload: { uid: 'other', createdAt: '1999-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().uid == existing().uid && incoming().createdAt == existing().createdAt',
  },
  {
    id: 12,
    name: 'Collection-wide user list scraping',
    operation: 'list',
    path: '/users',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'allow list: if false',
  },
];

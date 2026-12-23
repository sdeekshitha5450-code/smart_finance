# Security Specification — HomeFinance Guide Firebase Integration

## 1. Data Invariants
1. Every document under `/users/{userId}` and `/users/{userId}/private/info` belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. PII (`email`) is isolated inside `/users/{userId}/private/info` and is never exposed to other users or list queries.
3. No client may create, update, or delete `/test/connection`; it is a read-only startup connectivity check.
4. No client may inject extra/shadow fields (e.g., `isAdmin`, `role`, `isVerified`) or exceed strict field length boundaries (`displayName <= 100`, `photoUrl <= 500`, `email <= 160`).
5. `uid` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must match `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read of `/users/uid1`**: `auth = null` -> DENIED.
2. **Unauthenticated write to `/users/uid1`**: `auth = null` -> DENIED.
3. **Cross-user read of `/users/uid2`**: `auth = { uid: 'uid1', token: { email_verified: true } }` -> DENIED.
4. **Cross-user PII read of `/users/uid2/private/info`**: `auth = { uid: 'uid1', token: { email_verified: true } }` -> DENIED.
5. **Unverified email write to `/users/uid1`**: `auth = { uid: 'uid1', token: { email_verified: false } }` -> DENIED.
6. **Identity spoofing (`uid` mismatch)**: `create /users/uid1` with `{ uid: 'uid2', ... }` -> DENIED.
7. **Shadow field injection (`isAdmin: true`)**: `create /users/uid1` with `{ uid: 'uid1', displayName: 'A', isAdmin: true, ... }` -> DENIED.
8. **Shadow update injection**: `update /users/uid1` adding `role: 'admin'` -> DENIED.
9. **Path variable poisoning**: `get /users/bad$id!` -> DENIED (`isValidId` rejects non-alphanumeric/`_`/`-`).
10. **String size exhaustion ("Denial of Wallet")**: `create /users/uid1` with `displayName` of 500 chars (> 100) or `photoUrl` of 2000 chars (> 500) -> DENIED.
11. **Immutable `createdAt` / `uid` tampering on update**: `update /users/uid1` changing `createdAt` or `uid` -> DENIED.
12. **Collection-wide list scraping (`list /users`)**: `list /users` -> DENIED (explicit `allow list: if false`).

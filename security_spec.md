# Security Specification — Bitácora Privado IM

## 1. Data Invariants
1. Every document across `/users/{userId}`, `/users/{userId}/studySessions/{sessionId}`, `/users/{userId}/jobLogs/{jobLogId}`, and `/users/{userId}/customCourses/{courseId}` is strictly private to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Master Gate: No subcollection document (`studySessions`, `jobLogs`, `customCourses`) can be created or updated unless the parent `/users/{userId}` document exists (or is created atomically in the same batch via `existsAfter`) and belongs to `request.auth.uid`.
3. Schema & Size Integrity: Every string field enforces strict `.size()` bounds matching `firebase-blueprint.json`; `area` is strictly allowlisted to the 3 Mechanical Engineering exam areas; `date` strictly matches `^\d{4}-\d{2}-\d{2}$`; all IDs strictly match `^[a-zA-Z0-9_\-]+$` with max length 128.
4. Immutability & Temporal Integrity: `uid` and `createdAt` are immutable after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. Zero Shadow Fields: Every create checks `hasAll` + `hasOnly`, and every update explicitly allowlists mutable keys via `affectedKeys().hasOnly(...)` wrapped by `isValid[Entity]`.
6. Secure List Queries: Every `allow list` verifies `isVerifiedOwner(userId) && resource.data.uid == request.auth.uid` without `get()` or `exists()` lookups.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: `auth = null` attempting `get` or `create` on `/users/u1/studySessions/s1`.
2. **Unverified Email Write**: `auth = { uid: 'u1', token: { email_verified: false } }` attempting to create a study session.
3. **Cross-Tenant Read**: `auth = { uid: 'u2', token: { email_verified: true } }` attempting `get` or `list` on `/users/u1/studySessions`.
4. **Identity Spoofing on Create**: `u1` creating `/users/u1/studySessions/s1` with `{ uid: 'u2', ... }`.
5. **Orphaned Subcollection Write**: `u1` creating `/users/u1/studySessions/s1` when `/users/u1` does not exist and is not created in the same batch.
6. **Shadow / Ghost Field Injection**: `u1` creating or updating a `studySession` with an extra key `{ isAdmin: true }`.
7. **ID Poisoning**: `u1` creating `/users/u1/studySessions/bad..id$hack` or a 200-character ID.
8. **Invalid Area Enum**: `u1` creating a `studySession` with `{ area: 'Historia del Arte' }`.
9. **Out-of-Bounds / Negative Metrics**: `u1` creating a `studySession` with `{ studyHours: 48 }` or `{ soloExercises: -5 }` or `{ sessionNumber: 0 }`.
10. **String Overflow (Denial of Wallet)**: `u1` creating a `studySession` with a 10,000-character `notes` string.
11. **Timestamp Forgery / Immutable Tampering**: `u1` updating a `studySession` while changing `createdAt` or `uid`, or setting `updatedAt` to a client-forged past timestamp instead of `request.time`.
12. **Value Poisoning on Update**: `u1` updating `studyHours` to a string `"5"` or `notes` to a boolean `true` on an existing document.

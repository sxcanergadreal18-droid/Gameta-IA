# Gameta Firestore Security Specification

## 1. Data Invariants
- Every document in `users/{userId}` can only be read or written by the authenticated, email-verified user whose `request.auth.uid == userId`.
- Every document in `creations/{creationId}`, `keepNotes/{noteId}`, and `nodeTelemetry/{logId}` must declare `ownerId == request.auth.uid` on create and never change `ownerId` or `createdAt` on update.
- Every document ID path parameter must match `^[a-zA-Z0-9_-]+$` and be at most 128 characters.
- Every string field has strict `.size()` bounds matching `firebase-blueprint.json`, and every write validates exact allowed keys via `keys().hasAll(...) && keys().hasOnly(...)`.
- Server timestamps (`request.time`) are strictly enforced on `createdAt` and `updatedAt`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated read/write** on `/creations/c1` (`request.auth == null`) -> `PERMISSION_DENIED`.
2. **Unverified email write** (`email_verified == false`) on `/keepNotes/n1` -> `PERMISSION_DENIED`.
3. **ID poisoning** on `/creations/` with 500-char ID or invalid characters `bad/id$1` -> `PERMISSION_DENIED`.
4. **Identity spoofing** creating `/creations/c2` with `ownerId: "victim_uid"` -> `PERMISSION_DENIED`.
5. **Shadow field injection** creating `/keepNotes/n2` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Client timestamp forgery** creating `/creations/c3` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
7. **Immutable field tampering** updating `/creations/c1` to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
8. **Cross-user PII read** (`get` on `/users/other_uid`) -> `PERMISSION_DENIED`.
9. **Blanket collection list** (`list` on `/creations` without `where('ownerId', '==', uid)`) -> `PERMISSION_DENIED`.
10. **Payload exhaustion** creating `/creations/c4` with `prompt` > 4000 chars -> `PERMISSION_DENIED`.
11. **Value type poisoning** updating `/keepNotes/n1` with `pinned: "yes"` (non-boolean) -> `PERMISSION_DENIED`.
12. **Telemetry mutation** updating or deleting `/nodeTelemetry/t1` if immutable or owned by another user -> `PERMISSION_DENIED`.

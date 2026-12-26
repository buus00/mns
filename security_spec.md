# MNS Digital Notice Board — Security Specification

## 1. Data Invariants
- Public TV kiosk displays need unauthenticated `get` and `list` access strictly to non-PII notice board collections: `board_meta`, `announcements`, `events`, `soldiers`, and `weekly_photos`.
- The `admins` collection holds PII (`email`) and MUST restrict `get` to the owner UID or root admin, deny blanket `list` to non-admins, and restrict all writes to the verified root admin (`taqwatraveller@gmail.com` with `email_verified == true`).
- Every write to `board_meta`, `announcements`, `events`, `soldiers`, and `weekly_photos` MUST require a verified signed-in administrator (`isAdmin()`).
- All single-document operations (`get`, `create`, `update`, `delete`) validate document IDs using `isValidId()` (`^[a-zA-Z0-9_\-]+$`, length `<= 128`).
- Every string field enforces explicit `.size()` boundaries matching `firebase-blueprint.json`.
- `createdAt` and `ownerId` / `addedByUid` are immutable after creation, and `createdAt` / `updatedAt` MUST match `request.time`.
- No document accepts shadow/ghost fields (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write (`events`)**: Anonymous TV viewer tries to create an event -> `PERMISSION_DENIED`.
2. **Non-Admin Signed-In Write (`announcements`)**: Regular Google user not in `/admins` tries to delete a notice -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof (`board_meta/main`)**: Token has `email: 'taqwatraveller@gmail.com'` with `email_verified: false` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection (`announcements`)**: Admin sends `{ title: 'Test', tone: 'green', isVerified: true, ... }` -> `PERMISSION_DENIED`.
5. **Invalid Rank Enum (`soldiers`)**: Admin sends `{ rank: 'Generalissimo', ... }` outside the 7 official ranks -> `PERMISSION_DENIED`.
6. **ID Poisoning (`events`)**: Write targets a 200-character document ID containing spaces or `$` -> `PERMISSION_DENIED`.
7. **Owner Spoofing (`weekly_photos`)**: Admin creates a photo with `ownerId: 'other-uid'` -> `PERMISSION_DENIED`.
8. **Timestamp Forgery (`events`)**: Admin passes a client timestamp `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
9. **Immutable Field Mutation (`soldiers`)**: Update changes `createdAt` or `ownerId` -> `PERMISSION_DENIED`.
10. **Oversized Image String (`weekly_photos`)**: Upload passes a `dataUrl` exceeding `350000` chars (Denial-of-Wallet / 1 MB guard) -> `PERMISSION_DENIED`.
11. **Malformed Event Date (`events`)**: Date field is `"tomorrow"` instead of `^\d{4}-\d{2}-\d{2}$` -> `PERMISSION_DENIED`.
12. **Self-Assigned Admin Escalation (`admins`)**: Regular signed-in user tries to write `/admins/{theirUid}` -> `PERMISSION_DENIED`.

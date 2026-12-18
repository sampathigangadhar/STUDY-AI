# StudyAI Security Specification

## 1. Data Invariants
1. Every document in `/users/{userId}` and its subcollections (`materials`, `summaries`, `flashcards`, `quizzes`, `schedules`) is strictly owned by `request.auth.uid == userId`, with `request.auth.token.email_verified == true`.
2. PII (`email`, `displayName`, `photoURL`) in `/users/{userId}` is strictly isolated to the authenticated owner (`get`, `create`, `update`). No blanket reads or public list queries are permitted.
3. Subcollection documents (`summaries`, `flashcards`, `quizzes`) cannot be created without an existing parent `StudyMaterial` document at `/users/{userId}/materials/{materialId}` (`exists(...)`).
4. Every write is validated by a dedicated `isValid[Entity]()` function enforcing exact allowed/required keys, string/list size bounds, enum values, `ownerId == request.auth.uid`, and server timestamps (`request.time`).
5. `ownerId`, `uid`, and `createdAt` are immutable across updates; updates enforce `affectedKeys().hasOnly(...)` action allowlists.
6. All single-document operations validate document IDs using `isValidId()` (`^[a-zA-Z0-9_\\-]+$`, max 128 chars).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read**: `get(/users/alice/materials/mat_1)` with `auth = null`.
2. **Unverified email write**: `create(/users/alice/materials/mat_1)` with `auth.token.email_verified = false`.
3. **Cross-tenant PII read**: `get(/users/alice)` signed in as `bob`.
4. **Cross-tenant list scrape**: `list(/users/alice/quizzes)` signed in as `bob`.
5. **Identity spoofing**: `create(/users/alice/materials/mat_1)` signed in as `alice` with `ownerId: "bob"`.
6. **Shadow / Ghost field injection**: `create(/users/alice/materials/mat_1)` including extra field `isAdmin: true`.
7. **Orphaned summary creation**: `create(/users/alice/summaries/sum_1)` referencing non-existent `materialId: "missing_mat"`.
8. **ID poisoning**: `create(/users/alice/materials/invalid id with spaces and 200 chars...)`.
9. **Resource exhaustion (Denial of Wallet)**: `create(/users/alice/materials/mat_1)` with `content` > 120,000 characters or `title` > 160 characters.
10. **Client-forged timestamp**: `create(/users/alice/materials/mat_1)` with `createdAt` != `request.time`.
11. **Immutable owner mutation**: `update(/users/alice/flashcards/fc_1)` changing `ownerId` or `createdAt`.
12. **Type/Enum poisoning on update**: `update(/users/alice/flashcards/fc_1)` setting `masteryStatus: "hacked_status"`.

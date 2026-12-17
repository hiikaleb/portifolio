# Security Specification — hi_kaleb Firestore

## 1. Data Invariants
1. **Default Deny**: Every path not explicitly matched under `/databases/{database}/documents` MUST be denied (`allow read, write: if false`).
2. **Google Owner Admin Exclusivity (`isAdmin()`)**: Only the owner authenticated via **Google Sign-In** with verified email `adsonkalebe@gmail.com` (`request.auth.token.firebase.sign_in_provider == 'google.com' && request.auth.token.email.lower() == 'adsonkalebe@gmail.com' && request.auth.token.email_verified == true`) is authorized as administrator. Password logins, unverified claims, and client profile flags are never trusted.
3. **Admin Collection Isolation**: Authenticated users can `get` ONLY their own document `admins/{request.auth.uid}`. `list`, `create`, `update`, and `delete` on `/admins/{adminId}` are strictly restricted to `isAdmin()`.
4. **User Privacy & Admin Overview (`users/{userId}`)**: Each authenticated owner can `get`, `create`, and `update` only their own `users/{uid}` document (`plano` remains `'Gratuito'` on create and immutable on update). `isAdmin()` can `get` and `list` `/users` solely for dashboard metrics.
5. **Dynamic Public Content (`content/{sectionId}`)**: Public read (`get`, `list`) is allowed for rendering site sections (`brand`, `navigation`, `hero`, `series`, `projects`, `services`, `plugins`, `planos`, `links`). All writes (`create`, `update`, `delete`) are restricted strictly to `isAdmin()` with per-section key allowlists (including optional `customNoMark` and `customNoFavicon` booleans on `brand`), bounded string/list sizes, and server timestamps (`atualizadoEm == request.time`, `atualizadoPor == request.auth.uid`).
6. **Community Feed (`community_posts/{postId}`, `likes/{userId}`, `comments/{commentId}`)**: Public read (`get`, `list`) is allowed on `community_posts` and `comments` with zero PII stored. Only `likes/{userId}` restricts `get` to `isOwner(userId)` or `isAdmin()` and denies `list`. Creates/updates/deletes require `isVerifiedMember()` (`email_verified == true`), server timestamps (`request.time`), author ownership checks, admin-only `pinned` / `isAdminAuthor` flags, and atomic `exists`/`existsAfter` validation on `likesCount`.

## 2. "Dirty Dozen" Adversarial Payloads (All MUST fail with PERMISSION_DENIED)
1. Unauthenticated read (`get` or `list`) of `/users` or `/admins`.
2. Non-admin authenticated `list` query on `/users` or `/admins`.
3. Non-admin authenticated `get` of `/admins/otherUid` or `/users/otherUid`.
4. Non-admin authenticated `create` at `/admins/myUid` (self-promotion privilege escalation).
5. Admin `create` at `/admins/otherUid` with mismatched `uid` field or spoofed `criadoPor`.
6. Non-Google provider login attempting to create/update `/content/hero` or `/content/brand`.
7. Public/unauthenticated write attempt on `/content/plugins` or `/content/projects`.
8. Admin write on `/content/hero` with an invalid section ID (`/content/evil`) or ghost field (`isHack: true`).
9. Admin write on `/content/plugins`, `/content/projects`, `/content/services`, or `/content/series` with oversized strings, oversized arrays, or client-spoofed `atualizadoEm` (`!= request.time`).
10. Owner `create` on `/users/myUid` with `plano: "Premium"` or extra unexpected field `isAdmin: true`.
11. Unverified user creating a post in `/community_posts` or non-admin setting `pinned: true` / `isAdminAuthor: true` or inflating `likesCount` without an atomic `likes/{uid}` write.
12. Poisoned document ID (`> 128` chars or invalid characters) on `/users`, `/admins`, `/content`, or `/community_posts`.

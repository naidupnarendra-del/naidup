# Stockify Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. Every business-scoped document (`/categories`, `/suppliers`, `/customers`, `/products`, `/sales`, `/saleItems`, `/purchases`, `/purchaseItems`, `/payments`, `/stockMovements`, `/notifications`, `/auditLogs`, `/settings`) MUST belong to a parent `/businesses/{businessId}` that exists and whose `ownerId == request.auth.uid`.
2. User PII (`email`, `phone`, `fullName`) is isolated in `/users/{userId}/private/info` and strictly readable/writable only by `request.auth.uid == userId` (or verified admin).
3. Financial and inventory ledger records (`stockMovements`, `auditLogs`, `payments`) are immutable once created (`allow update, delete: if false` for `stockMovements` and `auditLogs`).
4. Sales invoices in terminal states (`cancelled`, `returned`) CANNOT be mutated (`existing().status in ['draft', 'confirmed']`).
5. Purchase orders in terminal state (`cancelled`) CANNOT be mutated (`existing().status in ['draft', 'ordered', 'received']`).
6. Products cannot have negative prices (`purchasePrice >= 0`, `sellingPrice >= 0`) or negative stock (`currentStock >= 0`, `openingStock >= 0`).
7. All timestamps (`createdAt`, `updatedAt`) MUST equal `request.time` on creation/update; `createdAt` and `ownerId` and `businessId` are immutable after creation.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Identity Spoofing on Business**: `{ "ownerId": "victim_uid", "name": "Fake Store", "currency": "INR" }` -> Rejected (`ownerId != request.auth.uid`).
2. **Ghost Field / Shadow Update on Product**: Updating `products/{id}` with extra field `{ "isVerified": true, "currentStock": 5 }` -> Rejected (`affectedKeys().hasOnly(...)` + `keys().hasOnly(...)`).
3. **Negative Stock Injection**: Creating/updating `products/{id}` with `{ "currentStock": -5 }` -> Rejected (`currentStock >= 0`).
4. **Cross-Tenant Subcollection Write**: Authenticated User B attempting to create `/businesses/{bizA}/products/{prodId}` -> Rejected (Master Gate `get(.../businesses/bizA).data.ownerId != uid`).
5. **Unverified Email Write**: Authenticated user with `email_verified: false` writing to any collection -> Rejected (`request.auth.token.email_verified == true`).
6. **ID Poisoning (Resource Exhaustion)**: Creating document with 500-char ID or invalid characters `../admin` -> Rejected (`isValidId(id)`).
7. **Terminal Sale State Mutation**: Updating a `sales/{id}` document whose `existing().status == 'cancelled'` back to `'confirmed'` -> Rejected (terminal state lock).
8. **Immutable Field Tampering**: Updating `products/{id}` to change `createdAt` or `businessId` or `ownerId` -> Rejected (`incoming().createdAt == existing().createdAt`).
9. **Client Timestamp Spoofing**: Creating a record with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()` -> Rejected (`incoming().createdAt == request.time`).
10. **PII Leak Attempt**: User B reading `/users/{userA}/private/info` -> Rejected (`request.auth.uid == userId`).
11. **Blanket List Query Scraping**: Querying `collection(db, 'businesses')` without filtering by `ownerId == uid` -> Rejected (`allow list: if isSignedIn() && existing().ownerId == request.auth.uid`).
12. **Audit Log / Movement Tampering**: Attempting `update` or `delete` on `/businesses/{id}/stockMovements/{mId}` or `/auditLogs/{aId}` -> Rejected (`allow update, delete: if false`).

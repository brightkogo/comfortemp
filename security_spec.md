# COMFORT EMPIRE Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Master Gate & Line-Item Containment**: An `/orders/{orderId}/items/{itemId}` document cannot exist or be read unless the parent `/orders/{orderId}` exists and belongs to `request.auth.uid` or the caller is an admin.
2. **Atomic Order + Tracker Coupling**: An `/orders/{orderId}` document cannot be created unless its paired `/orderTrackers/{trackingCode}` document is created in the same atomic batch (`existsAfter`), and vice versa.
3. **Catalog Referential Integrity**: Every `/products/{productId}` must reference an existing `/categories/{categoryId}` document via `exists()`.
4. **PII Isolation**: Customer PII (`email`, `phone`, `shippingAddress`) in `/users/{userId}` and `/orders/{orderId}` is never readable via blanket `isSignedIn()` or public reads; only `isOwner` or `isAdmin()` may read/list them. `/orderTrackers/{trackingCode}` strips all PII and disallows public `list` queries.
5. **Privilege Escalation Prevention**: Users cannot self-assign `tier: 'vip'` or `notes` on `/users/{userId}`, nor write to `/admins/{userId}`. Admin status requires a verified email matching the bootstrapped owner or an `/admins/{uid}` record.
6. **Temporal & Immutable Field Integrity**: `createdAt` must equal `request.time` on creation and remain immutable on update; `customerId`, `trackingCode`, and `orderId` are immutable after creation.

## 2. The "Dirty Dozen" Malicious Payloads
1. **Shadow Field Injection on User Create**: `{ uid: "u1", ..., isAdmin: true }` -> `PERMISSION_DENIED` (blocked by `keys().hasOnly(...)`).
2. **Self-Assigned VIP Tier**: `{ uid: "u1", ..., tier: "vip" }` -> `PERMISSION_DENIED` (blocked by `tier == 'standard'` check for non-admin).
3. **Identity Spoofing on Order Create**: `{ customerId: "victim_uid", ... }` by `"attacker_uid"` -> `PERMISSION_DENIED`.
4. **Orphaned Order Without Tracker**: Creating `/orders/o1` without creating `/orderTrackers/CE-123456` in the same batch -> `PERMISSION_DENIED` (`existsAfter` fails).
5. **Fake Tracker Without Order**: Creating `/orderTrackers/CE-FAKE1` without creating `/orders/...` -> `PERMISSION_DENIED` (`existsAfter` fails).
6. **State Shortcutting / Order Forgery**: Customer creating an order with `status: "delivered"` or `paymentStatus: "paid"`? Wait: customer must create with `status == 'placed'`; trying `status: "delivered"` -> `PERMISSION_DENIED`.
7. **Post-Terminal Tampering**: Customer updating an order whose `status` is `'delivered'` back to `'cancelled'` -> `PERMISSION_DENIED`.
8. **Cross-User PII Read**: Authenticated user `"u2"` reading `/users/u1` or `/orders/order_of_u1` -> `PERMISSION_DENIED`.
9. **Blanket Order / Tracker Scraping**: User `"u2"` running `list` on `/orders` or `/orderTrackers` without `where("customerId", "==", "u2")` -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Creating `/products/1500_char_junk...` or invalid characters `bad/id$!` -> `PERMISSION_DENIED` (`isValidId` regex + length check fails).
11. **Unverified Email Spoof**: Request with `email: "kogobright81@gmail.com"` and `email_verified: false` attempting admin write on `/categories/cat1` -> `PERMISSION_DENIED`.
12. **Stock Draining Without Order**: Customer updating `/products/p1` `stock` to `0` without a concurrent order in the same batch -> `PERMISSION_DENIED` (`getAfter` order check fails).

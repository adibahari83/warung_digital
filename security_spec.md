# Security Specification & Red-Team Payloads

## 1. Data Invariants
1. **Admin Authority Only for Payments & Catalog**: Only verified admins (the immutable first-claim owner in `/settings/adminOwner`, email entries in `/adminAccess/{emailLower}`, or UIDs listed in `/admins/{uid}`) may mark an order `'Lunas'`, advance fulfillment status (`Diproses`, `Siap Diambil`, `Selesai`, `Dibatalkan`), mutate menu metadata/prices, upload `/media`, or change `/settings/store`.
2. **Buyer Identity & PII Isolation**: Customers must authenticate with a verified Google account to create an order. Every order stores `buyerUid == request.auth.uid`. Customers may only `get` or `list` documents where `resource.data.buyerUid == request.auth.uid`.
3. **Atomic Stock Deduction**: Buyers deducting stock during checkout may ONLY modify `['stock', 'updatedAt']` on an active `menuItems/{menuId}` document, and `incoming().stock` must be a non-negative integer strictly lower than `existing().stock`.
4. **Payment Method Switching Window**: A buyer can update `paymentMethod`, `qrisPayload`, `virtualAccountNumber`, and `updatedAt` on their own order ONLY while `existing().paymentStatus == 'Menunggu Pembayaran'` and `existing().orderStatus != 'Dibatalkan'` and `existing().orderStatus != 'Selesai'`.
5. **Immutable Timestamps & Keys**: `createdAt` is locked at creation (`request.time`), `updatedAt` must equal `request.time`, `buyerUid` and `orderNumber` are immutable, and shadow keys are rejected by `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Payloads (All Must Yield `PERMISSION_DENIED`)
1. **Unauthenticated Order Create**: Creating `/orders/ord-evil-1` with `request.auth == null`.
2. **Identity Spoofing on Order Create**: Verified user A creating `/orders/ord-evil-2` with `buyerUid: "user-B-uid"`.
3. **Self-Confirming Payment on Create**: Buyer creating `/orders/ord-evil-3` with `paymentStatus: "Lunas"` instead of `"Menunggu Pembayaran"`.
4. **Buyer Confirming Own Payment via Update**: Buyer updating their order with `{ paymentStatus: "Lunas", updatedAt: request.time }`.
5. **Switching Payment Method After Completion/Cancellation**: Buyer updating `paymentMethod` when `existing().paymentStatus == "Lunas"` or `existing().orderStatus == "Selesai"`.
6. **PII Snooping (Get Other User's Order)**: Buyer A reading `/orders/order-of-user-B`.
7. **Blanket List Scraping on Orders**: Buyer A running `collection(db, 'orders')` without `where('buyerUid', '==', auth.uid)`.
8. **Menu Price Tampering by Buyer**: Buyer updating `price: 1` on `/menuItems/menu-wagyu-donburi`.
9. **Negative or Restocked Inventory by Buyer**: Buyer updating `stock: 999` (increase) or `stock: -5` on `/menuItems/menu-wagyu-donburi`.
10. **Shadow Field Injection**: Submitting `isAdmin: true` or `ghostField: 123` on `/orders` or `/admins`.
11. **Path ID Poisoning**: Creating `/orders/invalid$id!with/junk` or >128 char ID.
12. **Client Timestamp Spoofing**: Submitting `createdAt` or `updatedAt` != `request.time`.

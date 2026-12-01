# Security Specification & Payload-First TDD (`PCCOER Smart Canteen`)

## 1. Data Invariants
1. **Identity & Privilege Invariant**: A newly registered user can only create `/users/{uid}` with `role == 'student'` unless they are the bootstrapped admin email (`legend3842000@gmail.com` with `email_verified == true`) or are created by an existing admin. Students and staff can never escalate their own `role`.
2. **Menu & Price Integrity**: Only `admin` can create/delete `foodItems` or modify `price` and `surplusDiscountPercent`. Students can only decrement `availableQuantity` atomically inside a checkout transaction when creating a matching valid `order`.
3. **Slot Capacity Integrity**: `reservedCount` can never exceed `maximumCapacity`, and `timeSlots` creation/configuration is restricted to `admin`.
4. **Order Ownership & State Integrity**: Students can only read and list their own `orders` (`resource.data.studentId == request.auth.uid`) and cannot transition `orderStatus` to `Preparing`, `Ready`, or `Collected`. Terminal statuses (`Collected`, `Cancelled`) are locked against non-admin mutations.
5. **Payment Record Protection**: Students can create a `payments` record only for their own existing `orderId` and cannot modify or delete `payments` afterward.
6. **PII Isolation**: User profiles (`/users/{uid}`) containing email, phone, and roll number are readable only by the owning user, staff, or admin (never blanket-readable by other students).
7. **Temporal Integrity**: `createdAt`, `updatedAt`, `verifiedAt`, and `timestamp` fields are validated against `request.time`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Admin Escalation**: Student creates `/users/stu1` with `role: "admin"`. -> **Expected: PERMISSION_DENIED**
2. **Shadow Ghost Field**: Student creates `/orders/ord1` with extra `isFree: true` field. -> **Expected: PERMISSION_DENIED**
3. **Price Tampering**: Student updates `/foodItems/vada-pav` setting `price: 1`. -> **Expected: PERMISSION_DENIED**
4. **Cross-Student Order Read**: Student A calls `get(/orders/ord_of_student_B)`. -> **Expected: PERMISSION_DENIED**
5. **Unfiltered Order List**: Student A queries `collection('orders')` without `where('studentId', '==', uid)`. -> **Expected: PERMISSION_DENIED**
6. **Student Marking Order Collected**: Student updates own order `orderStatus: "Collected"`. -> **Expected: PERMISSION_DENIED**
7. **Terminal State Bypass**: Staff attempts to revert an order from `Collected` back to `Preparing`. -> **Expected: PERMISSION_DENIED**
8. **ID Poisoning**: Attacker writes `/orders/${'a'.repeat(500)}`. -> **Expected: PERMISSION_DENIED**
9. **Payment Tampering**: Student updates `/payments/pay1` changing `amount: 0`. -> **Expected: PERMISSION_DENIED**
10. **PII Scraping**: Student A reads `/users/student_B`. -> **Expected: PERMISSION_DENIED**
11. **Email Spoofing**: Unverified account with admin email (`email_verified: false`) writes `/foodItems/test`. -> **Expected: PERMISSION_DENIED**
12. **Client Timestamp Forgery**: Student creates `/feedback/fb1` with backdated `createdAt` not equal to `request.time`. -> **Expected: PERMISSION_DENIED**

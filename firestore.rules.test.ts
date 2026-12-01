/**
 * Security Rules Verification Spec for PCCOER Smart Canteen ("Dirty Dozen" Payloads)
 * Designed for @firebase/rules-unit-testing when running against Firestore Emulator.
 */
export const dirtyDozenPayloads = [
  {
    name: '1. Self-Admin Escalation on /users/{uid}',
    path: '/users/student_1',
    operation: 'create',
    payload: {
      uid: 'student_1',
      fullName: 'Attacker Student',
      role: 'admin',
      points: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Shadow Ghost Field on /orders/{orderId}',
    path: '/orders/ord_ghost',
    operation: 'create',
    payload: {
      orderId: 'ord_ghost',
      studentId: 'student_1',
      isFree: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Price Tampering on /foodItems/{itemId}',
    path: '/foodItems/vada-pav',
    operation: 'update',
    payload: { price: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Cross-Student Order Read',
    path: '/orders/ord_of_student_B',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Unfiltered Order List Query',
    path: '/orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Student Marking Own Order Collected',
    path: '/orders/ord_1',
    operation: 'update',
    payload: { orderStatus: 'Collected' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Terminal State Bypass (Collected -> Preparing)',
    path: '/orders/ord_collected',
    operation: 'update',
    payload: { orderStatus: 'Preparing' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. ID Poisoning (500-char orderId)',
    path: `/orders/${'a'.repeat(500)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Payment Amount Tampering',
    path: '/payments/pay_1',
    operation: 'update',
    payload: { amount: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. PII Scraping on /users/{otherUid}',
    path: '/users/student_B',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Email Spoofing (email_verified: false)',
    path: '/foodItems/test-item',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Client Timestamp Forgery on /feedback/{fbId}',
    path: '/feedback/fb_1',
    operation: 'create',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
];

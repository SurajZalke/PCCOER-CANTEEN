export type FoodCategory =
  | 'Breakfast'
  | 'Snacks'
  | 'Meals'
  | 'Beverages'
  | 'Fast Food';

export type UserRole = 'student' | 'staff' | 'admin';

export type OrderStatus =
  | 'Placed'
  | 'Verified'
  | 'Preparing'
  | 'Ready'
  | 'Collected'
  | 'Cancelled';

export type PaymentStatus = 'Pending' | 'Verified' | 'Failed' | 'Refunded';

export type PaymentMethod = 'UPI' | 'Card' | 'NetBanking' | 'Wallet';

export interface MenuItem {
  id: string;
  name: string;
  category: FoodCategory;
  description: string;
  price: number;
  stock: number;
  imageUrl: string;
  isAvailable?: boolean;
  isVegetarian?: boolean;
  allergens?: string;
  preparationTime?: number;
  isSpecial?: boolean;
  nextBatchNote?: string;
  alternativeItemId?: string;
  surplusDiscountPercent?: number;
  soldToday: number;
}

export interface CategoryRecord {
  categoryId: string;
  name: FoodCategory;
  sortOrder: number;
  isActive: boolean;
}

export interface TimeSlot {
  id: string;
  name: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  window: string;
  shortTime: string;
  maxCapacity: number;
  bookedCount: number;
  estWait: string;
  cutoffTime?: string;
  isClosed: boolean;
}

export interface CartItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface OrderTimelineEntry {
  stage: OrderStatus;
  timestamp: string;
  note?: string;
}

export interface Order {
  id: string; // Display code e.g. "#PCC-4089"
  docId?: string; // Firestore document ID
  studentId?: string;
  studentName: string;
  studentClass: string;
  items: CartItem[];
  subtotal: number;
  packagingFee: number;
  discountAmount?: number;
  totalAmount: number;
  slotId: string;
  slotLabel: string;
  slotShortTime: string;
  paymentMethod: PaymentMethod;
  paymentProvider?: string;
  paymentRef: string;
  paymentStatus?: PaymentStatus;
  status: OrderStatus;
  qrCodeToken?: string;
  counter: number;
  estReadyLabel: string;
  pointsEarned?: number;
  placedAt: string;
  createdAtMs?: number;
  timeline: OrderTimelineEntry[];
}

export interface PaymentRecord {
  paymentId: string;
  orderId: string;
  displayCode?: string;
  studentId: string;
  paymentProvider: string;
  transactionReference: string;
  payuTxnId?: string;
  payuMihpayId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  amount: number;
  paymentStatus: PaymentStatus;
  verifiedAt: string;
  createdAtMs?: number;
}

export interface FeedbackRecord {
  feedbackId: string;
  studentId: string;
  studentName: string;
  orderId: string;
  foodQualityRating: number;
  hygieneRating: number;
  serviceRating: number;
  comment: string;
  createdAt: string;
  createdAtMs?: number;
}

export interface HygieneChecklistItem {
  id: string;
  checklistType?: 'counter' | 'utensils' | 'prep' | 'handwashing';
  label: string;
  checked: boolean;
  verifiedAt?: string;
}

export interface HygieneReport {
  id: string;
  title: string;
  area: string;
  severity: 'Low' | 'Medium' | 'High';
  reportedAt: string;
  resolved: boolean;
}

export interface NotificationItem {
  id: string;
  userId?: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  orderId?: string;
}

export interface StudentProfile {
  uid?: string;
  name: string;
  email?: string;
  phone?: string;
  department: string;
  academicYear?: string;
  campus: string;
  rollNo: string;
  role: UserRole;
  points: number;
  avatarUrl: string;
}

export interface StaffMemberRecord {
  uid: string;
  fullName: string;
  email?: string;
  counter: number;
  active: boolean;
}

export interface AppSettingsRecord {
  settingId: string;
  kitchenOnline: boolean;
  collegeEmailDomain: string;
  enforceCollegeDomain: boolean;
  packagingFee: number;
  fridgeTempC: number;
  pointsPerOrder: number;
}

export interface CanteenMetricsBaseline {
  historicalOrdersToday: number;
  historicalSalesToday: number;
  historicalPendingToday: number;
  historicalCompletedToday: number;
  historicalCancelledToday: number;
}

export interface CanteenState {
  student: StudentProfile;
  menu: MenuItem[];
  categories?: CategoryRecord[];
  slots: TimeSlot[];
  orders: Order[];
  payments?: PaymentRecord[];
  feedback?: FeedbackRecord[];
  hygieneChecklist: HygieneChecklistItem[];
  hygieneReports: HygieneReport[];
  notifications: NotificationItem[];
  staffRoster?: StaffMemberRecord[];
  appSettings?: AppSettingsRecord;
  fridgeTempC: number;
  kitchenOnline: boolean;
  baseline: CanteenMetricsBaseline;
}

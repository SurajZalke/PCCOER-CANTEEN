import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import type { User as FirebaseUser } from 'firebase/auth';
import { initialCanteenState, resolveSafeImageUrl } from '../data/initialData.ts';
import { db, handleFirestoreError, OperationType, storage } from '../firebase.ts';
import type {
  AppSettingsRecord,
  CartItem,
  CategoryRecord,
  FeedbackRecord,
  FoodCategory,
  HygieneChecklistItem,
  HygieneReport,
  MenuItem,
  NotificationItem,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentRecord,
  StaffMemberRecord,
  StudentProfile,
  TimeSlot,
  UserRole,
} from '../types/canteen.ts';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 60) || `id-${Date.now()}`;
}

function formatTs(ts: unknown): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'string') return ts;
  if (typeof (ts as Timestamp).toDate === 'function') {
    return (ts as Timestamp).toDate().toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }
  return 'Just now';
}

function tsToMillis(ts: unknown): number {
  if (!ts) return Date.now();
  if (typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  if (typeof (ts as Timestamp).toDate === 'function') {
    return (ts as Timestamp).toDate().getTime();
  }
  return Date.now();
}

// ---------------------------------------------------------------------------
// User Profile & Role Management
// ---------------------------------------------------------------------------
export async function ensureUserProfile(
  fbUser: FirebaseUser,
  extra?: Partial<StudentProfile>
): Promise<StudentProfile> {
  const path = `users/${fbUser.uid}`;
  try {
    const userRef = doc(db, 'users', fbUser.uid);
    const snap = await getDoc(userRef);
    const isBootstrapAdmin =
      fbUser.email === 'legend3842000@gmail.com' && fbUser.emailVerified;

    const isVerified = fbUser.emailVerified || Boolean(fbUser.phoneNumber);

    if (snap.exists()) {
      const data = snap.data();
      let role = (data.role as UserRole) || 'student';

      if (role !== 'admin' && isVerified) {
        const staffSnap = await getDoc(doc(db, 'staff', fbUser.uid));
        if (staffSnap.exists()) {
          role = staffSnap.data().active ? 'staff' : 'student';
        }
      }

      if (isBootstrapAdmin && role !== 'admin') {
        await updateDoc(userRef, { role: 'admin', updatedAt: serverTimestamp() });
        role = 'admin';
      }

      return {
        uid: fbUser.uid,
        name: (data.fullName as string) || fbUser.displayName || 'PCCOER Student',
        email: (data.email as string) || fbUser.email || '',
        phone: (data.phone as string) || fbUser.phoneNumber || '',
        department: (data.department as string) || 'SE Comp',
        academicYear: (data.academicYear as string) || 'SE',
        campus: 'Ravet Campus',
        rollNo: (data.rollNumber as string) || 'PCCOER-STU',
        role,
        points: typeof data.points === 'number' ? data.points : 140,
        avatarUrl: resolveSafeImageUrl(
          (data.avatarUrl as string) || fbUser.photoURL || undefined,
          undefined,
          true
        ),
      };
    }

    const assignedRole: UserRole = isBootstrapAdmin ? 'admin' : 'student';
    const newProfile = {
      uid: fbUser.uid,
      fullName: (
        extra?.name ||
        fbUser.displayName ||
        (fbUser.phoneNumber ? `Student (${fbUser.phoneNumber.slice(-4)})` : 'PCCOER Student')
      ).slice(0, 120),
      email: (extra?.email || fbUser.email || '').slice(0, 160),
      phone: (extra?.phone || fbUser.phoneNumber || '').slice(0, 30),
      department: (extra?.department || 'SE Comp').slice(0, 80),
      academicYear: (extra?.academicYear || 'SE').slice(0, 40),
      rollNumber: (extra?.rollNo || `PCCOER-${fbUser.uid.slice(0, 5).toUpperCase()}`).slice(0, 40),
      role: assignedRole,
      points: 140,
      avatarUrl: resolveSafeImageUrl(fbUser.photoURL || undefined, undefined, true).slice(0, 600),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, newProfile);

    let effectiveRole: UserRole = assignedRole;
    if (effectiveRole !== 'admin' && isVerified) {
      const staffSnap = await getDoc(doc(db, 'staff', fbUser.uid));
      if (staffSnap.exists() && staffSnap.data().active) {
        effectiveRole = 'staff';
      }
    }

    return {
      uid: fbUser.uid,
      name: newProfile.fullName,
      email: newProfile.email,
      phone: newProfile.phone,
      department: newProfile.department,
      academicYear: newProfile.academicYear,
      campus: 'Ravet Campus',
      rollNo: newProfile.rollNumber,
      role: effectiveRole,
      points: newProfile.points,
      avatarUrl: newProfile.avatarUrl,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileInFirestore(
  uid: string,
  updates: Partial<Pick<StudentProfile, 'name' | 'department' | 'academicYear' | 'rollNo' | 'phone'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name) payload.fullName = updates.name.slice(0, 120);
    if (updates.department) payload.department = updates.department.slice(0, 80);
    if (updates.academicYear) payload.academicYear = updates.academicYear.slice(0, 40);
    if (updates.rollNo) payload.rollNumber = updates.rollNo.slice(0, 40);
    if (updates.phone) payload.phone = updates.phone.slice(0, 30);
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Initial Seed (Admin Only)
// ---------------------------------------------------------------------------
export async function seedInitialFirestoreData(adminUid: string, adminName: string): Promise<void> {
  try {
    const [catSnap, foodSnap, slotSnap, settingsSnap, hygieneSnap] = await Promise.all([
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'foodItems')),
      getDocs(collection(db, 'timeSlots')),
      getDoc(doc(db, 'appSettings', 'canteen')),
      getDocs(collection(db, 'hygieneLogs')),
    ]);

    const batch = writeBatch(db);
    let hasWrites = false;

    if (catSnap.empty) {
      hasWrites = true;
      for (const cat of initialCanteenState.categories || []) {
        batch.set(doc(db, 'categories', cat.categoryId), {
          categoryId: cat.categoryId,
          name: cat.name,
          sortOrder: cat.sortOrder,
          isActive: cat.isActive,
        });
      }
    }

    if (foodSnap.empty) {
      hasWrites = true;
      for (const item of initialCanteenState.menu) {
        const id = sanitizeId(item.id);
        batch.set(doc(db, 'foodItems', id), {
          itemId: id,
          itemName: item.name,
          description: item.description,
          category: item.category,
          price: item.price,
          imageUrl: item.imageUrl,
          availableQuantity: item.stock,
          isAvailable: item.stock > 0,
          isVegetarian: item.isVegetarian ?? true,
          allergens: item.allergens || '',
          preparationTime: item.preparationTime ?? 4,
          isSpecial: Boolean(item.isSpecial),
          alternativeItemId: item.alternativeItemId || '',
          surplusDiscountPercent: item.surplusDiscountPercent || 0,
          soldToday: item.soldToday,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      for (const foodDoc of foodSnap.docs) {
        const d = foodDoc.data();
        const rawImg = (d.imageUrl as string) || '';
        if (!rawImg || rawImg.includes('lh3.googleusercontent.com/aida/')) {
          hasWrites = true;
          batch.update(foodDoc.ref, {
            imageUrl: resolveSafeImageUrl(rawImg, (d.itemId as string) || foodDoc.id || (d.itemName as string)),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    if (slotSnap.empty) {
      hasWrites = true;
      for (const slot of initialCanteenState.slots) {
        const id = sanitizeId(slot.id);
        const remaining = Math.max(0, slot.maxCapacity - slot.bookedCount);
        batch.set(doc(db, 'timeSlots', id), {
          slotId: id,
          name: slot.name,
          date: slot.date || '2026-12-01',
          startTime: slot.startTime || slot.shortTime,
          endTime: slot.endTime || slot.shortTime,
          window: slot.window,
          maximumCapacity: slot.maxCapacity,
          reservedCount: slot.bookedCount,
          bookingStatus: slot.isClosed || remaining <= 0 ? 'Closed' : remaining <= 8 ? 'Almost Full' : 'Open',
          cutoffTime: slot.cutoffTime || slot.shortTime,
          estWait: slot.estWait,
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (!settingsSnap.exists()) {
      hasWrites = true;
      batch.set(doc(db, 'appSettings', 'canteen'), {
        settingId: 'canteen',
        kitchenOnline: true,
        collegeEmailDomain: 'pccoer.in',
        enforceCollegeDomain: false,
        packagingFee: 5,
        fridgeTempC: 3.8,
        pointsPerOrder: 10,
        updatedAt: serverTimestamp(),
      });
    }

    if (hygieneSnap.empty) {
      hasWrites = true;
      for (const h of initialCanteenState.hygieneChecklist) {
        batch.set(doc(db, 'hygieneLogs', sanitizeId(h.id)), {
          logId: sanitizeId(h.id),
          staffId: adminUid,
          staffName: adminName.slice(0, 120),
          checklistType: h.checklistType || 'counter',
          completionStatus: h.checked ? 'Verified' : 'Pending',
          notes: h.label.slice(0, 400),
          timestamp: serverTimestamp(),
        });
      }
    }

    if (hasWrites) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'foodItems');
  }
}

// ---------------------------------------------------------------------------
// Real-time Listeners
// ---------------------------------------------------------------------------
export function subscribeFoodItems(
  onData: (items: MenuItem[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'foodItems'),
    (snap) => {
      const list: MenuItem[] = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: (x.itemId as string) || d.id,
          name: x.itemName as string,
          category: x.category as FoodCategory,
          description: (x.description as string) || '',
          price: Number(x.price) || 0,
          stock: Number(x.availableQuantity) || 0,
          isAvailable: Boolean(x.isAvailable),
          isVegetarian: Boolean(x.isVegetarian ?? true),
          allergens: (x.allergens as string) || '',
          preparationTime: Number(x.preparationTime) || 4,
          imageUrl: resolveSafeImageUrl(
            x.imageUrl as string | undefined,
            (x.itemId as string) || d.id || (x.itemName as string)
          ),
          isSpecial: Boolean(x.isSpecial),
          alternativeItemId: (x.alternativeItemId as string) || undefined,
          surplusDiscountPercent: Number(x.surplusDiscountPercent) || 0,
          soldToday: Number(x.soldToday) || 0,
        };
      });
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'foodItems')
  );
}

export function subscribeTimeSlots(
  onData: (slots: TimeSlot[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'timeSlots'),
    (snap) => {
      const list: TimeSlot[] = snap.docs.map((d) => {
        const x = d.data();
        const maxCapacity = Number(x.maximumCapacity) || 40;
        const bookedCount = Number(x.reservedCount) || 0;
        const isClosed = x.bookingStatus === 'Closed' || bookedCount >= maxCapacity;
        return {
          id: (x.slotId as string) || d.id,
          name: x.name as string,
          date: (x.date as string) || '2026-12-01',
          startTime: (x.startTime as string) || '',
          endTime: (x.endTime as string) || '',
          window: (x.window as string) || `${x.startTime} – ${x.endTime}`,
          shortTime: (x.startTime as string) || '',
          maxCapacity,
          bookedCount,
          estWait: (x.estWait as string) || (isClosed ? 'Closed' : '2–3 mins'),
          cutoffTime: (x.cutoffTime as string) || '',
          isClosed,
        };
      });
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'timeSlots')
  );
}

export function subscribeCategories(
  onData: (cats: CategoryRecord[]) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'categories'), orderBy('sortOrder', 'asc')),
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            categoryId: (x.categoryId as string) || d.id,
            name: x.name as FoodCategory,
            sortOrder: Number(x.sortOrder) || 0,
            isActive: Boolean(x.isActive),
          };
        })
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'categories')
  );
}

export function subscribeAppSettings(
  onData: (settings: AppSettingsRecord | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'appSettings', 'canteen'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const x = snap.data();
      onData({
        settingId: (x.settingId as string) || 'canteen',
        kitchenOnline: Boolean(x.kitchenOnline ?? true),
        collegeEmailDomain: (x.collegeEmailDomain as string) || 'pccoer.in',
        enforceCollegeDomain: Boolean(x.enforceCollegeDomain),
        packagingFee: Number(x.packagingFee ?? 5),
        fridgeTempC: Number(x.fridgeTempC ?? 3.8),
        pointsPerOrder: Number(x.pointsPerOrder ?? 10),
      });
    },
    (err) => handleFirestoreError(err, OperationType.GET, 'appSettings/canteen')
  );
}

export function subscribeOrders(
  uid: string,
  role: UserRole,
  onData: (orders: Order[]) => void
): Unsubscribe {
  const q =
    role === 'admin' || role === 'staff'
      ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'orders'), where('studentId', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const list: Order[] = snap.docs
        .map((d) => {
          const x = d.data();
          const status = (x.orderStatus as OrderStatus) || 'Verified';
          const createdAtMs = tsToMillis(x.createdAt);
          return {
            id: (x.displayCode as string) || `#${d.id}`,
            docId: d.id,
            studentId: x.studentId as string,
            studentName: (x.studentName as string) || 'Student',
            studentClass: (x.studentClass as string) || 'PCCOER',
            items: Array.isArray(x.itemDetails) ? (x.itemDetails as CartItem[]) : [],
            subtotal: Number(x.subtotal) || 0,
            packagingFee: Number(x.packagingFee) || 0,
            discountAmount: Number(x.discountAmount) || 0,
            totalAmount: Number(x.totalAmount) || 0,
            slotId: x.slotId as string,
            slotLabel: (x.selectedSlot as string) || '',
            slotShortTime: ((x.selectedSlot as string) || '').split('·')[1]?.trim() || '10:30 AM',
            paymentMethod: ((x.paymentMethod as PaymentMethod) || 'UPI'),
            paymentProvider: (x.paymentProvider as string) || undefined,
            paymentRef: (x.paymentRef as string) || (x.displayCode as string) || d.id,
            paymentStatus: x.paymentStatus as Order['paymentStatus'],
            status,
            qrCodeToken: x.qrCodeToken as string,
            counter: Number(x.counter) || 2,
            estReadyLabel:
              status === 'Ready'
                ? 'Ready now'
                : status === 'Collected'
                  ? 'Collected'
                  : status === 'Cancelled'
                    ? 'Cancelled'
                    : '~4 mins (approx.)',
            pointsEarned: Number(x.pointsEarned) || 10,
            placedAt: formatTs(x.createdAt),
            createdAtMs,
            timeline: Array.isArray(x.timeline)
              ? (x.timeline as Order['timeline'])
              : [{ stage: status, timestamp: formatTs(x.updatedAt) }],
          };
        })
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
  );
}

export function subscribeNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void
): Unsubscribe {
  const q = query(collection(db, 'notifications'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const mapped = snap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: (x.notificationId as string) || d.id,
            userId: x.userId as string,
            title: x.title as string,
            message: x.message as string,
            orderId: (x.orderId as string) || undefined,
            read: Boolean(x.read),
            time: formatTs(x.createdAt),
            _ms: tsToMillis(x.createdAt),
          };
        })
        .sort((a, b) => b._ms - a._ms)
        .map(({ _ms: _, ...rest }) => rest);
      onData(mapped);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
  );
}

export function subscribePayments(
  uid: string,
  role: UserRole,
  onData: (items: PaymentRecord[]) => void
): Unsubscribe {
  const q =
    role === 'admin'
      ? query(collection(db, 'payments'), orderBy('verifiedAt', 'desc'))
      : query(collection(db, 'payments'), where('studentId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const x = d.data();
          return {
            paymentId: (x.paymentId as string) || d.id,
            orderId: x.orderId as string,
            studentId: x.studentId as string,
            paymentProvider: x.paymentProvider as string,
            transactionReference: x.transactionReference as string,
            payuTxnId: x.payuTxnId as string | undefined,
            payuMihpayId: x.payuMihpayId as string | undefined,
            razorpayOrderId: x.razorpayOrderId as string | undefined,
            razorpayPaymentId: x.razorpayPaymentId as string | undefined,
            amount: Number(x.amount) || 0,
            paymentStatus: x.paymentStatus as PaymentRecord['paymentStatus'],
            verifiedAt: formatTs(x.verifiedAt),
            createdAtMs: tsToMillis(x.verifiedAt),
          };
        })
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
  );
}

export function subscribeFeedback(
  uid: string,
  role: UserRole,
  onData: (items: FeedbackRecord[]) => void
): Unsubscribe {
  const q =
    role === 'admin'
      ? query(collection(db, 'feedback'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'feedback'), where('studentId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const x = d.data();
          return {
            feedbackId: (x.feedbackId as string) || d.id,
            studentId: x.studentId as string,
            studentName: (x.studentName as string) || 'Student',
            orderId: x.orderId as string,
            foodQualityRating: Number(x.foodQualityRating) || 5,
            hygieneRating: Number(x.hygieneRating) || 5,
            serviceRating: Number(x.serviceRating) || 5,
            comment: (x.comment as string) || '',
            createdAt: formatTs(x.createdAt),
            createdAtMs: tsToMillis(x.createdAt),
          };
        })
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'feedback')
  );
}

export function subscribeHygieneLogs(
  onData: (checklist: HygieneChecklistItem[], reports: HygieneReport[]) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'hygieneLogs'), orderBy('timestamp', 'desc')),
    (snap) => {
      const checklist: HygieneChecklistItem[] = [];
      const reports: HygieneReport[] = [];
      snap.docs.forEach((d) => {
        const x = d.data();
        if (x.checklistType === 'issue') {
          reports.push({
            id: (x.logId as string) || d.id,
            title: (x.notes as string) || 'Issue reported',
            area: (x.staffName as string) || 'Kitchen',
            severity: 'Medium',
            reportedAt: formatTs(x.timestamp),
            resolved: x.completionStatus === 'Resolved',
          });
        } else {
          checklist.push({
            id: (x.logId as string) || d.id,
            checklistType: x.checklistType as HygieneChecklistItem['checklistType'],
            label: (x.notes as string) || '',
            checked: x.completionStatus === 'Verified',
            verifiedAt: x.completionStatus === 'Verified' ? formatTs(x.timestamp) : undefined,
          });
        }
      });
      onData(checklist, reports);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'hygieneLogs')
  );
}

export function subscribeStaffRoster(
  onData: (staff: StaffMemberRecord[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'staff'),
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            uid: (x.uid as string) || d.id,
            fullName: x.fullName as string,
            email: x.email as string | undefined,
            counter: Number(x.counter) || 2,
            active: Boolean(x.active),
          };
        })
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'staff')
  );
}

// ---------------------------------------------------------------------------
// Atomic Checkout Transaction (Stock + Slot + Order + OrderItems + Payment + Points)
// ---------------------------------------------------------------------------
export async function placeOrderTransaction(params: {
  student: StudentProfile;
  cart: CartItem[];
  slotId: string;
  paymentMethod: PaymentMethod;
  paymentProvider: string;
  transactionReference: string;
  payuTxnId?: string;
  payuMihpayId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  redeemPoints?: boolean;
}): Promise<Order> {
  const {
    student,
    cart,
    slotId,
    paymentMethod,
    paymentProvider,
    transactionReference,
    payuTxnId,
    payuMihpayId,
    razorpayOrderId,
    razorpayPaymentId,
    redeemPoints,
  } = params;

  if (!student.uid) {
    throw new Error('You must sign in before placing an order.');
  }

  const orderDocId = `ord-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const displayCode = `#PCC-${Math.floor(4100 + Math.random() * 5800)}`;
  const qrCodeToken =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `PCC-${crypto.randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase()}`
      : `PCC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;

  const nowDisplay = new Date().toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  try {
    const createdOrder = await runTransaction(db, async (tx) => {
      const settingsSnap = await tx.get(doc(db, 'appSettings', 'canteen'));
      if (settingsSnap.exists() && settingsSnap.data().kitchenOnline === false) {
        throw new Error('Kitchen is currently paused by canteen admin. Please try again shortly.');
      }

      const slotRef = doc(db, 'timeSlots', slotId);
      const slotSnap = await tx.get(slotRef);
      if (!slotSnap.exists()) {
        throw new Error('Selected pickup time slot no longer exists.');
      }
      const slotData = slotSnap.data();
      const maxCap = Number(slotData.maximumCapacity) || 0;
      const currentRes = Number(slotData.reservedCount) || 0;
      if (slotData.bookingStatus === 'Closed' || currentRes >= maxCap) {
        throw new Error('Selected pickup slot is fully booked or closed.');
      }

      const userRef = doc(db, 'users', student.uid!);
      const userSnap = await tx.get(userRef);
      const currentPoints = userSnap.exists() ? Number(userSnap.data().points) || 0 : student.points;

      const verifiedItems: CartItem[] = [];
      const itemUpdates: Array<{
        ref: ReturnType<typeof doc>;
        nextQty: number;
        nextSold: number;
      }> = [];

      let subtotal = 0;

      for (const reqItem of cart) {
        const itemRef = doc(db, 'foodItems', reqItem.menuItemId);
        const itemSnap = await tx.get(itemRef);
        if (!itemSnap.exists()) {
          throw new Error(`Item "${reqItem.name}" is no longer on the menu.`);
        }
        const itemData = itemSnap.data();
        const available = Number(itemData.availableQuantity) || 0;
        if (available < reqItem.quantity) {
          throw new Error(
            available === 0
              ? `${itemData.itemName} just sold out.`
              : `Only ${available} portions of ${itemData.itemName} left.`
          );
        }
        const basePrice = Number(itemData.price) || reqItem.price;
        const surplusPct = Number(itemData.surplusDiscountPercent) || 0;
        const effectivePrice =
          surplusPct > 0 ? Math.max(1, Math.round(basePrice * (1 - surplusPct / 100))) : basePrice;

        subtotal += effectivePrice * reqItem.quantity;
        verifiedItems.push({
          menuItemId: itemSnap.id,
          name: itemData.itemName as string,
          price: effectivePrice,
          quantity: reqItem.quantity,
        });

        itemUpdates.push({
          ref: itemRef,
          nextQty: available - reqItem.quantity,
          nextSold: (Number(itemData.soldToday) || 0) + reqItem.quantity,
        });
      }

      const packagingFee = 5;
      const discountAmount = redeemPoints && currentPoints >= 50 ? 10 : 0;
      const totalAmount = Math.max(1, subtotal + packagingFee - discountAmount);
      const pointsSpent = discountAmount > 0 ? 50 : 0;
      const pointsEarned = 10;
      const nextPoints = Math.max(0, currentPoints - pointsSpent + pointsEarned);

      // Apply inventory updates
      for (const u of itemUpdates) {
        tx.update(u.ref, {
          availableQuantity: u.nextQty,
          isAvailable: u.nextQty > 0,
          soldToday: u.nextSold,
          updatedAt: serverTimestamp(),
        });
      }

      // Apply slot reservation
      const nextReserved = currentRes + 1;
      const nextRemaining = maxCap - nextReserved;
      const nextBookingStatus =
        nextRemaining <= 0 ? 'Closed' : nextRemaining <= 8 ? 'Almost Full' : 'Open';
      tx.update(slotRef, {
        reservedCount: nextReserved,
        bookingStatus: nextBookingStatus,
        updatedAt: serverTimestamp(),
      });

      const safeDisplayCode = displayCode.slice(0, 32);
      const safeStudentName = (student.name || 'PCCOER Student').slice(0, 120);
      const safeStudentClass = (student.department || 'PCCOER').slice(0, 60);
      const safePaymentMethod = (paymentMethod || 'UPI').slice(0, 32) as PaymentMethod;
      const safePaymentProvider = (paymentProvider || safePaymentMethod).slice(0, 80);
      const safeTransactionRef = (transactionReference || safeDisplayCode).slice(0, 120);
      const slotLabel = `${slotData.name} · ${slotData.window || `${slotData.startTime} – ${slotData.endTime}`}`.slice(0, 100);
      const timeline = [
        { stage: 'Placed' as OrderStatus, timestamp: nowDisplay, note: 'Received by PCCOER Smart Canteen' },
        {
          stage: 'Verified' as OrderStatus,
          timestamp: nowDisplay,
          note: `${safePaymentProvider} verified ₹${totalAmount}`,
        },
      ];

      // Create order
      const orderRef = doc(db, 'orders', orderDocId);
      tx.set(orderRef, {
        orderId: orderDocId,
        displayCode: safeDisplayCode,
        studentId: student.uid,
        studentName: safeStudentName,
        studentClass: safeStudentClass,
        itemDetails: verifiedItems,
        subtotal,
        packagingFee,
        discountAmount,
        totalAmount,
        slotId,
        selectedSlot: slotLabel,
        paymentMethod: safePaymentMethod,
        paymentProvider: safePaymentProvider,
        paymentRef: safeTransactionRef,
        paymentStatus: 'Verified',
        orderStatus: 'Verified',
        qrCodeToken,
        counter: 2,
        pointsEarned,
        timeline,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Create normalized orderItems
      verifiedItems.forEach((vi, idx) => {
        const lineId = `${orderDocId}-item-${idx + 1}`;
        tx.set(doc(db, 'orderItems', lineId), {
          orderItemId: lineId,
          orderId: orderDocId,
          studentId: student.uid,
          itemId: vi.menuItemId,
          itemName: vi.name.slice(0, 120),
          quantity: vi.quantity,
          unitPrice: vi.price,
          lineTotal: vi.price * vi.quantity,
          createdAt: serverTimestamp(),
        });
      });

      // Create payment record
      const paymentId = `pay-${orderDocId}`;
      tx.set(doc(db, 'payments', paymentId), {
        paymentId,
        orderId: orderDocId,
        studentId: student.uid,
        paymentProvider: safePaymentProvider,
        transactionReference: safeTransactionRef,
        ...(payuTxnId ? { payuTxnId: payuTxnId.slice(0, 120) } : {}),
        ...(payuMihpayId ? { payuMihpayId: payuMihpayId.slice(0, 120) } : {}),
        ...(razorpayOrderId ? { razorpayOrderId: razorpayOrderId.slice(0, 120) } : {}),
        ...(razorpayPaymentId ? { razorpayPaymentId: razorpayPaymentId.slice(0, 120) } : {}),
        amount: totalAmount,
        paymentStatus: 'Verified',
        verifiedAt: serverTimestamp(),
      });

      // Update loyalty points
      if (userSnap.exists()) {
        tx.update(userRef, {
          points: nextPoints,
          updatedAt: serverTimestamp(),
        });
      }

      // Create notification
      const notifId = `notif-${orderDocId}`;
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: student.uid,
        title: `Order ${safeDisplayCode} Confirmed`.slice(0, 120),
        message: `${verifiedItems.map((i) => `${i.quantity}× ${i.name}`).join(', ')} queued for ${slotData.name}.`.slice(0, 400),
        orderId: orderDocId,
        read: false,
        createdAt: serverTimestamp(),
      });

      return {
        id: safeDisplayCode,
        docId: orderDocId,
        studentId: student.uid,
        studentName: safeStudentName,
        studentClass: safeStudentClass,
        items: verifiedItems,
        subtotal,
        packagingFee,
        discountAmount,
        totalAmount,
        slotId,
        slotLabel,
        slotShortTime: (slotData.startTime as string) || '10:30 AM',
        paymentMethod: safePaymentMethod,
        paymentProvider: safePaymentProvider,
        paymentRef: safeTransactionRef,
        paymentStatus: 'Verified',
        status: 'Verified',
        qrCodeToken,
        counter: 2,
        estReadyLabel: '~6 mins (approx.)',
        pointsEarned,
        placedAt: nowDisplay,
        timeline,
      } satisfies Order;
    });

    return createdOrder;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('sold out') ||
        error.message.includes('portions') ||
        error.message.includes('fully booked') ||
        error.message.includes('no longer') ||
        error.message.includes('paused'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderDocId}`);
  }
}

// ---------------------------------------------------------------------------
// Order Status & QR Verification (Staff / Admin / Student Cancel)
// ---------------------------------------------------------------------------
export async function updateOrderStatusInFirestore(
  order: Order,
  newStatus: OrderStatus
): Promise<void> {
  const targetId = order.docId || sanitizeId(order.id);
  const path = `orders/${targetId}`;
  const nowDisplay = new Date().toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const noteMap: Record<OrderStatus, string> = {
    Placed: 'Received by PCCOER Smart Canteen',
    Verified: 'Payment verified',
    Preparing: `Preparing ${order.items.map((i) => i.name).slice(0, 2).join(' & ')}`,
    Ready: `Packed and ready at Counter ${order.counter}`,
    Collected: 'Verified via student pickup QR scan',
    Cancelled: 'Cancelled',
  };

  const nextTimeline = [...order.timeline.filter((t) => t.stage !== newStatus), {
    stage: newStatus,
    timestamp: newStatus === 'Preparing' ? 'Now' : nowDisplay,
    note: noteMap[newStatus],
  }];

  try {
    await updateDoc(doc(db, 'orders', targetId), {
      orderStatus: newStatus,
      timeline: nextTimeline,
      updatedAt: serverTimestamp(),
    });

    if (order.studentId) {
      const notifId = `notif-${targetId}-${newStatus.toLowerCase()}-${Date.now().toString(36)}`;
      await setDoc(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: order.studentId,
        title: `Order ${order.id} · ${newStatus}`,
        message: noteMap[newStatus],
        orderId: targetId,
        read: false,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function verifyPickupQRInFirestore(
  codeOrToken: string,
  orders: Order[]
): Promise<{ ok: boolean; message: string }> {
  const normalized = codeOrToken.trim().toUpperCase();
  const withHash = normalized.startsWith('#') ? normalized : `#${normalized}`;

  const matched = orders.find(
    (o) =>
      o.qrCodeToken?.toUpperCase() === normalized ||
      o.id.toUpperCase() === withHash ||
      o.id.toUpperCase() === normalized ||
      o.docId?.toUpperCase() === normalized
  );

  if (!matched) {
    return { ok: false, message: `No active order found matching "${codeOrToken}".` };
  }
  if (matched.status === 'Collected') {
    return { ok: false, message: `Order ${matched.id} has already been collected (QR single-use).` };
  }
  if (matched.status === 'Cancelled') {
    return { ok: false, message: `Order ${matched.id} was cancelled and cannot be collected.` };
  }

  await updateOrderStatusInFirestore(matched, 'Collected');
  return {
    ok: true,
    message: `Verified ${matched.id} for ${matched.studentName} (₹${matched.totalAmount}). Marked Collected.`,
  };
}

// ---------------------------------------------------------------------------
// Menu, Storage, Slots, Hygiene, Feedback & Settings
// ---------------------------------------------------------------------------
export async function uploadFoodImage(file: File, itemKey: string): Promise<string> {
  const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `foodItems/${sanitizeId(itemKey)}_${Date.now()}_${cleanName}`);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}

export async function createFoodItemInFirestore(payload: {
  name: string;
  category: FoodCategory;
  description: string;
  price: number;
  stock: number;
  imageUrl?: string;
  isVegetarian?: boolean;
  allergens?: string;
  preparationTime?: number;
}): Promise<void> {
  const itemId = `${sanitizeId(payload.name)}-${Date.now().toString(36)}`;
  const path = `foodItems/${itemId}`;
  try {
    await setDoc(doc(db, 'foodItems', itemId), {
      itemId,
      itemName: payload.name.trim().slice(0, 120),
      description: (payload.description || 'Freshly prepared at PCCOER Canteen').trim().slice(0, 300),
      category: payload.category,
      price: Math.max(1, Math.round(payload.price)),
      imageUrl: resolveSafeImageUrl(payload.imageUrl, payload.name),
      availableQuantity: Math.max(0, Math.round(payload.stock)),
      isAvailable: payload.stock > 0,
      isVegetarian: payload.isVegetarian ?? true,
      allergens: (payload.allergens || '').slice(0, 160),
      preparationTime: payload.preparationTime ?? 4,
      isSpecial: false,
      alternativeItemId: '',
      surplusDiscountPercent: 0,
      soldToday: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFoodItemInFirestore(
  itemId: string,
  updates: Partial<MenuItem>
): Promise<void> {
  const path = `foodItems/${itemId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) payload.itemName = updates.name.trim().slice(0, 120);
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 300);
    if (updates.price !== undefined) payload.price = Math.max(1, Math.round(updates.price));
    if (updates.stock !== undefined) {
      payload.availableQuantity = Math.max(0, Math.round(updates.stock));
      payload.isAvailable = updates.stock > 0;
    }
    if (updates.imageUrl !== undefined) payload.imageUrl = updates.imageUrl.slice(0, 1000);
    if (updates.isVegetarian !== undefined) payload.isVegetarian = updates.isVegetarian;
    if (updates.isSpecial !== undefined) payload.isSpecial = Boolean(updates.isSpecial);
    if (updates.allergens !== undefined) payload.allergens = updates.allergens.slice(0, 160);
    if (updates.preparationTime !== undefined) payload.preparationTime = updates.preparationTime;
    if (updates.surplusDiscountPercent !== undefined) {
      payload.surplusDiscountPercent = Math.min(90, Math.max(0, updates.surplusDiscountPercent));
    }
    await updateDoc(doc(db, 'foodItems', itemId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFoodItemInFirestore(itemId: string): Promise<void> {
  const path = `foodItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'foodItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTimeSlotInFirestore(payload: {
  name: string;
  window: string;
  maxCapacity: number;
  cutoffTime?: string;
}): Promise<void> {
  const slotId = `slot-${Date.now().toString(36)}`;
  const path = `timeSlots/${slotId}`;
  const parts = payload.window.split(/[–-]/).map((s) => s.trim());
  try {
    await setDoc(doc(db, 'timeSlots', slotId), {
      slotId,
      name: payload.name.trim().slice(0, 80),
      date: '2026-12-01',
      startTime: (parts[0] || payload.window).slice(0, 20),
      endTime: (parts[1] || parts[0] || payload.window).slice(0, 20),
      window: payload.window.trim().slice(0, 60),
      maximumCapacity: Math.max(1, Math.round(payload.maxCapacity)),
      reservedCount: 0,
      bookingStatus: 'Open',
      cutoffTime: (payload.cutoffTime || parts[0] || '').slice(0, 20),
      estWait: '2–4 mins',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleTimeSlotInFirestore(
  slot: TimeSlot,
  isClosed: boolean
): Promise<void> {
  const path = `timeSlots/${slot.id}`;
  const nextMax =
    !isClosed && slot.bookedCount >= slot.maxCapacity
      ? slot.maxCapacity + 10
      : slot.maxCapacity;
  const remaining = nextMax - slot.bookedCount;
  const bookingStatus = isClosed ? 'Closed' : remaining <= 8 ? 'Almost Full' : 'Open';
  try {
    await updateDoc(doc(db, 'timeSlots', slot.id), {
      maximumCapacity: nextMax,
      bookingStatus,
      estWait: isClosed ? 'Closed' : remaining <= 8 ? '5–7 mins' : '2–3 mins',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleHygieneLogInFirestore(
  logId: string,
  checked: boolean,
  staffId?: string,
  staffName?: string
): Promise<void> {
  const cleanId = sanitizeId(logId);
  const path = `hygieneLogs/${cleanId}`;
  try {
    const refDoc = doc(db, 'hygieneLogs', cleanId);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      const template = initialCanteenState.hygieneChecklist.find((h) => sanitizeId(h.id) === cleanId);
      await setDoc(refDoc, {
        logId: cleanId,
        staffId: sanitizeId(staffId || 'admin'),
        staffName: (staffName || 'PCCOER Staff').slice(0, 120),
        checklistType: template?.checklistType || 'counter',
        completionStatus: checked ? 'Verified' : 'Pending',
        notes: (template?.label || 'Daily hygiene verification').slice(0, 400),
        timestamp: serverTimestamp(),
      });
      return;
    }
    await updateDoc(refDoc, {
      completionStatus: checked ? 'Verified' : 'Pending',
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createHygieneIssueInFirestore(params: {
  staffId: string;
  staffName: string;
  title: string;
  area: string;
  severity: 'Low' | 'Medium' | 'High';
  fridgeTempC?: number;
}): Promise<void> {
  const logId = `hyg-issue-${Date.now().toString(36)}`;
  const path = `hygieneLogs/${logId}`;
  try {
    await setDoc(doc(db, 'hygieneLogs', logId), {
      logId,
      staffId: params.staffId,
      staffName: `${params.area} (${params.severity})`,
      checklistType: 'issue',
      completionStatus: 'Issue Reported',
      notes: params.title.trim().slice(0, 400),
      ...(typeof params.fridgeTempC === 'number' ? { fridgeTempC: params.fridgeTempC } : {}),
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleHygieneIssueResolvedInFirestore(
  logId: string,
  resolved: boolean
): Promise<void> {
  const path = `hygieneLogs/${logId}`;
  try {
    await updateDoc(doc(db, 'hygieneLogs', logId), {
      completionStatus: resolved ? 'Resolved' : 'Issue Reported',
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitFeedbackInFirestore(params: {
  studentId: string;
  studentName: string;
  orderId: string;
  foodQualityRating: number;
  hygieneRating: number;
  serviceRating: number;
  comment: string;
}): Promise<void> {
  const feedbackId = `fb-${Date.now().toString(36)}`;
  const path = `feedback/${feedbackId}`;
  try {
    await setDoc(doc(db, 'feedback', feedbackId), {
      feedbackId,
      studentId: params.studentId,
      studentName: params.studentName.slice(0, 120),
      orderId: params.orderId,
      foodQualityRating: params.foodQualityRating,
      hygieneRating: params.hygieneRating,
      serviceRating: params.serviceRating,
      comment: params.comment.trim().slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationReadInFirestore(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateAppSettingsInFirestore(
  updates: Partial<AppSettingsRecord>
): Promise<void> {
  const path = 'appSettings/canteen';
  try {
    const refDoc = doc(db, 'appSettings', 'canteen');
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      await setDoc(refDoc, {
        settingId: 'canteen',
        kitchenOnline: updates.kitchenOnline ?? true,
        collegeEmailDomain: updates.collegeEmailDomain ?? 'pccoer.in',
        enforceCollegeDomain: updates.enforceCollegeDomain ?? false,
        packagingFee: updates.packagingFee ?? 5,
        fridgeTempC: updates.fridgeTempC ?? 3.8,
        pointsPerOrder: updates.pointsPerOrder ?? 10,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    await updateDoc(refDoc, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addStaffMemberInFirestore(params: {
  uid: string;
  fullName: string;
  email: string;
  counter: number;
}): Promise<void> {
  const cleanUid = sanitizeId(params.uid);
  const path = `staff/${cleanUid}`;
  try {
    await setDoc(doc(db, 'staff', cleanUid), {
      uid: cleanUid,
      fullName: params.fullName.trim().slice(0, 120),
      email: params.email.trim().slice(0, 160),
      counter: params.counter,
      active: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleStaffActiveInFirestore(
  uid: string,
  active: boolean
): Promise<void> {
  const cleanUid = sanitizeId(uid);
  const path = `staff/${cleanUid}`;
  try {
    await updateDoc(doc(db, 'staff', cleanUid), { active });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStaffMemberInFirestore(uid: string): Promise<void> {
  const cleanUid = sanitizeId(uid);
  const path = `staff/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'staff', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

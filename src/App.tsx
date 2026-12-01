import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { onMessage } from 'firebase/messaging';
import { AuthModal } from './components/AuthModal.tsx';
import { LoginHeader, type LoginRoleTab } from './components/LoginHeader.tsx';
import { OrderConfirmationView } from './components/OrderConfirmationView.tsx';
import { OrderTrackingView } from './components/OrderTrackingView.tsx';
import {
  PaymentCheckoutView,
  type PayuCheckoutSession,
  type PayuGatewayMode,
} from './components/PaymentCheckoutView.tsx';
import { SelectPickupTimeView } from './components/SelectPickupTimeView.tsx';
import { StaffLogin } from './components/StaffLogin.tsx';
import type { StudentScreen } from './components/StudentHeader.tsx';
import { StudentLogin } from './components/StudentLogin.tsx';
import { StudentOrdersView } from './components/StudentOrdersView.tsx';
import { StudentProfileView } from './components/StudentProfileView.tsx';
import { StaffDashboard } from './pages/StaffDashboard.tsx';
import { StudentDashboard } from './pages/StudentDashboard.tsx';
import { initialCanteenState } from './data/initialData.ts';
import { auth, getMessagingIfSupported, testConnection } from './firebase.ts';
import {
  addStaffMemberInFirestore,
  createFoodItemInFirestore,
  createHygieneIssueInFirestore,
  createTimeSlotInFirestore,
  deleteFoodItemInFirestore,
  deleteStaffMemberInFirestore,
  ensureUserProfile,
  markNotificationReadInFirestore,
  placeOrderTransaction,
  seedInitialFirestoreData,
  subscribeAppSettings,
  subscribeFeedback,
  subscribeFoodItems,
  subscribeHygieneLogs,
  subscribeNotifications,
  subscribeOrders,
  subscribePayments,
  subscribeStaffRoster,
  subscribeTimeSlots,
  submitFeedbackInFirestore,
  toggleHygieneIssueResolvedInFirestore,
  toggleHygieneLogInFirestore,
  toggleStaffActiveInFirestore,
  toggleTimeSlotInFirestore,
  updateAppSettingsInFirestore,
  updateFoodItemInFirestore,
  updateOrderStatusInFirestore,
  updateUserProfileInFirestore,
  uploadFoodImage,
  verifyPickupQRInFirestore,
} from './services/firestoreService.ts';
import type {
  AppSettingsRecord,
  CanteenState,
  CartItem,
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
} from './types/canteen.ts';

interface PendingPayuDraft {
  txnid: string;
  cart: CartItem[];
  slotId: string;
  method: PaymentMethod;
  provider: string;
  discountAmount: number;
  mode: PayuGatewayMode;
}

const PENDING_PAYU_STORAGE_KEY = 'pccoer_pending_payu';

export default function App() {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [student, setStudent] = useState<StudentProfile>({
    ...initialCanteenState.student,
    uid: undefined,
    role: 'student',
  });

  // Live Firestore collections (with initial preview fallback before seeding)
  const [liveMenu, setLiveMenu] = useState<MenuItem[]>([]);
  const [liveSlots, setLiveSlots] = useState<TimeSlot[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [feedbackList, setFeedbackList] = useState<FeedbackRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [hygieneChecklist, setHygieneChecklist] = useState<HygieneChecklistItem[]>(
    initialCanteenState.hygieneChecklist
  );
  const [hygieneReports, setHygieneReports] = useState<HygieneReport[]>([]);
  const [staffRoster, setStaffRoster] = useState<StaffMemberRecord[]>([]);
  const [appSettings, setAppSettings] = useState<AppSettingsRecord | null>(null);

  const [mode, setMode] = useState<'student' | 'admin' | 'login'>(() => {
    const hash = window.location.hash.toLowerCase();
    if (hash === '#login' || hash === '#student-login' || hash === '#staff-login') {
      return 'login';
    }
    return 'student';
  });
  const [loginRoleTab, setLoginRoleTab] = useState<LoginRoleTab>(() => {
    return window.location.hash.toLowerCase() === '#staff-login' ? 'staff' : 'student';
  });
  const [studentScreen, setStudentScreen] = useState<StudentScreen>('home');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string>('slot-morning');
  const [activeOrderId, setActiveOrderId] = useState<string>('');
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [payuMode, setPayuMode] = useState<PayuGatewayMode>('sandbox-test');
  const [payuSession, setPayuSession] = useState<PayuCheckoutSession | null>(null);

  const isCatalogSeeded = liveMenu.length > 0 && liveSlots.length > 0;
  const kitchenOnline = appSettings?.kitchenOnline ?? true;
  const menu = liveMenu.length > 0 ? liveMenu : initialCanteenState.menu;
  const slots = liveSlots.length > 0 ? liveSlots : initialCanteenState.slots;

  const isSignedIn = Boolean(fbUser);
  const isVerifiedUser = Boolean(
    fbUser && (fbUser.emailVerified || Boolean(fbUser.phoneNumber))
  );

  useEffect(() => {
    const formatReadableError = (raw: unknown): string | null => {
      const msg = raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : '';
      if (!msg) return null;
      try {
        const parsed = JSON.parse(msg) as { error?: string; path?: string };
        if (parsed?.error) {
          return `Database access error${parsed.path ? ` (${parsed.path})` : ''}: ${parsed.error}`;
        }
      } catch {
        // Ignore non-JSON errors
      }
      return null;
    };

    const onUnhandled = (e: PromiseRejectionEvent) => {
      const formatted = formatReadableError(e.reason);
      if (formatted) {
        setRuntimeError(formatted);
      }
    };
    const onErr = (e: ErrorEvent) => {
      const formatted = formatReadableError(e.error || e.message);
      if (formatted) {
        setRuntimeError(formatted);
      }
    };
    window.addEventListener('unhandledrejection', onUnhandled);
    window.addEventListener('error', onErr);
    return () => {
      window.removeEventListener('unhandledrejection', onUnhandled);
      window.removeEventListener('error', onErr);
    };
  }, []);

  // Startup health check + PayU config check + FCM foreground listener
  useEffect(() => {
    testConnection();
    fetch('/api/payments/payu/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { mode?: PayuGatewayMode } | null) => {
        if (cfg?.mode) setPayuMode(cfg.mode);
      })
      .catch(() => {});

    let unsubMsg: (() => void) | undefined;
    getMessagingIfSupported().then((messaging) => {
      if (!messaging) return;
      unsubMsg = onMessage(messaging, (payload) => {
        if (payload.notification?.title) {
          setNotifications((prev) => [
            {
              id: `fcm-${Date.now()}`,
              title: payload.notification?.title || 'Canteen Update',
              message: payload.notification?.body || '',
              time: 'Just now',
              read: false,
            },
            ...prev,
          ]);
        }
      });
    });

    return () => {
      unsubMsg?.();
    };
  }, []);

  // Public Firestore subscriptions (Menu, Time Slots, Canteen Settings)
  useEffect(() => {
    const unsubFood = subscribeFoodItems(setLiveMenu);
    const unsubSlots = subscribeTimeSlots(setLiveSlots);
    const unsubSettings = subscribeAppSettings(setAppSettings);
    return () => {
      unsubFood();
      unsubSlots();
      unsubSettings();
    };
  }, []);

  // Auth state + user-scoped Firestore listeners
  const syncSignedInUser = useCallback(async (user: FirebaseUser | null) => {
    setFbUser(user);
    if (!user) {
      setStudent({
        ...initialCanteenState.student,
        uid: undefined,
        role: 'student',
      });
      setOrders([]);
      setPayments([]);
      setFeedbackList([]);
      setNotifications([]);
      setStaffRoster([]);
      setMode((prev) => (prev === 'admin' ? 'student' : prev));
      return;
    }

    const profile = await ensureUserProfile(user);
    setStudent(profile);
    if (profile.role === 'admin') {
      await seedInitialFirestoreData(user.uid, profile.name);
    }
  }, []);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      syncSignedInUser(user).catch((err) => {
        console.error('Auth sync error:', err);
      });
    });
    return () => unsubAuth();
  }, [syncSignedInUser]);

  useEffect(() => {
    if (!fbUser || !student.uid) return;

    const unsubOrders = subscribeOrders(student.uid, student.role, setOrders);
    const unsubNotifs = subscribeNotifications(student.uid, setNotifications);
    const unsubPayments = subscribePayments(student.uid, student.role, setPayments);
    const unsubFeedback = subscribeFeedback(student.uid, student.role, setFeedbackList);

    let unsubHygiene: (() => void) | undefined;
    let unsubStaff: (() => void) | undefined;

    if (student.role === 'staff' || student.role === 'admin') {
      unsubHygiene = subscribeHygieneLogs((checklist, reports) => {
        if (checklist.length > 0) setHygieneChecklist(checklist);
        setHygieneReports(reports);
      });
    }
    if (student.role === 'admin') {
      unsubStaff = subscribeStaffRoster(setStaffRoster);
    }

    return () => {
      unsubOrders();
      unsubNotifs();
      unsubPayments();
      unsubFeedback();
      unsubHygiene?.();
      unsubStaff?.();
    };
  }, [fbUser, student.uid, student.role]);

  const handleRefreshUser = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await syncSignedInUser(auth.currentUser);
  };

  const openLoginPortal = useCallback((role: LoginRoleTab = 'student') => {
    setLoginRoleTab(role);
    setMode('login');
    window.location.hash = role === 'staff' ? '#staff-login' : '#student-login';
  }, []);

  const closeLoginPortal = useCallback(() => {
    setMode('student');
    if (
      window.location.hash === '#login' ||
      window.location.hash === '#student-login' ||
      window.location.hash === '#staff-login'
    ) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash === '#staff-login') {
        setLoginRoleTab('staff');
        setMode('login');
      } else if (hash === '#student-login' || hash === '#login') {
        setLoginRoleTab('student');
        setMode('login');
      } else if (hash === '#staff-dashboard') {
        if (student.role === 'staff' || student.role === 'admin') {
          setMode('admin');
        } else {
          setLoginRoleTab('staff');
          setMode('login');
        }
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [student.role]);

  const handleSignOut = async () => {
    await signOut(auth);
    setCart([]);
    setMode('student');
    setStudentScreen('home');
  };

  const handleOpenAdmin = () => {
    if (student.role === 'staff' || student.role === 'admin') {
      setMode('admin');
    } else {
      openLoginPortal('staff');
    }
  };

  const handleOpenStudentAuth = () => {
    if (isSignedIn && !isVerifiedUser) {
      setAuthModalOpen(true);
    } else {
      openLoginPortal('student');
    }
  };

  const combinedState: CanteenState = useMemo(
    () => ({
      student,
      menu,
      slots,
      orders,
      payments,
      feedback: feedbackList,
      hygieneChecklist,
      hygieneReports,
      notifications,
      staffRoster,
      appSettings: appSettings || undefined,
      fridgeTempC: appSettings?.fridgeTempC ?? 3.8,
      kitchenOnline: appSettings?.kitchenOnline ?? true,
      baseline: {
        historicalOrdersToday: 0,
        historicalSalesToday: 0,
        historicalPendingToday: 0,
        historicalCompletedToday: 0,
        historicalCancelledToday: 0,
      },
    }),
    [
      student,
      menu,
      slots,
      orders,
      payments,
      feedbackList,
      hygieneChecklist,
      hygieneReports,
      notifications,
      staffRoster,
      appSettings,
    ]
  );

  const activeOrder = useMemo(() => {
    const byId = orders.find((o) => o.id === activeOrderId || o.docId === activeOrderId);
    if (byId) return byId;
    return orders.find((o) => o.studentId === student.uid) || orders[0];
  }, [orders, activeOrderId, student.uid]);

  const selectedSlot = useMemo(() => {
    return (
      slots.find((s) => s.id === selectedSlotId) ||
      slots.find((s) => !s.isClosed && s.maxCapacity - s.bookedCount > 0) ||
      slots[0]
    );
  }, [slots, selectedSlotId]);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartTotalWithFee =
    cartCount > 0 ? cart.reduce((sum, i) => sum + i.price * i.quantity, 0) + 5 : 0;

  const getEffectivePrice = (item: MenuItem) => {
    const disc = item.surplusDiscountPercent || 0;
    return disc > 0 ? Math.max(1, Math.round(item.price * (1 - disc / 100))) : item.price;
  };

  const handleAddToCart = (item: MenuItem) => {
    if (item.stock <= 0) return;
    const effectivePrice = getEffectivePrice(item);
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItemId === item.id);
      if (existing) {
        if (existing.quantity >= item.stock) return prev;
        return prev.map((c) =>
          c.menuItemId === item.id ? { ...c, price: effectivePrice, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { menuItemId: item.id, name: item.name, price: effectivePrice, quantity: 1 }];
    });
  };

  const handleUpdateCartQty = (menuItemId: string, delta: number) => {
    const menuItem = menu.find((m) => m.id === menuItemId);
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.menuItemId !== menuItemId) return c;
          const nextQty = c.quantity + delta;
          if (menuItem && nextQty > menuItem.stock) return c;
          return { ...c, quantity: nextQty };
        })
        .filter((c) => c.quantity > 0)
    );
  };

  const finalizePayuTransaction = useCallback(
    async (draft: PendingPayuDraft) => {
      setIsPaying(true);
      setPaymentError(null);
      try {
        const verifyRes = await fetch('/api/payments/payu/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            txnid: draft.txnid,
            mode: draft.mode,
            method: draft.method,
            provider: draft.provider,
          }),
        });
        const verifyData = (await verifyRes.json()) as {
          verified?: boolean;
          txnid?: string;
          mihpayid?: string;
          transactionReference?: string;
          error?: string;
        };
        if (!verifyRes.ok || !verifyData.verified || !verifyData.transactionReference) {
          setPaymentError(verifyData.error || 'PayU payment verification failed on server.');
          return;
        }

        const createdOrder = await placeOrderTransaction({
          student,
          cart: draft.cart,
          slotId: draft.slotId,
          paymentMethod: draft.method,
          paymentProvider: draft.provider,
          transactionReference: verifyData.transactionReference,
          payuTxnId: verifyData.txnid || draft.txnid,
          payuMihpayId: verifyData.mihpayid,
          redeemPoints: draft.discountAmount > 0,
        });

        sessionStorage.removeItem(PENDING_PAYU_STORAGE_KEY);
        setPayuSession(null);
        setStudent((prev) => ({
          ...prev,
          points: Math.max(
            0,
            prev.points - (draft.discountAmount > 0 ? 50 : 0) + (createdOrder.pointsEarned || 10)
          ),
        }));
        setActiveOrderId(createdOrder.id);
        setCart([]);
        setRedeemPoints(false);
        setStudentScreen('confirmation');
      } catch (err) {
        setPaymentError(
          err instanceof Error ? err.message : 'Unable to complete PayU payment verification.'
        );
      } finally {
        setIsPaying(false);
      }
    },
    [student]
  );

  // Resume PayU callback redirect if PayU returned in the same browser tab
  useEffect(() => {
    if (!fbUser || !isVerifiedUser || !student.uid) return;
    const params = new URLSearchParams(window.location.search);
    const returnedTxnId = params.get('payu_txnid');
    const returnedStatus = params.get('payu_status');
    if (!returnedTxnId) return;

    const cleanUrl = window.location.pathname + (window.location.hash || '');
    window.history.replaceState(null, '', cleanUrl);

    let savedDraft: PendingPayuDraft | null = null;
    try {
      const raw = sessionStorage.getItem(PENDING_PAYU_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PendingPayuDraft;
        if (parsed.txnid === returnedTxnId) {
          savedDraft = parsed;
          setCart(parsed.cart);
          setSelectedSlotId(parsed.slotId);
        }
      }
    } catch {
      savedDraft = null;
    }

    setStudentScreen('checkout');

    if (returnedStatus !== 'success') {
      sessionStorage.removeItem(PENDING_PAYU_STORAGE_KEY);
      setPayuSession(null);
      setPaymentError('PayU transaction was declined or cancelled. No order was placed.');
      return;
    }

    if (savedDraft) {
      void finalizePayuTransaction(savedDraft);
    }
  }, [fbUser, isVerifiedUser, student.uid, finalizePayuTransaction]);

  // Listen for PayU callback postMessage + poll status when awaiting PayU tab confirmation
  useEffect(() => {
    if (!payuSession?.awaitingConfirmation) return;

    let stopped = false;

    const handleStatusCheck = async () => {
      try {
        const res = await fetch(`/api/payments/payu/status/${encodeURIComponent(payuSession.txnid)}`);
        if (!res.ok) return;
        const statusData = (await res.json()) as {
          status?: 'pending' | 'success' | 'failed';
          verified?: boolean;
          error?: string;
        };
        if (stopped) return;

        if (statusData.status === 'success' && statusData.verified) {
          stopped = true;
          await finalizePayuTransaction({
            txnid: payuSession.txnid,
            cart,
            slotId: selectedSlot?.id || selectedSlotId,
            method: payuSession.method,
            provider: payuSession.provider,
            discountAmount: payuSession.discountAmount,
            mode: payuSession.mode,
          });
        } else if (statusData.status === 'failed') {
          stopped = true;
          sessionStorage.removeItem(PENDING_PAYU_STORAGE_KEY);
          setPayuSession(null);
          setPaymentError(statusData.error || 'PayU payment failed or was cancelled.');
        }
      } catch {
        // Keep polling transiently
      }
    };

    const onMessageEvent = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; txnid?: string } | null;
      if (data?.type === 'PAYU_PAYMENT_RESULT' && data.txnid === payuSession.txnid) {
        void handleStatusCheck();
      }
    };

    window.addEventListener('message', onMessageEvent);
    const interval = window.setInterval(() => {
      void handleStatusCheck();
    }, 1500);

    return () => {
      stopped = true;
      window.removeEventListener('message', onMessageEvent);
      window.clearInterval(interval);
    };
  }, [payuSession, cart, selectedSlot, selectedSlotId, finalizePayuTransaction]);

  const handlePay = async (method: PaymentMethod, provider: string) => {
    if (!selectedSlot || cart.length === 0) return;
    if (!isSignedIn || !isVerifiedUser) {
      setAuthModalOpen(true);
      return;
    }

    setIsPaying(true);
    setPaymentError(null);
    try {
      const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const discountAmount = redeemPoints && student.points >= 50 && subtotal > 10 ? 10 : 0;

      // Step 1: Create server-side PayU transaction & SHA-512 hash
      const createRes = await fetch('/api/payments/payu/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((c) => ({ name: c.name, price: c.price, quantity: c.quantity })),
          discountAmount,
          packagingFee: 5,
          studentName: student.name,
          studentEmail: student.email || fbUser?.email || 'student@pccoer.in',
          studentPhone: student.phone || fbUser?.phoneNumber || '9999999999',
          slotId: selectedSlot.id,
          method,
          provider,
        }),
      });
      const orderInit = (await createRes.json()) as {
        mode?: PayuGatewayMode;
        txnid?: string;
        amount?: string;
        actionUrl?: string | null;
        formFields?: Record<string, string> | null;
        error?: string;
      };
      if (!createRes.ok || !orderInit.txnid) {
        setPaymentError(orderInit.error || 'Could not initialize PayU payment gateway.');
        return;
      }

      const activeMode: PayuGatewayMode = orderInit.mode || 'sandbox-test';
      const draft: PendingPayuDraft = {
        txnid: orderInit.txnid,
        cart,
        slotId: selectedSlot.id,
        method,
        provider,
        discountAmount,
        mode: activeMode,
      };

      // Step 2: If PayU Live or Test credentials are configured, prepare signed PayU Hosted Checkout form
      if (
        (activeMode === 'payu-test' || activeMode === 'payu-live') &&
        orderInit.actionUrl &&
        orderInit.formFields
      ) {
        sessionStorage.setItem(PENDING_PAYU_STORAGE_KEY, JSON.stringify(draft));
        setPayuSession({
          txnid: orderInit.txnid,
          actionUrl: orderInit.actionUrl,
          amount: orderInit.amount || String(subtotal + 5 - discountAmount),
          mode: activeMode,
          method,
          provider,
          discountAmount,
          formFields: orderInit.formFields,
          awaitingConfirmation: false,
        });
        return;
      }

      // Sandbox Test Mode when PAYU_MERCHANT_KEY / PAYU_MERCHANT_SALT are not configured
      await finalizePayuTransaction(draft);
    } catch (err) {
      setPaymentError(
        err instanceof Error ? err.message : 'Unable to complete PayU payment initialization.'
      );
    } finally {
      setIsPaying(false);
    }
  };

  const handleMarkNotificationsRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await Promise.all(unread.map((n) => markNotificationReadInFirestore(n.id)));
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    const target = orders.find((o) => o.docId === orderId || o.id === orderId);
    if (!target) return;
    await updateOrderStatusInFirestore(target, status);
  };

  const handleCancelOrder = async (order: Order) => {
    await updateOrderStatusInFirestore(order, 'Cancelled');
  };

  const handleVerifyQR = async (code: string) => {
    return verifyPickupQRInFirestore(code, orders);
  };

  const handleSubmitFeedback = async (payload: {
    orderId: string;
    foodQualityRating: number;
    hygieneRating: number;
    serviceRating: number;
    comment: string;
  }) => {
    if (!student.uid) return;
    await submitFeedbackInFirestore({
      studentId: student.uid,
      studentName: student.name,
      ...payload,
    });
  };

  const handleUpdateProfile = async (
    updates: Partial<Pick<StudentProfile, 'name' | 'department' | 'academicYear' | 'rollNo' | 'phone'>>
  ) => {
    if (!student.uid) return;
    await updateUserProfileInFirestore(student.uid, updates);
    setStudent((prev) => ({ ...prev, ...updates }));
  };

  const handleSeedSampleData = async () => {
    if (!student.uid) return;
    await seedInitialFirestoreData(student.uid, student.name);
  };

  const renderMainView = () => {
    if (mode === 'login') {
      return (
        <div className="min-h-screen bg-[#F7F9FC] flex flex-col">
          <LoginHeader
            activeRole={loginRoleTab}
            onSelectRole={(role) => openLoginPortal(role)}
            onBackToCanteen={closeLoginPortal}
          />
          {loginRoleTab === 'staff' ? (
            <StaffLogin
              onSuccess={() => {
                setMode('admin');
                window.location.hash = '#staff-dashboard';
              }}
              onSwitchToStudent={() => openLoginPortal('student')}
            />
          ) : (
            <StudentLogin
              appSettings={appSettings}
              onSuccess={() => {
                closeLoginPortal();
                setStudentScreen('home');
              }}
              onSwitchToStaff={() => openLoginPortal('staff')}
            />
          )}
        </div>
      );
    }

    if (mode === 'admin' && (student.role === 'staff' || student.role === 'admin')) {
      return (
        <StaffDashboard
          state={combinedState}
          userRole={student.role}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onVerifyQR={handleVerifyQR}
          onCreateMenuItem={createFoodItemInFirestore}
          onUpdateMenuItem={updateFoodItemInFirestore}
          onDeleteMenuItem={deleteFoodItemInFirestore}
          onCreateSlot={createTimeSlotInFirestore}
          onToggleSlot={async (id, isClosed) => {
            const slot = slots.find((s) => s.id === id);
            if (slot) await toggleTimeSlotInFirestore(slot, isClosed);
          }}
          onToggleHygieneItem={(id, checked) =>
            toggleHygieneLogInFirestore(id, checked, student.uid, student.name)
          }
          onSubmitHygieneReport={async (payload) => {
            if (!student.uid) return;
            await createHygieneIssueInFirestore({
              staffId: student.uid,
              staffName: student.name,
              ...payload,
            });
          }}
          onToggleHygieneReportResolved={async (id) => {
            const rep = hygieneReports.find((r) => r.id === id);
            if (rep) await toggleHygieneIssueResolvedInFirestore(id, !rep.resolved);
          }}
          onToggleKitchenOnline={(online) =>
            updateAppSettingsInFirestore({ kitchenOnline: online })
          }
          onUploadFoodImage={uploadFoodImage}
          onSeedSampleData={handleSeedSampleData}
          onUpdateAppSettings={updateAppSettingsInFirestore}
          onAddStaffMember={addStaffMemberInFirestore}
          onToggleStaffActive={toggleStaffActiveInFirestore}
          onDeleteStaffMember={deleteStaffMemberInFirestore}
          onBackToStudent={() => setMode('student')}
        />
      );
    }

    switch (studentScreen) {
      case 'slots':
        return (
          <SelectPickupTimeView
            student={student}
            notifications={notifications}
            slots={slots}
            selectedSlotId={selectedSlot?.id || 'slot-morning'}
            onSelectSlot={setSelectedSlotId}
            onBack={() => setStudentScreen('home')}
            onContinue={() => {
              setPaymentError(null);
              setStudentScreen('checkout');
            }}
            onNavigate={setStudentScreen}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onOpenAdmin={handleOpenAdmin}
            isSignedIn={isSignedIn}
            onOpenAuth={handleOpenStudentAuth}
            onSignOut={handleSignOut}
          />
        );

      case 'checkout':
        return (
          <PaymentCheckoutView
            student={student}
            notifications={notifications}
            cart={cart}
            selectedSlot={selectedSlot}
            isSubmitting={isPaying}
            serverError={paymentError}
            onUpdateCartQty={handleUpdateCartQty}
            onChangeSlot={() => setStudentScreen('slots')}
            onBack={() => setStudentScreen('slots')}
            onPay={handlePay}
            onNavigate={setStudentScreen}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onOpenAdmin={handleOpenAdmin}
            isSignedIn={isSignedIn}
            isVerifiedUser={isVerifiedUser}
            isCatalogSeeded={isCatalogSeeded}
            kitchenOnline={kitchenOnline}
            redeemPoints={redeemPoints}
            onToggleRedeemPoints={setRedeemPoints}
            onOpenAuth={handleOpenStudentAuth}
            onSignOut={handleSignOut}
            payuMode={payuMode}
            payuSession={payuSession}
            onLaunchPayu={() => {
              setPayuSession((prev) => (prev ? { ...prev, awaitingConfirmation: true } : prev));
            }}
            onCancelPayu={() => {
              sessionStorage.removeItem(PENDING_PAYU_STORAGE_KEY);
              setPayuSession(null);
              setPaymentError(null);
            }}
          />
        );

      case 'confirmation':
        return activeOrder ? (
          <OrderConfirmationView
            student={student}
            notifications={notifications}
            order={activeOrder}
            onTrackLive={() => setStudentScreen('tracking')}
            onGoHome={() => setStudentScreen('home')}
            onNavigate={setStudentScreen}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onOpenAdmin={handleOpenAdmin}
          />
        ) : (
          <StudentOrdersView
            student={student}
            notifications={notifications}
            orders={orders}
            feedbackList={feedbackList}
            cartCount={cartCount}
            cartTotal={cartTotalWithFee}
            onTrackOrder={(orderId) => {
              setActiveOrderId(orderId);
              setStudentScreen('tracking');
            }}
            onShowQR={(orderId) => {
              setActiveOrderId(orderId);
              setStudentScreen('confirmation');
            }}
            onNavigate={setStudentScreen}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onOpenAdmin={handleOpenAdmin}
            onCancelOrder={handleCancelOrder}
            onSubmitFeedback={handleSubmitFeedback}
            isSignedIn={isSignedIn}
            onOpenAuth={handleOpenStudentAuth}
            onSignOut={handleSignOut}
          />
        );

      case 'tracking':
        return (
          <OrderTrackingView
            student={student}
            notifications={notifications}
            order={activeOrder}
            onShowQR={() => setStudentScreen('confirmation')}
            onBack={() => setStudentScreen('home')}
            onNavigate={setStudentScreen}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onOpenAdmin={handleOpenAdmin}
            onCancelOrder={handleCancelOrder}
            isSignedIn={isSignedIn}
            onOpenAuth={handleOpenStudentAuth}
            onSignOut={handleSignOut}
          />
        );

      case 'orders':
        return (
          <StudentOrdersView
            student={student}
            notifications={notifications}
            orders={orders}
            feedbackList={feedbackList}
            cartCount={cartCount}
            cartTotal={cartTotalWithFee}
            onTrackOrder={(orderId) => {
              setActiveOrderId(orderId);
              setStudentScreen('tracking');
            }}
            onShowQR={(orderId) => {
              setActiveOrderId(orderId);
              setStudentScreen('confirmation');
            }}
            onNavigate={setStudentScreen}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onOpenAdmin={handleOpenAdmin}
            onCancelOrder={handleCancelOrder}
            onSubmitFeedback={handleSubmitFeedback}
            isSignedIn={isSignedIn}
            onOpenAuth={handleOpenStudentAuth}
            onSignOut={handleSignOut}
          />
        );

      case 'profile':
        return (
          <StudentProfileView
            student={student}
            notifications={notifications}
            orderCount={orders.length}
            cartCount={cartCount}
            cartTotal={cartTotalWithFee}
            isSignedIn={isSignedIn}
            emailVerified={Boolean(fbUser?.emailVerified)}
            onNavigate={setStudentScreen}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onOpenAdmin={handleOpenAdmin}
            onOpenAuth={handleOpenStudentAuth}
            onOpenStaffLogin={() => openLoginPortal('staff')}
            onSignOut={handleSignOut}
            onUpdateProfile={handleUpdateProfile}
          />
        );

      case 'home':
      default:
        return (
          <StudentDashboard
            student={student}
            menu={menu}
            slots={slots}
            activeOrder={
              orders.find((o) => o.status !== 'Collected' && o.status !== 'Cancelled') ||
              activeOrder
            }
            notifications={notifications}
            cart={cart}
            onAddToCart={handleAddToCart}
            onUpdateCartQty={handleUpdateCartQty}
            onNavigate={setStudentScreen}
            onTrackOrder={(orderId) => {
              setActiveOrderId(orderId);
              setStudentScreen('tracking');
            }}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onOpenAdmin={handleOpenAdmin}
            isSignedIn={isSignedIn}
            emailVerified={Boolean(fbUser?.emailVerified || fbUser?.phoneNumber)}
            isCatalogSeeded={isCatalogSeeded}
            kitchenOnline={kitchenOnline}
            onSeedCatalog={handleSeedSampleData}
            onOpenAuth={handleOpenStudentAuth}
            onOpenStaffLogin={() => openLoginPortal('staff')}
            onSignOut={handleSignOut}
          />
        );
    }
  };

  return (
    <>
      {runtimeError && (
        <div className="bg-danger-soft text-on-danger-soft px-4 py-2 text-[12px] font-body flex items-center justify-between gap-3 border-b border-danger/20">
          <span>{runtimeError}</span>
          <button
            type="button"
            onClick={() => setRuntimeError(null)}
            className="font-label font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
      {renderMainView()}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        fbUser={fbUser}
        appSettings={appSettings}
        onRefreshUser={handleRefreshUser}
      />
    </>
  );
}

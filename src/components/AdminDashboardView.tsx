import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppSettingsRecord,
  CanteenState,
  FoodCategory,
  MenuItem,
  Order,
  OrderStatus,
  UserRole,
} from '../types/canteen.ts';
import { SafeImage } from './SafeImage.tsx';

type AdminTab = 'overview' | 'menu' | 'slots' | 'staff' | 'hygiene';

interface AdminDashboardViewProps {
  state: CanteenState;
  userRole: UserRole;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onVerifyQR: (code: string) => Promise<{ ok: boolean; message: string }>;
  onCreateMenuItem: (payload: {
    name: string;
    category: FoodCategory;
    description: string;
    price: number;
    stock: number;
    imageUrl?: string;
    isVegetarian?: boolean;
    allergens?: string;
    preparationTime?: number;
  }) => Promise<void>;
  onUpdateMenuItem: (id: string, payload: Partial<MenuItem>) => Promise<void>;
  onDeleteMenuItem: (id: string) => Promise<void>;
  onCreateSlot: (payload: {
    name: string;
    window: string;
    maxCapacity: number;
    cutoffTime?: string;
  }) => Promise<void>;
  onToggleSlot: (id: string, isClosed: boolean) => Promise<void>;
  onToggleHygieneItem: (id: string, checked: boolean) => Promise<void>;
  onSubmitHygieneReport: (payload: {
    title: string;
    area: string;
    severity: 'Low' | 'Medium' | 'High';
  }) => Promise<void>;
  onToggleHygieneReportResolved: (id: string) => Promise<void>;
  onToggleKitchenOnline: (online: boolean) => Promise<void>;
  onUploadFoodImage?: (file: File, itemKey: string) => Promise<string>;
  onSeedSampleData?: () => Promise<void>;
  onUpdateAppSettings?: (updates: Partial<AppSettingsRecord>) => Promise<void>;
  onAddStaffMember?: (params: {
    uid: string;
    fullName: string;
    email: string;
    counter: number;
  }) => Promise<void>;
  onToggleStaffActive?: (uid: string, active: boolean) => Promise<void>;
  onDeleteStaffMember?: (uid: string) => Promise<void>;
  onBackToStudent: () => void;
}

export function AdminDashboardView({
  state,
  userRole,
  onUpdateOrderStatus,
  onVerifyQR,
  onCreateMenuItem,
  onUpdateMenuItem,
  onDeleteMenuItem,
  onCreateSlot,
  onToggleSlot,
  onToggleHygieneItem,
  onSubmitHygieneReport,
  onToggleHygieneReportResolved,
  onToggleKitchenOnline,
  onUploadFoodImage,
  onSeedSampleData,
  onUpdateAppSettings,
  onAddStaffMember,
  onToggleStaffActive,
  onDeleteStaffMember,
  onBackToStudent,
}: AdminDashboardViewProps) {
  const isAdmin = userRole === 'admin';
  const [activeTab, setActiveTab] = useState<AdminTab>(isAdmin ? 'overview' : 'staff');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Overview filters & reporting period
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [orderSearch, setOrderSearch] = useState('');
  const [slotFilter, setSlotFilter] = useState('all');
  const [seeding, setSeeding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Modals & forms
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState({
    name: '',
    category: 'Snacks' as FoodCategory,
    description: '',
    price: '30',
    stock: '25',
    imageUrl: '',
    isVegetarian: true,
    isSpecial: false,
    allergens: '',
    preparationTime: '4',
    surplusDiscountPercent: '0',
  });

  const [showAddSlotModal, setShowAddSlotModal] = useState(false);
  const [slotForm, setSlotForm] = useState({
    name: '',
    window: '',
    maxCapacity: '40',
    cutoffTime: '',
  });

  const [showHygieneModal, setShowHygieneModal] = useState(false);
  const [hygieneForm, setHygieneForm] = useState({
    title: '',
    area: 'Counter 2',
    severity: 'Medium' as 'Low' | 'Medium' | 'High',
  });

  // Camera & manual QR verification
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [menuSearch, setMenuSearch] = useState('');

  // Settings & Staff forms
  const [fridgeTempInput, setFridgeTempInput] = useState(String(state.fridgeTempC ?? 3.8));
  const [domainInput, setDomainInput] = useState(
    state.appSettings?.collegeEmailDomain || 'pccoer.in'
  );
  const [enforceDomain, setEnforceDomain] = useState(
    Boolean(state.appSettings?.enforceCollegeDomain)
  );
  const [staffForm, setStaffForm] = useState({
    uid: '',
    fullName: '',
    email: '',
    counter: '2',
  });
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);

  const runAction = async (fn: () => Promise<void>) => {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Unable to complete action.';
      try {
        const parsed = JSON.parse(msg) as { error?: string; path?: string };
        if (parsed?.error) msg = `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
      } catch {
        // Plain message
      }
      setActionError(msg);
    }
  };

  useEffect(() => {
    setFridgeTempInput(String(state.fridgeTempC ?? 3.8));
    if (state.appSettings) {
      setDomainInput(state.appSettings.collegeEmailDomain);
      setEnforceDomain(state.appSettings.enforceCollegeDomain);
    }
  }, [state.fridgeTempC, state.appSettings]);

  // Clean up camera stream on unmount or tab change
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (activeTab !== 'staff') stopCamera();
    return () => stopCamera();
  }, [activeTab]);

  // Period-filtered orders for Daily / Weekly / Monthly reporting
  const periodOrders = useMemo(() => {
    const now = Date.now();
    const cutoff =
      reportPeriod === 'daily'
        ? now - 24 * 60 * 60 * 1000
        : reportPeriod === 'weekly'
          ? now - 7 * 24 * 60 * 60 * 1000
          : now - 30 * 24 * 60 * 60 * 1000;
    return state.orders.filter((o) => !o.createdAtMs || o.createdAtMs >= cutoff);
  }, [state.orders, reportPeriod]);

  const metrics = useMemo(() => {
    const activeNonFinal = periodOrders.filter(
      (o) => o.status !== 'Collected' && o.status !== 'Cancelled'
    ).length;
    const collected = periodOrders.filter((o) => o.status === 'Collected').length;
    const cancelled = periodOrders.filter((o) => o.status === 'Cancelled').length;
    const totalSales = periodOrders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + o.totalAmount, 0);

    return {
      totalOrders: periodOrders.length,
      totalSales,
      pendingOrders: activeNonFinal,
      completedOrders: collected,
      cancelledOrders: cancelled,
    };
  }, [periodOrders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return state.orders.filter((o) => {
      const slotOk = slotFilter === 'all' || o.slotId === slotFilter;
      const textOk =
        !q ||
        o.id.toLowerCase().includes(q) ||
        o.studentName.toLowerCase().includes(q) ||
        (o.qrCodeToken || '').toLowerCase().includes(q);
      return slotOk && textOk;
    });
  }, [state.orders, orderSearch, slotFilter]);

  const staffQueueOrders = useMemo(() => {
    const priority: Record<OrderStatus, number> = {
      Verified: 1,
      Placed: 2,
      Preparing: 3,
      Ready: 4,
      Collected: 5,
      Cancelled: 6,
    };
    return [...state.orders].sort((a, b) => priority[a.status] - priority[b.status]);
  }, [state.orders]);

  const popularItems = useMemo(() => {
    return [...state.menu].sort((a, b) => b.soldToday - a.soldToday).slice(0, 4);
  }, [state.menu]);

  const lowStockItems = useMemo(() => {
    return state.menu.filter((m) => m.stock <= 5);
  }, [state.menu]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return state.menu;
    return state.menu.filter(
      (m) => m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
    );
  }, [state.menu, menuSearch]);

  const navTabs: Array<{ id: AdminTab; label: string; icon: string }> = useMemo(() => {
    const all: Array<{ id: AdminTab; label: string; icon: string; adminOnly?: boolean }> = [
      { id: 'overview', label: 'Admin Overview', icon: 'dashboard', adminOnly: true },
      { id: 'menu', label: 'Menu & Stock', icon: 'restaurant_menu', adminOnly: true },
      { id: 'slots', label: 'Time Slots', icon: 'schedule', adminOnly: true },
      { id: 'staff', label: 'Staff Queue & QR', icon: 'qr_code_scanner' },
      { id: 'hygiene', label: 'Hygiene & Safety', icon: 'clean_hands' },
    ];
    return all.filter((t) => isAdmin || !t.adminOnly);
  }, [isAdmin]);

  const getOrderStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'Preparing':
        return 'bg-accent-soft text-light-secondary';
      case 'Ready':
      case 'Collected':
        return 'bg-success-soft text-on-success-soft';
      case 'Cancelled':
        return 'bg-danger-soft text-on-danger-soft';
      default:
        return 'bg-light-surface-container text-light-on-surface-variant';
    }
  };

  const renderOrderAction = (ord: Order) => {
    if (ord.status === 'Verified' || ord.status === 'Placed') {
      return (
        <button
          type="button"
          onClick={() => runAction(() => onUpdateOrderStatus(ord.docId || ord.id, 'Preparing'))}
          className="px-gutter-md py-1 rounded-DEFAULT bg-light-surface-container text-light-primary font-label text-[12px] font-semibold hover:bg-light-surface-container-high whitespace-nowrap"
        >
          Start Prep
        </button>
      );
    }
    if (ord.status === 'Preparing') {
      return (
        <button
          type="button"
          onClick={() => runAction(() => onUpdateOrderStatus(ord.docId || ord.id, 'Ready'))}
          className="px-gutter-md py-1 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:opacity-95 whitespace-nowrap"
        >
          Mark Ready
        </button>
      );
    }
    if (ord.status === 'Ready') {
      return (
        <button
          type="button"
          onClick={() => runAction(() => onUpdateOrderStatus(ord.docId || ord.id, 'Collected'))}
          className="px-gutter-md py-1 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low text-light-primary font-label text-[12px] font-semibold hover:border-light-primary whitespace-nowrap"
        >
          Mark Collected
        </button>
      );
    }
    return (
      <span className="font-label text-[12px] text-light-on-surface-variant">
        {ord.status}
      </span>
    );
  };

  const handleQrSubmit = async (codeToVerify: string) => {
    if (!codeToVerify.trim()) return;
    await runAction(async () => {
      const res = await onVerifyQR(codeToVerify);
      setQrResult(res);
      if (res.ok) setQrInput('');
    });
  };

  const startCameraScanner = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported in this browser. Enter the Order ID or QR Token manually.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);

      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
          };
        }
      ).BarcodeDetector;

      if (!BarcodeDetectorCtor) {
        setCameraError(
          'Live camera active, but automatic QR decoding requires Chromium BarcodeDetector. Type the printed Order ID or token below.'
        );
        return;
      }

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      const scanLoop = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0 && codes[0].rawValue) {
            stopCamera();
            await handleQrSubmit(codes[0].rawValue);
            return;
          }
        } catch {
          // Ignore single frame errors
        }
        if (streamRef.current) {
          requestAnimationFrame(scanLoop);
        }
      };
      requestAnimationFrame(scanLoop);
    } catch {
      setCameraError('Camera permission denied or unavailable. Use manual token verification below.');
    }
  };

  const openAddItemModal = () => {
    setEditingItem(null);
    setUploadError(null);
    setItemForm({
      name: '',
      category: 'Snacks',
      description: '',
      price: '30',
      stock: '25',
      imageUrl: '',
      isVegetarian: true,
      isSpecial: false,
      allergens: '',
      preparationTime: '4',
      surplusDiscountPercent: '0',
    });
    setShowAddItemModal(true);
  };

  const openEditItemModal = (item: MenuItem) => {
    setEditingItem(item);
    setUploadError(null);
    setItemForm({
      name: item.name,
      category: item.category,
      description: item.description,
      price: String(item.price),
      stock: String(item.stock),
      imageUrl: item.imageUrl || '',
      isVegetarian: item.isVegetarian ?? true,
      isSpecial: Boolean(item.isSpecial),
      allergens: item.allergens || '',
      preparationTime: String(item.preparationTime ?? 4),
      surplusDiscountPercent: String(item.surplusDiscountPercent ?? 0),
    });
    setShowAddItemModal(true);
  };

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadFoodImage) return;
    setUploadingImg(true);
    setUploadError(null);
    try {
      const url = await onUploadFoodImage(file, itemForm.name || 'food-item');
      setItemForm((prev) => ({ ...prev, imageUrl: url }));
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? `Upload failed (${err.message}). You can paste an image URL below instead.`
          : 'Firebase Storage upload failed. Paste an image URL below instead.'
      );
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(itemForm.price);
    const stock = Number(itemForm.stock);
    const prep = Number(itemForm.preparationTime);
    const surplus = Number(itemForm.surplusDiscountPercent);
    if (!itemForm.name.trim() || !Number.isFinite(price) || price <= 0) return;

    await runAction(async () => {
      if (editingItem) {
        await onUpdateMenuItem(editingItem.id, {
          name: itemForm.name.trim(),
          category: itemForm.category,
          description: itemForm.description.trim(),
          price,
          stock: Number.isFinite(stock) && stock >= 0 ? stock : 0,
          imageUrl: itemForm.imageUrl.trim() || editingItem.imageUrl,
          isVegetarian: itemForm.isVegetarian,
          isSpecial: itemForm.isSpecial,
          allergens: itemForm.allergens.trim(),
          preparationTime: Number.isFinite(prep) ? prep : 4,
          surplusDiscountPercent: Number.isFinite(surplus) ? surplus : 0,
        });
      } else {
        await onCreateMenuItem({
          name: itemForm.name.trim(),
          category: itemForm.category,
          description: itemForm.description.trim() || 'Freshly prepared',
          price,
          stock: Number.isFinite(stock) && stock >= 0 ? stock : 20,
          imageUrl: itemForm.imageUrl.trim() || undefined,
          isVegetarian: itemForm.isVegetarian,
          allergens: itemForm.allergens.trim(),
          preparationTime: Number.isFinite(prep) ? prep : 4,
        });
      }
      setShowAddItemModal(false);
    });
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const maxCapacity = Number(slotForm.maxCapacity);
    if (!slotForm.name.trim() || !slotForm.window.trim() || !Number.isFinite(maxCapacity)) return;
    await runAction(async () => {
      await onCreateSlot({
        name: slotForm.name.trim(),
        window: slotForm.window.trim(),
        maxCapacity,
        cutoffTime: slotForm.cutoffTime.trim() || undefined,
      });
      setSlotForm({ name: '', window: '', maxCapacity: '40', cutoffTime: '' });
      setShowAddSlotModal(false);
    });
  };

  const handleSaveHygieneReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hygieneForm.title.trim()) return;
    await runAction(async () => {
      await onSubmitHygieneReport(hygieneForm);
      setHygieneForm({ title: '', area: 'Counter 2', severity: 'Medium' });
      setShowHygieneModal(false);
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateAppSettings) return;
    const temp = Number(fridgeTempInput);
    await runAction(async () => {
      await onUpdateAppSettings({
        fridgeTempC: Number.isFinite(temp) ? temp : 3.8,
        collegeEmailDomain: domainInput.trim().toLowerCase() || 'pccoer.in',
        enforceCollegeDomain: enforceDomain,
      });
      setSettingsSavedMsg('Canteen settings updated in Cloud Firestore.');
      setTimeout(() => setSettingsSavedMsg(null), 3000);
    });
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddStaffMember || !staffForm.uid.trim() || !staffForm.fullName.trim()) return;
    await runAction(async () => {
      await onAddStaffMember({
        uid: staffForm.uid.trim(),
        fullName: staffForm.fullName.trim(),
        email: staffForm.email.trim(),
        counter: Number(staffForm.counter) || 2,
      });
      setStaffForm({ uid: '', fullName: '', email: '', counter: '2' });
    });
  };

  return (
    <div className="min-h-screen flex bg-light-surface-container-low text-light-on-surface">
      {/* Left Navigation Rail (Desktop) */}
      <aside className="hidden lg:flex w-60 shrink-0 min-h-screen bg-light-surface border-r border-light-outline-variant p-gutter-lg flex-col justify-between sticky top-0 h-screen">
        <div className="flex flex-col gap-gutter-xl">
          <div className="flex items-center gap-gutter-sm">
            <div className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                storefront
              </span>
            </div>
            <div>
              <span className="block font-headline text-[14px] font-semibold text-light-primary">
                PCCOER Canteen
              </span>
              <span className="block font-body text-[12px] text-light-on-surface-variant">
                {isAdmin ? 'Admin Portal' : 'Staff Portal'}
              </span>
            </div>
          </div>

          <nav aria-label="Dashboard sections" className="flex flex-col gap-gutter-xs">
            {navTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-DEFAULT font-label text-[13px] font-semibold text-left transition-colors min-h-[40px] ${
                    active
                      ? 'bg-light-primary text-light-on-primary'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-gutter-sm">
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md">
            <span className="block font-label text-[12px] font-semibold text-light-on-surface">
              PCCOER Ravet Campus
            </span>
            <span className="block font-body text-[12px] text-light-on-surface-variant tabular-nums">
              {state.student.name} ({userRole})
            </span>
          </div>

          <button
            type="button"
            onClick={onBackToStudent}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface hover:bg-light-surface-container font-label text-[13px] font-semibold text-light-primary transition-colors min-h-[40px]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Student Ordering App</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 bg-light-surface h-full p-gutter-lg flex flex-col justify-between border-r border-light-outline-variant">
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between">
                <span className="font-headline text-[15px] font-bold text-light-primary">
                  PCCOER Staff Portal
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close menu"
                  className="p-1 text-light-on-surface-variant"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
              <nav className="flex flex-col gap-1">
                {navTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-DEFAULT font-label text-[13px] font-semibold text-left ${
                      activeTab === tab.id
                        ? 'bg-light-primary text-light-on-primary'
                        : 'text-light-on-surface-variant hover:bg-light-surface-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                ))}
              </nav>
            </div>
            <button
              type="button"
              onClick={onBackToStudent}
              className="w-full py-2.5 rounded-DEFAULT border border-light-outline-variant font-label text-[13px] font-semibold text-light-primary"
            >
              ← Student Ordering App
            </button>
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-gutter-lg md:px-gutter-xl py-gutter-md flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open staff menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>
            <div className="min-w-0">
              <h1 className="font-headline text-[18px] md:text-[22px] leading-[28px] font-semibold text-light-on-surface truncate">
                Admin &amp; Staff Operations
              </h1>
              <p className="font-body text-[12px] text-light-on-surface-variant truncate">
                Real-Time Cloud Firestore Sync · PCCOER Ravet
              </p>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm md:gap-gutter-md shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => runAction(() => onToggleKitchenOnline(!state.kitchenOnline))}
                className={`hidden sm:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-label text-[12px] font-semibold whitespace-nowrap ${
                  state.kitchenOnline
                    ? 'bg-success-soft text-on-success-soft'
                    : 'bg-danger-soft text-on-danger-soft'
                }`}
              >
                {state.kitchenOnline ? 'Kitchen Online' : 'Kitchen Paused'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('staff')}
              className="inline-flex items-center gap-gutter-xs px-gutter-md md:px-gutter-lg py-gutter-sm rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:opacity-95 whitespace-nowrap min-h-[38px]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                qr_code_scanner
              </span>
              <span>Scan Pickup QR</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-xl max-w-[1440px] w-full mx-auto">
          {actionError && (
            <div className="rounded-lg bg-danger-soft text-on-danger-soft p-gutter-md flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[13px] font-body">
                <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                <span>{actionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="font-label text-[12px] font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
          {/* TAB 1: ADMIN OVERVIEW */}
          {activeTab === 'overview' && isAdmin && (
            <section className="flex flex-col gap-gutter-xl">
              {onSeedSampleData && state.menu.length === 0 && (
                <div className="rounded-lg bg-accent-soft text-light-secondary p-gutter-md flex items-center justify-between gap-3 flex-wrap">
                  <span className="font-body text-[13px] font-semibold">
                    Firestore food catalog is empty. Seed initial PCCOER menu items, slots, and hygiene checklist?
                  </span>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={async () => {
                      setSeeding(true);
                      try {
                        await onSeedSampleData();
                      } finally {
                        setSeeding(false);
                      }
                    }}
                    className="px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[12px] font-semibold"
                  >
                    {seeding ? 'Seeding...' : 'Seed Sample Canteen Data'}
                  </button>
                </div>
              )}

              {/* Sales Report Period Selector */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
                  Live Sales &amp; Order Analytics
                </h2>
                <div className="inline-flex rounded-DEFAULT border border-light-outline-variant bg-light-surface p-0.5">
                  {(['daily', 'weekly', 'monthly'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setReportPeriod(p)}
                      className={`px-3 py-1 rounded-sm font-label text-[12px] font-semibold capitalize ${
                        reportPeriod === p
                          ? 'bg-light-primary text-light-on-primary'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5 KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-gutter-md md:gap-gutter-lg">
                <article className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                    Total Orders ({reportPeriod})
                  </span>
                  <span className="font-headline text-[30px] md:text-[34px] leading-[40px] font-bold text-light-on-surface tabular-nums">
                    {metrics.totalOrders}
                  </span>
                  <span className="font-body text-[12px] text-success">Firestore live count</span>
                </article>

                <article className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                    Revenue ({reportPeriod})
                  </span>
                  <span className="font-headline text-[30px] md:text-[34px] leading-[40px] font-bold text-light-primary tabular-nums">
                    ₹{metrics.totalSales.toLocaleString('en-IN')}
                  </span>
                  <span className="font-body text-[12px] text-light-on-surface-variant">
                    Verified orders
                  </span>
                </article>

                <article className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                    Pending / Active
                  </span>
                  <span className="font-headline text-[30px] md:text-[34px] leading-[40px] font-bold text-light-secondary tabular-nums">
                    {metrics.pendingOrders}
                  </span>
                  <span className="font-body text-[12px] text-light-on-surface-variant">
                    In kitchen queue
                  </span>
                </article>

                <article className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                    Collected
                  </span>
                  <span className="font-headline text-[30px] md:text-[34px] leading-[40px] font-bold text-light-on-surface tabular-nums">
                    {metrics.completedOrders}
                  </span>
                  <span className="font-body text-[12px] text-light-on-surface-variant">
                    QR verified pickups
                  </span>
                </article>

                <article className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-1 col-span-2 md:col-span-1">
                  <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
                    Cancelled
                  </span>
                  <span className="font-headline text-[30px] md:text-[34px] leading-[40px] font-bold text-danger tabular-nums">
                    {metrics.cancelledOrders}
                  </span>
                  <span className="font-body text-[12px] text-light-on-surface-variant">
                    {((metrics.cancelledOrders / Math.max(1, metrics.totalOrders)) * 100).toFixed(1)}%
                    rate
                  </span>
                </article>
              </div>

              {/* Middle Row */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
                {/* Today's Booking Statistics */}
                <div className="lg:col-span-5 rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                  <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
                    Slot Demand Statistics
                  </h2>
                  <div className="flex flex-col gap-gutter-md">
                    {state.slots.map((slot) => {
                      const pct = Math.min(
                        100,
                        Math.round((slot.bookedCount / Math.max(1, slot.maxCapacity)) * 100)
                      );
                      const barColor =
                        pct >= 100
                          ? 'bg-danger'
                          : pct >= 75
                            ? 'bg-accent'
                            : 'bg-light-primary';
                      const countColor =
                        pct >= 100
                          ? 'text-danger'
                          : pct >= 75
                            ? 'text-light-secondary'
                            : 'text-light-on-surface-variant';

                      return (
                        <div key={slot.id}>
                          <div className="flex justify-between text-[12px] mb-1 gap-2">
                            <span className="font-title text-[14px] font-semibold">
                              {slot.name} ({slot.window.replace(/ AM| PM/g, '')})
                            </span>
                            <span className={`tabular-nums shrink-0 ${countColor}`}>
                              {slot.bookedCount} / {slot.maxCapacity} booked
                            </span>
                          </div>
                          <div className="w-full h-2.5 rounded-full bg-light-surface-container overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Popular Food Items */}
                <div className="lg:col-span-4 rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                  <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
                    Popular Food Items
                  </h2>
                  <ul className="divide-y divide-light-outline-variant">
                    {popularItems.map((item) => (
                      <li
                        key={item.id}
                        className="py-gutter-sm flex items-center justify-between gap-2"
                      >
                        <span className="font-title text-[14px] font-semibold">{item.name}</span>
                        <span className="font-body text-[12px] text-light-on-surface-variant tabular-nums">
                          {item.soldToday} sold · ₹
                          {(item.soldToday * item.price).toLocaleString('en-IN')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Low-Stock Alerts */}
                <div className="lg:col-span-3 rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                  <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
                    Low-Stock Alerts
                  </h2>
                  {lowStockItems.length === 0 ? (
                    <p className="font-body text-[13px] text-success">
                      All menu items adequately stocked.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-gutter-sm">
                      {lowStockItems.map((item) => (
                        <li
                          key={item.id}
                          className={`p-gutter-sm rounded-DEFAULT flex items-center justify-between gap-2 ${
                            item.stock <= 0
                              ? 'bg-danger-soft text-on-danger-soft'
                              : 'bg-accent-soft text-light-secondary'
                          }`}
                        >
                          <span className="font-label text-[12px] font-semibold truncate">
                            {item.name}
                          </span>
                          <span className="font-label text-[12px] font-semibold tabular-nums shrink-0">
                            {item.stock <= 0 ? 'Sold out' : `${item.stock} left`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Live Order Management Table */}
              <div className="rounded-lg bg-light-surface border border-light-outline-variant overflow-hidden">
                <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between gap-3 flex-wrap">
                  <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
                    Live Order Management
                  </h2>
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      type="search"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search Order ID or student..."
                      className="px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low text-[12px]"
                    />
                    <select
                      value={slotFilter}
                      onChange={(e) => setSlotFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low text-[12px]"
                    >
                      <option value="all">All Break Slots</option>
                      {state.slots.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Order ID
                        </th>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Student
                        </th>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Items
                        </th>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Slot
                        </th>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Amount
                        </th>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Status
                        </th>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {filteredOrders.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-gutter-lg py-8 text-center font-body text-[13px] text-light-on-surface-variant"
                          >
                            No matching orders in Firestore yet.
                          </td>
                        </tr>
                      ) : (
                        filteredOrders.map((ord) => (
                          <tr
                            key={ord.docId || ord.id}
                            className="hover:bg-light-surface-container-low/50"
                          >
                            <td className="px-gutter-lg py-gutter-md font-mono text-[13px] font-medium tabular-nums whitespace-nowrap">
                              {ord.id}
                            </td>
                            <td className="px-gutter-lg py-gutter-md font-body text-[14px] whitespace-nowrap">
                              {ord.studentName}
                            </td>
                            <td className="px-gutter-lg py-gutter-md font-body text-[14px]">
                              {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                            </td>
                            <td className="px-gutter-lg py-gutter-md font-mono text-[13px] tabular-nums whitespace-nowrap">
                              {ord.slotShortTime}
                            </td>
                            <td className="px-gutter-lg py-gutter-md font-body text-[14px] tabular-nums whitespace-nowrap">
                              ₹{ord.totalAmount}
                            </td>
                            <td className="px-gutter-lg py-gutter-md whitespace-nowrap">
                              <span
                                className={`px-gutter-sm py-0.5 rounded-full font-label text-[12px] font-semibold ${getOrderStatusBadge(
                                  ord.status
                                )}`}
                              >
                                {ord.status}
                              </span>
                            </td>
                            <td className="px-gutter-lg py-gutter-md whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                {renderOrderAction(ord)}
                                {ord.status !== 'Collected' && ord.status !== 'Cancelled' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      runAction(() =>
                                        onUpdateOrderStatus(ord.docId || ord.id, 'Cancelled')
                                      )
                                    }
                                    className="px-2 py-1 rounded-DEFAULT font-label text-[12px] font-semibold text-danger hover:bg-danger-soft/60"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Payment Records Table */}
              {state.payments && state.payments.length > 0 && (
                <div className="rounded-lg bg-light-surface border border-light-outline-variant overflow-hidden">
                  <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
                    <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
                      Verified Payment Records
                    </h2>
                    <span className="font-body text-[12px] text-light-on-surface-variant">
                      {state.payments.length} transactions
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                        <tr>
                          <th className="px-gutter-lg py-gutter-sm font-label text-[12px] font-semibold text-light-on-surface-variant">
                            Transaction Ref
                          </th>
                          <th className="px-gutter-lg py-gutter-sm font-label text-[12px] font-semibold text-light-on-surface-variant">
                            Order
                          </th>
                          <th className="px-gutter-lg py-gutter-sm font-label text-[12px] font-semibold text-light-on-surface-variant">
                            Provider
                          </th>
                          <th className="px-gutter-lg py-gutter-sm font-label text-[12px] font-semibold text-light-on-surface-variant">
                            Amount
                          </th>
                          <th className="px-gutter-lg py-gutter-sm font-label text-[12px] font-semibold text-light-on-surface-variant">
                            Status
                          </th>
                          <th className="px-gutter-lg py-gutter-sm font-label text-[12px] font-semibold text-light-on-surface-variant">
                            Verified
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant text-[13px]">
                        {state.payments.slice(0, 12).map((p) => (
                          <tr key={p.paymentId}>
                            <td className="px-gutter-lg py-2.5 font-mono">{p.transactionReference}</td>
                            <td className="px-gutter-lg py-2.5 font-mono">{p.orderId}</td>
                            <td className="px-gutter-lg py-2.5">{p.paymentProvider}</td>
                            <td className="px-gutter-lg py-2.5 font-semibold tabular-nums">
                              ₹{p.amount}
                            </td>
                            <td className="px-gutter-lg py-2.5">
                              <span className="px-2 py-0.5 rounded-full bg-success-soft text-on-success-soft font-label text-[11px] font-semibold">
                                {p.paymentStatus}
                              </span>
                            </td>
                            <td className="px-gutter-lg py-2.5 text-light-on-surface-variant">
                              {p.verifiedAt}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* TAB 2: MENU & STOCK MANAGEMENT */}
          {activeTab === 'menu' && isAdmin && (
            <section className="flex flex-col gap-gutter-lg">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
                <h2 className="font-headline text-[22px] font-semibold text-light-on-surface">
                  Menu &amp; Inventory Management
                </h2>
                <div className="flex items-center gap-gutter-sm">
                  <input
                    type="search"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Filter menu items..."
                    className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface text-[13px] focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={openAddItemModal}
                    className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold whitespace-nowrap min-h-[40px]"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      add
                    </span>
                    <span>Add Food Item</span>
                  </button>
                </div>
              </div>

              <div className="rounded-lg bg-light-surface border border-light-outline-variant overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Item
                        </th>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Category
                        </th>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Price
                        </th>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Available Qty
                        </th>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Status
                        </th>
                        <th className="px-gutter-lg py-gutter-md font-label text-[13px] font-semibold text-light-on-surface-variant">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {filteredMenu.map((item) => (
                        <tr key={item.id}>
                          <td className="px-gutter-lg py-gutter-md font-title text-[14px] font-semibold">
                            <div className="flex items-center gap-2">
                              <SafeImage
                                src={item.imageUrl}
                                alt={item.name}
                                className="w-9 h-9 rounded object-cover shrink-0"
                              />
                              <div>
                                <span>{item.name}</span>
                                {(item.surplusDiscountPercent || 0) > 0 && (
                                  <span className="ml-2 px-1.5 py-0.5 rounded-full bg-accent-soft text-light-secondary font-label text-[10px] font-semibold">
                                    -{item.surplusDiscountPercent}% Surplus
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-gutter-lg py-gutter-md font-body text-[14px]">
                            {item.category}
                          </td>
                          <td className="px-gutter-lg py-gutter-md font-body text-[14px] tabular-nums">
                            ₹{item.price}
                          </td>
                          <td className="px-gutter-lg py-gutter-md font-body text-[14px] tabular-nums">
                            {item.stock}
                          </td>
                          <td className="px-gutter-lg py-gutter-md">
                            {item.stock <= 0 ? (
                              <span className="px-gutter-sm py-0.5 rounded-full bg-danger-soft text-on-danger-soft font-label text-[12px] font-semibold">
                                Sold out
                              </span>
                            ) : item.stock <= 5 ? (
                              <span className="px-gutter-sm py-0.5 rounded-full bg-accent-soft text-light-secondary font-label text-[12px] font-semibold">
                                Low stock
                              </span>
                            ) : (
                              <span className="px-gutter-sm py-0.5 rounded-full bg-success-soft text-on-success-soft font-label text-[12px] font-semibold">
                                Available
                              </span>
                            )}
                          </td>
                          <td className="px-gutter-lg py-gutter-md">
                            <div className="flex items-center gap-gutter-sm">
                              {item.stock <= 5 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    runAction(() =>
                                      onUpdateMenuItem(item.id, { stock: item.stock + 20 })
                                    )
                                  }
                                  className="font-label text-[12px] font-semibold text-light-primary hover:underline"
                                >
                                  Restock
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(() =>
                                    onUpdateMenuItem(item.id, {
                                      surplusDiscountPercent:
                                        (item.surplusDiscountPercent || 0) > 0 ? 0 : 20,
                                    })
                                  )
                                }
                                className="font-label text-[12px] font-semibold text-light-secondary hover:underline"
                              >
                                {(item.surplusDiscountPercent || 0) > 0 ? 'Clear Disc' : 'Surplus -20%'}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditItemModal(item)}
                                className="font-label text-[12px] font-semibold text-light-primary hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => runAction(() => onDeleteMenuItem(item.id))}
                                className="font-label text-[12px] font-semibold text-danger hover:underline"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* TAB 3: TIME SLOT MANAGEMENT */}
          {activeTab === 'slots' && isAdmin && (
            <section className="flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between gap-gutter-md flex-wrap">
                <h2 className="font-headline text-[22px] font-semibold text-light-on-surface">
                  Break Time-Slot Configuration
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddSlotModal(true)}
                  className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold min-h-[40px]"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    add
                  </span>
                  <span>Create Time Slot</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
                {state.slots.map((slot) => {
                  const remaining = Math.max(0, slot.maxCapacity - slot.bookedCount);
                  const isClosed = slot.isClosed || remaining <= 0;
                  const isAlmostFull = !isClosed && remaining <= 8;

                  return (
                    <article
                      key={slot.id}
                      className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md"
                    >
                      <div className="flex flex-col gap-gutter-md">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <h3 className="font-headline text-[18px] font-semibold">{slot.name}</h3>
                            <p
                              className={`font-mono text-[13px] tabular-nums ${
                                isClosed ? 'text-light-on-surface-variant' : 'text-light-primary'
                              }`}
                            >
                              {slot.window}
                            </p>
                            {slot.cutoffTime && (
                              <span className="font-body text-[11px] text-light-on-surface-variant">
                                Cutoff: {slot.cutoffTime}
                              </span>
                            )}
                          </div>
                          {isClosed ? (
                            <span className="px-gutter-sm py-0.5 rounded-full bg-danger-soft text-on-danger-soft font-label text-[12px] font-semibold">
                              Closed
                            </span>
                          ) : isAlmostFull ? (
                            <span className="px-gutter-sm py-0.5 rounded-full bg-accent-soft text-light-secondary font-label text-[12px] font-semibold">
                              Almost Full
                            </span>
                          ) : (
                            <span className="px-gutter-sm py-0.5 rounded-full bg-success-soft text-on-success-soft font-label text-[12px] font-semibold">
                              Open
                            </span>
                          )}
                        </div>
                        <p className="font-body text-[14px] text-light-on-surface-variant tabular-nums">
                          Capacity: {slot.maxCapacity} · Remaining: {remaining}
                        </p>
                      </div>

                      {isClosed ? (
                        <button
                          type="button"
                          onClick={() => runAction(() => onToggleSlot(slot.id, false))}
                          className="px-gutter-md py-gutter-xs rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[12px] font-semibold min-h-[38px]"
                        >
                          Reopen Slot
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => runAction(() => onToggleSlot(slot.id, true))}
                          className="px-gutter-md py-gutter-xs rounded-DEFAULT border border-light-outline-variant font-label text-[12px] font-semibold hover:border-light-primary min-h-[38px]"
                        >
                          Close Bookings
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* TAB 4: STAFF QUEUE & QR SCANNER */}
          {activeTab === 'staff' && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              <div className="lg:col-span-7 rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                <h2 className="font-headline text-[18px] font-semibold">
                  Staff Preparation Queue
                </h2>
                {staffQueueOrders.length === 0 ? (
                  <p className="font-body text-[13px] text-light-on-surface-variant py-6 text-center">
                    No active student orders in the queue right now.
                  </p>
                ) : (
                  <div className="flex flex-col gap-gutter-sm">
                    {staffQueueOrders.map((ord) => (
                      <div
                        key={ord.docId || ord.id}
                        className="p-gutter-md rounded-DEFAULT bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-gutter-md flex-wrap"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[13px] font-semibold tabular-nums">
                              {ord.id}
                            </span>
                            <span className="font-body text-[12px] text-light-on-surface-variant">
                              {ord.studentName} · {ord.slotShortTime}
                            </span>
                          </div>
                          <p className="font-body text-[12px] text-light-on-surface-variant mt-0.5">
                            {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                          </p>
                        </div>

                        {ord.status === 'Ready' ? (
                          <div className="flex items-center gap-2">
                            <span className="px-gutter-sm py-0.5 rounded-full bg-success-soft text-on-success-soft font-label text-[12px] font-semibold">
                              Ready at Counter {ord.counter}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleQrSubmit(ord.qrCodeToken || ord.id)}
                              className="px-gutter-md py-1.5 rounded-DEFAULT border border-light-outline-variant bg-light-surface font-label text-[12px] font-semibold text-light-primary hover:border-light-primary"
                            >
                              Verify &amp; Handover
                            </button>
                          </div>
                        ) : (
                          renderOrderAction(ord)
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col items-center text-center gap-gutter-md">
                <div className="w-14 h-14 rounded-full bg-light-surface-container text-light-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                    qr_code_scanner
                  </span>
                </div>
                <h3 className="font-headline text-[18px] font-semibold">
                  Pickup QR Verification
                </h3>
                <p className="font-body text-[13px] text-light-on-surface-variant">
                  Scan student&apos;s QR code or enter their pickup token / Order ID (e.g.{' '}
                  <span className="font-mono">#PCC-4089</span>) to verify single-use handover.
                </p>

                {cameraActive ? (
                  <div className="w-full flex flex-col gap-2">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-48 rounded-DEFAULT bg-black object-cover"
                    />
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="w-full py-2 rounded-DEFAULT border border-light-outline-variant font-label text-[12px] font-semibold"
                    >
                      Stop Camera Scanner
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={startCameraScanner}
                    className="w-full py-2 rounded-DEFAULT border border-light-primary text-light-primary font-label text-[12px] font-semibold hover:bg-light-surface-container-low"
                  >
                    Open Camera QR Scanner
                  </button>
                )}

                {cameraError && (
                  <p className="font-body text-[12px] text-light-secondary">{cameraError}</p>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleQrSubmit(qrInput);
                  }}
                  className="w-full flex flex-col gap-gutter-sm"
                >
                  <input
                    type="text"
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    placeholder="Enter Order ID or QR Token"
                    className="w-full px-3 py-2.5 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-mono text-[13px] text-center focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="w-full py-gutter-md rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:opacity-95 min-h-[42px]"
                  >
                    Verify &amp; Mark Collected
                  </button>
                </form>

                {qrResult && (
                  <div
                    className={`w-full rounded-DEFAULT p-gutter-sm text-[12px] font-body flex items-center gap-2 text-left ${
                      qrResult.ok
                        ? 'bg-success-soft text-on-success-soft'
                        : 'bg-danger-soft text-on-danger-soft'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px] shrink-0">
                      {qrResult.ok ? 'check_circle' : 'error'}
                    </span>
                    <span>{qrResult.message}</span>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* TAB 5: HYGIENE, FEEDBACK, STAFF & SETTINGS */}
          {activeTab === 'hygiene' && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
                <div className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                  <h2 className="font-headline text-[18px] font-semibold">
                    Daily Hygiene &amp; Cleanliness Checklist
                  </h2>
                  <div className="flex flex-col gap-gutter-sm">
                    {state.hygieneChecklist.map((item) => (
                      <label
                        key={item.id}
                        className="flex items-center justify-between gap-3 p-gutter-sm rounded-DEFAULT bg-light-surface-container-low cursor-pointer hover:bg-light-surface-container"
                      >
                        <div>
                          <span className="block font-body text-[14px] text-light-on-surface">
                            {item.label}
                          </span>
                          {item.verifiedAt && (
                            <span className="font-mono text-[11px] text-light-on-surface-variant">
                              Verified at {item.verifiedAt}
                            </span>
                          )}
                        </div>
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            runAction(() => onToggleHygieneItem(item.id, checked));
                          }}
                          className="rounded text-light-primary focus:ring-light-primary w-4 h-4 accent-[#14532D]"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {state.hygieneReports.length > 0 && (
                  <div className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                    <h3 className="font-headline text-[16px] font-semibold">
                      Logged Hygiene Issues
                    </h3>
                    <ul className="divide-y divide-light-outline-variant">
                      {state.hygieneReports.map((rep) => (
                        <li
                          key={rep.id}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div>
                            <span className="font-title text-[14px] font-semibold text-light-on-surface">
                              {rep.title}
                            </span>
                            <span className="block font-body text-[12px] text-light-on-surface-variant">
                              {rep.area} · {rep.reportedAt}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => runAction(() => onToggleHygieneReportResolved(rep.id))}
                            className={`px-3 py-1 rounded-full font-label text-[12px] font-semibold ${
                              rep.resolved
                                ? 'bg-success-soft text-on-success-soft'
                                : 'bg-accent-soft text-light-secondary'
                            }`}
                          >
                            {rep.resolved ? 'Resolved' : 'Mark Resolved'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Student Feedback Management (Admin) */}
                {isAdmin && (
                  <div className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                    <h3 className="font-headline text-[16px] font-semibold">
                      Student Feedback &amp; Ratings
                    </h3>
                    {!state.feedback || state.feedback.length === 0 ? (
                      <p className="font-body text-[13px] text-light-on-surface-variant">
                        No student ratings submitted yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-light-outline-variant">
                        {state.feedback.map((fb) => (
                          <li key={fb.feedbackId} className="py-3 flex flex-col gap-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-title text-[14px] font-semibold">
                                {fb.studentName} · Order {fb.orderId}
                              </span>
                              <span className="font-mono text-[12px] text-light-primary">
                                Food {fb.foodQualityRating}★ · Hygiene {fb.hygieneRating}★ · Service{' '}
                                {fb.serviceRating}★
                              </span>
                            </div>
                            {fb.comment && (
                              <p className="font-body text-[13px] text-light-on-surface-variant">
                                &ldquo;{fb.comment}&rdquo;
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="lg:col-span-4 flex flex-col gap-gutter-lg">
                <div className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                  <h3 className="font-headline text-[18px] font-semibold">
                    Cold Storage &amp; Logs
                  </h3>
                  <div className="p-gutter-md rounded-DEFAULT bg-success-soft text-on-success-soft">
                    <span className="block font-label text-[12px] font-semibold">
                      Refrigerator Temp
                    </span>
                    <span className="font-headline text-[22px] font-semibold tabular-nums">
                      {state.fridgeTempC}°C · Optimal
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHygieneModal(true)}
                    className="w-full py-gutter-sm rounded-DEFAULT border border-light-outline-variant font-label text-[13px] font-semibold text-light-on-surface hover:border-light-primary min-h-[40px]"
                  >
                    Report Hygiene Issue
                  </button>
                </div>

                {/* Admin Settings & Staff Roster */}
                {isAdmin && onUpdateAppSettings && (
                  <form
                    onSubmit={handleSaveSettings}
                    className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm"
                  >
                    <h3 className="font-headline text-[16px] font-semibold">
                      Canteen Domain &amp; Temp Settings
                    </h3>
                    {settingsSavedMsg && (
                      <span className="text-[12px] text-success font-body">{settingsSavedMsg}</span>
                    )}
                    <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                      <span>Fridge Temp (°C)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={fridgeTempInput}
                        onChange={(e) => setFridgeTempInput(e.target.value)}
                        className="px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant font-body text-[13px] font-normal tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                      <span>College Email Domain</span>
                      <input
                        value={domainInput}
                        onChange={(e) => setDomainInput(e.target.value)}
                        placeholder="pccoer.in"
                        className="px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant font-body text-[13px] font-normal"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-[12px] font-body cursor-pointer py-1">
                      <input
                        type="checkbox"
                        checked={enforceDomain}
                        onChange={(e) => setEnforceDomain(e.target.checked)}
                        className="w-4 h-4 accent-[#14532D]"
                      />
                      <span>Restrict email registration to @{domainInput || 'pccoer.in'}</span>
                    </label>
                    <button
                      type="submit"
                      className="w-full py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[12px] font-semibold"
                    >
                      Save Canteen Settings
                    </button>
                  </form>
                )}

                {isAdmin && onAddStaffMember && (
                  <form
                    onSubmit={handleAddStaff}
                    className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm"
                  >
                    <h3 className="font-headline text-[16px] font-semibold">
                      Assign Counter Staff Role
                    </h3>
                    <input
                      required
                      value={staffForm.uid}
                      onChange={(e) => setStaffForm({ ...staffForm, uid: e.target.value })}
                      placeholder="Firebase User UID"
                      className="px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant font-mono text-[12px]"
                    />
                    <input
                      required
                      value={staffForm.fullName}
                      onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
                      placeholder="Staff Full Name"
                      className="px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant text-[12px]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="email"
                        value={staffForm.email}
                        onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                        placeholder="Staff Email"
                        className="px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant text-[12px]"
                      />
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={staffForm.counter}
                        onChange={(e) => setStaffForm({ ...staffForm, counter: e.target.value })}
                        placeholder="Counter #"
                        className="px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant text-[12px]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2 rounded-DEFAULT border border-light-primary text-light-primary font-label text-[12px] font-semibold"
                    >
                      Authorize Staff UID
                    </button>
                    {state.staffRoster && state.staffRoster.length > 0 && (
                      <ul className="pt-2 border-t border-light-outline-variant text-[12px] space-y-2">
                        {state.staffRoster.map((st) => (
                          <li key={st.uid} className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-semibold truncate block">{st.fullName}</span>
                              <span className="text-[11px] text-light-on-surface-variant">
                                Counter {st.counter} · {st.active ? 'Active' : 'Paused'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {onToggleStaffActive && (
                                <button
                                  type="button"
                                  onClick={() => runAction(() => onToggleStaffActive(st.uid, !st.active))}
                                  className="font-label text-[11px] font-semibold text-light-primary hover:underline"
                                >
                                  {st.active ? 'Pause' : 'Activate'}
                                </button>
                              )}
                              {onDeleteStaffMember && (
                                <button
                                  type="button"
                                  onClick={() => runAction(() => onDeleteStaffMember(st.uid))}
                                  className="font-label text-[11px] font-semibold text-danger hover:underline"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </form>
                )}
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Add / Edit Food Item Modal */}
      {showAddItemModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveMenuItem}
            className="w-full max-w-md rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[18px] font-semibold">
                {editingItem ? `Edit ${editingItem.name}` : 'Add Food Item'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddItemModal(false)}
                className="text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
              <span>Item Name</span>
              <input
                required
                value={itemForm.name}
                onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                placeholder="e.g. Sabudana Khichdi"
                className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
                <span>Category</span>
                <select
                  value={itemForm.category}
                  onChange={(e) =>
                    setItemForm({ ...itemForm, category: e.target.value as FoodCategory })
                  }
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal"
                >
                  <option value="Breakfast">Breakfast</option>
                  <option value="Snacks">Snacks</option>
                  <option value="Meals">Meals</option>
                  <option value="Beverages">Beverages</option>
                  <option value="Fast Food">Fast Food</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
                <span>Price (₹)</span>
                <input
                  required
                  type="number"
                  min={1}
                  value={itemForm.price}
                  onChange={(e) => setItemForm({ ...itemForm, price: e.target.value })}
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal tabular-nums"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
                <span>Qty</span>
                <input
                  required
                  type="number"
                  min={0}
                  value={itemForm.stock}
                  onChange={(e) => setItemForm({ ...itemForm, stock: e.target.value })}
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
                <span>Prep (min)</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={itemForm.preparationTime}
                  onChange={(e) => setItemForm({ ...itemForm, preparationTime: e.target.value })}
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
                <span>Surplus %</span>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={itemForm.surplusDiscountPercent}
                  onChange={(e) =>
                    setItemForm({ ...itemForm, surplusDiscountPercent: e.target.value })
                  }
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal tabular-nums"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
              <span>Description</span>
              <input
                value={itemForm.description}
                onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                placeholder="Served fresh with green chutney"
                className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal"
              />
            </label>
            <div className="grid grid-cols-2 gap-3 items-center">
              <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
                <span>Allergens (optional)</span>
                <input
                  value={itemForm.allergens}
                  onChange={(e) => setItemForm({ ...itemForm, allergens: e.target.value })}
                  placeholder="Gluten, Dairy"
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal text-[12px]"
                />
              </label>
              <div className="flex flex-col gap-1.5 pt-4">
                <label className="flex items-center gap-2 text-[12px] font-label font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={itemForm.isVegetarian}
                    onChange={(e) => setItemForm({ ...itemForm, isVegetarian: e.target.checked })}
                    className="w-4 h-4 accent-[#14532D]"
                  />
                  <span>Pure Vegetarian</span>
                </label>
                {editingItem && (
                  <label className="flex items-center gap-2 text-[12px] font-label font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={itemForm.isSpecial}
                      onChange={(e) => setItemForm({ ...itemForm, isSpecial: e.target.checked })}
                      className="w-4 h-4 accent-[#14532D]"
                    />
                    <span>Feature Today&apos;s Special</span>
                  </label>
                )}
              </div>
            </div>
            <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
              <span>Food Image URL (optional)</span>
              <input
                type="text"
                value={itemForm.imageUrl}
                onChange={(e) => setItemForm({ ...itemForm, imageUrl: e.target.value })}
                placeholder="/src/assets/images/... or https://..."
                className="px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant font-body font-normal text-[12px]"
              />
            </label>
            {onUploadFoodImage && (
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>Or Upload Image to Firebase Storage</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileSelect}
                  className="text-[12px] font-body font-normal"
                />
                {uploadingImg && (
                  <span className="text-[11px] text-light-primary">Uploading to Firebase Storage...</span>
                )}
                {uploadError && (
                  <span className="text-[11px] text-danger">{uploadError}</span>
                )}
                {itemForm.imageUrl && !uploadingImg && !uploadError && (
                  <span className="text-[11px] text-success truncate">
                    Image ready: {itemForm.imageUrl}
                  </span>
                )}
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddItemModal(false)}
                className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant font-label text-[13px] font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploadingImg}
                className="px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold disabled:opacity-50"
              >
                Save Item
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Time Slot Modal */}
      {showAddSlotModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSlot}
            className="w-full max-w-md rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[18px] font-semibold">Create Time Slot</h3>
              <button
                type="button"
                onClick={() => setShowAddSlotModal(false)}
                className="text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
              <span>Slot Name</span>
              <input
                required
                value={slotForm.name}
                onChange={(e) => setSlotForm({ ...slotForm, name: e.target.value })}
                placeholder="e.g. Late Afternoon Break"
                className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal"
              />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
              <span>Time Window</span>
              <input
                required
                value={slotForm.window}
                onChange={(e) => setSlotForm({ ...slotForm, window: e.target.value })}
                placeholder="e.g. 4:30 PM – 4:45 PM"
                className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
                <span>Max Capacity (orders)</span>
                <input
                  required
                  type="number"
                  min={5}
                  value={slotForm.maxCapacity}
                  onChange={(e) => setSlotForm({ ...slotForm, maxCapacity: e.target.value })}
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
                <span>Order Cutoff</span>
                <input
                  value={slotForm.cutoffTime}
                  onChange={(e) => setSlotForm({ ...slotForm, cutoffTime: e.target.value })}
                  placeholder="4:25 PM"
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddSlotModal(false)}
                className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant font-label text-[13px] font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold"
              >
                Create Slot
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report Hygiene Issue Modal */}
      {showHygieneModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveHygieneReport}
            className="w-full max-w-md rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[18px] font-semibold">Report Hygiene Issue</h3>
              <button
                type="button"
                onClick={() => setShowHygieneModal(false)}
                className="text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
              <span>Issue Description</span>
              <input
                required
                value={hygieneForm.title}
                onChange={(e) => setHygieneForm({ ...hygieneForm, title: e.target.value })}
                placeholder="e.g. Sanitizer dispenser refill needed"
                className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
                <span>Area</span>
                <input
                  required
                  value={hygieneForm.area}
                  onChange={(e) => setHygieneForm({ ...hygieneForm, area: e.target.value })}
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal"
                />
              </label>
              <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
                <span>Severity</span>
                <select
                  value={hygieneForm.severity}
                  onChange={(e) =>
                    setHygieneForm({
                      ...hygieneForm,
                      severity: e.target.value as 'Low' | 'Medium' | 'High',
                    })
                  }
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body font-normal"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowHygieneModal(false)}
                className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant font-label text-[13px] font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

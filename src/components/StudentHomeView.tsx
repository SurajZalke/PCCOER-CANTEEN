import { useMemo, useRef, useState } from 'react';
import type {
  CartItem,
  FoodCategory,
  MenuItem,
  Order,
  StudentProfile,
  TimeSlot,
} from '../types/canteen.ts';
import { SafeImage } from './SafeImage.tsx';
import { StudentBottomNav } from './StudentBottomNav.tsx';
import { StudentHeader, type StudentScreen } from './StudentHeader.tsx';
import type { NotificationItem } from '../types/canteen.ts';

interface StudentHomeViewProps {
  student: StudentProfile;
  menu: MenuItem[];
  slots: TimeSlot[];
  activeOrder?: Order;
  notifications: NotificationItem[];
  cart: CartItem[];
  onAddToCart: (item: MenuItem) => void;
  onUpdateCartQty: (menuItemId: string, delta: number) => void;
  onNavigate: (screen: StudentScreen) => void;
  onTrackOrder: (orderId: string) => void;
  onMarkNotificationsRead: () => void;
  onOpenAdmin: () => void;
  isSignedIn?: boolean;
  emailVerified?: boolean;
  isCatalogSeeded?: boolean;
  kitchenOnline?: boolean;
  onSeedCatalog?: () => Promise<void>;
  onOpenAuth?: () => void;
  onOpenStaffLogin?: () => void;
  onSignOut?: () => void;
}

const CATEGORIES: Array<'All' | FoodCategory> = [
  'All',
  'Breakfast',
  'Snacks',
  'Meals',
  'Beverages',
  'Fast Food',
];

export function StudentHomeView({
  student,
  menu,
  slots,
  activeOrder,
  notifications,
  cart,
  onAddToCart,
  onUpdateCartQty,
  onNavigate,
  onTrackOrder,
  onMarkNotificationsRead,
  onOpenAdmin,
  isSignedIn = false,
  emailVerified = true,
  isCatalogSeeded = true,
  kitchenOnline = true,
  onSeedCatalog,
  onOpenAuth,
  onOpenStaffLogin,
  onSignOut,
}: StudentHomeViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | FoodCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [seeding, setSeeding] = useState(false);
  const foodListRef = useRef<HTMLElement | null>(null);

  const nextSlot = useMemo(() => {
    return (
      slots.find((s) => !s.isClosed && s.maxCapacity - s.bookedCount > 0) || slots[0]
    );
  }, [slots]);

  const specialItem = useMemo(() => {
    return menu.find((m) => m.isSpecial) || menu[0];
  }, [menu]);

  const catalogItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menu.filter((item) => {
      // Keep special item in its featured card unless searching or filtering specifically
      if (item.id === specialItem?.id && selectedCategory === 'All' && !q) {
        return false;
      }
      const catMatch = selectedCategory === 'All' || item.category === selectedCategory;
      const textMatch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [menu, selectedCategory, searchQuery, specialItem]);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartSubtotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const cartTotalWithFee = cartCount > 0 ? cartSubtotal + 5 : 0;

  const getQtyInCart = (menuItemId: string) =>
    cart.find((c) => c.menuItemId === menuItemId)?.quantity || 0;

  const getStockBadge = (item: MenuItem) => {
    if (item.stock <= 0) {
      return (
        <span className="shrink-0 px-gutter-sm py-0.5 rounded-full bg-danger-soft text-on-danger-soft font-label text-[12px] font-semibold">
          Sold out
        </span>
      );
    }
    if (item.stock <= 5) {
      return (
        <span className="shrink-0 px-gutter-sm py-0.5 rounded-full bg-accent-soft text-light-secondary font-label text-[12px] font-semibold">
          Only a few left
        </span>
      );
    }
    return (
      <span className="shrink-0 px-gutter-sm py-0.5 rounded-full bg-success-soft text-on-success-soft font-label text-[12px] font-semibold">
        Available
      </span>
    );
  };

  const renderQtyControl = (item: MenuItem) => {
    const qty = getQtyInCart(item.id);
    if (item.stock <= 0) {
      return (
        <button
          type="button"
          disabled
          className="inline-flex items-center px-gutter-md py-1.5 rounded-DEFAULT bg-light-surface-container-high text-light-on-surface-variant font-label text-[13px] font-semibold cursor-not-allowed min-h-[36px]"
        >
          Sold Out
        </button>
      );
    }

    if (qty > 0) {
      return (
        <div className="inline-flex items-center rounded-DEFAULT bg-light-primary text-light-on-primary overflow-hidden min-h-[36px]">
          <button
            type="button"
            aria-label={`Decrease quantity of ${item.name}`}
            onClick={() => onUpdateCartQty(item.id, -1)}
            className="px-2.5 py-1.5 hover:bg-black/15 transition-colors font-label text-[14px] font-semibold"
          >
            −
          </button>
          <span className="px-2 font-mono text-[13px] font-semibold tabular-nums">
            {qty}
          </span>
          <button
            type="button"
            aria-label={`Increase quantity of ${item.name}`}
            disabled={qty >= item.stock}
            onClick={() => onAddToCart(item)}
            className="px-2.5 py-1.5 hover:bg-black/15 transition-colors font-label text-[14px] font-semibold disabled:opacity-40"
          >
            +
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => onAddToCart(item)}
        className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:opacity-95 transition-opacity min-h-[36px]"
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          add
        </span>
        <span>Add</span>
      </button>
    );
  };

  const remainingNextSlot = nextSlot
    ? Math.max(0, nextSlot.maxCapacity - nextSlot.bookedCount)
    : 0;

  const getEffectivePrice = (item: MenuItem) => {
    const disc = item.surplusDiscountPercent || 0;
    return disc > 0 ? Math.max(1, Math.round(item.price * (1 - disc / 100))) : item.price;
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <StudentHeader
        student={student}
        notifications={notifications}
        activeScreen="home"
        onNavigate={onNavigate}
        onMarkNotificationsRead={onMarkNotificationsRead}
        onOpenAdmin={onOpenAdmin}
        isSignedIn={isSignedIn}
        onOpenAuth={onOpenAuth}
        onOpenStaffLogin={onOpenStaffLogin}
        onSignOut={onSignOut}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-page-margin md:px-6 py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-xl">
        {!kitchenOnline && (
          <div className="rounded-lg bg-danger-soft text-on-danger-soft p-gutter-md flex items-center justify-between gap-gutter-md flex-wrap">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                pause_circle
              </span>
              <span className="font-body text-[13px] font-medium">
                Kitchen orders are temporarily paused by the PCCOER canteen admin. You can still browse the live menu.
              </span>
            </div>
          </div>
        )}
        {!isCatalogSeeded && (
          <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md flex-wrap">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
                inventory_2
              </span>
              <span className="font-body text-[13px] text-light-on-surface-variant">
                {student.role === 'admin'
                  ? 'Firestore menu & slot catalog is not initialized yet. Initialize it now to enable live checkout.'
                  : 'Showing preview menu while canteen inventory is being initialized by admin.'}
              </span>
            </div>
            {student.role === 'admin' && onSeedCatalog && (
              <button
                type="button"
                disabled={seeding}
                onClick={async () => {
                  setSeeding(true);
                  try {
                    await onSeedCatalog();
                  } finally {
                    setSeeding(false);
                  }
                }}
                className="px-3 py-1.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[12px] font-semibold disabled:opacity-50"
              >
                {seeding ? 'Initializing...' : 'Initialize Catalog'}
              </button>
            )}
          </div>
        )}
        {isSignedIn && !emailVerified && onOpenAuth && (
          <div className="rounded-lg bg-accent-soft text-light-secondary p-gutter-md flex items-center justify-between gap-gutter-md flex-wrap">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                mark_email_unread
              </span>
              <span className="font-body text-[13px] font-medium">
                Verify your college email address to complete checkout and track live orders.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3 py-1.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[12px] font-semibold"
            >
              Verify Email
            </button>
          </div>
        )}
        {/* Greeting & Search */}
        <section className="flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-md">
          <div className="flex items-center justify-between md:justify-start gap-gutter-md">
            <div>
              <h1 className="font-headline text-[24px] md:text-[32px] leading-[30px] md:leading-[38px] font-bold text-light-on-surface">
                Hello, Student!
              </h1>
              <p className="font-body text-[12px] md:text-[14px] text-light-on-surface-variant">
                {student.name} · {student.department} · {student.campus}
              </p>
            </div>
            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-soft text-on-success-soft font-label text-[12px] font-semibold tabular-nums shrink-0">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                stars
              </span>
              <span>{student.points} pts</span>
            </span>
          </div>

          <label className="relative block w-full md:max-w-sm">
            <span className="sr-only">Search your favourite food</span>
            <span
              className="material-symbols-outlined text-[20px] text-light-outline absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your favourite food..."
              className="w-full pl-10 pr-4 py-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant font-body text-[14px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none min-h-[44px]"
            />
          </label>
        </section>

        {/* Next Available Pickup Slot + Current Order Tracking */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {nextSlot && (
            <div className="rounded-lg bg-light-primary text-light-on-primary p-gutter-lg flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-[12px] font-semibold opacity-90">
                  Next Available Pickup Slot
                </span>
                <span className="font-headline text-[18px] leading-[24px] font-semibold">
                  {nextSlot.name} · {nextSlot.window.replace(/ AM| PM/g, (m, off, str) =>
                    str.indexOf(m, off + 1) === -1 ? m : ''
                  )}
                </span>
                <span className="font-body text-[12px] opacity-90 tabular-nums">
                  {remainingNextSlot} of {nextSlot.maxCapacity} slots open · Est. wait{' '}
                  {nextSlot.estWait}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('slots')}
                className="shrink-0 inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-DEFAULT bg-light-surface text-light-primary font-label text-[13px] font-semibold hover:opacity-95 min-h-[40px] whitespace-nowrap"
              >
                <span>Book Slot</span>
              </button>
            </div>
          )}

          {activeOrder ? (
            <button
              type="button"
              onClick={() => onTrackOrder(activeOrder.id)}
              className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md hover:border-light-primary transition-colors text-left"
            >
              <div className="flex items-center gap-gutter-md">
                <div className="w-10 h-10 rounded-md bg-accent-soft text-light-secondary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {activeOrder.status === 'Ready' ? 'takeout_dining' : 'skillet'}
                  </span>
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center gap-gutter-sm flex-wrap">
                    <span className="font-title text-[14px] font-semibold text-light-on-surface tabular-nums">
                      Order {activeOrder.id}
                    </span>
                    <span
                      className={`px-gutter-sm py-0.5 rounded-full font-label text-[12px] font-semibold ${
                        activeOrder.status === 'Ready'
                          ? 'bg-success-soft text-on-success-soft'
                          : 'bg-accent-soft text-light-secondary'
                      }`}
                    >
                      {activeOrder.status}
                    </span>
                  </div>
                  <span className="font-body text-[12px] text-light-on-surface-variant">
                    {activeOrder.status === 'Ready'
                      ? `Ready now · Pick up at Counter ${activeOrder.counter}`
                      : `Ready in ${activeOrder.estReadyLabel} · Counter ${activeOrder.counter}`}
                  </span>
                </div>
              </div>
              <span
                className="material-symbols-outlined text-[20px] text-light-primary shrink-0"
                aria-hidden="true"
              >
                chevron_right
              </span>
            </button>
          ) : (
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-md">
                <div className="w-10 h-10 rounded-md bg-light-surface-container text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    receipt_long
                  </span>
                </div>
                <div>
                  <span className="block font-title text-[14px] font-semibold text-light-on-surface">
                    No active order right now
                  </span>
                  <span className="font-body text-[12px] text-light-on-surface-variant">
                    Add items below &amp; book your break slot
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('orders')}
                className="font-label text-[13px] font-semibold text-light-primary shrink-0"
              >
                History →
              </button>
            </div>
          )}
        </section>

        {/* Today's Special + Desktop Cart Summary Side-by-Side */}
        {specialItem && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
            <div className="lg:col-span-8 flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-[18px] leading-[24px] font-semibold text-light-on-surface">
                  Today&apos;s Special
                </h2>
                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-accent-soft text-light-secondary font-label text-[12px] font-semibold">
                  Chef&apos;s Fresh Batch
                </span>
              </div>

              <article className="rounded-lg bg-light-surface border border-light-outline-variant overflow-hidden grid grid-cols-12 items-stretch flex-1">
                <div className="col-span-5">
                  <SafeImage
                    src={specialItem.imageUrl}
                    alt={specialItem.name}
                    className="w-full h-36 md:h-full min-h-[144px] object-cover"
                  />
                </div>
                <div className="col-span-7 p-gutter-md md:p-gutter-lg flex flex-col justify-between gap-gutter-sm">
                  <div>
                    <div className="flex items-center justify-between gap-gutter-xs">
                      <h3 className="font-title text-[16px] md:text-[18px] font-semibold text-light-on-surface">
                        {specialItem.name}
                      </h3>
                      {getStockBadge(specialItem)}
                    </div>
                    <p className="font-body text-[12px] md:text-[14px] text-light-on-surface-variant mt-1">
                      {specialItem.description}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <div className="flex items-baseline gap-2">
                      <span className="font-title text-[16px] md:text-[18px] font-semibold text-light-on-surface tabular-nums">
                        ₹{getEffectivePrice(specialItem)}
                      </span>
                      {(specialItem.surplusDiscountPercent || 0) > 0 && (
                        <>
                          <span className="font-body text-[12px] line-through text-light-on-surface-variant tabular-nums">
                            ₹{specialItem.price}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-accent-soft text-light-secondary font-label text-[11px] font-semibold">
                            -{specialItem.surplusDiscountPercent}% Surplus
                          </span>
                        </>
                      )}
                    </div>
                    {renderQtyControl(specialItem)}
                  </div>
                </div>
              </article>
            </div>

            {/* Desktop Cart Quick Panel */}
            <aside className="hidden lg:flex lg:col-span-4 flex-col justify-between rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-lg gap-gutter-md">
              <div className="flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
                      shopping_bag
                    </span>
                    <h2 className="font-headline text-[16px] font-semibold text-light-on-surface">
                      Your Tray
                    </h2>
                  </div>
                  <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                    {cartCount} {cartCount === 1 ? 'item' : 'items'}
                  </span>
                </div>

                {cart.length === 0 ? (
                  <p className="font-body text-[13px] text-light-on-surface-variant py-4">
                    Add food items from the menu to pre-book a pickup slot.
                  </p>
                ) : (
                  <ul className="divide-y divide-light-outline-variant max-h-36 overflow-y-auto">
                    {cart.map((c) => (
                      <li
                        key={c.menuItemId}
                        className="py-1.5 flex items-center justify-between gap-2 text-[13px]"
                      >
                        <span className="text-light-on-surface truncate">
                          {c.quantity}× {c.name}
                        </span>
                        <span className="font-semibold text-light-on-surface tabular-nums shrink-0">
                          ₹{c.price * c.quantity}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-light-on-surface-variant">
                    Est. Total (incl. ₹5 eco pack)
                  </span>
                  <span className="font-headline text-[16px] font-bold text-light-primary tabular-nums">
                    ₹{cartTotalWithFee}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={cart.length === 0}
                  onClick={() => onNavigate('slots')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                >
                  <span>Select Pickup Slot</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </div>
            </aside>
          </section>
        )}

        {/* Food Categories */}
        <section className="flex flex-col gap-gutter-md">
          <h2 className="font-headline text-[18px] leading-[24px] font-semibold text-light-on-surface">
            Categories
          </h2>
          <div className="flex items-center gap-gutter-sm overflow-x-auto pb-1">
            {CATEGORIES.map((category) => {
              const selected = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedCategory(category)}
                  className={`shrink-0 inline-flex items-center px-gutter-lg py-gutter-sm rounded-full font-label text-[13px] font-semibold transition-colors whitespace-nowrap min-h-[38px] ${
                    selected
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant hover:border-light-primary'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </section>

        {/* Popular Food Items */}
        <section ref={foodListRef} id="foodList" className="flex flex-col gap-gutter-md pb-6">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[18px] leading-[24px] font-semibold text-light-on-surface">
              Popular Campus Picks
            </h2>
            <span className="font-body text-[12px] text-light-on-surface-variant">
              Live canteen stock
            </span>
          </div>

          {catalogItems.length === 0 ? (
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-xl text-center flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-[28px] text-light-outline" aria-hidden="true">
                search_off
              </span>
              <p className="font-title text-[15px] font-semibold text-light-on-surface">
                No matching items found
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setSearchQuery('');
                }}
                className="mt-1 px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold"
              >
                Show All Menu Items
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {catalogItems.map((item) => {
                const isSoldOut = item.stock <= 0;
                const altItem = item.alternativeItemId
                  ? menu.find((m) => m.id === item.alternativeItemId && m.stock > 0)
                  : undefined;

                return (
                  <article
                    key={item.id}
                    className={`rounded-lg border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm ${
                      isSoldOut ? 'bg-light-surface-container-low' : 'bg-light-surface'
                    }`}
                  >
                    <div className="flex items-center gap-gutter-md">
                      <SafeImage
                        src={item.imageUrl}
                        alt={item.name}
                        className={`w-20 h-20 rounded-md object-cover shrink-0 ${
                          isSoldOut ? 'opacity-70' : ''
                        }`}
                      />
                      <div className="flex-1 flex flex-col gap-gutter-xs min-w-0">
                        <div className="flex items-start justify-between gap-gutter-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              title={item.isVegetarian === false ? 'Non-Veg' : 'Pure Veg'}
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                item.isVegetarian === false ? 'bg-danger' : 'bg-success'
                              }`}
                            />
                            <h3 className="font-title text-[16px] font-semibold text-light-on-surface truncate">
                              {item.name}
                            </h3>
                          </div>
                          {getStockBadge(item)}
                        </div>
                        <p className="font-body text-[12px] text-light-on-surface-variant">
                          {item.category} · ~{item.preparationTime || 4}m ·{' '}
                          {item.stock > 0 && item.stock <= 5
                            ? `${item.stock} portions remaining`
                            : item.nextBatchNote || item.description}
                        </p>
                        {item.allergens && (
                          <span className="font-body text-[11px] text-light-on-surface-variant">
                            Allergens: {item.allergens}
                          </span>
                        )}
                        <div className="flex items-center justify-between pt-1">
                          <div className="flex items-baseline gap-1.5">
                            <span
                              className={`font-title text-[16px] font-semibold tabular-nums ${
                                isSoldOut ? 'text-light-on-surface-variant' : 'text-light-on-surface'
                              }`}
                            >
                              ₹{getEffectivePrice(item)}
                            </span>
                            {(item.surplusDiscountPercent || 0) > 0 && (
                              <>
                                <span className="font-body text-[12px] line-through text-light-on-surface-variant tabular-nums">
                                  ₹{item.price}
                                </span>
                                <span className="px-1.5 py-0.5 rounded-full bg-accent-soft text-light-secondary font-label text-[10px] font-semibold">
                                  -{item.surplusDiscountPercent}%
                                </span>
                              </>
                            )}
                          </div>
                          {renderQtyControl(item)}
                        </div>
                      </div>
                    </div>

                    {isSoldOut && altItem && (
                      <div className="rounded-DEFAULT bg-light-surface border border-light-outline-variant px-gutter-md py-gutter-xs flex items-center justify-between gap-gutter-sm">
                        <span className="font-body text-[12px] text-light-on-surface-variant">
                          Available instead:{' '}
                          <strong className="text-light-on-surface">
                            {altItem.name} (₹{getEffectivePrice(altItem)})
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => onAddToCart(altItem)}
                          className="font-label text-[12px] font-semibold text-light-primary hover:underline shrink-0"
                        >
                          Add {altItem.name}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <StudentBottomNav
        activeScreen="home"
        cartCount={cartCount}
        cartTotal={cartTotalWithFee}
        showCartBanner
        onNavigate={onNavigate}
        onScrollToMenu={() => foodListRef.current?.scrollIntoView({ behavior: 'smooth' })}
      />
    </div>
  );
}

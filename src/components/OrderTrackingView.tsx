import type { NotificationItem, Order, OrderStatus, StudentProfile } from '../types/canteen.ts';
import { StudentBottomNav } from './StudentBottomNav.tsx';
import { StudentHeader, type StudentScreen } from './StudentHeader.tsx';

interface OrderTrackingViewProps {
  student: StudentProfile;
  notifications: NotificationItem[];
  order?: Order;
  onShowQR: () => void;
  onBack: () => void;
  onNavigate: (screen: StudentScreen) => void;
  onMarkNotificationsRead: () => void;
  onOpenAdmin: () => void;
  onCancelOrder?: (order: Order) => Promise<void>;
  isSignedIn?: boolean;
  onOpenAuth?: () => void;
  onSignOut?: () => void;
}

const STAGE_ORDER: OrderStatus[] = ['Placed', 'Verified', 'Preparing', 'Ready', 'Collected'];

export function OrderTrackingView({
  student,
  notifications,
  order,
  onShowQR,
  onBack,
  onNavigate,
  onMarkNotificationsRead,
  onOpenAdmin,
  onCancelOrder,
  isSignedIn = false,
  onOpenAuth,
  onSignOut,
}: OrderTrackingViewProps) {
  if (!order) {
    return (
      <div className="min-h-screen flex flex-col bg-light-surface">
        <StudentHeader
          student={student}
          notifications={notifications}
          activeScreen="tracking"
          onNavigate={onNavigate}
          onMarkNotificationsRead={onMarkNotificationsRead}
          onOpenAdmin={onOpenAdmin}
          onBack={onBack}
          backLabel="Back to Home"
          pageTitle="Live Order Tracking"
          isSignedIn={isSignedIn}
          onOpenAuth={onOpenAuth}
          onSignOut={onSignOut}
        />
        <main className="flex-1 max-w-3xl mx-auto px-page-margin py-12 flex flex-col items-center justify-center text-center gap-4">
          <span className="material-symbols-outlined text-[40px] text-light-outline" aria-hidden="true">
            receipt_long
          </span>
          <h2 className="font-headline text-[20px] font-semibold">No active order selected</h2>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="px-5 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[14px] font-semibold"
          >
            Back to Menu
          </button>
        </main>
        <StudentBottomNav
          activeScreen="tracking"
          cartCount={0}
          cartTotal={0}
          onNavigate={onNavigate}
        />
      </div>
    );
  }

  const currentIndex =
    order.status === 'Cancelled' ? -1 : STAGE_ORDER.indexOf(order.status);

  const stageMeta: Array<{
    stage: OrderStatus;
    num: number;
    title: string;
    defaultDesc: string;
  }> = [
    {
      stage: 'Placed',
      num: 1,
      title: '1. Order Placed',
      defaultDesc: 'Received by PCCOER Smart Canteen',
    },
    {
      stage: 'Verified',
      num: 2,
      title: '2. Payment Verified',
      defaultDesc: `${order.paymentMethod} gateway confirmed ₹${order.totalAmount}`,
    },
    {
      stage: 'Preparing',
      num: 3,
      title: '3. Preparing',
      defaultDesc: `Preparing ${order.items.map((i) => i.name).slice(0, 2).join(' & ')}`,
    },
    {
      stage: 'Ready',
      num: 4,
      title: '4. Ready for Pickup',
      defaultDesc: `Notification sent when packed at Counter ${order.counter}`,
    },
    {
      stage: 'Collected',
      num: 5,
      title: '5. Collected',
      defaultDesc: 'Verified via student pickup QR scan',
    },
  ];

  const heroTitle =
    order.status === 'Collected'
      ? `Collected · Counter ${order.counter}`
      : order.status === 'Ready'
        ? `Ready Now · Counter ${order.counter}`
        : order.status === 'Cancelled'
          ? 'Order Cancelled'
          : `${order.estReadyLabel} · Counter ${order.counter}`;

  return (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <StudentHeader
        student={student}
        notifications={notifications}
        activeScreen="tracking"
        onNavigate={onNavigate}
        onMarkNotificationsRead={onMarkNotificationsRead}
        onOpenAdmin={onOpenAdmin}
        onBack={onBack}
        backLabel="Back to Home"
        pageTitle="Live Order Tracking"
        pageSubtitle={`${order.id} · ₹${order.totalAmount}`}
        isSignedIn={isSignedIn}
        onOpenAuth={onOpenAuth}
        onSignOut={onSignOut}
        rightAction={
          <button
            type="button"
            onClick={onShowQR}
            className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-DEFAULT bg-light-surface-container text-light-primary font-label text-[12px] font-semibold hover:bg-light-surface-container-high min-h-[36px]"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              qr_code_2
            </span>
            <span>QR</span>
          </button>
        }
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-page-margin md:px-6 py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-xl">
        {/* Pickup Window Summary */}
        <section
          className={`rounded-lg p-gutter-lg flex items-center justify-between gap-gutter-md ${
            order.status === 'Cancelled'
              ? 'bg-danger-soft text-on-danger-soft'
              : 'bg-light-primary text-light-on-primary'
          }`}
        >
          <div className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold opacity-90">
              {order.status === 'Ready'
                ? 'Pickup Status'
                : order.status === 'Collected'
                  ? 'Order Completed'
                  : 'Estimated Ready Time'}
            </span>
            <span className="font-headline text-[22px] leading-[28px] font-semibold tabular-nums">
              {heroTitle}
            </span>
            <span className="font-body text-[12px] opacity-90 tabular-nums">
              {order.slotLabel}
            </span>
          </div>
          <div className="w-12 h-12 rounded-full bg-light-surface text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              {order.status === 'Collected'
                ? 'verified'
                : order.status === 'Ready'
                  ? 'takeout_dining'
                  : 'skillet'}
            </span>
          </div>
        </section>

        {/* 5-Stage Progress Timeline */}
        <section className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
              Order Progress
            </h2>
            <span className="font-body text-[12px] text-light-on-surface-variant">
              {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
            </span>
          </div>

          <ol className="flex flex-col gap-gutter-lg">
            {stageMeta.map((meta, idx) => {
              const timelineEntry = order.timeline.find((t) => t.stage === meta.stage);
              const isCompleted =
                order.status === 'Collected'
                  ? true
                  : idx < currentIndex ||
                    (idx === currentIndex &&
                      (meta.stage === 'Placed' ||
                        meta.stage === 'Verified' ||
                        meta.stage === 'Ready'));
              const isActive =
                order.status !== 'Collected' &&
                order.status !== 'Cancelled' &&
                idx === currentIndex &&
                meta.stage === 'Preparing';
              const isReadyActive = order.status === 'Ready' && meta.stage === 'Ready';

              return (
                <li key={meta.stage} className="flex items-start gap-gutter-md">
                  {isCompleted && !isReadyActive ? (
                    <div className="w-7 h-7 rounded-full bg-success text-light-on-primary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        check
                      </span>
                    </div>
                  ) : isActive || isReadyActive ? (
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border-2 ${
                        isReadyActive
                          ? 'bg-success-soft border-success text-success'
                          : 'bg-accent-soft border-accent text-light-secondary'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        {isReadyActive ? 'takeout_dining' : 'local_fire_department'}
                      </span>
                    </div>
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-light-surface-container border border-light-outline-variant text-light-on-surface-variant flex items-center justify-center shrink-0">
                      <span className="font-label text-[12px] font-semibold">{meta.num}</span>
                    </div>
                  )}

                  <div className="flex-1 flex items-center justify-between gap-gutter-sm">
                    <div>
                      <div className="flex items-center gap-gutter-sm flex-wrap">
                        <h3 className="font-title text-[14px] font-semibold text-light-on-surface">
                          {meta.title}
                        </h3>
                        {isActive && (
                          <span className="px-gutter-sm py-0.5 rounded-full bg-accent-soft text-light-secondary font-label text-[12px] font-semibold">
                            In Kitchen
                          </span>
                        )}
                        {isReadyActive && (
                          <span className="px-gutter-sm py-0.5 rounded-full bg-success-soft text-on-success-soft font-label text-[12px] font-semibold">
                            At Counter {order.counter}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-[12px] text-light-on-surface-variant">
                        {timelineEntry?.note || meta.defaultDesc}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-[13px] font-medium tabular-nums shrink-0 ${
                        isCompleted && !isReadyActive
                          ? 'text-success'
                          : isActive
                            ? 'text-light-secondary'
                            : isReadyActive
                              ? 'text-success'
                              : 'font-label text-[12px] text-light-on-surface-variant'
                      }`}
                    >
                      {timelineEntry?.timestamp ||
                        (isCompleted || isActive ? 'Done' : 'Pending')}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Freshness & Hygiene Assurance + Cancel if early stage */}
        <section className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md flex-wrap">
          <div className="flex items-center gap-gutter-md">
            <span
              className="material-symbols-outlined text-[22px] text-light-primary shrink-0"
              aria-hidden="true"
            >
              clean_hands
            </span>
            <div>
              <span className="block font-title text-[14px] font-semibold text-light-on-surface">
                Freshness &amp; Hygiene Verified
              </span>
              <span className="font-body text-[12px] text-light-on-surface-variant">
                Counter {order.counter} sanitized · Prepared to order
              </span>
            </div>
          </div>

          {onCancelOrder && (order.status === 'Placed' || order.status === 'Verified') && (
            <button
              type="button"
              onClick={() => onCancelOrder(order)}
              className="px-gutter-md py-1.5 rounded-DEFAULT border border-danger/40 bg-danger-soft text-on-danger-soft font-label text-[12px] font-semibold hover:opacity-90"
            >
              Cancel Order
            </button>
          )}
        </section>
      </main>

      <StudentBottomNav
        activeScreen="tracking"
        cartCount={0}
        cartTotal={0}
        onNavigate={onNavigate}
      />
    </div>
  );
}

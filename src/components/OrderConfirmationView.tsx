import type { NotificationItem, Order, StudentProfile } from '../types/canteen.ts';
import { CheckoutProgress } from './CheckoutProgress.tsx';
import { PickupQRCode } from './PickupQRCode.tsx';
import { StudentHeader, type StudentScreen } from './StudentHeader.tsx';

interface OrderConfirmationViewProps {
  student: StudentProfile;
  notifications: NotificationItem[];
  order: Order;
  onTrackLive: () => void;
  onGoHome: () => void;
  onNavigate: (screen: StudentScreen) => void;
  onMarkNotificationsRead: () => void;
  onOpenAdmin: () => void;
}

export function OrderConfirmationView({
  student,
  notifications,
  order,
  onTrackLive,
  onGoHome,
  onNavigate,
  onMarkNotificationsRead,
  onOpenAdmin,
}: OrderConfirmationViewProps) {
  const itemsText = order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ');

  return (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <StudentHeader
        student={student}
        notifications={notifications}
        activeScreen="confirmation"
        onNavigate={onNavigate}
        onMarkNotificationsRead={onMarkNotificationsRead}
        onOpenAdmin={onOpenAdmin}
        pageTitle="Order Confirmed"
        rightAction={
          <button
            type="button"
            onClick={onGoHome}
            className="font-label text-[13px] font-semibold text-light-primary hover:underline px-2 py-1"
          >
            Home
          </button>
        }
      />

      <CheckoutProgress currentStep={4} />

      <main className="flex-1 w-full max-w-3xl mx-auto px-page-margin md:px-6 py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-xl">
        {/* Verified Payment Banner */}
        <section className="rounded-lg bg-success-soft text-on-success-soft p-gutter-lg flex items-start gap-gutter-md">
          <span
            className="material-symbols-outlined material-symbols-filled text-[28px] shrink-0"
            aria-hidden="true"
          >
            check_circle
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-[18px] leading-[24px] font-semibold tabular-nums">
              Payment Verified · ₹{order.totalAmount}
            </h2>
            <p className="font-body text-[13px] leading-[18px]">
              Your order has been sent to the PCCOER Canteen kitchen for your selected break slot.
            </p>
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
          {/* Pickup QR Code Card */}
          <section className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-md">
            <span className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container text-light-primary font-label text-[12px] font-semibold">
              Show at Pickup Counter {order.counter}
            </span>

            <div className="p-gutter-md rounded-lg bg-light-surface border border-light-outline-variant">
              <PickupQRCode orderId={order.qrCodeToken || order.id} size={156} />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-[13px] font-medium text-light-on-surface tabular-nums">
                Order ID: {order.id}
              </span>
              {order.qrCodeToken && (
                <span className="font-mono text-[11px] text-light-primary tabular-nums">
                  Token: {order.qrCodeToken}
                </span>
              )}
              <span className="font-body text-[12px] text-light-on-surface-variant tabular-nums">
                {order.slotLabel}
              </span>
            </div>
          </section>

          {/* Digital Receipt */}
          <section className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-md">
              <h3 className="font-headline text-[18px] font-semibold text-light-on-surface">
                Digital Receipt
              </h3>
              <dl className="grid grid-cols-2 gap-y-gutter-sm gap-x-2 font-body text-[13px]">
                <dt className="text-light-on-surface-variant">Payment Reference</dt>
                <dd className="text-right font-mono text-[13px] font-medium text-light-on-surface tabular-nums truncate">
                  {order.paymentRef}
                </dd>
                <dt className="text-light-on-surface-variant">Student</dt>
                <dd className="text-right text-light-on-surface">
                  {order.studentName} ({order.studentClass})
                </dd>
                <dt className="text-light-on-surface-variant">Method</dt>
                <dd className="text-right text-light-on-surface">
                  {order.paymentProvider || order.paymentMethod}
                </dd>
                <dt className="text-light-on-surface-variant">Items</dt>
                <dd className="text-right text-light-on-surface">{itemsText}</dd>
                {(order.discountAmount || 0) > 0 && (
                  <>
                    <dt className="text-success">Points Redeemed</dt>
                    <dd className="text-right text-success font-semibold tabular-nums">
                      −₹{order.discountAmount}
                    </dd>
                  </>
                )}
                <dt className="text-light-on-surface-variant font-semibold pt-2 border-t border-light-outline-variant">
                  Total Paid
                </dt>
                <dd className="text-right font-title text-[14px] font-semibold text-light-primary tabular-nums pt-2 border-t border-light-outline-variant">
                  ₹{order.totalAmount} ({order.paymentMethod})
                </dd>
              </dl>
            </div>

            <div className="rounded-DEFAULT bg-light-surface border border-light-outline-variant p-gutter-sm text-[12px] text-light-on-surface-variant flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                stars
              </span>
              <span>
                +{order.pointsEarned ?? 10} loyalty points credited to your student account.
              </span>
            </div>
          </section>
        </div>
      </main>

      {/* Footer CTA */}
      <footer className="sticky bottom-0 z-20 bg-light-surface border-t border-light-outline-variant">
        <div className="max-w-3xl mx-auto px-page-margin md:px-6 py-gutter-md flex flex-col sm:flex-row gap-gutter-sm sm:justify-end">
          <button
            type="button"
            onClick={onTrackLive}
            className="w-full sm:w-auto sm:min-w-[240px] inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:opacity-95 min-h-[44px]"
          >
            <span>Track Live Order</span>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </div>
      </footer>
    </div>
  );
}

import { useState } from 'react';
import type { FeedbackRecord, NotificationItem, Order, StudentProfile } from '../types/canteen.ts';
import { StudentBottomNav } from './StudentBottomNav.tsx';
import { StudentHeader, type StudentScreen } from './StudentHeader.tsx';

interface StudentOrdersViewProps {
  student: StudentProfile;
  notifications: NotificationItem[];
  orders: Order[];
  feedbackList?: FeedbackRecord[];
  cartCount: number;
  cartTotal: number;
  onTrackOrder: (orderId: string) => void;
  onShowQR: (orderId: string) => void;
  onNavigate: (screen: StudentScreen) => void;
  onMarkNotificationsRead: () => void;
  onOpenAdmin: () => void;
  onCancelOrder?: (order: Order) => Promise<void>;
  onSubmitFeedback?: (payload: {
    orderId: string;
    foodQualityRating: number;
    hygieneRating: number;
    serviceRating: number;
    comment: string;
  }) => Promise<void>;
  isSignedIn?: boolean;
  onOpenAuth?: () => void;
  onSignOut?: () => void;
}

export function StudentOrdersView({
  student,
  notifications,
  orders,
  feedbackList = [],
  cartCount,
  cartTotal,
  onTrackOrder,
  onShowQR,
  onNavigate,
  onMarkNotificationsRead,
  onOpenAdmin,
  onCancelOrder,
  onSubmitFeedback,
  isSignedIn = false,
  onOpenAuth,
  onSignOut,
}: StudentOrdersViewProps) {
  const [ratingOrder, setRatingOrder] = useState<Order | null>(null);
  const [foodRating, setFoodRating] = useState(5);
  const [hygieneRating, setHygieneRating] = useState(5);
  const [serviceRating, setServiceRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingFb, setSubmittingFb] = useState(false);

  const myOrders = student.uid
    ? orders.filter(
        (o) => o.studentId === student.uid || (!o.studentId && o.studentName === student.name)
      )
    : orders.filter((o) => o.studentName === student.name);

  const getStatusBadge = (status: Order['status']) => {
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

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingOrder || !onSubmitFeedback) return;
    setSubmittingFb(true);
    try {
      await onSubmitFeedback({
        orderId: ratingOrder.docId || ratingOrder.id,
        foodQualityRating: foodRating,
        hygieneRating,
        serviceRating,
        comment: comment.trim(),
      });
      setRatingOrder(null);
      setComment('');
    } finally {
      setSubmittingFb(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <StudentHeader
        student={student}
        notifications={notifications}
        activeScreen="orders"
        onNavigate={onNavigate}
        onMarkNotificationsRead={onMarkNotificationsRead}
        onOpenAdmin={onOpenAdmin}
        isSignedIn={isSignedIn}
        onOpenAuth={onOpenAuth}
        onSignOut={onSignOut}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-page-margin md:px-6 py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-headline text-[22px] md:text-[26px] font-bold text-light-on-surface">
              My Orders
            </h1>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Live status &amp; pickup QR passes for {student.name}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="px-gutter-md py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold"
          >
            New Order
          </button>
        </div>

        {!isSignedIn && (
          <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-3 flex-wrap">
            <span className="font-body text-[13px] text-light-on-surface-variant">
              Sign in with your student account to view your saved Firestore order history.
            </span>
            {onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-4 py-1.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[12px] font-semibold"
              >
                Sign In
              </button>
            )}
          </div>
        )}

        {myOrders.length === 0 ? (
          <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-xl text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[32px] text-light-outline" aria-hidden="true">
              receipt_long
            </span>
            <p className="font-title text-[16px] font-semibold text-light-on-surface">
              No orders placed yet today
            </p>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold"
            >
              Explore Menu
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-gutter-md">
            {myOrders.map((ord) => {
              const targetOrderKey = ord.docId || ord.id;
              const existingFb = feedbackList.find(
                (f) => f.orderId === targetOrderKey || f.orderId === ord.id
              );

              return (
                <article
                  key={ord.docId || ord.id}
                  className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
                >
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <div className="flex items-center gap-gutter-sm flex-wrap">
                        <span className="font-mono text-[14px] font-semibold text-light-on-surface tabular-nums">
                          {ord.id}
                        </span>
                        <span
                          className={`px-gutter-sm py-0.5 rounded-full font-label text-[12px] font-semibold ${getStatusBadge(
                            ord.status
                          )}`}
                        >
                          {ord.status}
                        </span>
                        {existingFb && (
                          <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container text-light-primary font-label text-[11px] font-semibold">
                            Rated ★ {existingFb.foodQualityRating}/5
                          </span>
                        )}
                      </div>
                      <p className="font-body text-[12px] text-light-on-surface-variant mt-1 tabular-nums">
                        {ord.slotLabel} · Placed {ord.placedAt}
                      </p>
                    </div>
                    <span className="font-headline text-[18px] font-semibold text-light-primary tabular-nums">
                      ₹{ord.totalAmount}
                    </span>
                  </div>

                  <p className="font-body text-[14px] text-light-on-surface">
                    {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                  </p>

                  <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm flex-wrap">
                    <span className="font-body text-[12px] text-light-on-surface-variant">
                      Counter {ord.counter} · {ord.paymentRef}
                    </span>
                    <div className="flex items-center gap-gutter-sm flex-wrap">
                      {onCancelOrder && (ord.status === 'Placed' || ord.status === 'Verified') && (
                        <button
                          type="button"
                          onClick={() => onCancelOrder(ord)}
                          className="px-gutter-sm py-1.5 rounded-DEFAULT border border-danger/40 text-danger font-label text-[12px] font-semibold hover:bg-danger-soft/50"
                        >
                          Cancel
                        </button>
                      )}
                      {ord.status === 'Collected' && onSubmitFeedback && !existingFb && isSignedIn && (
                        <button
                          type="button"
                          onClick={() => setRatingOrder(ord)}
                          className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded-DEFAULT border border-light-primary text-light-primary font-label text-[12px] font-semibold hover:bg-light-surface-container-low"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            star
                          </span>
                          <span>Rate Order</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onShowQR(ord.id)}
                        className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-label text-[12px] font-semibold text-light-on-surface hover:border-light-primary"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          qr_code_2
                        </span>
                        <span>View QR</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onTrackOrder(ord.id)}
                        className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:opacity-95"
                      >
                        <span>Track Live</span>
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          arrow_forward
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Feedback Modal */}
      {ratingOrder && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleFeedbackSubmit}
            className="w-full max-w-md rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[18px] font-semibold">
                Rate Order {ratingOrder.id}
              </h2>
              <button
                type="button"
                onClick={() => setRatingOrder(null)}
                className="text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {(
              [
                { label: 'Food Quality', val: foodRating, set: setFoodRating },
                { label: 'Counter Hygiene', val: hygieneRating, set: setHygieneRating },
                { label: 'Pickup Speed & Service', val: serviceRating, set: setServiceRating },
              ] as const
            ).map((row) => (
              <div key={row.label} className="flex items-center justify-between">
                <span className="font-label text-[13px] font-semibold text-light-on-surface">
                  {row.label}
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => row.set(star)}
                      className={`p-1 ${star <= row.val ? 'text-accent' : 'text-light-outline-variant'}`}
                      aria-label={`${row.label} ${star} stars`}
                    >
                      <span className="material-symbols-outlined material-symbols-filled text-[20px]">
                        star
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <label className="flex flex-col gap-1 text-[13px] font-label font-semibold">
              <span>Comments (optional)</span>
              <textarea
                rows={3}
                maxLength={500}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share freshness, taste, or counter speed feedback..."
                className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body text-[13px] font-normal"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRatingOrder(null)}
                className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant font-label text-[13px] font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingFb}
                className="px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold disabled:opacity-50"
              >
                {submittingFb ? 'Submitting...' : 'Submit Feedback'}
              </button>
            </div>
          </form>
        </div>
      )}

      <StudentBottomNav
        activeScreen="orders"
        cartCount={cartCount}
        cartTotal={cartTotal}
        onNavigate={onNavigate}
      />
    </div>
  );
}

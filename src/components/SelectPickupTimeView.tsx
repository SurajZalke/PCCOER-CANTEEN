import type { NotificationItem, StudentProfile, TimeSlot } from '../types/canteen.ts';
import { CheckoutProgress } from './CheckoutProgress.tsx';
import { StudentHeader, type StudentScreen } from './StudentHeader.tsx';

interface SelectPickupTimeViewProps {
  student: StudentProfile;
  notifications: NotificationItem[];
  slots: TimeSlot[];
  selectedSlotId: string;
  onSelectSlot: (slotId: string) => void;
  onBack: () => void;
  onContinue: () => void;
  onNavigate: (screen: StudentScreen) => void;
  onMarkNotificationsRead: () => void;
  onOpenAdmin: () => void;
  isSignedIn?: boolean;
  onOpenAuth?: () => void;
  onSignOut?: () => void;
}

export function SelectPickupTimeView({
  student,
  notifications,
  slots,
  selectedSlotId,
  onSelectSlot,
  onBack,
  onContinue,
  onNavigate,
  onMarkNotificationsRead,
  onOpenAdmin,
  isSignedIn = false,
  onOpenAuth,
  onSignOut,
}: SelectPickupTimeViewProps) {
  const activeSlot = slots.find((s) => s.id === selectedSlotId) || slots[0];
  const activeRemaining = activeSlot
    ? Math.max(0, activeSlot.maxCapacity - activeSlot.bookedCount)
    : 0;
  const canContinue = Boolean(activeSlot && !activeSlot.isClosed && activeRemaining > 0);

  return (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <StudentHeader
        student={student}
        notifications={notifications}
        activeScreen="slots"
        onNavigate={onNavigate}
        onMarkNotificationsRead={onMarkNotificationsRead}
        onOpenAdmin={onOpenAdmin}
        onBack={onBack}
        backLabel="Back to Home"
        pageTitle="Select Pickup Time"
        pageSubtitle="PCCOER Ravet Campus"
        isSignedIn={isSignedIn}
        onOpenAuth={onOpenAuth}
        onSignOut={onSignOut}
      />

      <CheckoutProgress currentStep={2} />

      <main className="flex-1 w-full max-w-4xl mx-auto px-page-margin md:px-6 py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex items-center justify-between">
          <h2 className="font-title text-[16px] font-semibold text-light-on-surface">
            College Break Slots
          </h2>
          <span className="font-body text-[12px] text-light-on-surface-variant">
            Today · PCCOER Ravet
          </span>
        </div>

        {/* Time Slots Grid / List */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
          {slots.map((slot) => {
            const remaining = Math.max(0, slot.maxCapacity - slot.bookedCount);
            const isFull = slot.isClosed || remaining <= 0;
            const isAlmostFull = !isFull && remaining <= 8;
            const isSelected = slot.id === selectedSlotId && !isFull;

            return (
              <div
                key={slot.id}
                role="button"
                tabIndex={isFull ? -1 : 0}
                aria-disabled={isFull}
                aria-pressed={isSelected}
                onClick={() => {
                  if (!isFull) onSelectSlot(slot.id);
                }}
                onKeyDown={(e) => {
                  if (!isFull && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectSlot(slot.id);
                  }
                }}
                className={`rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors ${
                  isFull
                    ? 'bg-light-surface-container-low border border-light-outline-variant cursor-not-allowed opacity-90'
                    : isSelected
                      ? 'bg-light-surface border-2 border-light-primary cursor-pointer'
                      : 'bg-light-surface border border-light-outline-variant cursor-pointer hover:border-light-primary'
                }`}
              >
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <h3 className="font-headline text-[18px] leading-[24px] font-semibold text-light-on-surface">
                        {slot.name}
                      </h3>
                      <p
                        className={`font-mono text-[13px] font-medium tabular-nums mt-0.5 ${
                          isFull
                            ? 'text-light-on-surface-variant'
                            : isSelected
                              ? 'text-light-primary'
                              : 'text-light-on-surface'
                        }`}
                      >
                        {slot.window}
                      </p>
                    </div>
                    {isFull ? (
                      <span className="px-gutter-sm py-gutter-xs rounded-full bg-danger-soft text-on-danger-soft font-label text-[12px] font-semibold whitespace-nowrap">
                        Fully Booked
                      </span>
                    ) : isAlmostFull ? (
                      <span className="px-gutter-sm py-gutter-xs rounded-full bg-accent-soft text-light-secondary font-label text-[12px] font-semibold whitespace-nowrap">
                        Almost Full
                      </span>
                    ) : (
                      <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-soft text-on-success-soft font-label text-[12px] font-semibold whitespace-nowrap">
                        Open
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                    <div>
                      <span className="block font-body text-[12px] text-light-on-surface-variant">
                        Max Capacity
                      </span>
                      <span className="font-title text-[14px] font-semibold text-light-on-surface tabular-nums">
                        {slot.maxCapacity} orders
                      </span>
                    </div>
                    <div>
                      <span className="block font-body text-[12px] text-light-on-surface-variant">
                        Remaining
                      </span>
                      <span
                        className={`font-title text-[14px] font-semibold tabular-nums ${
                          isFull
                            ? 'text-danger'
                            : isAlmostFull
                              ? 'text-light-secondary'
                              : 'text-success'
                        }`}
                      >
                        {remaining} slots
                      </span>
                    </div>
                    <div>
                      <span className="block font-body text-[12px] text-light-on-surface-variant">
                        Est. Wait
                      </span>
                      <span
                        className={`font-title text-[14px] font-semibold tabular-nums ${
                          isFull ? 'text-light-on-surface-variant' : 'text-light-on-surface'
                        }`}
                      >
                        {isFull ? 'Closed' : `${slot.estWait}`}
                      </span>
                      {slot.cutoffTime && !isFull && (
                        <span className="block font-body text-[10px] text-light-on-surface-variant tabular-nums">
                          Cutoff {slot.cutoffTime}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {!isFull && (
                  <div className="flex items-center justify-between pt-1">
                    {isSelected ? (
                      <>
                        <span className="font-label text-[12px] font-semibold text-light-primary">
                          Selected for pickup
                        </span>
                        <span
                          className="material-symbols-outlined material-symbols-filled text-[20px] text-light-primary"
                          aria-hidden="true"
                        >
                          check_circle
                        </span>
                      </>
                    ) : (
                      <>
                        <span />
                        <span className="inline-flex items-center px-gutter-md py-gutter-xs rounded-DEFAULT bg-light-surface-container text-light-primary font-label text-[12px] font-semibold">
                          Select Slot
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Admin Note */}
        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-start gap-gutter-sm">
          <span
            className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
            aria-hidden="true"
          >
            info
          </span>
          <p className="font-body text-[12px] leading-[18px] text-light-on-surface-variant text-pretty">
            Displayed break timings and capacities are synced live with the PCCOER canteen
            administrator. Reopen or add slots anytime from the Staff Portal.
          </p>
        </div>
      </main>

      {/* Sticky Bottom CTA */}
      <footer className="sticky bottom-0 z-20 bg-light-surface border-t border-light-outline-variant">
        <div className="max-w-4xl mx-auto px-page-margin md:px-6 py-gutter-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm">
          <div className="flex items-center justify-between sm:flex-col sm:items-start text-[12px]">
            <span className="font-body text-[12px] text-light-on-surface-variant">
              Selected Window
            </span>
            <span className="font-label text-[13px] font-semibold text-light-on-surface tabular-nums">
              {activeSlot ? `${activeSlot.name} · ${activeSlot.window}` : 'Choose a slot'}
            </span>
          </div>
          <button
            type="button"
            disabled={!canContinue}
            onClick={onContinue}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed min-h-[44px]"
          >
            <span>Continue to Checkout</span>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </div>
      </footer>
    </div>
  );
}

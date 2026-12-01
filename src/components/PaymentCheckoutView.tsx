import { useState } from 'react';
import type {
  CartItem,
  NotificationItem,
  PaymentMethod,
  StudentProfile,
  TimeSlot,
} from '../types/canteen.ts';
import { CheckoutProgress } from './CheckoutProgress.tsx';
import { StudentHeader, type StudentScreen } from './StudentHeader.tsx';

export type PayuGatewayMode = 'payu-live' | 'payu-test' | 'sandbox-test';

export interface PayuCheckoutSession {
  txnid: string;
  actionUrl: string;
  amount: string;
  mode: 'payu-live' | 'payu-test';
  method: PaymentMethod;
  provider: string;
  discountAmount: number;
  formFields: Record<string, string>;
  awaitingConfirmation?: boolean;
}

interface PaymentCheckoutViewProps {
  student: StudentProfile;
  notifications: NotificationItem[];
  cart: CartItem[];
  selectedSlot?: TimeSlot;
  isSubmitting: boolean;
  serverError: string | null;
  onUpdateCartQty: (menuItemId: string, delta: number) => void;
  onChangeSlot: () => void;
  onBack: () => void;
  onPay: (method: PaymentMethod, provider: string) => void;
  onNavigate: (screen: StudentScreen) => void;
  onMarkNotificationsRead: () => void;
  onOpenAdmin: () => void;
  isSignedIn?: boolean;
  isVerifiedUser?: boolean;
  isCatalogSeeded?: boolean;
  kitchenOnline?: boolean;
  redeemPoints?: boolean;
  onToggleRedeemPoints?: (val: boolean) => void;
  onOpenAuth?: () => void;
  onSignOut?: () => void;
  payuMode?: PayuGatewayMode;
  payuSession?: PayuCheckoutSession | null;
  onLaunchPayu?: () => void;
  onCancelPayu?: () => void;
}

export function PaymentCheckoutView({
  student,
  notifications,
  cart,
  selectedSlot,
  isSubmitting,
  serverError,
  onUpdateCartQty,
  onChangeSlot,
  onBack,
  onPay,
  onNavigate,
  onMarkNotificationsRead,
  onOpenAdmin,
  isSignedIn = false,
  isVerifiedUser = false,
  isCatalogSeeded = true,
  kitchenOnline = true,
  redeemPoints = false,
  onToggleRedeemPoints,
  onOpenAuth,
  onSignOut,
  payuMode = 'sandbox-test',
  payuSession = null,
  onLaunchPayu,
  onCancelPayu,
}: PaymentCheckoutViewProps) {
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI');
  const [upiApp, setUpiApp] = useState<'Google Pay' | 'PhonePe' | 'Paytm'>('Google Pay');
  const [selectedBank, setSelectedBank] = useState('SBI Campus NetBanking');

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const packagingFee = cart.length > 0 ? 5 : 0;
  const canRedeemPoints = student.points >= 50 && subtotal > 10;
  const discountAmount = redeemPoints && canRedeemPoints ? 10 : 0;
  const totalPayable = Math.max(1, subtotal + packagingFee - discountAmount);

  const providerLabel =
    payMethod === 'UPI'
      ? upiApp
      : payMethod === 'Card'
        ? 'Visa / Mastercard / RuPay'
        : selectedBank;

  const handleCheckout = () => {
    onPay(payMethod, providerLabel);
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <StudentHeader
        student={student}
        notifications={notifications}
        activeScreen="checkout"
        onNavigate={onNavigate}
        onMarkNotificationsRead={onMarkNotificationsRead}
        onOpenAdmin={onOpenAdmin}
        onBack={onBack}
        backLabel="Back to Pickup Slot"
        pageTitle="Payment Checkout"
        pageSubtitle="PCCOER Smart Canteen"
        isSignedIn={isSignedIn}
        onOpenAuth={onOpenAuth}
        onSignOut={onSignOut}
      />

      <CheckoutProgress currentStep={3} />

      <main className="flex-1 w-full max-w-4xl mx-auto px-page-margin md:px-6 py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-xl">
        {/* Selected Pickup Slot */}
        <section className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
              schedule
            </span>
            <div>
              <span className="block font-label text-[12px] font-semibold text-light-on-surface-variant">
                Selected Pickup Time
              </span>
              <span className="font-title text-[14px] font-semibold text-light-on-surface tabular-nums">
                {selectedSlot
                  ? `${selectedSlot.name} · ${selectedSlot.window}`
                  : 'Morning Break · 10:30 AM – 10:45 AM'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onChangeSlot}
            className="font-label text-[12px] font-semibold text-light-primary hover:underline px-2 py-1"
          >
            Change
          </button>
        </section>

        {cart.length === 0 ? (
          <section className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-[36px] text-light-outline" aria-hidden="true">
              shopping_bag
            </span>
            <div>
              <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
                Your tray is empty
              </h2>
              <p className="font-body text-[14px] text-light-on-surface-variant mt-1">
                Add items from the canteen menu before checking out.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-gutter-lg py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[14px] font-semibold"
            >
              Browse Canteen Menu
            </button>
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            {/* Order Summary */}
            <section className="lg:col-span-5 rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
                Order Summary
              </h2>
              <ul className="divide-y divide-light-outline-variant">
                {cart.map((item) => (
                  <li
                    key={item.menuItemId}
                    className="py-gutter-sm flex items-center justify-between gap-gutter-sm"
                  >
                    <div className="min-w-0">
                      <span className="font-title text-[14px] font-semibold text-light-on-surface">
                        {item.quantity}× {item.name}
                      </span>
                      <span className="block font-body text-[12px] text-light-on-surface-variant tabular-nums">
                        ₹{item.price} each
                      </span>
                    </div>
                    <div className="flex items-center gap-gutter-sm shrink-0">
                      <div className="inline-flex items-center rounded-sm border border-light-outline-variant bg-light-surface-container-low">
                        <button
                          type="button"
                          aria-label={`Remove one ${item.name}`}
                          onClick={() => onUpdateCartQty(item.menuItemId, -1)}
                          className="px-2 py-0.5 text-[13px] font-semibold text-light-on-surface hover:bg-light-surface-container"
                        >
                          −
                        </button>
                        <button
                          type="button"
                          aria-label={`Add one ${item.name}`}
                          onClick={() => onUpdateCartQty(item.menuItemId, 1)}
                          className="px-2 py-0.5 text-[13px] font-semibold text-light-on-surface hover:bg-light-surface-container"
                        >
                          +
                        </button>
                      </div>
                      <span className="font-title text-[14px] font-semibold text-light-on-surface tabular-nums w-11 text-right">
                        ₹{item.price * item.quantity}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <span className="font-body text-[14px] text-light-on-surface-variant">
                    Subtotal
                  </span>
                  <span className="font-body text-[14px] text-light-on-surface tabular-nums">
                    ₹{subtotal}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-body text-[14px] text-light-on-surface-variant">
                    Eco Paper Packaging
                  </span>
                  <span className="font-body text-[14px] text-light-on-surface tabular-nums">
                    ₹{packagingFee}
                  </span>
                </div>

                {onToggleRedeemPoints && (
                  <label className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant cursor-pointer">
                    <span className="font-body text-[13px] text-light-on-surface">
                      Redeem 50 Canteen Pts (−₹10)
                      <span className="block text-[11px] text-light-on-surface-variant tabular-nums">
                        Balance: {student.points} pts
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      disabled={!canRedeemPoints}
                      checked={Boolean(redeemPoints && canRedeemPoints)}
                      onChange={(e) => onToggleRedeemPoints(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#14532D] disabled:opacity-40"
                    />
                  </label>
                )}

                {discountAmount > 0 && (
                  <div className="flex items-center justify-between text-success">
                    <span className="font-body text-[14px]">Loyalty Points Discount</span>
                    <span className="font-body text-[14px] font-semibold tabular-nums">
                      −₹{discountAmount}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-gutter-sm border-t border-light-outline-variant">
                  <span className="font-headline text-[18px] font-semibold text-light-on-surface">
                    Final Payable
                  </span>
                  <span className="font-headline text-[18px] font-semibold text-light-primary tabular-nums">
                    ₹{totalPayable}
                  </span>
                </div>
              </div>
            </section>

            {/* Payment Methods & PayU Gateway Verification */}
            <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
              <section className="flex flex-col gap-gutter-md">
                <h2 className="font-headline text-[18px] font-semibold text-light-on-surface">
                  Payment Method
                </h2>

                {/* UPI */}
                <label
                  className={`rounded-lg bg-light-surface p-gutter-md flex flex-col gap-gutter-md cursor-pointer transition-colors ${
                    payMethod === 'UPI'
                      ? 'border-2 border-light-primary'
                      : 'border border-light-outline-variant hover:border-light-primary'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-gutter-sm">
                      <input
                        type="radio"
                        name="payMethod"
                        checked={payMethod === 'UPI'}
                        onChange={() => setPayMethod('UPI')}
                        className="text-light-primary focus:ring-light-primary w-4 h-4 accent-[#14532D]"
                      />
                      <span className="font-title text-[16px] font-semibold text-light-on-surface">
                        UPI Instant Pay
                      </span>
                    </div>
                    <span className="px-gutter-sm py-0.5 rounded-full bg-success-soft text-on-success-soft font-label text-[12px] font-semibold">
                      Recommended
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-gutter-sm">
                    {(['Google Pay', 'PhonePe', 'Paytm'] as const).map((app) => {
                      const active = payMethod === 'UPI' && upiApp === app;
                      return (
                        <button
                          key={app}
                          type="button"
                          onClick={() => {
                            setPayMethod('UPI');
                            setUpiApp(app);
                          }}
                          className={`py-gutter-sm px-gutter-sm rounded-DEFAULT border font-label text-[12px] font-semibold transition-colors min-h-[40px] ${
                            active
                              ? 'border-light-primary bg-light-primary-container text-light-on-primary-container'
                              : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:border-light-primary'
                          }`}
                        >
                          {app}
                        </button>
                      );
                    })}
                  </div>
                </label>

                {/* Debit / Credit Cards */}
                <label
                  className={`rounded-lg bg-light-surface p-gutter-md flex items-center justify-between cursor-pointer transition-colors ${
                    payMethod === 'Card'
                      ? 'border-2 border-light-primary'
                      : 'border border-light-outline-variant hover:border-light-primary'
                  }`}
                >
                  <div className="flex items-center gap-gutter-sm">
                    <input
                      type="radio"
                      name="payMethod"
                      checked={payMethod === 'Card'}
                      onChange={() => setPayMethod('Card')}
                      className="text-light-primary focus:ring-light-primary w-4 h-4 accent-[#14532D]"
                    />
                    <div>
                      <span className="block font-title text-[14px] font-semibold text-light-on-surface">
                        Debit &amp; Credit Cards
                      </span>
                      <span className="font-body text-[12px] text-light-on-surface-variant">
                        Visa, Mastercard, RuPay via PayU
                      </span>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[20px] text-light-outline" aria-hidden="true">
                    credit_card
                  </span>
                </label>

                {/* Net Banking */}
                <label
                  className={`rounded-lg bg-light-surface p-gutter-md flex flex-col gap-gutter-sm cursor-pointer transition-colors ${
                    payMethod === 'NetBanking'
                      ? 'border-2 border-light-primary'
                      : 'border border-light-outline-variant hover:border-light-primary'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-gutter-sm">
                      <input
                        type="radio"
                        name="payMethod"
                        checked={payMethod === 'NetBanking'}
                        onChange={() => setPayMethod('NetBanking')}
                        className="text-light-primary focus:ring-light-primary w-4 h-4 accent-[#14532D]"
                      />
                      <div>
                        <span className="block font-title text-[14px] font-semibold text-light-on-surface">
                          Net Banking
                        </span>
                        <span className="font-body text-[12px] text-light-on-surface-variant">
                          SBI, HDFC, ICICI &amp; Campus Banks
                        </span>
                      </div>
                    </div>
                    <span
                      className="material-symbols-outlined text-[20px] text-light-outline"
                      aria-hidden="true"
                    >
                      account_balance
                    </span>
                  </div>
                  {payMethod === 'NetBanking' && (
                    <select
                      value={selectedBank}
                      onChange={(e) => setSelectedBank(e.target.value)}
                      className="mt-1 w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-[13px] text-light-on-surface"
                    >
                      <option>SBI Campus NetBanking</option>
                      <option>HDFC Bank</option>
                      <option>ICICI Bank</option>
                      <option>Bank of Maharashtra</option>
                    </select>
                  )}
                </label>
              </section>

              {/* PayU Gateway Status & Hosted Checkout Launch Card */}
              <section className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                      verified_user
                    </span>
                    <span className="font-label text-[12px] font-semibold text-light-on-surface">
                      PayU Payment Gateway
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-success-soft text-on-success-soft font-label text-[11px] font-semibold">
                    {payuMode === 'payu-live'
                      ? 'PayU Live'
                      : payuMode === 'payu-test'
                        ? 'PayU Test Mode'
                        : 'Sandbox Test Mode'}
                  </span>
                </div>

                {payuSession && (
                  <div className="rounded-DEFAULT border border-light-primary/30 bg-light-surface p-gutter-md flex flex-col gap-gutter-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-[14px] font-semibold text-light-on-surface">
                        {payuSession.awaitingConfirmation
                          ? 'Awaiting PayU Confirmation...'
                          : 'PayU Checkout Session Ready'}
                      </span>
                      <span className="font-mono text-[11px] text-light-on-surface-variant">
                        {payuSession.txnid}
                      </span>
                    </div>
                    <p className="font-body text-[12px] text-light-on-surface-variant">
                      {payuSession.awaitingConfirmation
                        ? 'Complete your payment in the PayU tab. Your order will confirm automatically once PayU sends the verified SHA-512 callback.'
                        : 'Your transaction hash is signed. Click below to open the secure PayU checkout page in a new tab.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <form
                        method="POST"
                        action={payuSession.actionUrl}
                        target="_blank"
                        onSubmit={() => onLaunchPayu?.()}
                      >
                        {Object.entries(payuSession.formFields).map(([fieldKey, fieldValue]) => (
                          <input key={fieldKey} type="hidden" name={fieldKey} value={fieldValue} />
                        ))}
                        <button
                          type="submit"
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:opacity-95"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            open_in_new
                          </span>
                          <span>
                            {payuSession.awaitingConfirmation
                              ? `Re-open PayU Checkout (₹${payuSession.amount})`
                              : `Proceed to PayU (₹${payuSession.amount})`}
                          </span>
                        </button>
                      </form>
                      {onCancelPayu && (
                        <button
                          type="button"
                          onClick={onCancelPayu}
                          className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-label text-[12px] font-semibold text-light-on-surface hover:bg-light-surface-container"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {serverError && (
                  <div className="rounded-DEFAULT p-gutter-sm bg-danger-soft text-on-danger-soft flex items-start gap-gutter-sm">
                    <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                      error
                    </span>
                    <span className="font-body text-[12px]">{serverError}</span>
                  </div>
                )}

                <p className="font-body text-[12px] text-light-on-surface-variant">
                  {payuMode === 'payu-live'
                    ? 'PayU Live Gateway active. Orders confirm only after SHA-512 checksum verification.'
                    : payuMode === 'payu-test'
                      ? 'PayU Test Mode Gateway active. Orders confirm only after SHA-512 checksum verification.'
                      : 'PayU Sandbox Test Mode active. Add PAYU_MERCHANT_KEY and PAYU_MERCHANT_SALT in Secrets for live PayU Hosted Checkout.'}
                </p>
              </section>
            </div>
          </div>
        )}
      </main>

      {/* Sticky Pay Now Footer */}
      {cart.length > 0 && (
        <footer className="sticky bottom-0 z-20 bg-light-surface border-t border-light-outline-variant">
          <div className="max-w-4xl mx-auto px-page-margin md:px-6 py-gutter-md flex items-center justify-between gap-gutter-md">
            <div className="hidden sm:flex flex-col">
              <span className="font-body text-[12px] text-light-on-surface-variant">
                Paying via {providerLabel} (PayU)
              </span>
              <span className="font-headline text-[16px] font-semibold text-light-on-surface tabular-nums">
                Total ₹{totalPayable}
              </span>
            </div>
            {!isSignedIn || !isVerifiedUser ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="w-full sm:w-auto sm:min-w-[260px] inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:opacity-95 min-h-[44px]"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  verified_user
                </span>
                <span>
                  {!isSignedIn
                    ? `Sign In to Pay ₹${totalPayable}`
                    : `Verify Email to Pay ₹${totalPayable}`}
                </span>
              </button>
            ) : !kitchenOnline || !isCatalogSeeded ? (
              <button
                type="button"
                disabled
                className="w-full sm:w-auto sm:min-w-[260px] inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-md bg-light-surface-container-high text-light-on-surface-variant font-label text-[14px] font-semibold cursor-not-allowed min-h-[44px]"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  pause_circle
                </span>
                <span>
                  {!kitchenOnline ? 'Kitchen Currently Paused' : 'Menu Initializing — Wait'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmitting || Boolean(payuSession)}
                onClick={handleCheckout}
                className="w-full sm:w-auto sm:min-w-[240px] inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed tabular-nums min-h-[44px]"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {isSubmitting ? 'hourglass_top' : 'lock'}
                </span>
                <span>
                  {isSubmitting
                    ? 'Verifying PayU...'
                    : payuSession
                      ? 'Complete PayU Above'
                      : `Pay ₹${totalPayable} via PayU`}
                </span>
              </button>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}

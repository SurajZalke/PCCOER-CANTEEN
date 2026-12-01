import type { StudentScreen } from './StudentHeader.tsx';

interface StudentBottomNavProps {
  activeScreen: StudentScreen;
  cartCount: number;
  cartTotal: number;
  showCartBanner?: boolean;
  onNavigate: (screen: StudentScreen) => void;
  onScrollToMenu?: () => void;
}

export function StudentBottomNav({
  activeScreen,
  cartCount,
  cartTotal,
  showCartBanner = false,
  onNavigate,
  onScrollToMenu,
}: StudentBottomNavProps) {
  return (
    <div className="sticky bottom-0 z-20 bg-light-surface border-t border-light-outline-variant md:hidden">
      {showCartBanner && cartCount > 0 && (
        <div className="px-page-margin py-gutter-sm bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
              shopping_bag
            </span>
            <span className="font-label text-[13px] font-semibold text-light-on-surface tabular-nums">
              {cartCount} {cartCount === 1 ? 'item' : 'items'} · ₹{cartTotal}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('slots')}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold whitespace-nowrap shrink-0"
          >
            <span>Select Slot</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </div>
      )}

      <nav aria-label="Primary Mobile" className="grid grid-cols-4 py-1.5 px-gutter-sm bg-light-surface">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          aria-current={activeScreen === 'home' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 min-h-[44px] ${
            activeScreen === 'home'
              ? 'text-light-primary'
              : 'text-light-on-surface-variant hover:text-light-primary'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[22px] ${
              activeScreen === 'home' ? 'material-symbols-filled' : ''
            }`}
            aria-hidden="true"
          >
            home
          </span>
          <span className="font-label text-[11px] font-semibold">Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (activeScreen === 'home' && onScrollToMenu) {
              onScrollToMenu();
            } else {
              onNavigate('home');
            }
          }}
          className="flex flex-col items-center justify-center gap-0.5 py-1 min-h-[44px] text-light-on-surface-variant hover:text-light-primary"
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
            restaurant
          </span>
          <span className="font-label text-[11px] font-semibold">Menu</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('orders')}
          aria-current={
            activeScreen === 'orders' || activeScreen === 'tracking' ? 'page' : undefined
          }
          className={`flex flex-col items-center justify-center gap-0.5 py-1 min-h-[44px] ${
            activeScreen === 'orders' || activeScreen === 'tracking'
              ? 'text-light-primary'
              : 'text-light-on-surface-variant hover:text-light-primary'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[22px] ${
              activeScreen === 'orders' || activeScreen === 'tracking'
                ? 'material-symbols-filled'
                : ''
            }`}
            aria-hidden="true"
          >
            receipt_long
          </span>
          <span className="font-label text-[11px] font-semibold">My Orders</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('profile')}
          aria-current={activeScreen === 'profile' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 min-h-[44px] ${
            activeScreen === 'profile'
              ? 'text-light-primary'
              : 'text-light-on-surface-variant hover:text-light-primary'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[22px] ${
              activeScreen === 'profile' ? 'material-symbols-filled' : ''
            }`}
            aria-hidden="true"
          >
            person
          </span>
          <span className="font-label text-[11px] font-semibold">Profile</span>
        </button>
      </nav>
    </div>
  );
}

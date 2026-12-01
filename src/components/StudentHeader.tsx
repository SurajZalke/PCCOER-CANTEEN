import { useState } from 'react';
import type { NotificationItem, StudentProfile } from '../types/canteen.ts';
import { SafeImage } from './SafeImage.tsx';

export type StudentScreen =
  | 'home'
  | 'slots'
  | 'checkout'
  | 'confirmation'
  | 'tracking'
  | 'orders'
  | 'profile';

interface StudentHeaderProps {
  student: StudentProfile;
  notifications: NotificationItem[];
  activeScreen: StudentScreen;
  onNavigate: (screen: StudentScreen) => void;
  onMarkNotificationsRead: () => void;
  onOpenAdmin: () => void;
  onBack?: () => void;
  backLabel?: string;
  pageTitle?: string;
  pageSubtitle?: string;
  rightAction?: React.ReactNode;
  isSignedIn?: boolean;
  onOpenAuth?: () => void;
  onOpenStaffLogin?: () => void;
  onSignOut?: () => void;
}

export function StudentHeader({
  student,
  notifications,
  activeScreen,
  onNavigate,
  onMarkNotificationsRead,
  onOpenAdmin,
  onBack,
  backLabel = 'Back',
  pageTitle,
  pageSubtitle,
  rightAction,
  isSignedIn = false,
  onOpenAuth,
  onOpenStaffLogin,
  onSignOut,
}: StudentHeaderProps) {
  const [showNotifs, setShowNotifs] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const isSubScreen = Boolean(pageTitle);
  const canOpenStaffPortal = student.role === 'staff' || student.role === 'admin';

  return (
    <header className="sticky top-0 z-30 bg-light-surface border-b border-light-outline-variant">
      <div className="max-w-6xl mx-auto px-page-margin md:px-6 py-gutter-md flex items-center justify-between gap-gutter-md md:gap-8">
        {/* Left: Brand or Sub-Screen Back Button */}
        {isSubScreen ? (
          <div className="flex items-center gap-gutter-md min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label={backLabel}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-light-primary"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  arrow_back
                </span>
              </button>
            )}
            <div className="flex flex-col min-w-0">
              <h1 className="font-headline text-[18px] leading-[24px] font-semibold text-light-on-surface truncate">
                {pageTitle}
              </h1>
              {pageSubtitle && (
                <span className="font-body text-[12px] leading-[18px] text-light-on-surface-variant truncate tabular-nums">
                  {pageSubtitle}
                </span>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-gutter-sm text-left shrink-0 focus-visible:outline-2 focus-visible:outline-light-primary rounded-md"
          >
            <div className="w-9 h-9 rounded-md bg-light-primary flex items-center justify-center text-light-on-primary shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                restaurant_menu
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-headline text-[14px] leading-tight font-semibold text-light-primary whitespace-nowrap">
                PCCOER Smart Canteen
              </span>
              <span className="font-body text-[12px] leading-[16px] text-light-on-surface-variant md:hidden">
                Order Smart. Skip the Queue.
              </span>
            </div>
          </button>
        )}

        {/* Center Desktop Navigation Links */}
        {!isSubScreen && (
          <nav aria-label="Primary Desktop" className="hidden md:flex items-center gap-6">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'slots', label: 'Pickup Slots' },
                { id: 'tracking', label: 'Track Order' },
                { id: 'orders', label: 'My Orders' },
                { id: 'profile', label: 'Profile' },
              ] as Array<{ id: StudentScreen; label: string }>
            ).map((item) => {
              const active = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`text-[14px] font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-light-primary ${
                    active
                      ? 'text-light-primary border-light-primary font-semibold'
                      : 'text-light-on-surface-variant border-transparent hover:text-light-on-surface'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}

        {/* Right Actions */}
        <div className="flex items-center gap-gutter-sm shrink-0 relative">
          {rightAction}

          {!isSubScreen && (
            <>
              {canOpenStaffPortal ? (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-light-on-surface font-label text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[38px]"
                  title="Open Admin & Staff Dashboard"
                >
                  <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                    storefront
                  </span>
                  <span className="hidden sm:inline">
                    {student.role === 'admin' ? 'Admin Portal' : 'Staff Portal'}
                  </span>
                </button>
              ) : !isSignedIn && onOpenAuth ? (
                <div className="flex items-center gap-1.5">
                  {onOpenStaffLogin && (
                    <button
                      type="button"
                      onClick={onOpenStaffLogin}
                      className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-light-on-surface font-label text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[38px]"
                      title="Open Staff Portal Login"
                    >
                      <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                        admin_panel_settings
                      </span>
                      <span>Staff Login</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-DEFAULT border border-light-primary bg-light-primary text-light-on-primary font-label text-[12px] font-semibold whitespace-nowrap shrink-0 hover:opacity-95 transition-opacity min-h-[38px]"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      login
                    </span>
                    <span>Sign In</span>
                  </button>
                </div>
              ) : isSignedIn && onSignOut ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-light-on-surface font-label text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[38px]"
                  title="Sign Out"
                >
                  <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
                    logout
                  </span>
                  <span>Sign Out</span>
                </button>
              ) : null}

              <button
                type="button"
                aria-label="Notifications"
                onClick={() => {
                  const next = !showNotifs;
                  setShowNotifs(next);
                  if (next && unreadCount > 0) {
                    onMarkNotificationsRead();
                  }
                }}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  notifications
                </span>
                {unreadCount > 0 && (
                  <span
                    role="status"
                    aria-label={`${unreadCount} unread notifications`}
                    className="absolute top-2 right-2 w-2 h-2 rounded-full bg-accent"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('profile')}
                aria-label="Open student profile"
                className="rounded-full shrink-0 focus-visible:outline-2 focus-visible:outline-light-primary"
              >
                <SafeImage
                  src={student.avatarUrl}
                  alt={student.name}
                  isAvatar
                  className="w-9 h-9 rounded-full object-cover border border-light-outline-variant"
                />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Notifications Popover */}
      {showNotifs && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setShowNotifs(false)}
            aria-hidden="true"
          />
          <div className="absolute right-4 md:right-8 top-16 z-40 w-[calc(100vw-2rem)] max-w-sm rounded-lg bg-light-surface border border-light-outline-variant shadow-lg p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between pb-gutter-xs border-b border-light-outline-variant">
              <span className="font-headline text-[15px] font-semibold text-light-on-surface">
                Canteen Updates
              </span>
              <button
                type="button"
                onClick={() => setShowNotifs(false)}
                className="text-[12px] font-label font-semibold text-light-primary px-2 py-1"
              >
                Close
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="font-body text-[13px] text-light-on-surface-variant py-4 text-center">
                No recent notifications.
              </p>
            ) : (
              <ul className="divide-y divide-light-outline-variant max-h-72 overflow-y-auto">
                {notifications.slice(0, 6).map((n) => (
                  <li key={n.id} className="py-gutter-sm flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-[13px] font-semibold text-light-on-surface">
                        {n.title}
                      </span>
                      <span className="font-body text-[11px] text-light-on-surface-variant shrink-0">
                        {n.time}
                      </span>
                    </div>
                    <p className="font-body text-[12px] text-light-on-surface-variant">
                      {n.message}
                    </p>
                    {n.orderId && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowNotifs(false);
                          onNavigate('tracking');
                        }}
                        className="self-start mt-1 font-label text-[12px] font-semibold text-light-primary hover:underline"
                      >
                        Track {n.orderId} →
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </header>
  );
}

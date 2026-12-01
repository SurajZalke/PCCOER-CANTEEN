import { useEffect, useState } from 'react';
import type { NotificationItem, StudentProfile } from '../types/canteen.ts';
import { SafeImage } from './SafeImage.tsx';
import { StudentBottomNav } from './StudentBottomNav.tsx';
import { StudentHeader, type StudentScreen } from './StudentHeader.tsx';

interface StudentProfileViewProps {
  student: StudentProfile;
  notifications: NotificationItem[];
  orderCount: number;
  cartCount: number;
  cartTotal: number;
  isSignedIn?: boolean;
  emailVerified?: boolean;
  onNavigate: (screen: StudentScreen) => void;
  onMarkNotificationsRead: () => void;
  onOpenAdmin: () => void;
  onOpenAuth?: () => void;
  onOpenStaffLogin?: () => void;
  onSignOut?: () => void;
  onUpdateProfile?: (
    updates: Partial<Pick<StudentProfile, 'name' | 'department' | 'academicYear' | 'rollNo' | 'phone'>>
  ) => Promise<void>;
}

export function StudentProfileView({
  student,
  notifications,
  orderCount,
  cartCount,
  cartTotal,
  isSignedIn = false,
  emailVerified = false,
  onNavigate,
  onMarkNotificationsRead,
  onOpenAdmin,
  onOpenAuth,
  onOpenStaffLogin,
  onSignOut,
  onUpdateProfile,
}: StudentProfileViewProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: student.name,
    department: student.department,
    academicYear: student.academicYear || 'SE',
    rollNo: student.rollNo,
    phone: student.phone || '',
  });

  useEffect(() => {
    setForm({
      name: student.name,
      department: student.department,
      academicYear: student.academicYear || 'SE',
      rollNo: student.rollNo,
      phone: student.phone || '',
    });
  }, [student]);

  const canAccessStaffPortal = student.role === 'staff' || student.role === 'admin';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateProfile) return;
    setSaving(true);
    setSavedNotice(null);
    try {
      await onUpdateProfile({
        name: form.name.trim(),
        department: form.department.trim(),
        academicYear: form.academicYear.trim(),
        rollNo: form.rollNo.trim(),
        phone: form.phone.trim(),
      });
      setEditing(false);
      setSavedNotice('Profile saved to Cloud Firestore.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <StudentHeader
        student={student}
        notifications={notifications}
        activeScreen="profile"
        onNavigate={onNavigate}
        onMarkNotificationsRead={onMarkNotificationsRead}
        onOpenAdmin={onOpenAdmin}
        isSignedIn={isSignedIn}
        onOpenAuth={onOpenAuth}
        onOpenStaffLogin={onOpenStaffLogin}
        onSignOut={onSignOut}
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-page-margin md:px-6 py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-lg">
        {/* Student Identity Card */}
        <section className="rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <SafeImage
              src={student.avatarUrl}
              alt={student.name}
              isAvatar
              className="w-16 h-16 rounded-full object-cover border border-light-outline-variant shrink-0"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-headline text-[20px] font-bold text-light-on-surface truncate">
                  {student.name}
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-light-primary font-label text-[11px] font-semibold uppercase">
                  {student.role}
                </span>
              </div>
              <p className="font-body text-[13px] text-light-on-surface-variant">
                {student.department} · PCCOER {student.campus}
              </p>
              <span className="inline-block mt-1 font-mono text-[12px] text-light-primary tabular-nums">
                ID: {student.rollNo} {student.email ? `· ${student.email}` : ''}
              </span>
            </div>
            <div className="text-right shrink-0">
              <span className="block font-headline text-[22px] font-bold text-light-primary tabular-nums">
                {student.points}
              </span>
              <span className="font-label text-[12px] text-light-on-surface-variant">
                Canteen Pts
              </span>
            </div>
          </div>

          {savedNotice && (
            <div className="rounded-DEFAULT bg-success-soft text-on-success-soft px-3 py-2 text-[12px] font-body">
              {savedNotice}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-gutter-sm border-t border-light-outline-variant flex-wrap">
            {isSignedIn ? (
              <>
                <span className="font-body text-[12px] text-light-on-surface-variant">
                  {emailVerified || student.phone
                    ? 'Verified Firebase Account'
                    : 'Email verification pending'}
                </span>
                <div className="flex items-center gap-2">
                  {onUpdateProfile && (
                    <button
                      type="button"
                      onClick={() => setEditing((v) => !v)}
                      className="px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant font-label text-[12px] font-semibold text-light-on-surface hover:border-light-primary"
                    >
                      {editing ? 'Cancel Edit' : 'Edit Profile'}
                    </button>
                  )}
                  {onSignOut && (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant font-label text-[12px] font-semibold text-danger hover:bg-danger-soft/50"
                    >
                      Sign Out
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <span className="font-body text-[12px] text-light-on-surface-variant">
                  Browsing as guest. Sign in to save orders, earn points &amp; unlock checkout.
                </span>
                {onOpenAuth && (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="px-4 py-1.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[12px] font-semibold"
                  >
                    Sign In / Register
                  </button>
                )}
              </>
            )}
          </div>

          {editing && isSignedIn && (
            <form
              onSubmit={handleSaveProfile}
              className="pt-gutter-sm border-t border-light-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>Full Name</span>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body text-[13px] font-normal"
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>Department</span>
                <input
                  required
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body text-[13px] font-normal"
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>Roll Number</span>
                <input
                  required
                  value={form.rollNo}
                  onChange={(e) => setForm({ ...form, rollNo: e.target.value })}
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body text-[13px] font-normal"
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>Mobile Number</span>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant font-body text-[13px] font-normal"
                />
              </label>
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Campus Summary Grid */}
        <section className="grid grid-cols-2 gap-gutter-md">
          <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md">
            <span className="block font-body text-[12px] text-light-on-surface-variant">
              Orders Placed
            </span>
            <span className="font-headline text-[22px] font-bold text-light-on-surface tabular-nums">
              {orderCount}
            </span>
          </div>
          <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md">
            <span className="block font-body text-[12px] text-light-on-surface-variant">
              Preferred Payment
            </span>
            <span className="font-headline text-[18px] font-semibold text-light-on-surface">
              UPI Instant Pay
            </span>
          </div>
        </section>

        {/* Role-Gated Admin & Staff Dashboard */}
        <section className="rounded-lg bg-light-primary text-light-on-primary p-gutter-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold opacity-90">
              Canteen Operations Role
            </span>
            <h2 className="font-headline text-[18px] font-semibold">
              Admin &amp; Staff Dashboard
            </h2>
            <p className="font-body text-[13px] opacity-90">
              {canAccessStaffPortal
                ? 'Manage live orders, menu inventory, break time slots, QR verification & hygiene.'
                : 'Restricted to authorized canteen staff and administrators via Firebase Auth roles.'}
            </p>
          </div>
          {canAccessStaffPortal ? (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="shrink-0 inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 rounded-DEFAULT bg-light-surface text-light-primary font-label text-[13px] font-semibold hover:opacity-95 min-h-[42px]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                storefront
              </span>
              <span>{student.role === 'admin' ? 'Open Admin Portal' : 'Open Staff Portal'}</span>
            </button>
          ) : (
            (onOpenStaffLogin || onOpenAuth) && (
              <button
                type="button"
                onClick={onOpenStaffLogin || onOpenAuth}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 rounded-DEFAULT bg-light-surface text-light-primary font-label text-[13px] font-semibold hover:opacity-95 min-h-[42px]"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  lock
                </span>
                <span>Staff / Admin Sign In</span>
              </button>
            )
          )}
        </section>
      </main>

      <StudentBottomNav
        activeScreen="profile"
        cartCount={cartCount}
        cartTotal={cartTotal}
        onNavigate={onNavigate}
      />
    </div>
  );
}

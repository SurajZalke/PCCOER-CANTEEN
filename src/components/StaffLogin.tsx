import { useState } from 'react';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { auth } from '../firebase.ts';
import { ensureUserProfile } from '../services/firestoreService.ts';
import { LoginInput } from './LoginInput.tsx';

interface StaffLoginProps {
  onSuccess: () => void;
  onSwitchToStudent: () => void;
}

const REMEMBER_STAFF_KEY = 'pccoer_remember_staff_identifier';

function mapStaffAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const message = (err as { message?: string })?.message || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid staff credentials. Please check your registered email and password.';
    case 'auth/invalid-email':
      return 'Enter a valid registered staff email address (e.g. staff@pccoer.in).';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing verification.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Wait briefly before trying again.';
    default:
      return message || 'Unable to verify staff credentials.';
  }
}

export function StaffLogin({ onSuccess, onSwitchToStudent }: StaffLoginProps) {
  const [identifier, setIdentifier] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_STAFF_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_STAFF_KEY));
    } catch {
      return true;
    }
  });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    identifier?: string;
    password?: string;
  }>({});

  const applyPersistence = async () => {
    await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
    try {
      if (rememberMe && identifier.trim()) {
        localStorage.setItem(REMEMBER_STAFF_KEY, identifier.trim());
      } else if (!rememberMe) {
        localStorage.removeItem(REMEMBER_STAFF_KEY);
      }
    } catch {
      // Ignore storage access errors
    }
  };

  const verifyAuthorizedRole = async (firebaseUser: NonNullable<typeof auth.currentUser>) => {
    const profile = await ensureUserProfile(firebaseUser);
    if (profile.role !== 'staff' && profile.role !== 'admin') {
      await signOut(auth);
      throw new Error(
        'Authorised Staff Only: This account is not registered as active canteen staff or admin in Firestore.'
      );
    }
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInfoMsg(null);

    const trimmedId = identifier.trim();
    const errors: { identifier?: string; password?: string } = {};

    if (!trimmedId) {
      errors.identifier = 'Staff ID or registered email is required.';
    } else if (!trimmedId.includes('@')) {
      errors.identifier =
        'Enter your registered staff email address (e.g. staff@pccoer.in) for Firebase authentication.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    } else if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      await applyPersistence();
      const cred = await signInWithEmailAndPassword(auth, trimmedId, password);
      await verifyAuthorizedRole(cred.user);
      onSuccess();
    } catch (err) {
      setFormError(mapStaffAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAuthorizedGoogleLogin = async () => {
    setFormError(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await applyPersistence();
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      await verifyAuthorizedRole(cred.user);
      onSuccess();
    } catch (err) {
      setFormError(mapStaffAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setFormError(null);
    setInfoMsg(null);
    const trimmed = identifier.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setFieldErrors((prev) => ({
        ...prev,
        identifier: 'Enter your registered staff email address above to receive a reset link.',
      }));
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, trimmed);
      setInfoMsg(`Password reset instructions sent to ${trimmed}.`);
    } catch (err) {
      setFormError(mapStaffAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch max-w-5xl mx-auto w-full">
      {/* Left Security & Operations Overview */}
      <aside className="lg:col-span-5 rounded-2xl bg-[#173B57] text-white p-8 flex flex-col justify-between gap-8 shadow-sm">
        <div className="flex flex-col gap-5">
          <div className="inline-flex items-center gap-2 self-start px-3 py-1.5 rounded-xl bg-[#F49B38]/15 border border-[#F49B38]/30 text-[12px] font-label font-semibold text-[#F49B38]">
            <ShieldAlert className="w-4 h-4" aria-hidden="true" />
            <span>Authorised Staff Only</span>
          </div>

          <h2 className="font-headline text-[28px] leading-[34px] font-bold">
            Kitchen &amp; Counter Operations
          </h2>
          <p className="font-body text-[14px] leading-[22px] text-white/80">
            Dedicated workspace for PCCOER Smart Canteen staff and administrators to manage live preparation queues, scan single-use pickup QR passes, and log daily hygiene checks.
          </p>
        </div>

        <div className="flex flex-col gap-3 pt-4 border-t border-white/15">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-[#2E9D68]/20 text-[#2E9D68] flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-body text-[13px] text-white/90">
              Camera &amp; token pickup QR verification
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-[#F49B38]/20 text-[#F49B38] flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-body text-[13px] text-white/90">
              Real-time order prep status &amp; hygiene logs
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center shrink-0">
              <BadgeCheck className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-body text-[13px] text-white/90">
              Access verified against Firestore staff roster
            </span>
          </div>
        </div>
      </aside>

      {/* Right Staff Login Card */}
      <section className="lg:col-span-7 rounded-2xl bg-white border border-[#E2E8F0] p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-6">
        <div className="flex flex-col gap-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[12px] font-label font-semibold text-[#F49B38] mb-1">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Authorised Staff Only</span>
            </div>
            <h1 className="font-headline text-[24px] sm:text-[26px] font-bold text-[#173B57]">
              Staff Portal Login
            </h1>
            <p className="font-body text-[13px] text-[#52606D] mt-0.5">
              Sign in with your administrator-provisioned PCCOER staff credentials.
            </p>
          </div>

          <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-4 py-3 flex items-start gap-2.5 text-[12px] text-[#92400E]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#F49B38]" aria-hidden="true" />
            <span>
              <strong>Security Notice:</strong> Public staff registration is disabled. Only accounts authorized in the Firestore staff roster or admin directory can access Counter &amp; Kitchen tools.
            </span>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] px-4 py-3 text-[13px] font-body flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] px-4 py-3 text-[13px] font-body flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleStaffSubmit} noValidate className="flex flex-col gap-4">
            <LoginInput
              id="staff-login-identifier"
              label="Staff ID or Registered Email"
              type="text"
              value={identifier}
              onChange={(v) => {
                setIdentifier(v);
                if (fieldErrors.identifier) setFieldErrors((p) => ({ ...p, identifier: undefined }));
              }}
              placeholder="staff.counter2@pccoer.in"
              required
              autoComplete="username"
              icon={<UserCheck className="w-4 h-4" />}
              error={fieldErrors.identifier}
            />

            <LoginInput
              id="staff-login-password"
              label="Password"
              type="password"
              value={password}
              onChange={(v) => {
                setPassword(v);
                if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
              }}
              placeholder="Enter staff password"
              required
              autoComplete="current-password"
              icon={<Lock className="w-4 h-4" />}
              error={fieldErrors.password}
            />

            <div className="flex items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#2E9D68]"
                />
                <span className="font-body text-[13px] text-[#334155]">Remember Me</span>
              </label>

              <button
                type="button"
                onClick={handleForgotPassword}
                className="font-label text-[13px] font-semibold text-[#173B57] hover:text-[#2E9D68] hover:underline"
              >
                Forgot Password?
              </button>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 px-5 rounded-xl bg-[#173B57] hover:bg-[#102A40] text-white font-label text-[14px] font-semibold transition-colors disabled:opacity-50 min-h-[46px] shadow-sm"
            >
              {busy ? 'Verifying Staff Clearance...' : 'Login to Staff Dashboard'}
            </button>

            <div className="flex items-center gap-3 text-[11px] font-label text-[#64748B]">
              <span className="flex-1 h-px bg-[#E2E8F0]" />
              <span>OR AUTHORISED GOOGLE ACCOUNT</span>
              <span className="flex-1 h-px bg-[#E2E8F0]" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleAuthorizedGoogleLogin}
              className="w-full py-2.5 px-4 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F7F9FC] font-label text-[13px] font-semibold text-[#173B57] flex items-center justify-center gap-2.5 transition-colors min-h-[44px]"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                />
              </svg>
              <span>Sign in with Authorised Google Account</span>
            </button>
          </form>
        </div>

        <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-between gap-2 text-[13px]">
          <span className="font-body text-[12px] text-[#64748B]">
            Need staff access? Contact the Canteen Admin.
          </span>
          <button
            type="button"
            onClick={onSwitchToStudent}
            className="font-label text-[12px] font-semibold text-[#2E9D68] hover:underline"
          >
            ← Back to Student Login
          </button>
        </div>
      </section>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  linkWithPhoneNumber,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  updateProfile,
  type ConfirmationResult,
  type RecaptchaVerifier,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth } from '../firebase.ts';
import { ensureUserProfile } from '../services/firestoreService.ts';
import type { AppSettingsRecord } from '../types/canteen.ts';
import {
  clearRecaptchaVerifier,
  createFreshRecaptchaVerifier,
  formatE164IndianPhone,
  mapPhoneAuthError,
  normalizeIndianPhoneInput,
} from '../utils/phoneAuth.ts';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  fbUser: FirebaseUser | null;
  appSettings?: AppSettingsRecord | null;
  onRefreshUser: () => Promise<void>;
  initialTab?: 'signin' | 'register' | 'phone';
}

function generateCaptchaChallenge(): { prompt: string; answer: string } {
  const a = Math.floor(3 + Math.random() * 8);
  const b = Math.floor(2 + Math.random() * 7);
  const ops = ['+', '×'] as const;
  const op = ops[Math.floor(Math.random() * ops.length)];
  const answer = op === '+' ? String(a + b) : String(a * b);
  return {
    prompt: `${a} ${op} ${b} = ?`,
    answer,
  };
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const message = (err as { message?: string })?.message || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please verify your credentials or reset your password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid college email address.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing authentication.';
    case 'auth/unauthorized-domain':
      return 'This domain must be added under Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled yet in Firebase Console → Authentication → Sign-in method.';
    case 'auth/invalid-verification-code':
    case 'auth/code-expired':
    case 'auth/missing-verification-code':
    case 'auth/invalid-phone-number':
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
    case 'auth/missing-client-identifier':
    case 'auth/billing-not-enabled':
    case 'auth/quota-exceeded':
    case 'auth/credential-already-in-use':
      return mapPhoneAuthError(err);
    case 'auth/too-many-requests':
      return 'Too many verification attempts. Please wait a moment and try again.';
    default:
      return message || 'Authentication failed. Please try again.';
  }
}

export function AuthModal({
  isOpen,
  onClose,
  fbUser,
  appSettings,
  onRefreshUser,
  initialTab = 'signin',
}: AuthModalProps) {
  const [tab, setTab] = useState<'signin' | 'register' | 'phone'>(initialTab);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Sign-in form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Registration form
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regDept, setRegDept] = useState('SE Comp');
  const [regYear, setRegYear] = useState('SE');
  const [regRoll, setRegRoll] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [captchaChallenge, setCaptchaChallenge] = useState(() => generateCaptchaChallenge());
  const [captchaInput, setCaptchaInput] = useState('');

  // Mobile OTP state
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpConfirmation, setOtpConfirmation] = useState<ConfirmationResult | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setErrorMsg(null);
    setInfoMsg(null);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  useEffect(() => {
    if (!isOpen || tab !== 'phone') {
      clearRecaptchaVerifier(recaptchaRef, 'pccoer-phone-recaptcha');
    }
    return () => {
      clearRecaptchaVerifier(recaptchaRef, 'pccoer-phone-recaptcha');
    };
  }, [isOpen, tab]);

  const collegeDomain = useMemo(
    () => (appSettings?.collegeEmailDomain || 'pccoer.in').trim().toLowerCase(),
    [appSettings]
  );

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      await ensureUserProfile(cred.user);
      onClose();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
      await ensureUserProfile(cred.user);
      if (!cred.user.emailVerified) {
        setInfoMsg(
          'Signed in! Please verify your email using the verification link sent to your inbox before placing orders.'
        );
      } else {
        onClose();
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!loginEmail.trim()) {
      setErrorMsg('Enter your registered email address above to receive a password reset link.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await sendPasswordResetEmail(auth, loginEmail.trim());
      setInfoMsg(`Password reset email sent to ${loginEmail.trim()}. Check your inbox.`);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const emailTrimmed = regEmail.trim().toLowerCase();
    if (appSettings?.enforceCollegeDomain && !emailTrimmed.endsWith(`@${collegeDomain}`)) {
      setErrorMsg(`Please use your official @${collegeDomain} college email address.`);
      return;
    }
    if (captchaInput.trim() !== captchaChallenge.answer) {
      setErrorMsg('Incorrect anti-bot verification answer. Please try the refreshed challenge.');
      setCaptchaChallenge(generateCaptchaChallenge());
      setCaptchaInput('');
      return;
    }

    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, emailTrimmed, regPassword);
      await updateProfile(cred.user, { displayName: regName.trim() });
      await ensureUserProfile(cred.user, {
        name: regName.trim(),
        email: emailTrimmed,
        phone: regPhone.trim(),
        department: regDept.trim(),
        academicYear: regYear,
        rollNo: regRoll.trim(),
      });
      await sendEmailVerification(cred.user);
      setInfoMsg(
        `Account created! A verification email has been sent to ${emailTrimmed}. Verify your inbox, then click "I've Verified — Refresh".`
      );
      setCaptchaInput('');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
      setCaptchaChallenge(generateCaptchaChallenge());
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const formattedPhone = formatE164IndianPhone(phoneInput);
    if (!formattedPhone) {
      setErrorMsg('Enter a valid 10-digit Indian mobile number (starting with 6–9).');
      return;
    }

    setBusy(true);
    try {
      const verifier = await createFreshRecaptchaVerifier(
        auth,
        recaptchaRef,
        'pccoer-phone-recaptcha'
      );
      const confirmation =
        fbUser && !fbUser.phoneNumber
          ? await linkWithPhoneNumber(fbUser, formattedPhone, verifier)
          : await signInWithPhoneNumber(auth, formattedPhone, verifier);

      setOtpConfirmation(confirmation);
      setOtpInput('');
      setResendCooldown(30);
      setInfoMsg(`6-digit OTP sent via SMS to ${formattedPhone}.`);
    } catch (err) {
      clearRecaptchaVerifier(recaptchaRef, 'pccoer-phone-recaptcha');
      setErrorMsg(mapPhoneAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpConfirmation) {
      setErrorMsg('Request an SMS OTP first before verifying.');
      return;
    }
    const cleanCode = otpInput.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg('Enter the 6-digit numeric OTP sent to your mobile.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const cred = await otpConfirmation.confirm(cleanCode);
      await cred.user.getIdToken(true);
      await ensureUserProfile(cred.user, {
        phone: cred.user.phoneNumber || formatE164IndianPhone(phoneInput) || '',
      });
      await onRefreshUser();
      clearRecaptchaVerifier(recaptchaRef, 'pccoer-phone-recaptcha');
      onClose();
    } catch (err) {
      setErrorMsg(mapPhoneAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!fbUser) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await sendEmailVerification(fbUser);
      setInfoMsg(`Verification email re-sent to ${fbUser.email}.`);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!fbUser) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onRefreshUser();
      if (auth.currentUser?.emailVerified) {
        setInfoMsg('Email verified! Full ordering access is now unlocked.');
        onClose();
      } else {
        setErrorMsg('Email is still unverified. Click the link sent to your inbox, then retry.');
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pccoer-auth-title"
    >
      <div className="w-full max-w-md rounded-lg bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md my-auto shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="pccoer-auth-title" className="font-headline text-[20px] font-bold text-light-on-surface">
              PCCOER Smart Canteen
            </h2>
            <p className="font-body text-[12px] text-light-on-surface-variant">
              Student, Staff &amp; Admin Firebase Authentication
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="p-1 text-light-on-surface-variant hover:text-light-on-surface"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Unverified Email Banner */}
        {fbUser && fbUser.email && !fbUser.emailVerified && (
          <div className="rounded-DEFAULT bg-accent-soft text-light-secondary p-gutter-md flex flex-col gap-2">
            <span className="font-label text-[12px] font-semibold">
              Email verification required for {fbUser.email}
            </span>
            <p className="font-body text-[12px]">
              Verify your email link to place orders and earn canteen loyalty points.
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={busy}
                onClick={handleResendVerification}
                className="px-3 py-1.5 rounded-DEFAULT bg-light-surface border border-light-outline-variant font-label text-[12px] font-semibold text-light-on-surface"
              >
                Resend Email
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleCheckVerified}
                className="px-3 py-1.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[12px] font-semibold"
              >
                I&apos;ve Verified — Refresh
              </button>
            </div>
          </div>
        )}

        {/* Mode Switch Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-DEFAULT bg-light-surface-container-low border border-light-outline-variant">
          {(
            [
              { id: 'signin', label: 'Sign In' },
              { id: 'register', label: 'Register' },
              { id: 'phone', label: 'Mobile OTP' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`py-2 rounded-sm font-label text-[12px] font-semibold transition-colors ${
                tab === t.id
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="rounded-DEFAULT bg-danger-soft text-on-danger-soft p-gutter-sm text-[12px] font-body flex items-start gap-2">
            <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">error</span>
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div className="rounded-DEFAULT bg-success-soft text-on-success-soft p-gutter-sm text-[12px] font-body flex items-start gap-2">
            <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">
              check_circle
            </span>
            <span>{infoMsg}</span>
          </div>
        )}

        {tab === 'signin' && (
          <div className="flex flex-col gap-gutter-md">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full py-2.5 px-4 rounded-DEFAULT border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low font-label text-[13px] font-semibold text-light-on-surface flex items-center justify-center gap-2 min-h-[42px]"
            >
              <span className="material-symbols-outlined text-[18px] text-light-primary">
                account_circle
              </span>
              <span>Continue with Google (College / Admin)</span>
            </button>

            <div className="flex items-center gap-2 text-[11px] font-label text-light-on-surface-variant">
              <span className="flex-1 h-px bg-light-outline-variant" />
              <span>OR EMAIL &amp; PASSWORD</span>
              <span className="flex-1 h-px bg-light-outline-variant" />
            </div>

            <form onSubmit={handleEmailSignIn} className="flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>Email Address</span>
                <input
                  required
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder={`student@${collegeDomain}`}
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-body text-[13px] font-normal"
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>Password</span>
                <input
                  required
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-body text-[13px] font-normal"
                />
              </label>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  className="font-label text-[12px] font-semibold text-light-primary hover:underline"
                >
                  Forgot password?
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:opacity-95 disabled:opacity-50 min-h-[40px]"
                >
                  {busy ? 'Signing in...' : 'Sign In'}
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === 'register' && (
          <form onSubmit={handleRegister} className="flex flex-col gap-gutter-sm">
            <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
              <span>Full Name</span>
              <input
                required
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="e.g. Aarav Kulkarni"
                className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-body text-[13px] font-normal"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>
                  College Email {appSettings?.enforceCollegeDomain ? `(@${collegeDomain})` : ''}
                </span>
                <input
                  required
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder={`name@${collegeDomain}`}
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-body text-[13px] font-normal"
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>Mobile Number</span>
                <input
                  required
                  type="tel"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="9876543210"
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-body text-[13px] font-normal tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>Department</span>
                <input
                  required
                  value={regDept}
                  onChange={(e) => setRegDept(e.target.value)}
                  placeholder="SE Comp"
                  className="px-2.5 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-body text-[12px] font-normal"
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>Year</span>
                <select
                  value={regYear}
                  onChange={(e) => setRegYear(e.target.value)}
                  className="px-2 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-body text-[12px] font-normal"
                >
                  <option value="FE">FE</option>
                  <option value="SE">SE</option>
                  <option value="TE">TE</option>
                  <option value="BE">BE</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>Roll No</span>
                <input
                  required
                  value={regRoll}
                  onChange={(e) => setRegRoll(e.target.value)}
                  placeholder="SE-CO-42"
                  className="px-2.5 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-body text-[12px] font-normal"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
              <span>Password (min 6 chars)</span>
              <input
                required
                minLength={6}
                type="password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Create a secure password"
                className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-body text-[13px] font-normal"
              />
            </label>

            {/* Distinct Registration Anti-Bot Verification Challenge */}
            <div className="rounded-DEFAULT bg-light-surface-container-low border border-light-outline-variant p-gutter-sm flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-[11px] font-semibold text-light-on-surface-variant">
                  Registration Anti-Bot Verification
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCaptchaChallenge(generateCaptchaChallenge());
                    setCaptchaInput('');
                  }}
                  className="font-label text-[11px] font-semibold text-light-primary hover:underline"
                >
                  Refresh
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1.5 rounded-sm bg-light-surface border border-light-outline-variant font-mono text-[13px] font-semibold text-light-primary select-none shrink-0">
                  {captchaChallenge.prompt}
                </span>
                <input
                  required
                  inputMode="numeric"
                  value={captchaInput}
                  onChange={(e) => setCaptchaInput(e.target.value)}
                  placeholder="Answer"
                  className="flex-1 px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant bg-light-surface font-mono text-[13px]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:opacity-95 disabled:opacity-50 min-h-[42px] mt-1"
            >
              {busy ? 'Creating Account...' : 'Create Student Account'}
            </button>
          </form>
        )}

        {tab === 'phone' && (
          <div className="flex flex-col gap-gutter-md">
            <form onSubmit={handleSendOtp} className="flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                <span>Mobile Number (India +91)</span>
                <input
                  required
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(normalizeIndianPhoneInput(e.target.value))}
                  placeholder="9876543210"
                  className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-body text-[13px] font-normal tabular-nums"
                />
              </label>
              <button
                type="submit"
                disabled={busy || resendCooldown > 0}
                className="w-full py-2.5 rounded-DEFAULT border border-light-primary bg-light-surface text-light-primary font-label text-[13px] font-semibold hover:bg-light-surface-container-low disabled:opacity-50 min-h-[40px]"
              >
                {resendCooldown > 0
                  ? `Resend OTP in ${resendCooldown}s`
                  : otpConfirmation
                    ? 'Resend SMS OTP'
                    : 'Send SMS OTP (reCAPTCHA)'}
              </button>
            </form>

            {otpConfirmation && (
              <form onSubmit={handleVerifyOtp} className="flex flex-col gap-gutter-sm pt-2 border-t border-light-outline-variant">
                <label className="flex flex-col gap-1 text-[12px] font-label font-semibold">
                  <span>Enter 6-digit OTP</span>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="px-3 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low font-mono text-[15px] text-center tracking-widest"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:opacity-95 disabled:opacity-50 min-h-[42px]"
                >
                  {busy ? 'Verifying OTP...' : 'Verify OTP & Sign In'}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Invisible reCAPTCHA mount node for Firebase Phone Auth */}
        <div id="pccoer-phone-recaptcha" />

        <p className="font-body text-[11px] text-light-on-surface-variant border-t border-light-outline-variant pt-2">
          Admins &amp; Staff: sign in with your verified account. Role access is enforced by Firestore Security Rules.
        </p>
      </div>
    </div>
  );
}

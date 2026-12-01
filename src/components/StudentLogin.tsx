import { useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  updateProfile,
  type ConfirmationResult,
  type RecaptchaVerifier,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  GraduationCap,
  Lock,
  Mail,
  Phone,
  Smartphone,
  Sparkles,
  UserPlus,
} from 'lucide-react';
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
import { LoginInput } from './LoginInput.tsx';

interface StudentLoginProps {
  appSettings?: AppSettingsRecord | null;
  onSuccess: () => void;
  onSwitchToStaff: () => void;
}

const REMEMBER_STUDENT_KEY = 'pccoer_remember_student_email';

function mapAuthError(err: unknown): string {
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
      return 'Google sign-in popup was closed before completing authentication.';
    case 'auth/unauthorized-domain':
      return 'Add this domain under Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'Enable this sign-in provider in Firebase Console → Authentication → Sign-in method.';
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
      return 'Too many attempts. Please wait a moment and try again.';
    default:
      return message || 'Authentication failed. Please try again.';
  }
}

function generateCaptcha(): { prompt: string; answer: string } {
  const a = Math.floor(3 + Math.random() * 7);
  const b = Math.floor(2 + Math.random() * 6);
  return { prompt: `${a} + ${b} = ?`, answer: String(a + b) };
}

export function StudentLogin({
  appSettings,
  onSuccess,
  onSwitchToStaff,
}: StudentLoginProps) {
  const [viewMode, setViewMode] = useState<'login' | 'register' | 'otp'>('login');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Login form state
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_STUDENT_KEY) || '';
    } catch {
      return '';
    }
  });
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_STUDENT_KEY));
    } catch {
      return true;
    }
  });
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    mobile?: string;
    password?: string;
  }>({});

  // Registration state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regDept, setRegDept] = useState('SE Comp');
  const [regYear, setRegYear] = useState('SE');
  const [regRoll, setRegRoll] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [captcha, setCaptcha] = useState(() => generateCaptcha());
  const [captchaInput, setCaptchaInput] = useState('');

  // Phone OTP state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpConfirm, setOtpConfirm] = useState<ConfirmationResult | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  const collegeDomain = useMemo(
    () => (appSettings?.collegeEmailDomain || 'pccoer.in').trim().toLowerCase(),
    [appSettings]
  );

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  useEffect(() => {
    if (viewMode !== 'otp') {
      clearRecaptchaVerifier(recaptchaRef, 'student-login-recaptcha');
    }
    return () => {
      clearRecaptchaVerifier(recaptchaRef, 'student-login-recaptcha');
    };
  }, [viewMode]);

  const applyPersistence = async () => {
    await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
    try {
      if (rememberMe && email.trim()) {
        localStorage.setItem(REMEMBER_STUDENT_KEY, email.trim());
      } else if (!rememberMe) {
        localStorage.removeItem(REMEMBER_STUDENT_KEY);
      }
    } catch {
      // Ignore storage access restrictions
    }
  };

  const validateLoginForm = (): boolean => {
    const errors: { email?: string; mobile?: string; password?: string } = {};
    const emailTrimmed = email.trim().toLowerCase();
    const cleanPhone = mobile.replace(/\D/g, '');

    if (!emailTrimmed) {
      errors.email = 'Student email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      errors.email = 'Enter a valid email address.';
    } else if (
      appSettings?.enforceCollegeDomain &&
      !emailTrimmed.endsWith(`@${collegeDomain}`)
    ) {
      errors.email = `Use your official @${collegeDomain} email address.`;
    }

    if (cleanPhone && cleanPhone.length !== 10) {
      errors.mobile = 'Enter a valid 10-digit Indian mobile number.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    } else if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInfoMsg(null);
    if (!validateLoginForm()) return;

    setBusy(true);
    try {
      await applyPersistence();
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const cleanPhone = mobile.replace(/\D/g, '');
      await ensureUserProfile(cred.user, {
        ...(cleanPhone.length === 10 ? { phone: `+91${cleanPhone}` } : {}),
      });
      if (!cred.user.emailVerified) {
        setInfoMsg(
          'Signed in! Please check your inbox and verify your email link to unlock online checkout.'
        );
      }
      onSuccess();
    } catch (err) {
      setFormError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setFormError(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await applyPersistence();
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      await ensureUserProfile(cred.user);
      onSuccess();
    } catch (err) {
      setFormError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setFormError(null);
    setInfoMsg(null);
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFieldErrors((prev) => ({
        ...prev,
        email: 'Enter your registered student email address above to reset password.',
      }));
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfoMsg(`Password reset link sent to ${email.trim()}. Check your inbox.`);
    } catch (err) {
      setFormError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInfoMsg(null);

    const emailTrimmed = regEmail.trim().toLowerCase();
    const cleanPhone = regPhone.replace(/\D/g, '');
    if (!regName.trim()) {
      setFormError('Full name is required.');
      return;
    }
    if (appSettings?.enforceCollegeDomain && !emailTrimmed.endsWith(`@${collegeDomain}`)) {
      setFormError(`Please register with your @${collegeDomain} email address.`);
      return;
    }
    if (cleanPhone.length !== 10) {
      setFormError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (regPassword.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }
    if (captchaInput.trim() !== captcha.answer) {
      setFormError('Incorrect verification answer. Please try again.');
      setCaptcha(generateCaptcha());
      setCaptchaInput('');
      return;
    }

    setBusy(true);
    try {
      await applyPersistence();
      const cred = await createUserWithEmailAndPassword(auth, emailTrimmed, regPassword);
      await updateProfile(cred.user, { displayName: regName.trim() });
      await ensureUserProfile(cred.user, {
        name: regName.trim(),
        email: emailTrimmed,
        phone: `+91${cleanPhone}`,
        department: regDept.trim(),
        academicYear: regYear,
        rollNo: regRoll.trim(),
      });
      await sendEmailVerification(cred.user);
      setInfoMsg(`Verification link sent to ${emailTrimmed}. Redirecting to your Student Dashboard...`);
      onSuccess();
    } catch (err) {
      setFormError(mapAuthError(err));
      setCaptcha(generateCaptcha());
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInfoMsg(null);
    const formatted = formatE164IndianPhone(otpPhone);
    if (!formatted) {
      setFormError('Enter a valid 10-digit Indian mobile number (starting with 6–9).');
      return;
    }
    setBusy(true);
    try {
      await applyPersistence();
      const verifier = await createFreshRecaptchaVerifier(
        auth,
        recaptchaRef,
        'student-login-recaptcha'
      );
      const confirmation = await signInWithPhoneNumber(auth, formatted, verifier);
      setOtpConfirm(confirmation);
      setOtpCode('');
      setCooldown(30);
      setInfoMsg(`6-digit OTP sent via SMS to ${formatted}.`);
    } catch (err) {
      clearRecaptchaVerifier(recaptchaRef, 'student-login-recaptcha');
      setFormError(mapPhoneAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpConfirm) {
      setFormError('Request an SMS OTP first before verifying.');
      return;
    }
    const cleanCode = otpCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setFormError('Enter the 6-digit numeric OTP sent to your mobile.');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const cred = await otpConfirm.confirm(cleanCode);
      await cred.user.getIdToken(true);
      await ensureUserProfile(cred.user, {
        phone: cred.user.phoneNumber || formatE164IndianPhone(otpPhone) || '',
      });
      clearRecaptchaVerifier(recaptchaRef, 'student-login-recaptcha');
      onSuccess();
    } catch (err) {
      setFormError(mapPhoneAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch max-w-5xl mx-auto w-full">
      {/* Left Brand Illustration Panel */}
      <aside className="lg:col-span-5 rounded-2xl bg-[#173B57] text-white p-8 flex flex-col justify-between gap-8 shadow-sm">
        <div className="flex flex-col gap-5">
          <div className="inline-flex items-center gap-2 self-start px-3 py-1.5 rounded-xl bg-white/10 text-[12px] font-label font-semibold text-[#F49B38]">
            <GraduationCap className="w-4 h-4" aria-hidden="true" />
            <span>Student Self-Service Portal</span>
          </div>

          <h2 className="font-headline text-[28px] leading-[34px] font-bold">
            Order Smart. Skip the Queue.
          </h2>
          <p className="font-body text-[14px] leading-[22px] text-white/80">
            Pre-order fresh meals between lectures at PCCOER Ravet, reserve your break pickup slot, pay securely via UPI, and scan your digital QR pass at Counter 2.
          </p>
        </div>

        {/* Clean Visual Campus Highlights */}
        <div className="flex flex-col gap-3 pt-4 border-t border-white/15">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-[#2E9D68]/20 text-[#2E9D68] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-body text-[13px] text-white/90">
              Live canteen stock &amp; break-slot availability
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-[#F49B38]/20 text-[#F49B38] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-body text-[13px] text-white/90">
              Earn loyalty points on every verified campus order
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-body text-[13px] text-white/90">
              Supports Email/Password, Google &amp; +91 Mobile OTP
            </span>
          </div>
        </div>
      </aside>

      {/* Right Form Panel */}
      <section className="lg:col-span-7 rounded-2xl bg-white border border-[#E2E8F0] p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-6">
        <div className="flex flex-col gap-5">
          {/* Heading & Sub-mode Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="font-headline text-[24px] sm:text-[26px] font-bold text-[#173B57]">
                {viewMode === 'register'
                  ? 'Create Student Account'
                  : viewMode === 'otp'
                    ? 'Mobile OTP Verification'
                    : 'Welcome Back, Student!'}
              </h1>
              <p className="font-body text-[13px] text-[#52606D] mt-0.5">
                {viewMode === 'register'
                  ? `Register with your PCCOER email (@${collegeDomain}) and +91 mobile`
                  : viewMode === 'otp'
                    ? 'Verify your +91 mobile number with Firebase SMS OTP'
                    : 'Sign in to pre-book meals and access your pickup QR pass'}
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] p-1 self-start">
              <button
                type="button"
                onClick={() => {
                  setViewMode('login');
                  setFormError(null);
                  setInfoMsg(null);
                }}
                className={`px-3 py-1.5 rounded-lg font-label text-[12px] font-semibold transition-colors ${
                  viewMode === 'login'
                    ? 'bg-[#2E9D68] text-white'
                    : 'text-[#52606D] hover:text-[#173B57]'
                }`}
              >
                Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('otp');
                  if (!otpPhone && mobile) setOtpPhone(mobile);
                  setFormError(null);
                  setInfoMsg(null);
                }}
                className={`px-3 py-1.5 rounded-lg font-label text-[12px] font-semibold transition-colors ${
                  viewMode === 'otp'
                    ? 'bg-[#2E9D68] text-white'
                    : 'text-[#52606D] hover:text-[#173B57]'
                }`}
              >
                Mobile OTP
              </button>
            </div>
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

          {viewMode === 'login' && (
            <form onSubmit={handleEmailLogin} noValidate className="flex flex-col gap-4">
              <LoginInput
                id="student-login-email"
                label="Student Email Address"
                type="email"
                value={email}
                onChange={(v) => {
                  setEmail(v);
                  if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                }}
                placeholder={`aarav.kulkarni@${collegeDomain}`}
                required
                autoComplete="email"
                icon={<Mail className="w-4 h-4" />}
                error={fieldErrors.email}
              />

              <LoginInput
                id="student-login-mobile"
                label="Mobile Number"
                type="tel"
                inputMode="tel"
                maxLength={14}
                prefix="+91"
                value={mobile}
                onChange={(v) => {
                  setMobile(normalizeIndianPhoneInput(v));
                  if (fieldErrors.mobile) setFieldErrors((p) => ({ ...p, mobile: undefined }));
                }}
                placeholder="9876543210"
                autoComplete="tel-national"
                icon={<Phone className="w-4 h-4" />}
                helperText="Used for pickup alerts & +91 mobile OTP verification"
                error={fieldErrors.mobile}
              />

              <LoginInput
                id="student-login-password"
                label="Password"
                type="password"
                value={password}
                onChange={(v) => {
                  setPassword(v);
                  if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                }}
                placeholder="Enter your password"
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
                className="w-full py-3 px-5 rounded-xl bg-[#2E9D68] hover:bg-[#258657] text-white font-label text-[14px] font-semibold transition-colors disabled:opacity-50 min-h-[46px] shadow-sm"
              >
                {busy ? 'Signing in...' : 'Login to Student Dashboard'}
              </button>

              <div className="flex items-center gap-3 text-[11px] font-label text-[#64748B]">
                <span className="flex-1 h-px bg-[#E2E8F0]" />
                <span>OR</span>
                <span className="flex-1 h-px bg-[#E2E8F0]" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleLogin}
                className="w-full py-2.5 px-4 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F7F9FC] font-label text-[13px] font-semibold text-[#173B57] flex items-center justify-center gap-2.5 transition-colors min-h-[44px]"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            </form>
          )}

          {viewMode === 'otp' && (
            <div className="flex flex-col gap-4">
              <form onSubmit={handleSendOtp} className="flex flex-col gap-4">
                <LoginInput
                  id="student-otp-phone"
                  label="Registered Mobile Number"
                  type="tel"
                  inputMode="tel"
                  maxLength={14}
                  prefix="+91"
                  value={otpPhone}
                  onChange={(v) => setOtpPhone(normalizeIndianPhoneInput(v))}
                  placeholder="9876543210"
                  required
                  icon={<Phone className="w-4 h-4" />}
                  helperText="Firebase Phone Auth sends a 6-digit SMS verification code"
                />

                <button
                  type="submit"
                  disabled={busy || cooldown > 0}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#173B57] hover:bg-[#102A40] text-white font-label text-[13px] font-semibold disabled:opacity-50 min-h-[44px]"
                >
                  {cooldown > 0
                    ? `Resend OTP in ${cooldown}s`
                    : otpConfirm
                      ? 'Resend SMS OTP'
                      : 'Send SMS OTP'}
                </button>
              </form>

              {otpConfirm && (
                <form
                  onSubmit={handleVerifyOtp}
                  className="flex flex-col gap-4 pt-4 border-t border-[#E2E8F0]"
                >
                  <LoginInput
                    id="student-otp-code"
                    label="Enter 6-Digit SMS OTP"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(v) => setOtpCode(v.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    required
                  />
                  <button
                    type="submit"
                    disabled={busy || otpCode.length < 6}
                    className="w-full py-3 px-4 rounded-xl bg-[#2E9D68] hover:bg-[#258657] text-white font-label text-[14px] font-semibold disabled:opacity-50 min-h-[46px]"
                  >
                    {busy ? 'Verifying...' : 'Verify OTP & Sign In'}
                  </button>
                </form>
              )}
              <div id="student-login-recaptcha" />
            </div>
          )}

          {viewMode === 'register' && (
            <form onSubmit={handleRegister} noValidate className="flex flex-col gap-3.5">
              <LoginInput
                id="reg-student-name"
                label="Full Name"
                value={regName}
                onChange={setRegName}
                placeholder="e.g. Aarav Kulkarni"
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LoginInput
                  id="reg-student-email"
                  label="College Email"
                  type="email"
                  value={regEmail}
                  onChange={setRegEmail}
                  placeholder={`name@${collegeDomain}`}
                  required
                />
                <LoginInput
                  id="reg-student-phone"
                  label="Mobile Number"
                  type="tel"
                  inputMode="tel"
                  maxLength={14}
                  prefix="+91"
                  value={regPhone}
                  onChange={(v) => setRegPhone(normalizeIndianPhoneInput(v))}
                  placeholder="9876543210"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <LoginInput
                  id="reg-student-dept"
                  label="Department"
                  value={regDept}
                  onChange={setRegDept}
                  placeholder="SE Comp"
                  required
                />
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="reg-student-year"
                    className="font-label text-[13px] font-semibold text-[#173B57]"
                  >
                    Year
                  </label>
                  <select
                    id="reg-student-year"
                    value={regYear}
                    onChange={(e) => setRegYear(e.target.value)}
                    className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white font-body text-[13px] text-[#0F172A] focus:border-[#173B57] focus:outline-none"
                  >
                    <option value="FE">FE</option>
                    <option value="SE">SE</option>
                    <option value="TE">TE</option>
                    <option value="BE">BE</option>
                  </select>
                </div>
                <LoginInput
                  id="reg-student-roll"
                  label="Roll No"
                  value={regRoll}
                  onChange={setRegRoll}
                  placeholder="SE-CO-42"
                  required
                />
              </div>

              <LoginInput
                id="reg-student-password"
                label="Password"
                type="password"
                value={regPassword}
                onChange={setRegPassword}
                placeholder="Minimum 6 characters"
                required
                icon={<Lock className="w-4 h-4" />}
              />

              <div className="rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-label text-[12px] font-semibold text-[#173B57]">
                    Verify Human:
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-[#CBD5E1] font-mono text-[13px] font-semibold text-[#173B57]">
                    {captcha.prompt}
                  </span>
                </div>
                <input
                  required
                  inputMode="numeric"
                  value={captchaInput}
                  onChange={(e) => setCaptchaInput(e.target.value)}
                  placeholder="Answer"
                  aria-label="Anti-bot verification answer"
                  className="w-24 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white font-mono text-[13px] text-center focus:border-[#173B57] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 px-4 rounded-xl bg-[#2E9D68] hover:bg-[#258657] text-white font-label text-[14px] font-semibold disabled:opacity-50 min-h-[46px]"
              >
                {busy ? 'Creating Account...' : 'Create New Student Account'}
              </button>
            </form>
          )}
        </div>

        {/* Bottom Links */}
        <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[13px]">
          {viewMode === 'register' ? (
            <button
              type="button"
              onClick={() => {
                setViewMode('login');
                setFormError(null);
              }}
              className="font-label font-semibold text-[#173B57] hover:text-[#2E9D68] hover:underline text-left"
            >
              Already have a student account? Sign In
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setViewMode('register');
                setFormError(null);
                setInfoMsg(null);
              }}
              className="inline-flex items-center gap-1.5 font-label font-semibold text-[#F49B38] hover:text-[#d98120] hover:underline"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>Create New Student Account</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSwitchToStaff}
            className="font-label text-[12px] font-semibold text-[#52606D] hover:text-[#173B57] hover:underline text-left sm:text-right"
          >
            Canteen Staff? Go to Staff Login →
          </button>
        </div>
      </section>
    </div>
  );
}

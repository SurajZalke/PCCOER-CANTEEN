import { RecaptchaVerifier, type Auth } from 'firebase/auth';

/**
 * Normalizes pasted or typed Indian mobile numbers (e.g. "+91 98765-43210", "09876543210", "9876543210")
 * into a 10-digit national number string.
 */
export function normalizeIndianPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(2, 12);
  }
  return digits.slice(0, 10);
}

/**
 * Formats a 10-digit Indian mobile number to E.164 (+91XXXXXXXXXX),
 * or returns null if invalid.
 */
export function formatE164IndianPhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.startsWith('+')) {
    const e164 = `+${trimmed.slice(1).replace(/\D/g, '')}`;
    if (/^\+91[6-9]\d{9}$/.test(e164) || /^\+[1-9]\d{9,14}$/.test(e164)) {
      return e164;
    }
  }
  const national = normalizeIndianPhoneInput(trimmed);
  if (!/^[6-9]\d{9}$/.test(national)) {
    return null;
  }
  return `+91${national}`;
}

/**
 * Safely clears any existing RecaptchaVerifier + DOM widget markup before
 * creating and rendering a fresh invisible RecaptchaVerifier.
 */
export function clearRecaptchaVerifier(
  verifierRef: { current: RecaptchaVerifier | null },
  containerId: string
): void {
  if (verifierRef.current) {
    try {
      verifierRef.current.clear();
    } catch {
      // Ignore cleanup errors from already-disposed widgets
    }
    verifierRef.current = null;
  }
  if (typeof document !== 'undefined') {
    const el = document.getElementById(containerId);
    if (el) {
      el.innerHTML = '';
    }
  }
}

export async function createFreshRecaptchaVerifier(
  auth: Auth,
  verifierRef: { current: RecaptchaVerifier | null },
  containerId: string
): Promise<RecaptchaVerifier> {
  clearRecaptchaVerifier(verifierRef, containerId);

  const container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
  if (!container) {
    throw new Error('reCAPTCHA container is not mounted yet. Please try again.');
  }

  const verifier = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
    'expired-callback': () => {
      clearRecaptchaVerifier(verifierRef, containerId);
    },
  });

  await verifier.render();
  verifierRef.current = verifier;
  return verifier;
}

export function mapPhoneAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const message = (err as { message?: string })?.message || '';
  switch (code) {
    case 'auth/invalid-phone-number':
      return 'Enter a valid 10-digit Indian mobile number (starting with 6–9).';
    case 'auth/invalid-verification-code':
      return 'Invalid 6-digit OTP code. Please check your SMS and try again.';
    case 'auth/code-expired':
      return 'This OTP has expired. Click "Resend SMS OTP" to get a new code.';
    case 'auth/missing-verification-code':
      return 'Please enter the 6-digit OTP sent to your mobile number.';
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
    case 'auth/missing-client-identifier':
      return 'reCAPTCHA verification failed. Ensure this domain is added in Firebase Console → Authentication → Settings → Authorized domains, then retry.';
    case 'auth/unauthorized-domain':
      return 'Add this app domain under Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'Enable Phone sign-in under Firebase Console → Authentication → Sign-in method → Phone.';
    case 'auth/billing-not-enabled':
      return 'Firebase Phone SMS requires billing enabled on your Firebase project (or use Firebase Test Phone Numbers in Authentication → Phone).';
    case 'auth/quota-exceeded':
      return 'SMS OTP quota exceeded for today. Try again later or use a Firebase Test Phone Number.';
    case 'auth/too-many-requests':
      return 'Too many OTP requests from this device. Please wait a minute before retrying.';
    case 'auth/credential-already-in-use':
      return 'This mobile number is already linked to another student account. Sign out and log in directly using Mobile OTP.';
    case 'auth/provider-already-linked':
      return 'A mobile number is already linked to this account.';
    default:
      return message || 'Mobile OTP verification failed. Please try again.';
  }
}

import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const PORT = 3000;

type PayuGatewayMode = 'payu-live' | 'payu-test' | 'sandbox-test';

interface PendingPayuOrderRecord {
  txnid: string;
  amountInInr: number;
  amountStr: string;
  amountInPaise: number;
  productinfo: string;
  firstname: string;
  email: string;
  phone: string;
  udf1: string;
  udf2: string;
  udf3: string;
  udf4: string;
  udf5: string;
  mode: PayuGatewayMode;
  createdAt: number;
}

interface PayuCallbackResult {
  status: 'success' | 'failed';
  verified: boolean;
  txnid: string;
  mihpayid?: string;
  payMode?: string;
  transactionReference?: string;
  amountInInr?: number;
  mode?: PayuGatewayMode;
  error?: string;
  verifiedAt: number;
}

const pendingPayuOrders = new Map<string, PendingPayuOrderRecord>();
const payuCallbackResults = new Map<string, PayuCallbackResult>();
const consumedPayuTxnIds = new Set<string>();

function cleanSecretEnv(raw?: string): string {
  return (raw || '').trim().replace(/^["']+|["']+$/g, '').trim();
}

function isPlaceholderValue(val: string): boolean {
  const upper = val.toUpperCase();
  return (
    !val ||
    upper.startsWith('MY_') ||
    upper.startsWith('YOUR_') ||
    upper.includes('PLACEHOLDER')
  );
}

function sanitizePayuField(val: string, maxLen = 100): string {
  return val.replace(/[\r\n|<>]/g, ' ').trim().slice(0, maxLen);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getPayuCredentials(): {
  merchantKey: string;
  merchantSalt: string;
  configured: boolean;
  gatewayMode: PayuGatewayMode;
  actionUrl: string;
  env: 'live' | 'test';
} {
  const merchantKey = cleanSecretEnv(
    process.env.PAYU_MERCHANT_KEY || process.env.PAYU_KEY
  );
  const merchantSalt = cleanSecretEnv(
    process.env.PAYU_MERCHANT_SALT || process.env.PAYU_SALT
  );
  const envRaw = cleanSecretEnv(
    process.env.PAYU_ENV || process.env.PAYU_MODE
  ).toLowerCase();
  const isLive = envRaw === 'live' || envRaw === 'production' || envRaw === 'prod';

  const hasRealKey = !isPlaceholderValue(merchantKey) && merchantKey.length >= 4;
  const hasRealSalt = !isPlaceholderValue(merchantSalt) && merchantSalt.length >= 8;
  const configured = Boolean(hasRealKey && hasRealSalt);

  const gatewayMode: PayuGatewayMode = !configured
    ? 'sandbox-test'
    : isLive
      ? 'payu-live'
      : 'payu-test';

  const actionUrl = isLive
    ? 'https://secure.payu.in/_payment'
    : 'https://test.payu.in/_payment';

  return {
    merchantKey,
    merchantSalt,
    configured,
    gatewayMode,
    actionUrl,
    env: isLive ? 'live' : 'test',
  };
}

function getRequestOrigin(req: Request): string {
  const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)
    ?.split(',')[0]
    ?.trim();
  const host = forwardedHost || req.get('host');
  const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)
    ?.split(',')[0]
    ?.trim();
  if (host) {
    const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
    const proto = forwardedProto || (isLocal ? 'http' : 'https');
    return `${proto}://${host}`;
  }
  const appUrl = cleanSecretEnv(process.env.APP_URL);
  if (appUrl && !isPlaceholderValue(appUrl) && /^https?:\/\//i.test(appUrl)) {
    return appUrl.replace(/\/+$/, '');
  }
  return `http://localhost:${PORT}`;
}

function generateVerifiedRef(providerOrMethod: string, mode: PayuGatewayMode): string {
  const digits = Math.floor(1000000000 + Math.random() * 9000000000);
  const tag = mode === 'sandbox-test' ? 'PAYU_TEST' : 'PAYU';
  const upper = (providerOrMethod || 'UPI').toUpperCase();
  if (upper.includes('CARD')) return `${tag}/CARD/${String(digits).slice(0, 8)}`;
  if (upper.includes('NET') || upper.includes('BANK')) return `${tag}/NETB/${String(digits).slice(0, 8)}`;
  return `${tag}/UPI/${digits}`;
}

function computePayuForwardHash(params: {
  key: string;
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  udf1: string;
  udf2: string;
  udf3: string;
  udf4: string;
  udf5: string;
  salt: string;
}): string {
  const seq = [
    params.key,
    params.txnid,
    params.amount,
    params.productinfo,
    params.firstname,
    params.email,
    params.udf1,
    params.udf2,
    params.udf3,
    params.udf4,
    params.udf5,
    '',
    '',
    '',
    '',
    '',
    params.salt,
  ].join('|');
  return crypto.createHash('sha512').update(seq, 'utf8').digest('hex');
}

function computePayuReverseHash(params: {
  salt: string;
  status: string;
  udf5: string;
  udf4: string;
  udf3: string;
  udf2: string;
  udf1: string;
  email: string;
  firstname: string;
  productinfo: string;
  amount: string;
  txnid: string;
  key: string;
  additionalCharges?: string;
}): string {
  const base = [
    params.salt,
    params.status,
    '',
    '',
    '',
    '',
    '',
    params.udf5,
    params.udf4,
    params.udf3,
    params.udf2,
    params.udf1,
    params.email,
    params.firstname,
    params.productinfo,
    params.amount,
    params.txnid,
    params.key,
  ].join('|');
  const seq = params.additionalCharges ? `${params.additionalCharges}|${base}` : base;
  return crypto.createHash('sha512').update(seq, 'utf8').digest('hex');
}

async function startServer() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'pccoer-smart-canteen' });
  });

  // Never expose PAYU_MERCHANT_SALT to frontend
  app.get('/api/payments/payu/config', (_req, res) => {
    const { merchantKey, configured, gatewayMode, actionUrl, env } = getPayuCredentials();
    res.json({
      configured,
      mode: gatewayMode,
      env,
      merchantKey: configured ? merchantKey : null,
      actionUrl: configured ? actionUrl : null,
    });
  });

  // Initialize PayU transaction & compute server-side SHA-512 hash
  app.post('/api/payments/payu/create-order', (req, res) => {
    const {
      items,
      discountAmount = 0,
      packagingFee = 5,
      studentName = 'PCCOER Student',
      studentEmail = 'student@pccoer.in',
      studentPhone = '9999999999',
      slotId = '',
      method = 'UPI',
      provider = 'UPI',
    } = req.body as {
      items?: Array<{ price: number; quantity: number; name: string }>;
      discountAmount?: number;
      packagingFee?: number;
      studentName?: string;
      studentEmail?: string;
      studentPhone?: string;
      slotId?: string;
      method?: string;
      provider?: string;
    };

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Cart items are required to initialize payment.' });
      return;
    }

    let subtotal = 0;
    for (const item of items) {
      const qty = Number(item.quantity);
      const price = Number(item.price);
      if (!Number.isFinite(qty) || qty <= 0 || qty > 50 || !Number.isFinite(price) || price <= 0) {
        res.status(400).json({ error: 'Invalid item quantity or price in checkout.' });
        return;
      }
      subtotal += Math.round(price) * Math.round(qty);
    }

    const safeDiscount = Math.max(0, Math.min(500, Math.round(Number(discountAmount) || 0)));
    const safePackaging = Math.max(0, Math.min(100, Math.round(Number(packagingFee) || 0)));
    const amountInInr = Math.max(1, subtotal + safePackaging - safeDiscount);
    const amountStr = amountInInr.toFixed(2);
    const amountInPaise = amountInInr * 100;

    const txnid = `PCC${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`.slice(
      0,
      25
    );
    const firstname = sanitizePayuField(studentName || 'Student', 50) || 'Student';
    const cleanEmail = sanitizePayuField(studentEmail || '', 80);
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
      ? cleanEmail
      : 'student@pccoer.in';
    const digitsOnly = String(studentPhone || '').replace(/\D/g, '').slice(-10);
    const phone = digitsOnly.length === 10 ? digitsOnly : '9999999999';
    const productinfo = 'PCCOER Smart Canteen Order';
    const udf1 = sanitizePayuField(slotId, 40);
    const udf2 = sanitizePayuField(method, 30);
    const udf3 = sanitizePayuField(provider, 40);
    const udf4 = '';
    const udf5 = '';

    const { merchantKey, merchantSalt, configured, gatewayMode, actionUrl } =
      getPayuCredentials();

    pendingPayuOrders.set(txnid, {
      txnid,
      amountInInr,
      amountStr,
      amountInPaise,
      productinfo,
      firstname,
      email,
      phone,
      udf1,
      udf2,
      udf3,
      udf4,
      udf5,
      mode: gatewayMode,
      createdAt: Date.now(),
    });

    if (configured) {
      const origin = getRequestOrigin(req);
      const callbackUrl = `${origin}/api/payments/payu/callback`;
      const hash = computePayuForwardHash({
        key: merchantKey,
        txnid,
        amount: amountStr,
        productinfo,
        firstname,
        email,
        udf1,
        udf2,
        udf3,
        udf4,
        udf5,
        salt: merchantSalt,
      });

      res.json({
        mode: gatewayMode,
        txnid,
        amount: amountStr,
        amountInInr,
        amountInPaise,
        actionUrl,
        formFields: {
          key: merchantKey,
          txnid,
          amount: amountStr,
          productinfo,
          firstname,
          email,
          phone,
          surl: callbackUrl,
          furl: callbackUrl,
          udf1,
          udf2,
          udf3,
          udf4,
          udf5,
          hash,
        },
      });
      return;
    }

    res.json({
      mode: 'sandbox-test',
      txnid,
      amount: amountStr,
      amountInInr,
      amountInPaise,
      actionUrl: null,
      formFields: null,
    });
  });

  // Receive PayU POST callback (surl / furl), verify reverse SHA-512 hash, and notify frontend
  app.post('/api/payments/payu/callback', (req, res) => {
    const body = (req.body || {}) as Record<string, string | undefined>;
    const statusRaw = String(body.status || '').toLowerCase();
    const txnid = String(body.txnid || '').trim();
    const amount = String(body.amount || '').trim();
    const productinfo = String(body.productinfo || '');
    const firstname = String(body.firstname || '');
    const email = String(body.email || '');
    const udf1 = String(body.udf1 || '');
    const udf2 = String(body.udf2 || '');
    const udf3 = String(body.udf3 || '');
    const udf4 = String(body.udf4 || '');
    const udf5 = String(body.udf5 || '');
    const mihpayid = String(body.mihpayid || '').trim();
    const payMode = String(body.mode || '').trim();
    const postedHash = String(body.hash || '').trim().toLowerCase();
    const additionalCharges = body.additionalCharges ? String(body.additionalCharges).trim() : undefined;
    const errorMsg = String(body.error_Message || body.field9 || '').trim();

    const { merchantKey, merchantSalt, configured } = getPayuCredentials();
    const pending = txnid ? pendingPayuOrders.get(txnid) : undefined;

    let isVerified = false;
    let failureReason = errorMsg || 'Payment failed or cancelled at PayU gateway.';

    if (!txnid || !pending) {
      failureReason = 'Transaction record not found or expired.';
    } else if (!configured) {
      failureReason = 'PayU merchant credentials are not configured on server.';
    } else if (statusRaw === 'success') {
      const expectedHash = computePayuReverseHash({
        salt: merchantSalt,
        status: statusRaw,
        udf5,
        udf4,
        udf3,
        udf2,
        udf1,
        email,
        firstname,
        productinfo,
        amount,
        txnid,
        key: merchantKey,
        additionalCharges,
      }).toLowerCase();

      const postedBuf = Buffer.from(postedHash, 'utf8');
      const expectedBuf = Buffer.from(expectedHash, 'utf8');
      const hashValid =
        postedBuf.length === expectedBuf.length &&
        crypto.timingSafeEqual(postedBuf, expectedBuf);
      const amountValid = Math.abs(Number(amount) - pending.amountInInr) < 0.01;

      if (hashValid && amountValid) {
        isVerified = true;
      } else {
        failureReason = !hashValid
          ? 'PayU response checksum verification failed.'
          : 'PayU returned mismatched transaction amount.';
      }
    }

    if (txnid) {
      if (isVerified && pending) {
        payuCallbackResults.set(txnid, {
          status: 'success',
          verified: true,
          txnid,
          mihpayid: mihpayid || undefined,
          payMode: payMode || undefined,
          transactionReference: mihpayid || txnid,
          amountInInr: pending.amountInInr,
          mode: pending.mode,
          verifiedAt: Date.now(),
        });
      } else {
        payuCallbackResults.set(txnid, {
          status: 'failed',
          verified: false,
          txnid,
          error: failureReason,
          verifiedAt: Date.now(),
        });
      }
    }

    const redirectPath = `/?payu_txnid=${encodeURIComponent(txnid)}&payu_status=${encodeURIComponent(
      isVerified ? 'success' : 'failed'
    )}#checkout`;
    const safeHeading = isVerified ? 'Payment Confirmed' : 'Payment Not Completed';
    const safeSub = isVerified
      ? `PayU verified ₹${pending?.amountStr || escapeHtml(amount)}. Returning to PCCOER Smart Canteen...`
      : escapeHtml(failureReason);
    const payloadJson = JSON.stringify({
      type: 'PAYU_PAYMENT_RESULT',
      txnid,
      status: isVerified ? 'success' : 'failed',
      error: isVerified ? null : failureReason,
    });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeHeading} — PCCOER Smart Canteen</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #F7F9FC; color: #173B57; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; }
    .card { background: #fff; border: 1px solid #E2E8F0; border-radius: 16px; max-width: 420px; width: 100%; padding: 28px; text-align: center; box-shadow: 0 10px 30px rgba(23,59,87,0.08); }
    .badge { display: inline-block; padding: 6px 14px; border-radius: 999px; font-size: 12px; font-weight: 700; margin-bottom: 12px; background: ${isVerified ? '#DCFCE7' : '#FEE2E2'}; color: ${isVerified ? '#166534' : '#991B1B'}; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; color: #475569; margin: 0 0 20px; line-height: 1.5; }
    a { display: inline-block; background: #14532D; color: #fff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 11px 20px; border-radius: 10px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${isVerified ? 'PayU Verified' : 'PayU Alert'}</div>
    <h1>${safeHeading}</h1>
    <p>${safeSub}</p>
    <a href="${escapeHtml(redirectPath)}">Return to PCCOER Smart Canteen</a>
  </div>
  <script>
    (function () {
      var msg = ${payloadJson};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(msg, window.location.origin);
          setTimeout(function () { window.close(); }, 600);
          return;
        }
      } catch (e) {}
      setTimeout(function () {
        window.location.replace(${JSON.stringify(redirectPath)});
      }, 900);
    })();
  </script>
</body>
</html>`);
  });

  // Poll PayU callback status from checkout tab
  app.get('/api/payments/payu/status/:txnid', (req, res) => {
    const txnid = String(req.params.txnid || '').trim();
    if (!txnid) {
      res.status(400).json({ error: 'Missing transaction ID.' });
      return;
    }

    const result = payuCallbackResults.get(txnid);
    if (result) {
      res.json(result);
      return;
    }

    const pending = pendingPayuOrders.get(txnid);
    if (!pending) {
      res.status(404).json({ status: 'failed', verified: false, error: 'Payment session expired.' });
      return;
    }

    res.json({ status: 'pending', verified: false, txnid });
  });

  // Finalize and consume verified PayU transaction (or signed Sandbox Test transaction)
  app.post('/api/payments/payu/verify', (req, res) => {
    const {
      txnid,
      mode,
      method,
      provider,
    } = req.body as {
      txnid?: string;
      mode?: PayuGatewayMode;
      method?: string;
      provider?: string;
    };

    if (!txnid) {
      res.status(400).json({ error: 'Missing txnid for PayU verification.' });
      return;
    }

    if (consumedPayuTxnIds.has(txnid)) {
      res.status(409).json({ error: 'This PayU transaction has already been verified.' });
      return;
    }

    const pending = pendingPayuOrders.get(txnid);
    if (!pending) {
      res.status(400).json({ error: 'PayU payment session not found or expired. Please retry checkout.' });
      return;
    }

    const { configured } = getPayuCredentials();

    if (
      pending.mode === 'payu-test' ||
      pending.mode === 'payu-live' ||
      mode === 'payu-test' ||
      mode === 'payu-live'
    ) {
      if (!configured) {
        res.status(400).json({ error: 'PayU credentials are not configured on server.' });
        return;
      }

      const callbackResult = payuCallbackResults.get(txnid);
      if (!callbackResult) {
        res.status(409).json({
          error: 'Waiting for PayU gateway confirmation callback.',
          pending: true,
        });
        return;
      }

      if (!callbackResult.verified || callbackResult.status !== 'success') {
        res.status(400).json({
          error: callbackResult.error || 'PayU payment verification failed.',
        });
        return;
      }

      consumedPayuTxnIds.add(txnid);
      pendingPayuOrders.delete(txnid);

      res.json({
        verified: true,
        mode: pending.mode,
        txnid,
        mihpayid: callbackResult.mihpayid || txnid,
        transactionReference: callbackResult.transactionReference || callbackResult.mihpayid || txnid,
        amount: pending.amountInInr,
        amountInPaise: pending.amountInPaise,
      });
      return;
    }

    // Sandbox Test Mode when PAYU_MERCHANT_KEY / PAYU_MERCHANT_SALT are not configured
    const testMihpayId = `payu_test_${crypto.randomBytes(6).toString('hex')}`;
    const transactionReference = generateVerifiedRef(provider || method || 'UPI', 'sandbox-test');

    consumedPayuTxnIds.add(txnid);
    pendingPayuOrders.delete(txnid);

    res.json({
      verified: true,
      mode: 'sandbox-test',
      txnid,
      mihpayid: testMihpayId,
      transactionReference,
      amount: pending.amountInInr,
      amountInPaise: pending.amountInPaise,
    });
  });

  // Mount Vite in dev or serve static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PCCOER Smart Canteen server running at http://localhost:${PORT}`);
  });
}

startServer();

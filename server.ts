import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const PORT = 3000;

type RazorpayGatewayMode = 'razorpay-live' | 'razorpay-test' | 'sandbox-test';

interface PendingOrderRecord {
  razorpayOrderId: string;
  amountInPaise: number;
  amountInInr: number;
  mode: RazorpayGatewayMode;
  createdAt: number;
}

const pendingGatewayOrders = new Map<string, PendingOrderRecord>();
const verifiedGatewayOrders = new Set<string>();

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

function getRazorpayCredentials(): {
  keyId: string;
  keySecret: string;
  configured: boolean;
  gatewayMode: RazorpayGatewayMode;
} {
  const keyId = cleanSecretEnv(process.env.RAZORPAY_KEY_ID);
  const keySecret = cleanSecretEnv(process.env.RAZORPAY_KEY_SECRET);
  const hasRealKeyId = !isPlaceholderValue(keyId) && keyId.startsWith('rzp_');
  const hasRealSecret = !isPlaceholderValue(keySecret) && keySecret.length >= 12;
  const configured = Boolean(hasRealKeyId && hasRealSecret);
  const gatewayMode: RazorpayGatewayMode = !configured
    ? 'sandbox-test'
    : keyId.startsWith('rzp_live_')
      ? 'razorpay-live'
      : 'razorpay-test';
  return {
    keyId,
    keySecret,
    configured,
    gatewayMode,
  };
}

function generateVerifiedRef(providerOrMethod: string, mode: RazorpayGatewayMode): string {
  const digits = Math.floor(1000000000 + Math.random() * 9000000000);
  const tag = mode === 'sandbox-test' ? 'RZP_TEST' : 'RZP';
  const upper = (providerOrMethod || 'UPI').toUpperCase();
  if (upper.includes('CARD')) return `${tag}/CARD/${String(digits).slice(0, 8)}`;
  if (upper.includes('NET') || upper.includes('BANK')) return `${tag}/NETB/${String(digits).slice(0, 8)}`;
  return `${tag}/UPI/${digits}`;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'pccoer-smart-canteen' });
  });

  // Never expose RAZORPAY_KEY_SECRET to frontend
  app.get('/api/payments/razorpay/config', (_req, res) => {
    const { keyId, configured, gatewayMode } = getRazorpayCredentials();
    res.json({
      configured,
      mode: gatewayMode,
      keyId: configured ? keyId : null,
    });
  });

  // Create Razorpay order (Live Test Mode via Razorpay REST API when configured, or signed Sandbox Test Mode)
  app.post('/api/payments/razorpay/create-order', async (req, res) => {
    const { items, discountAmount = 0, packagingFee = 5 } = req.body as {
      items?: Array<{ price: number; quantity: number; name: string }>;
      discountAmount?: number;
      packagingFee?: number;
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
    const amountInPaise = amountInInr * 100;

    const { keyId, keySecret, configured, gatewayMode } = getRazorpayCredentials();

    if (configured) {
      try {
        const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountInPaise,
            currency: 'INR',
            receipt: `pccoer_${Date.now()}`,
            notes: {
              institution: 'PCCOER Ravet',
              app: 'PCCOER Smart Canteen',
            },
          }),
        });

        const rzpData = (await rzpRes.json()) as { id?: string; error?: { description?: string } };
        if (!rzpRes.ok || !rzpData.id) {
          const desc = rzpData.error?.description || 'Failed to create Razorpay order.';
          const helpful =
            rzpRes.status === 401
              ? 'Razorpay authentication failed: verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Secrets are a matching pair (we recommend Test Mode rzp_test_ keys during development).'
              : desc;
          res.status(502).json({ error: helpful });
          return;
        }

        pendingGatewayOrders.set(rzpData.id, {
          razorpayOrderId: rzpData.id,
          amountInPaise,
          amountInInr,
          mode: gatewayMode,
          createdAt: Date.now(),
        });

        res.json({
          mode: gatewayMode,
          keyId,
          razorpayOrderId: rzpData.id,
          amountInPaise,
          amount: amountInInr,
          currency: 'INR',
        });
        return;
      } catch (err) {
        console.error('Razorpay order creation failed:', err);
        res.status(502).json({ error: 'Unable to reach Razorpay Gateway.' });
        return;
      }
    }

    // Sandbox Test Mode when RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not set in env
    const sandboxOrderId = `order_test_${crypto.randomBytes(8).toString('hex')}`;
    pendingGatewayOrders.set(sandboxOrderId, {
      razorpayOrderId: sandboxOrderId,
      amountInPaise,
      amountInInr,
      mode: 'sandbox-test',
      createdAt: Date.now(),
    });

    res.json({
      mode: 'sandbox-test',
      keyId: null,
      razorpayOrderId: sandboxOrderId,
      amountInPaise,
      amount: amountInInr,
      currency: 'INR',
    });
  });

  // Verify Razorpay payment signature server-side before order confirmation
  app.post('/api/payments/razorpay/verify', (req, res) => {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      mode,
      method,
      provider,
    } = req.body as {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
      mode?: RazorpayGatewayMode;
      method?: string;
      provider?: string;
    };

    if (!razorpay_order_id) {
      res.status(400).json({ error: 'Missing razorpay_order_id for verification.' });
      return;
    }

    if (verifiedGatewayOrders.has(razorpay_order_id)) {
      res.status(409).json({ error: 'This payment order was already verified.' });
      return;
    }

    const pending = pendingGatewayOrders.get(razorpay_order_id);
    if (!pending) {
      res.status(400).json({ error: 'Payment order not found or expired. Please retry checkout.' });
      return;
    }

    const { keySecret, configured } = getRazorpayCredentials();

    if (
      pending.mode === 'razorpay-test' ||
      pending.mode === 'razorpay-live' ||
      mode === 'razorpay-test' ||
      mode === 'razorpay-live'
    ) {
      if (!configured || !razorpay_payment_id || !razorpay_signature) {
        res.status(400).json({ error: 'Incomplete Razorpay payment signature payload.' });
        return;
      }

      const expectedSig = crypto
        .createHmac('sha256', keySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

      const sigBuffer = Buffer.from(razorpay_signature, 'utf8');
      const expectedBuffer = Buffer.from(expectedSig, 'utf8');
      if (
        sigBuffer.length !== expectedBuffer.length ||
        !crypto.timingSafeEqual(sigBuffer, expectedBuffer)
      ) {
        res.status(400).json({ error: 'Payment signature verification failed.' });
        return;
      }

      verifiedGatewayOrders.add(razorpay_order_id);
      pendingGatewayOrders.delete(razorpay_order_id);

      res.json({
        verified: true,
        mode: pending.mode,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        transactionReference: razorpay_payment_id,
        amount: pending.amountInInr,
        amountInPaise: pending.amountInPaise,
      });
      return;
    }

    // Sandbox test verification: ensure server-issued order exists and issue verified test reference
    const testPaymentId = razorpay_payment_id || `pay_test_${crypto.randomBytes(6).toString('hex')}`;
    const transactionReference = generateVerifiedRef(provider || method || 'UPI', 'sandbox-test');

    verifiedGatewayOrders.add(razorpay_order_id);
    pendingGatewayOrders.delete(razorpay_order_id);

    res.json({
      verified: true,
      mode: 'sandbox-test',
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: testPaymentId,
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

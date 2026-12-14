import crypto from 'node:crypto';
import express, { type Express, type Request, type Response } from 'express';
import { computeOrderQuote, type RequestedOrderItem } from '../src/lib/pricing.ts';
import type { Category, Product } from '../src/types.ts';
import { Db } from './db.ts';

type FedaPayMode = 'sandbox' | 'live';

function getFedaPaySecretKey(): string {
  return String(process.env.FEDAPAY_SECRET_KEY || '').trim();
}

function getFedaPayWebhookSecret(): string {
  return String(process.env.FEDAPAY_WEBHOOK_SECRET || '').trim();
}

export function resolveFedaPayMode(secretKey = getFedaPaySecretKey()): FedaPayMode {
  const envMode = String(process.env.FEDAPAY_ENV || '').trim().toLowerCase();
  if (envMode === 'live' || envMode === 'production') return 'live';
  if (envMode === 'sandbox' || envMode === 'test') return 'sandbox';
  if (secretKey.startsWith('sk_live_')) return 'live';
  return 'sandbox';
}

function getFedaPayApiBase(mode: FedaPayMode): string {
  return mode === 'live' ? 'https://api.fedapay.com/v1' : 'https://sandbox-api.fedapay.com/v1';
}

function splitCustomerName(fullName: string): { firstname: string; lastname: string } {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) {
    return { firstname: 'Client', lastname: 'WEMANTCHE' };
  }
  if (parts.length === 1) {
    return { firstname: parts[0].slice(0, 60), lastname: 'Client' };
  }
  return {
    firstname: parts[0].slice(0, 60),
    lastname: parts.slice(1).join(' ').slice(0, 80)
  };
}

function normalizePhoneNumber(rawPhone: string): { number: string; country: string } | undefined {
  const cleaned = String(rawPhone || '').replace(/[\s().-]+/g, '').trim();
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length < 7 || digitsOnly.length > 16) return undefined;

  let country = 'bj';
  if (cleaned.startsWith('+229')) country = 'bj';
  else if (cleaned.startsWith('+225')) country = 'ci';
  else if (cleaned.startsWith('+221')) country = 'sn';
  else if (cleaned.startsWith('+228')) country = 'tg';
  else if (cleaned.startsWith('+237')) country = 'cm';
  else if (cleaned.startsWith('+33')) country = 'fr';
  else if (cleaned.startsWith('+226')) country = 'bf';
  else if (cleaned.startsWith('+223')) country = 'ml';
  else if (cleaned.startsWith('+227')) country = 'ne';

  return {
    number: cleaned.startsWith('+') ? cleaned : digitsOnly,
    country
  };
}

function resolveSafeOrigin(req: Request): string {
  const configuredAppUrl = String(process.env.APP_URL || '').trim();
  if (configuredAppUrl) {
    try {
      const parsed = new URL(configuredAppUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Fallback to request headers
    }
  }
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = protoHeader === 'http' ? 'http' : 'https';
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || '')
    .split(',')[0]
    .trim();
  if (!host || !/^[a-z0-9.-]+(?::\d+)?$/i.test(host)) {
    return 'http://localhost:3000';
  }
  return `${proto}://${host}`;
}

function formatXof(amount: number): string {
  return new Intl.NumberFormat('fr-FR').format(Math.round(amount)) + ' FCFA';
}

async function notifyAdminOrderPaid(order: Record<string, any>, isFree = false): Promise<void> {
  try {
    const existing = await Db.list('notifications', {
      filters: { user_email: 'admin@wemantche.com' },
      limit: 100
    });
    const orderNum = String(order.order_number || order.id || '');
    const alreadyNotified = existing.some(
      n =>
        !n.deleted &&
        typeof n.title === 'string' &&
        n.title.includes(orderNum) &&
        n.title.toLowerCase().includes('confirmé')
    );
    if (alreadyNotified) return;

    const nowTs = Math.floor(Date.now() / 1000);
    const itemsArr = Array.isArray(order.items) ? order.items : [];
    const totalLabel = formatXof(Number(order.total) || 0);
    await Promise.allSettled([
      Db.create('notifications', {
        user_email: 'admin@wemantche.com',
        title: `Paiement confirmé — ${orderNum}`,
        message: isFree
          ? `Commande gratuite ${orderNum} validée pour ${order.customer_name} (${order.customer_email}) — ${itemsArr.length} article(s).`
          : `Paiement FedaPay de ${totalLabel} confirmé pour ${order.customer_name} (${order.customer_email}) via ${order.payment_method || 'FedaPay'}.`,
        link: '/admin',
        read: false,
        created_ts: nowTs
      })
    ]);
  } catch {
    // Non-blocking notification
  }
}

async function fedaPayRequest(
  method: 'GET' | 'POST',
  endpoint: string,
  secretKey: string,
  mode: FedaPayMode,
  body?: unknown
): Promise<any> {
  const url = `${getFedaPayApiBase(mode)}${endpoint}`;
  const resp = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000)
  });

  const text = await resp.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { message: text };
  }

  if (!resp.ok) {
    const msg =
      json?.message ||
      (Array.isArray(json?.errors) ? json.errors.join(', ') : '') ||
      `Erreur API FedaPay (${resp.status})`;
    const err = new Error(String(msg));
    (err as any).statusCode = resp.status;
    throw err;
  }

  return json;
}

function extractTxObject(payload: any): Record<string, any> | null {
  if (!payload || typeof payload !== 'object') return null;
  if (payload['v1/transaction'] && typeof payload['v1/transaction'] === 'object') {
    return payload['v1/transaction'];
  }
  if (payload.transaction && typeof payload.transaction === 'object') {
    return payload.transaction;
  }
  return payload;
}

function verifyWebhookSignature(rawBody: string, signatureHeader: string, secret: string): boolean {
  if (!signatureHeader || !secret) return false;
  const parts = signatureHeader.split(',').map(p => p.trim());
  let timestamp = '';
  const signatures: string[] = [];

  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim().toLowerCase();
    const v = part.slice(eq + 1).trim();
    if (k === 't') timestamp = v;
    if (k === 's' || k === 'v1') signatures.push(v);
  }

  if (!timestamp || signatures.length === 0) return false;
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > 300) return false;

  const expectedHex = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  for (const sig of signatures) {
    if (!/^[a-f0-9]+$/i.test(sig) || sig.length !== expectedHex.length) continue;
    const sigBuf = Buffer.from(sig, 'hex');
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return true;
    }
  }
  return false;
}

async function applyVerifiedTransactionToOrder(
  order: Record<string, any>,
  tx: Record<string, any>,
  txId: string
): Promise<{ txStatus: string; orderStatus: string; amountMismatch: boolean }> {
  const txStatus = String(tx.status || '').toLowerCase();
  const txAmount = Number(tx.amount ?? 0);
  const expectedTotal = Math.max(0, Number(order.total || 0));
  const amountMismatch = expectedTotal > 0 && txAmount < expectedTotal;

  let nextOrderStatus = String(order.status || 'en attente');
  if (!amountMismatch && (txStatus === 'approved' || txStatus === 'transferred')) {
    nextOrderStatus = 'payée';
  } else if (txStatus === 'canceled' || txStatus === 'declined' || txStatus === 'refunded') {
    if (order.status !== 'payée') {
      nextOrderStatus = txStatus === 'refunded' ? 'remboursée' : 'annulée';
    }
  }

  const wasPaid = order.status === 'payée';
  const patch: Record<string, any> = {};
  if (txId && order.payment_ref !== txId) patch.payment_ref = txId;
  if (nextOrderStatus !== order.status) patch.status = nextOrderStatus;

  if (Object.keys(patch).length > 0) {
    await Db.update('orders', order.id, patch);
  }

  if (nextOrderStatus === 'payée' && !wasPaid) {
    await notifyAdminOrderPaid({ ...order, ...patch }, false);
  }

  return { txStatus, orderStatus: nextOrderStatus, amountMismatch };
}

export function registerFedaPayWebhookRoute(app: Express): void {
  // Registered BEFORE express.json() so raw request payload is preserved for HMAC signature verification
  app.post('/api/fedapay/webhook', express.raw({ type: '*/*', limit: '2mb' }), async (req: Request, res: Response) => {
    try {
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body.toString('utf8')
        : typeof req.body === 'string'
          ? req.body
          : JSON.stringify(req.body || {});

      const webhookSecret = getFedaPayWebhookSecret();
      const sigHeader = String(req.headers['x-fedapay-signature'] || '');
      if (webhookSecret && !verifyWebhookSignature(rawBody, sigHeader, webhookSecret)) {
        return res.status(401).json({ error: 'Signature webhook FedaPay invalide.' });
      }

      let payload: any = {};
      try {
        payload = rawBody ? JSON.parse(rawBody) : {};
      } catch {
        return res.status(400).json({ error: 'Payload webhook JSON invalide.' });
      }

      const eventEntity = payload?.entity || payload?.data?.object || payload?.object || payload?.transaction || {};
      const txId = String(eventEntity?.id || '').trim();
      const metaOrderId = String(eventEntity?.custom_metadata?.order_id || '').trim();

      if (!txId && !metaOrderId) {
        return res.status(200).json({ received: true, ignored: true });
      }

      const secretKey = getFedaPaySecretKey();
      const mode = resolveFedaPayMode(secretKey);
      let verifiedTx: Record<string, any> = eventEntity;

      if (secretKey && txId) {
        const fetched = await fedaPayRequest('GET', `/transactions/${encodeURIComponent(txId)}`, secretKey, mode);
        const extracted = extractTxObject(fetched);
        if (extracted) verifiedTx = extracted;
      }

      const resolvedOrderId = String(verifiedTx?.custom_metadata?.order_id || metaOrderId || '').trim();
      let order: Record<string, any> | null = null;
      if (resolvedOrderId) {
        order = await Db.get('orders', resolvedOrderId);
      }
      if (!order && txId) {
        const matches = await Db.list('orders', { filters: { payment_ref: txId }, limit: 5 });
        order = matches[0] || null;
      }

      if (!order) {
        return res.status(200).json({ received: true, matched: false });
      }

      await applyVerifiedTransactionToOrder(order, verifiedTx, txId || String(order.payment_ref || ''));
      return res.status(200).json({ received: true, matched: true });
    } catch (err) {
      console.error('[FedaPay webhook] Error:', err);
      return res.status(500).json({ error: 'Erreur lors du traitement du webhook FedaPay.' });
    }
  });
}

export function registerFedaPayRoutes(app: Express): void {
  app.get('/api/fedapay/config', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const secretKey = getFedaPaySecretKey();
    const mode = resolveFedaPayMode(secretKey);
    return res.json({
      configured: Boolean(secretKey),
      mode
    });
  });

  app.post('/api/fedapay/create-transaction', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const customerName = String(body.customer_name || '').trim().slice(0, 120);
      const customerEmail = String(body.customer_email || '').trim().slice(0, 160);
      const customerPhone = String(body.customer_phone || '').trim().slice(0, 40);
      const paymentMethodRaw = String(body.payment_method || 'FedaPay').trim().slice(0, 60);
      const couponCode = String(body.coupon_code || '').trim().slice(0, 40);
      const rawItems = Array.isArray(body.items) ? (body.items as RequestedOrderItem[]) : [];

      if (!customerName || !customerEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customerEmail)) {
        return res.status(400).json({ error: 'Veuillez renseigner un nom et une adresse email valides.' });
      }
      if (rawItems.length === 0) {
        return res.status(400).json({ error: 'Votre panier est vide.' });
      }

      const [products, categories] = await Promise.all([
        Db.list('products', { limit: 2000 }) as Promise<Product[]>,
        Db.list('categories', { limit: 2000 }) as Promise<Category[]>
      ]);

      const quote = computeOrderQuote(rawItems, products, categories, couponCode);
      if (quote.items.length === 0) {
        return res.status(400).json({ error: 'Aucun document valide trouvé dans votre panier.' });
      }

      const orderNumber = `WM-${new Date().getFullYear()}-${crypto.randomInt(1000, 10000)}`;

      if (quote.total <= 0) {
        const freeOrder = await Db.create('orders', {
          order_number: orderNumber,
          customer_name: customerName,
          customer_email: customerEmail,
          customer_phone: customerPhone,
          items: quote.serializedItems,
          subtotal: quote.subtotal,
          discount: quote.discount,
          tax: quote.tax,
          total: 0,
          coupon_code: quote.couponCode,
          payment_method: 'Gratuit',
          payment_ref: `FREE-${orderNumber}`,
          status: 'payée'
        });
        await notifyAdminOrderPaid(freeOrder, true);
        return res.status(201).json({
          ok: true,
          free: true,
          order_id: freeOrder.id,
          order_number: freeOrder.order_number,
          total: 0
        });
      }

      const secretKey = getFedaPaySecretKey();
      if (!secretKey) {
        return res.status(503).json({
          code: 'FEDAPAY_NOT_CONFIGURED',
          error: 'Le paiement en ligne FedaPay n’est pas encore configuré sur le serveur (clé FEDAPAY_SECRET_KEY manquante).'
        });
      }

      const mode = resolveFedaPayMode(secretKey);
      const allowedMethods = new Set(['Mobile Money', 'Fedapay', 'FedaPay', 'Carte bancaire']);
      const paymentMethod = allowedMethods.has(paymentMethodRaw) ? paymentMethodRaw : 'FedaPay';

      const order = await Db.create('orders', {
        order_number: orderNumber,
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        items: quote.serializedItems,
        subtotal: quote.subtotal,
        discount: quote.discount,
        tax: quote.tax,
        total: quote.total,
        coupon_code: quote.couponCode,
        payment_method: paymentMethod,
        payment_ref: '',
        status: 'en attente'
      });

      const origin = resolveSafeOrigin(req);
      const callbackUrl = `${origin}/confirmation?type=order&order_id=${encodeURIComponent(order.id)}&num=${encodeURIComponent(order.order_number)}&total=${quote.total}`;
      const { firstname, lastname } = splitCustomerName(customerName);
      const phoneObj = normalizePhoneNumber(customerPhone);

      const customerPayload: Record<string, any> = {
        firstname,
        lastname,
        email: customerEmail
      };
      if (phoneObj) {
        customerPayload.phone_number = phoneObj;
      }

      try {
        const txResp = await fedaPayRequest('POST', '/transactions', secretKey, mode, {
          description: `Commande ${order.order_number} — WEMANTCHE REDACTION (${quote.items.length} article${quote.items.length > 1 ? 's' : ''})`,
          amount: quote.total,
          currency: { iso: 'XOF' },
          callback_url: callbackUrl,
          custom_metadata: {
            order_id: order.id,
            order_number: order.order_number
          },
          customer: customerPayload
        });

        const txObj = extractTxObject(txResp);
        const txId = String(txObj?.id || '').trim();
        if (!txId) {
          throw new Error('Identifiant de transaction FedaPay manquant.');
        }

        const tokenResp = await fedaPayRequest(
          'POST',
          `/transactions/${encodeURIComponent(txId)}/token`,
          secretKey,
          mode,
          {}
        );
        const paymentUrl = String(tokenResp?.url || txObj?.payment_url || '').trim();
        if (!paymentUrl || !/^https?:\/\//i.test(paymentUrl)) {
          throw new Error('Lien de paiement FedaPay indisponible.');
        }

        await Db.update('orders', order.id, { payment_ref: txId });

        return res.status(201).json({
          ok: true,
          free: false,
          mode,
          order_id: order.id,
          order_number: order.order_number,
          total: quote.total,
          tx_id: txId,
          payment_url: paymentUrl
        });
      } catch (apiErr: any) {
        await Db.update('orders', order.id, { status: 'annulée' }).catch(() => undefined);
        console.error('[FedaPay create-transaction] API error:', apiErr?.message || apiErr);
        return res.status(502).json({
          error: apiErr?.message || 'Impossible d’initialiser le paiement auprès de FedaPay.'
        });
      }
    } catch (err) {
      console.error('[FedaPay create-transaction] Server error:', err);
      return res.status(500).json({ error: 'Erreur serveur lors de la création du paiement.' });
    }
  });

  app.post('/api/fedapay/verify', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const orderId = String(body.order_id || '').trim();
      const requestedTxId = String(body.tx_id || '').trim();

      let order: Record<string, any> | null = null;
      if (orderId) {
        order = await Db.get('orders', orderId);
      } else if (requestedTxId) {
        const matches = await Db.list('orders', { filters: { payment_ref: requestedTxId }, limit: 5 });
        order = matches[0] || null;
      }

      if (!order) {
        return res.status(404).json({ error: 'Commande introuvable.' });
      }

      if (Number(order.total || 0) <= 0 && order.status === 'payée') {
        return res.json({
          ok: true,
          verified: true,
          status: 'approved',
          order_status: 'payée',
          order_id: order.id,
          order_number: order.order_number,
          total: 0
        });
      }

      // Always prefer the server-stored payment_ref over client-supplied tx_id
      const txId = String(order.payment_ref || requestedTxId || '').trim();
      if (!txId) {
        return res.status(400).json({ error: 'Aucune référence de transaction FedaPay associée à cette commande.' });
      }

      const secretKey = getFedaPaySecretKey();
      if (!secretKey) {
        return res.status(503).json({
          code: 'FEDAPAY_NOT_CONFIGURED',
          error: 'Le paiement FedaPay n’est pas configuré sur le serveur.'
        });
      }

      const mode = resolveFedaPayMode(secretKey);
      const txResp = await fedaPayRequest('GET', `/transactions/${encodeURIComponent(txId)}`, secretKey, mode);
      const txObj = extractTxObject(txResp);
      if (!txObj) {
        return res.status(502).json({ error: 'Réponse FedaPay invalide lors de la vérification.' });
      }

      const metaOrderId = String(txObj?.custom_metadata?.order_id || '').trim();
      if (metaOrderId && metaOrderId !== String(order.id)) {
        return res.status(403).json({ error: 'Cette transaction ne correspond pas à la commande demandée.' });
      }
      if (!order.payment_ref && !metaOrderId) {
        return res.status(403).json({ error: 'Référence de transaction non vérifiable pour cette commande.' });
      }

      const applied = await applyVerifiedTransactionToOrder(order, txObj, txId);
      if (applied.amountMismatch) {
        return res.status(400).json({
          ok: false,
          verified: false,
          status: applied.txStatus,
          order_status: applied.orderStatus,
          order_id: order.id,
          order_number: order.order_number,
          total: Number(order.total || 0),
          error: 'Le montant payé ne correspond pas au total de la commande.'
        });
      }

      return res.json({
        ok: true,
        verified: applied.orderStatus === 'payée',
        status: applied.txStatus,
        order_status: applied.orderStatus,
        order_id: order.id,
        order_number: order.order_number,
        total: Number(order.total || 0),
        tx_id: txId
      });
    } catch (err: any) {
      console.error('[FedaPay verify] Error:', err?.message || err);
      return res.status(502).json({ error: 'Impossible de vérifier le paiement auprès de FedaPay pour le moment.' });
    }
  });
}

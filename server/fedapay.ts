import crypto from 'node:crypto';
import express, { type Express, type Request, type Response } from 'express';
import {
  findDefaultDeadlineIndex,
  formatDeadlineLabel,
  normalizeActiveDeadlines,
  SITE_DEADLINES,
  SITE_DOC_TYPES
} from '../src/data/configuratorData.ts';
import {
  buildSectionsSnapshot,
  calculateDynamicQuote,
  parseDocTypeConfigsMap,
  resolveDocTypeConfig,
  type QuestionnaireAnswers
} from '../src/lib/customConfig.ts';
import { parseCatalogOrderItems } from '../src/lib/catalogDownloads.ts';
import { computeOrderQuote, type RequestedOrderItem } from '../src/lib/pricing.ts';
import type { Category, Deadline, DocType, DocTypeConfigRecord, Product, SettingItem } from '../src/types.ts';
import { resolveAuthenticatedUser } from './authRoutes.ts';
import { Db } from './db.ts';
import {
  sendCatalogOrderConfirmationEmail,
  sendCustomOrderConfirmationEmail,
  sendNewOrderAdminEmail,
} from './mailer.ts';

type FedaPayMode = 'sandbox' | 'live';

function getFedaPaySecretKey(): string {
  return String(process.env.FEDAPAY_SECRET_KEY || '').trim();
}

function getFedaPayWebhookSecret(): string {
  const val = String(process.env.FEDAPAY_WEBHOOK_SECRET || '').trim();
  // A FedaPay webhook signing secret starts with wh_...; ignore if a URL was pasted by mistake.
  if (!val || /^https?:\/\//i.test(val)) {
    return '';
  }
  return val;
}

function detectFedaPayEnvMismatch(secretKey = getFedaPaySecretKey()): string | null {
  if (!secretKey) return null;
  const envMode = String(process.env.FEDAPAY_ENV || '').trim().toLowerCase();
  if ((envMode === 'sandbox' || envMode === 'test') && secretKey.startsWith('sk_live_')) {
    return 'Configuration FedaPay incohérente : FEDAPAY_ENV=sandbox alors que FEDAPAY_SECRET_KEY commence par sk_live_ (production). Utilisez une clé sk_sandbox_... pour tester, ou mettez FEDAPAY_ENV=live.';
  }
  if ((envMode === 'live' || envMode === 'production') && secretKey.startsWith('sk_sandbox_')) {
    return 'Configuration FedaPay incohérente : FEDAPAY_ENV=live alors que FEDAPAY_SECRET_KEY commence par sk_sandbox_ (test). Utilisez une clé sk_live_... en production, ou mettez FEDAPAY_ENV=sandbox.';
  }
  return null;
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
    const totalLabel = isFree ? 'Gratuit' : formatXof(Number(order.total) || 0);
    const message = isFree
      ? `Commande gratuite ${orderNum} validée pour ${order.customer_name} (${order.customer_email}) — ${itemsArr.length} article(s).`
      : `Paiement FedaPay de ${totalLabel} confirmé pour ${order.customer_name} (${order.customer_email}) via ${order.payment_method || 'FedaPay'}.`;
    await Promise.allSettled([
      Db.create('notifications', {
        user_email: 'admin@wemantche.com',
        title: `Paiement confirmé — ${orderNum}`,
        message,
        link: '/admin',
        read: false,
        created_ts: nowTs
      }),
      sendNewOrderAdminEmail({
        orderNumber: orderNum,
        customerName: String(order.customer_name || ''),
        customerEmail: String(order.customer_email || ''),
        kind: 'catalog',
        amountLabel: totalLabel,
        summary: message,
      }),
    ]);
  } catch {
    // Non-blocking notification
  }
}

async function notifyAdminCustomOrderPaid(order: Record<string, any>): Promise<void> {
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
        n.title.toLowerCase().includes('sur mesure')
    );
    if (alreadyNotified) return;

    const nowTs = Math.floor(Date.now() / 1000);
    const totalLabel = formatXof(Number(order.estimated_price) || 0);
    const message = `${order.customer_name} (${order.customer_email}) — ${order.doc_type} (${order.pages} p.) · ${totalLabel} payé via ${order.payment_method || 'FedaPay'}.`;
    await Promise.allSettled([
      Db.create('notifications', {
        user_email: 'admin@wemantche.com',
        title: `Commande sur mesure payée — ${orderNum}`,
        message,
        link: '/admin',
        read: false,
        created_ts: nowTs
      }),
      sendNewOrderAdminEmail({
        orderNumber: orderNum,
        customerName: String(order.customer_name || ''),
        customerEmail: String(order.customer_email || ''),
        kind: 'custom',
        amountLabel: totalLabel,
        summary: message,
      }),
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
    const flattenErrors = (node: unknown): string[] => {
      if (Array.isArray(node)) return node.flatMap(flattenErrors);
      if (node && typeof node === 'object') return Object.values(node).flatMap(flattenErrors);
      const s = String(node || '').trim();
      return s ? [s] : [];
    };
    const baseMsg = String(json?.message || '').trim();
    const errParts = json?.errors ? Array.from(new Set(flattenErrors(json.errors))) : [];
    const msg =
      (baseMsg && errParts.length ? `${baseMsg} — ${errParts.join(', ')}` : baseMsg || errParts.join(', ')) ||
      `Erreur API FedaPay (${resp.status})`;
    const err = new Error(msg);
    (err as any).statusCode = resp.status;
    throw err;
  }

  return json;
}

async function createFedaPayTransactionWithFallback(
  secretKey: string,
  mode: FedaPayMode,
  txBody: Record<string, any>
): Promise<any> {
  try {
    return await fedaPayRequest('POST', '/transactions', secretKey, mode, txBody);
  } catch (err: any) {
    const code = Number(err?.statusCode || 0);
    if (txBody?.customer?.phone_number && code >= 400 && code < 500 && code !== 401 && code !== 403) {
      const { phone_number: _omitted, ...restCustomer } = txBody.customer;
      return await fedaPayRequest('POST', '/transactions', secretKey, mode, {
        ...txBody,
        customer: restCustomer
      });
    }
    throw err;
  }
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
    const mergedOrder = { ...order, ...patch };
    await notifyAdminOrderPaid(mergedOrder, false);
    sendCatalogOrderConfirmationEmail({ order: mergedOrder, isFree: false }).catch(() => undefined);
  }

  return { txStatus, orderStatus: nextOrderStatus, amountMismatch };
}

async function applyVerifiedTransactionToCustomOrder(
  order: Record<string, any>,
  tx: Record<string, any>,
  txId: string
): Promise<{ txStatus: string; orderStatus: string; customStatus: string; amountMismatch: boolean }> {
  const txStatus = String(tx.status || '').toLowerCase();
  const txAmount = Number(tx.amount ?? 0);
  const expectedTotal = Math.max(0, Number(order.estimated_price || 0));
  const amountMismatch = expectedTotal > 0 && txAmount < expectedTotal;

  let nextPaymentStatus = String(order.payment_status || 'en attente');
  let nextCustomStatus = String(order.status || 'en attente de paiement');
  const wasPaid = order.payment_status === 'payée';

  if (!amountMismatch && (txStatus === 'approved' || txStatus === 'transferred')) {
    nextPaymentStatus = 'payée';
    if (!order.status || order.status === 'en attente de paiement' || order.status === 'annulée') {
      nextCustomStatus = 'reçue';
    }
  } else if (txStatus === 'canceled' || txStatus === 'declined' || txStatus === 'refunded') {
    if (!wasPaid) {
      nextPaymentStatus = txStatus === 'refunded' ? 'remboursée' : 'annulée';
      nextCustomStatus = 'annulée';
    }
  }

  const patch: Record<string, any> = {};
  if (txId && order.payment_ref !== txId) patch.payment_ref = txId;
  if (nextPaymentStatus !== order.payment_status) patch.payment_status = nextPaymentStatus;
  if (nextCustomStatus !== order.status) patch.status = nextCustomStatus;

  const existingHistory = Array.isArray(order.status_history) ? [...order.status_history] : [];
  let historyChanged = false;
  if (nextPaymentStatus === 'payée' && !wasPaid) {
    existingHistory.push({ status: 'paiement confirmé', at: Date.now(), by: 'fedapay' });
    historyChanged = true;
  }
  if (nextCustomStatus !== order.status) {
    existingHistory.push({ status: nextCustomStatus, at: Date.now(), by: 'fedapay' });
    historyChanged = true;
  }
  if (historyChanged) {
    patch.status_history = existingHistory;
  }

  if (Object.keys(patch).length > 0) {
    await Db.update('custom_orders', order.id, patch);
  }

  if (nextPaymentStatus === 'payée' && !wasPaid) {
    const mergedOrder = { ...order, ...patch };
    await notifyAdminCustomOrderPaid(mergedOrder);
    sendCustomOrderConfirmationEmail({ order: mergedOrder }).catch(() => undefined);
  }

  return {
    txStatus,
    orderStatus: nextPaymentStatus,
    customStatus: nextCustomStatus,
    amountMismatch
  };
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
      const metaKind = String(verifiedTx?.custom_metadata?.order_kind || eventEntity?.custom_metadata?.order_kind || '').trim();

      let targetKind: 'catalog' | 'custom' = metaKind === 'custom' ? 'custom' : 'catalog';
      let order: Record<string, any> | null = null;

      if (targetKind === 'custom') {
        if (resolvedOrderId) order = await Db.get('custom_orders', resolvedOrderId);
        if (!order && txId) {
          const matches = await Db.list('custom_orders', { filters: { payment_ref: txId }, limit: 5 });
          order = matches[0] || null;
        }
      } else {
        if (resolvedOrderId) order = await Db.get('orders', resolvedOrderId);
        if (!order && txId) {
          const matches = await Db.list('orders', { filters: { payment_ref: txId }, limit: 5 });
          order = matches[0] || null;
        }
        if (!order) {
          if (resolvedOrderId) order = await Db.get('custom_orders', resolvedOrderId);
          if (!order && txId) {
            const matches = await Db.list('custom_orders', { filters: { payment_ref: txId }, limit: 5 });
            order = matches[0] || null;
          }
          if (order) targetKind = 'custom';
        }
      }

      if (!order) {
        return res.status(200).json({ received: true, matched: false });
      }

      if (targetKind === 'custom') {
        await applyVerifiedTransactionToCustomOrder(order, verifiedTx, txId || String(order.payment_ref || ''));
      } else {
        await applyVerifiedTransactionToOrder(order, verifiedTx, txId || String(order.payment_ref || ''));
      }
      return res.status(200).json({ received: true, matched: true, order_kind: targetKind });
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
    const mismatch = detectFedaPayEnvMismatch(secretKey);
    const mode = resolveFedaPayMode(secretKey);
    return res.json({
      configured: Boolean(secretKey) && !mismatch,
      mode,
      ...(mismatch ? { code: 'FEDAPAY_ENV_MISMATCH', warning: mismatch } : {})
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

      const auth = await resolveAuthenticatedUser(req).catch(() => null);
      const emailsToCheck = Array.from(
        new Set(
          [customerEmail.toLowerCase(), String(auth?.user?.email || '').trim().toLowerCase()].filter(Boolean)
        )
      );
      const purchasedIds = new Set<string>();
      for (const email of emailsToCheck) {
        const pastOrders = await Db.list('orders', { filters: { customer_email: email }, limit: 1000 });
        for (const ord of pastOrders) {
          if (!ord || ord.deleted || ord.status !== 'payée') continue;
          for (const item of parseCatalogOrderItems(ord.items)) {
            if (item.id) purchasedIds.add(item.id);
          }
        }
      }
      const alreadyOwned = quote.items.filter(item => purchasedIds.has(item.id));
      if (alreadyOwned.length > 0) {
        const titles = alreadyOwned.map(i => `« ${i.title} »`).join(', ');
        return res.status(409).json({
          code: 'ALREADY_PURCHASED',
          product_ids: alreadyOwned.map(i => i.id),
          error:
            alreadyOwned.length === 1
              ? `Vous avez déjà acheté le document ${titles}. Vous pouvez le télécharger directement depuis votre espace client.`
              : `Vous avez déjà acheté ces documents : ${titles}. Vous pouvez les télécharger directement depuis votre espace client.`
        });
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
        sendCatalogOrderConfirmationEmail({ order: freeOrder, isFree: true }).catch(() => undefined);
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
      const envMismatch = detectFedaPayEnvMismatch(secretKey);
      if (envMismatch) {
        return res.status(503).json({
          code: 'FEDAPAY_ENV_MISMATCH',
          error: envMismatch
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
        const txResp = await createFedaPayTransactionWithFallback(secretKey, mode, {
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

  app.post('/api/fedapay/create-custom-transaction', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const existingOrderId = String(body.existing_order_id || '').trim();
      const customerName = String(body.customer_name || '').trim().slice(0, 120);
      const customerEmail = String(body.customer_email || '').trim().slice(0, 160);
      const customerPhone = String(body.phone || '').trim().slice(0, 40);
      const city = String(body.city || '').trim().slice(0, 120);
      const preferredContact = String(body.preferred_contact || '').trim().slice(0, 60);
      const docTypeId = String(body.doc_type_id || '').trim();
      const deadlineId = String(body.deadline_id || '').trim();
      const subject = String(body.subject || '').trim().slice(0, 300);
      const level = String(body.level || 'Licence').trim().slice(0, 80);
      const language = String(body.language || 'Français').trim().slice(0, 40);
      const format = String(body.format || 'PDF + Word').trim().slice(0, 80);
      const instructions = String(body.instructions || '').trim().slice(0, 65000);
      const answers: QuestionnaireAnswers =
        body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers)
          ? (body.answers as QuestionnaireAnswers)
          : {};
      const phone = customerPhone;
      const rawRefFiles: unknown[] = Array.isArray(body.reference_files) ? body.reference_files.slice(0, 10) : [];
      const referenceFiles = rawRefFiles
        .map((item: unknown) => {
          if (!item || typeof item !== 'object') return null;
          const obj = item as Record<string, unknown>;
          const fileData = String(obj.file_data || '').trim();
          if (!/^\/uploads\/orders\/files\/[a-zA-Z0-9._-]+$/.test(fileData)) return null;
          const fileName = String(obj.file_name || 'document').trim().slice(0, 180) || 'document';
          const fileExt = String(obj.file_ext || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10);
          const fileSize = Math.max(0, Math.min(20 * 1024 * 1024, Math.round(Number(obj.file_size) || 0)));
          return { file_data: fileData, file_name: fileName, file_ext: fileExt, file_size: fileSize };
        })
        .filter((f): f is { file_data: string; file_name: string; file_ext: string; file_size: number } => Boolean(f));
      const extras: string[] = Array.isArray(body.extras)
        ? body.extras.map((x: unknown) => String(x || '').trim()).filter((x: string): x is string => Boolean(x))
        : [];
      const paymentMethodRaw = String(body.payment_method || 'FedaPay').trim().slice(0, 60);
      const allowedMethods = new Set(['Mobile Money', 'Fedapay', 'FedaPay', 'Carte bancaire']);
      const paymentMethod = allowedMethods.has(paymentMethodRaw) ? paymentMethodRaw : 'FedaPay';

      const secretKey = getFedaPaySecretKey();
      if (!secretKey) {
        return res.status(503).json({
          code: 'FEDAPAY_NOT_CONFIGURED',
          error: 'Le paiement en ligne FedaPay n’est pas encore configuré sur le serveur (clé FEDAPAY_SECRET_KEY manquante).'
        });
      }
      const envMismatch = detectFedaPayEnvMismatch(secretKey);
      if (envMismatch) {
        return res.status(503).json({
          code: 'FEDAPAY_ENV_MISMATCH',
          error: envMismatch
        });
      }

      let order: Record<string, any> | null = null;
      let totalAmount = 0;

      if (existingOrderId) {
        const existing = await Db.get('custom_orders', existingOrderId);
        if (!existing) {
          return res.status(404).json({ error: 'Commande sur mesure introuvable.' });
        }
        if (existing.payment_status === 'payée') {
          return res.status(400).json({ error: 'Cette commande sur mesure a déjà été payée.' });
        }
        order = existing;
        totalAmount = Math.max(0, Number(existing.estimated_price || 0));
        await Db.update('custom_orders', existing.id, {
          payment_method: paymentMethod,
          payment_status: 'en attente',
          status: 'en attente de paiement'
        });
      } else {
        if (!customerName || !customerEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customerEmail) || !phone) {
          return res.status(400).json({ error: 'Veuillez renseigner votre nom, email et téléphone.' });
        }
        if (!instructions || !docTypeId) {
          return res.status(400).json({ error: 'Veuillez compléter les informations du document sur mesure.' });
        }

        const [dbDocTypes, dbDocTypeConfigs, dbDeadlines, dbSettings] = await Promise.all([
          Db.list('doc_types', { limit: 500 }) as Promise<DocType[]>,
          Db.list('doc_type_configs', { limit: 500 }).catch(() => []) as Promise<DocTypeConfigRecord[]>,
          Db.list('deadlines', { limit: 500 }) as Promise<Deadline[]>,
          Db.list('settings', { limit: 2000 }) as Promise<SettingItem[]>
        ]);
        const docTypesPool = dbDocTypes.length ? dbDocTypes : SITE_DOC_TYPES;
        const deadlinesPool = normalizeActiveDeadlines(dbDeadlines);

        const docType = docTypesPool.find(d => !d.deleted && d.active !== false && d.id === docTypeId);
        if (!docType) {
          return res.status(400).json({ error: 'Type de document invalide.' });
        }

        const docConfigsMap = parseDocTypeConfigsMap(dbSettings, dbDocTypeConfigs);
        const docConfig = resolveDocTypeConfig(docType.id, docConfigsMap, docType.name);
        const finalSubject = subject || (docConfig.showSubjectField === false ? docType.name : '');
        if (!finalSubject) {
          return res.status(400).json({ error: 'Veuillez renseigner le sujet ou l’intitulé du document.' });
        }

        const defaultDl = deadlinesPool[findDefaultDeadlineIndex(deadlinesPool)] || SITE_DEADLINES[1];
        const deadline =
          deadlinesPool.find(d => d.id === deadlineId) ||
          SITE_DEADLINES.find(d => d.id === deadlineId) ||
          defaultDl ||
          { id: 'dl-standard', label: 'Standard', fee_percent: 0, fee_fixed: 0, sort_order: 2, active: true };

        const minPages = Math.max(1, Number(docType.min_pages) || 1);
        const maxPages = Math.max(minPages, Number(docType.max_pages) || 150);
        const requestedPages = Number(body.pages) || minPages;
        const clampedPages =
          docConfig.showPageCount === false
            ? minPages
            : Math.min(maxPages, Math.max(minPages, Math.round(requestedPages)));

        const validExtrasMap = new Map(docConfig.extras.map(ex => [ex.label, ex]));
        const validExtras = Array.from(new Set(extras.filter(lbl => validExtrasMap.has(lbl))));

        const quote = calculateDynamicQuote(
          docType,
          clampedPages,
          deadline,
          validExtras,
          docConfig,
          answers
        );
        if (!quote || quote.total <= 0) {
          return res.status(400).json({ error: 'Montant de commande sur mesure invalide.' });
        }

        const computedSections = buildSectionsSnapshot(docConfig, answers);
        const sectionsSnapshot =
          computedSections.length > 0
            ? computedSections
            : Array.isArray(body.sections_snapshot)
              ? body.sections_snapshot
              : [];

        totalAmount = quote.total;
        const orderNumber = `WM-SM-${new Date().getFullYear()}-${crypto.randomInt(1000, 10000)}`;
        order = await Db.create('custom_orders', {
          order_number: orderNumber,
          customer_name: customerName,
          customer_email: customerEmail,
          phone,
          doc_type_id: docType.id,
          doc_type: docType.name,
          subject: finalSubject,
          level,
          language,
          pages: clampedPages,
          deadline_id: String((deadline as any).id || deadlineId || 'dl-standard'),
          deadline: formatDeadlineLabel(docType, deadline),
          format,
          options: validExtras,
          instructions,
          city,
          preferred_contact: preferredContact,
          indicative_quote: Boolean(docConfig.indicativeQuote),
          answers,
          sections_snapshot: sectionsSnapshot,
          applied_rules: quote.appliedRules,
          status_history: [{ status: 'en attente de paiement', at: Date.now(), by: customerEmail }],
          estimated_price: totalAmount,
          status: 'en attente de paiement',
          payment_status: 'en attente',
          payment_method: paymentMethod,
          payment_ref: '',
          assigned_to: ''
        });

        if (order && referenceFiles.length > 0) {
          for (const rf of referenceFiles) {
            await Db.create('order_files', {
              order_id: order.id,
              order_kind: 'custom_ref',
              file_name: rf.file_name,
              file_ext: rf.file_ext,
              file_size: rf.file_size,
              file_data: rf.file_data,
              version: 1,
              is_current: true,
              downloads_used: 0,
              uploaded_by: customerEmail,
              uploaded_at: Date.now()
            }).catch(() => undefined);
          }
        }
      }

      if (!order) {
        return res.status(500).json({ error: 'Impossible de créer la commande sur mesure.' });
      }

      const mode = resolveFedaPayMode(secretKey);
      const origin = resolveSafeOrigin(req);
      const callbackUrl = `${origin}/confirmation?type=custom&order_id=${encodeURIComponent(order.id)}&num=${encodeURIComponent(order.order_number)}&total=${totalAmount}`;
      const { firstname, lastname } = splitCustomerName(String(order.customer_name || customerName));
      const phoneObj = normalizePhoneNumber(String(order.phone || phone));

      const customerPayload: Record<string, any> = {
        firstname,
        lastname,
        email: String(order.customer_email || customerEmail)
      };
      if (phoneObj) {
        customerPayload.phone_number = phoneObj;
      }

      try {
        const txResp = await createFedaPayTransactionWithFallback(secretKey, mode, {
          description: `Commande sur mesure ${order.order_number} — ${order.doc_type} (${order.pages} p.)`,
          amount: totalAmount,
          currency: { iso: 'XOF' },
          callback_url: callbackUrl,
          custom_metadata: {
            order_id: order.id,
            order_number: order.order_number,
            order_kind: 'custom'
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

        await Db.update('custom_orders', order.id, { payment_ref: txId });

        return res.status(201).json({
          ok: true,
          free: false,
          mode,
          order_kind: 'custom',
          order_id: order.id,
          order_number: order.order_number,
          total: totalAmount,
          tx_id: txId,
          payment_url: paymentUrl
        });
      } catch (apiErr: any) {
        await Db.update('custom_orders', order.id, { status: 'annulée', payment_status: 'annulée' }).catch(() => undefined);
        console.error('[FedaPay create-custom-transaction] API error:', apiErr?.message || apiErr);
        return res.status(502).json({
          error: apiErr?.message || 'Impossible d’initialiser le paiement auprès de FedaPay.'
        });
      }
    } catch (err) {
      console.error('[FedaPay create-custom-transaction] Server error:', err);
      return res.status(500).json({ error: 'Erreur serveur lors de la création du paiement sur mesure.' });
    }
  });

  app.post('/api/fedapay/verify', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const orderId = String(body.order_id || '').trim();
      const requestedTxId = String(body.tx_id || '').trim();
      const requestedKind = body.order_kind === 'custom' ? 'custom' : body.order_kind === 'catalog' ? 'catalog' : '';

      let targetKind: 'catalog' | 'custom' = requestedKind === 'custom' ? 'custom' : 'catalog';
      let order: Record<string, any> | null = null;

      if (requestedKind === 'custom') {
        if (orderId) order = await Db.get('custom_orders', orderId);
        else if (requestedTxId) {
          const matches = await Db.list('custom_orders', { filters: { payment_ref: requestedTxId }, limit: 5 });
          order = matches[0] || null;
        }
      } else {
        if (orderId) order = await Db.get('orders', orderId);
        else if (requestedTxId) {
          const matches = await Db.list('orders', { filters: { payment_ref: requestedTxId }, limit: 5 });
          order = matches[0] || null;
        }
        if (!order && requestedKind === '') {
          if (orderId) order = await Db.get('custom_orders', orderId);
          else if (requestedTxId) {
            const matches = await Db.list('custom_orders', { filters: { payment_ref: requestedTxId }, limit: 5 });
            order = matches[0] || null;
          }
          if (order) targetKind = 'custom';
        }
      }

      if (!order) {
        return res.status(404).json({ error: 'Commande introuvable.' });
      }

      const expectedTotal = targetKind === 'custom' ? Number(order.estimated_price || 0) : Number(order.total || 0);
      const isAlreadyFreePaid =
        targetKind === 'catalog' && expectedTotal <= 0 && order.status === 'payée';
      if (isAlreadyFreePaid) {
        return res.json({
          ok: true,
          verified: true,
          order_kind: 'catalog',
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
      const envMismatch = detectFedaPayEnvMismatch(secretKey);
      if (envMismatch) {
        return res.status(503).json({
          code: 'FEDAPAY_ENV_MISMATCH',
          error: envMismatch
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

      if (targetKind === 'custom') {
        const applied = await applyVerifiedTransactionToCustomOrder(order, txObj, txId);
        if (applied.amountMismatch) {
          return res.status(400).json({
            ok: false,
            verified: false,
            order_kind: 'custom',
            status: applied.txStatus,
            order_status: applied.orderStatus,
            custom_status: applied.customStatus,
            order_id: order.id,
            order_number: order.order_number,
            total: expectedTotal,
            error: 'Le montant payé ne correspond pas au total de la commande.'
          });
        }
        return res.json({
          ok: true,
          verified: applied.orderStatus === 'payée',
          order_kind: 'custom',
          status: applied.txStatus,
          order_status: applied.orderStatus,
          custom_status: applied.customStatus,
          order_id: order.id,
          order_number: order.order_number,
          total: expectedTotal,
          tx_id: txId
        });
      }

      const applied = await applyVerifiedTransactionToOrder(order, txObj, txId);
      if (applied.amountMismatch) {
        return res.status(400).json({
          ok: false,
          verified: false,
          order_kind: 'catalog',
          status: applied.txStatus,
          order_status: applied.orderStatus,
          order_id: order.id,
          order_number: order.order_number,
          total: expectedTotal,
          error: 'Le montant payé ne correspond pas au total de la commande.'
        });
      }

      return res.json({
        ok: true,
        verified: applied.orderStatus === 'payée',
        order_kind: 'catalog',
        status: applied.txStatus,
        order_status: applied.orderStatus,
        order_id: order.id,
        order_number: order.order_number,
        total: expectedTotal,
        tx_id: txId
      });
    } catch (err: any) {
      console.error('[FedaPay verify] Error:', err?.message || err);
      return res.status(502).json({ error: 'Impossible de vérifier le paiement auprès de FedaPay pour le moment.' });
    }
  });
}

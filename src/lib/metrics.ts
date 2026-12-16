import type {
  Category,
  CustomOrder,
  Deadline,
  DocType,
  Message,
  NotificationItem,
  Order,
  OrderFile,
  Product,
  Review,
  SiteVisit,
  User
} from '../types';

export interface ExtraOptionSpec {
  key: string;
  label: string;
  price: number;
  icon?: string;
}

export interface ConfiguratorQuote {
  base: number;
  pagesFee: number;
  deadlineFee: number;
  extrasFee: number;
  total: number;
}

export function calculateConfiguratorQuote(
  docType: Pick<DocType, 'fixed_price' | 'page_threshold' | 'extra_page_fee'> | null | undefined,
  pages: number,
  deadline: Pick<Deadline, 'fee_percent' | 'fee_fixed'> | null | undefined,
  selectedExtraLabels: string[],
  extrasCatalog: readonly ExtraOptionSpec[]
): ConfiguratorQuote | null {
  if (!docType) return null;
  const base = Math.max(0, Number(docType.fixed_price) || 0);
  const threshold = Number(docType.page_threshold) || 0;
  const extraPageFee = Number(docType.extra_page_fee) || 0;
  const pagesFee = threshold > 0 && pages > threshold ? (pages - threshold) * extraPageFee : 0;
  const pct = Number(deadline?.fee_percent) || 0;
  const fixed = Number(deadline?.fee_fixed) || 0;
  const deadlineFee = Math.round((base + pagesFee) * (pct / 100)) + fixed;
  const extrasFee = extrasCatalog
    .filter(e => selectedExtraLabels.includes(e.label))
    .reduce((sum, e) => sum + (Number(e.price) || 0), 0);
  const total = Math.round((base + pagesFee + deadlineFee + extrasFee) / 500) * 500;
  return { base, pagesFee, deadlineFee, extrasFee, total };
}

export function computeProductReviewStats(
  reviews: readonly Review[],
  productId: string
): { rating: number; reviews_count: number } {
  const approved = reviews.filter(r => !r.deleted && r.approved && r.product_id === productId);
  if (!approved.length) {
    return { rating: 0, reviews_count: 0 };
  }
  const totalRating = approved.reduce((sum, r) => sum + (Number(r.rating) || 0), 0);
  const avg = Math.round((totalRating / approved.length) * 10) / 10;
  return { rating: avg, reviews_count: approved.length };
}

export function getClientDownloadCount(
  user: Pick<User, 'email' | 'downloads_count'>,
  orders: readonly Order[],
  customOrders: readonly CustomOrder[],
  orderFiles: readonly OrderFile[]
): number {
  const emailLower = (user.email || '').toLowerCase();
  const ids = new Set(
    [
      ...orders.filter(o => !o.deleted && (o.customer_email || '').toLowerCase() === emailLower),
      ...customOrders.filter(o => !o.deleted && (o.customer_email || '').toLowerCase() === emailLower)
    ].map(o => o.id)
  );
  const deliveredFileDownloads = orderFiles
    .filter(f => !f.deleted && f.order_kind !== 'custom_ref' && ids.has(f.order_id))
    .reduce((sum, f) => sum + (Number(f.downloads_used) || 0), 0);
  const trackedUserDownloads = Number(user.downloads_count) || 0;
  return Math.max(deliveredFileDownloads, trackedUserDownloads);
}

export type NormalizedPaymentStatus = 'payée' | 'en attente' | 'annulée' | 'remboursée';

export function isCustomOrderPaid(
  order: Pick<CustomOrder, 'status' | 'payment_status' | 'deleted'>
): boolean {
  if (order.deleted) return false;
  const ps = (order.payment_status || '').trim().toLowerCase();
  const st = (order.status || '').trim().toLowerCase();
  if (st === 'en attente de paiement') return false;
  if (ps) {
    return ps === 'payée';
  }
  return st !== 'annulée' && st !== '';
}

export function getCustomOrderPaymentStatus(
  order: Pick<CustomOrder, 'status' | 'payment_status'>
): NormalizedPaymentStatus {
  const ps = (order.payment_status || '').trim().toLowerCase();
  const st = (order.status || '').trim().toLowerCase();
  if (ps === 'payée') return 'payée';
  if (ps === 'remboursée') return 'remboursée';
  if (ps === 'annulée' || ps === 'échouée' || ps === 'canceled' || ps === 'declined') return 'annulée';
  if (ps === 'en attente' || ps === 'pending') return 'en attente';
  if (st === 'en attente de paiement') return 'en attente';
  if (st === 'annulée') return 'annulée';
  return 'payée';
}

export function getCatalogOrderPaymentStatus(
  order: Pick<Order, 'status'>
): NormalizedPaymentStatus {
  const st = (order.status || '').trim().toLowerCase();
  if (st === 'payée') return 'payée';
  if (st === 'remboursée') return 'remboursée';
  if (st === 'annulée') return 'annulée';
  return 'en attente';
}

export interface PaymentHistoryEntry {
  id: string;
  orderKind: 'catalog' | 'custom';
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  summary: string;
  amount: number;
  paymentMethod: string;
  paymentRef: string;
  paymentStatus: NormalizedPaymentStatus;
  workflowStatus: string;
  createdAt: number;
  catalogOrder?: Order;
  customOrder?: CustomOrder;
}

export interface PaymentHistorySummary {
  entries: PaymentHistoryEntry[];
  totalPaidAmount: number;
  paidCount: number;
  paidCatalogCount: number;
  paidCustomCount: number;
  pendingAmount: number;
  pendingCount: number;
  unpaidCustomCount: number;
  cancelledOrRefundedCount: number;
}

function summarizeOrderItems(rawItems: unknown): string {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return 'Commande catalogue';
  const titles: string[] = [];
  for (const entry of rawItems) {
    try {
      const obj = typeof entry === 'string' ? JSON.parse(entry) : entry;
      if (obj && typeof obj === 'object' && obj.title) {
        const qty = Math.max(1, Number(obj.qty) || 1);
        titles.push(qty > 1 ? `${qty}× ${String(obj.title)}` : String(obj.title));
      }
    } catch {
      if (typeof entry === 'string' && entry.trim()) titles.push(entry.trim());
    }
  }
  if (!titles.length) return 'Commande catalogue';
  if (titles.length === 1) return titles[0];
  return `${titles[0]} (+${titles.length - 1} autre${titles.length > 2 ? 's' : ''})`;
}

export function buildPaymentHistoryEntries(
  orders: readonly Order[],
  customOrders: readonly CustomOrder[]
): PaymentHistorySummary {
  const entries: PaymentHistoryEntry[] = [];

  for (const o of orders) {
    if (o.deleted) continue;
    const paymentStatus = getCatalogOrderPaymentStatus(o);
    entries.push({
      id: `catalog:${o.id}`,
      orderKind: 'catalog',
      orderNumber: o.order_number || o.id,
      customerName: o.customer_name || 'Client',
      customerEmail: o.customer_email || '',
      customerPhone: o.customer_phone || '',
      summary: summarizeOrderItems(o.items),
      amount: Math.max(0, Number(o.total) || 0),
      paymentMethod: o.payment_method || 'FedaPay',
      paymentRef: o.payment_ref || '',
      paymentStatus,
      workflowStatus: o.status || 'en attente',
      createdAt: Number(o.created_at) || 0,
      catalogOrder: o,
    });
  }

  for (const co of customOrders) {
    if (co.deleted) continue;
    const paymentStatus = getCustomOrderPaymentStatus(co);
    const subj = (co.subject || '').trim();
    const doc = (co.doc_type || 'Sur mesure').trim();
    const summary = subj && subj.toLowerCase() !== doc.toLowerCase() ? `${doc} — ${subj}` : doc;
    entries.push({
      id: `custom:${co.id}`,
      orderKind: 'custom',
      orderNumber: co.order_number || co.id,
      customerName: co.customer_name || 'Client',
      customerEmail: co.customer_email || '',
      customerPhone: co.phone || '',
      summary,
      amount: Math.max(0, Number(co.estimated_price) || 0),
      paymentMethod: co.payment_method || 'FedaPay',
      paymentRef: co.payment_ref || '',
      paymentStatus,
      workflowStatus: co.status || 'en attente de paiement',
      createdAt: Number(co.created_at) || 0,
      customOrder: co,
    });
  }

  entries.sort((a, b) => b.createdAt - a.createdAt);

  let totalPaidAmount = 0;
  let paidCount = 0;
  let paidCatalogCount = 0;
  let paidCustomCount = 0;
  let pendingAmount = 0;
  let pendingCount = 0;
  let unpaidCustomCount = 0;
  let cancelledOrRefundedCount = 0;

  for (const e of entries) {
    if (e.paymentStatus === 'payée') {
      paidCount += 1;
      totalPaidAmount += e.amount;
      if (e.orderKind === 'catalog') paidCatalogCount += 1;
      else paidCustomCount += 1;
    } else if (e.paymentStatus === 'en attente') {
      pendingCount += 1;
      pendingAmount += e.amount;
      if (e.orderKind === 'custom') unpaidCustomCount += 1;
    } else {
      cancelledOrRefundedCount += 1;
      if (e.orderKind === 'custom') unpaidCustomCount += 1;
    }
  }

  return {
    entries,
    totalPaidAmount,
    paidCount,
    paidCatalogCount,
    paidCustomCount,
    pendingAmount,
    pendingCount,
    unpaidCustomCount,
    cancelledOrRefundedCount,
  };
}

export interface AdminSalesSeries {
  days: string[];
  sales: number[];
  hasSales: boolean;
  periodTotal: number;
}

export function computeSalesSeries(
  orders: readonly Order[],
  customOrders: readonly CustomOrder[],
  chartRange: '7j' | '30j',
  nowMs: number = Date.now()
): AdminSalesSeries {
  const paid = orders.filter(o => !o.deleted && o.status === 'payée');
  const deliveredCustom = customOrders.filter(
    o => isCustomOrderPaid(o) && (o.status === 'livrée' || o.status === 'terminée')
  );
  const numDays = chartRange === '30j' ? 14 : 7;
  const days: string[] = [];
  const sales: number[] = [];

  for (let i = numDays - 1; i >= 0; i--) {
    const d = new Date(nowMs);
    d.setDate(d.getDate() - i);
    const dayKey = d.toDateString();
    days.push(
      chartRange === '30j'
        ? d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })
        : d.toLocaleDateString('fr-FR', { weekday: 'short' })
    );
    const dayCatalog = paid
      .filter(o => o.created_at && new Date(o.created_at).toDateString() === dayKey)
      .reduce((s, o) => s + (o.total || 0), 0);
    const dayCustom = deliveredCustom
      .filter(o => o.created_at && new Date(o.created_at).toDateString() === dayKey)
      .reduce((s, o) => s + (o.estimated_price || 0), 0);
    sales.push(dayCatalog + dayCustom);
  }

  const periodTotal = sales.reduce((a, b) => a + b, 0);
  return { days, sales, hasSales: periodTotal > 0, periodTotal };
}

export interface AdminMetricsSummary {
  paidOrdersCount: number;
  pendingOrdersCount: number;
  totalRevenue: number;
  avgOrderValue: number;
  catalogDownloads: number;
  customDownloads: number;
  totalDownloads: number;
  hasDownloads: boolean;
  publishedProductsCount: number;
  pendingReviewsCount: number;
  pendingCustomCount: number;
  activeCustomCount: number;
  clientCount: number;
  newUsersCount: number;
  unreadAdminNotifs: number;
  unreadMessagesCount: number;
  categoryDownloads: Record<string, number>;
  topProducts: Product[];
}

export function computeAdminMetrics(
  params: {
    orders: readonly Order[];
    customOrders: readonly CustomOrder[];
    products: readonly Product[];
    categories: readonly Category[];
    users: readonly User[];
    reviews: readonly Review[];
    messages: readonly Message[];
    notifs: readonly NotificationItem[];
    orderFiles?: readonly OrderFile[];
  },
  nowMs: number = Date.now()
): AdminMetricsSummary {
  const { orders, customOrders, products, categories, users, reviews, messages, notifs, orderFiles = [] } = params;

  const activeOrders = orders.filter(o => !o.deleted);
  const activeCustom = customOrders.filter(o => isCustomOrderPaid(o));
  const activeProducts = products.filter(p => !p.deleted);
  const activeUsers = users.filter(u => !u.deleted);

  const paidOrders = activeOrders.filter(o => o.status === 'payée');
  const pendingOrdersCount = activeOrders.filter(o => o.status === 'en attente').length;

  const catalogRevenue = paidOrders.reduce((s, o) => s + (o.total || 0), 0);
  const deliveredCustom = activeCustom.filter(o => o.status === 'livrée' || o.status === 'terminée');
  const customRevenue = deliveredCustom.reduce((s, o) => s + (o.estimated_price || 0), 0);
  const totalRevenue = catalogRevenue + customRevenue;

  const revenueCount = paidOrders.length + deliveredCustom.length;
  const avgOrderValue = revenueCount ? Math.round(totalRevenue / revenueCount) : 0;
  const catalogDownloads = activeProducts.reduce((s, p) => s + (p.downloads || 0), 0);
  const customDownloads = orderFiles
    .filter(f => !f.deleted && f.order_kind !== 'custom_ref')
    .reduce((s, f) => s + (Number(f.downloads_used) || 0), 0);
  const totalDownloads = catalogDownloads + customDownloads;
  const hasDownloads = catalogDownloads > 0;
  const publishedProductsCount = activeProducts.filter(p => p.status === 'publié').length;
  const pendingReviewsCount = reviews.filter(r => !r.deleted && !r.approved).length;
  const pendingCustomCount = activeCustom.filter(o => o.status === 'reçue' || o.status === 'en analyse').length;
  const activeCustomCount = activeCustom.filter(o =>
    ['attribuée', 'en rédaction', 'en révision'].includes(o.status)
  ).length;

  const clientUsers = activeUsers.filter(u => u.role === 'client');
  const weekAgo = nowMs - 7 * 86400000;
  const newUsersCount = clientUsers.filter(u => (u.created_at || 0) >= weekAgo).length;
  const unreadAdminNotifs = notifs.filter(n => !n.deleted && !n.read).length;
  const unreadMessagesCount = messages.filter(m => !m.deleted && m.status === 'nouveau').length;

  const categoryDownloads: Record<string, number> = {};
  activeProducts.forEach(p => {
    const dl = p.downloads || 0;
    if (dl <= 0) return;
    const cat = categories.find(c => !c.deleted && c.slug === p.category);
    const name = cat ? cat.name : p.category;
    categoryDownloads[name] = (categoryDownloads[name] || 0) + dl;
  });

  const topProducts = [...activeProducts]
    .filter(p => (p.downloads || 0) > 0)
    .sort((a, b) => (b.downloads || 0) - (a.downloads || 0))
    .slice(0, 6);

  return {
    paidOrdersCount: paidOrders.length,
    pendingOrdersCount,
    totalRevenue,
    avgOrderValue,
    catalogDownloads,
    customDownloads,
    totalDownloads,
    hasDownloads,
    publishedProductsCount,
    pendingReviewsCount,
    pendingCustomCount,
    activeCustomCount,
    clientCount: clientUsers.length,
    newUsersCount,
    unreadAdminNotifs,
    unreadMessagesCount,
    categoryDownloads,
    topProducts
  };
}

export type TrafficRange = '24h' | '7j' | '30j' | 'all';

export interface CountryTrafficRow {
  country: string;
  country_code: string;
  flag: string;
  topCity: string;
  views: number;
  visitors: number;
  share: number;
}

export interface CityTrafficRow {
  city: string;
  country: string;
  country_code: string;
  views: number;
  share: number;
}

export interface PageTrafficRow {
  path: string;
  title: string;
  views: number;
  visitors: number;
  share: number;
  lastVisited: number;
}

export interface DimensionTrafficRow {
  label: string;
  views: number;
  share: number;
}

export interface TrafficAnalyticsSummary {
  totalViews: number;
  uniqueVisitors: number;
  uniqueSessions: number;
  avgPagesPerSession: number;
  countriesCount: number;
  pagesCount: number;
  countries: CountryTrafficRow[];
  cities: CityTrafficRow[];
  pages: PageTrafficRow[];
  devices: DimensionTrafficRow[];
  browsers: DimensionTrafficRow[];
  operatingSystems: DimensionTrafficRow[];
  referrers: DimensionTrafficRow[];
  languages: DimensionTrafficRow[];
  timeline: {
    labels: string[];
    views: number[];
    visitors: number[];
  };
  recentVisits: SiteVisit[];
}

export function countryCodeToFlag(code?: string): string {
  const clean = (code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean)) return '🌍';
  return String.fromCodePoint(
    0x1f1e6 + clean.charCodeAt(0) - 65,
    0x1f1e6 + clean.charCodeAt(1) - 65
  );
}

function buildDimensionRows(counts: Map<string, number>, total: number): DimensionTrafficRow[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, views]) => ({
      label,
      views,
      share: total > 0 ? Math.round((views / total) * 1000) / 10 : 0,
    }));
}

export function computeTrafficAnalytics(
  visits: readonly SiteVisit[],
  range: TrafficRange,
  nowMs: number = Date.now()
): TrafficAnalyticsSummary {
  const cutoffMap: Record<TrafficRange, number> = {
    '24h': nowMs - 86400000,
    '7j': nowMs - 7 * 86400000,
    '30j': nowMs - 30 * 86400000,
    all: 0,
  };
  const cutoff = cutoffMap[range];

  const activeVisits = visits
    .filter(v => {
      if (v.deleted) return false;
      const ts = Number(v.visited_ts || v.created_at || 0);
      return ts >= cutoff;
    })
    .sort((a, b) => Number(b.visited_ts || b.created_at || 0) - Number(a.visited_ts || a.created_at || 0));

  const totalViews = activeVisits.length;
  const visitorSet = new Set<string>();
  const sessionSet = new Set<string>();

  const countryMap = new Map<
    string,
    {
      country: string;
      country_code: string;
      views: number;
      visitors: Set<string>;
      cityCounts: Map<string, number>;
    }
  >();
  const cityMap = new Map<string, { city: string; country: string; country_code: string; views: number }>();
  const pageMap = new Map<
    string,
    { path: string; title: string; views: number; visitors: Set<string>; lastVisited: number }
  >();

  const deviceCounts = new Map<string, number>();
  const browserCounts = new Map<string, number>();
  const osCounts = new Map<string, number>();
  const refCounts = new Map<string, number>();
  const langCounts = new Map<string, number>();

  for (const v of activeVisits) {
    const vid = v.visitor_id || v.session_id || v.id;
    const sid = v.session_id || v.id;
    visitorSet.add(vid);
    sessionSet.add(sid);

    const ts = Number(v.visited_ts || v.created_at || 0);
    const code = (v.country_code || '').trim().toUpperCase();
    const countryName = (v.country || '').trim() || 'Non déterminé';
    const countryKey = `${code || 'XX'}|${countryName}`;
    let cEntry = countryMap.get(countryKey);
    if (!cEntry) {
      cEntry = {
        country: countryName,
        country_code: code,
        views: 0,
        visitors: new Set<string>(),
        cityCounts: new Map<string, number>(),
      };
      countryMap.set(countryKey, cEntry);
    }
    cEntry.views += 1;
    cEntry.visitors.add(vid);

    const cityName = (v.city || '').trim();
    if (cityName) {
      cEntry.cityCounts.set(cityName, (cEntry.cityCounts.get(cityName) || 0) + 1);
      const cityKey = `${cityName}|${countryName}`;
      const existingCity = cityMap.get(cityKey);
      if (existingCity) {
        existingCity.views += 1;
      } else {
        cityMap.set(cityKey, {
          city: cityName,
          country: countryName,
          country_code: code,
          views: 1,
        });
      }
    }

    const pathKey = (v.path || '/').trim() || '/';
    let pEntry = pageMap.get(pathKey);
    if (!pEntry) {
      pEntry = {
        path: pathKey,
        title: (v.page_title || pathKey).trim(),
        views: 0,
        visitors: new Set<string>(),
        lastVisited: ts,
      };
      pageMap.set(pathKey, pEntry);
    }
    pEntry.views += 1;
    pEntry.visitors.add(vid);
    if (ts > pEntry.lastVisited) {
      pEntry.lastVisited = ts;
      if (v.page_title) pEntry.title = v.page_title;
    }

    const dev = (v.device_type || 'Ordinateur').trim();
    deviceCounts.set(dev, (deviceCounts.get(dev) || 0) + 1);

    const br = (v.browser || 'Autre').trim();
    browserCounts.set(br, (browserCounts.get(br) || 0) + 1);

    const os = (v.os || 'Autre').trim();
    osCounts.set(os, (osCounts.get(os) || 0) + 1);

    const ref = (v.referrer || 'Accès direct').trim();
    refCounts.set(ref, (refCounts.get(ref) || 0) + 1);

    const lang = ((v.language || 'fr').split('-')[0] || 'fr').toUpperCase();
    langCounts.set(lang, (langCounts.get(lang) || 0) + 1);
  }

  const countries: CountryTrafficRow[] = [...countryMap.values()]
    .sort((a, b) => b.views - a.views)
    .map(c => {
      const topCity = [...c.cityCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
      return {
        country: c.country,
        country_code: c.country_code,
        flag: countryCodeToFlag(c.country_code),
        topCity,
        views: c.views,
        visitors: c.visitors.size,
        share: totalViews > 0 ? Math.round((c.views / totalViews) * 1000) / 10 : 0,
      };
    });

  const cities: CityTrafficRow[] = [...cityMap.values()]
    .sort((a, b) => b.views - a.views)
    .slice(0, 12)
    .map(c => ({
      ...c,
      share: totalViews > 0 ? Math.round((c.views / totalViews) * 1000) / 10 : 0,
    }));

  const pages: PageTrafficRow[] = [...pageMap.values()]
    .sort((a, b) => b.views - a.views)
    .map(p => ({
      path: p.path,
      title: p.title,
      views: p.views,
      visitors: p.visitors.size,
      share: totalViews > 0 ? Math.round((p.views / totalViews) * 1000) / 10 : 0,
      lastVisited: p.lastVisited,
    }));

  // Build timeline series
  const timelineLabels: string[] = [];
  const timelineViews: number[] = [];
  const timelineVisitors: number[] = [];

  if (range === '24h') {
    for (let i = 11; i >= 0; i--) {
      const bucketEnd = nowMs - i * 2 * 3600000;
      const bucketStart = bucketEnd - 2 * 3600000;
      const d = new Date(bucketEnd);
      timelineLabels.push(`${String(d.getHours()).padStart(2, '0')}h`);
      const bucketVisits = activeVisits.filter(v => {
        const ts = Number(v.visited_ts || v.created_at || 0);
        return ts > bucketStart && ts <= bucketEnd;
      });
      timelineViews.push(bucketVisits.length);
      timelineVisitors.push(new Set(bucketVisits.map(v => v.visitor_id || v.session_id || v.id)).size);
    }
  } else {
    const numDays = range === '7j' ? 7 : range === '30j' ? 14 : 14;
    const daySpan = range === '30j' || range === 'all' ? 30 : 7;
    const stepDays = Math.max(1, Math.round(daySpan / numDays));
    for (let i = numDays - 1; i >= 0; i--) {
      const dEnd = new Date(nowMs);
      dEnd.setHours(23, 59, 59, 999);
      dEnd.setDate(dEnd.getDate() - i * stepDays);
      const dStart = new Date(dEnd);
      dStart.setDate(dStart.getDate() - stepDays);
      timelineLabels.push(
        range === '7j'
          ? dEnd.toLocaleDateString('fr-FR', { weekday: 'short' })
          : dEnd.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })
      );
      const startMs = dStart.getTime();
      const endMs = dEnd.getTime();
      const bucketVisits = activeVisits.filter(v => {
        const ts = Number(v.visited_ts || v.created_at || 0);
        return ts > startMs && ts <= endMs;
      });
      timelineViews.push(bucketVisits.length);
      timelineVisitors.push(new Set(bucketVisits.map(v => v.visitor_id || v.session_id || v.id)).size);
    }
  }

  return {
    totalViews,
    uniqueVisitors: visitorSet.size,
    uniqueSessions: sessionSet.size,
    avgPagesPerSession: sessionSet.size > 0 ? Math.round((totalViews / sessionSet.size) * 10) / 10 : 0,
    countriesCount: countries.filter(c => c.country !== 'Non déterminé').length || countries.length,
    pagesCount: pages.length,
    countries,
    cities,
    pages,
    devices: buildDimensionRows(deviceCounts, totalViews),
    browsers: buildDimensionRows(browserCounts, totalViews),
    operatingSystems: buildDimensionRows(osCounts, totalViews),
    referrers: buildDimensionRows(refCounts, totalViews),
    languages: buildDimensionRows(langCounts, totalViews),
    timeline: {
      labels: timelineLabels,
      views: timelineViews,
      visitors: timelineVisitors,
    },
    recentVisits: activeVisits.slice(0, 120),
  };
}


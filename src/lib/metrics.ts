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
    .filter(f => !f.deleted && ids.has(f.order_id))
    .reduce((sum, f) => sum + (Number(f.downloads_used) || 0), 0);
  const trackedUserDownloads = Number(user.downloads_count) || 0;
  return Math.max(deliveredFileDownloads, trackedUserDownloads);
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
    o => !o.deleted && (o.status === 'livrée' || o.status === 'terminée')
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
  const activeCustom = customOrders.filter(o => !o.deleted);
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
    .filter(f => !f.deleted)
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

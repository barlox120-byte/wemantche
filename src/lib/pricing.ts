import type { Category, Product } from '../types';

export interface ResolvedProductPricing {
  isFree: boolean;
  effectivePrice: number;
  originalPrice: number;
  hasPromo: boolean;
  showOriginalCrossedOut: boolean;
  promoSource: 'category' | 'product' | null;
  discountPercent: number;
  categoryName?: string;
}

export function isCategoryPromoActive(cat: Category | null | undefined): boolean {
  if (!cat || cat.deleted) return false;
  return Boolean(cat.promo_enabled) && Number(cat.promo_price || 0) > 0;
}

export function findProductCategory(
  product: Pick<Product, 'category'>,
  categorySource?: Category | Map<string, Category> | readonly Category[] | null
): Category | undefined {
  if (!categorySource) return undefined;
  if (categorySource instanceof Map) {
    return categorySource.get(product.category);
  }
  if (Array.isArray(categorySource)) {
    return categorySource.find(c => !c.deleted && c.slug === product.category);
  }
  const single = categorySource as Category;
  return !single.deleted && single.slug === product.category ? single : undefined;
}

export function resolveProductPricing(
  product: Pick<Product, 'category' | 'price' | 'promo_price' | 'is_free'>,
  categorySource?: Category | Map<string, Category> | readonly Category[] | null
): ResolvedProductPricing {
  if (product.is_free) {
    return {
      isFree: true,
      effectivePrice: 0,
      originalPrice: 0,
      hasPromo: false,
      showOriginalCrossedOut: false,
      promoSource: null,
      discountPercent: 0
    };
  }

  const basePrice = Math.max(0, Number(product.price) || 0);
  const cat = findProductCategory(product, categorySource);

  if (isCategoryPromoActive(cat)) {
    const catPrice = Math.max(1, Number(cat!.promo_price) || 0);
    const showOriginalCrossedOut = basePrice > catPrice;
    const discountPercent = showOriginalCrossedOut
      ? Math.round((1 - catPrice / basePrice) * 100)
      : 0;
    return {
      isFree: false,
      effectivePrice: catPrice,
      originalPrice: basePrice,
      hasPromo: true,
      showOriginalCrossedOut,
      promoSource: 'category',
      discountPercent,
      categoryName: cat!.name
    };
  }

  const prodPromo = Number(product.promo_price) || 0;
  if (prodPromo > 0 && prodPromo < basePrice) {
    return {
      isFree: false,
      effectivePrice: prodPromo,
      originalPrice: basePrice,
      hasPromo: true,
      showOriginalCrossedOut: true,
      promoSource: 'product',
      discountPercent: Math.round((1 - prodPromo / basePrice) * 100)
    };
  }

  return {
    isFree: false,
    effectivePrice: basePrice,
    originalPrice: basePrice,
    hasPromo: false,
    showOriginalCrossedOut: false,
    promoSource: null,
    discountPercent: 0
  };
}

export interface CouponDefinition {
  type: 'percent' | 'fixed';
  value: number;
  label: string;
}

export const COUPONS: Record<string, CouponDefinition> = {
  WELCOME10: { type: 'percent', value: 10, label: '-10% de bienvenue' },
  ETUDIANT15: { type: 'percent', value: 15, label: '-15% étudiants' },
  WEMA5000: { type: 'fixed', value: 5000, label: '-5 000 FCFA' }
};

export const TVA_RATE = 0.18;

export interface RequestedOrderItem {
  id: string;
  qty: number;
}

export interface QuotedOrderItem {
  id: string;
  title: string;
  price: number;
  qty: number;
}

export interface OrderQuote {
  items: QuotedOrderItem[];
  serializedItems: string[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  couponCode: string;
}

export function computeOrderQuote(
  requestedItems: readonly RequestedOrderItem[],
  products: readonly Product[],
  categories: readonly Category[],
  couponCode?: string
): OrderQuote {
  const productMap = new Map<string, Product>();
  for (const prod of products) {
    if (!prod || prod.deleted) continue;
    if (prod.status && prod.status !== 'publié') continue;
    productMap.set(prod.id, prod);
  }

  const aggregatedQty = new Map<string, number>();
  for (const raw of requestedItems) {
    if (!raw || typeof raw.id !== 'string') continue;
    const id = raw.id.trim();
    if (!id || !productMap.has(id)) continue;
    const qty = Math.max(1, Math.min(99, Math.floor(Number(raw.qty) || 1)));
    aggregatedQty.set(id, Math.min(99, (aggregatedQty.get(id) || 0) + qty));
  }

  const items: QuotedOrderItem[] = [];
  let rawSubtotal = 0;

  for (const [id, qty] of aggregatedQty.entries()) {
    const product = productMap.get(id)!;
    const pricing = resolveProductPricing(product, categories);
    const unitPrice = Math.max(0, Math.round(pricing.effectivePrice));
    items.push({
      id: product.id,
      title: product.title,
      price: unitPrice,
      qty
    });
    rawSubtotal += unitPrice * qty;
  }

  const normalizedCoupon = String(couponCode || '').trim().toUpperCase();
  const couponDef = normalizedCoupon ? COUPONS[normalizedCoupon] : undefined;
  const rawDiscount = couponDef
    ? couponDef.type === 'percent'
      ? (rawSubtotal * couponDef.value) / 100
      : Math.min(couponDef.value, rawSubtotal)
    : 0;
  const taxable = Math.max(0, rawSubtotal - rawDiscount);
  const rawTax = taxable * TVA_RATE;
  const rawTotal = taxable + rawTax;

  return {
    items,
    serializedItems: items.map(i => JSON.stringify(i)),
    subtotal: Math.round(rawSubtotal),
    discount: Math.round(rawDiscount),
    tax: Math.round(rawTax),
    total: Math.round(rawTotal),
    couponCode: couponDef ? normalizedCoupon : ''
  };
}


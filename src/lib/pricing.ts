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

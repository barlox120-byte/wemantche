import assert from 'node:assert/strict';
import test from 'node:test';
import { computeOrderQuote, isCategoryPromoActive, resolveProductPricing } from './pricing.ts';
import type { Category, Product } from '../types.ts';

const catPromo: Category = {
  id: 'cat-1',
  name: 'Mémoires',
  slug: 'memoires',
  promo_enabled: true,
  promo_price: 2000,
  active: true
};

const catRegular: Category = {
  id: 'cat-2',
  name: 'Exposés',
  slug: 'exposes',
  promo_enabled: false,
  promo_price: 0,
  active: true
};

const makeProduct = (overrides: Partial<Product>): Product => ({
  id: 'prod-1',
  title: 'Test Document',
  description: '',
  category: 'memoires',
  type: 'Mémoire',
  price: 10000,
  promo_price: 0,
  is_free: false,
  pages: 30,
  level: 'Master',
  language: 'Français',
  rating: 5,
  reviews_count: 1,
  downloads: 0,
  status: 'publié',
  ...overrides
});

test('isCategoryPromoActive validates enabled flag, positive price, and deleted state', () => {
  assert.equal(isCategoryPromoActive(catPromo), true);
  assert.equal(isCategoryPromoActive(catRegular), false);
  assert.equal(isCategoryPromoActive({ ...catPromo, promo_price: 0 }), false);
  assert.equal(isCategoryPromoActive({ ...catPromo, deleted: true }), false);
});

test('resolveProductPricing unifies paid products in a promo category to the same price', () => {
  const expensive = makeProduct({ id: 'p1', price: 15000 });
  const medium = makeProduct({ id: 'p2', price: 5000, promo_price: 4000 });
  const cheaper = makeProduct({ id: 'p3', price: 1500 });

  const r1 = resolveProductPricing(expensive, [catPromo, catRegular]);
  const r2 = resolveProductPricing(medium, [catPromo, catRegular]);
  const r3 = resolveProductPricing(cheaper, [catPromo, catRegular]);

  assert.equal(r1.effectivePrice, 2000);
  assert.equal(r1.hasPromo, true);
  assert.equal(r1.promoSource, 'category');
  assert.equal(r1.showOriginalCrossedOut, true);
  assert.equal(r1.discountPercent, 87);

  assert.equal(r2.effectivePrice, 2000);
  assert.equal(r2.promoSource, 'category');
  assert.equal(r2.showOriginalCrossedOut, true);

  assert.equal(r3.effectivePrice, 2000);
  assert.equal(r3.hasPromo, true);
  assert.equal(r3.showOriginalCrossedOut, false);
  assert.equal(r3.discountPercent, 0);
});

test('resolveProductPricing preserves free products and falls back to product promo when category promo is off', () => {
  const freeDoc = makeProduct({ is_free: true, price: 5000 });
  assert.equal(resolveProductPricing(freeDoc, [catPromo]).isFree, true);
  assert.equal(resolveProductPricing(freeDoc, [catPromo]).effectivePrice, 0);

  const regularWithProdPromo = makeProduct({ category: 'exposes', price: 6000, promo_price: 4500 });
  const r = resolveProductPricing(regularWithProdPromo, [catPromo, catRegular]);
  assert.equal(r.effectivePrice, 4500);
  assert.equal(r.promoSource, 'product');
  assert.equal(r.discountPercent, 25);

  const turnedOff = { ...catPromo, promo_enabled: false };
  const reverted = resolveProductPricing(makeProduct({ price: 10000 }), [turnedOff]);
  assert.equal(reverted.effectivePrice, 10000);
  assert.equal(reverted.hasPromo, false);
});

test('computeOrderQuote recalculates prices and coupons server-side without TVA and filters invalid items', () => {
  const p1 = makeProduct({ id: 'p1', title: 'Doc 1', category: 'exposes', price: 10000 });
  const p2 = makeProduct({ id: 'p2', title: 'Doc 2', category: 'memoires', price: 9000 }); // category promo = 2000
  const draft = makeProduct({ id: 'p3', title: 'Draft', category: 'exposes', price: 5000, status: 'brouillon' });
  const freeDoc = makeProduct({ id: 'p4', title: 'Free', category: 'exposes', price: 5000, is_free: true });

  const quote = computeOrderQuote(
    [
      { id: 'p1', qty: 1 },
      { id: 'p1', qty: 3 },
      { id: 'p2', qty: 2 },
      { id: 'p3', qty: 1 },
      { id: 'unknown', qty: 3 }
    ],
    [p1, p2, draft, freeDoc],
    [catPromo, catRegular],
    'welcome10'
  );

  // Chaque produit numérique du catalogue est unique (qty = 1) : p1 (10000) + p2 (2000) = 12000
  assert.equal(quote.subtotal, 12000);
  assert.equal(quote.couponCode, 'WELCOME10');
  assert.equal(quote.discount, 1200);
  // sans TVA : total = 10800
  assert.equal(quote.tax, 0);
  assert.equal(quote.total, 10800);
  assert.equal(quote.items.length, 2);
  assert.deepEqual(quote.items.map(i => ({ id: i.id, qty: i.qty })), [
    { id: 'p1', qty: 1 },
    { id: 'p2', qty: 1 }
  ]);

  const freeQuote = computeOrderQuote([{ id: 'p4', qty: 5 }], [freeDoc], [catPromo], 'FAKECODE');
  assert.equal(freeQuote.total, 0);
  assert.equal(freeQuote.items[0]?.qty, 1);
  assert.equal(freeQuote.couponCode, '');
});


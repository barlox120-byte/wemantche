import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { API, Store } from '../lib/api';
import { Auth } from '../lib/auth';
import { parseCatalogOrderItems } from '../lib/catalogDownloads';
import { FileKit, Notify } from '../lib/files';
import { resolveProductPricing, type ResolvedProductPricing } from '../lib/pricing';
import type { CartItem, Category, Order, Product, ProductFile, User } from '../types';

type ToastType = 'success' | 'error' | 'info';

interface ToastMsg {
  id: string;
  message: string;
  type: ToastType;
}

interface AppContextValue {
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  isInCart: (id: string) => boolean;
  addToCart: (product: Product) => boolean;
  setCartQty: (id: string, qty: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  syncCartPrices: (productsList: readonly Product[], categoriesList?: readonly Category[]) => void;
  purchasedProductIds: string[];
  hasPurchased: (id: string) => boolean;
  refreshPurchased: (force?: boolean) => Promise<void>;
  categories: Category[];
  refreshCategories: (nextCategories?: Category[]) => Promise<void>;
  getProductPricing: (product: Pick<Product, 'category' | 'price' | 'promo_price' | 'is_free'>) => ResolvedProductPricing;
  favs: string[];
  isFav: (id: string) => boolean;
  toggleFav: (id: string) => void;
  toast: (message: string, type?: ToastType) => void;
  downloadProduct: (product: Pick<Product, 'id' | 'title' | 'downloads'>, source?: 'free' | 'purchased') => Promise<void>;
  freeDownload: (product: Product) => Promise<void>;
}

function normalizeCartItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const normalized: CartItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<CartItem>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    normalized.push({
      id,
      title: String(rec.title || 'Document'),
      price: Math.max(0, Number(rec.price || 0) || 0),
      icon: rec.icon,
      color: rec.color,
      type: rec.type,
      qty: 1
    });
  }
  return normalized;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>(() => {
    const raw = Store.get<CartItem[]>('cart', []);
    const clean = normalizeCartItems(raw);
    if (Array.isArray(raw) && (raw.length !== clean.length || raw.some(i => i?.qty !== 1))) {
      Store.set('cart', clean);
    }
    return clean;
  });
  const [favs, setFavs] = useState<string[]>(() => Store.get<string[]>('favs', []));
  const [categories, setCategories] = useState<Category[]>([]);
  const [purchasedProductIds, setPurchasedProductIds] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);

  const cartRef = useRef<CartItem[]>(cart);
  cartRef.current = cart;

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    try {
      localStorage.removeItem('wm_theme');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let active = true;
    const apply = (res: { data: Category[] }) => {
      if (!active) return;
      setCategories((res.data || []).filter(c => !c.deleted));
    };
    API.list<Category>('categories', { limit: 2000 }, { onRevalidate: apply })
      .then(apply)
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const refreshPurchased = useCallback(async (force = false) => {
    const session = Auth.session();
    const email = String(session?.email || '').trim().toLowerCase();
    if (!email) {
      setPurchasedProductIds([]);
      return;
    }
    try {
      const res = await API.list<Order>(
        'orders',
        { customer_email: email, limit: 1000 },
        force ? { force: true } : {}
      );
      const owned = new Set<string>();
      for (const ord of res.data || []) {
        if (!ord || ord.deleted || ord.status !== 'payée') continue;
        for (const item of parseCatalogOrderItems(ord.items)) {
          if (item.id) owned.add(item.id);
        }
      }
      const nextIds = Array.from(owned);
      setPurchasedProductIds(prev => {
        if (prev.length === nextIds.length && prev.every(id => owned.has(id))) {
          return prev;
        }
        return nextIds;
      });
    } catch {
      // Keep last known state on transient network failure
    }
  }, []);

  useEffect(() => {
    void refreshPurchased();
    const handleAuthChange = () => {
      void refreshPurchased(true);
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === Auth.SESSION_KEY) {
        void refreshPurchased(true);
      }
    };
    window.addEventListener('wm:auth-change', handleAuthChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('wm:auth-change', handleAuthChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [refreshPurchased]);

  const purchasedSet = useMemo(() => new Set(purchasedProductIds), [purchasedProductIds]);

  useEffect(() => {
    if (!purchasedSet.size) return;
    setCart(prev => {
      const filtered = prev.filter(item => !purchasedSet.has(item.id));
      if (filtered.length === prev.length) return prev;
      Store.set('cart', filtered);
      return filtered;
    });
  }, [purchasedSet]);

  const categoriesBySlug = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) {
      if (!c.deleted && c.slug) map.set(c.slug, c);
    }
    return map;
  }, [categories]);

  const refreshCategories = useCallback(async (nextCategories?: Category[]) => {
    if (Array.isArray(nextCategories)) {
      setCategories(nextCategories.filter(c => !c.deleted));
      return;
    }
    try {
      const res = await API.list<Category>('categories', { limit: 2000 }, { force: true });
      setCategories((res.data || []).filter(c => !c.deleted));
    } catch {
      // ignore
    }
  }, []);

  const getProductPricing = useCallback(
    (product: Pick<Product, 'category' | 'price' | 'promo_price' | 'is_free'>): ResolvedProductPricing =>
      resolveProductPricing(product, categoriesBySlug),
    [categoriesBySlug]
  );

  const toast = useCallback((message: string, type: ToastType = 'success') => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3400);
  }, []);

  const hasPurchased = useCallback((id: string) => purchasedSet.has(id), [purchasedSet]);
  const isInCart = useCallback((id: string) => cart.some(item => item.id === id), [cart]);

  const addToCart = useCallback(
    (product: Product): boolean => {
      if (!Auth.session()) {
        toast('Veuillez vous connecter pour commander ou acheter un document.', 'info');
        return false;
      }
      if (purchasedSet.has(product.id)) {
        toast('Vous avez déjà acheté ce document. Vous pouvez le télécharger directement.', 'info');
        return false;
      }
      const effPrice = getProductPricing(product).effectivePrice;
      const alreadyInCart = cartRef.current.some(i => i.id === product.id);
      if (alreadyInCart) {
        setCart(prev => {
          const idx = prev.findIndex(i => i.id === product.id);
          if (idx < 0 || (prev[idx].price === effPrice && prev[idx].qty === 1)) return prev;
          const next = [...prev];
          next[idx] = { ...next[idx], price: effPrice, qty: 1 };
          Store.set('cart', next);
          return next;
        });
        toast('Ce document est déjà dans votre panier.', 'info');
        return true;
      }
      setCart(prev => {
        if (prev.some(i => i.id === product.id)) return prev;
        const next: CartItem[] = [
          ...prev,
          {
            id: product.id,
            title: product.title,
            price: effPrice,
            icon: product.icon,
            color: product.color,
            type: product.type,
            qty: 1
          }
        ];
        Store.set('cart', next);
        return next;
      });
      toast(`« ${product.title.slice(0, 40)}… » ajouté au panier`);
      return true;
    },
    [getProductPricing, purchasedSet, toast]
  );

  const syncCartPrices = useCallback(
    (productsList: readonly Product[], categoriesList?: readonly Category[]) => {
      const source = categoriesList && categoriesList.length ? categoriesList : categoriesBySlug;
      const prodMap = new Map<string, Product>();
      for (const p of productsList) {
        if (p && !p.deleted) prodMap.set(p.id, p);
      }
      setCart(prev => {
        if (!prev.length) return prev;
        let changed = false;
        const next = prev.map(item => {
          const prod = prodMap.get(item.id);
          if (!prod) {
            if (item.qty !== 1) {
              changed = true;
              return { ...item, qty: 1 };
            }
            return item;
          }
          const pricing = resolveProductPricing(prod, source);
          const nextPrice = !pricing.isFree ? pricing.effectivePrice : item.price;
          if (nextPrice !== item.price || item.qty !== 1) {
            changed = true;
            return { ...item, price: nextPrice, qty: 1 };
          }
          return item;
        });
        if (!changed) return prev;
        Store.set('cart', next);
        return next;
      });
    },
    [categoriesBySlug]
  );

  const setCartQty = useCallback((id: string, qty: number) => {
    setCart(prev => {
      const next =
        qty <= 0
          ? prev.filter(i => i.id !== id)
          : prev.map(i => (i.id === id ? { ...i, qty: 1 } : i));
      Store.set('cart', next);
      return next;
    });
  }, []);

  const removeFromCart = useCallback((id: string) => {
    setCart(prev => {
      const next = prev.filter(i => i.id !== id);
      if (next.length === prev.length) return prev;
      Store.set('cart', next);
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    Store.set('cart', []);
  }, []);

  const isFav = useCallback((id: string) => favs.includes(id), [favs]);

  const toggleFav = useCallback(
    (id: string) => {
      setFavs(prev => {
        const exists = prev.includes(id);
        const next = exists ? prev.filter(x => x !== id) : [...prev, id];
        Store.set('favs', next);
        toast(exists ? 'Retiré des favoris' : 'Ajouté à vos favoris', 'info');
        return next;
      });
    },
    [toast]
  );

  const downloadProduct = useCallback(
    async (product: Pick<Product, 'id' | 'title' | 'downloads'>, source: 'free' | 'purchased' = 'free') => {
      const session = Auth.session();
      if (!session) {
        toast('Veuillez vous connecter pour obtenir ce document.', 'info');
        return;
      }
      try {
        const filesRes = await API.list<ProductFile>('product_files', { product_id: product.id, limit: 100 });
        const attached = (filesRes.data || [])
          .filter(f => !f.deleted && f.product_id === product.id && !!f.file_data)
          .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

        if (!attached.length) {
          toast('Le fichier source de ce document est en cours de mise en ligne par notre équipe.', 'info');
          return;
        }

        FileKit.downloadMany(
          attached.map(f => ({ url: f.file_data, name: f.file_name || `${product.title}.pdf` }))
        );
        toast(`Téléchargement de « ${product.title.slice(0, 40)}… » lancé (${attached.length} fichier(s)).`);

        API.get<Product>('products', product.id)
          .then(fresh => API.update('products', product.id, { downloads: (fresh.downloads || 0) + 1 }))
          .catch(() => API.update('products', product.id, { downloads: (product.downloads || 0) + 1 }).catch(() => {}));

        Notify.send(
          'admin@wemantche.com',
          source === 'purchased' ? 'Téléchargement catalogue client' : 'Téléchargement gratuit',
          `${session.name || session.email} a téléchargé « ${product.title} ».`,
          '/admin'
        );
        if (session.userId) {
          API.get<User>('users', session.userId)
            .then(u => API.update('users', session.userId, { downloads_count: (u.downloads_count || 0) + 1 }))
            .catch(() => {});
        }
      } catch {
        toast('Erreur lors de la récupération du document.', 'error');
      }
    },
    [toast]
  );

  const freeDownload = useCallback(
    async (product: Product) => {
      await downloadProduct(product, 'free');
    },
    [downloadProduct]
  );

  const cartCount = cart.length;
  const cartSubtotal = cart.reduce((s, i) => s + i.price, 0);

  return (
    <AppContext.Provider
      value={{
        cart,
        cartCount,
        cartSubtotal,
        isInCart,
        addToCart,
        setCartQty,
        removeFromCart,
        clearCart,
        syncCartPrices,
        purchasedProductIds,
        hasPurchased,
        refreshPurchased,
        categories,
        refreshCategories,
        getProductPricing,
        favs,
        isFav,
        toggleFav,
        toast,
        downloadProduct,
        freeDownload
      }}
    >
      {children}
      <div id="toast-container">
        {toasts.map(t => {
          const icon =
            t.type === 'success' ? 'fa-circle-check' : t.type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-info';
          return (
            <div key={t.id} className={`toast ${t.type}`}>
              <i className={`fa-solid ${icon}`} />
              <span>{t.message}</span>
            </div>
          );
        })}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

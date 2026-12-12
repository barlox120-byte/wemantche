import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { API, Store } from '../lib/api';
import { Auth } from '../lib/auth';
import { FileKit, Notify } from '../lib/files';
import { resolveProductPricing, type ResolvedProductPricing } from '../lib/pricing';
import type { CartItem, Category, Product, ProductFile, User } from '../types';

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
  addToCart: (product: Product, qty?: number) => boolean;
  setCartQty: (id: string, qty: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  syncCartPrices: (productsList: readonly Product[], categoriesList?: readonly Category[]) => void;
  categories: Category[];
  refreshCategories: (nextCategories?: Category[]) => Promise<void>;
  getProductPricing: (product: Pick<Product, 'category' | 'price' | 'promo_price' | 'is_free'>) => ResolvedProductPricing;
  favs: string[];
  isFav: (id: string) => boolean;
  toggleFav: (id: string) => void;
  toast: (message: string, type?: ToastType) => void;
  freeDownload: (product: Product) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>(() => Store.get<CartItem[]>('cart', []));
  const [favs, setFavs] = useState<string[]>(() => Store.get<string[]>('favs', []));
  const [categories, setCategories] = useState<Category[]>([]);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);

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

  const addToCart = useCallback(
    (product: Product, qty = 1): boolean => {
      if (!Auth.session()) {
        toast('Veuillez vous connecter pour commander ou acheter un document.', 'info');
        return false;
      }
      const effPrice = getProductPricing(product).effectivePrice;
      setCart(prev => {
        const next = [...prev];
        const idx = next.findIndex(i => i.id === product.id);
        if (idx >= 0) {
          next[idx] = { ...next[idx], price: effPrice, qty: next[idx].qty + qty };
        } else {
          next.push({
            id: product.id,
            title: product.title,
            price: effPrice,
            icon: product.icon,
            color: product.color,
            type: product.type,
            qty
          });
        }
        Store.set('cart', next);
        return next;
      });
      toast(`« ${product.title.slice(0, 40)}… » ajouté au panier`);
      return true;
    },
    [getProductPricing, toast]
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
          if (!prod) return item;
          const pricing = resolveProductPricing(prod, source);
          if (!pricing.isFree && pricing.effectivePrice !== item.price) {
            changed = true;
            return { ...item, price: pricing.effectivePrice };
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
      const next = qty <= 0 ? prev.filter(i => i.id !== id) : prev.map(i => (i.id === id ? { ...i, qty } : i));
      Store.set('cart', next);
      return next;
    });
  }, []);

  const removeFromCart = useCallback(
    (id: string) => {
      setCartQty(id, 0);
    },
    [setCartQty]
  );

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

  const freeDownload = useCallback(
    async (product: Product) => {
      if (!Auth.session()) {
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

        attached.forEach(f => FileKit.download(f.file_data, f.file_name || `${product.title}.pdf`));
        toast(`Téléchargement de « ${product.title.slice(0, 40)}… » lancé (${attached.length} fichier(s)).`);

        API.get<Product>('products', product.id)
          .then(fresh => API.update('products', product.id, { downloads: (fresh.downloads || 0) + 1 }))
          .catch(() => API.update('products', product.id, { downloads: (product.downloads || 0) + 1 }).catch(() => {}));

        const s = Auth.session();
        Notify.send(
          'admin@wemantche.com',
          'Téléchargement gratuit',
          `${s ? s.name || s.email : 'Un visiteur'} a téléchargé « ${product.title} ».`,
          '/admin'
        );
        if (s?.userId) {
          API.get<User>('users', s.userId)
            .then(u => API.update('users', s.userId, { downloads_count: (u.downloads_count || 0) + 1 }))
            .catch(() => {});
        }
      } catch {
        toast('Erreur lors de la récupération du document.', 'error');
      }
    },
    [toast]
  );

  const cartCount = cart.reduce((n, i) => n + i.qty, 0);
  const cartSubtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);

  return (
    <AppContext.Provider
      value={{
        cart,
        cartCount,
        cartSubtotal,
        addToCart,
        setCartQty,
        removeFromCart,
        clearCart,
        syncCartPrices,
        categories,
        refreshCategories,
        getProductPricing,
        favs,
        isFav,
        toggleFav,
        toast,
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

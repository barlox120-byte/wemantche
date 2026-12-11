import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { API, Store } from '../lib/api';
import type { CartItem, Product } from '../types';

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
  addToCart: (product: Product, qty?: number) => void;
  setCartQty: (id: string, qty: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  favs: string[];
  isFav: (id: string) => boolean;
  toggleFav: (id: string) => void;
  dark: boolean;
  toggleTheme: () => void;
  toast: (message: string, type?: ToastType) => void;
  freeDownload: (product: Product) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>(() => Store.get<CartItem[]>('cart', []));
  const [favs, setFavs] = useState<string[]>(() => Store.get<string[]>('favs', []));
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [dark, setDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('wm_theme');
    return saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('wm_theme', dark ? 'dark' : 'light');
  }, [dark]);

  const toast = useCallback((message: string, type: ToastType = 'success') => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3400);
  }, []);

  const addToCart = useCallback(
    (product: Product, qty = 1) => {
      const effPrice =
        product.promo_price && product.promo_price > 0 && product.promo_price < product.price
          ? product.promo_price
          : product.price;
      setCart(prev => {
        const next = [...prev];
        const idx = next.findIndex(i => i.id === product.id);
        if (idx >= 0) {
          next[idx] = { ...next[idx], qty: next[idx].qty + qty };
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
    },
    [toast]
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

  const toggleTheme = useCallback(() => setDark(d => !d), []);

  const freeDownload = useCallback(
    async (product: Product) => {
      toast(`Téléchargement de « ${product.title.slice(0, 40)}… » démarré (simulation : en production, le fichier PDF/Word serait servi).`);
      try {
        await API.update('products', product.id, { downloads: (product.downloads || 0) + 1 });
      } catch {
        // ignore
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
        favs,
        isFav,
        toggleFav,
        dark,
        toggleTheme,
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

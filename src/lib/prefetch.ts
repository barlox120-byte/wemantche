const prefetched = new Set<string>();

const ROUTE_LOADERS: Array<[string, () => Promise<unknown>]> = [
  ['/catalogue', () => import('../pages/CataloguePage')],
  ['/produit', () => import('../pages/ProductPage')],
  ['/commande-sur-mesure', () => import('../pages/ConfigurateurPage')],
  ['/panier', () => import('../pages/PanierPage')],
  ['/confirmation', () => import('../pages/ConfirmationPage')],
  ['/espace-client', () => import('../pages/EspaceClientPage')],
  ['/connexion', () => import('../pages/ConnexionPage')],
  ['/blog', () => import('../pages/BlogPage')],
  ['/article', () => import('../pages/ArticlePage')],
  ['/contact', () => import('../pages/ContactPage')],
  ['/admin-login', () => import('../pages/AdminLoginPage')],
  ['/admin', () => import('../pages/AdminPage')]
];

export function prefetchRoute(to: string): void {
  const path = String(to || '').split('?')[0].split('#')[0];
  for (const [prefix, loader] of ROUTE_LOADERS) {
    if (path === prefix || path.startsWith(prefix + '.')) {
      if (!prefetched.has(prefix)) {
        prefetched.add(prefix);
        loader().catch(() => {
          prefetched.delete(prefix);
        });
      }
      return;
    }
  }
}

const prefetchedImages = new Set<string>();

export function prefetchImage(url?: string): void {
  const src = String(url || '').trim();
  if (!src || src.startsWith('data:') || prefetchedImages.has(src)) return;
  if (typeof Image === 'undefined') return;
  prefetchedImages.add(src);
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
}

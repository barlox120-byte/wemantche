import contactBlueHandsetWebp from '../assets/images/contact_blue_handset_1796907233925.webp';
import ctaWriterWebp from '../assets/images/cta_wemantche_writer_1796906242172.webp';
import heroStudentWebp from '../assets/images/hero_wemantche_student_1796904243842.webp';

const prefetched = new Set<string>();

const ROUTE_LOADERS: Array<[string, () => Promise<unknown>]> = [
  ['/catalogue', () => import('../pages/CataloguePage')],
  ['/produit', () => import('../pages/ProductPage')],
  ['/commande-sur-mesure', () => import('../pages/ConfigurateurPage')],
  ['/panier', () => import('../pages/PanierPage')],
  ['/confirmation', () => import('../pages/ConfirmationPage')],
  ['/espace-client', () => import('../pages/EspaceClientPage')],
  ['/espace-redacteur', () => import('../pages/EspaceRedacteurPage')],
  ['/connexion', () => import('../pages/ConnexionPage')],
  ['/blog', () => import('../pages/BlogPage')],
  ['/article', () => import('../pages/ArticlePage')],
  ['/contact', () => import('../pages/ContactPage')],
  ['/confidentialite', () => import('../pages/ConfidentialitePage')],
  ['/mentions-legales', () => import('../pages/MentionsLegalesPage')],
  ['/admin-login', () => import('../pages/AdminLoginPage')],
  ['/admin', () => import('../pages/AdminPage')]
];

const prefetchedImages = new Set<string>();

export function prefetchImage(url?: string): void {
  const src = String(url || '').trim();
  if (!src || src.startsWith('data:') || prefetchedImages.has(src)) return;
  if (typeof Image === 'undefined') return;
  prefetchedImages.add(src);
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  if (typeof img.decode === 'function') {
    img.decode().catch(() => {});
  }
}

export function prefetchRoute(to: string): void {
  const path = String(to || '').split('?')[0].split('#')[0];
  if (path === '/contact' || path.startsWith('/contact.')) {
    prefetchImage(contactBlueHandsetWebp);
  } else if (path === '/') {
    prefetchImage(heroStudentWebp);
    prefetchImage('/assets/aistudio/image_ba123fb6.webp');
    prefetchImage(ctaWriterWebp);
  }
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

let siteImagesWarmed = false;

export function warmSiteImages(): void {
  if (siteImagesWarmed || typeof window === 'undefined') return;
  siteImagesWarmed = true;
  const run = () => {
    prefetchImage(heroStudentWebp);
    prefetchImage('/assets/aistudio/image_ba123fb6.webp');
    prefetchImage(ctaWriterWebp);
    prefetchImage(contactBlueHandsetWebp);
    prefetchRoute('/contact');
    prefetchRoute('/catalogue');
  };
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(run, { timeout: 900 });
  } else {
    window.setTimeout(run, 350);
  }
}

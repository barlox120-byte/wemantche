import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, BookOpen, Check, Clock, FileText, Mail, MessageCircle, Tag } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { fmtPrice } from '../lib/api';
import { Auth } from '../lib/auth';
import { prefetchImage, prefetchRoute } from '../lib/prefetch';
import { LandingAiAssistant } from './LandingAiAssistant';
import type { Product } from '../types';

const NAV_LINKS = [
  { href: '/', label: 'Accueil' },
  { href: '/catalogue', label: 'Catalogue' },
  { href: '/commande-sur-mesure', label: 'Sur mesure' },
  { href: '/blog', label: 'Blog' },
  { href: '/contact', label: 'Contact' }
];

export function Stars({ rating }: { rating: number }) {
  const r = Math.round((rating || 0) * 2) / 2;
  return (
    <span className="stars">
      {[1, 2, 3, 4, 5].map(i => {
        if (r >= i) return <i key={i} className="fa-solid fa-star" />;
        if (r >= i - 0.5) return <i key={i} className="fa-solid fa-star-half-stroke" />;
        return <i key={i} className="fa-regular fa-star" />;
      })}
    </span>
  );
}

export function SiteHeader() {
  const { pathname } = useLocation();
  const { cartCount } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <header id="site-header" className={`${scrolled ? 'scrolled' : ''} ${mobileOpen ? 'menu-open' : ''}`.trim()}>
      <div className="header-inner">
        <Link to="/" className="logo header-logo" aria-label="WEMANTCHE REDACTION - Accueil">
          <span className="logo-badge header-logo-badge">
            <picture style={{ width: '100%', height: '100%', display: 'block' }}>
              <source srcSet="/assets/aistudio/logo_804242b8.webp" type="image/webp" />
              <img
                src="/assets/aistudio/logo_804242b8.jpg"
                alt=""
                width={44}
                height={44}
                loading="eager"
                decoding="async"
              />
            </picture>
          </span>
          <span className="header-logo-text">
            <strong className="header-logo-title">WEMANTCHE</strong>
            <span className="header-logo-sub">REDACTION</span>
          </span>
        </Link>
        <nav className="main-nav" aria-label="Navigation principale">
          {NAV_LINKS.map(l => (
            <Link
              key={l.href}
              to={l.href}
              className={isActive(l.href) ? 'active' : ''}
              onMouseEnter={() => prefetchRoute(l.href)}
              onFocus={() => prefetchRoute(l.href)}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          {(() => {
            const accountHref = Auth.isAdmin()
              ? '/admin'
              : Auth.isWriter()
                ? '/espace-redacteur'
                : Auth.session()
                  ? '/espace-client'
                  : '/connexion?redirect=/espace-client';
            const accountLabel = Auth.isAdmin()
              ? 'Administration'
              : Auth.isWriter()
                ? 'Espace rédaction'
                : Auth.session()
                  ? 'Espace client'
                  : 'Se connecter';
            return (
              <Link
                to={accountHref}
                className="icon-btn"
                aria-label={accountLabel}
                title={accountLabel}
                id="account-link"
                onMouseEnter={() => prefetchRoute(accountHref)}
                onFocus={() => prefetchRoute(accountHref)}
              >
                <i className="fa-regular fa-user" />
              </Link>
            );
          })()}
          <Link
            to="/panier"
            className="icon-btn"
            aria-label="Panier"
            title="Panier"
            onMouseEnter={() => prefetchRoute('/panier')}
            onFocus={() => prefetchRoute('/panier')}
          >
            <i className="fa-solid fa-cart-shopping" />
            {Auth.session() && cartCount > 0 && <span className="cart-count">{cartCount}</span>}
          </Link>
          <button
            className="icon-btn burger"
            id="burger-btn"
            aria-label="Menu mobile"
            onClick={() => setMobileOpen(o => !o)}
          >
            <i className="fa-solid fa-bars" />
          </button>
        </div>
      </div>
      <nav id="mobile-nav" className={mobileOpen ? 'open' : ''} aria-label="Navigation mobile">
        {NAV_LINKS.map(l => (
          <Link
            key={l.href}
            to={l.href}
            className={isActive(l.href) ? 'active' : ''}
            onMouseEnter={() => prefetchRoute(l.href)}
            onClick={() => setMobileOpen(false)}
          >
            {l.label}
          </Link>
        ))}
        {(() => {
          const accountHref = Auth.isAdmin()
            ? '/admin'
            : Auth.isWriter()
              ? '/espace-redacteur'
              : Auth.session()
                ? '/espace-client'
                : '/connexion?redirect=/espace-client';
          const accountLabel = Auth.isAdmin()
            ? 'Administration'
            : Auth.isWriter()
              ? 'Espace rédaction'
              : Auth.session()
                ? 'Espace client'
                : 'Se connecter';
          return (
            <Link
              to={accountHref}
              onMouseEnter={() => prefetchRoute(accountHref)}
              onClick={() => setMobileOpen(false)}
            >
              {accountLabel}
            </Link>
          );
        })()}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer id="site-footer" className="wm-footer-outer">
      <div className="wm-footer-card">
        {/* Top bar */}
        <div className="wm-footer-top">
          <div className="wm-footer-top-left">
            <span className="wm-footer-poles-tag">3 PÔLES</span>
            <span className="wm-footer-top-label">Nos pôles</span>
          </div>

          <Link to="/" className="wm-footer-brand" aria-label="WEMANTCHE REDACTION - Accueil">
            <span className="wm-footer-brand-badge">
              <picture style={{ width: '100%', height: '100%', display: 'block' }}>
                <source srcSet="/assets/aistudio/logo_804242b8.webp" type="image/webp" />
                <img
                  src="/assets/aistudio/logo_804242b8.jpg"
                  alt=""
                  width={34}
                  height={34}
                  loading="lazy"
                  decoding="async"
                />
              </picture>
            </span>
            <strong className="wm-footer-brand-word">WEMANTCHE</strong>
          </Link>

          <Link
            to="/contact"
            className="wm-footer-top-chat"
            aria-label="Contacter WEMANTCHE"
            title="Nous contacter"
            onMouseEnter={() => prefetchRoute('/contact')}
          >
            <MessageCircle size={18} strokeWidth={2.2} />
          </Link>
        </div>

        {/* Middle 3-column grid */}
        <div className="wm-footer-cols">
          <div className="wm-footer-col">
            <span className="wm-footer-kicker">Nos 3 pôles</span>
            <nav className="wm-footer-big-links" aria-label="Nos 3 pôles">
              <Link to="/commande-sur-mesure" onMouseEnter={() => prefetchRoute('/commande-sur-mesure')}>
                Wemantche Rédaction <ArrowUpRight size={19} strokeWidth={2.2} aria-hidden="true" />
              </Link>
              <Link to="/catalogue?cat=cv" onMouseEnter={() => prefetchRoute('/catalogue')}>
                Wemantche CV <ArrowUpRight size={19} strokeWidth={2.2} aria-hidden="true" />
              </Link>
              <Link to="/contact" onMouseEnter={() => prefetchRoute('/contact')}>
                Wemantche Devis
              </Link>
            </nav>
            <Link
              to="/catalogue"
              className="wm-footer-sublink"
              onMouseEnter={() => prefetchRoute('/catalogue')}
            >
              Prix fixes &amp; catalogue
            </Link>
          </div>

          <div className="wm-footer-col">
            <span className="wm-footer-kicker">Bureau &amp; zones</span>
            <p className="wm-footer-big-text">
              Cotonou, Bénin
              <br />
              Afrique de l&apos;Ouest &amp; Monde
            </p>
            <p className="wm-footer-zones">
              Bénin (Cotonou, Abomey-Calavi, Porto-Novo) · Côte d&apos;Ivoire · Sénégal · Togo ·
              Burkina Faso · Mali · International
            </p>
            <Link
              to="/commande-sur-mesure"
              className="wm-footer-sublink"
              onMouseEnter={() => prefetchRoute('/commande-sur-mesure')}
            >
              Méthode &amp; délais de livraison
            </Link>
          </div>

          <div className="wm-footer-col">
            <span className="wm-footer-kicker">Contact direct</span>
            <div className="wm-footer-big-links">
              <a href="mailto:contact@wemantche.com">contact@wemantche.com</a>
              <a
                href="https://wa.me/2290149489871"
                target="_blank"
                rel="noopener noreferrer"
              >
                Écrire sur WhatsApp
              </a>
            </div>
            <p className="wm-footer-zones">+229 01 49 48 98 71 · Réponse sous 24h, lun–sam.</p>
            <div className="wm-footer-icon-row">
              <a
                href="https://wa.me/2290149489871"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Contacter WEMANTCHE sur WhatsApp"
                title="WhatsApp — +229 01 49 48 98 71"
                className="wm-footer-icon-btn"
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
                </svg>
              </a>
              <a
                href="https://www.facebook.com/profile.php?id=61574055875056"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Page Facebook officielle de WEMANTCHE"
                title="Facebook — WEMANTCHE"
                className="wm-footer-icon-btn"
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                  <path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z" />
                </svg>
              </a>
              <a
                href="https://www.tiktok.com/@wemantche0"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Compte TikTok officiel de WEMANTCHE"
                title="TikTok — @wemantche0"
                className="wm-footer-icon-btn"
              >
                <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
                  <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
                </svg>
              </a>
              <a
                href="mailto:contact@wemantche.com"
                aria-label="Envoyer un email à WEMANTCHE"
                title="contact@wemantche.com"
                className="wm-footer-icon-btn"
              >
                <Mail size={17} strokeWidth={2.2} />
              </a>
              <Link
                to="/blog"
                aria-label="Blog et conseils WEMANTCHE"
                title="Blog & Conseils"
                className="wm-footer-icon-btn"
                onMouseEnter={() => prefetchRoute('/blog')}
              >
                <BookOpen size={17} strokeWidth={2.2} />
              </Link>
            </div>
          </div>
        </div>

        {/* Giant wordmark centerpiece with floating stickers */}
        <div className="wm-footer-stage" aria-label="WEMANTCHE">
          <Link
            to="/commande-sur-mesure"
            className="wm-sticker wm-sticker-clock"
            title="Délais Express, Standard et Prolongé"
            onMouseEnter={() => prefetchRoute('/commande-sur-mesure')}
          >
            <Clock size={16} strokeWidth={2.3} />
            <span>Sur mesure</span>
          </Link>

          <Link
            to="/commande-sur-mesure"
            className="wm-sticker wm-sticker-redaction"
            onMouseEnter={() => prefetchRoute('/commande-sur-mesure')}
          >
            <Tag size={14} strokeWidth={2.3} />
            <span>Rédaction</span>
          </Link>

          <div className="wm-footer-wordmark-wrap">
            <span className="wm-footer-wordmark" aria-hidden="true">
              wemantche
            </span>

            <span className="wm-sticker wm-sticker-logo" aria-hidden="true">
              <picture style={{ width: '100%', height: '100%', display: 'block' }}>
                <source srcSet="/assets/aistudio/logo_804242b8.webp" type="image/webp" />
                <img
                  src="/assets/aistudio/logo_804242b8.jpg"
                  alt=""
                  width={42}
                  height={42}
                  loading="lazy"
                  decoding="async"
                />
              </picture>
            </span>

            <Link
              to="/catalogue?cat=cv"
              className="wm-sticker wm-sticker-cv"
              onMouseEnter={() => prefetchRoute('/catalogue')}
            >
              <Check size={14} strokeWidth={2.6} />
              <span>CV ATS</span>
            </Link>

            <Link
              to="/contact"
              className="wm-sticker wm-sticker-devis"
              onMouseEnter={() => prefetchRoute('/contact')}
            >
              <FileText size={14} strokeWidth={2.2} />
              <span>Devis FCFA</span>
            </Link>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="wm-footer-bottom">
          <div className="wm-footer-legal-pill">
            <Link to="/mentions-legales" onMouseEnter={() => prefetchRoute('/mentions-legales')}>
              Mentions légales
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/confidentialite" onMouseEnter={() => prefetchRoute('/confidentialite')}>
              Confidentialité
            </Link>
          </div>

          <p className="wm-footer-credit">
            Site créé par{' '}
            <a
              href="https://cyprienmevi.vercel.app/"
              target="_blank"
              rel="noopener author"
              title="MEVI Cyprien — Web Designer"
            >
              MEVI Cyprien
            </a>{' '}
            en collaboration avec WEMANTCHE
          </p>

          <span className="wm-footer-copy-pill">
            © 2026 Agence WEMANTCHE. Tous droits réservés.
          </span>
        </div>
      </div>
    </footer>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const isFullBleedTop =
    pathname === '/' || pathname.startsWith('/contact') || pathname.startsWith('/connexion');
  const showAssistant = !pathname.startsWith('/connexion');

  return (
    <>
      <SiteHeader />
      {!isFullBleedTop && <div className="floating-header-spacer" aria-hidden="true" />}
      {children}
      <SiteFooter />
      {showAssistant && <LandingAiAssistant />}
    </>
  );
}

export function ProductCard({ product: p, priority = false }: { product: Product; priority?: boolean }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { isFav, toggleFav, hasPurchased, isInCart, addToCart, downloadProduct, freeDownload, toast, getProductPricing } = useApp();
  const fav = isFav(p.id);
  const purchased = hasPurchased(p.id);
  const inCart = isInCart(p.id);
  const pricing = getProductPricing(p);
  const hasPromo = pricing.hasPromo;
  const thumbSrc = p.image_thumb || p.image_url;
  const sd = (p.short_description || '').trim();
  const shortDesc = sd ? (sd.length > 92 ? sd.slice(0, 92).trimEnd() + '…' : sd) : '';
  const loginRedirectUrl = `/connexion?redirect=${encodeURIComponent(pathname + search)}`;

  const warmProductView = () => {
    prefetchRoute('/produit');
    prefetchImage(p.image_url);
  };

  const ensureAuthenticated = (message: string) => {
    if (Auth.session()) return true;
    toast(message, 'info');
    prefetchRoute('/connexion');
    navigate(loginRedirectUrl);
    return false;
  };

  return (
    <article className="card product-card" data-id={p.id}>
      <Link
        to={`/produit?id=${p.id}`}
        className={`product-thumb grad-${p.color || 'indigo'}`}
        onMouseEnter={warmProductView}
        onFocus={warmProductView}
      >
        {thumbSrc ? (
          <img
            src={thumbSrc}
            alt={p.title}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
            referrerPolicy="no-referrer"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <i className={`fa-solid ${p.icon || 'fa-file'}`} aria-hidden="true" />
        )}
        {purchased ? (
          <span className="product-status-tag tag-purchased">Déjà acheté</span>
        ) : (
          <>
            {p.is_free && (
              <span className="product-status-tag tag-free">Gratuit</span>
            )}
            {hasPromo && (
              <span className="product-status-tag tag-promo">Promo</span>
            )}
            {!p.is_free && !hasPromo && p.featured && (
              <span className="product-status-tag tag-featured">Populaire</span>
            )}
          </>
        )}
        <button
          type="button"
          className={`fav-btn ${fav ? 'active' : ''}`}
          aria-label="Ajouter aux favoris"
          title="Favoris"
          onClick={e => {
            e.preventDefault();
            e.stopPropagation();
            toggleFav(p.id);
          }}
        >
          <i className={`${fav ? 'fa-solid' : 'fa-regular'} fa-heart`} />
        </button>
      </Link>
      <div className="product-body">
        <div className="product-kicker">
          <span>{p.type}</span>
          <span aria-hidden="true">·</span>
          <span>{p.level}{p.school_class ? ` (${p.school_class})` : ''}</span>
        </div>
        <h3 className="product-title">
          <Link to={`/produit?id=${p.id}`} onMouseEnter={warmProductView} onFocus={warmProductView}>{p.title}</Link>
        </h3>
        {shortDesc && <p className="product-short-desc">{shortDesc}</p>}
        <div className="product-meta">
          <Stars rating={p.rating} />
          <span>({p.reviews_count || 0})</span>
          <span aria-hidden="true">·</span>
          <span>{p.pages} p.</span>
          <span aria-hidden="true">·</span>
          <span>{p.downloads || 0} tél.</span>
        </div>
        <div className="product-footer">
          {pricing.isFree ? (
            <span className="price price-free">Gratuit</span>
          ) : hasPromo ? (
            <span className="price">
              {pricing.showOriginalCrossedOut && <s className="price-old">{fmtPrice(pricing.originalPrice)}</s>}{' '}
              <span className="price-promo">{fmtPrice(pricing.effectivePrice)}</span>
            </span>
          ) : (
            <span className="price">{fmtPrice(pricing.effectivePrice)}</span>
          )}

          <div className="product-actions">
            <Link
              className="product-detail-btn"
              to={`/produit?id=${p.id}`}
              aria-label={`Voir les détails de ${p.title}`}
              title="Voir les détails"
              onMouseEnter={warmProductView}
              onFocus={warmProductView}
            >
              <i className="fa-regular fa-eye" />
            </Link>
            {purchased ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void downloadProduct(p, 'purchased')}
              >
                <i className="fa-solid fa-download" /> Télécharger
              </button>
            ) : p.is_free ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  if (ensureAuthenticated('Connectez-vous pour obtenir ce document.')) {
                    freeDownload(p);
                  }
                }}
              >
                <i className="fa-solid fa-download" /> Obtenir
              </button>
            ) : inCart ? (
              <Link to="/panier" className="btn btn-outline btn-sm">
                <i className="fa-solid fa-check" /> Au panier
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  if (ensureAuthenticated('Connectez-vous pour commander ou acheter un document.')) {
                    addToCart(p);
                  }
                }}
              >
                <i className="fa-solid fa-cart-plus" /> Ajouter
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export function SkeletonCards({ count = 6 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <article key={i} className="card product-card skeleton-card" aria-hidden="true">
          <div className="skeleton skeleton-thumb" />
          <div className="product-body">
            <div className="skeleton skeleton-line" style={{ width: '85%' }} />
            <div className="skeleton skeleton-line" style={{ width: '60%' }} />
            <div className="skeleton skeleton-line" style={{ width: '40%', height: 10 }} />
            <div className="skeleton skeleton-line" style={{ width: '100%', height: 34, borderRadius: 10, marginTop: 14 }} />
          </div>
        </article>
      ))}
    </>
  );
}

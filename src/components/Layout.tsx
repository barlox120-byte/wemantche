import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Send } from 'lucide-react';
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
  const { toast } = useApp();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleaned = newsletterEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      toast('Veuillez saisir une adresse email valide.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/mail/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'fetch',
        },
        body: JSON.stringify({ email: cleaned, source: 'footer' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Impossible d’enregistrer votre inscription.');
      }
      setNewsletterEmail('');
      toast(json?.message || 'Merci ! Vous êtes bien inscrit à notre newsletter.', 'success');
    } catch (err: any) {
      toast(err?.message || 'Impossible d’enregistrer votre inscription.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer id="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand-col">
            <Link to="/" className="logo header-logo footer-brand-logo" aria-label="WEMANTCHE REDACTION - Accueil">
              <span className="logo-badge header-logo-badge">
                <picture style={{ width: '100%', height: '100%', display: 'block' }}>
                  <source srcSet="/assets/aistudio/logo_804242b8.webp" type="image/webp" />
                  <img
                    src="/assets/aistudio/logo_804242b8.jpg"
                    alt=""
                    width={44}
                    height={44}
                    loading="lazy"
                    decoding="async"
                  />
                </picture>
              </span>
              <span className="header-logo-text">
                <strong className="header-logo-title">WEMANTCHE</strong>
                <span className="header-logo-sub">REDACTION</span>
              </span>
            </Link>
          </div>

          <div>
            <h4>Explorer</h4>
            <Link to="/">Accueil</Link>
            <Link to="/catalogue" onMouseEnter={() => prefetchRoute('/catalogue')}>Catalogue</Link>
            <Link to="/commande-sur-mesure" onMouseEnter={() => prefetchRoute('/commande-sur-mesure')}>Commande sur mesure</Link>
            <Link to="/blog" onMouseEnter={() => prefetchRoute('/blog')}>Blog &amp; Conseils</Link>
          </div>

          <div>
            <h4>Services</h4>
            <Link to="/catalogue?cat=memoires" onMouseEnter={() => prefetchRoute('/catalogue')}>Mémoires &amp; Thèses</Link>
            <Link to="/catalogue?cat=business" onMouseEnter={() => prefetchRoute('/catalogue')}>Business plans</Link>
            <Link to="/catalogue?cat=cv" onMouseEnter={() => prefetchRoute('/catalogue')}>CV &amp; Lettres</Link>
            <Link to="/catalogue?cat=rapports" onMouseEnter={() => prefetchRoute('/catalogue')}>Rapports de stage</Link>
          </div>

          <div>
            <h4>Support</h4>
            <Link to="/espace-client" onMouseEnter={() => prefetchRoute('/espace-client')}>Espace client</Link>
            <Link to="/panier" onMouseEnter={() => prefetchRoute('/panier')}>Panier</Link>
            <Link to="/contact" onMouseEnter={() => prefetchRoute('/contact')}>Contact &amp; Devis</Link>
            <Link to="/mentions-legales" onMouseEnter={() => prefetchRoute('/mentions-legales')}>Mentions légales</Link>
            <Link to="/confidentialite" onMouseEnter={() => prefetchRoute('/confidentialite')}>Confidentialité</Link>
          </div>

          <div className="footer-newsletter-col">
            <h4>S&apos;abonner</h4>
            <form className="footer-newsletter-form" onSubmit={handleSubscribe} noValidate>
              <input
                type="email"
                value={newsletterEmail}
                onChange={e => setNewsletterEmail(e.target.value)}
                placeholder="Votre email"
                aria-label="Votre adresse email pour la newsletter"
                disabled={submitting}
              />
              <button type="submit" aria-label="S'abonner à la newsletter" disabled={submitting}>
                <Send size={15} />
              </button>
            </form>
            <p className="footer-newsletter-note">
              Rejoignez notre newsletter pour recevoir nos nouveaux modèles et offres.
            </p>
          </div>
        </div>

        <div className="footer-bottom">
          <span>Copyright © 2026 WEMANTCHE REDACTION. Tous droits réservés.</span>
          <div className="footer-legal-links">
            <Link to="/mentions-legales" onMouseEnter={() => prefetchRoute('/mentions-legales')}>Mentions légales</Link>
            <span aria-hidden="true">·</span>
            <Link to="/confidentialite" onMouseEnter={() => prefetchRoute('/confidentialite')}>Politique de confidentialité</Link>
          </div>
          <div className="footer-social-squares">
            <a href="#facebook" onClick={e => e.preventDefault()} aria-label="Facebook">
              <i className="fa-brands fa-facebook-f" />
            </a>
            <a href="#x" onClick={e => e.preventDefault()} aria-label="X">
              <i className="fa-brands fa-x-twitter" />
            </a>
            <a href="#linkedin" onClick={e => e.preventDefault()} aria-label="LinkedIn">
              <i className="fa-brands fa-linkedin-in" />
            </a>
            <a href="https://wa.me/2290149489871" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">
              <i className="fa-brands fa-whatsapp" />
            </a>
          </div>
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

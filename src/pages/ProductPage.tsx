import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Layout, ProductCard, Stars } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { API, fmtPrice, Store } from '../lib/api';
import { Auth } from '../lib/auth';
import { FileKit, Notify } from '../lib/files';
import { prefetchImage } from '../lib/prefetch';
import { applySeoMeta, buildProductSchemaGraph, truncateSeoText } from '../lib/seo';
import type { Product, ProductFile, Review } from '../types';

export default function ProductPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToCart, isFav, toggleFav, hasPurchased, isInCart, downloadProduct, freeDownload, toast, getProductPricing } = useApp();

  const id = searchParams.get('id');
  const isPreview = searchParams.get('preview') === '1' && Auth.isAdmin();

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [product, setProduct] = useState<Product | null>(null);
  const [similar, setSimilar] = useState<Product[]>([]);
  const [includedFiles, setIncludedFiles] = useState<ProductFile[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<'desc' | 'reviews'>('desc');

  const [revAuthor, setRevAuthor] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [submittingRev, setSubmittingRev] = useState(false);

  useEffect(() => {
    if (!id) {
      navigate('/catalogue');
      return;
    }
    let active = true;
    setLoading(true);
    setNotFound(false);
    setActiveImgIdx(0);

    const applyProduct = (prod: Product) => {
      if (!active) return;
      if (prod.deleted || (prod.status !== 'publié' && !isPreview)) {
        setNotFound(true);
        return;
      }
      setProduct(prod);
    };

    const applySimilar = (prod: Product, prodRes: { data: Product[] }) => {
      if (!active) return;
      const all = (prodRes.data || []).filter(p => p.status === 'publié' && !p.deleted);
      setSimilar(
        all
          .filter(x => x.id !== prod.id && (x.category === prod.category || x.type === prod.type))
          .sort((a, b) => (b.rating || 0) - (a.rating || 0))
          .slice(0, 4)
      );
    };

    const applyFiles = (pfRes: { data: ProductFile[] }) => {
      if (!active) return;
      setIncludedFiles(
        (pfRes.data || [])
          .filter(f => f.product_id === id && !f.deleted)
          .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      );
    };

    const applyReviews = (revRes: { data: Review[] }) => {
      if (!active) return;
      setReviews((revRes.data || []).filter(r => r.product_id === id && r.approved && !r.deleted));
    };

    let currentProd: Product | null = null;
    Promise.all([
      API.get<Product>('products', id, { onRevalidate: applyProduct }),
      API.list<Product>(
        'products',
        { status: 'publié', omit: 'description,extra_info,gallery', limit: 2000 },
        { onRevalidate: res => currentProd && applySimilar(currentProd, res) }
      ),
      API.list<ProductFile>('product_files', { product_id: id, omit: 'file_data', limit: 200 }, { onRevalidate: applyFiles }),
      API.list<Review>('reviews', { product_id: id, limit: 500 }, { onRevalidate: applyReviews })
    ])
      .then(([prod, prodRes, pfRes, revRes]) => {
        if (!active) return;
        currentProd = prod;
        applyProduct(prod);
        if (prod.deleted || (prod.status !== 'publié' && !isPreview)) return;

        let viewed = Store.get<string[]>('viewed', []);
        viewed = [id, ...viewed.filter(v => v !== id)].slice(0, 12);
        Store.set('viewed', viewed);

        applySimilar(prod, prodRes);
        applyFiles(pfRes);
        applyReviews(revRes);
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, isPreview, navigate]);

  useEffect(() => {
    if (notFound) {
      applySeoMeta({
        title: 'Document introuvable — WEMANTCHE REDACTION',
        description: "Ce document n'est plus disponible dans notre catalogue.",
        noindex: true
      });
      return;
    }
    if (!product) return;
    const pricing = getProductPricing(product);
    const priceLabel = pricing.isFree ? 'Gratuit' : `${pricing.effectivePrice.toLocaleString('fr-FR')} FCFA`;
    const desc = truncateSeoText(
      product.short_description ||
        `${product.title} — ${product.type} (${product.pages} pages, niveau ${product.level}, ${priceLabel}). Téléchargement immédiat Word/PDF.`,
      158
    );
    applySeoMeta({
      title: `${product.title} — WEMANTCHE REDACTION`,
      description: desc,
      canonicalPath: `/produit?id=${encodeURIComponent(product.id)}`,
      ogType: 'product',
      image: product.image_url || undefined,
      imageAlt: product.title,
      keywords: [product.type, product.level, product.category, ...(product.tags || [])].filter(Boolean),
      noindex: isPreview || product.status !== 'publié',
      productPrice: pricing.isFree ? 0 : pricing.effectivePrice,
      productCurrency: 'XOF',
      productAvailability: 'instock',
      schema: buildProductSchemaGraph(product, pricing.effectivePrice, reviews)
    });
  }, [product, reviews, notFound, isPreview, getProductPricing]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setSubmittingRev(true);
    try {
      await API.create('reviews', {
        product_id: product.id,
        author: revAuthor.trim(),
        rating: revRating,
        comment: revComment.trim(),
        approved: false
      });
      await Notify.send(
        'admin@wemantche.com',
        'Nouvel avis à modérer',
        `${revAuthor.trim()} a noté « ${product.title.slice(0, 48)} » (${revRating}/5).`,
        '/admin'
      );
      toast('Merci ! Votre avis sera publié après modération.');
      setRevAuthor('');
      setRevRating(5);
      setRevComment('');
    } catch {
      toast("Erreur lors de l'envoi de votre avis.", 'error');
    } finally {
      setSubmittingRev(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <main className="container" style={{ padding: '36px 20px 70px' }}>
          <div className="product-layout" style={{ marginTop: 20 }}>
            <div className="skeleton" style={{ height: 420, borderRadius: 20 }} />
            <div>
              <div className="skeleton" style={{ height: 36, marginBottom: 14 }} />
              <div className="skeleton" style={{ height: 20, width: '60%', marginBottom: 24 }} />
              <div className="skeleton" style={{ height: 120 }} />
            </div>
          </div>
        </main>
      </Layout>
    );
  }

  if (notFound || !product) {
    return (
      <Layout>
        <main className="container" style={{ padding: '36px 20px 70px' }}>
          <div className="empty-state">
            <i className="fa-solid fa-triangle-exclamation" />
            Document introuvable.
            <br />
            <br />
            <Link className="btn btn-primary btn-sm" to="/catalogue">
              Retour au catalogue
            </Link>
          </div>
        </main>
      </Layout>
    );
  }

  const p = product;
  const fav = isFav(p.id);
  const purchased = hasPurchased(p.id);
  const inCart = isInCart(p.id);
  const pricing = getProductPricing(p);
  const hasPromo = pricing.hasPromo;
  const gallery = [p.image_url, ...(Array.isArray(p.gallery) ? p.gallery : [])].filter(Boolean) as string[];
  gallery.slice(1, 6).forEach(src => prefetchImage(src));

  return (
    <Layout>
      {isPreview && (
        <div
          role="status"
          style={{
            background: 'linear-gradient(90deg,#f59e0b,#d97706)',
            color: '#fff',
            padding: '10px 20px',
            textAlign: 'center',
            fontSize: '.9rem',
            fontWeight: 600
          }}
        >
          <i className="fa-regular fa-eye" /> Mode prévisualisation administrateur — statut : « {p.status} ». Cette page n&apos;est pas
          visible du public tant que le produit n&apos;est pas publié.
        </div>
      )}

      <main className="container" style={{ padding: '36px 20px 70px' }}>
        <div className="breadcrumb">
          <Link to="/">Accueil</Link> / <Link to="/catalogue">Catalogue</Link> /{' '}
          <Link to={`/catalogue?cat=${p.category}`}>{p.type}</Link> / {p.title.slice(0, 40)}…
        </div>

        <div className="product-layout" style={{ marginTop: 20 }}>
          {/* Visual / Gallery */}
          <div className="card product-preview">
            <div className={`preview-main grad-${p.color || 'indigo'}`} style={{ position: 'relative' }}>
              {gallery.length ? (
                <img
                  src={gallery[activeImgIdx] || gallery[0]}
                  alt={p.title}
                  loading="eager"
                  fetchPriority="high"
                  decoding="sync"
                  referrerPolicy="no-referrer"
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <i className={`fa-solid ${p.icon || 'fa-file'}`} />
              )}
              <span className="product-type-badge" style={{ top: 16, left: 16 }}>
                {p.type}
              </span>
              {purchased ? (
                <span className="badge badge-green" style={{ position: 'absolute', top: 16, right: 16, zIndex: 2 }}>
                  <i className="fa-solid fa-circle-check" /> Déjà acheté
                </span>
              ) : (
                <>
                  {p.is_free && (
                    <span className="badge badge-green" style={{ position: 'absolute', top: 16, right: 16, zIndex: 2 }}>
                      <i className="fa-solid fa-gift" /> Gratuit
                    </span>
                  )}
                  {hasPromo && (
                    <span className="badge" style={{ position: 'absolute', top: 16, right: 16, zIndex: 2, background: '#f43f5e', color: '#fff' }}>
                      <i className="fa-solid fa-tag" /> {pricing.promoSource === 'category' ? 'Promo catégorie' : 'Promotion'}
                    </span>
                  )}
                </>
              )}
            </div>

            {gallery.length > 1 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '12px 16px 0' }} aria-label="Galerie d'images">
                {gallery.map((g, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveImgIdx(i)}
                    aria-label={`Image ${i + 1}`}
                    style={{
                      width: 62,
                      height: 48,
                      borderRadius: 8,
                      overflow: 'hidden',
                      border: `2px solid ${i === activeImgIdx ? 'var(--primary)' : 'transparent'}`,
                      padding: 0,
                      background: 'none'
                    }}
                  >
                    <img src={g} alt="" loading="eager" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  </button>
                ))}
              </div>
            )}

            <div className="preview-pages" aria-label="Aperçu des pages (flouté)">
              <div className="preview-page">
                <i className="fa-regular fa-file-lines" />
                &nbsp;Page 1
              </div>
              <div className="preview-page">
                <i className="fa-regular fa-file-lines" />
                &nbsp;Page 2
              </div>
              <div className="preview-page">
                <i className="fa-regular fa-file-lines" />
                &nbsp;Page 3
              </div>
            </div>
            <p style={{ textAlign: 'center', fontSize: '.8rem', color: 'var(--text-muted)', padding: '0 18px 16px', margin: 0 }}>
              {p.is_free ? (
                <>
                  <i className="fa-solid fa-gift" style={{ color: '#10b981' }} /> Document gratuit — téléchargement direct, sans paiement.
                </>
              ) : (
                <>
                  <i className="fa-solid fa-lock" /> Aperçu protégé — le document complet est débloqué après l&apos;achat.
                </>
              )}
            </p>
          </div>

          {/* Info column */}
          <div>
            <h1 style={{ fontSize: 'clamp(1.4rem,3vw,1.9rem)', margin: '0 0 10px', fontWeight: 800 }}>{p.title}</h1>
            {p.short_description && (
              <p style={{ color: 'var(--text-muted)', fontSize: '.98rem', margin: '0 0 14px' }}>{p.short_description}</p>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 18 }}>
              <Stars rating={p.rating} />
              <span style={{ color: 'var(--text-muted)', fontSize: '.9rem' }}>
                {p.rating || '—'} · {p.reviews_count || 0} avis
              </span>
              <span className="badge badge-green">
                <i className="fa-solid fa-download" /> {p.downloads || 0} téléchargements
              </span>
            </div>

            <div className="card" style={{ padding: 20, marginBottom: 22 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: '.92rem' }}>
                <div>
                  <i className="fa-regular fa-file-lines" style={{ color: 'var(--primary)' }} /> &nbsp;<b>{p.pages}</b> pages
                </div>
                <div>
                  <i className="fa-solid fa-layer-group" style={{ color: 'var(--primary)' }} /> &nbsp;Niveau :{' '}
                  <b>
                    {p.level}
                    {p.school_class ? ` · ${p.school_class}` : ''}
                  </b>
                </div>
                <div>
                  <i className="fa-solid fa-language" style={{ color: 'var(--primary)' }} /> &nbsp;{p.language}
                </div>
                <div>
                  <i className="fa-regular fa-file-zipper" style={{ color: 'var(--primary)' }} /> &nbsp;
                  {Array.isArray(p.formats) && p.formats.length
                    ? p.formats.map(f => (
                        <span key={f} className="badge badge-blue" style={{ margin: '0 4px 4px 0' }}>
                          {f}
                        </span>
                      ))
                    : p.format || '—'}
                </div>
                <div>
                  <i className="fa-solid fa-folder-open" style={{ color: 'var(--primary)' }} /> &nbsp;Catégorie :{' '}
                  <b>{p.type || p.category || '—'}</b>
                  {p.subcategory ? ` · ${p.subcategory}` : ''}
                </div>
                {p.author && (
                  <div>
                    <i className="fa-regular fa-user" style={{ color: 'var(--primary)' }} /> &nbsp;Auteur : <b>{p.author}</b>
                  </div>
                )}
              </div>
            </div>

            {Array.isArray(p.advantages) && p.advantages.length > 0 && (
              <div className="card" style={{ padding: 20, marginBottom: 22 }}>
                <h3 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: 700 }}>
                  <i className="fa-solid fa-circle-check" style={{ color: '#10b981' }} /> Ce que vous y gagnez
                </h3>
                <ul style={{ margin: 0, paddingLeft: 4, listStyle: 'none', display: 'grid', gap: 8, fontSize: '.92rem' }}>
                  {p.advantages.map((a, idx) => (
                    <li key={idx}>
                      <i className="fa-solid fa-check" style={{ color: '#10b981', marginRight: 8 }} />
                      {a}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 22 }}>
              {pricing.isFree ? (
                <>
                  <span className="price" style={{ fontSize: '2rem', color: '#10b981' }}>
                    Gratuit
                  </span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '.88rem' }}>Téléchargement direct</span>
                </>
              ) : hasPromo ? (
                <>
                  {pricing.showOriginalCrossedOut && (
                    <s style={{ color: 'var(--text-muted)', fontSize: '1.15rem' }}>{fmtPrice(pricing.originalPrice)}</s>
                  )}
                  <span className="price" style={{ fontSize: '2rem', color: '#f43f5e' }}>
                    {fmtPrice(pricing.effectivePrice)}
                  </span>
                  {pricing.discountPercent > 0 && (
                    <span className="badge" style={{ background: 'rgba(244,63,94,.12)', color: '#f43f5e' }}>
                      −{pricing.discountPercent}%
                    </span>
                  )}
                  {pricing.promoSource === 'category' && (
                    <span className="badge" style={{ background: 'rgba(244,63,94,.12)', color: '#f43f5e' }}>
                      Prix unique catégorie
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="price" style={{ fontSize: '2rem' }}>
                    {fmtPrice(pricing.effectivePrice)}
                  </span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '.88rem' }}>Téléchargement immédiat après paiement</span>
                </>
              )}
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
              {purchased ? (
                <>
                  <button
                    className="btn btn-primary"
                    onClick={() => void downloadProduct(p, 'purchased')}
                    style={{ flex: 1, minWidth: 190 }}
                  >
                    <i className="fa-solid fa-download" /> Télécharger le document
                  </button>
                  <Link to="/espace-client" className="btn btn-outline" style={{ flex: 1, minWidth: 190 }}>
                    <i className="fa-regular fa-folder-open" /> Mes commandes
                  </Link>
                </>
              ) : p.is_free ? (
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    if (!Auth.session()) {
                      toast('Connectez-vous pour obtenir ce document.', 'info');
                      navigate(`/connexion?redirect=${encodeURIComponent(`/produit?id=${p.id}`)}`);
                      return;
                    }
                    freeDownload(p);
                  }}
                  style={{ flex: 1, minWidth: 190 }}
                >
                  <i className="fa-solid fa-download" /> Télécharger gratuitement
                </button>
              ) : (
                <>
                  {inCart ? (
                    <Link to="/panier" className="btn btn-outline" style={{ flex: 1, minWidth: 190 }}>
                      <i className="fa-solid fa-check" /> Déjà dans le panier
                    </Link>
                  ) : (
                    <button
                      className="btn btn-primary"
                      onClick={() => {
                        if (!Auth.session()) {
                          toast('Connectez-vous pour acheter ce document.', 'info');
                          navigate(`/connexion?redirect=${encodeURIComponent(`/produit?id=${p.id}`)}`);
                          return;
                        }
                        addToCart(p);
                      }}
                      style={{ flex: 1, minWidth: 190 }}
                    >
                      <i className="fa-solid fa-cart-plus" /> Ajouter au panier
                    </button>
                  )}
                  <button
                    className="btn btn-accent"
                    onClick={() => {
                      if (!Auth.session()) {
                        toast('Connectez-vous pour acheter ce document.', 'info');
                        navigate(`/connexion?redirect=${encodeURIComponent(`/produit?id=${p.id}`)}`);
                        return;
                      }
                      if (addToCart(p)) navigate('/panier');
                    }}
                    style={{ flex: 1, minWidth: 190 }}
                  >
                    <i className="fa-solid fa-bolt" /> {inCart ? 'Finaliser l’achat' : 'Acheter maintenant'}
                  </button>
                </>
              )}
              <button className="btn btn-outline" onClick={() => toggleFav(p.id)} aria-label="Favoris">
                <i className={`${fav ? 'fa-solid' : 'fa-regular'} fa-heart`} style={fav ? { color: '#e11d48' } : undefined} />
              </button>
            </div>

            {purchased && (
              <p className="m-0 mb-4 flex items-center gap-2 text-sm font-medium text-emerald-700">
                <i className="fa-solid fa-circle-check" aria-hidden="true" />
                <span>Vous avez déjà acheté ce document. Vous pouvez le télécharger à tout moment.</span>
              </p>
            )}

            {!Auth.session() && (
              <p style={{ fontSize: '.84rem', color: 'var(--text-muted)', margin: '0 0 18px' }}>
                <i className="fa-solid fa-lock" style={{ color: 'var(--primary)' }} /> Connexion requise pour commander ou acheter un document.{' '}
                <Link
                  to={`/connexion?redirect=${encodeURIComponent(`/produit?id=${p.id}`)}`}
                  style={{ color: 'var(--primary)', fontWeight: 600 }}
                >
                  Se connecter / Créer un compte
                </Link>
              </p>
            )}

            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: '.85rem', color: 'var(--text-muted)' }}>
              <span>
                <i className="fa-solid fa-shield-halved" style={{ color: '#10b981' }} /> Paiement sécurisé
              </span>
              <span>
                <i className="fa-solid fa-bolt" style={{ color: '#f59e0b' }} /> Téléchargement instantané
              </span>
              <span>
                <i className="fa-solid fa-headset" style={{ color: 'var(--primary)' }} /> Support 7j/7
              </span>
            </div>

            <div style={{ marginTop: 18, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {(p.tags || []).map(t => (
                <Link key={t} to={`/catalogue?q=${encodeURIComponent(t)}`} className="badge badge-blue">
                  #{t}
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Documents inclus */}
        {includedFiles.length > 0 && (
          <section style={{ marginTop: 48 }}>
            <div className="section-head">
              <span className="kicker">Contenu du pack</span>
              <h2>Documents inclus</h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(290px,1fr))', gap: 16 }}>
              {includedFiles.map(f => (
                <div key={f.id} className="card" style={{ padding: 18, display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                  {f.cover_image ? (
                    <img
                      src={f.cover_image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      style={{ width: 74, height: 56, objectFit: 'cover', borderRadius: 10, flexShrink: 0 }}
                    />
                  ) : (
                    <span
                      style={{
                        flexShrink: 0,
                        width: 54,
                        height: 54,
                        borderRadius: 12,
                        display: 'grid',
                        placeItems: 'center',
                        background: 'rgba(27,100,176,.1)',
                        color: 'var(--primary)',
                        fontSize: '1.4rem'
                      }}
                    >
                      <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} />
                    </span>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <b style={{ display: 'block', fontSize: '.95rem' }}>{f.title || f.file_name}</b>
                    {f.description && <p style={{ margin: '4px 0 6px', color: 'var(--text-muted)', fontSize: '.85rem' }}>{f.description}</p>}
                    <span style={{ fontSize: '.78rem', color: 'var(--text-muted)' }}>
                      <span className="badge badge-blue" style={{ marginRight: 6 }}>
                        {(f.file_ext || '').toUpperCase()}
                      </span>
                      {f.file_size ? FileKit.fmtSize(f.file_size) : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Onglets description / avis */}
        <section style={{ marginTop: 54 }}>
          <div className="tabs" role="tablist">
            <button className={activeTab === 'desc' ? 'active' : ''} role="tab" onClick={() => setActiveTab('desc')}>
              Description
            </button>
            <button className={activeTab === 'reviews' ? 'active' : ''} role="tab" onClick={() => setActiveTab('reviews')}>
              Avis clients ({reviews.length})
            </button>
          </div>

          {activeTab === 'desc' ? (
            <div className="tab-pane">
              <div className="card" style={{ padding: 26, fontSize: '.98rem' }} dangerouslySetInnerHTML={{ __html: p.description }} />
              {p.extra_info && (
                <div className="card" style={{ padding: 26, fontSize: '.95rem', marginTop: 18 }}>
                  <h3 style={{ marginTop: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                    <i className="fa-solid fa-circle-info" style={{ color: 'var(--primary)' }} /> Informations complémentaires
                  </h3>
                  <div style={{ whiteSpace: 'pre-line' }}>{p.extra_info}</div>
                </div>
              )}
            </div>
          ) : (
            <div className="tab-pane">
              <div>
                {reviews.length ? (
                  reviews.map(r => (
                    <div key={r.id} className="review-item">
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                        <b>{r.author}</b>
                        <Stars rating={r.rating} />
                      </div>
                      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '.93rem' }}>{r.comment}</p>
                    </div>
                  ))
                ) : (
                  <div className="empty-state">
                    <i className="fa-regular fa-comment" />
                    Aucun avis pour le moment. Soyez le premier !
                  </div>
                )}
              </div>

              <div className="card" style={{ padding: 24, marginTop: 26 }}>
                <h3 style={{ marginTop: 0, fontWeight: 700 }}>Laisser un avis</h3>
                <form onSubmit={handleReviewSubmit}>
                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label" htmlFor="review-author">
                        Votre nom
                      </label>
                      <input
                        className="form-input"
                        id="review-author"
                        required
                        maxLength={60}
                        value={revAuthor}
                        onChange={e => setRevAuthor(e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="review-rating">
                        Note
                      </label>
                      <select
                        className="form-select"
                        id="review-rating"
                        value={revRating}
                        onChange={e => setRevRating(parseInt(e.target.value, 10))}
                      >
                        <option value={5}>★★★★★ Excellent</option>
                        <option value={4}>★★★★ Très bien</option>
                        <option value={3}>★★★ Bien</option>
                        <option value={2}>★★ Moyen</option>
                        <option value={1}>★ Décevant</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="review-comment">
                      Votre commentaire
                    </label>
                    <textarea
                      className="form-textarea"
                      id="review-comment"
                      required
                      maxLength={600}
                      value={revComment}
                      onChange={e => setRevComment(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={submittingRev}>
                    <i className="fa-regular fa-paper-plane" /> Publier mon avis
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>

        {/* Documents similaires */}
        {similar.length > 0 && (
          <section style={{ marginTop: 60 }}>
            <div className="section-head">
              <span className="kicker">À découvrir</span>
              <h2>Documents similaires</h2>
            </div>
            <div className="products-grid">
              {similar.map(s => (
                <ProductCard key={s.id} product={s} />
              ))}
            </div>
          </section>
        )}
      </main>
    </Layout>
  );
}

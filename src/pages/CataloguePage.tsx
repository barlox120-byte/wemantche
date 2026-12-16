import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Layout, ProductCard, SkeletonCards } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { API, fmtPrice } from '../lib/api';
import { isCategoryPromoActive } from '../lib/pricing';
import { applySeoMeta, buildCatalogueSchemaGraph } from '../lib/seo';
import type { Category, Product } from '../types';

const PER_PAGE = 9;

export default function CataloguePage() {
  const [searchParams] = useSearchParams();
  const { isFav, getProductPricing } = useApp();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [searchInput, setSearchInput] = useState(searchParams.get('q') || '');
  const [q, setQ] = useState((searchParams.get('q') || '').trim().toLowerCase());
  const [cats, setCats] = useState<string[]>(searchParams.get('cat') ? [searchParams.get('cat')!] : []);
  const [levels, setLevels] = useState<string[]>([]);
  const [maxPrice, setMaxPrice] = useState(30000);
  const [favsOnly, setFavsOnly] = useState(false);
  const [freeOnly, setFreeOnly] = useState(false);
  const [sort, setSort] = useState('popular');
  const [listView, setListView] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    const applyProducts = (res: { data: Product[] }) => {
      if (!active) return;
      setProducts((res.data || []).filter(p => p.status === 'publié' && !p.deleted));
    };
    const applyCategories = (res: { data: Category[] }) => {
      if (!active) return;
      setCategories((res.data || []).filter(c => !c.deleted && c.active !== false));
    };

    Promise.all([
      API.list<Product>('products', { status: 'publié', omit: 'extra_info,gallery', limit: 2000 }, { onRevalidate: applyProducts }),
      API.list<Category>('categories', {}, { onRevalidate: applyCategories })
    ])
      .then(([prodRes, catRes]) => {
        applyProducts(prodRes);
        applyCategories(catRes);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Sync URL params if navigated via header/footer links
  useEffect(() => {
    const paramQ = searchParams.get('q');
    const paramCat = searchParams.get('cat');
    if (paramQ !== null) {
      setSearchInput(paramQ);
      setQ(paramQ.trim().toLowerCase());
      setPage(1);
    }
    if (paramCat) {
      setCats([paramCat]);
      setPage(1);
    }
  }, [searchParams]);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(searchInput.trim().toLowerCase());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const availableLevels = useMemo(() => [...new Set(products.map(p => p.level))].sort(), [products]);

  const activePromoCats = useMemo(
    () => categories.filter(c => isCategoryPromoActive(c) && (!cats.length || cats.includes(c.slug))),
    [categories, cats]
  );

  const filtered = useMemo(() => {
    const items = products.filter(p => {
      if (q) {
        const hay = (p.title + ' ' + p.description + ' ' + (p.tags || []).join(' ') + ' ' + p.type).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (cats.length && !cats.includes(p.category)) return false;
      if (levels.length && !levels.includes(p.level)) return false;
      const eff = getProductPricing(p).effectivePrice;
      if (!p.is_free && eff > maxPrice) return false;
      if (favsOnly && !isFav(p.id)) return false;
      if (freeOnly && !p.is_free) return false;
      return true;
    });

    const sorters: Record<string, (a: Product, b: Product) => number> = {
      popular: (a, b) => (b.downloads || 0) - (a.downloads || 0),
      rating: (a, b) => (b.rating || 0) - (a.rating || 0),
      'price-asc': (a, b) => getProductPricing(a).effectivePrice - getProductPricing(b).effectivePrice,
      'price-desc': (a, b) => getProductPricing(b).effectivePrice - getProductPricing(a).effectivePrice,
      recent: (a, b) => (b.created_at || 0) - (a.created_at || 0)
    };
    return [...items].sort(sorters[sort] || sorters.popular);
  }, [products, q, cats, levels, maxPrice, favsOnly, freeOnly, sort, isFav, getProductPricing]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  useEffect(() => {
    const activeCatSlug = cats.length === 1 ? cats[0] : undefined;
    const activeCat = activeCatSlug ? categories.find(c => c.slug === activeCatSlug) : undefined;
    applySeoMeta({
      title: activeCat
        ? `${activeCat.name} — Catalogue WEMANTCHE REDACTION`
        : 'Catalogue de documents — WEMANTCHE REDACTION',
      description: activeCat?.description
        ? `${activeCat.description} Téléchargez nos documents ${activeCat.name.toLowerCase()} en Word et PDF avec paiement sécurisé.`
        : 'Parcourez notre catalogue de mémoires, thèses, business plans, rapports de stage et CV prêts à télécharger immédiatement en Word et PDF.',
      canonicalPath: activeCatSlug ? `/catalogue?cat=${encodeURIComponent(activeCatSlug)}` : '/catalogue',
      keywords: [
        'catalogue documents académiques',
        'modèles de mémoires',
        'business plans prêts à télécharger',
        'rapports de stage PDF Word',
        ...(activeCat ? [activeCat.name] : [])
      ],
      schema: buildCatalogueSchemaGraph(filtered, categories, activeCatSlug)
    });
  }, [cats, categories, filtered]);

  const toggleArr = (val: string, arr: string[], setter: React.Dispatch<React.SetStateAction<string[]>>) => {
    setter(arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val]);
    setPage(1);
  };

  const resetFilters = () => {
    setSearchInput('');
    setQ('');
    setCats([]);
    setLevels([]);
    setMaxPrice(30000);
    setFavsOnly(false);
    setFreeOnly(false);
    setSort('popular');
    setPage(1);
  };

  return (
    <Layout>
      <section className="page-header">
        <div className="container">
          <div className="breadcrumb">
            <Link to="/">Accueil</Link> / Catalogue
          </div>
          <span className="contact-eyebrow">Bibliothèque de modèles</span>
          <h1>Catalogue de documents</h1>
          <p>Trouvez le document parfait parmi notre bibliothèque professionnelle.</p>
        </div>
      </section>

      <main className="container" style={{ padding: '34px 20px 70px' }}>
        <div className="catalog-layout">
          <aside className="card filters-panel" aria-label="Filtres">
            <h3>
              <i className="fa-solid fa-sliders" /> Filtres
            </h3>

            <div className="filter-block">
              <h4>Recherche</h4>
              <input
                type="search"
                className="form-input"
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                placeholder="Mots-clés…"
                aria-label="Recherche"
              />
            </div>

            <div className="filter-block">
              <h4>Catégories</h4>
              <div style={{ maxHeight: 240, overflowY: 'auto' }}>
                {categories.map(c => (
                  <label key={c.id} className="filter-check" style={{ justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <input type="checkbox" checked={cats.includes(c.slug)} onChange={() => toggleArr(c.slug, cats, setCats)} />
                      <span>{c.name}</span>
                    </span>
                    {isCategoryPromoActive(c) && (
                      <span
                        className="badge"
                        style={{
                          fontSize: '.68rem',
                          padding: '2px 6px',
                          background: 'rgba(244,63,94,.12)',
                          color: '#e11d48',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {fmtPrice(c.promo_price!)}
                      </span>
                    )}
                  </label>
                ))}
              </div>
            </div>

            <div className="filter-block">
              <h4>Niveau</h4>
              <div>
                {availableLevels.map(l => (
                  <label key={l} className="filter-check">
                    <input type="checkbox" checked={levels.includes(l)} onChange={() => toggleArr(l, levels, setLevels)} />
                    <span>{l}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="filter-block">
              <h4>
                Prix maximum : <b>{fmtPrice(maxPrice)}</b>
              </h4>
              <input
                type="range"
                min={3000}
                max={30000}
                step={500}
                value={maxPrice}
                onChange={e => {
                  setMaxPrice(parseInt(e.target.value, 10));
                  setPage(1);
                }}
                style={{ width: '100%', accentColor: 'var(--primary)' }}
              />
            </div>

            <div className="filter-block">
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={freeOnly}
                  onChange={e => {
                    setFreeOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <i className="fa-solid fa-gift" style={{ color: '#10b981' }} /> Documents gratuits uniquement
              </label>
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={favsOnly}
                  onChange={e => {
                    setFavsOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                Mes favoris uniquement
              </label>
            </div>

            <button className="btn btn-outline btn-sm btn-block" onClick={resetFilters}>
              <i className="fa-solid fa-rotate-left" /> Réinitialiser
            </button>
          </aside>

          <section>
            <div className="catalog-toolbar">
              <span className="result-count">
                {loading
                  ? 'Chargement…'
                  : `${filtered.length} document${filtered.length > 1 ? 's' : ''} trouvé${filtered.length > 1 ? 's' : ''}`}
              </span>
              <select
                className="form-select"
                value={sort}
                onChange={e => setSort(e.target.value)}
                style={{ width: 'auto' }}
                aria-label="Trier par"
              >
                <option value="popular">Plus téléchargés</option>
                <option value="rating">Mieux notés</option>
                <option value="price-asc">Prix croissant</option>
                <option value="price-desc">Prix décroissant</option>
                <option value="recent">Plus récents</option>
              </select>
              <div className="view-toggle" role="group" aria-label="Mode d'affichage">
                <button className={!listView ? 'active' : ''} aria-label="Vue grille" onClick={() => setListView(false)}>
                  <i className="fa-solid fa-grip" />
                </button>
                <button className={listView ? 'active' : ''} aria-label="Vue liste" onClick={() => setListView(true)}>
                  <i className="fa-solid fa-list" />
                </button>
              </div>
            </div>

            {activePromoCats.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  padding: '10px 14px',
                  marginBottom: 16,
                  borderRadius: 12,
                  background: 'rgba(244,63,94,0.08)',
                  border: '1px solid rgba(244,63,94,0.22)',
                  fontSize: '.88rem',
                  color: '#be123c'
                }}
              >
                <i className="fa-solid fa-tags" />
                <span>
                  <b>Promo catégorie :</b>{' '}
                  {activePromoCats.map((c, idx) => (
                    <React.Fragment key={c.id}>
                      {idx > 0 ? ' · ' : ''}
                      <button
                        type="button"
                        onClick={() => {
                          setCats([c.slug]);
                          setPage(1);
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          color: 'inherit',
                          fontWeight: 700,
                          textDecoration: 'underline',
                          cursor: 'pointer'
                        }}
                      >
                        {c.name}
                      </button>{' '}
                      à <b>{fmtPrice(c.promo_price!)}</b>
                    </React.Fragment>
                  ))}
                </span>
              </div>
            )}

            <div className={`products-grid ${listView ? 'list-view' : ''}`}>
              {loading ? (
                <SkeletonCards count={6} />
              ) : error ? (
                <div className="empty-state" style={{ gridColumn: '1/-1' }}>
                  <i className="fa-solid fa-triangle-exclamation" />
                  Erreur de chargement du catalogue.
                </div>
              ) : pageItems.length ? (
                pageItems.map((p, idx) => <ProductCard key={p.id} product={p} priority={idx < 6} />)
              ) : (
                <div className="empty-state" style={{ gridColumn: '1/-1' }}>
                  <i className="fa-regular fa-folder-open" />
                  Aucun document ne correspond à vos critères.
                  <br />
                  <br />
                  <button className="btn btn-outline btn-sm" onClick={resetFilters}>
                    Réinitialiser les filtres
                  </button>
                </div>
              )}
            </div>

            {totalPages > 1 && (
              <nav className="pagination" aria-label="Pagination">
                <button
                  disabled={safePage === 1}
                  aria-label="Page précédente"
                  onClick={() => {
                    setPage(safePage - 1);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <i className="fa-solid fa-chevron-left" />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                  <button
                    key={n}
                    className={n === safePage ? 'active' : ''}
                    onClick={() => {
                      setPage(n);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    {n}
                  </button>
                ))}
                <button
                  disabled={safePage === totalPages}
                  aria-label="Page suivante"
                  onClick={() => {
                    setPage(safePage + 1);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <i className="fa-solid fa-chevron-right" />
                </button>
              </nav>
            )}
          </section>
        </div>
      </main>
    </Layout>
  );
}

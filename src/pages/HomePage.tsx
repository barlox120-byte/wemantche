import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ChevronDown, FileCheck2, FileText, GraduationCap, Search, ShieldCheck, SlidersHorizontal, Sparkles, TrendingUp } from 'lucide-react';
import { Layout, ProductCard, Stars } from '../components/Layout';
import { DocTypeShowcaseCard } from '../components/CategoryShowcaseCard';
import { BlurText } from '../components/reactbits/BlurText';
import { Magnet } from '../components/reactbits/Magnet';
import { SpotlightTiltCard } from '../components/reactbits/SpotlightTiltCard';
import { API, Store } from '../lib/api';
import { prefetchRoute } from '../lib/prefetch';
import { applySeoMeta, buildHomeSchemaGraph, HOME_FAQS } from '../lib/seo';
import heroStudentImg from '../assets/images/hero_wemantche_student_1796904243842.jpg';
import heroStudentWebp from '../assets/images/hero_wemantche_student_1796904243842.webp';
import ctaWriterImg from '../assets/images/cta_wemantche_writer_1796906242172.jpg';
import ctaWriterWebp from '../assets/images/cta_wemantche_writer_1796906242172.webp';
import { SITE_DOC_TYPES } from '../data/configuratorData';
import type { DocType, Product, Testimonial } from '../types';


const HIDDEN_KICKER_IDS = new Set([
  'dt-expose',
  'dt-expose-livre',
  'dt-mini-memoire',
  'dt-memoire',
  'dt-these',
  'dt-etude',
  'dt-projet'
]);

export default function HomePage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const [products, setProducts] = useState<Product[]>([]);
  const [docTypes, setDocTypes] = useState<DocType[]>(SITE_DOC_TYPES.filter(dt => dt.id !== 'dt-autre'));
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [heroPhotoFailed, setHeroPhotoFailed] = useState(false);
  const [bannerPhotoFailed, setBannerPhotoFailed] = useState(false);
  const [catQuery, setCatQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const temTrackRef = useRef<HTMLDivElement>(null);
  const temPaused = useRef(false);
  const mobileBandRef = useRef<HTMLDivElement | null>(null);
  const mobileBandPaused = useRef(false);
  const mobileBandPos = useRef(0);
  const mobileBandDir = useRef(1);

  useEffect(() => {
    applySeoMeta({
      title: 'WEMANTCHE REDACTION — Mémoires, Business Plans & CV sur mesure',
      description:
        "Commandez vos mémoires, thèses, business plans, rapports de stage et CV sur mesure, ou téléchargez nos modèles prêts à l'emploi. Livraison Word/PDF, paiement Mobile Money.",
      canonicalPath: '/',
      keywords: [
        'WEMANTCHE REDACTION',
        'rédaction mémoire sur mesure',
        'business plan FCFA',
        'rapport de stage',
        'CV professionnel',
        'thèse doctorat',
        'documents académiques Cotonou Bénin'
      ],
      schema: buildHomeSchemaGraph(docTypes, products, HOME_FAQS)
    });
  }, [docTypes, products]);

  // Load products and testimonials
  useEffect(() => {
    let active = true;

    const applyProducts = (prodRes: { data: Product[] }) => {
      if (!active) return;
      setProducts((prodRes.data || []).filter(p => p.status === 'publié' && !p.deleted));
    };
    const applyTestimonials = (temRes: { data: Testimonial[] }) => {
      if (!active) return;
      setTestimonials(
        (temRes.data || [])
          .filter(t => t.visible && !t.deleted)
          .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      );
    };
    const applyDocTypes = (dtRes: { data: DocType[] }) => {
      if (!active) return;
      const activeDocs = (dtRes.data || [])
        .filter(d => !d.deleted && d.active !== false && d.id !== 'dt-autre')
        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      if (activeDocs.length) setDocTypes(activeDocs);
    };

    Promise.all([
      API.list<Product>('products', { status: 'publié', omit: 'description,extra_info,gallery', limit: 2000 }, { onRevalidate: applyProducts }),
      API.list<Testimonial>('testimonials', {}, { onRevalidate: applyTestimonials }),
      API.list<DocType>('doc_types', { limit: 2000 }, { onRevalidate: applyDocTypes })
    ])
      .then(([prodRes, temRes, dtRes]) => {
        applyProducts(prodRes);
        applyTestimonials(temRes);
        applyDocTypes(dtRes);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Testimonials carousel auto-scroll
  useEffect(() => {
    const track = temTrackRef.current;
    if (!track || !testimonials.length) return;
    const timer = window.setInterval(() => {
      if (temPaused.current || document.hidden) return;
      if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 10) {
        track.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        track.scrollBy({ left: 362, behavior: 'smooth' });
      }
    }, 5500);
    return () => clearInterval(timer);
  }, [testimonials]);

  const trimmedCatQuery = catQuery.trim().toLowerCase();
  const activeDocTypes = trimmedCatQuery
    ? docTypes.filter(dt => dt.name.toLowerCase().includes(trimmedCatQuery))
    : docTypes;

  // Défilement horizontal fluide sur une seule bande sur mobile (pause immédiate au toucher)
  useEffect(() => {
    mobileBandPaused.current = false;
    mobileBandDir.current = 1;
    mobileBandPos.current = 0;
    const track = mobileBandRef.current;
    if (track) track.scrollLeft = 0;
    if (prefersReducedMotion) return;

    let rafId = 0;
    const tick = () => {
      const node = mobileBandRef.current;
      if (!document.hidden && node && !mobileBandPaused.current) {
        const maxScroll = node.scrollWidth - node.clientWidth;
        if (maxScroll > 4) {
          let next = mobileBandPos.current + mobileBandDir.current * 0.45;
          if (next >= maxScroll) {
            next = maxScroll;
            mobileBandDir.current = -1;
          } else if (next <= 0) {
            next = 0;
            mobileBandDir.current = 1;
          }
          mobileBandPos.current = next;
          node.scrollLeft = next;
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [trimmedCatQuery, activeDocTypes.length, prefersReducedMotion]);

  const viewedIds = Store.get<string[]>('viewed', []);
  const viewedCats = [...new Set(products.filter(p => viewedIds.includes(p.id)).map(p => p.category))];
  const personalizedRecos = viewedIds.length
    ? products
        .filter(p => viewedCats.includes(p.category) && !viewedIds.includes(p.id))
        .sort((a, b) => (b.rating || 0) - (a.rating || 0))
        .slice(0, 4)
    : [];
  const recos =
    personalizedRecos.length > 0
      ? personalizedRecos
      : [...products].sort((a, b) => (b.downloads || 0) - (a.downloads || 0)).slice(0, 4);

  return (
    <Layout>
      <main>
        {/* SECTION 1 : HERO + BANDEAU CHIFFRES CLÉS */}
        <section className="hero-split-band" aria-label="Présentation WEMANTCHE REDACTION">
          {/* Rubans courbes organiques en arrière-plan */}
          <svg
            className="hero-organic-curves"
            viewBox="0 0 1440 760"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              className="hero-curve-shape"
              d="M-60,440 C160,120 340,120 430,360 C510,565 720,600 840,340 C950,95 1190,40 1510,250 L1510,0 L1240,0 C1050,60 930,190 830,360 C720,545 550,490 465,280 C370,50 140,80 -60,260 Z"
            />
            <path
              className="hero-curve-shape"
              d="M840,760 C980,580 1220,520 1500,620 L1500,760 Z"
            />
          </svg>

          <div className="container hero-split-container">
            <div className="hero-split-grid">
              {/* Colonne gauche : Titre fort + sous-titre + CTA */}
              <div className="hero-split-copy">
                <BlurText
                  className="hero-split-title"
                  segments={[
                    { text: 'Des documents plus forts' },
                    { text: "dès aujourd'hui", className: 'hero-split-accent' },
                  ]}
                />

                <motion.p
                  className="hero-split-sub"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                >
                  Commandez simplement vos mémoires, business plans et CV en ligne pour réussir à votre rythme et en
                  toute confiance.
                </motion.p>

                <motion.div
                  className="hero-split-actions"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Magnet>
                    <Link
                      to="/commande-sur-mesure"
                      className="pill-cta-dark"
                      onMouseEnter={() => prefetchRoute('/commande-sur-mesure')}
                    >
                      <span>Commander maintenant</span>
                      <span className="pill-cta-circle" aria-hidden="true">
                        <ArrowRight size={15} />
                      </span>
                    </Link>
                  </Magnet>
                </motion.div>
              </div>

              {/* Colonne droite : Visuel arrondi + 2 cartes flottantes */}
              <motion.div
                className="hero-photo-stage"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 20, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.65, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="hero-photo-frame">
                  {!heroPhotoFailed ? (
                    <picture style={{ display: 'block', width: '100%', height: '100%' }}>
                      <source srcSet={heroStudentWebp} type="image/webp" />
                      <img
                        src={heroStudentImg}
                        alt="Jeune diplômée souriante avec tablette et carnet WEMANTCHE REDACTION"
                        width={896}
                        height={1200}
                        loading="eager"
                        fetchPriority="high"
                        decoding="sync"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroPhotoFailed(true)}
                      />
                    </picture>
                  ) : (
                    <div className="hero-photo-fallback">
                      <GraduationCap size={48} aria-hidden="true" />
                      <span>WEMANTCHE REDACTION</span>
                    </div>
                  )}
                </div>

                {/* Carte flottante haut gauche */}
                <motion.div
                  className="hero-float-metric"
                  initial={prefersReducedMotion ? false : { opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.55, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="hero-float-top">
                    <span className="hero-float-label">Dossiers livrés</span>
                    <span className="hero-float-delta">↑ 98 % réussite</span>
                  </div>
                  <div className="hero-float-value">12 500+</div>
                </motion.div>

                {/* Carte flottante bas droite */}
                <motion.div
                  className="hero-float-trust"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.34, ease: [0.16, 1, 0.3, 1] }}
                >
                  <span className="hero-float-icon" aria-hidden="true">
                    <FileCheck2 size={18} />
                  </span>
                  <span className="hero-float-text">
                    Un avenir serein grâce à nos rédacteurs experts
                  </span>
                </motion.div>
              </motion.div>
            </div>

            {/* Bandeau 3 chiffres clés avec séparateurs verticaux */}
            <div className="hero-kpi-strip" aria-label="Indicateurs de performance">
              <div className="hero-kpi-item">
                <strong>2K+</strong>
                <span>Documents commandés en ligne</span>
              </div>
              <div className="hero-kpi-item">
                <strong>100%</strong>
                <span>Rédigés selon vos consignes</span>
              </div>
              <div className="hero-kpi-item">
                <strong>4,9/5</strong>
                <span>Une satisfaction au rendez-vous</span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2 : BANNIÈRE PHOTO + 3 CARTES DE SERVICES + CTA ESTIMATION */}
        <section className="showcase-banner-section" aria-label="Solutions WEMANTCHE REDACTION">
          <div className="showcase-banner-outer">
            <div className="showcase-banner-media">
              {!bannerPhotoFailed ? (
                <picture style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}>
                  <source srcSet="/assets/aistudio/image_ba123fb6.webp" type="image/webp" />
                  <img
                    src="/assets/aistudio/image_ba123fb6.png"
                    alt="Étudiants et jeunes professionnels collaborant en plein air sur leurs projets"
                    width={1600}
                    height={596}
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setBannerPhotoFailed(true)}
                  />
                </picture>
              ) : (
                <div className="showcase-banner-fallback" aria-hidden="true" />
              )}
              <div className="showcase-banner-scrim" aria-hidden="true" />

              <div className="showcase-banner-head">
                <h2>Rédiger aujourd&apos;hui pour réussir demain</h2>
                <p>
                  Des solutions simples et accessibles pour donner vie à vos mémoires, projets et candidatures.
                </p>
              </div>
            </div>

            <div className="container">
              <div className="showcase-cards-grid">
                <motion.article
                  className="showcase-service-card"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                >
                  <span className="showcase-card-badge" aria-hidden="true">
                    <GraduationCap size={22} />
                  </span>
                  <h3>Réussir ses mémoires</h3>
                  <p>Avancez sereinement avec des plans structurés et des modèles académiques vérifiés.</p>
                  <Link to="/catalogue?cat=memoires" className="pill-cta-dark pill-cta-sm">
                    <span>En savoir plus</span>
                    <span className="pill-cta-circle" aria-hidden="true">
                      <ArrowRight size={14} />
                    </span>
                  </Link>
                </motion.article>

                <motion.article
                  className="showcase-service-card"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                >
                  <span className="showcase-card-badge" aria-hidden="true">
                    <TrendingUp size={22} />
                  </span>
                  <h3>Lancer son business plan</h3>
                  <p>Des dossiers stratégiques et prévisionnels adaptés à chaque projet d&apos;entreprise.</p>
                  <Link to="/catalogue?cat=business" className="pill-cta-dark pill-cta-sm">
                    <span>En savoir plus</span>
                    <span className="pill-cta-circle" aria-hidden="true">
                      <ArrowRight size={14} />
                    </span>
                  </Link>
                </motion.article>

                <motion.article
                  className="showcase-service-card"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.45, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  <span className="showcase-card-badge" aria-hidden="true">
                    <Sparkles size={22} />
                  </span>
                  <h3>Commander sur mesure</h3>
                  <p>Rapports, thèses, CV et lettres rédigés sur commande selon vos exigences exactes.</p>
                  <Link to="/commande-sur-mesure" className="pill-cta-dark pill-cta-sm">
                    <span>En savoir plus</span>
                    <span className="pill-cta-circle" aria-hidden="true">
                      <ArrowRight size={14} />
                    </span>
                  </Link>
                </motion.article>
              </div>
            </div>
          </div>
        </section>

        {/* TYPES DE DOCUMENTS / CATÉGORIES */}
        <section className="section cat-showcase-section" id="categories-section" style={{ background: 'var(--bg-soft)' }}>
          <div className="container">
            <div className="section-head cat-showcase-head">
              <span className="kicker">Formats disponibles</span>
              <h2>Quel type de document voulez-vous ?</h2>
              <p>Choisissez votre format pour configurer et lancer votre commande sur mesure.</p>
            </div>

            <form
              className="cat-search-pill"
              role="search"
              onSubmit={e => {
                e.preventDefault();
                if (activeDocTypes.length === 1) {
                  navigate(`/commande-sur-mesure?type=${encodeURIComponent(activeDocTypes[0].id)}`);
                } else {
                  navigate('/commande-sur-mesure');
                }
              }}
            >
              <Search size={19} className="cat-search-icon" aria-hidden="true" />
              <input
                type="search"
                value={catQuery}
                onChange={e => setCatQuery(e.target.value)}
                placeholder="Rechercher un type de document…"
                aria-label="Rechercher un type de document"
              />
              <button type="submit" className="cat-search-submit" aria-label="Commander sur mesure">
                <ArrowRight size={17} />
              </button>
            </form>

            {activeDocTypes.length > 0 ? (
              <>
                <div className="cat-showcase-grid">
                  {activeDocTypes.map((dt, idx) => (
                    <DocTypeShowcaseCard key={dt.id} docType={dt} index={idx} hideKicker={HIDDEN_KICKER_IDS.has(dt.id)} />
                  ))}
                </div>

                <div className="cat-mobile-bands" aria-label="Catégories défilantes sur mobile">
                  <div
                    className="cat-mobile-band"
                    ref={mobileBandRef}
                    onTouchStart={() => {
                      mobileBandPaused.current = true;
                    }}
                    onPointerDown={() => {
                      mobileBandPaused.current = true;
                    }}
                    onWheel={() => {
                      mobileBandPaused.current = true;
                    }}
                  >
                    {activeDocTypes.map((dt, idx) => (
                      <DocTypeShowcaseCard key={`mob-${dt.id}`} docType={dt} index={idx} hideKicker={HIDDEN_KICKER_IDS.has(dt.id)} />
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="cat-showcase-empty">
                <p>Aucun type de document ne correspond à « {catQuery} ».</p>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setCatQuery('')}>
                  Afficher tous les formats
                </button>
              </div>
            )}
          </div>
        </section>

        {/* COMMENT ÇA MARCHE */}
        <section className="section how-steps-section" id="how-section">
          <div className="container">
            <div className="section-head">
              <span className="kicker">Simple &amp; transparent</span>
              <h2>Comment commander votre document ?</h2>
              <p>Quatre étapes simples pour recevoir votre rédaction sur mesure.</p>
            </div>
            <div className="how-steps-grid">
              <article className="how-step-article">
                <SpotlightTiltCard className="card how-step-card" maxTilt={9}>
                  <div className="how-step-top">
                    <span className="how-step-icon" aria-hidden="true">
                      <FileText size={22} />
                    </span>
                    <span className="how-step-num" aria-hidden="true">01</span>
                  </div>
                  <h3>Choisissez votre format</h3>
                  <p>Exposé, mémoire, CV ou business plan au tarif fixe.</p>
                </SpotlightTiltCard>
              </article>

              <article className="how-step-article">
                <SpotlightTiltCard className="card how-step-card" maxTilt={9}>
                  <div className="how-step-top">
                    <span className="how-step-icon" aria-hidden="true">
                      <SlidersHorizontal size={22} />
                    </span>
                    <span className="how-step-num" aria-hidden="true">02</span>
                  </div>
                  <h3>Précisez vos consignes</h3>
                  <p>Sujet, nombre de pages et délai souhaité.</p>
                </SpotlightTiltCard>
              </article>

              <article className="how-step-article">
                <SpotlightTiltCard className="card how-step-card" maxTilt={9}>
                  <div className="how-step-top">
                    <span className="how-step-icon" aria-hidden="true">
                      <ShieldCheck size={22} />
                    </span>
                    <span className="how-step-num" aria-hidden="true">03</span>
                  </div>
                  <h3>Validez en sécurité</h3>
                  <p>Devis instantané et paiement Mobile Money ou carte.</p>
                </SpotlightTiltCard>
              </article>

              <article className="how-step-article">
                <SpotlightTiltCard className="card how-step-card" maxTilt={9}>
                  <div className="how-step-top">
                    <span className="how-step-icon" aria-hidden="true">
                      <FileCheck2 size={22} />
                    </span>
                    <span className="how-step-num" aria-hidden="true">04</span>
                  </div>
                  <h3>Recevez &amp; ajustez</h3>
                  <p>Livraison Word et PDF à temps, révisions incluses.</p>
                </SpotlightTiltCard>
              </article>
            </div>
          </div>
        </section>

        {/* BOUTIQUE / DOCUMENTS PRÊTS À TÉLÉCHARGER */}
        {recos.length > 0 && (
          <section className="section" id="reco-section" style={{ background: 'var(--bg-soft)' }}>
            <div className="container">
              <div className="section-head">
                <span className="kicker">Boutique prête à l&apos;emploi</span>
                <h2>Achetez et téléchargez directement nos documents</h2>
                <p>Nous vendons aussi des documents déjà rédigés : payez en ligne et téléchargez votre fichier immédiatement.</p>
              </div>
              <div className="products-grid">
                {recos.map(p => (
                  <ProductCard key={p.id} product={p} priority />
                ))}
              </div>
              <div style={{ marginTop: 34, textAlign: 'center' }}>
                <Link to="/catalogue" className="pill-cta-dark" onMouseEnter={() => prefetchRoute('/catalogue')}>
                  <span>Voir tout le catalogue</span>
                  <span className="pill-cta-circle" aria-hidden="true">
                    <ArrowRight size={15} />
                  </span>
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* TÉMOIGNAGES */}
        {testimonials.length > 0 && (
          <section className="section" id="testimonials-section">
            <div className="container">
              <div className="section-head">
                <span className="kicker">Témoignages</span>
                <h2>Ils nous font confiance</h2>
              </div>
              <div
                className="testimonials-track"
                ref={temTrackRef}
                aria-live="polite"
                onPointerDown={() => {
                  temPaused.current = true;
                }}
              >
                {testimonials.map(t => {
                  const initials = (t.name || '?')
                    .split(' ')
                    .map(w => w[0])
                    .slice(0, 2)
                    .join('');
                  return (
                    <article key={t.id} className="card testimonial-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Stars rating={t.rating} />
                        <i className="fa-solid fa-quote-right" style={{ color: 'var(--primary)', opacity: 0.25, fontSize: '1.6rem' }} />
                      </div>
                      <p className="testimonial-quote">« {t.message} »</p>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 'auto' }}>
                        {t.photo ? (
                          <img
                            src={t.photo}
                            alt={`Photo de ${t.name}`}
                            width={46}
                            height={46}
                            loading="eager"
                            decoding="async"
                            style={{ width: 46, height: 46, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--primary)' }}
                          />
                        ) : (
                          <span className="avatar">{initials}</span>
                        )}
                        <div>
                          <b style={{ fontSize: '.93rem' }}>{t.name}</b>
                          <div style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>{t.role || ''}</div>
                          {t.date_ts && (
                            <div style={{ fontSize: '.75rem', color: 'var(--text-muted)' }}>
                              <i className="fa-regular fa-calendar" />{' '}
                              {new Date(t.date_ts).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* FAQ AEO — RÉPONSES DIRECTES */}
        <section className="section" id="faq-section" aria-label="Questions fréquentes" style={{ background: 'var(--bg-soft)' }}>
          <div className="container" style={{ maxWidth: 880 }}>
            <div className="section-head">
              <span className="kicker">Réponses rapides</span>
              <h2>Questions fréquentes sur nos documents</h2>
              <p>Tarifs fixes en FCFA, délais de livraison, paiement FedaPay et garanties anti-plagiat.</p>
            </div>
            <div className="contact-faq-list">
              {HOME_FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={idx} className={`contact-faq-card ${isOpen ? 'is-open' : ''}`}>
                    <button
                      type="button"
                      className="contact-faq-trigger"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                    >
                      <span className="contact-faq-index">{String(idx + 1).padStart(2, '0')}</span>
                      <span className="contact-faq-question">{item.q}</span>
                      <span className="contact-faq-chevron" aria-hidden="true">
                        <ChevronDown size={18} strokeWidth={2.2} />
                      </span>
                    </button>
                    <div className="contact-faq-panel">
                      <div className="contact-faq-panel-inner">
                        <p>{item.a}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="section cta-promo-section">
          <div className="container">
            <div className="cta-band">
              {/* Anneaux concentriques subtils en arrière-plan */}
              <svg className="cta-band-rings" viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <circle cx="560" cy="210" r="145" />
                <circle cx="560" cy="210" r="215" />
                <circle cx="560" cy="210" r="285" />
                <circle cx="560" cy="210" r="355" />
              </svg>

              <div className="cta-band-media" aria-hidden="true">
                <picture style={{ display: 'block', width: '100%', height: '100%' }}>
                  <source srcSet={ctaWriterWebp} type="image/webp" />
                  <img
                    src={ctaWriterImg}
                    alt=""
                    width={1200}
                    height={896}
                    loading="eager"
                    fetchPriority="low"
                    decoding="async"
                  />
                </picture>
              </div>

              <div className="cta-band-content">
                <h2>Rédigez avec WEMANTCHE</h2>
                <p>
                  Mémoire, business plan, rapport de stage… Décrivez votre besoin dans notre configurateur intelligent et recevez un
                  devis instantané.
                </p>
                <Link to="/commande-sur-mesure" className="cta-band-btn">
                  Lancer ma commande
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
    </Layout>
  );
}

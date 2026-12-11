import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, FileCheck2, FileText, GraduationCap, Search, ShieldCheck, SlidersHorizontal, Sparkles, TrendingUp } from 'lucide-react';
import { Layout, ProductCard, Stars } from '../components/Layout';
import { DocTypeShowcaseCard } from '../components/CategoryShowcaseCard';
import { BlurText } from '../components/reactbits/BlurText';
import { Magnet } from '../components/reactbits/Magnet';
import { SpotlightTiltCard } from '../components/reactbits/SpotlightTiltCard';
import { API, Store } from '../lib/api';
import heroStudentImg from '../assets/images/hero_wemantche_student_1796904243842.jpg';
import bannerCampusImg from '../assets/images/banner_wemantche_campus_1796904262936.jpg';
import ctaWriterImg from '../assets/images/cta_wemantche_writer_1796906242172.jpg';
import type { DocType, Product, Testimonial } from '../types';

const FALLBACK_DOC_TYPES: DocType[] = [
  { id: 'dt-expose', name: 'Exposé', icon: 'fa-chalkboard-user', fixed_price: 10000, page_threshold: 15, extra_page_fee: 500, min_pages: 1, max_pages: 30, sort_order: 1, active: true },
  { id: 'dt-mini-memoire', name: 'Mini mémoire', icon: 'fa-book', fixed_price: 45000, page_threshold: 35, extra_page_fee: 1000, min_pages: 15, max_pages: 60, sort_order: 2, active: true },
  { id: 'dt-memoire', name: 'Mémoire', icon: 'fa-graduation-cap', fixed_price: 80000, page_threshold: 70, extra_page_fee: 1200, min_pages: 30, max_pages: 200, sort_order: 3, active: true },
  { id: 'dt-these', name: 'Thèse / Doctorat', icon: 'fa-scroll', fixed_price: 250000, page_threshold: 180, extra_page_fee: 1500, min_pages: 80, max_pages: 400, sort_order: 4, active: true },
  { id: 'dt-rapport', name: 'Rapport de stage', icon: 'fa-briefcase', fixed_price: 35000, page_threshold: 30, extra_page_fee: 800, min_pages: 10, max_pages: 80, sort_order: 5, active: true },
  { id: 'dt-bp', name: 'Business plan', icon: 'fa-rocket', fixed_price: 65000, page_threshold: 35, extra_page_fee: 1000, min_pages: 10, max_pages: 100, sort_order: 6, active: true },
  { id: 'dt-cv', name: 'CV professionnel', icon: 'fa-id-card', fixed_price: 5000, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 4, sort_order: 7, active: true },
  { id: 'dt-lm', name: 'Lettre de motivation', icon: 'fa-envelope-open-text', fixed_price: 4000, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 2, sort_order: 8, active: true },
  { id: 'dt-contrat', name: 'Contrat juridique', icon: 'fa-file-contract', fixed_price: 25000, page_threshold: 10, extra_page_fee: 1000, min_pages: 2, max_pages: 30, sort_order: 9, active: true },
  { id: 'dt-ppt', name: 'Présentation PowerPoint', icon: 'fa-display', fixed_price: 18000, page_threshold: 20, extra_page_fee: 750, min_pages: 5, max_pages: 60, sort_order: 10, active: true },
  { id: 'dt-etude', name: 'Étude de marché', icon: 'fa-magnifying-glass-chart', fixed_price: 55000, page_threshold: 30, extra_page_fee: 1000, min_pages: 10, max_pages: 90, sort_order: 11, active: true },
  { id: 'dt-projet', name: 'Projet tutoré', icon: 'fa-diagram-project', fixed_price: 40000, page_threshold: 35, extra_page_fee: 800, min_pages: 15, max_pages: 80, sort_order: 12, active: true },
  { id: 'dt-devis', name: 'Devis / Facture / Attestation', icon: 'fa-file-invoice', fixed_price: 7500, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 10, sort_order: 13, active: true },
  { id: 'dt-autre', name: 'Autre document', icon: 'fa-file-circle-question', fixed_price: 20000, page_threshold: 20, extra_page_fee: 700, min_pages: 1, max_pages: 150, sort_order: 14, active: true },
];


export default function HomePage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const [products, setProducts] = useState<Product[]>([]);
  const [docTypes, setDocTypes] = useState<DocType[]>(FALLBACK_DOC_TYPES);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [heroPhotoFailed, setHeroPhotoFailed] = useState(false);
  const [bannerPhotoFailed, setBannerPhotoFailed] = useState(false);
  const [catQuery, setCatQuery] = useState('');

  const temTrackRef = useRef<HTMLDivElement>(null);
  const temPaused = useRef(false);
  const mobileBandRef = useRef<HTMLDivElement | null>(null);
  const mobileBandPaused = useRef(false);
  const mobileBandPos = useRef(0);
  const mobileBandDir = useRef(1);

  // Load products, doc_types, testimonials
  useEffect(() => {
    document.title = 'WEMANTCHE REDACTION — Documents académiques & professionnels de qualité';
    Promise.all([
      API.list<Product>('products', { limit: 100 }),
      API.list<DocType>('doc_types', { limit: 100 }),
      API.list<Testimonial>('testimonials')
    ])
      .then(([prodRes, dtRes, temRes]) => {
        setProducts((prodRes.data || []).filter(p => p.status === 'publié' && !p.deleted));
        const dts = (dtRes.data || [])
          .filter(d => d.active !== false && !d.deleted)
          .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
        if (dts.length) setDocTypes(dts);
        setTestimonials((temRes.data || []).filter(t => t.visible && !t.deleted).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)));
      })
      .catch(() => {});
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
                    <Link to="/commande-sur-mesure" className="pill-cta-dark">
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
                    <img
                      src={heroStudentImg}
                      alt="Jeune diplômée souriante avec tablette et carnet WEMANTCHE REDACTION"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroPhotoFailed(true)}
                    />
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
                <strong>12K+</strong>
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
                <img
                  src={bannerCampusImg}
                  alt="Étudiants et jeunes professionnels collaborant en plein air sur leurs projets"
                  referrerPolicy="no-referrer"
                  onError={() => setBannerPhotoFailed(true)}
                />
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
                    <DocTypeShowcaseCard key={dt.id} docType={dt} index={idx} />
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
                      <DocTypeShowcaseCard key={`mob-${dt.id}`} docType={dt} index={idx} />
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
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
              <div style={{ marginTop: 34, textAlign: 'center' }}>
                <Link to="/catalogue" className="pill-cta-dark">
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
              <div className="section-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14, textAlign: 'left', maxWidth: '100%' }}>
                <div>
                  <span className="kicker">Témoignages</span>
                  <h2>Ils nous font confiance</h2>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    className="icon-btn"
                    aria-label="Témoignages précédents"
                    onClick={() => temTrackRef.current?.scrollBy({ left: -362, behavior: 'smooth' })}
                  >
                    <i className="fa-solid fa-chevron-left" />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label="Témoignages suivants"
                    onClick={() => temTrackRef.current?.scrollBy({ left: 362, behavior: 'smooth' })}
                  >
                    <i className="fa-solid fa-chevron-right" />
                  </button>
                </div>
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
                            loading="lazy"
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
                <img src={ctaWriterImg} alt="" loading="lazy" />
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

import {
  CUSTOM_EXTRAS_CATALOG,
  formatDeadlineLabel,
  normalizeActiveDeadlines,
  SITE_DOC_TYPES
} from '../data/configuratorData.ts';
import type { BlogPost, Category, Deadline, DocType, Product, Review } from '../types';

export const BRAND_NAME = 'WEMANTCHE REDACTION';
export const DEFAULT_SITE_URL = 'https://wemantche.com';
export const DEFAULT_OG_IMAGE_PATH = '/assets/aistudio/image_ba123fb6.png';
export const DEFAULT_LOGO_PATH = '/assets/aistudio/logo_804242b8.jpg';
export const DEFAULT_EMAIL = 'contact@wemantche.com';
export const DEFAULT_PHONE = '+2290149489871';
export const DEFAULT_WHATSAPP = '+229 01 49 48 98 71';
export const SITE_CREATOR_NAME = 'MEVI Cyprien';
export const SITE_CREATOR_ROLE = 'Web Designer';
export const SITE_CREATOR_URL = 'https://cyprienmevi.vercel.app/';
export const OFFICIAL_SOCIAL_URLS = [
  'https://www.facebook.com/profile.php?id=61574055875056',
  'https://www.tiktok.com/@wemantche0'
] as const;

export interface FaqEntry {
  q: string;
  a: string;
}

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface SeoConfig {
  title: string;
  description: string;
  canonicalPath?: string;
  keywords?: string[];
  ogType?: 'website' | 'article' | 'product';
  image?: string;
  imageAlt?: string;
  noindex?: boolean;
  publishedTime?: string;
  modifiedTime?: string;
  articleSection?: string;
  articleTags?: string[];
  productPrice?: number;
  productCurrency?: string;
  productAvailability?: 'instock' | 'oos';
  schema?: Record<string, unknown> | Array<Record<string, unknown>>;
}

export const HOME_FAQS: FaqEntry[] = [
  {
    q: "Qu'est-ce que WEMANTCHE REDACTION ?",
    a: 'WEMANTCHE REDACTION est une plateforme spécialisée dans la rédaction sur mesure et la vente de modèles de documents académiques et professionnels (mémoires, thèses, exposés, rapports de stage, business plans, CV et lettres de motivation), basée à Cotonou au Bénin et accessible en ligne partout en Afrique francophone et à l’international.'
  },
  {
    q: 'Combien coûte un document sur mesure chez WEMANTCHE ?',
    a: 'Les tarifs fixes démarrent à 4 000 FCFA pour une lettre de motivation, 5 000 FCFA pour un CV, 10 000 FCFA pour un exposé, 35 000 FCFA pour un rapport de stage, 45 000 FCFA pour un mini mémoire, 65 000 FCFA pour un business plan, 80 000 FCFA pour un mémoire et 250 000 FCFA pour une thèse. Un devis instantané est calculé dans notre configurateur.'
  },
  {
    q: 'Quels délais de livraison proposez-vous ?',
    a: 'Nous proposons trois niveaux de livraison adaptés à chaque type de prestation : Express (prioritaire, délai le plus court possible, pouvant faire l’objet d’un supplément tarifaire), Standard (délai habituel, adapté à la majorité des commandes) et Prolongé (délai supplémentaire pour un travail approfondi, des recherches et une meilleure vérification). Par exemple : 1 à 2 jours en Express pour un exposé, 5 à 7 jours pour un mémoire ou 10 à 15 jours en Standard pour un mémoire.'
  },
  {
    q: 'Comment fonctionnent le paiement et le téléchargement ?',
    a: 'Vous réglez en ligne de façon sécurisée via FedaPay par Mobile Money (MTN, Moov, Celtiis, Wave) ou carte bancaire (Visa, Mastercard). Les documents du catalogue sont téléchargeables immédiatement au format Word et PDF depuis votre espace client et par email.'
  },
  {
    q: 'Les documents sont-ils garantis sans plagiat avec révisions ?',
    a: 'Oui. Chaque rédaction sur mesure est 100 % originale, rédigée selon vos consignes, vérifiée par un contrôle anti-plagiat et accompagnée d’une révision gratuite dans les 7 jours suivant la livraison.'
  }
];

export function getOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return DEFAULT_SITE_URL;
}

export function resolveAbsoluteUrl(pathOrUrl?: string, origin = getOrigin()): string {
  const raw = (pathOrUrl || '').trim();
  if (!raw) return `${origin}/`;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith('data:')) return `${origin}${DEFAULT_OG_IMAGE_PATH}`;
  return `${origin}${raw.startsWith('/') ? raw : `/${raw}`}`;
}

export function stripHtmlToText(input: string): string {
  return String(input || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*_`~>\[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncateSeoText(text: string, maxLen = 158): string {
  const clean = stripHtmlToText(text);
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}…`;
}

function upsertMetaByName(name: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertMetaByProperty(property: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[property="${property}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('property', property);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMetaByProperty(property: string) {
  if (typeof document === 'undefined') return;
  document.querySelectorAll(`meta[property="${property}"]`).forEach(node => node.remove());
}

function upsertCanonical(href: string) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(schema?: Record<string, unknown> | Array<Record<string, unknown>>) {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('wemantche-ld-json');
  if (!schema) {
    if (existing) existing.remove();
    return;
  }
  const payload = Array.isArray(schema)
    ? { '@context': 'https://schema.org', '@graph': schema }
    : schema['@context']
      ? schema
      : { '@context': 'https://schema.org', ...schema };

  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'wemantche-ld-json';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

export function applySeoMeta(config: SeoConfig): void {
  if (typeof document === 'undefined') return;
  const origin = getOrigin();
  const canonicalUrl = resolveAbsoluteUrl(
    config.canonicalPath ?? `${window.location.pathname}${window.location.search}`,
    origin
  );
  const ogImageUrl = resolveAbsoluteUrl(config.image || DEFAULT_OG_IMAGE_PATH, origin);
  const ogImageAlt = config.imageAlt || config.title;
  const robotsContent = config.noindex
    ? 'noindex, nofollow, noarchive'
    : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';

  document.title = config.title;
  upsertCanonical(canonicalUrl);

  upsertMetaByName('description', config.description);
  upsertMetaByName('robots', robotsContent);
  upsertMetaByName('googlebot', robotsContent);
  if (config.keywords?.length) {
    upsertMetaByName('keywords', config.keywords.join(', '));
  }

  // OpenGraph
  upsertMetaByProperty('og:type', config.ogType || 'website');
  upsertMetaByProperty('og:locale', 'fr_BJ');
  upsertMetaByProperty('og:site_name', BRAND_NAME);
  upsertMetaByProperty('og:title', config.title);
  upsertMetaByProperty('og:description', config.description);
  upsertMetaByProperty('og:url', canonicalUrl);
  upsertMetaByProperty('og:image', ogImageUrl);
  upsertMetaByProperty('og:image:alt', ogImageAlt);

  // Article OpenGraph extensions
  removeMetaByProperty('article:published_time');
  removeMetaByProperty('article:modified_time');
  removeMetaByProperty('article:section');
  removeMetaByProperty('article:tag');
  if (config.ogType === 'article') {
    if (config.publishedTime) upsertMetaByProperty('article:published_time', config.publishedTime);
    if (config.modifiedTime) upsertMetaByProperty('article:modified_time', config.modifiedTime);
    if (config.articleSection) upsertMetaByProperty('article:section', config.articleSection);
    if (config.articleTags?.length) {
      config.articleTags.slice(0, 6).forEach(tag => {
        const el = document.createElement('meta');
        el.setAttribute('property', 'article:tag');
        el.setAttribute('content', tag);
        document.head.appendChild(el);
      });
    }
  }

  // Product OpenGraph extensions
  removeMetaByProperty('product:price:amount');
  removeMetaByProperty('product:price:currency');
  removeMetaByProperty('product:availability');
  if (config.ogType === 'product' && typeof config.productPrice === 'number') {
    upsertMetaByProperty('product:price:amount', String(config.productPrice));
    upsertMetaByProperty('product:price:currency', config.productCurrency || 'XOF');
    upsertMetaByProperty('product:availability', config.productAvailability || 'instock');
  }

  // Twitter / X Cards
  upsertMetaByName('twitter:card', 'summary_large_image');
  upsertMetaByName('twitter:title', config.title);
  upsertMetaByName('twitter:description', config.description);
  upsertMetaByName('twitter:image', ogImageUrl);
  upsertMetaByName('twitter:image:alt', ogImageAlt);

  // JSON-LD Structured Data
  upsertJsonLd(config.schema);
}

/* ============================================
   Constructeurs Schema.org (SEO + AEO + GEO)
   ============================================ */

export function buildOrganizationSchema(origin = getOrigin()): Record<string, unknown> {
  return {
    '@type': ['Organization', 'ProfessionalService'],
    '@id': `${origin}/#organization`,
    name: BRAND_NAME,
    alternateName: ['WEMANTCHE', 'Wemantche Rédaction'],
    url: `${origin}/`,
    logo: {
      '@type': 'ImageObject',
      url: resolveAbsoluteUrl(DEFAULT_LOGO_PATH, origin)
    },
    image: resolveAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, origin),
    description:
      'Plateforme de rédaction sur mesure et bibliothèque de modèles de documents académiques et professionnels (mémoires, thèses, exposés, business plans, CV, rapports de stage) avec paiement sécurisé FedaPay et livraison Word/PDF.',
    email: DEFAULT_EMAIL,
    telephone: DEFAULT_PHONE,
    priceRange: '4 000 FCFA - 250 000 FCFA',
    currenciesAccepted: 'XOF',
    paymentAccepted: 'Mobile Money (MTN, Moov, Celtiis, Wave), FedaPay, Carte bancaire (Visa, Mastercard)',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Cotonou',
      addressRegion: 'Littoral',
      addressCountry: 'BJ'
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: 6.370293,
      longitude: 2.391236
    },
    areaServed: [
      { '@type': 'Country', name: 'Bénin' },
      { '@type': 'Country', name: "Côte d'Ivoire" },
      { '@type': 'Country', name: 'Sénégal' },
      { '@type': 'Country', name: 'Togo' },
      { '@type': 'Country', name: 'Cameroun' },
      { '@type': 'Country', name: 'France' },
      { '@type': 'Place', name: 'Afrique francophone & International' }
    ],
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      telephone: DEFAULT_PHONE,
      email: DEFAULT_EMAIL,
      availableLanguage: ['French', 'English'],
      hoursAvailable: {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        opens: '08:00',
        closes: '20:00'
      }
    },
    knowsAbout: [
      'Rédaction de mémoire universitaire',
      'Rédaction de thèse de doctorat',
      'Business plan et étude de marché',
      'Rapport de stage professionnel',
      'CV et lettre de motivation',
      'Exposé scolaire et académique',
      'Relecture, correction et mise en forme de documents',
      'Analyse statistique SPSS et traitement de données'
    ],
    sameAs: [...OFFICIAL_SOCIAL_URLS],
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: 4.9,
      bestRating: 5,
      worstRating: 1,
      ratingCount: 2000
    }
  };
}

export function buildWebSiteSchema(origin = getOrigin()): Record<string, unknown> {
  return {
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    url: `${origin}/`,
    name: BRAND_NAME,
    description:
      'Catalogue de documents académiques et professionnels prêts à télécharger et configurateur de rédaction sur mesure en ligne.',
    inLanguage: 'fr',
    publisher: { '@id': `${origin}/#organization` },
    creator: {
      '@type': 'Person',
      name: SITE_CREATOR_NAME,
      jobTitle: SITE_CREATOR_ROLE,
      url: SITE_CREATOR_URL
    },
    contributor: { '@id': `${origin}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${origin}/catalogue?q={search_term_string}`
      },
      'query-input': 'required name=search_term_string'
    }
  };
}

export function buildBreadcrumbSchema(items: BreadcrumbItem[], origin = getOrigin()): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: resolveAbsoluteUrl(item.path, origin)
    }))
  };
}

export function buildFaqSchema(faqs: FaqEntry[]): Record<string, unknown> {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map(f => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.a
      }
    }))
  };
}

export function buildHowToOrderSchema(origin = getOrigin()): Record<string, unknown> {
  return {
    '@type': 'HowTo',
    name: 'Comment commander un document sur mesure chez WEMANTCHE REDACTION',
    description:
      'Commandez en 4 étapes simples un mémoire, business plan, rapport de stage, CV ou exposé rédigé sur mesure avec devis instantané.',
    totalTime: 'PT5M',
    estimatedCost: {
      '@type': 'MonetaryAmount',
      currency: 'XOF',
      value: '4000'
    },
    step: [
      {
        '@type': 'HowToStep',
        position: 1,
        name: 'Choisissez votre format',
        text: 'Sélectionnez le type de document souhaité (exposé, mini mémoire, mémoire, thèse, CV, lettre de motivation, rapport de stage ou business plan) au tarif fixe transparent.',
        url: `${origin}/commande-sur-mesure`
      },
      {
        '@type': 'HowToStep',
        position: 2,
        name: 'Précisez vos consignes',
        text: 'Indiquez votre sujet, le niveau académique, le nombre de pages, la langue, le niveau de délai souhaité (Express, Standard ou Prolongé) et vos options complémentaires.',
        url: `${origin}/commande-sur-mesure`
      },
      {
        '@type': 'HowToStep',
        position: 3,
        name: 'Validez en sécurité',
        text: 'Obtenez un devis instantané en FCFA et réglez en toute sécurité via FedaPay par Mobile Money (MTN, Moov, Celtiis, Wave) ou carte bancaire.',
        url: `${origin}/commande-sur-mesure`
      },
      {
        '@type': 'HowToStep',
        position: 4,
        name: 'Recevez et ajustez',
        text: 'Téléchargez votre document final au format Word et PDF depuis votre espace client dans les délais convenus, avec révision gratuite incluse sous 7 jours.',
        url: `${origin}/espace-client`
      }
    ]
  };
}

export function buildServiceCatalogSchema(docTypes: DocType[], origin = getOrigin()): Record<string, unknown> {
  const activeTypes = (docTypes.length ? docTypes : SITE_DOC_TYPES).filter(d => !d.deleted && d.active !== false);
  return {
    '@type': 'Service',
    '@id': `${origin}/commande-sur-mesure#service`,
    name: 'Rédaction de documents académiques et professionnels sur mesure',
    serviceType: 'Rédaction académique et professionnelle',
    provider: { '@id': `${origin}/#organization` },
    areaServed: ['BJ', 'CI', 'SN', 'TG', 'CM', 'FR'],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Tarifs de rédaction sur mesure WEMANTCHE REDACTION',
      itemListElement: activeTypes.map(dt => ({
        '@type': 'Offer',
        name: dt.name,
        price: dt.fixed_price,
        priceCurrency: 'XOF',
        availability: 'https://schema.org/InStock',
        url: `${origin}/commande-sur-mesure?type=${encodeURIComponent(dt.id)}`,
        itemOffered: {
          '@type': 'Service',
          name: `Rédaction sur mesure : ${dt.name}`,
          description: `Prestation de rédaction personnalisée (${dt.min_pages} à ${dt.max_pages} pages) livrée en Word et PDF.`
        }
      }))
    }
  };
}

export function buildHomeSchemaGraph(
  docTypes: DocType[],
  products: Product[],
  faqs: FaqEntry[] = HOME_FAQS,
  origin = getOrigin()
): Array<Record<string, unknown>> {
  const graph: Array<Record<string, unknown>> = [
    buildOrganizationSchema(origin),
    buildWebSiteSchema(origin),
    {
      '@type': 'WebPage',
      '@id': `${origin}/#webpage`,
      url: `${origin}/`,
      name: 'WEMANTCHE REDACTION — Documents académiques & professionnels de qualité',
      description:
        'Commandez vos mémoires, business plans, rapports de stage, exposés et CV sur mesure ou téléchargez nos modèles prêts à l’emploi.',
      isPartOf: { '@id': `${origin}/#website` },
      about: { '@id': `${origin}/#organization` },
      inLanguage: 'fr'
    },
    buildServiceCatalogSchema(docTypes, origin),
    buildHowToOrderSchema(origin),
    buildFaqSchema(faqs)
  ];

  if (products.length > 0) {
    graph.push({
      '@type': 'ItemList',
      name: 'Documents populaires du catalogue WEMANTCHE REDACTION',
      itemListElement: products.slice(0, 6).map((p, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: `${origin}/produit?id=${encodeURIComponent(p.id)}`,
        name: p.title
      }))
    });
  }

  return graph;
}

export function buildCatalogueSchemaGraph(
  products: Product[],
  categories: Category[],
  activeCatSlug?: string,
  origin = getOrigin()
): Array<Record<string, unknown>> {
  const activeCat = activeCatSlug ? categories.find(c => c.slug === activeCatSlug) : undefined;
  const pageUrl = activeCat
    ? `${origin}/catalogue?cat=${encodeURIComponent(activeCat.slug)}`
    : `${origin}/catalogue`;

  const crumbs: BreadcrumbItem[] = [
    { name: 'Accueil', path: '/' },
    { name: 'Catalogue', path: '/catalogue' }
  ];
  if (activeCat) {
    crumbs.push({ name: activeCat.name, path: `/catalogue?cat=${encodeURIComponent(activeCat.slug)}` });
  }

  return [
    buildOrganizationSchema(origin),
    buildBreadcrumbSchema(crumbs, origin),
    {
      '@type': 'CollectionPage',
      '@id': `${pageUrl}#webpage`,
      url: pageUrl,
      name: activeCat ? `${activeCat.name} — Catalogue WEMANTCHE REDACTION` : 'Catalogue de documents — WEMANTCHE REDACTION',
      description: activeCat?.description
        ? activeCat.description
        : 'Bibliothèque de mémoires, thèses, business plans, rapports de stage, CV et modèles académiques prêts à télécharger.',
      isPartOf: { '@id': `${origin}/#website` },
      inLanguage: 'fr'
    },
    {
      '@type': 'ItemList',
      name: activeCat ? `Documents ${activeCat.name}` : 'Catalogue complet de documents',
      numberOfItems: products.length,
      itemListElement: products.slice(0, 20).map((p, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: `${origin}/produit?id=${encodeURIComponent(p.id)}`,
        name: p.title
      }))
    }
  ];
}

export function buildProductSchemaGraph(
  product: Product,
  effectivePrice: number,
  reviews: Review[],
  origin = getOrigin()
): Array<Record<string, unknown>> {
  const productUrl = `${origin}/produit?id=${encodeURIComponent(product.id)}`;
  const desc = truncateSeoText(product.short_description || product.description || product.title, 260);
  const priceValue = product.is_free ? 0 : Math.max(0, Math.round(effectivePrice));

  const productNode: Record<string, unknown> = {
    '@type': 'Product',
    '@id': `${productUrl}#product`,
    name: product.title,
    description: desc,
    sku: product.id,
    category: product.type || product.category,
    image: product.image_url ? [resolveAbsoluteUrl(product.image_url, origin)] : [resolveAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, origin)],
    brand: {
      '@type': 'Brand',
      name: BRAND_NAME
    },
    inLanguage: product.language || 'Français',
    offers: {
      '@type': 'Offer',
      url: productUrl,
      price: priceValue,
      priceCurrency: 'XOF',
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@id': `${origin}/#organization` }
    }
  };

  if (product.reviews_count > 0 && product.rating > 0) {
    productNode.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(product.rating.toFixed(1)),
      reviewCount: product.reviews_count,
      bestRating: 5,
      worstRating: 1
    };
  }

  if (reviews.length > 0) {
    productNode.review = reviews.slice(0, 5).map(r => ({
      '@type': 'Review',
      author: { '@type': 'Person', name: r.author },
      reviewRating: {
        '@type': 'Rating',
        ratingValue: r.rating,
        bestRating: 5,
        worstRating: 1
      },
      reviewBody: r.comment
    }));
  }

  const productFaqs: FaqEntry[] = [
    {
      q: `Quels formats sont inclus avec « ${product.title} » ?`,
      a: `Ce document de ${product.pages} pages (niveau ${product.level}, langue ${product.language}) est fourni au format ${
        Array.isArray(product.formats) && product.formats.length ? product.formats.join(' et ') : product.format || 'Word / PDF'
      }.`
    },
    {
      q: 'Comment télécharger ce document après paiement ?',
      a: product.is_free
        ? 'Ce document est gratuit : connectez-vous à votre compte WEMANTCHE pour lancer le téléchargement direct.'
        : `Après paiement sécurisé via FedaPay (${priceValue.toLocaleString('fr-FR')} FCFA), le téléchargement est immédiatement disponible dans votre espace client.`
    }
  ];

  return [
    buildOrganizationSchema(origin),
    buildBreadcrumbSchema(
      [
        { name: 'Accueil', path: '/' },
        { name: 'Catalogue', path: '/catalogue' },
        { name: product.type || 'Documents', path: `/catalogue?cat=${encodeURIComponent(product.category)}` },
        { name: product.title, path: `/produit?id=${encodeURIComponent(product.id)}` }
      ],
      origin
    ),
    productNode,
    buildFaqSchema(productFaqs)
  ];
}

export function buildConfiguratorSchemaGraph(
  docTypes: DocType[],
  deadlines: Deadline[],
  selectedDocType?: DocType,
  origin = getOrigin()
): Array<Record<string, unknown>> {
  const activeDeadlines = normalizeActiveDeadlines(deadlines);
  const deadlineSummary = selectedDocType
    ? activeDeadlines.map(d => formatDeadlineLabel(selectedDocType, d)).join(', ')
    : activeDeadlines.map(d => (d.badge ? `${d.label} (${d.badge})` : d.label)).join(', ');
  const faqs: FaqEntry[] = [
    {
      q: 'Comment obtenir un devis pour une commande sur mesure ?',
      a: 'Sélectionnez votre type de document, renseignez le nombre de pages, le niveau académique et le délai souhaité : le configurateur WEMANTCHE calcule votre tarif exact instantanément en FCFA.'
    },
    {
      q: 'Quels délais de livraison sont disponibles ?',
      a: `Vous pouvez choisir parmi ${deadlineSummary} selon le degré d’urgence de votre dossier.`
    },
    {
      q: 'Quelles options complémentaires puis-je ajouter ?',
      a: `Options disponibles : ${CUSTOM_EXTRAS_CATALOG.map(e => `${e.label} (${e.price.toLocaleString('fr-FR')} FCFA)`).join(', ')}.`
    }
  ];

  const pageUrl = selectedDocType
    ? `${origin}/commande-sur-mesure?type=${encodeURIComponent(selectedDocType.id)}`
    : `${origin}/commande-sur-mesure`;

  return [
    buildOrganizationSchema(origin),
    buildBreadcrumbSchema(
      [
        { name: 'Accueil', path: '/' },
        { name: 'Commande sur mesure', path: '/commande-sur-mesure' },
        ...(selectedDocType
          ? [{ name: selectedDocType.name, path: `/commande-sur-mesure?type=${encodeURIComponent(selectedDocType.id)}` }]
          : [])
      ],
      origin
    ),
    {
      '@type': 'WebPage',
      '@id': `${pageUrl}#webpage`,
      url: pageUrl,
      name: selectedDocType
        ? `Commander un(e) ${selectedDocType.name} sur mesure — WEMANTCHE REDACTION`
        : 'Commande sur mesure & Devis instantané — WEMANTCHE REDACTION',
      inLanguage: 'fr'
    },
    buildServiceCatalogSchema(docTypes, origin),
    buildHowToOrderSchema(origin),
    buildFaqSchema(faqs)
  ];
}

export function buildBlogSchemaGraph(posts: BlogPost[], origin = getOrigin()): Array<Record<string, unknown>> {
  return [
    buildOrganizationSchema(origin),
    buildBreadcrumbSchema(
      [
        { name: 'Accueil', path: '/' },
        { name: 'Blog & Conseils', path: '/blog' }
      ],
      origin
    ),
    {
      '@type': 'Blog',
      '@id': `${origin}/blog#blog`,
      url: `${origin}/blog`,
      name: 'Blog & Conseils méthodologiques — WEMANTCHE REDACTION',
      description:
        'Guides pratiques, méthodologie de rédaction de mémoire, conseils pour business plans, rapports de stage, CV et soutenances.',
      publisher: { '@id': `${origin}/#organization` },
      inLanguage: 'fr'
    },
    {
      '@type': 'ItemList',
      name: 'Articles du blog WEMANTCHE REDACTION',
      numberOfItems: posts.length,
      itemListElement: posts.slice(0, 20).map((post, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: `${origin}/article?slug=${encodeURIComponent(post.slug)}`,
        name: post.title
      }))
    }
  ];
}

/**
 * Extrait automatiquement les sections sous forme de questions (`## ... ?` ou `### ... ?`)
 * d'un article Markdown afin de générer un schéma FAQPage pertinent pour l'AEO.
 */
export function extractFaqsFromMarkdown(markdown: string): FaqEntry[] {
  const lines = String(markdown || '').split(/\r?\n/);
  const faqs: FaqEntry[] = [];
  let currentQuestion: string | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (!currentQuestion) return;
    const answer = stripHtmlToText(buffer.join(' '));
    if (answer.length >= 25) {
      faqs.push({ q: currentQuestion, a: answer.slice(0, 420) });
    }
    currentQuestion = null;
    buffer = [];
  };

  for (const line of lines) {
    const headingMatch = /^#{2,3}\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      flush();
      const headingText = stripHtmlToText(headingMatch[1]);
      if (headingText.endsWith('?') && headingText.length >= 10) {
        currentQuestion = headingText;
      }
      continue;
    }
    if (currentQuestion) {
      if (line.trim() === '') continue;
      buffer.push(line);
      if (buffer.join(' ').length > 480) flush();
    }
  }
  flush();
  return faqs.slice(0, 6);
}

export function buildArticleSchemaGraph(
  post: BlogPost,
  readingStats: { words: number; minutes: number } | null,
  origin = getOrigin()
): Array<Record<string, unknown>> {
  const articleUrl = `${origin}/article?slug=${encodeURIComponent(post.slug)}`;
  const publishedIso = post.created_at ? new Date(post.created_at).toISOString() : undefined;
  const modifiedIso = post.updated_at ? new Date(post.updated_at).toISOString() : publishedIso;

  const articleNode: Record<string, unknown> = {
    '@type': 'BlogPosting',
    '@id': `${articleUrl}#article`,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleUrl
    },
    headline: post.seo_title || post.title,
    description: truncateSeoText(post.seo_description || post.excerpt || post.content, 200),
    image: post.image_url ? [resolveAbsoluteUrl(post.image_url, origin)] : [resolveAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, origin)],
    articleSection: post.category || 'Conseils',
    keywords: Array.isArray(post.tags) && post.tags.length ? post.tags.join(', ') : undefined,
    wordCount: readingStats?.words || undefined,
    timeRequired: readingStats?.minutes ? `PT${readingStats.minutes}M` : undefined,
    datePublished: publishedIso,
    dateModified: modifiedIso,
    inLanguage: 'fr',
    author: {
      '@type': 'Person',
      name: post.author || 'Équipe WEMANTCHE REDACTION'
    },
    publisher: { '@id': `${origin}/#organization` }
  };

  const graph: Array<Record<string, unknown>> = [
    buildOrganizationSchema(origin),
    buildBreadcrumbSchema(
      [
        { name: 'Accueil', path: '/' },
        { name: 'Blog', path: '/blog' },
        { name: post.title, path: `/article?slug=${encodeURIComponent(post.slug)}` }
      ],
      origin
    ),
    articleNode
  ];

  const extractedFaqs = extractFaqsFromMarkdown(post.content || '');
  if (extractedFaqs.length >= 2) {
    graph.push(buildFaqSchema(extractedFaqs));
  }

  return graph;
}

export function buildContactSchemaGraph(faqs: FaqEntry[], origin = getOrigin()): Array<Record<string, unknown>> {
  return [
    buildOrganizationSchema(origin),
    buildBreadcrumbSchema(
      [
        { name: 'Accueil', path: '/' },
        { name: 'Contact & Support', path: '/contact' }
      ],
      origin
    ),
    {
      '@type': 'ContactPage',
      '@id': `${origin}/contact#webpage`,
      url: `${origin}/contact`,
      name: 'Contact & Support — WEMANTCHE REDACTION',
      description:
        'Contactez l’équipe éditoriale WEMANTCHE REDACTION à Cotonou par formulaire, email ou WhatsApp. Réponse garantie sous 24 heures.',
      mainEntity: { '@id': `${origin}/#organization` },
      inLanguage: 'fr'
    },
    buildFaqSchema(faqs)
  ];
}

export function buildLegalPageSchemaGraph(
  path: string,
  name: string,
  description: string,
  origin = getOrigin()
): Array<Record<string, unknown>> {
  const url = resolveAbsoluteUrl(path, origin);
  return [
    buildOrganizationSchema(origin),
    buildBreadcrumbSchema(
      [
        { name: 'Accueil', path: '/' },
        { name, path }
      ],
      origin
    ),
    {
      '@type': 'WebPage',
      '@id': `${url}#webpage`,
      url,
      name,
      description,
      isPartOf: { '@id': `${origin}/#website` },
      inLanguage: 'fr'
    }
  ];
}

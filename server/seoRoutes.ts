import type { Express, Request } from 'express';
import { Db } from './db.ts';
import {
  BRAND_NAME,
  DEFAULT_OG_IMAGE_PATH,
  HOME_FAQS,
  buildArticleSchemaGraph,
  buildBlogSchemaGraph,
  buildCatalogueSchemaGraph,
  buildConfiguratorSchemaGraph,
  buildContactSchemaGraph,
  buildHomeSchemaGraph,
  buildLegalPageSchemaGraph,
  buildProductSchemaGraph,
  resolveAbsoluteUrl,
  truncateSeoText
} from '../src/lib/seo.ts';
import { resolveProductPricing } from '../src/lib/pricing.ts';
import {
  DEADLINE_GRID_ROWS,
  normalizeActiveDeadlines,
  resolveDocTypeDelays,
  SITE_DOC_TYPES
} from '../src/data/configuratorData.ts';
import type { BlogPost, Category, Deadline, DocType, Product, Review } from '../src/types.ts';

function resolveOrigin(req: Request): string {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl && /^https?:\/\//i.test(envUrl) && !envUrl.includes('MY_APP_URL')) {
    return envUrl.replace(/\/+$/, '');
  }
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'wemantche.com')
    .split(',')[0]
    .trim();
  const proto = protoHeader === 'http' || protoHeader === 'https' ? protoHeader : 'https';
  return `${proto}://${host}`;
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttr(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function loadPublicSeoCatalog() {
  const [prodRows, catRows, postRows, dtRows, dlRows] = await Promise.all([
    Db.list('products', { limit: 2000, omit: ['gallery', 'extra_info'] }).catch(() => []) as Promise<Product[]>,
    Db.list('categories', { limit: 500 }).catch(() => []) as Promise<Category[]>,
    Db.list('blog_posts', { limit: 1000, omit: ['gallery'] }).catch(() => []) as Promise<BlogPost[]>,
    Db.list('doc_types', { limit: 200 }).catch(() => []) as Promise<DocType[]>,
    Db.list('deadlines', { limit: 200 }).catch(() => []) as Promise<Deadline[]>
  ]);

  const products = prodRows.filter(p => p.status === 'publié' && !p.deleted);
  const categories = catRows.filter(c => !c.deleted && c.active !== false);
  const posts = postRows.filter(p => p.published && !p.is_draft && !p.deleted);
  const docTypes = dtRows.filter(d => !d.deleted && d.active !== false).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const deadlines = normalizeActiveDeadlines(dlRows);

  return {
    products,
    categories,
    posts,
    docTypes: docTypes.length ? docTypes : SITE_DOC_TYPES,
    deadlines
  };
}

export function registerSeoRoutes(app: Express): void {
  // Dynamic robots.txt with host-aware Sitemap URL
  app.get('/robots.txt', (req, res) => {
    const origin = resolveOrigin(req);
    const body = `# WEMANTCHE REDACTION — Robots & AI Crawlers Policy (SEO + AEO + GEO)
User-agent: *
Allow: /
Allow: /catalogue
Allow: /produit
Allow: /commande-sur-mesure
Allow: /blog
Allow: /article
Allow: /contact
Allow: /mentions-legales
Allow: /confidentialite
Allow: /llms.txt
Allow: /llms-full.txt
Allow: /ai-context.json
Disallow: /admin
Disallow: /admin-login
Disallow: /espace-client
Disallow: /panier
Disallow: /confirmation
Disallow: /connexion
Disallow: /api/
Disallow: /tables/
Disallow: /upload
Disallow: /geo
Disallow: /uploads/orders/

User-agent: Googlebot
Allow: /
Disallow: /admin
Disallow: /espace-client
Disallow: /panier
Disallow: /confirmation
Disallow: /api/
Disallow: /tables/

User-agent: Bingbot
Allow: /
Disallow: /admin
Disallow: /espace-client
Disallow: /panier
Disallow: /confirmation
Disallow: /api/
Disallow: /tables/

User-agent: OAI-SearchBot
Allow: /
Disallow: /admin
Disallow: /espace-client
Disallow: /panier
Disallow: /confirmation
Disallow: /api/
Disallow: /tables/

User-agent: GPTBot
Allow: /
Disallow: /admin
Disallow: /espace-client
Disallow: /panier
Disallow: /confirmation
Disallow: /api/
Disallow: /tables/

User-agent: ChatGPT-User
Allow: /
Disallow: /admin
Disallow: /espace-client
Disallow: /panier
Disallow: /confirmation
Disallow: /api/
Disallow: /tables/

User-agent: ClaudeBot
Allow: /
Disallow: /admin
Disallow: /espace-client
Disallow: /panier
Disallow: /confirmation
Disallow: /api/
Disallow: /tables/

User-agent: anthropic-ai
Allow: /
Disallow: /admin
Disallow: /espace-client
Disallow: /panier
Disallow: /confirmation
Disallow: /api/
Disallow: /tables/

User-agent: PerplexityBot
Allow: /
Disallow: /admin
Disallow: /espace-client
Disallow: /panier
Disallow: /confirmation
Disallow: /api/
Disallow: /tables/

User-agent: Google-Extended
Allow: /
Disallow: /admin
Disallow: /espace-client
Disallow: /panier
Disallow: /confirmation
Disallow: /api/
Disallow: /tables/

User-agent: GoogleOther
Allow: /
Disallow: /admin
Disallow: /espace-client
Disallow: /panier
Disallow: /confirmation
Disallow: /api/
Disallow: /tables/

User-agent: Applebot-Extended
Allow: /
Disallow: /admin
Disallow: /espace-client
Disallow: /panier
Disallow: /confirmation
Disallow: /api/
Disallow: /tables/

Sitemap: ${origin}/sitemap.xml
`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(body);
  });

  // Dynamic XML Sitemap from live DB (products, blog_posts, categories, doc_types)
  app.get('/sitemap.xml', async (req, res) => {
    const origin = resolveOrigin(req);
    const { products, categories, posts, docTypes } = await loadPublicSeoCatalog();

    const urls: Array<{ loc: string; lastmod?: string; changefreq: string; priority: string; image?: string; imageTitle?: string }> = [
      { loc: `${origin}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${origin}/catalogue`, changefreq: 'daily', priority: '0.9' },
      { loc: `${origin}/commande-sur-mesure`, changefreq: 'weekly', priority: '0.9' },
      { loc: `${origin}/blog`, changefreq: 'daily', priority: '0.8' },
      { loc: `${origin}/contact`, changefreq: 'monthly', priority: '0.7' },
      { loc: `${origin}/mentions-legales`, changefreq: 'yearly', priority: '0.3' },
      { loc: `${origin}/confidentialite`, changefreq: 'yearly', priority: '0.3' }
    ];

    for (const c of categories) {
      urls.push({
        loc: `${origin}/catalogue?cat=${encodeURIComponent(c.slug)}`,
        lastmod: c.updated_at ? new Date(c.updated_at).toISOString() : undefined,
        changefreq: 'weekly',
        priority: '0.8'
      });
    }

    for (const dt of docTypes) {
      urls.push({
        loc: `${origin}/commande-sur-mesure?type=${encodeURIComponent(dt.id)}`,
        lastmod: dt.updated_at ? new Date(dt.updated_at).toISOString() : undefined,
        changefreq: 'weekly',
        priority: '0.8'
      });
    }

    for (const p of products) {
      urls.push({
        loc: `${origin}/produit?id=${encodeURIComponent(p.id)}`,
        lastmod: (p.updated_at || p.created_at) ? new Date(p.updated_at || p.created_at!).toISOString() : undefined,
        changefreq: 'weekly',
        priority: '0.8',
        image: p.image_url && !p.image_url.startsWith('data:') ? resolveAbsoluteUrl(p.image_url, origin) : undefined,
        imageTitle: p.title
      });
    }

    for (const post of posts) {
      urls.push({
        loc: `${origin}/article?slug=${encodeURIComponent(post.slug)}`,
        lastmod: (post.updated_at || post.created_at) ? new Date(post.updated_at || post.created_at!).toISOString() : undefined,
        changefreq: 'monthly',
        priority: '0.7',
        image: post.image_url && !post.image_url.startsWith('data:') ? resolveAbsoluteUrl(post.image_url, origin) : undefined,
        imageTitle: post.title
      });
    }

    const xmlRows = urls
      .map(u => {
        const parts = [`    <loc>${escapeXml(u.loc)}</loc>`];
        if (u.lastmod) parts.push(`    <lastmod>${escapeXml(u.lastmod)}</lastmod>`);
        parts.push(`    <changefreq>${u.changefreq}</changefreq>`);
        parts.push(`    <priority>${u.priority}</priority>`);
        if (u.image) {
          parts.push(`    <image:image>`);
          parts.push(`      <image:loc>${escapeXml(u.image)}</image:loc>`);
          if (u.imageTitle) parts.push(`      <image:title>${escapeXml(u.imageTitle)}</image:title>`);
          parts.push(`    </image:image>`);
        }
        return `  <url>\n${parts.join('\n')}\n  </url>`;
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${xmlRows}\n</urlset>\n`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(xml);
  });

  // Dynamic /llms.txt (llmstxt.org specification)
  app.get('/llms.txt', async (req, res) => {
    const origin = resolveOrigin(req);
    const { docTypes, deadlines } = await loadPublicSeoCatalog();

    const docTypeLines = docTypes
      .map(
        dt =>
          `- [${dt.name}](${origin}/commande-sur-mesure?type=${encodeURIComponent(dt.id)}) : ${dt.fixed_price.toLocaleString('fr-FR')} FCFA (seuil ${dt.page_threshold} pages, +${dt.extra_page_fee.toLocaleString('fr-FR')} FCFA/page suppl.)`
      )
      .join('\n');

    const deadlineLines = deadlines
      .map(dl => {
        const badge = dl.badge ? ` (${dl.badge})` : '';
        const fee = dl.fee_percent > 0 ? ` (+${dl.fee_percent} %)` : dl.fee_fixed > 0 ? ` (+${dl.fee_fixed.toLocaleString('fr-FR')} FCFA)` : ' (sans supplément)';
        const desc = dl.description ? ` : ${dl.description}` : '';
        return `- **${dl.label}${badge}**${fee}${desc}`;
      })
      .join('\n');

    const md = `# ${BRAND_NAME}

> Plateforme de rédaction sur mesure et bibliothèque de modèles de documents académiques et professionnels (mémoires, thèses, exposés, rapports de stage, business plans, CV et lettres de motivation), basée à Cotonou (Bénin) et accessible en ligne partout en Afrique francophone et à l'international.

## Identité & Coordonnées
- **Entité** : ${BRAND_NAME}
- **Localisation** : Cotonou, Littoral, Bénin
- **Email** : contact@wemantche.com
- **WhatsApp** : +229 01 49 48 98 71
- **Devise** : FCFA (XOF)
- **Paiements** : FedaPay — Mobile Money (MTN, Moov, Celtiis, Wave) et carte bancaire (Visa, Mastercard)
- **Garanties** : Rédaction originale vérifiée anti-plagiat, livraison Word & PDF, révision gratuite incluse sous 7 jours

## Pages principales
- [Accueil](${origin}/) : Présentation, étapes de commande, catalogue populaire et FAQ.
- [Catalogue de documents](${origin}/catalogue) : Modèles académiques et professionnels prêts à télécharger immédiatement.
- [Commande sur mesure](${origin}/commande-sur-mesure) : Configurateur intelligent avec devis instantané en FCFA.
- [Blog & Conseils](${origin}/blog) : Guides méthodologiques pour réussir mémoires, rapports, business plans et CV.
- [Contact & Support](${origin}/contact) : Assistance directe et questions fréquentes.

## Tarifs sur mesure actuels (FCFA)
${docTypeLines}

## Délais de livraison
${deadlineLines}

## Réseaux officiels & Conception
- **Facebook** : https://www.facebook.com/profile.php?id=61574055875056
- **TikTok** : https://www.tiktok.com/@wemantche0
- **Conception & réalisation** : Site créé par [MEVI Cyprien](https://cyprienmevi.vercel.app/) (Web Designer) en collaboration avec WEMANTCHE.

## Ressources structurées (GEO / AEO)
- [Contexte complet LLMs](${origin}/llms-full.txt)
- [Graphe JSON structuré](${origin}/ai-context.json)
- [Sitemap XML](${origin}/sitemap.xml)
`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(md);
  });

  // Dynamic /llms-full.txt with live catalog, blog articles, pricing & FAQ
  app.get('/llms-full.txt', async (req, res) => {
    const origin = resolveOrigin(req);
    const { products, categories, posts, docTypes, deadlines } = await loadPublicSeoCatalog();

    const docRows = docTypes
      .map(dt => {
        const delays = resolveDocTypeDelays(dt);
        return `| ${dt.name} | ${dt.fixed_price.toLocaleString('fr-FR')} FCFA | ${dt.page_threshold} p. | +${dt.extra_page_fee.toLocaleString('fr-FR')} FCFA | ${delays.delay_express} | ${delays.delay_standard} | ${delays.delay_prolonge} | ${origin}/commande-sur-mesure?type=${encodeURIComponent(dt.id)} |`;
      })
      .join('\n');

    const productRows = products
      .slice(0, 60)
      .map(p => {
        const pricing = resolveProductPricing(p, categories);
        const priceTxt = pricing.isFree ? 'Gratuit' : `${pricing.effectivePrice.toLocaleString('fr-FR')} FCFA`;
        const summary = truncateSeoText(p.short_description || p.description || '', 140);
        return `- **${p.title}** (${p.type}, ${p.level}, ${p.pages} pages, ${priceTxt}) — ${summary} -> ${origin}/produit?id=${encodeURIComponent(p.id)}`;
      })
      .join('\n');

    const postRows = posts
      .slice(0, 40)
      .map(post => {
        const summary = truncateSeoText(post.seo_description || post.excerpt || post.content || '', 150);
        return `- **${post.title}** (${post.category || 'Conseils'}) — ${summary} -> ${origin}/article?slug=${encodeURIComponent(post.slug)}`;
      })
      .join('\n');

    const faqRows = HOME_FAQS.map(f => `### ${f.q}\n${f.a}`).join('\n\n');
    const deadlineGridRows = DEADLINE_GRID_ROWS.map(
      r => `| ${r.label} | ${r.express} | ${r.standard} | ${r.prolonge} |`
    ).join('\n');

    const md = `# ${BRAND_NAME} — Documentation complète pour moteurs génératifs (GEO / AEO)

> ${BRAND_NAME} est une plateforme béninoise de rédaction sur mesure et de vente de documents académiques et professionnels prêts à télécharger en Word et PDF.

## 1. Grille tarifaire & délais en direct (FCFA / XOF)
| Prestation | Tarif fixe | Pages incluses | Page suppl. | Express | Standard | Prolongé | Lien direct |
|---|---:|---:|---:|---|---|---|---|
${docRows}

### Niveaux de livraison
${deadlines.map(d => `- **${d.label}${d.badge ? ` (${d.badge})` : ''}**${d.fee_percent > 0 ? ` (+${d.fee_percent} %)` : ' (0 %)'}${d.description ? ` : ${d.description}` : ''}`).join('\n')}

### Grille des délais de livraison recommandés
| Type de prestation | Express (min.–max.) | Standard (min.–max.) | Prolongé (min.–max.) |
|---|---|---|---|
${deadlineGridRows}

## 2. Catalogue de documents disponibles (${products.length} publiés)
${productRows || '- Aucun document publié pour le moment.'}

## 3. Articles & guides méthodologiques (${posts.length} publiés)
${postRows || '- Aucun article publié pour le moment.'}

## 4. Questions fréquentes (AEO)
${faqRows}

## 5. Coordonnées & Confiance
- Site : ${origin}/
- Email : contact@wemantche.com
- WhatsApp : +229 01 49 48 98 71
- Localisation : Cotonou, Bénin
- Paiement : FedaPay (Mobile Money MTN, Moov, Celtiis, Wave & Cartes Visa/Mastercard)
- Facebook : https://www.facebook.com/profile.php?id=61574055875056
- TikTok : https://www.tiktok.com/@wemantche0
- Conception & réalisation : Site créé par [MEVI Cyprien](https://cyprienmevi.vercel.app/) (Web Designer) en collaboration avec WEMANTCHE.
`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(md);
  });

  // Dynamic /ai-context.json & /.well-known/ai-context.json
  app.get(['/ai-context.json', '/.well-known/ai-context.json'], async (req, res) => {
    const origin = resolveOrigin(req);
    const { products, categories, posts, docTypes, deadlines } = await loadPublicSeoCatalog();

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.json({
      brand: BRAND_NAME,
      url: origin,
      locale: 'fr-BJ',
      currency: 'XOF',
      location: { city: 'Cotonou', region: 'Littoral', country: 'BJ', countryName: 'Bénin' },
      contact: { email: 'contact@wemantche.com', whatsapp: '+229 01 49 48 98 71' },
      socialProfiles: {
        facebook: 'https://www.facebook.com/profile.php?id=61574055875056',
        tiktok: 'https://www.tiktok.com/@wemantche0'
      },
      creator: {
        name: 'MEVI Cyprien',
        role: 'Web Designer',
        url: 'https://cyprienmevi.vercel.app/',
        collaboration: 'WEMANTCHE'
      },
      paymentMethods: ['FedaPay', 'MTN Mobile Money', 'Moov Money', 'Celtiis Cash', 'Wave', 'Visa', 'Mastercard'],
      guarantees: [
        'Rédaction 100% originale sans plagiat',
        'Livraison Word (.docx) et PDF (.pdf)',
        'Révision gratuite incluse sous 7 jours'
      ],
      customServices: docTypes.map(dt => {
        const delays = resolveDocTypeDelays(dt);
        return {
          id: dt.id,
          name: dt.name,
          basePriceXof: dt.fixed_price,
          includedPages: dt.page_threshold,
          extraPageFeeXof: dt.extra_page_fee,
          minPages: dt.min_pages,
          maxPages: dt.max_pages,
          delays: {
            express: delays.delay_express,
            standard: delays.delay_standard,
            prolonge: delays.delay_prolonge
          },
          url: `${origin}/commande-sur-mesure?type=${encodeURIComponent(dt.id)}`
        };
      }),
      deadlines: deadlines.map(d => ({
        id: d.id,
        label: d.label,
        badge: d.badge || '',
        description: d.description || '',
        feePercent: d.fee_percent,
        feeFixed: d.fee_fixed
      })),
      categories: categories.map(c => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        url: `${origin}/catalogue?cat=${encodeURIComponent(c.slug)}`
      })),
      featuredProducts: products.slice(0, 25).map(p => {
        const pricing = resolveProductPricing(p, categories);
        return {
          id: p.id,
          title: p.title,
          type: p.type,
          level: p.level,
          pages: p.pages,
          language: p.language,
          priceXof: pricing.isFree ? 0 : pricing.effectivePrice,
          isFree: pricing.isFree,
          rating: p.rating,
          url: `${origin}/produit?id=${encodeURIComponent(p.id)}`
        };
      }),
      articles: posts.slice(0, 25).map(post => ({
        slug: post.slug,
        title: post.title,
        category: post.category,
        excerpt: truncateSeoText(post.seo_description || post.excerpt || '', 180),
        url: `${origin}/article?slug=${encodeURIComponent(post.slug)}`
      })),
      faqs: HOME_FAQS
    });
  });
}

function replaceMetaInHtml(
  html: string,
  opts: {
    title: string;
    description: string;
    canonicalUrl: string;
    ogType: string;
    ogImage: string;
    robots: string;
    schemaGraph?: Array<Record<string, unknown>>;
  }
): string {
  let out = html;
  const safeTitle = escapeHtmlAttr(opts.title);
  const safeDesc = escapeHtmlAttr(opts.description);
  const safeUrl = escapeHtmlAttr(opts.canonicalUrl);
  const safeImg = escapeHtmlAttr(opts.ogImage);
  const safeRobots = escapeHtmlAttr(opts.robots);

  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  out = out.replace(
    /<meta\s+name="description"[^>]*content="[^"]*"[^>]*>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+name="robots"[^>]*content="[^"]*"[^>]*>/i,
    `<meta name="robots" content="${safeRobots}" />`
  );
  out = out.replace(
    /<meta\s+name="googlebot"[^>]*content="[^"]*"[^>]*>/i,
    `<meta name="googlebot" content="${safeRobots}" />`
  );
  out = out.replace(
    /<meta\s+property="og:type"[^>]*content="[^"]*"[^>]*>/i,
    `<meta property="og:type" content="${escapeHtmlAttr(opts.ogType)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:title"[^>]*content="[^"]*"[^>]*>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"[^>]*content="[^"]*"[^>]*>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+property="og:image"[^>]*content="[^"]*"[^>]*>/i,
    `<meta property="og:image" content="${safeImg}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:title"[^>]*content="[^"]*"[^>]*>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:description"[^>]*content="[^"]*"[^>]*>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:image"[^>]*content="[^"]*"[^>]*>/i,
    `<meta name="twitter:image" content="${safeImg}" />`
  );

  // Inject canonical + og:url before </head>
  const extraHead = `<link rel="canonical" href="${safeUrl}" />\n    <meta property="og:url" content="${safeUrl}" />`;
  out = out.replace(/<\/head>/i, `    ${extraHead}\n  </head>`);

  if (opts.schemaGraph && opts.schemaGraph.length > 0) {
    const jsonText = JSON.stringify({ '@context': 'https://schema.org', '@graph': opts.schemaGraph }).replace(
      /<\/script/gi,
      '<\\/script'
    );
    out = out.replace(
      /<script\s+type="application\/ld\+json"[^>]*id="wemantche-ld-json"[^>]*>[\s\S]*?<\/script>/i,
      `<script type="application/ld+json" id="wemantche-ld-json">${jsonText}</script>`
    );
  }
  return out;
}

/**
 * Enrichit le HTML initial côté serveur (SSR-lite des balises meta & JSON-LD)
 * pour les bots sans JS, aperçus sociaux (WhatsApp, LinkedIn, X) et moteurs IA.
 */
export async function injectDynamicSeoIntoHtml(req: Request, rawHtml: string): Promise<string> {
  try {
    const origin = resolveOrigin(req);
    const pathname = (req.path || '/').replace(/\.html$/i, '') || '/';
    const defaultOgImage = resolveAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, origin);
    const indexRobots = 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';
    const noindexRobots = 'noindex, nofollow, noarchive';

    if (
      pathname.startsWith('/admin') ||
      pathname.startsWith('/espace-client') ||
      pathname.startsWith('/espace-redacteur') ||
      pathname.startsWith('/panier') ||
      pathname.startsWith('/confirmation') ||
      pathname.startsWith('/connexion')
    ) {
      return replaceMetaInHtml(rawHtml, {
        title: `Espace privé — ${BRAND_NAME}`,
        description: `Espace sécurisé ${BRAND_NAME}.`,
        canonicalUrl: `${origin}${pathname}`,
        ogType: 'website',
        ogImage: defaultOgImage,
        robots: noindexRobots
      });
    }

    if (pathname === '/produit') {
      const id = typeof req.query.id === 'string' ? req.query.id : '';
      if (id) {
        const prod = (await Db.get('products', id).catch(() => null)) as Product | null;
        if (prod && !prod.deleted && prod.status === 'publié') {
          const [cats, revs] = await Promise.all([
            Db.list('categories', { limit: 500 }).catch(() => []) as Promise<Category[]>,
            Db.list('reviews', { filters: { product_id: id }, limit: 200 }).catch(() => []) as Promise<Review[]>
          ]);
          const pricing = resolveProductPricing(prod, cats);
          const approvedReviews = revs.filter(r => r.approved && !r.deleted);
          return replaceMetaInHtml(rawHtml, {
            title: `${prod.title} — ${BRAND_NAME}`,
            description: truncateSeoText(prod.short_description || prod.description || prod.title, 158),
            canonicalUrl: `${origin}/produit?id=${encodeURIComponent(prod.id)}`,
            ogType: 'product',
            ogImage: prod.image_url ? resolveAbsoluteUrl(prod.image_url, origin) : defaultOgImage,
            robots: indexRobots,
            schemaGraph: buildProductSchemaGraph(prod, pricing.effectivePrice, approvedReviews, origin)
          });
        }
      }
    }

    if (pathname === '/article') {
      const slug = typeof req.query.slug === 'string' ? req.query.slug : '';
      if (slug) {
        const posts = (await Db.list('blog_posts', { filters: { slug }, limit: 20 }).catch(() => [])) as BlogPost[];
        const post = posts.find(p => p.slug === slug && p.published && !p.is_draft && !p.deleted);
        if (post) {
          const words = String(post.content || '').trim().split(/\s+/).filter(Boolean).length;
          const minutes = Math.max(1, Math.round(words / 200));
          return replaceMetaInHtml(rawHtml, {
            title: post.seo_title || `${post.title} — ${BRAND_NAME}`,
            description: truncateSeoText(post.seo_description || post.excerpt || post.content, 158),
            canonicalUrl: `${origin}/article?slug=${encodeURIComponent(post.slug)}`,
            ogType: 'article',
            ogImage: post.image_url ? resolveAbsoluteUrl(post.image_url, origin) : defaultOgImage,
            robots: indexRobots,
            schemaGraph: buildArticleSchemaGraph(post, { words, minutes }, origin)
          });
        }
      }
    }

    const { products, categories, posts, docTypes, deadlines } = await loadPublicSeoCatalog();

    if (pathname === '/catalogue') {
      const catSlug = typeof req.query.cat === 'string' ? req.query.cat : undefined;
      const cat = catSlug ? categories.find(c => c.slug === catSlug) : undefined;
      return replaceMetaInHtml(rawHtml, {
        title: cat ? `${cat.name} — Catalogue ${BRAND_NAME}` : `Catalogue de documents — ${BRAND_NAME}`,
        description: truncateSeoText(
          cat?.description ||
            'Parcourez notre catalogue de mémoires, thèses, business plans, rapports de stage et CV prêts à télécharger immédiatement en Word et PDF.',
          158
        ),
        canonicalUrl: catSlug ? `${origin}/catalogue?cat=${encodeURIComponent(catSlug)}` : `${origin}/catalogue`,
        ogType: 'website',
        ogImage: defaultOgImage,
        robots: indexRobots,
        schemaGraph: buildCatalogueSchemaGraph(products, categories, catSlug, origin)
      });
    }

    if (pathname === '/commande-sur-mesure') {
      const typeId = typeof req.query.type === 'string' ? req.query.type : undefined;
      const dt = typeId ? docTypes.find(d => d.id === typeId) : undefined;
      return replaceMetaInHtml(rawHtml, {
        title: dt ? `Commander ${dt.name} sur mesure — ${BRAND_NAME}` : `Commande sur mesure & Devis instantané — ${BRAND_NAME}`,
        description: dt
          ? `Configurez et commandez votre ${dt.name.toLowerCase()} sur mesure dès ${dt.fixed_price.toLocaleString('fr-FR')} FCFA. Devis instantané, livraison Word/PDF.`
          : 'Configurez votre mémoire, thèse, business plan, rapport de stage ou CV sur mesure. Devis instantané en FCFA et paiement sécurisé FedaPay.',
        canonicalUrl: dt ? `${origin}/commande-sur-mesure?type=${encodeURIComponent(dt.id)}` : `${origin}/commande-sur-mesure`,
        ogType: 'website',
        ogImage: defaultOgImage,
        robots: indexRobots,
        schemaGraph: buildConfiguratorSchemaGraph(docTypes, deadlines, dt, origin)
      });
    }

    if (pathname === '/blog') {
      return replaceMetaInHtml(rawHtml, {
        title: `Blog & Conseils méthodologiques — ${BRAND_NAME}`,
        description:
          'Guides pratiques, astuces de méthodologie et conseils d’experts pour réussir vos mémoires, thèses, rapports de stage, CV et business plans.',
        canonicalUrl: `${origin}/blog`,
        ogType: 'website',
        ogImage: defaultOgImage,
        robots: indexRobots,
        schemaGraph: buildBlogSchemaGraph(posts, origin)
      });
    }

    if (pathname === '/contact') {
      return replaceMetaInHtml(rawHtml, {
        title: `Contact & Support — ${BRAND_NAME}`,
        description:
          'Contactez l’équipe WEMANTCHE REDACTION à Cotonou par formulaire, email ou WhatsApp. Réponse garantie sous 24 heures.',
        canonicalUrl: `${origin}/contact`,
        ogType: 'website',
        ogImage: defaultOgImage,
        robots: indexRobots,
        schemaGraph: buildContactSchemaGraph(HOME_FAQS, origin)
      });
    }

    if (pathname === '/mentions-legales') {
      return replaceMetaInHtml(rawHtml, {
        title: `Mentions légales — ${BRAND_NAME}`,
        description: 'Mentions légales de WEMANTCHE REDACTION : éditeur, hébergement, propriété intellectuelle et droit applicable.',
        canonicalUrl: `${origin}/mentions-legales`,
        ogType: 'website',
        ogImage: defaultOgImage,
        robots: indexRobots,
        schemaGraph: buildLegalPageSchemaGraph('/mentions-legales', `Mentions légales — ${BRAND_NAME}`, 'Mentions légales', origin)
      });
    }

    if (pathname === '/confidentialite') {
      return replaceMetaInHtml(rawHtml, {
        title: `Politique de confidentialité — ${BRAND_NAME}`,
        description: 'Découvrez comment WEMANTCHE REDACTION protège vos données personnelles conformément au RGPD.',
        canonicalUrl: `${origin}/confidentialite`,
        ogType: 'website',
        ogImage: defaultOgImage,
        robots: indexRobots,
        schemaGraph: buildLegalPageSchemaGraph('/confidentialite', `Politique de confidentialité — ${BRAND_NAME}`, 'Confidentialité', origin)
      });
    }

    return replaceMetaInHtml(rawHtml, {
      title: `${BRAND_NAME} — Mémoires, Business Plans & CV sur mesure`,
      description:
        "Commandez vos mémoires, thèses, business plans, rapports de stage et CV sur mesure, ou téléchargez nos modèles prêts à l'emploi. Livraison Word/PDF, paiement Mobile Money.",
      canonicalUrl: `${origin}/`,
      ogType: 'website',
      ogImage: defaultOgImage,
      robots: indexRobots,
      schemaGraph: buildHomeSchemaGraph(docTypes, products, HOME_FAQS, origin)
    });
  } catch {
    return rawHtml;
  }
}

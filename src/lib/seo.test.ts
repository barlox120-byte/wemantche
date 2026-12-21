import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildArticleSchemaGraph,
  buildHomeSchemaGraph,
  buildProductSchemaGraph,
  extractFaqsFromMarkdown,
  HOME_FAQS,
  resolveAbsoluteUrl,
  truncateSeoText
} from './seo.ts';
import { SITE_DOC_TYPES } from '../data/configuratorData.ts';
import type { BlogPost, Product } from '../types.ts';

test('truncateSeoText strips markdown/HTML and preserves clean word boundaries', () => {
  const input = '<h2>Introduction</h2><p>Voici un <strong>guide complet</strong> pour réussir votre mémoire de Master avec méthode et rigueur académique tout au long de l’année universitaire.</p>';
  const out = truncateSeoText(input, 120);
  assert.ok(!out.includes('<'));
  assert.ok(out.length <= 120);
  assert.ok(out.endsWith('…'));
});

test('resolveAbsoluteUrl handles relative, full and data URIs safely', () => {
  assert.equal(resolveAbsoluteUrl('/catalogue', 'https://wemantche.com'), 'https://wemantche.com/catalogue');
  assert.equal(resolveAbsoluteUrl('https://cdn.example.com/img.png', 'https://wemantche.com'), 'https://cdn.example.com/img.png');
  assert.equal(
    resolveAbsoluteUrl('data:image/png;base64,abc', 'https://wemantche.com'),
    'https://wemantche.com/assets/aistudio/image_ba123fb6.png'
  );
});

test('extractFaqsFromMarkdown extracts question headings and answers for AEO FAQPage', () => {
  const md = `
## Qu'est-ce qu'une problématique de mémoire ?
La problématique est la question centrale qui oriente toute votre recherche académique et structure votre plan.

### Comment formuler une bonne hypothèse ?
Une hypothèse doit être claire, vérifiable sur le terrain et directement liée à la question de recherche.

## Conclusion
Ce paragraphe n'est pas une question.
`;
  const faqs = extractFaqsFromMarkdown(md);
  assert.equal(faqs.length, 2);
  assert.equal(faqs[0].q, "Qu'est-ce qu'une problématique de mémoire ?");
  assert.ok(faqs[1].a.includes('hypothèse'));
});

test('buildHomeSchemaGraph produces Organization, WebSite, Service, HowTo and FAQPage', () => {
  const graph = buildHomeSchemaGraph(SITE_DOC_TYPES, [], HOME_FAQS, 'https://wemantche.com');
  const types = graph.flatMap(n => (Array.isArray(n['@type']) ? n['@type'] : [n['@type']]));
  assert.ok(types.includes('Organization'));
  assert.ok(types.includes('WebSite'));
  assert.ok(types.includes('Service'));
  assert.ok(types.includes('HowTo'));
  assert.ok(types.includes('FAQPage'));

  const org = graph.find(n => Array.isArray(n['@type']) && n['@type'].includes('Organization')) as any;
  assert.ok(Array.isArray(org.sameAs));
  assert.ok(org.sameAs.includes('https://www.facebook.com/profile.php?id=61574055875056'));
  assert.ok(org.sameAs.includes('https://www.tiktok.com/@wemantche0'));

  const site = graph.find(n => n['@type'] === 'WebSite') as any;
  assert.equal(site.creator?.name, 'MEVI Cyprien');
  assert.equal(site.creator?.url, 'https://cyprienmevi.vercel.app/');
});

test('buildProductSchemaGraph generates XOF Offer, AggregateRating and FAQPage', () => {
  const product: Product = {
    id: 'prod-1',
    title: 'Mémoire Finance d’entreprise',
    description: '<p>Mémoire complet</p>',
    category: 'memoires',
    type: 'Mémoire',
    price: 15000,
    pages: 82,
    level: 'Master',
    language: 'Français',
    rating: 4.9,
    reviews_count: 14,
    downloads: 120,
    status: 'publié'
  };
  const graph = buildProductSchemaGraph(product, 12000, [], 'https://wemantche.com');
  const prodNode = graph.find(n => n['@type'] === 'Product') as any;
  assert.ok(prodNode);
  assert.equal(prodNode.offers.priceCurrency, 'XOF');
  assert.equal(prodNode.offers.price, 12000);
  assert.equal(prodNode.aggregateRating.ratingValue, 4.9);
});

test('buildArticleSchemaGraph attaches BlogPosting and extracted FAQPage when Q&A headings exist', () => {
  const post: BlogPost = {
    id: 'post-1',
    title: 'Réussir sa soutenance de mémoire',
    slug: 'reussir-soutenance-memoire',
    category: 'Méthodologie',
    excerpt: 'Conseils pratiques pour briller devant le jury.',
    content: `
## Combien de temps dure une soutenance ?
Une soutenance dure généralement entre 15 et 20 minutes de présentation suivies de questions du jury.

## Comment préparer ses diapositives PowerPoint ?
Limitez le texte par diapositive, utilisez des schémas clairs et structurez votre discours en 10 à 12 slides.
`,
    author: 'Équipe WEMANTCHE',
    published: true,
    created_at: 1760000000000
  };
  const graph = buildArticleSchemaGraph(post, { words: 350, minutes: 2 }, 'https://wemantche.com');
  const types = graph.map(n => n['@type']);
  assert.ok(types.includes('BlogPosting'));
  assert.ok(types.includes('BreadcrumbList'));
  assert.ok(types.includes('FAQPage'));
});

test('configurator deadline helpers expose 3 canonical tiers, normalize legacy rows, and format per-service ranges', async () => {
  const {
    DEADLINE_GRID_ROWS,
    findDefaultDeadlineIndex,
    formatDeadlineLabel,
    normalizeActiveDeadlines,
    resolveDeadlineRange,
    SITE_DEADLINES
  } = await import('../data/configuratorData.ts');

  assert.equal(SITE_DEADLINES.length, 3);
  assert.deepEqual(SITE_DEADLINES.map(d => d.id), ['dl-express', 'dl-standard', 'dl-prolonge']);
  assert.equal(SITE_DEADLINES[0].badge, 'Prioritaire');
  assert.equal(findDefaultDeadlineIndex(SITE_DEADLINES), 1);

  const normalized = normalizeActiveDeadlines([
    { id: 'dl-6h', label: '6 heures', fee_percent: 100, fee_fixed: 0, sort_order: 1, active: true },
    { id: 'dl-15j', label: '15 jours', fee_percent: 0, fee_fixed: 0, sort_order: 9, active: true }
  ]);
  assert.deepEqual(normalized.map(d => d.id), ['dl-express', 'dl-standard', 'dl-prolonge']);

  assert.equal(DEADLINE_GRID_ROWS.length, 13);
  const memoire = SITE_DOC_TYPES.find(d => d.id === 'dt-memoire')!;
  const these = SITE_DOC_TYPES.find(d => d.id === 'dt-these')!;
  const devis = SITE_DOC_TYPES.find(d => d.id === 'dt-devis')!;
  const cv = SITE_DOC_TYPES.find(d => d.id === 'dt-cv')!;

  assert.equal(resolveDeadlineRange(memoire, SITE_DEADLINES[0]), '5–7 jours');
  assert.equal(resolveDeadlineRange(memoire, SITE_DEADLINES[1]), '10–15 jours');
  assert.equal(resolveDeadlineRange(memoire, SITE_DEADLINES[2]), '16–25 jours');
  assert.equal(resolveDeadlineRange(these, SITE_DEADLINES[2]), '31–45 jours');
  assert.equal(resolveDeadlineRange(devis, SITE_DEADLINES[0]), 'Quelques heures–1 jour');
  assert.equal(resolveDeadlineRange(cv, SITE_DEADLINES[0]), '1 jour');
  assert.equal(formatDeadlineLabel(memoire, SITE_DEADLINES[1]), 'Standard (10–15 jours)');
  assert.equal(formatDeadlineLabel({ id: 'dt-custom-em', name: 'Étude de marché' }, SITE_DEADLINES[1]), 'Standard (6–10 jours)');
});

import type { Deadline, DocType } from '../types';

export type DeadlineTierKey = 'express' | 'standard' | 'prolonge';

export interface DocTypeDelayRanges {
  delay_express: string;
  delay_standard: string;
  delay_prolonge: string;
}

export interface DeadlineGridRow {
  label: string;
  docTypeIds: string[];
  matchPattern?: RegExp;
  express: string;
  standard: string;
  prolonge: string;
}

export const LEGACY_DEADLINE_IDS = [
  'dl-6h',
  'dl-12h',
  'dl-24h',
  'dl-48h',
  'dl-72h',
  'dl-5j',
  'dl-7j',
  'dl-10j',
  'dl-15j'
] as const;

export const DEADLINE_GRID_ROWS: DeadlineGridRow[] = [
  { label: 'Exposé', docTypeIds: ['dt-expose', 'dt-expose-livre'], express: '1–2 jours', standard: '3–4 jours', prolonge: '5–7 jours' },
  { label: 'Mini mémoire', docTypeIds: ['dt-mini-memoire'], express: '2–3 jours', standard: '4–7 jours', prolonge: '8–12 jours' },
  { label: 'Mémoire', docTypeIds: ['dt-memoire'], express: '5–7 jours', standard: '10–15 jours', prolonge: '16–25 jours' },
  { label: 'Thèse / Doctorat', docTypeIds: ['dt-these'], express: '10–15 jours', standard: '20–30 jours', prolonge: '31–45 jours' },
  { label: 'Rapport de stage (25 pages max.)', docTypeIds: ['dt-rapport'], express: '2–3 jours', standard: '4–6 jours', prolonge: '7–10 jours' },
  { label: 'Business plan (35 pages max.)', docTypeIds: ['dt-bp'], express: '3–5 jours', standard: '6–10 jours', prolonge: '11–15 jours' },
  { label: 'CV professionnel', docTypeIds: ['dt-cv'], express: '1 jour', standard: '2 jours', prolonge: '3 jours' },
  { label: 'Lettre de motivation', docTypeIds: ['dt-lm'], express: '1 jour', standard: '2 jours', prolonge: '3 jours' },
  { label: 'Contrat juridique (15 pages max.)', docTypeIds: ['dt-contrat'], express: '2–3 jours', standard: '4–6 jours', prolonge: '7–10 jours' },
  { label: 'Présentation PowerPoint (12 pages max.)', docTypeIds: ['dt-ppt'], express: '1–2 jours', standard: '3–4 jours', prolonge: '5–7 jours' },
  {
    label: 'Étude de marché',
    docTypeIds: ['dt-etude-marche'],
    matchPattern: /étude de marché|etude de marche/i,
    express: '3–5 jours',
    standard: '6–10 jours',
    prolonge: '11–15 jours'
  },
  { label: 'Projet tutoré', docTypeIds: ['dt-projet'], express: '3–5 jours', standard: '6–10 jours', prolonge: '11–15 jours' },
  { label: 'Devis / Facture / Attestation', docTypeIds: ['dt-devis', 'dt-attestation'], express: 'Quelques heures–1 jour', standard: '1–2 jours', prolonge: '3 jours' }
];

export const SITE_DOC_TYPES: DocType[] = [
  { id: 'dt-expose', name: 'Exposé', icon: 'fa-chalkboard-user', fixed_price: 10000, page_threshold: 15, extra_page_fee: 500, min_pages: 1, max_pages: 30, delay_express: '1–2 jours', delay_standard: '3–4 jours', delay_prolonge: '5–7 jours', sort_order: 1, active: true },
  { id: 'dt-mini-memoire', name: 'Mini mémoire', icon: 'fa-book', fixed_price: 45000, page_threshold: 35, extra_page_fee: 1000, min_pages: 15, max_pages: 60, delay_express: '2–3 jours', delay_standard: '4–7 jours', delay_prolonge: '8–12 jours', sort_order: 2, active: true },
  { id: 'dt-memoire', name: 'Mémoire', icon: 'fa-graduation-cap', fixed_price: 80000, page_threshold: 70, extra_page_fee: 1200, min_pages: 30, max_pages: 200, delay_express: '5–7 jours', delay_standard: '10–15 jours', delay_prolonge: '16–25 jours', sort_order: 3, active: true },
  { id: 'dt-these', name: 'Thèse', icon: 'fa-scroll', fixed_price: 250000, page_threshold: 180, extra_page_fee: 1500, min_pages: 80, max_pages: 400, delay_express: '10–15 jours', delay_standard: '20–30 jours', delay_prolonge: '31–45 jours', sort_order: 4, active: true },
  { id: 'dt-cv', name: 'CV', icon: 'fa-id-card', fixed_price: 5000, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 4, delay_express: '1 jour', delay_standard: '2 jours', delay_prolonge: '3 jours', sort_order: 5, active: true },
  { id: 'dt-lm', name: 'Lettre de motivation', icon: 'fa-envelope-open-text', fixed_price: 4000, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 2, delay_express: '1 jour', delay_standard: '2 jours', delay_prolonge: '3 jours', sort_order: 6, active: true },
  { id: 'dt-rapport', name: 'Rapport de stage', icon: 'fa-briefcase', fixed_price: 35000, page_threshold: 30, extra_page_fee: 800, min_pages: 10, max_pages: 80, delay_express: '2–3 jours', delay_standard: '4–6 jours', delay_prolonge: '7–10 jours', sort_order: 7, active: true },
  { id: 'dt-contrat', name: 'Contrat', icon: 'fa-file-contract', fixed_price: 25000, page_threshold: 10, extra_page_fee: 1000, min_pages: 2, max_pages: 30, delay_express: '2–3 jours', delay_standard: '4–6 jours', delay_prolonge: '7–10 jours', sort_order: 8, active: true },
  { id: 'dt-devis', name: 'Facture / Devis', icon: 'fa-file-invoice', fixed_price: 7500, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 10, delay_express: 'Quelques heures–1 jour', delay_standard: '1–2 jours', delay_prolonge: '3 jours', sort_order: 9, active: true },
  { id: 'dt-attestation', name: 'Attestation', icon: 'fa-file-signature', fixed_price: 7500, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 5, delay_express: 'Quelques heures–1 jour', delay_standard: '1–2 jours', delay_prolonge: '3 jours', sort_order: 10, active: true },
  { id: 'dt-bp', name: 'Business plan', icon: 'fa-rocket', fixed_price: 65000, page_threshold: 35, extra_page_fee: 1000, min_pages: 10, max_pages: 100, delay_express: '3–5 jours', delay_standard: '6–10 jours', delay_prolonge: '11–15 jours', sort_order: 11, active: true },
  { id: 'dt-ppt', name: 'Présentation', icon: 'fa-display', fixed_price: 18000, page_threshold: 20, extra_page_fee: 750, min_pages: 5, max_pages: 60, delay_express: '1–2 jours', delay_standard: '3–4 jours', delay_prolonge: '5–7 jours', sort_order: 12, active: true },
  { id: 'dt-projet', name: 'Projet', icon: 'fa-diagram-project', fixed_price: 40000, page_threshold: 35, extra_page_fee: 800, min_pages: 15, max_pages: 80, delay_express: '3–5 jours', delay_standard: '6–10 jours', delay_prolonge: '11–15 jours', sort_order: 13, active: true },
  { id: 'dt-relecture', name: 'Relecture + Correction', icon: 'fa-check-double', fixed_price: 15000, page_threshold: 20, extra_page_fee: 500, min_pages: 1, max_pages: 250, delay_express: '1–2 jours', delay_standard: '3–5 jours', delay_prolonge: '6–10 jours', sort_order: 14, active: true },
  { id: 'dt-mise-en-forme', name: 'Mise en forme', icon: 'fa-wand-magic-sparkles', fixed_price: 12000, page_threshold: 20, extra_page_fee: 400, min_pages: 1, max_pages: 250, delay_express: '1–2 jours', delay_standard: '2–4 jours', delay_prolonge: '5–7 jours', sort_order: 15, active: true },
  { id: 'dt-expose-livre', name: 'Exposé (Livre / Œuvre)', icon: 'fa-book-open', fixed_price: 10000, page_threshold: 15, extra_page_fee: 500, min_pages: 1, max_pages: 30, delay_express: '1–2 jours', delay_standard: '3–4 jours', delay_prolonge: '5–7 jours', sort_order: 16, active: true }
];

export const SITE_DEADLINES: Deadline[] = [
  {
    id: 'dl-express',
    label: 'Express',
    badge: 'Prioritaire',
    description: "Livraison dans le délai le plus court possible. Cette option peut faire l'objet d'un supplément tarifaire.",
    icon: 'fa-bolt',
    fee_percent: 30,
    fee_fixed: 0,
    sort_order: 1,
    active: true
  },
  {
    id: 'dl-standard',
    label: 'Standard',
    badge: '',
    description: 'Délai de livraison habituel, adapté à la majorité des commandes.',
    icon: 'fa-regular fa-clock',
    fee_percent: 0,
    fee_fixed: 0,
    sort_order: 2,
    active: true
  },
  {
    id: 'dl-prolonge',
    label: 'Prolongé',
    badge: '',
    description: 'Délai supplémentaire permettant un travail approfondi, des recherches et une meilleure vérification du document.',
    icon: 'fa-regular fa-calendar-check',
    fee_percent: 0,
    fee_fixed: 0,
    sort_order: 3,
    active: true
  }
];

const DEFAULT_DOC_TYPE_DELAYS_MAP = new Map<string, DocTypeDelayRanges>(
  SITE_DOC_TYPES.map(dt => [
    dt.id,
    {
      delay_express: dt.delay_express || '',
      delay_standard: dt.delay_standard || '',
      delay_prolonge: dt.delay_prolonge || ''
    }
  ])
);

const LEGACY_DEADLINE_SET = new Set<string>(LEGACY_DEADLINE_IDS);

export function isLegacyDeadlineList(list: Array<Pick<Deadline, 'id' | 'deleted'>>): boolean {
  const active = list.filter(d => !d.deleted);
  if (!active.length) return false;
  return active.every(d => LEGACY_DEADLINE_SET.has(d.id));
}

export function getDeadlineTierKey(deadline?: Pick<Deadline, 'id' | 'label'> | null): DeadlineTierKey | null {
  if (!deadline) return null;
  const id = String(deadline.id || '').trim().toLowerCase();
  const label = String(deadline.label || '').trim().toLowerCase();
  if (id === 'dl-express' || /express|prioritaire|urgent/.test(label)) return 'express';
  if (id === 'dl-prolonge' || /prolong/.test(label)) return 'prolonge';
  if (id === 'dl-standard' || /standard|habituel|normal/.test(label)) return 'standard';
  return null;
}

export function getDefaultDocTypeDelays(
  docType?: Pick<DocType, 'id' | 'name'> | null
): DocTypeDelayRanges {
  if (!docType) {
    return { delay_express: '', delay_standard: '', delay_prolonge: '' };
  }
  const byId = DEFAULT_DOC_TYPE_DELAYS_MAP.get(docType.id);
  if (byId) return { ...byId };

  const name = String(docType.name || '').trim();
  const gridMatch = DEADLINE_GRID_ROWS.find(
    row => row.docTypeIds.includes(docType.id) || (row.matchPattern && row.matchPattern.test(name))
  );
  if (gridMatch) {
    return {
      delay_express: gridMatch.express,
      delay_standard: gridMatch.standard,
      delay_prolonge: gridMatch.prolonge
    };
  }
  if (/th[eè]se|doctorat/i.test(name)) return { delay_express: '10–15 jours', delay_standard: '20–30 jours', delay_prolonge: '31–45 jours' };
  if (/mini[\s-]*m[eé]moire/i.test(name)) return { delay_express: '2–3 jours', delay_standard: '4–7 jours', delay_prolonge: '8–12 jours' };
  if (/m[eé]moire/i.test(name)) return { delay_express: '5–7 jours', delay_standard: '10–15 jours', delay_prolonge: '16–25 jours' };
  if (/rapport/i.test(name)) return { delay_express: '2–3 jours', delay_standard: '4–6 jours', delay_prolonge: '7–10 jours' };
  if (/business plan/i.test(name)) return { delay_express: '3–5 jours', delay_standard: '6–10 jours', delay_prolonge: '11–15 jours' };
  if (/\bcv\b|curriculum/i.test(name)) return { delay_express: '1 jour', delay_standard: '2 jours', delay_prolonge: '3 jours' };
  if (/lettre de motivation/i.test(name)) return { delay_express: '1 jour', delay_standard: '2 jours', delay_prolonge: '3 jours' };
  if (/contrat/i.test(name)) return { delay_express: '2–3 jours', delay_standard: '4–6 jours', delay_prolonge: '7–10 jours' };
  if (/powerpoint|pr[eé]sentation|ppt/i.test(name)) return { delay_express: '1–2 jours', delay_standard: '3–4 jours', delay_prolonge: '5–7 jours' };
  if (/projet/i.test(name)) return { delay_express: '3–5 jours', delay_standard: '6–10 jours', delay_prolonge: '11–15 jours' };
  if (/devis|facture|attestation/i.test(name)) return { delay_express: 'Quelques heures–1 jour', delay_standard: '1–2 jours', delay_prolonge: '3 jours' };
  if (/expos[eé]/i.test(name)) return { delay_express: '1–2 jours', delay_standard: '3–4 jours', delay_prolonge: '5–7 jours' };
  return { delay_express: '1–2 jours', delay_standard: '3–5 jours', delay_prolonge: '6–10 jours' };
}

export function resolveDocTypeDelays(
  docType?: Partial<DocType> | null
): DocTypeDelayRanges {
  const defaults = getDefaultDocTypeDelays(
    docType ? { id: String(docType.id || ''), name: String(docType.name || '') } : null
  );
  return {
    delay_express: String(docType?.delay_express || '').trim() || defaults.delay_express,
    delay_standard: String(docType?.delay_standard || '').trim() || defaults.delay_standard,
    delay_prolonge: String(docType?.delay_prolonge || '').trim() || defaults.delay_prolonge
  };
}

export function resolveDeadlineRange(
  docType?: Partial<DocType> | null,
  deadline?: Pick<Deadline, 'id' | 'label'> | null
): string {
  const tier = getDeadlineTierKey(deadline);
  if (!tier || !docType) return '';
  const ranges = resolveDocTypeDelays(docType);
  if (tier === 'express') return ranges.delay_express;
  if (tier === 'prolonge') return ranges.delay_prolonge;
  return ranges.delay_standard;
}

export function formatDeadlineLabel(
  docType?: Partial<DocType> | null,
  deadline?: Pick<Deadline, 'id' | 'label'> | null
): string {
  const label = String(deadline?.label || '').trim() || 'Standard';
  const range = resolveDeadlineRange(docType, deadline);
  return range ? `${label} (${range})` : label;
}

export function resolveDeadlineMeta(deadline: Deadline): Deadline {
  const tier = getDeadlineTierKey(deadline);
  if (!tier) return deadline;
  const canonical = SITE_DEADLINES.find(d => getDeadlineTierKey(d) === tier);
  if (!canonical) return deadline;
  return {
    ...deadline,
    badge: deadline.badge !== undefined ? deadline.badge : canonical.badge,
    description: String(deadline.description || '').trim() || canonical.description,
    icon: deadline.icon || canonical.icon
  };
}

export function normalizeActiveDeadlines(rows: Deadline[]): Deadline[] {
  const active = (rows || [])
    .filter(d => !d.deleted && d.active !== false)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  if (!active.length || isLegacyDeadlineList(active)) {
    return SITE_DEADLINES;
  }
  return active.map(resolveDeadlineMeta);
}

export function findDefaultDeadlineIndex(list: Deadline[]): number {
  const byId = list.findIndex(d => d.id === 'dl-standard');
  if (byId >= 0) return byId;
  const byTier = list.findIndex(d => getDeadlineTierKey(d) === 'standard');
  if (byTier >= 0) return byTier;
  const byZeroFee = list.findIndex(d => !(d.fee_percent > 0) && !(d.fee_fixed > 0));
  if (byZeroFee >= 0) return byZeroFee;
  return 0;
}

export const CUSTOM_EXTRAS_CATALOG = [
  { key: 'stats', label: 'Analyse statistique', price: 15000, icon: 'fa-chart-column' },
  { key: 'ppt', label: 'Présentation PowerPoint', price: 8000, icon: 'fa-display' },
  { key: 'plagiat', label: 'Rapport anti-plagiat', price: 5000, icon: 'fa-shield-halved' },
  { key: 'design', label: 'Mise en page premium', price: 7000, icon: 'fa-palette' }
] as const;

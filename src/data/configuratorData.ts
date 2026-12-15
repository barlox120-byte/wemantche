import type { Deadline, DocType } from '../types';

export const SITE_DOC_TYPES: DocType[] = [
  { id: 'dt-expose', name: 'Exposé', icon: 'fa-chalkboard-user', fixed_price: 10000, page_threshold: 15, extra_page_fee: 500, min_pages: 1, max_pages: 30, sort_order: 1, active: true },
  { id: 'dt-mini-memoire', name: 'Mini mémoire', icon: 'fa-book', fixed_price: 45000, page_threshold: 35, extra_page_fee: 1000, min_pages: 15, max_pages: 60, sort_order: 2, active: true },
  { id: 'dt-memoire', name: 'Mémoire', icon: 'fa-graduation-cap', fixed_price: 80000, page_threshold: 70, extra_page_fee: 1200, min_pages: 30, max_pages: 200, sort_order: 3, active: true },
  { id: 'dt-these', name: 'Thèse', icon: 'fa-scroll', fixed_price: 250000, page_threshold: 180, extra_page_fee: 1500, min_pages: 80, max_pages: 400, sort_order: 4, active: true },
  { id: 'dt-cv', name: 'CV', icon: 'fa-id-card', fixed_price: 5000, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 4, sort_order: 5, active: true },
  { id: 'dt-lm', name: 'Lettre de motivation', icon: 'fa-envelope-open-text', fixed_price: 4000, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 2, sort_order: 6, active: true },
  { id: 'dt-rapport', name: 'Rapport de stage', icon: 'fa-briefcase', fixed_price: 35000, page_threshold: 30, extra_page_fee: 800, min_pages: 10, max_pages: 80, sort_order: 7, active: true },
  { id: 'dt-contrat', name: 'Contrat', icon: 'fa-file-contract', fixed_price: 25000, page_threshold: 10, extra_page_fee: 1000, min_pages: 2, max_pages: 30, sort_order: 8, active: true },
  { id: 'dt-devis', name: 'Facture / Devis', icon: 'fa-file-invoice', fixed_price: 7500, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 10, sort_order: 9, active: true },
  { id: 'dt-attestation', name: 'Attestation', icon: 'fa-file-signature', fixed_price: 7500, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 5, sort_order: 10, active: true },
  { id: 'dt-bp', name: 'Business plan', icon: 'fa-rocket', fixed_price: 65000, page_threshold: 35, extra_page_fee: 1000, min_pages: 10, max_pages: 100, sort_order: 11, active: true },
  { id: 'dt-ppt', name: 'Présentation', icon: 'fa-display', fixed_price: 18000, page_threshold: 20, extra_page_fee: 750, min_pages: 5, max_pages: 60, sort_order: 12, active: true },
  { id: 'dt-projet', name: 'Projet', icon: 'fa-diagram-project', fixed_price: 40000, page_threshold: 35, extra_page_fee: 800, min_pages: 15, max_pages: 80, sort_order: 13, active: true },
  { id: 'dt-relecture', name: 'Relecture + Correction', icon: 'fa-check-double', fixed_price: 15000, page_threshold: 20, extra_page_fee: 500, min_pages: 1, max_pages: 250, sort_order: 14, active: true },
  { id: 'dt-mise-en-forme', name: 'Mise en forme', icon: 'fa-wand-magic-sparkles', fixed_price: 12000, page_threshold: 20, extra_page_fee: 400, min_pages: 1, max_pages: 250, sort_order: 15, active: true },
  { id: 'dt-expose-livre', name: 'Exposé (Livre / Œuvre)', icon: 'fa-book-open', fixed_price: 10000, page_threshold: 15, extra_page_fee: 500, min_pages: 1, max_pages: 30, sort_order: 16, active: true }
];

export const SITE_DEADLINES: Deadline[] = [
  { id: 'dl-6h', label: '6 heures', icon: 'fa-bolt', fee_percent: 100, fee_fixed: 0, sort_order: 1, active: true },
  { id: 'dl-12h', label: '12 heures', icon: 'fa-bolt', fee_percent: 80, fee_fixed: 0, sort_order: 2, active: true },
  { id: 'dl-24h', label: '24 heures', icon: 'fa-gauge-high', fee_percent: 60, fee_fixed: 0, sort_order: 3, active: true },
  { id: 'dl-48h', label: '48 heures', icon: 'fa-gauge-high', fee_percent: 40, fee_fixed: 0, sort_order: 4, active: true },
  { id: 'dl-72h', label: '72 heures', icon: 'fa-clock', fee_percent: 30, fee_fixed: 0, sort_order: 5, active: true },
  { id: 'dl-5j', label: '5 jours', icon: 'fa-clock', fee_percent: 20, fee_fixed: 0, sort_order: 6, active: true },
  { id: 'dl-7j', label: '7 jours', icon: 'fa-regular fa-clock', fee_percent: 10, fee_fixed: 0, sort_order: 7, active: true },
  { id: 'dl-10j', label: '10 jours', icon: 'fa-regular fa-calendar', fee_percent: 0, fee_fixed: 0, sort_order: 8, active: true },
  { id: 'dl-15j', label: '15 jours', icon: 'fa-regular fa-calendar-check', fee_percent: 0, fee_fixed: 0, sort_order: 9, active: true }
];

export const CUSTOM_EXTRAS_CATALOG = [
  { key: 'stats', label: 'Analyse statistique', price: 15000, icon: 'fa-chart-column' },
  { key: 'ppt', label: 'Présentation PowerPoint', price: 8000, icon: 'fa-display' },
  { key: 'plagiat', label: 'Rapport anti-plagiat', price: 5000, icon: 'fa-shield-halved' },
  { key: 'design', label: 'Mise en page premium', price: 7000, icon: 'fa-palette' }
] as const;

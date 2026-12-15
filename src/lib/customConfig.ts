import { CUSTOM_EXTRAS_CATALOG } from '../data/configuratorData';
import { getDefaultQuestionnaireTemplate } from '../data/questionnairesData';
import type { CustomOrder, Deadline, DocType, DocTypeConfigRecord, SettingItem } from '../types';
import { calculateConfiguratorQuote, type ConfiguratorQuote, type ExtraOptionSpec } from './metrics';

export const SCHEMA_VERSION = 2;

export type DocTypeDetailFieldType = 'text' | 'textarea' | 'select';

export type QuestionnaireFieldType =
  | 'text'
  | 'textarea'
  | 'email'
  | 'tel'
  | 'number'
  | 'date'
  | 'select'
  | 'radio'
  | 'checkbox_group'
  | 'checkbox'
  | 'file'
  | 'currency'
  | 'quantity'
  | 'line_items'
  | 'financial_item';

export type ConditionOperator = 'equals' | 'not_equals' | 'includes_any' | 'truthy';

export interface QuestionnaireCondition {
  fieldId: string;
  operator: ConditionOperator;
  value?: string | string[];
}

export interface QuestionnaireField {
  id: string;
  label: string;
  type: QuestionnaireFieldType;
  placeholder?: string;
  helpText?: string;
  choices?: string[];
  required?: boolean;
  allowUnknown?: boolean;
  min?: number;
  max?: number;
  showWhen?: QuestionnaireCondition;
}

export interface QuestionnaireSection {
  id: string;
  title: string;
  description?: string;
  showWhen?: QuestionnaireCondition;
  fields: QuestionnaireField[];
}

export interface ConditionalPricingRule {
  id: string;
  label: string;
  active: boolean;
  condition: QuestionnaireCondition;
  addAmount: number;
}

export interface DocTypeDetailField {
  id: string;
  label: string;
  type: DocTypeDetailFieldType;
  placeholder?: string;
  choices?: string[];
  required?: boolean;
}

export interface DocTypeCustomConfig {
  schemaVersion?: number;
  description?: string;
  indicativeQuote?: boolean;
  showSubjectField?: boolean;
  subjectLabel?: string;
  subjectPlaceholder?: string;
  showPageCount?: boolean;
  fileSuggestions?: string[];
  levels: string[];
  languages: string[];
  formats: string[];
  details: DocTypeDetailField[];
  sections?: QuestionnaireSection[];
  extras: ExtraOptionSpec[];
  pricingRules?: ConditionalPricingRule[];
}

export type DocTypeConfigsMap = Record<string, Partial<DocTypeCustomConfig>>;

export interface FinancialItemValue {
  status: string;
  amount?: string;
}

export interface InvoiceLineItem {
  description: string;
  quantity: string;
  unitPrice: string;
  discount?: string;
}

export type QuestionnaireAnswerValue =
  | string
  | boolean
  | string[]
  | FinancialItemValue
  | InvoiceLineItem[];

export type QuestionnaireAnswers = Record<string, QuestionnaireAnswerValue>;

export interface OrderReferenceFile {
  file_name: string;
  file_ext: string;
  file_size: number;
  file_data: string;
}

export interface CustomOrderStatusHistoryEntry {
  status: string;
  at: number;
  by?: string;
  note?: string;
}

export interface CustomOrderSectionSnapshotItem {
  fieldId: string;
  label: string;
  displayValue: string;
}

export interface CustomOrderSectionSnapshot {
  sectionId: string;
  title: string;
  items: CustomOrderSectionSnapshotItem[];
}

export interface CustomOrderMetadata {
  schemaVersion: number;
  city?: string;
  preferredContact?: string;
  consent?: boolean;
  indicativeQuote?: boolean;
  confirmedPrice?: number;
  answers?: QuestionnaireAnswers;
  sectionsSnapshot?: CustomOrderSectionSnapshot[];
  referenceFiles?: OrderReferenceFile[];
  consignes?: string;
  statusHistory?: CustomOrderStatusHistoryEntry[];
  appliedRules?: { id: string; label: string; amount: number }[];
}

export const SUR_MESURE_DOC_CONFIGS_KEY = 'sur_mesure_doc_configs';

export const UNKNOWN_ANSWER_OPTIONS = [
  'Je ne sais pas encore',
  'À déterminer',
  "J'ai besoin d'accompagnement",
  'Non applicable'
] as const;

export const FINANCIAL_STATUS_OPTIONS = [
  'Montant connu',
  'Estimation approximative',
  'À déterminer',
  "Besoin d'accompagnement pour l'estimation"
] as const;

export const DEFAULT_LEVELS: string[] = [
  'Scolaire',
  'Licence',
  'Master',
  'Doctorat',
  'Professionnel'
];

export const DEFAULT_LANGUAGES: string[] = ['Français', 'Anglais', 'Bilingue'];

export const DEFAULT_FORMATS: string[] = [
  'PDF + Word',
  'PDF uniquement',
  'Word uniquement',
  'PDF + Word + PowerPoint',
  'PDF + Word + Excel'
];

export const CUSTOM_ORDER_STATUS_OPTIONS: { value: string; label: string; clientLabel: string }[] = [
  { value: 'en attente de paiement', label: 'En attente de paiement', clientLabel: 'En attente de paiement' },
  { value: 'paiement confirmé', label: 'Paiement confirmé', clientLabel: 'Paiement confirmé' },
  { value: 'reçue', label: 'Commande reçue', clientLabel: 'Commande reçue' },
  { value: 'en analyse', label: 'Analyse et devis confirmé', clientLabel: 'Analyse & devis confirmé' },
  { value: 'attribuée', label: 'Attribuée à un rédacteur', clientLabel: 'Rédacteur attribué' },
  { value: 'en rédaction', label: 'Rédaction en cours', clientLabel: 'Rédaction en cours' },
  { value: 'en révision', label: 'Révision et contrôle qualité', clientLabel: 'Contrôle qualité' },
  { value: 'livrée', label: 'Livraison', clientLabel: 'Livrée' },
  { value: 'terminée', label: 'Terminée', clientLabel: 'Terminée' },
  { value: 'annulée', label: 'Commande annulée', clientLabel: 'Commande annulée' }
];

export const QUESTIONNAIRE_FIELD_TYPE_CHOICES: { value: QuestionnaireFieldType; label: string }[] = [
  { value: 'text', label: 'Texte court' },
  { value: 'textarea', label: 'Texte long' },
  { value: 'select', label: 'Liste déroulante' },
  { value: 'radio', label: 'Choix unique (boutons)' },
  { value: 'checkbox_group', label: 'Choix multiple (cases)' },
  { value: 'checkbox', label: 'Case à cocher (Oui/Non)' },
  { value: 'number', label: 'Nombre' },
  { value: 'quantity', label: 'Champ de quantité' },
  { value: 'currency', label: 'Champ monétaire (FCFA)' },
  { value: 'date', label: 'Date' },
  { value: 'email', label: 'Email' },
  { value: 'tel', label: 'Téléphone' },
  { value: 'file', label: 'Téléversement de fichier' },
  { value: 'financial_item', label: 'Poste budgétaire / financier' },
  { value: 'line_items', label: 'Lignes produits / prestations' }
];

export const DOC_TYPE_ICON_CHOICES: { value: string; label: string }[] = [
  { value: 'fa-graduation-cap', label: 'Mémoire / Académique' },
  { value: 'fa-book', label: 'Mini mémoire / Livre' },
  { value: 'fa-book-open', label: 'Exposé (Livre / Œuvre)' },
  { value: 'fa-scroll', label: 'Thèse / Doctorat' },
  { value: 'fa-chalkboard-user', label: 'Exposé / Soutenance' },
  { value: 'fa-briefcase', label: 'Rapport de stage' },
  { value: 'fa-rocket', label: 'Business plan / Projet' },
  { value: 'fa-id-card', label: 'CV professionnel' },
  { value: 'fa-envelope-open-text', label: 'Lettre de motivation' },
  { value: 'fa-file-contract', label: 'Contrat juridique' },
  { value: 'fa-file-signature', label: 'Attestation officielle' },
  { value: 'fa-display', label: 'Présentation / Slides' },
  { value: 'fa-magnifying-glass-chart', label: 'Étude / Analyse' },
  { value: 'fa-diagram-project', label: 'Projet' },
  { value: 'fa-file-invoice', label: 'Facture / Devis' },
  { value: 'fa-check-double', label: 'Relecture + Correction' },
  { value: 'fa-wand-magic-sparkles', label: 'Mise en forme' },
  { value: 'fa-file-lines', label: 'Document texte' }
];

export const EXTRA_ICON_CHOICES: { value: string; label: string }[] = [
  { value: 'fa-chart-column', label: 'Statistiques' },
  { value: 'fa-display', label: 'PowerPoint / Slides' },
  { value: 'fa-shield-halved', label: 'Anti-plagiat / Qualité' },
  { value: 'fa-palette', label: 'Mise en page / Design' },
  { value: 'fa-language', label: 'Traduction / Langue' },
  { value: 'fa-check-double', label: 'Relecture / Correction' },
  { value: 'fa-bolt', label: 'Traitement prioritaire' },
  { value: 'fa-book-open', label: 'Bibliographie / Annexes' },
  { value: 'fa-table', label: 'Tableaux / Excel' },
  { value: 'fa-star', label: 'Option premium' }
];

export function cloneDefaultExtras(): ExtraOptionSpec[] {
  return CUSTOM_EXTRAS_CATALOG.map(ex => ({
    key: ex.key,
    label: ex.label,
    price: ex.price,
    icon: ex.icon
  }));
}

export function slugifyConfigKey(input: string, fallback = 'item'): string {
  const slug = String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || fallback;
}

export function buildDefaultDocTypeConfig(docTypeId: string, docTypeName = ''): DocTypeCustomConfig {
  const tpl = getDefaultQuestionnaireTemplate(docTypeId, docTypeName);
  const extras = cloneDefaultExtras();
  return {
    schemaVersion: SCHEMA_VERSION,
    description: tpl.description,
    indicativeQuote: tpl.indicativeQuote,
    showSubjectField: tpl.showSubjectField,
    subjectLabel: tpl.subjectLabel,
    subjectPlaceholder: tpl.subjectPlaceholder,
    showPageCount: tpl.showPageCount,
    fileSuggestions: [...tpl.fileSuggestions],
    levels: [...tpl.levels],
    languages: [...tpl.languages],
    formats: [...tpl.formats],
    details: tpl.details.map(d => ({ ...d, ...(d.choices ? { choices: [...d.choices] } : {}) })),
    sections: tpl.sections.map(sec => ({
      ...sec,
      fields: sec.fields.map(f => ({
        ...f,
        ...(f.choices ? { choices: [...f.choices] } : {}),
        ...(f.showWhen ? { showWhen: { ...f.showWhen } } : {})
      })),
      ...(sec.showWhen ? { showWhen: { ...sec.showWhen } } : {})
    })),
    extras,
    pricingRules: (tpl.pricingRules || []).map(r => ({
      ...r,
      condition: { ...r.condition }
    }))
  };
}

function sanitizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const s = String(item || '').trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

function sanitizeCondition(value: unknown): QuestionnaireCondition | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const obj = value as Record<string, unknown>;
  const fieldId = String(obj.fieldId || '').trim().slice(0, 64);
  if (!fieldId) return undefined;
  const opRaw = String(obj.operator || 'equals').trim();
  const operator: ConditionOperator =
    opRaw === 'not_equals' || opRaw === 'includes_any' || opRaw === 'truthy' ? opRaw : 'equals';
  let condVal: string | string[] | undefined;
  if (Array.isArray(obj.value)) {
    condVal = sanitizeStringArray(obj.value);
  } else if (obj.value !== undefined && obj.value !== null) {
    condVal = String(obj.value).trim().slice(0, 200);
  }
  return { fieldId, operator, ...(condVal !== undefined ? { value: condVal } : {}) };
}

function sanitizeDetails(value: unknown): DocTypeDetailField[] {
  if (!Array.isArray(value)) return [];
  const seenIds = new Set<string>();
  const out: DocTypeDetailField[] = [];
  for (let i = 0; i < value.length; i++) {
    const raw = value[i];
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const label = String(obj.label || '').trim().slice(0, 120);
    if (!label) continue;
    let id = slugifyConfigKey(String(obj.id || label), `detail-${i + 1}`);
    while (seenIds.has(id)) {
      id = `${id}-${i + 1}`;
    }
    seenIds.add(id);
    const rawType = String(obj.type || 'text').trim();
    const type: DocTypeDetailFieldType =
      rawType === 'textarea' || rawType === 'select' ? rawType : 'text';
    const placeholder = String(obj.placeholder || '').trim().slice(0, 160);
    const choices = type === 'select' ? sanitizeStringArray(obj.choices) : undefined;
    out.push({
      id,
      label,
      type,
      ...(placeholder ? { placeholder } : {}),
      ...(choices && choices.length ? { choices } : {}),
      required: Boolean(obj.required)
    });
  }
  return out;
}

const VALID_FIELD_TYPES = new Set<QuestionnaireFieldType>([
  'text',
  'textarea',
  'email',
  'tel',
  'number',
  'date',
  'select',
  'radio',
  'checkbox_group',
  'checkbox',
  'file',
  'currency',
  'quantity',
  'line_items',
  'financial_item'
]);

function sanitizeQuestionnaireFields(value: unknown): QuestionnaireField[] {
  if (!Array.isArray(value)) return [];
  const seenIds = new Set<string>();
  const out: QuestionnaireField[] = [];
  for (let i = 0; i < value.length; i++) {
    const raw = value[i];
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const label = String(obj.label || '').trim().slice(0, 180);
    if (!label) continue;
    let id = slugifyConfigKey(String(obj.id || label), `q-${i + 1}`).replace(/-/g, '_');
    while (seenIds.has(id)) {
      id = `${id}_${i + 1}`;
    }
    seenIds.add(id);
    const rawType = String(obj.type || 'text').trim() as QuestionnaireFieldType;
    const type: QuestionnaireFieldType = VALID_FIELD_TYPES.has(rawType) ? rawType : 'text';
    const placeholder = String(obj.placeholder || '').trim().slice(0, 200);
    const helpText = String(obj.helpText || '').trim().slice(0, 240);
    const needsChoices = type === 'select' || type === 'radio' || type === 'checkbox_group';
    const choices = needsChoices ? sanitizeStringArray(obj.choices) : undefined;
    const showWhen = sanitizeCondition(obj.showWhen);
    const min = typeof obj.min === 'number' && Number.isFinite(obj.min) ? obj.min : undefined;
    const max = typeof obj.max === 'number' && Number.isFinite(obj.max) ? obj.max : undefined;
    out.push({
      id,
      label,
      type,
      ...(placeholder ? { placeholder } : {}),
      ...(helpText ? { helpText } : {}),
      ...(choices && choices.length ? { choices } : {}),
      ...(obj.required ? { required: true } : {}),
      ...(obj.allowUnknown ? { allowUnknown: true } : {}),
      ...(min !== undefined ? { min } : {}),
      ...(max !== undefined ? { max } : {}),
      ...(showWhen ? { showWhen } : {})
    });
  }
  return out;
}

function sanitizeQuestionnaireSections(value: unknown): QuestionnaireSection[] {
  if (!Array.isArray(value)) return [];
  const seenIds = new Set<string>();
  const out: QuestionnaireSection[] = [];
  for (let i = 0; i < value.length; i++) {
    const raw = value[i];
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const title = String(obj.title || '').trim().slice(0, 160);
    if (!title) continue;
    let id = slugifyConfigKey(String(obj.id || title), `sec-${i + 1}`);
    while (seenIds.has(id)) {
      id = `${id}-${i + 1}`;
    }
    seenIds.add(id);
    const description = String(obj.description || '').trim().slice(0, 320);
    const showWhen = sanitizeCondition(obj.showWhen);
    const fields = sanitizeQuestionnaireFields(obj.fields);
    out.push({
      id,
      title,
      ...(description ? { description } : {}),
      ...(showWhen ? { showWhen } : {}),
      fields
    });
  }
  return out;
}

function sanitizePricingRules(value: unknown): ConditionalPricingRule[] {
  if (!Array.isArray(value)) return [];
  const seenIds = new Set<string>();
  const out: ConditionalPricingRule[] = [];
  for (let i = 0; i < value.length; i++) {
    const raw = value[i];
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const label = String(obj.label || '').trim().slice(0, 140);
    const condition = sanitizeCondition(obj.condition);
    if (!label || !condition) continue;
    let id = slugifyConfigKey(String(obj.id || label), `rule-${i + 1}`);
    while (seenIds.has(id)) {
      id = `${id}-${i + 1}`;
    }
    seenIds.add(id);
    const addAmount = Math.max(0, Math.round(Number(obj.addAmount) || 0));
    out.push({
      id,
      label,
      active: obj.active !== false,
      condition,
      addAmount
    });
  }
  return out;
}

function sanitizeExtras(value: unknown): ExtraOptionSpec[] {
  if (!Array.isArray(value)) return [];
  const seenKeys = new Set<string>();
  const seenLabels = new Set<string>();
  const out: ExtraOptionSpec[] = [];
  for (let i = 0; i < value.length; i++) {
    const raw = value[i];
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const label = String(obj.label || '').trim().slice(0, 100);
    if (!label || seenLabels.has(label.toLowerCase())) continue;
    seenLabels.add(label.toLowerCase());
    let key = slugifyConfigKey(String(obj.key || label), `opt-${i + 1}`);
    while (seenKeys.has(key)) {
      key = `${key}-${i + 1}`;
    }
    seenKeys.add(key);
    const price = Math.max(0, Math.round(Number(obj.price) || 0));
    const rawIcon = String(obj.icon || 'fa-star').trim();
    const icon = /^fa-[a-z0-9-]+$/i.test(rawIcon) ? rawIcon : 'fa-star';
    out.push({ key, label, price, icon });
  }
  return out;
}

export function buildDocTypeConfigRecordId(docTypeId: string): string {
  return `dtc-${String(docTypeId || '').trim()}`;
}

export function docTypeConfigToRecord(
  docTypeId: string,
  config: DocTypeCustomConfig,
  docTypeName = ''
): DocTypeConfigRecord {
  const cleanId = String(docTypeId || '').trim();
  return {
    id: buildDocTypeConfigRecordId(cleanId),
    doc_type_id: cleanId,
    doc_type_name: String(docTypeName || '').trim(),
    schema_version: config.schemaVersion ?? SCHEMA_VERSION,
    description: config.description || '',
    indicative_quote: Boolean(config.indicativeQuote),
    show_subject_field: config.showSubjectField !== false,
    subject_label: config.subjectLabel || '',
    subject_placeholder: config.subjectPlaceholder || '',
    show_page_count: config.showPageCount !== false,
    file_suggestions: sanitizeStringArray(config.fileSuggestions || []),
    levels: sanitizeStringArray(config.levels || []),
    languages: sanitizeStringArray(config.languages || []),
    formats: sanitizeStringArray(config.formats || []),
    details: sanitizeDetails(config.details || []),
    sections: sanitizeQuestionnaireSections(config.sections || []),
    extras: sanitizeExtras(config.extras || []),
    pricing_rules: sanitizePricingRules(config.pricingRules || [])
  };
}

export function recordToDocTypeConfig(rec: DocTypeConfigRecord): Partial<DocTypeCustomConfig> {
  const cfg: Partial<DocTypeCustomConfig> = {};
  if (typeof rec.schema_version === 'number') cfg.schemaVersion = rec.schema_version;
  if (typeof rec.description === 'string') cfg.description = rec.description.trim().slice(0, 400);
  if (typeof rec.indicative_quote === 'boolean') cfg.indicativeQuote = rec.indicative_quote;
  if (typeof rec.show_subject_field === 'boolean') cfg.showSubjectField = rec.show_subject_field;
  if (typeof rec.subject_label === 'string') cfg.subjectLabel = rec.subject_label.trim().slice(0, 120);
  if (typeof rec.subject_placeholder === 'string') cfg.subjectPlaceholder = rec.subject_placeholder.trim().slice(0, 180);
  if (typeof rec.show_page_count === 'boolean') cfg.showPageCount = rec.show_page_count;
  if (Array.isArray(rec.file_suggestions)) cfg.fileSuggestions = sanitizeStringArray(rec.file_suggestions);
  if (Array.isArray(rec.levels)) cfg.levels = sanitizeStringArray(rec.levels);
  if (Array.isArray(rec.languages)) cfg.languages = sanitizeStringArray(rec.languages);
  if (Array.isArray(rec.formats)) cfg.formats = sanitizeStringArray(rec.formats);
  if (Array.isArray(rec.details)) cfg.details = sanitizeDetails(rec.details);
  if (Array.isArray(rec.sections)) cfg.sections = sanitizeQuestionnaireSections(rec.sections);
  if (Array.isArray(rec.extras)) cfg.extras = sanitizeExtras(rec.extras);
  if (Array.isArray(rec.pricing_rules)) cfg.pricingRules = sanitizePricingRules(rec.pricing_rules);
  return cfg;
}

export function parseDocTypeConfigsMap(
  source: SettingItem[] | string | Record<string, unknown> | null | undefined,
  docTypeConfigRows?: DocTypeConfigRecord[] | null
): DocTypeConfigsMap {
  let parsed: unknown = null;
  if (Array.isArray(source)) {
    const found = source.find(s => !s.deleted && s.key === SUR_MESURE_DOC_CONFIGS_KEY);
    if (found && found.value) {
      try {
        parsed = JSON.parse(found.value);
      } catch {
        parsed = null;
      }
    }
  } else if (typeof source === 'string') {
    if (source.trim()) {
      try {
        parsed = JSON.parse(source);
      } catch {
        parsed = null;
      }
    }
  } else if (source && typeof source === 'object') {
    parsed = source;
  }

  const out: DocTypeConfigsMap = {};
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    for (const [docTypeId, entry] of Object.entries(parsed as Record<string, unknown>)) {
      const key = String(docTypeId || '').trim();
      if (!key || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const obj = entry as Record<string, unknown>;
      const cfg: Partial<DocTypeCustomConfig> = {};
      if (typeof obj.schemaVersion === 'number') cfg.schemaVersion = obj.schemaVersion;
      if (typeof obj.description === 'string') cfg.description = obj.description.trim().slice(0, 400);
      if (typeof obj.indicativeQuote === 'boolean') cfg.indicativeQuote = obj.indicativeQuote;
      if (typeof obj.showSubjectField === 'boolean') cfg.showSubjectField = obj.showSubjectField;
      if (typeof obj.subjectLabel === 'string') cfg.subjectLabel = obj.subjectLabel.trim().slice(0, 120);
      if (typeof obj.subjectPlaceholder === 'string') cfg.subjectPlaceholder = obj.subjectPlaceholder.trim().slice(0, 180);
      if (typeof obj.showPageCount === 'boolean') cfg.showPageCount = obj.showPageCount;
      if (Array.isArray(obj.fileSuggestions)) cfg.fileSuggestions = sanitizeStringArray(obj.fileSuggestions);
      if (Array.isArray(obj.levels)) cfg.levels = sanitizeStringArray(obj.levels);
      if (Array.isArray(obj.languages)) cfg.languages = sanitizeStringArray(obj.languages);
      if (Array.isArray(obj.formats)) cfg.formats = sanitizeStringArray(obj.formats);
      if (Array.isArray(obj.details)) cfg.details = sanitizeDetails(obj.details);
      if (Array.isArray(obj.sections)) cfg.sections = sanitizeQuestionnaireSections(obj.sections);
      if (Array.isArray(obj.extras)) cfg.extras = sanitizeExtras(obj.extras);
      if (Array.isArray(obj.pricingRules)) cfg.pricingRules = sanitizePricingRules(obj.pricingRules);
      out[key] = cfg;
    }
  }

  if (Array.isArray(docTypeConfigRows)) {
    for (const row of docTypeConfigRows) {
      if (!row || row.deleted || !row.doc_type_id) continue;
      out[String(row.doc_type_id).trim()] = recordToDocTypeConfig(row);
    }
  }

  return out;
}

export function resolveDocTypeConfig(
  docTypeId: string,
  configsMap: DocTypeConfigsMap,
  docTypeName = ''
): DocTypeCustomConfig {
  const defaults = buildDefaultDocTypeConfig(docTypeId, docTypeName);
  const override = configsMap[docTypeId];
  if (!override) return defaults;

  const hasExplicitSections = Array.isArray(override.sections);
  return {
    schemaVersion: override.schemaVersion ?? defaults.schemaVersion ?? SCHEMA_VERSION,
    description: override.description !== undefined ? override.description : defaults.description,
    indicativeQuote: override.indicativeQuote !== undefined ? override.indicativeQuote : defaults.indicativeQuote,
    showSubjectField: override.showSubjectField !== undefined ? override.showSubjectField : defaults.showSubjectField,
    subjectLabel: override.subjectLabel || defaults.subjectLabel,
    subjectPlaceholder: override.subjectPlaceholder || defaults.subjectPlaceholder,
    showPageCount: override.showPageCount !== undefined ? override.showPageCount : defaults.showPageCount,
    fileSuggestions: Array.isArray(override.fileSuggestions)
      ? [...override.fileSuggestions]
      : [...(defaults.fileSuggestions || [])],
    levels: Array.isArray(override.levels) ? [...override.levels] : defaults.levels,
    languages: Array.isArray(override.languages) ? [...override.languages] : defaults.languages,
    formats: Array.isArray(override.formats) ? [...override.formats] : defaults.formats,
    details: Array.isArray(override.details) ? [...override.details] : defaults.details,
    sections: hasExplicitSections ? [...override.sections!] : [...(defaults.sections || [])],
    extras: Array.isArray(override.extras) ? [...override.extras] : defaults.extras,
    pricingRules: Array.isArray(override.pricingRules)
      ? [...override.pricingRules]
      : [...(defaults.pricingRules || [])]
  };
}

function normalizeComparable(val: unknown): string {
  return String(val ?? '')
    .trim()
    .toLowerCase();
}

export function isConditionMet(
  condition: QuestionnaireCondition | undefined,
  answers: QuestionnaireAnswers
): boolean {
  if (!condition || !condition.fieldId) return true;
  const raw = answers[condition.fieldId];
  const op = condition.operator || 'equals';

  if (op === 'truthy') {
    if (Array.isArray(raw)) return raw.length > 0;
    if (typeof raw === 'boolean') return raw;
    if (raw && typeof raw === 'object' && 'status' in raw) {
      return Boolean(String((raw as FinancialItemValue).status || '').trim());
    }
    const s = normalizeComparable(raw);
    return Boolean(s && s !== 'non' && s !== 'false' && s !== 'non applicable');
  }

  const targetValues: string[] = Array.isArray(condition.value)
    ? condition.value.map(v => normalizeComparable(v)).filter(Boolean)
    : condition.value !== undefined
      ? [normalizeComparable(condition.value)].filter(Boolean)
      : [];

  if (Array.isArray(raw)) {
    const selected = raw.map(v => normalizeComparable(v));
    if (op === 'not_equals') {
      return !targetValues.some(t => selected.includes(t));
    }
    return targetValues.some(t => selected.includes(t));
  }

  let current = '';
  if (typeof raw === 'boolean') {
    current = raw ? 'oui' : 'non';
  } else if (raw && typeof raw === 'object' && 'status' in raw) {
    current = normalizeComparable((raw as FinancialItemValue).status);
  } else {
    current = normalizeComparable(raw);
  }

  if (op === 'not_equals') {
    return current !== '' && !targetValues.includes(current);
  }

  return targetValues.includes(current);
}

export function getVisibleSections(
  config: Pick<DocTypeCustomConfig, 'sections'>,
  answers: QuestionnaireAnswers
): QuestionnaireSection[] {
  const sections = config.sections || [];
  return sections
    .filter(sec => isConditionMet(sec.showWhen, answers))
    .map(sec => ({
      ...sec,
      fields: sec.fields.filter(f => isConditionMet(f.showWhen, answers))
    }))
    .filter(sec => sec.fields.length > 0);
}

export function getVisibleFields(
  config: Pick<DocTypeCustomConfig, 'sections'>,
  answers: QuestionnaireAnswers
): QuestionnaireField[] {
  return getVisibleSections(config, answers).flatMap(s => s.fields);
}

export function isAnswerFilled(field: QuestionnaireField, value: QuestionnaireAnswerValue | undefined): boolean {
  if (value === undefined || value === null) return false;

  if (field.type === 'checkbox') {
    return value === true || value === 'Oui';
  }

  if (field.type === 'checkbox_group') {
    return Array.isArray(value) && value.length > 0;
  }

  if (field.type === 'line_items') {
    if (typeof value === 'string') return value.trim().length > 0;
    if (!Array.isArray(value) || value.length === 0) return false;
    return value.some(row => {
      if (typeof row === 'string') return row.trim().length > 0;
      return Boolean(String((row as InvoiceLineItem).description || '').trim());
    });
  }

  if (field.type === 'financial_item') {
    if (typeof value === 'string') return value.trim().length > 0;
    if (typeof value === 'object' && 'status' in value) {
      const fi = value as FinancialItemValue;
      const status = String(fi.status || '').trim();
      if (!status) return false;
      if (status === 'Montant connu' || status === 'Estimation approximative') {
        return Boolean(String(fi.amount || '').trim());
      }
      return true;
    }
    return false;
  }

  if (Array.isArray(value)) return value.length > 0;
  return String(value).trim().length > 0;
}

export function validateVisibleQuestionnaire(
  config: Pick<DocTypeCustomConfig, 'sections'>,
  answers: QuestionnaireAnswers
): { valid: boolean; missingFields: QuestionnaireField[] } {
  const visibleFields = getVisibleFields(config, answers);
  const missingFields = visibleFields.filter(field => {
    if (!field.required) return false;
    // File fields in Step 2 never block progression since Step 3 is the dedicated attachment step
    if (field.type === 'file') return false;
    return !isAnswerFilled(field, answers[field.id]);
  });
  return {
    valid: missingFields.length === 0,
    missingFields
  };
}

export interface DynamicQuoteResult extends ConfiguratorQuote {
  rulesFee: number;
  appliedRules: { id: string; label: string; amount: number }[];
}

export function calculateDynamicQuote(
  docType: Pick<DocType, 'fixed_price' | 'page_threshold' | 'extra_page_fee'> | null | undefined,
  pages: number,
  deadline: Pick<Deadline, 'fee_percent' | 'fee_fixed'> | null | undefined,
  selectedExtraLabels: string[],
  config: Pick<DocTypeCustomConfig, 'extras' | 'pricingRules' | 'showPageCount'> | null | undefined,
  answers: QuestionnaireAnswers
): DynamicQuoteResult | null {
  if (!docType) return null;
  const effectivePages = config?.showPageCount === false ? 0 : pages;
  const baseQuote = calculateConfiguratorQuote(
    docType,
    effectivePages,
    deadline,
    selectedExtraLabels,
    config?.extras || []
  );
  if (!baseQuote) return null;

  const rules = config?.pricingRules || [];
  const appliedRules: { id: string; label: string; amount: number }[] = [];
  let rulesFee = 0;

  for (const rule of rules) {
    if (!rule.active || rule.addAmount <= 0) continue;
    if (isConditionMet(rule.condition, answers)) {
      rulesFee += rule.addAmount;
      appliedRules.push({ id: rule.id, label: rule.label, amount: rule.addAmount });
    }
  }

  const total = Math.round(
    (baseQuote.base + baseQuote.pagesFee + baseQuote.deadlineFee + baseQuote.extrasFee + rulesFee) / 500
  ) * 500;

  return {
    ...baseQuote,
    rulesFee,
    appliedRules,
    total
  };
}

export function formatFieldValue(field: QuestionnaireField, value: QuestionnaireAnswerValue | undefined): string {
  if (value === undefined || value === null) return '';

  if (typeof value === 'boolean') {
    return value ? 'Oui' : 'Non';
  }

  if (field.type === 'line_items') {
    if (typeof value === 'string') return value.trim();
    if (!Array.isArray(value)) return '';
    const rows = value
      .filter((r): r is InvoiceLineItem => Boolean(r && typeof r === 'object' && 'description' in r))
      .filter(r => String(r.description || '').trim());
    if (!rows.length) return '';
    return rows
      .map(r => {
        const q = String(r.quantity || '1').trim();
        const pu = String(r.unitPrice || '0').trim();
        const rem = String(r.discount || '').trim();
        return `${String(r.description).trim()} (Qté: ${q}, PU: ${pu} FCFA${rem ? `, Remise: ${rem}` : ''})`;
      })
      .join(' | ');
  }

  if (field.type === 'financial_item') {
    if (typeof value === 'string') return value.trim();
    if (typeof value === 'object' && 'status' in value) {
      const fi = value as FinancialItemValue;
      const st = String(fi.status || '').trim();
      const amt = String(fi.amount || '').trim();
      if (!st && !amt) return '';
      return amt ? `${st} (${amt} FCFA)` : st;
    }
    return '';
  }

  if (Array.isArray(value)) {
    return value.map(v => String(v || '').trim()).filter(Boolean).join(', ');
  }

  const str = String(value).trim();
  if (!str) return '';
  if (field.type === 'currency' && /^\d[\d\s]*$/.test(str)) {
    return `${str} FCFA`;
  }
  return str;
}

export function buildSectionsSnapshot(
  config: Pick<DocTypeCustomConfig, 'sections' | 'details'>,
  answers: QuestionnaireAnswers
): CustomOrderSectionSnapshot[] {
  const visibleSections = getVisibleSections(config, answers);
  const snapshots: CustomOrderSectionSnapshot[] = [];

  for (const sec of visibleSections) {
    const items: CustomOrderSectionSnapshotItem[] = [];
    for (const field of sec.fields) {
      const displayValue = formatFieldValue(field, answers[field.id]);
      if (!displayValue) continue;
      items.push({
        fieldId: field.id,
        label: field.label,
        displayValue
      });
    }
    if (items.length > 0) {
      snapshots.push({
        sectionId: sec.id,
        title: sec.title,
        items
      });
    }
  }

  // Also capture any custom legacy details added in Admin if not already covered by sections
  const coveredIds = new Set(snapshots.flatMap(s => s.items.map(i => i.fieldId)));
  const extraDetailItems: CustomOrderSectionSnapshotItem[] = [];
  for (const d of config.details || []) {
    if (coveredIds.has(d.id)) continue;
    const rawVal = answers[d.id];
    const str = Array.isArray(rawVal) ? rawVal.join(', ') : String(rawVal || '').trim();
    if (str) {
      extraDetailItems.push({ fieldId: d.id, label: d.label, displayValue: str });
    }
  }
  if (extraDetailItems.length > 0) {
    snapshots.push({
      sectionId: 'custom-details',
      title: 'Précisions complémentaires',
      items: extraDetailItems
    });
  }

  return snapshots;
}

const META_MARKER_START = '<!--WM_CUSTOM_META:';
const META_MARKER_END = '-->';

export function serializeCustomOrderInstructions(
  consignes: string,
  meta: CustomOrderMetadata
): string {
  const cleanConsignes = String(consignes || '').trim();
  const lines: string[] = [];

  for (const sec of meta.sectionsSnapshot || []) {
    lines.push(`[${sec.title}]`);
    for (const item of sec.items) {
      lines.push(`- ${item.label} : ${item.displayValue}`);
    }
    lines.push('');
  }

  if (meta.city || meta.preferredContact) {
    lines.push('[Coordonnées complémentaires]');
    if (meta.city) lines.push(`- Ville de résidence : ${meta.city}`);
    if (meta.preferredContact) lines.push(`- Moyen de contact préféré : ${meta.preferredContact}`);
    lines.push('');
  }

  if (cleanConsignes) {
    lines.push('[Consignes particulières]');
    lines.push(cleanConsignes);
    lines.push('');
  }

  const safeMeta: CustomOrderMetadata = {
    schemaVersion: meta.schemaVersion || SCHEMA_VERSION,
    ...(meta.city ? { city: meta.city } : {}),
    ...(meta.preferredContact ? { preferredContact: meta.preferredContact } : {}),
    ...(meta.consent !== undefined ? { consent: meta.consent } : {}),
    ...(meta.indicativeQuote !== undefined ? { indicativeQuote: meta.indicativeQuote } : {}),
    ...(meta.confirmedPrice !== undefined ? { confirmedPrice: meta.confirmedPrice } : {}),
    ...(meta.sectionsSnapshot ? { sectionsSnapshot: meta.sectionsSnapshot } : {}),
    ...(meta.referenceFiles && meta.referenceFiles.length ? { referenceFiles: meta.referenceFiles } : {}),
    ...(cleanConsignes ? { consignes: cleanConsignes } : {}),
    ...(meta.statusHistory && meta.statusHistory.length ? { statusHistory: meta.statusHistory } : {}),
    ...(meta.appliedRules && meta.appliedRules.length ? { appliedRules: meta.appliedRules } : {})
  };

  // Prevent breaking HTML comment marker
  const jsonSafe = JSON.stringify(safeMeta).replace(/-->/g, '--&gt;');
  return `${lines.join('\n').trim()}\n\n${META_MARKER_START}${jsonSafe}${META_MARKER_END}`.trim();
}

export function parseCustomOrderMeta(
  orderOrInstructions:
    | (Pick<CustomOrder, 'instructions'> &
        Partial<
          Pick<
            CustomOrder,
            | 'city'
            | 'preferred_contact'
            | 'indicative_quote'
            | 'answers'
            | 'sections_snapshot'
            | 'applied_rules'
            | 'status_history'
          >
        >)
    | string
    | null
    | undefined
): {
  meta: CustomOrderMetadata | null;
  consignes: string;
  readableText: string;
} {
  const orderObj =
    orderOrInstructions && typeof orderOrInstructions === 'object' ? orderOrInstructions : null;
  const raw =
    typeof orderOrInstructions === 'string'
      ? orderOrInstructions
      : String(orderOrInstructions?.instructions || '');

  const startIdx = raw.lastIndexOf(META_MARKER_START);
  let parsedMeta: CustomOrderMetadata | null = null;
  let before = raw.trim();
  let consignes = raw.trim();

  if (startIdx !== -1) {
    const endIdx = raw.indexOf(META_MARKER_END, startIdx + META_MARKER_START.length);
    if (endIdx === -1) {
      before = raw.slice(0, startIdx).trim();
      consignes = before;
    } else {
      before = raw.slice(0, startIdx).trim();
      const jsonStr = raw
        .slice(startIdx + META_MARKER_START.length, endIdx)
        .replace(/--&gt;/g, '-->');
      try {
        parsedMeta = JSON.parse(jsonStr) as CustomOrderMetadata;
        consignes =
          parsedMeta.consignes !== undefined ? String(parsedMeta.consignes || '').trim() : before;
      } catch {
        parsedMeta = null;
        consignes = before;
      }
    }
  }

  if (orderObj) {
    const hasSqlFields =
      Boolean(orderObj.city) ||
      Boolean(orderObj.preferred_contact) ||
      typeof orderObj.indicative_quote === 'boolean' ||
      (orderObj.answers && Object.keys(orderObj.answers).length > 0) ||
      (Array.isArray(orderObj.sections_snapshot) && orderObj.sections_snapshot.length > 0) ||
      (Array.isArray(orderObj.applied_rules) && orderObj.applied_rules.length > 0) ||
      (Array.isArray(orderObj.status_history) && orderObj.status_history.length > 0);

    if (hasSqlFields) {
      parsedMeta = {
        schemaVersion: parsedMeta?.schemaVersion || SCHEMA_VERSION,
        ...(parsedMeta || {}),
        ...(orderObj.city ? { city: orderObj.city } : {}),
        ...(orderObj.preferred_contact ? { preferredContact: orderObj.preferred_contact } : {}),
        ...(typeof orderObj.indicative_quote === 'boolean'
          ? { indicativeQuote: orderObj.indicative_quote }
          : {}),
        ...(orderObj.answers && Object.keys(orderObj.answers).length > 0
          ? { answers: orderObj.answers as QuestionnaireAnswers }
          : {}),
        ...(Array.isArray(orderObj.sections_snapshot) && orderObj.sections_snapshot.length > 0
          ? { sectionsSnapshot: orderObj.sections_snapshot as CustomOrderSectionSnapshot[] }
          : {}),
        ...(Array.isArray(orderObj.applied_rules) && orderObj.applied_rules.length > 0
          ? { appliedRules: orderObj.applied_rules }
          : {}),
        ...(Array.isArray(orderObj.status_history) && orderObj.status_history.length > 0
          ? { statusHistory: orderObj.status_history }
          : {})
      };
    }
  }

  return {
    meta: parsedMeta,
    consignes,
    readableText: before
  };
}

export function getCustomOrderStatusMeta(status: string): {
  label: string;
  clientLabel: string;
  badgeClass: string;
} {
  const s = String(status || '').trim().toLowerCase();
  const found = CUSTOM_ORDER_STATUS_OPTIONS.find(o => o.value === s);
  const label = found?.label || status || 'Reçue';
  const clientLabel = found?.clientLabel || status || 'Reçue';

  let badgeClass = 'b-blue';
  if (s === 'livrée' || s === 'terminée' || s === 'paiement confirmé') badgeClass = 'b-green';
  else if (s === 'en attente de paiement' || s === 'reçue' || s === 'en analyse') badgeClass = 'b-amber';
  else if (s === 'en rédaction' || s === 'en révision' || s === 'attribuée') badgeClass = 'b-violet';
  else if (s === 'annulée') badgeClass = 'b-red';

  return { label, clientLabel, badgeClass };
}

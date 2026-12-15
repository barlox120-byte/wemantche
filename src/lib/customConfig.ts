import { CUSTOM_EXTRAS_CATALOG } from '../data/configuratorData';
import type { SettingItem } from '../types';
import type { ExtraOptionSpec } from './metrics';

export type DocTypeDetailFieldType = 'text' | 'textarea' | 'select';

export interface DocTypeDetailField {
  id: string;
  label: string;
  type: DocTypeDetailFieldType;
  placeholder?: string;
  choices?: string[];
  required?: boolean;
}

export interface DocTypeCustomConfig {
  levels: string[];
  languages: string[];
  formats: string[];
  details: DocTypeDetailField[];
  extras: ExtraOptionSpec[];
}

export type DocTypeConfigsMap = Record<string, Partial<DocTypeCustomConfig>>;

export const SUR_MESURE_DOC_CONFIGS_KEY = 'sur_mesure_doc_configs';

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

export const DOC_TYPE_ICON_CHOICES: { value: string; label: string }[] = [
  { value: 'fa-graduation-cap', label: 'Mémoire / Académique' },
  { value: 'fa-book', label: 'Mini mémoire / Livre' },
  { value: 'fa-scroll', label: 'Thèse / Doctorat' },
  { value: 'fa-chalkboard-user', label: 'Exposé / Soutenance' },
  { value: 'fa-briefcase', label: 'Rapport de stage' },
  { value: 'fa-rocket', label: 'Business plan / Projet' },
  { value: 'fa-id-card', label: 'CV professionnel' },
  { value: 'fa-envelope-open-text', label: 'Lettre de motivation' },
  { value: 'fa-file-contract', label: 'Contrat juridique' },
  { value: 'fa-display', label: 'Présentation / Slides' },
  { value: 'fa-magnifying-glass-chart', label: 'Étude / Analyse' },
  { value: 'fa-diagram-project', label: 'Projet tutoré' },
  { value: 'fa-file-invoice', label: 'Devis / Facture' },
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

function cloneDefaultExtras(): ExtraOptionSpec[] {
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
  const id = String(docTypeId || '').toLowerCase();
  const name = String(docTypeName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const extras = cloneDefaultExtras();
  const languages = [...DEFAULT_LANGUAGES];

  if (id === 'dt-these' || name.includes('these') || name.includes('doctorat')) {
    return {
      levels: ['Doctorat', 'Master', 'Professionnel'],
      languages,
      formats: ['PDF + Word', 'Word uniquement', 'PDF uniquement', 'PDF + Word + PowerPoint'],
      details: [
        {
          id: 'discipline',
          label: 'Discipline / École doctorale',
          type: 'text',
          placeholder: 'Ex : Sciences économiques, Droit public, Santé publique…',
          required: true
        },
        {
          id: 'norme_biblio',
          label: 'Norme bibliographique',
          type: 'select',
          choices: ['APA 7e édition', 'ISO 690', 'Chicago', 'Vancouver', 'Selon guide universitaire'],
          required: false
        },
        {
          id: 'methodologie',
          label: 'Approche méthodologique',
          type: 'select',
          choices: ['Mixte (Quali + Quanti)', 'Quantitative', 'Qualitative', 'À définir avec le rédacteur'],
          required: false
        }
      ],
      extras
    };
  }

  if (id === 'dt-memoire' || id === 'dt-mini-memoire' || name.includes('memoire')) {
    return {
      levels: ['Licence', 'Master', 'Professionnel', 'Doctorat'],
      languages,
      formats: ['PDF + Word', 'Word uniquement', 'PDF uniquement', 'PDF + Word + PowerPoint'],
      details: [
        {
          id: 'filiere',
          label: 'Filière / Spécialité',
          type: 'text',
          placeholder: 'Ex : Finance & Comptabilité, Marketing, Informatique…',
          required: true
        },
        {
          id: 'etablissement',
          label: 'Université / Établissement',
          type: 'text',
          placeholder: 'Ex : UAC, ENEAM, Pigier, ESCAE…',
          required: false
        },
        {
          id: 'norme_biblio',
          label: 'Norme bibliographique',
          type: 'select',
          choices: ['APA 7e édition', 'ISO 690', 'MLA', 'Chicago', 'Selon guide de l’école'],
          required: false
        }
      ],
      extras
    };
  }

  if (id === 'dt-rapport' || name.includes('rapport')) {
    return {
      levels: ['Scolaire', 'Licence', 'Master', 'Professionnel'],
      languages,
      formats: ['PDF + Word', 'Word uniquement', 'PDF uniquement', 'PDF + Word + PowerPoint'],
      details: [
        {
          id: 'entreprise',
          label: "Entreprise / Structure d'accueil",
          type: 'text',
          placeholder: "Nom de l'entreprise ou de l'institution",
          required: true
        },
        {
          id: 'poste_service',
          label: 'Service / Poste occupé',
          type: 'text',
          placeholder: 'Ex : Service commercial, Direction financière…',
          required: false
        },
        {
          id: 'periode_stage',
          label: 'Période du stage',
          type: 'text',
          placeholder: 'Ex : Janvier à Mars (3 mois)',
          required: false
        }
      ],
      extras
    };
  }

  if (id === 'dt-expose' || name.includes('expose')) {
    return {
      levels: ['Scolaire', 'Licence', 'Master', 'Professionnel'],
      languages,
      formats: ['PDF + Word', 'PDF + Word + PowerPoint', 'PDF uniquement', 'Word uniquement'],
      details: [
        {
          id: 'matiere',
          label: 'Matière / Unité d’enseignement',
          type: 'text',
          placeholder: 'Ex : Histoire contemporaine, Droit des affaires…',
          required: true
        },
        {
          id: 'support_oral',
          label: 'Format de présentation souhaité',
          type: 'select',
          choices: ['Document rédigé complet', 'Document + fiche de présentation orale', 'Synthèse structurée'],
          required: false
        }
      ],
      extras
    };
  }

  if (id === 'dt-bp' || name.includes('business plan')) {
    return {
      levels: ['Professionnel', 'Master', 'Licence'],
      languages,
      formats: ['PDF + Word + Excel', 'PDF + Word', 'PDF + Word + PowerPoint', 'PDF uniquement'],
      details: [
        {
          id: 'secteur',
          label: "Secteur d'activité du projet",
          type: 'text',
          placeholder: 'Ex : Agroalimentaire, Fintech, Immobilier, Commerce…',
          required: true
        },
        {
          id: 'financement',
          label: 'Besoin de financement / Objectif',
          type: 'text',
          placeholder: 'Ex : Prêt bancaire de 15 000 000 FCFA, levée de fonds…',
          required: false
        },
        {
          id: 'horizon',
          label: 'Horizon des prévisions financières',
          type: 'select',
          choices: ['Sur 3 ans', 'Sur 5 ans', 'Sur 1 an', 'À définir'],
          required: false
        }
      ],
      extras
    };
  }

  if (id === 'dt-cv' || name.includes('cv')) {
    return {
      levels: ['Professionnel', 'Licence', 'Master', 'Doctorat', 'Scolaire'],
      languages,
      formats: ['PDF + Word', 'PDF uniquement', 'Word uniquement'],
      details: [
        {
          id: 'poste_vise',
          label: 'Poste / Emploi visé',
          type: 'text',
          placeholder: 'Ex : Comptable senior, Développeur Full-Stack, Responsable RH…',
          required: true
        },
        {
          id: 'experience',
          label: "Années d'expérience",
          type: 'select',
          choices: ['Débutant / Stage', '1 à 3 ans', '3 à 7 ans', '7 ans et plus'],
          required: false
        },
        {
          id: 'style_cv',
          label: 'Style de design souhaité',
          type: 'select',
          choices: ['Moderne & épuré', 'Classique / Cadre', 'Créatif', 'Format ATS international'],
          required: false
        }
      ],
      extras
    };
  }

  if (id === 'dt-lm' || name.includes('motivation')) {
    return {
      levels: ['Professionnel', 'Licence', 'Master', 'Doctorat', 'Scolaire'],
      languages,
      formats: ['PDF + Word', 'Word uniquement', 'PDF uniquement'],
      details: [
        {
          id: 'poste_programme',
          label: 'Poste, bourse ou formation visée',
          type: 'text',
          placeholder: 'Ex : Master en Finance, Poste de Chargé de clientèle…',
          required: true
        },
        {
          id: 'destinataire',
          label: 'Entreprise / Université destinataire',
          type: 'text',
          placeholder: 'Nom de l’organisme ou du recruteur',
          required: false
        }
      ],
      extras
    };
  }

  if (id === 'dt-contrat' || name.includes('contrat') || name.includes('juridique')) {
    return {
      levels: ['Professionnel', 'Master', 'Licence'],
      languages,
      formats: ['Word uniquement', 'PDF + Word', 'PDF uniquement'],
      details: [
        {
          id: 'juridiction',
          label: 'Pays / Droit applicable',
          type: 'text',
          placeholder: 'Ex : Espace OHADA / Bénin, Côte d’Ivoire, France…',
          required: true
        },
        {
          id: 'parties',
          label: 'Nature des parties concernées',
          type: 'text',
          placeholder: 'Ex : Prestataire & Client, Bailleur & Locataire…',
          required: false
        }
      ],
      extras
    };
  }

  if (id === 'dt-ppt' || name.includes('powerpoint') || name.includes('presentation')) {
    return {
      levels: ['Scolaire', 'Licence', 'Master', 'Doctorat', 'Professionnel'],
      languages,
      formats: ['PDF + Word + PowerPoint', 'PDF + Word', 'PDF uniquement'],
      details: [
        {
          id: 'occasion',
          label: 'Contexte de présentation',
          type: 'select',
          choices: ['Soutenance académique', 'Réunion professionnelle / Pitch', 'Séminaire / Conférence', 'Cours / Formation'],
          required: false
        },
        {
          id: 'charte',
          label: 'Couleurs ou charte graphique souhaitée',
          type: 'text',
          placeholder: 'Ex : Bleu corporate, sobre et moderne…',
          required: false
        }
      ],
      extras
    };
  }

  if (id === 'dt-etude' || name.includes('etude') || name.includes('marche')) {
    return {
      levels: ['Professionnel', 'Master', 'Licence'],
      languages,
      formats: ['PDF + Word + Excel', 'PDF + Word', 'PDF uniquement'],
      details: [
        {
          id: 'zone_geo',
          label: 'Zone géographique étudiée',
          type: 'text',
          placeholder: 'Ex : Cotonou, Bénin, Afrique de l’Ouest…',
          required: true
        },
        {
          id: 'cible',
          label: 'Clientèle / Segment cible',
          type: 'text',
          placeholder: 'Ex : Particuliers urbains, PME industrielles…',
          required: false
        }
      ],
      extras
    };
  }

  if (id === 'dt-projet' || name.includes('projet')) {
    return {
      levels: ['Licence', 'Master', 'Scolaire', 'Professionnel'],
      languages,
      formats: ['PDF + Word', 'PDF + Word + PowerPoint', 'Word uniquement'],
      details: [
        {
          id: 'domaine_projet',
          label: 'Domaine / Filière du projet',
          type: 'text',
          placeholder: 'Ex : Génie logiciel, Gestion de projet, Marketing…',
          required: true
        },
        {
          id: 'livrables_att',
          label: 'Livrables techniques attendus',
          type: 'text',
          placeholder: 'Ex : Cahier des charges, diagrammes UML, maquettes…',
          required: false
        }
      ],
      extras
    };
  }

  if (id === 'dt-devis' || name.includes('devis') || name.includes('facture') || name.includes('attestation')) {
    return {
      levels: ['Professionnel', 'Scolaire', 'Licence'],
      languages,
      formats: ['PDF + Word', 'PDF + Word + Excel', 'PDF uniquement'],
      details: [
        {
          id: 'entite',
          label: 'Nom de la structure / émetteur',
          type: 'text',
          placeholder: 'Raison sociale ou nom complet',
          required: true
        },
        {
          id: 'mentions',
          label: 'Mentions ou références à inclure',
          type: 'textarea',
          placeholder: 'IFU, RCCM, adresse, conditions de règlement…',
          required: false
        }
      ],
      extras
    };
  }

  return {
    levels: [...DEFAULT_LEVELS],
    languages,
    formats: [...DEFAULT_FORMATS],
    details: [
      {
        id: 'contexte_domaine',
        label: 'Domaine / Secteur concerné',
        type: 'text',
        placeholder: 'Ex : Gestion, Droit, Éducation, Technologie…',
        required: false
      },
      {
        id: 'objectif',
        label: 'Objectif principal du document',
        type: 'text',
        placeholder: 'Ex : Informer, convaincre un jury, obtenir un financement…',
        required: false
      }
    ],
    extras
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

export function parseDocTypeConfigsMap(
  source: SettingItem[] | string | Record<string, unknown> | null | undefined
): DocTypeConfigsMap {
  let parsed: unknown = null;
  if (Array.isArray(source)) {
    const found = source.find(s => !s.deleted && s.key === SUR_MESURE_DOC_CONFIGS_KEY);
    if (!found || !found.value) return {};
    try {
      parsed = JSON.parse(found.value);
    } catch {
      return {};
    }
  } else if (typeof source === 'string') {
    if (!source.trim()) return {};
    try {
      parsed = JSON.parse(source);
    } catch {
      return {};
    }
  } else if (source && typeof source === 'object') {
    parsed = source;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

  const out: DocTypeConfigsMap = {};
  for (const [docTypeId, entry] of Object.entries(parsed as Record<string, unknown>)) {
    const key = String(docTypeId || '').trim();
    if (!key || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const cfg: Partial<DocTypeCustomConfig> = {};
    if (Array.isArray(obj.levels)) cfg.levels = sanitizeStringArray(obj.levels);
    if (Array.isArray(obj.languages)) cfg.languages = sanitizeStringArray(obj.languages);
    if (Array.isArray(obj.formats)) cfg.formats = sanitizeStringArray(obj.formats);
    if (Array.isArray(obj.details)) cfg.details = sanitizeDetails(obj.details);
    if (Array.isArray(obj.extras)) cfg.extras = sanitizeExtras(obj.extras);
    out[key] = cfg;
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

  return {
    levels: Array.isArray(override.levels) ? [...override.levels] : defaults.levels,
    languages: Array.isArray(override.languages) ? [...override.languages] : defaults.languages,
    formats: Array.isArray(override.formats) ? [...override.formats] : defaults.formats,
    details: Array.isArray(override.details) ? [...override.details] : defaults.details,
    extras: Array.isArray(override.extras) ? [...override.extras] : defaults.extras
  };
}

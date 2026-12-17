import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { DynamicQuestionnaireRenderer } from '../components/DynamicQuestionnaireRenderer';
import { Layout } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { API, fmtPrice, Store } from '../lib/api';
import { Auth } from '../lib/auth';
import {
  buildSectionsSnapshot,
  calculateDynamicQuote,
  getVisibleSections,
  isAnswerFilled,
  parseDocTypeConfigsMap,
  resolveDocTypeConfig,
  SCHEMA_VERSION,
  serializeCustomOrderInstructions,
  validateVisibleQuestionnaire,
  type OrderReferenceFile,
  type QuestionnaireAnswers,
  type QuestionnaireAnswerValue
} from '../lib/customConfig';
import { FileKit } from '../lib/files';
import { applySeoMeta, buildConfiguratorSchemaGraph } from '../lib/seo';
import {
  CUSTOM_EXTRAS_CATALOG,
  DEADLINE_GRID_ROWS,
  findDefaultDeadlineIndex,
  formatDeadlineLabel,
  getDeadlineTierKey,
  normalizeActiveDeadlines,
  resolveDeadlineRange,
  resolveDocTypeDelays,
  SITE_DEADLINES,
  SITE_DOC_TYPES
} from '../data/configuratorData';
import type { Deadline, DocType, DocTypeConfigRecord, SettingItem } from '../types';

const CUSTOM_DRAFT_KEY = 'wm_custom_draft';
const MAX_REFERENCE_FILES = 10;

const PAY_METHODS = [
  { id: 'Mobile Money', sub: 'MTN, Moov, Celtiis, Wave', icon: 'fa-solid fa-mobile-screen', bg: 'linear-gradient(135deg,#f59e0b,#f97316)' },
  { id: 'Fedapay', sub: 'Portefeuille & paiement local', icon: 'fa-solid fa-wallet', bg: 'linear-gradient(135deg,#059669,#10b981)' },
  { id: 'Carte bancaire', sub: 'Visa, Mastercard', icon: 'fa-regular fa-credit-card', bg: 'linear-gradient(135deg,#1b64b0,#0e1743)' }
];

const CONTACT_CHANNEL_OPTIONS = ['WhatsApp', 'Téléphone', 'Email'] as const;

const STEPS_META = [
  { n: 1, short: 'Document', label: 'Type de document', sub: 'Cliquez sur la prestation adaptée à votre projet pour passer directement à l’étape suivante.' },
  { n: 2, short: 'Détails', label: 'Détails & options', sub: 'Répondez aux questions ciblées, précisez la volumétrie, le délai et les options.' },
  { n: 3, short: 'Fichiers', label: 'Fichiers & consignes', sub: 'Ajoutez vos documents de référence et toute précision complémentaire.' },
  { n: 4, short: 'Envoi', label: 'Coordonnées & envoi', sub: 'Vérifiez votre récapitulatif complet et réglez via FedaPay pour lancer la rédaction.' }
];

const PROCESS_STEPS = [
  {
    n: '01',
    title: 'Commande & paiement confirmés',
    desc: 'Votre paiement FedaPay valide automatiquement votre demande sur mesure.',
    state: 'done'
  },
  {
    n: '02',
    title: 'Analyse & attribution',
    desc: 'Notre équipe valide vos réponses et confie le projet au rédacteur adapté.',
    state: 'done'
  },
  {
    n: '03',
    title: 'Rédaction en cours',
    desc: 'Un rédacteur spécialisé dans votre domaine prend en charge le document.',
    state: 'current'
  },
  {
    n: '04',
    title: 'Contrôle qualité',
    desc: 'Relecture approfondie, vérification anti-plagiat et mise en page soignée.',
    state: 'pending'
  },
  {
    n: '05',
    title: 'Livraison sécurisée',
    desc: 'Téléchargement direct depuis votre espace client et notification par email.',
    state: 'pending'
  }
];

const DEFAULT_DEADLINE_IDX = findDefaultDeadlineIndex(SITE_DEADLINES);

interface CustomDraft {
  docTypeId?: string;
  subject?: string;
  level?: string;
  schoolClass?: string;
  language?: string;
  pages?: number;
  deadlineId?: string;
  format?: string;
  extras?: string[];
  detailValues?: Record<string, string>;
  answers?: QuestionnaireAnswers;
  referenceFiles?: OrderReferenceFile[];
  instructions?: string;
  name?: string;
  email?: string;
  phone?: string;
  city?: string;
  preferredContact?: string;
  consent?: boolean;
  paymentMethod?: string;
}

function readCustomDraft(): CustomDraft | null {
  try {
    const raw = sessionStorage.getItem(CUSTOM_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as CustomDraft) : null;
  } catch {
    return null;
  }
}

export default function ConfigurateurPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedTypeId = searchParams.get('type');
  const { toast } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialDraft = useMemo(() => (requestedTypeId ? null : readCustomDraft()), [requestedTypeId]);

  const [docTypes, setDocTypes] = useState<DocType[]>(SITE_DOC_TYPES);
  const [docTypeConfigs, setDocTypeConfigs] = useState<DocTypeConfigRecord[]>([]);
  const [deadlines, setDeadlines] = useState<Deadline[]>(SITE_DEADLINES);
  const [settings, setSettings] = useState<SettingItem[]>([]);
  const [step, setStep] = useState(() =>
    initialDraft?.docTypeId &&
    (initialDraft?.instructions || (initialDraft?.answers && Object.keys(initialDraft.answers).length > 0))
      ? 4
      : 1
  );
  const [selectedDocType, setSelectedDocType] = useState<DocType | null>(() => {
    const targetId = requestedTypeId || initialDraft?.docTypeId || '';
    return targetId ? SITE_DOC_TYPES.find(d => d.id === targetId) || null : null;
  });

  const [subject, setSubject] = useState(initialDraft?.subject || '');
  const [level, setLevel] = useState(initialDraft?.level || 'Licence');
  const [schoolClass, setSchoolClass] = useState(initialDraft?.schoolClass || '6ème');
  const [language, setLanguage] = useState(initialDraft?.language || 'Français');
  const [pages, setPages] = useState(() => {
    if (initialDraft?.pages && initialDraft.pages > 0) return initialDraft.pages;
    const matched = requestedTypeId ? SITE_DOC_TYPES.find(d => d.id === requestedTypeId) : null;
    if (!matched) return 30;
    const min = Math.max(1, matched.min_pages || 1);
    const max = Math.max(min, matched.max_pages || 150);
    return Math.min(max, Math.max(min, matched.page_threshold || min));
  });
  const [deadlineIdx, setDeadlineIdx] = useState(() => {
    if (initialDraft?.deadlineId) {
      const idx = SITE_DEADLINES.findIndex(d => d.id === initialDraft.deadlineId);
      if (idx >= 0) return idx;
    }
    return DEFAULT_DEADLINE_IDX;
  });
  const [format, setFormat] = useState(initialDraft?.format || 'PDF + Word');
  const [extras, setExtras] = useState<string[]>(Array.isArray(initialDraft?.extras) ? initialDraft.extras : []);
  const [detailValues, setDetailValues] = useState<Record<string, string>>(
    initialDraft?.detailValues && typeof initialDraft.detailValues === 'object' ? initialDraft.detailValues : {}
  );
  const [answers, setAnswers] = useState<QuestionnaireAnswers>(
    initialDraft?.answers && typeof initialDraft.answers === 'object' ? initialDraft.answers : {}
  );
  const [missingFieldIds, setMissingFieldIds] = useState<Set<string>>(new Set());

  const [referenceFiles, setReferenceFiles] = useState<OrderReferenceFile[]>(
    Array.isArray(initialDraft?.referenceFiles) ? initialDraft.referenceFiles : []
  );
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [instructions, setInstructions] = useState(initialDraft?.instructions || '');

  const session = Auth.session();
  const profile = Store.get<{ name?: string; email?: string; phone?: string; city?: string }>('profile', {});
  const [name, setName] = useState(initialDraft?.name || session?.name || profile.name || '');
  const [email, setEmail] = useState(initialDraft?.email || session?.email || profile.email || '');
  const [phone, setPhone] = useState(initialDraft?.phone || profile.phone || '');
  const [city, setCity] = useState(initialDraft?.city || profile.city || '');
  const [preferredContact, setPreferredContact] = useState(initialDraft?.preferredContact || 'WhatsApp');
  const [consent, setConsent] = useState(Boolean(initialDraft?.consent));
  const [selectedPM, setSelectedPM] = useState(initialDraft?.paymentMethod || 'Mobile Money');
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState('');
  const [fedaConfig, setFedaConfig] = useState<{ configured: boolean; mode: 'sandbox' | 'live' } | null>(null);
  const [mobileBreakdownOpen, setMobileBreakdownOpen] = useState(false);

  useEffect(() => {
    const dt = selectedDocType || undefined;
    applySeoMeta({
      title: dt
        ? `Commander ${dt.name} sur mesure — WEMANTCHE REDACTION`
        : 'Commande sur mesure & Devis instantané — WEMANTCHE REDACTION',
      description: dt
        ? `Configurez et commandez votre ${dt.name.toLowerCase()} sur mesure dès ${dt.fixed_price.toLocaleString('fr-FR')} FCFA. Devis instantané, livraison Word/PDF, paiement Mobile Money.`
        : 'Configurez votre mémoire, thèse, business plan, rapport de stage ou CV sur mesure. Devis instantané en FCFA et paiement sécurisé FedaPay.',
      canonicalPath: dt ? `/commande-sur-mesure?type=${encodeURIComponent(dt.id)}` : '/commande-sur-mesure',
      keywords: [
        'commande sur mesure rédaction',
        'devis mémoire FCFA',
        'rédaction business plan sur mesure',
        'configurateur WEMANTCHE',
        ...(dt ? [dt.name] : [])
      ],
      schema: buildConfiguratorSchemaGraph(docTypes, deadlines, dt)
    });
  }, [docTypes, deadlines, selectedDocType]);

  useEffect(() => {
    let cancelled = false;
    const applyDocTypes = (dtRes: { data: DocType[] }) => {
      if (cancelled) return;
      const activeDocs = (dtRes.data || [])
        .filter(d => !d.deleted && d.active !== false)
        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      if (activeDocs.length) {
        setDocTypes(activeDocs);
        setSelectedDocType(prev => (prev ? activeDocs.find(x => x.id === prev.id) || null : prev));
      }
    };
    const applyDeadlines = (dlRes: { data: Deadline[] }) => {
      if (cancelled) return;
      const activeDeadlines = normalizeActiveDeadlines(dlRes.data || []);
      setDeadlines(activeDeadlines);
      if (initialDraft?.deadlineId) {
        const draftIdx = activeDeadlines.findIndex(d => d.id === initialDraft.deadlineId);
        if (draftIdx >= 0) {
          setDeadlineIdx(draftIdx);
          return;
        }
      }
      setDeadlineIdx(findDefaultDeadlineIndex(activeDeadlines));
    };

    const applySettings = (stRes: { data: SettingItem[] }) => {
      if (cancelled) return;
      setSettings((stRes.data || []).filter(s => !s.deleted));
    };

    const applyDocTypeConfigs = (dtcRes: { data: DocTypeConfigRecord[] }) => {
      if (cancelled) return;
      setDocTypeConfigs((dtcRes.data || []).filter(c => !c.deleted));
    };

    Promise.all([
      API.list<DocType>('doc_types', { limit: 2000 }, { onRevalidate: applyDocTypes }),
      API.list<DocTypeConfigRecord>('doc_type_configs', { limit: 500 }, { onRevalidate: applyDocTypeConfigs }).catch(
        () => ({ data: [] as DocTypeConfigRecord[] })
      ),
      API.list<Deadline>('deadlines', { limit: 2000 }, { onRevalidate: applyDeadlines }),
      API.list<SettingItem>('settings', { limit: 2000 }, { onRevalidate: applySettings })
    ])
      .then(([dtRes, dtcRes, dlRes, stRes]) => {
        applyDocTypes(dtRes);
        applyDocTypeConfigs(dtcRes);
        applyDeadlines(dlRes);
        applySettings(stRes);
      })
      .catch(() => {});

    fetch('/api/fedapay/config')
      .then(r => (r.ok ? r.json() : null))
      .then(cfg => {
        if (!cancelled && cfg && typeof cfg.configured === 'boolean') {
          setFedaConfig(cfg);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [initialDraft]);

  useEffect(() => {
    if (!requestedTypeId) return;
    const matched = docTypes.find(d => d.id === requestedTypeId);
    if (matched) {
      setSelectedDocType(matched);
      const min = Math.max(1, matched.min_pages || 1);
      const max = Math.max(min, matched.max_pages || 150);
      setPages(Math.min(max, Math.max(min, matched.page_threshold || min)));
    }
  }, [requestedTypeId, docTypes]);

  const docTypeConfigsMap = useMemo(
    () => parseDocTypeConfigsMap(settings, docTypeConfigs),
    [settings, docTypeConfigs]
  );

  const activeDocConfig = useMemo(
    () =>
      selectedDocType
        ? resolveDocTypeConfig(selectedDocType.id, docTypeConfigsMap, selectedDocType.name)
        : null,
    [selectedDocType, docTypeConfigsMap]
  );

  useEffect(() => {
    if (!activeDocConfig) return;
    if (activeDocConfig.levels.length > 0 && !activeDocConfig.levels.includes(level)) {
      setLevel(activeDocConfig.levels[0]);
    }
    if (activeDocConfig.languages.length > 0 && !activeDocConfig.languages.includes(language)) {
      setLanguage(activeDocConfig.languages[0]);
    }
    if (activeDocConfig.formats.length > 0 && !activeDocConfig.formats.includes(format)) {
      setFormat(activeDocConfig.formats[0]);
    }
    const allowedExtraLabels = new Set(activeDocConfig.extras.map(ex => ex.label));
    setExtras(prev => {
      const next = prev.filter(lbl => allowedExtraLabels.has(lbl));
      return next.length === prev.length ? prev : next;
    });
  }, [activeDocConfig, format, language, level]);

  const selectDocType = (dt: DocType) => {
    setSelectedDocType(prev => {
      if (prev && prev.id !== dt.id) {
        setMissingFieldIds(new Set());
      }
      return dt;
    });
    const min = Math.max(1, dt.min_pages || 1);
    const max = Math.max(min, dt.max_pages || 150);
    setPages(p => Math.min(max, Math.max(min, dt.page_threshold || p || min)));
    setPayError('');
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeDeadline = deadlines[deadlineIdx] || { id: '', label: '—', fee_percent: 0, fee_fixed: 0 };

  const activeExtrasCatalog = activeDocConfig ? activeDocConfig.extras : CUSTOM_EXTRAS_CATALOG;

  const combinedAnswers = useMemo<QuestionnaireAnswers>(
    () => ({ ...detailValues, ...answers }),
    [detailValues, answers]
  );

  const visibleSections = useMemo(
    () => (activeDocConfig ? getVisibleSections(activeDocConfig, combinedAnswers) : []),
    [activeDocConfig, combinedAnswers]
  );

  const sectionFieldIds = useMemo(() => {
    const ids = new Set<string>();
    for (const sec of activeDocConfig?.sections || []) {
      for (const f of sec.fields) ids.add(f.id);
    }
    return ids;
  }, [activeDocConfig]);

  const extraLegacyDetails = useMemo(
    () => (activeDocConfig?.details || []).filter(f => !sectionFieldIds.has(f.id)),
    [activeDocConfig, sectionFieldIds]
  );

  const hasAnyQuestionnaireAnswers = useMemo(
    () =>
      visibleSections.some(sec => sec.fields.some(f => isAnswerFilled(f, combinedAnswers[f.id]))) ||
      extraLegacyDetails.some(f => Boolean(String(detailValues[f.id] || '').trim())),
    [visibleSections, combinedAnswers, extraLegacyDetails, detailValues]
  );

  const pricing = useMemo(
    () =>
      calculateDynamicQuote(
        selectedDocType,
        pages,
        activeDeadline,
        extras,
        activeDocConfig || { extras: [...activeExtrasCatalog], pricingRules: [], showPageCount: true },
        combinedAnswers
      ),
    [selectedDocType, pages, activeDeadline, extras, activeDocConfig, activeExtrasCatalog, combinedAnswers]
  );

  const sectionsSnapshot = useMemo(
    () =>
      buildSectionsSnapshot(
        activeDocConfig || { sections: [], details: [] },
        combinedAnswers
      ),
    [activeDocConfig, combinedAnswers]
  );

  const handleAnswerChange = (fieldId: string, value: QuestionnaireAnswerValue) => {
    setAnswers(prev => ({ ...prev, [fieldId]: value }));
    setMissingFieldIds(prev => {
      if (!prev.has(fieldId)) return prev;
      const next = new Set(prev);
      next.delete(fieldId);
      return next;
    });
  };

  const handleAttachReferenceFile = (refFile: OrderReferenceFile) => {
    setReferenceFiles(prev => {
      const exists = prev.some(
        x => x.file_name === refFile.file_name && x.file_size === refFile.file_size
      );
      if (exists) {
        return prev.map(x =>
          x.file_name === refFile.file_name && x.file_size === refFile.file_size ? refFile : x
        );
      }
      if (prev.length >= MAX_REFERENCE_FILES) return prev;
      return [...prev, refFile];
    });
  };

  const goStep = (n: number) => {
    setPayError('');
    setStep(Math.min(4, Math.max(1, n)));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNext = () => {
    if (step === 1 && !selectedDocType) {
      toast('Veuillez choisir un type de document.', 'error');
      return;
    }
    if (step === 2) {
      const showSubject = activeDocConfig?.showSubjectField !== false;
      if (showSubject && !subject.trim()) {
        toast(
          `Veuillez indiquer : ${activeDocConfig?.subjectLabel || 'le sujet du document'}.`,
          'error'
        );
        return;
      }
      if (activeDocConfig) {
        const validation = validateVisibleQuestionnaire(activeDocConfig, combinedAnswers);
        if (!validation.valid) {
          const ids = new Set(validation.missingFields.map(f => f.id));
          setMissingFieldIds(ids);
          const first = validation.missingFields[0];
          toast(`Veuillez renseigner « ${first.label} ».`, 'error');
          setTimeout(() => {
            document
              .getElementById(`wrap-cfg-q-${first.id}`)
              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 80);
          return;
        }
        const missingLegacy = extraLegacyDetails.find(
          field => field.required && !String(detailValues[field.id] || '').trim()
        );
        if (missingLegacy) {
          toast(`Veuillez renseigner « ${missingLegacy.label} ».`, 'error');
          return;
        }
      }
    }
    if (step === 3) {
      if (uploadingFiles) {
        toast('Veuillez patienter pendant le téléversement de vos fichiers.', 'info');
        return;
      }
      if (!hasAnyQuestionnaireAnswers && !instructions.trim()) {
        toast('Veuillez décrire vos consignes.', 'error');
        return;
      }
    }
    goStep(step + 1);
  };

  const addFiles = async (fileList: FileList | null) => {
    if (!fileList || !fileList.length) return;
    const list = Array.from(fileList);
    if (referenceFiles.length >= MAX_REFERENCE_FILES) {
      toast(`Limite de ${MAX_REFERENCE_FILES} fichiers joints atteinte.`, 'error');
      return;
    }
    const availableSlots = MAX_REFERENCE_FILES - referenceFiles.length;
    const batch = list.slice(0, availableSlots);
    if (list.length > availableSlots) {
      toast(`Seuls les ${availableSlots} premiers fichiers peuvent être ajoutés (max ${MAX_REFERENCE_FILES}).`, 'info');
    }

    setUploadingFiles(true);
    let addedCount = 0;
    try {
      for (const f of batch) {
        const check = FileKit.validateClientOrderFile(f);
        if (!check.ok) {
          toast(check.error || `Fichier « ${f.name} » refusé.`, 'error');
          continue;
        }
        try {
          const uploaded = await FileKit.uploadFile(f, 'orders/files');
          handleAttachReferenceFile({
            file_name: uploaded.fileName,
            file_ext: uploaded.ext,
            file_size: uploaded.size,
            file_data: uploaded.url
          });
          addedCount++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : `Erreur lors de l'envoi de « ${f.name} ».`;
          toast(msg, 'error');
        }
      }
      if (addedCount > 0) {
        toast(
          addedCount === 1
            ? '1 fichier joint et enregistré.'
            : `${addedCount} fichiers joints et enregistrés.`,
          'success'
        );
      }
    } finally {
      setUploadingFiles(false);
    }
  };

  const deriveFinalSubject = (): string => {
    if (activeDocConfig?.showSubjectField !== false && subject.trim()) {
      return subject.trim();
    }
    if (subject.trim()) return subject.trim();
    const firstItem = sectionsSnapshot[0]?.items[0];
    if (firstItem && selectedDocType) {
      return `${selectedDocType.name} — ${firstItem.displayValue}`.slice(0, 140);
    }
    return selectedDocType?.name || 'Commande sur mesure';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Auth.session()) {
      toast('Veuillez vous connecter pour envoyer une commande sur mesure.', 'error');
      navigate('/connexion?redirect=/commande-sur-mesure');
      return;
    }
    if (!selectedDocType || !pricing) return;
    if (!name.trim() || !email.trim() || !phone.trim()) {
      toast('Veuillez remplir tous les champs obligatoires.', 'error');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      toast('Adresse email invalide.', 'error');
      return;
    }
    if (!consent) {
      toast('Veuillez accepter le traitement de vos données pour poursuivre.', 'error');
      return;
    }

    setPayError('');
    setSubmitting(true);

    const finalSubject = deriveFinalSubject();
    const effectivePages = activeDocConfig?.showPageCount === false ? 0 : pages;
    const effectiveLevel =
      activeDocConfig && activeDocConfig.levels.length === 0
        ? 'Non applicable'
        : level + (level === 'Scolaire' ? ` (${schoolClass})` : '');
    const effectiveLanguage =
      activeDocConfig && activeDocConfig.languages.length === 0 ? 'Français' : language;

    try {
      sessionStorage.setItem(
        CUSTOM_DRAFT_KEY,
        JSON.stringify({
          docTypeId: selectedDocType.id,
          subject: subject.trim(),
          level,
          schoolClass,
          language,
          pages,
          deadlineId: activeDeadline.id || '',
          format,
          extras,
          detailValues,
          answers,
          referenceFiles,
          instructions: instructions.trim(),
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          city: city.trim(),
          preferredContact,
          consent,
          paymentMethod: selectedPM
        })
      );
    } catch {
      // ignore storage errors
    }

    const fullInstructions = serializeCustomOrderInstructions(instructions.trim(), {
      schemaVersion: SCHEMA_VERSION,
      city: city.trim() || undefined,
      preferredContact: preferredContact || undefined,
      consent: true,
      indicativeQuote: Boolean(activeDocConfig?.indicativeQuote),
      sectionsSnapshot,
      referenceFiles,
      consignes: instructions.trim(),
      appliedRules: pricing.appliedRules
    });

    try {
      const res = await fetch('/api/fedapay/create-custom-transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: name.trim(),
          customer_email: email.trim(),
          phone: phone.trim(),
          city: city.trim(),
          preferred_contact: preferredContact,
          doc_type_id: selectedDocType.id,
          deadline_id: activeDeadline.id || '',
          pages: effectivePages,
          level: effectiveLevel,
          language: effectiveLanguage,
          format,
          subject: finalSubject,
          instructions: fullInstructions,
          extras,
          answers: combinedAnswers,
          sections_snapshot: sectionsSnapshot,
          applied_rules: pricing.appliedRules,
          reference_files: referenceFiles,
          payment_method: selectedPM
        })
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const msg = data?.error || 'Impossible de démarrer le paiement FedaPay. Veuillez réessayer.';
        setPayError(msg);
        toast(msg, 'error');
        setSubmitting(false);
        return;
      }

      Store.set('profile', {
        ...profile,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        city: city.trim()
      });
      API.invalidate('custom_orders');

      if (data.payment_url) {
        window.location.href = data.payment_url;
        return;
      }

      setPayError('Lien de paiement FedaPay introuvable.');
      setSubmitting(false);
    } catch {
      const msg = 'Erreur réseau lors de l’initialisation du paiement FedaPay.';
      setPayError(msg);
      toast(msg, 'error');
      setSubmitting(false);
    }
  };

  const minPages = Math.max(1, selectedDocType?.min_pages || 1);
  const maxPages = Math.max(minPages, selectedDocType?.max_pages || 150);
  const currentStepMeta = STEPS_META[step - 1] || STEPS_META[0];
  const showSubjectField = activeDocConfig?.showSubjectField !== false;
  const showPageCount = activeDocConfig?.showPageCount !== false;
  const showLevelSelector = !activeDocConfig || activeDocConfig.levels.length > 0;
  const showLanguageSelector = !activeDocConfig || activeDocConfig.languages.length > 0;

  const renderSummaryLines = () => {
    if (!selectedDocType || !pricing) {
      return (
        <p style={{ fontSize: '.88rem', color: 'var(--text-muted)', margin: '8px 0' }}>
          Sélectionnez un type de document à l&apos;étape 1 pour calculer votre tarif.
        </p>
      );
    }
    return (
      <>
        <div className="summary-line">
          <span>Document</span>
          <b>{selectedDocType.name}</b>
        </div>
        {showPageCount && (
          <div className="summary-line">
            <span>Volume</span>
            <b>{pages} pages</b>
          </div>
        )}
        {showLevelSelector && (
          <div className="summary-line">
            <span>Niveau</span>
            <b>
              {level}
              {level === 'Scolaire' ? ` · ${schoolClass}` : ''}
            </b>
          </div>
        )}
        {showLanguageSelector && (
          <div className="summary-line">
            <span>Langue</span>
            <b>{language}</b>
          </div>
        )}
        <div className="summary-line">
          <span>Délai</span>
          <b>{formatDeadlineLabel(selectedDocType, activeDeadline)}</b>
        </div>
        <div className="summary-line">
          <span>Base prestation</span>
          <b>{fmtPrice(pricing.base)}</b>
        </div>
        {showPageCount && pricing.pagesFee > 0 && (
          <div className="summary-line">
            <span>Pages supp. (&gt; {selectedDocType.page_threshold})</span>
            <b>+ {fmtPrice(pricing.pagesFee)}</b>
          </div>
        )}
        {pricing.deadlineFee > 0 && (
          <div className="summary-line">
            <span>Supplément délai</span>
            <b>+ {fmtPrice(pricing.deadlineFee)}</b>
          </div>
        )}
        {pricing.extrasFee > 0 && (
          <div className="summary-line">
            <span>Options ({extras.length})</span>
            <b>+ {fmtPrice(pricing.extrasFee)}</b>
          </div>
        )}
        {pricing.appliedRules.map(rule => (
          <div key={rule.id} className="summary-line">
            <span style={{ maxWidth: '64%' }}>{rule.label}</span>
            <b>+ {fmtPrice(rule.amount)}</b>
          </div>
        ))}
      </>
    );
  };

  return (
    <Layout>
      <section className="cfg-header">
        <div className="container">
          <div className="breadcrumb">
            <Link to="/">Accueil</Link> / Commande sur mesure
          </div>
          <span className="contact-eyebrow">Rédaction personnalisée</span>
          <h1>Configurateur de document sur mesure</h1>
          <p>Configurez votre projet en 4 étapes avec des questions adaptées, obtenez votre estimation et réglez via FedaPay.</p>
          <div className="cfg-trust-row">
            <span className="cfg-trust-item">
              <i className="fa-solid fa-bolt" /> Calcul instantané
            </span>
            <span className="cfg-trust-sep" aria-hidden="true">·</span>
            <span className="cfg-trust-item">
              <i className="fa-solid fa-user-graduate" /> Rédacteurs spécialisés
            </span>
            <span className="cfg-trust-sep" aria-hidden="true">·</span>
            <span className="cfg-trust-item">
              <i className="fa-solid fa-shield-halved" /> Paiement sécurisé FedaPay
            </span>
          </div>
        </div>
      </section>

      <main className="container cfg-main">
        {!session ? (
          <div className="card" style={{ maxWidth: 540, margin: '10px auto 40px', textAlign: 'center', padding: '36px 26px' }}>
            <span
              className="dash-kpi-ico"
              style={{ width: 56, height: 56, margin: '0 auto 14px', fontSize: '1.35rem', borderRadius: 14 }}
            >
              <i className="fa-solid fa-lock" />
            </span>
            <h2 style={{ fontSize: '1.35rem', margin: '0 0 8px', fontWeight: 800, color: '#0f172a' }}>
              Connexion requise pour commander
            </h2>
            <p style={{ color: '#64748b', fontSize: '.92rem', margin: '0 0 20px' }}>
              Connectez-vous ou créez un compte client pour configurer, payer et suivre votre document sur mesure.
            </p>
            <Link
              to={`/connexion?redirect=${encodeURIComponent(
                requestedTypeId ? `/commande-sur-mesure?type=${requestedTypeId}` : '/commande-sur-mesure'
              )}`}
              className="btn btn-primary btn-block"
            >
              <i className="fa-solid fa-right-to-bracket" /> Se connecter / Créer un compte
            </Link>
            <Link to="/catalogue" className="btn btn-outline btn-block" style={{ marginTop: 10 }}>
              <i className="fa-solid fa-store" /> Retour au catalogue
            </Link>
          </div>
        ) : (
          <>
            {/* Stepper */}
            <nav className="cfg-stepper" aria-label="Étapes du configurateur">
              {STEPS_META.map(s => {
                const isActive = step === s.n;
                const isDone = s.n < step;
                const canClick = s.n < step;
                return (
                  <button
                    key={s.n}
                    type="button"
                    className={`cfg-step-btn ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
                    disabled={!canClick && !isActive}
                    onClick={() => {
                      if (canClick) goStep(s.n);
                    }}
                  >
                    <span className="cfg-step-num" aria-hidden="true">
                      {isDone ? <i className="fa-solid fa-check" /> : s.n}
                    </span>
                    <span className="cfg-step-meta">
                      <span className="cfg-step-kicker">Étape {s.n}</span>
                      <span className="cfg-step-label">{s.label}</span>
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="cfg-grid">
              <form className="cfg-form-card" onSubmit={handleSubmit} noValidate>
                <div className="cfg-form-head">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div className="cfg-form-step-tag">Étape {currentStepMeta.n} sur 4</div>
                    {step === 4 && fedaConfig?.configured && (
                      <span
                        style={{
                          fontSize: '.75rem',
                          fontWeight: 700,
                          padding: '4px 10px',
                          borderRadius: 999,
                          background: fedaConfig.mode === 'live' ? '#ecfdf5' : '#eff6ff',
                          color: fedaConfig.mode === 'live' ? '#047857' : '#1d4ed8',
                          border: `1px solid ${fedaConfig.mode === 'live' ? '#a7f3d0' : '#bfdbfe'}`
                        }}
                      >
                        {fedaConfig.mode === 'live' ? 'FedaPay Actif' : 'FedaPay Sandbox'}
                      </span>
                    )}
                  </div>
                  <h2>{currentStepMeta.label}</h2>
                  <p>{currentStepMeta.sub}</p>
                </div>

                {/* ÉTAPE 1 */}
                {step === 1 && (
                  <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
                    <div className="cfg-doc-grid">
                      {docTypes.map(d => {
                        const selected = selectedDocType?.id === d.id;
                        const cfg = resolveDocTypeConfig(d.id, docTypeConfigsMap, d.name);
                        return (
                          <button
                            key={d.id}
                            type="button"
                            className={`cfg-tile ${selected ? 'is-selected' : ''}`}
                            aria-pressed={selected}
                            onClick={() => selectDocType(d)}
                          >
                            <div className="cfg-tile-top">
                              <span className="cfg-tile-icon">
                                <i className={`fa-solid ${d.icon || 'fa-file'}`} />
                              </span>
                              <span className="cfg-tile-check" aria-hidden="true">
                                <i className="fa-solid fa-check" />
                              </span>
                            </div>
                            <div style={{ textAlign: 'left' }}>
                              <div className="cfg-tile-title">{d.name}</div>
                              {cfg.description && (
                                <span
                                  className="cfg-tile-sub"
                                  style={{
                                    display: '-webkit-box',
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    marginTop: 2
                                  }}
                                >
                                  {cfg.description}
                                </span>
                              )}
                              <span className="cfg-tile-sub" style={{ display: 'block', marginTop: 3 }}>
                                {d.page_threshold > 0
                                  ? `jusqu'à ${d.page_threshold} pages incluses`
                                  : cfg.indicativeQuote
                                    ? 'Prestation complexe · devis ajusté si besoin'
                                    : 'Tarif forfaitaire de base'}
                              </span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap', width: '100%' }}>
                              <div className="cfg-tile-price">
                                {cfg.indicativeQuote ? 'À partir de ' : ''}
                                {new Intl.NumberFormat('fr-FR').format(d.fixed_price)} FCFA
                              </div>
                              {cfg.indicativeQuote && (
                                <span
                                  style={{
                                    fontSize: '.68rem',
                                    fontWeight: 700,
                                    padding: '2px 7px',
                                    borderRadius: 6,
                                    background: '#fffbeb',
                                    color: '#b45309',
                                    border: '1px solid #fde68a'
                                  }}
                                >
                                  Devis indicatif
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}

                {/* ÉTAPE 2 */}
                {step === 2 && selectedDocType && activeDocConfig && (
                  <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
                    {activeDocConfig.indicativeQuote && (
                      <div
                        style={{
                          background: '#fffbeb',
                          border: '1px solid #fde68a',
                          color: '#92400e',
                          borderRadius: 10,
                          padding: '10px 14px',
                          fontSize: '.83rem',
                          marginBottom: 16,
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 9
                        }}
                      >
                        <i className="fa-solid fa-circle-info" style={{ marginTop: 2 }} />
                        <span>
                          <strong>Prestation à devis indicatif :</strong> le montant affiché correspond à la base standard et aux options choisies. S&apos;il reste des éléments « À déterminer », notre équipe confirmera avec vous tout ajustement éventuel après analyse.
                        </span>
                      </div>
                    )}

                    {showSubjectField && (
                      <div className="form-group">
                        <label className="form-label" htmlFor="cfg-subject">
                          {activeDocConfig.subjectLabel || 'Sujet / Thème du document'} *
                        </label>
                        <input
                          className="form-input"
                          id="cfg-subject"
                          placeholder={
                            activeDocConfig.subjectPlaceholder ||
                            "Ex : L'impact du e-commerce sur les PME de Cotonou"
                          }
                          value={subject}
                          onChange={e => setSubject(e.target.value)}
                          required
                        />
                      </div>
                    )}

                    {(showLevelSelector || showLanguageSelector) && (
                      <div className="form-row">
                        {showLevelSelector && (
                          <div className="form-group">
                            <label className="form-label" htmlFor="cfg-level">
                              Niveau académique / profil
                            </label>
                            <select className="form-select" id="cfg-level" value={level} onChange={e => setLevel(e.target.value)}>
                              {activeDocConfig.levels.map(lv => (
                                <option key={lv} value={lv}>
                                  {lv}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        {showLanguageSelector && (
                          <div className="form-group">
                            <label className="form-label" htmlFor="cfg-language">
                              Langue de rédaction
                            </label>
                            <select className="form-select" id="cfg-language" value={language} onChange={e => setLanguage(e.target.value)}>
                              {activeDocConfig.languages.map(lg => (
                                <option key={lg} value={lg}>
                                  {lg}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    )}

                    {level === 'Scolaire' && showLevelSelector && activeDocConfig.levels.includes('Scolaire') && (
                      <div className="form-group">
                        <label className="form-label" htmlFor="cfg-class">
                          Classe
                        </label>
                        <select className="form-select" id="cfg-class" value={schoolClass} onChange={e => setSchoolClass(e.target.value)}>
                          <option>6ème</option>
                          <option>5ème</option>
                          <option>4ème</option>
                          <option>3ème</option>
                          <option>Seconde</option>
                          <option>Première</option>
                          <option>Terminale</option>
                        </select>
                      </div>
                    )}

                    {/* Dynamic Data-Driven Questionnaire */}
                    <DynamicQuestionnaireRenderer
                      docTypeName={selectedDocType.name}
                      sections={visibleSections}
                      answers={combinedAnswers}
                      onChange={handleAnswerChange}
                      missingFieldIds={missingFieldIds}
                      uploadedFiles={referenceFiles}
                      onAttachUploadedFile={handleAttachReferenceFile}
                      onToast={toast}
                    />

                    {/* Legacy custom fields added directly by admin if not present in sections */}
                    {extraLegacyDetails.length > 0 && (
                      <div className="form-group" style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14 }}>
                        <div style={{ fontSize: '.86rem', fontWeight: 700, color: '#0f172a', marginBottom: 10 }}>
                          <i className="fa-solid fa-sliders" style={{ color: 'var(--primary)' }} /> Précisions complémentaires
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                          {extraLegacyDetails.map(field => {
                            const fieldValue = detailValues[field.id] || '';
                            const inputId = `cfg-detail-${field.id}`;
                            return (
                              <div
                                key={field.id}
                                className="form-group"
                                style={{ marginBottom: 0, gridColumn: field.type === 'textarea' ? '1 / -1' : undefined }}
                              >
                                <label className="form-label" htmlFor={inputId}>
                                  {field.label}
                                  {field.required ? ' *' : ''}
                                </label>
                                {field.type === 'textarea' ? (
                                  <textarea
                                    className="form-textarea"
                                    id={inputId}
                                    style={{ minHeight: 86 }}
                                    placeholder={field.placeholder || ''}
                                    value={fieldValue}
                                    onChange={e =>
                                      setDetailValues(prev => ({ ...prev, [field.id]: e.target.value }))
                                    }
                                  />
                                ) : field.type === 'select' ? (
                                  <select
                                    className="form-select"
                                    id={inputId}
                                    value={fieldValue}
                                    onChange={e =>
                                      setDetailValues(prev => ({ ...prev, [field.id]: e.target.value }))
                                    }
                                  >
                                    <option value="">— Sélectionner —</option>
                                    {(field.choices || []).map(choice => (
                                      <option key={choice} value={choice}>
                                        {choice}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    className="form-input"
                                    id={inputId}
                                    placeholder={field.placeholder || ''}
                                    value={fieldValue}
                                    onChange={e =>
                                      setDetailValues(prev => ({ ...prev, [field.id]: e.target.value }))
                                    }
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {showPageCount && (
                      <div className="form-group">
                        <div className="cfg-pages-box">
                          <div className="cfg-pages-top">
                            <label className="form-label" htmlFor="cfg-pages-range" style={{ margin: 0 }}>
                              Volume estimé du document
                            </label>
                            <div className="cfg-stepper-ctrl">
                              <button
                                type="button"
                                aria-label="Diminuer le nombre de pages"
                                disabled={pages <= minPages}
                                onClick={() => setPages(p => Math.max(minPages, p - 1))}
                              >
                                <i className="fa-solid fa-minus" />
                              </button>
                              <span>{pages} p.</span>
                              <button
                                type="button"
                                aria-label="Augmenter le nombre de pages"
                                disabled={pages >= maxPages}
                                onClick={() => setPages(p => Math.min(maxPages, p + 1))}
                              >
                                <i className="fa-solid fa-plus" />
                              </button>
                            </div>
                          </div>
                          <input
                            id="cfg-pages-range"
                            type="range"
                            min={minPages}
                            max={maxPages}
                            step={1}
                            value={pages}
                            onChange={e => setPages(parseInt(e.target.value, 10))}
                            style={{ width: '100%', accentColor: 'var(--primary)' }}
                          />
                          <div className="cfg-range-labels">
                            <span>{minPages} pages</span>
                            <span>{maxPages} pages</span>
                          </div>
                          <p className="form-hint" style={{ marginBottom: 0, marginTop: 8 }}>
                            <i className="fa-solid fa-circle-info" />{' '}
                            {selectedDocType.page_threshold > 0 ? (
                              <>
                                Tarif de base jusqu&apos;à <b>{selectedDocType.page_threshold} pages</b> — au-delà : +
                                {new Intl.NumberFormat('fr-FR').format(selectedDocType.extra_page_fee)} FCFA / page supplémentaire.
                              </>
                            ) : (
                              <>Tarif forfaitaire inclus quel que soit le nombre de pages dans cette plage.</>
                            )}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="form-group">
                      <label className="form-label">Délai de livraison souhaité</label>
                      <div className="cfg-deadline-grid">
                        {deadlines.map((d, i) => {
                          const parts: string[] = [];
                          if (d.fee_percent > 0) parts.push(`+${d.fee_percent} %`);
                          if (d.fee_fixed > 0) parts.push(`+${new Intl.NumberFormat('fr-FR').format(d.fee_fixed)} FCFA`);
                          const icon = d.icon || 'fa-regular fa-clock';
                          const iconClass = icon.includes('fa-regular') || icon.includes('fa-solid') ? icon : `fa-solid ${icon}`;
                          const selected = deadlineIdx === i;
                          const tier = getDeadlineTierKey(d);
                          const range = resolveDeadlineRange(selectedDocType, d);
                          const badgeText = String(d.badge || '').trim();
                          const description = String(d.description || '').trim();
                          return (
                            <button
                              key={d.id}
                              type="button"
                              className={`cfg-tile cfg-deadline-card ${tier === 'express' ? 'is-priority' : ''} ${selected ? 'is-selected' : ''}`}
                              aria-pressed={selected}
                              onClick={() => setDeadlineIdx(i)}
                            >
                              <div className="cfg-tile-top">
                                <span className="cfg-tile-icon">
                                  <i className={iconClass} />
                                </span>
                                <span className="cfg-tile-check" aria-hidden="true">
                                  <i className="fa-solid fa-check" />
                                </span>
                              </div>
                              <div className="cfg-deadline-head">
                                <span className="cfg-tile-title">{d.label}</span>
                                {badgeText && <span className="cfg-deadline-badge">{badgeText}</span>}
                              </div>
                              {range && (
                                <div className="cfg-deadline-range">
                                  <i className="fa-regular fa-calendar" aria-hidden="true" />
                                  <span>{range}</span>
                                </div>
                              )}
                              {description && <p className="cfg-deadline-desc">{description}</p>}
                              <div className="cfg-tile-price">
                                {parts.length ? `Supplément ${parts.join(' ')}` : 'Sans supplément'}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <details className="cfg-deadline-grid-details">
                        <summary className="cfg-deadline-grid-summary">
                          <span>
                            <i className="fa-solid fa-table-list" aria-hidden="true" style={{ marginRight: 7 }} />
                            Grille des délais de livraison recommandés par prestation
                          </span>
                          <i className="fa-solid fa-chevron-down cfg-deadline-chevron" aria-hidden="true" />
                        </summary>
                        <div className="cfg-deadline-table-wrap">
                          <table className="cfg-deadline-table">
                            <thead>
                              <tr>
                                <th>Type de prestation</th>
                                <th>Express (min.–max.)</th>
                                <th>Standard (min.–max.)</th>
                                <th>Prolongé (min.–max.)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {DEADLINE_GRID_ROWS.map(row => {
                                const matchedDt = docTypes.find(
                                  dt =>
                                    row.docTypeIds.includes(dt.id) ||
                                    (row.matchPattern && row.matchPattern.test(dt.name || ''))
                                );
                                const delays = matchedDt ? resolveDocTypeDelays(matchedDt) : null;
                                const isActiveRow = Boolean(
                                  selectedDocType &&
                                    (row.docTypeIds.includes(selectedDocType.id) ||
                                      (row.matchPattern && row.matchPattern.test(selectedDocType.name || '')))
                                );
                                return (
                                  <tr key={row.label} className={isActiveRow ? 'is-active-row' : ''}>
                                    <td>{row.label}</td>
                                    <td>{delays?.delay_express || row.express}</td>
                                    <td>{delays?.delay_standard || row.standard}</td>
                                    <td>{delays?.delay_prolonge || row.prolonge}</td>
                                  </tr>
                                );
                              })}
                              {docTypes
                                .filter(
                                  dt =>
                                    !DEADLINE_GRID_ROWS.some(
                                      row =>
                                        row.docTypeIds.includes(dt.id) ||
                                        (row.matchPattern && row.matchPattern.test(dt.name || ''))
                                    )
                                )
                                .map(dt => {
                                  const delays = resolveDocTypeDelays(dt);
                                  const isActiveRow = selectedDocType?.id === dt.id;
                                  return (
                                    <tr key={dt.id} className={isActiveRow ? 'is-active-row' : ''}>
                                      <td>{dt.name}</td>
                                      <td>{delays.delay_express}</td>
                                      <td>{delays.delay_standard}</td>
                                      <td>{delays.delay_prolonge}</td>
                                    </tr>
                                  );
                                })}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    </div>

                    {activeDocConfig.formats.length > 0 && (
                      <div className="form-group">
                        <label className="form-label" htmlFor="cfg-format">
                          Format de livraison
                        </label>
                        <select className="form-select" id="cfg-format" value={format} onChange={e => setFormat(e.target.value)}>
                          {activeDocConfig.formats.map(fm => (
                            <option key={fm} value={fm}>
                              {fm}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Options complémentaires</label>
                      {activeExtrasCatalog.length > 0 ? (
                        <div className="cfg-choice-grid">
                          {activeExtrasCatalog.map(ex => {
                            const active = extras.includes(ex.label);
                            const exIcon = ex.icon || 'fa-star';
                            const iconClass =
                              exIcon.includes('fa-solid') || exIcon.includes('fa-regular') ? exIcon : `fa-solid ${exIcon}`;
                            return (
                              <button
                                key={ex.key}
                                type="button"
                                className={`cfg-tile ${active ? 'is-selected' : ''}`}
                                aria-pressed={active}
                                onClick={() =>
                                  setExtras(prev => (prev.includes(ex.label) ? prev.filter(x => x !== ex.label) : [...prev, ex.label]))
                                }
                              >
                                <div className="cfg-tile-top">
                                  <span className="cfg-tile-icon">
                                    <i className={iconClass} />
                                  </span>
                                  <span className="cfg-tile-check" aria-hidden="true">
                                    <i className="fa-solid fa-check" />
                                  </span>
                                </div>
                                <div className="cfg-tile-title">{ex.label}</div>
                                <div className="cfg-tile-price">+{new Intl.NumberFormat('fr-FR').format(ex.price)} FCFA</div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="form-hint" style={{ margin: 0 }}>
                          Aucune option complémentaire activée pour ce type de document.
                        </p>
                      )}
                    </div>
                  </fieldset>
                )}

                {/* ÉTAPE 3 */}
                {step === 3 && (
                  <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
                    {activeDocConfig?.fileSuggestions && activeDocConfig.fileSuggestions.length > 0 && (
                      <div
                        style={{
                          background: '#f0f9ff',
                          border: '1px solid #bae6fd',
                          borderRadius: 12,
                          padding: '12px 14px',
                          marginBottom: 16
                        }}
                      >
                        <div style={{ fontSize: '.84rem', fontWeight: 800, color: '#0369a1', marginBottom: 6 }}>
                          <i className="fa-solid fa-folder-open" /> Documents utiles pour « {selectedDocType?.name} »
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {activeDocConfig.fileSuggestions.map(item => (
                            <span
                              key={item}
                              style={{
                                fontSize: '.76rem',
                                fontWeight: 600,
                                background: '#ffffff',
                                color: '#0f172a',
                                border: '1px solid #e0f2fe',
                                borderRadius: 8,
                                padding: '4px 9px'
                              }}
                            >
                              • {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="form-group">
                      <label className="form-label">
                        Pièces jointes & documents de référence ({referenceFiles.length}/{MAX_REFERENCE_FILES} max)
                      </label>
                      <div
                        className={`upload-zone ${dragging ? 'dragover' : ''}`}
                        tabIndex={0}
                        role="button"
                        aria-label="Déposer des fichiers"
                        onClick={() => {
                          if (!uploadingFiles) fileInputRef.current?.click();
                        }}
                        onKeyDown={e => {
                          if ((e.key === 'Enter' || e.key === ' ') && !uploadingFiles) {
                            e.preventDefault();
                            fileInputRef.current?.click();
                          }
                        }}
                        onDragOver={e => {
                          e.preventDefault();
                          setDragging(true);
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={e => {
                          e.preventDefault();
                          setDragging(false);
                          addFiles(e.dataTransfer.files);
                        }}
                      >
                        <i
                          className={`fa-solid ${uploadingFiles ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`}
                          style={{ fontSize: '2rem', display: 'block', marginBottom: 10, color: 'var(--primary)' }}
                        />
                        {uploadingFiles ? (
                          <span>Téléversement sécurisé en cours…</span>
                        ) : (
                          <>
                            Glissez vos fichiers ici ou <b style={{ color: 'var(--primary)' }}>cliquez pour parcourir</b>
                            <br />
                            <small>
                              PDF, Word, Excel, PowerPoint, TXT, ZIP/RAR, images (PNG, JPG, WEBP) — 20 Mo max/fichier · 10 fichiers max
                            </small>
                          </>
                        )}
                        <input
                          ref={fileInputRef}
                          type="file"
                          hidden
                          multiple
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.rtf,.txt,.zip,.rar,.png,.jpg,.jpeg,.webp"
                          onChange={e => {
                            addFiles(e.target.files);
                            e.target.value = '';
                          }}
                        />
                      </div>
                      {referenceFiles.length > 0 && (
                        <ul className="cfg-file-list">
                          {referenceFiles.map((f, i) => (
                            <li key={`${f.file_name}-${i}`} className="cfg-file-item">
                              <i className={`fa-regular ${FileKit.iconFor(f.file_ext)}`} style={{ color: 'var(--primary)' }} />
                              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
                                {f.file_name}
                              </span>
                              <small style={{ color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                                {FileKit.fmtSize(f.file_size)}
                              </small>
                              <a
                                href={f.file_data}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="icon-btn"
                                style={{ width: 32, height: 32 }}
                                title="Aperçu / Télécharger"
                              >
                                <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: '.75rem' }} />
                              </a>
                              <button
                                type="button"
                                className="icon-btn"
                                style={{ width: 32, height: 32 }}
                                aria-label="Retirer ce fichier"
                                onClick={() => setReferenceFiles(prev => prev.filter((_, idx) => idx !== i))}
                              >
                                <i className="fa-solid fa-xmark" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" htmlFor="cfg-instructions">
                        Informations complémentaires et consignes particulières{' '}
                        {hasAnyQuestionnaireAnswers ? '(facultatif)' : '*'}
                      </label>
                      <textarea
                        className="form-textarea"
                        id="cfg-instructions"
                        required={!hasAnyQuestionnaireAnswers}
                        style={{ minHeight: 150 }}
                        value={instructions}
                        onChange={e => setInstructions(e.target.value)}
                        placeholder="Ajoutez ici toute consigne spécifique non prévue dans le formulaire : préférences de ton, normes institutionnelles, contraintes particulières…"
                      />
                    </div>
                  </fieldset>
                )}

                {/* ÉTAPE 4 */}
                {step === 4 && selectedDocType && pricing && (
                  <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
                    {fedaConfig && !fedaConfig.configured && (
                      <div
                        role="alert"
                        style={{
                          background: '#fffbeb',
                          border: '1px solid #fde68a',
                          color: '#92400e',
                          borderRadius: 10,
                          padding: '12px 14px',
                          fontSize: '.86rem',
                          marginBottom: 18
                        }}
                      >
                        <i className="fa-solid fa-triangle-exclamation" /> La passerelle FedaPay attend la configuration de la clé secrète serveur (<code>FEDAPAY_SECRET_KEY</code> dans <code>.env</code>) pour ouvrir le paiement.
                      </div>
                    )}

                    {payError && (
                      <div
                        role="alert"
                        style={{
                          background: '#fef2f2',
                          border: '1px solid #fecaca',
                          color: '#b91c1c',
                          borderRadius: 10,
                          padding: '12px 14px',
                          fontSize: '.86rem',
                          marginBottom: 18
                        }}
                      >
                        <i className="fa-solid fa-circle-exclamation" /> {payError}
                      </div>
                    )}

                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label" htmlFor="cfg-name">
                          Nom complet *
                        </label>
                        <input className="form-input" id="cfg-name" required value={name} onChange={e => setName(e.target.value)} />
                      </div>
                      <div className="form-group">
                        <label className="form-label" htmlFor="cfg-email">
                          Email *
                        </label>
                        <input className="form-input" type="email" id="cfg-email" required value={email} onChange={e => setEmail(e.target.value)} />
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label" htmlFor="cfg-phone">
                          Téléphone / WhatsApp *
                        </label>
                        <input
                          className="form-input"
                          type="tel"
                          id="cfg-phone"
                          placeholder="+229 …"
                          required
                          value={phone}
                          onChange={e => setPhone(e.target.value)}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label" htmlFor="cfg-city">
                          Ville de résidence
                        </label>
                        <input
                          className="form-input"
                          id="cfg-city"
                          placeholder="Ex : Cotonou, Abomey-Calavi, Abidjan…"
                          value={city}
                          onChange={e => setCity(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label className="form-label">Moyen de contact préféré</label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {CONTACT_CHANNEL_OPTIONS.map(ch => {
                          const active = preferredContact === ch;
                          return (
                            <button
                              key={ch}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setPreferredContact(ch)}
                              style={{
                                border: `1.5px solid ${active ? 'var(--primary)' : '#cbd5e1'}`,
                                background: active ? '#eff6ff' : '#ffffff',
                                color: active ? 'var(--primary-dark)' : '#1e293b',
                                borderRadius: 10,
                                padding: '8px 14px',
                                fontSize: '.84rem',
                                fontWeight: active ? 700 : 600,
                                cursor: 'pointer'
                              }}
                            >
                              {ch}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="form-group">
                      <label className="form-label">Moyen de paiement FedaPay *</label>
                      <div className="pay-methods">
                        {PAY_METHODS.map(pm => (
                          <div
                            key={pm.id}
                            className={`pay-method ${selectedPM === pm.id ? 'selected' : ''}`}
                            onClick={() => setSelectedPM(pm.id)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedPM(pm.id);
                              }
                            }}
                          >
                            <span className="pm-icon" style={{ background: pm.bg }}>
                              <i className={pm.icon} />
                            </span>
                            <span>
                              <b>{pm.id}</b>
                              <br />
                              <small style={{ color: 'var(--text-muted)' }}>{pm.sub}</small>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="cfg-recap-well">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                        <h3 style={{ margin: 0 }}>
                          <i className="fa-solid fa-clipboard-check" style={{ color: 'var(--primary)' }} /> Récapitulatif de votre commande
                        </h3>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => goStep(2)}>
                          Modifier les détails
                        </button>
                      </div>

                      <div className="summary-line">
                        <span>Prestation</span>
                        <b>{selectedDocType.name}</b>
                      </div>
                      {showSubjectField && (
                        <div className="summary-line">
                          <span>{activeDocConfig?.subjectLabel || 'Sujet'}</span>
                          <b style={{ textAlign: 'right', maxWidth: '62%' }}>{subject}</b>
                        </div>
                      )}
                      {showPageCount && (
                        <div className="summary-line">
                          <span>Pages</span>
                          <b>{pages}</b>
                        </div>
                      )}
                      {(showLevelSelector || showLanguageSelector) && (
                        <div className="summary-line">
                          <span>
                            {showLevelSelector ? 'Niveau / ' : ''}
                            Langue
                          </span>
                          <b>
                            {showLevelSelector ? `${level}${level === 'Scolaire' ? ` (${schoolClass})` : ''} · ` : ''}
                            {language}
                          </b>
                        </div>
                      )}
                      <div className="summary-line">
                        <span>Délai</span>
                        <b>{formatDeadlineLabel(selectedDocType, activeDeadline)}</b>
                      </div>
                      {activeDocConfig && activeDocConfig.formats.length > 0 && (
                        <div className="summary-line">
                          <span>Format</span>
                          <b>{format}</b>
                        </div>
                      )}

                      {sectionsSnapshot.map(sec => (
                        <div
                          key={sec.sectionId}
                          style={{
                            marginTop: 10,
                            paddingTop: 10,
                            borderTop: '1px dashed #cbd5e1'
                          }}
                        >
                          <div style={{ fontSize: '.78rem', fontWeight: 800, color: '#0369a1', marginBottom: 4 }}>
                            {sec.title}
                          </div>
                          {sec.items.map(it => (
                            <div key={it.fieldId} className="summary-line" style={{ fontSize: '.83rem' }}>
                              <span style={{ maxWidth: '46%' }}>{it.label}</span>
                              <b style={{ textAlign: 'right', maxWidth: '52%', wordBreak: 'break-word' }}>{it.displayValue}</b>
                            </div>
                          ))}
                        </div>
                      ))}

                      {extras.length > 0 && (
                        <div className="summary-line" style={{ marginTop: 8 }}>
                          <span>Options complémentaires</span>
                          <b style={{ textAlign: 'right', maxWidth: '58%' }}>{extras.join(', ')}</b>
                        </div>
                      )}

                      {pricing.appliedRules.length > 0 && (
                        <div className="summary-line">
                          <span>Majorations spécifiques</span>
                          <b style={{ textAlign: 'right', maxWidth: '58%' }}>
                            {pricing.appliedRules.map(r => `${r.label} (+${fmtPrice(r.amount)})`).join(', ')}
                          </b>
                        </div>
                      )}

                      <div className="summary-line" style={{ marginTop: 6 }}>
                        <span>
                          Fichiers joints{' '}
                          <button
                            type="button"
                            onClick={() => goStep(3)}
                            style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontSize: '.76rem', fontWeight: 700, padding: 0, marginLeft: 4 }}
                          >
                            (modifier)
                          </button>
                        </span>
                        <b style={{ textAlign: 'right', maxWidth: '60%' }}>
                          {referenceFiles.length > 0
                            ? `${referenceFiles.length} fichier(s) : ${referenceFiles.map(f => f.file_name).join(', ')}`
                            : 'Aucun fichier joint'}
                        </b>
                      </div>

                      {instructions.trim() && (
                        <div className="summary-line">
                          <span>Consignes complémentaires</span>
                          <b style={{ textAlign: 'right', maxWidth: '60%', fontWeight: 500 }}>{instructions.trim()}</b>
                        </div>
                      )}

                      <div className="summary-total">
                        <span>{activeDocConfig?.indicativeQuote ? 'Estimation à régler' : 'Montant à payer'}</span>
                        <span>{fmtPrice(pricing.total)}</span>
                      </div>
                    </div>

                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 10,
                        marginTop: 14,
                        padding: '10px 12px',
                        borderRadius: 10,
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        fontSize: '.82rem',
                        color: '#334155',
                        cursor: 'pointer'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={consent}
                        onChange={e => setConsent(e.target.checked)}
                        style={{ marginTop: 3, accentColor: 'var(--primary)' }}
                      />
                      <span>
                        J&apos;accepte le traitement confidentiel de mes données et pièces jointes dans le cadre de ma commande sur mesure, et je confirme l&apos;exactitude des informations fournies. *
                      </span>
                    </label>

                    <p style={{ fontSize: '.82rem', color: 'var(--text-muted)', marginTop: 12, marginBottom: 0 }}>
                      <i className="fa-solid fa-shield-halved" style={{ color: '#10b981' }} /> Le règlement via FedaPay est requis pour valider et transmettre immédiatement votre commande sur mesure à nos rédacteurs.
                    </p>
                  </fieldset>
                )}

                <div className="cfg-form-nav">
                  {step > 1 ? (
                    <button type="button" className="btn btn-outline" disabled={submitting} onClick={() => goStep(step - 1)}>
                      <i className="fa-solid fa-arrow-left" /> Précédent
                    </button>
                  ) : (
                    <span />
                  )}
                  {step < 4 ? (
                    <button key="cfg-next" type="button" className="btn btn-primary" disabled={uploadingFiles} onClick={handleNext}>
                      Continuer <i className="fa-solid fa-arrow-right" />
                    </button>
                  ) : (
                    <button key="cfg-submit" type="submit" className="btn btn-accent" disabled={submitting}>
                      {submitting ? (
                        <>
                          <i className="fa-solid fa-spinner fa-spin" /> Connexion à FedaPay…
                        </>
                      ) : (
                        <>
                          <i className="fa-solid fa-lock" /> Payer {pricing ? fmtPrice(pricing.total) : ''} et envoyer
                        </>
                      )}
                    </button>
                  )}
                </div>
              </form>

              {/* Récapitulatif prix desktop */}
              <aside className="cfg-summary-card" aria-label="Devis instantané">
                <div className="cfg-summary-head">
                  <div>
                    <h3>
                      <i className="fa-solid fa-calculator" style={{ color: 'var(--primary)' }} /> Tarif sur mesure
                    </h3>
                    <p>Calcul automatique en temps réel.</p>
                  </div>
                </div>
                <div>{renderSummaryLines()}</div>
                <div className="cfg-summary-total-box">
                  <span>{activeDocConfig?.indicativeQuote ? 'Total indicatif' : 'Total à régler'}</span>
                  <strong>{pricing ? fmtPrice(pricing.total) : '—'}</strong>
                </div>
                {activeDocConfig?.indicativeQuote && (
                  <p style={{ fontSize: '.76rem', color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '7px 10px', marginTop: 8, marginBottom: 0 }}>
                    Devis indicatif ajusté si nécessaire après analyse des éléments fournis.
                  </p>
                )}
                <p className="cfg-summary-note">
                  <i className="fa-solid fa-shield-halved" style={{ color: '#10b981', marginTop: 2 }} />
                  <span>Le paiement sécurisé FedaPay déclenche immédiatement la prise en charge de votre document.</span>
                </p>
              </aside>
            </div>

            {/* Suivi étape par étape */}
            <section className="cfg-process-section">
              <div className="section-head" style={{ marginBottom: 30 }}>
                <span className="kicker">Transparence</span>
                <h2>Suivez votre commande étape par étape</h2>
                <p>Une fois votre paiement confirmé, suivez l&apos;avancement de la rédaction en direct depuis votre espace client.</p>
              </div>
              <div className="cfg-process-grid">
                {PROCESS_STEPS.map(item => (
                  <article
                    key={item.n}
                    className={`cfg-process-card ${item.state === 'done' ? 'is-done' : item.state === 'current' ? 'is-current' : ''}`}
                  >
                    <span className="cfg-process-num">{item.n}</span>
                    <h3>{item.title}</h3>
                    <p>{item.desc}</p>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      {/* Mobile sticky quote bar */}
      {session && (
        <div className="cfg-mobile-bar" role="region" aria-label="Résumé du devis">
          {mobileBreakdownOpen && (
            <div className="cfg-mobile-sheet">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong style={{ fontSize: '.9rem', color: 'var(--primary-dark)' }}>Détail du tarif sur mesure</strong>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 32, height: 32 }}
                  aria-label="Fermer le détail"
                  onClick={() => setMobileBreakdownOpen(false)}
                >
                  <i className="fa-solid fa-xmark" />
                </button>
              </div>
              {renderSummaryLines()}
            </div>
          )}
          <div className="cfg-mobile-bar-row">
            <button
              type="button"
              onClick={() => setMobileBreakdownOpen(v => !v)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                background: 'none',
                border: 'none',
                padding: 0,
                textAlign: 'left'
              }}
            >
              <div className="cfg-mobile-bar-price">
                <small>Total · Étape {step}/4</small>
                <strong>{pricing ? fmtPrice(pricing.total) : 'Choisir un type'}</strong>
              </div>
              <i
                className={`fa-solid fa-chevron-${mobileBreakdownOpen ? 'down' : 'up'}`}
                style={{ color: 'var(--text-muted)', fontSize: '.82rem' }}
              />
            </button>
            {step < 4 ? (
              <button type="button" className="btn btn-primary btn-sm" style={{ minHeight: 42 }} disabled={uploadingFiles} onClick={handleNext}>
                Continuer <i className="fa-solid fa-arrow-right" />
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-accent btn-sm"
                style={{ minHeight: 42 }}
                disabled={submitting}
                onClick={e => handleSubmit(e as unknown as React.FormEvent)}
              >
                <i className="fa-solid fa-lock" /> {submitting ? 'FedaPay…' : `Payer ${pricing ? fmtPrice(pricing.total) : ''}`}
              </button>
            )}
          </div>
        </div>
      )}
    </Layout>
  );
}

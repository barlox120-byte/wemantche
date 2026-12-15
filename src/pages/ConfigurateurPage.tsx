import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { API, fmtPrice, Store } from '../lib/api';
import { Auth } from '../lib/auth';
import { parseDocTypeConfigsMap, resolveDocTypeConfig } from '../lib/customConfig';
import { calculateConfiguratorQuote } from '../lib/metrics';
import { CUSTOM_EXTRAS_CATALOG, SITE_DEADLINES, SITE_DOC_TYPES } from '../data/configuratorData';
import type { Deadline, DocType, SettingItem } from '../types';

const CUSTOM_DRAFT_KEY = 'wm_custom_draft';

const PAY_METHODS = [
  { id: 'Mobile Money', sub: 'MTN, Moov, Celtiis, Wave', icon: 'fa-solid fa-mobile-screen', bg: 'linear-gradient(135deg,#f59e0b,#f97316)' },
  { id: 'Fedapay', sub: 'Portefeuille & paiement local', icon: 'fa-solid fa-wallet', bg: 'linear-gradient(135deg,#059669,#10b981)' },
  { id: 'Carte bancaire', sub: 'Visa, Mastercard', icon: 'fa-regular fa-credit-card', bg: 'linear-gradient(135deg,#1b64b0,#0e1743)' }
];

const STEPS_META = [
  { n: 1, short: 'Document', label: 'Type de document', sub: 'Sélectionnez le format de votre projet académique ou professionnel.' },
  { n: 2, short: 'Détails', label: 'Détails & options', sub: 'Précisez le sujet, la volumétrie, le délai et les options souhaitées.' },
  { n: 3, short: 'Consignes', label: 'Fichiers & consignes', sub: 'Ajoutez vos documents de référence et décrivez vos attentes.' },
  { n: 4, short: 'Paiement', label: 'Paiement & envoi', sub: 'Vérifiez le récapitulatif et réglez via FedaPay pour transmettre votre commande.' }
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
    desc: 'Notre équipe valide vos consignes et confie le projet au rédacteur adapté.',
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
    desc: 'Téléchargement direct depuis votre espace client et envoi par email.',
    state: 'pending'
  }
];

const DEFAULT_DEADLINE_IDX = Math.max(
  0,
  SITE_DEADLINES.findIndex(d => !(d.fee_percent > 0) && !(d.fee_fixed > 0))
);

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
  instructions?: string;
  name?: string;
  email?: string;
  phone?: string;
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
  const [deadlines, setDeadlines] = useState<Deadline[]>(SITE_DEADLINES);
  const [settings, setSettings] = useState<SettingItem[]>([]);
  const [step, setStep] = useState(() =>
    initialDraft?.docTypeId && initialDraft?.subject && initialDraft?.instructions ? 4 : 1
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

  const [files, setFiles] = useState<{ name: string; size: number }[]>([]);
  const [dragging, setDragging] = useState(false);
  const [instructions, setInstructions] = useState(initialDraft?.instructions || '');

  const session = Auth.session();
  const profile = Store.get<{ name?: string; email?: string; phone?: string }>('profile', {});
  const [name, setName] = useState(initialDraft?.name || session?.name || profile.name || '');
  const [email, setEmail] = useState(initialDraft?.email || session?.email || profile.email || '');
  const [phone, setPhone] = useState(initialDraft?.phone || profile.phone || '');
  const [selectedPM, setSelectedPM] = useState(initialDraft?.paymentMethod || 'Mobile Money');
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState('');
  const [fedaConfig, setFedaConfig] = useState<{ configured: boolean; mode: 'sandbox' | 'live' } | null>(null);
  const [mobileBreakdownOpen, setMobileBreakdownOpen] = useState(false);

  useEffect(() => {
    document.title = 'Commande sur mesure — WEMANTCHE REDACTION';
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
      const activeDeadlines = (dlRes.data || [])
        .filter(d => !d.deleted && d.active !== false)
        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      if (activeDeadlines.length) {
        setDeadlines(activeDeadlines);
        if (initialDraft?.deadlineId) {
          const draftIdx = activeDeadlines.findIndex(d => d.id === initialDraft.deadlineId);
          if (draftIdx >= 0) {
            setDeadlineIdx(draftIdx);
            return;
          }
        }
        const stdIdx = activeDeadlines.findIndex(d => !(d.fee_percent > 0) && !(d.fee_fixed > 0));
        setDeadlineIdx(stdIdx >= 0 ? stdIdx : activeDeadlines.length - 1);
      }
    };

    const applySettings = (stRes: { data: SettingItem[] }) => {
      if (cancelled) return;
      setSettings((stRes.data || []).filter(s => !s.deleted));
    };

    Promise.all([
      API.list<DocType>('doc_types', { limit: 2000 }, { onRevalidate: applyDocTypes }),
      API.list<Deadline>('deadlines', { limit: 2000 }, { onRevalidate: applyDeadlines }),
      API.list<SettingItem>('settings', { limit: 2000 }, { onRevalidate: applySettings })
    ])
      .then(([dtRes, dlRes, stRes]) => {
        applyDocTypes(dtRes);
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

  const docTypeConfigsMap = useMemo(() => parseDocTypeConfigsMap(settings), [settings]);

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
    setSelectedDocType(dt);
    const min = Math.max(1, dt.min_pages || 1);
    const max = Math.max(min, dt.max_pages || 150);
    setPages(p => Math.min(max, Math.max(min, p || min)));
  };

  const activeDeadline = deadlines[deadlineIdx] || { id: '', label: '—', fee_percent: 0, fee_fixed: 0 };

  const activeExtrasCatalog = activeDocConfig ? activeDocConfig.extras : CUSTOM_EXTRAS_CATALOG;

  const pricing = useMemo(
    () => calculateConfiguratorQuote(selectedDocType, pages, activeDeadline, extras, activeExtrasCatalog),
    [selectedDocType, pages, activeDeadline, extras, activeExtrasCatalog]
  );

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
      if (!subject.trim()) {
        toast('Veuillez indiquer le sujet du document.', 'error');
        return;
      }
      if (activeDocConfig) {
        const missingReq = activeDocConfig.details.find(
          field => field.required && !String(detailValues[field.id] || '').trim()
        );
        if (missingReq) {
          toast(`Veuillez renseigner « ${missingReq.label} ».`, 'error');
          return;
        }
      }
    }
    if (step === 3 && !instructions.trim()) {
      toast('Veuillez décrire vos consignes.', 'error');
      return;
    }
    goStep(step + 1);
  };

  const addFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const added: { name: string; size: number }[] = [];
    for (const f of Array.from(fileList)) {
      if (f.size > 10 * 1024 * 1024) {
        toast(`« ${f.name} » dépasse 10 Mo.`, 'error');
        continue;
      }
      added.push({ name: f.name, size: f.size });
    }
    if (added.length) setFiles(prev => [...prev, ...added]);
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

    setPayError('');
    setSubmitting(true);

    const filledDetails = (activeDocConfig?.details || [])
      .map(field => {
        const val = String(detailValues[field.id] || '').trim();
        return val ? { id: field.id, label: field.label, value: val } : null;
      })
      .filter((x): x is { id: string; label: string; value: string } => Boolean(x));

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
          instructions: instructions.trim(),
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          paymentMethod: selectedPM
        })
      );
    } catch {
      // ignore storage errors
    }

    const detailsHeader = filledDetails.length
      ? `[Détails du document]\n${filledDetails.map(d => `- ${d.label} : ${d.value}`).join('\n')}\n\n`
      : '';
    const fullInstructions =
      detailsHeader +
      instructions.trim() +
      (files.length ? `\n\n[Fichiers joints : ${files.map(f => f.name).join(', ')}]` : '');

    try {
      const res = await fetch('/api/fedapay/create-custom-transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: name.trim(),
          customer_email: email.trim(),
          phone: phone.trim(),
          doc_type_id: selectedDocType.id,
          deadline_id: activeDeadline.id || '',
          pages,
          level: level + (level === 'Scolaire' ? ` (${schoolClass})` : ''),
          language,
          format,
          subject: subject.trim(),
          instructions: fullInstructions,
          extras,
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

      Store.set('profile', { ...profile, name: name.trim(), email: email.trim(), phone: phone.trim() });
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
        <div className="summary-line">
          <span>Pages</span>
          <b>{pages} pages</b>
        </div>
        <div className="summary-line">
          <span>Niveau</span>
          <b>
            {level}
            {level === 'Scolaire' ? ` · ${schoolClass}` : ''}
          </b>
        </div>
        <div className="summary-line">
          <span>Langue</span>
          <b>{language}</b>
        </div>
        <div className="summary-line">
          <span>Délai</span>
          <b>{activeDeadline.label}</b>
        </div>
        <div className="summary-line">
          <span>Base document</span>
          <b>{fmtPrice(pricing.base)}</b>
        </div>
        {pricing.pagesFee > 0 && (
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
          <p>Configurez votre projet en 4 étapes, obtenez le tarif exact et réglez via FedaPay pour lancer la rédaction.</p>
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
                        <div>
                          <div className="cfg-tile-title">{d.name}</div>
                          {d.page_threshold > 0 && (
                            <span className="cfg-tile-sub">jusqu&apos;à {d.page_threshold} pages incluses</span>
                          )}
                        </div>
                        <div className="cfg-tile-price">
                          {new Intl.NumberFormat('fr-FR').format(d.fixed_price)} FCFA
                        </div>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {/* ÉTAPE 2 */}
            {step === 2 && (
              <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="cfg-subject">
                    Sujet / Thème du document *
                  </label>
                  <input
                    className="form-input"
                    id="cfg-subject"
                    placeholder="Ex : L'impact du e-commerce sur les PME de Cotonou"
                    value={subject}
                    onChange={e => setSubject(e.target.value)}
                    required
                  />
                </div>

                {(activeDocConfig ? activeDocConfig.levels.length > 0 || activeDocConfig.languages.length > 0 : true) && (
                  <div className="form-row">
                    {(!activeDocConfig || activeDocConfig.levels.length > 0) && (
                      <div className="form-group">
                        <label className="form-label" htmlFor="cfg-level">
                          Niveau académique
                        </label>
                        <select className="form-select" id="cfg-level" value={level} onChange={e => setLevel(e.target.value)}>
                          {(activeDocConfig ? activeDocConfig.levels : ['Scolaire', 'Licence', 'Master', 'Doctorat', 'Professionnel']).map(lv => (
                            <option key={lv} value={lv}>
                              {lv}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {(!activeDocConfig || activeDocConfig.languages.length > 0) && (
                      <div className="form-group">
                        <label className="form-label" htmlFor="cfg-language">
                          Langue de rédaction
                        </label>
                        <select className="form-select" id="cfg-language" value={language} onChange={e => setLanguage(e.target.value)}>
                          {(activeDocConfig ? activeDocConfig.languages : ['Français', 'Anglais', 'Bilingue']).map(lg => (
                            <option key={lg} value={lg}>
                              {lg}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {level === 'Scolaire' && (!activeDocConfig || activeDocConfig.levels.includes('Scolaire')) && (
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

                {activeDocConfig && activeDocConfig.details.length > 0 && (
                  <div className="form-group" style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14 }}>
                    <div style={{ fontSize: '.86rem', fontWeight: 700, color: '#0f172a', marginBottom: 10 }}>
                      <i className="fa-solid fa-sliders" style={{ color: 'var(--primary)' }} /> Détails spécifiques — {selectedDocType?.name}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                      {activeDocConfig.details.map(field => {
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
                      {selectedDocType && selectedDocType.page_threshold > 0 ? (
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

                <div className="form-group">
                  <label className="form-label">Délai de livraison souhaité</label>
                  <div className="cfg-choice-grid">
                    {deadlines.map((d, i) => {
                      const parts: string[] = [];
                      if (d.fee_percent > 0) parts.push(`+${d.fee_percent} %`);
                      if (d.fee_fixed > 0) parts.push(`+${new Intl.NumberFormat('fr-FR').format(d.fee_fixed)} F`);
                      const icon = d.icon || 'fa-regular fa-clock';
                      const iconClass = icon.includes('fa-regular') || icon.includes('fa-solid') ? icon : `fa-solid ${icon}`;
                      const selected = deadlineIdx === i;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          className={`cfg-tile ${selected ? 'is-selected' : ''}`}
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
                          <div className="cfg-tile-title">{d.label}</div>
                          <div className="cfg-tile-price">{parts.length ? parts.join(' ') : 'Tarif standard'}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(!activeDocConfig || activeDocConfig.formats.length > 0) && (
                  <div className="form-group">
                    <label className="form-label" htmlFor="cfg-format">
                      Format de livraison
                    </label>
                    <select className="form-select" id="cfg-format" value={format} onChange={e => setFormat(e.target.value)}>
                      {(activeDocConfig ? activeDocConfig.formats : ['PDF + Word', 'PDF uniquement', 'Word uniquement', 'PDF + Word + PowerPoint', 'PDF + Word + Excel']).map(fm => (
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
                <div className="form-group">
                  <label className="form-label">Documents de référence (facultatif)</label>
                  <div
                    className={`upload-zone ${dragging ? 'dragover' : ''}`}
                    tabIndex={0}
                    role="button"
                    aria-label="Déposer des fichiers"
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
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
                    <i className="fa-solid fa-cloud-arrow-up" style={{ fontSize: '2rem', display: 'block', marginBottom: 10, color: 'var(--primary)' }} />
                    Glissez vos fichiers ici ou <b style={{ color: 'var(--primary)' }}>cliquez pour parcourir</b>
                    <br />
                    <small>PDF, Word, images — 10 Mo max par fichier</small>
                    <input
                      ref={fileInputRef}
                      type="file"
                      hidden
                      multiple
                      accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                      onChange={e => addFiles(e.target.files)}
                    />
                  </div>
                  {files.length > 0 && (
                    <ul className="cfg-file-list">
                      {files.map((f, i) => (
                        <li key={i} className="cfg-file-item">
                          <i className="fa-regular fa-file" style={{ color: 'var(--primary)' }} />
                          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
                            {f.name}
                          </span>
                          <small style={{ color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                            {(f.size / 1024).toFixed(0)} Ko
                          </small>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 32, height: 32 }}
                            aria-label="Retirer ce fichier"
                            onClick={() => setFiles(prev => prev.filter((_, idx) => idx !== i))}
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
                    Consignes détaillées *
                  </label>
                  <textarea
                    className="form-textarea"
                    id="cfg-instructions"
                    required
                    style={{ minHeight: 160 }}
                    value={instructions}
                    onChange={e => setInstructions(e.target.value)}
                    placeholder="Décrivez précisément vos attentes : plan souhaité, normes de citation (APA, ISO…), exigences de votre établissement, contexte, etc."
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
                <div className="form-group">
                  <label className="form-label" htmlFor="cfg-phone">
                    Téléphone / WhatsApp (Mobile Money) *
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
                  <h3>
                    <i className="fa-solid fa-clipboard-check" style={{ color: 'var(--primary)' }} /> Récapitulatif de votre commande
                  </h3>
                  <div className="summary-line">
                    <span>Type</span>
                    <b>{selectedDocType.name}</b>
                  </div>
                  <div className="summary-line">
                    <span>Sujet</span>
                    <b style={{ textAlign: 'right', maxWidth: '62%' }}>{subject}</b>
                  </div>
                  <div className="summary-line">
                    <span>Pages</span>
                    <b>{pages}</b>
                  </div>
                  <div className="summary-line">
                    <span>Niveau / Langue</span>
                    <b>
                      {level}
                      {level === 'Scolaire' ? ` (${schoolClass})` : ''} · {language}
                    </b>
                  </div>
                  <div className="summary-line">
                    <span>Délai</span>
                    <b>{activeDeadline.label}</b>
                  </div>
                  <div className="summary-line">
                    <span>Format</span>
                    <b>{format}</b>
                  </div>
                  {(activeDocConfig?.details || [])
                    .filter(f => String(detailValues[f.id] || '').trim())
                    .map(f => (
                      <div key={f.id} className="summary-line">
                        <span>{f.label}</span>
                        <b style={{ textAlign: 'right', maxWidth: '62%' }}>{detailValues[f.id]}</b>
                      </div>
                    ))}
                  {extras.length > 0 && (
                    <div className="summary-line">
                      <span>Options</span>
                      <b style={{ textAlign: 'right' }}>{extras.join(', ')}</b>
                    </div>
                  )}
                  {files.length > 0 && (
                    <div className="summary-line">
                      <span>Fichiers joints</span>
                      <b>{files.length}</b>
                    </div>
                  )}
                  <div className="summary-total">
                    <span>Montant à payer</span>
                    <span>{fmtPrice(pricing.total)}</span>
                  </div>
                </div>

                <p style={{ fontSize: '.82rem', color: 'var(--text-muted)', marginTop: 14, marginBottom: 0 }}>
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
                <button key="cfg-next" type="button" className="btn btn-primary" onClick={handleNext}>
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
              <span>Total à régler</span>
              <strong>{pricing ? fmtPrice(pricing.total) : '—'}</strong>
            </div>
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
            <button type="button" className="btn btn-primary btn-sm" style={{ minHeight: 42 }} onClick={handleNext}>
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

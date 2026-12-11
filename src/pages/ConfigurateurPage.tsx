import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { API, fmtPrice, Store } from '../lib/api';
import type { Deadline, DocType } from '../types';

const FALLBACK_TYPES: DocType[] = [
  { id: 'dt-expose', name: 'Exposé', icon: 'fa-chalkboard-user', fixed_price: 10000, page_threshold: 15, extra_page_fee: 500, min_pages: 1, max_pages: 30, sort_order: 1, active: true },
  { id: 'dt-memoire', name: 'Mémoire', icon: 'fa-graduation-cap', fixed_price: 80000, page_threshold: 0, extra_page_fee: 0, min_pages: 30, max_pages: 200, sort_order: 2, active: true },
  { id: 'dt-cv', name: 'CV', icon: 'fa-id-card', fixed_price: 5000, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 4, sort_order: 3, active: true },
  { id: 'dt-autre', name: 'Autre', icon: 'fa-file-circle-question', fixed_price: 20000, page_threshold: 0, extra_page_fee: 0, min_pages: 1, max_pages: 150, sort_order: 4, active: true }
];

const FALLBACK_DEADLINES: Deadline[] = [
  { id: 'dl-24h', label: '24 heures', icon: 'fa-bolt', fee_percent: 60, fee_fixed: 0, sort_order: 3, active: true },
  { id: 'dl-72h', label: '72 heures', icon: 'fa-gauge-high', fee_percent: 30, fee_fixed: 0, sort_order: 5, active: true },
  { id: 'dl-7j', label: '7 jours', icon: 'fa-regular fa-clock', fee_percent: 10, fee_fixed: 0, sort_order: 7, active: true },
  { id: 'dl-10j', label: '10 jours', icon: 'fa-regular fa-calendar', fee_percent: 0, fee_fixed: 0, sort_order: 8, active: true }
];

const EXTRAS_LIST = [
  { key: 'stats', label: 'Analyse statistique', price: 15000, icon: 'fa-chart-column' },
  { key: 'ppt', label: 'Présentation PowerPoint', price: 8000, icon: 'fa-display' },
  { key: 'plagiat', label: 'Rapport anti-plagiat', price: 5000, icon: 'fa-shield-halved' },
  { key: 'design', label: 'Mise en page premium', price: 7000, icon: 'fa-palette' }
];

export default function ConfigurateurPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedTypeId = searchParams.get('type');
  const { toast } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [docTypes, setDocTypes] = useState<DocType[]>([]);
  const [deadlines, setDeadlines] = useState<Deadline[]>([]);
  const [step, setStep] = useState(1);
  const [selectedDocType, setSelectedDocType] = useState<DocType | null>(null);

  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState('Licence');
  const [schoolClass, setSchoolClass] = useState('6ème');
  const [language, setLanguage] = useState('Français');
  const [pages, setPages] = useState(30);
  const [deadlineIdx, setDeadlineIdx] = useState(0);
  const [format, setFormat] = useState('PDF + Word');
  const [extras, setExtras] = useState<string[]>([]);

  const [files, setFiles] = useState<{ name: string; size: number }[]>([]);
  const [dragging, setDragging] = useState(false);
  const [instructions, setInstructions] = useState('');

  const profile = Store.get<{ name?: string; email?: string; phone?: string }>('profile', {});
  const [name, setName] = useState(profile.name || '');
  const [email, setEmail] = useState(profile.email || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Commande sur mesure — WEMANTCHE REDACTION';
    Promise.all([API.list<DocType>('doc_types', { limit: 100 }), API.list<Deadline>('deadlines', { limit: 100 })])
      .then(([dtRes, dlRes]) => {
        const dts = (dtRes.data || []).filter(d => d.active && !d.deleted).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
        const dls = (dlRes.data || []).filter(d => d.active && !d.deleted).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
        const resolvedDts = dts.length ? dts : FALLBACK_TYPES;
        setDocTypes(resolvedDts);
        if (requestedTypeId) {
          const matched = resolvedDts.find(d => d.id === requestedTypeId);
          if (matched) {
            setSelectedDocType(matched);
            const min = Math.max(1, matched.min_pages || 1);
            const max = Math.max(min, matched.max_pages || 150);
            setPages(p => Math.min(max, Math.max(min, matched.page_threshold || min)));
          }
        }
        const finalDls = dls.length ? dls : FALLBACK_DEADLINES;
        setDeadlines(finalDls);
        const defIdx = Math.max(0, finalDls.findIndex(d => !(d.fee_percent > 0) && !(d.fee_fixed > 0)));
        setDeadlineIdx(defIdx);
      })
      .catch(() => {
        setDocTypes(FALLBACK_TYPES);
        setDeadlines(FALLBACK_DEADLINES);
      });
  }, [requestedTypeId]);

  const selectDocType = (dt: DocType) => {
    setSelectedDocType(dt);
    const min = Math.max(1, dt.min_pages || 1);
    const max = Math.max(min, dt.max_pages || 150);
    setPages(p => Math.min(max, Math.max(min, p || min)));
  };

  const activeDeadline = deadlines[deadlineIdx] || { label: '—', fee_percent: 0, fee_fixed: 0 };

  const pricing = useMemo(() => {
    if (!selectedDocType) return null;
    const base = selectedDocType.fixed_price;
    let pagesFee = 0;
    if (selectedDocType.page_threshold > 0 && pages > selectedDocType.page_threshold) {
      pagesFee = (pages - selectedDocType.page_threshold) * (selectedDocType.extra_page_fee || 0);
    }
    const deadlineFee = Math.round((base + pagesFee) * ((activeDeadline.fee_percent || 0) / 100)) + (activeDeadline.fee_fixed || 0);
    const extrasFee = EXTRAS_LIST.filter(e => extras.includes(e.label)).reduce((s, e) => s + e.price, 0);
    const total = Math.round((base + pagesFee + deadlineFee + extrasFee) / 500) * 500;
    return {
      base,
      pagesFee,
      deadlineFee,
      extrasFee,
      total
    };
  }, [selectedDocType, pages, activeDeadline, extras]);

  const goStep = (n: number) => {
    setStep(Math.min(4, Math.max(1, n)));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNext = () => {
    if (step === 1 && !selectedDocType) {
      toast('Veuillez choisir un type de document.', 'error');
      return;
    }
    if (step === 2 && !subject.trim()) {
      toast('Veuillez indiquer le sujet du document.', 'error');
      return;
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
    if (!selectedDocType || !pricing) return;
    if (!name.trim() || !email.trim() || !phone.trim()) {
      toast('Veuillez remplir tous les champs obligatoires.', 'error');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      toast('Adresse email invalide.', 'error');
      return;
    }
    setSubmitting(true);
    const orderNumber = `WM-SM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    try {
      await API.create('custom_orders', {
        order_number: orderNumber,
        customer_name: name.trim(),
        customer_email: email.trim(),
        phone: phone.trim(),
        doc_type: selectedDocType.name,
        subject: subject.trim(),
        level: level + (level === 'Scolaire' ? ` (${schoolClass})` : ''),
        language,
        pages,
        deadline: activeDeadline.label,
        format,
        options: extras,
        instructions:
          instructions.trim() + (files.length ? `\n\n[Fichiers joints : ${files.map(f => f.name).join(', ')}]` : ''),
        estimated_price: pricing.total,
        status: 'reçue',
        assigned_to: ''
      });
      Store.set('profile', { ...profile, name: name.trim(), email: email.trim(), phone: phone.trim() });
      navigate(`/confirmation?type=custom&num=${encodeURIComponent(orderNumber)}&total=${pricing.total}`);
    } catch {
      toast("Erreur lors de l'envoi. Veuillez réessayer.", 'error');
      setSubmitting(false);
    }
  };

  const minPages = Math.max(1, selectedDocType?.min_pages || 1);
  const maxPages = Math.max(minPages, selectedDocType?.max_pages || 150);

  return (
    <Layout>
      <section className="page-header">
        <div className="container">
          <div className="breadcrumb">
            <Link to="/">Accueil</Link> / Commande sur mesure
          </div>
          <span className="contact-eyebrow">Rédaction personnalisée</span>
          <h1>Configurateur de document sur mesure</h1>
          <p>Décrivez votre besoin, le prix se calcule automatiquement. Devis instantané, sans engagement.</p>
        </div>
      </section>

      <main className="container" style={{ padding: '36px 20px 70px' }}>
        <div className="steps-indicator">
          {[
            { n: 1, label: 'Type de document' },
            { n: 2, label: 'Détails & options' },
            { n: 3, label: 'Fichiers & consignes' },
            { n: 4, label: 'Coordonnées & envoi' }
          ].map(s => (
            <div key={s.n} className={`step-dot ${step === s.n ? 'active' : ''} ${s.n < step ? 'done' : ''}`} data-n={s.n}>
              {s.label}
            </div>
          ))}
        </div>

        <div className="configurator-layout">
          <form className="card" style={{ padding: 30 }} onSubmit={handleSubmit} noValidate>
            {/* ÉTAPE 1 */}
            {step === 1 && (
              <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
                <h2 style={{ marginTop: 0, fontSize: '1.25rem', fontWeight: 700 }}>1. Quel type de document voulez-vous ?</h2>
                <div className="option-cards">
                  {docTypes.map(d => (
                    <div
                      key={d.id}
                      className={`option-card ${selectedDocType?.id === d.id ? 'selected' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => selectDocType(d)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          selectDocType(d);
                        }
                      }}
                    >
                      <i className={`fa-solid ${d.icon || 'fa-file'}`} /> {d.name}
                      <span className="option-price">
                        {new Intl.NumberFormat('fr-FR').format(d.fixed_price)} F
                        {d.page_threshold > 0 && (
                          <>
                            <br />
                            <small style={{ fontWeight: 500 }}>jusqu&apos;à {d.page_threshold} p.</small>
                          </>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </fieldset>
            )}

            {/* ÉTAPE 2 */}
            {step === 2 && (
              <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
                <h2 style={{ marginTop: 0, fontSize: '1.25rem', fontWeight: 700 }}>2. Détails du document</h2>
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
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" htmlFor="cfg-level">
                      Niveau académique
                    </label>
                    <select className="form-select" id="cfg-level" value={level} onChange={e => setLevel(e.target.value)}>
                      <option>Scolaire</option>
                      <option>Licence</option>
                      <option>Master</option>
                      <option>Doctorat</option>
                      <option>Professionnel</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="cfg-language">
                      Langue
                    </label>
                    <select className="form-select" id="cfg-language" value={language} onChange={e => setLanguage(e.target.value)}>
                      <option>Français</option>
                      <option>Anglais</option>
                      <option>Bilingue</option>
                    </select>
                  </div>
                </div>
                {level === 'Scolaire' && (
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
                <div className="form-group">
                  <label className="form-label">
                    Nombre de pages : <b>{pages}</b>
                  </label>
                  <input
                    type="range"
                    min={minPages}
                    max={maxPages}
                    step={1}
                    value={pages}
                    onChange={e => setPages(parseInt(e.target.value, 10))}
                    style={{ width: '100%', accentColor: 'var(--primary)' }}
                  />
                  <p className="form-hint">
                    <i className="fa-solid fa-circle-info" /> De <b>{minPages}</b> à <b>{maxPages} pages</b> pour ce type de document.{' '}
                    {selectedDocType && selectedDocType.page_threshold > 0 ? (
                      <>
                        Prix fixe jusqu&apos;à <b>{selectedDocType.page_threshold} pages</b> — au-delà : +
                        {new Intl.NumberFormat('fr-FR').format(selectedDocType.extra_page_fee)} FCFA / page supplémentaire.
                      </>
                    ) : (
                      <>Prix fixe, quel que soit le nombre de pages.</>
                    )}
                  </p>
                </div>

                <div className="form-group">
                  <label className="form-label">Délai de livraison</label>
                  <div className="option-cards">
                    {deadlines.map((d, i) => {
                      const parts: string[] = [];
                      if (d.fee_percent > 0) parts.push(`+${d.fee_percent} %`);
                      if (d.fee_fixed > 0) parts.push(`+${new Intl.NumberFormat('fr-FR').format(d.fee_fixed)} F`);
                      const icon = d.icon || 'fa-regular fa-clock';
                      const iconClass = icon.includes('fa-regular') || icon.includes('fa-solid') ? icon : `fa-solid ${icon}`;
                      return (
                        <div
                          key={d.id}
                          className={`option-card ${deadlineIdx === i ? 'selected' : ''}`}
                          onClick={() => setDeadlineIdx(i)}
                          role="button"
                          tabIndex={0}
                        >
                          <i className={iconClass} /> {d.label}
                          <span className="option-price">{parts.length ? parts.join(' ') : 'Tarif normal'}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Format de livraison</label>
                  <select className="form-select" value={format} onChange={e => setFormat(e.target.value)}>
                    <option>PDF + Word</option>
                    <option>PDF uniquement</option>
                    <option>Word uniquement</option>
                    <option>PDF + Word + PowerPoint</option>
                    <option>PDF + Word + Excel</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Options supplémentaires</label>
                  <div className="option-cards">
                    {EXTRAS_LIST.map(ex => {
                      const active = extras.includes(ex.label);
                      return (
                        <div
                          key={ex.key}
                          className={`option-card ${active ? 'selected' : ''}`}
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            setExtras(prev => (prev.includes(ex.label) ? prev.filter(x => x !== ex.label) : [...prev, ex.label]))
                          }
                        >
                          <i className={`fa-solid ${ex.icon}`} /> {ex.label}
                          <span className="option-price">+{new Intl.NumberFormat('fr-FR').format(ex.price)} FCFA</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </fieldset>
            )}

            {/* ÉTAPE 3 */}
            {step === 3 && (
              <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
                <h2 style={{ marginTop: 0, fontSize: '1.25rem', fontWeight: 700 }}>3. Fichiers &amp; consignes</h2>
                <div className="form-group">
                  <label className="form-label">Documents de référence (facultatif)</label>
                  <div
                    className={`upload-zone ${dragging ? 'dragover' : ''}`}
                    tabIndex={0}
                    role="button"
                    aria-label="Déposer des fichiers"
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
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
                    <i className="fa-solid fa-cloud-arrow-up" style={{ fontSize: '2rem', display: 'block', marginBottom: 10 }} />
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
                    <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0', fontSize: '.9rem' }}>
                      {files.map((f, i) => (
                        <li key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0' }}>
                          <i className="fa-regular fa-file" style={{ color: 'var(--primary)' }} />
                          <span style={{ flex: 1 }}>{f.name}</span>
                          <small style={{ color: 'var(--text-muted)' }}>{(f.size / 1024).toFixed(0)} Ko</small>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 30, height: 30 }}
                            aria-label="Retirer"
                            onClick={() => setFiles(prev => prev.filter((_, idx) => idx !== i))}
                          >
                            <i className="fa-solid fa-xmark" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="cfg-instructions">
                    Consignes détaillées *
                  </label>
                  <textarea
                    className="form-textarea"
                    id="cfg-instructions"
                    required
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
                <h2 style={{ marginTop: 0, fontSize: '1.25rem', fontWeight: 700 }}>4. Vos coordonnées</h2>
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
                <div className="card" style={{ padding: 20, background: 'var(--bg-soft)', boxShadow: 'none' }}>
                  <h4 style={{ margin: '0 0 12px', fontWeight: 700 }}>
                    <i className="fa-solid fa-clipboard-check" style={{ color: 'var(--primary)' }} /> Récapitulatif de votre commande
                  </h4>
                  <div className="summary-line">
                    <span>Type</span>
                    <b>{selectedDocType.name}</b>
                  </div>
                  <div className="summary-line">
                    <span>Sujet</span>
                    <b style={{ textAlign: 'right', maxWidth: '60%' }}>{subject}</b>
                  </div>
                  <div className="summary-line">
                    <span>Pages (indicatif)</span>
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
                    <span>Total estimé</span>
                    <span>{fmtPrice(pricing.total)}</span>
                  </div>
                </div>
              </fieldset>
            )}

            <div style={{ display: 'flex', gap: 12, marginTop: 28, justifyContent: 'space-between' }}>
              {step > 1 && (
                <button type="button" className="btn btn-outline" onClick={() => goStep(step - 1)}>
                  <i className="fa-solid fa-arrow-left" /> Précédent
                </button>
              )}
              {step < 4 ? (
                <button type="button" className="btn btn-primary" style={{ marginLeft: 'auto' }} onClick={handleNext}>
                  Suivant <i className="fa-solid fa-arrow-right" />
                </button>
              ) : (
                <button type="submit" className="btn btn-accent" style={{ marginLeft: 'auto' }} disabled={submitting}>
                  <i className="fa-solid fa-paper-plane" /> Envoyer ma commande
                </button>
              )}
            </div>
          </form>

          {/* Récapitulatif prix */}
          <aside className="card summary-panel" aria-label="Devis instantané">
            <h3 style={{ margin: '0 0 6px', fontWeight: 700 }}>
              <i className="fa-solid fa-calculator" style={{ color: 'var(--primary)' }} /> Devis instantané
            </h3>
            <p style={{ fontSize: '.85rem', color: 'var(--text-muted)', margin: '0 0 14px' }}>Mis à jour en temps réel selon vos choix.</p>
            <div>
              {!selectedDocType || !pricing ? (
                <p style={{ fontSize: '.88rem', color: 'var(--text-muted)' }}>Choisissez d&apos;abord un type de document.</p>
              ) : (
                <>
                  <div className="summary-line">
                    <span>Document</span>
                    <b>{selectedDocType.name}</b>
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
                    <span>Prix fixe</span>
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
                      <span>Options</span>
                      <b>+ {fmtPrice(pricing.extrasFee)}</b>
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="summary-total">
              <span>Total estimé</span>
              <span>{pricing ? fmtPrice(pricing.total) : '—'}</span>
            </div>
            <p style={{ fontSize: '.78rem', color: 'var(--text-muted)', marginTop: 14 }}>
              <i className="fa-solid fa-circle-info" /> Prix indicatif. Un devis définitif vous sera confirmé sous 24 h après analyse de
              votre demande.
            </p>
          </aside>
        </div>

        {/* Suivi de commande */}
        <section className="section" style={{ paddingBottom: 0 }}>
          <div className="section-head">
            <span className="kicker">Transparence</span>
            <h2>Suivez votre commande étape par étape</h2>
            <p>Une fois votre commande envoyée, suivez son avancement depuis votre espace client.</p>
          </div>
          <div className="card" style={{ maxWidth: 620, margin: '0 auto', padding: 30 }}>
            <div className="timeline">
              <div className="timeline-item done">
                <b>Commande reçue</b>
                <p style={{ margin: '4px 0 0', fontSize: '.87rem', color: 'var(--text-muted)' }}>
                  Votre demande est enregistrée et un email de confirmation vous est envoyé.
                </p>
              </div>
              <div className="timeline-item done">
                <b>Analyse &amp; devis confirmé</b>
                <p style={{ margin: '4px 0 0', fontSize: '.87rem', color: 'var(--text-muted)' }}>
                  Notre équipe analyse votre demande et confirme le prix définitif.
                </p>
              </div>
              <div className="timeline-item current">
                <b>Rédaction en cours</b>
                <p style={{ margin: '4px 0 0', fontSize: '.87rem', color: 'var(--text-muted)' }}>
                  Un rédacteur expert travaille sur votre document.
                </p>
              </div>
              <div className="timeline-item">
                <b>Révision &amp; contrôle qualité</b>
                <p style={{ margin: '4px 0 0', fontSize: '.87rem', color: 'var(--text-muted)' }}>
                  Relecture, vérification anti-plagiat et mise en forme.
                </p>
              </div>
              <div className="timeline-item">
                <b>Livraison</b>
                <p style={{ margin: '4px 0 0', fontSize: '.87rem', color: 'var(--text-muted)' }}>
                  Téléchargement sécurisé + envoi par email.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </Layout>
  );
}

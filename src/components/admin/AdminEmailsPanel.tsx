import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ADMIN_ROLES, Auth } from '../../lib/auth';
import {
  AUDIENCE_OPTIONS,
  CAMPAIGN_PRESETS,
  CAMPAIGN_TYPE_OPTIONS,
  interpolateCampaignTokens,
  isValidCampaignEmail,
  parseEmailInputList,
  sanitizeCampaignUrl,
  type CampaignAudienceType,
  type CampaignTypeKey,
} from '../../lib/campaignEmail';
import type { CustomOrder, EmailCampaign, EmailLogItem, NewsletterSubscriber, Order, User } from '../../types';

interface SmtpStatus {
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  fromEmail: string;
  fromName: string;
  imapHost: string;
  imapPort: number;
  pop3Port: number;
}

export function AdminEmailsPanel({
  users,
  orders,
  customOrders,
  toast,
}: {
  users: User[];
  orders: Order[];
  customOrders: CustomOrder[];
  toast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dbWarnings, setDbWarnings] = useState<string[]>([]);
  const [smtp, setSmtp] = useState<SmtpStatus | null>(null);
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([]);
  const [logs, setLogs] = useState<EmailLogItem[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);

  // Test email state
  const [testEmail, setTestEmail] = useState(() => {
    const sessEmail = Auth.session()?.email || '';
    return isValidCampaignEmail(sessEmail) ? sessEmail : 'contact@wemantche.com';
  });
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [testingCampaign, setTestingCampaign] = useState(false);

  // Campaign composer state
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [campaignType, setCampaignType] = useState<CampaignTypeKey>('marketing');
  const [audience, setAudience] = useState<CampaignAudienceType>('everyone');
  const [customEmailsRaw, setCustomEmailsRaw] = useState('');
  const [excludeEmailsRaw, setExcludeEmailsRaw] = useState('');
  const [subject, setSubject] = useState('');
  const [preheader, setPreheader] = useState('');
  const [heading, setHeading] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [showAdvancedFields, setShowAdvancedFields] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [sendingCampaign, setSendingCampaign] = useState(false);

  // History tabs & filters
  const [historyTab, setHistoryTab] = useState<'campaigns' | 'subscribers' | 'logs'>('campaigns');
  const [campaignStatusFilter, setCampaignStatusFilter] = useState<string>('all');
  const [logFilter, setLogFilter] = useState<string>('all');

  // Subscriber admin state
  const [newSubEmail, setNewSubEmail] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [subBusy, setSubBusy] = useState(false);

  const fetchMailStatus = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      if (!Auth.getToken()) {
        await Auth.restoreSession();
      }
      const doFetch = () =>
        fetch('/api/mail/status', {
          credentials: 'include',
          headers: { ...Auth.getAuthHeaders() },
          cache: 'no-store',
        });

      let res = await doFetch();
      if (res.status === 401 || res.status === 403) {
        await Auth.restoreSession();
        if (Auth.getToken()) {
          res = await doFetch();
        }
      }

      const rawText = await res.text();
      let json: any = {};
      try {
        json = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(
          res.ok
            ? 'Réponse invalide du serveur pour /api/mail/status (vérifiez la configuration API / PHP).'
            : `Erreur serveur (${res.status}) lors du chargement de la messagerie.`
        );
      }
      if (!res.ok) {
        throw new Error(json?.error || `Erreur (${res.status})`);
      }
      if (!json || typeof json !== 'object' || !json.smtp) {
        throw new Error('Réponse incomplète du serveur pour la configuration SMTP.');
      }
      setSmtp(json.smtp || null);
      setCampaigns(Array.isArray(json.campaigns) ? json.campaigns : []);
      setLogs(Array.isArray(json.logs) ? json.logs : []);
      setSubscribers(Array.isArray(json.subscribers) ? json.subscribers : []);
      setDbWarnings(Array.isArray(json.dbWarnings) ? json.dbWarnings.filter(Boolean) : []);
    } catch (err: any) {
      const msg = err?.message || 'Impossible de charger la configuration email.';
      setLoadError(msg);
      toast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const requestMailJson = useCallback(async (url: string, payload: Record<string, any>) => {
    if (!Auth.getToken()) {
      await Auth.restoreSession();
    }
    const doPost = () =>
      fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'fetch',
          ...Auth.getAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });

    let res = await doPost();
    if (res.status === 401 || res.status === 403) {
      await Auth.restoreSession();
      if (Auth.getToken()) {
        res = await doPost();
      }
    }

    const rawText = await res.text();
    let json: any = {};
    try {
      json = rawText ? JSON.parse(rawText) : {};
    } catch {
      throw new Error(
        res.ok
          ? 'Réponse invalide du serveur (format JSON attendu).'
          : `Erreur serveur (${res.status}) lors de l’appel à ${url}.`
      );
    }
    if (!res.ok) {
      throw new Error(json?.error || `Erreur (${res.status})`);
    }
    return json;
  }, []);

  useEffect(() => {
    void fetchMailStatus();
  }, [fetchMailStatus]);

  const parsedCustomEmails = useMemo(() => parseEmailInputList(customEmailsRaw), [customEmailsRaw]);
  const parsedExcludeEmails = useMemo(() => parseEmailInputList(excludeEmailsRaw), [excludeEmailsRaw]);
  const activeSubscribers = useMemo(
    () => subscribers.filter(s => !s.deleted && s.status === 'actif'),
    [subscribers]
  );

  const estimatedRecipients = useMemo(() => {
    const excluded = new Set(parsedExcludeEmails);
    const set = new Set<string>();
    const add = (email?: string) => {
      const clean = String(email || '').trim().toLowerCase();
      if (isValidCampaignEmail(clean) && !excluded.has(clean)) set.add(clean);
    };

    const buyerSet = new Set<string>();
    for (const o of orders) {
      if (!o.deleted && o.status === 'payée' && o.customer_email) {
        buyerSet.add(o.customer_email.trim().toLowerCase());
      }
    }
    const customBuyerSet = new Set<string>();
    for (const co of customOrders) {
      if (!co.deleted && co.customer_email) {
        customBuyerSet.add(co.customer_email.trim().toLowerCase());
      }
    }

    if (audience === 'everyone') {
      for (const u of users) {
        if (!u.deleted && u.status !== 'suspendu' && u.status !== 'désactivé' && !ADMIN_ROLES.includes(u.role)) {
          add(u.email);
        }
      }
      for (const o of orders) if (!o.deleted) add(o.customer_email);
      for (const co of customOrders) if (!co.deleted) add(co.customer_email);
      for (const s of activeSubscribers) add(s.email);
    } else if (audience === 'all_clients') {
      for (const u of users) {
        if (!u.deleted && u.status !== 'suspendu' && u.status !== 'désactivé' && !ADMIN_ROLES.includes(u.role)) {
          add(u.email);
        }
      }
      for (const o of orders) if (!o.deleted) add(o.customer_email);
      for (const co of customOrders) if (!co.deleted) add(co.customer_email);
    } else if (audience === 'newsletter') {
      for (const s of activeSubscribers) add(s.email);
    } else if (audience === 'catalog_buyers') {
      for (const o of orders) if (!o.deleted && o.status === 'payée') add(o.customer_email);
    } else if (audience === 'custom_buyers') {
      for (const co of customOrders) if (!co.deleted) add(co.customer_email);
    } else if (audience === 'prospects') {
      for (const u of users) {
        if (!u.deleted && u.status !== 'suspendu' && !ADMIN_ROLES.includes(u.role)) {
          const em = (u.email || '').trim().toLowerCase();
          if (em && !buyerSet.has(em) && !customBuyerSet.has(em)) add(em);
        }
      }
    } else if (audience === 'admins') {
      for (const u of users) {
        if (!u.deleted && ADMIN_ROLES.includes(u.role)) add(u.email);
      }
    }

    for (const ce of parsedCustomEmails) add(ce);
    return Array.from(set);
  }, [audience, users, orders, customOrders, activeSubscribers, parsedCustomEmails, parsedExcludeEmails]);

  const resetComposer = () => {
    setEditingDraftId(null);
    setSubject('');
    setPreheader('');
    setHeading('');
    setBannerUrl('');
    setBodyText('');
    setCtaLabel('');
    setCtaUrl('');
    setCustomEmailsRaw('');
    setExcludeEmailsRaw('');
    setShowPreview(false);
  };

  const loadCampaignIntoComposer = (c: EmailCampaign, asDraftEdit: boolean) => {
    setEditingDraftId(asDraftEdit && c.status === 'brouillon' ? c.id : null);
    setCampaignType((c.campaign_type as CampaignTypeKey) || 'marketing');
    setAudience((c.audience as CampaignAudienceType) || 'everyone');
    setSubject(c.subject || '');
    setPreheader(c.preheader || '');
    setHeading(c.heading || '');
    setBannerUrl(c.banner_url || '');
    setBodyText(c.body_text || '');
    setCtaLabel(c.cta_label || '');
    setCtaUrl(c.cta_url || '');
    if (c.audience === 'custom_list' && Array.isArray(c.recipient_emails)) {
      setCustomEmailsRaw(c.recipient_emails.join(', '));
    } else {
      setCustomEmailsRaw('');
    }
    if (c.preheader || c.heading || c.banner_url) {
      setShowAdvancedFields(true);
    }
    setShowPreview(true);
    toast(
      asDraftEdit ? 'Brouillon chargé dans l’éditeur.' : 'Campagne dupliquée dans l’éditeur.',
      'info'
    );
  };

  const handleTestSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidCampaignEmail(testEmail)) {
      toast('Adresse email de test invalide.', 'error');
      return;
    }
    setTestingSmtp(true);
    try {
      await requestMailJson('/api/mail/test', { targetEmail: testEmail.trim() });
      toast(`Email de test envoyé à ${testEmail.trim()} !`);
      void fetchMailStatus();
    } catch (err: any) {
      toast(err?.message || 'Erreur lors du test SMTP.', 'error');
    } finally {
      setTestingSmtp(false);
    }
  };

  const handleTestCampaign = async () => {
    if (!isValidCampaignEmail(testEmail)) {
      toast('Saisissez une adresse email valide dans le champ de test ci-dessus.', 'error');
      return;
    }
    if (!subject.trim() || !bodyText.trim()) {
      toast('Renseignez l’objet et le message avant d’envoyer un aperçu test.', 'error');
      return;
    }
    setTestingCampaign(true);
    try {
      await requestMailJson('/api/mail/test-campaign', {
        targetEmail: testEmail.trim(),
        subject: subject.trim(),
        preheader: preheader.trim(),
        heading: heading.trim(),
        bannerUrl: bannerUrl.trim(),
        bodyText: bodyText.trim(),
        ctaLabel: ctaLabel.trim(),
        ctaUrl: ctaUrl.trim(),
      });
      toast(`Aperçu [TEST] envoyé à ${testEmail.trim()} !`);
      void fetchMailStatus();
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de l’envoi de l’aperçu test.', 'error');
    } finally {
      setTestingCampaign(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!subject.trim()) {
      toast('Renseignez au moins l’objet pour enregistrer le brouillon.', 'error');
      return;
    }
    setSavingDraft(true);
    try {
      const json = await requestMailJson('/api/mail/save-draft', {
        draftId: editingDraftId || undefined,
        campaignType,
        audience,
        customEmails: parsedCustomEmails,
        subject: subject.trim(),
        preheader: preheader.trim(),
        heading: heading.trim(),
        bannerUrl: bannerUrl.trim(),
        bodyText: bodyText.trim(),
        ctaLabel: ctaLabel.trim(),
        ctaUrl: ctaUrl.trim(),
      });
      if (json?.campaign?.id) setEditingDraftId(json.campaign.id);
      toast(editingDraftId ? 'Brouillon mis à jour.' : 'Brouillon enregistré !');
      await fetchMailStatus();
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de la sauvegarde du brouillon.', 'error');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSendCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !bodyText.trim()) {
      toast('Renseignez l’objet et le contenu du message.', 'error');
      return;
    }
    if (estimatedRecipients.length === 0) {
      toast('Aucun destinataire valide pour cette audience.', 'error');
      return;
    }
    setSendingCampaign(true);
    try {
      const json = await requestMailJson('/api/mail/send-campaign', {
        draftId: editingDraftId || undefined,
        campaignType,
        audience,
        customEmails: parsedCustomEmails,
        excludeEmails: parsedExcludeEmails,
        subject: subject.trim(),
        preheader: preheader.trim(),
        heading: heading.trim(),
        bannerUrl: bannerUrl.trim(),
        bodyText: bodyText.trim(),
        ctaLabel: ctaLabel.trim(),
        ctaUrl: ctaUrl.trim(),
      });
      toast(
        `Campagne envoyée : ${json.sentCount ?? 0}/${json.totalRecipients ?? estimatedRecipients.length} email(s) délivré(s).`
      );
      resetComposer();
      await fetchMailStatus();
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de l’envoi de la campagne.', 'error');
    } finally {
      setSendingCampaign(false);
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    try {
      await requestMailJson('/api/mail/delete-campaign', { id });
      if (editingDraftId === id) resetComposer();
      toast('Campagne supprimée.');
      await fetchMailStatus();
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de la suppression.', 'error');
    }
  };

  const handleSubscriberAction = async (
    action: 'add' | 'toggle' | 'delete',
    payload: { id?: string; email?: string; name?: string }
  ) => {
    setSubBusy(true);
    try {
      await requestMailJson('/api/mail/subscriber', { action, ...payload });
      if (action === 'add') {
        setNewSubEmail('');
        setNewSubName('');
        toast('Abonné ajouté à la newsletter.');
      } else if (action === 'toggle') {
        toast('Statut de l’abonné mis à jour.');
      } else {
        toast('Abonné retiré.');
      }
      await fetchMailStatus();
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de la gestion de l’abonné.', 'error');
    } finally {
      setSubBusy(false);
    }
  };

  const filteredCampaigns = useMemo(() => {
    if (campaignStatusFilter === 'all') return campaigns;
    return campaigns.filter(c => c.status === campaignStatusFilter);
  }, [campaigns, campaignStatusFilter]);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return logs;
    if (logFilter === 'failed') return logs.filter(l => l.status !== 'envoyé');
    if (logFilter === 'otp') return logs.filter(l => l.template === 'otp_login' || l.template === 'otp_reset');
    if (logFilter === 'orders') {
      return logs.filter(l =>
        ['order_confirmed', 'custom_order_confirmed', 'delivery_ready', 'custom_status'].includes(l.template)
      );
    }
    if (logFilter === 'welcome') return logs.filter(l => l.template === 'welcome' || l.template === 'admin_notice');
    if (logFilter === 'campaign') return logs.filter(l => l.template === 'campaign' || l.template === 'campaign_test');
    return logs;
  }, [logs, logFilter]);

  const fmtDt = (ts?: number | string | null) => {
    if (ts === undefined || ts === null || ts === '') return '—';
    const num = typeof ts === 'number' ? ts : Number(ts);
    if (!Number.isFinite(num) || num <= 0) return '—';
    return new Date(num).toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const sampleRecipient = { name: Auth.session()?.name || 'Koffi Mensah', email: testEmail || 'client@exemple.com' };
  const previewHeading = interpolateCampaignTokens(heading.trim() || subject.trim(), sampleRecipient);
  const previewSafeBanner = sanitizeCampaignUrl(bannerUrl.trim(), '');
  const previewParagraphs = useMemo(
    () =>
      interpolateCampaignTokens(bodyText, sampleRecipient)
        .split(/\n{2,}/)
        .map(p => p.trim())
        .filter(Boolean),
    [bodyText, sampleRecipient.name, sampleRecipient.email]
  );

  const insertToken = (token: '{{nom}}' | '{{email}}') => {
    setBodyText(prev => (prev ? `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${token}` : token));
  };

  return (
    <>
      {/* 1. Statut serveur mail & test */}
      <div className="dash-card">
        <div className="dash-card-head">
          <div>
            <h3>
              <i className="fa-solid fa-server" /> Passerelle SMTP &amp; Messagerie WEMANTCHE
            </h3>
            <p className="dash-card-sub">
              Envoi des codes OTP, inscriptions, confirmations de commande, newsletters et campagnes marketing
            </p>
          </div>
          <span
            className={`dash-status ${
              loading
                ? 'is-info'
                : loadError
                  ? 'is-danger'
                  : smtp?.configured
                    ? 'is-success'
                    : 'is-warning'
            }`}
          >
            {loading
              ? 'Vérification…'
              : loadError
                ? 'Erreur de connexion API'
                : smtp?.configured
                  ? `SMTP connecté (${smtp.secure !== false ? 'SSL/TLS' : 'STARTTLS'})`
                  : 'SMTP_PASSWORD à configurer'}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
            <small style={{ color: 'var(--text-muted)', display: 'block' }}>Serveur sortant (SMTP)</small>
            <b>{smtp?.host || 'mail.wemantche.com'}</b>
            <div style={{ fontSize: '.78rem', color: 'var(--text-muted)' }}>
              Port {smtp?.port || 465} · {smtp?.secure !== false ? 'SSL/TLS' : 'STARTTLS'}
            </div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
            <small style={{ color: 'var(--text-muted)', display: 'block' }}>Compte expéditeur</small>
            <b>{smtp?.fromEmail || 'contact@wemantche.com'}</b>
            <div style={{ fontSize: '.78rem', color: 'var(--text-muted)' }}>{smtp?.fromName || 'WEMANTCHE REDACTION'}</div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
            <small style={{ color: 'var(--text-muted)', display: 'block' }}>Abonnés Newsletter</small>
            <b>{activeSubscribers.length} actif(s)</b>
            <div style={{ fontSize: '.78rem', color: 'var(--text-muted)' }}>
              {subscribers.length} inscrit(s) enregistrés
            </div>
          </div>
        </div>

        {!loading && loadError && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 12,
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: '#991b1b',
              fontSize: '.86rem',
              marginBottom: 14,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <span>
              <i className="fa-solid fa-circle-exclamation" /> {loadError}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => void fetchMailStatus()}>
                <i className="fa-solid fa-rotate" /> Réessayer
              </button>
              <Link to="/admin-login" className="btn btn-primary btn-sm">
                <i className="fa-solid fa-right-to-bracket" /> Reconnexion admin
              </Link>
            </div>
          </div>
        )}

        {!loading && !loadError && dbWarnings.length > 0 && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 12,
              background: 'rgba(245, 158, 11, 0.1)',
              border: '1px solid rgba(245, 158, 11, 0.3)',
              color: '#92400e',
              fontSize: '.84rem',
              marginBottom: 14,
            }}
          >
            <i className="fa-solid fa-database" /> <b>Diagnostic PostgreSQL :</b>{' '}
            {dbWarnings.join(' · ')}
          </div>
        )}

        {!loading && !loadError && smtp && !smtp.configured && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 12,
              background: 'rgba(245, 158, 11, 0.1)',
              border: '1px solid rgba(245, 158, 11, 0.3)',
              color: '#92400e',
              fontSize: '.86rem',
              marginBottom: 14,
            }}
          >
            <i className="fa-solid fa-triangle-exclamation" /> Définissez la variable serveur{' '}
            <code>SMTP_PASSWORD</code> (mot de passe de <b>{smtp.user}</b>) dans vos Secrets / <code>.env</code> pour activer
            l’envoi réel des OTP, tests et campagnes.
          </div>
        )}

        <form onSubmit={handleTestSmtp} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="form-input"
            type="email"
            placeholder="Email pour tests SMTP et aperçus [TEST] (ex : contact@wemantche.com)"
            value={testEmail}
            onChange={e => setTestEmail(e.target.value)}
            style={{ flex: 1, minWidth: 230 }}
          />
          <button type="submit" className="btn btn-outline btn-sm" disabled={testingSmtp}>
            <i className="fa-solid fa-paper-plane" /> {testingSmtp ? 'Envoi test…' : 'Tester la passerelle SMTP'}
          </button>
        </form>
      </div>

      {/* 2. Studio de création de campagnes email */}
      <div className="dash-card">
        <div className="dash-card-head">
          <div>
            <h3>
              <i className="fa-solid fa-bullhorn" />{' '}
              {editingDraftId ? 'Modifier le brouillon de campagne' : 'Créer et lancer une campagne email'}
            </h3>
            <p className="dash-card-sub">
              Créez tout type de campagne (promo, newsletter, relance, annonce, blog) avec brouillons, test et personnalisation
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {editingDraftId && (
              <button type="button" className="btn btn-outline btn-sm" onClick={resetComposer}>
                Nouveau message
              </button>
            )}
            <span className="badge badge-blue" style={{ fontSize: '.82rem' }}>
              {estimatedRecipients.length} destinataire(s) ciblé(s)
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          <span style={{ fontSize: '.8rem', color: 'var(--text-muted)', alignSelf: 'center', marginRight: 4 }}>
            Modèles rapides :
          </span>
          {CAMPAIGN_PRESETS.map(p => (
            <button
              key={p.label}
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setCampaignType(p.campaignType);
                setAudience(p.audience);
                setSubject(p.subject);
                setPreheader(p.preheader);
                setHeading(p.heading);
                setBodyText(p.bodyText);
                setCtaLabel(p.ctaLabel);
                setCtaUrl(p.ctaUrl);
                setShowAdvancedFields(true);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSendCampaign}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="camp-type">
                Type de campagne
              </label>
              <select
                id="camp-type"
                className="form-select"
                value={campaignType}
                onChange={e => setCampaignType(e.target.value as CampaignTypeKey)}
              >
                {CAMPAIGN_TYPE_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="camp-audience">
                Audience cible
              </label>
              <select
                id="camp-audience"
                className="form-select"
                value={audience}
                onChange={e => setAudience(e.target.value as CampaignAudienceType)}
              >
                {AUDIENCE_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <small style={{ color: 'var(--text-muted)', display: 'block', marginTop: 4 }}>
                {AUDIENCE_OPTIONS.find(o => o.value === audience)?.desc}
              </small>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="camp-extra-emails">
                {audience === 'custom_list' ? 'Liste des emails (virgules ou retours à la ligne) *' : 'Emails supplémentaires (optionnel)'}
              </label>
              <textarea
                id="camp-extra-emails"
                className="form-textarea"
                rows={2}
                placeholder="ex: client1@gmail.com, client2@yahoo.fr"
                value={customEmailsRaw}
                onChange={e => setCustomEmailsRaw(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="camp-exclude-emails">
                Emails à exclure (optionnel)
              </label>
              <textarea
                id="camp-exclude-emails"
                className="form-textarea"
                rows={2}
                placeholder="ex: exclure@exemple.com"
                value={excludeEmailsRaw}
                onChange={e => setExcludeEmailsRaw(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="camp-subject">
              Objet de l’email *
            </label>
            <input
              id="camp-subject"
              className="form-input"
              required
              maxLength={200}
              placeholder="Ex : {{nom}}, -15% sur tous les business plans cette semaine"
              value={subject}
              onChange={e => setSubject(e.target.value)}
            />
          </div>

          <div style={{ marginBottom: 12 }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowAdvancedFields(v => !v)}
            >
              <i className={`fa-solid ${showAdvancedFields ? 'fa-chevron-up' : 'fa-sliders'}`} />{' '}
              {showAdvancedFields ? 'Masquer les options d’en-tête & bannière' : 'Personnaliser titre, pré-en-tête & bannière'}
            </button>
          </div>

          {showAdvancedFields && (
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'var(--bg-soft)',
                border: '1px solid var(--border)',
                marginBottom: 14,
              }}
            >
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label" htmlFor="camp-heading">
                    Titre affiché dans l’email (optionnel)
                  </label>
                  <input
                    id="camp-heading"
                    className="form-input"
                    maxLength={200}
                    placeholder="Laissez vide pour reprendre l’objet"
                    value={heading}
                    onChange={e => setHeading(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="camp-preheader">
                    Texte d’aperçu boîte de réception (pré-en-tête)
                  </label>
                  <input
                    id="camp-preheader"
                    className="form-input"
                    maxLength={200}
                    placeholder="Ex : Offre valable jusqu’à dimanche minuit"
                    value={preheader}
                    onChange={e => setPreheader(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="camp-banner">
                  Image bannière (URL https://… ou chemin /assets/… ou /uploads/…)
                </label>
                <input
                  id="camp-banner"
                  className="form-input"
                  placeholder="Ex : /assets/aistudio/image_ba123fb6.png"
                  value={bannerUrl}
                  onChange={e => setBannerUrl(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
              <label className="form-label" htmlFor="camp-body" style={{ marginBottom: 0 }}>
                Message * <small style={{ color: 'var(--text-muted)' }}>(séparez les paragraphes par une ligne vide)</small>
              </label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <small style={{ color: 'var(--text-muted)' }}>Variables :</small>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ padding: '2px 8px', fontSize: '.75rem' }}
                  onClick={() => insertToken('{{nom}}')}
                >
                  + {'{{nom}}'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ padding: '2px 8px', fontSize: '.75rem' }}
                  onClick={() => insertToken('{{email}}')}
                >
                  + {'{{email}}'}
                </button>
              </div>
            </div>
            <textarea
              id="camp-body"
              className="form-textarea"
              required
              rows={7}
              placeholder="Rédigez le contenu de votre campagne… Astuce : utilisez {{nom}} pour personnaliser automatiquement avec le nom du destinataire."
              value={bodyText}
              onChange={e => setBodyText(e.target.value)}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="camp-cta-label">
                Texte du bouton CTA (optionnel)
              </label>
              <input
                id="camp-cta-label"
                className="form-input"
                placeholder="Ex : Voir le catalogue"
                value={ctaLabel}
                onChange={e => setCtaLabel(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="camp-cta-url">
                Lien du bouton (chemin /… ou https://…)
              </label>
              <input
                id="camp-cta-url"
                className="form-input"
                placeholder="/catalogue ou https://wemantche.com/catalogue"
                value={ctaUrl}
                onChange={e => setCtaUrl(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowPreview(v => !v)}
            >
              <i className="fa-regular fa-eye" /> {showPreview ? 'Masquer l’aperçu' : 'Aperçu du rendu'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={savingDraft || !subject.trim()}
              onClick={() => void handleSaveDraft()}
            >
              <i className="fa-regular fa-floppy-disk" />{' '}
              {savingDraft ? 'Enregistrement…' : editingDraftId ? 'Mettre à jour le brouillon' : 'Enregistrer brouillon'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={testingCampaign || !subject.trim() || !bodyText.trim()}
              onClick={() => void handleTestCampaign()}
            >
              <i className="fa-solid fa-flask" />{' '}
              {testingCampaign ? 'Envoi test…' : `Envoyer un test à ${testEmail || 'admin'}`}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={sendingCampaign || !subject.trim() || !bodyText.trim() || estimatedRecipients.length === 0}
            >
              <i className="fa-solid fa-paper-plane" />{' '}
              {sendingCampaign
                ? 'Envoi en cours…'
                : `Lancer la campagne (${estimatedRecipients.length} destinataire${estimatedRecipients.length > 1 ? 's' : ''})`}
            </button>
          </div>
        </form>

        {showPreview && (
          <div
            style={{
              marginTop: 18,
              padding: 18,
              borderRadius: 14,
              background: '#f1f5f9',
              border: '1px solid var(--border)',
            }}
          >
            <div
              style={{
                maxWidth: 560,
                margin: '0 auto',
                background: '#ffffff',
                borderRadius: 14,
                overflow: 'hidden',
                border: '1px solid #e2e8f0',
              }}
            >
              <div style={{ background: 'linear-gradient(135deg,#0f172a,#1e3a8a)', color: '#fff', padding: '18px 22px' }}>
                <b style={{ fontSize: '1rem' }}>WEMANTCHE REDACTION</b>
                <div style={{ fontSize: '.74rem', color: '#cbd5e1', marginTop: 2 }}>
                  Documents académiques &amp; professionnels sur mesure
                </div>
              </div>
              {previewSafeBanner && (
                <div style={{ background: '#0f172a' }}>
                  <img
                    src={previewSafeBanner}
                    alt={previewHeading || 'Bannière campagne'}
                    style={{ width: '100%', maxHeight: 200, objectFit: 'cover', display: 'block' }}
                  />
                </div>
              )}
              <div style={{ padding: 22 }}>
                <h4 style={{ margin: '0 0 12px', fontSize: '1.08rem', color: '#0f172a' }}>
                  {previewHeading || 'Objet de votre campagne'}
                </h4>
                {!/\{\{\s*nom\s*\}\}/i.test(bodyText) && (
                  <p style={{ margin: '0 0 12px', fontWeight: 600, fontSize: '.9rem', color: '#0f172a' }}>
                    Bonjour {sampleRecipient.name},
                  </p>
                )}
                {previewParagraphs.length > 0 ? (
                  previewParagraphs.map((p, idx) => (
                    <p key={idx} style={{ margin: '0 0 12px', fontSize: '.9rem', color: '#334155', lineHeight: 1.55, whiteSpace: 'pre-line' }}>
                      {p}
                    </p>
                  ))
                ) : (
                  <p style={{ color: '#94a3b8', fontSize: '.88rem' }}>Le texte de votre message apparaîtra ici…</p>
                )}
                {ctaLabel.trim() && ctaUrl.trim() && (
                  <div style={{ textAlign: 'center', marginTop: 18 }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '10px 22px',
                        borderRadius: 10,
                        background: '#1d4ed8',
                        color: '#fff',
                        fontWeight: 700,
                        fontSize: '.85rem',
                      }}
                    >
                      {ctaLabel}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Historique des campagnes, abonnés newsletter & journal des envois */}
      <div className="dash-card">
        <div className="dash-card-head">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${historyTab === 'campaigns' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setHistoryTab('campaigns')}
            >
              <i className="fa-solid fa-bullhorn" /> Campagnes ({campaigns.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${historyTab === 'subscribers' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setHistoryTab('subscribers')}
            >
              <i className="fa-solid fa-users-line" /> Abonnés Newsletter ({activeSubscribers.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${historyTab === 'logs' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setHistoryTab('logs')}
            >
              <i className="fa-solid fa-list-check" /> Journal des emails ({logs.length})
            </button>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void fetchMailStatus()}>
            <i className="fa-solid fa-rotate" /> Actualiser
          </button>
        </div>

        {historyTab === 'campaigns' && (
          <>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
              {[
                ['all', 'Toutes'],
                ['brouillon', 'Brouillons'],
                ['envoyée', 'Envoyées'],
                ['partielle', 'Partielles'],
                ['échec', 'Échecs'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`btn btn-sm ${campaignStatusFilter === key ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setCampaignStatusFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {filteredCampaigns.length ? (
              <div style={{ overflowX: 'auto' }}>
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Objet &amp; Type</th>
                      <th>Audience</th>
                      <th>Envoyés</th>
                      <th>Statut</th>
                      <th>Date</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCampaigns.map(c => (
                      <tr key={c.id}>
                        <td>
                          <b>{c.subject}</b>
                          <br />
                          <small style={{ color: 'var(--text-muted)' }}>
                            {CAMPAIGN_TYPE_OPTIONS.find(t => t.value === c.campaign_type)?.label || 'Marketing'} · Par{' '}
                            {c.sent_by || 'admin'}
                          </small>
                        </td>
                        <td>{AUDIENCE_OPTIONS.find(o => o.value === c.audience)?.label || c.audience}</td>
                        <td>
                          {c.status === 'brouillon' ? (
                            <span style={{ color: 'var(--text-muted)' }}>Brouillon</span>
                          ) : (
                            <>
                              <b>{c.sent_count}</b> / {c.recipients_count}
                              {c.failed_count > 0 && (
                                <small style={{ color: '#ef4444', marginLeft: 6 }}>({c.failed_count} échec)</small>
                              )}
                            </>
                          )}
                        </td>
                        <td>
                          <span
                            className={`dash-status ${
                              c.status === 'envoyée'
                                ? 'is-success'
                                : c.status === 'échec'
                                  ? 'is-danger'
                                  : c.status === 'brouillon'
                                    ? 'is-info'
                                    : 'is-warning'
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{fmtDt(c.sent_at || c.updated_at || c.created_at)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              title={c.status === 'brouillon' ? 'Modifier le brouillon' : 'Dupliquer / Réutiliser'}
                              onClick={() => loadCampaignIntoComposer(c, c.status === 'brouillon')}
                            >
                              <i className={`fa-regular ${c.status === 'brouillon' ? 'fa-pen-to-square' : 'fa-copy'}`} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              style={{ color: '#b91c1c' }}
                              title="Supprimer cette campagne"
                              onClick={() => void handleDeleteCampaign(c.id)}
                            >
                              <i className="fa-regular fa-trash-can" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="dash-empty">
                <span className="dash-empty-ico">
                  <i className="fa-regular fa-paper-plane" />
                </span>
                <p>Aucune campagne dans ce filtre pour le moment.</p>
              </div>
            )}
          </>
        )}

        {historyTab === 'subscribers' && (
          <>
            <form
              onSubmit={e => {
                e.preventDefault();
                if (!isValidCampaignEmail(newSubEmail)) {
                  toast('Adresse email invalide.', 'error');
                  return;
                }
                void handleSubscriberAction('add', { email: newSubEmail.trim(), name: newSubName.trim() });
              }}
              style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14, alignItems: 'center' }}
            >
              <input
                className="form-input"
                type="email"
                required
                placeholder="Ajouter un email abonné…"
                value={newSubEmail}
                onChange={e => setNewSubEmail(e.target.value)}
                style={{ flex: 2, minWidth: 210 }}
              />
              <input
                className="form-input"
                type="text"
                placeholder="Nom (optionnel)"
                value={newSubName}
                onChange={e => setNewSubName(e.target.value)}
                style={{ flex: 1, minWidth: 160 }}
              />
              <button type="submit" className="btn btn-primary btn-sm" disabled={subBusy}>
                <i className="fa-solid fa-plus" /> Ajouter
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setAudience('newsletter');
                  toast('Audience basculée sur Abonnés Newsletter dans l’éditeur ci-dessus.');
                }}
              >
                <i className="fa-solid fa-bullhorn" /> Cibler dans une campagne
              </button>
            </form>

            {subscribers.length ? (
              <div style={{ overflowX: 'auto' }}>
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>Nom</th>
                      <th>Source</th>
                      <th>Statut</th>
                      <th>Inscrit le</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscribers.map(s => (
                      <tr key={s.id}>
                        <td>
                          <b>{s.email}</b>
                        </td>
                        <td>{s.name || '—'}</td>
                        <td>
                          <span className="badge badge-blue">{s.source || 'footer'}</span>
                        </td>
                        <td>
                          <span className={`dash-status ${s.status === 'actif' ? 'is-success' : 'is-warning'}`}>
                            {s.status}
                          </span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{fmtDt(s.subscribed_at || s.created_at)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={subBusy}
                              onClick={() => void handleSubscriberAction('toggle', { id: s.id })}
                            >
                              {s.status === 'actif' ? 'Désabonner' : 'Réactiver'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              style={{ color: '#b91c1c' }}
                              disabled={subBusy}
                              onClick={() => void handleSubscriberAction('delete', { id: s.id })}
                            >
                              <i className="fa-regular fa-trash-can" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="dash-empty">
                <span className="dash-empty-ico">
                  <i className="fa-solid fa-users-line" />
                </span>
                <p>Aucun abonné newsletter enregistré pour le moment.</p>
              </div>
            )}
          </>
        )}

        {historyTab === 'logs' && (
          <>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
              {[
                ['all', 'Tous'],
                ['otp', 'Codes OTP'],
                ['welcome', 'Inscriptions'],
                ['orders', 'Commandes & Livraisons'],
                ['campaign', 'Campagnes'],
                ['failed', 'Échecs / Ignorés'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`btn btn-sm ${logFilter === key ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setLogFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {filteredLogs.length ? (
              <div style={{ overflowX: 'auto' }}>
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Destinataire</th>
                      <th>Objet</th>
                      <th>Type</th>
                      <th>Statut</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.slice(0, 120).map(l => (
                      <tr key={l.id}>
                        <td>
                          <b>{l.recipient_email}</b>
                          {l.recipient_name && (
                            <>
                              <br />
                              <small style={{ color: 'var(--text-muted)' }}>{l.recipient_name}</small>
                            </>
                          )}
                        </td>
                        <td>
                          {l.subject}
                          {l.error_message && (
                            <>
                              <br />
                              <small style={{ color: '#ef4444' }}>{l.error_message}</small>
                            </>
                          )}
                        </td>
                        <td>
                          <span className="badge badge-blue">{l.template}</span>
                        </td>
                        <td>
                          <span
                            className={`dash-status ${
                              l.status === 'envoyé' ? 'is-success' : l.status === 'ignoré' ? 'is-warning' : 'is-danger'
                            }`}
                          >
                            {l.status}
                          </span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{fmtDt(l.sent_at || l.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="dash-empty">
                <span className="dash-empty-ico">
                  <i className="fa-regular fa-envelope" />
                </span>
                <p>Aucun email enregistré dans ce filtre.</p>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

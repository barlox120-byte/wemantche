import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ADMIN_ROLES, Auth } from '../../lib/auth';
import type { CustomOrder, EmailCampaign, EmailLogItem, Order, User } from '../../types';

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

type AudienceType =
  | 'all_clients'
  | 'catalog_buyers'
  | 'custom_buyers'
  | 'prospects'
  | 'admins'
  | 'custom_list';

const AUDIENCE_OPTIONS: Array<{ value: AudienceType; label: string; desc: string }> = [
  { value: 'all_clients', label: 'Tous les clients & acheteurs', desc: 'Comptes clients actifs + acheteurs catalogue & sur mesure' },
  { value: 'catalog_buyers', label: 'Acheteurs catalogue', desc: 'Clients ayant au moins une commande catalogue payée' },
  { value: 'custom_buyers', label: 'Clients sur mesure', desc: 'Clients ayant déposé une demande de rédaction sur mesure' },
  { value: 'prospects', label: 'Inscrits sans commande', desc: 'Comptes clients actifs n’ayant pas encore commandé' },
  { value: 'admins', label: 'Équipe d’administration', desc: 'Administrateurs, rédacteurs et modérateurs' },
  { value: 'custom_list', label: 'Liste personnalisée uniquement', desc: 'Uniquement les adresses saisies ci-dessous' },
];

const CAMPAIGN_PRESETS: Array<{
  label: string;
  subject: string;
  bodyText: string;
  ctaLabel: string;
  ctaUrl: string;
}> = [
  {
    label: 'Promo Catalogue',
    subject: 'Offre spéciale sur nos modèles de documents WEMANTCHE',
    bodyText:
      "Profitez d'une sélection de mémoires, rapports de stage et business plans prêts à l'emploi sur notre boutique.\n\nUtilisez le code WELCOME10 lors de votre prochaine commande pour bénéficier de 10% de réduction.",
    ctaLabel: 'Découvrir le catalogue',
    ctaUrl: '/catalogue',
  },
  {
    label: 'Rédaction Sur Mesure',
    subject: 'Confiez-nous la rédaction de votre mémoire ou dossier professionnel',
    bodyText:
      'Vous préparez un mémoire, un rapport de stage ou un business plan ? Notre équipe vous accompagne de la problématique jusqu’à la mise en forme finale.\n\nEstimez votre tarif en ligne en moins de 2 minutes via notre configurateur.',
    ctaLabel: 'Configurer ma commande',
    ctaUrl: '/commande-sur-mesure',
  },
  {
    label: 'Nouvel Article / Conseils',
    subject: 'Nouveaux conseils méthodologiques sur le blog WEMANTCHE',
    bodyText:
      'Découvrez nos derniers guides pratiques pour structurer vos travaux académiques, réussir vos soutenances et convaincre vos jurys ou investisseurs.',
    ctaLabel: 'Lire les articles',
    ctaUrl: '/blog',
  },
];

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function parseCustomEmailList(raw: string): string[] {
  return Array.from(
    new Set(
      String(raw || '')
        .split(/[\s,;]+/)
        .map(s => s.trim().toLowerCase())
        .filter(isValidEmail)
    )
  );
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
  const [smtp, setSmtp] = useState<SmtpStatus | null>(null);
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([]);
  const [logs, setLogs] = useState<EmailLogItem[]>([]);

  // Test email state
  const [testEmail, setTestEmail] = useState(() => Auth.session()?.email || 'contact@wemantche.com');
  const [testingSmtp, setTestingSmtp] = useState(false);

  // Campaign composer state
  const [audience, setAudience] = useState<AudienceType>('all_clients');
  const [customEmailsRaw, setCustomEmailsRaw] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [sendingCampaign, setSendingCampaign] = useState(false);

  // History tabs & filter
  const [historyTab, setHistoryTab] = useState<'campaigns' | 'logs'>('campaigns');
  const [logFilter, setLogFilter] = useState<string>('all');

  const fetchMailStatus = useCallback(async () => {
    setLoading(true);
    try {
      if (!Auth.getToken()) {
        await Auth.restoreSession();
      }
      const res = await fetch('/api/mail/status', {
        credentials: 'include',
        headers: { ...Auth.getAuthHeaders() },
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || `Erreur (${res.status})`);
      }
      setSmtp(json.smtp || null);
      setCampaigns(Array.isArray(json.campaigns) ? json.campaigns : []);
      setLogs(Array.isArray(json.logs) ? json.logs : []);
    } catch (err: any) {
      toast(err?.message || 'Impossible de charger la configuration email.', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void fetchMailStatus();
  }, [fetchMailStatus]);

  const parsedCustomEmails = useMemo(() => parseCustomEmailList(customEmailsRaw), [customEmailsRaw]);

  const estimatedRecipients = useMemo(() => {
    const set = new Set<string>();
    const add = (email?: string) => {
      const clean = String(email || '').trim().toLowerCase();
      if (isValidEmail(clean)) set.add(clean);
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

    if (audience === 'all_clients') {
      for (const u of users) {
        if (!u.deleted && u.status !== 'suspendu' && u.status !== 'désactivé' && !ADMIN_ROLES.includes(u.role)) {
          add(u.email);
        }
      }
      for (const o of orders) if (!o.deleted) add(o.customer_email);
      for (const co of customOrders) if (!co.deleted) add(co.customer_email);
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
  }, [audience, users, orders, customOrders, parsedCustomEmails]);

  const handleTestSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(testEmail)) {
      toast('Adresse email de test invalide.', 'error');
      return;
    }
    setTestingSmtp(true);
    try {
      if (!Auth.getToken()) await Auth.restoreSession();
      const res = await fetch('/api/mail/test', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'fetch',
          ...Auth.getAuthHeaders(),
        },
        body: JSON.stringify({ targetEmail: testEmail.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Échec du test SMTP.');
      toast(`Email de test envoyé à ${testEmail.trim()} !`);
      void fetchMailStatus();
    } catch (err: any) {
      toast(err?.message || 'Erreur lors du test SMTP.', 'error');
    } finally {
      setTestingSmtp(false);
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
      if (!Auth.getToken()) await Auth.restoreSession();
      const res = await fetch('/api/mail/send-campaign', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'fetch',
          ...Auth.getAuthHeaders(),
        },
        body: JSON.stringify({
          audience,
          customEmails: parsedCustomEmails,
          subject: subject.trim(),
          bodyText: bodyText.trim(),
          ctaLabel: ctaLabel.trim(),
          ctaUrl: ctaUrl.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Échec de l’envoi de la campagne.');
      toast(
        `Campagne envoyée : ${json.sentCount ?? 0}/${json.totalRecipients ?? estimatedRecipients.length} email(s) délivré(s).`
      );
      setSubject('');
      setBodyText('');
      setCtaLabel('');
      setCtaUrl('');
      setCustomEmailsRaw('');
      setShowPreview(false);
      await fetchMailStatus();
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de l’envoi de la campagne.', 'error');
    } finally {
      setSendingCampaign(false);
    }
  };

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
    if (logFilter === 'campaign') return logs.filter(l => l.template === 'campaign');
    return logs;
  }, [logs, logFilter]);

  const fmtDt = (ts?: number) =>
    ts
      ? new Date(ts).toLocaleString('fr-FR', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '—';

  const previewParagraphs = useMemo(
    () =>
      bodyText
        .split(/\n{2,}/)
        .map(p => p.trim())
        .filter(Boolean),
    [bodyText]
  );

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
              Envoi des codes OTP, inscriptions, confirmations de commande et campagnes marketing
            </p>
          </div>
          <span className={`dash-status ${smtp?.configured ? 'is-success' : 'is-warning'}`}>
            {loading ? 'Vérification…' : smtp?.configured ? 'SMTP connecté (SSL/TLS)' : 'SMTP_PASS à configurer'}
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
            <small style={{ color: 'var(--text-muted)', display: 'block' }}>Serveur entrant</small>
            <b>{smtp?.imapHost || 'mail.wemantche.com'}</b>
            <div style={{ fontSize: '.78rem', color: 'var(--text-muted)' }}>
              IMAP {smtp?.imapPort || 993} · POP3 {smtp?.pop3Port || 995}
            </div>
          </div>
        </div>

        {!loading && smtp && !smtp.configured && (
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
            <code>SMTP_PASS</code> (mot de passe de <b>{smtp.user}</b>) dans vos Secrets / <code>.env</code> pour activer
            l’envoi réel des OTP et campagnes.
          </div>
        )}

        <form onSubmit={handleTestSmtp} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="form-input"
            type="email"
            placeholder="Destinataire du test (ex : contact@wemantche.com)"
            value={testEmail}
            onChange={e => setTestEmail(e.target.value)}
            style={{ flex: 1, minWidth: 230 }}
          />
          <button type="submit" className="btn btn-outline btn-sm" disabled={testingSmtp}>
            <i className="fa-solid fa-paper-plane" /> {testingSmtp ? 'Envoi test…' : 'Tester l’envoi SMTP'}
          </button>
        </form>
      </div>

      {/* 2. Composer & lancer une campagne */}
      <div className="dash-card">
        <div className="dash-card-head">
          <div>
            <h3>
              <i className="fa-solid fa-bullhorn" /> Lancer une campagne email
            </h3>
            <p className="dash-card-sub">
              Ciblez vos clients, acheteurs ou prospects avec un modèle WEMANTCHE mis en page
            </p>
          </div>
          <span className="badge badge-blue" style={{ fontSize: '.82rem' }}>
            {estimatedRecipients.length} destinataire(s) ciblé(s)
          </span>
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
                setSubject(p.subject);
                setBodyText(p.bodyText);
                setCtaLabel(p.ctaLabel);
                setCtaUrl(p.ctaUrl);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSendCampaign}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="camp-audience">
                Audience cible
              </label>
              <select
                id="camp-audience"
                className="form-select"
                value={audience}
                onChange={e => setAudience(e.target.value as AudienceType)}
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
            <div className="form-group">
              <label className="form-label" htmlFor="camp-extra-emails">
                {audience === 'custom_list' ? 'Liste des emails *' : 'Emails supplémentaires (optionnel)'}
              </label>
              <input
                id="camp-extra-emails"
                className="form-input"
                type="text"
                placeholder="ex: client1@gmail.com, client2@yahoo.fr"
                value={customEmailsRaw}
                onChange={e => setCustomEmailsRaw(e.target.value)}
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
              placeholder="Ex : -15% sur tous les business plans cette semaine"
              value={subject}
              onChange={e => setSubject(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="camp-body">
              Message * <small style={{ color: 'var(--text-muted)' }}>(séparez les paragraphes par une ligne vide)</small>
            </label>
            <textarea
              id="camp-body"
              className="form-textarea"
              required
              rows={6}
              placeholder="Rédigez le contenu de votre campagne…"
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
              <div style={{ padding: 22 }}>
                <h4 style={{ margin: '0 0 12px', fontSize: '1.08rem', color: '#0f172a' }}>
                  {subject || 'Objet de votre campagne'}
                </h4>
                <p style={{ margin: '0 0 12px', fontWeight: 600, fontSize: '.9rem', color: '#0f172a' }}>
                  Bonjour [Nom du destinataire],
                </p>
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

      {/* 3. Historique des campagnes & journal des envois */}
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

        {historyTab === 'campaigns' ? (
          campaigns.length ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Objet</th>
                    <th>Audience</th>
                    <th>Envoyés</th>
                    <th>Statut</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map(c => (
                    <tr key={c.id}>
                      <td>
                        <b>{c.subject}</b>
                        <br />
                        <small style={{ color: 'var(--text-muted)' }}>Par {c.sent_by || 'admin'}</small>
                      </td>
                      <td>{AUDIENCE_OPTIONS.find(o => o.value === c.audience)?.label || c.audience}</td>
                      <td>
                        <b>{c.sent_count}</b> / {c.recipients_count}
                        {c.failed_count > 0 && (
                          <small style={{ color: '#ef4444', marginLeft: 6 }}>({c.failed_count} échec)</small>
                        )}
                      </td>
                      <td>
                        <span
                          className={`dash-status ${
                            c.status === 'envoyée' ? 'is-success' : c.status === 'échec' ? 'is-danger' : 'is-warning'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{fmtDt(c.sent_at || c.created_at)}</td>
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
              <p>Aucune campagne email envoyée pour le moment.</p>
            </div>
          )
        ) : (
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

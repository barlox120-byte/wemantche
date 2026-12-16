import nodemailer, { type Transporter } from 'nodemailer';
import { Db } from './db.ts';

export interface SmtpPublicInfo {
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

export interface SendEmailInput {
  to: string;
  toName?: string;
  subject: string;
  template: string;
  html: string;
  text: string;
  campaignId?: string;
}

export interface SendEmailResult {
  sent: boolean;
  skipped?: boolean;
  error?: string;
  messageId?: string;
}

function getEnv(key: string, fallback = ''): string {
  const val = process.env[key];
  return val !== undefined ? String(val).trim() : fallback;
}

export function getSmtpConfig() {
  const host = getEnv('SMTP_HOST', 'mail.wemantche.com');
  const portRaw = parseInt(getEnv('SMTP_PORT', '465'), 10);
  const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 465;
  const secureEnv = getEnv('SMTP_SECURE', '');
  const secure = secureEnv !== '' ? secureEnv.toLowerCase() === 'true' : port === 465;
  const user = getEnv('SMTP_USER', 'contact@wemantche.com');
  const pass = getEnv('SMTP_PASSWORD') || getEnv('SMTP_PASS') || getEnv('MAIL_PASSWORD');
  const fromEmail = getEnv('SMTP_FROM_EMAIL', user || 'contact@wemantche.com');
  const fromName = getEnv('SMTP_FROM_NAME', 'WEMANTCHE REDACTION');
  return { host, port, secure, user, pass, fromEmail, fromName };
}

export function isSmtpConfigured(): boolean {
  const cfg = getSmtpConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass);
}

export function getSmtpPublicInfo(): SmtpPublicInfo {
  const cfg = getSmtpConfig();
  return {
    configured: Boolean(cfg.host && cfg.user && cfg.pass),
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    user: cfg.user,
    fromEmail: cfg.fromEmail,
    fromName: cfg.fromName,
    imapHost: getEnv('IMAP_HOST', cfg.host || 'mail.wemantche.com'),
    imapPort: parseInt(getEnv('IMAP_PORT', '993'), 10) || 993,
    pop3Port: parseInt(getEnv('POP3_PORT', '995'), 10) || 995,
  };
}

let cachedTransportKey = '';
let cachedTransporter: Transporter | null = null;

function getTransporter() {
  const cfg = getSmtpConfig();
  if (!cfg.pass) return null;
  const sig = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}:${cfg.pass.length}`;
  if (!cachedTransporter || cachedTransportKey !== sig) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      pool: true,
      maxConnections: 2,
      maxMessages: 100,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
    cachedTransportKey = sig;
  }
  return { transporter: cachedTransporter, cfg };
}

export function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeEmailCtaUrl(rawUrl: string, appUrl = ''): string {
  const val = String(rawUrl || '').trim();
  if (!val) return '';
  if (val.startsWith('/') && !val.startsWith('//')) {
    const base = appUrl.replace(/\/+$/, '');
    return base ? `${base}${val}` : val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject invalid schemes
  }
  return '';
}

export function isValidEmailAddress(email: string): boolean {
  const s = String(email || '').trim();
  return s.length > 3 && s.length <= 180 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export function maskEmailAddress(email: string): string {
  const clean = String(email || '').trim();
  const at = clean.indexOf('@');
  if (at <= 1) return clean;
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'•'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

export function resolveBaseAppUrl(fallback = 'https://wemantche.com'): string {
  const raw = getEnv('APP_URL', '');
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Ignore invalid APP_URL
    }
  }
  return fallback;
}

export interface BrandedEmailOptions {
  preheader?: string;
  heading: string;
  bannerUrl?: string;
  greeting?: string;
  paragraphs: string[];
  codeBox?: { code: string; caption?: string };
  infoRows?: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}

export function renderBrandedEmail(opts: BrandedEmailOptions): { html: string; text: string } {
  const appUrl = resolveBaseAppUrl();
  const safeHeading = escapeHtml(opts.heading);
  const safeGreeting = opts.greeting ? escapeHtml(opts.greeting) : '';
  const safePreheader = opts.preheader ? escapeHtml(opts.preheader) : safeHeading;
  const safeBannerUrl = opts.bannerUrl ? sanitizeEmailCtaUrl(opts.bannerUrl, appUrl) : '';
  const safeCtaUrl = opts.ctaUrl ? sanitizeEmailCtaUrl(opts.ctaUrl, appUrl) : '';
  const safeCtaLabel = opts.ctaLabel ? escapeHtml(opts.ctaLabel) : '';
  const safeFooter = escapeHtml(
    opts.footerNote ||
      'Cet email vous a été envoyé par WEMANTCHE REDACTION. Pour toute question, répondez directement à contact@wemantche.com.'
  );

  const paragraphsHtml = opts.paragraphs
    .map(p => p.trim())
    .filter(Boolean)
    .map(
      p =>
        `<p style="margin:0 0 14px;color:#334155;font-size:15px;line-height:1.65;">${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`
    )
    .join('\n');

  const codeHtml = opts.codeBox
    ? `<div style="margin:22px 0;padding:20px;background:#eff6ff;border:1px dashed #2563eb;border-radius:12px;text-align:center;">
        <div style="font-family:'Courier New',monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#1e3a8a;">${escapeHtml(opts.codeBox.code)}</div>
        ${opts.codeBox.caption ? `<div style="margin-top:8px;font-size:13px;color:#475569;">${escapeHtml(opts.codeBox.caption)}</div>` : ''}
      </div>`
    : '';

  const infoHtml =
    opts.infoRows && opts.infoRows.length > 0
      ? `<table role="presentation" style="width:100%;border-collapse:collapse;margin:18px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
          ${opts.infoRows
            .map(
              r =>
                `<tr>
                  <td style="padding:10px 14px;font-size:13px;color:#64748b;border-bottom:1px solid #e2e8f0;width:38%;">${escapeHtml(r.label)}</td>
                  <td style="padding:10px 14px;font-size:14px;font-weight:700;color:#0f172a;border-bottom:1px solid #e2e8f0;">${escapeHtml(r.value)}</td>
                </tr>`
            )
            .join('')}
        </table>`
      : '';

  const ctaHtml =
    safeCtaUrl && safeCtaLabel
      ? `<div style="margin:24px 0 10px;text-align:center;">
          <a href="${escapeHtml(safeCtaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;border-radius:10px;">
            ${safeCtaLabel}
          </a>
        </div>`
      : '';

  const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${safePreheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%);padding:24px 28px;color:#ffffff;">
              <div style="font-size:18px;font-weight:800;letter-spacing:0.3px;">WEMANTCHE <span style="color:#93c5fd;">REDACTION</span></div>
              <div style="margin-top:4px;font-size:12px;color:#cbd5e1;">Documents académiques &amp; professionnels sur mesure</div>
            </td>
          </tr>
          ${
            safeBannerUrl
              ? `<tr><td style="padding:0;line-height:0;background:#0f172a;"><img src="${escapeHtml(safeBannerUrl)}" alt="${safeHeading}" style="display:block;width:100%;max-height:240px;object-fit:cover;border:0;" /></td></tr>`
              : ''
          }
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 16px;font-size:21px;line-height:1.35;color:#0f172a;">${safeHeading}</h1>
              ${safeGreeting ? `<p style="margin:0 0 14px;font-size:15px;font-weight:600;color:#0f172a;">${safeGreeting}</p>` : ''}
              ${paragraphsHtml}
              ${codeHtml}
              ${infoHtml}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.6;color:#64748b;">
              ${safeFooter}<br/>
              <span style="color:#94a3b8;">© ${new Date().getFullYear()} WEMANTCHE REDACTION · contact@wemantche.com</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textParts: string[] = ['WEMANTCHE REDACTION', opts.heading, ''];
  if (opts.greeting) textParts.push(opts.greeting, '');
  textParts.push(...opts.paragraphs);
  if (opts.codeBox) {
    textParts.push('', `CODE : ${opts.codeBox.code}`, opts.codeBox.caption || '');
  }
  if (opts.infoRows?.length) {
    textParts.push('', ...opts.infoRows.map(r => `- ${r.label} : ${r.value}`));
  }
  if (safeCtaUrl && opts.ctaLabel) {
    textParts.push('', `${opts.ctaLabel} : ${safeCtaUrl}`);
  }
  textParts.push('', opts.footerNote || 'Contact : contact@wemantche.com');

  return { html, text: textParts.filter(Boolean).join('\n') };
}

async function writeEmailLog(entry: {
  campaignId?: string;
  to: string;
  toName?: string;
  template: string;
  subject: string;
  status: string;
  errorMessage?: string;
}) {
  try {
    await Db.create('email_logs', {
      campaign_id: entry.campaignId || '',
      recipient_email: entry.to.toLowerCase(),
      recipient_name: entry.toName || '',
      template: entry.template || 'custom',
      subject: entry.subject.slice(0, 220),
      status: entry.status,
      error_message: (entry.errorMessage || '').slice(0, 320),
      sent_at: Date.now(),
    });
  } catch {
    // Logging should never crash email pipeline
  }
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const to = String(input.to || '').trim();
  if (!isValidEmailAddress(to)) {
    const err = 'Adresse email destinataire invalide.';
    await writeEmailLog({
      campaignId: input.campaignId,
      to: to || 'invalide',
      toName: input.toName,
      template: input.template,
      subject: input.subject,
      status: 'échec',
      errorMessage: err,
    });
    return { sent: false, error: err };
  }

  const transportPair = getTransporter();
  if (!transportPair) {
    const err = 'Mot de passe SMTP (SMTP_PASSWORD) non configuré sur le serveur.';
    await writeEmailLog({
      campaignId: input.campaignId,
      to,
      toName: input.toName,
      template: input.template,
      subject: input.subject,
      status: 'ignoré',
      errorMessage: err,
    });
    return { sent: false, skipped: true, error: err };
  }

  const { transporter, cfg } = transportPair;
  try {
    const headers: Record<string, string> = {
      'X-Auto-Response-Suppress': 'OOF, AutoReply',
    };
    if (input.template === 'campaign') {
      headers.Precedence = 'bulk';
    }
    const info = await transporter.sendMail({
      from: `"${cfg.fromName.replace(/"/g, '')}" <${cfg.fromEmail}>`,
      replyTo: cfg.fromEmail,
      to: input.toName ? `"${input.toName.replace(/"/g, '')}" <${to}>` : to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      headers,
    });
    await writeEmailLog({
      campaignId: input.campaignId,
      to,
      toName: input.toName,
      template: input.template,
      subject: input.subject,
      status: 'envoyé',
    });
    return { sent: true, messageId: info?.messageId };
  } catch (err: any) {
    const safeMsg = String(err?.message || 'Erreur SMTP lors de l’envoi.').slice(0, 280);
    await writeEmailLog({
      campaignId: input.campaignId,
      to,
      toName: input.toName,
      template: input.template,
      subject: input.subject,
      status: 'échec',
      errorMessage: safeMsg,
    });
    return { sent: false, error: safeMsg };
  }
}

export async function sendLoginOtpEmail(opts: {
  to: string;
  name?: string;
  code: string;
  expiresMinutes?: number;
}) {
  const mins = opts.expiresMinutes ?? 10;
  const { html, text } = renderBrandedEmail({
    preheader: `Votre code de connexion OTP WEMANTCHE : ${opts.code}`,
    heading: 'Votre code de vérification à la connexion',
    greeting: `Bonjour ${opts.name || 'cher utilisateur'},`,
    paragraphs: [
      'Une tentative de connexion à votre espace WEMANTCHE REDACTION vient d’être effectuée.',
      'Saisissez le code à usage unique ci-dessous pour finaliser votre connexion :',
    ],
    codeBox: {
      code: opts.code,
      caption: `Ce code expire dans ${mins} minutes. Ne le partagez avec personne.`,
    },
    footerNote:
      'Si vous n’êtes pas à l’origine de cette connexion, changez immédiatement votre mot de passe ou contactez contact@wemantche.com.',
  });

  return sendEmail({
    to: opts.to,
    toName: opts.name,
    subject: `${opts.code} — Code de connexion WEMANTCHE REDACTION`,
    template: 'otp_login',
    html,
    text,
  });
}

export async function sendRegistrationOtpEmail(opts: {
  to: string;
  name?: string;
  code: string;
  expiresMinutes?: number;
}) {
  const mins = opts.expiresMinutes ?? 10;
  const { html, text } = renderBrandedEmail({
    preheader: `Code de confirmation d’inscription WEMANTCHE : ${opts.code}`,
    heading: 'Confirmez votre inscription avec ce code OTP',
    greeting: `Bonjour ${opts.name || 'cher utilisateur'},`,
    paragraphs: [
      'Merci de créer votre compte sur WEMANTCHE REDACTION.',
      'Pour vérifier votre adresse email et activer votre espace client, saisissez le code à 6 chiffres ci-dessous :',
    ],
    codeBox: {
      code: opts.code,
      caption: `Ce code expire dans ${mins} minutes. Ne le partagez avec personne.`,
    },
    footerNote:
      'Si vous n’êtes pas à l’origine de cette inscription, vous pouvez ignorer cet email en toute sécurité.',
  });

  return sendEmail({
    to: opts.to,
    toName: opts.name,
    subject: `${opts.code} — Confirmation d’inscription WEMANTCHE REDACTION`,
    template: 'otp_register',
    html,
    text,
  });
}

export async function sendPasswordResetOtpEmail(opts: {
  to: string;
  name?: string;
  code: string;
  expiresMinutes?: number;
}) {
  const mins = opts.expiresMinutes ?? 15;
  const { html, text } = renderBrandedEmail({
    preheader: `Code de réinitialisation de mot de passe : ${opts.code}`,
    heading: 'Réinitialisation de votre mot de passe',
    greeting: `Bonjour ${opts.name || 'cher utilisateur'},`,
    paragraphs: [
      'Vous avez demandé à réinitialiser le mot de passe de votre compte WEMANTCHE REDACTION.',
      'Utilisez le code de sécurité ci-dessous pour définir votre nouveau mot de passe :',
    ],
    codeBox: {
      code: opts.code,
      caption: `Valable ${mins} minutes.`,
    },
    footerNote:
      'Si vous n’avez pas demandé cette réinitialisation, vous pouvez ignorer cet email en toute sécurité.',
  });

  return sendEmail({
    to: opts.to,
    toName: opts.name,
    subject: `${opts.code} — Réinitialisation de mot de passe WEMANTCHE`,
    template: 'otp_reset',
    html,
    text,
  });
}

export async function sendWelcomeEmail(opts: { to: string; name: string; appUrl?: string }) {
  const baseUrl = opts.appUrl || resolveBaseAppUrl();
  const { html, text } = renderBrandedEmail({
    preheader: 'Bienvenue chez WEMANTCHE REDACTION — Votre compte est prêt',
    heading: 'Bienvenue sur WEMANTCHE REDACTION !',
    greeting: `Bonjour ${opts.name},`,
    paragraphs: [
      'Votre compte client a bien été créé et confirmé. Vous pouvez dès maintenant accéder au catalogue de documents académiques et professionnels ou configurer une rédaction sur mesure.',
      'Vous pouvez désormais vous connecter à tout moment avec votre adresse email et votre mot de passe.',
    ],
    ctaLabel: 'Accéder à mon espace client',
    ctaUrl: `${baseUrl}/espace-client`,
  });

  return sendEmail({
    to: opts.to,
    toName: opts.name,
    subject: 'Bienvenue sur WEMANTCHE REDACTION !',
    template: 'welcome',
    html,
    text,
  });
}

export async function sendNewRegistrationAdminEmail(opts: {
  name: string;
  email: string;
  phone?: string;
  appUrl?: string;
}) {
  const cfg = getSmtpConfig();
  const adminEmail = getEnv('ADMIN_ALERT_EMAIL', cfg.user || 'contact@wemantche.com');
  if (!isValidEmailAddress(adminEmail)) return { sent: false, skipped: true };
  const baseUrl = opts.appUrl || resolveBaseAppUrl();
  const { html, text } = renderBrandedEmail({
    preheader: `Nouvelle inscription client : ${opts.name}`,
    heading: 'Nouvelle inscription sur la plateforme',
    paragraphs: ['Un nouveau client vient de s’inscrire sur WEMANTCHE REDACTION.'],
    infoRows: [
      { label: 'Nom', value: opts.name },
      { label: 'Email', value: opts.email },
      { label: 'Téléphone / WhatsApp', value: opts.phone || 'Non renseigné' },
    ],
    ctaLabel: 'Ouvrir l’administration',
    ctaUrl: `${baseUrl}/admin`,
  });

  return sendEmail({
    to: adminEmail,
    toName: 'Administration WEMANTCHE',
    subject: `Nouvelle inscription : ${opts.name}`,
    template: 'admin_notice',
    html,
    text,
  });
}

export async function sendPasswordChangedEmail(opts: { to: string; name?: string; appUrl?: string }) {
  const baseUrl = opts.appUrl || resolveBaseAppUrl();
  const { html, text } = renderBrandedEmail({
    preheader: 'Confirmation de modification de votre mot de passe',
    heading: 'Votre mot de passe a été modifié',
    greeting: `Bonjour ${opts.name || 'cher utilisateur'},`,
    paragraphs: [
      'Nous vous confirmons que le mot de passe de votre compte WEMANTCHE REDACTION vient d’être mis à jour.',
      'Si vous n’êtes pas à l’origine de cette modification, contactez immédiatement notre support à contact@wemantche.com.',
    ],
    ctaLabel: 'Me connecter',
    ctaUrl: `${baseUrl}/connexion`,
  });

  return sendEmail({
    to: opts.to,
    toName: opts.name,
    subject: 'Confirmation : mot de passe modifié — WEMANTCHE',
    template: 'password_changed',
    html,
    text,
  });
}

export async function sendCatalogOrderConfirmationEmail(opts: {
  order: Record<string, any>;
  isFree?: boolean;
  appUrl?: string;
}) {
  const o = opts.order;
  const email = String(o.customer_email || '').trim();
  if (!isValidEmailAddress(email)) return { sent: false, skipped: true };
  const baseUrl = opts.appUrl || resolveBaseAppUrl();
  const rawItems = Array.isArray(o.items) ? o.items : [];
  const itemLabels = rawItems
    .map((entry: any) => {
      let obj = entry;
      if (typeof entry === 'string') {
        try {
          obj = JSON.parse(entry);
        } catch {
          return entry.trim();
        }
      }
      if (obj && typeof obj === 'object') {
        const title = String(obj.title || obj.name || 'Document').trim();
        const qty = Number(obj.qty || 1);
        return qty > 1 ? `${title} (×${qty})` : title;
      }
      return '';
    })
    .filter(Boolean);
  const totalTxt = new Intl.NumberFormat('fr-FR').format(Math.round(Number(o.total) || 0)) + ' FCFA';
  const { html, text } = renderBrandedEmail({
    preheader: `Commande ${o.order_number} confirmée`,
    heading: `Commande ${o.order_number || ''} confirmée`,
    greeting: `Bonjour ${o.customer_name || 'Client'},`,
    paragraphs: [
      opts.isFree
        ? 'Votre commande gratuite a bien été validée. Vos documents sont disponibles immédiatement dans votre espace client.'
        : 'Nous avons bien reçu votre paiement. Vos documents sont prêts au téléchargement dans votre espace client.',
    ],
    infoRows: [
      { label: 'Numéro de commande', value: String(o.order_number || o.id || '') },
      { label: 'Documents', value: itemLabels.join(', ') || 'Documents du catalogue' },
      { label: 'Montant total', value: opts.isFree ? 'Gratuit' : totalTxt },
      { label: 'Statut', value: String(o.status || 'payée') },
    ],
    ctaLabel: 'Télécharger mes documents',
    ctaUrl: `${baseUrl}/espace-client`,
  });

  return sendEmail({
    to: email,
    toName: o.customer_name,
    subject: `Commande confirmée — ${o.order_number || 'WEMANTCHE'}`,
    template: 'order_confirmed',
    html,
    text,
  });
}

export async function sendCustomOrderConfirmationEmail(opts: {
  order: Record<string, any>;
  appUrl?: string;
}) {
  const o = opts.order;
  const email = String(o.customer_email || '').trim();
  if (!isValidEmailAddress(email)) return { sent: false, skipped: true };
  const baseUrl = opts.appUrl || resolveBaseAppUrl();
  const totalTxt =
    new Intl.NumberFormat('fr-FR').format(Math.round(Number(o.estimated_price) || 0)) + ' FCFA';
  const { html, text } = renderBrandedEmail({
    preheader: `Commande sur mesure ${o.order_number} enregistrée`,
    heading: `Commande sur mesure ${o.order_number || ''} confirmée`,
    greeting: `Bonjour ${o.customer_name || 'Client'},`,
    paragraphs: [
      'Votre paiement a été confirmé et votre dossier sur mesure a été transmis à notre équipe rédactionnelle.',
      'Vous pouvez suivre chaque étape d’avancement et récupérer votre document final depuis votre espace client.',
    ],
    infoRows: [
      { label: 'Référence', value: String(o.order_number || o.id || '') },
      { label: 'Prestation', value: String(o.doc_type || 'Document sur mesure') },
      { label: 'Délai demandé', value: String(o.deadline || 'Standard') },
      { label: 'Montant payé', value: totalTxt },
    ],
    ctaLabel: 'Suivre ma commande',
    ctaUrl: `${baseUrl}/espace-client`,
  });

  return sendEmail({
    to: email,
    toName: o.customer_name,
    subject: `Commande sur mesure payée — ${o.order_number || 'WEMANTCHE'}`,
    template: 'custom_order_confirmed',
    html,
    text,
  });
}

export async function sendDeliveryReadyEmail(opts: {
  to: string;
  name?: string;
  orderNumber?: string;
  docType?: string;
  fileName?: string;
  appUrl?: string;
}) {
  const baseUrl = opts.appUrl || resolveBaseAppUrl();
  const { html, text } = renderBrandedEmail({
    preheader: `Votre document ${opts.orderNumber || ''} est prêt`,
    heading: 'Votre document final est disponible !',
    greeting: `Bonjour ${opts.name || 'Client'},`,
    paragraphs: [
      `Bonne nouvelle : la rédaction de votre commande ${opts.orderNumber || ''} (${opts.docType || 'document sur mesure'}) est terminée.`,
      'Connectez-vous à votre espace client pour télécharger votre fichier livré.',
    ],
    infoRows: [
      { label: 'Commande', value: opts.orderNumber || '—' },
      { label: 'Document', value: opts.docType || 'Sur mesure' },
      ...(opts.fileName ? [{ label: 'Fichier livré', value: opts.fileName }] : []),
    ],
    ctaLabel: 'Télécharger mon document',
    ctaUrl: `${baseUrl}/espace-client`,
  });

  return sendEmail({
    to: opts.to,
    toName: opts.name,
    subject: `Votre document est prêt — ${opts.orderNumber || 'WEMANTCHE'}`,
    template: 'delivery_ready',
    html,
    text,
  });
}

export async function sendNewsletterSubscribedEmail(opts: {
  to: string;
  name?: string;
  appUrl?: string;
}) {
  if (!isSmtpConfigured()) return { sent: false, skipped: true };
  const baseUrl = opts.appUrl || resolveBaseAppUrl();
  const { html, text } = renderBrandedEmail({
    preheader: 'Votre inscription à la newsletter WEMANTCHE REDACTION est confirmée',
    heading: 'Bienvenue dans notre newsletter !',
    greeting: `Bonjour ${opts.name || 'cher lecteur'},`,
    paragraphs: [
      'Votre inscription à la newsletter WEMANTCHE REDACTION est bien enregistrée.',
      'Vous recevrez nos nouveaux modèles académiques et professionnels, nos conseils de rédaction et nos offres privilèges.',
    ],
    ctaLabel: 'Découvrir le catalogue',
    ctaUrl: `${baseUrl}/catalogue`,
  });

  return sendEmail({
    to: opts.to,
    toName: opts.name,
    subject: 'Inscription confirmée — Newsletter WEMANTCHE REDACTION',
    template: 'newsletter_welcome',
    html,
    text,
  });
}

export async function sendContactNotificationEmails(opts: {
  name: string;
  email: string;
  subject: string;
  message: string;
  source?: string;
  appUrl?: string;
}) {
  if (!isSmtpConfigured()) return { clientSent: false, adminSent: false, skipped: true };
  const baseUrl = opts.appUrl || resolveBaseAppUrl();
  const cfg = getSmtpConfig();
  const adminEmail = getEnv('ADMIN_ALERT_EMAIL', cfg.user || 'contact@wemantche.com');
  const sourceLabel = opts.source === 'espace_client' ? 'Espace Client' : 'Page Contact';

  const clientRendered = renderBrandedEmail({
    preheader: `Nous avons bien reçu votre message : ${opts.subject}`,
    heading: 'Votre message a bien été transmis à notre équipe',
    greeting: `Bonjour ${opts.name || 'cher utilisateur'},`,
    paragraphs: [
      'Nous avons bien reçu votre demande et notre équipe éditoriale vous répondra sous 24 heures ouvrées.',
      `Objet : ${opts.subject}`,
    ],
    ctaLabel: 'Visiter mon espace client',
    ctaUrl: `${baseUrl}/espace-client`,
  });

  const adminRendered = renderBrandedEmail({
    preheader: `Nouveau message (${sourceLabel}) : ${opts.subject}`,
    heading: `Nouveau message support (${sourceLabel})`,
    paragraphs: [opts.message],
    infoRows: [
      { label: 'Expéditeur', value: opts.name || 'Visiteur' },
      { label: 'Email', value: opts.email },
      { label: 'Objet', value: opts.subject },
      { label: 'Source', value: sourceLabel },
    ],
    ctaLabel: 'Répondre dans l’admin',
    ctaUrl: `${baseUrl}/admin`,
  });

  const [clientRes, adminRes] = await Promise.all([
    isValidEmailAddress(opts.email)
      ? sendEmail({
          to: opts.email,
          toName: opts.name,
          subject: `Accusé de réception : ${opts.subject} — WEMANTCHE REDACTION`,
          template: 'contact_confirmation',
          html: clientRendered.html,
          text: clientRendered.text,
        })
      : Promise.resolve({ sent: false }),
    isValidEmailAddress(adminEmail)
      ? sendEmail({
          to: adminEmail,
          toName: 'Support WEMANTCHE',
          subject: `[Contact] ${opts.subject} — ${opts.name || opts.email}`,
          template: 'contact_admin',
          html: adminRendered.html,
          text: adminRendered.text,
        })
      : Promise.resolve({ sent: false }),
  ]);

  return { clientSent: clientRes.sent, adminSent: adminRes.sent };
}

export async function sendNewOrderAdminEmail(opts: {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  kind: 'catalog' | 'custom';
  amountLabel: string;
  summary: string;
  appUrl?: string;
}) {
  if (!isSmtpConfigured()) return { sent: false, skipped: true };
  const cfg = getSmtpConfig();
  const adminEmail = getEnv('ADMIN_ALERT_EMAIL', cfg.user || 'contact@wemantche.com');
  if (!isValidEmailAddress(adminEmail)) return { sent: false, skipped: true };
  const baseUrl = opts.appUrl || resolveBaseAppUrl();
  const title =
    opts.kind === 'custom'
      ? `Nouvelle commande sur mesure payée — ${opts.orderNumber}`
      : `Nouvelle commande catalogue — ${opts.orderNumber}`;

  const { html, text } = renderBrandedEmail({
    preheader: `${title} (${opts.amountLabel})`,
    heading: title,
    paragraphs: [opts.summary],
    infoRows: [
      { label: 'Référence', value: opts.orderNumber },
      { label: 'Client', value: `${opts.customerName} (${opts.customerEmail})` },
      { label: 'Montant', value: opts.amountLabel },
    ],
    ctaLabel: 'Gérer dans l’administration',
    ctaUrl: `${baseUrl}/admin`,
  });

  return sendEmail({
    to: adminEmail,
    toName: 'Administration WEMANTCHE',
    subject: title,
    template: 'admin_order_notice',
    html,
    text,
  });
}

export async function sendWriterAccountCreatedEmail(opts: {
  to: string;
  name?: string;
  appUrl?: string;
}) {
  if (!isSmtpConfigured() || !isValidEmailAddress(opts.to)) {
    return { sent: false, skipped: true };
  }
  const baseUrl = opts.appUrl || resolveBaseAppUrl();
  const { html, text } = renderBrandedEmail({
    preheader: 'Votre espace rédacteur WEMANTCHE REDACTION est activé',
    heading: 'Bienvenue dans l’équipe rédactionnelle !',
    greeting: `Bonjour ${opts.name || 'Rédacteur'},`,
    paragraphs: [
      'Un compte rédacteur vient de vous être attribué par l’administration WEMANTCHE REDACTION.',
      'Connectez-vous avec votre adresse email et le mot de passe transmis par l’administrateur pour consulter les commandes qui vous sont confiées et déposer vos livrables.',
    ],
    infoRows: [
      { label: 'Identifiant', value: opts.to },
      { label: 'Espace dédié', value: `${baseUrl}/espace-redacteur` },
    ],
    ctaLabel: 'Accéder à mon espace rédaction',
    ctaUrl: `${baseUrl}/espace-redacteur`,
  });

  return sendEmail({
    to: opts.to,
    toName: opts.name,
    subject: 'Activation de votre espace rédacteur — WEMANTCHE REDACTION',
    template: 'writer_welcome',
    html,
    text,
  });
}

export async function sendWriterAssignmentEmail(opts: {
  to: string;
  name?: string;
  orderNumber?: string;
  docType?: string;
  subjectTitle?: string;
  deadline?: string;
  appUrl?: string;
}) {
  if (!isSmtpConfigured() || !isValidEmailAddress(opts.to)) {
    return { sent: false, skipped: true };
  }
  const baseUrl = opts.appUrl || resolveBaseAppUrl();
  const ref = opts.orderNumber || 'Commande';
  const { html, text } = renderBrandedEmail({
    preheader: `Nouvelle commande attribuée : ${ref}`,
    heading: `Nouvelle commande attribuée — ${ref}`,
    greeting: `Bonjour ${opts.name || 'Rédacteur'},`,
    paragraphs: [
      `L’administration vient de vous attribuer la commande ${ref}.`,
      'Consultez le cahier des charges complet, ajoutez vos notes internes et déposez le livrable final depuis votre espace rédaction.',
    ],
    infoRows: [
      { label: 'Référence', value: ref },
      { label: 'Prestation', value: opts.docType || 'Commande' },
      ...(opts.subjectTitle ? [{ label: 'Sujet / Détail', value: opts.subjectTitle }] : []),
      ...(opts.deadline ? [{ label: 'Délai', value: opts.deadline }] : []),
    ],
    ctaLabel: 'Ouvrir mon espace rédaction',
    ctaUrl: `${baseUrl}/espace-redacteur`,
  });

  return sendEmail({
    to: opts.to,
    toName: opts.name,
    subject: `Commande attribuée (${ref}) — WEMANTCHE REDACTION`,
    template: 'writer_assigned',
    html,
    text,
  });
}


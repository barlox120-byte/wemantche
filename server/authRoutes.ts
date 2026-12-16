import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { Db } from './db.ts';
import {
  interpolateCampaignTokens,
  sanitizeCampaignUrl,
} from '../src/lib/campaignEmail.ts';
import {
  getSmtpConfig,
  getSmtpPublicInfo,
  isSmtpConfigured,
  isValidEmailAddress,
  maskEmailAddress,
  renderBrandedEmail,
  resolveBaseAppUrl,
  sendContactNotificationEmails,
  sendDeliveryReadyEmail,
  sendEmail,
  sendLoginOtpEmail,
  sendNewRegistrationAdminEmail,
  sendNewsletterSubscribedEmail,
  sendPasswordChangedEmail,
  sendPasswordResetOtpEmail,
  sendRegistrationOtpEmail,
  sendWelcomeEmail,
  sendWriterAssignmentEmail,
} from './mailer.ts';

export const ADMIN_ROLES = new Set(['admin', 'super_admin', 'moderateur', 'support']);
export const WRITER_ROLES = new Set(['redacteur']);
export const STAFF_ROLES = new Set(['admin', 'super_admin', 'moderateur', 'support', 'redacteur']);
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 heures
const OTP_LOGIN_TTL_MS = 1000 * 60 * 10; // 10 minutes
const OTP_RESET_TTL_MS = 1000 * 60 * 15; // 15 minutes
const OTP_MAX_ATTEMPTS = 5;
const PBKDF2_ITERATIONS = 120_000;

let fallbackSessionSecret: Buffer | null = null;

function getSessionSecret(): Buffer {
  const configured = String(process.env.SESSION_SECRET || '').trim();
  if (configured.length >= 16) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  if (!fallbackSessionSecret) {
    fallbackSessionSecret = crypto.randomBytes(32);
  }
  return fallbackSessionSecret;
}

export function hashPasswordServer(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 32, 'sha256').toString('hex');
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${salt}$${derived}`;
}

export function verifyPasswordServer(
  password: string,
  storedHash: string
): { ok: boolean; needsUpgrade: boolean } {
  const cleanStored = String(storedHash || '').trim();
  if (!cleanStored || !password) return { ok: false, needsUpgrade: false };

  if (cleanStored.startsWith('pbkdf2_sha256$')) {
    const parts = cleanStored.split('$');
    if (parts.length !== 4) return { ok: false, needsUpgrade: false };
    const iter = parseInt(parts[1], 10);
    const salt = parts[2];
    const expectedHex = parts[3];
    if (!Number.isFinite(iter) || iter < 1000 || !salt || !/^[a-f0-9]+$/i.test(expectedHex)) {
      return { ok: false, needsUpgrade: false };
    }
    const derived = crypto.pbkdf2Sync(password, salt, iter, expectedHex.length / 2, 'sha256');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expectedBuf.length) return { ok: false, needsUpgrade: false };
    return {
      ok: crypto.timingSafeEqual(derived, expectedBuf),
      needsUpgrade: iter < PBKDF2_ITERATIONS,
    };
  }

  // Legacy client SHA-256('wemantche::' + password) compatibility with automatic server upgrade
  if (/^[a-f0-9]{64}$/i.test(cleanStored)) {
    const legacy = crypto.createHash('sha256').update('wemantche::' + password).digest();
    const expectedBuf = Buffer.from(cleanStored, 'hex');
    if (legacy.length === expectedBuf.length && crypto.timingSafeEqual(legacy, expectedBuf)) {
      return { ok: true, needsUpgrade: true };
    }
  }

  return { ok: false, needsUpgrade: false };
}

function hashOtpCode(code: string, userId: string): string {
  return crypto.createHash('sha256').update(`${userId}::${code}`).digest('hex');
}

function verifyOtpCodeHash(code: string, userId: string, expectedHex: string): boolean {
  if (!/^\d{6}$/.test(code) || !/^[a-f0-9]{64}$/i.test(expectedHex)) return false;
  const candidate = crypto.createHash('sha256').update(`${userId}::${code}`).digest();
  const expected = Buffer.from(expectedHex, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

interface SessionClaims {
  sub: string;
  email: string;
  role: string;
  name: string;
  exp: number;
}

function signAuthToken(user: Record<string, any>): string {
  const claims: SessionClaims = {
    sub: String(user.id),
    email: String(user.email || ''),
    role: String(user.role || 'client'),
    name: String(user.name || ''),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyAuthToken(token: string): SessionClaims | null {
  const parts = String(token || '').trim().split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(payloadB64)
      .digest();
    const providedSig = Buffer.from(sigB64, 'base64url');
    if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
      return null;
    }
    const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SessionClaims;
    if (!claims?.sub || !claims?.exp || Date.now() > claims.exp) return null;
    return claims;
  } catch {
    return null;
  }
}

function parseCookies(req: Request): Record<string, string> {
  const raw = String(req.headers.cookie || '');
  const out: Record<string, string> = {};
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

function isSameOriginMutation(req: Request): boolean {
  if (req.headers['x-requested-with']) return true;
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!host) return false;
  const originHeader = String(req.headers.origin || req.headers.referer || '').trim();
  if (!originHeader) return false;
  try {
    const parsed = new URL(originHeader);
    return parsed.host.toLowerCase() === host;
  } catch {
    return false;
  }
}

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || xfProto === 'https';
}

function setAuthCookie(req: Request, res: Response, token: string) {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const https = isHttpsRequest(req);
  const parts = [
    `wm_auth_token=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearAuthCookie(req: Request, res: Response) {
  const https = isHttpsRequest(req);
  const parts = [
    'wm_auth_token=',
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function sanitizeUserForClient(user: Record<string, any>): Record<string, any> {
  const { password_hash: _ph, reset_code: _rc, deleted: _del, ...rest } = user;
  return {
    ...rest,
    has_password: Boolean(_ph),
  };
}

export async function resolveAuthenticatedUser(req: Request): Promise<{ user: Record<string, any>; token: string } | null> {
  const authHeader = String(req.headers.authorization || '').trim();
  const customToken = String(req.headers['x-auth-token'] || '').trim();
  let token = '';
  let fromCookie = false;

  if (authHeader.toLowerCase().startsWith('bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (customToken) {
    token = customToken;
  } else {
    const cookies = parseCookies(req);
    if (cookies.wm_auth_token) {
      token = cookies.wm_auth_token;
      fromCookie = true;
    }
  }

  if (!token) return null;
  if (fromCookie && req.method !== 'GET' && req.method !== 'HEAD' && !isSameOriginMutation(req)) {
    return null;
  }

  const claims = verifyAuthToken(token);
  if (!claims) return null;

  const user = await Db.get('users', claims.sub);
  if (!user || user.deleted) return null;
  if (user.status === 'suspendu' || user.status === 'désactivé') return null;

  return { user, token };
}

async function findUserByIdentifier(identifier: string): Promise<Record<string, any> | null> {
  const clean = String(identifier || '').trim().toLowerCase();
  if (!clean) return null;
  const rows = await Db.list('users', { filters: { email: clean }, limit: 20 });
  return rows.find(u => !u.deleted && String(u.email || '').toLowerCase() === clean) || null;
}

function resolveOtpDeliveryEmail(user: Record<string, any>): string {
  const userEmail = String(user.email || '').trim();
  if (isValidEmailAddress(userEmail)) return userEmail;
  if (ADMIN_ROLES.has(String(user.role || ''))) {
    const cfg = getSmtpConfig();
    if (isValidEmailAddress(cfg.user)) return cfg.user;
  }
  return '';
}

export function resolveAppOrigin(req: Request): string {
  const envUrl = resolveBaseAppUrl('');
  if (envUrl) return envUrl;
  const proto = isHttpsRequest(req) ? 'https' : 'http';
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
  if (host && /^[a-z0-9.-]+(?::\d+)?$/i.test(host)) return `${proto}://${host}`;
  return 'https://wemantche.com';
}

export function registerAuthAndMailRoutes(app: Express) {
  app.get('/api/auth/session', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth) {
        return res.json({ authenticated: false });
      }
      return res.json({
        authenticated: true,
        user: sanitizeUserForClient(auth.user),
        token: auth.token,
      });
    } catch {
      return res.json({ authenticated: false });
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    clearAuthCookie(req, res);
    return res.json({ ok: true });
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const phone = String(body.phone || '').trim();
      const password = String(body.password || '');

      if (!name || name.length < 2) {
        return res.status(400).json({ error: 'Renseignez votre nom complet.' });
      }
      if (!isValidEmailAddress(email)) {
        return res.status(400).json({ error: 'Adresse email invalide.' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
      }

      if (!isSmtpConfigured()) {
        const cfg = getSmtpConfig();
        return res.status(503).json({
          error: `L'envoi du code OTP d'inscription par email nécessite la configuration de SMTP_PASSWORD sur le serveur (${cfg.host}).`,
          smtpNotConfigured: true,
        });
      }

      const existing = await findUserByIdentifier(email);
      if (existing && existing.status !== 'en_attente_otp') {
        return res.status(409).json({ error: 'Un compte existe déjà avec cet email.' });
      }

      const now = Date.now();
      const safeName = name.slice(0, 120);
      const safePhone = phone.slice(0, 40);
      const passwordHash = hashPasswordServer(password);

      let user: Record<string, any>;
      if (existing && existing.status === 'en_attente_otp') {
        const updated = await Db.update('users', existing.id, {
          name: safeName,
          phone: safePhone,
          password_hash: passwordHash,
          must_reset: false,
        });
        user = updated || { ...existing, name: safeName, phone: safePhone };
      } else {
        user = await Db.create('users', {
          name: safeName,
          email,
          phone: safePhone,
          password_hash: passwordHash,
          role: 'client',
          status: 'en_attente_otp',
          reset_code: '',
          must_reset: false,
          last_login_ts: now,
          downloads_count: 0,
        });
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const otpRow = await Db.otps.create({
        user_id: user.id,
        email,
        purpose: 'register',
        code_hash: hashOtpCode(code, user.id),
        expires_at: now + OTP_LOGIN_TTL_MS,
      });

      const sendRes = await sendRegistrationOtpEmail({
        to: email,
        name: safeName,
        code,
        expiresMinutes: 10,
      });

      if (!sendRes.sent) {
        await Db.otps.update(otpRow.id, { consumed: true }).catch(() => {});
        const cfg = getSmtpConfig();
        return res.status(502).json({
          error:
            sendRes.error ||
            `Impossible d'envoyer le code OTP d'inscription par email via ${cfg.host}.`,
        });
      }

      return res.status(201).json({
        otpRequired: true,
        purpose: 'register',
        challengeId: otpRow.id,
        maskedEmail: maskEmailAddress(email),
        expiresInSeconds: Math.floor(OTP_LOGIN_TTL_MS / 1000),
      });
    } catch (err: any) {
      console.error('[Auth Register] Error:', err?.message || err);
      return res.status(500).json({ error: 'Erreur lors de la création du compte.' });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const identifier = String(body.email || '').trim();
      const password = String(body.password || '');
      const requireAdmin = Boolean(body.requireAdmin);

      if (!identifier || !password) {
        return res.status(400).json({ error: 'Renseignez votre identifiant et votre mot de passe.' });
      }

      const user = await findUserByIdentifier(identifier);
      if (!user) {
        return res.status(401).json({ error: 'Aucun compte trouvé avec cet identifiant.' });
      }
      if (user.status === 'en_attente_otp') {
        return res.status(403).json({
          error:
            "Votre inscription n'est pas encore vérifiée par code OTP. Passez par l'onglet Inscription pour recevoir un nouveau code.",
        });
      }
      if (user.status === 'suspendu') {
        return res.status(403).json({ error: 'Ce compte est suspendu. Contactez le support.' });
      }
      if (user.status === 'désactivé') {
        return res.status(403).json({ error: 'Ce compte est désactivé. Contactez le support.' });
      }
      if (requireAdmin && !STAFF_ROLES.has(String(user.role || ''))) {
        return res.status(403).json({ error: "Ce compte n'a pas les droits d'accès à cet espace." });
      }

      // First-run admin password claim if admin has no password hash yet
      if (ADMIN_ROLES.has(String(user.role || '')) && !user.password_hash) {
        if (password.length < 6) {
          return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
        }
        await Db.update('users', user.id, { password_hash: hashPasswordServer(password) });
      } else {
        const check = verifyPasswordServer(password, String(user.password_hash || ''));
        if (!check.ok) {
          return res.status(401).json({ error: 'Mot de passe incorrect.' });
        }
        if (check.needsUpgrade) {
          await Db.update('users', user.id, { password_hash: hashPasswordServer(password) }).catch(() => {});
        }
      }

      const now = Date.now();
      const freshUser = { ...user, last_login_ts: now };
      await Db.update('users', user.id, { last_login_ts: now }).catch(() => {});

      const token = signAuthToken(freshUser);
      setAuthCookie(req, res, token);

      return res.json({
        otpRequired: false,
        user: sanitizeUserForClient(freshUser),
        token,
      });
    } catch (err: any) {
      console.error('[Auth Login] Error:', err?.message || err);
      return res.status(500).json({ error: 'Erreur lors de la vérification des identifiants.' });
    }
  });

  app.post('/api/auth/verify-otp', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const challengeId = String(body.challengeId || '').trim();
      const code = String(body.code || '').replace(/\s+/g, '');

      if (!challengeId || !/^\d{6}$/.test(code)) {
        return res.status(400).json({ error: 'Saisissez le code de vérification à 6 chiffres.' });
      }

      const otp = await Db.otps.get(challengeId);
      const otpPurpose = String(otp?.purpose || '');
      if (!otp || (otpPurpose !== 'login' && otpPurpose !== 'register')) {
        return res.status(400).json({ error: 'Session de vérification introuvable ou invalide.' });
      }
      if (otp.consumed) {
        return res.status(400).json({ error: 'Ce code a déjà été utilisé. Demandez un nouveau code.' });
      }
      if (Date.now() > Number(otp.expires_at || 0)) {
        await Db.otps.update(otp.id, { consumed: true }).catch(() => {});
        return res.status(400).json({ error: 'Code expiré. Demandez un nouveau code OTP.' });
      }
      if (Number(otp.attempts || 0) >= OTP_MAX_ATTEMPTS) {
        await Db.otps.update(otp.id, { consumed: true }).catch(() => {});
        return res.status(429).json({ error: 'Trop de tentatives erronées. Recommencez.' });
      }

      let matched = verifyOtpCodeHash(code, otp.user_id, String(otp.code_hash || ''));
      if (!matched) {
        const activeOtps = await Db.otps.findActiveByUser(otp.user_id, otpPurpose);
        matched = activeOtps.some(row => verifyOtpCodeHash(code, otp.user_id, String(row.code_hash || '')));
      }

      if (!matched) {
        const nextAttempts = Number(otp.attempts || 0) + 1;
        await Db.otps.update(otp.id, {
          attempts: nextAttempts,
          ...(nextAttempts >= OTP_MAX_ATTEMPTS ? { consumed: true } : {}),
        });
        if (nextAttempts >= OTP_MAX_ATTEMPTS) {
          await Db.otps.consumeForUser(otp.user_id, otpPurpose).catch(() => {});
        }
        const remaining = Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts);
        return res.status(401).json({
          error:
            remaining > 0
              ? `Code OTP incorrect (${remaining} tentative(s) restante(s)).`
              : 'Trop de tentatives erronées. Recommencez.',
        });
      }

      await Db.otps.consumeForUser(otp.user_id, otpPurpose);
      const user = await Db.get('users', otp.user_id);
      if (!user || user.deleted) {
        return res.status(404).json({ error: 'Compte introuvable.' });
      }
      if (user.status === 'suspendu' || user.status === 'désactivé') {
        return res.status(403).json({ error: 'Ce compte est bloqué. Contactez le support.' });
      }
      if (otpPurpose === 'login' && user.status === 'en_attente_otp') {
        return res.status(403).json({ error: 'Veuillez finaliser votre inscription avant de vous connecter.' });
      }

      const now = Date.now();
      let welcomeEmailSent = false;
      let freshUser: Record<string, any> = { ...user, last_login_ts: now };

      if (otpPurpose === 'register') {
        const wasPending = user.status === 'en_attente_otp';
        await Db.update('users', user.id, { status: 'actif', last_login_ts: now }).catch(() => {});
        freshUser = { ...freshUser, status: 'actif' };

        if (wasPending) {
          const appUrl = resolveAppOrigin(req);
          const [, welcomeResult] = await Promise.all([
            Db.create('notifications', {
              user_email: 'admin@wemantche.com',
              title: 'Nouvelle inscription',
              message: `${user.name} (${user.email}) vient de confirmer son inscription par OTP.`,
              link: '/admin',
              read: false,
              created_ts: Math.floor(now / 1000),
            }).catch(() => null),
            sendWelcomeEmail({ to: user.email, name: user.name, appUrl }),
            sendNewRegistrationAdminEmail({
              name: user.name,
              email: user.email,
              phone: user.phone,
              appUrl,
            }),
          ]);
          welcomeEmailSent = Boolean(welcomeResult?.sent);
        }
      } else {
        await Db.update('users', user.id, { last_login_ts: now }).catch(() => {});
      }

      const token = signAuthToken(freshUser);
      setAuthCookie(req, res, token);

      return res.json({
        user: sanitizeUserForClient(freshUser),
        token,
        purpose: otpPurpose,
        welcomeEmailSent,
      });
    } catch (err: any) {
      console.error('[Auth VerifyOTP] Error:', err?.message || err);
      return res.status(500).json({ error: 'Erreur lors de la vérification du code OTP.' });
    }
  });

  app.post('/api/auth/resend-otp', async (req: Request, res: Response) => {
    try {
      const challengeId = String(req.body?.challengeId || '').trim();
      if (!challengeId) {
        return res.status(400).json({ error: 'Référence de vérification manquante.' });
      }
      const prev = await Db.otps.get(challengeId);
      const prevPurpose = String(prev?.purpose || '');
      if (!prev || (prevPurpose !== 'login' && prevPurpose !== 'register')) {
        return res.status(400).json({ error: 'Demande expirée. Recommencez.' });
      }
      if (Date.now() - Number(prev.created_at || 0) < 45_000) {
        return res.status(429).json({
          error: 'Patientez 45 secondes avant de renvoyer un code (l’email précédent est peut-être encore en transit).',
        });
      }
      if (!isSmtpConfigured()) {
        return res.status(503).json({ error: 'Configuration SMTP serveur manquante.' });
      }

      const user = await Db.get('users', prev.user_id);
      if (!user || user.deleted || user.status === 'suspendu' || user.status === 'désactivé') {
        return res.status(403).json({ error: 'Compte indisponible.' });
      }

      const targetEmail = prevPurpose === 'register' ? String(user.email || '').trim() : resolveOtpDeliveryEmail(user);
      if (!targetEmail) {
        return res.status(400).json({ error: 'Adresse email introuvable pour ce compte.' });
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const otpRow = await Db.otps.create({
        user_id: user.id,
        email: targetEmail,
        purpose: prevPurpose,
        code_hash: hashOtpCode(code, user.id),
        expires_at: Date.now() + OTP_LOGIN_TTL_MS,
      });

      const sendRes =
        prevPurpose === 'register'
          ? await sendRegistrationOtpEmail({
              to: targetEmail,
              name: user.name,
              code,
              expiresMinutes: 10,
            })
          : await sendLoginOtpEmail({
              to: targetEmail,
              name: user.name,
              code,
              expiresMinutes: 10,
            });

      if (!sendRes.sent) {
        await Db.otps.update(otpRow.id, { consumed: true }).catch(() => {});
        return res.status(502).json({ error: 'Échec de renvoi du code OTP par email.' });
      }

      return res.json({
        challengeId: otpRow.id,
        purpose: prevPurpose,
        maskedEmail: maskEmailAddress(targetEmail),
        expiresInSeconds: Math.floor(OTP_LOGIN_TTL_MS / 1000),
      });
    } catch {
      return res.status(500).json({ error: 'Erreur lors du renvoi du code OTP.' });
    }
  });

  app.post('/api/auth/change-password', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth) {
        return res.status(401).json({ error: 'Session expirée ou non authentifiée. Reconnectez-vous.' });
      }
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');

      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
      }
      if (auth.user.password_hash) {
        const check = verifyPasswordServer(currentPassword, String(auth.user.password_hash));
        if (!check.ok) {
          return res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
        }
        if (currentPassword === newPassword) {
          return res.status(400).json({ error: 'Choisissez un mot de passe différent de l’actuel.' });
        }
      }

      await Db.update('users', auth.user.id, {
        password_hash: hashPasswordServer(newPassword),
        reset_code: '',
        must_reset: false,
      });

      const email = String(auth.user.email || '').trim();
      let emailSent = false;
      if (isValidEmailAddress(email)) {
        const mailRes = await sendPasswordChangedEmail({
          to: email,
          name: auth.user.name,
          appUrl: resolveAppOrigin(req),
        });
        emailSent = mailRes.sent;
      }

      return res.json({ ok: true, emailSent });
    } catch {
      return res.status(500).json({ error: 'Erreur lors de la mise à jour du mot de passe.' });
    }
  });

  app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!isValidEmailAddress(email)) {
        return res.status(400).json({ error: 'Adresse email invalide.' });
      }
      if (!isSmtpConfigured()) {
        return res.status(503).json({
          error: "L'envoi du code de réinitialisation nécessite SMTP_PASSWORD dans la configuration serveur.",
        });
      }

      const user = await findUserByIdentifier(email);
      if (user && user.status !== 'suspendu' && user.status !== 'désactivé' && user.status !== 'en_attente_otp') {
        const code = String(crypto.randomInt(100000, 1000000));
        await Db.otps.create({
          user_id: user.id,
          email,
          purpose: 'reset',
          code_hash: hashOtpCode(code, user.id),
          expires_at: Date.now() + OTP_RESET_TTL_MS,
        });
        await sendPasswordResetOtpEmail({
          to: email,
          name: user.name,
          code,
          expiresMinutes: 15,
        });
      }

      return res.json({
        ok: true,
        message: "Si un compte actif correspond à cet email, un code de vérification à 6 chiffres vient d'être envoyé.",
      });
    } catch {
      return res.status(500).json({ error: 'Erreur lors de la demande de réinitialisation.' });
    }
  });

  app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const code = String(req.body?.code || '').replace(/\s+/g, '');
      const newPassword = String(req.body?.newPassword || '');

      if (!isValidEmailAddress(email)) {
        return res.status(400).json({ error: 'Adresse email invalide.' });
      }
      if (!/^\d{6}$/.test(code)) {
        return res.status(400).json({ error: 'Saisissez le code à 6 chiffres reçu par email.' });
      }
      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
      }

      const user = await findUserByIdentifier(email);
      if (!user) {
        return res.status(400).json({ error: 'Code de vérification invalide ou expiré.' });
      }

      const otp = await Db.otps.findLatestActive(email, 'reset');
      if (!otp || otp.consumed || Date.now() > Number(otp.expires_at || 0)) {
        return res.status(400).json({ error: 'Code de vérification invalide ou expiré.' });
      }
      if (Number(otp.attempts || 0) >= OTP_MAX_ATTEMPTS) {
        await Db.otps.update(otp.id, { consumed: true }).catch(() => {});
        return res.status(429).json({ error: 'Trop de tentatives. Demandez un nouveau code.' });
      }

      if (!verifyOtpCodeHash(code, user.id, String(otp.code_hash || ''))) {
        const nextAttempts = Number(otp.attempts || 0) + 1;
        await Db.otps.update(otp.id, {
          attempts: nextAttempts,
          ...(nextAttempts >= OTP_MAX_ATTEMPTS ? { consumed: true } : {}),
        });
        return res.status(400).json({ error: 'Code de vérification incorrect.' });
      }

      await Db.otps.update(otp.id, { consumed: true });
      await Db.update('users', user.id, {
        password_hash: hashPasswordServer(newPassword),
        reset_code: '',
        must_reset: false,
      });

      await sendPasswordChangedEmail({
        to: email,
        name: user.name,
        appUrl: resolveAppOrigin(req),
      }).catch(() => {});

      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ error: 'Erreur lors de la réinitialisation du mot de passe.' });
    }
  });

  app.post('/api/auth/admin-reset-user', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
      }
      const userId = String(req.body?.userId || '').trim();
      const action = String(req.body?.action || '').trim();
      const targetUser = await Db.get('users', userId);
      if (!targetUser || targetUser.deleted) {
        return res.status(404).json({ error: 'Utilisateur introuvable.' });
      }

      if (action === 'set_password') {
        const newPassword = String(req.body?.newPassword || '');
        if (newPassword.length < 6) {
          return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
        }
        await Db.update('users', targetUser.id, {
          password_hash: hashPasswordServer(newPassword),
          reset_code: '',
          must_reset: false,
        });
        if (isValidEmailAddress(String(targetUser.email || ''))) {
          await sendPasswordChangedEmail({
            to: targetUser.email,
            name: targetUser.name,
            appUrl: resolveAppOrigin(req),
          }).catch(() => {});
        }
        return res.json({ ok: true });
      }

      if (action === 'send_reset_otp') {
        const targetEmail = String(targetUser.email || '').trim().toLowerCase();
        if (!isValidEmailAddress(targetEmail)) {
          return res.status(400).json({ error: 'Cet utilisateur ne possède pas une adresse email valide.' });
        }
        if (!isSmtpConfigured()) {
          return res.status(503).json({ error: 'Configuration SMTP (SMTP_PASSWORD) manquante sur le serveur.' });
        }
        const code = String(crypto.randomInt(100000, 1000000));
        await Db.otps.create({
          user_id: targetUser.id,
          email: targetEmail,
          purpose: 'reset',
          code_hash: hashOtpCode(code, targetUser.id),
          expires_at: Date.now() + OTP_RESET_TTL_MS,
        });
        const sendRes = await sendPasswordResetOtpEmail({
          to: targetEmail,
          name: targetUser.name,
          code,
          expiresMinutes: 15,
        });
        if (!sendRes.sent) {
          return res.status(502).json({ error: sendRes.error || 'Échec d’envoi par email.' });
        }
        return res.json({ ok: true, emailedTo: maskEmailAddress(targetEmail) });
      }

      return res.status(400).json({ error: 'Action invalide.' });
    } catch {
      return res.status(500).json({ error: 'Erreur lors de l’opération.' });
    }
  });

  // ============================================================================
  // PUBLIC NEWSLETTER SUBSCRIPTION + ADMIN EMAIL CAMPAIGNS & LOGS
  // ============================================================================

  app.post('/api/mail/subscribe', async (req: Request, res: Response) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const name = String(req.body?.name || '').trim().slice(0, 120);
      const source = String(req.body?.source || 'footer').trim().slice(0, 40) || 'footer';

      if (!isValidEmailAddress(email)) {
        return res.status(400).json({ error: 'Veuillez saisir une adresse email valide.' });
      }

      const existingList = (await Db.list('newsletter_subscribers', { limit: 2000 })) as any[];
      const existing = existingList.find(
        s => !s.deleted && String(s.email || '').trim().toLowerCase() === email
      );
      const now = Date.now();

      if (existing) {
        if (existing.status === 'actif') {
          return res.json({
            ok: true,
            alreadySubscribed: true,
            message: 'Vous êtes déjà inscrit à notre newsletter.',
          });
        }
        await Db.update('newsletter_subscribers', existing.id, {
          status: 'actif',
          name: name || existing.name || '',
          source: source || existing.source || 'footer',
          subscribed_at: now,
        });
        sendNewsletterSubscribedEmail({
          to: email,
          name: name || existing.name || '',
          appUrl: resolveAppOrigin(req),
        }).catch(() => undefined);
        return res.json({
          ok: true,
          reactivated: true,
          message: 'Votre abonnement à la newsletter a été réactivé !',
        });
      }

      await Db.create('newsletter_subscribers', {
        email,
        name,
        source,
        status: 'actif',
        subscribed_at: now,
      });

      sendNewsletterSubscribedEmail({
        to: email,
        name,
        appUrl: resolveAppOrigin(req),
      }).catch(() => undefined);

      return res.status(201).json({
        ok: true,
        message: 'Merci ! Vous êtes bien inscrit à notre newsletter.',
      });
    } catch {
      return res.status(500).json({ error: 'Erreur lors de l’inscription à la newsletter.' });
    }
  });

  app.post('/api/mail/contact', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const name = String(body.name || '').trim().slice(0, 120);
      const email = String(body.email || '').trim().toLowerCase();
      const subject = String(body.subject || 'Demande de support').trim().slice(0, 180);
      const message = String(body.message || '').trim().slice(0, 4000);
      const source = String(body.source || 'contact').trim().slice(0, 30);

      if (!isValidEmailAddress(email) || !message) {
        return res.status(400).json({ error: 'Email ou message invalide.' });
      }
      if (!isSmtpConfigured()) {
        return res.json({ ok: false, skipped: true });
      }

      const result = await sendContactNotificationEmails({
        name,
        email,
        subject,
        message,
        source,
        appUrl: resolveAppOrigin(req),
      });
      return res.json({ ok: true, ...result });
    } catch {
      return res.json({ ok: false });
    }
  });

  app.get('/api/mail/status', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
      }
      const [campaigns, logs, subscribers] = await Promise.all([
        Db.list('email_campaigns', { limit: 250 }),
        Db.list('email_logs', { limit: 400 }),
        Db.list('newsletter_subscribers', { limit: 2000 }),
      ]);
      campaigns.sort(
        (a, b) => (Number(b.sent_at || b.updated_at || b.created_at) || 0) - (Number(a.sent_at || a.updated_at || a.created_at) || 0)
      );
      logs.sort((a, b) => (Number(b.sent_at || b.created_at) || 0) - (Number(a.sent_at || a.created_at) || 0));
      subscribers.sort(
        (a, b) => (Number(b.subscribed_at || b.created_at) || 0) - (Number(a.subscribed_at || a.created_at) || 0)
      );
      return res.json({
        smtp: getSmtpPublicInfo(),
        campaigns,
        logs,
        subscribers,
      });
    } catch {
      return res.status(500).json({ error: 'Erreur lors du chargement de la messagerie.' });
    }
  });

  app.post('/api/mail/test', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
      }
      const targetEmail = String(req.body?.targetEmail || '').trim();
      if (!isValidEmailAddress(targetEmail)) {
        return res.status(400).json({ error: 'Adresse email de test invalide.' });
      }
      if (!isSmtpConfigured()) {
        return res.status(503).json({
          error: 'SMTP_PASSWORD non configuré dans les variables d’environnement serveur (.env / Secrets).',
        });
      }

      const appUrl = resolveAppOrigin(req);
      const smtpCfg = getSmtpConfig();
      const tlsMode = smtpCfg.secure ? 'SSL/TLS' : 'STARTTLS';
      const { html, text } = renderBrandedEmail({
        preheader: 'Test de connexion SMTP WEMANTCHE REDACTION',
        heading: `Test SMTP réussi depuis ${smtpCfg.host}`,
        greeting: `Bonjour ${auth.user.name || 'Administrateur'},`,
        paragraphs: [
          `Cet email confirme que votre passerelle SMTP (${smtpCfg.host}, port ${smtpCfg.port} ${tlsMode}) fonctionne correctement pour l’envoi des codes OTP, inscriptions, confirmations et campagnes.`,
        ],
        ctaLabel: 'Retour à l’administration',
        ctaUrl: `${appUrl}/admin`,
      });

      const result = await sendEmail({
        to: targetEmail,
        subject: 'Test SMTP — WEMANTCHE REDACTION',
        template: 'test',
        html,
        text,
      });

      if (!result.sent) {
        return res.status(502).json({ error: result.error || 'Échec de l’envoi de test.' });
      }

      return res.json({ ok: true, messageId: result.messageId });
    } catch {
      return res.status(500).json({ error: 'Erreur serveur lors du test SMTP.' });
    }
  });

  app.post('/api/mail/test-campaign', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
      }
      if (!isSmtpConfigured()) {
        return res.status(503).json({
          error: 'SMTP_PASSWORD non configuré dans les variables d’environnement serveur (.env / Secrets).',
        });
      }

      const body = req.body || {};
      const targetEmail = String(body.targetEmail || auth.user.email || '').trim().toLowerCase();
      const subject = String(body.subject || '').trim();
      const preheader = String(body.preheader || '').trim();
      const heading = String(body.heading || '').trim();
      const bannerUrl = sanitizeCampaignUrl(String(body.bannerUrl || ''), resolveAppOrigin(req));
      const bodyText = String(body.bodyText || '').trim();
      const ctaLabel = String(body.ctaLabel || '').trim();
      const ctaUrl = sanitizeCampaignUrl(String(body.ctaUrl || ''), resolveAppOrigin(req));

      if (!isValidEmailAddress(targetEmail)) {
        return res.status(400).json({ error: 'Adresse email de test invalide.' });
      }
      if (!subject || !bodyText) {
        return res.status(400).json({ error: 'Renseignez l’objet et le contenu du message.' });
      }

      const sampleRec = { name: auth.user.name || 'Client', email: targetEmail };
      const finalSubject = `[TEST] ${interpolateCampaignTokens(subject, sampleRec)}`.slice(0, 220);
      const finalHeading = interpolateCampaignTokens(heading || subject, sampleRec);
      const finalPreheader = interpolateCampaignTokens(preheader || subject, sampleRec);
      const paragraphs = interpolateCampaignTokens(bodyText, sampleRec)
        .split(/\n{2,}/)
        .map(p => p.trim())
        .filter(Boolean);

      const { html, text } = renderBrandedEmail({
        preheader: finalPreheader,
        heading: finalHeading,
        bannerUrl: bannerUrl || undefined,
        greeting: `Bonjour ${sampleRec.name},`,
        paragraphs,
        ctaLabel: ctaLabel || undefined,
        ctaUrl: ctaUrl || undefined,
      });

      const result = await sendEmail({
        to: targetEmail,
        toName: sampleRec.name,
        subject: finalSubject,
        template: 'campaign_test',
        html,
        text,
      });

      if (!result.sent) {
        return res.status(502).json({ error: result.error || 'Échec de l’envoi d’aperçu.' });
      }

      return res.json({ ok: true, sentTo: targetEmail });
    } catch {
      return res.status(500).json({ error: 'Erreur lors de l’envoi de l’aperçu test.' });
    }
  });

  app.post('/api/mail/save-draft', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
      }

      const body = req.body || {};
      const draftId = String(body.draftId || '').trim();
      const subject = String(body.subject || '').trim();
      const preheader = String(body.preheader || '').trim();
      const heading = String(body.heading || '').trim();
      const bannerUrl = sanitizeCampaignUrl(String(body.bannerUrl || ''), '');
      const campaignType = String(body.campaignType || 'marketing').trim() || 'marketing';
      const audience = String(body.audience || 'all_clients').trim();
      const bodyText = String(body.bodyText || '').trim();
      const ctaLabel = String(body.ctaLabel || '').trim();
      const ctaUrl = sanitizeCampaignUrl(String(body.ctaUrl || ''), '');
      const customEmails = Array.isArray(body.customEmails)
        ? body.customEmails.map((e: unknown) => String(e || '').trim().toLowerCase()).filter(isValidEmailAddress)
        : [];

      if (!subject) {
        return res.status(400).json({ error: 'Renseignez au moins l’objet pour enregistrer le brouillon.' });
      }

      const paragraphs = bodyText
        .split(/\n{2,}/)
        .map(p => p.trim())
        .filter(Boolean);
      const previewRendered = renderBrandedEmail({
        preheader: preheader || subject,
        heading: heading || subject,
        bannerUrl: bannerUrl || undefined,
        paragraphs,
        ctaLabel: ctaLabel || undefined,
        ctaUrl: ctaUrl || undefined,
      });

      const payload = {
        subject: subject.slice(0, 220),
        preheader: preheader.slice(0, 220),
        heading: heading.slice(0, 220),
        banner_url: bannerUrl,
        campaign_type: campaignType,
        audience,
        recipient_emails: customEmails,
        body_html: previewRendered.html,
        body_text: bodyText,
        cta_label: ctaLabel,
        cta_url: ctaUrl,
        status: 'brouillon',
        sent_by: auth.user.email || auth.user.name || 'admin',
      };

      if (draftId) {
        const existing = await Db.get('email_campaigns', draftId);
        if (existing && !existing.deleted && existing.status === 'brouillon') {
          const updated = await Db.update('email_campaigns', draftId, payload);
          return res.json({ ok: true, campaign: updated });
        }
      }

      const created = await Db.create('email_campaigns', {
        ...payload,
        recipients_count: customEmails.length,
        sent_count: 0,
        failed_count: 0,
      });
      return res.json({ ok: true, campaign: created });
    } catch {
      return res.status(500).json({ error: 'Erreur lors de la sauvegarde du brouillon.' });
    }
  });

  app.post('/api/mail/delete-campaign', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
      }
      const id = String(req.body?.id || '').trim();
      if (!id) {
        return res.status(400).json({ error: 'Identifiant campagne manquant.' });
      }
      const ok = await Db.remove('email_campaigns', id);
      if (!ok) {
        return res.status(404).json({ error: 'Campagne introuvable.' });
      }
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ error: 'Erreur lors de la suppression.' });
    }
  });

  app.post('/api/mail/subscriber', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
      }
      const action = String(req.body?.action || '').trim();
      if (action === 'add') {
        const email = String(req.body?.email || '').trim().toLowerCase();
        const name = String(req.body?.name || '').trim().slice(0, 120);
        if (!isValidEmailAddress(email)) {
          return res.status(400).json({ error: 'Adresse email invalide.' });
        }
        const list = (await Db.list('newsletter_subscribers', { limit: 2000 })) as any[];
        const existing = list.find(s => !s.deleted && String(s.email || '').trim().toLowerCase() === email);
        const now = Date.now();
        if (existing) {
          const updated = await Db.update('newsletter_subscribers', existing.id, {
            status: 'actif',
            name: name || existing.name || '',
            subscribed_at: now,
          });
          return res.json({ ok: true, subscriber: updated });
        }
        const created = await Db.create('newsletter_subscribers', {
          email,
          name,
          source: 'admin',
          status: 'actif',
          subscribed_at: now,
        });
        return res.json({ ok: true, subscriber: created });
      }

      if (action === 'toggle') {
        const id = String(req.body?.id || '').trim();
        const sub = (await Db.get('newsletter_subscribers', id)) as any;
        if (!sub || sub.deleted) {
          return res.status(404).json({ error: 'Abonné introuvable.' });
        }
        const nextStatus = sub.status === 'actif' ? 'désabonné' : 'actif';
        const updated = await Db.update('newsletter_subscribers', id, { status: nextStatus });
        return res.json({ ok: true, subscriber: updated });
      }

      if (action === 'delete') {
        const id = String(req.body?.id || '').trim();
        const ok = await Db.remove('newsletter_subscribers', id);
        if (!ok) return res.status(404).json({ error: 'Abonné introuvable.' });
        return res.json({ ok: true });
      }

      return res.status(400).json({ error: 'Action invalide.' });
    } catch {
      return res.status(500).json({ error: 'Erreur lors de la gestion de l’abonné.' });
    }
  });

  app.post('/api/mail/send-campaign', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
      }
      if (!isSmtpConfigured()) {
        return res.status(503).json({
          error: 'SMTP_PASSWORD non configuré dans les variables d’environnement serveur (.env / Secrets).',
        });
      }

      const body = req.body || {};
      const draftId = String(body.draftId || '').trim();
      const subject = String(body.subject || '').trim();
      const preheader = String(body.preheader || '').trim();
      const heading = String(body.heading || '').trim();
      const bannerUrl = sanitizeCampaignUrl(String(body.bannerUrl || ''), '');
      const campaignType = String(body.campaignType || 'marketing').trim() || 'marketing';
      const bodyText = String(body.bodyText || '').trim();
      const audience = String(body.audience || 'all_clients').trim();
      const ctaLabel = String(body.ctaLabel || '').trim();
      const ctaUrl = sanitizeCampaignUrl(String(body.ctaUrl || ''), '');
      const customEmailsInput = Array.isArray(body.customEmails) ? body.customEmails : [];
      const excludeEmailsInput = Array.isArray(body.excludeEmails) ? body.excludeEmails : [];

      if (!subject || !bodyText) {
        return res.status(400).json({ error: 'Renseignez l’objet et le contenu du message.' });
      }

      const [users, orders, customOrders, subscribers] = await Promise.all([
        Db.list('users', { limit: 2000 }),
        Db.list('orders', { limit: 2000 }),
        Db.list('custom_orders', { limit: 2000 }),
        Db.list('newsletter_subscribers', { limit: 2000 }).catch(() => []),
      ]);

      const excludedSet = new Set<string>(
        excludeEmailsInput.map((e: unknown) => String(e || '').trim().toLowerCase()).filter(Boolean)
      );

      const recipientMap = new Map<string, string>();
      const addRecipient = (emailRaw: unknown, nameRaw?: unknown) => {
        const email = String(emailRaw || '').trim().toLowerCase();
        if (!isValidEmailAddress(email) || excludedSet.has(email)) return;
        const name = String(nameRaw || '').trim();
        if (!recipientMap.has(email) || (name && !recipientMap.get(email))) {
          recipientMap.set(email, name);
        }
      };

      const buyerEmails = new Set<string>();
      for (const o of orders) {
        if (!o.deleted && o.status === 'payée' && o.customer_email) {
          buyerEmails.add(String(o.customer_email).trim().toLowerCase());
        }
      }
      const customBuyerEmails = new Set<string>();
      for (const co of customOrders) {
        if (!co.deleted && co.customer_email) {
          customBuyerEmails.add(String(co.customer_email).trim().toLowerCase());
        }
      }

      if (audience === 'everyone') {
        for (const u of users) {
          if (!u.deleted && u.status !== 'suspendu' && u.status !== 'désactivé' && !ADMIN_ROLES.has(String(u.role || ''))) {
            addRecipient(u.email, u.name);
          }
        }
        for (const o of orders) {
          if (!o.deleted) addRecipient(o.customer_email, o.customer_name);
        }
        for (const co of customOrders) {
          if (!co.deleted) addRecipient(co.customer_email, co.customer_name);
        }
        for (const s of subscribers as any[]) {
          if (!s.deleted && s.status === 'actif') addRecipient(s.email, s.name);
        }
      } else if (audience === 'all_clients') {
        for (const u of users) {
          if (!u.deleted && u.status !== 'suspendu' && u.status !== 'désactivé' && !ADMIN_ROLES.has(String(u.role || ''))) {
            addRecipient(u.email, u.name);
          }
        }
        for (const o of orders) {
          if (!o.deleted) addRecipient(o.customer_email, o.customer_name);
        }
        for (const co of customOrders) {
          if (!co.deleted) addRecipient(co.customer_email, co.customer_name);
        }
      } else if (audience === 'newsletter') {
        for (const s of subscribers as any[]) {
          if (!s.deleted && s.status === 'actif') addRecipient(s.email, s.name);
        }
      } else if (audience === 'catalog_buyers') {
        for (const o of orders) {
          if (!o.deleted && o.status === 'payée') addRecipient(o.customer_email, o.customer_name);
        }
      } else if (audience === 'custom_buyers') {
        for (const co of customOrders) {
          if (!co.deleted) addRecipient(co.customer_email, co.customer_name);
        }
      } else if (audience === 'prospects') {
        for (const u of users) {
          if (!u.deleted && u.status !== 'suspendu' && !ADMIN_ROLES.has(String(u.role || ''))) {
            const em = String(u.email || '').trim().toLowerCase();
            if (em && !buyerEmails.has(em) && !customBuyerEmails.has(em)) {
              addRecipient(em, u.name);
            }
          }
        }
      } else if (audience === 'admins') {
        for (const u of users) {
          if (!u.deleted && ADMIN_ROLES.has(String(u.role || ''))) {
            addRecipient(u.email, u.name);
          }
        }
      } else if (audience === 'custom_list') {
        for (const raw of customEmailsInput) {
          addRecipient(raw);
        }
      }

      if (audience !== 'custom_list' && customEmailsInput.length > 0) {
        for (const raw of customEmailsInput) addRecipient(raw);
      }

      const recipients = Array.from(recipientMap.entries()).map(([email, name]) => ({ email, name }));
      if (recipients.length === 0) {
        return res.status(400).json({ error: 'Aucun destinataire valide trouvé pour cette audience.' });
      }

      const now = Date.now();
      const previewParagraphs = bodyText
        .split(/\n{2,}/)
        .map(p => p.trim())
        .filter(Boolean);
      const previewRendered = renderBrandedEmail({
        preheader: preheader || subject,
        heading: heading || subject,
        bannerUrl: bannerUrl || undefined,
        paragraphs: previewParagraphs,
        ctaLabel: ctaLabel || undefined,
        ctaUrl: ctaUrl || undefined,
      });

      const baseCampaignFields = {
        subject: subject.slice(0, 220),
        preheader: preheader.slice(0, 220),
        heading: heading.slice(0, 220),
        banner_url: bannerUrl,
        campaign_type: campaignType,
        audience,
        recipient_emails: recipients.map(r => r.email),
        body_html: previewRendered.html,
        body_text: bodyText,
        cta_label: ctaLabel,
        cta_url: ctaUrl,
        recipients_count: recipients.length,
        sent_count: 0,
        failed_count: 0,
        status: 'en cours',
        sent_by: auth.user.email || auth.user.name || 'admin',
        sent_at: now,
      };

      let campaign: any = null;
      if (draftId) {
        const existingDraft = await Db.get('email_campaigns', draftId);
        if (existingDraft && !existingDraft.deleted && existingDraft.status === 'brouillon') {
          campaign = await Db.update('email_campaigns', draftId, baseCampaignFields);
        }
      }
      if (!campaign) {
        campaign = await Db.create('email_campaigns', baseCampaignFields);
      }

      const bodyUsesNomToken = /\{\{\s*nom\s*\}\}/i.test(bodyText);
      let sentCount = 0;
      let failedCount = 0;
      const BATCH_SIZE = 5;
      for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
        const chunk = recipients.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(
          chunk.map(rec => {
            const personalizedSubject = interpolateCampaignTokens(subject, rec).slice(0, 220);
            const personalizedHeading = interpolateCampaignTokens(heading || subject, rec);
            const personalizedPreheader = interpolateCampaignTokens(preheader || subject, rec);
            const personalizedParagraphs = interpolateCampaignTokens(bodyText, rec)
              .split(/\n{2,}/)
              .map(p => p.trim())
              .filter(Boolean);

            const { html, text } = renderBrandedEmail({
              preheader: personalizedPreheader,
              heading: personalizedHeading,
              bannerUrl: bannerUrl || undefined,
              greeting: !bodyUsesNomToken && rec.name ? `Bonjour ${rec.name},` : undefined,
              paragraphs: personalizedParagraphs,
              ctaLabel: ctaLabel || undefined,
              ctaUrl: ctaUrl || undefined,
            });
            return sendEmail({
              to: rec.email,
              toName: rec.name,
              subject: personalizedSubject,
              template: 'campaign',
              html,
              text,
              campaignId: campaign.id,
            });
          })
        );
        for (const r of results) {
          if (r.sent) sentCount++;
          else failedCount++;
        }
      }

      const finalStatus =
        failedCount === 0 ? 'envoyée' : sentCount === 0 ? 'échec' : 'partielle';

      const updatedCampaign = await Db.update('email_campaigns', campaign.id, {
        sent_count: sentCount,
        failed_count: failedCount,
        status: finalStatus,
        sent_at: Date.now(),
      });

      await Db.create('admin_logs', {
        admin_email: auth.user.email || 'admin',
        action: 'Campagne email',
        target: campaign.id,
        details: `${subject} · ${sentCount}/${recipients.length} envoyé(s)`,
        created_ts: Date.now(),
      }).catch(() => {});

      return res.json({
        campaign: updatedCampaign || campaign,
        sentCount,
        failedCount,
        totalRecipients: recipients.length,
      });
    } catch (err: any) {
      console.error('[Mail Campaign] Error:', err?.message || err);
      return res.status(500).json({ error: 'Erreur lors de l’envoi de la campagne email.' });
    }
  });

  app.post('/api/mail/notify-event', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
      }
      if (!isSmtpConfigured()) {
        return res.json({ ok: false, skipped: true });
      }
      const eventType = String(req.body?.eventType || '').trim();
      const to = String(req.body?.to || '').trim();
      const name = String(req.body?.name || '').trim();
      if (!isValidEmailAddress(to)) {
        return res.json({ ok: false, skipped: true });
      }
      const appUrl = resolveAppOrigin(req);

      if (eventType === 'delivery_ready') {
        const result = await sendDeliveryReadyEmail({
          to,
          name,
          orderNumber: String(req.body?.orderNumber || ''),
          docType: String(req.body?.docType || ''),
          fileName: String(req.body?.fileName || ''),
          appUrl,
        });
        return res.json({ ok: result.sent });
      }

      if (eventType === 'support_reply') {
        const subjectText = String(req.body?.subject || 'Votre message support');
        const replyBody = String(req.body?.replyBody || '');
        const { html, text } = renderBrandedEmail({
          preheader: `Réponse de l’équipe WEMANTCHE : ${subjectText}`,
          heading: `Réponse à votre demande : ${subjectText}`,
          greeting: `Bonjour ${name || 'Client'},`,
          paragraphs: [
            'Notre équipe vient de répondre à votre message :',
            replyBody,
          ],
          ctaLabel: 'Voir la conversation',
          ctaUrl: `${appUrl}/espace-client`,
        });
        const result = await sendEmail({
          to,
          toName: name,
          subject: `Re : ${subjectText} — WEMANTCHE REDACTION`,
          template: 'support_reply',
          html,
          text,
        });
        return res.json({ ok: result.sent });
      }

      if (eventType === 'custom_status') {
        const orderNumber = String(req.body?.orderNumber || '');
        const statusLabel = String(req.body?.statusLabel || '');
        const priceLabel = String(req.body?.priceLabel || '');
        const { html, text } = renderBrandedEmail({
          preheader: `Mise à jour de votre commande ${orderNumber}`,
          heading: `Mise à jour commande ${orderNumber}`,
          greeting: `Bonjour ${name || 'Client'},`,
          paragraphs: [
            `Le statut de votre commande sur mesure ${orderNumber} est désormais : ${statusLabel}.`,
          ],
          infoRows: [
            { label: 'Commande', value: orderNumber || '—' },
            { label: 'Nouveau statut', value: statusLabel || '—' },
            ...(priceLabel ? [{ label: 'Tarif', value: priceLabel }] : []),
          ],
          ctaLabel: 'Suivre dans mon espace client',
          ctaUrl: `${appUrl}/espace-client`,
        });
        const result = await sendEmail({
          to,
          toName: name,
          subject: `Commande ${orderNumber} — ${statusLabel}`,
          template: 'custom_status',
          html,
          text,
        });
        return res.json({ ok: result.sent });
      }

      if (eventType === 'writer_assigned') {
        const result = await sendWriterAssignmentEmail({
          to,
          name,
          orderNumber: String(req.body?.orderNumber || ''),
          docType: String(req.body?.docType || ''),
          subjectTitle: String(req.body?.subjectTitle || ''),
          deadline: String(req.body?.deadline || ''),
          appUrl,
        });
        return res.json({ ok: result.sent });
      }

      return res.status(400).json({ error: 'Type d’événement inconnu.' });
    } catch {
      return res.json({ ok: false });
    }
  });
}

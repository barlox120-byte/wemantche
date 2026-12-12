import { API, Store } from './api';
import { Notify } from './files';
import type { SessionData, User } from '../types';

export const ADMIN_ROLES = ['admin', 'super_admin', 'moderateur', 'redacteur', 'support'];

export const Auth = {
  SESSION_KEY: 'wm_session',
  SESSION_TTL: 1000 * 60 * 60 * 8, // 8 heures

  async hash(password: string): Promise<string> {
    const data = new TextEncoder().encode('wemantche::' + password);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  },

  session(): SessionData | null {
    try {
      const raw = localStorage.getItem(this.SESSION_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw) as SessionData;
      if (!s || !s.userId) return null;
      if (Date.now() - (s.at || 0) > this.SESSION_TTL) {
        this.logout();
        return null;
      }
      return s;
    } catch {
      return null;
    }
  },

  saveSession(user: User): SessionData {
    const session: SessionData = {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role || 'client',
      at: Date.now()
    };
    localStorage.setItem(this.SESSION_KEY, JSON.stringify(session));
    return session;
  },

  logout() {
    localStorage.removeItem(this.SESSION_KEY);
  },

  isClient(): boolean {
    return !!this.session();
  },

  isAdmin(): boolean {
    const s = this.session();
    return !!s && ADMIN_ROLES.includes(s.role);
  },

  async findByEmail(email: string): Promise<User | null> {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return null;
    const res = await API.list<User>('users', { email: clean, limit: 50 }, { force: true });
    return (res.data || []).find(u => !u.deleted && (u.email || '').toLowerCase() === clean) || null;
  },

  async register({ name, email, phone, password }: { name: string; email: string; phone?: string; password: string }): Promise<User> {
    const existing = await this.findByEmail(email);
    if (existing) throw new Error('Un compte existe déjà avec cet email.');
    if (password.length < 6) throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
    const user = await API.create<User>('users', {
      name,
      email: email.toLowerCase(),
      phone: phone || '',
      password_hash: await this.hash(password),
      role: 'client',
      status: 'actif',
      reset_code: '',
      last_login_ts: Date.now(),
      downloads_count: 0
    });
    try {
      await Notify.send(
        'admin@wemantche.com',
        'Nouvelle inscription',
        `${name} (${email.toLowerCase()}) vient de créer un compte client.`,
        '/admin'
      );
    } catch {
      // non-blocking
    }
    this.saveSession(user);
    Store.set('profile', { name, email: email.toLowerCase(), phone: phone || '' });
    return user;
  },

  async login(email: string, password: string, { requireAdmin = false }: { requireAdmin?: boolean } = {}): Promise<User> {
    const user = await this.findByEmail(email);
    if (!user) throw new Error('Aucun compte trouvé avec cet email.');
    if (user.status === 'suspendu') throw new Error('Ce compte est suspendu. Contactez le support.');
    if (user.status === 'désactivé') throw new Error('Ce compte est désactivé. Contactez le support.');
    const h = await this.hash(password);
    if (!user.password_hash || user.password_hash !== h) throw new Error('Mot de passe incorrect.');
    if (requireAdmin && !ADMIN_ROLES.includes(user.role)) {
      throw new Error("Ce compte n'a pas les droits d'administration.");
    }
    const loginTs = Date.now();
    this.saveSession(user);
    Store.set('profile', { name: user.name || '', email: user.email, phone: user.phone || '' });
    await API.update('users', user.id, { last_login_ts: loginTs }).catch(() => {});
    return { ...user, last_login_ts: loginTs };
  },

  async requestReset(email: string): Promise<{ user: User; code: string }> {
    const user = await this.findByEmail(email);
    if (!user) throw new Error('Aucun compte trouvé avec cet email.');
    const code = String(Math.floor(100000 + Math.random() * 900000));
    await API.update('users', user.id, { reset_code: code });
    return { user, code };
  },

  async confirmReset(email: string, code: string, newPassword: string): Promise<User> {
    const user = await this.findByEmail(email);
    if (!user) throw new Error('Compte introuvable.');
    if (!code || String(user.reset_code) !== String(code)) throw new Error('Code de vérification invalide.');
    if (newPassword.length < 6) throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
    await API.update('users', user.id, { password_hash: await this.hash(newPassword), reset_code: '' });
    return user;
  },

  async updateProfile(fields: Partial<User>): Promise<User> {
    const s = this.session();
    if (!s) throw new Error('Non connecté.');
    const user = await API.update<User>('users', s.userId, fields);
    this.saveSession({ ...user, id: s.userId });
    return user;
  },

  async changePassword(current: string, next: string): Promise<void> {
    const s = this.session();
    if (!s) throw new Error('Non connecté.');
    const user = await API.get<User>('users', s.userId);
    const h = await this.hash(current);
    if (user.password_hash && user.password_hash !== h) throw new Error('Mot de passe actuel incorrect.');
    if (next.length < 6) throw new Error('Le nouveau mot de passe doit contenir au moins 6 caractères.');
    await API.update('users', s.userId, { password_hash: await this.hash(next) });
  }
};

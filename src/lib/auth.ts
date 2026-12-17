import { API, registerApiAuthProvider, Store } from './api';
import type { CustomOrder, NotificationItem, Order, OrderFile, SessionData, User } from '../types';

export const ADMIN_ROLES = ['admin', 'super_admin', 'moderateur', 'support'];
export const WRITER_ROLES = ['redacteur'];
export const STAFF_ROLES = [...ADMIN_ROLES, ...WRITER_ROLES];

let memoryToken = '';
let inflightSessionRestore: Promise<SessionData | null> | null = null;

registerApiAuthProvider((): Record<string, string> =>
  memoryToken ? { Authorization: `Bearer ${memoryToken}`, 'X-Auth-Token': memoryToken } : {}
);

async function postJson<T = any>(url: string, body: Record<string, any>, withAuth = false): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'fetch',
  };
  if (withAuth && memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
    headers['X-Auth-Token'] = memoryToken;
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error || `Erreur (${res.status})`);
  }
  return json as T;
}

export type OtpPurpose = 'login' | 'register';

export interface LoginOtpChallenge {
  otpRequired: boolean;
  purpose?: OtpPurpose;
  challengeId?: string;
  maskedEmail?: string;
  expiresInSeconds?: number;
  user?: User;
  token?: string;
}

export interface RegisterResult {
  otpRequired: boolean;
  purpose?: OtpPurpose;
  challengeId?: string;
  maskedEmail?: string;
  expiresInSeconds?: number;
  user?: User;
  welcomeEmailSent?: boolean;
}

export interface VerifyOtpResult {
  user: User;
  purpose: OtpPurpose;
  welcomeEmailSent: boolean;
}

export const Auth = {
  SESSION_KEY: 'wm_session',
  SESSION_TTL: 1000 * 60 * 60 * 8, // 8 heures

  getToken(): string {
    return memoryToken;
  },

  getAuthHeaders(): Record<string, string> {
    return memoryToken
      ? { Authorization: `Bearer ${memoryToken}`, 'X-Auth-Token': memoryToken }
      : {};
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

  saveSession(user: User, token?: string): SessionData {
    if (token) {
      memoryToken = token;
    }
    const session: SessionData = {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role || 'client',
      at: Date.now(),
    };
    localStorage.setItem(this.SESSION_KEY, JSON.stringify(session));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('wm:auth-change'));
    }
    return session;
  },

  async restoreSession(): Promise<SessionData | null> {
    if (inflightSessionRestore) return inflightSessionRestore;
    inflightSessionRestore = (async () => {
      try {
        const res = await fetch('/api/auth/session', {
          credentials: 'include',
          headers: this.getAuthHeaders(),
          cache: 'no-store',
        });
        if (!res.ok) return this.session();
        const json = await res.json().catch(() => null);
        if (json?.authenticated && json.user) {
          const s = this.saveSession(json.user as User, String(json.token || ''));
          if (json.user.role === 'client') {
            Store.set('profile', {
              name: json.user.name || '',
              email: json.user.email || '',
              phone: json.user.phone || '',
            });
          }
          return s;
        }
        if (json && json.authenticated === false) {
          memoryToken = '';
          localStorage.removeItem(this.SESSION_KEY);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('wm:auth-change'));
          }
          return null;
        }
      } catch {
        // Ignore network errors during background restore
      }
      return this.session();
    })().finally(() => {
      inflightSessionRestore = null;
    });
    return inflightSessionRestore;
  },

  logout() {
    memoryToken = '';
    localStorage.removeItem(this.SESSION_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('wm:auth-change'));
    }
    fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'fetch' },
    }).catch(() => {});
  },

  isClient(): boolean {
    return !!this.session();
  },

  isAdmin(): boolean {
    const s = this.session();
    return !!s && ADMIN_ROLES.includes(s.role);
  },

  isWriter(): boolean {
    const s = this.session();
    return !!s && WRITER_ROLES.includes(s.role);
  },

  isStaff(): boolean {
    const s = this.session();
    return !!s && STAFF_ROLES.includes(s.role);
  },

  async findByEmail(email: string): Promise<User | null> {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return null;
    const res = await API.list<User>('users', { email: clean, limit: 50 }, { force: true });
    return (res.data || []).find(u => !u.deleted && (u.email || '').toLowerCase() === clean) || null;
  },

  async register({
    name,
    email,
    phone,
    password,
  }: {
    name: string;
    email: string;
    phone?: string;
    password: string;
  }): Promise<RegisterResult> {
    if (password.length < 6) throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
    const res = await postJson<RegisterResult & { token?: string }>(
      '/api/auth/register',
      { name, email: email.toLowerCase(), phone: phone || '', password }
    );
    if (res.user && !res.otpRequired) {
      this.saveSession(res.user, res.token);
      Store.set('profile', {
        name: res.user.name || name,
        email: res.user.email || email.toLowerCase(),
        phone: res.user.phone || phone || '',
      });
      API.invalidate('users');
    }
    return res;
  },

  async login(
    email: string,
    password: string,
    { requireAdmin = false }: { requireAdmin?: boolean } = {}
  ): Promise<LoginOtpChallenge> {
    const res = await postJson<LoginOtpChallenge>('/api/auth/login', {
      email,
      password,
      requireAdmin,
    });
    if (res.user && !res.otpRequired) {
      this.saveSession(res.user, res.token);
      if (!STAFF_ROLES.includes(res.user.role)) {
        Store.set('profile', {
          name: res.user.name || '',
          email: res.user.email,
          phone: res.user.phone || '',
        });
      }
      API.invalidate('users');
    }
    return res;
  },

  async verifyOtp(challengeId: string, code: string): Promise<VerifyOtpResult> {
    const res = await postJson<{
      user: User;
      token?: string;
      purpose?: OtpPurpose;
      welcomeEmailSent?: boolean;
    }>('/api/auth/verify-otp', {
      challengeId,
      code,
    });
    this.saveSession(res.user, res.token);
    if (!STAFF_ROLES.includes(res.user.role)) {
      Store.set('profile', {
        name: res.user.name || '',
        email: res.user.email,
        phone: res.user.phone || '',
      });
    }
    API.invalidate('users');
    return {
      user: res.user,
      purpose: res.purpose === 'register' ? 'register' : 'login',
      welcomeEmailSent: Boolean(res.welcomeEmailSent),
    };
  },

  async resendOtp(
    challengeId: string
  ): Promise<{ challengeId: string; purpose?: OtpPurpose; maskedEmail: string; expiresInSeconds: number }> {
    return postJson('/api/auth/resend-otp', { challengeId });
  },

  async requestReset(email: string): Promise<{ ok: boolean; message: string }> {
    return postJson('/api/auth/forgot-password', { email });
  },

  async confirmReset(email: string, code: string, newPassword: string): Promise<{ ok: boolean }> {
    if (newPassword.length < 6) throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
    return postJson('/api/auth/reset-password', { email, code, newPassword });
  },

  async updateProfile(fields: Partial<User>): Promise<User> {
    const s = this.session();
    if (!s) throw new Error('Non connecté.');
    const user = await API.update<User>('users', s.userId, fields);
    this.saveSession({ ...user, id: s.userId });
    return user;
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<{ ok: boolean; emailSent?: boolean }> {
    if (newPassword.length < 6) {
      throw new Error('Le nouveau mot de passe doit contenir au moins 6 caractères.');
    }
    if (!memoryToken) {
      await this.restoreSession();
    }
    return postJson('/api/auth/change-password', { currentPassword, newPassword }, true);
  },

  async adminResetUser(
    userId: string,
    action: 'set_password' | 'send_reset_otp',
    newPassword?: string
  ): Promise<{ ok: boolean; emailedTo?: string }> {
    if (!memoryToken) {
      await this.restoreSession();
    }
    return postJson('/api/auth/admin-reset-user', { userId, action, newPassword }, true);
  },

  async adminManageWriter(
    payload:
      | {
          action: 'create_writer';
          name: string;
          email: string;
          phone?: string;
          password: string;
          sendWelcomeEmail?: boolean;
        }
      | {
          action: 'set_role';
          userId: string;
          role: 'redacteur' | 'client';
          status?: 'actif' | 'suspendu' | 'désactivé';
        }
  ): Promise<{ ok: boolean; user: User; emailSent?: boolean }> {
    if (!memoryToken) {
      await this.restoreSession();
    }
    const res = await postJson<{ ok: boolean; user: User; emailSent?: boolean }>(
      '/api/auth/admin-manage-writer',
      payload,
      true
    );
    API.invalidate('users');
    return res;
  },
};

export interface WriterNoteItem {
  id: string;
  admin_email: string;
  action: string;
  target: string;
  details: string;
  created_ts: number;
}

export interface WriterWorkspaceData {
  customOrders: CustomOrder[];
  orders: Order[];
  orderFiles: OrderFile[];
  notes: WriterNoteItem[];
  notifications: NotificationItem[];
  maxDownloads: number;
}

export const WriterAPI = {
  async fetchWorkspace(): Promise<WriterWorkspaceData> {
    if (!memoryToken) {
      await Auth.restoreSession();
    }
    const res = await fetch('/api/writer/orders', {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'fetch',
        ...Auth.getAuthHeaders(),
      },
      cache: 'no-store',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error || `Erreur chargement espace rédaction (${res.status})`);
    }
    return json as WriterWorkspaceData;
  },

  async getFile(fileId: string): Promise<OrderFile> {
    if (!memoryToken) {
      await Auth.restoreSession();
    }
    const res = await fetch(`/api/writer/files/${encodeURIComponent(fileId)}`, {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'fetch',
        ...Auth.getAuthHeaders(),
      },
      cache: 'no-store',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error || `Fichier introuvable (${res.status})`);
    }
    return json as OrderFile;
  },

  async updateCustomStatus(
    orderId: string,
    payload: { status: string; note?: string; notifyClient?: boolean }
  ): Promise<{ ok: boolean; order: CustomOrder }> {
    if (!memoryToken) {
      await Auth.restoreSession();
    }
    return postJson(`/api/writer/custom-orders/${encodeURIComponent(orderId)}/status`, payload, true);
  },

  async addNote(
    orderId: string,
    payload: { orderKind: 'custom' | 'catalog'; note: string }
  ): Promise<{ ok: boolean; note: WriterNoteItem }> {
    if (!memoryToken) {
      await Auth.restoreSession();
    }
    return postJson(`/api/writer/orders/${encodeURIComponent(orderId)}/note`, payload, true);
  },

  async deliver(payload: {
    orderId: string;
    orderKind: 'custom' | 'catalog';
    fileName: string;
    fileExt: string;
    fileSize: number;
    fileData: string;
    replaceFileId?: string;
  }): Promise<{ ok: boolean; file: OrderFile; order?: CustomOrder }> {
    if (!memoryToken) {
      await Auth.restoreSession();
    }
    return postJson('/api/writer/deliver', payload, true);
  },
};

export async function notifyMailEvent(payload: Record<string, any>): Promise<void> {
  try {
    if (!memoryToken) {
      await Auth.restoreSession();
    }
    await postJson('/api/mail/notify-event', payload, true);
  } catch {
    // Non-blocking email notification
  }
}

export async function sendContactNotificationEmail(payload: {
  name: string;
  email: string;
  subject: string;
  message: string;
  source?: 'contact' | 'espace_client';
}): Promise<void> {
  try {
    await postJson('/api/mail/contact', payload, false);
  } catch {
    // Non-blocking email notification
  }
}

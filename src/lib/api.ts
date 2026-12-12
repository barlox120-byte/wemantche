export const API = {
  async list<T = any>(table: string, params: Record<string, string | number> = {}): Promise<{ data: T[]; total?: number }> {
    const qs = new URLSearchParams({ limit: '2000', ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) }).toString();
    const res = await fetch(`/tables/${table}?${qs}`);
    if (!res.ok) throw new Error(`Erreur API ${res.status}`);
    return res.json();
  },
  async get<T = any>(table: string, id: string): Promise<T> {
    const res = await fetch(`/tables/${table}/${id}`);
    if (!res.ok) throw new Error(`Introuvable (${res.status})`);
    return res.json();
  },
  async create<T = any>(table: string, data: Record<string, any>): Promise<T> {
    const res = await fetch(`/tables/${table}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error(`Erreur création (${res.status})`);
    return res.json();
  },
  async update<T = any>(table: string, id: string, data: Record<string, any>): Promise<T> {
    const res = await fetch(`/tables/${table}/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error(`Erreur mise à jour (${res.status})`);
    return res.json();
  },
  async remove(table: string, id: string): Promise<void> {
    const res = await fetch(`/tables/${table}/${id}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) throw new Error(`Erreur suppression (${res.status})`);
  }
};

export const Store = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem('wm_' + key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    localStorage.setItem('wm_' + key, JSON.stringify(value));
  }
};

export const COUPONS: Record<string, { type: 'percent' | 'fixed'; value: number; label: string }> = {
  WELCOME10: { type: 'percent', value: 10, label: '-10% de bienvenue' },
  ETUDIANT15: { type: 'percent', value: 15, label: '-15% étudiants' },
  WEMA5000: { type: 'fixed', value: 5000, label: '-5 000 FCFA' }
};

export const TVA_RATE = 0.18;

export function fmtPrice(n: number): string {
  return new Intl.NumberFormat('fr-FR').format(Math.round(n)) + ' FCFA';
}

export function slugify(str: string): string {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

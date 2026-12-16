import { COUPONS, TVA_RATE } from './pricing';

export interface ApiListOptions<T = any> {
  force?: boolean;
  staleTime?: number;
  maxAge?: number;
  onRevalidate?: (res: { data: T[]; total?: number }) => void;
}

export interface ApiGetOptions<T = any> {
  force?: boolean;
  staleTime?: number;
  maxAge?: number;
  onRevalidate?: (item: T) => void;
}

const DEFAULT_STALE_MS = 15_000;
const DEFAULT_MAX_AGE_MS = 5 * 60_000;

interface CacheEntry<V> {
  value: V;
  ts: number;
  sig: string;
}

const listCache = new Map<string, CacheEntry<{ data: any[]; total?: number }>>();
const itemCache = new Map<string, CacheEntry<any>>();
const inflight = new Map<string, Promise<any>>();
const tableEpochs = new Map<string, number>();

let authHeadersProvider: (() => Record<string, string>) | null = null;

export function registerApiAuthProvider(provider: () => Record<string, string>): void {
  authHeadersProvider = provider;
}

export function getApiAuthHeaders(): Record<string, string> {
  try {
    return authHeadersProvider ? authHeadersProvider() : {};
  } catch {
    return {};
  }
}

function getEpoch(table: string): number {
  return tableEpochs.get(table) || 0;
}

function invalidateTable(table: string): void {
  tableEpochs.set(table, getEpoch(table) + 1);
  const listPrefix = `${table}?`;
  for (const k of listCache.keys()) {
    if (k.startsWith(listPrefix)) listCache.delete(k);
  }
  const itemPrefix = `${table}:`;
  for (const k of itemCache.keys()) {
    if (k.startsWith(itemPrefix)) itemCache.delete(k);
  }
  for (const k of inflight.keys()) {
    if (k.startsWith(`list:${listPrefix}`) || k.startsWith(`get:${itemPrefix}`)) {
      inflight.delete(k);
    }
  }
}

function buildListQuery(params: Record<string, string | number | boolean | undefined> = {}): string {
  const entries: Array<[string, string]> = [];
  const merged: Record<string, string | number | boolean | undefined> = {
    limit: 2000,
    ...params
  };
  for (const key of Object.keys(merged).sort()) {
    const val = merged[key];
    if (val === undefined || val === null || val === '') continue;
    entries.push([key, String(val)]);
  }
  return new URLSearchParams(entries).toString();
}

function safeSig(v: unknown): string {
  try {
    return JSON.stringify(v);
  } catch {
    return '';
  }
}

async function fetchListNetwork<T>(
  table: string,
  cacheKey: string,
  qs: string
): Promise<{ data: T[]; total?: number }> {
  const inflightKey = `list:${cacheKey}`;
  const existing = inflight.get(inflightKey);
  if (existing) return existing;

  const epochAtStart = getEpoch(table);
  const promise = (async () => {
    const res = await fetch(`/tables/${table}?${qs}`, {
      credentials: 'include',
      headers: { ...getApiAuthHeaders(), 'X-Requested-With': 'fetch' }
    });
    if (!res.ok) throw new Error(`Erreur API ${res.status}`);
    const json = (await res.json()) as { data: T[]; total?: number };
    if (getEpoch(table) === epochAtStart) {
      listCache.set(cacheKey, {
        value: json,
        ts: Date.now(),
        sig: safeSig(json)
      });
    }
    return json;
  })().finally(() => {
    if (inflight.get(inflightKey) === promise) {
      inflight.delete(inflightKey);
    }
  });

  inflight.set(inflightKey, promise);
  return promise;
}

async function fetchItemNetwork<T>(table: string, id: string): Promise<T> {
  const cacheKey = `${table}:${id}`;
  const inflightKey = `get:${cacheKey}`;
  const existing = inflight.get(inflightKey);
  if (existing) return existing;

  const epochAtStart = getEpoch(table);
  const promise = (async () => {
    const res = await fetch(`/tables/${table}/${id}`, {
      credentials: 'include',
      headers: { ...getApiAuthHeaders(), 'X-Requested-With': 'fetch' }
    });
    if (!res.ok) throw new Error(`Introuvable (${res.status})`);
    const json = (await res.json()) as T;
    if (getEpoch(table) === epochAtStart) {
      itemCache.set(cacheKey, {
        value: json,
        ts: Date.now(),
        sig: safeSig(json)
      });
    }
    return json;
  })().finally(() => {
    if (inflight.get(inflightKey) === promise) {
      inflight.delete(inflightKey);
    }
  });

  inflight.set(inflightKey, promise);
  return promise;
}

export const API = {
  invalidate(table?: string): void {
    if (table) {
      invalidateTable(table);
      return;
    }
    listCache.clear();
    itemCache.clear();
    inflight.clear();
  },

  async list<T = any>(
    table: string,
    params: Record<string, string | number | boolean | undefined> = {},
    options: ApiListOptions<T> = {}
  ): Promise<{ data: T[]; total?: number }> {
    const qs = buildListQuery(params);
    const cacheKey = `${table}?${qs}`;
    const staleTime = options.staleTime ?? DEFAULT_STALE_MS;
    const maxAge = options.maxAge ?? DEFAULT_MAX_AGE_MS;

    if (!options.force) {
      const cached = listCache.get(cacheKey);
      if (cached) {
        const age = Date.now() - cached.ts;
        if (age < maxAge) {
          if (age >= staleTime) {
            fetchListNetwork<T>(table, cacheKey, qs)
              .then(fresh => {
                if (options.onRevalidate && safeSig(fresh) !== cached.sig) {
                  options.onRevalidate(fresh);
                }
              })
              .catch(() => {});
          }
          return cached.value as { data: T[]; total?: number };
        }
        listCache.delete(cacheKey);
      }
    }

    return fetchListNetwork<T>(table, cacheKey, qs);
  },

  async get<T = any>(table: string, id: string, options: ApiGetOptions<T> = {}): Promise<T> {
    const cacheKey = `${table}:${id}`;
    const staleTime = options.staleTime ?? DEFAULT_STALE_MS;
    const maxAge = options.maxAge ?? DEFAULT_MAX_AGE_MS;

    if (!options.force) {
      const cached = itemCache.get(cacheKey);
      if (cached) {
        const age = Date.now() - cached.ts;
        if (age < maxAge) {
          if (age >= staleTime) {
            fetchItemNetwork<T>(table, id)
              .then(fresh => {
                if (options.onRevalidate && safeSig(fresh) !== cached.sig) {
                  options.onRevalidate(fresh);
                }
              })
              .catch(() => {});
          }
          return cached.value as T;
        }
        itemCache.delete(cacheKey);
      }
    }

    return fetchItemNetwork<T>(table, id);
  },

  async create<T = any>(table: string, data: Record<string, any>): Promise<T> {
    const res = await fetch(`/tables/${table}`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fetch',
        ...getApiAuthHeaders()
      },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      throw new Error(errJson?.error || `Erreur création (${res.status})`);
    }
    const created = await res.json();
    invalidateTable(table);
    return created;
  },

  async update<T = any>(table: string, id: string, data: Record<string, any>): Promise<T> {
    const res = await fetch(`/tables/${table}/${id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fetch',
        ...getApiAuthHeaders()
      },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      throw new Error(errJson?.error || `Erreur mise à jour (${res.status})`);
    }
    const updated = await res.json();
    invalidateTable(table);
    return updated;
  },

  async remove(table: string, id: string): Promise<void> {
    const res = await fetch(`/tables/${table}/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'fetch',
        ...getApiAuthHeaders()
      }
    });
    if (!res.ok && res.status !== 204) {
      const errJson = await res.json().catch(() => null);
      throw new Error(errJson?.error || `Erreur suppression (${res.status})`);
    }
    invalidateTable(table);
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

export { COUPONS, TVA_RATE };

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

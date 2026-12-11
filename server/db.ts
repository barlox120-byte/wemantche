import fs from 'fs';
import path from 'path';
import { and, eq, getTableColumns, isNull, or } from 'drizzle-orm';
import { getDb, isPostgresConfigured } from '../src/db/index.ts';
import { TABLE_REGISTRY, type TableName } from '../src/db/schema.ts';
import { seedPostgresIfEmpty } from '../src/db/seed.ts';
import { createSeedData } from './seed.ts';

const DB_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'wemantche-db.json');

type DbSchema = Record<string, any[]>;

let memoryDb: DbSchema | null = null;
let pgSeedPromise: Promise<boolean> | null = null;
let pgDevFallbackActive = false;

function isNetworkUnreachableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string; cause?: unknown };
  const code = String(e.code || '').toUpperCase();
  const msg = String(e.message || '').toLowerCase();
  if (
    code === 'ETIMEDOUT' ||
    code === 'ECONNREFUSED' ||
    code === 'ENETUNREACH' ||
    code === 'EHOSTUNREACH'
  ) {
    return true;
  }
  if (msg.includes('timeout') || msg.includes('econnrefused') || msg.includes('enetunreach')) {
    return true;
  }
  if (e.cause && e.cause !== err) {
    return isNetworkUnreachableError(e.cause);
  }
  return false;
}

function shouldUsePostgres(): boolean {
  return isPostgresConfigured() && !pgDevFallbackActive;
}

function handleDevFallback(err: unknown): boolean {
  if (process.env.NODE_ENV !== 'production' && isNetworkUnreachableError(err)) {
    if (!pgDevFallbackActive) {
      pgDevFallbackActive = true;
      console.warn('[Db] PostgreSQL unreachable from this environment; using local JSON fallback in dev.');
    }
    return true;
  }
  return false;
}

function ensureJsonDb(): DbSchema {
  if (memoryDb) return memoryDb;
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      memoryDb = JSON.parse(raw);
      return memoryDb!;
    } catch {
      // If corrupted, re-seed
    }
  }
  memoryDb = createSeedData();
  saveJsonDb();
  return memoryDb;
}

function saveJsonDb() {
  if (!memoryDb) return;
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(memoryDb, null, 2), 'utf-8');
}

function makeId(table: string): string {
  const prefix = table.slice(0, 4).replace(/[^a-z]/g, '') || 'rec';
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function isValidTableName(table: string): table is TableName {
  return Object.prototype.hasOwnProperty.call(TABLE_REGISTRY, table);
}

function pickTableColumns(tableDef: (typeof TABLE_REGISTRY)[TableName], payload: Record<string, any>) {
  const cols = getTableColumns(tableDef);
  const out: Record<string, any> = {};
  for (const key of Object.keys(cols)) {
    if (key in payload && payload[key] !== undefined) {
      out[key] = payload[key];
    }
  }
  return out;
}

async function ensurePgSeeded(): Promise<void> {
  if (!pgSeedPromise) {
    pgSeedPromise = seedPostgresIfEmpty().catch(err => {
      pgSeedPromise = null;
      throw err;
    });
  }
  await pgSeedPromise;
}

export const Db = {
  isValidTable(table: string): boolean {
    return isValidTableName(table);
  },

  async list(table: string, limit = 100): Promise<any[]> {
    if (!isValidTableName(table)) {
      throw new Error('Table inconnue');
    }

    if (!shouldUsePostgres()) {
      const db = ensureJsonDb();
      const rows = Array.isArray(db[table]) ? db[table] : [];
      return rows.filter(r => !r.deleted).slice(0, limit);
    }

    try {
      await ensurePgSeeded();
      const db = getDb();
      const tbl = TABLE_REGISTRY[table] as any;
      return await db
        .select()
        .from(tbl)
        .where(or(eq(tbl.deleted, false), isNull(tbl.deleted)))
        .limit(limit);
    } catch (error) {
      if (handleDevFallback(error)) {
        const db = ensureJsonDb();
        const rows = Array.isArray(db[table]) ? db[table] : [];
        return rows.filter(r => !r.deleted).slice(0, limit);
      }
      console.error('[Db.list] Database query failed');
      throw new Error('Erreur de lecture en base de données.', { cause: error });
    }
  },

  async get(table: string, id: string): Promise<any | null> {
    if (!isValidTableName(table)) {
      throw new Error('Table inconnue');
    }

    if (!shouldUsePostgres()) {
      const db = ensureJsonDb();
      const rows = Array.isArray(db[table]) ? db[table] : [];
      return rows.find(r => r.id === id && !r.deleted) || null;
    }

    try {
      await ensurePgSeeded();
      const db = getDb();
      const tbl = TABLE_REGISTRY[table] as any;
      const rows = await db
        .select()
        .from(tbl)
        .where(and(eq(tbl.id, id), or(eq(tbl.deleted, false), isNull(tbl.deleted))))
        .limit(1);
      return rows[0] || null;
    } catch (error) {
      if (handleDevFallback(error)) {
        const db = ensureJsonDb();
        const rows = Array.isArray(db[table]) ? db[table] : [];
        return rows.find(r => r.id === id && !r.deleted) || null;
      }
      console.error('[Db.get] Database query failed');
      throw new Error('Erreur de lecture en base de données.', { cause: error });
    }
  },

  async create(table: string, payload: Record<string, any>): Promise<any> {
    if (!isValidTableName(table)) {
      throw new Error('Table inconnue');
    }

    const now = Date.now();
    if (!shouldUsePostgres()) {
      const db = ensureJsonDb();
      if (!Array.isArray(db[table])) db[table] = [];
      const row = {
        ...payload,
        id: payload.id || makeId(table),
        created_at: payload.created_at || now,
        updated_at: now,
      };
      db[table].push(row);
      saveJsonDb();
      return row;
    }

    try {
      await ensurePgSeeded();
      const db = getDb();
      const tbl = TABLE_REGISTRY[table];
      const safeRow = pickTableColumns(tbl, {
        ...payload,
        id: payload.id || makeId(table),
        created_at: payload.created_at || now,
        updated_at: now,
        deleted: false,
      });
      const inserted = (await db
        .insert(tbl as any)
        .values(safeRow)
        .returning()) as any[];
      return inserted[0];
    } catch (error) {
      if (handleDevFallback(error)) {
        const db = ensureJsonDb();
        if (!Array.isArray(db[table])) db[table] = [];
        const row = {
          ...payload,
          id: payload.id || makeId(table),
          created_at: payload.created_at || now,
          updated_at: now,
        };
        db[table].push(row);
        saveJsonDb();
        return row;
      }
      console.error('[Db.create] Database insert failed');
      throw new Error('Erreur d’enregistrement en base de données.', { cause: error });
    }
  },

  async update(table: string, id: string, patch: Record<string, any>): Promise<any | null> {
    if (!isValidTableName(table)) {
      throw new Error('Table inconnue');
    }

    const now = Date.now();
    if (!shouldUsePostgres()) {
      const db = ensureJsonDb();
      if (!Array.isArray(db[table])) return null;
      const idx = db[table].findIndex(r => r.id === id);
      if (idx === -1) return null;
      db[table][idx] = {
        ...db[table][idx],
        ...patch,
        id,
        updated_at: now,
      };
      saveJsonDb();
      return db[table][idx];
    }

    try {
      await ensurePgSeeded();
      const db = getDb();
      const tbl = TABLE_REGISTRY[table];
      const { id: _ignoredId, ...rest } = patch;
      const safePatch = pickTableColumns(tbl, {
        ...rest,
        updated_at: now,
      });
      const updated = (await db
        .update(tbl as any)
        .set(safePatch)
        .where(eq((tbl as any).id, id))
        .returning()) as any[];
      return updated[0] || null;
    } catch (error) {
      if (handleDevFallback(error)) {
        const db = ensureJsonDb();
        if (!Array.isArray(db[table])) return null;
        const idx = db[table].findIndex(r => r.id === id);
        if (idx === -1) return null;
        db[table][idx] = {
          ...db[table][idx],
          ...patch,
          id,
          updated_at: now,
        };
        saveJsonDb();
        return db[table][idx];
      }
      console.error('[Db.update] Database update failed');
      throw new Error('Erreur de mise à jour en base de données.', { cause: error });
    }
  },

  async remove(table: string, id: string): Promise<boolean> {
    if (!isValidTableName(table)) {
      throw new Error('Table inconnue');
    }

    const now = Date.now();
    if (!shouldUsePostgres()) {
      const db = ensureJsonDb();
      if (!Array.isArray(db[table])) return false;
      const idx = db[table].findIndex(r => r.id === id);
      if (idx === -1) return false;
      db[table][idx].deleted = true;
      db[table][idx].updated_at = now;
      saveJsonDb();
      return true;
    }

    try {
      await ensurePgSeeded();
      const db = getDb();
      const tbl = TABLE_REGISTRY[table] as any;
      const updated = await db
        .update(tbl)
        .set({ deleted: true, updated_at: now })
        .where(eq(tbl.id, id))
        .returning({ id: tbl.id });
      return updated.length > 0;
    } catch (error) {
      if (handleDevFallback(error)) {
        const db = ensureJsonDb();
        if (!Array.isArray(db[table])) return false;
        const idx = db[table].findIndex(r => r.id === id);
        if (idx === -1) return false;
        db[table][idx].deleted = true;
        db[table][idx].updated_at = now;
        saveJsonDb();
        return true;
      }
      console.error('[Db.remove] Database delete failed');
      throw new Error('Erreur de suppression en base de données.', { cause: error });
    }
  },
};

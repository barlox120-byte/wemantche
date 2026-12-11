import fs from 'fs';
import path from 'path';
import { createSeedData } from './seed.ts';

const DB_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'wemantche-db.json');

type DbSchema = Record<string, any[]>;

let memoryDb: DbSchema | null = null;

function ensureDb(): DbSchema {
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
  saveDb();
  return memoryDb;
}

function saveDb() {
  if (!memoryDb) return;
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(memoryDb, null, 2), 'utf-8');
}

function makeId(table: string): string {
  const prefix = table.slice(0, 4).replace(/[^a-z]/g, '') || 'rec';
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const Db = {
  list(table: string, limit = 100): any[] {
    const db = ensureDb();
    const rows = Array.isArray(db[table]) ? db[table] : [];
    return rows.filter(r => !r.deleted).slice(0, limit);
  },

  get(table: string, id: string): any | null {
    const db = ensureDb();
    const rows = Array.isArray(db[table]) ? db[table] : [];
    return rows.find(r => r.id === id && !r.deleted) || null;
  },

  create(table: string, payload: Record<string, any>): any {
    const db = ensureDb();
    if (!Array.isArray(db[table])) db[table] = [];
    const now = Date.now();
    const row = {
      ...payload,
      id: payload.id || makeId(table),
      created_at: payload.created_at || now,
      updated_at: now
    };
    db[table].push(row);
    saveDb();
    return row;
  },

  update(table: string, id: string, patch: Record<string, any>): any | null {
    const db = ensureDb();
    if (!Array.isArray(db[table])) return null;
    const idx = db[table].findIndex(r => r.id === id);
    if (idx === -1) return null;
    db[table][idx] = {
      ...db[table][idx],
      ...patch,
      id,
      updated_at: Date.now()
    };
    saveDb();
    return db[table][idx];
  },

  remove(table: string, id: string): boolean {
    const db = ensureDb();
    if (!Array.isArray(db[table])) return false;
    const idx = db[table].findIndex(r => r.id === id);
    if (idx === -1) return false;
    db[table][idx].deleted = true;
    db[table][idx].updated_at = Date.now();
    saveDb();
    return true;
  }
};

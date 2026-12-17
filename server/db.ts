import fs from 'fs';
import path from 'path';
import { and, desc, eq, getTableColumns, isNull, or, sql } from 'drizzle-orm';
import { isLegacyDeadlineList, LEGACY_DEADLINE_IDS, SITE_DEADLINES, SITE_DOC_TYPES } from '../src/data/configuratorData.ts';
import { getDb, getPool, isPostgresConfigured } from '../src/db/index.ts';
import { authOtps, TABLE_REGISTRY, type TableName } from '../src/db/schema.ts';
import { seedPostgresIfEmpty } from '../src/db/seed.ts';
import { createSeedData } from './seed.ts';

const DB_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'wemantche-db.json');
const DB_TMP_FILE = path.join(DB_DIR, 'wemantche-db.json.tmp');
const READ_CACHE_TTL_MS = 15_000;

type DbSchema = Record<string, any[]>;

let memoryDb: DbSchema | null = null;
let jsonIdIndexes = new Map<string, Map<string, number>>();
let pgSeedPromise: Promise<boolean> | null = null;
let pgDevFallbackActive = false;

let jsonDirty = false;
let jsonSaveTimer: ReturnType<typeof setTimeout> | null = null;
let jsonFlushPromise: Promise<void> | null = null;
let shutdownHooksRegistered = false;

const tableEpochs = new Map<string, number>();
const listCache = new Map<string, { epoch: number; expiresAt: number; data: any[] }>();
const getCache = new Map<string, { epoch: number; expiresAt: number; data: any | null }>();

const PG_SCHEMA_UPDATES = [
  'ALTER TABLE "categories" ADD COLUMN IF NOT EXISTS "promo_enabled" boolean DEFAULT false',
  'ALTER TABLE "categories" ADD COLUMN IF NOT EXISTS "promo_price" integer DEFAULT 0',
  'ALTER TABLE "doc_types" ADD COLUMN IF NOT EXISTS "delay_express" text DEFAULT \'\'',
  'ALTER TABLE "doc_types" ADD COLUMN IF NOT EXISTS "delay_standard" text DEFAULT \'\'',
  'ALTER TABLE "doc_types" ADD COLUMN IF NOT EXISTS "delay_prolonge" text DEFAULT \'\'',
  'ALTER TABLE "deadlines" ADD COLUMN IF NOT EXISTS "badge" text DEFAULT \'\'',
  'ALTER TABLE "deadlines" ADD COLUMN IF NOT EXISTS "description" text DEFAULT \'\'',
  'ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "customer_phone" text DEFAULT \'\'',
  'ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "payment_ref" text DEFAULT \'\'',
  'ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "assigned_writer_id" text DEFAULT \'\'',
  'ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "assigned_to" text DEFAULT \'\'',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "doc_type_id" text DEFAULT \'\'',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "deadline_id" text DEFAULT \'\'',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "city" text DEFAULT \'\'',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "preferred_contact" text DEFAULT \'\'',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "indicative_quote" boolean DEFAULT false',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "answers" jsonb DEFAULT \'{}\'::jsonb NOT NULL',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "sections_snapshot" jsonb DEFAULT \'[]\'::jsonb NOT NULL',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "applied_rules" jsonb DEFAULT \'[]\'::jsonb NOT NULL',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "status_history" jsonb DEFAULT \'[]\'::jsonb NOT NULL',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "payment_status" text DEFAULT \'\'',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "payment_method" text DEFAULT \'\'',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "payment_ref" text DEFAULT \'\'',
  'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "assigned_writer_id" text DEFAULT \'\'',
  `CREATE TABLE IF NOT EXISTS "doc_type_configs" (
    "id" text PRIMARY KEY NOT NULL,
    "doc_type_id" text NOT NULL,
    "doc_type_name" text DEFAULT '',
    "schema_version" integer DEFAULT 2 NOT NULL,
    "description" text DEFAULT '',
    "indicative_quote" boolean DEFAULT false NOT NULL,
    "show_subject_field" boolean DEFAULT true NOT NULL,
    "subject_label" text DEFAULT '',
    "subject_placeholder" text DEFAULT '',
    "show_page_count" boolean DEFAULT true NOT NULL,
    "file_suggestions" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "levels" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "languages" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "formats" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "details" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "sections" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "extras" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "pricing_rules" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "created_at" bigint,
    "updated_at" bigint,
    "deleted" boolean DEFAULT false
  )`,
  `CREATE TABLE IF NOT EXISTS "fedapay_transactions" (
    "id" text PRIMARY KEY NOT NULL,
    "order_id" text NOT NULL,
    "order_kind" text NOT NULL,
    "order_number" text DEFAULT '',
    "tx_id" text DEFAULT '',
    "amount" integer DEFAULT 0 NOT NULL,
    "payment_method" text DEFAULT '',
    "payment_status" text DEFAULT 'en attente',
    "created_at" bigint,
    "updated_at" bigint
  )`,
  `CREATE TABLE IF NOT EXISTS "site_visits" (
    "id" text PRIMARY KEY NOT NULL,
    "session_id" text NOT NULL,
    "visitor_id" text DEFAULT '',
    "path" text NOT NULL,
    "page_title" text DEFAULT '',
    "referrer" text DEFAULT 'direct',
    "country" text DEFAULT '',
    "country_code" text DEFAULT '',
    "region" text DEFAULT '',
    "city" text DEFAULT '',
    "device_type" text DEFAULT 'Ordinateur',
    "browser" text DEFAULT 'Autre',
    "os" text DEFAULT 'Autre',
    "language" text DEFAULT 'fr',
    "screen" text DEFAULT '',
    "user_email" text DEFAULT '',
    "visited_ts" bigint NOT NULL,
    "created_at" bigint,
    "updated_at" bigint,
    "deleted" boolean DEFAULT false
  )`,
  `CREATE TABLE IF NOT EXISTS "auth_otps" (
    "id" text PRIMARY KEY NOT NULL,
    "user_id" text NOT NULL,
    "email" text NOT NULL,
    "purpose" text DEFAULT 'login' NOT NULL,
    "code_hash" text NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "expires_at" bigint NOT NULL,
    "consumed" boolean DEFAULT false NOT NULL,
    "created_at" bigint,
    "updated_at" bigint
  )`,
  `CREATE TABLE IF NOT EXISTS "email_campaigns" (
    "id" text PRIMARY KEY NOT NULL,
    "subject" text NOT NULL,
    "preheader" text DEFAULT '',
    "heading" text DEFAULT '',
    "banner_url" text DEFAULT '',
    "campaign_type" text DEFAULT 'marketing',
    "audience" text DEFAULT 'all_clients' NOT NULL,
    "recipient_emails" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "body_html" text DEFAULT '' NOT NULL,
    "body_text" text DEFAULT '',
    "cta_label" text DEFAULT '',
    "cta_url" text DEFAULT '',
    "recipients_count" integer DEFAULT 0 NOT NULL,
    "sent_count" integer DEFAULT 0 NOT NULL,
    "failed_count" integer DEFAULT 0 NOT NULL,
    "status" text DEFAULT 'brouillon' NOT NULL,
    "sent_by" text DEFAULT '',
    "sent_at" bigint,
    "created_at" bigint,
    "updated_at" bigint,
    "deleted" boolean DEFAULT false
  )`,
  `CREATE TABLE IF NOT EXISTS "email_logs" (
    "id" text PRIMARY KEY NOT NULL,
    "campaign_id" text DEFAULT '',
    "recipient_email" text NOT NULL,
    "recipient_name" text DEFAULT '',
    "template" text DEFAULT 'custom' NOT NULL,
    "subject" text NOT NULL,
    "status" text DEFAULT 'envoyé' NOT NULL,
    "error_message" text DEFAULT '',
    "sent_at" bigint NOT NULL,
    "created_at" bigint,
    "updated_at" bigint,
    "deleted" boolean DEFAULT false
  )`,
  `CREATE TABLE IF NOT EXISTS "newsletter_subscribers" (
    "id" text PRIMARY KEY NOT NULL,
    "email" text NOT NULL,
    "name" text DEFAULT '',
    "source" text DEFAULT 'footer' NOT NULL,
    "status" text DEFAULT 'actif' NOT NULL,
    "subscribed_at" bigint NOT NULL,
    "created_at" bigint,
    "updated_at" bigint,
    "deleted" boolean DEFAULT false
  )`,
  'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "preheader" text DEFAULT \'\'',
  'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "heading" text DEFAULT \'\'',
  'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "banner_url" text DEFAULT \'\'',
  'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "campaign_type" text DEFAULT \'marketing\'',
];

const PG_PERFORMANCE_INDEXES = [
  'CREATE INDEX IF NOT EXISTS "idx_blog_posts_published" ON "blog_posts" USING btree ("published", "is_draft")',
  'CREATE INDEX IF NOT EXISTS "idx_deadlines_active_sort" ON "deadlines" USING btree ("active", "sort_order")',
  'CREATE INDEX IF NOT EXISTS "idx_doc_types_active_sort" ON "doc_types" USING btree ("active", "sort_order")',
  'CREATE INDEX IF NOT EXISTS "idx_doc_type_configs_doc_type" ON "doc_type_configs" USING btree ("doc_type_id")',
  'CREATE INDEX IF NOT EXISTS "idx_custom_orders_email_lower" ON "custom_orders" USING btree (LOWER("customer_email"))',
  'CREATE INDEX IF NOT EXISTS "idx_custom_orders_doc_type" ON "custom_orders" USING btree ("doc_type_id")',
  'CREATE INDEX IF NOT EXISTS "idx_custom_orders_deadline" ON "custom_orders" USING btree ("deadline_id")',
  'CREATE INDEX IF NOT EXISTS "idx_custom_orders_writer" ON "custom_orders" USING btree ("assigned_writer_id")',
  'CREATE INDEX IF NOT EXISTS "idx_fedapay_tx_order" ON "fedapay_transactions" USING btree ("order_id", "order_kind")',
  'CREATE INDEX IF NOT EXISTS "idx_fedapay_tx_txid" ON "fedapay_transactions" USING btree ("tx_id")',
  'CREATE INDEX IF NOT EXISTS "idx_messages_email_lower" ON "messages" USING btree (LOWER("email"))',
  'CREATE INDEX IF NOT EXISTS "idx_notifications_email_lower" ON "notifications" USING btree (LOWER("user_email"))',
  'CREATE INDEX IF NOT EXISTS "idx_order_files_order" ON "order_files" USING btree ("order_id", "is_current")',
  'CREATE INDEX IF NOT EXISTS "idx_orders_email_lower" ON "orders" USING btree (LOWER("customer_email"))',
  'CREATE INDEX IF NOT EXISTS "idx_orders_status" ON "orders" USING btree ("status")',
  'CREATE INDEX IF NOT EXISTS "idx_orders_writer" ON "orders" USING btree ("assigned_writer_id")',
  'CREATE INDEX IF NOT EXISTS "idx_product_files_product" ON "product_files" USING btree ("product_id", "sort_order")',
  'CREATE INDEX IF NOT EXISTS "idx_products_status_deleted" ON "products" USING btree ("status", "deleted")',
  'CREATE INDEX IF NOT EXISTS "idx_products_featured" ON "products" USING btree ("featured")',
  'CREATE INDEX IF NOT EXISTS "idx_reviews_product" ON "reviews" USING btree ("product_id", "approved")',
  'CREATE INDEX IF NOT EXISTS "idx_testimonials_visible_sort" ON "testimonials" USING btree ("visible", "sort_order")',
  'CREATE INDEX IF NOT EXISTS "idx_users_email_lower" ON "users" USING btree (LOWER("email"))',
  'CREATE INDEX IF NOT EXISTS "idx_site_visits_ts" ON "site_visits" USING btree ("visited_ts")',
  'CREATE INDEX IF NOT EXISTS "idx_site_visits_country" ON "site_visits" USING btree ("country_code")',
  'CREATE INDEX IF NOT EXISTS "idx_site_visits_path" ON "site_visits" USING btree ("path")',
  'CREATE INDEX IF NOT EXISTS "idx_auth_otps_email" ON "auth_otps" USING btree ("email", "purpose")',
  'CREATE INDEX IF NOT EXISTS "idx_auth_otps_user" ON "auth_otps" USING btree ("user_id")',
  'CREATE INDEX IF NOT EXISTS "idx_email_campaigns_sent_at" ON "email_campaigns" USING btree ("sent_at")',
  'CREATE INDEX IF NOT EXISTS "idx_email_logs_recipient" ON "email_logs" USING btree ("recipient_email")',
  'CREATE INDEX IF NOT EXISTS "idx_email_logs_campaign" ON "email_logs" USING btree ("campaign_id")',
  'CREATE INDEX IF NOT EXISTS "idx_email_logs_sent_at" ON "email_logs" USING btree ("sent_at")',
  'CREATE UNIQUE INDEX IF NOT EXISTS "idx_newsletter_subscribers_email" ON "newsletter_subscribers" USING btree (LOWER("email"))',
  'CREATE INDEX IF NOT EXISTS "idx_newsletter_subscribers_status" ON "newsletter_subscribers" USING btree ("status", "deleted")',
];

function getTableEpoch(table: string): number {
  return tableEpochs.get(table) ?? 0;
}

function invalidateDbCache(table: string) {
  tableEpochs.set(table, getTableEpoch(table) + 1);
  const prefix = `${table}|`;
  for (const key of listCache.keys()) {
    if (key.startsWith(prefix)) listCache.delete(key);
  }
  for (const key of getCache.keys()) {
    if (key.startsWith(prefix)) getCache.delete(key);
  }
}

function buildListCacheKey(
  table: string,
  limit: number,
  filters: Array<[string, string]>,
  omitSet: Set<string>
): string {
  const filterPart =
    filters.length > 0
      ? [...filters]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([k, v]) => `${k}=${v}`)
          .join('&')
      : '';
  const omitPart = omitSet.size > 0 ? [...omitSet].sort().join(',') : '';
  return `${table}|${limit}|${filterPart}|${omitPart}`;
}

function buildGetCacheKey(table: string, id: string): string {
  return `${table}|${id}`;
}

function rebuildJsonIndexes(db: DbSchema) {
  const next = new Map<string, Map<string, number>>();
  for (const [table, rows] of Object.entries(db)) {
    if (!Array.isArray(rows)) continue;
    const map = new Map<string, number>();
    for (let i = 0; i < rows.length; i++) {
      const id = rows[i]?.id;
      if (typeof id === 'string' && id) {
        map.set(id, i);
      }
    }
    next.set(table, map);
  }
  jsonIdIndexes = next;
}

function getJsonTableIndex(table: string): Map<string, number> {
  let map = jsonIdIndexes.get(table);
  if (!map) {
    map = new Map<string, number>();
    jsonIdIndexes.set(table, map);
  }
  return map;
}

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

function flushJsonDbSync() {
  if (!memoryDb || !jsonDirty) return;
  if (jsonSaveTimer) {
    clearTimeout(jsonSaveTimer);
    jsonSaveTimer = null;
  }
  try {
    if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
    fs.writeFileSync(DB_TMP_FILE, JSON.stringify(memoryDb), 'utf-8');
    fs.renameSync(DB_TMP_FILE, DB_FILE);
    jsonDirty = false;
  } catch {
    // Ignore shutdown flush errors
  }
}

function registerShutdownFlushHooks() {
  if (shutdownHooksRegistered) return;
  shutdownHooksRegistered = true;
  const flushHandler = () => {
    flushJsonDbSync();
  };
  process.once('beforeExit', flushHandler);
  process.once('exit', flushHandler);
  process.once('SIGINT', () => {
    flushJsonDbSync();
    process.exit(0);
  });
  process.once('SIGTERM', () => {
    flushJsonDbSync();
    process.exit(0);
  });
}

async function flushJsonDbAsync(): Promise<void> {
  if (jsonFlushPromise) return jsonFlushPromise;
  jsonFlushPromise = (async () => {
    try {
      while (jsonDirty && memoryDb) {
        jsonDirty = false;
        const snapshot = JSON.stringify(memoryDb);
        await fs.promises.mkdir(DB_DIR, { recursive: true });
        await fs.promises.writeFile(DB_TMP_FILE, snapshot, 'utf-8');
        await fs.promises.rename(DB_TMP_FILE, DB_FILE);
      }
    } catch (err) {
      console.error('[Db] Async JSON flush failed:', err);
    } finally {
      jsonFlushPromise = null;
    }
  })();
  return jsonFlushPromise;
}

function scheduleJsonSave() {
  if (!memoryDb) return;
  registerShutdownFlushHooks();
  jsonDirty = true;
  if (jsonSaveTimer) clearTimeout(jsonSaveTimer);
  jsonSaveTimer = setTimeout(() => {
    jsonSaveTimer = null;
    void flushJsonDbAsync();
  }, 80);
}

function ensureJsonDb(): DbSchema {
  if (memoryDb) return memoryDb;
  registerShutdownFlushHooks();
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      memoryDb = JSON.parse(raw);
      if (!Array.isArray(memoryDb!.doc_type_configs) || memoryDb!.doc_type_configs.length === 0) {
        const seed = createSeedData();
        memoryDb!.doc_type_configs = seed.doc_type_configs;
        jsonDirty = true;
      }
      for (const tbl of ['auth_otps', 'email_campaigns', 'email_logs', 'newsletter_subscribers']) {
        if (!Array.isArray(memoryDb![tbl])) {
          memoryDb![tbl] = [];
          jsonDirty = true;
        }
      }
      rebuildJsonIndexes(memoryDb!);
      if (jsonDirty) flushJsonDbSync();
      return memoryDb!;
    } catch {
      // If corrupted, re-seed
    }
  }
  memoryDb = createSeedData();
  rebuildJsonIndexes(memoryDb);
  jsonDirty = true;
  flushJsonDbSync();
  return memoryDb;
}

function makeId(table: string): string {
  const prefix = table.slice(0, 4).replace(/[^a-z]/g, '') || 'rec';
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function isValidTableName(table: string): table is TableName {
  return Object.prototype.hasOwnProperty.call(TABLE_REGISTRY, table);
}

function pickTableColumns(
  tableDef: (typeof TABLE_REGISTRY)[TableName],
  payload: Record<string, any>,
  allowedCols?: Set<string> | null
) {
  const cols = getTableColumns(tableDef);
  const out: Record<string, any> = {};
  for (const key of Object.keys(cols)) {
    if (allowedCols && allowedCols.size > 0 && !allowedCols.has(key)) continue;
    if (key in payload && payload[key] !== undefined) {
      out[key] = payload[key];
    }
  }
  return out;
}

const pgExistingColsCache = new Map<string, Set<string>>();

function isPgUndefinedColumnError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; cause?: unknown };
  if (String(e.code || '') === '42703') return true;
  if (e.cause && e.cause !== err) return isPgUndefinedColumnError(e.cause);
  return false;
}

async function getPgExistingColumns(table: string, refresh = false): Promise<Set<string> | null> {
  if (!refresh && pgExistingColsCache.has(table)) {
    return pgExistingColsCache.get(table)!;
  }
  try {
    const res = await getPool().query(
      'SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1',
      [table]
    );
    const cols = new Set<string>();
    for (const row of res.rows) {
      if (row?.column_name) cols.add(String(row.column_name));
    }
    if (cols.size > 0) {
      pgExistingColsCache.set(table, cols);
      return cols;
    }
  } catch {
    // Ignore introspection errors
  }
  return null;
}

function buildPgSelectShape(
  tbl: Record<string, any>,
  validCols: Record<string, any>,
  omitSet: Set<string>,
  allowedCols?: Set<string> | null
): Record<string, any> {
  const shape: Record<string, any> = {};
  for (const col of Object.keys(validCols)) {
    if (omitSet.has(col)) continue;
    if (allowedCols && allowedCols.size > 0 && !allowedCols.has(col)) continue;
    shape[col] = tbl[col];
  }
  return shape;
}

const EMAIL_FILTER_COLS = new Set(['email', 'customer_email', 'user_email', 'admin_email']);

export interface DbListOptions {
  limit?: number;
  filters?: Record<string, string>;
  omit?: string[];
}

function projectJsonRows(rows: any[], filters: Array<[string, string]>, omitSet: Set<string>, limit: number): any[] {
  const matched: any[] = [];
  for (let i = 0; i < rows.length && matched.length < limit; i++) {
    const r = rows[i];
    if (!r || r.deleted) continue;

    let ok = true;
    for (let j = 0; j < filters.length; j++) {
      const [col, val] = filters[j];
      const rowVal = r[col];
      if (EMAIL_FILTER_COLS.has(col)) {
        if (String(rowVal ?? '').toLowerCase() !== val.toLowerCase()) {
          ok = false;
          break;
        }
      } else if (typeof rowVal === 'boolean') {
        const expected = val === 'true' || val === '1';
        if (rowVal !== expected) {
          ok = false;
          break;
        }
      } else if (String(rowVal ?? '') !== val) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;

    if (omitSet.size === 0) {
      matched.push(r);
    } else {
      const copy: Record<string, any> = {};
      for (const key of Object.keys(r)) {
        if (!omitSet.has(key)) copy[key] = r[key];
      }
      matched.push(copy);
    }
  }
  return matched;
}

async function ensurePgDocTypeConfigsBackfilled(): Promise<void> {
  try {
    const db = getDb();
    const tbl = TABLE_REGISTRY.doc_type_configs;
    const existing = await db.select({ id: tbl.id }).from(tbl).limit(1);
    if (existing.length > 0) return;

    const seed = createSeedData();
    const rows = Array.isArray(seed.doc_type_configs) ? seed.doc_type_configs : [];
    if (rows.length === 0) return;
    const normalized = rows.map(row => pickTableColumns(tbl, row));
    await db
      .insert(tbl as any)
      .values(normalized)
      .onConflictDoNothing();
  } catch {
    // Non-fatal if doc_type_configs cannot be backfilled by a restricted DB role
  }
}

async function ensurePgPerformanceIndexes(): Promise<void> {
  try {
    const pgPool = getPool();
    await Promise.all([
      ...PG_SCHEMA_UPDATES.map(stmt => pgPool.query(stmt).catch(() => undefined)),
      ...PG_PERFORMANCE_INDEXES.map(stmt => pgPool.query(stmt).catch(() => undefined)),
    ]);
  } catch {
    // Non-fatal: table permissions or read-only roles may skip index creation
  }
}

async function ensurePgDeadlinesUpgraded(): Promise<void> {
  try {
    const pgPool = getPool();
    const now = Date.now();
    const dlRes = await pgPool.query('SELECT "id", "deleted" FROM "deadlines"');
    const existingRows = (dlRes.rows || []).map((r: any) => ({ id: String(r.id), deleted: Boolean(r.deleted) }));
    if (existingRows.length === 0 || isLegacyDeadlineList(existingRows)) {
      await pgPool.query('DELETE FROM "deadlines" WHERE "id" = ANY($1::text[])', [Array.from(LEGACY_DEADLINE_IDS)]);
      for (const dl of SITE_DEADLINES) {
        await pgPool.query(
          `INSERT INTO "deadlines" ("id", "label", "badge", "description", "icon", "fee_percent", "fee_fixed", "sort_order", "active", "created_at", "updated_at", "deleted")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, false)
           ON CONFLICT ("id") DO UPDATE SET
             "label" = EXCLUDED."label",
             "badge" = EXCLUDED."badge",
             "description" = EXCLUDED."description",
             "icon" = EXCLUDED."icon",
             "sort_order" = EXCLUDED."sort_order",
             "active" = true,
             "deleted" = false,
             "updated_at" = EXCLUDED."updated_at"`,
          [
            dl.id,
            dl.label,
            dl.badge || '',
            dl.description || '',
            dl.icon || 'fa-clock',
            dl.fee_percent,
            dl.fee_fixed,
            dl.sort_order,
            dl.active,
            now,
            now
          ]
        );
      }
    }
    for (const dt of SITE_DOC_TYPES) {
      await pgPool.query(
        `UPDATE "doc_types"
         SET "delay_express" = CASE WHEN COALESCE("delay_express", '') = '' THEN $2 ELSE "delay_express" END,
             "delay_standard" = CASE WHEN COALESCE("delay_standard", '') = '' THEN $3 ELSE "delay_standard" END,
             "delay_prolonge" = CASE WHEN COALESCE("delay_prolonge", '') = '' THEN $4 ELSE "delay_prolonge" END
         WHERE "id" = $1`,
        [dt.id, dt.delay_express || '', dt.delay_standard || '', dt.delay_prolonge || '']
      );
    }
  } catch {
    // Non-fatal if restricted DB role cannot backfill deadlines
  }
}

async function ensurePgSeeded(): Promise<void> {
  if (!pgSeedPromise) {
    pgSeedPromise = (async () => {
      const seeded = await seedPostgresIfEmpty();
      await ensurePgPerformanceIndexes();
      await ensurePgDeadlinesUpgraded();
      await ensurePgDocTypeConfigsBackfilled();
      return seeded;
    })().catch(err => {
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

  async list(table: string, limitOrOpts: number | DbListOptions = 100): Promise<any[]> {
    if (!isValidTableName(table)) {
      throw new Error('Table inconnue');
    }

    const opts: DbListOptions = typeof limitOrOpts === 'number' ? { limit: limitOrOpts } : limitOrOpts || {};
    const limit = Math.min(2000, Math.max(1, opts.limit ?? 100));
    const tblDef = TABLE_REGISTRY[table];
    const validCols = getTableColumns(tblDef) as Record<string, any>;

    const validFilters: Array<[string, string]> = [];
    if (opts.filters) {
      for (const [col, rawVal] of Object.entries(opts.filters)) {
        if (col === 'deleted' || !Object.prototype.hasOwnProperty.call(validCols, col)) continue;
        if (rawVal !== undefined && rawVal !== '') {
          validFilters.push([col, String(rawVal)]);
        }
      }
    }

    const omitSet = new Set<string>();
    if (Array.isArray(opts.omit)) {
      for (const col of opts.omit) {
        if (col !== 'id' && Object.prototype.hasOwnProperty.call(validCols, col)) {
          omitSet.add(col);
        }
      }
    }

    const epoch = getTableEpoch(table);
    const cacheKey = buildListCacheKey(table, limit, validFilters, omitSet);
    const cached = listCache.get(cacheKey);
    if (cached && cached.epoch === epoch && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const writeCache = (result: any[]) => {
      if (getTableEpoch(table) === epoch) {
        if (listCache.size > 300) listCache.clear();
        listCache.set(cacheKey, {
          epoch,
          expiresAt: Date.now() + READ_CACHE_TTL_MS,
          data: result,
        });
      }
      return result;
    };

    if (!shouldUsePostgres()) {
      const db = ensureJsonDb();
      const rawRows = Array.isArray(db[table]) ? db[table] : [];
      const orderedRows =
        table === 'site_visits'
          ? [...rawRows].sort((a, b) => (Number(b?.visited_ts) || 0) - (Number(a?.visited_ts) || 0))
          : rawRows;
      return writeCache(projectJsonRows(orderedRows, validFilters, omitSet, limit));
    }

    try {
      await ensurePgSeeded();
      const db = getDb();
      const tbl = tblDef as any;

      const runListQuery = async (allowedCols?: Set<string> | null) => {
        const conditions = [or(eq(tbl.deleted, false), isNull(tbl.deleted))];
        for (const [col, val] of validFilters) {
          if (allowedCols && allowedCols.size > 0 && !allowedCols.has(col)) continue;
          const colRef = tbl[col];
          if (EMAIL_FILTER_COLS.has(col)) {
            conditions.push(sql`lower(${colRef}) = ${val.toLowerCase()}`);
          } else if (validCols[col]?.dataType === 'boolean') {
            conditions.push(eq(colRef, val === 'true' || val === '1'));
          } else {
            conditions.push(eq(colRef, val));
          }
        }

        if (omitSet.size > 0 || (allowedCols && allowedCols.size > 0)) {
          const selectShape = buildPgSelectShape(tbl, validCols, omitSet, allowedCols);
          const query = db
            .select(selectShape)
            .from(tbl)
            .where(and(...conditions));
          return table === 'site_visits'
            ? await query.orderBy(desc(tbl.visited_ts)).limit(limit)
            : await query.limit(limit);
        }

        const query = db
          .select()
          .from(tbl)
          .where(and(...conditions));
        return table === 'site_visits'
          ? await query.orderBy(desc(tbl.visited_ts)).limit(limit)
          : await query.limit(limit);
      };

      try {
        const rows = await runListQuery(pgExistingColsCache.get(table));
        return writeCache(rows);
      } catch (queryErr) {
        if (isPgUndefinedColumnError(queryErr)) {
          const existingCols = await getPgExistingColumns(table, true);
          if (existingCols && existingCols.size > 0) {
            return writeCache(await runListQuery(existingCols));
          }
        }
        throw queryErr;
      }
    } catch (error) {
      if (handleDevFallback(error)) {
        const db = ensureJsonDb();
        const rawRows = Array.isArray(db[table]) ? db[table] : [];
        const orderedRows =
          table === 'site_visits'
            ? [...rawRows].sort((a, b) => (Number(b?.visited_ts) || 0) - (Number(a?.visited_ts) || 0))
            : rawRows;
        return writeCache(projectJsonRows(orderedRows, validFilters, omitSet, limit));
      }
      console.error('[Db.list] Database query failed');
      throw new Error('Erreur de lecture en base de données.', { cause: error });
    }
  },

  async get(table: string, id: string): Promise<any | null> {
    if (!isValidTableName(table)) {
      throw new Error('Table inconnue');
    }

    const epoch = getTableEpoch(table);
    const cacheKey = buildGetCacheKey(table, id);
    const cached = getCache.get(cacheKey);
    if (cached && cached.epoch === epoch && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const writeCache = (row: any | null) => {
      if (getTableEpoch(table) === epoch) {
        if (getCache.size > 500) getCache.clear();
        getCache.set(cacheKey, {
          epoch,
          expiresAt: Date.now() + READ_CACHE_TTL_MS,
          data: row,
        });
      }
      return row;
    };

    const getFromJson = () => {
      const db = ensureJsonDb();
      const rows = Array.isArray(db[table]) ? db[table] : [];
      const idx = getJsonTableIndex(table).get(id);
      if (idx !== undefined) {
        const candidate = rows[idx];
        return candidate && !candidate.deleted ? candidate : null;
      }
      return null;
    };

    if (!shouldUsePostgres()) {
      return writeCache(getFromJson());
    }

    try {
      await ensurePgSeeded();
      const db = getDb();
      const tbl = TABLE_REGISTRY[table] as any;
      const validCols = getTableColumns(TABLE_REGISTRY[table]) as Record<string, any>;
      const runGetQuery = async (allowedCols?: Set<string> | null) => {
        if (allowedCols && allowedCols.size > 0) {
          const shape = buildPgSelectShape(tbl, validCols, new Set<string>(), allowedCols);
          const rows = await db
            .select(shape)
            .from(tbl)
            .where(and(eq(tbl.id, id), or(eq(tbl.deleted, false), isNull(tbl.deleted))))
            .limit(1);
          return rows[0] || null;
        }
        const rows = await db
          .select()
          .from(tbl)
          .where(and(eq(tbl.id, id), or(eq(tbl.deleted, false), isNull(tbl.deleted))))
          .limit(1);
        return rows[0] || null;
      };
      try {
        return writeCache(await runGetQuery(pgExistingColsCache.get(table)));
      } catch (queryErr) {
        if (isPgUndefinedColumnError(queryErr)) {
          const existingCols = await getPgExistingColumns(table, true);
          if (existingCols && existingCols.size > 0) {
            return writeCache(await runGetQuery(existingCols));
          }
        }
        throw queryErr;
      }
    } catch (error) {
      if (handleDevFallback(error)) {
        return writeCache(getFromJson());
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
    const createInJson = () => {
      const db = ensureJsonDb();
      if (!Array.isArray(db[table])) db[table] = [];
      const row = {
        ...payload,
        id: payload.id || makeId(table),
        created_at: payload.created_at || now,
        updated_at: now,
      };
      const idx = db[table].push(row) - 1;
      getJsonTableIndex(table).set(row.id, idx);
      scheduleJsonSave();
      invalidateDbCache(table);
      return row;
    };

    if (!shouldUsePostgres()) {
      return createInJson();
    }

    try {
      await ensurePgSeeded();
      const db = getDb();
      const tbl = TABLE_REGISTRY[table];
      const validCols = getTableColumns(tbl) as Record<string, any>;
      const baseRow = {
        ...payload,
        id: payload.id || makeId(table),
        created_at: payload.created_at || now,
        updated_at: now,
        deleted: false,
      };
      const runCreate = async (allowedCols?: Set<string> | null) => {
        const safeRow = pickTableColumns(tbl, baseRow, allowedCols);
        if (allowedCols && allowedCols.size > 0) {
          const retShape = buildPgSelectShape(tbl as any, validCols, new Set<string>(), allowedCols);
          const inserted = (await db.insert(tbl as any).values(safeRow).returning(retShape)) as any[];
          return inserted[0];
        }
        const inserted = (await db.insert(tbl as any).values(safeRow).returning()) as any[];
        return inserted[0];
      };
      let createdRow: any;
      try {
        createdRow = await runCreate(pgExistingColsCache.get(table));
      } catch (queryErr) {
        if (isPgUndefinedColumnError(queryErr)) {
          const existingCols = await getPgExistingColumns(table, true);
          if (existingCols && existingCols.size > 0) {
            createdRow = await runCreate(existingCols);
          } else {
            throw queryErr;
          }
        } else {
          throw queryErr;
        }
      }
      invalidateDbCache(table);
      return createdRow;
    } catch (error) {
      if (handleDevFallback(error)) {
        return createInJson();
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
    const updateInJson = () => {
      const db = ensureJsonDb();
      if (!Array.isArray(db[table])) return null;
      const idx = getJsonTableIndex(table).get(id);
      if (idx === undefined) return null;
      const updatedRow = {
        ...db[table][idx],
        ...patch,
        id,
        updated_at: now,
      };
      db[table][idx] = updatedRow;
      scheduleJsonSave();
      invalidateDbCache(table);
      return updatedRow;
    };

    if (!shouldUsePostgres()) {
      return updateInJson();
    }

    try {
      await ensurePgSeeded();
      const db = getDb();
      const tbl = TABLE_REGISTRY[table];
      const validCols = getTableColumns(tbl) as Record<string, any>;
      const { id: _ignoredId, ...rest } = patch;
      const basePatch = { ...rest, updated_at: now };
      const runUpdate = async (allowedCols?: Set<string> | null) => {
        const safePatch = pickTableColumns(tbl, basePatch, allowedCols);
        if (allowedCols && allowedCols.size > 0) {
          const retShape = buildPgSelectShape(tbl as any, validCols, new Set<string>(), allowedCols);
          const updated = (await db
            .update(tbl as any)
            .set(safePatch)
            .where(eq((tbl as any).id, id))
            .returning(retShape)) as any[];
          return updated[0] || null;
        }
        const updated = (await db
          .update(tbl as any)
          .set(safePatch)
          .where(eq((tbl as any).id, id))
          .returning()) as any[];
        return updated[0] || null;
      };
      let updatedRow: any | null;
      try {
        updatedRow = await runUpdate(pgExistingColsCache.get(table));
      } catch (queryErr) {
        if (isPgUndefinedColumnError(queryErr)) {
          const existingCols = await getPgExistingColumns(table, true);
          if (existingCols && existingCols.size > 0) {
            updatedRow = await runUpdate(existingCols);
          } else {
            throw queryErr;
          }
        } else {
          throw queryErr;
        }
      }
      invalidateDbCache(table);
      return updatedRow;
    } catch (error) {
      if (handleDevFallback(error)) {
        return updateInJson();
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
    const removeInJson = () => {
      const db = ensureJsonDb();
      if (!Array.isArray(db[table])) return false;
      const idx = getJsonTableIndex(table).get(id);
      if (idx === undefined) return false;
      db[table][idx] = {
        ...db[table][idx],
        deleted: true,
        updated_at: now,
      };
      scheduleJsonSave();
      invalidateDbCache(table);
      return true;
    };

    if (!shouldUsePostgres()) {
      return removeInJson();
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
      invalidateDbCache(table);
      return updated.length > 0;
    } catch (error) {
      if (handleDevFallback(error)) {
        return removeInJson();
      }
      console.error('[Db.remove] Database delete failed');
      throw new Error('Erreur de suppression en base de données.', { cause: error });
    }
  },

  otps: {
    async create(payload: {
      user_id: string;
      email: string;
      purpose: string;
      code_hash: string;
      expires_at: number;
    }) {
      const now = Date.now();
      const row = {
        id: makeId('otp'),
        user_id: payload.user_id,
        email: payload.email.toLowerCase(),
        purpose: payload.purpose,
        code_hash: payload.code_hash,
        attempts: 0,
        expires_at: payload.expires_at,
        consumed: false,
        created_at: now,
        updated_at: now,
      };
      if (!shouldUsePostgres()) {
        const db = ensureJsonDb();
        if (!Array.isArray(db.auth_otps)) db.auth_otps = [];
        for (const r of db.auth_otps) {
          if (r.user_id === row.user_id && r.purpose === row.purpose && !r.consumed && Number(r.expires_at || 0) <= now) {
            r.consumed = true;
            r.updated_at = now;
          }
        }
        db.auth_otps.push(row);
        if (db.auth_otps.length > 500) {
          db.auth_otps = db.auth_otps.filter(r => !r.consumed || (r.expires_at || 0) > now);
        }
        scheduleJsonSave();
        return row;
      }
      try {
        await ensurePgSeeded();
        const db = getDb();
        await db
          .update(authOtps)
          .set({ consumed: true, updated_at: now })
          .where(and(eq(authOtps.user_id, row.user_id), eq(authOtps.purpose, row.purpose), eq(authOtps.consumed, false), sql`${authOtps.expires_at} <= ${now}`));
        const inserted = await db.insert(authOtps).values(row).returning();
        return inserted[0] || row;
      } catch (error) {
        if (handleDevFallback(error)) {
          const db = ensureJsonDb();
          if (!Array.isArray(db.auth_otps)) db.auth_otps = [];
          db.auth_otps.push(row);
          scheduleJsonSave();
          return row;
        }
        throw new Error('Erreur création OTP.', { cause: error });
      }
    },

    async get(id: string) {
      if (!shouldUsePostgres()) {
        const db = ensureJsonDb();
        return (db.auth_otps || []).find(r => r.id === id) || null;
      }
      try {
        await ensurePgSeeded();
        const db = getDb();
        const rows = await db.select().from(authOtps).where(eq(authOtps.id, id)).limit(1);
        return rows[0] || null;
      } catch (error) {
        if (handleDevFallback(error)) {
          const db = ensureJsonDb();
          return (db.auth_otps || []).find(r => r.id === id) || null;
        }
        throw new Error('Erreur lecture OTP.', { cause: error });
      }
    },

    async findActiveByUser(userId: string, purpose: string) {
      const now = Date.now();
      if (!shouldUsePostgres()) {
        const db = ensureJsonDb();
        return (db.auth_otps || [])
          .filter(
            r =>
              r.user_id === userId &&
              r.purpose === purpose &&
              !r.consumed &&
              Number(r.expires_at || 0) >= now
          )
          .sort((a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0))
          .slice(0, 5);
      }
      try {
        await ensurePgSeeded();
        const db = getDb();
        return await db
          .select()
          .from(authOtps)
          .where(
            and(
              eq(authOtps.user_id, userId),
              eq(authOtps.purpose, purpose),
              eq(authOtps.consumed, false),
              sql`${authOtps.expires_at} >= ${now}`
            )
          )
          .orderBy(desc(authOtps.created_at))
          .limit(5);
      } catch (error) {
        if (handleDevFallback(error)) {
          const db = ensureJsonDb();
          return (db.auth_otps || [])
            .filter(
              r =>
                r.user_id === userId &&
                r.purpose === purpose &&
                !r.consumed &&
                Number(r.expires_at || 0) >= now
            )
            .sort((a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0))
            .slice(0, 5);
        }
        throw new Error('Erreur lecture OTP actifs.', { cause: error });
      }
    },

    async consumeForUser(userId: string, purpose: string) {
      const now = Date.now();
      if (!shouldUsePostgres()) {
        const db = ensureJsonDb();
        for (const r of db.auth_otps || []) {
          if (r.user_id === userId && r.purpose === purpose && !r.consumed) {
            r.consumed = true;
            r.updated_at = now;
          }
        }
        scheduleJsonSave();
        return;
      }
      try {
        await ensurePgSeeded();
        const db = getDb();
        await db
          .update(authOtps)
          .set({ consumed: true, updated_at: now })
          .where(and(eq(authOtps.user_id, userId), eq(authOtps.purpose, purpose), eq(authOtps.consumed, false)));
      } catch (error) {
        if (handleDevFallback(error)) {
          const db = ensureJsonDb();
          for (const r of db.auth_otps || []) {
            if (r.user_id === userId && r.purpose === purpose && !r.consumed) {
              r.consumed = true;
              r.updated_at = now;
            }
          }
          scheduleJsonSave();
          return;
        }
        throw new Error('Erreur consommation OTP.', { cause: error });
      }
    },

    async findLatestActive(email: string, purpose: string) {
      const cleanEmail = email.trim().toLowerCase();
      if (!shouldUsePostgres()) {
        const db = ensureJsonDb();
        const list = (db.auth_otps || [])
          .filter(r => String(r.email || '').toLowerCase() === cleanEmail && r.purpose === purpose && !r.consumed)
          .sort((a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0));
        return list[0] || null;
      }
      try {
        await ensurePgSeeded();
        const db = getDb();
        const rows = await db
          .select()
          .from(authOtps)
          .where(and(sql`lower(${authOtps.email}) = ${cleanEmail}`, eq(authOtps.purpose, purpose), eq(authOtps.consumed, false)))
          .orderBy(desc(authOtps.created_at))
          .limit(1);
        return rows[0] || null;
      } catch (error) {
        if (handleDevFallback(error)) {
          const db = ensureJsonDb();
          const list = (db.auth_otps || [])
            .filter(r => String(r.email || '').toLowerCase() === cleanEmail && r.purpose === purpose && !r.consumed)
            .sort((a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0));
          return list[0] || null;
        }
        throw new Error('Erreur recherche OTP.', { cause: error });
      }
    },

    async update(id: string, patch: { attempts?: number; consumed?: boolean }) {
      const now = Date.now();
      if (!shouldUsePostgres()) {
        const db = ensureJsonDb();
        const item = (db.auth_otps || []).find(r => r.id === id);
        if (!item) return null;
        Object.assign(item, patch, { updated_at: now });
        scheduleJsonSave();
        return item;
      }
      try {
        await ensurePgSeeded();
        const db = getDb();
        const rows = await db
          .update(authOtps)
          .set({ ...patch, updated_at: now })
          .where(eq(authOtps.id, id))
          .returning();
        return rows[0] || null;
      } catch (error) {
        if (handleDevFallback(error)) {
          const db = ensureJsonDb();
          const item = (db.auth_otps || []).find(r => r.id === id);
          if (!item) return null;
          Object.assign(item, patch, { updated_at: now });
          scheduleJsonSave();
          return item;
        }
        throw new Error('Erreur mise à jour OTP.', { cause: error });
      }
    },
  },
};

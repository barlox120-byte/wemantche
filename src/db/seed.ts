import 'dotenv/config';
import { count } from 'drizzle-orm';
import { getTableColumns } from 'drizzle-orm';
import { createSeedData } from '../../server/seed.ts';
import { getDb, isPostgresConfigured } from './index.ts';
import { TABLE_REGISTRY, users, type TableName } from './schema.ts';

function pickColumns(table: (typeof TABLE_REGISTRY)[TableName], row: Record<string, any>) {
  const cols = getTableColumns(table);
  const out: Record<string, any> = {};
  for (const key of Object.keys(cols)) {
    if (key in row && row[key] !== undefined) {
      out[key] = row[key];
    }
  }
  return out;
}

export async function seedPostgresIfEmpty(): Promise<boolean> {
  if (!isPostgresConfigured()) return false;
  const db = getDb();

  const existing = await db.select({ value: count() }).from(users);
  if ((existing[0]?.value ?? 0) > 0) {
    return false;
  }

  const seed = createSeedData();
  await db.transaction(async tx => {
    for (const [tableName, rows] of Object.entries(seed)) {
      if (!(tableName in TABLE_REGISTRY) || !Array.isArray(rows) || rows.length === 0) {
        continue;
      }
      const table = TABLE_REGISTRY[tableName as TableName];
      const normalized = rows.map(row => pickColumns(table, row));
      await tx
        .insert(table as any)
        .values(normalized)
        .onConflictDoNothing();
    }
  });
  return true;
}

const isMain = process.argv[1]?.endsWith('src/db/seed.ts');
if (isMain) {
  seedPostgresIfEmpty()
    .then(seeded => {
      console.log(seeded ? 'PostgreSQL initial seed completed.' : 'PostgreSQL already seeded or not configured.');
      process.exit(0);
    })
    .catch(err => {
      console.error('PostgreSQL seed failed:', err?.message || err);
      process.exit(1);
    });
}

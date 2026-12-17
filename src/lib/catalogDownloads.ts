import type { ProductFile } from '../types';

export interface ParsedCatalogOrderItem {
  id: string;
  title: string;
  qty: number;
}

export interface CatalogDownloadEntry {
  id: string;
  productId: string;
  productTitle: string;
  title: string;
  downloadName: string;
  fileExt: string;
  fileSize: number;
  fileData: string;
}

function normalizeEntry(raw: unknown): ParsedCatalogOrderItem | null {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const rec = obj as Record<string, unknown>;
  const id = typeof rec.id === 'string' ? rec.id.trim() : '';
  const title = typeof rec.title === 'string' ? rec.title.trim() : '';
  if (!id && !title) return null;
  const qtyNum = Number(rec.qty ?? 1);
  const qty = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.floor(qtyNum) : 1;
  return { id, title: title || 'Document', qty };
}

export function parseCatalogOrderItems(rawItems: unknown): ParsedCatalogOrderItem[] {
  let source: unknown[] = [];
  if (Array.isArray(rawItems)) {
    source = rawItems;
  } else if (typeof rawItems === 'string' && rawItems.trim()) {
    try {
      const parsed = JSON.parse(rawItems);
      source = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return [];
    }
  } else {
    return [];
  }

  const seen = new Set<string>();
  const result: ParsedCatalogOrderItem[] = [];
  for (const raw of source) {
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    const dedupeKey = entry.id ? `id:${entry.id}` : `title:${entry.title.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    result.push(entry);
  }
  return result;
}

function sanitizeBaseName(value: string): string {
  const cleaned = value
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 120) || 'document';
}

export function resolveDownloadFileName(
  file: Pick<ProductFile, 'file_name' | 'file_ext' | 'title'>,
  fallbackTitle: string
): string {
  const rawName = String(file.file_name || '').trim();
  const ext = String(file.file_ext || '')
    .trim()
    .replace(/^\./, '')
    .toLowerCase();
  if (rawName) {
    if (ext && !rawName.toLowerCase().endsWith(`.${ext}`) && !/\.[a-z0-9]{1,8}$/i.test(rawName)) {
      return `${rawName}.${ext}`;
    }
    return rawName;
  }
  const base = sanitizeBaseName(String(file.title || fallbackTitle || 'document'));
  return `${base}.${ext || 'pdf'}`;
}

export function collectReadyProductFiles(
  files: readonly ProductFile[],
  productId: string,
  productTitle: string
): CatalogDownloadEntry[] {
  const seenIds = new Set<string>();
  return files
    .filter(f => !f.deleted && f.product_id === productId && typeof f.file_data === 'string' && f.file_data.trim().length > 0)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .filter(f => {
      if (!f.id || seenIds.has(f.id)) return false;
      seenIds.add(f.id);
      return true;
    })
    .map(f => {
      const downloadName = resolveDownloadFileName(f, productTitle);
      return {
        id: f.id,
        productId,
        productTitle: productTitle || 'Document',
        title: String(f.title || '').trim() || downloadName,
        downloadName,
        fileExt: String(f.file_ext || '').trim().toLowerCase(),
        fileSize: Number(f.file_size || 0) || 0,
        fileData: f.file_data.trim()
      };
    });
}

export function buildAutoDownloadStorageKey(orderId: string): string {
  return `wm_auto_dl_${String(orderId || '').trim()}`;
}

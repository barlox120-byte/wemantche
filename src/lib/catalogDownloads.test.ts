import assert from 'node:assert/strict';
import test from 'node:test';
import type { ProductFile } from '../types';
import {
  buildAutoDownloadStorageKey,
  collectReadyProductFiles,
  parseCatalogOrderItems,
  resolveDownloadFileName
} from './catalogDownloads.ts';

test('parseCatalogOrderItems parses JSON strings and objects, skips invalid items, and deduplicates', () => {
  const items = parseCatalogOrderItems([
    JSON.stringify({ id: 'prod-1', title: 'Mémoire A', price: 5000, qty: 2 }),
    JSON.stringify({ id: 'prod-1', title: 'Mémoire A', price: 5000, qty: 1 }),
    { id: 'prod-2', title: 'Business Plan', qty: 1 },
    JSON.stringify({ title: 'Ancien document' }),
    JSON.stringify({ title: 'ancien document' }),
    'not-json',
    '{}',
    null
  ]);

  assert.deepEqual(items, [
    { id: 'prod-1', title: 'Mémoire A', qty: 2 },
    { id: 'prod-2', title: 'Business Plan', qty: 1 },
    { id: '', title: 'Ancien document', qty: 1 }
  ]);
});

test('parseCatalogOrderItems accepts a JSON-encoded array string', () => {
  const encoded = JSON.stringify([JSON.stringify({ id: 'prod-3', title: 'CV Pro', qty: 1 })]);
  assert.deepEqual(parseCatalogOrderItems(encoded), [{ id: 'prod-3', title: 'CV Pro', qty: 1 }]);
});

test('resolveDownloadFileName appends extension only when missing and sanitizes fallback titles', () => {
  assert.equal(resolveDownloadFileName({ file_name: 'Memoire.docx', file_ext: 'docx', title: 'T' }, 'F'), 'Memoire.docx');
  assert.equal(resolveDownloadFileName({ file_name: 'Memoire', file_ext: '.PDF', title: 'T' }, 'F'), 'Memoire.pdf');
  assert.equal(
    resolveDownloadFileName({ file_name: '', file_ext: 'xlsx', title: 'Plan / 2026: V1' }, 'Fallback'),
    'Plan 2026 V1.xlsx'
  );
  assert.equal(resolveDownloadFileName({ file_name: '', file_ext: '', title: '' }, 'Mon Doc'), 'Mon Doc.pdf');
});

test('collectReadyProductFiles filters empty or deleted files, deduplicates, and preserves sort_order', () => {
  const raw: ProductFile[] = [
    {
      id: 'f-2',
      product_id: 'prod-1',
      title: 'Version PDF',
      file_name: 'doc.pdf',
      file_ext: 'PDF',
      file_size: 2048,
      file_data: 'data:application/pdf;base64,JVBERi0=',
      sort_order: 2
    },
    {
      id: 'f-empty',
      product_id: 'prod-1',
      title: 'En attente',
      file_name: 'pending.docx',
      file_ext: 'docx',
      file_size: 0,
      file_data: '   ',
      sort_order: 0
    },
    {
      id: 'f-deleted',
      product_id: 'prod-1',
      title: 'Supprimé',
      file_name: 'old.pdf',
      file_ext: 'pdf',
      file_size: 100,
      file_data: 'data:application/pdf;base64,AA==',
      sort_order: 0,
      deleted: true
    },
    {
      id: 'f-other',
      product_id: 'prod-2',
      title: 'Autre produit',
      file_name: 'other.pdf',
      file_ext: 'pdf',
      file_size: 100,
      file_data: 'data:application/pdf;base64,AA==',
      sort_order: 1
    },
    {
      id: 'f-1',
      product_id: 'prod-1',
      title: 'Version Word',
      file_name: 'doc.docx',
      file_ext: 'docx',
      file_size: 1024,
      file_data: 'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,UEsDB',
      sort_order: 1
    }
  ];

  const ready = collectReadyProductFiles(raw, 'prod-1', 'Mémoire A');
  assert.deepEqual(
    ready.map(f => ({ id: f.id, downloadName: f.downloadName, fileExt: f.fileExt })),
    [
      { id: 'f-1', downloadName: 'doc.docx', fileExt: 'docx' },
      { id: 'f-2', downloadName: 'doc.pdf', fileExt: 'pdf' }
    ]
  );
  assert.equal(buildAutoDownloadStorageKey(' ord-42 '), 'wm_auto_dl_ord-42');
});

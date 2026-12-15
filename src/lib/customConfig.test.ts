import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultDocTypeConfig,
  parseDocTypeConfigsMap,
  resolveDocTypeConfig,
  SUR_MESURE_DOC_CONFIGS_KEY
} from './customConfig.ts';
import { calculateConfiguratorQuote } from './metrics.ts';

test('buildDefaultDocTypeConfig returns contextual details and extras per document type', () => {
  const memoire = buildDefaultDocTypeConfig('dt-memoire', 'Mémoire');
  assert.ok(memoire.details.some(d => d.id === 'filiere' && d.required));
  assert.ok(memoire.extras.length === 4);

  const cv = buildDefaultDocTypeConfig('dt-cv', 'CV professionnel');
  assert.ok(cv.details.some(d => d.id === 'poste_vise'));
  assert.ok(cv.formats.includes('PDF + Word'));

  const custom = buildDefaultDocTypeConfig('dt-custom-123', 'Article scientifique');
  assert.ok(custom.details.length >= 1);
  assert.ok(custom.extras.length === 4);
});

test('resolveDocTypeConfig preserves explicit empty arrays when admin deletes all details or options', () => {
  const map = parseDocTypeConfigsMap([
    {
      id: 'st-1',
      key: SUR_MESURE_DOC_CONFIGS_KEY,
      value: JSON.stringify({
        'dt-memoire': {
          details: [],
          extras: [],
          levels: ['Master'],
          languages: ['Français'],
          formats: ['PDF uniquement']
        }
      })
    }
  ]);

  const resolved = resolveDocTypeConfig('dt-memoire', map, 'Mémoire');
  assert.deepEqual(resolved.details, []);
  assert.deepEqual(resolved.extras, []);
  assert.deepEqual(resolved.levels, ['Master']);
  assert.deepEqual(resolved.languages, ['Français']);
  assert.deepEqual(resolved.formats, ['PDF uniquement']);
});

test('custom per-doc-type extras integrate cleanly with calculateConfiguratorQuote', () => {
  const map = parseDocTypeConfigsMap(
    JSON.stringify({
      'dt-bp': {
        extras: [
          { key: 'prevision', label: 'Prévisionnel financier Excel', price: 12000, icon: 'fa-table' },
          { key: 'pitch', label: 'Pitch Deck Investisseurs', price: 18000, icon: 'fa-display' }
        ]
      }
    })
  );

  const cfg = resolveDocTypeConfig('dt-bp', map, 'Business plan');
  assert.equal(cfg.extras.length, 2);

  const quote = calculateConfiguratorQuote(
    { fixed_price: 65000, page_threshold: 35, extra_page_fee: 1000 },
    35,
    { fee_percent: 0, fee_fixed: 0 },
    ['Prévisionnel financier Excel', 'Option supprimée'],
    cfg.extras
  );

  assert.ok(quote);
  assert.equal(quote.extrasFee, 12000);
  assert.equal(quote.total, 77000);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { SITE_DOC_TYPES } from '../data/configuratorData.ts';
import {
  buildDefaultDocTypeConfig,
  buildSectionsSnapshot,
  calculateDynamicQuote,
  docTypeConfigToRecord,
  getVisibleFields,
  getVisibleSections,
  parseCustomOrderMeta,
  parseDocTypeConfigsMap,
  recordToDocTypeConfig,
  resolveDocTypeConfig,
  serializeCustomOrderInstructions,
  SUR_MESURE_DOC_CONFIGS_KEY,
  validateVisibleQuestionnaire
} from './customConfig.ts';
import { calculateConfiguratorQuote } from './metrics.ts';

test('all 16 SITE_DOC_TYPES have dedicated questionnaires and file suggestions', () => {
  assert.equal(SITE_DOC_TYPES.length, 16);
  for (const dt of SITE_DOC_TYPES) {
    const cfg = buildDefaultDocTypeConfig(dt.id, dt.name);
    assert.ok(cfg.sections && cfg.sections.length >= 1, `${dt.id} should have sections`);
    assert.ok(cfg.fileSuggestions && cfg.fileSuggestions.length >= 1, `${dt.id} should have fileSuggestions`);
    assert.equal(cfg.extras.length, 4);
  }
});

test('conditional sections adapt dynamically for CV, Contrat, Business Plan and Projet', () => {
  const cvCfg = buildDefaultDocTypeConfig('dt-cv', 'CV');
  const cvInit = getVisibleFields(cvCfg, {});
  assert.equal(cvInit.length, 1);
  assert.equal(cvInit[0].id, 'prestation_cv');

  const cvCreation = getVisibleFields(cvCfg, { prestation_cv: "Création d'un nouveau CV" });
  assert.ok(cvCreation.some(f => f.id === 'cv_nom_prenoms'));
  assert.ok(!cvCreation.some(f => f.id === 'cv_langue_source'));

  const cvTrad = getVisibleFields(cvCfg, { prestation_cv: 'Traduction du CV' });
  assert.ok(cvTrad.some(f => f.id === 'cv_langue_source'));
  assert.ok(!cvTrad.some(f => f.id === 'cv_nom_prenoms'));

  // Business Plan multi-sector + conditional sector sections
  const bpCfg = buildDefaultDocTypeConfig('dt-bp', 'Business plan');
  const bpMulti = getVisibleSections(bpCfg, {
    secteurs_activite: ['Agriculture et élevage', 'Technologies et numérique']
  });
  assert.ok(bpMulti.some(s => s.id === 'bp-sec-agri'));
  assert.ok(bpMulti.some(s => s.id === 'bp-sec-tech'));
  assert.ok(!bpMulti.some(s => s.id === 'bp-sec-btp'));

  // Projet 18 categories
  const projCfg = buildDefaultDocTypeConfig('dt-projet', 'Projet');
  const projEco = getVisibleSections(projCfg, {
    types_projet: ['Projet éducatif et pédagogique', 'Projet environnemental et climatique']
  });
  assert.ok(projEco.some(s => s.id === 'proj-g2-educatif'));
  assert.ok(projEco.some(s => s.id === 'proj-g5-env'));
  assert.ok(!projEco.some(s => s.id === 'proj-g13-sportif'));
});

test('unknown/non-blocking financial statuses pass validation without inventing amounts', () => {
  const bpCfg = buildDefaultDocTypeConfig('dt-bp', 'Business plan');
  const answers = {
    secteurs_activite: ['Commerce et distribution'],
    bp_nom_entreprise: 'Marché Plus',
    bp_statut_activite: 'Nouveau projet (création)',
    bp_implantation: 'Cotonou',
    bp_promoteur: 'Jean K.',
    bp_idee: 'Distribution alimentaire urbaine',
    bp_offres: 'Produits vivriers conditionnés',
    bp_clients_cibles: 'Ménages urbains',
    bp_destinataire: 'Banque ou institution financière',
    bp_niveau_document: 'Business plan destiné à une demande de financement',
    bp_niveau_accompagnement: "J'ai seulement une idée",
    bp_inv_terrain: { status: 'À déterminer' }
  };
  const validation = validateVisibleQuestionnaire(bpCfg, answers);
  assert.equal(validation.valid, true);
  assert.equal(validation.missingFields.length, 0);

  const quote = calculateDynamicQuote(
    { fixed_price: 65000, page_threshold: 35, extra_page_fee: 1000 },
    35,
    { fee_percent: 0, fee_fixed: 0 },
    [],
    bpCfg,
    answers
  );
  assert.ok(quote);
  assert.equal(quote.rulesFee, 40000);
  assert.equal(quote.total, 105000);
});

test('order metadata serialize and parse round-trip cleanly without leaking markers', () => {
  const cfg = buildDefaultDocTypeConfig('dt-expose', 'Exposé');
  const answers = {
    classe_filiere: 'Terminale D',
    matiere: 'SVT',
    plan_impose: 'Non',
    souhaite_ppt: 'Oui',
    ppt_slides: '12'
  };
  const snapshot = buildSectionsSnapshot(cfg, answers);
  const encoded = serializeCustomOrderInstructions('Merci de soigner les schémas.', {
    schemaVersion: 2,
    city: 'Abomey-Calavi',
    preferredContact: 'WhatsApp',
    consent: true,
    indicativeQuote: false,
    sectionsSnapshot: snapshot,
    referenceFiles: [
      {
        file_name: 'consignes.pdf',
        file_ext: 'pdf',
        file_size: 120000,
        file_data: '/uploads/orders/files/consignes_123.pdf'
      }
    ]
  });

  const decoded = parseCustomOrderMeta(encoded);
  assert.ok(decoded.meta);
  assert.equal(decoded.meta.city, 'Abomey-Calavi');
  assert.equal(decoded.consignes, 'Merci de soigner les schémas.');
  assert.ok(!decoded.readableText.includes('WM_CUSTOM_META'));
  assert.equal(decoded.meta.referenceFiles?.[0].file_name, 'consignes.pdf');
});

test('resolveDocTypeConfig preserves legacy custom edits while upgrading missing sections', () => {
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
  assert.ok(resolved.sections && resolved.sections.length > 0);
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

test('doc_type_configs SQL rows round-trip and override legacy settings JSON', () => {
  const defaultMemoire = buildDefaultDocTypeConfig('dt-memoire', 'Mémoire');
  const customizedMemoire = {
    ...defaultMemoire,
    description: 'Configuration SQL dédiée aux mémoires',
    indicativeQuote: true,
    levels: ['Master', 'Doctorat']
  };
  const sqlRecord = docTypeConfigToRecord('dt-memoire', customizedMemoire, 'Mémoire');
  assert.equal(sqlRecord.id, 'dtc-dt-memoire');
  assert.equal(sqlRecord.doc_type_id, 'dt-memoire');
  assert.equal(sqlRecord.indicative_quote, true);

  const partial = recordToDocTypeConfig(sqlRecord);
  assert.equal(partial.description, 'Configuration SQL dédiée aux mémoires');
  assert.deepEqual(partial.levels, ['Master', 'Doctorat']);

  const map = parseDocTypeConfigsMap(
    [
      {
        id: 'st-legacy',
        key: SUR_MESURE_DOC_CONFIGS_KEY,
        value: JSON.stringify({
          'dt-memoire': {
            description: 'Ancienne configuration settings',
            levels: ['Licence']
          }
        })
      }
    ],
    [sqlRecord]
  );

  const resolved = resolveDocTypeConfig('dt-memoire', map, 'Mémoire');
  assert.equal(resolved.description, 'Configuration SQL dédiée aux mémoires');
  assert.equal(resolved.indicativeQuote, true);
  assert.deepEqual(resolved.levels, ['Master', 'Doctorat']);
});

test('parseCustomOrderMeta hydrates structured SQL columns even without HTML meta marker', () => {
  const parsed = parseCustomOrderMeta({
    instructions: 'Merci de livrer en PDF et Word.',
    city: 'Parakou',
    preferred_contact: 'Téléphone',
    indicative_quote: true,
    answers: { classe_filiere: 'Licence 3', matiere: 'Économie' },
    sections_snapshot: [
      {
        sectionId: 'sec-general',
        title: 'Informations générales',
        items: [{ fieldId: 'matiere', label: 'Matière', displayValue: 'Économie' }]
      }
    ],
    applied_rules: [{ id: 'rule-1', label: 'Analyse statistique', amount: 15000 }],
    status_history: [{ status: 'reçue', at: 1700000000000, by: 'client' }]
  });

  assert.ok(parsed.meta);
  assert.equal(parsed.consignes, 'Merci de livrer en PDF et Word.');
  assert.equal(parsed.meta.city, 'Parakou');
  assert.equal(parsed.meta.preferredContact, 'Téléphone');
  assert.equal(parsed.meta.indicativeQuote, true);
  assert.equal(parsed.meta.answers?.matiere, 'Économie');
  assert.equal(parsed.meta.sectionsSnapshot?.[0].items[0].displayValue, 'Économie');
  assert.equal(parsed.meta.appliedRules?.[0].amount, 15000);
  assert.equal(parsed.meta.statusHistory?.[0].status, 'reçue');
});

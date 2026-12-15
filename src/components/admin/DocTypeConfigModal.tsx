import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildDefaultDocTypeConfig,
  EXTRA_ICON_CHOICES,
  QUESTIONNAIRE_FIELD_TYPE_CHOICES,
  SCHEMA_VERSION,
  slugifyConfigKey,
  type ConditionOperator,
  type ConditionalPricingRule,
  type DocTypeCustomConfig,
  type DocTypeDetailField,
  type DocTypeDetailFieldType,
  type QuestionnaireCondition,
  type QuestionnaireField,
  type QuestionnaireFieldType,
  type QuestionnaireSection
} from '../../lib/customConfig';
import type { ExtraOptionSpec } from '../../lib/metrics';
import type { DocType } from '../../types';

interface DocTypeConfigModalProps {
  docType: DocType | null;
  initialConfig: DocTypeCustomConfig | null;
  onClose: () => void;
  onSave: (docType: DocType, nextConfig: DocTypeCustomConfig) => Promise<void>;
}

const CONDITION_OPERATORS: { value: ConditionOperator; label: string }[] = [
  { value: 'equals', label: 'est égal à' },
  { value: 'not_equals', label: 'est différent de' },
  { value: 'includes_any', label: 'contient l’un de (virgules)' },
  { value: 'truthy', label: 'est renseigné / coché' }
];

function cloneSections(sections: QuestionnaireSection[] = []): QuestionnaireSection[] {
  return sections.map(sec => ({
    ...sec,
    ...(sec.showWhen ? { showWhen: { ...sec.showWhen } } : {}),
    fields: (sec.fields || []).map(f => ({
      ...f,
      ...(f.choices ? { choices: [...f.choices] } : {}),
      ...(f.showWhen ? { showWhen: { ...f.showWhen } } : {})
    }))
  }));
}

export function DocTypeConfigModal({
  docType,
  initialConfig,
  onClose,
  onSave
}: DocTypeConfigModalProps) {
  const [tab, setTab] = useState<'general' | 'questionnaire' | 'options'>('questionnaire');

  // General & Files state
  const [description, setDescription] = useState('');
  const [indicativeQuote, setIndicativeQuote] = useState(false);
  const [showSubjectField, setShowSubjectField] = useState(true);
  const [subjectLabel, setSubjectLabel] = useState('Sujet / Thème du document');
  const [subjectPlaceholder, setSubjectPlaceholder] = useState('');
  const [showPageCount, setShowPageCount] = useState(true);
  const [fileSuggestions, setFileSuggestions] = useState<string[]>([]);
  const [levels, setLevels] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>([]);
  const [formats, setFormats] = useState<string[]>([]);

  // Questionnaire & Conditional logic state
  const [sections, setSections] = useState<QuestionnaireSection[]>([]);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [newSectionDesc, setNewSectionDesc] = useState('');

  // Quick-add field per section state
  const [newFieldDrafts, setNewFieldDrafts] = useState<
    Record<
      string,
      {
        label: string;
        type: QuestionnaireFieldType;
        choices: string;
        required: boolean;
        allowUnknown: boolean;
      }
    >
  >({});

  // Legacy details state
  const [details, setDetails] = useState<DocTypeDetailField[]>([]);
  const [detailLabel, setDetailLabel] = useState('');
  const [detailType, setDetailType] = useState<DocTypeDetailFieldType>('text');
  const [detailPlaceholder, setDetailPlaceholder] = useState('');
  const [detailChoices, setDetailChoices] = useState('');
  const [detailRequired, setDetailRequired] = useState(false);

  // Extras & Pricing Rules state
  const [extras, setExtras] = useState<ExtraOptionSpec[]>([]);
  const [pricingRules, setPricingRules] = useState<ConditionalPricingRule[]>([]);
  const [optLabel, setOptLabel] = useState('');
  const [optPrice, setOptPrice] = useState('5000');
  const [optIcon, setOptIcon] = useState('fa-star');

  const [ruleLabel, setRuleLabel] = useState('');
  const [ruleFieldId, setRuleFieldId] = useState('');
  const [ruleOperator, setRuleOperator] = useState<ConditionOperator>('equals');
  const [ruleValue, setRuleValue] = useState('');
  const [ruleAmount, setRuleAmount] = useState('5000');

  // Tag quick-add inputs
  const [newFileSugg, setNewFileSugg] = useState('');
  const [newLevel, setNewLevel] = useState('');
  const [newLanguage, setNewLanguage] = useState('');
  const [newFormat, setNewFormat] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const initializedIdRef = useRef<string | null>(null);

  const hydrateFromConfig = (cfg: DocTypeCustomConfig) => {
    setDescription(cfg.description || '');
    setIndicativeQuote(Boolean(cfg.indicativeQuote));
    setShowSubjectField(cfg.showSubjectField !== false);
    setSubjectLabel(cfg.subjectLabel || 'Sujet / Thème du document');
    setSubjectPlaceholder(cfg.subjectPlaceholder || '');
    setShowPageCount(cfg.showPageCount !== false);
    setFileSuggestions([...(cfg.fileSuggestions || [])]);
    setLevels([...(cfg.levels || [])]);
    setLanguages([...(cfg.languages || [])]);
    setFormats([...(cfg.formats || [])]);
    const clonedSec = cloneSections(cfg.sections || []);
    setSections(clonedSec);
    setExpandedSections(clonedSec[0] ? { [clonedSec[0].id]: true } : {});
    setDetails((cfg.details || []).map(d => ({ ...d, choices: d.choices ? [...d.choices] : undefined })));
    setExtras((cfg.extras || []).map(e => ({ ...e })));
    setPricingRules(
      (cfg.pricingRules || []).map(r => ({
        ...r,
        condition: { ...r.condition }
      }))
    );
  };

  useEffect(() => {
    if (!docType || !initialConfig) {
      initializedIdRef.current = null;
      return;
    }
    if (initializedIdRef.current === docType.id) return;
    initializedIdRef.current = docType.id;
    setTab('questionnaire');
    hydrateFromConfig(initialConfig);
    setNewFileSugg('');
    setNewLevel('');
    setNewLanguage('');
    setNewFormat('');
    setNewSectionTitle('');
    setNewSectionDesc('');
    setNewFieldDrafts({});
    setDetailLabel('');
    setDetailType('text');
    setDetailPlaceholder('');
    setDetailChoices('');
    setDetailRequired(false);
    setOptLabel('');
    setOptPrice('5000');
    setOptIcon('fa-star');
    setRuleLabel('');
    setRuleFieldId('');
    setRuleOperator('equals');
    setRuleValue('');
    setRuleAmount('5000');
    setError('');
  }, [docType, initialConfig]);

  const allFieldChoices = useMemo(
    () =>
      sections.flatMap(sec =>
        sec.fields.map(f => ({
          id: f.id,
          label: `${sec.title} → ${f.label}`
        }))
      ),
    [sections]
  );

  if (!docType) return null;

  const addTag = (
    raw: string,
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    clear: () => void
  ) => {
    const val = raw.trim();
    if (!val) return;
    if (!list.some(item => item.toLowerCase() === val.toLowerCase())) {
      setter([...list, val]);
    }
    clear();
  };

  const handleResetDefaults = () => {
    const def = buildDefaultDocTypeConfig(docType.id, docType.name);
    hydrateFromConfig(def);
    setError('');
  };

  const handleAddSection = () => {
    const title = newSectionTitle.trim();
    if (!title) {
      setError('Veuillez saisir le titre de la nouvelle section.');
      return;
    }
    setError('');
    const baseId = slugifyConfigKey(title, 'section');
    let uniqueId = baseId;
    let i = 2;
    while (sections.some(s => s.id === uniqueId)) {
      uniqueId = `${baseId}-${i++}`;
    }
    setSections(prev => [
      ...prev,
      {
        id: uniqueId,
        title,
        ...(newSectionDesc.trim() ? { description: newSectionDesc.trim() } : {}),
        fields: []
      }
    ]);
    setExpandedSections(prev => ({ ...prev, [uniqueId]: true }));
    setNewSectionTitle('');
    setNewSectionDesc('');
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    setSections(prev => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleAddFieldToSection = (secId: string) => {
    const draft = newFieldDrafts[secId] || {
      label: '',
      type: 'text' as QuestionnaireFieldType,
      choices: '',
      required: false,
      allowUnknown: false
    };
    const label = draft.label.trim();
    if (!label) {
      setError('Veuillez saisir le libellé de la question.');
      return;
    }
    const needsChoices = draft.type === 'select' || draft.type === 'radio' || draft.type === 'checkbox_group';
    const parsedChoices = needsChoices
      ? draft.choices
          .split(',')
          .map(s => s.trim())
          .filter(Boolean)
      : undefined;
    if (needsChoices && (!parsedChoices || parsedChoices.length === 0)) {
      setError('Ajoutez au moins un choix séparé par une virgule pour ce type de champ.');
      return;
    }
    setError('');

    const existingIds = new Set(sections.flatMap(s => s.fields.map(f => f.id)));
    const baseId = slugifyConfigKey(label, 'question').replace(/-/g, '_');
    let uniqueId = baseId;
    let i = 2;
    while (existingIds.has(uniqueId)) {
      uniqueId = `${baseId}_${i++}`;
    }

    const newField: QuestionnaireField = {
      id: uniqueId,
      label,
      type: draft.type,
      ...(parsedChoices ? { choices: parsedChoices } : {}),
      ...(draft.required ? { required: true } : {}),
      ...(draft.allowUnknown ? { allowUnknown: true } : {})
    };

    setSections(prev =>
      prev.map(s => (s.id === secId ? { ...s, fields: [...s.fields, newField] } : s))
    );
    setNewFieldDrafts(prev => ({
      ...prev,
      [secId]: { label: '', type: 'text', choices: '', required: false, allowUnknown: false }
    }));
  };

  const moveField = (secId: string, fIdx: number, dir: -1 | 1) => {
    setSections(prev =>
      prev.map(sec => {
        if (sec.id !== secId) return sec;
        const target = fIdx + dir;
        if (target < 0 || target >= sec.fields.length) return sec;
        const nextFields = [...sec.fields];
        const [moved] = nextFields.splice(fIdx, 1);
        nextFields.splice(target, 0, moved);
        return { ...sec, fields: nextFields };
      })
    );
  };

  const renderConditionEditor = (
    showWhen: QuestionnaireCondition | undefined,
    onChange: (next: QuestionnaireCondition | undefined) => void,
    excludeFieldId?: string
  ) => {
    const selectableFields = allFieldChoices.filter(f => f.id !== excludeFieldId);
    if (selectableFields.length === 0) return null;

    if (!showWhen) {
      return (
        <button
          type="button"
          className="btn btn-outline btn-sm"
          style={{ fontSize: '.74rem', padding: '4px 8px' }}
          onClick={() =>
            onChange({
              fieldId: selectableFields[0].id,
              operator: 'equals',
              value: ''
            })
          }
        >
          <i className="fa-solid fa-code-branch" /> Ajouter une condition d&apos;affichage
        </button>
      );
    }

    const condValStr = Array.isArray(showWhen.value) ? showWhen.value.join(', ') : String(showWhen.value || '');

    return (
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 6,
          alignItems: 'center',
          background: '#f0f9ff',
          border: '1px solid #bae6fd',
          borderRadius: 8,
          padding: '6px 8px'
        }}
      >
        <span style={{ fontSize: '.74rem', fontWeight: 700, color: '#0369a1' }}>
          <i className="fa-solid fa-code-branch" /> Afficher si :
        </span>
        <select
          className="form-select"
          style={{ width: 'auto', maxWidth: 210, padding: '4px 8px', fontSize: '.78rem' }}
          value={showWhen.fieldId}
          onChange={e => onChange({ ...showWhen, fieldId: e.target.value })}
        >
          {selectableFields.map(fc => (
            <option key={fc.id} value={fc.id}>
              {fc.label}
            </option>
          ))}
        </select>
        <select
          className="form-select"
          style={{ width: 'auto', padding: '4px 8px', fontSize: '.78rem' }}
          value={showWhen.operator}
          onChange={e => onChange({ ...showWhen, operator: e.target.value as ConditionOperator })}
        >
          {CONDITION_OPERATORS.map(op => (
            <option key={op.value} value={op.value}>
              {op.label}
            </option>
          ))}
        </select>
        {showWhen.operator !== 'truthy' && (
          <input
            className="form-input"
            style={{ width: 170, padding: '4px 8px', fontSize: '.78rem' }}
            placeholder="Valeur attendue…"
            value={condValStr}
            onChange={e =>
              onChange({
                ...showWhen,
                value:
                  showWhen.operator === 'includes_any'
                    ? e.target.value.split(',').map(x => x.trim())
                    : e.target.value
              })
            }
          />
        )}
        <button
          type="button"
          className="icon-btn"
          style={{ width: 26, height: 26, color: '#ef4444' }}
          title="Retirer la condition"
          onClick={() => onChange(undefined)}
        >
          <i className="fa-solid fa-xmark" />
        </button>
      </div>
    );
  };

  const handleAddDetail = () => {
    const label = detailLabel.trim();
    if (!label) {
      setError('Veuillez saisir un libellé pour le détail.');
      return;
    }
    setError('');
    const parsedChoices =
      detailType === 'select'
        ? detailChoices
            .split(',')
            .map(s => s.trim())
            .filter(Boolean)
        : undefined;

    if (detailType === 'select' && (!parsedChoices || parsedChoices.length === 0)) {
      setError('Indiquez au moins un choix séparé par une virgule pour une liste déroulante.');
      return;
    }

    const baseId = slugifyConfigKey(label, 'detail');
    let uniqueId = baseId;
    let idx = 2;
    while (details.some(d => d.id === uniqueId)) {
      uniqueId = `${baseId}-${idx++}`;
    }

    setDetails(prev => [
      ...prev,
      {
        id: uniqueId,
        label,
        type: detailType,
        ...(detailPlaceholder.trim() ? { placeholder: detailPlaceholder.trim() } : {}),
        ...(parsedChoices ? { choices: parsedChoices } : {}),
        required: detailRequired
      }
    ]);
    setDetailLabel('');
    setDetailPlaceholder('');
    setDetailChoices('');
    setDetailRequired(false);
  };

  const handleAddOption = () => {
    const label = optLabel.trim();
    if (!label) {
      setError("Veuillez saisir un libellé pour l'option.");
      return;
    }
    if (extras.some(ex => ex.label.toLowerCase() === label.toLowerCase())) {
      setError('Une option avec ce libellé existe déjà pour ce document.');
      return;
    }
    setError('');
    const price = Math.max(0, Math.round(Number(optPrice) || 0));
    const baseKey = slugifyConfigKey(label, 'option');
    let uniqueKey = baseKey;
    let idx = 2;
    while (extras.some(ex => ex.key === uniqueKey)) {
      uniqueKey = `${baseKey}-${idx++}`;
    }
    setExtras(prev => [...prev, { key: uniqueKey, label, price, icon: optIcon || 'fa-star' }]);
    setOptLabel('');
    setOptPrice('5000');
  };

  const handleAddPricingRule = () => {
    const lbl = ruleLabel.trim();
    const targetField = ruleFieldId || allFieldChoices[0]?.id || '';
    if (!lbl) {
      setError('Veuillez saisir un libellé pour la règle tarifaire.');
      return;
    }
    if (!targetField) {
      setError("Créez d'abord au moins une question dans le questionnaire pour lui associer une règle.");
      return;
    }
    setError('');
    const baseId = slugifyConfigKey(lbl, 'rule');
    let uniqueId = baseId;
    let i = 2;
    while (pricingRules.some(r => r.id === uniqueId)) {
      uniqueId = `${baseId}-${i++}`;
    }
    const condition: QuestionnaireCondition = {
      fieldId: targetField,
      operator: ruleOperator,
      ...(ruleOperator !== 'truthy'
        ? {
            value:
              ruleOperator === 'includes_any'
                ? ruleValue.split(',').map(x => x.trim()).filter(Boolean)
                : ruleValue.trim()
          }
        : {})
    };
    setPricingRules(prev => [
      ...prev,
      {
        id: uniqueId,
        label: lbl,
        active: true,
        condition,
        addAmount: Math.max(0, Math.round(Number(ruleAmount) || 0))
      }
    ]);
    setRuleLabel('');
    setRuleValue('');
    setRuleAmount('5000');
  };

  const handleSave = async () => {
    setError('');

    const cleanedSections: QuestionnaireSection[] = [];
    for (const sec of sections) {
      const title = sec.title.trim();
      if (!title) continue;
      const cleanedFields: QuestionnaireField[] = [];
      for (const f of sec.fields) {
        const lbl = f.label.trim();
        if (!lbl) continue;
        const needsChoices = f.type === 'select' || f.type === 'radio' || f.type === 'checkbox_group';
        const cleanChoices = needsChoices
          ? (f.choices || []).map(c => c.trim()).filter(Boolean)
          : undefined;
        if (needsChoices && (!cleanChoices || cleanChoices.length === 0)) {
          setError(`La question « ${lbl} » doit contenir au moins un choix.`);
          setTab('questionnaire');
          setExpandedSections(prev => ({ ...prev, [sec.id]: true }));
          return;
        }
        cleanedFields.push({
          ...f,
          label: lbl,
          ...(f.placeholder?.trim() ? { placeholder: f.placeholder.trim() } : { placeholder: undefined }),
          ...(f.helpText?.trim() ? { helpText: f.helpText.trim() } : { helpText: undefined }),
          ...(cleanChoices ? { choices: cleanChoices } : { choices: undefined })
        });
      }
      cleanedSections.push({
        ...sec,
        title,
        ...(sec.description?.trim() ? { description: sec.description.trim() } : { description: undefined }),
        fields: cleanedFields
      });
    }

    const cleanedDetails: DocTypeDetailField[] = [];
    for (const d of details) {
      const lbl = d.label.trim();
      if (!lbl) continue;
      if (d.type === 'select' && (!d.choices || d.choices.filter(c => c.trim()).length === 0)) {
        setError(`Le détail « ${lbl} » (liste déroulante) doit contenir au moins un choix.`);
        setTab('questionnaire');
        return;
      }
      cleanedDetails.push({
        id: d.id,
        label: lbl,
        type: d.type,
        ...(d.placeholder?.trim() ? { placeholder: d.placeholder.trim() } : {}),
        ...(d.type === 'select' && d.choices
          ? { choices: d.choices.map(c => c.trim()).filter(Boolean) }
          : {}),
        required: Boolean(d.required)
      });
    }

    const seenOptionLabels = new Set<string>();
    const cleanedExtras: ExtraOptionSpec[] = [];
    for (const ex of extras) {
      const lbl = ex.label.trim();
      if (!lbl) continue;
      if (seenOptionLabels.has(lbl.toLowerCase())) {
        setError(`Option en double : « ${lbl} ».`);
        setTab('options');
        return;
      }
      seenOptionLabels.add(lbl.toLowerCase());
      cleanedExtras.push({
        key: ex.key || slugifyConfigKey(lbl, 'option'),
        label: lbl,
        price: Math.max(0, Math.round(Number(ex.price) || 0)),
        icon: ex.icon || 'fa-star'
      });
    }

    setSaving(true);
    try {
      await onSave(docType, {
        schemaVersion: SCHEMA_VERSION,
        description: description.trim(),
        indicativeQuote,
        showSubjectField,
        subjectLabel: subjectLabel.trim() || 'Sujet / Thème du document',
        subjectPlaceholder: subjectPlaceholder.trim(),
        showPageCount,
        fileSuggestions: fileSuggestions.map(s => s.trim()).filter(Boolean),
        levels: levels.map(s => s.trim()).filter(Boolean),
        languages: languages.map(s => s.trim()).filter(Boolean),
        formats: formats.map(s => s.trim()).filter(Boolean),
        details: cleanedDetails,
        sections: cleanedSections,
        extras: cleanedExtras,
        pricingRules
      });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur lors de l'enregistrement.";
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  const totalQuestionsCount = sections.reduce((sum, s) => sum + s.fields.length, 0);

  return (
    <div
      className="modal-backdrop open"
      onClick={e => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 920, width: '96vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-head">
          <div>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <i className={`fa-solid ${docType.icon || 'fa-file'}`} style={{ color: 'var(--primary)' }} />
              {docType.name} — Configurateur dynamique
            </h3>
            <small style={{ color: 'var(--text-muted)' }}>
              Gérez les sections conditionnelles, types de questions, pièces suggérées, options et règles tarifaires.
            </small>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={saving} aria-label="Fermer">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <div className="dash-seg" role="tablist" aria-label="Configuration du type de document">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'questionnaire'}
              className={`dash-seg-btn ${tab === 'questionnaire' ? 'is-active' : ''}`}
              onClick={() => setTab('questionnaire')}
            >
              <i className="fa-solid fa-list-check" /> Questionnaire ({sections.length} sect. · {totalQuestionsCount} q.)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'general'}
              className={`dash-seg-btn ${tab === 'general' ? 'is-active' : ''}`}
              onClick={() => setTab('general')}
            >
              <i className="fa-solid fa-sliders" /> Général &amp; Fichiers
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'options'}
              className={`dash-seg-btn ${tab === 'options' ? 'is-active' : ''}`}
              onClick={() => setTab('options')}
            >
              <i className="fa-solid fa-circle-plus" /> Options &amp; Tarifs ({extras.length + pricingRules.length})
            </button>
          </div>

          <button type="button" className="btn btn-outline btn-sm" onClick={handleResetDefaults} disabled={saving}>
            <i className="fa-solid fa-rotate-left" /> Réinitialiser par défaut
          </button>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              borderRadius: 8,
              padding: '9px 12px',
              fontSize: '.85rem',
              marginBottom: 12
            }}
          >
            <i className="fa-solid fa-circle-exclamation" /> {error}
          </div>
        )}

        <div style={{ overflowY: 'auto', flex: 1, paddingRight: 4, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* TAB 1: QUESTIONNAIRE & CONDITIONS */}
          {tab === 'questionnaire' && (
            <>
              {sections.map((sec, sIdx) => {
                const isOpen = Boolean(expandedSections[sec.id]);
                const fDraft = newFieldDrafts[sec.id] || {
                  label: '',
                  type: 'text' as QuestionnaireFieldType,
                  choices: '',
                  required: false,
                  allowUnknown: false
                };
                const draftNeedsChoices =
                  fDraft.type === 'select' || fDraft.type === 'radio' || fDraft.type === 'checkbox_group';

                return (
                  <div
                    key={sec.id}
                    style={{
                      border: '1px solid #cbd5e1',
                      borderRadius: 12,
                      background: '#f8fafc',
                      overflow: 'hidden'
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        padding: '10px 12px',
                        background: isOpen ? '#eff6ff' : '#f1f5f9',
                        borderBottom: isOpen ? '1px solid #dbeafe' : 'none',
                        flexWrap: 'wrap'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedSections(prev => ({ ...prev, [sec.id]: !isOpen }))}
                        style={{
                          flex: '1 1 240px',
                          background: 'none',
                          border: 'none',
                          textAlign: 'left',
                          cursor: 'pointer',
                          padding: 0,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8
                        }}
                      >
                        <i className={`fa-solid fa-chevron-${isOpen ? 'up' : 'down'}`} style={{ color: '#475569' }} />
                        <strong style={{ fontSize: '.92rem', color: '#0f172a' }}>{sec.title}</strong>
                        <span
                          style={{
                            fontSize: '.72rem',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: '#ffffff',
                            color: '#475569',
                            border: '1px solid #e2e8f0'
                          }}
                        >
                          {sec.fields.length} question(s)
                        </span>
                      </button>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 28, height: 28 }}
                          disabled={sIdx === 0}
                          title="Monter la section"
                          onClick={() => moveSection(sIdx, -1)}
                        >
                          <i className="fa-solid fa-arrow-up" style={{ fontSize: '.72rem' }} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 28, height: 28 }}
                          disabled={sIdx === sections.length - 1}
                          title="Descendre la section"
                          onClick={() => moveSection(sIdx, 1)}
                        >
                          <i className="fa-solid fa-arrow-down" style={{ fontSize: '.72rem' }} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 28, height: 28, color: '#ef4444' }}
                          title="Supprimer cette section"
                          onClick={() => setSections(prev => prev.filter((_, i) => i !== sIdx))}
                        >
                          <i className="fa-regular fa-trash-can" style={{ fontSize: '.76rem' }} />
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <input
                            className="form-input"
                            style={{ flex: '1 1 220px', padding: '6px 10px', fontSize: '.84rem' }}
                            value={sec.title}
                            placeholder="Titre de la section"
                            onChange={e =>
                              setSections(prev =>
                                prev.map((s, i) => (i === sIdx ? { ...s, title: e.target.value } : s))
                              )
                            }
                          />
                          <input
                            className="form-input"
                            style={{ flex: '2 1 260px', padding: '6px 10px', fontSize: '.84rem' }}
                            value={sec.description || ''}
                            placeholder="Description courte de la section (facultatif)"
                            onChange={e =>
                              setSections(prev =>
                                prev.map((s, i) => (i === sIdx ? { ...s, description: e.target.value } : s))
                              )
                            }
                          />
                        </div>

                        {renderConditionEditor(sec.showWhen, nextCond =>
                          setSections(prev =>
                            prev.map((s, i) => (i === sIdx ? { ...s, showWhen: nextCond } : s))
                          )
                        )}

                        {sec.fields.map((field, fIdx) => {
                          const needsChoices =
                            field.type === 'select' ||
                            field.type === 'radio' ||
                            field.type === 'checkbox_group';
                          return (
                            <div
                              key={field.id}
                              style={{
                                background: '#ffffff',
                                border: '1px solid #e2e8f0',
                                borderRadius: 10,
                                padding: 10,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 7
                              }}
                            >
                              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
                                <input
                                  className="form-input"
                                  style={{ flex: '1 1 220px', padding: '6px 9px', fontSize: '.83rem' }}
                                  value={field.label}
                                  placeholder="Libellé de la question"
                                  onChange={e =>
                                    setSections(prev =>
                                      prev.map((s, i) =>
                                        i === sIdx
                                          ? {
                                              ...s,
                                              fields: s.fields.map((f, j) =>
                                                j === fIdx ? { ...f, label: e.target.value } : f
                                              )
                                            }
                                          : s
                                      )
                                    )
                                  }
                                />
                                <select
                                  className="form-select"
                                  style={{ width: 190, padding: '6px 9px', fontSize: '.82rem' }}
                                  value={field.type}
                                  onChange={e => {
                                    const nextType = e.target.value as QuestionnaireFieldType;
                                    const needCh =
                                      nextType === 'select' ||
                                      nextType === 'radio' ||
                                      nextType === 'checkbox_group';
                                    setSections(prev =>
                                      prev.map((s, i) =>
                                        i === sIdx
                                          ? {
                                              ...s,
                                              fields: s.fields.map((f, j) =>
                                                j === fIdx
                                                  ? {
                                                      ...f,
                                                      type: nextType,
                                                      choices: needCh
                                                        ? f.choices && f.choices.length
                                                          ? f.choices
                                                          : ['Choix 1', 'Choix 2']
                                                        : undefined
                                                    }
                                                  : f
                                              )
                                            }
                                          : s
                                      )
                                    );
                                  }}
                                >
                                  {QUESTIONNAIRE_FIELD_TYPE_CHOICES.map(ch => (
                                    <option key={ch.value} value={ch.value}>
                                      {ch.label}
                                    </option>
                                  ))}
                                </select>
                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '.78rem', cursor: 'pointer' }}>
                                  <input
                                    type="checkbox"
                                    checked={!!field.required}
                                    onChange={e =>
                                      setSections(prev =>
                                        prev.map((s, i) =>
                                          i === sIdx
                                            ? {
                                                ...s,
                                                fields: s.fields.map((f, j) =>
                                                  j === fIdx ? { ...f, required: e.target.checked } : f
                                                )
                                              }
                                            : s
                                        )
                                      )
                                    }
                                  />
                                  Obligatoire
                                </label>
                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '.78rem', cursor: 'pointer' }}>
                                  <input
                                    type="checkbox"
                                    checked={!!field.allowUnknown}
                                    onChange={e =>
                                      setSections(prev =>
                                        prev.map((s, i) =>
                                          i === sIdx
                                            ? {
                                                ...s,
                                                fields: s.fields.map((f, j) =>
                                                  j === fIdx ? { ...f, allowUnknown: e.target.checked } : f
                                                )
                                              }
                                            : s
                                        )
                                      )
                                    }
                                  />
                                  Boutons « À déterminer »
                                </label>
                                <div style={{ display: 'flex', gap: 4 }}>
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    style={{ width: 26, height: 26 }}
                                    disabled={fIdx === 0}
                                    onClick={() => moveField(sec.id, fIdx, -1)}
                                  >
                                    <i className="fa-solid fa-arrow-up" style={{ fontSize: '.68rem' }} />
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    style={{ width: 26, height: 26 }}
                                    disabled={fIdx === sec.fields.length - 1}
                                    onClick={() => moveField(sec.id, fIdx, 1)}
                                  >
                                    <i className="fa-solid fa-arrow-down" style={{ fontSize: '.68rem' }} />
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    style={{ width: 26, height: 26, color: '#ef4444' }}
                                    onClick={() =>
                                      setSections(prev =>
                                        prev.map((s, i) =>
                                          i === sIdx
                                            ? { ...s, fields: s.fields.filter((_, j) => j !== fIdx) }
                                            : s
                                        )
                                      )
                                    }
                                  >
                                    <i className="fa-regular fa-trash-can" style={{ fontSize: '.72rem' }} />
                                  </button>
                                </div>
                              </div>

                              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                                {needsChoices ? (
                                  <input
                                    className="form-input"
                                    style={{ flex: '2 1 250px', padding: '5px 9px', fontSize: '.79rem' }}
                                    value={(field.choices || []).join(', ')}
                                    placeholder="Choix séparés par des virgules…"
                                    onChange={e =>
                                      setSections(prev =>
                                        prev.map((s, i) =>
                                          i === sIdx
                                            ? {
                                                ...s,
                                                fields: s.fields.map((f, j) =>
                                                  j === fIdx
                                                    ? { ...f, choices: e.target.value.split(',').map(x => x.trim()) }
                                                    : f
                                                )
                                              }
                                            : s
                                        )
                                      )
                                    }
                                  />
                                ) : (
                                  <input
                                    className="form-input"
                                    style={{ flex: '1 1 200px', padding: '5px 9px', fontSize: '.79rem' }}
                                    value={field.placeholder || ''}
                                    placeholder="Placeholder (facultatif)"
                                    onChange={e =>
                                      setSections(prev =>
                                        prev.map((s, i) =>
                                          i === sIdx
                                            ? {
                                                ...s,
                                                fields: s.fields.map((f, j) =>
                                                  j === fIdx ? { ...f, placeholder: e.target.value } : f
                                                )
                                              }
                                            : s
                                        )
                                      )
                                    }
                                  />
                                )}
                                <input
                                  className="form-input"
                                  style={{ flex: '1 1 200px', padding: '5px 9px', fontSize: '.79rem' }}
                                  value={field.helpText || ''}
                                  placeholder="Texte d'aide client (facultatif)"
                                  onChange={e =>
                                    setSections(prev =>
                                      prev.map((s, i) =>
                                        i === sIdx
                                          ? {
                                              ...s,
                                              fields: s.fields.map((f, j) =>
                                                j === fIdx ? { ...f, helpText: e.target.value } : f
                                              )
                                            }
                                          : s
                                      )
                                    )
                                  }
                                />
                              </div>

                              {renderConditionEditor(
                                field.showWhen,
                                nextCond =>
                                  setSections(prev =>
                                    prev.map((s, i) =>
                                      i === sIdx
                                        ? {
                                            ...s,
                                            fields: s.fields.map((f, j) =>
                                              j === fIdx ? { ...f, showWhen: nextCond } : f
                                            )
                                          }
                                        : s
                                    )
                                  ),
                                field.id
                              )}
                            </div>
                          );
                        })}

                        {/* Quick-add question inside this section */}
                        <div style={{ background: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: 9, padding: 10 }}>
                          <div style={{ fontSize: '.79rem', fontWeight: 700, marginBottom: 6, color: '#0f172a' }}>
                            <i className="fa-solid fa-plus" style={{ color: 'var(--primary)' }} /> Ajouter une question à « {sec.title} »
                          </div>
                          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
                            <input
                              className="form-input"
                              style={{ flex: '1 1 210px', padding: '6px 9px', fontSize: '.82rem' }}
                              placeholder="Libellé de la question…"
                              value={fDraft.label}
                              onChange={e =>
                                setNewFieldDrafts(prev => ({
                                  ...prev,
                                  [sec.id]: { ...fDraft, label: e.target.value }
                                }))
                              }
                            />
                            <select
                              className="form-select"
                              style={{ width: 185, padding: '6px 9px', fontSize: '.82rem' }}
                              value={fDraft.type}
                              onChange={e =>
                                setNewFieldDrafts(prev => ({
                                  ...prev,
                                  [sec.id]: { ...fDraft, type: e.target.value as QuestionnaireFieldType }
                                }))
                              }
                            >
                              {QUESTIONNAIRE_FIELD_TYPE_CHOICES.map(ch => (
                                <option key={ch.value} value={ch.value}>
                                  {ch.label}
                                </option>
                              ))}
                            </select>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '.78rem' }}>
                              <input
                                type="checkbox"
                                checked={fDraft.required}
                                onChange={e =>
                                  setNewFieldDrafts(prev => ({
                                    ...prev,
                                    [sec.id]: { ...fDraft, required: e.target.checked }
                                  }))
                                }
                              />
                              Requis
                            </label>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '.78rem' }}>
                              <input
                                type="checkbox"
                                checked={fDraft.allowUnknown}
                                onChange={e =>
                                  setNewFieldDrafts(prev => ({
                                    ...prev,
                                    [sec.id]: { ...fDraft, allowUnknown: e.target.checked }
                                  }))
                                }
                              />
                              À déterminer
                            </label>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleAddFieldToSection(sec.id)}
                            >
                              Ajouter
                            </button>
                          </div>
                          {draftNeedsChoices && (
                            <input
                              className="form-input"
                              style={{ marginTop: 7, padding: '6px 9px', fontSize: '.81rem' }}
                              placeholder="Choix séparés par des virgules (ex : Choix A, Choix B, Choix C)"
                              value={fDraft.choices}
                              onChange={e =>
                                setNewFieldDrafts(prev => ({
                                  ...prev,
                                  [sec.id]: { ...fDraft, choices: e.target.value }
                                }))
                              }
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Add new section */}
              <div style={{ background: '#ffffff', border: '1px dashed #94a3b8', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: '.84rem', fontWeight: 700, marginBottom: 8 }}>
                  <i className="fa-solid fa-folder-plus" style={{ color: 'var(--primary)' }} /> Ajouter une nouvelle section
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    className="form-input"
                    style={{ flex: '1 1 220px', padding: '7px 10px', fontSize: '.84rem' }}
                    placeholder="Titre de la section (ex : Contexte du projet)"
                    value={newSectionTitle}
                    onChange={e => setNewSectionTitle(e.target.value)}
                  />
                  <input
                    className="form-input"
                    style={{ flex: '1 1 240px', padding: '7px 10px', fontSize: '.84rem' }}
                    placeholder="Description courte (facultatif)"
                    value={newSectionDesc}
                    onChange={e => setNewSectionDesc(e.target.value)}
                  />
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleAddSection}>
                    <i className="fa-solid fa-plus" /> Créer la section
                  </button>
                </div>
              </div>

              {/* Legacy quick details compatibility */}
              {details.length > 0 && (
                <details style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, background: '#f8fafc' }}>
                  <summary style={{ cursor: 'pointer', fontSize: '.86rem', fontWeight: 700 }}>
                    Champs rapides complémentaires ({details.length})
                  </summary>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
                    {details.map((d, idx) => (
                      <div key={d.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', background: '#fff', padding: 8, borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        <input
                          className="form-input"
                          style={{ flex: 1, minWidth: 160, padding: '5px 9px', fontSize: '.82rem' }}
                          value={d.label}
                          onChange={e =>
                            setDetails(prev => prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                          }
                        />
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 28, height: 28, color: '#ef4444' }}
                          onClick={() => setDetails(prev => prev.filter((_, i) => i !== idx))}
                        >
                          <i className="fa-regular fa-trash-can" />
                        </button>
                      </div>
                    ))}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                      <input
                        className="form-input"
                        style={{ flex: 1, minWidth: 180, padding: '6px 9px', fontSize: '.82rem' }}
                        placeholder="Ajouter un détail rapide…"
                        value={detailLabel}
                        onChange={e => setDetailLabel(e.target.value)}
                      />
                      <button type="button" className="btn btn-outline btn-sm" onClick={handleAddDetail}>
                        Ajouter
                      </button>
                    </div>
                  </div>
                </details>
              )}
            </>
          )}

          {/* TAB 2: GENERAL & FICHIERS */}
          {tab === 'general' && (
            <>
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: '#f8fafc', display: 'grid', gap: 12 }}>
                <div>
                  <label className="form-label" style={{ fontSize: '.83rem' }}>
                    Description affichée sur la carte prestation (Étape 1)
                  </label>
                  <input
                    className="form-input"
                    value={description}
                    placeholder="Courte description de la prestation…"
                    onChange={e => setDescription(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: '.84rem', fontWeight: 600, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={indicativeQuote}
                      onChange={e => setIndicativeQuote(e.target.checked)}
                    />
                    Afficher le badge « Devis indicatif »
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: '.84rem', fontWeight: 600, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={showSubjectField}
                      onChange={e => setShowSubjectField(e.target.checked)}
                    />
                    Afficher le champ « Sujet / Thème »
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: '.84rem', fontWeight: 600, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={showPageCount}
                      onChange={e => setShowPageCount(e.target.checked)}
                    />
                    Afficher le curseur de volume (pages)
                  </label>
                </div>

                {showSubjectField && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                    <div>
                      <label className="form-label" style={{ fontSize: '.8rem' }}>
                        Libellé du champ Sujet / Titre
                      </label>
                      <input
                        className="form-input"
                        value={subjectLabel}
                        onChange={e => setSubjectLabel(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '.8rem' }}>
                        Placeholder du champ Sujet
                      </label>
                      <input
                        className="form-input"
                        value={subjectPlaceholder}
                        onChange={e => setSubjectPlaceholder(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Suggestions de pièces jointes (Étape 3) */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                <strong style={{ fontSize: '.88rem', display: 'block', marginBottom: 8 }}>
                  Documents conseillés affichés à l&apos;étape 3 (Fichiers &amp; consignes)
                </strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {fileSuggestions.map((item, i) => (
                    <span
                      key={`${item}-${i}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        background: '#eff6ff',
                        border: '1px solid #bfdbfe',
                        borderRadius: 6,
                        padding: '4px 8px',
                        fontSize: '.8rem',
                        fontWeight: 600
                      }}
                    >
                      {item}
                      <button
                        type="button"
                        onClick={() => setFileSuggestions(prev => prev.filter((_, idx) => idx !== i))}
                        style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b', padding: 0 }}
                      >
                        <i className="fa-solid fa-xmark" />
                      </button>
                    </span>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="form-input"
                    style={{ flex: 1, padding: '6px 9px', fontSize: '.82rem' }}
                    placeholder="Ajouter un document suggéré (ex : Logo entreprise, Facture proforma…)"
                    value={newFileSugg}
                    onChange={e => setNewFileSugg(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addTag(newFileSugg, fileSuggestions, setFileSuggestions, () => setNewFileSugg(''));
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => addTag(newFileSugg, fileSuggestions, setFileSuggestions, () => setNewFileSugg(''))}
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Niveaux, Langues, Formats */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <strong style={{ fontSize: '.88rem', display: 'block', marginBottom: 8 }}>
                    Niveaux proposés <small style={{ fontWeight: 400, color: '#64748b' }}>(vide = masqué)</small>
                  </strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {levels.map((lv, i) => (
                      <span key={`${lv}-${i}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#f1f5f9', borderRadius: 6, padding: '4px 8px', fontSize: '.8rem', fontWeight: 600 }}>
                        {lv}
                        <button type="button" onClick={() => setLevels(prev => prev.filter((_, idx) => idx !== i))} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b', padding: 0 }}>
                          <i className="fa-solid fa-xmark" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="form-input"
                      style={{ flex: 1, padding: '6px 9px', fontSize: '.82rem' }}
                      placeholder="Ajouter un niveau…"
                      value={newLevel}
                      onChange={e => setNewLevel(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTag(newLevel, levels, setLevels, () => setNewLevel(''));
                        }
                      }}
                    />
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => addTag(newLevel, levels, setLevels, () => setNewLevel(''))}>
                      +
                    </button>
                  </div>
                </div>

                <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <strong style={{ fontSize: '.88rem', display: 'block', marginBottom: 8 }}>Langues proposées</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {languages.map((lg, i) => (
                      <span key={`${lg}-${i}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#f1f5f9', borderRadius: 6, padding: '4px 8px', fontSize: '.8rem', fontWeight: 600 }}>
                        {lg}
                        <button type="button" onClick={() => setLanguages(prev => prev.filter((_, idx) => idx !== i))} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b', padding: 0 }}>
                          <i className="fa-solid fa-xmark" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="form-input"
                      style={{ flex: 1, padding: '6px 9px', fontSize: '.82rem' }}
                      placeholder="Ajouter une langue…"
                      value={newLanguage}
                      onChange={e => setNewLanguage(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTag(newLanguage, languages, setLanguages, () => setNewLanguage(''));
                        }
                      }}
                    />
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => addTag(newLanguage, languages, setLanguages, () => setNewLanguage(''))}>
                      +
                    </button>
                  </div>
                </div>

                <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <strong style={{ fontSize: '.88rem', display: 'block', marginBottom: 8 }}>Formats de livraison</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {formats.map((fm, i) => (
                      <span key={`${fm}-${i}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#f1f5f9', borderRadius: 6, padding: '4px 8px', fontSize: '.8rem', fontWeight: 600 }}>
                        {fm}
                        <button type="button" onClick={() => setFormats(prev => prev.filter((_, idx) => idx !== i))} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b', padding: 0 }}>
                          <i className="fa-solid fa-xmark" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="form-input"
                      style={{ flex: 1, padding: '6px 9px', fontSize: '.82rem' }}
                      placeholder="Ajouter un format…"
                      value={newFormat}
                      onChange={e => setNewFormat(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTag(newFormat, formats, setFormats, () => setNewFormat(''));
                        }
                      }}
                    />
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => addTag(newFormat, formats, setFormats, () => setNewFormat(''))}>
                      +
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TAB 3: OPTIONS & PRICING RULES */}
          {tab === 'options' && (
            <>
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <strong style={{ fontSize: '.92rem' }}>Options complémentaires disponibles</strong>
                  <span style={{ fontSize: '.78rem', color: 'var(--text-muted)' }}>
                    Facturation automatique ajoutée au devis client
                  </span>
                </div>

                {extras.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                    {extras.map((ex, idx) => (
                      <div
                        key={ex.key}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: 8,
                          padding: 10,
                          display: 'flex',
                          gap: 8,
                          flexWrap: 'wrap',
                          alignItems: 'center'
                        }}
                      >
                        <span style={{ width: 34, height: 34, borderRadius: 8, background: '#eff6ff', color: 'var(--primary)', display: 'inline-grid', placeItems: 'center', flexShrink: 0 }}>
                          <i className={`fa-solid ${ex.icon || 'fa-star'}`} />
                        </span>
                        <select
                          className="form-select"
                          style={{ width: 155, padding: '6px 9px', fontSize: '.82rem' }}
                          value={ex.icon || 'fa-star'}
                          onChange={e =>
                            setExtras(prev => prev.map((x, i) => (i === idx ? { ...x, icon: e.target.value } : x)))
                          }
                        >
                          {EXTRA_ICON_CHOICES.map(ic => (
                            <option key={ic.value} value={ic.value}>
                              {ic.label}
                            </option>
                          ))}
                        </select>
                        <input
                          className="form-input"
                          style={{ flex: '1 1 190px', padding: '6px 10px', fontSize: '.86rem' }}
                          value={ex.label}
                          placeholder="Libellé de l'option"
                          onChange={e =>
                            setExtras(prev => prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                          }
                        />
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input
                            className="form-input"
                            type="number"
                            min={0}
                            step={500}
                            style={{ width: 110, padding: '6px 10px', fontSize: '.86rem' }}
                            value={ex.price}
                            onChange={e =>
                              setExtras(prev =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, price: Math.max(0, parseInt(e.target.value, 10) || 0) } : x
                                )
                              )
                            }
                          />
                          <span style={{ fontSize: '.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>FCFA</span>
                        </div>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 32, height: 32, color: '#ef4444' }}
                          title="Supprimer cette option"
                          onClick={() => setExtras(prev => prev.filter((_, i) => i !== idx))}
                        >
                          <i className="fa-regular fa-trash-can" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: '.84rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>
                    Aucune option complémentaire active pour ce document.
                  </p>
                )}

                <div style={{ background: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: 8, padding: 12 }}>
                  <div style={{ fontSize: '.83rem', fontWeight: 700, marginBottom: 8 }}>
                    <i className="fa-solid fa-plus" style={{ color: 'var(--primary)' }} /> Ajouter une option
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <select className="form-select" style={{ width: 155, padding: '7px 9px', fontSize: '.84rem' }} value={optIcon} onChange={e => setOptIcon(e.target.value)}>
                      {EXTRA_ICON_CHOICES.map(ic => (
                        <option key={ic.value} value={ic.value}>
                          {ic.label}
                        </option>
                      ))}
                    </select>
                    <input
                      className="form-input"
                      style={{ flex: '1 1 200px', padding: '7px 10px', fontSize: '.85rem' }}
                      placeholder="Libellé (ex : Diaporama PowerPoint, Traduction…)"
                      value={optLabel}
                      onChange={e => setOptLabel(e.target.value)}
                    />
                    <input
                      className="form-input"
                      type="number"
                      min={0}
                      step={500}
                      style={{ width: 110, padding: '7px 10px', fontSize: '.85rem' }}
                      placeholder="Prix FCFA"
                      value={optPrice}
                      onChange={e => setOptPrice(e.target.value)}
                    />
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleAddOption}>
                      <i className="fa-solid fa-plus" /> Ajouter
                    </button>
                  </div>
                </div>
              </div>

              {/* Conditional Pricing Rules */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <strong style={{ fontSize: '.92rem' }}>Règles tarifaires conditionnelles</strong>
                  <span style={{ fontSize: '.78rem', color: 'var(--text-muted)' }}>
                    Majoration automatique selon les réponses au questionnaire
                  </span>
                </div>

                {pricingRules.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                    {pricingRules.map((rule, rIdx) => (
                      <div
                        key={rule.id}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: 8,
                          padding: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8
                        }}
                      >
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '.8rem' }}>
                            <input
                              type="checkbox"
                              checked={rule.active}
                              onChange={e =>
                                setPricingRules(prev =>
                                  prev.map((x, i) => (i === rIdx ? { ...x, active: e.target.checked } : x))
                                )
                              }
                            />
                            Actif
                          </label>
                          <input
                            className="form-input"
                            style={{ flex: '1 1 200px', padding: '6px 9px', fontSize: '.84rem' }}
                            value={rule.label}
                            onChange={e =>
                              setPricingRules(prev =>
                                prev.map((x, i) => (i === rIdx ? { ...x, label: e.target.value } : x))
                              )
                            }
                          />
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: '.82rem', fontWeight: 700 }}>+</span>
                            <input
                              className="form-input"
                              type="number"
                              min={0}
                              step={500}
                              style={{ width: 105, padding: '6px 9px', fontSize: '.84rem' }}
                              value={rule.addAmount}
                              onChange={e =>
                                setPricingRules(prev =>
                                  prev.map((x, i) =>
                                    i === rIdx ? { ...x, addAmount: Math.max(0, parseInt(e.target.value, 10) || 0) } : x
                                  )
                                )
                              }
                            />
                            <span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>FCFA</span>
                          </div>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 30, height: 30, color: '#ef4444' }}
                            onClick={() => setPricingRules(prev => prev.filter((_, i) => i !== rIdx))}
                          >
                            <i className="fa-regular fa-trash-can" />
                          </button>
                        </div>

                        {renderConditionEditor(rule.condition, nextCond => {
                          if (!nextCond) return;
                          setPricingRules(prev =>
                            prev.map((x, i) => (i === rIdx ? { ...x, condition: nextCond } : x))
                          );
                        })}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: '.84rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>
                    Aucune règle conditionnelle configurée.
                  </p>
                )}

                {allFieldChoices.length > 0 && (
                  <div style={{ background: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: 8, padding: 12 }}>
                    <div style={{ fontSize: '.83rem', fontWeight: 700, marginBottom: 8 }}>
                      <i className="fa-solid fa-plus" style={{ color: 'var(--primary)' }} /> Ajouter une règle tarifaire
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <input
                        className="form-input"
                        style={{ flex: '1 1 200px', padding: '6px 9px', fontSize: '.83rem' }}
                        placeholder="Libellé (ex : Rédaction multilingue)"
                        value={ruleLabel}
                        onChange={e => setRuleLabel(e.target.value)}
                      />
                      <select
                        className="form-select"
                        style={{ flex: '1 1 190px', padding: '6px 9px', fontSize: '.82rem' }}
                        value={ruleFieldId || allFieldChoices[0]?.id || ''}
                        onChange={e => setRuleFieldId(e.target.value)}
                      >
                        {allFieldChoices.map(fc => (
                          <option key={fc.id} value={fc.id}>
                            {fc.label}
                          </option>
                        ))}
                      </select>
                      <select
                        className="form-select"
                        style={{ width: 155, padding: '6px 9px', fontSize: '.82rem' }}
                        value={ruleOperator}
                        onChange={e => setRuleOperator(e.target.value as ConditionOperator)}
                      >
                        {CONDITION_OPERATORS.map(op => (
                          <option key={op.value} value={op.value}>
                            {op.label}
                          </option>
                        ))}
                      </select>
                      {ruleOperator !== 'truthy' && (
                        <input
                          className="form-input"
                          style={{ width: 150, padding: '6px 9px', fontSize: '.82rem' }}
                          placeholder="Valeur…"
                          value={ruleValue}
                          onChange={e => setRuleValue(e.target.value)}
                        />
                      )}
                      <input
                        className="form-input"
                        type="number"
                        min={0}
                        step={500}
                        style={{ width: 105, padding: '6px 9px', fontSize: '.83rem' }}
                        placeholder="FCFA"
                        value={ruleAmount}
                        onChange={e => setRuleAmount(e.target.value)}
                      />
                      <button type="button" className="btn btn-primary btn-sm" onClick={handleAddPricingRule}>
                        <i className="fa-solid fa-plus" /> Ajouter
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
            paddingTop: 14,
            marginTop: 14,
            borderTop: '1px solid #e2e8f0'
          }}
        >
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose} disabled={saving}>
            Annuler
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSave} disabled={saving}>
            {saving ? (
              <>
                <i className="fa-solid fa-spinner fa-spin" /> Enregistrement…
              </>
            ) : (
              <>
                <i className="fa-regular fa-floppy-disk" /> Enregistrer
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

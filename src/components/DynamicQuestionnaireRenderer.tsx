import React, { useEffect, useState } from 'react';
import {
  FINANCIAL_STATUS_OPTIONS,
  isAnswerFilled,
  UNKNOWN_ANSWER_OPTIONS,
  type FinancialItemValue,
  type InvoiceLineItem,
  type OrderReferenceFile,
  type QuestionnaireAnswers,
  type QuestionnaireAnswerValue,
  type QuestionnaireField,
  type QuestionnaireSection
} from '../lib/customConfig';
import { FileKit } from '../lib/files';

interface DynamicQuestionnaireRendererProps {
  docTypeName: string;
  sections: QuestionnaireSection[];
  answers: QuestionnaireAnswers;
  onChange: (fieldId: string, value: QuestionnaireAnswerValue) => void;
  missingFieldIds?: Set<string>;
  uploadedFiles?: OrderReferenceFile[];
  onAttachUploadedFile?: (file: OrderReferenceFile) => void;
  onToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function DynamicQuestionnaireRenderer({
  docTypeName,
  sections,
  answers,
  onChange,
  missingFieldIds,
  uploadedFiles = [],
  onAttachUploadedFile,
  onToast
}: DynamicQuestionnaireRendererProps) {
  const isGuidedDefault = sections.length > 3;
  const [showAll, setShowAll] = useState(!isGuidedDefault);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    sections.forEach((s, idx) => {
      init[s.id] = idx === 0;
    });
    return init;
  });
  const [uploadingFieldId, setUploadingFieldId] = useState<string | null>(null);

  // Reset open state nicely when prestation changes
  const firstSectionId = sections[0]?.id || '';
  useEffect(() => {
    setShowAll(sections.length <= 3);
    setOpenSections(() => {
      const next: Record<string, boolean> = {};
      sections.forEach((s, idx) => {
        next[s.id] = sections.length <= 3 || idx === 0;
      });
      return next;
    });
  }, [docTypeName, firstSectionId, sections.length]);

  // Auto-open section containing missing required fields
  useEffect(() => {
    if (!missingFieldIds || missingFieldIds.size === 0) return;
    setOpenSections(prev => {
      const next = { ...prev };
      let changed = false;
      for (const sec of sections) {
        if (sec.fields.some(f => missingFieldIds.has(f.id)) && !next[sec.id]) {
          next[sec.id] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [missingFieldIds, sections]);

  if (!sections.length) return null;

  const toggleSection = (secId: string) => {
    setOpenSections(prev => ({ ...prev, [secId]: !prev[secId] }));
  };

  const handleFieldFileUpload = async (field: QuestionnaireField, fileList: FileList | null) => {
    if (!fileList || !fileList.length) return;
    if (uploadedFiles.length >= 10) {
      onToast?.('Limite maximale de 10 fichiers joints atteinte.', 'error');
      return;
    }
    const f = fileList[0];
    const check = FileKit.validateClientOrderFile(f);
    if (!check.ok) {
      onToast?.(check.error || 'Fichier non accepté.', 'error');
      return;
    }
    setUploadingFieldId(field.id);
    try {
      const uploaded = await FileKit.uploadFile(f, 'orders/files');
      const refFile: OrderReferenceFile = {
        file_name: uploaded.fileName,
        file_ext: uploaded.ext,
        file_size: uploaded.size,
        file_data: uploaded.url
      };
      onChange(field.id, uploaded.fileName);
      onAttachUploadedFile?.(refFile);
      onToast?.(`Fichier « ${uploaded.fileName} » joint à la commande.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors du téléversement.';
      onToast?.(msg, 'error');
    } finally {
      setUploadingFieldId(null);
    }
  };

  const renderUnknownChips = (field: QuestionnaireField, currentStr: string) => {
    if (!field.allowUnknown) return null;
    if (field.type === 'financial_item' || field.type === 'checkbox' || field.type === 'checkbox_group' || field.type === 'line_items' || field.type === 'file') {
      return null;
    }
    const existingChoices = new Set((field.choices || []).map(c => c.trim().toLowerCase()));
    const available = UNKNOWN_ANSWER_OPTIONS.filter(opt => !existingChoices.has(opt.toLowerCase()));
    if (!available.length) return null;

    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 7 }}>
        {available.map(opt => {
          const active = currentStr === opt;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(field.id, active ? '' : opt)}
              style={{
                border: `1px solid ${active ? 'var(--primary)' : '#cbd5e1'}`,
                background: active ? '#eff6ff' : '#ffffff',
                color: active ? 'var(--primary-dark)' : '#475569',
                borderRadius: 999,
                padding: '3px 10px',
                fontSize: '.74rem',
                fontWeight: active ? 700 : 600,
                cursor: 'pointer'
              }}
            >
              {opt}
            </button>
          );
        })}
      </div>
    );
  };

  const renderField = (field: QuestionnaireField) => {
    const rawVal = answers[field.id];
    const strVal = typeof rawVal === 'string' ? rawVal : '';
    const isMissing = Boolean(missingFieldIds?.has(field.id));
    const inputId = `cfg-q-${field.id}`;
    const fullWidth =
      field.type === 'textarea' ||
      field.type === 'checkbox_group' ||
      field.type === 'radio' ||
      field.type === 'line_items' ||
      field.type === 'financial_item' ||
      field.type === 'file';

    const wrapStyle: React.CSSProperties = {
      marginBottom: 0,
      gridColumn: fullWidth ? '1 / -1' : undefined
    };

    const invalidBorder = isMissing ? { borderColor: '#dc2626', background: '#fef2f2' } : undefined;

    if (field.type === 'textarea') {
      return (
        <div key={field.id} className="form-group" style={wrapStyle} id={`wrap-${inputId}`}>
          <label className="form-label" htmlFor={inputId}>
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <textarea
            id={inputId}
            className="form-textarea"
            style={{ minHeight: 82, ...invalidBorder }}
            placeholder={field.placeholder || ''}
            value={strVal}
            onChange={e => onChange(field.id, e.target.value)}
          />
          {field.helpText && <div className="form-hint" style={{ marginTop: 4 }}>{field.helpText}</div>}
          {renderUnknownChips(field, strVal)}
        </div>
      );
    }

    if (field.type === 'select') {
      const choices = field.choices || [];
      const hasUnknownSelected = Boolean(strVal && !choices.includes(strVal));
      return (
        <div key={field.id} className="form-group" style={wrapStyle} id={`wrap-${inputId}`}>
          <label className="form-label" htmlFor={inputId}>
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <select
            id={inputId}
            className="form-select"
            style={invalidBorder}
            value={strVal}
            onChange={e => onChange(field.id, e.target.value)}
          >
            <option value="">— Sélectionner —</option>
            {choices.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            {hasUnknownSelected && <option value={strVal}>{strVal}</option>}
          </select>
          {field.helpText && <div className="form-hint" style={{ marginTop: 4 }}>{field.helpText}</div>}
          {renderUnknownChips(field, strVal)}
        </div>
      );
    }

    if (field.type === 'radio') {
      const choices = field.choices || [];
      return (
        <div key={field.id} className="form-group" style={wrapStyle} id={`wrap-${inputId}`}>
          <label className="form-label">
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {choices.map(c => {
              const selected = strVal === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChange(field.id, c)}
                  style={{
                    border: `1.5px solid ${selected ? 'var(--primary)' : isMissing ? '#fca5a5' : '#cbd5e1'}`,
                    background: selected ? '#eff6ff' : '#ffffff',
                    color: selected ? 'var(--primary-dark)' : '#1e293b',
                    borderRadius: 10,
                    padding: '8px 13px',
                    fontSize: '.84rem',
                    fontWeight: selected ? 700 : 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7
                  }}
                >
                  <i className={`fa-${selected ? 'solid fa-circle-dot' : 'regular fa-circle'}`} style={{ color: selected ? 'var(--primary)' : '#94a3b8' }} />
                  {c}
                </button>
              );
            })}
          </div>
          {field.helpText && <div className="form-hint" style={{ marginTop: 6 }}>{field.helpText}</div>}
          {renderUnknownChips(field, strVal)}
        </div>
      );
    }

    if (field.type === 'checkbox_group') {
      const selectedList = Array.isArray(rawVal) ? (rawVal as string[]) : [];
      const choices = field.choices || [];
      return (
        <div key={field.id} className="form-group" style={wrapStyle} id={`wrap-${inputId}`}>
          <label className="form-label">
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
            {choices.map(c => {
              const checked = selectedList.includes(c);
              return (
                <label
                  key={c}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    padding: '8px 11px',
                    borderRadius: 10,
                    border: `1.5px solid ${checked ? 'var(--primary)' : isMissing ? '#fca5a5' : '#e2e8f0'}`,
                    background: checked ? '#eff6ff' : '#ffffff',
                    cursor: 'pointer',
                    fontSize: '.83rem',
                    fontWeight: checked ? 700 : 500,
                    color: checked ? 'var(--primary-dark)' : '#1e293b'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = checked ? selectedList.filter(x => x !== c) : [...selectedList, c];
                      onChange(field.id, next);
                    }}
                    style={{ marginTop: 2, accentColor: 'var(--primary)' }}
                  />
                  <span>{c}</span>
                </label>
              );
            })}
          </div>
          {field.helpText && <div className="form-hint" style={{ marginTop: 6 }}>{field.helpText}</div>}
        </div>
      );
    }

    if (field.type === 'checkbox') {
      const checked = rawVal === true || rawVal === 'Oui';
      return (
        <div key={field.id} className="form-group" style={wrapStyle} id={`wrap-${inputId}`}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 9,
              cursor: 'pointer',
              fontSize: '.86rem',
              fontWeight: 600,
              color: '#0f172a'
            }}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={e => onChange(field.id, e.target.checked)}
              style={{ accentColor: 'var(--primary)' }}
            />
            {field.label}
            {field.required ? ' *' : ''}
          </label>
        </div>
      );
    }

    if (field.type === 'financial_item') {
      const fiObj: FinancialItemValue =
        rawVal && typeof rawVal === 'object' && 'status' in rawVal
          ? (rawVal as FinancialItemValue)
          : typeof rawVal === 'string' && rawVal
            ? { status: rawVal }
            : { status: '' };
      const needsAmount =
        fiObj.status === 'Montant connu' || fiObj.status === 'Estimation approximative';

      return (
        <div
          key={field.id}
          className="form-group"
          id={`wrap-${inputId}`}
          style={{
            ...wrapStyle,
            background: '#ffffff',
            border: `1px solid ${isMissing ? '#fca5a5' : '#e2e8f0'}`,
            borderRadius: 10,
            padding: '10px 12px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <label className="form-label" htmlFor={inputId} style={{ margin: 0, flex: '1 1 200px' }}>
              {field.label}
              {field.required ? ' *' : ''}
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: '1 1 280px', justifyContent: 'flex-end' }}>
              <select
                id={inputId}
                className="form-select"
                style={{ maxWidth: 250, padding: '7px 10px', fontSize: '.82rem' }}
                value={fiObj.status}
                onChange={e =>
                  onChange(field.id, {
                    status: e.target.value,
                    amount: fiObj.amount || ''
                  })
                }
              >
                <option value="">— Préciser —</option>
                {FINANCIAL_STATUS_OPTIONS.map(opt => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              {needsAmount && (
                <input
                  type="text"
                  className="form-input"
                  style={{ maxWidth: 170, padding: '7px 10px', fontSize: '.82rem' }}
                  placeholder="Montant (FCFA)"
                  value={fiObj.amount || ''}
                  onChange={e =>
                    onChange(field.id, {
                      status: fiObj.status,
                      amount: e.target.value
                    })
                  }
                />
              )}
            </div>
          </div>
        </div>
      );
    }

    if (field.type === 'line_items') {
      const rows: InvoiceLineItem[] =
        Array.isArray(rawVal) && rawVal.length > 0
          ? (rawVal as InvoiceLineItem[])
          : [{ description: '', quantity: '1', unitPrice: '', discount: '' }];

      const updateRow = (idx: number, patch: Partial<InvoiceLineItem>) => {
        const next = rows.map((r, i) => (i === idx ? { ...r, ...patch } : r));
        onChange(field.id, next);
      };

      const addRow = () => {
        onChange(field.id, [...rows, { description: '', quantity: '1', unitPrice: '', discount: '' }]);
      };

      const removeRow = (idx: number) => {
        const next = rows.filter((_, i) => i !== idx);
        onChange(
          field.id,
          next.length ? next : [{ description: '', quantity: '1', unitPrice: '', discount: '' }]
        );
      };

      return (
        <div key={field.id} className="form-group" style={wrapStyle} id={`wrap-${inputId}`}>
          <label className="form-label">
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <div style={{ display: 'grid', gap: 8 }}>
            {rows.map((row, idx) => (
              <div
                key={idx}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(160px, 2fr) 76px 120px 100px 36px',
                  gap: 8,
                  alignItems: 'center',
                  background: '#ffffff',
                  border: `1px solid ${isMissing ? '#fca5a5' : '#e2e8f0'}`,
                  padding: 8,
                  borderRadius: 10
                }}
              >
                <input
                  className="form-input"
                  style={{ padding: '7px 10px', fontSize: '.82rem' }}
                  placeholder="Produit / prestation"
                  value={row.description}
                  onChange={e => updateRow(idx, { description: e.target.value })}
                />
                <input
                  className="form-input"
                  style={{ padding: '7px 8px', fontSize: '.82rem' }}
                  placeholder="Qté"
                  value={row.quantity}
                  onChange={e => updateRow(idx, { quantity: e.target.value })}
                />
                <input
                  className="form-input"
                  style={{ padding: '7px 8px', fontSize: '.82rem' }}
                  placeholder="PU (FCFA)"
                  value={row.unitPrice}
                  onChange={e => updateRow(idx, { unitPrice: e.target.value })}
                />
                <input
                  className="form-input"
                  style={{ padding: '7px 8px', fontSize: '.82rem' }}
                  placeholder="Remise"
                  value={row.discount || ''}
                  onChange={e => updateRow(idx, { discount: e.target.value })}
                />
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 32, height: 32 }}
                  title="Supprimer cette ligne"
                  onClick={() => removeRow(idx)}
                >
                  <i className="fa-solid fa-trash" style={{ fontSize: '.78rem' }} />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 8 }} onClick={addRow}>
            <i className="fa-solid fa-plus" /> Ajouter une ligne
          </button>
        </div>
      );
    }

    if (field.type === 'file') {
      const busy = uploadingFieldId === field.id;
      return (
        <div key={field.id} className="form-group" style={wrapStyle} id={`wrap-${inputId}`}>
          <label className="form-label" htmlFor={inputId}>
            {field.label}
          </label>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              background: '#ffffff',
              border: '1px dashed #cbd5e1',
              borderRadius: 10,
              padding: '10px 12px'
            }}
          >
            <label className="btn btn-outline btn-sm" style={{ cursor: busy ? 'wait' : 'pointer', margin: 0 }}>
              <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-paperclip'}`} />{' '}
              {busy ? 'Téléversement…' : strVal ? 'Remplacer le fichier' : 'Joindre maintenant'}
              <input
                id={inputId}
                type="file"
                hidden
                disabled={busy}
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.rtf,.txt,.zip,.rar,.png,.jpg,.jpeg,.webp"
                onChange={e => {
                  handleFieldFileUpload(field, e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
            {strVal ? (
              <span style={{ fontSize: '.82rem', fontWeight: 700, color: '#047857' }}>
                <i className="fa-solid fa-circle-check" /> {strVal}
              </span>
            ) : (
              <span style={{ fontSize: '.8rem', color: '#64748b' }}>
                Optionnel ici — vous pourrez aussi déposer tous vos fichiers à l&apos;étape 3.
              </span>
            )}
          </div>
        </div>
      );
    }

    const inputType =
      field.type === 'email'
        ? 'email'
        : field.type === 'tel'
          ? 'tel'
          : field.type === 'date'
            ? 'date'
            : field.type === 'number'
              ? 'number'
              : 'text';

    const isUnknownChosen = UNKNOWN_ANSWER_OPTIONS.includes(strVal as (typeof UNKNOWN_ANSWER_OPTIONS)[number]);

    return (
      <div key={field.id} className="form-group" style={wrapStyle} id={`wrap-${inputId}`}>
        <label className="form-label" htmlFor={inputId}>
          {field.label}
          {field.required ? ' *' : ''}
        </label>
        <input
          id={inputId}
          type={isUnknownChosen && inputType === 'date' ? 'text' : inputType}
          className="form-input"
          style={invalidBorder}
          min={field.min}
          max={field.max}
          placeholder={field.placeholder || (field.type === 'currency' ? 'Montant en FCFA' : '')}
          value={strVal}
          onChange={e => onChange(field.id, e.target.value)}
        />
        {field.helpText && <div className="form-hint" style={{ marginTop: 4 }}>{field.helpText}</div>}
        {renderUnknownChips(field, strVal)}
      </div>
    );
  };

  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: '.88rem', fontWeight: 800, color: '#0f172a' }}>
          <i className="fa-solid fa-list-check" style={{ color: 'var(--primary)' }} /> Questionnaire personnalisé — {docTypeName}
        </div>
        {isGuidedDefault && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              const nextAll = !showAll;
              setShowAll(nextAll);
              const nextMap: Record<string, boolean> = {};
              sections.forEach((s, idx) => {
                nextMap[s.id] = nextAll ? true : idx === 0;
              });
              setOpenSections(nextMap);
            }}
          >
            <i className={`fa-solid ${showAll ? 'fa-compress' : 'fa-expand'}`} />{' '}
            {showAll ? 'Mode guidé par section' : 'Tout afficher'}
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gap: 12 }}>
        {sections.map((sec, idx) => {
          const isOpen = showAll || Boolean(openSections[sec.id]);
          const filledCount = sec.fields.filter(f => isAnswerFilled(f, answers[f.id])).length;
          const hasMissing = Boolean(missingFieldIds && sec.fields.some(f => missingFieldIds.has(f.id)));
          const nextSec = sections[idx + 1];

          return (
            <div
              key={sec.id}
              style={{
                background: '#f8fafc',
                border: `1.5px solid ${hasMissing ? '#ef4444' : isOpen ? '#bfdbfe' : '#e2e8f0'}`,
                borderRadius: 12,
                overflow: 'hidden'
              }}
            >
              <button
                type="button"
                onClick={() => {
                  if (isGuidedDefault || !showAll) toggleSection(sec.id);
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '12px 14px',
                  background: isOpen ? '#eff6ff' : '#f8fafc',
                  border: 'none',
                  borderBottom: isOpen ? '1px solid #dbeafe' : 'none',
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <div>
                  <div style={{ fontSize: '.88rem', fontWeight: 800, color: '#0f172a' }}>{sec.title}</div>
                  {sec.description && isOpen && (
                    <div style={{ fontSize: '.77rem', color: '#475569', marginTop: 2 }}>{sec.description}</div>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <span
                    style={{
                      fontSize: '.72rem',
                      fontWeight: 700,
                      padding: '3px 8px',
                      borderRadius: 999,
                      background: filledCount > 0 ? '#dcfce7' : '#e2e8f0',
                      color: filledCount > 0 ? '#166534' : '#475569'
                    }}
                  >
                    {filledCount}/{sec.fields.length}
                  </span>
                  <i
                    className={`fa-solid fa-chevron-${isOpen ? 'up' : 'down'}`}
                    style={{ color: '#64748b', fontSize: '.78rem' }}
                  />
                </div>
              </button>

              {isOpen && (
                <div style={{ padding: 14 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
                    {sec.fields.map(field => renderField(field))}
                  </div>
                  {!showAll && nextSec && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() =>
                          setOpenSections(prev => ({
                            ...prev,
                            [sec.id]: false,
                            [nextSec.id]: true
                          }))
                        }
                      >
                        Section suivante : {nextSec.title} <i className="fa-solid fa-arrow-down" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

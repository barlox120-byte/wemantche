import React, { useEffect, useRef, useState } from 'react';
import {
  buildDefaultDocTypeConfig,
  EXTRA_ICON_CHOICES,
  slugifyConfigKey,
  type DocTypeCustomConfig,
  type DocTypeDetailField,
  type DocTypeDetailFieldType
} from '../../lib/customConfig';
import type { ExtraOptionSpec } from '../../lib/metrics';
import type { DocType } from '../../types';

interface DocTypeConfigModalProps {
  docType: DocType | null;
  initialConfig: DocTypeCustomConfig | null;
  onClose: () => void;
  onSave: (docType: DocType, nextConfig: DocTypeCustomConfig) => Promise<void>;
}

export function DocTypeConfigModal({
  docType,
  initialConfig,
  onClose,
  onSave
}: DocTypeConfigModalProps) {
  const [tab, setTab] = useState<'details' | 'options'>('details');
  const [levels, setLevels] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>([]);
  const [formats, setFormats] = useState<string[]>([]);
  const [details, setDetails] = useState<DocTypeDetailField[]>([]);
  const [extras, setExtras] = useState<ExtraOptionSpec[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Quick-add tag inputs
  const [newLevel, setNewLevel] = useState('');
  const [newLanguage, setNewLanguage] = useState('');
  const [newFormat, setNewFormat] = useState('');

  // Quick-add detail field form
  const [detailLabel, setDetailLabel] = useState('');
  const [detailType, setDetailType] = useState<DocTypeDetailFieldType>('text');
  const [detailPlaceholder, setDetailPlaceholder] = useState('');
  const [detailChoices, setDetailChoices] = useState('');
  const [detailRequired, setDetailRequired] = useState(false);

  // Quick-add option form
  const [optLabel, setOptLabel] = useState('');
  const [optPrice, setOptPrice] = useState('5000');
  const [optIcon, setOptIcon] = useState('fa-star');

  const initializedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!docType || !initialConfig) {
      initializedIdRef.current = null;
      return;
    }
    if (initializedIdRef.current === docType.id) return;
    initializedIdRef.current = docType.id;
    setTab('details');
    setLevels([...initialConfig.levels]);
    setLanguages([...initialConfig.languages]);
    setFormats([...initialConfig.formats]);
    setDetails(initialConfig.details.map(d => ({ ...d, choices: d.choices ? [...d.choices] : undefined })));
    setExtras(initialConfig.extras.map(e => ({ ...e })));
    setNewLevel('');
    setNewLanguage('');
    setNewFormat('');
    setDetailLabel('');
    setDetailType('text');
    setDetailPlaceholder('');
    setDetailChoices('');
    setDetailRequired(false);
    setOptLabel('');
    setOptPrice('5000');
    setOptIcon('fa-star');
    setError('');
  }, [docType, initialConfig]);

  if (!docType) return null;

  const addTag = (raw: string, list: string[], setter: React.Dispatch<React.SetStateAction<string[]>>, clear: () => void) => {
    const val = raw.trim();
    if (!val) return;
    if (!list.some(item => item.toLowerCase() === val.toLowerCase())) {
      setter([...list, val]);
    }
    clear();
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

  const handleResetDefaults = () => {
    const def = buildDefaultDocTypeConfig(docType.id, docType.name);
    setLevels([...def.levels]);
    setLanguages([...def.languages]);
    setFormats([...def.formats]);
    setDetails(def.details.map(d => ({ ...d, choices: d.choices ? [...d.choices] : undefined })));
    setExtras(def.extras.map(e => ({ ...e })));
    setError('');
  };

  const handleSave = async () => {
    setError('');
    const cleanedDetails: DocTypeDetailField[] = [];
    for (const d of details) {
      const lbl = d.label.trim();
      if (!lbl) continue;
      if (d.type === 'select' && (!d.choices || d.choices.filter(c => c.trim()).length === 0)) {
        setError(`Le détail « ${lbl} » (liste déroulante) doit contenir au moins un choix.`);
        setTab('details');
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
        levels: levels.map(s => s.trim()).filter(Boolean),
        languages: languages.map(s => s.trim()).filter(Boolean),
        formats: formats.map(s => s.trim()).filter(Boolean),
        details: cleanedDetails,
        extras: cleanedExtras
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop open"
      onClick={e => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 780, width: '95vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-head">
          <div>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <i className={`fa-solid ${docType.icon || 'fa-file'}`} style={{ color: 'var(--primary)' }} />
              {docType.name} — Détails &amp; options
            </h3>
            <small style={{ color: 'var(--text-muted)' }}>
              Personnalisez les champs demandés et les options complémentaires affichés au client pour ce type de document.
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
              aria-selected={tab === 'details'}
              className={`dash-seg-btn ${tab === 'details' ? 'is-active' : ''}`}
              onClick={() => setTab('details')}
            >
              <i className="fa-solid fa-sliders" /> Détails ({details.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'options'}
              className={`dash-seg-btn ${tab === 'options' ? 'is-active' : ''}`}
              onClick={() => setTab('options')}
            >
              <i className="fa-solid fa-circle-plus" /> Options ({extras.length})
            </button>
          </div>

          <button type="button" className="btn btn-outline btn-sm" onClick={handleResetDefaults} disabled={saving}>
            <i className="fa-solid fa-rotate-left" /> Valeurs par défaut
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
          {tab === 'details' ? (
            <>
              {/* Champs de détails personnalisés */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <strong style={{ fontSize: '.92rem' }}>Champs de détails spécifiques</strong>
                  <span style={{ fontSize: '.78rem', color: 'var(--text-muted)' }}>
                    Affichés à l&apos;étape 2 du configurateur
                  </span>
                </div>

                {details.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
                    {details.map((d, idx) => (
                      <div
                        key={d.id}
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
                          <input
                            className="form-input"
                            style={{ flex: '1 1 200px', padding: '6px 10px', fontSize: '.86rem' }}
                            value={d.label}
                            placeholder="Libellé du champ"
                            aria-label="Libellé du détail"
                            onChange={e =>
                              setDetails(prev => prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                            }
                          />
                          <select
                            className="form-select"
                            style={{ width: 155, padding: '6px 10px', fontSize: '.86rem' }}
                            value={d.type}
                            aria-label="Type de champ"
                            onChange={e => {
                              const nextType = e.target.value as DocTypeDetailFieldType;
                              setDetails(prev =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? {
                                        ...x,
                                        type: nextType,
                                        choices: nextType === 'select' ? x.choices || ['Option 1', 'Option 2'] : undefined
                                      }
                                    : x
                                )
                              );
                            }}
                          >
                            <option value="text">Texte court</option>
                            <option value="textarea">Zone de texte</option>
                            <option value="select">Liste déroulante</option>
                          </select>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '.82rem', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={!!d.required}
                              onChange={e =>
                                setDetails(prev =>
                                  prev.map((x, i) => (i === idx ? { ...x, required: e.target.checked } : x))
                                )
                              }
                            />
                            Obligatoire
                          </label>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 32, height: 32, color: '#ef4444' }}
                            title="Supprimer ce détail"
                            aria-label={`Supprimer le détail ${d.label}`}
                            onClick={() => setDetails(prev => prev.filter((_, i) => i !== idx))}
                          >
                            <i className="fa-regular fa-trash-can" />
                          </button>
                        </div>

                        {d.type === 'select' ? (
                          <input
                            className="form-input"
                            style={{ padding: '6px 10px', fontSize: '.82rem' }}
                            value={(d.choices || []).join(', ')}
                            placeholder="Choix séparés par des virgules (ex : APA, ISO 690, MLA)"
                            aria-label="Choix de la liste déroulante"
                            onChange={e => {
                              const parts = e.target.value.split(',').map(s => s.trim());
                              setDetails(prev => prev.map((x, i) => (i === idx ? { ...x, choices: parts } : x)));
                            }}
                          />
                        ) : (
                          <input
                            className="form-input"
                            style={{ padding: '6px 10px', fontSize: '.82rem' }}
                            value={d.placeholder || ''}
                            placeholder="Texte indicatif (placeholder, facultatif)"
                            aria-label="Indication du détail"
                            onChange={e =>
                              setDetails(prev => prev.map((x, i) => (i === idx ? { ...x, placeholder: e.target.value } : x)))
                            }
                          />
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: '.84rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>
                    Aucun détail spécifique configuré pour ce document.
                  </p>
                )}

                {/* Formulaire ajout détail */}
                <div style={{ background: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: 8, padding: 12 }}>
                  <div style={{ fontSize: '.83rem', fontWeight: 700, marginBottom: 8 }}>
                    <i className="fa-solid fa-plus" style={{ color: 'var(--primary)' }} /> Ajouter un détail
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                    <input
                      className="form-input"
                      style={{ flex: '1 1 200px', padding: '7px 10px', fontSize: '.85rem' }}
                      placeholder="Nom du détail (ex : Filière, Établissement, Norme…)"
                      value={detailLabel}
                      onChange={e => setDetailLabel(e.target.value)}
                    />
                    <select
                      className="form-select"
                      style={{ width: 155, padding: '7px 10px', fontSize: '.85rem' }}
                      value={detailType}
                      onChange={e => setDetailType(e.target.value as DocTypeDetailFieldType)}
                    >
                      <option value="text">Texte court</option>
                      <option value="textarea">Zone de texte</option>
                      <option value="select">Liste déroulante</option>
                    </select>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '.82rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={detailRequired}
                        onChange={e => setDetailRequired(e.target.checked)}
                      />
                      Obligatoire
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    {detailType === 'select' ? (
                      <input
                        className="form-input"
                        style={{ flex: 1, minWidth: 200, padding: '7px 10px', fontSize: '.84rem' }}
                        placeholder="Choix séparés par des virgules (ex : APA, ISO 690, MLA)"
                        value={detailChoices}
                        onChange={e => setDetailChoices(e.target.value)}
                      />
                    ) : (
                      <input
                        className="form-input"
                        style={{ flex: 1, minWidth: 200, padding: '7px 10px', fontSize: '.84rem' }}
                        placeholder="Exemple / placeholder (facultatif)"
                        value={detailPlaceholder}
                        onChange={e => setDetailPlaceholder(e.target.value)}
                      />
                    )}
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleAddDetail}>
                      <i className="fa-solid fa-plus" /> Ajouter le détail
                    </button>
                  </div>
                </div>
              </div>

              {/* Niveaux, Langues, Formats */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                {/* Niveaux */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <strong style={{ fontSize: '.88rem', display: 'block', marginBottom: 8 }}>Niveaux proposés</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {levels.map((lv, i) => (
                      <span
                        key={`${lv}-${i}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          background: '#f1f5f9',
                          borderRadius: 6,
                          padding: '4px 8px',
                          fontSize: '.8rem',
                          fontWeight: 600
                        }}
                      >
                        {lv}
                        <button
                          type="button"
                          onClick={() => setLevels(prev => prev.filter((_, idx) => idx !== i))}
                          aria-label={`Supprimer le niveau ${lv}`}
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
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => addTag(newLevel, levels, setLevels, () => setNewLevel(''))}
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Langues */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <strong style={{ fontSize: '.88rem', display: 'block', marginBottom: 8 }}>Langues proposées</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {languages.map((lg, i) => (
                      <span
                        key={`${lg}-${i}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          background: '#f1f5f9',
                          borderRadius: 6,
                          padding: '4px 8px',
                          fontSize: '.8rem',
                          fontWeight: 600
                        }}
                      >
                        {lg}
                        <button
                          type="button"
                          onClick={() => setLanguages(prev => prev.filter((_, idx) => idx !== i))}
                          aria-label={`Supprimer la langue ${lg}`}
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
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => addTag(newLanguage, languages, setLanguages, () => setNewLanguage(''))}
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Formats */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <strong style={{ fontSize: '.88rem', display: 'block', marginBottom: 8 }}>Formats de livraison</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {formats.map((fm, i) => (
                      <span
                        key={`${fm}-${i}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          background: '#f1f5f9',
                          borderRadius: 6,
                          padding: '4px 8px',
                          fontSize: '.8rem',
                          fontWeight: 600
                        }}
                      >
                        {fm}
                        <button
                          type="button"
                          onClick={() => setFormats(prev => prev.filter((_, idx) => idx !== i))}
                          aria-label={`Supprimer le format ${fm}`}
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
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => addTag(newFormat, formats, setFormats, () => setNewFormat(''))}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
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
                      <span
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 8,
                          background: '#eff6ff',
                          color: 'var(--primary)',
                          display: 'inline-grid',
                          placeItems: 'center',
                          flexShrink: 0
                        }}
                      >
                        <i className={`fa-solid ${ex.icon || 'fa-star'}`} />
                      </span>
                      <select
                        className="form-select"
                        style={{ width: 155, padding: '6px 9px', fontSize: '.82rem' }}
                        value={ex.icon || 'fa-star'}
                        aria-label={`Icône option ${ex.label}`}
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
                        aria-label="Libellé de l'option"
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
                          aria-label={`Tarif ${ex.label}`}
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
                        aria-label={`Supprimer l'option ${ex.label}`}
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

              {/* Formulaire ajout option */}
              <div style={{ background: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: 8, padding: 12 }}>
                <div style={{ fontSize: '.83rem', fontWeight: 700, marginBottom: 8 }}>
                  <i className="fa-solid fa-plus" style={{ color: 'var(--primary)' }} /> Ajouter une option
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <select
                    className="form-select"
                    style={{ width: 155, padding: '7px 9px', fontSize: '.84rem' }}
                    value={optIcon}
                    onChange={e => setOptIcon(e.target.value)}
                  >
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

import React, { useState } from 'react';
import { Auth } from '../../lib/auth';

export function AdminSecurityModal({
  open,
  onClose,
  toast,
}: {
  open: boolean;
  onClose: () => void;
  toast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast('Le nouveau mot de passe doit contenir au moins 6 caractères.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast('La confirmation ne correspond pas au nouveau mot de passe.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await Auth.changePassword(currentPassword, newPassword);
      toast(
        res.emailSent
          ? 'Mot de passe administrateur mis à jour. Email de confirmation envoyé.'
          : 'Mot de passe administrateur mis à jour.'
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onClose();
    } catch (err: any) {
      toast(err?.message || 'Impossible de modifier le mot de passe.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop open"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 460 }}>
        <div className="modal-head">
          <h3>
            <i className="fa-solid fa-key" style={{ color: 'var(--primary)' }} /> Sécurité &amp; mot de passe
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <p style={{ fontSize: '.86rem', color: 'var(--text-muted)', marginTop: 0 }}>
          Modifiez votre mot de passe administrateur. Une confirmation est envoyée par email si votre identifiant est une adresse email valide.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="adm-pw-current">
              Mot de passe actuel
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="adm-pw-current"
                className="form-input"
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                style={{ paddingRight: 40 }}
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
              />
              <button
                type="button"
                aria-label={showCurrent ? 'Masquer' : 'Afficher'}
                onClick={() => setShowCurrent(v => !v)}
                style={{
                  position: 'absolute',
                  right: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                <i className={`fa-regular ${showCurrent ? 'fa-eye' : 'fa-eye-slash'}`} />
              </button>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="adm-pw-new">
              Nouveau mot de passe
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="adm-pw-new"
                className="form-input"
                type={showNew ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                placeholder="6 caractères minimum"
                style={{ paddingRight: 40 }}
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
              />
              <button
                type="button"
                aria-label={showNew ? 'Masquer' : 'Afficher'}
                onClick={() => setShowNew(v => !v)}
                style={{
                  position: 'absolute',
                  right: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                <i className={`fa-regular ${showNew ? 'fa-eye' : 'fa-eye-slash'}`} />
              </button>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="adm-pw-confirm">
              Confirmer le nouveau mot de passe
            </label>
            <input
              id="adm-pw-confirm"
              className="form-input"
              type={showNew ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              <i className="fa-solid fa-check" /> {saving ? 'Enregistrement…' : 'Mettre à jour'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { API } from '../lib/api';
import { ADMIN_ROLES, Auth } from '../lib/auth';

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { toast } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [firstLoginHint, setFirstLoginHint] = useState('');

  useEffect(() => {
    document.title = 'Connexion administrateur — WEMANTCHE REDACTION';
    if (Auth.isAdmin()) {
      navigate('/admin', { replace: true });
    }
  }, [navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      toast('Renseignez votre identifiant et votre mot de passe.', 'error');
      return;
    }
    setLoading(true);
    try {
      const user = await Auth.findByEmail(cleanEmail);
      if (!user) throw new Error('Identifiant inconnu.');
      if (!ADMIN_ROLES.includes(user.role)) {
        throw new Error("Ce compte n'a pas les droits d'administration.");
      }
      if (user.status === 'suspendu') throw new Error('Ce compte est suspendu.');

      if (!user.password_hash) {
        if (password.length < 6) {
          throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
        }
        const loginTs = Date.now();
        await API.update('users', user.id, { password_hash: await Auth.hash(password), last_login_ts: loginTs });
        Auth.saveSession({ ...user, last_login_ts: loginTs });
        setFirstLoginHint('Mot de passe initialisé. Redirection…');
        toast('Mot de passe administrateur initialisé.');
        setTimeout(() => navigate('/admin', { replace: true }), 900);
        return;
      }

      await Auth.login(cleanEmail, password, { requireAdmin: true });
      toast('Bienvenue ! Redirection…');
      setTimeout(() => navigate('/admin', { replace: true }), 600);
    } catch (err: any) {
      toast(err?.message || 'Erreur de connexion.', 'error');
      setLoading(false);
    }
  };

  return (
    <div className="admin-login-page">
      <main className="admin-login-card">
        <div className="admin-login-logo">
          <img src="/assets/aistudio/logo_804242b8.jpg" alt="Logo WEMANTCHE REDACTION" decoding="async" />
          <b>WEMANTCHE REDACTION — Administration</b>
          <span style={{ fontSize: '.85rem', color: 'var(--text-muted)' }}>
            Accès réservé au personnel autorisé
          </span>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="ad-email">
              Identifiant (email)
            </label>
            <input
              className="form-input"
              type="email"
              id="ad-email"
              required
              autoComplete="username"
              placeholder="admin@wemantche.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ad-password">
              Mot de passe
            </label>
            <input
              className="form-input"
              type="password"
              id="ad-password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            <i className="fa-solid fa-shield-halved" /> Se connecter
          </button>
        </form>

        {firstLoginHint && (
          <p
            style={{
              fontSize: '.82rem',
              background: 'var(--bg-soft)',
              border: '1px dashed var(--border)',
              borderRadius: '10px',
              padding: '10px 14px',
              marginTop: '16px'
            }}
          >
            <i className="fa-solid fa-circle-check" style={{ color: '#10b981' }} /> {firstLoginHint}
          </p>
        )}

        <p
          style={{
            fontSize: '.75rem',
            color: 'var(--text-muted)',
            margin: '20px 0 0',
            borderTop: '1px solid var(--border)',
            paddingTop: '12px'
          }}
        >
          <i className="fa-solid fa-shield-halved" style={{ color: 'var(--primary)' }} /> Accès réservé au
          personnel autorisé. Chaque connexion et opération d&apos;administration est enregistrée dans le journal
          d&apos;audit.
        </p>
        <p style={{ textAlign: 'center', marginTop: '14px' }}>
          <Link to="/" style={{ fontSize: '.85rem', color: 'var(--primary)' }}>
            ← Retour au site
          </Link>
        </p>
      </main>
    </div>
  );
}

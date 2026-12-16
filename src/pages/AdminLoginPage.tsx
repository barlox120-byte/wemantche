import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Auth, WRITER_ROLES } from '../lib/auth';
import { applySeoMeta } from '../lib/seo';

type AdminAuthStep = 'credentials' | 'otp' | 'forgot' | 'reset';

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { toast } = useApp();
  const [step, setStep] = useState<AdminAuthStep>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // OTP challenge state
  const [challengeId, setChallengeId] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // Reset password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetPassword, setResetPassword] = useState('');

  useEffect(() => {
    applySeoMeta({
      title: 'Connexion administrateur — WEMANTCHE REDACTION',
      description: 'Accès administrateur WEMANTCHE REDACTION.',
      canonicalPath: '/admin-login',
      noindex: true
    });
    let cancelled = false;
    if (Auth.isStaff()) {
      void Auth.restoreSession().then(restored => {
        if (!cancelled && restored) {
          if (Auth.isAdmin()) {
            navigate('/admin', { replace: true });
          } else if (Auth.isWriter()) {
            navigate('/espace-redacteur', { replace: true });
          }
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  useEffect(() => {
    if (step !== 'otp' || resendCooldown <= 0) return;
    const t = window.setInterval(() => {
      setResendCooldown(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [step, resendCooldown]);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      toast('Renseignez votre identifiant et votre mot de passe.', 'error');
      return;
    }
    setLoading(true);
    try {
      const challenge = await Auth.login(cleanEmail, password, { requireAdmin: true });
      if (challenge.otpRequired && challenge.challengeId) {
        setChallengeId(challenge.challengeId);
        setMaskedEmail(challenge.maskedEmail || '');
        setOtpCode('');
        setResendCooldown(45);
        setStep('otp');
        toast(`Code de sécurité envoyé à ${challenge.maskedEmail}`);
        return;
      }
      if (challenge.user) {
        if (WRITER_ROLES.includes(challenge.user.role)) {
          toast('Connexion rédacteur réussie ! Redirection…');
          setTimeout(() => navigate('/espace-redacteur', { replace: true }), 400);
        } else {
          toast('Connexion administrateur réussie ! Redirection…');
          setTimeout(() => navigate('/admin', { replace: true }), 400);
        }
      }
    } catch (err: any) {
      toast(err?.message || 'Erreur de connexion.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = otpCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      toast('Saisissez le code OTP à 6 chiffres.', 'error');
      return;
    }
    setLoading(true);
    try {
      const { user } = await Auth.verifyOtp(challengeId, cleanCode);
      if (WRITER_ROLES.includes(user.role)) {
        toast('Accès rédacteur vérifié ! Redirection…');
        setTimeout(() => navigate('/espace-redacteur', { replace: true }), 450);
      } else {
        toast('Accès administrateur vérifié ! Redirection…');
        setTimeout(() => navigate('/admin', { replace: true }), 450);
      }
    } catch (err: any) {
      toast(err?.message || 'Code OTP invalide.', 'error');
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || loading || !challengeId) return;
    setLoading(true);
    try {
      const res = await Auth.resendOtp(challengeId);
      setChallengeId(res.challengeId);
      setMaskedEmail(res.maskedEmail);
      setResendCooldown(45);
      toast(`Nouveau code OTP envoyé à ${res.maskedEmail}`);
    } catch (err: any) {
      toast(err?.message || 'Impossible de renvoyer le code.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(resetEmail.trim())) {
      toast('Saisissez une adresse email valide.', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await Auth.requestReset(resetEmail.trim());
      setResetCode('');
      setResetPassword('');
      setStep('reset');
      toast(res.message || 'Code envoyé par email.');
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de la demande.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await Auth.confirmReset(resetEmail.trim(), resetCode.trim(), resetPassword);
      toast('Mot de passe administrateur réinitialisé. Connectez-vous.');
      setEmail(resetEmail.trim());
      setPassword('');
      setStep('credentials');
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de la réinitialisation.', 'error');
    } finally {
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
            {step === 'otp'
              ? `Vérification OTP envoyée à ${maskedEmail}`
              : step === 'forgot'
                ? 'Réinitialisation de mot de passe administrateur'
                : step === 'reset'
                  ? 'Saisissez le code reçu par email'
                  : 'Accès réservé au personnel autorisé'}
          </span>
        </div>

        {step === 'credentials' && (
          <form onSubmit={handleCredentialsSubmit} noValidate>
            <div className="form-group">
              <label className="form-label" htmlFor="ad-email">
                Identifiant (email)
              </label>
              <input
                className="form-input"
                type="text"
                inputMode="email"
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
              <div style={{ position: 'relative' }}>
                <input
                  className="form-input"
                  type={showPassword ? 'text' : 'password'}
                  id="ad-password"
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  style={{ paddingRight: '42px' }}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? 'Masquer' : 'Afficher'}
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
                  <i className={`fa-regular ${showPassword ? 'fa-eye' : 'fa-eye-slash'}`} />
                </button>
              </div>
            </div>
            <div style={{ textAlign: 'right', marginBottom: 14 }}>
              <button
                type="button"
                onClick={() => {
                  setResetEmail(email.includes('@') ? email : '');
                  setStep('forgot');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--primary)',
                  fontSize: '.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Mot de passe oublié ?
              </button>
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              <i className="fa-solid fa-right-to-bracket" />{' '}
              {loading ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={handleOtpSubmit} noValidate>
            <p
              style={{
                fontSize: '.83rem',
                background: 'rgba(37, 99, 235, 0.08)',
                border: '1px solid rgba(37, 99, 235, 0.2)',
                borderRadius: 10,
                padding: '10px 14px',
                color: '#1e3a8a',
                marginBottom: 16,
                lineHeight: 1.45,
              }}
            >
              <i className="fa-solid fa-envelope-circle-check" /> Code à 6 chiffres envoyé à{' '}
              <strong>{maskedEmail}</strong> (valable 10 min). Vérifiez aussi vos spams si la réception prend 1 à 3 min.
            </p>
            <div className="form-group">
              <label className="form-label" htmlFor="ad-otp">
                Code de vérification OTP
              </label>
              <input
                className="form-input"
                id="ad-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={otpCode}
                onChange={e => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={{
                  textAlign: 'center',
                  letterSpacing: '0.4em',
                  fontWeight: 800,
                  fontSize: '1.2rem',
                }}
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading || otpCode.length !== 6}
            >
              <i className="fa-solid fa-key" /> {loading ? 'Validation…' : 'Valider et accéder au tableau de bord'}
            </button>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: 14,
                gap: 8,
              }}
            >
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setStep('credentials');
                  setOtpCode('');
                }}
              >
                ← Retour
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={resendCooldown > 0 || loading}
                onClick={handleResendOtp}
              >
                <i className="fa-solid fa-rotate-right" />{' '}
                {resendCooldown > 0 ? `Renvoyer (${resendCooldown}s)` : 'Renvoyer le code'}
              </button>
            </div>
          </form>
        )}

        {step === 'forgot' && (
          <form onSubmit={handleForgotSubmit} noValidate>
            <div className="form-group">
              <label className="form-label" htmlFor="ad-reset-email">
                Email du compte administrateur
              </label>
              <input
                className="form-input"
                id="ad-reset-email"
                type="email"
                required
                placeholder="admin@wemantche.com"
                value={resetEmail}
                onChange={e => setResetEmail(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              <i className="fa-solid fa-paper-plane" />{' '}
              {loading ? 'Envoi…' : 'Envoyer le code de réinitialisation'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-block"
              style={{ marginTop: 10 }}
              onClick={() => setStep('credentials')}
            >
              ← Retour à la connexion
            </button>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={handleResetSubmit} noValidate>
            <div className="form-group">
              <label className="form-label" htmlFor="ad-reset-code">
                Code à 6 chiffres reçu sur {resetEmail}
              </label>
              <input
                className="form-input"
                id="ad-reset-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                placeholder="000000"
                value={resetCode}
                onChange={e => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ad-reset-pw">
                Nouveau mot de passe
              </label>
              <input
                className="form-input"
                id="ad-reset-pw"
                type="password"
                minLength={6}
                required
                placeholder="6 caractères minimum"
                value={resetPassword}
                onChange={e => setResetPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              <i className="fa-solid fa-check" />{' '}
              {loading ? 'Mise à jour…' : 'Enregistrer le nouveau mot de passe'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-block"
              style={{ marginTop: 10 }}
              onClick={() => setStep('credentials')}
            >
              ← Retour à la connexion
            </button>
          </form>
        )}

        <p
          style={{
            fontSize: '.75rem',
            color: 'var(--text-muted)',
            margin: '20px 0 0',
            borderTop: '1px solid var(--border)',
            paddingTop: '12px',
          }}
        >
          <i className="fa-solid fa-shield-halved" style={{ color: 'var(--primary)' }} /> Accès réservé au
          personnel autorisé. Chaque connexion et chaque opération est enregistrée dans le journal d&apos;audit.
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

import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, LogIn, MailCheck, RefreshCw, UserPlus } from 'lucide-react';
import { Layout } from '../components/Layout';
import { AuthDeskIllustration } from '../components/AuthDeskIllustration';
import { useApp } from '../context/AppContext';
import { ADMIN_ROLES, Auth, WRITER_ROLES } from '../lib/auth';
import { applySeoMeta } from '../lib/seo';

type AuthView = 'login' | 'otp' | 'register' | 'forgot' | 'reset';

export default function ConnexionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useApp();
  const rawRedirect = searchParams.get('redirect') || '';
  const safeRedirect =
    rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') && !rawRedirect.startsWith('/connexion')
      ? rawRedirect
      : '';

  const [view, setView] = useState<AuthView>('login');
  const [busy, setBusy] = useState(false);

  // Password visibility toggles
  const [showLiPw, setShowLiPw] = useState(false);
  const [showRgPw, setShowRgPw] = useState(false);
  const [showRgPw2, setShowRgPw2] = useState(false);
  const [showRsPw, setShowRsPw] = useState(false);

  // Login
  const [liEmail, setLiEmail] = useState('');
  const [liPassword, setLiPassword] = useState('');

  // OTP 2FA step (login or registration)
  const [otpPurpose, setOtpPurpose] = useState<'login' | 'register'>('login');
  const [otpChallengeId, setOtpChallengeId] = useState('');
  const [otpMaskedEmail, setOtpMaskedEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpExpiresSec, setOtpExpiresSec] = useState(600);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Register
  const [rgName, setRgName] = useState('');
  const [rgEmail, setRgEmail] = useState('');
  const [rgPhone, setRgPhone] = useState('');
  const [rgPassword, setRgPassword] = useState('');
  const [rgPassword2, setRgPassword2] = useState('');

  // Forgot / Reset
  const [fgEmail, setFgEmail] = useState('');
  const [rsCode, setRsCode] = useState('');
  const [rsPassword, setRsPassword] = useState('');

  useEffect(() => {
    applySeoMeta({
      title: 'Connexion & Inscription — WEMANTCHE REDACTION',
      description: 'Connectez-vous ou créez votre compte client WEMANTCHE REDACTION.',
      canonicalPath: '/connexion',
      noindex: true
    });
    if (Auth.isAdmin()) {
      navigate(safeRedirect || '/admin', { replace: true });
    } else if (Auth.isWriter()) {
      navigate(safeRedirect || '/espace-redacteur', { replace: true });
    } else if (Auth.session()) {
      navigate(safeRedirect || '/espace-client', { replace: true });
    }
  }, [navigate, safeRedirect]);

  useEffect(() => {
    if (view !== 'otp') return;
    const timer = window.setInterval(() => {
      setResendCooldown(prev => (prev > 0 ? prev - 1 : 0));
      setOtpExpiresSec(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [view]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = liEmail.trim();
    if (!cleanEmail || !liPassword) {
      toast('Renseignez votre identifiant et votre mot de passe.', 'error');
      return;
    }
    setBusy(true);
    try {
      const challenge = await Auth.login(cleanEmail, liPassword);
      if (challenge.otpRequired && challenge.challengeId) {
        setOtpPurpose(challenge.purpose === 'register' ? 'register' : 'login');
        setOtpChallengeId(challenge.challengeId);
        setOtpMaskedEmail(challenge.maskedEmail || '');
        setOtpExpiresSec(challenge.expiresInSeconds || 600);
        setOtpCode('');
        setResendCooldown(45);
        setView('otp');
        toast(`Code de vérification envoyé à ${challenge.maskedEmail}`);
        return;
      }
      if (challenge.user) {
        if (ADMIN_ROLES.includes(challenge.user.role)) {
          toast('Connexion administrateur réussie ! Redirection…');
          setTimeout(() => navigate(safeRedirect || '/admin', { replace: true }), 400);
        } else if (WRITER_ROLES.includes(challenge.user.role)) {
          toast('Connexion rédacteur réussie ! Redirection…');
          setTimeout(() => navigate(safeRedirect || '/espace-redacteur', { replace: true }), 400);
        } else {
          toast(`Bon retour ${challenge.user.name} !`);
          setTimeout(() => navigate(safeRedirect || '/espace-client', { replace: true }), 400);
        }
      }
    } catch (err: any) {
      toast(err.message || 'Erreur de connexion', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = otpCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      toast('Saisissez le code à 6 chiffres reçu par email.', 'error');
      return;
    }
    setBusy(true);
    try {
      const { user, purpose, welcomeEmailSent } = await Auth.verifyOtp(otpChallengeId, cleanCode);
      if (ADMIN_ROLES.includes(user.role)) {
        toast('Connexion administrateur vérifiée ! Redirection…');
        setTimeout(() => navigate(safeRedirect || '/admin', { replace: true }), 450);
      } else if (WRITER_ROLES.includes(user.role)) {
        toast('Connexion rédacteur vérifiée ! Redirection…');
        setTimeout(() => navigate(safeRedirect || '/espace-redacteur', { replace: true }), 450);
      } else if (purpose === 'register') {
        toast(
          welcomeEmailSent
            ? `Inscription validée ! Email de bienvenue envoyé à ${user.email}.`
            : `Inscription validée ! Bienvenue ${user.name}`
        );
        setTimeout(() => navigate(safeRedirect || '/espace-client', { replace: true }), 550);
      } else {
        toast('Connexion vérifiée ! Redirection…');
        setTimeout(() => navigate(safeRedirect || '/espace-client', { replace: true }), 450);
      }
    } catch (err: any) {
      toast(err.message || 'Code OTP invalide', 'error');
      setBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || busy || !otpChallengeId) return;
    setBusy(true);
    try {
      const next = await Auth.resendOtp(otpChallengeId);
      setOtpChallengeId(next.challengeId);
      setOtpMaskedEmail(next.maskedEmail);
      setOtpExpiresSec(next.expiresInSeconds || 600);
      setResendCooldown(45);
      toast(`Nouveau code envoyé à ${next.maskedEmail}`);
    } catch (err: any) {
      toast(err.message || 'Impossible de renvoyer le code.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rgName.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(rgEmail.trim())) {
      toast('Vérifiez votre nom et votre email.', 'error');
      return;
    }
    if (rgPassword.length < 6) {
      toast('Le mot de passe doit contenir au moins 6 caractères.', 'error');
      return;
    }
    if (rgPassword !== rgPassword2) {
      toast('Les mots de passe ne correspondent pas.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await Auth.register({
        name: rgName.trim(),
        email: rgEmail.trim(),
        phone: rgPhone.trim(),
        password: rgPassword,
      });
      if (res.otpRequired && res.challengeId) {
        setOtpPurpose('register');
        setOtpChallengeId(res.challengeId);
        setOtpMaskedEmail(res.maskedEmail || rgEmail.trim());
        setOtpExpiresSec(res.expiresInSeconds || 600);
        setOtpCode('');
        setResendCooldown(45);
        setView('otp');
        toast(`Code de confirmation envoyé à ${res.maskedEmail || rgEmail.trim()}`);
      } else {
        toast(
          res.welcomeEmailSent
            ? `Compte créé ! Un email de bienvenue a été envoyé à ${rgEmail.trim()}.`
            : `Compte créé ! Bienvenue ${rgName.trim()}`
        );
        setTimeout(() => navigate(safeRedirect || '/espace-client'), 650);
      }
    } catch (err: any) {
      toast(err.message || 'Erreur lors de la création du compte', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(fgEmail.trim())) {
      toast('Saisissez une adresse email valide.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await Auth.requestReset(fgEmail.trim());
      setRsCode('');
      setRsPassword('');
      setView('reset');
      toast(res.message || 'Code de vérification envoyé par email.');
    } catch (err: any) {
      toast(err.message || 'Erreur', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await Auth.confirmReset(fgEmail.trim(), rsCode.trim(), rsPassword);
      toast('Mot de passe réinitialisé ! Connectez-vous.');
      setLiEmail(fgEmail.trim());
      setLiPassword('');
      setView('login');
    } catch (err: any) {
      toast(err.message || 'Erreur', 'error');
    } finally {
      setBusy(false);
    }
  };

  const panelCopy = {
    login: {
      title: 'Bon retour',
      sub: 'Connectez-vous à votre espace personnel ou d’administration',
      sideTitle: 'Pilotez vos commandes et documents',
      sideSub: 'Suivez vos rédactions sur mesure, téléchargez vos fichiers et demandez vos révisions en un clic.',
    },
    otp: {
      title: otpPurpose === 'register' ? 'Finalisez votre inscription' : 'Vérification par email',
      sub: `Saisissez le code à 6 chiffres envoyé à ${otpMaskedEmail || 'votre adresse email'}`,
      sideTitle: otpPurpose === 'register' ? 'Inscription protégée par code OTP' : 'Connexion protégée par code OTP',
      sideSub:
        otpPurpose === 'register'
          ? 'Un code unique vient d’être envoyé par email pour confirmer votre adresse et activer votre compte client.'
          : 'Un code unique à usage limité vient d’être envoyé par email pour protéger l’accès à vos documents.',
    },
    register: {
      title: 'Créer un compte',
      sub: 'Rejoignez WEMANTCHE REDACTION en quelques secondes',
      sideTitle: 'Lancez vos projets en toute sérénité',
      sideSub: 'Centralisez vos mémoires, business plans et commandes personnalisées depuis un seul tableau de bord.',
    },
    forgot: {
      title: 'Mot de passe oublié',
      sub: 'Saisissez votre email pour recevoir un code de vérification',
      sideTitle: 'Récupérez votre accès rapidement',
      sideSub: 'Un code sécurisé à 6 chiffres vous permet de réinitialiser votre mot de passe en toute sécurité.',
    },
    reset: {
      title: 'Nouveau mot de passe',
      sub: 'Renseignez le code reçu par email et votre nouveau mot de passe',
      sideTitle: 'Sécurisez votre espace personnel',
      sideSub: 'Choisissez un mot de passe d’au moins 6 caractères pour retrouver vos documents.',
    },
  }[view];

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <Layout>
      <main className="auth-stage-section">
        <div className="auth-stage-container">
          <div className="auth-split-shell">
            <aside className="auth-showcase-panel">
              <div className="auth-showcase-copy">
                <h2>{panelCopy.sideTitle}</h2>
                <p>{panelCopy.sideSub}</p>
              </div>
              <div className="auth-showcase-art">
                <AuthDeskIllustration />
              </div>
            </aside>

            <section className="auth-form-panel" aria-label="Authentification client">
              <div className="auth-form-inner">
                <div className="auth-brand-lockup">
                  <span className="auth-brand-badge">
                    <img src="/assets/aistudio/logo_804242b8.jpg" alt="Logo WEMANTCHE REDACTION" decoding="async" />
                  </span>
                  <span className="auth-brand-name">
                    WEMANTCHE <em>REDACTION</em>
                  </span>
                </div>

                <div className="auth-heading-block">
                  <h1>{panelCopy.title}</h1>
                  <p>{panelCopy.sub}</p>
                </div>

                {safeRedirect && (
                  <p
                    role="status"
                    style={{
                      margin: '0 0 16px',
                      padding: '10px 14px',
                      borderRadius: 12,
                      background: 'rgba(44, 120, 239, 0.08)',
                      border: '1px solid rgba(44, 120, 239, 0.22)',
                      color: '#1e3a8a',
                      fontSize: '.85rem',
                      fontWeight: 600,
                    }}
                  >
                    Connectez-vous ou créez un compte pour commander ou acheter votre document.
                  </p>
                )}

                {(view === 'login' || view === 'register') && (
                  <div className="auth-segmented" role="tablist" aria-label="Mode d'accès">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={view === 'login'}
                      className={view === 'login' ? 'is-active' : ''}
                      onClick={() => setView('login')}
                    >
                      Connexion
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={view === 'register'}
                      className={view === 'register' ? 'is-active' : ''}
                      onClick={() => setView('register')}
                    >
                      Inscription
                    </button>
                  </div>
                )}

                {view === 'login' && (
                  <form onSubmit={handleLogin} className="auth-clean-form" noValidate>
                    <div className="auth-input-wrap">
                      <label htmlFor="li-email" className="sr-only">
                        Adresse email ou identifiant
                      </label>
                      <input
                        id="li-email"
                        type="text"
                        inputMode="email"
                        required
                        autoComplete="username"
                        placeholder="Adresse email ou identifiant"
                        value={liEmail}
                        onChange={e => setLiEmail(e.target.value)}
                      />
                    </div>

                    <div className="auth-input-wrap has-toggle">
                      <label htmlFor="li-password" className="sr-only">
                        Mot de passe
                      </label>
                      <input
                        id="li-password"
                        type={showLiPw ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        placeholder="Mot de passe"
                        value={liPassword}
                        onChange={e => setLiPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="auth-pw-toggle"
                        aria-label={showLiPw ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        onClick={() => setShowLiPw(s => !s)}
                      >
                        {showLiPw ? <Eye size={18} /> : <EyeOff size={18} />}
                      </button>
                    </div>

                    <div className="auth-forgot-row">
                      <button type="button" className="auth-text-link" onClick={() => setView('forgot')}>
                        Mot de passe oublié ?
                      </button>
                    </div>

                    <button type="submit" className="auth-primary-btn" disabled={busy}>
                      {busy ? 'Connexion…' : 'Se connecter'}
                    </button>
                  </form>
                )}

                {view === 'otp' && (
                  <form onSubmit={handleVerifyOtp} className="auth-clean-form" noValidate>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '12px 14px',
                        borderRadius: 12,
                        background: 'rgba(37, 99, 235, 0.08)',
                        border: '1px solid rgba(37, 99, 235, 0.2)',
                        color: '#1e3a8a',
                        fontSize: '.85rem',
                        fontWeight: 600,
                      }}
                    >
                      <MailCheck size={18} style={{ flexShrink: 0 }} />
                      <div>
                        Code envoyé à <strong>{otpMaskedEmail}</strong>
                        <div style={{ fontSize: '.76rem', opacity: 0.88, marginTop: 2 }}>
                          {otpExpiresSec > 0
                            ? `Valable pendant ${formatTimer(otpExpiresSec)}`
                            : 'Code expiré — demandez un nouveau code.'}
                        </div>
                        <div style={{ fontSize: '.74rem', fontWeight: 500, opacity: 0.85, marginTop: 4, lineHeight: 1.4 }}>
                          La réception prend en général 30 s à 3 min selon votre messagerie (vérifiez aussi Spams / Promotions). Le code reçu reste valide même après un renvoi.
                        </div>
                      </div>
                    </div>

                    <div className="auth-input-wrap">
                      <label htmlFor="otp-code" className="sr-only">
                        Code OTP à 6 chiffres
                      </label>
                      <input
                        id="otp-code"
                        type="text"
                        required
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="••••••"
                        value={otpCode}
                        onChange={e => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        style={{
                          textAlign: 'center',
                          letterSpacing: '0.45em',
                          fontWeight: 800,
                          fontSize: '1.25rem',
                        }}
                      />
                    </div>

                    <button type="submit" className="auth-primary-btn" disabled={busy || otpCode.length !== 6}>
                      <KeyRound size={16} style={{ marginRight: 6 }} />
                      {busy
                        ? 'Validation…'
                        : otpPurpose === 'register'
                          ? 'Valider et activer mon compte'
                          : 'Vérifier et me connecter'}
                    </button>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        flexWrap: 'wrap',
                        marginTop: 6,
                      }}
                    >
                      <button
                        type="button"
                        className="auth-back-link"
                        onClick={() => {
                          setView(otpPurpose === 'register' ? 'register' : 'login');
                          setOtpCode('');
                        }}
                      >
                        <ArrowLeft size={15} />{' '}
                        {otpPurpose === 'register' ? 'Modifier mes informations' : 'Modifier mes identifiants'}
                      </button>

                      <button
                        type="button"
                        className="auth-text-link"
                        disabled={resendCooldown > 0 || busy}
                        onClick={handleResendOtp}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <RefreshCw size={14} />
                        {resendCooldown > 0 ? `Renvoyer (${resendCooldown}s)` : 'Renvoyer le code'}
                      </button>
                    </div>
                  </form>
                )}

                {view === 'register' && (
                  <form onSubmit={handleRegister} className="auth-clean-form" noValidate>
                    <div className="auth-input-wrap">
                      <label htmlFor="rg-name" className="sr-only">
                        Nom complet
                      </label>
                      <input
                        id="rg-name"
                        type="text"
                        required
                        autoComplete="name"
                        placeholder="Nom complet *"
                        value={rgName}
                        onChange={e => setRgName(e.target.value)}
                      />
                    </div>

                    <div className="auth-fields-pair">
                      <div className="auth-input-wrap">
                        <label htmlFor="rg-email" className="sr-only">
                          Adresse email
                        </label>
                        <input
                          id="rg-email"
                          type="email"
                          required
                          autoComplete="email"
                          placeholder="Adresse email *"
                          value={rgEmail}
                          onChange={e => setRgEmail(e.target.value)}
                        />
                      </div>
                      <div className="auth-input-wrap">
                        <label htmlFor="rg-phone" className="sr-only">
                          Téléphone ou WhatsApp
                        </label>
                        <input
                          id="rg-phone"
                          type="tel"
                          autoComplete="tel"
                          placeholder="WhatsApp (facultatif)"
                          value={rgPhone}
                          onChange={e => setRgPhone(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="auth-fields-pair">
                      <div className="auth-input-wrap has-toggle">
                        <label htmlFor="rg-password" className="sr-only">
                          Mot de passe
                        </label>
                        <input
                          id="rg-password"
                          type={showRgPw ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          placeholder="Mot de passe *"
                          value={rgPassword}
                          onChange={e => setRgPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          className="auth-pw-toggle"
                          aria-label={showRgPw ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                          onClick={() => setShowRgPw(s => !s)}
                        >
                          {showRgPw ? <Eye size={17} /> : <EyeOff size={17} />}
                        </button>
                      </div>

                      <div className="auth-input-wrap has-toggle">
                        <label htmlFor="rg-password2" className="sr-only">
                          Confirmer le mot de passe
                        </label>
                        <input
                          id="rg-password2"
                          type={showRgPw2 ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          placeholder="Confirmer *"
                          value={rgPassword2}
                          onChange={e => setRgPassword2(e.target.value)}
                        />
                        <button
                          type="button"
                          className="auth-pw-toggle"
                          aria-label={showRgPw2 ? 'Masquer la confirmation' : 'Afficher la confirmation'}
                          onClick={() => setShowRgPw2(s => !s)}
                        >
                          {showRgPw2 ? <Eye size={17} /> : <EyeOff size={17} />}
                        </button>
                      </div>
                    </div>

                    <button type="submit" className="auth-primary-btn" disabled={busy}>
                      {busy ? 'Envoi du code OTP…' : 'Créer mon compte'}
                    </button>
                  </form>
                )}

                {view === 'forgot' && (
                  <form onSubmit={handleForgot} className="auth-clean-form" noValidate>
                    <div className="auth-input-wrap">
                      <label htmlFor="fg-email" className="sr-only">
                        Adresse email
                      </label>
                      <input
                        id="fg-email"
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="Votre adresse email"
                        value={fgEmail}
                        onChange={e => setFgEmail(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="auth-primary-btn" disabled={busy}>
                      {busy ? 'Envoi par email…' : 'Envoyer le code par email'}
                    </button>
                    <button type="button" className="auth-back-link" onClick={() => setView('login')}>
                      <ArrowLeft size={15} /> Retour à la connexion
                    </button>
                  </form>
                )}

                {view === 'reset' && (
                  <form onSubmit={handleReset} className="auth-clean-form" noValidate>
                    <div
                      style={{
                        padding: '10px 14px',
                        borderRadius: 12,
                        background: 'rgba(16, 185, 129, 0.09)',
                        border: '1px solid rgba(16, 185, 129, 0.25)',
                        color: '#065f46',
                        fontSize: '.84rem',
                        fontWeight: 600,
                      }}
                    >
                      Un code à 6 chiffres vient d’être envoyé à <strong>{fgEmail}</strong> (valable 15 minutes).
                    </div>
                    <div className="auth-input-wrap">
                      <label htmlFor="rs-code" className="sr-only">
                        Code de vérification
                      </label>
                      <input
                        id="rs-code"
                        type="text"
                        required
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="Code à 6 chiffres"
                        value={rsCode}
                        onChange={e => setRsCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      />
                    </div>
                    <div className="auth-input-wrap has-toggle">
                      <label htmlFor="rs-password" className="sr-only">
                        Nouveau mot de passe
                      </label>
                      <input
                        id="rs-password"
                        type={showRsPw ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        placeholder="Nouveau mot de passe (6 car. min.)"
                        value={rsPassword}
                        onChange={e => setRsPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="auth-pw-toggle"
                        aria-label={showRsPw ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        onClick={() => setShowRsPw(s => !s)}
                      >
                        {showRsPw ? <Eye size={18} /> : <EyeOff size={18} />}
                      </button>
                    </div>
                    <button type="submit" className="auth-primary-btn" disabled={busy}>
                      {busy ? 'Mise à jour…' : 'Réinitialiser le mot de passe'}
                    </button>
                    <button type="button" className="auth-back-link" onClick={() => setView('login')}>
                      <ArrowLeft size={15} /> Retour à la connexion
                    </button>
                  </form>
                )}

                <div className="auth-divider">
                  <span>ou accès rapide</span>
                </div>

                <div className="auth-alt-grid" style={{ gridTemplateColumns: '1fr' }}>
                  {view === 'login' ? (
                    <button type="button" className="auth-alt-btn" onClick={() => setView('register')}>
                      <UserPlus size={17} className="auth-alt-icon" />
                      <span>Créer un compte</span>
                    </button>
                  ) : (
                    <button type="button" className="auth-alt-btn" onClick={() => setView('login')}>
                      <LogIn size={17} className="auth-alt-icon" />
                      <span>Se connecter</span>
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>
    </Layout>
  );
}

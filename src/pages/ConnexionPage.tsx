import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { Layout } from '../components/Layout';
import { AuthDeskIllustration } from '../components/AuthDeskIllustration';
import { useApp } from '../context/AppContext';
import { API } from '../lib/api';
import { ADMIN_ROLES, Auth } from '../lib/auth';

type AuthView = 'login' | 'register' | 'forgot' | 'reset';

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

  // Register
  const [rgName, setRgName] = useState('');
  const [rgEmail, setRgEmail] = useState('');
  const [rgPhone, setRgPhone] = useState('');
  const [rgPassword, setRgPassword] = useState('');
  const [rgPassword2, setRgPassword2] = useState('');

  // Forgot / Reset
  const [fgEmail, setFgEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [rsCode, setRsCode] = useState('');
  const [rsPassword, setRsPassword] = useState('');

  useEffect(() => {
    document.title = 'Connexion & Inscription — WEMANTCHE REDACTION';
    if (Auth.isAdmin()) {
      navigate(safeRedirect || '/admin', { replace: true });
    } else if (Auth.session()) {
      navigate(safeRedirect || '/espace-client', { replace: true });
    }
  }, [navigate, safeRedirect]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = liEmail.trim();
    if (!cleanEmail || !liPassword) {
      toast('Renseignez votre identifiant et votre mot de passe.', 'error');
      return;
    }
    setBusy(true);
    try {
      const candidate = await Auth.findByEmail(cleanEmail);
      if (candidate && ADMIN_ROLES.includes(candidate.role) && !candidate.password_hash) {
        if (candidate.status === 'suspendu') throw new Error('Ce compte est suspendu.');
        if (candidate.status === 'désactivé') throw new Error('Ce compte est désactivé.');
        if (liPassword.length < 6) {
          throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
        }
        const loginTs = Date.now();
        await API.update('users', candidate.id, { password_hash: await Auth.hash(liPassword), last_login_ts: loginTs });
        Auth.saveSession({ ...candidate, last_login_ts: loginTs });
        toast('Mot de passe administrateur initialisé ! Redirection…');
        setTimeout(() => navigate(safeRedirect || '/admin', { replace: true }), 550);
        return;
      }

      const user = await Auth.login(cleanEmail, liPassword);
      if (ADMIN_ROLES.includes(user.role)) {
        toast('Connexion administrateur réussie ! Redirection…');
        setTimeout(() => navigate(safeRedirect || '/admin', { replace: true }), 550);
      } else {
        toast('Connexion réussie ! Redirection…');
        setTimeout(() => navigate(safeRedirect || '/espace-client', { replace: true }), 550);
      }
    } catch (err: any) {
      toast(err.message || 'Erreur de connexion', 'error');
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rgName.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(rgEmail.trim())) {
      toast('Vérifiez votre nom et votre email.', 'error');
      return;
    }
    if (rgPassword !== rgPassword2) {
      toast('Les mots de passe ne correspondent pas.', 'error');
      return;
    }
    setBusy(true);
    try {
      await Auth.register({ name: rgName.trim(), email: rgEmail.trim(), phone: rgPhone.trim(), password: rgPassword });
      toast(`Compte créé ! Bienvenue ${rgName.trim()}`);
      setTimeout(() => navigate(safeRedirect || '/espace-client'), 650);
    } catch (err: any) {
      toast(err.message || 'Erreur', 'error');
      setBusy(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { code } = await Auth.requestReset(fgEmail.trim());
      setResetCode(code);
      setView('reset');
      toast('Code de vérification généré.');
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
      sideSub: 'Suivez vos rédactions sur mesure, téléchargez vos fichiers et demandez vos révisions en un clic.'
    },
    register: {
      title: 'Créer un compte',
      sub: 'Rejoignez WEMANTCHE REDACTION en quelques secondes',
      sideTitle: 'Lancez vos projets en toute sérénité',
      sideSub: 'Centralisez vos mémoires, business plans et commandes personnalisées depuis un seul tableau de bord.'
    },
    forgot: {
      title: 'Mot de passe oublié',
      sub: 'Saisissez votre email pour recevoir un code de vérification',
      sideTitle: 'Récupérez votre accès rapidement',
      sideSub: 'Un code sécurisé à 6 chiffres vous permet de réinitialiser votre mot de passe en toute sécurité.'
    },
    reset: {
      title: 'Nouveau mot de passe',
      sub: 'Renseignez le code reçu et votre nouveau mot de passe',
      sideTitle: 'Sécurisez votre espace personnel',
      sideSub: 'Choisissez un mot de passe d’au moins 6 caractères pour retrouver vos documents.'
    }
  }[view];

  return (
    <Layout>
      <main className="auth-stage-section">
        <div className="auth-stage-container">
          <div className="auth-split-shell">
            {/* Panneau gauche bleu avec titre + illustration 3D */}
            <aside className="auth-showcase-panel">
              <div className="auth-showcase-copy">
                <h2>{panelCopy.sideTitle}</h2>
                <p>{panelCopy.sideSub}</p>
              </div>
              <div className="auth-showcase-art">
                <AuthDeskIllustration />
              </div>
            </aside>

            {/* Panneau droit formulaire épuré */}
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
                      fontWeight: 600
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
                      {busy ? 'Création…' : 'Créer mon compte'}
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
                      {busy ? 'Envoi…' : 'Envoyer le code'}
                    </button>
                    <button type="button" className="auth-back-link" onClick={() => setView('login')}>
                      <ArrowLeft size={15} /> Retour à la connexion
                    </button>
                  </form>
                )}

                {view === 'reset' && (
                  <form onSubmit={handleReset} className="auth-clean-form" noValidate>
                    {resetCode && (
                      <div className="auth-demo-code">
                        Code de vérification généré : <strong>{resetCode}</strong>
                      </div>
                    )}
                    <div className="auth-input-wrap">
                      <label htmlFor="rs-code" className="sr-only">
                        Code de vérification
                      </label>
                      <input
                        id="rs-code"
                        type="text"
                        required
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="Code à 6 chiffres"
                        value={rsCode}
                        onChange={e => setRsCode(e.target.value)}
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

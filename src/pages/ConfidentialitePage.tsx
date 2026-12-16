import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { Store } from '../lib/api';
import { applySeoMeta, buildLegalPageSchemaGraph } from '../lib/seo';

interface CookiePrefs {
  analytics: boolean;
  marketing: boolean;
}

export default function ConfidentialitePage() {
  const { toast } = useApp();
  const [showCookieBox, setShowCookieBox] = useState(false);
  const [prefs, setPrefs] = useState<CookiePrefs>(() =>
    Store.get<CookiePrefs>('cookie_prefs', { analytics: false, marketing: false })
  );

  useEffect(() => {
    applySeoMeta({
      title: 'Politique de confidentialité — WEMANTCHE REDACTION',
      description:
        'Découvrez comment WEMANTCHE REDACTION protège vos données personnelles conformément au RGPD et à la loi béninoise sur le numérique.',
      canonicalPath: '/confidentialite',
      schema: buildLegalPageSchemaGraph(
        '/confidentialite',
        'Politique de confidentialité — WEMANTCHE REDACTION',
        'Protection des données personnelles et gestion des cookies sur WEMANTCHE REDACTION.'
      )
    });
  }, []);

  const updatedDate = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });

  const saveCookiePrefs = (next: CookiePrefs) => {
    setPrefs(next);
    Store.set('cookie_prefs', next);
    setShowCookieBox(false);
    toast('Préférences de cookies enregistrées.', 'success');
  };

  return (
    <Layout>
      <section className="page-header">
        <div className="container">
          <h1>
            <i className="fa-solid fa-shield-halved" style={{ color: 'var(--primary)' }} /> Politique de confidentialité
          </h1>
          <p>Comment nous protégeons vos données et respectons vos droits (RGPD).</p>
        </div>
      </section>

      <main className="container" style={{ padding: '40px 20px 70px', maxWidth: 900 }}>
        <article className="card legal-doc-card">
          <h2>1. Responsable du traitement</h2>
          <p>
            WEMANTCHE REDACTION, éditeur du site, est responsable du traitement de vos données personnelles. Contact :{' '}
            <a href="mailto:contact@wemantche.com">contact@wemantche.com</a>.
          </p>

          <h2>2. Données collectées</h2>
          <ul>
            <li>
              <strong>Compte client :</strong> nom, prénom, email, téléphone, mot de passe (haché, jamais stocké en clair), pays et
              ville optionnels.
            </li>
            <li>
              <strong>Commandes :</strong> historique d&apos;achats, factures, fichiers livrés.
            </li>
            <li>
              <strong>Support :</strong> contenu des messages, échanges de la messagerie.
            </li>
            <li>
              <strong>Technique :</strong> adresse IP, journaux d&apos;accès (rétention 30 jours), cookies techniques.
            </li>
            <li>
              <strong>Optionnel (avec consentement) :</strong> mesure d&apos;audience, préférences marketing.
            </li>
          </ul>

          <h2>3. Finalités</h2>
          <ul>
            <li>Fournir le service (création de compte, gestion des commandes, livraison des documents).</li>
            <li>Vous répondre en cas de demande de support.</li>
            <li>Sécuriser le site (détection d&apos;abus, journalisation des connexions).</li>
            <li>Améliorer nos services (statistiques anonymes, avec votre accord).</li>
          </ul>

          <h2>4. Base légale</h2>
          <p>
            Exécution du contrat (commandes), intérêt légitime (sécurité), consentement (mesure d&apos;audience et marketing),
            obligations légales (facturation).
          </p>

          <h2>5. Durée de conservation</h2>
          <ul>
            <li>Compte client : tant que le compte est actif + 3 ans après la dernière connexion.</li>
            <li>Commandes et factures : 10 ans (obligation comptable).</li>
            <li>Journaux techniques : 30 jours.</li>
            <li>Cookies de mesure d&apos;audience : 13 mois maximum.</li>
          </ul>

          <h2>6. Vos droits (RGPD)</h2>
          <p>Conformément au RGPD et à la loi béninoise 2017-20 sur le numérique, vous disposez des droits suivants :</p>
          <ul>
            <li>
              <strong>Accès</strong> : obtenir une copie de vos données.
            </li>
            <li>
              <strong>Rectification</strong> : corriger des données inexactes (directement depuis votre{' '}
              <Link to="/espace-client">espace client</Link>).
            </li>
            <li>
              <strong>Effacement</strong> (droit à l&apos;oubli) : supprimer votre compte et vos données.
            </li>
            <li>
              <strong>Portabilité</strong> : recevoir vos données dans un format lisible par machine (JSON).
            </li>
            <li>
              <strong>Opposition</strong> : refuser certains traitements (mesure d&apos;audience, marketing).
            </li>
            <li>
              <strong>Retrait du consentement</strong> : à tout moment en modifiant vos préférences cookies ci-dessous.
            </li>
          </ul>
          <p>
            Pour exercer ces droits, écrivez-nous à <a href="mailto:contact@wemantche.com">contact@wemantche.com</a>. Nous
            répondons sous 30 jours.
          </p>

          <h2>7. Cookies</h2>
          <p>Le site utilise :</p>
          <ul>
            <li>
              <strong>Cookies nécessaires</strong> (session, panier, CSRF) : indispensables, exemptés de consentement.
            </li>
            <li>
              <strong>Cookies de mesure d&apos;audience</strong> : activés uniquement avec votre accord.
            </li>
            <li>
              <strong>Cookies marketing</strong> : activés uniquement avec votre accord.
            </li>
          </ul>
          <p>
            Vous pouvez à tout moment{' '}
            <button
              type="button"
              className="legal-inline-btn"
              onClick={() => setShowCookieBox(prev => !prev)}
            >
              modifier vos préférences
            </button>
            .
          </p>

          {showCookieBox && (
            <div className="legal-cookie-panel" role="region" aria-label="Préférences de cookies">
              <label className="legal-cookie-row">
                <input type="checkbox" checked disabled />
                <span>
                  <strong>Cookies nécessaires</strong> — Toujours actifs (session, panier, sécurité)
                </span>
              </label>
              <label className="legal-cookie-row">
                <input
                  type="checkbox"
                  checked={prefs.analytics}
                  onChange={e => setPrefs(p => ({ ...p, analytics: e.target.checked }))}
                />
                <span>
                  <strong>Mesure d&apos;audience</strong> — Statistiques anonymes d&apos;utilisation
                </span>
              </label>
              <label className="legal-cookie-row">
                <input
                  type="checkbox"
                  checked={prefs.marketing}
                  onChange={e => setPrefs(p => ({ ...p, marketing: e.target.checked }))}
                />
                <span>
                  <strong>Préférences marketing</strong> — Offres personnalisées
                </span>
              </label>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => saveCookiePrefs(prefs)}
                >
                  Enregistrer mes choix
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => saveCookiePrefs({ analytics: false, marketing: false })}
                >
                  Tout refuser (hors nécessaires)
                </button>
              </div>
            </div>
          )}

          <h2>8. Partage avec des tiers</h2>
          <p>Vos données ne sont jamais vendues. Elles peuvent être communiquées uniquement à :</p>
          <ul>
            <li>
              Notre prestataire de paiement (Fedapay) pour traiter les transactions Mobile Money et carte bancaire ;
            </li>
            <li>Notre hébergeur pour le stockage des données ;</li>
            <li>Les autorités compétentes sur réquisition légale.</li>
          </ul>

          <h2>9. Sécurité</h2>
          <p>
            Mots de passe hachés de manière sécurisée, session HTTPS, protection CSRF, journalisation des tentatives de
            connexion et sauvegardes régulières.
          </p>

          <h2>10. Réclamations</h2>
          <p>
            Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir l&apos;autorité de protection compétente
            (APDP au Bénin, ou toute autorité européenne équivalente si vous résidez dans l&apos;UE).
          </p>

          <p style={{ marginTop: 30, color: 'var(--text-muted)', fontSize: '.9rem' }}>
            <em>Dernière mise à jour : {updatedDate}</em>
          </p>
        </article>
      </main>
    </Layout>
  );
}

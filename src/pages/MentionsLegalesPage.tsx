import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { applySeoMeta, buildLegalPageSchemaGraph } from '../lib/seo';

export default function MentionsLegalesPage() {
  useEffect(() => {
    applySeoMeta({
      title: 'Mentions légales — WEMANTCHE REDACTION',
      description:
        "Mentions légales de WEMANTCHE REDACTION : éditeur du site à Cotonou (Bénin), hébergement, propriété intellectuelle et droit applicable.",
      canonicalPath: '/mentions-legales',
      schema: buildLegalPageSchemaGraph(
        '/mentions-legales',
        'Mentions légales — WEMANTCHE REDACTION',
        "Informations légales relatives à l'éditeur WEMANTCHE REDACTION."
      )
    });
  }, []);

  const updatedDate = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });

  return (
    <Layout>
      <section className="page-header">
        <div className="container">
          <h1>
            <i className="fa-solid fa-scale-balanced" style={{ color: 'var(--primary)' }} /> Mentions légales
          </h1>
          <p>Informations légales relatives à l&apos;éditeur et au fonctionnement du site.</p>
        </div>
      </section>

      <main className="container" style={{ padding: '40px 20px 70px', maxWidth: 900 }}>
        <article className="card legal-doc-card">
          <h2>1. Éditeur du site</h2>
          <p>
            <strong>WEMANTCHE REDACTION</strong> — plateforme de vente de documents académiques et professionnels.
            <br />
            Adresse : Cotonou, Bénin.
            <br />
            Email : <a href="mailto:contact@wemantche.com">contact@wemantche.com</a>
            <br />
            WhatsApp : +229 01 49 48 98 71
            <br />
            Directeur de la publication : L&apos;équipe WEMANTCHE.
            <br />
            Conception et réalisation du site :{' '}
            <a
              href="https://cyprienmevi.vercel.app/"
              target="_blank"
              rel="noopener author"
            >
              MEVI Cyprien
            </a>{' '}
            (Web Designer), en collaboration avec WEMANTCHE.
          </p>
          <p>
            <em>Immatriculation RCCM en cours. Ces informations seront mises à jour dès obtention.</em>
          </p>

          <h2>2. Hébergement</h2>
          <p>
            Le site est hébergé sur des serveurs mutualisés/dédiés dont les coordonnées sont communiquées sur demande à{' '}
            <a href="mailto:contact@wemantche.com">contact@wemantche.com</a>.
          </p>

          <h2>3. Propriété intellectuelle</h2>
          <p>
            L&apos;ensemble des contenus du site (textes, images, logos, code source, base de documents proposés au catalogue)
            est protégé par le droit d&apos;auteur. Toute reproduction, représentation, adaptation ou exploitation totale ou
            partielle sans autorisation écrite préalable est interdite et pourra être poursuivie.
          </p>
          <p>
            Les documents achetés sur WEMANTCHE REDACTION sont destinés à un usage <strong>personnel et non commercial</strong>
            . Leur redistribution est prohibée.
          </p>

          <h2>4. Responsabilité</h2>
          <p>
            WEMANTCHE REDACTION s&apos;efforce d&apos;assurer l&apos;exactitude et la mise à jour des informations diffusées.
            L&apos;éditeur ne saurait être tenu pour responsable d&apos;éventuelles erreurs, omissions, ou de l&apos;indisponibilité
            temporaire du service. L&apos;utilisateur est seul responsable de l&apos;usage qu&apos;il fait des documents
            téléchargés.
          </p>

          <h2>5. Liens hypertextes</h2>
          <p>
            Le site peut contenir des liens vers des ressources externes. WEMANTCHE REDACTION n&apos;a aucun contrôle sur ces
            sites et décline toute responsabilité quant à leurs contenus.
          </p>

          <h2>6. Droit applicable</h2>
          <p>
            Le présent site et les présentes mentions légales sont régis par le droit béninois. Tout litige sera porté devant les
            juridictions compétentes de Cotonou.
          </p>

          <h2>7. Contact</h2>
          <p>
            Pour toute question relative aux présentes, contactez-nous à{' '}
            <a href="mailto:contact@wemantche.com">contact@wemantche.com</a> ou via le{' '}
            <Link to="/contact">formulaire de contact</Link>.
          </p>

          <p style={{ marginTop: 30, color: 'var(--text-muted)', fontSize: '.9rem' }}>
            <em>Dernière mise à jour : {updatedDate}</em>
          </p>
        </article>
      </main>
    </Layout>
  );
}

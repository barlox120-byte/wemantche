import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, Clock, Copy, Mail, MapPin, MessageCircle } from 'lucide-react';
import { Layout } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { API } from '../lib/api';
import { sendContactNotificationEmail } from '../lib/auth';
import { Notify } from '../lib/files';
import { applySeoMeta, buildContactSchemaGraph } from '../lib/seo';
import contactBlueHandsetImg from '../assets/images/contact_blue_handset_1796907233925.jpg';
import contactBlueHandsetWebp from '../assets/images/contact_blue_handset_1796907233925.webp';

const FAQS = [
  {
    q: 'Comment recevoir mon document après paiement ?',
    a: "Dès la validation du paiement, vos liens de téléchargement sécurisés s'affichent et vous sont envoyés par email. Vous les retrouvez aussi à tout moment dans votre espace client, rubrique « Mes commandes »."
  },
  {
    q: 'Quels moyens de paiement acceptez-vous ?',
    a: 'Mobile Money (MTN, Moov, Celtiis), Fedapay, PayPal et carte bancaire (Visa, Mastercard). Toutes les transactions sont sécurisées.'
  },
  {
    q: 'Combien coûte une commande sur mesure ?',
    a: 'Le prix dépend du type de document, du nombre de pages, du niveau académique, de la langue et du délai. Notre configurateur vous donne un devis instantané, confirmé sous 24 h par notre équipe.'
  },
  {
    q: 'Les documents sont-ils uniques et sans plagiat ?',
    a: 'Les documents sur mesure sont rédigés à la demande et vérifiés par un logiciel anti-plagiat. Les documents du catalogue sont des modèles de référence destinés à servir de base de travail.'
  },
  {
    q: 'Puis-je demander une modification après livraison ?',
    a: 'Oui, chaque commande sur mesure inclut une révision gratuite dans les 7 jours suivant la livraison. Contactez le support depuis votre espace client.'
  }
];

export default function ContactPage() {
  const { toast } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('Question sur un document');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (key: string, value: string, label: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedKey(key);
    toast(`${label} copié dans le presse-papiers.`);
    window.setTimeout(() => {
      setCopiedKey(prev => (prev === key ? null : prev));
    }, 1800);
  };

  useEffect(() => {
    applySeoMeta({
      title: 'Contact & Support — WEMANTCHE REDACTION',
      description:
        'Contactez l’équipe WEMANTCHE REDACTION à Cotonou par formulaire, email ou WhatsApp. Réponse sous 24 h et réponses aux questions fréquentes.',
      canonicalPath: '/contact',
      keywords: [
        'contact WEMANTCHE REDACTION',
        'support rédaction Cotonou',
        'devis rédaction mémoire',
        'questions fréquentes WEMANTCHE'
      ],
      schema: buildContactSchemaGraph(FAQS)
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await API.create('messages', {
        name: name.trim(),
        email: email.trim(),
        subject,
        message: message.trim(),
        status: 'nouveau'
      });
      await Notify.send(
        'admin@wemantche.com',
        'Nouveau message contact',
        `${name.trim()} (${email.trim()}) — ${subject}`,
        '/admin'
      );
      void sendContactNotificationEmail({
        name: name.trim(),
        email: email.trim(),
        subject,
        message: message.trim(),
        source: 'contact',
      });
      toast('Message envoyé ! Nous vous répondrons sous 24 h.');
      setName('');
      setEmail('');
      setMessage('');
    } catch {
      toast("Erreur lors de l'envoi.", 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout>
      <main>
        {/* HERO CONTACT DIRECTEMENT SUR LA PAGE */}
        <section className="contact-stage-band" aria-label="Formulaire de contact WEMANTCHE REDACTION">
          {/* Visuel studio plein écran (bureau/tablette) */}
          <picture className="contact-paper-bg">
            <source srcSet={contactBlueHandsetWebp} type="image/webp" />
            <img
              src={contactBlueHandsetImg}
              alt="Combiné téléphonique bleu posé sur bureau"
              className="contact-paper-bg"
              width={1376}
              height={768}
              loading="eager"
              fetchPriority="high"
              decoding="sync"
            />
          </picture>

          <div className="contact-stage-container">
            <div className="contact-paper-card">
              {/* Visuel dédié mobile */}
              <div className="contact-paper-mobile-visual" aria-hidden="true">
                <picture style={{ display: 'block', width: '100%', height: '100%' }}>
                  <source srcSet={contactBlueHandsetWebp} type="image/webp" />
                  <img
                    src={contactBlueHandsetImg}
                    alt=""
                    width={1376}
                    height={768}
                    loading="eager"
                    fetchPriority="high"
                    decoding="sync"
                  />
                </picture>
              </div>

              <div className="contact-paper-spacer" aria-hidden="true" />

              <div className="contact-paper-form-wrap">
                <h1>Besoin d&apos;aide ?</h1>
                <p className="contact-paper-sub">
                  Contactez notre équipe pour toute demande ou assistance.
                </p>

                <form onSubmit={handleSubmit} className="contact-paper-form">
                  <div className="contact-paper-field">
                    <label htmlFor="ct-name">Nom et prénom *</label>
                    <input
                      id="ct-name"
                      type="text"
                      required
                      value={name}
                      onChange={e => setName(e.target.value)}
                    />
                  </div>

                  <div className="contact-paper-field">
                    <label htmlFor="ct-email">Email *</label>
                    <input
                      id="ct-email"
                      type="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                    />
                  </div>

                  <div className="contact-paper-field">
                    <label htmlFor="ct-subject">Objet *</label>
                    <select
                      id="ct-subject"
                      value={subject}
                      onChange={e => setSubject(e.target.value)}
                    >
                      <option>Question sur un document</option>
                      <option>Commande sur mesure</option>
                      <option>Problème de paiement</option>
                      <option>Problème de téléchargement</option>
                      <option>Partenariat</option>
                      <option>Autre</option>
                    </select>
                  </div>

                  <div className="contact-paper-field">
                    <label htmlFor="ct-message">Veuillez saisir les détails de votre demande *</label>
                    <textarea
                      id="ct-message"
                      rows={4}
                      required
                      value={message}
                      onChange={e => setMessage(e.target.value)}
                    />
                  </div>

                  <div className="contact-paper-actions">
                    <button type="submit" className="contact-paper-submit" disabled={submitting}>
                      {submitting ? 'ENVOI…' : 'ENVOYER'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </section>

        {/* COORDONNÉES + QUESTIONS FRÉQUENTES */}
        <section className="contact-info-faq-section">
          <div className="contact-info-faq-container">
            <div className="contact-modern-grid">
              {/* Colonne gauche : Coordonnées directes */}
              <div className="contact-channels-col">
                <span className="contact-eyebrow">Coordonnées directes</span>
                <h2 className="contact-section-heading">Nos coordonnées</h2>
                <p className="contact-section-lead">
                  Échangez directement avec notre équipe éditoriale à Cotonou.
                </p>

                <div className="contact-channel-list">
                  <div className="contact-channel-card">
                    <div className="contact-channel-icon" aria-hidden="true">
                      <MessageCircle size={20} strokeWidth={2} />
                    </div>
                    <div className="contact-channel-meta">
                      <span className="contact-channel-label">WhatsApp</span>
                      <a href="tel:+2290197000000" className="contact-channel-value">
                        +229 01 97 00 00 00
                      </a>
                    </div>
                    <button
                      type="button"
                      className="contact-channel-action"
                      onClick={() => handleCopy('whatsapp', '+229 01 97 00 00 00', 'Numéro WhatsApp')}
                      aria-label="Copier le numéro WhatsApp"
                      title="Copier le numéro"
                    >
                      {copiedKey === 'whatsapp' ? <Check size={16} /> : <Copy size={16} />}
                    </button>
                  </div>

                  <div className="contact-channel-card">
                    <div className="contact-channel-icon" aria-hidden="true">
                      <Mail size={20} strokeWidth={2} />
                    </div>
                    <div className="contact-channel-meta">
                      <span className="contact-channel-label">Email</span>
                      <a href="mailto:contact@wemantche.com" className="contact-channel-value">
                        contact@wemantche.com
                      </a>
                    </div>
                    <a
                      href="mailto:contact@wemantche.com"
                      className="contact-channel-action"
                      aria-label="Envoyer un email à contact@wemantche.com"
                      title="Écrire un email"
                    >
                      <ArrowUpRight size={17} />
                    </a>
                  </div>

                  <div className="contact-channel-card">
                    <div className="contact-channel-icon" aria-hidden="true">
                      <MapPin size={20} strokeWidth={2} />
                    </div>
                    <div className="contact-channel-meta">
                      <span className="contact-channel-label">Adresse</span>
                      <span className="contact-channel-value">Cotonou, Bénin</span>
                    </div>
                  </div>
                </div>

                <div className="contact-hours-note">
                  <Clock size={16} strokeWidth={2} aria-hidden="true" />
                  <span>Support actif du lundi au samedi, réponse garantie sous 24 h.</span>
                </div>
              </div>

              {/* Colonne droite : Questions fréquentes */}
              <div className="contact-faq-col">
                <span className="contact-eyebrow">Aide &amp; réponses</span>
                <h2 className="contact-section-heading">Questions fréquentes</h2>
                <p className="contact-section-lead">
                  Tout ce qu&apos;il faut savoir sur les paiements, le téléchargement et les révisions.
                </p>

                <div className="contact-faq-list">
                  {FAQS.map((item, idx) => {
                    const isOpen = openFaq === idx;
                    return (
                      <div key={idx} className={`contact-faq-card ${isOpen ? 'is-open' : ''}`}>
                        <button
                          type="button"
                          className="contact-faq-trigger"
                          aria-expanded={isOpen}
                          onClick={() => setOpenFaq(isOpen ? null : idx)}
                        >
                          <span className="contact-faq-index">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="contact-faq-question">{item.q}</span>
                          <span className="contact-faq-chevron" aria-hidden="true">
                            <ChevronDown size={18} strokeWidth={2.2} />
                          </span>
                        </button>
                        <div className="contact-faq-panel">
                          <div className="contact-faq-panel-inner">
                            <p>{item.a}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </Layout>
  );
}

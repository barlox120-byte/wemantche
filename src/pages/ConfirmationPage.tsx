import React, { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { fmtPrice } from '../lib/api';

export default function ConfirmationPage() {
  const [searchParams] = useSearchParams();
  const type = searchParams.get('type') || 'order';
  const num = searchParams.get('num') || '—';
  const total = parseInt(searchParams.get('total') || '0', 10);

  useEffect(() => {
    document.title = 'Confirmation — WEMANTCHE REDACTION';
  }, []);

  const isCustom = type === 'custom';

  return (
    <Layout>
      <main className="container" style={{ padding: '70px 20px', maxWidth: 680 }}>
        <div className="card" style={{ padding: '46px 36px', textAlign: 'center' }}>
          <div
            style={{
              width: 88,
              height: 88,
              margin: '0 auto 22px',
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              background: 'linear-gradient(135deg,#059669,#10b981)',
              color: '#fff',
              fontSize: '2.4rem'
            }}
          >
            <i className="fa-solid fa-check" />
          </div>
          <h1 style={{ margin: '0 0 10px', fontSize: '1.7rem', fontWeight: 800 }}>
            {isCustom ? 'Demande envoyée avec succès !' : 'Commande confirmée !'}
          </h1>
          <p style={{ color: 'var(--text-muted)', margin: '0 0 26px' }}>
            {isCustom
              ? 'Notre équipe analyse votre commande sur mesure et vous confirmera le devis définitif sous 24 h par email et WhatsApp.'
              : 'Merci pour votre achat ! Votre paiement a bien été reçu.'}
          </p>

          <div className="card" style={{ padding: 20, background: 'var(--bg-soft)', boxShadow: 'none', marginBottom: 26, textAlign: 'left' }}>
            <div className="summary-line">
              <span>N° de commande</span>
              <b>{num}</b>
            </div>
            <div className="summary-line">
              <span>Montant</span>
              <b>{fmtPrice(total) + (isCustom ? ' (estimé)' : '')}</b>
            </div>
            <div className="summary-line">
              <span>Date</span>
              <b>{new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</b>
            </div>
          </div>

          {!isCustom && (
            <div style={{ marginBottom: 26 }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                <i className="fa-solid fa-download" style={{ color: 'var(--primary)' }} /> Vos téléchargements
              </h3>
              <p style={{ fontSize: '.88rem', color: 'var(--text-muted)' }}>
                Un email contenant vos liens de téléchargement sécurisés vient de vous être envoyé (simulation). Vous les retrouverez aussi
                dans votre espace client.
              </p>
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/espace-client" className="btn btn-primary">
              <i className="fa-regular fa-user" /> Mon espace client
            </Link>
            <Link to="/catalogue" className="btn btn-outline">
              <i className="fa-solid fa-store" /> Continuer mes achats
            </Link>
          </div>
        </div>
      </main>
    </Layout>
  );
}

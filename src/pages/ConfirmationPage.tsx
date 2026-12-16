import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { API, fmtPrice } from '../lib/api';
import { applySeoMeta } from '../lib/seo';

type VerifyPhase = 'verifying' | 'paid' | 'pending' | 'failed' | 'error';

export default function ConfirmationPage() {
  const [searchParams] = useSearchParams();
  const { clearCart } = useApp();

  const type = searchParams.get('type') || 'order';
  const orderId = searchParams.get('order_id') || '';
  const txId = searchParams.get('id') || searchParams.get('transaction_id') || '';
  const initialNum = searchParams.get('num') || '—';
  const initialTotal = parseInt(searchParams.get('total') || '0', 10) || 0;
  const isFree = searchParams.get('free') === '1';

  const isCustom = type === 'custom';
  const needsVerify = !isFree && Boolean(orderId || txId);

  const [phase, setPhase] = useState<VerifyPhase>(needsVerify ? 'verifying' : 'paid');
  const [orderNum, setOrderNum] = useState(initialNum);
  const [orderTotal, setOrderTotal] = useState(initialTotal);
  const [verifiedTxId, setVerifiedTxId] = useState(txId);
  const [statusMessage, setStatusMessage] = useState('');

  const verifyPayment = useCallback(async () => {
    if (!orderId && !txId) return;
    setPhase('verifying');
    setStatusMessage('');
    try {
      const res = await fetch('/api/fedapay/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: orderId,
          tx_id: txId,
          order_kind: isCustom ? 'custom' : 'catalog'
        })
      });
      const data = await res.json().catch(() => null);

      if (data?.order_number) setOrderNum(String(data.order_number));
      if (typeof data?.total === 'number') setOrderTotal(data.total);
      if (data?.tx_id) setVerifiedTxId(String(data.tx_id));

      if (res.ok && (data?.order_status === 'payée' || data?.verified === true)) {
        if (isCustom) {
          API.invalidate('custom_orders');
          try {
            sessionStorage.removeItem('wm_custom_draft');
          } catch {
            // ignore
          }
        } else {
          API.invalidate('orders');
          clearCart();
        }
        setPhase('paid');
        return;
      }

      if (data?.order_status === 'annulée' || data?.status === 'canceled' || data?.status === 'declined') {
        API.invalidate(isCustom ? 'custom_orders' : 'orders');
        setPhase('failed');
        setStatusMessage(
          data?.error ||
            (isCustom
              ? 'Le paiement a été annulé ou refusé par FedaPay. Votre configuration sur mesure a été conservée.'
              : 'Le paiement a été annulé ou refusé par FedaPay. Votre panier a été conservé.')
        );
        return;
      }

      if (!res.ok) {
        setPhase('error');
        setStatusMessage(data?.error || 'Impossible de vérifier le paiement pour le moment.');
        return;
      }

      setPhase('pending');
      setStatusMessage(
        'Votre transaction est en attente de confirmation par l’opérateur Mobile Money ou la banque.'
      );
    } catch {
      setPhase('error');
      setStatusMessage('Erreur réseau lors de la vérification du paiement auprès de FedaPay.');
    }
  }, [orderId, txId, isCustom, clearCart]);

  useEffect(() => {
    applySeoMeta({
      title: 'Confirmation de commande — WEMANTCHE REDACTION',
      description: 'Confirmation de votre commande et vérification du paiement WEMANTCHE REDACTION.',
      canonicalPath: '/confirmation',
      noindex: true
    });
    if (needsVerify) {
      void verifyPayment();
    }
  }, [needsVerify, verifyPayment]);

  const badgeStyle: Record<VerifyPhase, { bg: string; icon: string; title: string; subtitle: string }> = {
    verifying: {
      bg: 'linear-gradient(135deg,#2563eb,#1d4ed8)',
      icon: 'fa-solid fa-spinner fa-spin',
      title: 'Vérification du paiement…',
      subtitle: 'Nous confirmons votre transaction directement auprès de FedaPay.'
    },
    paid: {
      bg: 'linear-gradient(135deg,#059669,#10b981)',
      icon: 'fa-solid fa-check',
      title: isCustom ? 'Commande sur mesure confirmée !' : 'Paiement confirmé !',
      subtitle: isCustom
        ? 'Merci pour votre paiement ! Votre commande sur mesure a bien été transmise à notre équipe de rédaction.'
        : 'Merci pour votre achat ! Votre paiement a bien été vérifié et vos documents sont débloqués.'
    },
    pending: {
      bg: 'linear-gradient(135deg,#d97706,#f59e0b)',
      icon: 'fa-solid fa-hourglass-half',
      title: 'Paiement en attente de validation',
      subtitle: statusMessage || 'Veuillez patienter quelques instants puis cliquer sur « Vérifier à nouveau ».'
    },
    failed: {
      bg: 'linear-gradient(135deg,#dc2626,#ef4444)',
      icon: 'fa-solid fa-xmark',
      title: 'Paiement non abouti',
      subtitle:
        statusMessage ||
        (isCustom
          ? 'Le paiement a été annulé ou refusé. Vous pouvez réessayer depuis le configurateur.'
          : 'Le paiement a été annulé ou refusé. Vous pouvez réessayer depuis votre panier.')
    },
    error: {
      bg: 'linear-gradient(135deg,#475569,#64748b)',
      icon: 'fa-solid fa-circle-exclamation',
      title: 'Vérification momentanément indisponible',
      subtitle: statusMessage || 'Veuillez réessayer de vérifier votre commande dans un instant.'
    }
  };

  const view = badgeStyle[phase];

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
              background: view.bg,
              color: '#fff',
              fontSize: '2.4rem'
            }}
          >
            <i className={view.icon} />
          </div>
          <h1 style={{ margin: '0 0 10px', fontSize: '1.7rem', fontWeight: 800 }}>{view.title}</h1>
          <p style={{ color: 'var(--text-muted)', margin: '0 0 26px' }}>{view.subtitle}</p>

          <div
            className="card"
            style={{ padding: 20, background: 'var(--bg-soft)', boxShadow: 'none', marginBottom: 26, textAlign: 'left' }}
          >
            <div className="summary-line">
              <span>N° de commande</span>
              <b>{orderNum}</b>
            </div>
            <div className="summary-line">
              <span>Montant</span>
              <b>{fmtPrice(orderTotal)}</b>
            </div>
            {verifiedTxId && (
              <div className="summary-line">
                <span>Référence FedaPay</span>
                <b>#{verifiedTxId}</b>
              </div>
            )}
            <div className="summary-line">
              <span>Date</span>
              <b>{new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</b>
            </div>
          </div>

          {phase === 'paid' && (
            <div style={{ marginBottom: 26 }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                <i className={`fa-solid ${isCustom ? 'fa-list-check' : 'fa-download'}`} style={{ color: 'var(--primary)' }} />{' '}
                {isCustom ? 'Suivi de votre commande' : 'Vos téléchargements'}
              </h3>
              <p style={{ fontSize: '.88rem', color: 'var(--text-muted)' }}>
                {isCustom
                  ? 'Suivez chaque étape de rédaction et téléchargez votre document final depuis votre espace client.'
                  : 'Votre commande est confirmée. Vous pouvez télécharger vos documents directement depuis votre espace client.'}
              </p>
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            {(phase === 'pending' || phase === 'error') && (
              <button type="button" className="btn btn-primary" onClick={() => void verifyPayment()}>
                <i className="fa-solid fa-rotate" /> Vérifier à nouveau
              </button>
            )}
            {(phase === 'failed' || phase === 'pending') && (
              <Link to={isCustom ? '/commande-sur-mesure' : '/panier'} className="btn btn-accent">
                <i className={`fa-solid ${isCustom ? 'fa-wand-magic-sparkles' : 'fa-cart-shopping'}`} />{' '}
                {isCustom ? 'Retourner au configurateur' : 'Retourner au panier'}
              </Link>
            )}
            <Link to="/espace-client" className={phase === 'paid' ? 'btn btn-primary' : 'btn btn-outline'}>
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

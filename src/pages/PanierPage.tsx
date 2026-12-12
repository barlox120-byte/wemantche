import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { API, COUPONS, fmtPrice, Store, TVA_RATE } from '../lib/api';
import { Auth } from '../lib/auth';
import { Notify } from '../lib/files';
import type { Category, Product } from '../types';

const PAY_METHODS = [
  { id: 'Mobile Money', sub: 'MTN, Moov, Celtiis', icon: 'fa-solid fa-mobile-screen', bg: 'linear-gradient(135deg,#f59e0b,#f97316)' },
  { id: 'Fedapay', sub: 'Paiement local sécurisé', icon: 'fa-solid fa-wallet', bg: 'linear-gradient(135deg,#059669,#10b981)' },
  { id: 'Carte bancaire', sub: 'Visa, Mastercard', icon: 'fa-regular fa-credit-card', bg: 'linear-gradient(135deg,#1b64b0,#0e1743)' },
  { id: 'PayPal', sub: 'Compte PayPal', icon: 'fa-brands fa-paypal', bg: 'linear-gradient(135deg,#0891b2,#06b6d4)' }
];

export default function PanierPage() {
  const navigate = useNavigate();
  const { cart, cartSubtotal, setCartQty, removeFromCart, clearCart, syncCartPrices, toast } = useApp();

  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState<{ code: string; type: 'percent' | 'fixed'; value: number; label: string } | null>(null);
  const [couponMsg, setCouponMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [checkoutMode, setCheckoutMode] = useState(false);

  const session = Auth.session();
  const profile = Store.get<{ name?: string; email?: string }>('profile', {});
  const [chkName, setChkName] = useState(session?.name || profile.name || '');
  const [chkEmail, setChkEmail] = useState(session?.email || profile.email || '');
  const [selectedPM, setSelectedPM] = useState('Mobile Money');
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    document.title = 'Mon panier — WEMANTCHE REDACTION';
    let active = true;
    Promise.all([
      API.list<Product>('products', { status: 'publié', omit: 'description,extra_info,gallery', limit: 2000 }),
      API.list<Category>('categories', { limit: 2000 })
    ])
      .then(([prodRes, catRes]) => {
        if (!active) return;
        syncCartPrices(prodRes.data || [], catRes.data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [syncCartPrices]);

  const discount = coupon
    ? coupon.type === 'percent'
      ? (cartSubtotal * coupon.value) / 100
      : Math.min(coupon.value, cartSubtotal)
    : 0;
  const taxable = cartSubtotal - discount;
  const tax = taxable * TVA_RATE;
  const total = taxable + tax;

  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (COUPONS[code]) {
      const c = { code, ...COUPONS[code] };
      setCoupon(c);
      setCouponMsg({ text: `✓ ${c.label} appliqué !`, ok: true });
      toast(`Coupon appliqué : ${c.label}`);
    } else {
      setCoupon(null);
      setCouponMsg({ text: 'Code invalide ou expiré.', ok: false });
    }
  };

  const processPayment = async () => {
    if (!Auth.session()) {
      toast('Veuillez vous connecter pour finaliser votre achat.', 'error');
      navigate('/connexion?redirect=/panier');
      return;
    }
    if (!chkName.trim() || !chkEmail.trim()) {
      toast('Veuillez renseigner votre nom et votre email.', 'error');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(chkEmail.trim())) {
      toast('Adresse email invalide.', 'error');
      return;
    }
    setPaying(true);
    const orderNumber = `WM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    try {
      await new Promise(r => setTimeout(r, 1400));
      await API.create('orders', {
        order_number: orderNumber,
        customer_name: chkName.trim(),
        customer_email: chkEmail.trim(),
        items: cart.map(i => JSON.stringify({ id: i.id, title: i.title, price: i.price, qty: i.qty })),
        subtotal: Math.round(cartSubtotal),
        discount: Math.round(discount),
        tax: Math.round(tax),
        total: Math.round(total),
        coupon_code: coupon ? coupon.code : '',
        payment_method: selectedPM,
        status: 'payée'
      });

      try {
        await Promise.allSettled([
          Notify.send(
            'admin@wemantche.com',
            `Nouvelle commande ${orderNumber}`,
            `${chkName.trim()} (${chkEmail.trim()}) a passé une commande de ${fmtPrice(total)} — ${cart.length} article(s).`,
            '/admin'
          ),
          Notify.send(
            'admin@wemantche.com',
            `Paiement confirmé — ${orderNumber}`,
            `Paiement de ${fmtPrice(total)} via ${selectedPM} enregistré.`,
            '/admin'
          )
        ]);
      } catch {
        // non-blocking
      }

      Store.set('profile', { ...profile, name: chkName.trim(), email: chkEmail.trim() });
      clearCart();
      navigate(`/confirmation?type=order&num=${encodeURIComponent(orderNumber)}&total=${Math.round(total)}`);
    } catch {
      toast('Erreur lors du paiement. Veuillez réessayer.', 'error');
      setPaying(false);
    }
  };

  return (
    <Layout>
      <section className="page-header">
        <div className="container">
          <div className="breadcrumb">
            <Link to="/">Accueil</Link> / Panier
          </div>
          <span className="contact-eyebrow">Validation &amp; paiement</span>
          <h1>Mon panier</h1>
          <p>Vérifiez vos articles, appliquez un coupon et passez au paiement.</p>
        </div>
      </section>

      <main className="container" style={{ padding: '36px 20px 70px' }}>
        {!session ? (
          <div className="card" style={{ maxWidth: 520, margin: '12px auto 0', textAlign: 'center', padding: '36px 26px' }}>
            <span
              className="dash-kpi-ico"
              style={{ width: 56, height: 56, margin: '0 auto 14px', fontSize: '1.35rem', borderRadius: 14 }}
            >
              <i className="fa-solid fa-lock" />
            </span>
            <h2 style={{ fontSize: '1.35rem', margin: '0 0 8px', fontWeight: 800, color: '#0f172a' }}>
              Connexion requise pour acheter
            </h2>
            <p style={{ color: '#64748b', fontSize: '.92rem', margin: '0 0 20px' }}>
              Connectez-vous ou créez un compte pour commander, payer vos documents et y accéder depuis votre espace client.
            </p>
            <Link to="/connexion?redirect=/panier" className="btn btn-primary btn-block">
              <i className="fa-solid fa-right-to-bracket" /> Se connecter / Créer un compte
            </Link>
            <Link to="/catalogue" className="btn btn-outline btn-block" style={{ marginTop: 10 }}>
              <i className="fa-solid fa-store" /> Parcourir le catalogue
            </Link>
          </div>
        ) : !checkoutMode ? (
          <div className="cart-layout">
            <section aria-label="Articles du panier">
              {!cart.length ? (
                <div className="card empty-state">
                  <i className="fa-solid fa-cart-shopping" />
                  Votre panier est vide.
                  <br />
                  <br />
                  <Link to="/catalogue" className="btn btn-primary btn-sm">
                    <i className="fa-solid fa-store" /> Parcourir le catalogue
                  </Link>
                </div>
              ) : (
                cart.map(i => (
                  <article key={i.id} className="card cart-item" style={{ marginBottom: 14 }}>
                    <div className={`cart-item-icon grad-${i.color || 'indigo'}`}>
                      <i className={`fa-solid ${i.icon || 'fa-file'}`} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ fontSize: '.95rem', display: 'block', marginBottom: 4 }}>
                        <Link to={`/produit?id=${i.id}`}>{i.title}</Link>
                      </b>
                      <small style={{ color: 'var(--text-muted)' }}>
                        {i.type || 'Document'} · {fmtPrice(i.price)} / unité
                      </small>
                    </div>
                    <div className="qty-control" aria-label="Quantité">
                      <button aria-label="Diminuer" onClick={() => setCartQty(i.id, i.qty - 1)}>
                        −
                      </button>
                      <span>{i.qty}</span>
                      <button aria-label="Augmenter" onClick={() => setCartQty(i.id, i.qty + 1)}>
                        +
                      </button>
                    </div>
                    <b style={{ minWidth: 90, textAlign: 'right' }}>{fmtPrice(i.price * i.qty)}</b>
                    <button
                      className="icon-btn"
                      aria-label="Supprimer"
                      title="Supprimer"
                      style={{ color: '#ef4444' }}
                      onClick={() => {
                        removeFromCart(i.id);
                        toast('Article supprimé.', 'info');
                      }}
                    >
                      <i className="fa-regular fa-trash-can" />
                    </button>
                  </article>
                ))
              )}
            </section>

            {cart.length > 0 && (
              <aside className="card summary-panel" aria-label="Récapitulatif">
                <h3 style={{ margin: '0 0 16px', fontWeight: 700 }}>Récapitulatif</h3>
                <div className="form-group" style={{ marginBottom: 14 }}>
                  <label className="form-label" htmlFor="coupon-input">
                    Code promo
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="form-input"
                      id="coupon-input"
                      placeholder="Ex : WELCOME10"
                      style={{ flex: 1 }}
                      value={couponInput}
                      onChange={e => setCouponInput(e.target.value)}
                    />
                    <button className="btn btn-outline btn-sm" type="button" onClick={applyCoupon}>
                      Appliquer
                    </button>
                  </div>
                  {couponMsg && (
                    <p className="form-hint" style={{ color: couponMsg.ok ? '#10b981' : '#ef4444' }}>
                      {couponMsg.text}
                    </p>
                  )}
                </div>
                <div>
                  <div className="summary-line">
                    <span>Sous-total</span>
                    <b>{fmtPrice(cartSubtotal)}</b>
                  </div>
                  {discount > 0 && coupon && (
                    <div className="summary-line" style={{ color: '#10b981' }}>
                      <span>Réduction ({coupon.code})</span>
                      <b>− {fmtPrice(discount)}</b>
                    </div>
                  )}
                  <div className="summary-line">
                    <span>TVA (18 %)</span>
                    <b>{fmtPrice(tax)}</b>
                  </div>
                </div>
                <div className="summary-total">
                  <span>Total</span>
                  <span>{fmtPrice(total)}</span>
                </div>
                <button
                  className="btn btn-primary btn-block"
                  style={{ marginTop: 18 }}
                  onClick={() => {
                    setCheckoutMode(true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <i className="fa-solid fa-lock" /> Passer au paiement
                </button>
                <p style={{ fontSize: '.78rem', color: 'var(--text-muted)', textAlign: 'center', marginTop: 12 }}>
                  <i className="fa-solid fa-shield-halved" style={{ color: '#10b981' }} /> Transaction 100 % sécurisée
                </p>
              </aside>
            )}
          </div>
        ) : (
          <section style={{ maxWidth: 720, margin: '0 auto' }}>
            <div className="card" style={{ padding: 30 }}>
              <h2 style={{ marginTop: 0, fontWeight: 700 }}>
                <i className="fa-solid fa-credit-card" style={{ color: 'var(--primary)' }} /> Paiement sécurisé
              </h2>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label" htmlFor="chk-name">
                    Nom complet *
                  </label>
                  <input className="form-input" id="chk-name" required value={chkName} onChange={e => setChkName(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="chk-email">
                    Email (réception des documents) *
                  </label>
                  <input
                    className="form-input"
                    type="email"
                    id="chk-email"
                    required
                    value={chkEmail}
                    onChange={e => setChkEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Mode de paiement</label>
                <div className="pay-methods">
                  {PAY_METHODS.map(pm => (
                    <div
                      key={pm.id}
                      className={`pay-method ${selectedPM === pm.id ? 'selected' : ''}`}
                      onClick={() => setSelectedPM(pm.id)}
                      role="button"
                      tabIndex={0}
                    >
                      <span className="pm-icon" style={{ background: pm.bg }}>
                        <i className={pm.icon} />
                      </span>
                      <span>
                        <b>{pm.id}</b>
                        <br />
                        <small style={{ color: 'var(--text-muted)' }}>{pm.sub}</small>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card" style={{ padding: 18, background: 'var(--bg-soft)', boxShadow: 'none', marginBottom: 20 }}>
                {cart.map(i => (
                  <div key={i.id} className="summary-line">
                    <span>
                      {i.title.slice(0, 42)}
                      {i.title.length > 42 ? '…' : ''} × {i.qty}
                    </span>
                    <b>{fmtPrice(i.price * i.qty)}</b>
                  </div>
                ))}
                {discount > 0 && (
                  <div className="summary-line" style={{ color: '#10b981' }}>
                    <span>Réduction</span>
                    <b>− {fmtPrice(discount)}</b>
                  </div>
                )}
                <div className="summary-line">
                  <span>TVA (18 %)</span>
                  <b>{fmtPrice(tax)}</b>
                </div>
                <div className="summary-total">
                  <span>Total à payer</span>
                  <span>{fmtPrice(total)}</span>
                </div>
              </div>

              <p style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>
                <i className="fa-solid fa-circle-info" /> Votre commande sera enregistrée instantanément et vos documents
                seront accessibles depuis votre espace client.
              </p>

              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button className="btn btn-outline" type="button" onClick={() => setCheckoutMode(false)}>
                  <i className="fa-solid fa-arrow-left" /> Retour au panier
                </button>
                <button className="btn btn-accent" type="button" style={{ flex: 1 }} disabled={paying} onClick={processPayment}>
                  {paying ? (
                    <>
                      <i className="fa-solid fa-spinner fa-spin" /> Traitement du paiement…
                    </>
                  ) : (
                    <>
                      <i className="fa-solid fa-lock" /> Payer {fmtPrice(total)}
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        )}
      </main>
    </Layout>
  );
}

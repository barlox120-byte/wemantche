import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layout, ProductCard } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { API, fmtPrice, Store } from '../lib/api';
import { Auth } from '../lib/auth';
import { FileKit, getMaxDownloads, Notify } from '../lib/files';
import type { CustomOrder, Message, MessageReply, NotificationItem, Order, OrderFile, Product } from '../types';

const CUSTOM_STEPS = ['reçue', 'en analyse', 'attribuée', 'en rédaction', 'en révision', 'livrée', 'terminée'];

function statusBadge(status: string) {
  const map: Record<string, string> = {
    payée: 'badge-green',
    'en attente': 'badge-amber',
    remboursée: 'badge-blue',
    annulée: 'badge-red',
    reçue: 'badge-blue',
    'en analyse': 'badge-amber',
    attribuée: 'badge-violet',
    'en rédaction': 'badge-violet',
    'en révision': 'badge-amber',
    livrée: 'badge-green',
    terminée: 'badge-green'
  };
  return <span className={`badge ${map[status] || 'badge-blue'}`}>{status || '—'}</span>;
}

export default function EspaceClientPage() {
  const navigate = useNavigate();
  const { isFav, toast } = useApp();

  const session = Auth.session();
  const localProfile = Store.get<{ name?: string; email?: string; phone?: string }>('profile', {});
  const profile = session
    ? { name: localProfile.name || session.name, email: session.email, phone: localProfile.phone || '' }
    : null;

  const [panel, setPanel] = useState<'overview' | 'orders' | 'custom' | 'favs' | 'notifs' | 'messages' | 'profile'>('overview');
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [myCustom, setMyCustom] = useState<CustomOrder[]>([]);
  const [myFiles, setMyFiles] = useState<OrderFile[]>([]);
  const [myNotifs, setMyNotifs] = useState<NotificationItem[]>([]);
  const [myMessages, setMyMessages] = useState<Message[]>([]);
  const [myReplies, setMyReplies] = useState<MessageReply[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [maxDl, setMaxDl] = useState(3);

  // Support form
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Profile form
  const [profName, setProfName] = useState(profile?.name || '');
  const [profPhone, setProfPhone] = useState(profile?.phone || '');
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNext, setPwNext] = useState('');

  useEffect(() => {
    document.title = 'Espace client — WEMANTCHE REDACTION';
    if (!profile) return;
    const email = profile.email.toLowerCase();

    Promise.all([
      API.list<Order>('orders', { limit: 100 }),
      API.list<CustomOrder>('custom_orders', { limit: 100 }),
      API.list<Product>('products', { limit: 100 }),
      API.list<OrderFile>('order_files', { limit: 500 }),
      getMaxDownloads(),
      Notify.listFor(profile.email),
      API.list<Message>('messages', { limit: 100 }),
      API.list<MessageReply>('message_replies', { limit: 500 })
    ])
      .then(([ordRes, custRes, prodRes, filesRes, maxLimit, notifs, msgRes, repRes]) => {
        const ords = (ordRes.data || [])
          .filter(o => !o.deleted && (o.customer_email || '').toLowerCase() === email)
          .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
        const custs = (custRes.data || [])
          .filter(o => !o.deleted && (o.customer_email || '').toLowerCase() === email)
          .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
        const myIds = new Set([...ords.map(o => o.id), ...custs.map(o => o.id)]);
        const files = (filesRes.data || []).filter(f => !f.deleted && f.is_current && myIds.has(f.order_id));
        const msgs = (msgRes.data || [])
          .filter(m => !m.deleted && (m.email || '').toLowerCase() === email)
          .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
        const myMsgIds = new Set(msgs.map(m => m.id));
        const reps = (repRes.data || [])
          .filter(r => !r.deleted && myMsgIds.has(r.message_id))
          .sort((a, b) => (a.created_ts || 0) - (b.created_ts || 0));

        setMyOrders(ords);
        setMyCustom(custs);
        setProducts((prodRes.data || []).filter(p => !p.deleted));
        setMyFiles(files);
        setMaxDl(maxLimit);
        setMyNotifs(notifs);
        setMyMessages(msgs);
        setMyReplies(reps);
      })
      .catch(() => toast('Erreur de chargement de vos données.', 'error'));
  }, []);

  if (!profile) {
    return (
      <Layout>
        <section className="page-header">
          <div className="container">
            <div className="breadcrumb">
              <Link to="/">Accueil</Link> / Espace client
            </div>
            <span className="contact-eyebrow">Espace personnel</span>
            <h1>Mon espace client</h1>
            <p>Retrouvez vos commandes, documents et favoris.</p>
          </div>
        </section>
        <div className="container" style={{ padding: '40px 20px', maxWidth: 520 }}>
          <div className="card" style={{ padding: 32, textAlign: 'center' }}>
            <i className="fa-solid fa-lock" style={{ fontSize: '2rem', color: 'var(--primary)' }} />
            <h2 style={{ fontSize: '1.25rem', margin: '14px 0 6px', fontWeight: 700 }}>Connexion requise</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '.92rem' }}>
              Connectez-vous ou créez un compte pour accéder à vos commandes, téléchargements et favoris.
            </p>
            <Link to="/connexion" className="btn btn-primary btn-block" style={{ marginTop: 8 }}>
              <i className="fa-solid fa-right-to-bracket" /> Se connecter / Créer un compte
            </Link>
          </div>
        </div>
      </Layout>
    );
  }

  const maxDlFor = (order: Order | CustomOrder | undefined) => {
    const own = order && 'max_downloads' in order ? parseInt(String(order.max_downloads || 0), 10) : 0;
    return Number.isFinite(own) && own > 0 ? own : maxDl;
  };

  const handleDownloadDelivered = async (f: OrderFile) => {
    const order = myCustom.find(o => o.id === f.order_id) || myOrders.find(o => o.id === f.order_id);
    const limit = maxDlFor(order);
    if ((f.downloads_used || 0) >= limit) {
      toast('Limite de téléchargements atteinte pour ce fichier.', 'error');
      return;
    }
    try {
      const used = (f.downloads_used || 0) + 1;
      await API.update('order_files', f.id, { downloads_used: used });
      setMyFiles(prev => prev.map(x => (x.id === f.id ? { ...x, downloads_used: used } : x)));
      if (f.file_data) {
        FileKit.download(f.file_data, f.file_name);
      }
      toast(`Téléchargement lancé — ${Math.max(0, limit - used)} téléchargement(s) restant(s).`);
      const s = Auth.session();
      if (s) {
        Notify.send(
          'admin@wemantche.com',
          'Téléchargement client',
          `${s.name || s.email} a téléchargé « ${f.file_name || 'document'} » (${used}/${limit}).`,
          '/admin'
        );
        API.get('users', s.userId)
          .then(u => API.update('users', s.userId, { downloads_count: (u.downloads_count || 0) + 1 }))
          .catch(() => {});
      }
    } catch {
      toast('Erreur lors du téléchargement.', 'error');
    }
  };

  const renderDeliveredFiles = (order: Order | CustomOrder) => {
    const files = myFiles.filter(f => f.order_id === order.id).sort((a, b) => (b.uploaded_at || 0) - (a.uploaded_at || 0));
    if (!files.length) return null;
    const limit = maxDlFor(order);
    return (
      <div style={{ borderTop: '2px solid var(--primary)', marginTop: 12, paddingTop: 12 }}>
        <b style={{ fontSize: '.9rem' }}>
          <i className="fa-solid fa-file-arrow-down" style={{ color: 'var(--primary)' }} /> Documents livrés
        </b>
        {files.map(f => {
          const remaining = Math.max(0, limit - (f.downloads_used || 0));
          return (
            <div
              key={f.id}
              style={{
                display: 'flex',
                gap: 12,
                alignItems: 'center',
                flexWrap: 'wrap',
                padding: '10px 0',
                borderBottom: '1px dashed var(--border)',
                fontSize: '.88rem'
              }}
            >
              <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} style={{ fontSize: '1.25rem', color: 'var(--primary)' }} />
              <div style={{ flex: 1, minWidth: 170 }}>
                <b style={{ wordBreak: 'break-all' }}>{f.file_name}</b>
                <br />
                <small style={{ color: 'var(--text-muted)' }}>
                  {FileKit.labelFor(f.file_ext)} · {FileKit.fmtSize(f.file_size || 0)} · déposé le{' '}
                  {f.uploaded_at ? new Date(f.uploaded_at).toLocaleDateString('fr-FR') : '—'}
                </small>
              </div>
              <span className={`badge ${remaining > 0 ? 'badge-blue' : 'badge-red'}`} title={`Limite : ${limit} téléchargement(s)`}>
                {remaining > 0 ? `${remaining} / ${limit} restant(s)` : 'Limite atteinte'}
              </span>
              <button
                className="btn btn-primary btn-sm"
                disabled={remaining <= 0}
                onClick={() => handleDownloadDelivered(f)}
              >
                <i className="fa-solid fa-download" /> Télécharger
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  const spent = myOrders.filter(o => o.status === 'payée').reduce((s, o) => s + (o.total || 0), 0);
  const docsCount = myOrders
    .filter(o => o.status === 'payée')
    .reduce((s, o) => s + (o.items || []).reduce((n, it) => { try { return n + JSON.parse(it).qty; } catch { return n; } }, 0), 0);
  const favProducts = products.filter(p => isFav(p.id));
  const unreadNotifs = myNotifs.filter(n => !n.read).length;

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingMsg(true);
    try {
      const created = await API.create<Message>('messages', {
        name: profile.name || '',
        email: profile.email,
        subject: msgSubject.trim(),
        message: msgBody.trim(),
        status: 'nouveau'
      });
      Notify.send('admin@wemantche.com', 'Nouveau message support', `${profile.name || profile.email} : ${msgSubject.trim().slice(0, 60)}`, '/admin');
      setMyMessages(prev => [created, ...prev]);
      setMsgSubject('');
      setMsgBody('');
      toast('Message envoyé ! Notre équipe vous répondra sous 24 h.');
    } catch {
      toast("Erreur lors de l'envoi.", 'error');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleClientReply = async (msg: Message, e: React.FormEvent) => {
    e.preventDefault();
    const s = Auth.session();
    if (!s) return;
    const body = (replyDrafts[msg.id] || '').trim();
    if (!body) return;
    try {
      const row = await API.create<MessageReply>('message_replies', {
        message_id: msg.id,
        sender: 'client',
        sender_name: s.name || msg.name || s.email,
        body,
        created_ts: Date.now()
      });
      setMyReplies(prev => [...prev, row]);
      setReplyDrafts(prev => ({ ...prev, [msg.id]: '' }));
      if (msg.status !== 'nouveau') {
        API.update('messages', msg.id, { status: 'nouveau' }).catch(() => {});
        setMyMessages(prev => prev.map(m => (m.id === msg.id ? { ...m, status: 'nouveau' } : m)));
      }
      Notify.send('admin@wemantche.com', 'Réponse client', `${s.name || s.email} a répondu à « ${(msg.subject || '').slice(0, 60)} ».`, '/admin');
      toast('Réponse envoyée !');
    } catch {
      toast("Erreur lors de l'envoi de votre réponse.", 'error');
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await Auth.updateProfile({ name: profName.trim(), phone: profPhone.trim() });
      Store.set('profile', { ...localProfile, name: profName.trim(), phone: profPhone.trim() });
      toast('Profil enregistré.');
    } catch (err: any) {
      toast(err.message || 'Erreur', 'error');
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await Auth.changePassword(pwCurrent, pwNext);
      toast('Mot de passe mis à jour.');
      setPwCurrent('');
      setPwNext('');
    } catch (err: any) {
      toast(err.message || 'Erreur', 'error');
    }
  };

  return (
    <Layout>
      <section className="page-header">
        <div className="container">
          <div className="breadcrumb">
            <Link to="/">Accueil</Link> / Espace client
          </div>
          <span className="contact-eyebrow">Espace personnel</span>
          <h1>Mon espace client</h1>
          <p>Bonjour {profName || profile.email}</p>
        </div>
      </section>

      <main className="container dash-layout">
        <aside className="card dash-sidebar" aria-label="Menu du compte">
          <button className={`dash-nav-item ${panel === 'overview' ? 'active' : ''}`} onClick={() => setPanel('overview')}>
            <i className="fa-solid fa-gauge" /> Vue d&apos;ensemble
          </button>
          <button className={`dash-nav-item ${panel === 'orders' ? 'active' : ''}`} onClick={() => setPanel('orders')}>
            <i className="fa-solid fa-bag-shopping" /> Mes commandes
          </button>
          <button className={`dash-nav-item ${panel === 'custom' ? 'active' : ''}`} onClick={() => setPanel('custom')}>
            <i className="fa-solid fa-wand-magic-sparkles" /> Commandes sur mesure
          </button>
          <button className={`dash-nav-item ${panel === 'favs' ? 'active' : ''}`} onClick={() => setPanel('favs')}>
            <i className="fa-regular fa-heart" /> Mes favoris
          </button>
          <button className={`dash-nav-item ${panel === 'notifs' ? 'active' : ''}`} onClick={() => setPanel('notifs')}>
            <i className="fa-regular fa-bell" /> Notifications{' '}
            {unreadNotifs > 0 && (
              <span className="badge badge-red" style={{ marginLeft: 4 }}>
                {unreadNotifs}
              </span>
            )}
          </button>
          <button className={`dash-nav-item ${panel === 'messages' ? 'active' : ''}`} onClick={() => setPanel('messages')}>
            <i className="fa-regular fa-envelope" /> Contacter le support
          </button>
          <button className={`dash-nav-item ${panel === 'profile' ? 'active' : ''}`} onClick={() => setPanel('profile')}>
            <i className="fa-regular fa-id-badge" /> Mon profil
          </button>
          <button
            className="dash-nav-item"
            style={{ color: '#ef4444' }}
            onClick={() => {
              Auth.logout();
              Store.set('profile', {});
              toast('Vous êtes déconnecté(e).', 'info');
              setTimeout(() => navigate('/connexion'), 400);
            }}
          >
            <i className="fa-solid fa-right-from-bracket" /> Se déconnecter
          </button>
        </aside>

        <section style={{ minWidth: 0 }}>
          {/* VUE D'ENSEMBLE */}
          {panel === 'overview' && (
            <div>
              <div className="stat-cards">
                <div className="card stat-card">
                  <span className="stat-icon grad-indigo">
                    <i className="fa-solid fa-bag-shopping" />
                  </span>
                  <div>
                    <b>{myOrders.length}</b>
                    <span>Commandes</span>
                  </div>
                </div>
                <div className="card stat-card">
                  <span className="stat-icon grad-emerald">
                    <i className="fa-solid fa-download" />
                  </span>
                  <div>
                    <b>{docsCount}</b>
                    <span>Documents achetés</span>
                  </div>
                </div>
                <div className="card stat-card">
                  <span className="stat-icon grad-violet">
                    <i className="fa-solid fa-wand-magic-sparkles" />
                  </span>
                  <div>
                    <b>{myCustom.length}</b>
                    <span>Sur mesure</span>
                  </div>
                </div>
                <div className="card stat-card">
                  <span className="stat-icon grad-amber">
                    <i className="fa-solid fa-coins" />
                  </span>
                  <div>
                    <b>{fmtPrice(spent)}</b>
                    <span>Total dépensé</span>
                  </div>
                </div>
              </div>
              <div className="card" style={{ padding: 24 }}>
                <h3 style={{ marginTop: 0, fontWeight: 700 }}>Dernières commandes</h3>
                <div className="table-wrap">
                  {!myOrders.length ? (
                    <div className="empty-state">
                      <i className="fa-regular fa-folder-open" />
                      Aucune commande pour le moment.
                    </div>
                  ) : (
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>N°</th>
                          <th>Date</th>
                          <th>Total</th>
                          <th>Paiement</th>
                          <th>Statut</th>
                        </tr>
                      </thead>
                      <tbody>
                        {myOrders.slice(0, 5).map(o => (
                          <tr key={o.id}>
                            <td>
                              <b>{o.order_number}</b>
                            </td>
                            <td>{o.created_at ? new Date(o.created_at).toLocaleDateString('fr-FR') : '—'}</td>
                            <td>{fmtPrice(o.total || 0)}</td>
                            <td>{o.payment_method || '—'}</td>
                            <td>{statusBadge(o.status)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* COMMANDES */}
          {panel === 'orders' && (
            <div className="card" style={{ padding: 24 }}>
              <h3 style={{ marginTop: 0, fontWeight: 700 }}>
                <i className="fa-solid fa-bag-shopping" style={{ color: 'var(--primary)' }} /> Mes commandes &amp; téléchargements
              </h3>
              {!myOrders.length ? (
                <div className="empty-state">
                  <i className="fa-regular fa-folder-open" />
                  Aucune commande.
                  <br />
                  <br />
                  <Link to="/catalogue" className="btn btn-primary btn-sm">
                    Parcourir le catalogue
                  </Link>
                </div>
              ) : (
                myOrders.map(o => {
                  const items = (o.items || [])
                    .map(it => {
                      try {
                        return JSON.parse(it);
                      } catch {
                        return null;
                      }
                    })
                    .filter(Boolean);
                  return (
                    <div key={o.id} className="card" style={{ padding: 20, marginBottom: 14, boxShadow: 'none', background: 'var(--bg-soft)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                        <b>{o.order_number}</b>
                        <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                          {statusBadge(o.status)}
                          <b>{fmtPrice(o.total || 0)}</b>
                        </span>
                      </div>
                      {items.map((it: any, idx: number) => (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                            padding: '8px 0',
                            borderTop: '1px solid var(--border)',
                            fontSize: '.9rem'
                          }}
                        >
                          <span style={{ flex: 1 }}>
                            {it.title} × {it.qty}
                          </span>
                          {o.status === 'payée' ? (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() =>
                                toast(
                                  `Démonstration : en production, le fichier « ${String(it.title).slice(0, 30)}… » serait téléchargé via un lien sécurisé.`,
                                  'info'
                                )
                              }
                            >
                              <i className="fa-solid fa-download" /> Télécharger
                            </button>
                          ) : (
                            <span className="badge badge-amber">En attente de paiement</span>
                          )}
                        </div>
                      ))}
                      {renderDeliveredFiles(o)}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* COMMANDES SUR MESURE */}
          {panel === 'custom' && (
            <div className="card" style={{ padding: 24 }}>
              <h3 style={{ marginTop: 0, fontWeight: 700 }}>
                <i className="fa-solid fa-wand-magic-sparkles" style={{ color: 'var(--primary)' }} /> Suivi de mes commandes personnalisées
              </h3>
              {!myCustom.length ? (
                <div className="empty-state">
                  <i className="fa-solid fa-wand-magic-sparkles" />
                  Aucune commande sur mesure.
                  <br />
                  <br />
                  <Link to="/commande-sur-mesure" className="btn btn-primary btn-sm">
                    Lancer une commande
                  </Link>
                </div>
              ) : (
                myCustom.map(o => {
                  const idx = CUSTOM_STEPS.indexOf(o.status);
                  return (
                    <div key={o.id} className="card" style={{ padding: 22, marginBottom: 16, boxShadow: 'none', background: 'var(--bg-soft)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 6 }}>
                        <b>
                          {o.order_number} — {o.doc_type}
                        </b>
                        {statusBadge(o.status)}
                      </div>
                      <p style={{ margin: '0 0 16px', fontSize: '.9rem', color: 'var(--text-muted)' }}>
                        {o.subject} · {o.pages || '—'} pages · {o.deadline || ''}
                      </p>
                      <div className="timeline">
                        {CUSTOM_STEPS.map((s, i) => (
                          <div key={s} className={`timeline-item ${i < idx ? 'done' : i === idx ? 'current' : ''}`}>
                            <b style={{ fontSize: '.9rem', textTransform: 'capitalize' }}>{s}</b>
                          </div>
                        ))}
                      </div>
                      <div className="summary-line" style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                        <span>Prix estimé</span>
                        <b>{fmtPrice(o.estimated_price || 0)}</b>
                      </div>
                      {renderDeliveredFiles(o)}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* FAVORIS */}
          {panel === 'favs' && (
            <div className="products-grid">
              {favProducts.length ? (
                favProducts.map(p => <ProductCard key={p.id} product={p} />)
              ) : (
                <div className="empty-state" style={{ gridColumn: '1/-1' }}>
                  <i className="fa-regular fa-heart" />
                  Aucun favori. Cliquez sur le cœur d&apos;un document pour l&apos;ajouter ici.
                </div>
              )}
            </div>
          )}

          {/* NOTIFICATIONS */}
          {panel === 'notifs' && (
            <div className="card" style={{ padding: 24 }}>
              <h3 style={{ marginTop: 0, fontWeight: 700 }}>
                <i className="fa-regular fa-bell" style={{ color: 'var(--primary)' }} /> Mes notifications
              </h3>
              {myNotifs.length ? (
                myNotifs.map(n => (
                  <div
                    key={n.id}
                    className="review-item"
                    style={{ display: 'flex', gap: 12, alignItems: 'flex-start', opacity: n.read ? 0.65 : 1 }}
                  >
                    <i className={`fa-solid ${n.read ? 'fa-envelope-open' : 'fa-envelope'}`} style={{ color: 'var(--primary)', marginTop: 3 }} />
                    <div style={{ flex: 1 }}>
                      <b style={{ fontSize: '.92rem' }}>{n.title}</b>
                      <p style={{ margin: '4px 0', fontSize: '.88rem', color: 'var(--text-muted)' }}>{n.message}</p>
                      <small style={{ color: 'var(--text-muted)' }}>
                        {n.created_ts ? new Date(n.created_ts).toLocaleString('fr-FR') : ''}
                      </small>
                    </div>
                    {!n.read && (
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={async () => {
                          await Notify.markRead(n.id);
                          setMyNotifs(prev => prev.map(x => (x.id === n.id ? { ...x, read: true } : x)));
                        }}
                      >
                        Marquer lu
                      </button>
                    )}
                  </div>
                ))
              ) : (
                <div className="empty-state">
                  <i className="fa-regular fa-bell" />
                  Aucune notification.
                </div>
              )}
            </div>
          )}

          {/* MESSAGES */}
          {panel === 'messages' && (
            <div>
              <div className="card" style={{ padding: 24 }}>
                <h3 style={{ marginTop: 0, fontWeight: 700 }}>
                  <i className="fa-regular fa-envelope" style={{ color: 'var(--primary)' }} /> Envoyer un message au support
                </h3>
                <form onSubmit={handleSupportSubmit}>
                  <div className="form-group">
                    <label className="form-label" htmlFor="msg-subject">
                      Sujet
                    </label>
                    <input
                      className="form-input"
                      id="msg-subject"
                      required
                      placeholder="Ex : Question sur ma commande WM-2026-…"
                      value={msgSubject}
                      onChange={e => setMsgSubject(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="msg-body">
                      Message
                    </label>
                    <textarea className="form-textarea" id="msg-body" required value={msgBody} onChange={e => setMsgBody(e.target.value)} />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={sendingMsg}>
                    <i className="fa-regular fa-paper-plane" /> Envoyer
                  </button>
                </form>
              </div>

              <div className="card" style={{ padding: 24, marginTop: 20 }}>
                <h3 style={{ marginTop: 0, fontWeight: 700 }}>
                  <i className="fa-regular fa-comments" style={{ color: 'var(--primary)' }} /> Historique de mes échanges
                </h3>
                {!myMessages.length ? (
                  <div className="empty-state">
                    <i className="fa-regular fa-comments" />
                    Aucun échange pour le moment. Utilisez le formulaire ci-dessus pour contacter le support.
                  </div>
                ) : (
                  myMessages.map(m => {
                    const replies = myReplies
                      .filter(r => r.message_id === m.id)
                      .sort((a, b) => (a.created_ts || 0) - (b.created_ts || 0));
                    const archived = m.status === 'archivé';
                    const fmtD = (ts?: number) =>
                      ts ? new Date(ts).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
                    return (
                      <div key={m.id} className="card" style={{ padding: 18, marginBottom: 14, boxShadow: 'none', background: 'var(--bg-soft)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                          <b style={{ fontSize: '.95rem' }}>
                            <i className="fa-regular fa-envelope" style={{ color: 'var(--primary)' }} /> {m.subject || 'Sans sujet'}
                          </b>
                          <small style={{ color: 'var(--text-muted)' }}>{fmtD(m.created_at)}</small>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div
                            style={{
                              alignSelf: 'flex-end',
                              maxWidth: '85%',
                              background: 'var(--primary)',
                              color: '#fff',
                              padding: '10px 14px',
                              borderRadius: '14px 14px 4px 14px',
                              fontSize: '.88rem'
                            }}
                          >
                            {m.message}
                          </div>
                          {replies.map(r =>
                            r.sender === 'admin' ? (
                              <div
                                key={r.id}
                                style={{
                                  alignSelf: 'flex-start',
                                  maxWidth: '85%',
                                  background: 'var(--bg-card)',
                                  border: '1px solid var(--border)',
                                  padding: '10px 14px',
                                  borderRadius: '14px 14px 14px 4px',
                                  fontSize: '.88rem'
                                }}
                              >
                                <b style={{ fontSize: '.78rem', color: 'var(--primary)' }}>
                                  <i className="fa-solid fa-headset" /> {r.sender_name || 'Support WEMANTCHE REDACTION'}
                                </b>
                                <br />
                                {r.body}
                                <div style={{ fontSize: '.72rem', color: 'var(--text-muted)', marginTop: 4 }}>{fmtD(r.created_ts)}</div>
                              </div>
                            ) : (
                              <div
                                key={r.id}
                                style={{
                                  alignSelf: 'flex-end',
                                  maxWidth: '85%',
                                  background: 'var(--primary)',
                                  color: '#fff',
                                  padding: '10px 14px',
                                  borderRadius: '14px 14px 4px 14px',
                                  fontSize: '.88rem'
                                }}
                              >
                                {r.body}
                                <div style={{ fontSize: '.72rem', opacity: 0.8, marginTop: 4 }}>{fmtD(r.created_ts)}</div>
                              </div>
                            )
                          )}
                        </div>
                        {!replies.length && (
                          <small style={{ color: 'var(--text-muted)', display: 'block', marginTop: 8 }}>
                            <i className="fa-regular fa-clock" /> En attente de réponse de notre équipe.
                          </small>
                        )}
                        {archived ? (
                          <small style={{ color: 'var(--text-muted)', display: 'block', marginTop: 10 }}>
                            <i className="fa-solid fa-box-archive" /> Conversation archivée — pour poursuivre, envoyez un nouveau message via le
                            formulaire ci-dessus.
                          </small>
                        ) : (
                          <form onSubmit={e => handleClientReply(m, e)} style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                            <input
                              className="form-input"
                              placeholder="Écrire une réponse…"
                              required
                              maxLength={2000}
                              style={{ flex: 1, padding: '9px 14px', fontSize: '.9rem' }}
                              aria-label="Votre réponse à cette conversation"
                              value={replyDrafts[m.id] || ''}
                              onChange={e => setReplyDrafts(prev => ({ ...prev, [m.id]: e.target.value }))}
                            />
                            <button className="btn btn-primary btn-sm" type="submit" aria-label="Envoyer la réponse">
                              <i className="fa-solid fa-paper-plane" />
                            </button>
                          </form>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* PROFIL */}
          {panel === 'profile' && (
            <div>
              <div className="card" style={{ padding: 24, maxWidth: 560 }}>
                <h3 style={{ marginTop: 0, fontWeight: 700 }}>
                  <i className="fa-regular fa-id-badge" style={{ color: 'var(--primary)' }} /> Mon profil
                </h3>
                <form onSubmit={handleProfileSave}>
                  <div className="form-group">
                    <label className="form-label" htmlFor="prof-name">
                      Nom complet
                    </label>
                    <input className="form-input" id="prof-name" value={profName} onChange={e => setProfName(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="prof-email">
                      Email
                    </label>
                    <input className="form-input" type="email" id="prof-email" value={profile.email} readOnly />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="prof-phone">
                      Téléphone / WhatsApp
                    </label>
                    <input className="form-input" type="tel" id="prof-phone" value={profPhone} onChange={e => setProfPhone(e.target.value)} />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    <i className="fa-regular fa-floppy-disk" /> Enregistrer
                  </button>
                </form>
              </div>

              <div className="card" style={{ padding: 24, maxWidth: 560, marginTop: 20 }}>
                <h3 style={{ marginTop: 0, fontWeight: 700 }}>
                  <i className="fa-solid fa-key" style={{ color: 'var(--primary)' }} /> Changer mon mot de passe
                </h3>
                <form onSubmit={handlePasswordSave}>
                  <div className="form-group">
                    <label className="form-label" htmlFor="pw-current">
                      Mot de passe actuel
                    </label>
                    <input
                      className="form-input"
                      type="password"
                      id="pw-current"
                      required
                      autoComplete="current-password"
                      value={pwCurrent}
                      onChange={e => setPwCurrent(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="pw-next">
                      Nouveau mot de passe
                    </label>
                    <input
                      className="form-input"
                      type="password"
                      id="pw-next"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={pwNext}
                      onChange={e => setPwNext(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn btn-outline">
                    <i className="fa-solid fa-key" /> Mettre à jour
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      </main>
    </Layout>
  );
}

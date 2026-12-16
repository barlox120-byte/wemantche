import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip
} from 'chart.js';
import { Layout, ProductCard } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { API, fmtPrice, Store } from '../lib/api';
import { Auth, sendContactNotificationEmail } from '../lib/auth';
import { applySeoMeta } from '../lib/seo';
import { getCustomOrderStatusMeta, parseCustomOrderMeta, type CustomOrderMetadata } from '../lib/customConfig';
import { FileKit, getMaxDownloads, Notify } from '../lib/files';
import type { CustomOrder, Message, MessageReply, NotificationItem, Order, OrderFile, Product, ProductFile } from '../types';

Chart.register(BarController, BarElement, LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip);

const CUSTOM_STEPS = ['reçue', 'en analyse', 'attribuée', 'en rédaction', 'en révision', 'livrée', 'terminée'];

type ClientPanelId = 'overview' | 'orders' | 'custom' | 'favs' | 'notifs' | 'messages' | 'profile';

function statusIndicator(status: string) {
  const map: Record<string, string> = {
    payée: 'is-success',
    'paiement confirmé': 'is-success',
    'en attente': 'is-warning',
    'en attente de paiement': 'is-warning',
    remboursée: 'is-info',
    annulée: 'is-danger',
    reçue: 'is-info',
    'en analyse': 'is-warning',
    attribuée: 'is-violet',
    'en rédaction': 'is-violet',
    'en révision': 'is-warning',
    livrée: 'is-success',
    terminée: 'is-success',
    nouveau: 'is-info',
    lu: 'is-warning',
    répondu: 'is-success',
    archivé: 'is-violet'
  };
  const labelMap: Record<string, string> = {
    attribuée: 'Prise en charge',
    'en rédaction': 'Rédaction en cours',
    'en révision': 'Contrôle qualité'
  };
  return <span className={`dash-status ${map[status] || 'is-info'}`}>{labelMap[status] || status || '—'}</span>;
}

export default function EspaceClientPage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { isFav, toast } = useApp();

  const session = Auth.session();
  const localProfile = Store.get<{ name?: string; email?: string; phone?: string }>('profile', {});
  const profile = session
    ? { name: localProfile.name || session.name, email: session.email, phone: localProfile.phone || '' }
    : null;

  const [panel, setPanel] = useState<ClientPanelId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [globalQuery, setGlobalQuery] = useState('');
  const [chartRange, setChartRange] = useState<'6m' | '3m'>('6m');
  const [orderStatusFilter, setOrderStatusFilter] = useState('');

  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [myCustom, setMyCustom] = useState<CustomOrder[]>([]);
  const [myFiles, setMyFiles] = useState<OrderFile[]>([]);
  const [myNotifs, setMyNotifs] = useState<NotificationItem[]>([]);
  const [myMessages, setMyMessages] = useState<Message[]>([]);
  const [myReplies, setMyReplies] = useState<MessageReply[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [productFiles, setProductFiles] = useState<ProductFile[]>([]);
  const [maxDl, setMaxDl] = useState(3);

  // Chart refs for Overview Bento
  const activityCanvasRef = useRef<HTMLCanvasElement>(null);
  const spendAreaCanvasRef = useRef<HTMLCanvasElement>(null);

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
  const [pwConfirm, setPwConfirm] = useState('');
  const [showPwCurrent, setShowPwCurrent] = useState(false);
  const [showPwNext, setShowPwNext] = useState(false);
  const [showPwConfirm, setShowPwConfirm] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    applySeoMeta({
      title: 'Espace client — WEMANTCHE REDACTION',
      description: 'Consultez vos commandes, téléchargements et factures WEMANTCHE REDACTION.',
      canonicalPath: '/espace-client',
      noindex: true
    });
    if (Auth.isAdmin()) {
      navigate('/admin', { replace: true });
      return;
    }
    if (Auth.isWriter()) {
      navigate('/espace-redacteur', { replace: true });
      return;
    }
    if (!profile) {
      setLoading(false);
      return;
    }
    const email = profile.email.toLowerCase();

    Promise.all([
      API.list<Order>('orders', { customer_email: email, limit: 2000 }),
      API.list<CustomOrder>('custom_orders', { customer_email: email, limit: 2000 }),
      API.list<Product>('products', { omit: 'description,extra_info,gallery', limit: 2000 }),
      API.list<OrderFile>('order_files', { omit: 'file_data', limit: 2000 }),
      API.list<ProductFile>('product_files', { omit: 'file_data', limit: 2000 }),
      getMaxDownloads(),
      Notify.listFor(profile.email),
      API.list<Message>('messages', { email, limit: 2000 }),
      API.list<MessageReply>('message_replies', { limit: 2000 })
    ])
      .then(([ordRes, custRes, prodRes, filesRes, prodFilesRes, maxLimit, notifs, msgRes, repRes]) => {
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
        setProductFiles((prodFilesRes.data || []).filter(f => !f.deleted));
        setMaxDl(maxLimit);
        setMyNotifs(notifs);
        setMyMessages(msgs);
        setMyReplies(reps);
      })
      .catch(() => toast('Erreur de chargement de vos données.', 'error'))
      .finally(() => setLoading(false));
  }, []);

  const monthlySeries = useMemo(() => {
    const monthsCount = chartRange === '3m' ? 4 : 6;
    const labels: string[] = [];
    const counts: number[] = [];
    const amounts: number[] = [];

    const now = new Date();
    for (let i = monthsCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      labels.push(d.toLocaleDateString('fr-FR', { month: 'short' }));
      const monthOrders = myOrders.filter(o => {
        if (!o.created_at) return false;
        const od = new Date(o.created_at);
        return od.getMonth() === d.getMonth() && od.getFullYear() === d.getFullYear();
      });
      const monthCustom = myCustom.filter(c => {
        if (!c.created_at) return false;
        const cd = new Date(c.created_at);
        return cd.getMonth() === d.getMonth() && cd.getFullYear() === d.getFullYear();
      });
      counts.push(monthOrders.length + monthCustom.length);
      amounts.push(
        monthOrders.reduce((s, o) => s + (o.total || 0), 0) +
          monthCustom.reduce((s, c) => s + (c.estimated_price || 0), 0)
      );
    }

    return {
      labels,
      counts,
      amounts,
      hasActivity: counts.some(v => v > 0),
      hasAmounts: amounts.some(v => v > 0)
    };
  }, [myOrders, myCustom, chartRange]);

  // Overview charts (Pill bar chart + Smooth area sparkline when populated)
  useEffect(() => {
    if (!profile || loading || panel !== 'overview') return;

    Chart.defaults.color = '#64748b';
    Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";

    const charts: Chart[] = [];

    if (monthlySeries.hasActivity && activityCanvasRef.current) {
      const maxCount = Math.max(...monthlySeries.counts, 1);
      const barColors = monthlySeries.counts.map(v => (v === maxCount && v > 0 ? '#1d4ed8' : '#689df8'));
      charts.push(
        new Chart(activityCanvasRef.current, {
          type: 'bar',
          data: {
            labels: monthlySeries.labels,
            datasets: [
              {
                label: 'Commandes & Projets',
                data: monthlySeries.counts,
                backgroundColor: barColors,
                borderRadius: 999,
                borderSkipped: false,
                barPercentage: 0.62
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              y: {
                beginAtZero: true,
                ticks: { precision: 0 },
                border: { display: false },
                grid: { color: 'rgba(15,23,42,.06)' }
              },
              x: {
                border: { display: false },
                grid: { display: false }
              }
            }
          }
        })
      );
    }

    if (monthlySeries.hasAmounts && spendAreaCanvasRef.current) {
      const ctx = spendAreaCanvasRef.current.getContext('2d');
      let areaFill: CanvasGradient | string = 'rgba(37, 99, 235, 0.22)';
      if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 0, 150);
        grad.addColorStop(0, 'rgba(37, 99, 235, 0.34)');
        grad.addColorStop(1, 'rgba(37, 99, 235, 0.01)');
        areaFill = grad;
      }
      charts.push(
        new Chart(spendAreaCanvasRef.current, {
          type: 'line',
          data: {
            labels: monthlySeries.labels,
            datasets: [
              {
                label: 'Montant (FCFA)',
                data: monthlySeries.amounts,
                borderColor: '#2563eb',
                borderWidth: 2.5,
                backgroundColor: areaFill,
                fill: true,
                tension: 0.44,
                pointRadius: 3,
                pointBackgroundColor: '#2563eb'
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              y: { display: false, beginAtZero: true },
              x: { display: false }
            }
          }
        })
      );
    }

    return () => {
      charts.forEach(c => c.destroy());
    };
  }, [profile, loading, panel, monthlySeries]);

  const spent = myOrders.filter(o => o.status === 'payée').reduce((s, o) => s + (o.total || 0), 0);
  const docsCount = myOrders
    .filter(o => o.status === 'payée')
    .reduce(
      (s, o) =>
        s +
        (o.items || []).reduce((n, it) => {
          try {
            return n + JSON.parse(it).qty;
          } catch {
            return n;
          }
        }, 0),
      0
    );

  const qLower = globalQuery.trim().toLowerCase();

  const filteredOverviewOrders = useMemo(
    () =>
      myOrders.filter(o => {
        if (orderStatusFilter && o.status !== orderStatusFilter) return false;
        if (!qLower) return true;
        return (o.order_number || '').toLowerCase().includes(qLower) || (o.payment_method || '').toLowerCase().includes(qLower);
      }),
    [myOrders, qLower, orderStatusFilter]
  );

  const filteredOrders = useMemo(
    () =>
      qLower
        ? myOrders.filter(
            o =>
              (o.order_number || '').toLowerCase().includes(qLower) ||
              (o.status || '').toLowerCase().includes(qLower) ||
              (o.items || []).some(it => it.toLowerCase().includes(qLower))
          )
        : myOrders,
    [myOrders, qLower]
  );

  const filteredCustom = useMemo(
    () =>
      qLower
        ? myCustom.filter(
            o =>
              (o.order_number || '').toLowerCase().includes(qLower) ||
              (o.doc_type || '').toLowerCase().includes(qLower) ||
              (o.subject || '').toLowerCase().includes(qLower)
          )
        : myCustom,
    [myCustom, qLower]
  );

  const favProducts = useMemo(() => {
    const base = products.filter(p => isFav(p.id));
    if (!qLower) return base;
    return base.filter(p => (p.title || '').toLowerCase().includes(qLower) || (p.type || '').toLowerCase().includes(qLower));
  }, [products, isFav, qLower]);

  const filteredNotifs = useMemo(
    () =>
      qLower
        ? myNotifs.filter(n => (n.title || '').toLowerCase().includes(qLower) || (n.message || '').toLowerCase().includes(qLower))
        : myNotifs,
    [myNotifs, qLower]
  );

  const filteredMessages = useMemo(
    () =>
      qLower
        ? myMessages.filter(m => (m.subject || '').toLowerCase().includes(qLower) || (m.message || '').toLowerCase().includes(qLower))
        : myMessages,
    [myMessages, qLower]
  );

  const unreadNotifs = myNotifs.filter(n => !n.read).length;

  if (!profile) {
    return (
      <Layout>
        <div className="dash-shell" style={{ background: 'var(--bg)', minHeight: 'calc(100vh - 200px)' }}>
          <div className="dash-container" style={{ maxWidth: 520, paddingTop: 40, paddingBottom: 56 }}>
            <div className="dash-card" style={{ textAlign: 'center', padding: '36px 26px' }}>
              <span className="dash-kpi-ico" style={{ width: 56, height: 56, margin: '0 auto 14px', fontSize: '1.35rem', borderRadius: 14 }}>
                <i className="fa-solid fa-lock" />
              </span>
              <h1 style={{ fontSize: '1.35rem', margin: '0 0 8px', fontWeight: 800, color: '#0f172a' }}>
                Connexion requise
              </h1>
              <p style={{ color: '#64748b', fontSize: '.92rem', margin: '0 0 20px' }}>
                Connectez-vous ou créez un compte pour accéder à vos commandes, livrables sur mesure et favoris.
              </p>
              <Link to="/connexion" className="btn btn-primary btn-block">
                <i className="fa-solid fa-right-to-bracket" /> Se connecter / Créer un compte
              </Link>
            </div>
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
      const fullFile = f.file_data ? f : await API.get<OrderFile>('order_files', f.id);
      if (!fullFile?.file_data) {
        toast('Fichier introuvable sur le serveur.', 'error');
        return;
      }
      const used = (f.downloads_used || 0) + 1;
      await API.update('order_files', f.id, { downloads_used: used });
      setMyFiles(prev => prev.map(x => (x.id === f.id ? { ...x, downloads_used: used } : x)));
      FileKit.download(fullFile.file_data, fullFile.file_name || f.file_name);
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

  const handleDownloadCatalogItem = async (it: { id?: string; title?: string }) => {
    const matchedProd =
      (it.id ? products.find(p => p.id === it.id) : undefined) ||
      products.find(p => p.title === it.title);
    const prodId = it.id || matchedProd?.id;
    let attached: ProductFile[] = [];
    if (prodId) {
      const cachedHasData = productFiles.some(f => f.product_id === prodId && !!f.file_data);
      if (cachedHasData) {
        attached = productFiles
          .filter(f => f.product_id === prodId && !!f.file_data)
          .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      } else {
        try {
          const pfRes = await API.list<ProductFile>('product_files', { product_id: prodId, limit: 100 });
          attached = (pfRes.data || [])
            .filter(f => !f.deleted && f.product_id === prodId && !!f.file_data)
            .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
        } catch {
          toast('Erreur lors de la récupération du document.', 'error');
          return;
        }
      }
    }

    if (!attached.length) {
      toast('Le fichier source de ce document est en cours de mise en ligne par notre équipe.', 'info');
      return;
    }

    attached.forEach(f => FileKit.download(f.file_data, f.file_name || `${it.title || 'document'}.pdf`));
    toast(`Téléchargement de « ${String(it.title || 'Document').slice(0, 36)} » lancé.`);

    if (prodId && matchedProd) {
      API.get<Product>('products', prodId)
        .then(fresh => {
          const nextDownloads = (fresh.downloads || 0) + 1;
          return API.update('products', prodId, { downloads: nextDownloads }).then(() =>
            setProducts(prev => prev.map(p => (p.id === prodId ? { ...p, downloads: nextDownloads } : p)))
          );
        })
        .catch(() => {});
    }
    const s = Auth.session();
    if (s) {
      Notify.send(
        'admin@wemantche.com',
        'Téléchargement catalogue client',
        `${s.name || s.email} a téléchargé « ${it.title || 'document'} ».`,
        '/admin'
      );
      API.get('users', s.userId)
        .then(u => API.update('users', s.userId, { downloads_count: (u.downloads_count || 0) + 1 }))
        .catch(() => {});
    }
  };

  const handleDownloadClientRefFile = async (f: OrderFile) => {
    try {
      const fullFile = f.file_data ? f : await API.get<OrderFile>('order_files', f.id);
      if (!fullFile?.file_data) {
        toast('Fichier introuvable sur le serveur.', 'error');
        return;
      }
      FileKit.download(fullFile.file_data, fullFile.file_name || f.file_name);
    } catch {
      toast('Erreur lors de la récupération du fichier.', 'error');
    }
  };

  const renderClientReferenceFiles = (order: CustomOrder, parsedMeta: CustomOrderMetadata | null) => {
    const dbRefs = myFiles
      .filter(f => f.order_id === order.id && f.order_kind === 'custom_ref')
      .sort((a, b) => (b.uploaded_at || 0) - (a.uploaded_at || 0));
    const fallbackRefs = dbRefs.length === 0 ? parsedMeta?.referenceFiles || [] : [];
    if (!dbRefs.length && !fallbackRefs.length) return null;

    return (
      <div style={{ marginTop: 10 }}>
        <div style={{ fontSize: '.8rem', fontWeight: 700, color: '#334155', marginBottom: 6 }}>
          <i className="fa-solid fa-paperclip" style={{ color: 'var(--primary)' }} /> Vos fichiers de référence envoyés
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          {dbRefs.map(f => (
            <div
              key={f.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: '6px 10px',
                fontSize: '.82rem'
              }}
            >
              <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} style={{ color: 'var(--primary)' }} />
              <span style={{ flex: 1, fontWeight: 600, wordBreak: 'break-all' }}>{f.file_name}</span>
              <small style={{ color: '#64748b' }}>{FileKit.fmtSize(f.file_size || 0)}</small>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ padding: '4px 9px', fontSize: '.76rem' }}
                onClick={() => handleDownloadClientRefFile(f)}
              >
                <i className="fa-solid fa-download" /> Ouvrir
              </button>
            </div>
          ))}
          {fallbackRefs.map((f, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: '6px 10px',
                fontSize: '.82rem'
              }}
            >
              <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} style={{ color: 'var(--primary)' }} />
              <span style={{ flex: 1, fontWeight: 600, wordBreak: 'break-all' }}>{f.file_name}</span>
              <small style={{ color: '#64748b' }}>{FileKit.fmtSize(f.file_size || 0)}</small>
              {f.file_data && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ padding: '4px 9px', fontSize: '.76rem' }}
                  onClick={() => FileKit.download(f.file_data, f.file_name)}
                >
                  <i className="fa-solid fa-download" /> Ouvrir
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderDeliveredFiles = (order: Order | CustomOrder) => {
    const files = myFiles
      .filter(f => f.order_id === order.id && f.order_kind !== 'custom_ref')
      .sort((a, b) => (b.uploaded_at || 0) - (a.uploaded_at || 0));
    if (!files.length) return null;
    const limit = maxDlFor(order);
    return (
      <div style={{ borderTop: '1px solid #bfdbfe', marginTop: 14, paddingTop: 14 }}>
        <div style={{ fontSize: '.86rem', fontWeight: 700, color: '#0f172a', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 7 }}>
          <i className="fa-solid fa-file-arrow-down" style={{ color: '#2563eb' }} /> Documents livrés
        </div>
        {files.map(f => {
          const remaining = Math.max(0, limit - (f.downloads_used || 0));
          return (
            <div key={f.id} className="dash-feed-row" style={{ flexWrap: 'wrap' }}>
              <span className="dash-feed-ico">
                <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} />
              </span>
              <div style={{ flex: 1, minWidth: 180 }}>
                <strong style={{ display: 'block', fontSize: '.88rem', wordBreak: 'break-all' }}>{f.file_name}</strong>
                <small style={{ color: '#64748b', fontSize: '.78rem' }}>
                  {FileKit.labelFor(f.file_ext)} · {FileKit.fmtSize(f.file_size || 0)} · déposé le{' '}
                  {f.uploaded_at ? new Date(f.uploaded_at).toLocaleDateString('fr-FR') : '—'}
                </small>
              </div>
              <span className={`dash-status ${remaining > 0 ? 'is-info' : 'is-danger'}`} title={`Limite : ${limit} téléchargement(s)`}>
                {remaining > 0 ? `${remaining} / ${limit} restant(s)` : 'Limite atteinte'}
              </span>
              <button
                type="button"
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

  const handleMarkAllNotifsRead = async () => {
    const unread = myNotifs.filter(n => !n.read);
    if (!unread.length) return;
    await Promise.all(unread.map(n => Notify.markRead(n.id).catch(() => {})));
    setMyNotifs(prev => prev.map(n => ({ ...n, read: true })));
    toast('Toutes vos notifications ont été marquées comme lues.');
  };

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
      void sendContactNotificationEmail({
        name: profile.name || profile.email,
        email: profile.email,
        subject: msgSubject.trim(),
        message: msgBody.trim(),
        source: 'espace_client',
      });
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
      void sendContactNotificationEmail({
        name: s.name || msg.name || s.email,
        email: s.email,
        subject: `Réponse support : ${msg.subject || 'Votre demande'}`,
        message: body,
        source: 'espace_client',
      });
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
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erreur';
      toast(message, 'error');
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwNext.length < 6) {
      toast('Le nouveau mot de passe doit contenir au moins 6 caractères.', 'error');
      return;
    }
    if (pwNext !== pwConfirm) {
      toast('La confirmation ne correspond pas au nouveau mot de passe.', 'error');
      return;
    }
    setPwBusy(true);
    try {
      const res = await Auth.changePassword(pwCurrent, pwNext);
      toast(
        res.emailSent
          ? 'Mot de passe mis à jour. Un email de confirmation vous a été envoyé.'
          : 'Mot de passe mis à jour.'
      );
      setPwCurrent('');
      setPwNext('');
      setPwConfirm('');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erreur';
      toast(message, 'error');
    } finally {
      setPwBusy(false);
    }
  };

  const handleLogout = () => {
    Auth.logout();
    Store.set('profile', {});
    toast('Vous êtes déconnecté(e).', 'info');
    setTimeout(() => navigate('/connexion'), 400);
  };

  const navGroups: {
    group: string;
    items: { id: ClientPanelId; icon: string; label: string; badge?: number }[];
  }[] = [
    {
      group: 'Mon espace',
      items: [
        { id: 'overview', icon: 'fa-solid fa-gauge', label: "Vue d'ensemble" },
        { id: 'orders', icon: 'fa-solid fa-bag-shopping', label: 'Mes commandes' },
        { id: 'custom', icon: 'fa-solid fa-wand-magic-sparkles', label: 'Sur mesure' },
        { id: 'favs', icon: 'fa-regular fa-heart', label: 'Mes favoris' }
      ]
    },
    {
      group: 'Compte & Support',
      items: [
        { id: 'notifs', icon: 'fa-regular fa-bell', label: 'Notifications', badge: unreadNotifs },
        { id: 'messages', icon: 'fa-regular fa-envelope', label: 'Support' },
        { id: 'profile', icon: 'fa-regular fa-id-badge', label: 'Mon profil' }
      ]
    }
  ];

  const allNavItems = navGroups.flatMap(g => g.items);
  const activeNavItem = allNavItems.find(x => x.id === panel) || allNavItems[0];

  const panelSubtitles: Record<ClientPanelId, string> = {
    overview: 'Suivez vos achats, vos demandes sur mesure et vos documents disponibles.',
    orders: 'Retrouvez vos factures et téléchargez vos documents catalogue.',
    custom: "Suivez l'avancement étape par étape de vos rédactions personnalisées.",
    favs: 'Accédez rapidement aux modèles que vous avez mis de côté.',
    notifs: 'Restez informé(e) des livraisons, messages et mises à jour de statut.',
    messages: 'Échangez directement avec notre équipe éditoriale et support.',
    profile: 'Mettez à jour vos coordonnées et la sécurité de votre compte.'
  };

  const selectPanel = (id: ClientPanelId) => {
    setPanel(id);
    setMobileNavOpen(false);
  };

  const renderSidebarNav = () => (
    <>
      {navGroups.map(group => (
        <div key={group.group} className="dash-nav-group">
          <div className="dash-nav-group-title">{group.group}</div>
          {group.items.map(item => (
            <button
              key={item.id}
              type="button"
              className={`dash-nav-btn ${panel === item.id ? 'is-active' : ''}`}
              onClick={() => selectPanel(item.id)}
            >
              <i className={item.icon} />
              <span>{item.label}</span>
              {item.badge ? <span className="dash-nav-count">{item.badge}</span> : null}
            </button>
          ))}
        </div>
      ))}
      <div className="dash-nav-group" style={{ marginTop: 'auto' }}>
        <Link to="/catalogue" className="dash-nav-btn">
          <i className="fa-solid fa-book-open" />
          <span>Catalogue</span>
        </Link>
        <Link to="/" className="dash-nav-btn">
          <i className="fa-solid fa-arrow-up-right-from-square" />
          <span>Retour au site</span>
        </Link>
        <button type="button" className="dash-nav-btn is-danger" onClick={handleLogout}>
          <i className="fa-solid fa-right-from-bracket" />
          <span>Se déconnecter</span>
        </button>
      </div>
    </>
  );

  const initials = (profName || profile.name || profile.email || 'CL')
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="dash-shell">
      <div className="dash-container">
        {/* Mobile / Tablet Cobalt Header */}
        <div className="dash-mobile-header">
          <div className="dash-mobile-header-left">
            <button
              type="button"
              className="dash-menu-trigger"
              aria-label="Ouvrir le menu de l'espace client"
              onClick={() => setMobileNavOpen(true)}
            >
              <i className="fa-solid fa-bars" />
              {unreadNotifs > 0 && <span className="dash-menu-dot" aria-hidden="true" />}
            </button>
            <Link to="/" className="dash-brand-link">
              <span className="dash-brand-mark">
                <img src="/assets/aistudio/logo_804242b8.jpg" alt="Logo WEMANTCHE REDACTION" decoding="async" />
              </span>
              <span>WEMANTCHE</span>
            </Link>
          </div>
          <button
            type="button"
            className="dash-menu-trigger"
            aria-label="Se déconnecter"
            onClick={handleLogout}
          >
            <i className="fa-solid fa-right-from-bracket" />
          </button>
        </div>

        {/* Mobile Slide-over Drawer */}
        {mobileNavOpen && (
          <div
            className="dash-drawer-backdrop"
            onClick={e => {
              if (e.target === e.currentTarget) setMobileNavOpen(false);
            }}
          >
            <aside className="dash-drawer" aria-label="Menu mobile espace client">
              <div className="dash-drawer-head">
                <strong>Mon espace</strong>
                <button
                  type="button"
                  className="dash-drawer-close"
                  aria-label="Fermer le menu"
                  onClick={() => setMobileNavOpen(false)}
                >
                  <i className="fa-solid fa-xmark" />
                </button>
              </div>
              {renderSidebarNav()}
            </aside>
          </div>
        )}

        <main className="dash-workspace">
          <aside className="dash-sidebar-desktop" aria-label="Menu du compte">
            <div className="dash-brand-row">
              <Link to="/" className="dash-brand-link">
                <span className="dash-brand-mark">
                  <img src="/assets/aistudio/logo_804242b8.jpg" alt="Logo WEMANTCHE REDACTION" decoding="async" />
                </span>
                <span>WEMANTCHE</span>
              </Link>
            </div>
            {renderSidebarNav()}
          </aside>

          <section className="dash-content">
            {/* Integrated Top Utility Bar */}
            <div className="dash-canvas-bar">
              <div className="dash-canvas-search">
                <i className="fa-solid fa-magnifying-glass" />
                <input
                  type="search"
                  placeholder="Rechercher une commande, un projet ou un document…"
                  aria-label="Rechercher dans mon espace"
                  value={globalQuery}
                  onChange={e => setGlobalQuery(e.target.value)}
                />
                {globalQuery && (
                  <button
                    type="button"
                    className="dash-search-clear"
                    aria-label="Effacer la recherche"
                    onClick={() => setGlobalQuery('')}
                  >
                    <i className="fa-solid fa-xmark" />
                  </button>
                )}
              </div>

              <div className="dash-canvas-actions">
                <button
                  type="button"
                  className="dash-icon-circle"
                  aria-label="Notifications"
                  title="Notifications"
                  onClick={() => selectPanel('notifs')}
                >
                  <i className="fa-regular fa-bell" />
                  {unreadNotifs > 0 && <span className="dash-menu-dot" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  className="dash-icon-circle"
                  aria-label="Support"
                  title="Support"
                  onClick={() => selectPanel('messages')}
                >
                  <i className="fa-regular fa-envelope" />
                </button>
                <button
                  type="button"
                  className="dash-user-chip"
                  style={{ border: '1px solid #e2e8f0', cursor: 'pointer' }}
                  onClick={() => selectPanel('profile')}
                  title="Accéder à mon profil"
                >
                  <span className="dash-user-avatar" aria-hidden="true">
                    {initials}
                  </span>
                  <div className="dash-user-meta">
                    <strong>{profName || profile.name || profile.email}</strong>
                    <span>{profile.email}</span>
                  </div>
                </button>
              </div>
            </div>

            {/* Page Title & Primary Action */}
            <header className="dash-page-head">
              <div>
                <h1>{activeNavItem.label}</h1>
                <p className="dash-topbar-sub">{panelSubtitles[panel]}</p>
              </div>

              <div className="dash-page-actions">
                <Link to="/commande-sur-mesure" className="dash-cta-btn">
                  <i className="fa-solid fa-wand-magic-sparkles" /> Nouvelle demande
                </Link>
              </div>
            </header>

            {/* Mobile Quick Tabs */}
            <div className="dash-mobile-bar" role="tablist" aria-label="Sections de l'espace client">
              {allNavItems.map(item => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={panel === item.id}
                  className={`dash-mobile-tab ${panel === item.id ? 'is-active' : ''}`}
                  onClick={() => selectPanel(item.id)}
                >
                  <i className={item.icon} />
                  <span>{item.label}</span>
                  {item.badge ? <span className="dash-nav-count">{item.badge}</span> : null}
                </button>
              ))}
            </div>

            {loading ? (
              <>
                <div className="dash-kpi-grid-4">
                  {[0, 1, 2, 3].map(i => (
                    <div key={i} className={`dash-kpi-card ${i === 0 ? 'is-hero' : ''}`}>
                      <div className="dash-skeleton" style={{ width: '55%', height: 14, opacity: i === 0 ? 0.25 : 1 }} />
                      <div className="dash-skeleton" style={{ width: '40%', height: 28, opacity: i === 0 ? 0.25 : 1 }} />
                      <div className="dash-skeleton" style={{ width: '70%', height: 12, opacity: i === 0 ? 0.2 : 1 }} />
                    </div>
                  ))}
                </div>
                <div className="dash-bento-row">
                  <div className="dash-card" style={{ minHeight: 260 }}>
                    <div className="dash-skeleton" style={{ width: '45%', height: 18, marginBottom: 16 }} />
                    <div className="dash-skeleton" style={{ width: '100%', height: 190 }} />
                  </div>
                  <div className="dash-card" style={{ minHeight: 260 }}>
                    <div className="dash-skeleton" style={{ width: '55%', height: 18, marginBottom: 16 }} />
                    <div className="dash-skeleton" style={{ width: '100%', height: 190 }} />
                  </div>
                  <div className="dash-card" style={{ minHeight: 260 }}>
                    <div className="dash-skeleton" style={{ width: '60%', height: 18, marginBottom: 16 }} />
                    <div className="dash-skeleton" style={{ width: '100%', height: 80, marginBottom: 12 }} />
                    <div className="dash-skeleton" style={{ width: '100%', height: 80 }} />
                  </div>
                </div>
              </>
            ) : (
                <motion.div
                  key={panel}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
                >
                  {/* VUE D'ENSEMBLE */}
                  {panel === 'overview' && (
                    <>
                      <div className="dash-kpi-grid-4">
                        <button type="button" className="dash-kpi-card is-hero" onClick={() => selectPanel('orders')}>
                          <div className="dash-kpi-head">
                            <span className="dash-kpi-label">Commandes</span>
                            <span className="dash-kpi-ico">
                              <i className="fa-solid fa-bag-shopping" />
                            </span>
                          </div>
                          <div className="dash-kpi-val">{myOrders.length}</div>
                          <div className="dash-kpi-sub">Achats au catalogue</div>
                        </button>

                        <button type="button" className="dash-kpi-card" onClick={() => selectPanel('orders')}>
                          <div className="dash-kpi-head">
                            <span className="dash-kpi-label">Documents achetés</span>
                            <span className="dash-kpi-ico">
                              <i className="fa-solid fa-download" />
                            </span>
                          </div>
                          <div className="dash-kpi-val">{docsCount}</div>
                          <div className="dash-kpi-sub">Prêts à télécharger</div>
                        </button>

                        <button type="button" className="dash-kpi-card" onClick={() => selectPanel('custom')}>
                          <div className="dash-kpi-head">
                            <span className="dash-kpi-label">Sur mesure</span>
                            <span className="dash-kpi-ico">
                              <i className="fa-solid fa-wand-magic-sparkles" />
                            </span>
                          </div>
                          <div className="dash-kpi-val">{myCustom.length}</div>
                          <div className="dash-kpi-sub">Projets personnalisés</div>
                        </button>

                        <button type="button" className="dash-kpi-card" onClick={() => selectPanel('orders')}>
                          <div className="dash-kpi-head">
                            <span className="dash-kpi-label">Total dépensé</span>
                            <span className="dash-kpi-ico">
                              <i className="fa-solid fa-coins" />
                            </span>
                          </div>
                          <div className="dash-kpi-val">{fmtPrice(spent)}</div>
                          <div className="dash-kpi-sub">Commandes réglées</div>
                        </button>
                      </div>

                      {/* 3-Column Bento Row: Activity Pill Bars + Spending Area + Projects/Notifications Stack */}
                      <div className="dash-bento-row">
                        <div className="dash-card">
                          <div className="dash-card-head">
                            <div>
                              <h3>Activité mensuelle</h3>
                              <p className="dash-card-sub">Commandes &amp; projets sur mesure</p>
                            </div>
                            <div className="dash-seg" role="group" aria-label="Période du graphique">
                              <button
                                type="button"
                                className={`dash-seg-btn ${chartRange === '3m' ? 'is-active' : ''}`}
                                onClick={() => setChartRange('3m')}
                              >
                                4 mois
                              </button>
                              <button
                                type="button"
                                className={`dash-seg-btn ${chartRange === '6m' ? 'is-active' : ''}`}
                                onClick={() => setChartRange('6m')}
                              >
                                6 mois
                              </button>
                            </div>
                          </div>
                          <div className="dash-chart-box">
                            {monthlySeries.hasActivity ? (
                              <canvas ref={activityCanvasRef} />
                            ) : (
                              <div className="dash-chart-empty">
                                <div className="dash-chart-bars-ghost" aria-hidden="true">
                                  <span style={{ height: 28 }} />
                                  <span style={{ height: 42 }} />
                                  <span style={{ height: 60 }} />
                                  <span style={{ height: 34 }} />
                                  <span style={{ height: 48 }} />
                                  <span style={{ height: 24 }} />
                                </div>
                                <p>Aucune activité sur cette période. Vos prochaines commandes apparaîtront ici.</p>
                                <Link to="/catalogue" className="dash-link-btn">
                                  Explorer le catalogue <i className="fa-solid fa-chevron-right" />
                                </Link>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="dash-card">
                          <div className="dash-card-head">
                            <div>
                              <h3>Budget investi</h3>
                              <p className="dash-card-sub">
                                Historique réglé · {chartRange === '3m' ? '4 mois' : '6 mois'}
                              </p>
                            </div>
                          </div>
                          <div className="dash-metric-big">
                            <span>{fmtPrice(spent)}</span>
                            <span className="dash-metric-note">
                              · {myFiles.filter(f => f.order_kind !== 'custom_ref').length} livrable(s)
                            </span>
                          </div>
                          <div className="dash-chart-box" style={{ height: 170 }}>
                            {monthlySeries.hasAmounts ? (
                              <canvas ref={spendAreaCanvasRef} />
                            ) : (
                              <div className="dash-chart-empty">
                                <p>Le suivi de vos paiements s&apos;affichera automatiquement dès votre premier achat.</p>
                                <Link to="/commande-sur-mesure" className="dash-link-btn">
                                  Configurer un document <i className="fa-solid fa-chevron-right" />
                                </Link>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="dash-card">
                          <div className="dash-stack-section">
                            <div className="dash-stack-head">
                              <strong>Projets sur mesure</strong>
                              <button type="button" className="dash-link-btn" onClick={() => selectPanel('custom')}>
                                Voir tout <i className="fa-solid fa-chevron-right" />
                              </button>
                            </div>
                            {myCustom.slice(0, 2).length ? (
                              myCustom.slice(0, 2).map(co => (
                                <button key={co.id} type="button" className="dash-diag-item" onClick={() => selectPanel('custom')}>
                                  <span className="dash-diag-ico">
                                    <i className="fa-solid fa-file-pen" />
                                  </span>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <strong
                                      style={{
                                        display: 'block',
                                        fontSize: '.84rem',
                                        color: '#0f172a',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis'
                                      }}
                                    >
                                      {co.doc_type} · {co.order_number}
                                    </strong>
                                    <span style={{ fontSize: '.74rem', color: '#64748b' }}>
                                      {getCustomOrderStatusMeta(co.status).clientLabel}
                                    </span>
                                  </div>
                                  <i className="fa-solid fa-chevron-right" style={{ fontSize: '.74rem', color: '#94a3b8' }} />
                                </button>
                              ))
                            ) : (
                              <p style={{ color: '#64748b', fontSize: '.82rem', margin: 0 }}>Aucun projet sur mesure en cours.</p>
                            )}
                          </div>

                          <div className="dash-stack-section">
                            <div className="dash-stack-head">
                              <strong>Notifications</strong>
                              <button type="button" className="dash-link-btn" onClick={() => selectPanel('notifs')}>
                                Voir tout <i className="fa-solid fa-chevron-right" />
                              </button>
                            </div>
                            {myNotifs.slice(0, 2).length ? (
                              myNotifs.slice(0, 2).map(n => (
                                <button key={n.id} type="button" className="dash-diag-item" onClick={() => selectPanel('notifs')}>
                                  <span className="dash-diag-ico">
                                    <i className="fa-regular fa-bell" />
                                  </span>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <strong
                                      style={{
                                        display: 'block',
                                        fontSize: '.83rem',
                                        color: '#0f172a',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis'
                                      }}
                                    >
                                      {n.title}
                                    </strong>
                                    <span style={{ fontSize: '.73rem', color: '#64748b' }}>
                                      {n.created_ts ? new Date(n.created_ts).toLocaleDateString('fr-FR') : 'Récent'}
                                    </span>
                                  </div>
                                  <span className={`dash-status ${n.read ? 'is-success' : 'is-warning'}`}>
                                    {n.read ? 'Lu' : 'Nouveau'}
                                  </span>
                                </button>
                              ))
                            ) : (
                              <p style={{ color: '#64748b', fontSize: '.82rem', margin: 0 }}>Aucune notification récente.</p>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Dernières commandes */}
                      <div className="dash-card">
                        <div className="dash-card-head">
                          <div>
                            <h3>Dernières commandes</h3>
                            <p className="dash-card-sub">Historique récent de vos achats au catalogue</p>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <select
                              className="form-select dash-filter-select"
                              aria-label="Filtrer par statut"
                              value={orderStatusFilter}
                              onChange={e => setOrderStatusFilter(e.target.value)}
                            >
                              <option value="">Tous statuts</option>
                              <option value="payée">Payée</option>
                              <option value="en attente">En attente</option>
                              <option value="annulée">Annulée</option>
                            </select>
                            <button type="button" className="dash-cta-btn" onClick={() => selectPanel('orders')}>
                              <i className="fa-solid fa-bag-shopping" /> Voir tout
                            </button>
                          </div>
                        </div>

                        {!filteredOverviewOrders.length ? (
                          <div className="dash-empty">
                            <span className="dash-empty-ico" aria-hidden="true">
                              <i className="fa-regular fa-folder-open" />
                            </span>
                            <p>{qLower || orderStatusFilter ? 'Aucune commande ne correspond à votre recherche.' : 'Aucune commande pour le moment.'}</p>
                            <Link to="/catalogue" className="btn btn-primary btn-sm">
                              Parcourir le catalogue
                            </Link>
                          </div>
                        ) : (
                          <div className="dash-row-list">
                            {filteredOverviewOrders.slice(0, 5).map(o => (
                              <div key={o.id} className="dash-row-item">
                                <div className="dash-row-main">
                                  <span className="dash-feed-ico">
                                    <i className="fa-solid fa-bag-shopping" />
                                  </span>
                                  <div style={{ minWidth: 0 }}>
                                    <strong style={{ display: 'block', fontSize: '.9rem', color: '#0f172a' }}>{o.order_number}</strong>
                                    <small style={{ color: '#64748b', fontSize: '.78rem' }}>{o.payment_method || 'Paiement standard'}</small>
                                  </div>
                                </div>

                                <div className="dash-row-meta">
                                  <span>
                                    <i className="fa-regular fa-calendar" style={{ marginRight: 5, color: '#94a3b8' }} />
                                    {o.created_at ? new Date(o.created_at).toLocaleDateString('fr-FR') : '—'}
                                  </span>
                                  <strong style={{ color: '#0f172a' }}>{fmtPrice(o.total || 0)}</strong>
                                  {statusIndicator(o.status)}
                                  <button type="button" className="btn btn-outline btn-sm" onClick={() => selectPanel('orders')}>
                                    Télécharger
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* COMMANDES */}
                  {panel === 'orders' && (
                    <div className="dash-card">
                      <div className="dash-card-head">
                        <div>
                          <h3>
                            <i className="fa-solid fa-bag-shopping" /> Mes commandes &amp; téléchargements
                          </h3>
                          <p className="dash-card-sub">{filteredOrders.length} commande(s) affichée(s)</p>
                        </div>
                      </div>
                      {!filteredOrders.length ? (
                        <div className="dash-empty">
                          <span className="dash-empty-ico" aria-hidden="true">
                            <i className="fa-regular fa-folder-open" />
                          </span>
                          <p>Aucune commande pour le moment.</p>
                          <Link to="/catalogue" className="btn btn-primary btn-sm">
                            Parcourir le catalogue
                          </Link>
                        </div>
                      ) : (
                        filteredOrders.map(o => {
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
                            <div key={o.id} className="dash-order-block">
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  flexWrap: 'wrap',
                                  gap: 10,
                                  marginBottom: 10
                                }}
                              >
                                <div>
                                  <strong style={{ fontSize: '.98rem', color: '#0f172a' }}>{o.order_number}</strong>
                                  <span style={{ color: '#64748b', fontSize: '.82rem', marginLeft: 10 }}>
                                    {o.created_at ? new Date(o.created_at).toLocaleDateString('fr-FR') : '—'}
                                  </span>
                                </div>
                                <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                                  {statusIndicator(o.status)}
                                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtPrice(o.total || 0)}</strong>
                                </span>
                              </div>
                              {items.map((it: { id?: string; title?: string; qty?: number }, idx: number) => (
                                <div
                                  key={idx}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                    gap: 10,
                                    padding: '9px 0',
                                    borderTop: '1px solid #f1f5f9',
                                    fontSize: '.89rem'
                                  }}
                                >
                                  <span style={{ flex: 1, minWidth: 180 }}>
                                    {it.title} × {it.qty}
                                  </span>
                                  {o.status === 'payée' ? (
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      onClick={() => handleDownloadCatalogItem(it)}
                                    >
                                      <i className="fa-solid fa-download" /> Télécharger
                                    </button>
                                  ) : (
                                    <span className="dash-status is-warning">En attente de paiement</span>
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
                    <div className="dash-card">
                      <div className="dash-card-head">
                        <div>
                          <h3>
                            <i className="fa-solid fa-wand-magic-sparkles" /> Suivi de mes commandes personnalisées
                          </h3>
                          <p className="dash-card-sub">Avancement éditorial et remise de vos documents</p>
                        </div>
                        <Link to="/commande-sur-mesure" className="dash-cta-btn">
                          <i className="fa-solid fa-plus" /> Nouvelle demande
                        </Link>
                      </div>
                      {!filteredCustom.length ? (
                        <div className="dash-empty">
                          <span className="dash-empty-ico" aria-hidden="true">
                            <i className="fa-solid fa-wand-magic-sparkles" />
                          </span>
                          <p>Aucune commande sur mesure pour le moment.</p>
                          <Link to="/commande-sur-mesure" className="btn btn-primary btn-sm">
                            Lancer une commande
                          </Link>
                        </div>
                      ) : (
                        filteredCustom.map(o => {
                          const normalizedStep = o.status === 'paiement confirmé' ? 'reçue' : o.status;
                          const idx = CUSTOM_STEPS.indexOf(normalizedStep);
                          const { meta, consignes, readableText } = parseCustomOrderMeta(o);
                          const statusMeta = getCustomOrderStatusMeta(o.status);
                          const displayPrice = meta?.confirmedPrice ?? o.estimated_price ?? 0;
                          return (
                            <div key={o.id} className="dash-order-block">
                              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 6 }}>
                                <strong style={{ fontSize: '.98rem', color: '#0f172a' }}>
                                  {o.order_number} — {o.doc_type}
                                </strong>
                                <span className={`dash-status ${statusMeta.badgeClass === 'b-green' ? 'is-success' : statusMeta.badgeClass === 'b-amber' ? 'is-warning' : statusMeta.badgeClass === 'b-violet' ? 'is-violet' : statusMeta.badgeClass === 'b-red' ? 'is-danger' : 'is-info'}`}>
                                  {statusMeta.clientLabel}
                                </span>
                              </div>
                              <p style={{ margin: '0 0 10px', fontSize: '.89rem', color: '#64748b' }}>
                                {o.subject}
                                {o.pages ? ` · ${o.pages} pages` : ''} · {o.deadline || 'Délai standard'}
                              </p>
                              <div className="dash-step-progress" aria-label="Étapes de réalisation">
                                {CUSTOM_STEPS.map((s, i) => (
                                  <div
                                    key={s}
                                    className={`dash-step-pill ${i < idx ? 'is-done' : i === idx ? 'is-current' : ''}`}
                                  >
                                    <i
                                      className={`fa-solid ${
                                        i < idx ? 'fa-circle-check' : i === idx ? 'fa-spinner' : 'fa-circle'
                                      }`}
                                      style={{ fontSize: '.76rem' }}
                                    />
                                    <span>{s === 'attribuée' ? 'Prise en charge' : s}</span>
                                  </div>
                                ))}
                              </div>
                              <div className="summary-line" style={{ paddingTop: 10, borderTop: '1px solid #f1f5f9', margin: 0 }}>
                                <span>
                                  {meta?.confirmedPrice !== undefined
                                    ? 'Tarif confirmé'
                                    : o.payment_status === 'payée'
                                      ? 'Tarif payé'
                                      : meta?.indicativeQuote
                                        ? 'Estimation indicative'
                                        : 'Tarif sur mesure'}
                                  {o.payment_status ? (
                                    <small style={{ marginLeft: 8, color: o.payment_status === 'payée' ? '#059669' : '#d97706', fontWeight: 700 }}>
                                      ({o.payment_status === 'payée' ? 'Payée via FedaPay' : `Paiement : ${o.payment_status}`})
                                    </small>
                                  ) : null}
                                </span>
                                <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtPrice(displayPrice)}</strong>
                              </div>

                              {(meta?.sectionsSnapshot?.length || consignes || readableText || meta?.referenceFiles?.length || myFiles.some(f => f.order_id === o.id && f.order_kind === 'custom_ref')) && (
                                <details style={{ marginTop: 10, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 12px' }}>
                                  <summary style={{ cursor: 'pointer', fontSize: '.84rem', fontWeight: 700, color: '#0f172a' }}>
                                    <i className="fa-regular fa-rectangle-list" style={{ color: 'var(--primary)', marginRight: 6 }} />
                                    Détails de ma demande &amp; pièces envoyées
                                  </summary>
                                  <div style={{ marginTop: 10, display: 'grid', gap: 10 }}>
                                    {meta?.sectionsSnapshot && meta.sectionsSnapshot.length > 0 ? (
                                      meta.sectionsSnapshot.map(sec => (
                                        <div key={sec.sectionId} style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px' }}>
                                          <div style={{ fontSize: '.78rem', fontWeight: 800, color: '#0369a1', marginBottom: 4 }}>{sec.title}</div>
                                          {sec.items.map(it => (
                                            <div key={it.fieldId} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: '.81rem', padding: '2px 0' }}>
                                              <span style={{ color: '#64748b' }}>{it.label}</span>
                                              <b style={{ color: '#0f172a', textAlign: 'right', maxWidth: '58%', wordBreak: 'break-word' }}>{it.displayValue}</b>
                                            </div>
                                          ))}
                                        </div>
                                      ))
                                    ) : readableText ? (
                                      <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '.82rem', color: '#334155', background: '#ffffff', padding: 10, borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                        {readableText}
                                      </pre>
                                    ) : null}

                                    {consignes && (
                                      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px' }}>
                                        <div style={{ fontSize: '.77rem', fontWeight: 700, color: '#475569', marginBottom: 3 }}>
                                          Consignes complémentaires
                                        </div>
                                        <div style={{ fontSize: '.82rem', color: '#0f172a', whiteSpace: 'pre-wrap' }}>{consignes}</div>
                                      </div>
                                    )}

                                    {renderClientReferenceFiles(o, meta)}
                                  </div>
                                </details>
                              )}

                              {(o.status === 'en attente de paiement' || (o.payment_status && o.payment_status !== 'payée')) && (
                                <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
                                  <button
                                    type="button"
                                    className="btn btn-accent btn-sm"
                                    onClick={async () => {
                                      try {
                                        const resp = await fetch('/api/fedapay/create-custom-transaction', {
                                          method: 'POST',
                                          headers: { 'Content-Type': 'application/json' },
                                          body: JSON.stringify({
                                            existing_order_id: o.id,
                                            payment_method: o.payment_method || 'FedaPay'
                                          })
                                        });
                                        const data = await resp.json().catch(() => null);
                                        if (resp.ok && data?.payment_url) {
                                          window.location.href = data.payment_url;
                                        } else {
                                          toast(data?.error || 'Impossible de lancer le paiement FedaPay.', 'error');
                                        }
                                      } catch {
                                        toast('Erreur réseau lors du lancement du paiement.', 'error');
                                      }
                                    }}
                                  >
                                    <i className="fa-solid fa-lock" /> Régler avec FedaPay
                                  </button>
                                </div>
                              )}
                              {renderDeliveredFiles(o)}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* FAVORIS */}
                  {panel === 'favs' && (
                    <div className="dash-card">
                      <div className="dash-card-head">
                        <div>
                          <h3>
                            <i className="fa-regular fa-heart" /> Mes documents favoris
                          </h3>
                          <p className="dash-card-sub">{favProducts.length} modèle(s) enregistré(s)</p>
                        </div>
                        <Link to="/catalogue" className="btn btn-outline btn-sm">
                          Explorer le catalogue
                        </Link>
                      </div>
                      {favProducts.length ? (
                        <div className="products-grid">
                          {favProducts.map(p => (
                            <ProductCard key={p.id} product={p} />
                          ))}
                        </div>
                      ) : (
                        <div className="dash-empty">
                          <span className="dash-empty-ico" aria-hidden="true">
                            <i className="fa-regular fa-heart" />
                          </span>
                          <p>Aucun favori. Cliquez sur le cœur d&apos;un document pour l&apos;ajouter ici.</p>
                          <Link to="/catalogue" className="btn btn-primary btn-sm">
                            Explorer le catalogue
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  {/* NOTIFICATIONS */}
                  {panel === 'notifs' && (
                    <div className="dash-card">
                      <div className="dash-card-head">
                        <div>
                          <h3>
                            <i className="fa-regular fa-bell" /> Mes notifications
                          </h3>
                          <p className="dash-card-sub">{unreadNotifs} non lue(s)</p>
                        </div>
                        {unreadNotifs > 0 && (
                          <button type="button" className="btn btn-outline btn-sm" onClick={handleMarkAllNotifsRead}>
                            <i className="fa-solid fa-check-double" /> Tout marquer lu
                          </button>
                        )}
                      </div>
                      {filteredNotifs.length ? (
                        filteredNotifs.map(n => (
                          <div key={n.id} className="dash-feed-row" style={{ alignItems: 'flex-start', opacity: n.read ? 0.68 : 1 }}>
                            <span className="dash-feed-ico">
                              <i className={`fa-solid ${n.read ? 'fa-envelope-open' : 'fa-envelope'}`} />
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <strong style={{ display: 'block', fontSize: '.91rem' }}>{n.title}</strong>
                              <p style={{ margin: '3px 0', fontSize: '.86rem', color: '#64748b' }}>{n.message}</p>
                              <small style={{ color: '#64748b', fontSize: '.76rem' }}>
                                {n.created_ts ? new Date(n.created_ts).toLocaleString('fr-FR') : ''}
                              </small>
                            </div>
                            {!n.read && (
                              <button
                                type="button"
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
                        <div className="dash-empty">
                          <span className="dash-empty-ico" aria-hidden="true">
                            <i className="fa-regular fa-bell" />
                          </span>
                          <p>Aucune notification.</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* MESSAGES */}
                  {panel === 'messages' && (
                    <>
                      <div className="dash-card">
                        <div className="dash-card-head">
                          <div>
                            <h3>
                              <i className="fa-regular fa-envelope" /> Envoyer un message au support
                            </h3>
                            <p className="dash-card-sub">Réponse sous 24 h ouvrées par un conseiller</p>
                          </div>
                        </div>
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

                      <div className="dash-card">
                        <div className="dash-card-head">
                          <div>
                            <h3>
                              <i className="fa-regular fa-comments" /> Historique de mes échanges
                            </h3>
                            <p className="dash-card-sub">{filteredMessages.length} conversation(s)</p>
                          </div>
                        </div>
                        {!filteredMessages.length ? (
                          <div className="dash-empty">
                            <span className="dash-empty-ico" aria-hidden="true">
                              <i className="fa-regular fa-comments" />
                            </span>
                            <p>Aucun échange pour le moment. Utilisez le formulaire ci-dessus pour contacter le support.</p>
                          </div>
                        ) : (
                          filteredMessages.map(m => {
                            const replies = myReplies
                              .filter(r => r.message_id === m.id)
                              .sort((a, b) => (a.created_ts || 0) - (b.created_ts || 0));
                            const archived = m.status === 'archivé';
                            const fmtD = (ts?: number) =>
                              ts
                                ? new Date(ts).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
                                : '';
                            return (
                              <div key={m.id} className="dash-order-block">
                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                    gap: 8,
                                    marginBottom: 10
                                  }}
                                >
                                  <strong style={{ fontSize: '.94rem', color: '#0f172a' }}>
                                    <i className="fa-regular fa-envelope" style={{ color: '#2563eb' }} /> {m.subject || 'Sans sujet'}
                                  </strong>
                                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                    {statusIndicator(m.status || 'nouveau')}
                                    <small style={{ color: '#64748b' }}>{fmtD(m.created_at)}</small>
                                  </span>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                  <div
                                    style={{
                                      alignSelf: 'flex-end',
                                      maxWidth: '85%',
                                      background: '#2563eb',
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
                                          background: '#f8fafc',
                                          border: '1px solid #e2e8f0',
                                          padding: '10px 14px',
                                          borderRadius: '14px 14px 14px 4px',
                                          fontSize: '.88rem'
                                        }}
                                      >
                                        <b style={{ fontSize: '.78rem', color: '#2563eb' }}>
                                          <i className="fa-solid fa-headset" /> {r.sender_name || 'Support WEMANTCHE REDACTION'}
                                        </b>
                                        <br />
                                        {r.body}
                                        <div style={{ fontSize: '.72rem', color: '#64748b', marginTop: 4 }}>{fmtD(r.created_ts)}</div>
                                      </div>
                                    ) : (
                                      <div
                                        key={r.id}
                                        style={{
                                          alignSelf: 'flex-end',
                                          maxWidth: '85%',
                                          background: '#2563eb',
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
                                  <small style={{ color: '#64748b', display: 'block', marginTop: 8 }}>
                                    <i className="fa-regular fa-clock" /> En attente de réponse de notre équipe.
                                  </small>
                                )}
                                {archived ? (
                                  <small style={{ color: '#64748b', display: 'block', marginTop: 10 }}>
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
                    </>
                  )}

                  {/* PROFIL */}
                  {panel === 'profile' && (
                    <div className="dash-split-2">
                      <div className="dash-card">
                        <div className="dash-card-head">
                          <div>
                            <h3>
                              <i className="fa-regular fa-id-badge" /> Informations personnelles
                            </h3>
                            <p className="dash-card-sub">Coordonnées utilisées pour vos livraisons</p>
                          </div>
                        </div>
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

                      <div className="dash-card">
                        <div className="dash-card-head">
                          <div>
                            <h3>
                              <i className="fa-solid fa-key" /> Sécurité du compte
                            </h3>
                            <p className="dash-card-sub">
                              Mettez à jour votre mot de passe (confirmation envoyée par email)
                            </p>
                          </div>
                        </div>
                        <form onSubmit={handlePasswordSave}>
                          <div className="form-group">
                            <label className="form-label" htmlFor="pw-current">
                              Mot de passe actuel
                            </label>
                            <div style={{ position: 'relative' }}>
                              <input
                                className="form-input"
                                type={showPwCurrent ? 'text' : 'password'}
                                id="pw-current"
                                required
                                autoComplete="current-password"
                                style={{ paddingRight: '40px' }}
                                value={pwCurrent}
                                onChange={e => setPwCurrent(e.target.value)}
                              />
                              <button
                                type="button"
                                aria-label={showPwCurrent ? 'Masquer' : 'Afficher'}
                                onClick={() => setShowPwCurrent(v => !v)}
                                style={{
                                  position: 'absolute',
                                  right: 10,
                                  top: '50%',
                                  transform: 'translateY(-50%)',
                                  background: 'none',
                                  border: 'none',
                                  color: 'var(--text-muted)',
                                  cursor: 'pointer'
                                }}
                              >
                                <i className={`fa-regular ${showPwCurrent ? 'fa-eye' : 'fa-eye-slash'}`} />
                              </button>
                            </div>
                          </div>
                          <div className="form-group">
                            <label className="form-label" htmlFor="pw-next">
                              Nouveau mot de passe
                            </label>
                            <div style={{ position: 'relative' }}>
                              <input
                                className="form-input"
                                type={showPwNext ? 'text' : 'password'}
                                id="pw-next"
                                required
                                minLength={6}
                                autoComplete="new-password"
                                placeholder="6 caractères minimum"
                                style={{ paddingRight: '40px' }}
                                value={pwNext}
                                onChange={e => setPwNext(e.target.value)}
                              />
                              <button
                                type="button"
                                aria-label={showPwNext ? 'Masquer' : 'Afficher'}
                                onClick={() => setShowPwNext(v => !v)}
                                style={{
                                  position: 'absolute',
                                  right: 10,
                                  top: '50%',
                                  transform: 'translateY(-50%)',
                                  background: 'none',
                                  border: 'none',
                                  color: 'var(--text-muted)',
                                  cursor: 'pointer'
                                }}
                              >
                                <i className={`fa-regular ${showPwNext ? 'fa-eye' : 'fa-eye-slash'}`} />
                              </button>
                            </div>
                          </div>
                          <div className="form-group">
                            <label className="form-label" htmlFor="pw-confirm">
                              Confirmer le nouveau mot de passe
                            </label>
                            <div style={{ position: 'relative' }}>
                              <input
                                className="form-input"
                                type={showPwConfirm ? 'text' : 'password'}
                                id="pw-confirm"
                                required
                                minLength={6}
                                autoComplete="new-password"
                                placeholder="Retapez le nouveau mot de passe"
                                style={{ paddingRight: '40px' }}
                                value={pwConfirm}
                                onChange={e => setPwConfirm(e.target.value)}
                              />
                              <button
                                type="button"
                                aria-label={showPwConfirm ? 'Masquer' : 'Afficher'}
                                onClick={() => setShowPwConfirm(v => !v)}
                                style={{
                                  position: 'absolute',
                                  right: 10,
                                  top: '50%',
                                  transform: 'translateY(-50%)',
                                  background: 'none',
                                  border: 'none',
                                  color: 'var(--text-muted)',
                                  cursor: 'pointer'
                                }}
                              >
                                <i className={`fa-regular ${showPwConfirm ? 'fa-eye' : 'fa-eye-slash'}`} />
                              </button>
                            </div>
                          </div>
                          <button type="submit" className="btn btn-outline" disabled={pwBusy}>
                            <i className="fa-solid fa-key" /> {pwBusy ? 'Mise à jour…' : 'Mettre à jour'}
                          </button>
                        </form>
                      </div>
                    </div>
                  )}
                </motion.div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}

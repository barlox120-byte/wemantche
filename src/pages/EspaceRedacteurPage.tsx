import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { API } from '../lib/api';
import { Auth, WriterAPI, type WriterNoteItem } from '../lib/auth';
import { getCustomOrderStatusMeta, parseCustomOrderMeta } from '../lib/customConfig';
import { FileKit } from '../lib/files';
import { applySeoMeta } from '../lib/seo';
import type { CustomOrder, NotificationItem, Order, OrderFile } from '../types';

type WriterPanelId = 'overview' | 'custom' | 'orders' | 'notifs' | 'profile';

function fmtD(ts?: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return '—';
  }
}

const WRITER_STATUS_OPTIONS = [
  { value: 'attribuée', label: 'Attribuée (à démarrer)' },
  { value: 'en rédaction', label: 'En rédaction' },
  { value: 'en révision', label: 'En révision / relecture' },
  { value: 'livrée', label: 'Livrée' },
  { value: 'terminée', label: 'Terminée' },
];

function writerStatusBadgeClass(status: string): string {
  if (status === 'livrée' || status === 'terminée' || status === 'payée') return 'is-success';
  if (status === 'attribuée' || status === 'en rédaction') return 'is-violet';
  if (status === 'en révision' || status === 'en attente' || status === 'en attente de paiement') return 'is-warning';
  if (status === 'annulée') return 'is-danger';
  return 'is-info';
}

function parseOrderItems(items?: string[]): Array<{ id?: string; title: string; qty: number }> {
  if (!Array.isArray(items)) return [];
  return items.map(raw => {
    if (typeof raw === 'string') {
      try {
        const obj = JSON.parse(raw);
        return {
          id: obj?.id ? String(obj.id) : undefined,
          title: String(obj?.title || obj?.name || raw),
          qty: Math.max(1, Number(obj?.qty || 1) || 1),
        };
      } catch {
        return { title: raw, qty: 1 };
      }
    }
    if (raw && typeof raw === 'object') {
      const obj = raw as Record<string, any>;
      return {
        id: obj.id ? String(obj.id) : undefined,
        title: String(obj.title || obj.name || 'Document'),
        qty: Math.max(1, Number(obj.qty || 1) || 1),
      };
    }
    return { title: String(raw || 'Document'), qty: 1 };
  });
}

export default function EspaceRedacteurPage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { toast } = useApp();

  const [sessionUser, setSessionUser] = useState(() => Auth.session());
  const [panel, setPanel] = useState<WriterPanelId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [customStatusFilter, setCustomStatusFilter] = useState('');

  const [customOrders, setCustomOrders] = useState<CustomOrder[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderFiles, setOrderFiles] = useState<OrderFile[]>([]);
  const [notes, setNotes] = useState<WriterNoteItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [maxDownloads, setMaxDownloads] = useState(3);

  // Per-order status & notify drafts on custom list
  const [statusDrafts, setStatusDrafts] = useState<Record<string, string>>({});
  const [notifyDrafts, setNotifyDrafts] = useState<Record<string, boolean>>({});
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  // Inspection modal (custom order)
  const [inspectOrderId, setInspectOrderId] = useState<string | null>(null);
  const [modalNoteText, setModalNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Catalog note drafts
  const [catalogNoteDrafts, setCatalogNoteDrafts] = useState<Record<string, string>>({});
  const [savingCatalogNoteId, setSavingCatalogNoteId] = useState<string | null>(null);

  // Delivery modal
  const [deliverTarget, setDeliverTarget] = useState<{
    orderId: string;
    orderKind: 'custom' | 'catalog';
    orderNumber: string;
    subtitle: string;
  } | null>(null);
  const [deliverDragging, setDeliverDragging] = useState(false);
  const [deliverUploading, setDeliverUploading] = useState(false);
  const replaceFileIdRef = useRef<string | null>(null);
  const deliverInputRef = useRef<HTMLInputElement>(null);

  // Profile & password
  const [profName, setProfName] = useState(() => sessionUser?.name || '');
  const [profPhone, setProfPhone] = useState('');
  const [profCity, setProfCity] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNext, setPwNext] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [showPwCurrent, setShowPwCurrent] = useState(false);
  const [showPwNext, setShowPwNext] = useState(false);
  const [showPwConfirm, setShowPwConfirm] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);

  const loadWorkspace = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const data = await WriterAPI.fetchWorkspace();
        setCustomOrders(data.customOrders || []);
        setOrders(data.orders || []);
        setOrderFiles(data.orderFiles || []);
        setNotes(data.notes || []);
        setNotifications(data.notifications || []);
        setMaxDownloads(data.maxDownloads || 3);

        const nextStatusDrafts: Record<string, string> = {};
        const nextNotifyDrafts: Record<string, boolean> = {};
        for (const co of data.customOrders || []) {
          nextStatusDrafts[co.id] = WRITER_STATUS_OPTIONS.some(opt => opt.value === co.status)
            ? co.status
            : 'attribuée';
          nextNotifyDrafts[co.id] = true;
        }
        setStatusDrafts(nextStatusDrafts);
        setNotifyDrafts(prev => ({ ...nextNotifyDrafts, ...prev }));
      } catch (err: any) {
        toast(err?.message || 'Impossible de charger vos dossiers attribués.', 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileNavOpen(false);
        setInspectOrderId(null);
        if (!deliverUploading) setDeliverTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deliverUploading]);

  useEffect(() => {
    applySeoMeta({
      title: 'Espace rédacteur — WEMANTCHE REDACTION',
      description: 'Espace de production rédactionnelle WEMANTCHE REDACTION.',
      canonicalPath: '/espace-redacteur',
      noindex: true,
    });

    let active = true;
    (async () => {
      const restored = await Auth.restoreSession();
      if (!active) return;
      const current = restored || Auth.session();
      setSessionUser(current);

      if (!current) {
        navigate('/connexion?redirect=/espace-redacteur', { replace: true });
        return;
      }
      if (Auth.isAdmin()) {
        navigate('/admin', { replace: true });
        return;
      }
      if (!Auth.isWriter()) {
        navigate('/espace-client', { replace: true });
        return;
      }

      setProfName(current.name || '');
      API.get<any>('users', current.userId)
        .then(u => {
          if (!active || !u) return;
          if (u.name) setProfName(u.name);
          if (u.phone) setProfPhone(u.phone);
          if (u.city) setProfCity(u.city);
        })
        .catch(() => {});

      await loadWorkspace(false);
    })();

    return () => {
      active = false;
    };
  }, [navigate, loadWorkspace]);

  const unreadNotifs = useMemo(() => notifications.filter(n => !n.read).length, [notifications]);

  const activeCustomCount = useMemo(
    () =>
      customOrders.filter(o =>
        ['attribuée', 'en rédaction', 'en révision', 'en analyse', 'reçue', 'paiement confirmé'].includes(o.status)
      ).length,
    [customOrders]
  );

  const deliveredCustomCount = useMemo(
    () => customOrders.filter(o => o.status === 'livrée' || o.status === 'terminée').length,
    [customOrders]
  );

  const q = globalQuery.trim().toLowerCase();

  const filteredCustom = useMemo(() => {
    return customOrders.filter(o => {
      if (customStatusFilter && o.status !== customStatusFilter) return false;
      if (!q) return true;
      return (
        (o.order_number || '').toLowerCase().includes(q) ||
        (o.doc_type || '').toLowerCase().includes(q) ||
        (o.subject || '').toLowerCase().includes(q) ||
        (o.customer_name || '').toLowerCase().includes(q) ||
        (o.status || '').toLowerCase().includes(q)
      );
    });
  }, [customOrders, customStatusFilter, q]);

  const filteredOrders = useMemo(() => {
    return orders.filter(o => {
      if (!q) return true;
      const itemsText = parseOrderItems(o.items)
        .map(it => it.title)
        .join(' ')
        .toLowerCase();
      return (
        (o.order_number || '').toLowerCase().includes(q) ||
        (o.customer_name || '').toLowerCase().includes(q) ||
        itemsText.includes(q)
      );
    });
  }, [orders, q]);

  const filteredNotifs = useMemo(() => {
    if (!q) return notifications;
    return notifications.filter(
      n => (n.title || '').toLowerCase().includes(q) || (n.message || '').toLowerCase().includes(q)
    );
  }, [notifications, q]);

  const inspectedOrder = useMemo(
    () => (inspectOrderId ? customOrders.find(o => o.id === inspectOrderId) || null : null),
    [inspectOrderId, customOrders]
  );

  const handleDownloadWriterFile = async (f: OrderFile) => {
    try {
      const full = f.file_data ? f : await WriterAPI.getFile(f.id);
      if (!full?.file_data) {
        toast('Fichier introuvable sur le serveur.', 'error');
        return;
      }
      FileKit.download(full.file_data, full.file_name || f.file_name);
    } catch (err: any) {
      toast(err?.message || 'Erreur lors du téléchargement.', 'error');
    }
  };

  const handleUpdateCustomStatus = async (order: CustomOrder) => {
    const nextStatus = statusDrafts[order.id] || order.status;
    if (!WRITER_STATUS_OPTIONS.some(opt => opt.value === nextStatus)) {
      toast('Choisissez un statut valide.', 'error');
      return;
    }
    const notifyClient = notifyDrafts[order.id] !== false;
    setUpdatingStatusId(order.id);
    try {
      const res = await WriterAPI.updateCustomStatus(order.id, {
        status: nextStatus,
        notifyClient,
      });
      setCustomOrders(prev => prev.map(o => (o.id === order.id ? { ...o, ...(res.order || {}), status: nextStatus } : o)));
      toast(`Statut mis à jour → ${nextStatus}.`);
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de la mise à jour du statut.', 'error');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleAddCustomNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedOrder) return;
    const text = modalNoteText.trim();
    if (!text) return;
    setSavingNote(true);
    try {
      const res = await WriterAPI.addNote(inspectedOrder.id, { orderKind: 'custom', note: text });
      setNotes(prev => [res.note, ...prev]);
      setModalNoteText('');
      toast('Note interne enregistrée.');
    } catch (err: any) {
      toast(err?.message || 'Impossible d’enregistrer la note.', 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const handleAddCatalogNote = async (orderId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = (catalogNoteDrafts[orderId] || '').trim();
    if (!text) return;
    setSavingCatalogNoteId(orderId);
    try {
      const res = await WriterAPI.addNote(orderId, { orderKind: 'catalog', note: text });
      setNotes(prev => [res.note, ...prev]);
      setCatalogNoteDrafts(prev => ({ ...prev, [orderId]: '' }));
      toast('Note interne enregistrée.');
    } catch (err: any) {
      toast(err?.message || 'Impossible d’enregistrer la note.', 'error');
    } finally {
      setSavingCatalogNoteId(null);
    }
  };

  const handleDeliverFiles = async (fileList: FileList) => {
    if (!deliverTarget) return;
    const files = Array.from(fileList);
    if (!files.length) return;
    const replaceFileId = replaceFileIdRef.current || undefined;
    replaceFileIdRef.current = null;

    setDeliverUploading(true);
    let deliveredCount = 0;
    try {
      for (const file of files) {
        const check = FileKit.validateDoc(file);
        if (!check.ok) {
          toast(check.error || 'Fichier non autorisé.', 'error');
          continue;
        }
        try {
          const uploaded = await FileKit.uploadFile(file, 'orders/files', file.name);
          const res = await WriterAPI.deliver({
            orderId: deliverTarget.orderId,
            orderKind: deliverTarget.orderKind,
            fileName: file.name,
            fileExt: check.ext || uploaded.ext || '',
            fileSize: file.size,
            fileData: uploaded.url,
            ...(replaceFileId ? { replaceFileId } : {}),
          });

          if (res.file) {
            setOrderFiles(prev => {
              const updatedOld = prev.map(existing => {
                const sameBucket =
                  existing.order_id === deliverTarget.orderId &&
                  existing.order_kind === deliverTarget.orderKind &&
                  existing.is_current;
                const replaced =
                  (replaceFileId && existing.id === replaceFileId) || existing.file_name === file.name;
                return sameBucket && replaced ? { ...existing, is_current: false } : existing;
              });
              return [res.file, ...updatedOld];
            });
          }

          if (deliverTarget.orderKind === 'custom' && res.order) {
            setCustomOrders(prev => prev.map(o => (o.id === deliverTarget.orderId ? { ...o, ...res.order } : o)));
            setStatusDrafts(prev => ({ ...prev, [deliverTarget.orderId]: res.order?.status || 'terminée' }));
          }

          deliveredCount++;
          if (replaceFileId) break;
        } catch (err: any) {
          toast(err?.message || `Erreur lors de l'envoi de « ${file.name} ».`, 'error');
        }
      }
      if (deliveredCount > 0) {
        toast(`${deliveredCount} livrable(s) transmis avec succès.`);
      }
    } finally {
      setDeliverUploading(false);
    }
  };

  const handleMarkNotifRead = async (id: string) => {
    try {
      await API.update('notifications', id, { read: true });
      setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)));
    } catch {
      toast('Erreur lors de la mise à jour.', 'error');
    }
  };

  const handleMarkAllNotifsRead = async () => {
    const unread = notifications.filter(n => !n.read);
    if (!unread.length) return;
    try {
      await Promise.all(unread.map(n => API.update('notifications', n.id, { read: true })));
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      toast('Toutes les notifications sont marquées comme lues.', 'info');
    } catch {
      toast('Erreur lors du marquage.', 'error');
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await Auth.updateProfile({
        name: profName.trim(),
        phone: profPhone.trim(),
        city: profCity.trim(),
      });
      setSessionUser(prev => (prev ? { ...prev, name: updated.name || profName.trim() } : prev));
      toast('Profil rédacteur enregistré.');
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de la mise à jour du profil.', 'error');
    } finally {
      setSavingProfile(false);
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
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de la mise à jour.', 'error');
    } finally {
      setPwBusy(false);
    }
  };

  const handleLogout = () => {
    Auth.logout();
    toast('Vous êtes déconnecté(e).', 'info');
    setTimeout(() => navigate('/connexion'), 350);
  };

  const navGroups: {
    group: string;
    items: { id: WriterPanelId; icon: string; label: string; badge?: number }[];
  }[] = [
    {
      group: 'Production',
      items: [
        { id: 'overview', icon: 'fa-solid fa-gauge', label: "Vue d'ensemble" },
        { id: 'custom', icon: 'fa-solid fa-pen-nib', label: 'Sur mesure', badge: activeCustomCount || undefined },
        { id: 'orders', icon: 'fa-solid fa-bag-shopping', label: 'Catalogue', badge: orders.length || undefined },
      ],
    },
    {
      group: 'Compte',
      items: [
        { id: 'notifs', icon: 'fa-regular fa-bell', label: 'Notifications', badge: unreadNotifs || undefined },
        { id: 'profile', icon: 'fa-regular fa-id-badge', label: 'Mon profil' },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap(g => g.items);
  const activeNavItem = allNavItems.find(x => x.id === panel) || allNavItems[0];

  const panelSubtitles: Record<WriterPanelId, string> = {
    overview: 'Consultez vos dossiers attribués, suivez la production et déposez les livrables.',
    custom: 'Accédez aux briefs détaillés, pièces jointes clients, notes internes et statuts.',
    orders: 'Consultez vos commandes catalogue attribuées et remettez les documents.',
    notifs: 'Alertes sur vos nouvelles attributions de dossiers et mises à jour.',
    profile: 'Mettez à jour vos informations personnelles et votre mot de passe.',
  };

  const selectPanel = (id: WriterPanelId) => {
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
        <Link to="/" className="dash-nav-btn">
          <i className="fa-solid fa-arrow-up-right-from-square" />
          <span>Voir le site</span>
        </Link>
        <button type="button" className="dash-nav-btn is-danger" onClick={handleLogout}>
          <i className="fa-solid fa-right-from-bracket" />
          <span>Se déconnecter</span>
        </button>
      </div>
    </>
  );

  const displayName = profName || sessionUser?.name || sessionUser?.email || 'Rédacteur';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() || '')
    .join('');

  const deliverFilesForTarget = useMemo(() => {
    if (!deliverTarget) return { current: [] as OrderFile[], history: [] as OrderFile[] };
    const scoped = orderFiles
      .filter(f => !f.deleted && f.order_id === deliverTarget.orderId && f.order_kind === deliverTarget.orderKind)
      .sort((a, b) => (b.uploaded_at || 0) - (a.uploaded_at || 0));
    return {
      current: scoped.filter(f => f.is_current),
      history: scoped.filter(f => !f.is_current),
    };
  }, [deliverTarget, orderFiles]);

  return (
    <div className="dash-shell">
      <div className="dash-container">
        {/* Mobile Header */}
        <div className="dash-mobile-header">
          <div className="dash-mobile-header-left">
            <button
              type="button"
              className="dash-menu-trigger"
              aria-label="Ouvrir le menu rédacteur"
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
          <button type="button" className="dash-menu-trigger" aria-label="Se déconnecter" onClick={handleLogout}>
            <i className="fa-solid fa-right-from-bracket" />
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div
            className="dash-drawer-backdrop"
            onClick={e => {
              if (e.target === e.currentTarget) setMobileNavOpen(false);
            }}
          >
            <aside className="dash-drawer" aria-label="Menu mobile espace rédacteur">
              <div className="dash-drawer-head">
                <strong>Espace Rédacteur</strong>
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
          <aside className="dash-sidebar-desktop" aria-label="Menu espace rédacteur">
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
            {/* Top Utility Bar */}
            <div className="dash-canvas-bar">
              <div className="dash-canvas-search">
                <i className="fa-solid fa-magnifying-glass" />
                <input
                  type="search"
                  placeholder="Rechercher un dossier, un numéro de commande, un sujet…"
                  aria-label="Rechercher dans mes dossiers"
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
                  aria-label="Actualiser les dossiers"
                  title="Actualiser les dossiers"
                  onClick={() => loadWorkspace(true)}
                  disabled={refreshing}
                >
                  <i className={`fa-solid fa-rotate ${refreshing ? 'fa-spin' : ''}`} />
                </button>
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
                  className="dash-user-chip"
                  style={{ border: '1px solid #e2e8f0', cursor: 'pointer' }}
                  onClick={() => selectPanel('profile')}
                  title="Mon profil rédacteur"
                >
                  <span className="dash-user-avatar" aria-hidden="true">
                    {initials || 'RD'}
                  </span>
                  <div className="dash-user-meta">
                    <strong>{displayName}</strong>
                    <span>Rédacteur · {sessionUser?.email || ''}</span>
                  </div>
                </button>
              </div>
            </div>

            {/* Page Head */}
            <header className="dash-page-head">
              <div>
                <h1>{activeNavItem.label}</h1>
                <p className="dash-topbar-sub">{panelSubtitles[panel]}</p>
              </div>
              <div className="dash-page-actions">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => loadWorkspace(true)}
                  disabled={refreshing}
                >
                  <i className={`fa-solid fa-rotate ${refreshing ? 'fa-spin' : ''}`} /> Actualiser
                </button>
              </div>
            </header>

            {/* Mobile Quick Tabs */}
            <div className="dash-mobile-bar" role="tablist" aria-label="Sections de l'espace rédacteur">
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
                </button>
              ))}
            </div>

            {loading ? (
              <div className="dash-kpi-grid-4">
                {[0, 1, 2, 3].map(i => (
                  <div key={i} className={`dash-kpi-card ${i === 0 ? 'is-hero' : ''}`}>
                    <div className="dash-skeleton" style={{ width: '55%', height: 14, opacity: i === 0 ? 0.25 : 1 }} />
                    <div className="dash-skeleton" style={{ width: '40%', height: 28, opacity: i === 0 ? 0.25 : 1 }} />
                    <div className="dash-skeleton" style={{ width: '70%', height: 12, opacity: i === 0 ? 0.2 : 1 }} />
                  </div>
                ))}
              </div>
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
                      <button type="button" className="dash-kpi-card is-hero" onClick={() => selectPanel('custom')}>
                        <div className="dash-kpi-head">
                          <span className="dash-kpi-label">Sur mesure attribuées</span>
                          <span className="dash-kpi-ico">
                            <i className="fa-solid fa-pen-nib" />
                          </span>
                        </div>
                        <div className="dash-kpi-val">{customOrders.length}</div>
                        <div className="dash-kpi-sub">{deliveredCustomCount} livrée(s) / terminée(s)</div>
                      </button>

                      <button type="button" className="dash-kpi-card" onClick={() => selectPanel('custom')}>
                        <div className="dash-kpi-head">
                          <span className="dash-kpi-label">En cours de rédaction</span>
                          <span className="dash-kpi-ico">
                            <i className="fa-solid fa-hourglass-half" />
                          </span>
                        </div>
                        <div className="dash-kpi-val">{activeCustomCount}</div>
                        <div className="dash-kpi-sub">Dossiers actifs à traiter</div>
                      </button>

                      <button type="button" className="dash-kpi-card" onClick={() => selectPanel('orders')}>
                        <div className="dash-kpi-head">
                          <span className="dash-kpi-label">Catalogue attribuées</span>
                          <span className="dash-kpi-ico">
                            <i className="fa-solid fa-bag-shopping" />
                          </span>
                        </div>
                        <div className="dash-kpi-val">{orders.length}</div>
                        <div className="dash-kpi-sub">Commandes documents</div>
                      </button>

                      <button type="button" className="dash-kpi-card" onClick={() => selectPanel('notifs')}>
                        <div className="dash-kpi-head">
                          <span className="dash-kpi-label">Notifications</span>
                          <span className="dash-kpi-ico">
                            <i className="fa-regular fa-bell" />
                          </span>
                        </div>
                        <div className="dash-kpi-val">{unreadNotifs}</div>
                        <div className="dash-kpi-sub">Non lue(s)</div>
                      </button>
                    </div>

                    <div className="dash-split-2">
                      <div className="dash-card">
                        <div className="dash-card-head">
                          <div>
                            <h3>
                              <i className="fa-solid fa-pen-nib" /> Dernières missions sur mesure
                            </h3>
                            <p className="dash-card-sub">Dossiers attribués par l&apos;administration</p>
                          </div>
                          <button type="button" className="dash-link-btn" onClick={() => selectPanel('custom')}>
                            Tout voir <i className="fa-solid fa-chevron-right" />
                          </button>
                        </div>
                        {customOrders.length ? (
                          customOrders.slice(0, 5).map(o => {
                            const statusMeta = getCustomOrderStatusMeta(o.status);
                            return (
                              <div key={o.id} className="dash-feed-row" style={{ alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <strong style={{ display: 'block', fontSize: '.9rem' }}>
                                    {o.order_number} · {o.doc_type}
                                  </strong>
                                  <small style={{ color: '#64748b', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {o.subject || 'Sans intitulé'} · {o.deadline || 'Standard'}
                                  </small>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                  <span className={`dash-status ${writerStatusBadgeClass(o.status)}`}>{statusMeta.label}</span>
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    onClick={() => setInspectOrderId(o.id)}
                                  >
                                    Ouvrir
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div className="dash-empty">
                            <span className="dash-empty-ico" aria-hidden="true">
                              <i className="fa-regular fa-folder-open" />
                            </span>
                            <p>Aucune commande sur mesure ne vous est encore attribuée.</p>
                          </div>
                        )}
                      </div>

                      <div className="dash-card">
                        <div className="dash-card-head">
                          <div>
                            <h3>
                              <i className="fa-regular fa-bell" /> Dernières alertes
                            </h3>
                            <p className="dash-card-sub">Mises à jour d&apos;attributions</p>
                          </div>
                          <button type="button" className="dash-link-btn" onClick={() => selectPanel('notifs')}>
                            Notifications <i className="fa-solid fa-chevron-right" />
                          </button>
                        </div>
                        {notifications.length ? (
                          notifications.slice(0, 5).map(n => (
                            <div key={n.id} className="dash-feed-row" style={{ opacity: n.read ? 0.65 : 1 }}>
                              <span className="dash-feed-ico">
                                <i className={`fa-solid ${n.read ? 'fa-envelope-open' : 'fa-envelope'}`} />
                              </span>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <strong style={{ display: 'block', fontSize: '.88rem' }}>{n.title}</strong>
                                <small style={{ color: '#64748b', display: 'block' }}>{n.message}</small>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="dash-empty">
                            <span className="dash-empty-ico" aria-hidden="true">
                              <i className="fa-regular fa-bell" />
                            </span>
                            <p>Aucune alerte récente.</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* COMMANDES SUR MESURE ATTRIBUÉES */}
                {panel === 'custom' && (
                  <div className="dash-card">
                    <div className="dash-card-head" style={{ flexWrap: 'wrap', gap: 12 }}>
                      <div>
                        <h3>
                          <i className="fa-solid fa-pen-nib" /> Dossiers sur mesure attribués ({filteredCustom.length})
                        </h3>
                        <p className="dash-card-sub">
                          Consultez le cahier des charges, mettez à jour l&apos;avancement et livrez le document final.
                        </p>
                      </div>
                      <select
                        className="form-select"
                        style={{ maxWidth: 230 }}
                        aria-label="Filtrer par statut"
                        value={customStatusFilter}
                        onChange={e => setCustomStatusFilter(e.target.value)}
                      >
                        <option value="">Tous les statuts</option>
                        {WRITER_STATUS_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {!filteredCustom.length ? (
                      <div className="dash-empty">
                        <span className="dash-empty-ico" aria-hidden="true">
                          <i className="fa-solid fa-pen-nib" />
                        </span>
                        <p>Aucune commande sur mesure correspondante pour le moment.</p>
                      </div>
                    ) : (
                      filteredCustom.map(o => {
                        const statusMeta = getCustomOrderStatusMeta(o.status);
                        const deliveredCount = orderFiles.filter(
                          f => !f.deleted && f.order_id === o.id && f.order_kind === 'custom' && f.is_current
                        ).length;
                        const refCount = orderFiles.filter(
                          f => !f.deleted && f.order_id === o.id && f.order_kind === 'custom_ref'
                        ).length;
                        const notesCount = notes.filter(n => n.target === o.id).length;

                        return (
                          <div key={o.id} className="dash-order-block">
                            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 6 }}>
                              <div>
                                <strong style={{ fontSize: '.98rem', color: '#0f172a' }}>
                                  {o.order_number} — {o.doc_type}
                                </strong>
                                <span style={{ color: '#64748b', fontSize: '.82rem', marginLeft: 10 }}>
                                  {o.created_at ? fmtD(o.created_at) : ''}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                                <span className={`dash-status ${writerStatusBadgeClass(o.status)}`}>{statusMeta.label}</span>
                                {o.payment_status && (
                                  <span className={`dash-status ${o.payment_status === 'payée' ? 'is-success' : 'is-warning'}`}>
                                    Paiement : {o.payment_status}
                                  </span>
                                )}
                              </div>
                            </div>

                            <p style={{ margin: '0 0 10px', fontSize: '.88rem', color: '#475569' }}>
                              <strong>Sujet :</strong> {o.subject || '—'} ·{' '}
                              {o.pages ? `${o.pages} pages · ` : ''}
                              {o.level && o.level !== 'Non applicable' ? `${o.level} · ` : ''}
                              {o.language || 'Français'} · {o.format || '—'} · <strong>Délai :</strong> {o.deadline || 'Standard'}
                            </p>

                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 10,
                                paddingTop: 10,
                                borderTop: '1px solid #f1f5f9',
                              }}
                            >
                              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                                <select
                                  className="form-select"
                                  style={{ width: 'auto', minWidth: 185, fontSize: '.84rem', padding: '6px 10px' }}
                                  aria-label={`Statut commande ${o.order_number}`}
                                  value={statusDrafts[o.id] || o.status}
                                  onChange={e => setStatusDrafts(prev => ({ ...prev, [o.id]: e.target.value }))}
                                >
                                  {WRITER_STATUS_OPTIONS.map(opt => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '.8rem', color: '#475569', cursor: 'pointer' }}>
                                  <input
                                    type="checkbox"
                                    checked={notifyDrafts[o.id] !== false}
                                    onChange={e => setNotifyDrafts(prev => ({ ...prev, [o.id]: e.target.checked }))}
                                  />
                                  Notifier le client
                                </label>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  disabled={updatingStatusId === o.id}
                                  onClick={() => handleUpdateCustomStatus(o)}
                                >
                                  <i className={`fa-solid ${updatingStatusId === o.id ? 'fa-spinner fa-spin' : 'fa-check'}`} />{' '}
                                  Enregistrer statut
                                </button>
                              </div>

                              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  onClick={() => setInspectOrderId(o.id)}
                                >
                                  <i className="fa-regular fa-rectangle-list" /> Brief &amp; Notes
                                  {(refCount > 0 || notesCount > 0) && ` (${refCount} pj · ${notesCount} n.)`}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() =>
                                    setDeliverTarget({
                                      orderId: o.id,
                                      orderKind: 'custom',
                                      orderNumber: o.order_number,
                                      subtitle: `${o.doc_type}${o.subject ? ` — ${o.subject}` : ''}`,
                                    })
                                  }
                                >
                                  <i className="fa-solid fa-file-arrow-up" /> Livrer ({deliveredCount})
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* COMMANDES CATALOGUE ATTRIBUÉES */}
                {panel === 'orders' && (
                  <div className="dash-card">
                    <div className="dash-card-head">
                      <div>
                        <h3>
                          <i className="fa-solid fa-bag-shopping" /> Commandes catalogue attribuées ({filteredOrders.length})
                        </h3>
                        <p className="dash-card-sub">
                          Déposez les fichiers adaptés ou personnalisés et consultez vos notes internes.
                        </p>
                      </div>
                    </div>

                    {!filteredOrders.length ? (
                      <div className="dash-empty">
                        <span className="dash-empty-ico" aria-hidden="true">
                          <i className="fa-solid fa-bag-shopping" />
                        </span>
                        <p>Aucune commande catalogue attribuée pour le moment.</p>
                      </div>
                    ) : (
                      filteredOrders.map(o => {
                        const items = parseOrderItems(o.items);
                        const delivered = orderFiles.filter(
                          f => !f.deleted && f.order_id === o.id && f.order_kind === 'catalog' && f.is_current
                        );
                        const orderNotes = notes.filter(n => n.target === o.id);

                        return (
                          <div key={o.id} className="dash-order-block">
                            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
                              <div>
                                <strong style={{ fontSize: '.98rem', color: '#0f172a' }}>{o.order_number}</strong>
                                <span style={{ color: '#64748b', fontSize: '.82rem', marginLeft: 10 }}>
                                  Client : {o.customer_name || '—'} · {o.created_at ? fmtD(o.created_at) : ''}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                <span className={`dash-status ${writerStatusBadgeClass(o.status)}`}>{o.status || '—'}</span>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() =>
                                    setDeliverTarget({
                                      orderId: o.id,
                                      orderKind: 'catalog',
                                      orderNumber: o.order_number,
                                      subtitle: items.map(it => `${it.title} ×${it.qty}`).join(', '),
                                    })
                                  }
                                >
                                  <i className="fa-solid fa-file-arrow-up" /> Livrer ({delivered.length})
                                </button>
                              </div>
                            </div>

                            <div style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
                              {items.map((it, idx) => (
                                <div key={idx} style={{ fontSize: '.88rem', color: '#334155', padding: '5px 0', borderTop: '1px solid #f1f5f9' }}>
                                  <i className="fa-regular fa-file-lines" style={{ color: 'var(--primary)', marginRight: 6 }} />
                                  {it.title} × {it.qty}
                                </div>
                              ))}
                            </div>

                            {delivered.length > 0 && (
                              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 12px', marginBottom: 10 }}>
                                <div style={{ fontSize: '.79rem', fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>
                                  Fichiers livrés ({delivered.length}) — Limite client : {maxDownloads} téléchargements
                                </div>
                                {delivered.map(f => (
                                  <div key={f.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: '.83rem', padding: '4px 0' }}>
                                    <span style={{ wordBreak: 'break-all' }}>
                                      <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} style={{ color: 'var(--primary)', marginRight: 6 }} />
                                      {f.file_name} (v{f.version || 1} · {FileKit.fmtSize(f.file_size || 0)})
                                    </span>
                                    <button type="button" className="btn btn-outline btn-sm" onClick={() => handleDownloadWriterFile(f)}>
                                      <i className="fa-solid fa-download" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 10 }}>
                              <div style={{ fontSize: '.78rem', fontWeight: 700, color: '#475569', marginBottom: 6 }}>
                                <i className="fa-solid fa-lock" /> Notes internes équipe ({orderNotes.length})
                              </div>
                              {orderNotes.map(n => (
                                <div key={n.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '6px 10px', marginBottom: 6, fontSize: '.81rem' }}>
                                  <div>{n.details}</div>
                                  <small style={{ color: '#64748b' }}>
                                    {n.admin_email} · {n.created_ts ? new Date(n.created_ts).toLocaleString('fr-FR') : ''}
                                  </small>
                                </div>
                              ))}
                              <form onSubmit={e => handleAddCatalogNote(o.id, e)} style={{ display: 'flex', gap: 8 }}>
                                <input
                                  className="form-input"
                                  style={{ flex: 1, fontSize: '.84rem', padding: '7px 10px' }}
                                  placeholder="Ajouter une note interne sur cette commande…"
                                  value={catalogNoteDrafts[o.id] || ''}
                                  onChange={e => setCatalogNoteDrafts(prev => ({ ...prev, [o.id]: e.target.value }))}
                                />
                                <button
                                  type="submit"
                                  className="btn btn-outline btn-sm"
                                  disabled={savingCatalogNoteId === o.id || !(catalogNoteDrafts[o.id] || '').trim()}
                                >
                                  <i className="fa-solid fa-plus" /> Note
                                </button>
                              </form>
                            </div>
                          </div>
                        );
                      })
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
                              onClick={() => handleMarkNotifRead(n.id)}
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
                        <p>Aucune notification pour le moment.</p>
                      </div>
                    )}
                  </div>
                )}

                {/* PROFIL */}
                {panel === 'profile' && (
                  <div className="dash-split-2">
                    <div className="dash-card">
                      <div className="dash-card-head">
                        <div>
                          <h3>
                            <i className="fa-regular fa-id-badge" /> Profil rédacteur
                          </h3>
                          <p className="dash-card-sub">Vos coordonnées de compte interne</p>
                        </div>
                      </div>
                      <form onSubmit={handleProfileSave}>
                        <div className="form-group">
                          <label className="form-label" htmlFor="wr-prof-name">
                            Nom complet
                          </label>
                          <input
                            className="form-input"
                            id="wr-prof-name"
                            required
                            value={profName}
                            onChange={e => setProfName(e.target.value)}
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label" htmlFor="wr-prof-email">
                            Email
                          </label>
                          <input
                            className="form-input"
                            id="wr-prof-email"
                            type="email"
                            value={sessionUser?.email || ''}
                            readOnly
                          />
                        </div>
                        <div className="form-row">
                          <div className="form-group">
                            <label className="form-label" htmlFor="wr-prof-phone">
                              Téléphone / WhatsApp
                            </label>
                            <input
                              className="form-input"
                              id="wr-prof-phone"
                              type="tel"
                              value={profPhone}
                              onChange={e => setProfPhone(e.target.value)}
                            />
                          </div>
                          <div className="form-group">
                            <label className="form-label" htmlFor="wr-prof-city">
                              Ville
                            </label>
                            <input
                              className="form-input"
                              id="wr-prof-city"
                              value={profCity}
                              onChange={e => setProfCity(e.target.value)}
                            />
                          </div>
                        </div>
                        <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                          <i className="fa-regular fa-floppy-disk" /> {savingProfile ? 'Enregistrement…' : 'Enregistrer'}
                        </button>
                      </form>
                    </div>

                    <div className="dash-card">
                      <div className="dash-card-head">
                        <div>
                          <h3>
                            <i className="fa-solid fa-key" /> Sécurité du compte
                          </h3>
                          <p className="dash-card-sub">Modifier votre mot de passe</p>
                        </div>
                      </div>
                      <form onSubmit={handlePasswordSave}>
                        <div className="form-group">
                          <label className="form-label" htmlFor="wr-pw-cur">
                            Mot de passe actuel
                          </label>
                          <div style={{ position: 'relative' }}>
                            <input
                              className="form-input"
                              type={showPwCurrent ? 'text' : 'password'}
                              id="wr-pw-cur"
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
                                cursor: 'pointer',
                              }}
                            >
                              <i className={`fa-regular ${showPwCurrent ? 'fa-eye' : 'fa-eye-slash'}`} />
                            </button>
                          </div>
                        </div>
                        <div className="form-group">
                          <label className="form-label" htmlFor="wr-pw-next">
                            Nouveau mot de passe
                          </label>
                          <div style={{ position: 'relative' }}>
                            <input
                              className="form-input"
                              type={showPwNext ? 'text' : 'password'}
                              id="wr-pw-next"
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
                                cursor: 'pointer',
                              }}
                            >
                              <i className={`fa-regular ${showPwNext ? 'fa-eye' : 'fa-eye-slash'}`} />
                            </button>
                          </div>
                        </div>
                        <div className="form-group">
                          <label className="form-label" htmlFor="wr-pw-confirm">
                            Confirmer le nouveau mot de passe
                          </label>
                          <div style={{ position: 'relative' }}>
                            <input
                              className="form-input"
                              type={showPwConfirm ? 'text' : 'password'}
                              id="wr-pw-confirm"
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
                                cursor: 'pointer',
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

      {/* MODAL BRIEF & NOTES COMMANDE SUR MESURE */}
      {inspectedOrder && (() => {
        const parsed = parseCustomOrderMeta(inspectedOrder);
        const { meta, consignes, readableText } = parsed;
        const statusMeta = getCustomOrderStatusMeta(inspectedOrder.status);
        const refFiles = orderFiles.filter(
          f => !f.deleted && f.order_id === inspectedOrder.id && f.order_kind === 'custom_ref'
        );
        const fallbackRefs = refFiles.length === 0 ? meta?.referenceFiles || [] : [];
        const orderNotes = notes.filter(n => n.target === inspectedOrder.id);

        return (
          <div
            className="modal-backdrop open"
            onClick={e => {
              if (e.target === e.currentTarget) setInspectOrderId(null);
            }}
          >
            <div className="modal" style={{ maxWidth: 880, width: '96vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
              <div className="modal-head">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0 }}>
                      {inspectedOrder.order_number} — {inspectedOrder.doc_type}
                    </h3>
                    <span className={`badge ${statusMeta.badgeClass}`}>{statusMeta.label}</span>
                  </div>
                  <small style={{ color: 'var(--text-muted)' }}>
                    Client : {inspectedOrder.customer_name || '—'} · Délai : {inspectedOrder.deadline || 'Standard'}
                  </small>
                </div>
                <button type="button" className="icon-btn" onClick={() => setInspectOrderId(null)} aria-label="Fermer">
                  <i className="fa-solid fa-xmark" />
                </button>
              </div>

              <div style={{ overflowY: 'auto', flex: 1, paddingRight: 4, display: 'grid', gap: 14 }}>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14, display: 'grid', gap: 6, fontSize: '.86rem' }}>
                  <div><b>Sujet / Intitulé :</b> {inspectedOrder.subject || '—'}</div>
                  <div>
                    <b>Paramètres :</b>{' '}
                    {inspectedOrder.pages ? `${inspectedOrder.pages} pages · ` : ''}
                    {inspectedOrder.level && inspectedOrder.level !== 'Non applicable' ? `${inspectedOrder.level} · ` : ''}
                    {inspectedOrder.language || 'Français'} · {inspectedOrder.format || '—'}
                  </div>
                  {inspectedOrder.options && inspectedOrder.options.length > 0 && (
                    <div><b>Options choisies :</b> {inspectedOrder.options.join(', ')}</div>
                  )}
                </div>

                {/* Brief structuré */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 14 }}>
                  <div style={{ fontSize: '.88rem', fontWeight: 800, color: '#0f172a', marginBottom: 10 }}>
                    <i className="fa-solid fa-list-check" style={{ color: 'var(--primary)' }} /> Réponses au questionnaire
                  </div>
                  {meta?.sectionsSnapshot && meta.sectionsSnapshot.length > 0 ? (
                    <div style={{ display: 'grid', gap: 10 }}>
                      {meta.sectionsSnapshot.map(sec => (
                        <div key={sec.sectionId} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                          <div style={{ fontSize: '.82rem', fontWeight: 800, color: '#0369a1', marginBottom: 6 }}>{sec.title}</div>
                          <div style={{ display: 'grid', gap: 5 }}>
                            {sec.items.map(it => (
                              <div key={it.fieldId} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: '.84rem', borderBottom: '1px dashed #e2e8f0', paddingBottom: 4 }}>
                                <span style={{ color: '#475569', flex: '0 0 42%' }}>{it.label}</span>
                                <b style={{ color: '#0f172a', textAlign: 'right', wordBreak: 'break-word' }}>{it.displayValue}</b>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : readableText ? (
                    <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '.85rem', color: '#334155', background: '#f8fafc', padding: 12, borderRadius: 8 }}>
                      {readableText}
                    </pre>
                  ) : (
                    <p style={{ margin: 0, fontSize: '.85rem', color: '#64748b' }}>Aucun détail supplémentaire saisi.</p>
                  )}

                  {consignes && (
                    <div style={{ marginTop: 12, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: 12 }}>
                      <div style={{ fontSize: '.8rem', fontWeight: 800, color: '#92400e', marginBottom: 4 }}>
                        Consignes particulières du client
                      </div>
                      <p style={{ margin: 0, fontSize: '.85rem', color: '#451a03', whiteSpace: 'pre-wrap' }}>{consignes}</p>
                    </div>
                  )}
                </div>

                {/* Fichiers de référence */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 14 }}>
                  <div style={{ fontSize: '.88rem', fontWeight: 800, color: '#0f172a', marginBottom: 10 }}>
                    <i className="fa-solid fa-paperclip" style={{ color: 'var(--primary)' }} /> Pièces de référence ({refFiles.length || fallbackRefs.length})
                  </div>
                  {refFiles.length > 0 ? (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {refFiles.map(f => (
                        <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 12px' }}>
                          <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} style={{ color: 'var(--primary)', fontSize: '1.15rem' }} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: '.86rem', fontWeight: 700, wordBreak: 'break-all' }}>{f.file_name}</div>
                            <small style={{ color: '#64748b' }}>{FileKit.labelFor(f.file_ext)} · {FileKit.fmtSize(f.file_size || 0)}</small>
                          </div>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => handleDownloadWriterFile(f)}>
                            <i className="fa-solid fa-download" /> Télécharger
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : fallbackRefs.length > 0 ? (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {fallbackRefs.map((f, idx) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 12px' }}>
                          <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} style={{ color: 'var(--primary)' }} />
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: '.86rem', fontWeight: 700 }}>{f.file_name}</div>
                            <small style={{ color: '#64748b' }}>{FileKit.fmtSize(f.file_size || 0)}</small>
                          </div>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => FileKit.download(f.file_data, f.file_name)}>
                            <i className="fa-solid fa-download" /> Télécharger
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: '.84rem', color: '#64748b' }}>Aucune pièce jointe fournie par le client.</p>
                  )}
                </div>

                {/* Notes internes */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 14, background: '#f8fafc' }}>
                  <div style={{ fontSize: '.86rem', fontWeight: 800, color: '#0f172a', marginBottom: 8 }}>
                    <i className="fa-solid fa-lock" style={{ color: '#64748b' }} /> Notes internes équipe ({orderNotes.length})
                  </div>
                  <form onSubmit={handleAddCustomNote} style={{ display: 'flex', gap: 8, marginBottom: orderNotes.length ? 10 : 0 }}>
                    <input
                      className="form-input"
                      style={{ flex: 1 }}
                      placeholder="Ajouter une note d'avancement ou de relecture (invisible pour le client)…"
                      value={modalNoteText}
                      onChange={e => setModalNoteText(e.target.value)}
                    />
                    <button type="submit" className="btn btn-outline btn-sm" disabled={savingNote || !modalNoteText.trim()}>
                      <i className="fa-solid fa-plus" /> Ajouter
                    </button>
                  </form>
                  {orderNotes.map(n => (
                    <div key={n.id} style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px', marginTop: 6, fontSize: '.82rem' }}>
                      <div style={{ color: '#0f172a' }}>{n.details}</div>
                      <small style={{ color: '#64748b' }}>
                        {n.admin_email} · {n.created_ts ? new Date(n.created_ts).toLocaleString('fr-FR') : ''}
                      </small>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 12, borderTop: '1px solid #e2e8f0', marginTop: 10 }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setInspectOrderId(null)}>
                  Fermer
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    const target = inspectedOrder;
                    setInspectOrderId(null);
                    setDeliverTarget({
                      orderId: target.id,
                      orderKind: 'custom',
                      orderNumber: target.order_number,
                      subtitle: `${target.doc_type}${target.subject ? ` — ${target.subject}` : ''}`,
                    });
                  }}
                >
                  <i className="fa-solid fa-file-arrow-up" /> Déposer le livrable final
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL LIVRAISON DOCUMENT FINAL (SUR MESURE OU CATALOGUE) */}
      {deliverTarget && (
        <div
          className="modal-backdrop open"
          onClick={e => {
            if (e.target === e.currentTarget && !deliverUploading) {
              replaceFileIdRef.current = null;
              setDeliverTarget(null);
            }
          }}
        >
          <div className="modal" style={{ maxWidth: 620 }}>
            <div className="modal-head">
              <div>
                <h3 style={{ margin: 0 }}>Livraison — {deliverTarget.orderNumber}</h3>
                <small style={{ color: 'var(--text-muted)' }}>{deliverTarget.subtitle}</small>
              </div>
              <button
                type="button"
                className="icon-btn"
                disabled={deliverUploading}
                onClick={() => {
                  replaceFileIdRef.current = null;
                  setDeliverTarget(null);
                }}
                aria-label="Fermer"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <div
              className={`upload-zone ${deliverDragging ? 'dragover' : ''}`}
              tabIndex={0}
              role="button"
              aria-label="Déposer le fichier livrable"
              onClick={() => {
                replaceFileIdRef.current = null;
                deliverInputRef.current?.click();
              }}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  replaceFileIdRef.current = null;
                  deliverInputRef.current?.click();
                }
              }}
              onDragOver={e => {
                e.preventDefault();
                setDeliverDragging(true);
              }}
              onDragLeave={e => {
                e.preventDefault();
                setDeliverDragging(false);
              }}
              onDrop={e => {
                e.preventDefault();
                setDeliverDragging(false);
                if (e.dataTransfer.files.length) void handleDeliverFiles(e.dataTransfer.files);
              }}
            >
              <i className={`fa-solid ${deliverUploading ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`} style={{ fontSize: '1.7rem', display: 'block', marginBottom: 8, color: 'var(--primary)' }} />
              {deliverUploading ? (
                <b>Envoi du livrable en cours…</b>
              ) : (
                <>
                  Glissez le fichier final ici ou <b style={{ color: 'var(--primary)' }}>cliquez pour parcourir</b>
                  <small style={{ display: 'block', marginTop: 4, color: 'var(--text-muted)' }}>
                    Formats acceptés : PDF, Word, Excel, PowerPoint, ZIP, RAR (10 Mo max.)
                  </small>
                </>
              )}
              <input
                ref={deliverInputRef}
                type="file"
                hidden
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.rtf,.txt,.zip,.rar"
                onChange={e => {
                  if (e.target.files?.length) void handleDeliverFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: '.85rem', fontWeight: 700, marginBottom: 8 }}>
                Versions actuelles livrées ({deliverFilesForTarget.current.length})
              </div>
              {deliverFilesForTarget.current.length ? (
                deliverFilesForTarget.current.map(f => (
                  <div
                    key={f.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '8px 10px',
                      border: '1px solid var(--border)',
                      borderRadius: 10,
                      marginBottom: 8,
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '.88rem', fontWeight: 700, wordBreak: 'break-all' }}>
                        <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} style={{ color: 'var(--primary)', marginRight: 6 }} />
                        {f.file_name}
                      </div>
                      <small style={{ color: 'var(--text-muted)' }}>
                        v{f.version || 1} · {FileKit.fmtSize(f.file_size || 0)} · {f.downloads_used || 0}/{maxDownloads} téléch.
                      </small>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 34, height: 34 }}
                        title="Télécharger"
                        onClick={() => handleDownloadWriterFile(f)}
                      >
                        <i className="fa-solid fa-download" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 34, height: 34 }}
                        title="Remplacer (nouvelle version)"
                        onClick={() => {
                          replaceFileIdRef.current = f.id;
                          deliverInputRef.current?.click();
                        }}
                      >
                        <i className="fa-solid fa-rotate" />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p style={{ fontSize: '.85rem', color: 'var(--text-muted)' }}>
                  Aucun livrable déposé pour cette commande.
                </p>
              )}

              {deliverFilesForTarget.history.length > 0 && (
                <details style={{ marginTop: 10 }}>
                  <summary style={{ cursor: 'pointer', fontSize: '.83rem', color: 'var(--text-muted)' }}>
                    Historique des versions précédentes ({deliverFilesForTarget.history.length})
                  </summary>
                  {deliverFilesForTarget.history.map(f => (
                    <div
                      key={f.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        padding: '6px 0',
                        fontSize: '.8rem',
                        color: 'var(--text-muted)',
                        borderBottom: '1px dashed var(--border)',
                      }}
                    >
                      <span style={{ wordBreak: 'break-all' }}>
                        {f.file_name} — v{f.version || 1} · {FileKit.fmtSize(f.file_size || 0)}
                      </span>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 28, height: 28 }}
                        title="Télécharger cette version"
                        onClick={() => handleDownloadWriterFile(f)}
                      >
                        <i className="fa-solid fa-download" />
                      </button>
                    </div>
                  ))}
                </details>
              )}
            </div>

            <p style={{ fontSize: '.78rem', color: 'var(--text-muted)', margin: '14px 0 0', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <i className="fa-solid fa-circle-info" /> Le dépôt met le document à disposition du client et lui envoie une notification standard sans mentionner votre compte.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

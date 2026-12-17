import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { applySeoMeta } from '../lib/seo';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip
} from 'chart.js';
import {
  BlogModal,
  CategoryModal,
  ClientModal,
  ConversationModal,
  CustomOrderInspectorModal,
  DeliveryModal,
  ProductModal,
  TestimonialModal
} from '../components/admin/AdminModals';
import { DocTypeConfigModal } from '../components/admin/DocTypeConfigModal';
import { AdminEmailsPanel } from '../components/admin/AdminEmailsPanel';
import { AdminPaymentsPanel } from '../components/admin/AdminPaymentsPanel';
import { AdminSecurityModal } from '../components/admin/AdminSecurityModal';
import { AdminTrafficPanel } from '../components/admin/AdminTrafficPanel';
import { DashboardRealtimeTraffic } from '../components/admin/DashboardRealtimeTraffic';
import { Stars } from '../components/Layout';
import { useApp } from '../context/AppContext';
import {
  getDefaultDocTypeDelays,
  isLegacyDeadlineList,
  LEGACY_DEADLINE_IDS,
  resolveDocTypeDelays,
  SITE_DEADLINES,
  SITE_DOC_TYPES
} from '../data/configuratorData';
import { API, fmtPrice, slugify } from '../lib/api';
import { Auth, notifyMailEvent } from '../lib/auth';
import {
  buildDefaultDocTypeConfig,
  buildDocTypeConfigRecordId,
  CUSTOM_ORDER_STATUS_OPTIONS,
  DOC_TYPE_ICON_CHOICES,
  docTypeConfigToRecord,
  getCustomOrderStatusMeta,
  parseCustomOrderMeta,
  parseDocTypeConfigsMap,
  resolveDocTypeConfig,
  SCHEMA_VERSION,
  SUR_MESURE_DOC_CONFIGS_KEY,
  type DocTypeCustomConfig
} from '../lib/customConfig';
import { Notify } from '../lib/files';
import {
  buildPaymentHistoryEntries,
  computeAdminMetrics,
  computeProductReviewStats,
  computeSalesSeries,
  computeTrafficAnalytics,
  getClientDownloadCount,
  isCustomOrderPaid,
  type TrafficRange
} from '../lib/metrics';
import { isCategoryPromoActive, resolveProductPricing } from '../lib/pricing';
import type {
  AdminLog,
  BlogPost,
  Category,
  CustomOrder,
  Deadline,
  DocType,
  DocTypeConfigRecord,
  Message,
  MessageReply,
  NotificationItem,
  Order,
  OrderFile,
  Product,
  ProductFile,
  Review,
  SettingItem,
  SiteVisit,
  Testimonial,
  User
} from '../types';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Filler,
  DoughnutController,
  ArcElement,
  BarController,
  BarElement,
  Tooltip,
  Legend
);

const ORDER_STATUSES = ['en attente', 'payée', 'remboursée', 'annulée'];
const CUSTOM_STATUSES = CUSTOM_ORDER_STATUS_OPTIONS.map(s => s.value);

type PanelId =
  | 'admin-dashboard'
  | 'admin-traffic'
  | 'admin-products'
  | 'admin-categories'
  | 'admin-pricing'
  | 'admin-orders'
  | 'admin-custom'
  | 'admin-writers'
  | 'admin-payments'
  | 'admin-clients'
  | 'admin-notifs'
  | 'admin-reviews'
  | 'admin-messages'
  | 'admin-emails'
  | 'admin-content';

const ADMIN_PANEL_STORAGE_KEY = 'wm_admin_panel';
const VALID_PANELS = new Set<PanelId>([
  'admin-dashboard',
  'admin-traffic',
  'admin-products',
  'admin-categories',
  'admin-pricing',
  'admin-orders',
  'admin-custom',
  'admin-writers',
  'admin-payments',
  'admin-clients',
  'admin-notifs',
  'admin-reviews',
  'admin-messages',
  'admin-emails',
  'admin-content'
]);

function readSavedAdminPanel(): PanelId {
  try {
    const saved = sessionStorage.getItem(ADMIN_PANEL_STORAGE_KEY) as PanelId | null;
    if (saved && VALID_PANELS.has(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'admin-dashboard';
}

function isAdminInputFocused(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement as HTMLElement | null;
  if (!active || !active.closest('.adm-shell')) return false;
  const tag = active.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.isContentEditable;
}

function PricingRow({
  docType,
  sectionsCount,
  questionsCount,
  optionsCount,
  onSave,
  onConfigure,
  onDelete
}: {
  docType: DocType;
  sectionsCount: number;
  questionsCount: number;
  optionsCount: number;
  onSave: (id: string, data: Partial<DocType>) => Promise<void>;
  onConfigure: (docType: DocType) => void;
  onDelete: (docType: DocType) => void;
}) {
  const [fixedPrice, setFixedPrice] = useState(String(docType.fixed_price || 0));
  const [minPages, setMinPages] = useState(String(docType.min_pages || 1));
  const [maxPages, setMaxPages] = useState(String(docType.max_pages || 150));
  const [threshold, setThreshold] = useState(String(docType.page_threshold || 0));
  const [extraFee, setExtraFee] = useState(String(docType.extra_page_fee || 0));
  const [active, setActive] = useState(!!docType.active);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFixedPrice(String(docType.fixed_price || 0));
    setMinPages(String(docType.min_pages || 1));
    setMaxPages(String(docType.max_pages || 150));
    setThreshold(String(docType.page_threshold || 0));
    setExtraFee(String(docType.extra_page_fee || 0));
    setActive(!!docType.active);
  }, [
    docType.id,
    docType.fixed_price,
    docType.min_pages,
    docType.max_pages,
    docType.page_threshold,
    docType.extra_page_fee,
    docType.active
  ]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(docType.id, {
        fixed_price: parseInt(fixedPrice, 10) || 0,
        min_pages: parseInt(minPages, 10) || 1,
        max_pages: parseInt(maxPages, 10) || 150,
        page_threshold: parseInt(threshold, 10) || 0,
        extra_page_fee: parseInt(extraFee, 10) || 0,
        active
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <tr>
      <td>
        <b>
          <i className={`fa-solid ${docType.icon || 'fa-file'}`} style={{ color: 'var(--primary)' }} /> {docType.name}
        </b>
      </td>
      <td>
        <input
          className="form-input"
          type="number"
          min={0}
          step={1}
          value={fixedPrice}
          onChange={e => setFixedPrice(e.target.value)}
          style={{ width: 105, padding: '7px 10px', fontSize: '.88rem' }}
          aria-label={`Prix fixe ${docType.name}`}
        />
      </td>
      <td>
        <input
          className="form-input"
          type="number"
          min={1}
          value={minPages}
          onChange={e => setMinPages(e.target.value)}
          style={{ width: 70, padding: '7px 10px', fontSize: '.88rem' }}
          aria-label={`Pages minimum ${docType.name}`}
        />
      </td>
      <td>
        <input
          className="form-input"
          type="number"
          min={1}
          value={maxPages}
          onChange={e => setMaxPages(e.target.value)}
          style={{ width: 70, padding: '7px 10px', fontSize: '.88rem' }}
          aria-label={`Pages maximum ${docType.name}`}
        />
      </td>
      <td>
        <input
          className="form-input"
          type="number"
          min={0}
          value={threshold}
          onChange={e => setThreshold(e.target.value)}
          style={{ width: 70, padding: '7px 10px', fontSize: '.88rem' }}
          aria-label={`Seuil de pages ${docType.name}`}
          title="0 = pas de supplément de pages"
        />
      </td>
      <td>
        <input
          className="form-input"
          type="number"
          min={0}
          step={1}
          value={extraFee}
          onChange={e => setExtraFee(e.target.value)}
          style={{ width: 88, padding: '7px 10px', fontSize: '.88rem' }}
          aria-label={`Supplément par page ${docType.name}`}
        />
      </td>
      <td style={{ whiteSpace: 'nowrap' }}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          style={{ padding: '6px 10px', fontSize: '.78rem' }}
          onClick={() => onConfigure(docType)}
          title="Ajouter ou supprimer des détails et options pour ce document"
        >
          <i className="fa-solid fa-sliders" /> {sectionsCount} sect. · {questionsCount} q. · {optionsCount} opt.
        </button>
      </td>
      <td>
        <label className="filter-check" style={{ padding: 0 }}>
          <input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />
        </label>
      </td>
      <td style={{ whiteSpace: 'nowrap' }}>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={handleSave}
          disabled={saving}
          title="Enregistrer les tarifs"
          aria-label="Enregistrer"
          style={{ marginRight: 6 }}
        >
          <i className="fa-regular fa-floppy-disk" />
        </button>
        <button
          type="button"
          className="icon-btn"
          style={{ width: 34, height: 34, color: '#ef4444', display: 'inline-grid' }}
          onClick={() => onDelete(docType)}
          title="Supprimer ce type de document"
          aria-label={`Supprimer ${docType.name}`}
        >
          <i className="fa-regular fa-trash-can" />
        </button>
      </td>
    </tr>
  );
}

function DeadlineRow({
  deadline,
  onSave,
  onDelete
}: {
  deadline: Deadline;
  onSave: (id: string, data: Partial<Deadline>) => Promise<void>;
  onDelete: (id: string) => void;
}) {
  const [label, setLabel] = useState(deadline.label || '');
  const [badge, setBadge] = useState(deadline.badge || '');
  const [description, setDescription] = useState(deadline.description || '');
  const [percent, setPercent] = useState(String(deadline.fee_percent || 0));
  const [fixed, setFixed] = useState(String(deadline.fee_fixed || 0));
  const [order, setOrder] = useState(String(deadline.sort_order || 0));
  const [active, setActive] = useState(!!deadline.active);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLabel(deadline.label || '');
    setBadge(deadline.badge || '');
    setDescription(deadline.description || '');
    setPercent(String(deadline.fee_percent || 0));
    setFixed(String(deadline.fee_fixed || 0));
    setOrder(String(deadline.sort_order || 0));
    setActive(!!deadline.active);
  }, [
    deadline.id,
    deadline.label,
    deadline.badge,
    deadline.description,
    deadline.fee_percent,
    deadline.fee_fixed,
    deadline.sort_order,
    deadline.active
  ]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(deadline.id, {
        label: label.trim(),
        badge: badge.trim(),
        description: description.trim(),
        fee_percent: parseInt(percent, 10) || 0,
        fee_fixed: parseInt(fixed, 10) || 0,
        sort_order: parseInt(order, 10) || 0,
        active
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <tr>
      <td>
        <input
          className="form-input"
          value={label}
          onChange={e => setLabel(e.target.value)}
          style={{ width: 120, padding: '7px 10px', fontSize: '.88rem' }}
          aria-label="Libellé du délai"
        />
      </td>
      <td>
        <input
          className="form-input"
          value={badge}
          onChange={e => setBadge(e.target.value)}
          placeholder="Ex : Prioritaire"
          style={{ width: 112, padding: '7px 10px', fontSize: '.85rem' }}
          aria-label="Badge du délai"
        />
      </td>
      <td>
        <textarea
          className="form-input"
          rows={2}
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder="Description affichée dans le configurateur"
          style={{ minWidth: 230, width: '100%', padding: '6px 10px', fontSize: '.82rem', resize: 'vertical' }}
          aria-label="Description du délai"
        />
      </td>
      <td>
        <input
          className="form-input"
          type="number"
          min={0}
          max={300}
          value={percent}
          onChange={e => setPercent(e.target.value)}
          style={{ width: 78, padding: '7px 10px', fontSize: '.88rem' }}
          aria-label="Supplément %"
        />
      </td>
      <td>
        <input
          className="form-input"
          type="number"
          min={0}
          step={1}
          value={fixed}
          onChange={e => setFixed(e.target.value)}
          style={{ width: 102, padding: '7px 10px', fontSize: '.88rem' }}
          aria-label="Supplément fixe"
        />
      </td>
      <td>
        <input
          className="form-input"
          type="number"
          min={0}
          value={order}
          onChange={e => setOrder(e.target.value)}
          style={{ width: 64, padding: '7px 10px', fontSize: '.88rem' }}
          aria-label="Ordre d'affichage"
        />
      </td>
      <td>
        <label className="filter-check" style={{ padding: 0 }}>
          <input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />
        </label>
      </td>
      <td style={{ whiteSpace: 'nowrap' }}>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={handleSave}
          disabled={saving}
          title="Enregistrer"
          aria-label="Enregistrer"
          style={{ marginRight: 6 }}
        >
          <i className="fa-regular fa-floppy-disk" />
        </button>
        <button
          type="button"
          className="icon-btn"
          style={{ width: 34, height: 34, color: '#ef4444', display: 'inline-grid' }}
          onClick={() => onDelete(deadline.id)}
          title="Supprimer"
        >
          <i className="fa-regular fa-trash-can" />
        </button>
      </td>
    </tr>
  );
}

function DocTypeDelayRow({
  docType,
  onSave
}: {
  docType: DocType;
  onSave: (id: string, data: Partial<DocType>) => Promise<void>;
}) {
  const resolved = resolveDocTypeDelays(docType);
  const [express, setExpress] = useState(resolved.delay_express);
  const [standard, setStandard] = useState(resolved.delay_standard);
  const [prolonge, setProlonge] = useState(resolved.delay_prolonge);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const next = resolveDocTypeDelays(docType);
    setExpress(next.delay_express);
    setStandard(next.delay_standard);
    setProlonge(next.delay_prolonge);
  }, [docType.id, docType.name, docType.delay_express, docType.delay_standard, docType.delay_prolonge]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(docType.id, {
        delay_express: express.trim(),
        delay_standard: standard.trim(),
        delay_prolonge: prolonge.trim()
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <tr>
      <td>
        <b>
          <i className={`fa-solid ${docType.icon || 'fa-file'}`} style={{ color: 'var(--primary)' }} /> {docType.name}
        </b>
      </td>
      <td>
        <input
          className="form-input"
          value={express}
          onChange={e => setExpress(e.target.value)}
          placeholder="Ex : 1–2 jours"
          style={{ width: 175, padding: '7px 10px', fontSize: '.86rem' }}
          aria-label={`Délai Express ${docType.name}`}
        />
      </td>
      <td>
        <input
          className="form-input"
          value={standard}
          onChange={e => setStandard(e.target.value)}
          placeholder="Ex : 3–4 jours"
          style={{ width: 155, padding: '7px 10px', fontSize: '.86rem' }}
          aria-label={`Délai Standard ${docType.name}`}
        />
      </td>
      <td>
        <input
          className="form-input"
          value={prolonge}
          onChange={e => setProlonge(e.target.value)}
          placeholder="Ex : 5–7 jours"
          style={{ width: 155, padding: '7px 10px', fontSize: '.86rem' }}
          aria-label={`Délai Prolongé ${docType.name}`}
        />
      </td>
      <td style={{ whiteSpace: 'nowrap' }}>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={handleSave}
          disabled={saving}
          title="Enregistrer les délais de cette prestation"
          aria-label={`Enregistrer les délais ${docType.name}`}
        >
          <i className="fa-regular fa-floppy-disk" />
        </button>
      </td>
    </tr>
  );
}

export default function AdminPage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { toast, refreshCategories } = useApp();
  const session = Auth.session();

  const [panel, setPanel] = useState<PanelId>(readSavedAdminPanel);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customOrders, setCustomOrders] = useState<CustomOrder[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [docTypes, setDocTypes] = useState<DocType[]>([]);
  const [docTypeConfigs, setDocTypeConfigs] = useState<DocTypeConfigRecord[]>([]);
  const [deadlines, setDeadlines] = useState<Deadline[]>([]);
  const [orderFiles, setOrderFiles] = useState<OrderFile[]>([]);
  const [settings, setSettings] = useState<SettingItem[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [productFiles, setProductFiles] = useState<ProductFile[]>([]);
  const [msgReplies, setMsgReplies] = useState<MessageReply[]>([]);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [siteVisits, setSiteVisits] = useState<SiteVisit[]>([]);
  const [trafficRange, setTrafficRange] = useState<TrafficRange>('7j');
  const [liveTraffic, setLiveTraffic] = useState(true);
  const [refreshingVisits, setRefreshingVisits] = useState(false);
  const [visitsUpdatedAt, setVisitsUpdatedAt] = useState<number>(0);

  // Filters & pagination
  const [prodSearch, setProdSearch] = useState('');
  const [prodTypeFilter, setProdTypeFilter] = useState('');
  const [prodStatusFilter, setProdStatusFilter] = useState('');
  const [prodFreeFilter, setProdFreeFilter] = useState('');
  const [prodPage, setProdPage] = useState(1);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [deletingProducts, setDeletingProducts] = useState(false);
  const prodSelectAllRef = useRef<HTMLInputElement>(null);
  const perPage = 8;

  const [catGroupFilter, setCatGroupFilter] = useState('');
  const [clientSearchInput, setClientSearchInput] = useState('');
  const [clientSearch, setClientSearch] = useState('');
  const [clientRoleFilter, setClientRoleFilter] = useState('');
  const [clientStatusFilter, setClientStatusFilter] = useState('');
  const [msgFilter, setMsgFilter] = useState('');

  const [maxDownloadsInput, setMaxDownloadsInput] = useState('3');
  const [addingDeadline, setAddingDeadline] = useState(false);
  const [newDeadlineLabel, setNewDeadlineLabel] = useState('');
  const [resettingDeadlines, setResettingDeadlines] = useState(false);
  const [addingDocType, setAddingDocType] = useState(false);
  const [seedingDocTypes, setSeedingDocTypes] = useState(false);
  const [newDocName, setNewDocName] = useState('');
  const [newDocIcon, setNewDocIcon] = useState('fa-file-lines');
  const [newDocPrice, setNewDocPrice] = useState('15000');
  const [newDocMinPages, setNewDocMinPages] = useState('1');
  const [newDocMaxPages, setNewDocMaxPages] = useState('100');
  const [newDocThreshold, setNewDocThreshold] = useState('20');
  const [newDocExtraFee, setNewDocExtraFee] = useState('800');
  const [editingDocTypeConfig, setEditingDocTypeConfig] = useState<DocType | null>(null);

  // Modals state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deliveryOrder, setDeliveryOrder] = useState<CustomOrder | null>(null);
  const [inspectingCustomOrder, setInspectingCustomOrder] = useState<CustomOrder | null>(null);
  const [blogModalOpen, setBlogModalOpen] = useState(false);
  const [editingBlog, setEditingBlog] = useState<BlogPost | null>(null);
  const [testimonialModalOpen, setTestimonialModalOpen] = useState(false);
  const [editingTestimonial, setEditingTestimonial] = useState<Testimonial | null>(null);
  const [selectedClient, setSelectedClient] = useState<User | null>(null);
  const [conversationMsg, setConversationMsg] = useState<Message | null>(null);

  // Writers management form state
  const [addingWriterOpen, setAddingWriterOpen] = useState(false);
  const [writerName, setWriterName] = useState('');
  const [writerEmail, setWriterEmail] = useState('');
  const [writerPhone, setWriterPhone] = useState('');
  const [writerPassword, setWriterPassword] = useState('');
  const [writerSendEmail, setWriterSendEmail] = useState(true);
  const [writerCreating, setWriterCreating] = useState(false);
  const [promoteUserId, setPromoteUserId] = useState('');
  const [writerPromoting, setWriterPromoting] = useState(false);

  // Confirm modal state (avoids sandboxed window.confirm issues)
  const [confirmState, setConfirmState] = useState<{
    message: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);

  const [globalQuery, setGlobalQuery] = useState('');
  const [chartRange, setChartRange] = useState<'7j' | '30j'>('7j');
  const [ordersViewFilter, setOrdersViewFilter] = useState('');
  const [intelTab, setIntelTab] = useState<'clients' | 'downloads' | 'audit'>('clients');
  const [refreshing, setRefreshing] = useState(false);
  const [clearingData, setClearingData] = useState(false);

  const mountedRef = useRef(true);
  const lastSyncRef = useRef(0);
  const syncInFlightRef = useRef(false);
  const visitsSyncInFlightRef = useRef(false);
  const dataSigsRef = useRef<Record<string, string>>({});
  const inlineAddOpenRef = useRef(false);
  inlineAddOpenRef.current = Boolean(addingDeadline || addingDocType);
  const modalOpenRef = useRef(false);
  modalOpenRef.current = Boolean(
    productModalOpen ||
      categoryModalOpen ||
      blogModalOpen ||
      testimonialModalOpen ||
      deliveryOrder ||
      inspectingCustomOrder ||
      selectedClient ||
      conversationMsg ||
      editingDocTypeConfig ||
      confirmState
  );

  // Chart refs
  const salesCanvasRef = useRef<HTMLCanvasElement>(null);
  const revAreaCanvasRef = useRef<HTMLCanvasElement>(null);
  const catCanvasRef = useRef<HTMLCanvasElement>(null);
  const topCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    applySeoMeta({
      title: 'Administration — WEMANTCHE REDACTION',
      description: 'Console d’administration WEMANTCHE REDACTION.',
      canonicalPath: '/admin',
      noindex: true
    });
    if (!Auth.isAdmin()) {
      navigate('/admin-login', { replace: true });
      return;
    }
    let active = true;
    void Auth.restoreSession().then(restored => {
      if (!active) return;
      if (!restored || !Auth.isAdmin()) {
        toast('Session administrateur expirée. Veuillez vous reconnecter.', 'info');
        navigate('/admin-login', { replace: true });
      }
    });
    return () => {
      active = false;
    };
  }, [navigate, toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      setClientSearch(clientSearchInput.trim().toLowerCase());
    }, 250);
    return () => clearTimeout(t);
  }, [clientSearchInput]);

  const logAction = useCallback((action: string, target?: string, details?: string) => {
    try {
      const s = Auth.session();
      API.create<AdminLog>('admin_logs', {
        admin_email: s?.email || 'admin',
        action,
        target: target || '',
        details: details || '',
        created_ts: Date.now()
      })
        .then(row => setLogs(prev => [row, ...prev]))
        .catch(() => {});
    } catch {
      // non-blocking
    }
  }, []);

  const removeRowsInBatches = useCallback(async (table: string, ids: string[]) => {
    const chunkSize = 15;
    for (let i = 0; i < ids.length; i += chunkSize) {
      const slice = ids.slice(i, i + chunkSize);
      await Promise.all(slice.map(id => API.remove(table, id).catch(() => {})));
    }
  }, []);

  const handleClearNotifs = () => {
    if (!notifs.length) return;
    askConfirm(`Effacer toutes les notifications administrateur (${notifs.length}) ?`, async () => {
      setClearingData(true);
      try {
        await removeRowsInBatches('notifications', notifs.map(n => n.id));
        setNotifs([]);
        toast('Notifications administrateur effacées.', 'info');
      } catch {
        toast('Erreur lors de la suppression des notifications.', 'error');
      } finally {
        setClearingData(false);
      }
    });
  };

  const handleClearLogs = () => {
    if (!logs.length) return;
    askConfirm(`Effacer tout le journal des actions administrateur (${logs.length}) ?`, async () => {
      setClearingData(true);
      try {
        await removeRowsInBatches('admin_logs', logs.map(l => l.id));
        setLogs([]);
        toast("Journal d'audit administrateur effacé.", 'info');
      } catch {
        toast('Erreur lors de la suppression du journal.', 'error');
      } finally {
        setClearingData(false);
      }
    });
  };

  const handleClearVisits = () => {
    if (!siteVisits.length) return;
    askConfirm(`Réinitialiser toutes les statistiques de visites enregistrées (${siteVisits.length}) ?`, async () => {
      setClearingData(true);
      try {
        await removeRowsInBatches('site_visits', siteVisits.map(v => v.id));
        setSiteVisits([]);
        toast('Statistiques d’audience réinitialisées.', 'info');
      } catch {
        toast('Erreur lors de la suppression des visites.', 'error');
      } finally {
        setClearingData(false);
      }
    });
  };

  const handleClearActivityData = () => {
    askConfirm(
      'Effacer toutes les données d’activité (commandes, commandes sur mesure, livrables, avis, messages, comptes clients, notifications et journal admin) ? Les comptes administrateur, catégories, tarifs et le catalogue seront conservés.',
      async () => {
        setClearingData(true);
        try {
          const allNotifsRes = await API.list<NotificationItem>('notifications', { limit: 2000 }).catch(() => ({
            data: notifs
          }));
          const allNotifIds = (allNotifsRes.data || []).filter(n => !n.deleted).map(n => n.id);
          const clientIds = users.filter(u => u.role === 'client').map(u => u.id);

          await Promise.all([
            removeRowsInBatches('orders', orders.map(o => o.id)),
            removeRowsInBatches('custom_orders', customOrders.map(o => o.id)),
            removeRowsInBatches('order_files', orderFiles.map(f => f.id)),
            removeRowsInBatches('reviews', reviews.map(r => r.id)),
            removeRowsInBatches('messages', messages.map(m => m.id)),
            removeRowsInBatches('message_replies', msgReplies.map(r => r.id)),
            removeRowsInBatches('notifications', allNotifIds),
            removeRowsInBatches('admin_logs', logs.map(l => l.id)),
            removeRowsInBatches('users', clientIds)
          ]);

          const productsToReset = products.filter(
            p => (p.downloads || 0) > 0 || (p.rating || 0) > 0 || (p.reviews_count || 0) > 0
          );
          for (let i = 0; i < productsToReset.length; i += 10) {
            await Promise.all(
              productsToReset
                .slice(i, i + 10)
                .map(p => API.update('products', p.id, { downloads: 0, rating: 0, reviews_count: 0 }).catch(() => {}))
            );
          }

          setOrders([]);
          setCustomOrders([]);
          setOrderFiles([]);
          setReviews([]);
          setMessages([]);
          setMsgReplies([]);
          setNotifs([]);
          setLogs([]);
          setUsers(prev => prev.filter(u => u.role !== 'client'));
          setProducts(prev => prev.map(p => ({ ...p, downloads: 0, rating: 0, reviews_count: 0 })));
          toast("Toutes les données d'activité admin ont été effacées.", 'info');
        } catch {
          toast("Erreur lors de l'effacement des données.", 'error');
        } finally {
          setClearingData(false);
        }
      }
    );
  };

  const handleClearEditorialCatalog = () => {
    askConfirm(
      'Supprimer tous les produits, fichiers produits, articles de blog et témoignages ? Les comptes administrateur, catégories et tarifs resteront intacts.',
      async () => {
        setClearingData(true);
        try {
          await Promise.all([
            removeRowsInBatches('products', products.map(p => p.id)),
            removeRowsInBatches('product_files', productFiles.map(f => f.id)),
            removeRowsInBatches('blog_posts', blogPosts.map(b => b.id)),
            removeRowsInBatches('testimonials', testimonials.map(t => t.id))
          ]);
          setProducts([]);
          setProductFiles([]);
          setBlogPosts([]);
          setTestimonials([]);
          toast('Catalogue et contenus éditoriaux effacés.', 'info');
        } catch {
          toast("Erreur lors de l'effacement du catalogue.", 'error');
        } finally {
          setClearingData(false);
        }
      }
    );
  };

  const commitIfChanged = useCallback(<T,>(key: string, nextVal: T, setter: React.Dispatch<React.SetStateAction<T>>): boolean => {
    let sig = '';
    try {
      sig = JSON.stringify(nextVal);
    } catch {
      setter(nextVal);
      return true;
    }
    if (dataSigsRef.current[key] === sig) return false;
    dataSigsRef.current[key] = sig;
    setter(nextVal);
    return true;
  }, []);

  const loadAdminData = useCallback(
    async ({ silent = false, manual = false }: { silent?: boolean; manual?: boolean } = {}) => {
      if (!Auth.isAdmin()) return;
      if (syncInFlightRef.current && !manual) return;
      syncInFlightRef.current = true;
      if (manual) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }
      try {
        const listOpts = { force: manual || silent };
        const [p, c, o, co, r, m, b, t, dt, dtc, dl, of_, st, us, pfl, mr, nt, lg, sv] = await Promise.all([
          API.list<Product>('products', { limit: 2000 }, listOpts),
          API.list<Category>('categories', { limit: 2000 }, listOpts),
          API.list<Order>('orders', { limit: 2000 }, listOpts),
          API.list<CustomOrder>('custom_orders', { limit: 2000 }, listOpts),
          API.list<Review>('reviews', { limit: 2000 }, listOpts),
          API.list<Message>('messages', { limit: 2000 }, listOpts),
          API.list<BlogPost>('blog_posts', { limit: 2000 }, listOpts),
          API.list<Testimonial>('testimonials', { limit: 2000 }, listOpts),
          API.list<DocType>('doc_types', { limit: 2000 }, listOpts),
          API.list<DocTypeConfigRecord>('doc_type_configs', { limit: 2000 }, listOpts).catch(() => ({
            data: [] as DocTypeConfigRecord[]
          })),
          API.list<Deadline>('deadlines', { limit: 2000 }, listOpts),
          API.list<OrderFile>('order_files', { limit: 2000 }, listOpts),
          API.list<SettingItem>('settings', { limit: 2000 }, listOpts),
          API.list<User>('users', { limit: 2000 }, listOpts),
          API.list<ProductFile>('product_files', { limit: 2000 }, listOpts),
          API.list<MessageReply>('message_replies', { limit: 2000 }, listOpts),
          API.list<NotificationItem>('notifications', { limit: 2000 }, listOpts),
          API.list<AdminLog>('admin_logs', { limit: 2000 }, listOpts),
          API.list<SiteVisit>('site_visits', { limit: 2000 }, listOpts).catch(() => ({ data: [] as SiteVisit[] }))
        ]);
        if (!mountedRef.current) return;
        const keep = <T extends { deleted?: boolean }>(res: { data: T[] }) =>
          (res.data || []).filter(x => !x.deleted);
        const allUsers = keep(us);
        const adminEmails = new Set([
          'admin@wemantche.com',
          ...allUsers
            .filter(u => ['admin', 'super_admin', 'moderateur', 'support'].includes(u.role))
            .map(u => (u.email || '').toLowerCase())
            .filter(Boolean)
        ]);
        const loadedSettings = keep(st);
        const maxDlSetting = loadedSettings.find(x => x.key === 'max_downloads');

        const keptProducts = keep(p);
        const keptCategories = keep(c);
        const keptProductIdSet = new Set(keptProducts.map(item => item.id));

        if (commitIfChanged('products', keptProducts, setProducts)) {
          setSelectedProductIds(prev => prev.filter(id => keptProductIdSet.has(id)));
        }
        if (commitIfChanged('categories', keptCategories, setCategories)) {
          void refreshCategories(keptCategories);
        }
        commitIfChanged('orders', keep(o), setOrders);
        commitIfChanged('custom_orders', keep(co), setCustomOrders);
        commitIfChanged('reviews', keep(r), setReviews);
        commitIfChanged('messages', keep(m), setMessages);
        commitIfChanged('blog_posts', keep(b), setBlogPosts);
        commitIfChanged('testimonials', keep(t), setTestimonials);
        commitIfChanged(
          'doc_types',
          keep(dt).sort((a, b2) => (a.sort_order || 0) - (b2.sort_order || 0)),
          setDocTypes
        );
        commitIfChanged('doc_type_configs', keep(dtc), setDocTypeConfigs);
        commitIfChanged(
          'deadlines',
          keep(dl).sort((a, b2) => (a.sort_order || 0) - (b2.sort_order || 0)),
          setDeadlines
        );
        commitIfChanged('order_files', keep(of_), setOrderFiles);
        if (commitIfChanged('settings', loadedSettings, setSettings) && maxDlSetting && !isAdminInputFocused()) {
          setMaxDownloadsInput(String(parseInt(maxDlSetting.value, 10) || 3));
        }
        commitIfChanged('users', allUsers, setUsers);
        commitIfChanged(
          'product_files',
          keep(pfl).sort((a, b2) => (a.sort_order || 0) - (b2.sort_order || 0)),
          setProductFiles
        );
        commitIfChanged(
          'message_replies',
          keep(mr).sort((a, b2) => (a.created_ts || 0) - (b2.created_ts || 0)),
          setMsgReplies
        );
        commitIfChanged(
          'notifications',
          keep(nt)
            .filter(n => adminEmails.has((n.user_email || '').toLowerCase()))
            .sort((a, b2) => (b2.created_ts || 0) - (a.created_ts || 0)),
          setNotifs
        );
        commitIfChanged(
          'admin_logs',
          keep(lg).sort((a, b2) => (b2.created_ts || 0) - (a.created_ts || 0)),
          setLogs
        );
        const sortedVisits = keep(sv).sort(
          (a, b2) => Number(b2.visited_ts || b2.created_at || 0) - Number(a.visited_ts || a.created_at || 0)
        );
        if (commitIfChanged('site_visits', sortedVisits, setSiteVisits) || manual) {
          setVisitsUpdatedAt(Date.now());
        }
        lastSyncRef.current = Date.now();
        if (manual) toast('Données actualisées.');
      } catch (err) {
        console.error(err);
        if (!silent || manual) toast('Erreur de chargement des données.', 'error');
      } finally {
        syncInFlightRef.current = false;
        if (mountedRef.current) {
          setLoading(false);
          if (manual) setRefreshing(false);
        }
      }
    },
    [commitIfChanged, refreshCategories, toast]
  );

  const refreshVisitsOnly = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!Auth.isAdmin()) return;
      if (visitsSyncInFlightRef.current) return;
      visitsSyncInFlightRef.current = true;
      if (!silent) setRefreshingVisits(true);
      try {
        const sv = await API.list<SiteVisit>('site_visits', { limit: 2000 }, { force: true });
        if (!mountedRef.current) return;
        const kept = (sv.data || [])
          .filter(x => !x.deleted)
          .sort((a, b2) => Number(b2.visited_ts || b2.created_at || 0) - Number(a.visited_ts || a.created_at || 0));
        if (commitIfChanged('site_visits', kept, setSiteVisits) || !silent) {
          setVisitsUpdatedAt(Date.now());
        }
      } catch {
        // Non-blocking background sync
      } finally {
        visitsSyncInFlightRef.current = false;
        if (mountedRef.current && !silent) setRefreshingVisits(false);
      }
    },
    [commitIfChanged]
  );

  useEffect(() => {
    mountedRef.current = true;
    void loadAdminData();

    const syncIfStale = () => {
      if (modalOpenRef.current || inlineAddOpenRef.current || isAdminInputFocused()) return;
      if (Date.now() - lastSyncRef.current >= 120000) {
        void loadAdminData({ silent: true });
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncIfStale();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(() => {
      if (!document.hidden && !modalOpenRef.current && !inlineAddOpenRef.current && !isAdminInputFocused()) {
        void loadAdminData({ silent: true });
      }
    }, 60000);

    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, [loadAdminData]);

  useEffect(() => {
    if (!liveTraffic) return;
    const liveTimer = window.setInterval(() => {
      if (
        !document.hidden &&
        !modalOpenRef.current &&
        !isAdminInputFocused() &&
        (panel === 'admin-dashboard' || panel === 'admin-traffic')
      ) {
        void refreshVisitsOnly({ silent: true });
      }
    }, 15000);
    return () => window.clearInterval(liveTimer);
  }, [liveTraffic, panel, refreshVisitsOnly]);

  const salesSeries = useMemo(
    () => computeSalesSeries(orders, customOrders, chartRange),
    [orders, customOrders, chartRange]
  );

  const adminMetrics = useMemo(
    () =>
      computeAdminMetrics({
        orders,
        customOrders,
        products,
        categories,
        users,
        reviews,
        messages,
        notifs,
        orderFiles
      }),
    [orders, customOrders, products, categories, users, reviews, messages, notifs, orderFiles]
  );

  const dashboardTraffic = useMemo(
    () => computeTrafficAnalytics(siteVisits, '7j'),
    [siteVisits]
  );

  const paidCustomOrders = useMemo(
    () => customOrders.filter(o => isCustomOrderPaid(o)),
    [customOrders]
  );

  const paymentHistorySummary = useMemo(
    () => buildPaymentHistoryEntries(orders, customOrders),
    [orders, customOrders]
  );

  // Render Charts when on dashboard and data loaded
  useEffect(() => {
    if (loading || panel !== 'admin-dashboard') return;

    const gridColor = 'rgba(15,23,42,.06)';
    const textColor = '#64748b';
    Chart.defaults.color = textColor;
    Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";

    const { days, sales, hasSales } = salesSeries;
    const maxSale = Math.max(...sales, 1);
    const barColors = sales.map(v => (v === maxSale && v > 0 ? '#0f172a' : '#0284c7'));

    const charts: Chart[] = [];

    if (hasSales && salesCanvasRef.current) {
      charts.push(
        new Chart(salesCanvasRef.current, {
          type: 'bar',
          data: {
            labels: days,
            datasets: [
              {
                label: 'Ventes (FCFA)',
                data: sales,
                backgroundColor: barColors,
                borderRadius: 6,
                borderSkipped: false,
                barPercentage: 0.62,
                categoryPercentage: 0.8
              }
            ]
          },
          options: {
            animation: false,
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              y: {
                beginAtZero: true,
                border: { display: false },
                grid: { color: gridColor }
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

    if (hasSales && revAreaCanvasRef.current) {
      const ctx = revAreaCanvasRef.current.getContext('2d');
      let areaFill: CanvasGradient | string = 'rgba(2, 132, 199, 0.18)';
      if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 0, 120);
        grad.addColorStop(0, 'rgba(2, 132, 199, 0.28)');
        grad.addColorStop(1, 'rgba(2, 132, 199, 0.01)');
        areaFill = grad;
      }
      charts.push(
        new Chart(revAreaCanvasRef.current, {
          type: 'line',
          data: {
            labels: days,
            datasets: [
              {
                label: 'Revenus (FCFA)',
                data: sales,
                borderColor: '#0f172a',
                borderWidth: 2,
                backgroundColor: areaFill,
                fill: true,
                tension: 0.35,
                pointRadius: 2.5,
                pointHoverRadius: 4,
                pointBackgroundColor: '#0284c7'
              }
            ]
          },
          options: {
            animation: false,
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

    const catCounts = adminMetrics.categoryDownloads;

    if (adminMetrics.hasDownloads && catCanvasRef.current) {
      charts.push(
        new Chart(catCanvasRef.current, {
          type: 'doughnut',
          data: {
            labels: Object.keys(catCounts),
            datasets: [
              {
                data: Object.values(catCounts),
                backgroundColor: ['#2563eb', '#0f172a', '#10b981', '#f59e0b', '#f43f5e', '#06b6d4', '#60a5fa', '#059669']
              }
            ]
          },
          options: {
            animation: false,
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } }
          }
        })
      );
    }

    const top = adminMetrics.topProducts;
    if (adminMetrics.hasDownloads && topCanvasRef.current) {
      charts.push(
        new Chart(topCanvasRef.current, {
          type: 'bar',
          data: {
            labels: top.map(p => p.title.slice(0, 28) + '…'),
            datasets: [
              {
                label: 'Téléchargements',
                data: top.map(p => p.downloads || 0),
                backgroundColor: '#0f172a',
                borderRadius: 6
              }
            ]
          },
          options: {
            animation: false,
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { x: { grid: { color: gridColor } }, y: { grid: { display: false } } }
          }
        })
      );
    }

    return () => {
      charts.forEach(c => c.destroy());
    };
  }, [loading, panel, salesSeries, adminMetrics]);

  const askConfirm = (message: string, onConfirm: () => Promise<void> | void) => {
    setConfirmState({ message, onConfirm });
  };

  // Derived dashboard KPIs & operational queues
  const {
    paidOrdersCount,
    pendingOrdersCount,
    totalRevenue,
    avgOrderValue,
    totalDownloads,
    hasDownloads,
    publishedProductsCount,
    pendingReviewsCount,
    pendingCustomCount,
    activeCustomCount,
    newUsersCount,
    unreadAdminNotifs,
    unreadMessagesCount
  } = adminMetrics;
  const activeCustomList = useMemo(
    () =>
      [...paidCustomOrders]
        .filter(o => o.status !== 'terminée' && o.status !== 'annulée')
        .sort((a, b) => (b.created_at || 0) - (a.created_at || 0))
        .slice(0, 5),
    [paidCustomOrders]
  );
  const clientUsers = useMemo(() => users.filter(u => u.role === 'client'), [users]);
  const writers = useMemo(() => users.filter(u => u.role === 'redacteur'), [users]);
  const activeWriters = useMemo(() => writers.filter(w => (w.status || 'actif') === 'actif'), [writers]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);

  // Product filtering & pagination
  const productTypes = useMemo(() => [...new Set(products.map(p => p.type))].sort(), [products]);
  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter(p => {
      if (q && !(p.title || '').toLowerCase().includes(q) && !(p.author || '').toLowerCase().includes(q)) return false;
      if (prodTypeFilter && p.type !== prodTypeFilter) return false;
      if (prodStatusFilter && p.status !== prodStatusFilter) return false;
      if (prodFreeFilter === 'free' && !p.is_free) return false;
      if (prodFreeFilter === 'paid' && p.is_free) return false;
      return true;
    });
  }, [products, prodSearch, prodTypeFilter, prodStatusFilter, prodFreeFilter]);

  const totalProdPages = Math.max(1, Math.ceil(filteredProducts.length / perPage));
  const safeProdPage = Math.min(prodPage, totalProdPages);
  const pagedProducts = filteredProducts.slice((safeProdPage - 1) * perPage, safeProdPage * perPage);

  const selectedProductSet = useMemo(() => new Set(selectedProductIds), [selectedProductIds]);
  const pagedSelectedCount = pagedProducts.filter(p => selectedProductSet.has(p.id)).length;
  const allPagedSelected = pagedProducts.length > 0 && pagedSelectedCount === pagedProducts.length;
  const somePagedSelected = pagedSelectedCount > 0 && !allPagedSelected;
  const allFilteredSelected =
    filteredProducts.length > 0 && filteredProducts.every(p => selectedProductSet.has(p.id));

  useEffect(() => {
    if (prodSelectAllRef.current) {
      prodSelectAllRef.current.indeterminate = somePagedSelected;
    }
  }, [somePagedSelected]);

  // Categories filtered & sorted
  const filteredCategories = useMemo(() => {
    const groups = ['Académique', 'Professionnel', 'Scolaire'];
    return categories
      .filter(c => !catGroupFilter || c.group === catGroupFilter)
      .sort(
        (a, b) =>
          groups.indexOf(a.group || '') - groups.indexOf(b.group || '') ||
          (a.name || '').localeCompare(b.name || '')
      );
  }, [categories, catGroupFilter]);

  // Clients filtered
  const filteredClients = useMemo(() => {
    let list = [...users].sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    if (clientSearch) {
      list = list.filter(
        u =>
          (u.name || '').toLowerCase().includes(clientSearch) ||
          (u.first_name || '').toLowerCase().includes(clientSearch) ||
          (u.email || '').toLowerCase().includes(clientSearch) ||
          (u.phone || '').toLowerCase().includes(clientSearch)
      );
    }
    if (clientRoleFilter) list = list.filter(u => (u.role || 'client') === clientRoleFilter);
    if (clientStatusFilter) list = list.filter(u => (u.status || 'actif') === clientStatusFilter);
    return list;
  }, [users, clientSearch, clientRoleFilter, clientStatusFilter]);

  const qGlobal = globalQuery.trim().toLowerCase();

  const parseOrderItems = (rawItems: unknown): { title: string; qty: number }[] => {
    if (!Array.isArray(rawItems)) return [];
    const parsed: { title: string; qty: number }[] = [];
    for (const entry of rawItems) {
      try {
        const obj = typeof entry === 'string' ? JSON.parse(entry) : entry;
        if (obj && typeof obj === 'object' && obj.title) {
          parsed.push({ title: String(obj.title), qty: Math.max(1, Number(obj.qty) || 1) });
        }
      } catch {
        if (typeof entry === 'string' && entry.trim()) parsed.push({ title: entry.trim(), qty: 1 });
      }
    }
    return parsed;
  };

  const filteredAdminOrders = useMemo(() => {
    const sorted = [...orders].sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    if (!qGlobal) return sorted;
    return sorted.filter(o => {
      const itemsText = parseOrderItems(o.items)
        .map(it => it.title)
        .join(' ')
        .toLowerCase();
      return (
        (o.order_number || '').toLowerCase().includes(qGlobal) ||
        (o.customer_name || '').toLowerCase().includes(qGlobal) ||
        (o.customer_email || '').toLowerCase().includes(qGlobal) ||
        (o.status || '').toLowerCase().includes(qGlobal) ||
        itemsText.includes(qGlobal)
      );
    });
  }, [orders, qGlobal]);

  const filteredAdminCustom = useMemo(() => {
    const sorted = [...paidCustomOrders].sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    if (!qGlobal) return sorted;
    return sorted.filter(
      o =>
        (o.order_number || '').toLowerCase().includes(qGlobal) ||
        (o.customer_name || '').toLowerCase().includes(qGlobal) ||
        (o.customer_email || '').toLowerCase().includes(qGlobal) ||
        (o.doc_type || '').toLowerCase().includes(qGlobal) ||
        (o.subject || '').toLowerCase().includes(qGlobal)
    );
  }, [paidCustomOrders, qGlobal]);

  // Messages filtered
  const filteredMessages = useMemo(() => {
    const sorted = [...messages].sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    const base = msgFilter ? sorted.filter(m => m.status === msgFilter) : sorted.filter(m => m.status !== 'archivé');
    if (!qGlobal) return base;
    return base.filter(
      m =>
        (m.name || '').toLowerCase().includes(qGlobal) ||
        (m.email || '').toLowerCase().includes(qGlobal) ||
        (m.subject || '').toLowerCase().includes(qGlobal) ||
        (m.message || '').toLowerCase().includes(qGlobal)
    );
  }, [messages, msgFilter, qGlobal]);

  const clientOrdersOf = (email: string) => {
    const e = (email || '').toLowerCase();
    return orders.filter(o => (o.customer_email || '').toLowerCase() === e);
  };
  const clientCustomOf = (email: string) => {
    const e = (email || '').toLowerCase();
    return customOrders.filter(o => (o.customer_email || '').toLowerCase() === e);
  };
  const clientDownloadsOf = (user: User) => getClientDownloadCount(user, orders, customOrders, orderFiles);

  // Handlers
  const handleLogout = () => {
    Auth.logout();
    toast('Déconnexion administrateur.', 'info');
    setTimeout(() => navigate('/connexion', { replace: true }), 400);
  };

  const handleDuplicateProduct = async (src: Product) => {
    try {
      const { id: _id, created_at: _ca, updated_at: _ua, ...copy } = src;
      const created = await API.create<Product>('products', {
        ...copy,
        title: `${copy.title} (copie)`,
        status: 'brouillon',
        rating: 0,
        reviews_count: 0,
        downloads: 0
      });
      const files = productFiles.filter(f => f.product_id === src.id);
      const createdFiles: ProductFile[] = [];
      for (const f of files) {
        const { id: _fid, ...fcopy } = f;
        const row = await API.create<ProductFile>('product_files', { ...fcopy, product_id: created.id });
        createdFiles.push(row);
      }
      setProducts(prev => [...prev, created]);
      if (createdFiles.length) setProductFiles(prev => [...prev, ...createdFiles]);
      logAction('Duplication produit', created.id, copy.title);
      toast(
        `Produit dupliqué (en brouillon${files.length ? `, ${files.length} fiche(s) copiée(s)` : ''}).`
      );
    } catch {
      toast('Erreur lors de la duplication.', 'error');
    }
  };

  const handleToggleProduct = async (p: Product) => {
    const next: Product['status'] = p.status === 'désactivé' ? 'publié' : 'désactivé';
    try {
      await API.update('products', p.id, { status: next });
      setProducts(prev => prev.map(x => (x.id === p.id ? { ...x, status: next } : x)));
      logAction(next === 'désactivé' ? 'Désactivation produit' : 'Réactivation produit', p.id, p.title);
      toast(`Produit ${next === 'désactivé' ? 'désactivé' : 'réactivé'}.`);
    } catch {
      toast('Erreur.', 'error');
    }
  };

  const handleDeleteProduct = (p: Product) => {
    askConfirm(`Supprimer le produit « ${p.title} » ?`, async () => {
      setDeletingProducts(true);
      try {
        const relatedFileIds = productFiles.filter(f => f.product_id === p.id).map(f => f.id);
        await API.remove('products', p.id);
        if (relatedFileIds.length) {
          await removeRowsInBatches('product_files', relatedFileIds);
          setProductFiles(prev => prev.filter(f => f.product_id !== p.id));
        }
        setProducts(prev => prev.filter(x => x.id !== p.id));
        setSelectedProductIds(prev => prev.filter(id => id !== p.id));
        logAction('Suppression produit', p.id, p.title);
        toast('Produit supprimé.', 'info');
      } catch {
        toast('Erreur lors de la suppression du produit.', 'error');
      } finally {
        setDeletingProducts(false);
      }
    });
  };

  const toggleProductSelection = (productId: string) => {
    setSelectedProductIds(prev =>
      prev.includes(productId) ? prev.filter(id => id !== productId) : [...prev, productId]
    );
  };

  const toggleSelectPagedProducts = () => {
    const pageIds = pagedProducts.map(p => p.id);
    if (!pageIds.length) return;
    if (allPagedSelected) {
      const pageSet = new Set(pageIds);
      setSelectedProductIds(prev => prev.filter(id => !pageSet.has(id)));
    } else {
      setSelectedProductIds(prev => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const selectAllFilteredProducts = () => {
    setSelectedProductIds(prev => Array.from(new Set([...prev, ...filteredProducts.map(p => p.id)])));
  };

  const clearProductSelection = () => {
    setSelectedProductIds([]);
  };

  const handleDeleteSelectedProducts = () => {
    const targets = products.filter(p => selectedProductSet.has(p.id));
    if (!targets.length) return;
    const targetIds = targets.map(p => p.id);
    const targetSet = new Set(targetIds);
    askConfirm(
      `Supprimer définitivement ${targets.length} produit(s) sélectionné(s)${
        targets.length <= 3 ? ` (${targets.map(p => p.title).join(', ')})` : ''
      } ?`,
      async () => {
        setDeletingProducts(true);
        try {
          const relatedFileIds = productFiles.filter(f => targetSet.has(f.product_id)).map(f => f.id);
          await Promise.all([
            removeRowsInBatches('products', targetIds),
            removeRowsInBatches('product_files', relatedFileIds)
          ]);
          setProducts(prev => prev.filter(p => !targetSet.has(p.id)));
          setProductFiles(prev => prev.filter(f => !targetSet.has(f.product_id)));
          setSelectedProductIds(prev => prev.filter(id => !targetSet.has(id)));
          logAction(
            'Suppression produits en lot',
            `${targetIds.length} produit(s)`,
            targets
              .slice(0, 4)
              .map(p => p.title)
              .join(', ')
          );
          toast(`${targetIds.length} produit(s) supprimé(s).`, 'info');
        } catch {
          toast('Erreur lors de la suppression des produits sélectionnés.', 'error');
        } finally {
          setDeletingProducts(false);
        }
      }
    );
  };

  const docTypeConfigsMap = useMemo(
    () => parseDocTypeConfigsMap(settings, docTypeConfigs),
    [settings, docTypeConfigs]
  );

  const saveDocTypeConfigsMap = useCallback(
    async (nextMap: Record<string, Partial<DocTypeCustomConfig>>) => {
      const existing = settings.find(x => x.key === SUR_MESURE_DOC_CONFIGS_KEY);
      if (!existing) return;
      const serialized = JSON.stringify(nextMap);
      await API.update('settings', existing.id, { value: serialized });
      setSettings(prev => prev.map(x => (x.id === existing.id ? { ...x, value: serialized } : x)));
    },
    [settings]
  );

  const saveDocTypeConfigRow = useCallback(
    async (docTypeId: string, nextConfig: DocTypeCustomConfig, docTypeName = '') => {
      const record = docTypeConfigToRecord(docTypeId, nextConfig, docTypeName);
      const existing = docTypeConfigs.find(
        c => !c.deleted && (c.doc_type_id === docTypeId || c.id === record.id)
      );
      if (existing) {
        const updated = await API.update<DocTypeConfigRecord>('doc_type_configs', existing.id, record);
        setDocTypeConfigs(prev => prev.map(c => (c.id === existing.id ? { ...c, ...record, ...updated } : c)));
      } else {
        const created = await API.create<DocTypeConfigRecord>('doc_type_configs', {
          ...record,
          id: buildDocTypeConfigRecordId(docTypeId)
        });
        setDocTypeConfigs(prev => [...prev.filter(c => c.id !== created.id), created]);
      }
    },
    [docTypeConfigs]
  );

  const handleSaveDocTypeConfig = async (docType: DocType, nextConfig: DocTypeCustomConfig) => {
    await saveDocTypeConfigRow(docType.id, nextConfig, docType.name);
    const nextMap = {
      ...docTypeConfigsMap,
      [docType.id]: nextConfig
    };
    await saveDocTypeConfigsMap(nextMap);
    logAction(
      'Configuration sur mesure',
      docType.id,
      `${docType.name} (${nextConfig.sections?.length || 0} sections, ${nextConfig.extras.length} options)`
    );
    toast(`Configuration enregistrée pour « ${docType.name} ».`);
  };

  const handleSaveDocType = async (id: string, data: Partial<DocType>) => {
    const isDelayOnly = data.min_pages === undefined && data.max_pages === undefined && data.fixed_price === undefined;
    if (!isDelayOnly && (data.min_pages || 1) > (data.max_pages || 150)) {
      toast('Le minimum de pages doit être ≤ au maximum.', 'error');
      return;
    }
    try {
      await API.update('doc_types', id, data);
      setDocTypes(prev => prev.map(d => (d.id === id ? { ...d, ...data } : d)));
      if (data.name) {
        const cfgRow = docTypeConfigs.find(c => !c.deleted && c.doc_type_id === id);
        if (cfgRow) {
          API.update('doc_type_configs', cfgRow.id, { doc_type_name: data.name }).catch(() => {});
          setDocTypeConfigs(prev =>
            prev.map(c => (c.id === cfgRow.id ? { ...c, doc_type_name: data.name } : c))
          );
        }
      }
      const target = docTypes.find(d => d.id === id);
      if (isDelayOnly) {
        logAction(
          'Modification délais prestation',
          id,
          `${target?.name || id} (${data.delay_express || ''} / ${data.delay_standard || ''} / ${data.delay_prolonge || ''})`
        );
        toast(`Délais mis à jour pour « ${target?.name || id} ».`);
      } else {
        logAction('Modification tarif', id, `${target?.name || id} (${data.fixed_price ?? 0} FCFA)`);
        toast('Tarif mis à jour.');
      }
    } catch {
      toast('Erreur de mise à jour.', 'error');
    }
  };

  const handleCreateDocType = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newDocName.trim();
    if (!name) {
      toast('Veuillez saisir le nom du type de document.', 'error');
      return;
    }
    const minPages = Math.max(1, parseInt(newDocMinPages, 10) || 1);
    const maxPages = Math.max(minPages, parseInt(newDocMaxPages, 10) || 100);
    const fixedPrice = Math.max(0, parseInt(newDocPrice, 10) || 0);
    const threshold = Math.max(0, parseInt(newDocThreshold, 10) || 0);
    const extraFee = Math.max(0, parseInt(newDocExtraFee, 10) || 0);

    const baseId = `dt-${slugify(name) || 'doc'}`;
    let newId = baseId;
    if (docTypes.some(d => d.id === newId)) {
      newId = `${baseId}-${Date.now().toString().slice(-4)}`;
    }

    try {
      const defaultDelays = getDefaultDocTypeDelays({ id: newId, name });
      const created = await API.create<DocType>('doc_types', {
        id: newId,
        name,
        icon: newDocIcon || 'fa-file-lines',
        fixed_price: fixedPrice,
        page_threshold: threshold,
        extra_page_fee: extraFee,
        min_pages: minPages,
        max_pages: maxPages,
        ...defaultDelays,
        sort_order: docTypes.length + 1,
        active: true
      });
      const starterConfig = buildDefaultDocTypeConfig(created.id, created.name);
      await saveDocTypeConfigRow(created.id, starterConfig, created.name);
      const nextMap = { ...docTypeConfigsMap, [created.id]: starterConfig };
      await saveDocTypeConfigsMap(nextMap);

      setDocTypes(prev => [...prev, created]);
      setNewDocName('');
      setAddingDocType(false);
      logAction('Création type de document', created.id, `${created.name} (${fixedPrice} FCFA)`);
      toast(`Type « ${created.name} » créé avec ses détails et options par défaut.`);
    } catch {
      toast('Erreur lors de la création du type de document.', 'error');
    }
  };

  const handleDeleteDocType = (docType: DocType) => {
    askConfirm(`Supprimer le type de document « ${docType.name} » et ses détails/options associés ?`, async () => {
      try {
        await API.remove('doc_types', docType.id);
        setDocTypes(prev => prev.filter(d => d.id !== docType.id));
        const cfgRow = docTypeConfigs.find(c => !c.deleted && c.doc_type_id === docType.id);
        if (cfgRow) {
          await API.remove('doc_type_configs', cfgRow.id).catch(() => {});
          setDocTypeConfigs(prev => prev.filter(c => c.id !== cfgRow.id));
        }
        if (docTypeConfigsMap[docType.id]) {
          const nextMap = { ...docTypeConfigsMap };
          delete nextMap[docType.id];
          await saveDocTypeConfigsMap(nextMap);
        }
        logAction('Suppression type de document', docType.id, docType.name);
        toast(`Type « ${docType.name} » supprimé.`, 'info');
      } catch {
        toast('Erreur lors de la suppression.', 'error');
      }
    });
  };

  const handleGenerateDefaultDocTypes = async () => {
    setSeedingDocTypes(true);
    try {
      let updatedDocTypes = [...docTypes];

      // Align legacy dt-devis label with the unified Facture / Devis prestation
      const legacyDevis = updatedDocTypes.find(
        d => d.id === 'dt-devis' && (d.name || '').trim() === 'Devis / Facture / Attestation'
      );
      if (legacyDevis) {
        await API.update('doc_types', legacyDevis.id, { name: 'Facture / Devis' });
        updatedDocTypes = updatedDocTypes.map(d =>
          d.id === legacyDevis.id ? { ...d, name: 'Facture / Devis' } : d
        );
      }

      const existingIds = new Set(updatedDocTypes.map(d => d.id));
      const existingNames = new Set(updatedDocTypes.map(d => (d.name || '').trim().toLowerCase()));
      const missingDefaults = SITE_DOC_TYPES.filter(
        d => !existingIds.has(d.id) && !existingNames.has(d.name.trim().toLowerCase())
      );

      const createdRows: DocType[] = [];
      for (const tpl of missingDefaults) {
        const created = await API.create<DocType>('doc_types', { ...tpl });
        createdRows.push(created);
      }

      const allTypes = [...updatedDocTypes, ...createdRows].sort(
        (a, b) => (a.sort_order || 0) - (b.sort_order || 0)
      );
      const nextMap = { ...docTypeConfigsMap };
      const existingSqlConfigIds = new Set(docTypeConfigs.filter(c => !c.deleted).map(c => c.doc_type_id));
      let configsUpdated = 0;
      for (const dt of allTypes) {
        const currentCfg = nextMap[dt.id];
        const needsConfigUpgrade =
          !currentCfg ||
          (currentCfg.schemaVersion || 0) < SCHEMA_VERSION ||
          !currentCfg.sections?.length ||
          !existingSqlConfigIds.has(dt.id);
        if (needsConfigUpgrade) {
          const defCfg = buildDefaultDocTypeConfig(dt.id, dt.name);
          const mergedCfg: DocTypeCustomConfig = {
            ...defCfg,
            ...(currentCfg?.levels?.length ? { levels: currentCfg.levels } : {}),
            ...(currentCfg?.languages?.length ? { languages: currentCfg.languages } : {}),
            ...(currentCfg?.formats?.length ? { formats: currentCfg.formats } : {}),
            ...(currentCfg?.extras?.length ? { extras: currentCfg.extras } : {}),
            ...(currentCfg?.details?.length ? { details: currentCfg.details } : {}),
            ...(currentCfg?.sections?.length ? { sections: currentCfg.sections } : {}),
            ...(currentCfg?.pricingRules?.length ? { pricingRules: currentCfg.pricingRules } : {}),
            schemaVersion: SCHEMA_VERSION
          };
          nextMap[dt.id] = mergedCfg;
          await saveDocTypeConfigRow(dt.id, mergedCfg, dt.name);
          configsUpdated++;
        }
      }
      if (configsUpdated > 0) {
        await saveDocTypeConfigsMap(nextMap);
      }

      if (createdRows.length > 0 || legacyDevis) {
        setDocTypes(allTypes);
      }
      logAction(
        'Génération types sur mesure',
        'doc_types',
        `${createdRows.length} prestation(s) créée(s), ${configsUpdated} questionnaire(s) mis à jour`
      );
      if (createdRows.length > 0 || configsUpdated > 0) {
        toast(
          `${createdRows.length} prestation(s) ajoutée(s) et ${configsUpdated} questionnaire(s) initialisé(s).`
        );
      } else {
        toast('Les 16 prestations et leurs questionnaires dynamiques sont déjà à jour.');
      }
    } catch {
      toast('Erreur lors de la génération des types de documents.', 'error');
    } finally {
      setSeedingDocTypes(false);
    }
  };

  const handleSaveDeadline = async (id: string, data: Partial<Deadline>) => {
    if (!data.label) {
      toast('Le libellé du délai est obligatoire.', 'error');
      return;
    }
    try {
      await API.update('deadlines', id, data);
      setDeadlines(prev =>
        prev
          .map(d => (d.id === id ? { ...d, ...data } : d))
          .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      );
      logAction('Modification délai', id, data.label);
      toast('Délai mis à jour.');
    } catch {
      toast('Erreur de mise à jour.', 'error');
    }
  };

  const handleDeleteDeadline = (id: string) => {
    const dl = deadlines.find(d => d.id === id);
    askConfirm('Supprimer ce délai ?', async () => {
      await API.remove('deadlines', id);
      setDeadlines(prev => prev.filter(d => d.id !== id));
      logAction('Suppression délai', id, dl?.label || id);
      toast('Délai supprimé.', 'info');
    });
  };

  const handleCreateDeadline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeadlineLabel.trim()) return;
    try {
      const created = await API.create<Deadline>('deadlines', {
        label: newDeadlineLabel.trim(),
        badge: '',
        description: '',
        icon: 'fa-clock',
        fee_percent: 0,
        fee_fixed: 0,
        sort_order: deadlines.length + 1,
        active: true
      });
      setDeadlines(prev => [...prev, created]);
      setNewDeadlineLabel('');
      setAddingDeadline(false);
      logAction('Création délai', created.id, created.label);
      toast('Délai ajouté — réglez son supplément puis enregistrez.');
    } catch {
      toast("Erreur lors de l'ajout.", 'error');
    }
  };

  const handleResetRecommendedDeadlines = () => {
    askConfirm(
      'Appliquer les 3 niveaux recommandés (Express, Standard, Prolongé), supprimer les anciens créneaux horaires (6h à 15 jours) et remplir les délais recommandés sur toutes les prestations ?',
      async () => {
        setResettingDeadlines(true);
        try {
          const legacySet = new Set<string>(LEGACY_DEADLINE_IDS);
          for (const existing of deadlines) {
            if (legacySet.has(existing.id)) {
              await API.remove('deadlines', existing.id).catch(() => {});
            }
          }
          const byId = new Map(deadlines.map(d => [d.id, d]));
          const nextDeadlines: Deadline[] = [];
          for (const tpl of SITE_DEADLINES) {
            const current = byId.get(tpl.id);
            if (current) {
              const patch: Partial<Deadline> = {
                label: tpl.label,
                badge: tpl.badge || '',
                description: tpl.description || '',
                icon: tpl.icon || 'fa-clock',
                sort_order: tpl.sort_order,
                active: true
              };
              await API.update('deadlines', tpl.id, patch);
              nextDeadlines.push({ ...current, ...patch });
            } else {
              try {
                const created = await API.create<Deadline>('deadlines', { ...tpl });
                nextDeadlines.push(created);
              } catch {
                await API.update('deadlines', tpl.id, { ...tpl, deleted: false });
                nextDeadlines.push({ ...tpl });
              }
            }
          }
          const canonicalIds = new Set(SITE_DEADLINES.map(d => d.id));
          for (const existing of deadlines) {
            if (!legacySet.has(existing.id) && !canonicalIds.has(existing.id)) {
              nextDeadlines.push(existing);
            }
          }
          nextDeadlines.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
          setDeadlines(nextDeadlines);

          const updatedDocs: DocType[] = [];
          for (const dt of docTypes) {
            const defs = getDefaultDocTypeDelays(dt);
            await API.update('doc_types', dt.id, defs).catch(() => {});
            updatedDocs.push({ ...dt, ...defs });
          }
          setDocTypes(updatedDocs);
          logAction('Réinitialisation délais', 'deadlines', 'Grille Express / Standard / Prolongé appliquée');
          toast('Les 3 niveaux et la grille des délais recommandés ont été appliqués.');
        } catch {
          toast('Erreur lors de la mise à jour des délais.', 'error');
        } finally {
          setResettingDeadlines(false);
        }
      }
    );
  };

  const handleSaveMaxDownloads = async () => {
    const n = parseInt(maxDownloadsInput, 10);
    if (!Number.isFinite(n) || n < 1) {
      toast('Valeur invalide.', 'error');
      return;
    }
    try {
      const existing = settings.find(x => x.key === 'max_downloads');
      if (existing) {
        await API.update('settings', existing.id, { value: String(n) });
        setSettings(prev => prev.map(x => (x.id === existing.id ? { ...x, value: String(n) } : x)));
      } else {
        const created = await API.create<SettingItem>('settings', {
          key: 'max_downloads',
          value: String(n),
          label: 'Nombre maximal de téléchargements par document livré'
        });
        setSettings(prev => [...prev, created]);
      }
      logAction('Modification limite téléchargements', 'max_downloads', String(n));
      toast(`Limite de téléchargements : ${n}`);
    } catch {
      toast("Erreur d'enregistrement.", 'error');
    }
  };

  const handleOrderStatusChange = async (id: string, status: string) => {
    try {
      await API.update('orders', id, { status });
      setOrders(prev => prev.map(o => (o.id === id ? { ...o, status } : o)));
      const ord = orders.find(o => o.id === id);
      logAction('Changement statut commande', id, `${ord?.order_number || id} → ${status}`);
      if (ord?.customer_email) {
        Notify.send(
          ord.customer_email,
          'Mise à jour de votre commande',
          `Le statut de votre commande ${ord.order_number} est désormais « ${status} ».`,
          '/espace-client'
        );
      }
      toast(`Statut mis à jour : ${status}`);
    } catch {
      toast('Erreur de mise à jour.', 'error');
    }
  };

  const handleCustomStatusChange = async (id: string, status: string) => {
    try {
      const co = customOrders.find(o => o.id === id);
      const s = Auth.session();
      const prevHistory = Array.isArray(co?.status_history) ? co.status_history : [];
      const nextHistory =
        co && status !== co.status
          ? [...prevHistory, { status, at: Date.now(), by: s?.email || 'admin' }]
          : prevHistory;
      await API.update('custom_orders', id, { status, status_history: nextHistory });
      setCustomOrders(prev =>
        prev.map(o => (o.id === id ? { ...o, status, status_history: nextHistory } : o))
      );
      logAction('Changement statut sur mesure', id, `${co?.order_number || id} → ${status}`);
      if (co?.customer_email) {
        const clientStatusLbl = getCustomOrderStatusMeta(status).clientLabel;
        Notify.send(
          co.customer_email,
          'Suivi commande sur mesure',
          `Votre commande personnalisée ${co.order_number} est désormais « ${clientStatusLbl} ».`,
          '/espace-client'
        );
        void notifyMailEvent({
          eventType: 'custom_status',
          to: co.customer_email,
          name: co.customer_name,
          orderNumber: co.order_number,
          statusLabel: clientStatusLbl,
          priceLabel: co.estimated_price ? fmtPrice(co.estimated_price) : '',
        });
      }
      toast(`Statut mis à jour : ${status}`);
    } catch {
      toast('Erreur de mise à jour.', 'error');
    }
  };

  const resolveAssignedWriterId = (assignedWriterId?: string, assignedTo?: string): string => {
    if (assignedWriterId) return assignedWriterId;
    const raw = (assignedTo || '').trim().toLowerCase();
    if (!raw) return '';
    const match = writers.find(
      w => (w.email || '').trim().toLowerCase() === raw || (w.name || '').trim().toLowerCase() === raw
    );
    return match ? match.id : '';
  };

  const handleAssignCustomWriter = async (id: string, writerId: string) => {
    try {
      const w = writers.find(u => u.id === writerId);
      const nextWriterId = w ? w.id : '';
      const nextAssignedTo = w ? w.name || w.email : '';
      await API.update('custom_orders', id, {
        assigned_writer_id: nextWriterId,
        assigned_to: nextAssignedTo
      });
      setCustomOrders(prev =>
        prev.map(o =>
          o.id === id ? { ...o, assigned_writer_id: nextWriterId, assigned_to: nextAssignedTo } : o
        )
      );
      const co = customOrders.find(o => o.id === id);
      logAction(
        'Attribution rédacteur',
        id,
        `${co?.order_number || id} → ${nextAssignedTo || 'aucun'}`
      );
      if (w && w.email) {
        Notify.send(
          w.email,
          `Nouvelle commande attribuée : ${co?.order_number || id}`,
          `${co?.doc_type || 'Commande sur mesure'}${co?.subject ? ` — ${co.subject}` : ''}`,
          '/espace-redacteur'
        );
        void notifyMailEvent({
          eventType: 'writer_assigned',
          to: w.email,
          name: w.name || w.email,
          orderNumber: co?.order_number || id,
          docType: co?.doc_type || 'Commande sur mesure',
          subjectTitle: co?.subject || '',
          deadline: co?.deadline || 'Standard'
        });
      }
      toast(w ? `Commande attribuée à ${w.name || w.email}.` : 'Attribution retirée.');
    } catch {
      toast('Erreur lors de l’attribution.', 'error');
    }
  };

  const handleAssignCatalogWriter = async (id: string, writerId: string) => {
    try {
      const w = writers.find(u => u.id === writerId);
      const nextWriterId = w ? w.id : '';
      const nextAssignedTo = w ? w.name || w.email : '';
      await API.update('orders', id, {
        assigned_writer_id: nextWriterId,
        assigned_to: nextAssignedTo
      });
      setOrders(prev =>
        prev.map(o =>
          o.id === id ? { ...o, assigned_writer_id: nextWriterId, assigned_to: nextAssignedTo } : o
        )
      );
      const ord = orders.find(o => o.id === id);
      logAction(
        'Attribution rédacteur commande',
        id,
        `${ord?.order_number || id} → ${nextAssignedTo || 'aucun'}`
      );
      if (w && w.email) {
        Notify.send(
          w.email,
          `Nouvelle commande attribuée : ${ord?.order_number || id}`,
          `Commande catalogue (${ord?.items?.length || 1} article(s)) à traiter dans votre espace rédaction.`,
          '/espace-redacteur'
        );
        void notifyMailEvent({
          eventType: 'writer_assigned',
          to: w.email,
          name: w.name || w.email,
          orderNumber: ord?.order_number || id,
          docType: 'Commande catalogue',
          subjectTitle: `${ord?.items?.length || 1} article(s)`,
          deadline: 'Standard'
        });
      }
      toast(w ? `Commande attribuée à ${w.name || w.email}.` : 'Attribution retirée.');
    } catch {
      toast('Erreur lors de l’attribution.', 'error');
    }
  };

  const handleCreateWriter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!writerName.trim() || !writerEmail.trim() || writerPassword.length < 6) {
      toast('Renseignez le nom, un email valide et un mot de passe (min. 6 caractères).', 'error');
      return;
    }
    setWriterCreating(true);
    try {
      const res = await Auth.adminManageWriter({
        action: 'create_writer',
        name: writerName.trim(),
        email: writerEmail.trim().toLowerCase(),
        phone: writerPhone.trim(),
        password: writerPassword,
        sendWelcomeEmail: writerSendEmail
      });
      setUsers(prev => [res.user, ...prev.filter(u => u.id !== res.user.id)]);
      setWriterName('');
      setWriterEmail('');
      setWriterPhone('');
      setWriterPassword('');
      setAddingWriterOpen(false);
      toast(
        res.emailSent
          ? `Compte rédacteur créé et email envoyé à ${res.user.email}.`
          : `Compte rédacteur créé pour ${res.user.name || res.user.email}.`
      );
    } catch (err: any) {
      toast(err?.message || 'Impossible de créer le compte rédacteur.', 'error');
    } finally {
      setWriterCreating(false);
    }
  };

  const handleSetWriterRole = async (
    userId: string,
    role: 'redacteur' | 'client',
    status?: 'actif' | 'suspendu' | 'désactivé'
  ) => {
    try {
      const res = await Auth.adminManageWriter({ action: 'set_role', userId, role, status });
      setUsers(prev => prev.map(u => (u.id === userId ? { ...u, ...res.user } : u)));
      toast(
        role === 'redacteur'
          ? status && status !== 'actif'
            ? `Statut rédacteur mis à jour (${status}).`
            : 'Compte mis à jour en tant que rédacteur.'
          : 'Compte basculé vers le rôle client.'
      );
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de la mise à jour du compte.', 'error');
    }
  };

  const handleOpenMessage = async (m: Message) => {
    setConversationMsg(m);
    if (m.status === 'nouveau') {
      try {
        await API.update('messages', m.id, { status: 'lu' });
        setMessages(prev => prev.map(x => (x.id === m.id ? { ...x, status: 'lu' } : x)));
      } catch {
        // ignore
      }
    }
  };

  const fmtDate = (ts?: number) =>
    ts
      ? new Date(ts).toLocaleDateString('fr-FR', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit'
        })
      : '—';

  const recentClientsList = useMemo(
    () => [...clientUsers].sort((a, b) => (b.created_at || 0) - (a.created_at || 0)).slice(0, 5),
    [clientUsers]
  );

  const recentDownloadsList = useMemo(() => {
    const deliveredItems = orderFiles
      .filter(f => f.order_kind !== 'custom_ref' && (f.downloads_used || 0) > 0)
      .map(f => {
        const ord =
          f.order_kind === 'catalog'
            ? orders.find(o => o.id === f.order_id)
            : customOrders.find(o => o.id === f.order_id);
        return {
          key: `of-${f.id}`,
          title: f.file_name || 'Document livré',
          meta: `${ord?.customer_email || 'Client'} · ${f.downloads_used || 0} téléch.`,
          ts: f.updated_at || f.uploaded_at || 0
        };
      });
    const catalogItems = products
      .filter(p => (p.downloads || 0) > 0)
      .map(p => ({
        key: `pr-${p.id}`,
        title: p.title,
        meta: `Catalogue · ${p.downloads || 0} téléch.`,
        ts: p.updated_at || p.created_at || 0
      }));
    return [...deliveredItems, ...catalogItems].sort((a, b) => b.ts - a.ts).slice(0, 5);
  }, [orderFiles, orders, customOrders, products]);

  const renderDashRow = (key: string, icon: string, titleNode: React.ReactNode, sub: string, right: string) => (
    <div key={key} className="dash-feed-row">
      <span className="dash-feed-ico">
        <i className={icon} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: '.89rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {titleNode}
        </div>
        <div
          style={{
            color: 'var(--text-muted)',
            fontSize: '.79rem',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}
        >
          {sub}
        </div>
      </div>
      <span style={{ flexShrink: 0, color: 'var(--text-muted)', fontSize: '.78rem', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
        {right}
      </span>
    </div>
  );

  const navGroups: {
    group: string;
    items: { id: PanelId; icon: string; label: string; badge?: number }[];
  }[] = [
    {
      group: 'Pilotage',
      items: [
        { id: 'admin-dashboard', icon: 'fa-solid fa-chart-pie', label: 'Tableau de bord' },
        { id: 'admin-traffic', icon: 'fa-solid fa-earth-africa', label: 'Audience & Pays' }
      ]
    },
    {
      group: 'Catalogue & Offre',
      items: [
        { id: 'admin-products', icon: 'fa-solid fa-boxes-stacked', label: 'Produits' },
        { id: 'admin-categories', icon: 'fa-solid fa-folder-tree', label: 'Catégories' },
        { id: 'admin-pricing', icon: 'fa-solid fa-tags', label: 'Tarifs & délais' }
      ]
    },
    {
      group: 'Opérations',
      items: [
        { id: 'admin-orders', icon: 'fa-solid fa-bag-shopping', label: 'Commandes' },
        { id: 'admin-custom', icon: 'fa-solid fa-wand-magic-sparkles', label: 'Sur mesure' },
        { id: 'admin-writers', icon: 'fa-solid fa-pen-nib', label: 'Rédacteurs' },
        {
          id: 'admin-payments',
          icon: 'fa-solid fa-money-check-dollar',
          label: 'Historique de paiement',
          badge: paymentHistorySummary.pendingCount
        },
        { id: 'admin-clients', icon: 'fa-solid fa-users', label: 'Clients' }
      ]
    },
    {
      group: 'Relation & Contenu',
      items: [
        { id: 'admin-notifs', icon: 'fa-regular fa-bell', label: 'Notifications', badge: unreadAdminNotifs },
        { id: 'admin-reviews', icon: 'fa-regular fa-star', label: 'Avis' },
        { id: 'admin-messages', icon: 'fa-regular fa-envelope', label: 'Messages', badge: unreadMessagesCount },
        { id: 'admin-emails', icon: 'fa-solid fa-paper-plane', label: 'Emails & Campagnes' },
        { id: 'admin-content', icon: 'fa-regular fa-newspaper', label: 'Contenus' }
      ]
    }
  ];

  const allNavItems = navGroups.flatMap(g => g.items);
  const activeNavItem = allNavItems.find(x => x.id === panel) || allNavItems[0];

  const panelSubtitles: Record<PanelId, string> = {
    'admin-dashboard': 'Vue consolidée des ventes, commandes sur mesure et activité clients.',
    'admin-traffic': 'Pays où le site est consulté, pages vues, appareils, navigateurs et sources de trafic.',
    'admin-products': 'Gérez le catalogue, les fiches téléchargeables, prix et mises en avant.',
    'admin-categories': 'Organisez les rubriques académiques, professionnelles et scolaires.',
    'admin-pricing': 'Configurez les tarifs du configurateur sur mesure et les délais de livraison.',
    'admin-orders': 'Suivez les commandes catalogue, attribuez un rédacteur si besoin et mettez à jour les statuts.',
    'admin-custom': 'Commandes sur mesure payées : attribuez les rédacteurs et déposez les livrables finaux.',
    'admin-writers': 'Créez et pilotez les comptes rédacteurs internes (100 % invisibles pour les clients).',
    'admin-payments': 'Historique unifié des paiements catalogue et sur mesure (payées, en attente et annulées).',
    'admin-clients': 'Consultez les fiches clients, rôles et historiques de téléchargement.',
    'admin-notifs': 'Alertes opérationnelles et journal des actions administrateur.',
    'admin-reviews': 'Approuvez ou supprimez les avis clients publiés sur les documents.',
    'admin-messages': 'Répondez aux demandes clients et archivez les échanges résolus.',
    'admin-emails': 'Serveur SMTP mail.wemantche.com, campagnes email ciblées et journal des envois.',
    'admin-content': 'Publiez vos articles de blog et gérez les témoignages clients.'
  };

  const selectPanel = (id: PanelId) => {
    setPanel(id);
    setMobileNavOpen(false);
    try {
      sessionStorage.setItem(ADMIN_PANEL_STORAGE_KEY, id);
    } catch {
      // ignore storage errors
    }
  };

  const renderSidebarNav = () => (
    <>
      {navGroups.map(group => (
        <div key={group.group} className="adm-nav-section">
          <div className="adm-nav-label">{group.group}</div>
          {group.items.map(item => (
            <button
              key={item.id}
              type="button"
              className={`adm-nav-item ${panel === item.id ? 'is-active' : ''}`}
              onClick={() => selectPanel(item.id)}
            >
              <i className={item.icon} />
              <span>{item.label}</span>
              {item.badge ? <span className="adm-nav-badge">{item.badge}</span> : null}
            </button>
          ))}
        </div>
      ))}
      <div className="adm-nav-section" style={{ marginTop: 'auto' }}>
        <button
          type="button"
          className="adm-nav-item"
          onClick={() => {
            setMobileNavOpen(false);
            setSecurityModalOpen(true);
          }}
        >
          <i className="fa-solid fa-key" />
          <span>Mot de passe</span>
        </button>
        <Link to="/" className="adm-nav-item">
          <i className="fa-solid fa-arrow-up-right-from-square" />
          <span>Boutique publique</span>
        </Link>
        <button type="button" className="adm-nav-item is-danger" onClick={handleLogout}>
          <i className="fa-solid fa-right-from-bracket" />
          <span>Déconnexion</span>
        </button>
      </div>
    </>
  );

  const initials = (session?.name || session?.email || 'AD')
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() || '')
    .join('');

  const filteredOverviewOrders = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    return [...orders]
      .filter(o => {
        if (ordersViewFilter && o.status !== ordersViewFilter) return false;
        if (!q) return true;
        return (
          (o.order_number || '').toLowerCase().includes(q) ||
          (o.customer_name || '').toLowerCase().includes(q) ||
          (o.customer_email || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.created_at || 0) - (a.created_at || 0))
      .slice(0, 6);
  }, [orders, globalQuery, ordersViewFilter]);

  return (
    <>
      <div className="adm-shell">
        {/* Left Dark Graphite Navigation Rail (Architectural Enterprise Console) */}
        <aside className="adm-rail" aria-label="Navigation Back-office">
          <Link to="/" className="adm-brand-lockup">
            <span className="adm-brand-logo">
              <img src="/assets/aistudio/logo_804242b8.jpg" alt="Logo WEMANTCHE REDACTION" decoding="async" />
            </span>
            <span className="adm-brand-copy">
              <strong>WEMANTCHE</strong>
              <span>Console Admin</span>
            </span>
          </Link>
          {renderSidebarNav()}
        </aside>

        {/* Mobile / Tablet Slide-over Drawer */}
        {mobileNavOpen && (
          <div
            className="dash-drawer-backdrop"
            onClick={e => {
              if (e.target === e.currentTarget) setMobileNavOpen(false);
            }}
          >
            <aside className="dash-drawer adm-drawer" aria-label="Menu mobile administration">
              <div className="dash-drawer-head">
                <strong>Console Admin</strong>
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

        {/* Right Full-Width Operations Workspace */}
        <div className="adm-main">
          {/* Sticky Top Command Bar */}
          <header className="adm-topbar">
            <button
              type="button"
              className="adm-mobile-menu-btn"
              aria-label="Ouvrir le menu d'administration"
              onClick={() => setMobileNavOpen(true)}
            >
              <i className="fa-solid fa-bars" />
              {unreadAdminNotifs + unreadMessagesCount > 0 && <span className="dash-menu-dot" aria-hidden="true" />}
            </button>

            <div className="adm-topbar-search">
              <i className="fa-solid fa-magnifying-glass" />
              <input
                type="search"
                placeholder="Rechercher commande, client, produit…"
                aria-label="Recherche rapide"
                value={globalQuery}
                onChange={e => {
                  const v = e.target.value;
                  setGlobalQuery(v);
                  if (panel === 'admin-products') {
                    setProdSearch(v);
                    setProdPage(1);
                  }
                  if (panel === 'admin-clients') setClientSearchInput(v);
                }}
              />
              {globalQuery && (
                <button
                  type="button"
                  className="dash-search-clear"
                  aria-label="Effacer la recherche"
                  onClick={() => {
                    setGlobalQuery('');
                    setProdSearch('');
                    setClientSearchInput('');
                    setProdPage(1);
                  }}
                >
                  <i className="fa-solid fa-xmark" />
                </button>
              )}
            </div>

            <div className="adm-topbar-right">
              <button
                type="button"
                className="dash-icon-circle"
                aria-label="Notifications"
                title="Notifications"
                onClick={() => selectPanel('admin-notifs')}
              >
                <i className="fa-regular fa-bell" />
                {unreadAdminNotifs > 0 && <span className="dash-menu-dot" aria-hidden="true" />}
              </button>
              <button
                type="button"
                className="dash-icon-circle"
                aria-label="Messages support"
                title="Messages"
                onClick={() => selectPanel('admin-messages')}
              >
                <i className="fa-regular fa-envelope" />
                {unreadMessagesCount > 0 && <span className="dash-menu-dot" aria-hidden="true" />}
              </button>
              <button
                type="button"
                className="adm-primary-btn"
                onClick={() => {
                  setEditingProduct(null);
                  setProductModalOpen(true);
                }}
              >
                <i className="fa-solid fa-plus" /> Nouveau produit
              </button>
              <button
                type="button"
                className="adm-operator-chip"
                onClick={() => setSecurityModalOpen(true)}
                title="Modifier mon mot de passe administrateur"
                style={{ cursor: 'pointer', border: 'none', textAlign: 'left' }}
              >
                <span className="adm-operator-avatar" aria-hidden="true">
                  {initials}
                </span>
                <div className="adm-operator-meta">
                  <strong>{session?.name || session?.email || 'Admin'}</strong>
                  <span>{session?.role || 'super_admin'}</span>
                </div>
              </button>
            </div>
          </header>

          <main className="adm-canvas">
            <div className="adm-page-head">
              <div>
                <h1>{activeNavItem.label}</h1>
                <p>{panelSubtitles[panel]}</p>
              </div>
              <div className="adm-head-actions">
                <button
                  type="button"
                  className="adm-secondary-btn"
                  onClick={() => void loadAdminData({ silent: true, manual: true })}
                  disabled={refreshing}
                  title="Synchroniser avec les dernières données enregistrées"
                >
                  <i className={`fa-solid fa-rotate ${refreshing ? 'fa-spin' : ''}`} />{' '}
                  {refreshing ? 'Synchronisation…' : 'Actualiser'}
                </button>
                <button type="button" className="adm-secondary-btn" onClick={() => selectPanel('admin-traffic')}>
                  <i className="fa-solid fa-earth-africa" /> Audience ({dashboardTraffic.totalViews})
                </button>
                <button type="button" className="adm-secondary-btn" onClick={() => selectPanel('admin-pricing')}>
                  <i className="fa-solid fa-tags" /> Tarifs &amp; délais
                </button>
                <button
                  type="button"
                  className="adm-secondary-btn"
                  onClick={() => {
                    setEditingBlog(null);
                    setBlogModalOpen(true);
                  }}
                >
                  <i className="fa-regular fa-newspaper" /> Nouvel article
                </button>
                <button type="button" className="adm-secondary-btn" onClick={() => selectPanel('admin-custom')}>
                  <i className="fa-solid fa-wand-magic-sparkles" /> Sur mesure ({pendingCustomCount})
                </button>
              </div>
            </div>

            {/* Mobile / Tablet Quick Section Tabs */}
            <div className="adm-mobile-tabs" role="tablist" aria-label="Sections d'administration">
              {allNavItems.map(item => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={panel === item.id}
                  className={`adm-mobile-tab ${panel === item.id ? 'is-active' : ''}`}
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
                <div className="adm-ledger-strip">
                  {[0, 1, 2, 3, 4].map(i => (
                    <div key={i} className="adm-ledger-cell">
                      <div className="dash-skeleton" style={{ width: '58%', height: 12 }} />
                      <div className="dash-skeleton" style={{ width: '48%', height: 24, marginTop: 4 }} />
                      <div className="dash-skeleton" style={{ width: '74%', height: 11, marginTop: 2 }} />
                    </div>
                  ))}
                </div>
                <div className="adm-split-primary">
                  <div className="adm-panel" style={{ minHeight: 280 }}>
                    <div className="dash-skeleton" style={{ width: '42%', height: 18 }} />
                    <div className="dash-skeleton" style={{ width: '100%', height: 210 }} />
                  </div>
                  <div className="adm-panel" style={{ minHeight: 280 }}>
                    <div className="dash-skeleton" style={{ width: '54%', height: 18 }} />
                    <div className="dash-skeleton" style={{ width: '100%', height: 52 }} />
                    <div className="dash-skeleton" style={{ width: '100%', height: 52 }} />
                    <div className="dash-skeleton" style={{ width: '100%', height: 52 }} />
                  </div>
                </div>
              </>
            ) : (
                <motion.div
                  key={panel}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
                >
              {/* 1. Executive Back-Office Overview */}
              {panel === 'admin-dashboard' && (
                <>
                  {/* 5-Cell Consolidated Executive Ledger Strip */}
                  <div className="adm-ledger-strip">
                    <button type="button" className="adm-ledger-cell" onClick={() => selectPanel('admin-orders')}>
                      <div className="adm-ledger-top">
                        <span>Revenus encaissés</span>
                        <i className="fa-solid fa-coins" />
                      </div>
                      <div className="adm-ledger-val">{fmtPrice(totalRevenue)}</div>
                      <div className="adm-ledger-sub">Panier moyen : {fmtPrice(avgOrderValue)}</div>
                    </button>

                    <button type="button" className="adm-ledger-cell" onClick={() => selectPanel('admin-orders')}>
                      <div className="adm-ledger-top">
                        <span>Commandes catalogue</span>
                        <i className="fa-solid fa-bag-shopping" />
                      </div>
                      <div className="adm-ledger-val">{orders.length}</div>
                      <div className="adm-ledger-sub">
                        {paidOrdersCount} payée(s) · {pendingOrdersCount} en attente
                      </div>
                    </button>

                    <button type="button" className="adm-ledger-cell" onClick={() => selectPanel('admin-custom')}>
                      <div className="adm-ledger-top">
                        <span>Production sur mesure</span>
                        <i className="fa-solid fa-wand-magic-sparkles" />
                      </div>
                      <div className="adm-ledger-val">{paidCustomOrders.length}</div>
                      <div className="adm-ledger-sub">
                        {pendingCustomCount} à attribuer · {activeCustomCount} en cours
                      </div>
                    </button>

                    <button type="button" className="adm-ledger-cell" onClick={() => selectPanel('admin-clients')}>
                      <div className="adm-ledger-top">
                        <span>Base clients</span>
                        <i className="fa-solid fa-users" />
                      </div>
                      <div className="adm-ledger-val">{clientUsers.length}</div>
                      <div className="adm-ledger-sub">+{newUsersCount} inscrit(s) sur 7 j</div>
                    </button>

                    <button type="button" className="adm-ledger-cell" onClick={() => selectPanel('admin-products')}>
                      <div className="adm-ledger-top">
                        <span>Catalogue actif</span>
                        <i className="fa-solid fa-boxes-stacked" />
                      </div>
                      <div className="adm-ledger-val">
                        {publishedProductsCount} / {products.length}
                      </div>
                      <div className="adm-ledger-sub">{totalDownloads} téléchargement(s)</div>
                    </button>
                  </div>

                  {/* Primary Split: Financial Analytics Console + Priority Action Queue */}
                  <div className="adm-split-primary">
                    <div className="adm-panel">
                      <div className="adm-panel-head">
                        <div>
                          <h2>
                            <i className="fa-solid fa-chart-column" /> Revenus &amp; dynamique des ventes
                          </h2>
                          <p className="adm-panel-sub">Encaissements réels catalogue &amp; commandes sur mesure livrées</p>
                        </div>
                        <div className="dash-seg" role="group" aria-label="Période d'analyse">
                          <button
                            type="button"
                            className={`dash-seg-btn ${chartRange === '7j' ? 'is-active' : ''}`}
                            onClick={() => setChartRange('7j')}
                          >
                            7 jours
                          </button>
                          <button
                            type="button"
                            className={`dash-seg-btn ${chartRange === '30j' ? 'is-active' : ''}`}
                            onClick={() => setChartRange('30j')}
                          >
                            14 jours
                          </button>
                        </div>
                      </div>

                      <div className="adm-rev-row">
                        <div>
                          <div className="adm-rev-figure">{fmtPrice(salesSeries.periodTotal)}</div>
                          <div className="adm-panel-sub">
                            Total sur les {chartRange === '7j' ? '7' : '14'} derniers jours
                          </div>
                        </div>
                        <div className="adm-rev-split">
                          <span>Payées : {paidOrdersCount}</span>
                          <span>·</span>
                          <span>En attente : {pendingOrdersCount}</span>
                          <div style={{ width: 96, height: 32 }}>
                            {salesSeries.hasSales ? <canvas ref={revAreaCanvasRef} /> : null}
                          </div>
                        </div>
                      </div>

                      <div className="dash-chart-box" style={{ height: 196 }}>
                        {salesSeries.hasSales ? (
                          <canvas ref={salesCanvasRef} />
                        ) : (
                          <div className="dash-chart-empty">
                            <div className="dash-chart-bars-ghost" aria-hidden="true">
                              <span style={{ height: 32 }} />
                              <span style={{ height: 54 }} />
                              <span style={{ height: 26 }} />
                              <span style={{ height: 46 }} />
                              <span style={{ height: 36 }} />
                            </div>
                            <p>Aucune vente encaissée sur les {chartRange === '30j' ? '14' : '7'} derniers jours.</p>
                            <button type="button" className="dash-link-btn" onClick={() => selectPanel('admin-orders')}>
                              Consulter les commandes <i className="fa-solid fa-chevron-right" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right Column: Live Triage Action Queue */}
                    <div className="adm-panel">
                      <div className="adm-panel-head">
                        <div>
                          <h3>
                            <i className="fa-solid fa-list-check" /> File d&apos;actions prioritaires
                          </h3>
                          <p className="adm-panel-sub">Éléments en attente de traitement administratif</p>
                        </div>
                      </div>

                      <div className="adm-queue-list">
                        <button
                          type="button"
                          className={`adm-queue-item ${pendingOrdersCount > 0 ? 'is-warn' : ''}`}
                          onClick={() => selectPanel('admin-orders')}
                        >
                          <span className="adm-queue-ico">
                            <i className="fa-solid fa-credit-card" />
                          </span>
                          <span className="adm-queue-copy">
                            <strong>Paiements à valider</strong>
                            <span>{pendingOrdersCount} commande(s) catalogue en attente</span>
                          </span>
                          <span className="adm-queue-cta">Valider</span>
                        </button>

                        <button
                          type="button"
                          className={`adm-queue-item ${pendingCustomCount > 0 ? 'is-warn' : ''}`}
                          onClick={() => selectPanel('admin-custom')}
                        >
                          <span className="adm-queue-ico">
                            <i className="fa-solid fa-pen-ruler" />
                          </span>
                          <span className="adm-queue-copy">
                            <strong>Rédactions à attribuer</strong>
                            <span>{pendingCustomCount} demande(s) reçue(s) ou en analyse</span>
                          </span>
                          <span className="adm-queue-cta">Attribuer</span>
                        </button>

                        <button
                          type="button"
                          className={`adm-queue-item ${unreadMessagesCount > 0 ? 'is-crit' : ''}`}
                          onClick={() => {
                            const unread = messages.find(m => m.status === 'nouveau');
                            if (unread) handleOpenMessage(unread);
                            else selectPanel('admin-messages');
                          }}
                        >
                          <span className="adm-queue-ico">
                            <i className="fa-regular fa-envelope" />
                          </span>
                          <span className="adm-queue-copy">
                            <strong>Messages support clients</strong>
                            <span>{unreadMessagesCount} message(s) non lu(s)</span>
                          </span>
                          <span className="adm-queue-cta">Répondre</span>
                        </button>

                        <button
                          type="button"
                          className={`adm-queue-item ${pendingReviewsCount > 0 ? 'is-warn' : ''}`}
                          onClick={() => selectPanel('admin-reviews')}
                        >
                          <span className="adm-queue-ico">
                            <i className="fa-regular fa-star" />
                          </span>
                          <span className="adm-queue-copy">
                            <strong>Modération des avis</strong>
                            <span>{pendingReviewsCount} avis en attente d&apos;approbation</span>
                          </span>
                          <span className="adm-queue-cta">Modérer</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Operational Split: High-Density Orders Ledger + Custom Writing Pipeline */}
                  <div className="adm-split-ops">
                    <div className="adm-panel">
                      <div className="adm-panel-head">
                        <div>
                          <h3>
                            <i className="fa-solid fa-receipt" /> Validation rapide des commandes
                          </h3>
                          <p className="adm-panel-sub">Mise à jour directe des statuts de paiement</p>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <select
                            className="form-select dash-filter-select"
                            style={{ minHeight: 34, padding: '5px 10px', fontSize: '.79rem' }}
                            aria-label="Filtrer les commandes récentes par statut"
                            value={ordersViewFilter}
                            onChange={e => setOrdersViewFilter(e.target.value)}
                          >
                            <option value="">Tous statuts</option>
                            {ORDER_STATUSES.map(s => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          <button type="button" className="dash-link-btn" onClick={() => selectPanel('admin-orders')}>
                            Tout voir <i className="fa-solid fa-chevron-right" />
                          </button>
                        </div>
                      </div>

                      {filteredOverviewOrders.length ? (
                        <div style={{ overflowX: 'auto' }}>
                          <table className="adm-compact-table">
                            <thead>
                              <tr>
                                <th>Réf.</th>
                                <th>Client</th>
                                <th>Date</th>
                                <th style={{ textAlign: 'right' }}>Montant</th>
                                <th>Statut</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredOverviewOrders.map(o => (
                                <tr key={o.id}>
                                  <td>
                                    <strong>{o.order_number}</strong>
                                  </td>
                                  <td>
                                    <div style={{ fontWeight: 600 }}>{o.customer_name || 'Client'}</div>
                                    <div style={{ fontSize: '.73rem', color: '#64748b' }}>
                                      {o.customer_email || '—'} · {o.payment_method || 'Paiement'}
                                    </div>
                                  </td>
                                  <td style={{ whiteSpace: 'nowrap', color: '#64748b', fontSize: '.76rem' }}>
                                    {fmtDate(o.created_at)}
                                  </td>
                                  <td style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                    {fmtPrice(o.total || 0)}
                                  </td>
                                  <td>
                                    <select
                                      className="dash-inline-select"
                                      aria-label={`Statut de la commande ${o.order_number}`}
                                      value={o.status || 'en attente'}
                                      onChange={e => handleOrderStatusChange(o.id, e.target.value)}
                                    >
                                      {ORDER_STATUSES.map(s => (
                                        <option key={s} value={s}>
                                          {s}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="dash-empty">
                          <span className="dash-empty-ico">
                            <i className="fa-regular fa-folder-open" />
                          </span>
                          <p>Aucune commande ne correspond à ce filtre.</p>
                        </div>
                      )}
                    </div>

                    <div className="adm-panel">
                      <div className="adm-panel-head">
                        <div>
                          <h3>
                            <i className="fa-solid fa-file-pen" /> Pipeline sur mesure
                          </h3>
                          <p className="adm-panel-sub">Avancement des manuscrits et dépôt de livrables</p>
                        </div>
                        <button type="button" className="dash-link-btn" onClick={() => selectPanel('admin-custom')}>
                          Gérer <i className="fa-solid fa-chevron-right" />
                        </button>
                      </div>

                      {activeCustomList.length ? (
                        <div className="adm-pipeline-list">
                          {activeCustomList.map(co => (
                            <div key={co.id} className="adm-pipeline-row">
                              <div className="adm-pipeline-main" style={{ cursor: 'pointer' }} onClick={() => setInspectingCustomOrder(co)}>
                                <strong>
                                  {co.doc_type} · {co.customer_name || co.order_number}
                                </strong>
                                <span>
                                  {co.pages ? `${co.pages} p. · ` : ''}{co.assigned_to ? `Rédacteur : ${co.assigned_to}` : 'Non attribué'}
                                </span>
                              </div>
                              <div className="adm-pipeline-actions">
                                <select
                                  className="dash-inline-select"
                                  aria-label={`Statut sur mesure ${co.order_number}`}
                                  value={co.status}
                                  onChange={e => handleCustomStatusChange(co.id, e.target.value)}
                                >
                                  {CUSTOM_STATUSES.map(s => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  className="adm-deliver-btn"
                                  onClick={() => setDeliveryOrder(co)}
                                >
                                  Livrer
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="dash-empty">
                          <span className="dash-empty-ico">
                            <i className="fa-solid fa-wand-magic-sparkles" />
                          </span>
                          <p>Aucune rédaction sur mesure en cours.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom 3-Column Intelligence Grid */}
                  <div className="adm-intel-grid">
                    <div className="adm-panel">
                      <div className="adm-panel-head">
                        <div>
                          <h3>
                            <i className="fa-solid fa-arrow-trend-up" /> Top documents
                          </h3>
                          <p className="adm-panel-sub">Les 6 ressources les plus téléchargées</p>
                        </div>
                        <button type="button" className="dash-link-btn" onClick={() => selectPanel('admin-products')}>
                          Catalogue <i className="fa-solid fa-chevron-right" />
                        </button>
                      </div>
                      <div className="dash-chart-box" style={{ height: 220 }}>
                        {hasDownloads ? (
                          <canvas ref={topCanvasRef} />
                        ) : (
                          <div className="dash-chart-empty">
                            <div className="dash-chart-bars-ghost" aria-hidden="true">
                              <span style={{ height: 48 }} />
                              <span style={{ height: 36 }} />
                              <span style={{ height: 28 }} />
                              <span style={{ height: 20 }} />
                            </div>
                            <p>Aucun téléchargement enregistré sur le catalogue.</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="adm-panel">
                      <div className="adm-panel-head">
                        <div>
                          <h3>
                            <i className="fa-solid fa-chart-pie" /> Catégories &amp; éditorial
                          </h3>
                          <p className="adm-panel-sub">
                            {blogPosts.length} article(s) · {testimonials.length} témoignage(s)
                          </p>
                        </div>
                        <button type="button" className="dash-link-btn" onClick={() => selectPanel('admin-content')}>
                          Contenus <i className="fa-solid fa-chevron-right" />
                        </button>
                      </div>
                      <div className="dash-chart-box" style={{ height: 220 }}>
                        {hasDownloads ? (
                          <canvas ref={catCanvasRef} />
                        ) : (
                          <div className="dash-chart-empty">
                            <div className="dash-chart-bars-ghost" aria-hidden="true">
                              <span style={{ height: 32 }} />
                              <span style={{ height: 54 }} />
                              <span style={{ height: 42 }} />
                              <span style={{ height: 26 }} />
                            </div>
                            <p>La répartition par catégorie apparaîtra dès les premiers téléchargements.</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="adm-panel">
                      <div className="adm-panel-head">
                        <div>
                          <h3>
                            <i className="fa-solid fa-shield-halved" /> Activité &amp; audit
                          </h3>
                          <p className="adm-panel-sub">Inscriptions, téléchargements et traçabilité admin</p>
                        </div>
                        <div className="dash-seg" role="tablist" aria-label="Clients, téléchargements ou journal">
                          <button
                            type="button"
                            role="tab"
                            aria-selected={intelTab === 'clients'}
                            className={`dash-seg-btn ${intelTab === 'clients' ? 'is-active' : ''}`}
                            onClick={() => setIntelTab('clients')}
                          >
                            Clients
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={intelTab === 'downloads'}
                            className={`dash-seg-btn ${intelTab === 'downloads' ? 'is-active' : ''}`}
                            onClick={() => setIntelTab('downloads')}
                          >
                            Téléch.
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={intelTab === 'audit'}
                            className={`dash-seg-btn ${intelTab === 'audit' ? 'is-active' : ''}`}
                            onClick={() => setIntelTab('audit')}
                          >
                            Journal
                          </button>
                        </div>
                      </div>

                      <div>
                        {intelTab === 'clients' ? (
                          recentClientsList.length ? (
                            recentClientsList.map(u => (
                              <button
                                key={u.id}
                                type="button"
                                className="adm-list-row"
                                onClick={() => setSelectedClient(u)}
                              >
                                <div style={{ minWidth: 0 }}>
                                  <strong style={{ display: 'block', fontSize: '.84rem', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {`${u.first_name || ''} ${u.name || ''}`.trim() || u.email}
                                  </strong>
                                  <span style={{ fontSize: '.74rem', color: '#64748b' }}>
                                    {u.email || ''}{u.city ? ` · ${u.city}` : ''}
                                  </span>
                                </div>
                                <span style={{ fontSize: '.73rem', color: '#64748b', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                                  {fmtDate(u.created_at)}
                                </span>
                              </button>
                            ))
                          ) : (
                            <p style={{ color: '#64748b', fontSize: '.83rem', margin: '8px 0' }}>
                              Aucun client inscrit.
                            </p>
                          )
                        ) : intelTab === 'downloads' ? (
                          recentDownloadsList.length ? (
                            recentDownloadsList.map(item => (
                              <div key={item.key} className="adm-list-row">
                                <div style={{ minWidth: 0 }}>
                                  <strong style={{ display: 'block', fontSize: '.83rem', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {item.title}
                                  </strong>
                                  <span style={{ fontSize: '.73rem', color: '#64748b' }}>
                                    {item.meta}
                                  </span>
                                </div>
                                <span style={{ fontSize: '.72rem', color: '#64748b', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                                  {fmtDate(item.ts)}
                                </span>
                              </div>
                            ))
                          ) : (
                            <p style={{ color: '#64748b', fontSize: '.83rem', margin: '8px 0' }}>
                              Aucun téléchargement enregistré.
                            </p>
                          )
                        ) : logs.length ? (
                          logs.slice(0, 5).map(l => (
                            <div key={l.id} className="adm-list-row">
                              <div style={{ minWidth: 0 }}>
                                <strong style={{ display: 'block', fontSize: '.83rem', color: '#0f172a' }}>
                                  {l.action}
                                </strong>
                                <span style={{ fontSize: '.73rem', color: '#64748b' }}>
                                  {l.admin_email || 'admin'}{l.details ? ` · ${String(l.details).slice(0, 34)}` : ''}
                                </span>
                              </div>
                              <span style={{ fontSize: '.72rem', color: '#64748b', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                                {fmtDate(l.created_ts)}
                              </span>
                            </div>
                          ))
                        ) : (
                          <p style={{ color: '#64748b', fontSize: '.83rem', margin: '8px 0' }}>
                            Aucune action administrateur enregistrée.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Interactive Real-Time Country & Page Consultation Charts */}
                  <DashboardRealtimeTraffic
                    visits={siteVisits}
                    range={trafficRange}
                    onRangeChange={setTrafficRange}
                    liveEnabled={liveTraffic}
                    onToggleLive={() => setLiveTraffic(prev => !prev)}
                    onRefreshVisits={() => void refreshVisitsOnly()}
                    refreshingVisits={refreshingVisits}
                    lastUpdatedAt={visitsUpdatedAt}
                    onOpenFullAnalytics={() => selectPanel('admin-traffic')}
                  />
                </>
              )}

              {/* 1b. Audience, Pays & Pages consultées */}
              {panel === 'admin-traffic' && (
                <AdminTrafficPanel
                  visits={siteVisits}
                  range={trafficRange}
                  onRangeChange={setTrafficRange}
                  clearing={clearingData}
                  onClearVisits={handleClearVisits}
                  onRefresh={() => void loadAdminData({ silent: true, manual: true })}
                  refreshing={refreshing}
                />
              )}

              {/* 2. Produits */}
              {panel === 'admin-products' && (
                <div className="dash-card">
                  <div className="dash-card-head">
                    <div>
                      <h3>
                        <i className="fa-solid fa-boxes-stacked" /> Catalogue produits
                      </h3>
                      <p className="dash-card-sub">
                        {filteredProducts.length} produit(s) affiché(s) · {products.length} au total
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      {filteredProducts.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            if (allFilteredSelected) {
                              const filteredSet = new Set(filteredProducts.map(p => p.id));
                              setSelectedProductIds(prev => prev.filter(id => !filteredSet.has(id)));
                            } else {
                              selectAllFilteredProducts();
                            }
                          }}
                        >
                          <i className="fa-regular fa-square-check" />{' '}
                          {allFilteredSelected
                            ? 'Tout désélectionner'
                            : `Tout sélectionner (${filteredProducts.length})`}
                        </button>
                      )}
                      {selectedProductIds.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={deletingProducts}
                          style={{ background: '#ef4444', borderColor: '#ef4444', color: '#fff' }}
                          onClick={handleDeleteSelectedProducts}
                        >
                          <i className="fa-regular fa-trash-can" /> Supprimer ({selectedProductIds.length})
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setEditingProduct(null);
                          setProductModalOpen(true);
                        }}
                      >
                        <i className="fa-solid fa-plus" /> Nouveau produit
                      </button>
                    </div>
                  </div>

                  <div className="dash-toolbar">
                    <div className="dash-search-box">
                      <i className="fa-solid fa-magnifying-glass" />
                      <input
                        className="form-input"
                        placeholder="Rechercher un produit ou un auteur…"
                        aria-label="Rechercher un produit"
                        value={prodSearch}
                        onChange={e => {
                          setProdSearch(e.target.value);
                          setProdPage(1);
                        }}
                      />
                    </div>
                    <select
                      className="form-select dash-filter-select"
                      aria-label="Filtrer par type"
                      value={prodTypeFilter}
                      onChange={e => {
                        setProdTypeFilter(e.target.value);
                        setProdPage(1);
                      }}
                    >
                      <option value="">Tous les types</option>
                      {productTypes.map(t => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <select
                      className="form-select dash-filter-select"
                      aria-label="Filtrer par statut"
                      value={prodStatusFilter}
                      onChange={e => {
                        setProdStatusFilter(e.target.value);
                        setProdPage(1);
                      }}
                    >
                      <option value="">Tous les statuts</option>
                      <option value="publié">Publié</option>
                      <option value="brouillon">Brouillon</option>
                      <option value="désactivé">Désactivé</option>
                    </select>
                    <select
                      className="form-select dash-filter-select"
                      aria-label="Filtrer gratuit/payant"
                      value={prodFreeFilter}
                      onChange={e => {
                        setProdFreeFilter(e.target.value);
                        setProdPage(1);
                      }}
                    >
                      <option value="">Gratuit &amp; payant</option>
                      <option value="free">Gratuits</option>
                      <option value="paid">Payants</option>
                    </select>
                  </div>

                  {selectedProductIds.length > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                        padding: '10px 14px',
                        marginBottom: 12,
                        borderRadius: 10,
                        background: 'rgba(239, 68, 68, 0.06)',
                        border: '1px solid rgba(239, 68, 68, 0.22)'
                      }}
                    >
                      <span style={{ fontSize: '.88rem', fontWeight: 600, color: '#0f172a' }}>
                        <i className="fa-solid fa-check-double" style={{ color: '#ef4444', marginRight: 6 }} />
                        {selectedProductIds.length} produit(s) sélectionné(s)
                      </span>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        {filteredProducts.length > pagedProducts.length && !allFilteredSelected && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={selectAllFilteredProducts}
                            >
                              Sélectionner tous ({filteredProducts.length})
                            </button>
                          )}
                        <button type="button" className="btn btn-outline btn-sm" onClick={clearProductSelection}>
                          Annuler la sélection
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={deletingProducts}
                          style={{ background: '#ef4444', borderColor: '#ef4444', color: '#fff' }}
                          onClick={handleDeleteSelectedProducts}
                        >
                          <i className="fa-regular fa-trash-can" />{' '}
                          {deletingProducts ? 'Suppression…' : `Effacer la sélection (${selectedProductIds.length})`}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="dash-table-wrap">
                    {pagedProducts.length ? (
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th style={{ width: 38, textAlign: 'center' }}>
                              <input
                                ref={prodSelectAllRef}
                                type="checkbox"
                                checked={allPagedSelected}
                                onChange={toggleSelectPagedProducts}
                                aria-label="Sélectionner tous les produits affichés"
                                title="Sélectionner la page"
                                style={{ width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--primary)' }}
                              />
                            </th>
                            <th>Titre</th>
                            <th>Type</th>
                            <th>Niveau</th>
                            <th style={{ textAlign: 'right' }}>Prix</th>
                            <th>Accès</th>
                            <th style={{ textAlign: 'right' }}>Téléch.</th>
                            <th>Statut</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedProducts.map(p => {
                            const isSelected = selectedProductSet.has(p.id);
                            return (
                            <tr
                              key={p.id}
                              style={isSelected ? { background: 'rgba(37, 99, 235, 0.05)' } : undefined}
                            >
                              <td style={{ width: 38, textAlign: 'center' }}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleProductSelection(p.id)}
                                  aria-label={`Sélectionner ${p.title}`}
                                  style={{ width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--primary)' }}
                                />
                              </td>
                              <td style={{ maxWidth: 260 }}>
                                <b>
                                  {p.title.slice(0, 44)}
                                  {p.title.length > 44 ? '…' : ''}
                                </b>
                                {p.author && (
                                  <>
                                    <br />
                                    <small style={{ color: 'var(--text-muted)' }}>
                                      <i className="fa-regular fa-user" /> {p.author}
                                    </small>
                                  </>
                                )}
                              </td>
                              <td>{p.type}</td>
                              <td>
                                {p.level}
                                {p.school_class ? ` · ${p.school_class}` : ''}
                              </td>
                              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                {(() => {
                                  if (p.is_free) return '—';
                                  const pr = resolveProductPricing(p, categories);
                                  if (pr.promoSource === 'category') {
                                    return (
                                      <span>
                                        {pr.showOriginalCrossedOut && (
                                          <s style={{ color: 'var(--text-muted)', fontSize: '.78rem', display: 'block' }}>
                                            {fmtPrice(pr.originalPrice)}
                                          </s>
                                        )}
                                        <b style={{ color: '#e11d48' }}>{fmtPrice(pr.effectivePrice)}</b>
                                        <small style={{ display: 'block', fontSize: '.7rem', color: '#e11d48' }}>
                                          Promo cat.
                                        </small>
                                      </span>
                                    );
                                  }
                                  return fmtPrice(p.price);
                                })()}
                              </td>
                              <td>
                                {p.is_free ? (
                                  <span className="dash-status is-success">Gratuit</span>
                                ) : (
                                  <span className="dash-status is-info">Payant</span>
                                )}
                              </td>
                              <td style={{ textAlign: 'right' }}>{p.downloads || 0}</td>
                              <td>
                                <span
                                  className={`dash-status ${
                                    p.status === 'publié'
                                      ? 'is-success'
                                      : p.status === 'désactivé'
                                      ? 'is-danger'
                                      : 'is-warning'
                                  }`}
                                >
                                  {p.status}
                                </span>
                              </td>
                              <td style={{ whiteSpace: 'nowrap' }}>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  style={{ width: 32, height: 32, display: 'inline-grid', marginRight: 4 }}
                                  title="Modifier"
                                  onClick={() => {
                                    setEditingProduct(p);
                                    setProductModalOpen(true);
                                  }}
                                >
                                  <i className="fa-regular fa-pen-to-square" />
                                </button>
                                <Link
                                  className="icon-btn"
                                  style={{ width: 32, height: 32, display: 'inline-grid', marginRight: 4 }}
                                  to={`/produit?id=${p.id}&preview=1`}
                                  target="_blank"
                                  rel="noopener"
                                  title="Prévisualiser"
                                >
                                  <i className="fa-regular fa-eye" />
                                </Link>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  style={{ width: 32, height: 32, display: 'inline-grid', marginRight: 4 }}
                                  title="Dupliquer"
                                  onClick={() => handleDuplicateProduct(p)}
                                >
                                  <i className="fa-regular fa-copy" />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  style={{
                                    width: 32,
                                    height: 32,
                                    display: 'inline-grid',
                                    marginRight: 4,
                                    color: p.status === 'désactivé' ? '#10b981' : '#f59e0b'
                                  }}
                                  title={p.status === 'désactivé' ? 'Réactiver' : 'Désactiver'}
                                  onClick={() => handleToggleProduct(p)}
                                >
                                  <i className={`fa-solid ${p.status === 'désactivé' ? 'fa-toggle-off' : 'fa-toggle-on'}`} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  style={{ width: 32, height: 32, display: 'inline-grid', color: '#ef4444' }}
                                  title="Supprimer"
                                  onClick={() => handleDeleteProduct(p)}
                                >
                                  <i className="fa-regular fa-trash-can" />
                                </button>
                              </td>
                            </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <div className="dash-empty">
                        <span className="dash-empty-ico">
                          <i className="fa-solid fa-magnifying-glass" />
                        </span>
                        <p>Aucun produit ne correspond à ces critères.</p>
                      </div>
                    )}
                  </div>

                  {totalProdPages > 1 && (
                    <div className="pagination" style={{ marginTop: 18 }}>
                      {Array.from({ length: totalProdPages }, (_, i) => (
                        <button
                          key={i + 1}
                          type="button"
                          className={`page-btn ${i + 1 === safeProdPage ? 'active' : ''}`}
                          onClick={() => setProdPage(i + 1)}
                        >
                          {i + 1}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 3. Catégories */}
              {panel === 'admin-categories' && (
                <div className="dash-card">
                  <div className="dash-card-head">
                    <div>
                      <h3>
                        <i className="fa-solid fa-folder-tree" /> Catégories de documents
                      </h3>
                      <p className="dash-card-sub">{filteredCategories.length} catégorie(s) configurée(s)</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setEditingCategory(null);
                        setCategoryModalOpen(true);
                      }}
                    >
                      <i className="fa-solid fa-plus" /> Nouvelle catégorie
                    </button>
                  </div>

                  <div className="dash-toolbar">
                    <select
                      className="form-select dash-filter-select"
                      aria-label="Filtrer par groupe"
                      value={catGroupFilter}
                      onChange={e => setCatGroupFilter(e.target.value)}
                    >
                      <option value="">Tous les groupes</option>
                      <option>Académique</option>
                      <option>Professionnel</option>
                      <option>Scolaire</option>
                    </select>
                  </div>

                  <div className="dash-table-wrap">
                    {filteredCategories.length ? (
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Catégorie</th>
                            <th>Groupe</th>
                            <th>Slug</th>
                            <th>Promo (prix unique)</th>
                            <th>Statut</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredCategories.map(c => {
                            const hasCatPromo = isCategoryPromoActive(c);
                            return (
                            <tr key={c.id}>
                              <td>
                                <b>
                                  <i className={`fa-solid ${c.icon || 'fa-folder'}`} style={{ color: 'var(--primary)' }} />{' '}
                                  {c.name}
                                </b>
                                <br />
                                <small style={{ color: 'var(--text-muted)' }}>{(c.description || '').slice(0, 60)}</small>
                              </td>
                              <td>
                                <span
                                  className={`dash-status ${
                                    c.group === 'Académique'
                                      ? 'is-info'
                                      : c.group === 'Professionnel'
                                      ? 'is-violet'
                                      : 'is-warning'
                                  }`}
                                >
                                  {c.group || '—'}
                                </span>
                              </td>
                              <td>
                                <code style={{ fontSize: '.8rem' }}>{c.slug}</code>
                              </td>
                              <td style={{ whiteSpace: 'nowrap' }}>
                                {hasCatPromo ? (
                                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <span
                                      className="dash-status is-danger"
                                      style={{ fontWeight: 700 }}
                                    >
                                      <i className="fa-solid fa-tag" /> {fmtPrice(c.promo_price!)}
                                    </span>
                                    <button
                                      type="button"
                                      className="btn btn-outline btn-sm"
                                      style={{ padding: '3px 8px', fontSize: '.74rem' }}
                                      title="Désactiver la promo de cette catégorie"
                                      onClick={async () => {
                                        try {
                                          const updated = await API.update<Category>('categories', c.id, {
                                            promo_enabled: false,
                                            promo_price: 0
                                          });
                                          const nextCats = categories.map(x =>
                                            x.id === c.id ? { ...x, ...updated, promo_enabled: false, promo_price: 0 } : x
                                          );
                                          setCategories(nextCats);
                                          void refreshCategories(nextCats);
                                          logAction('Arrêt promo catégorie', c.id, c.name);
                                          toast(`Promo retirée sur « ${c.name} ».`);
                                        } catch (err: any) {
                                          toast(err?.message || 'Erreur lors de la mise à jour.', 'error');
                                        }
                                      }}
                                    >
                                      Retirer
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    style={{ padding: '4px 9px', fontSize: '.78rem' }}
                                    onClick={() => {
                                      setEditingCategory(c);
                                      setCategoryModalOpen(true);
                                    }}
                                  >
                                    <i className="fa-solid fa-tag" /> Mettre en promo
                                  </button>
                                )}
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className={`btn btn-sm ${c.active ? 'btn-primary' : 'btn-outline'}`}
                                  title={c.active ? 'Désactiver' : 'Activer'}
                                  onClick={async () => {
                                    await API.update('categories', c.id, { active: !c.active });
                                    const nextCats = categories.map(x => (x.id === c.id ? { ...x, active: !c.active } : x));
                                    setCategories(nextCats);
                                    void refreshCategories(nextCats);
                                    logAction(!c.active ? 'Activation catégorie' : 'Désactivation catégorie', c.id, c.name);
                                    toast(`Catégorie ${!c.active ? 'activée' : 'désactivée'}.`);
                                  }}
                                >
                                  <i className={`fa-solid ${c.active ? 'fa-eye' : 'fa-eye-slash'}`} />{' '}
                                  {c.active ? 'Active' : 'Masquée'}
                                </button>
                              </td>
                              <td style={{ whiteSpace: 'nowrap' }}>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  style={{ width: 34, height: 34, display: 'inline-grid', marginRight: 4 }}
                                  title="Modifier"
                                  onClick={() => {
                                    setEditingCategory(c);
                                    setCategoryModalOpen(true);
                                  }}
                                >
                                  <i className="fa-regular fa-pen-to-square" />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  style={{ width: 34, height: 34, display: 'inline-grid', color: '#ef4444' }}
                                  title="Supprimer"
                                  onClick={() => {
                                    const used = products.filter(p => p.category === c.slug).length;
                                    askConfirm(
                                      `Supprimer la catégorie « ${c.name} » ?${
                                        used ? ` (${used} produit(s) l'utilisent encore.)` : ''
                                      }`,
                                      async () => {
                                        await API.remove('categories', c.id);
                                        const nextCats = categories.filter(x => x.id !== c.id);
                                        setCategories(nextCats);
                                        void refreshCategories(nextCats);
                                        logAction('Suppression catégorie', c.id, c.name);
                                        toast('Catégorie supprimée.', 'info');
                                      }
                                    );
                                  }}
                                >
                                  <i className="fa-regular fa-trash-can" />
                                </button>
                              </td>
                            </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <div className="dash-empty">
                        <span className="dash-empty-ico">
                          <i className="fa-solid fa-folder-tree" />
                        </span>
                        <p>Aucune catégorie.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 4. Tarifs & délais */}
              {panel === 'admin-pricing' && (
                <>
                  <div className="dash-card">
                    <div className="dash-card-head">
                      <div>
                        <h3>
                          <i className="fa-solid fa-tags" /> Types de documents sur mesure, détails &amp; options
                        </h3>
                        <p className="dash-card-sub">
                          Générez les types de documents, réglez leurs tarifs/pages et personnalisez pour chacun ses détails et options complémentaires.
                        </p>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={seedingDocTypes}
                          onClick={handleGenerateDefaultDocTypes}
                          title="Créer les types manquants et initialiser leurs détails & options par défaut"
                        >
                          <i className={`fa-solid ${seedingDocTypes ? 'fa-spinner fa-spin' : 'fa-wand-magic-sparkles'}`} />{' '}
                          {seedingDocTypes ? 'Génération…' : 'Générer les types par défaut'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setAddingDocType(v => !v)}
                        >
                          <i className="fa-solid fa-plus" /> Nouveau type
                        </button>
                      </div>
                    </div>

                    {addingDocType && (
                      <form
                        onSubmit={handleCreateDocType}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                          gap: 10,
                          marginBottom: 16,
                          padding: 14,
                          borderRadius: 10,
                          background: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          alignItems: 'end'
                        }}
                      >
                        <div style={{ gridColumn: 'span 2' }}>
                          <label className="form-label" style={{ fontSize: '.78rem', marginBottom: 4 }}>
                            Nom du document *
                          </label>
                          <input
                            className="form-input"
                            placeholder="Ex : Article scientifique, Cahier des charges…"
                            value={newDocName}
                            onChange={e => setNewDocName(e.target.value)}
                            autoFocus
                          />
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: '.78rem', marginBottom: 4 }}>
                            Icône
                          </label>
                          <select
                            className="form-select"
                            value={newDocIcon}
                            onChange={e => setNewDocIcon(e.target.value)}
                          >
                            {DOC_TYPE_ICON_CHOICES.map(ic => (
                              <option key={ic.value} value={ic.value}>
                                {ic.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: '.78rem', marginBottom: 4 }}>
                            Prix fixe (FCFA)
                          </label>
                          <input
                            className="form-input"
                            type="number"
                            min={0}
                            value={newDocPrice}
                            onChange={e => setNewDocPrice(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: '.78rem', marginBottom: 4 }}>
                            Pages min
                          </label>
                          <input
                            className="form-input"
                            type="number"
                            min={1}
                            value={newDocMinPages}
                            onChange={e => setNewDocMinPages(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: '.78rem', marginBottom: 4 }}>
                            Pages max
                          </label>
                          <input
                            className="form-input"
                            type="number"
                            min={1}
                            value={newDocMaxPages}
                            onChange={e => setNewDocMaxPages(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: '.78rem', marginBottom: 4 }}>
                            Seuil inclus
                          </label>
                          <input
                            className="form-input"
                            type="number"
                            min={0}
                            value={newDocThreshold}
                            onChange={e => setNewDocThreshold(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: '.78rem', marginBottom: 4 }}>
                            Suppl. / page
                          </label>
                          <input
                            className="form-input"
                            type="number"
                            min={0}
                            value={newDocExtraFee}
                            onChange={e => setNewDocExtraFee(e.target.value)}
                          />
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button type="submit" className="btn btn-primary btn-sm">
                            Créer
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setAddingDocType(false);
                              setNewDocName('');
                            }}
                          >
                            Annuler
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="dash-table-wrap">
                      {docTypes.length ? (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Type de document</th>
                              <th>Prix fixe (FCFA)</th>
                              <th>Pages min</th>
                              <th>Pages max</th>
                              <th>Seuil inclus</th>
                              <th>Suppl. / page</th>
                              <th>Détails &amp; options</th>
                              <th>Actif</th>
                              <th>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {docTypes.map(d => {
                              const resolvedCfg = resolveDocTypeConfig(d.id, docTypeConfigsMap, d.name);
                              const secCount = resolvedCfg.sections?.length || 0;
                              const qCount = (resolvedCfg.sections || []).reduce((sum, s) => sum + s.fields.length, 0);
                              return (
                                <PricingRow
                                  key={d.id}
                                  docType={d}
                                  sectionsCount={secCount}
                                  questionsCount={qCount}
                                  optionsCount={resolvedCfg.extras.length}
                                  onSave={handleSaveDocType}
                                  onConfigure={dt => setEditingDocTypeConfig(dt)}
                                  onDelete={handleDeleteDocType}
                                />
                              );
                            })}
                          </tbody>
                        </table>
                      ) : (
                        <div className="dash-empty">
                          <span className="dash-empty-ico">
                            <i className="fa-solid fa-tags" />
                          </span>
                          <p>Aucun type de document configuré. Cliquez sur « Générer les types par défaut » pour démarrer.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="dash-card">
                    <div className="dash-card-head">
                      <div>
                        <h3>
                          <i className="fa-regular fa-clock" /> Niveaux de délais de livraison
                        </h3>
                        <p className="dash-card-sub">
                          Configurez les 3 niveaux (Express, Standard, Prolongé), leur badge, leur description et les suppléments tarifaires appliqués dans le configurateur.
                        </p>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={resettingDeadlines}
                          onClick={handleResetRecommendedDeadlines}
                        >
                          <i className={`fa-solid ${resettingDeadlines ? 'fa-spinner fa-spin' : 'fa-rotate'}`} />{' '}
                          {resettingDeadlines ? 'Application…' : 'Appliquer la grille recommandée'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setAddingDeadline(v => !v)}
                        >
                          <i className="fa-solid fa-plus" /> Ajouter un niveau
                        </button>
                      </div>
                    </div>

                    {isLegacyDeadlineList(deadlines) && (
                      <div
                        style={{
                          marginBottom: 14,
                          padding: '12px 14px',
                          borderRadius: 10,
                          background: '#fffbeb',
                          border: '1px solid #fde68a',
                          color: '#92400e',
                          fontSize: '.86rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          flexWrap: 'wrap'
                        }}
                      >
                        <span>
                          <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: 6 }} />
                          Votre base contient encore les anciens délais horaires (6h à 15 jours). Cliquez sur{' '}
                          <b>Appliquer la grille recommandée</b> pour basculer vers Express, Standard et Prolongé.
                        </span>
                      </div>
                    )}

                    {addingDeadline && (
                      <form
                        onSubmit={handleCreateDeadline}
                        style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14, alignItems: 'center' }}
                      >
                        <input
                          className="form-input"
                          placeholder="Libellé du nouveau niveau (ex : Ultra express)"
                          style={{ flex: 1, minWidth: 220, padding: '8px 12px', fontSize: '.9rem' }}
                          value={newDeadlineLabel}
                          onChange={e => setNewDeadlineLabel(e.target.value)}
                          autoFocus
                        />
                        <button type="submit" className="btn btn-primary btn-sm">
                          Créer
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setAddingDeadline(false);
                            setNewDeadlineLabel('');
                          }}
                        >
                          Annuler
                        </button>
                      </form>
                    )}

                    <div className="dash-table-wrap">
                      {deadlines.length ? (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Niveau</th>
                              <th>Badge</th>
                              <th>Description</th>
                              <th>Supplément (%)</th>
                              <th>Supplément fixe (FCFA)</th>
                              <th>Ordre</th>
                              <th>Actif</th>
                              <th>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {deadlines.map(d => (
                              <DeadlineRow
                                key={d.id}
                                deadline={d}
                                onSave={handleSaveDeadline}
                                onDelete={handleDeleteDeadline}
                              />
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <div className="dash-empty">
                          <span className="dash-empty-ico">
                            <i className="fa-regular fa-clock" />
                          </span>
                          <p>Aucun délai configuré. Cliquez sur « Appliquer la grille recommandée ».</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="dash-card">
                    <div className="dash-card-head">
                      <div>
                        <h3>
                          <i className="fa-solid fa-table-list" /> Grille des délais par type de prestation
                        </h3>
                        <p className="dash-card-sub">
                          Fourchettes min.–max. affichées au client selon la prestation sélectionnée dans le configurateur.
                        </p>
                      </div>
                    </div>
                    <div className="dash-table-wrap">
                      {docTypes.length ? (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Type de prestation</th>
                              <th>Express (min.–max.)</th>
                              <th>Standard (min.–max.)</th>
                              <th>Prolongé (min.–max.)</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {docTypes.map(d => (
                              <DocTypeDelayRow key={d.id} docType={d} onSave={handleSaveDocType} />
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <div className="dash-empty">
                          <p>Aucun type de document configuré.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="dash-card">
                    <div className="dash-card-head">
                      <div>
                        <h3>
                          <i className="fa-solid fa-download" /> Limite de téléchargements
                        </h3>
                        <p className="dash-card-sub">
                          Nombre maximal de téléchargements autorisés par document livré (défaut : 3).
                        </p>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        className="form-input"
                        type="number"
                        min={1}
                        max={20}
                        style={{ width: 110 }}
                        aria-label="Limite de téléchargements"
                        value={maxDownloadsInput}
                        onChange={e => setMaxDownloadsInput(e.target.value)}
                      />
                      <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveMaxDownloads}>
                        <i className="fa-regular fa-floppy-disk" /> Enregistrer
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* 5. Commandes */}
              {panel === 'admin-orders' && (
                <div className="dash-card">
                  <div className="dash-card-head">
                    <div>
                      <h3>
                        <i className="fa-solid fa-bag-shopping" /> Commandes catalogue
                      </h3>
                      <p className="dash-card-sub">
                        {qGlobal
                          ? `${filteredAdminOrders.length} résultat(s) sur ${orders.length}`
                          : `${orders.length} commande(s) enregistrée(s)`}
                      </p>
                    </div>
                  </div>
                  <div className="dash-table-wrap">
                    {filteredAdminOrders.length ? (
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>N°</th>
                            <th>Client</th>
                            <th>Articles</th>
                            <th style={{ textAlign: 'right' }}>Total</th>
                            <th>Paiement</th>
                            <th>Date</th>
                            <th>Rédacteur</th>
                            <th>Statut</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAdminOrders.map(o => {
                            const orderItems = parseOrderItems(o.items);
                            const currentWriterId = resolveAssignedWriterId(o.assigned_writer_id, o.assigned_to);
                            return (
                              <tr key={o.id}>
                                <td>
                                  <b>{o.order_number}</b>
                                </td>
                                <td>
                                  {o.customer_name}
                                  <br />
                                  <small style={{ color: 'var(--text-muted)' }}>{o.customer_email}</small>
                                  {o.customer_phone ? (
                                    <small style={{ display: 'block', color: 'var(--text-muted)' }}>{o.customer_phone}</small>
                                  ) : null}
                                </td>
                                <td style={{ maxWidth: 260 }}>
                                  {orderItems.length ? (
                                    <>
                                      {orderItems.slice(0, 2).map((it, idx) => (
                                        <div key={idx} style={{ fontSize: '.84rem', lineHeight: 1.35 }}>
                                          {it.qty > 1 ? `${it.qty}× ` : ''}
                                          {it.title}
                                        </div>
                                      ))}
                                      {orderItems.length > 2 && (
                                        <small style={{ color: 'var(--text-muted)' }}>
                                          +{orderItems.length - 2} autre(s) article(s)
                                        </small>
                                      )}
                                    </>
                                  ) : (
                                    <span style={{ color: 'var(--text-muted)' }}>—</span>
                                  )}
                                  {o.coupon_code ? (
                                    <small style={{ display: 'block', color: 'var(--primary)' }}>
                                      Coupon : {o.coupon_code}
                                    </small>
                                  ) : null}
                                </td>
                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700 }}>{fmtPrice(o.total || 0)}</td>
                                <td>
                                  {o.payment_method || '—'}
                                  {o.payment_ref ? (
                                    <small style={{ display: 'block', color: 'var(--text-muted)' }}>Réf : {o.payment_ref}</small>
                                  ) : null}
                                </td>
                                <td>{o.created_at ? new Date(o.created_at).toLocaleDateString('fr-FR') : '—'}</td>
                                <td>
                                  <select
                                    className="form-select"
                                    style={{ padding: '7px 10px', fontSize: '.85rem', width: 165 }}
                                    aria-label={`Rédacteur commande ${o.order_number}`}
                                    value={currentWriterId}
                                    onChange={e => handleAssignCatalogWriter(o.id, e.target.value)}
                                  >
                                    <option value="">— Non attribué —</option>
                                    {writers
                                      .filter(w => (w.status || 'actif') === 'actif' || w.id === currentWriterId)
                                      .map(w => (
                                        <option key={w.id} value={w.id}>
                                          {w.name || w.email}{w.status && w.status !== 'actif' ? ` (${w.status})` : ''}
                                        </option>
                                      ))}
                                  </select>
                                </td>
                                <td>
                                  <select
                                    className="form-select"
                                    style={{ padding: '7px 10px', fontSize: '.85rem', width: 'auto' }}
                                    value={o.status}
                                    onChange={e => handleOrderStatusChange(o.id, e.target.value)}
                                  >
                                    {ORDER_STATUSES.map(s => (
                                      <option key={s}>{s}</option>
                                    ))}
                                  </select>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <div className="dash-empty">
                        <span className="dash-empty-ico">
                          <i className="fa-regular fa-folder-open" />
                        </span>
                        <p>Aucune commande ne correspond à cette recherche.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 6. Sur mesure */}
              {panel === 'admin-custom' && (
                <div className="dash-card">
                  <div className="dash-card-head">
                    <div>
                      <h3>
                        <i className="fa-solid fa-wand-magic-sparkles" /> Commandes personnalisées payées
                      </h3>
                      <p className="dash-card-sub">
                        Seules les commandes réglées apparaissent ici. Déposez le document final pour passer le statut à « terminée » et notifier le client.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => selectPanel('admin-payments')}
                      >
                        <i className="fa-solid fa-money-check-dollar" /> Historique de paiement
                        {paymentHistorySummary.unpaidCustomCount > 0
                          ? ` (${paymentHistorySummary.unpaidCustomCount} non payée${paymentHistorySummary.unpaidCustomCount > 1 ? 's' : ''})`
                          : ''}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => selectPanel('admin-pricing')}
                      >
                        <i className="fa-solid fa-sliders" /> Types, détails &amp; options
                      </button>
                    </div>
                  </div>
                  <div className="dash-table-wrap">
                    {filteredAdminCustom.length ? (
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>N°</th>
                            <th>Client</th>
                            <th>Document</th>
                            <th style={{ textAlign: 'right' }}>Prix est.</th>
                            <th>Rédacteur</th>
                            <th>Statut</th>
                            <th>Livraison</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAdminCustom.map(o => {
                            const nbDelivered = orderFiles.filter(
                              f => f.order_id === o.id && f.order_kind !== 'custom_ref' && f.is_current
                            ).length;
                            const parsedMeta = parseCustomOrderMeta(o);
                            const nbClientFiles =
                              orderFiles.filter(f => f.order_id === o.id && f.order_kind === 'custom_ref').length ||
                              (parsedMeta.meta?.referenceFiles?.length || 0);
                            const displayPrice = parsedMeta.meta?.confirmedPrice ?? o.estimated_price ?? 0;
                            return (
                              <tr key={o.id}>
                                <td>
                                  <button
                                    type="button"
                                    onClick={() => setInspectingCustomOrder(o)}
                                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--primary)', fontWeight: 800, textAlign: 'left' }}
                                  >
                                    {o.order_number}
                                  </button>
                                  {nbClientFiles > 0 && (
                                    <small style={{ display: 'block', color: '#475569' }}>
                                      <i className="fa-solid fa-paperclip" /> {nbClientFiles} pj client
                                    </small>
                                  )}
                                </td>
                                <td>
                                  {o.customer_name}
                                  <br />
                                  <small style={{ color: 'var(--text-muted)' }}>{o.customer_email}</small>
                                </td>
                                <td style={{ maxWidth: 220 }}>
                                  {o.doc_type}
                                  <br />
                                  <small style={{ color: 'var(--text-muted)' }}>{(o.subject || '').slice(0, 46)}</small>
                                </td>
                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700 }}>
                                  {fmtPrice(displayPrice)}
                                  {o.payment_status ? (
                                    <small
                                      style={{
                                        display: 'block',
                                        fontWeight: 600,
                                        color: o.payment_status === 'payée' ? '#059669' : '#d97706'
                                      }}
                                    >
                                      {o.payment_status}
                                      {o.payment_ref ? ` · #${o.payment_ref}` : ''}
                                    </small>
                                  ) : null}
                                </td>
                                <td>
                                  {(() => {
                                    const currentWriterId = resolveAssignedWriterId(o.assigned_writer_id, o.assigned_to);
                                    return (
                                      <select
                                        className="form-select"
                                        style={{ padding: '7px 10px', fontSize: '.85rem', width: 165 }}
                                        aria-label={`Rédacteur commande ${o.order_number}`}
                                        value={currentWriterId}
                                        onChange={e => handleAssignCustomWriter(o.id, e.target.value)}
                                      >
                                        <option value="">— Non attribué —</option>
                                        {writers
                                          .filter(w => (w.status || 'actif') === 'actif' || w.id === currentWriterId)
                                          .map(w => (
                                            <option key={w.id} value={w.id}>
                                              {w.name || w.email}{w.status && w.status !== 'actif' ? ` (${w.status})` : ''}
                                            </option>
                                          ))}
                                      </select>
                                    );
                                  })()}
                                </td>
                                <td>
                                  <select
                                    className="form-select"
                                    style={{ padding: '7px 10px', fontSize: '.85rem', width: 'auto' }}
                                    value={o.status}
                                    onChange={e => handleCustomStatusChange(o.id, e.target.value)}
                                  >
                                    {CUSTOM_STATUSES.map(s => (
                                      <option key={s}>{s}</option>
                                    ))}
                                  </select>
                                </td>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                    <button
                                      type="button"
                                      className="btn btn-outline btn-sm"
                                      onClick={() => setInspectingCustomOrder(o)}
                                      title="Voir le questionnaire complet, les fichiers envoyés et les notes"
                                    >
                                      <i className="fa-regular fa-eye" /> Détails
                                    </button>
                                    <button
                                      type="button"
                                      className={`btn ${nbDelivered ? 'btn-outline' : 'btn-primary'} btn-sm`}
                                      style={{ whiteSpace: 'nowrap' }}
                                      onClick={() => setDeliveryOrder(o)}
                                    >
                                      <i className="fa-solid fa-file-arrow-up" />{' '}
                                      {nbDelivered ? `${nbDelivered} livré${nbDelivered > 1 ? 's' : ''}` : 'Livrer'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <div className="dash-empty">
                        <span className="dash-empty-ico">
                          <i className="fa-solid fa-wand-magic-sparkles" />
                        </span>
                        <p>Aucune commande sur mesure trouvée.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 6a. Rédacteurs */}
              {panel === 'admin-writers' && (
                <>
                  <div className="dash-kpi-grid" style={{ marginBottom: 18 }}>
                    <div className="dash-kpi-card is-hero">
                      <span className="dash-kpi-label">Rédacteurs enregistrés</span>
                      <strong className="dash-kpi-val">{writers.length}</strong>
                      <span className="dash-kpi-sub">{activeWriters.length} actif(s)</span>
                    </div>
                    <div className="dash-kpi-card">
                      <span className="dash-kpi-label">Sur mesure attribuées</span>
                      <strong className="dash-kpi-val">
                        {customOrders.filter(o => resolveAssignedWriterId(o.assigned_writer_id, o.assigned_to) !== '').length}
                      </strong>
                      <span className="dash-kpi-sub">Dossiers confiés</span>
                    </div>
                    <div className="dash-kpi-card">
                      <span className="dash-kpi-label">Commandes catalogue attribuées</span>
                      <strong className="dash-kpi-val">
                        {orders.filter(o => resolveAssignedWriterId(o.assigned_writer_id, o.assigned_to) !== '').length}
                      </strong>
                      <span className="dash-kpi-sub">Suivi rédaction</span>
                    </div>
                    <div className="dash-kpi-card">
                      <span className="dash-kpi-label">Dossiers non attribués</span>
                      <strong className="dash-kpi-val">
                        {paidCustomOrders.filter(o => resolveAssignedWriterId(o.assigned_writer_id, o.assigned_to) === '' && o.status !== 'terminée' && o.status !== 'annulée').length}
                      </strong>
                      <span className="dash-kpi-sub">Sur mesure à confier</span>
                    </div>
                  </div>

                  <div className="dash-card" style={{ marginBottom: 18 }}>
                    <div className="dash-card-head">
                      <div>
                        <h3>
                          <i className="fa-solid fa-pen-nib" /> Équipe rédactionnelle interne
                        </h3>
                        <p className="dash-card-sub">
                          Seul l’administrateur peut créer un rédacteur ou lui confier des commandes. Les clients ne voient jamais l’existence de ces comptes.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setAddingWriterOpen(v => !v)}
                      >
                        <i className={`fa-solid ${addingWriterOpen ? 'fa-minus' : 'fa-user-plus'}`} />{' '}
                        {addingWriterOpen ? 'Fermer le formulaire' : 'Nouveau rédacteur'}
                      </button>
                    </div>

                    {addingWriterOpen && (
                      <form
                        onSubmit={handleCreateWriter}
                        style={{
                          background: '#f8fafc',
                          border: '1px solid var(--border)',
                          borderRadius: 12,
                          padding: 16,
                          marginBottom: 16
                        }}
                      >
                        <div className="form-row">
                          <div className="form-group">
                            <label className="form-label">Nom complet *</label>
                            <input
                              className="form-input"
                              placeholder="Ex. Marc Adébayo"
                              value={writerName}
                              onChange={e => setWriterName(e.target.value)}
                              required
                            />
                          </div>
                          <div className="form-group">
                            <label className="form-label">Email professionnel *</label>
                            <input
                              type="email"
                              className="form-input"
                              placeholder="redacteur@domaine.com"
                              value={writerEmail}
                              onChange={e => setWriterEmail(e.target.value)}
                              required
                            />
                          </div>
                        </div>
                        <div className="form-row">
                          <div className="form-group">
                            <label className="form-label">Téléphone</label>
                            <input
                              className="form-input"
                              placeholder="+229 ..."
                              value={writerPhone}
                              onChange={e => setWriterPhone(e.target.value)}
                            />
                          </div>
                          <div className="form-group">
                            <label className="form-label">Mot de passe initial (min. 6 car.) *</label>
                            <input
                              type="password"
                              className="form-input"
                              placeholder="••••••••"
                              value={writerPassword}
                              onChange={e => setWriterPassword(e.target.value)}
                              minLength={6}
                              required
                            />
                          </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '.84rem', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={writerSendEmail}
                              onChange={e => setWriterSendEmail(e.target.checked)}
                            />
                            Envoyer un email d’activation avec le lien vers l’espace rédaction
                          </label>
                          <button type="submit" className="btn btn-primary btn-sm" disabled={writerCreating}>
                            <i className={`fa-solid ${writerCreating ? 'fa-spinner fa-spin' : 'fa-check'}`} />{' '}
                            {writerCreating ? 'Création…' : 'Créer le compte rédacteur'}
                          </button>
                        </div>
                      </form>
                    )}

                    {clientUsers.length > 0 && (
                      <div
                        style={{
                          display: 'flex',
                          gap: 10,
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          background: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: 10,
                          padding: '10px 14px',
                          marginBottom: 16
                        }}
                      >
                        <span style={{ fontSize: '.84rem', fontWeight: 700, color: '#0f172a' }}>
                          <i className="fa-solid fa-user-check" style={{ color: 'var(--primary)' }} /> Promouvoir un compte existant :
                        </span>
                        <select
                          className="form-select"
                          style={{ width: 'auto', minWidth: 240, flex: '1 1 240px', padding: '7px 10px', fontSize: '.85rem' }}
                          aria-label="Sélectionner un compte client à promouvoir rédacteur"
                          value={promoteUserId}
                          onChange={e => setPromoteUserId(e.target.value)}
                        >
                          <option value="">Choisir un utilisateur…</option>
                          {clientUsers.map(u => (
                            <option key={u.id} value={u.id}>
                              {u.name || 'Sans nom'} ({u.email})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={!promoteUserId || writerPromoting}
                          onClick={async () => {
                            if (!promoteUserId) return;
                            setWriterPromoting(true);
                            try {
                              await handleSetWriterRole(promoteUserId, 'redacteur', 'actif');
                              setPromoteUserId('');
                            } finally {
                              setWriterPromoting(false);
                            }
                          }}
                        >
                          <i className={`fa-solid ${writerPromoting ? 'fa-spinner fa-spin' : 'fa-arrow-up'}`} />{' '}
                          Nommer rédacteur
                        </button>
                      </div>
                    )}

                    <div className="dash-table-wrap">
                      {writers.length ? (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Rédacteur</th>
                              <th>Contact</th>
                              <th style={{ textAlign: 'right' }}>Sur mesure</th>
                              <th style={{ textAlign: 'right' }}>Catalogue</th>
                              <th style={{ textAlign: 'right' }}>Terminés</th>
                              <th>Statut</th>
                              <th />
                            </tr>
                          </thead>
                          <tbody>
                            {writers.map(w => {
                              const wCustom = customOrders.filter(
                                o => resolveAssignedWriterId(o.assigned_writer_id, o.assigned_to) === w.id
                              );
                              const wCatalog = orders.filter(
                                o => resolveAssignedWriterId(o.assigned_writer_id, o.assigned_to) === w.id
                              );
                              const wDone = wCustom.filter(o => o.status === 'terminée' || o.status === 'livrée').length;
                              return (
                                <tr key={w.id}>
                                  <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                      <div className="user-avatar" style={{ width: 34, height: 34, fontSize: '.78rem' }}>
                                        {(w.name || w.email || 'R')
                                          .split(' ')
                                          .map(p => p[0])
                                          .slice(0, 2)
                                          .join('')
                                          .toUpperCase()}
                                      </div>
                                      <div>
                                        <b>{w.name || 'Rédacteur'}</b>
                                        <small style={{ display: 'block', color: 'var(--text-muted)' }}>
                                          Dern. connexion : {fmtDate(w.last_login_ts)}
                                        </small>
                                      </div>
                                    </div>
                                  </td>
                                  <td>
                                    {w.email}
                                    {w.phone ? (
                                      <small style={{ display: 'block', color: 'var(--text-muted)' }}>{w.phone}</small>
                                    ) : null}
                                  </td>
                                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{wCustom.length}</td>
                                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{wCatalog.length}</td>
                                  <td style={{ textAlign: 'right', fontWeight: 700, color: '#059669' }}>{wDone}</td>
                                  <td>
                                    <select
                                      className="form-select"
                                      style={{ padding: '6px 10px', fontSize: '.82rem', width: 'auto' }}
                                      aria-label={`Statut de ${w.name || w.email}`}
                                      value={w.status || 'actif'}
                                      onChange={e =>
                                        handleSetWriterRole(
                                          w.id,
                                          'redacteur',
                                          e.target.value as 'actif' | 'suspendu' | 'désactivé'
                                        )
                                      }
                                    >
                                      <option value="actif">actif</option>
                                      <option value="suspendu">suspendu</option>
                                      <option value="désactivé">désactivé</option>
                                    </select>
                                  </td>
                                  <td style={{ whiteSpace: 'nowrap' }}>
                                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                                      <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        onClick={() => setSelectedClient(w)}
                                        title="Modifier le profil ou réinitialiser le mot de passe"
                                      >
                                        <i className="fa-solid fa-key" /> Gérer
                                      </button>
                                      <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        style={{ color: '#b45309', borderColor: '#fde68a' }}
                                        onClick={() =>
                                          askConfirm(
                                            `Retirer le rôle rédacteur à ${w.name || w.email} et le basculer en client ?`,
                                            () => handleSetWriterRole(w.id, 'client', w.status as 'actif' | 'suspendu' | 'désactivé')
                                          )
                                        }
                                        title="Retirer l'accès rédaction"
                                      >
                                        <i className="fa-solid fa-user-minus" /> Retirer
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      ) : (
                        <div className="dash-empty">
                          <span className="dash-empty-ico">
                            <i className="fa-solid fa-pen-nib" />
                          </span>
                          <p>Aucun rédacteur enregistré pour le moment.</p>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => setAddingWriterOpen(true)}
                          >
                            <i className="fa-solid fa-user-plus" /> Créer le premier rédacteur
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* 6b. Historique de paiement */}
              {panel === 'admin-payments' && (
                <AdminPaymentsPanel
                  orders={orders}
                  customOrders={customOrders}
                  globalQuery={globalQuery}
                  onInspectCustomOrder={order => setInspectingCustomOrder(order)}
                  onCatalogStatusChange={handleOrderStatusChange}
                  onOrderVerified={({ orderKind, orderId, orderStatus, customStatus, txId }) => {
                    if (orderKind === 'custom') {
                      setCustomOrders(prev =>
                        prev.map(co =>
                          co.id === orderId
                            ? {
                                ...co,
                                payment_status: orderStatus,
                                ...(customStatus ? { status: customStatus } : {}),
                                ...(txId ? { payment_ref: txId } : {})
                              }
                            : co
                        )
                      );
                    } else {
                      setOrders(prev =>
                        prev.map(o =>
                          o.id === orderId
                            ? {
                                ...o,
                                status: orderStatus,
                                ...(txId ? { payment_ref: txId } : {})
                              }
                            : o
                        )
                      );
                    }
                  }}
                  onOpenCustomPanel={() => selectPanel('admin-custom')}
                  toast={toast}
                  logAction={logAction}
                />
              )}

              {/* 7. Clients */}
              {panel === 'admin-clients' && (
                <div className="dash-card">
                  <div className="dash-card-head">
                    <div>
                      <h3>
                        <i className="fa-solid fa-users" /> Répertoire clients
                      </h3>
                      <p className="dash-card-sub">{filteredClients.length} compte(s) trouvé(s)</p>
                    </div>
                  </div>
                  <div className="dash-toolbar">
                    <div className="dash-search-box">
                      <i className="fa-solid fa-magnifying-glass" />
                      <input
                        className="form-input"
                        placeholder="Rechercher nom, email, téléphone…"
                        aria-label="Rechercher un client"
                        value={clientSearchInput}
                        onChange={e => setClientSearchInput(e.target.value)}
                      />
                    </div>
                    <select
                      className="form-select dash-filter-select"
                      aria-label="Filtrer par rôle"
                      value={clientRoleFilter}
                      onChange={e => setClientRoleFilter(e.target.value)}
                    >
                      <option value="">Tous les rôles</option>
                      <option>client</option>
                      <option>admin</option>
                      <option>super_admin</option>
                      <option>moderateur</option>
                      <option>redacteur</option>
                      <option>support</option>
                    </select>
                    <select
                      className="form-select dash-filter-select"
                      aria-label="Filtrer par statut"
                      value={clientStatusFilter}
                      onChange={e => setClientStatusFilter(e.target.value)}
                    >
                      <option value="">Tous les statuts</option>
                      <option>actif</option>
                      <option>suspendu</option>
                      <option>désactivé</option>
                    </select>
                  </div>

                  <div className="dash-table-wrap">
                    {filteredClients.length ? (
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Client</th>
                            <th>Contact</th>
                            <th>Localisation</th>
                            <th>Inscrit le</th>
                            <th>Dern. connexion</th>
                            <th style={{ textAlign: 'right' }}>Cmd.</th>
                            <th style={{ textAlign: 'right' }}>Téléch.</th>
                            <th>Rôle</th>
                            <th>Statut</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {filteredClients.map(u => {
                            const nbOrders = clientOrdersOf(u.email).length + clientCustomOf(u.email).length;
                            const nbDl = clientDownloadsOf(u);
                            const initials = (u.name || u.email || '?')
                              .split(' ')
                              .map(w => w[0])
                              .slice(0, 2)
                              .join('')
                              .toUpperCase();
                            return (
                              <tr key={u.id}>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                  {u.photo ? (
                                    <img
                                      src={u.photo}
                                      alt=""
                                      loading="lazy"
                                      decoding="async"
                                      style={{
                                        width: 32,
                                        height: 32,
                                        borderRadius: '50%',
                                        objectFit: 'cover',
                                        verticalAlign: 'middle',
                                        marginRight: 8
                                      }}
                                    />
                                  ) : (
                                    <span
                                      className="avatar"
                                      style={{
                                        width: 32,
                                        height: 32,
                                        fontSize: '.75rem',
                                        display: 'inline-grid',
                                        placeItems: 'center',
                                        verticalAlign: 'middle',
                                        marginRight: 8
                                      }}
                                    >
                                      {initials}
                                    </span>
                                  )}
                                  <b>{u.name || '—'}</b>
                                  {u.first_name ? ` ${u.first_name}` : ''}
                                </td>
                                <td>
                                  <small>
                                    {u.email}
                                    <br />
                                    {u.phone || '—'}
                                  </small>
                                </td>
                                <td>
                                  <small>
                                    {u.country || '—'}
                                    {u.city ? ` · ${u.city}` : ''}
                                  </small>
                                </td>
                                <td>
                                  <small>{u.created_at ? new Date(u.created_at).toLocaleDateString('fr-FR') : '—'}</small>
                                </td>
                                <td>
                                  <small>
                                    {u.last_login_ts ? new Date(u.last_login_ts).toLocaleDateString('fr-FR') : '—'}
                                  </small>
                                </td>
                                <td style={{ textAlign: 'right' }}>{nbOrders}</td>
                                <td style={{ textAlign: 'right' }}>{nbDl}</td>
                                <td>
                                  <span className={`dash-status ${u.role === 'client' ? 'is-info' : 'is-violet'}`}>
                                    {u.role || 'client'}
                                  </span>
                                </td>
                                <td>
                                  <span
                                    className={`dash-status ${
                                      (u.status || 'actif') === 'actif'
                                        ? 'is-success'
                                        : u.status === 'suspendu'
                                        ? 'is-warning'
                                        : 'is-danger'
                                    }`}
                                  >
                                    {u.status || 'actif'}
                                  </span>
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    onClick={() => setSelectedClient(u)}
                                  >
                                    <i className="fa-regular fa-id-card" /> Fiche
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <div className="dash-empty">
                        <span className="dash-empty-ico">
                          <i className="fa-solid fa-users" />
                        </span>
                        <p>Aucun client ne correspond à ces critères.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 8. Notifications admin & logs */}
              {panel === 'admin-notifs' && (
                <>
                  <div className="dash-card">
                    <div className="dash-card-head">
                      <div>
                        <h3>
                          <i className="fa-regular fa-bell" /> Notifications
                        </h3>
                        <p className="dash-card-sub">{unreadAdminNotifs} notification(s) non lue(s)</p>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={clearingData || !unreadAdminNotifs}
                          onClick={async () => {
                            const unread = notifs.filter(n => !n.read);
                            for (const n of unread) {
                              API.update('notifications', n.id, { read: true }).catch(() => {});
                            }
                            setNotifs(prev => prev.map(n => ({ ...n, read: true })));
                            toast('Toutes les notifications sont marquées lues.');
                          }}
                        >
                          <i className="fa-solid fa-check-double" /> Tout marquer lu
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ color: '#ef4444', borderColor: 'rgba(239,68,68,.35)' }}
                          disabled={clearingData || !notifs.length}
                          onClick={handleClearNotifs}
                        >
                          <i className="fa-regular fa-trash-can" /> Tout effacer
                        </button>
                      </div>
                    </div>

                    <div>
                      {notifs.length ? (
                        notifs.slice(0, 50).map(n => (
                          <div
                            key={n.id}
                            className="review-item"
                            style={{ display: 'flex', gap: 12, alignItems: 'flex-start', opacity: n.read ? 0.65 : 1 }}
                          >
                            <i
                              className={`fa-solid ${n.read ? 'fa-envelope-open' : 'fa-envelope'}`}
                              style={{ color: 'var(--primary)', marginTop: 3 }}
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <b style={{ fontSize: '.92rem' }}>{n.title}</b>
                              <p style={{ margin: '4px 0', fontSize: '.88rem', color: 'var(--text-muted)' }}>{n.message}</p>
                              <small style={{ color: 'var(--text-muted)' }}>
                                {n.created_ts ? new Date(n.created_ts).toLocaleString('fr-FR') : ''}
                              </small>
                            </div>
                            {!n.read && (
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={async () => {
                                  await API.update('notifications', n.id, { read: true });
                                  setNotifs(prev => prev.map(x => (x.id === n.id ? { ...x, read: true } : x)));
                                }}
                              >
                                Lu
                              </button>
                            )}
                          </div>
                        ))
                      ) : (
                        <div className="dash-empty">
                          <span className="dash-empty-ico">
                            <i className="fa-regular fa-bell" />
                          </span>
                          <p>Aucune notification.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="dash-card">
                    <div className="dash-card-head">
                      <div>
                        <h3>
                          <i className="fa-solid fa-clipboard-list" /> Journal des actions administrateur
                        </h3>
                        <p className="dash-card-sub">Historique récent des modifications</p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ color: '#ef4444', borderColor: 'rgba(239,68,68,.35)' }}
                        disabled={clearingData || !logs.length}
                        onClick={handleClearLogs}
                      >
                        <i className="fa-regular fa-trash-can" /> Effacer le journal
                      </button>
                    </div>
                    <div style={{ fontSize: '.85rem' }}>
                      {logs.length ? (
                        logs.slice(0, 40).map(l => (
                          <div key={l.id} className="dash-feed-row">
                            <span className="dash-feed-ico" style={{ width: 28, height: 28, fontSize: '.75rem' }}>
                              <i className="fa-solid fa-check" />
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <b>{l.action}</b>
                              {l.details ? ` — ${String(l.details).slice(0, 60)}` : ''}
                              <br />
                              <small style={{ color: 'var(--text-muted)' }}>
                                {l.admin_email || ''} · {l.created_ts ? new Date(l.created_ts).toLocaleString('fr-FR') : ''}
                              </small>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p style={{ color: 'var(--text-muted)', fontSize: '.88rem' }}>
                          Aucune action journalisée pour le moment.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="dash-card" style={{ borderColor: 'rgba(239,68,68,.28)' }}>
                    <div className="dash-card-head">
                      <div>
                        <h3>
                          <i className="fa-solid fa-broom" style={{ color: '#ef4444' }} /> Effacer les données administrateur
                        </h3>
                        <p className="dash-card-sub">
                          Nettoyage sécurisé des données enregistrées tout en préservant l&apos;accès administrateur, les catégories et la grille tarifaire.
                        </p>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ color: '#ef4444', borderColor: 'rgba(239,68,68,.4)' }}
                        disabled={clearingData}
                        onClick={handleClearActivityData}
                      >
                        <i className="fa-solid fa-eraser" />{' '}
                        {clearingData ? 'Suppression en cours…' : "Effacer toutes les données d'activité"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ color: '#b91c1c', borderColor: 'rgba(185,28,28,.35)' }}
                        disabled={clearingData}
                        onClick={handleClearEditorialCatalog}
                      >
                        <i className="fa-regular fa-trash-can" /> Effacer produits, blog &amp; témoignages
                      </button>
                    </div>
                  </div>
                </>
              )}

              {panel === 'admin-emails' && (
                <AdminEmailsPanel
                  users={users}
                  orders={orders}
                  customOrders={customOrders}
                  toast={toast}
                />
              )}

              {/* 9. Avis (modération) */}
              {panel === 'admin-reviews' && (
                <div className="dash-card">
                  <div className="dash-card-head">
                    <div>
                      <h3>
                        <i className="fa-regular fa-star" /> Modération des avis
                      </h3>
                      <p className="dash-card-sub">
                        {reviews.filter(r => !r.approved).length} avis en attente de validation
                      </p>
                    </div>
                  </div>
                  {reviews.length ? (
                    [...reviews]
                      .sort((a, b) => Number(Boolean(a.approved)) - Number(Boolean(b.approved)) || (b.created_at || 0) - (a.created_at || 0))
                      .map(r => {
                      const prod = products.find(p => p.id === r.product_id);
                      return (
                        <div
                          key={r.id}
                          className="review-item"
                          style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}
                        >
                          <div style={{ flex: 1, minWidth: 220 }}>
                            <b>{r.author}</b> <Stars rating={r.rating} />
                            <p style={{ margin: '6px 0', fontSize: '.9rem', color: 'var(--text-muted)' }}>{r.comment}</p>
                            <small style={{ color: 'var(--text-muted)' }}>
                              <i className="fa-regular fa-file" /> {prod ? prod.title.slice(0, 44) : 'Produit supprimé'}
                              {r.created_at ? ` · ${fmtDate(r.created_at)}` : ''}
                            </small>
                          </div>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <span className={`dash-status ${r.approved ? 'is-success' : 'is-warning'}`}>
                              {r.approved ? 'Approuvé' : 'En attente'}
                            </span>
                            {!r.approved && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={async () => {
                                  await API.update('reviews', r.id, { approved: true });
                                  const nextReviews = reviews.map(x => (x.id === r.id ? { ...x, approved: true } : x));
                                  setReviews(nextReviews);
                                  if (prod) {
                                    const stats = computeProductReviewStats(nextReviews, r.product_id);
                                    API.update('products', r.product_id, stats).catch(() => {});
                                    setProducts(prev => prev.map(p => (p.id === r.product_id ? { ...p, ...stats } : p)));
                                  }
                                  logAction('Approbation avis', r.id, `${r.author} (${r.rating}/5)`);
                                  toast('Avis approuvé et publié.');
                                }}
                              >
                                <i className="fa-solid fa-check" /> Approuver
                              </button>
                            )}
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 34, height: 34, color: '#ef4444' }}
                              title="Supprimer"
                              onClick={() =>
                                askConfirm('Supprimer cet avis ?', async () => {
                                  await API.remove('reviews', r.id);
                                  const nextReviews = reviews.filter(x => x.id !== r.id);
                                  setReviews(nextReviews);
                                  if (prod) {
                                    const stats = computeProductReviewStats(nextReviews, r.product_id);
                                    API.update('products', r.product_id, stats).catch(() => {});
                                    setProducts(prev => prev.map(p => (p.id === r.product_id ? { ...p, ...stats } : p)));
                                  }
                                  logAction('Suppression avis', r.id, r.author);
                                  toast('Avis supprimé.', 'info');
                                })
                              }
                            >
                              <i className="fa-regular fa-trash-can" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="dash-empty">
                      <span className="dash-empty-ico">
                        <i className="fa-regular fa-star" />
                      </span>
                      <p>Aucun avis.</p>
                    </div>
                  )}
                </div>
              )}

              {/* 10. Messages */}
              {panel === 'admin-messages' && (
                <div className="dash-card">
                  <div className="dash-card-head">
                    <div>
                      <h3>
                        <i className="fa-regular fa-envelope" /> Boîte de réception
                      </h3>
                      <p className="dash-card-sub">{unreadMessagesCount} message(s) non lu(s)</p>
                    </div>
                    <select
                      className="form-select dash-filter-select"
                      aria-label="Filtrer les messages"
                      value={msgFilter}
                      onChange={e => setMsgFilter(e.target.value)}
                    >
                      <option value="">Tous (hors archivés)</option>
                      <option value="nouveau">Non lus</option>
                      <option value="lu">Lus</option>
                      <option value="traité">Traités</option>
                      <option value="archivé">Archivés</option>
                    </select>
                  </div>

                  {filteredMessages.length ? (
                    filteredMessages.map(m => {
                      const replies = msgReplies.filter(r => r.message_id === m.id);
                      const isNew = m.status === 'nouveau';
                      return (
                        <div
                          key={m.id}
                          className={`dash-msg-row ${isNew ? 'is-unread' : ''}`}
                          role="button"
                          tabIndex={0}
                          aria-label="Ouvrir la conversation"
                          onClick={() => handleOpenMessage(m)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') handleOpenMessage(m);
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: 8,
                              marginBottom: 6
                            }}
                          >
                            <b style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span>{m.subject}</span>
                              {replies.length > 0 && (
                                <span className="dash-status is-info">
                                  <i className="fa-solid fa-reply" /> {replies.length}
                                </span>
                              )}
                            </b>
                            <span
                              style={{ display: 'flex', gap: 8, alignItems: 'center' }}
                              onClick={e => e.stopPropagation()}
                            >
                              <span
                                className={`dash-status ${
                                  m.status === 'nouveau'
                                    ? 'is-warning'
                                    : m.status === 'lu'
                                    ? 'is-info'
                                    : m.status === 'archivé'
                                    ? 'is-violet'
                                    : 'is-success'
                                }`}
                              >
                                {m.status}
                              </span>
                              {m.status !== 'traité' && m.status !== 'archivé' && (
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  title="Marquer traité"
                                  onClick={async () => {
                                    await API.update('messages', m.id, { status: 'traité' });
                                    setMessages(prev => prev.map(x => (x.id === m.id ? { ...x, status: 'traité' } : x)));
                                    logAction('Message traité', m.id, m.subject);
                                    toast('Message marqué comme traité.');
                                  }}
                                >
                                  <i className="fa-solid fa-check" />
                                </button>
                              )}
                              {m.status !== 'archivé' ? (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  style={{ width: 32, height: 32 }}
                                  title="Archiver"
                                  onClick={async () => {
                                    await API.update('messages', m.id, { status: 'archivé' });
                                    setMessages(prev => prev.map(x => (x.id === m.id ? { ...x, status: 'archivé' } : x)));
                                    logAction('Archivage message', m.id, m.subject);
                                    toast('Message archivé.', 'info');
                                  }}
                                >
                                  <i className="fa-solid fa-box-archive" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  style={{ width: 32, height: 32 }}
                                  title="Désarchiver"
                                  onClick={async () => {
                                    await API.update('messages', m.id, { status: 'lu' });
                                    setMessages(prev => prev.map(x => (x.id === m.id ? { ...x, status: 'lu' } : x)));
                                    logAction('Désarchivage message', m.id, m.subject);
                                    toast('Message désarchivé.');
                                  }}
                                >
                                  <i className="fa-solid fa-box-open" />
                                </button>
                              )}
                              <button
                                type="button"
                                className="icon-btn"
                                style={{ width: 32, height: 32, color: '#ef4444' }}
                                title="Supprimer"
                                onClick={() =>
                                  askConfirm('Supprimer ce message et son historique ?', async () => {
                                    await API.remove('messages', m.id);
                                    for (const r of msgReplies.filter(x => x.message_id === m.id)) {
                                      API.remove('message_replies', r.id).catch(() => {});
                                    }
                                    setMessages(prev => prev.filter(x => x.id !== m.id));
                                    setMsgReplies(prev => prev.filter(r => r.message_id !== m.id));
                                    logAction('Suppression message', m.id);
                                    toast('Message supprimé.', 'info');
                                  })
                                }
                              >
                                <i className="fa-regular fa-trash-can" />
                              </button>
                            </span>
                          </div>
                          <small style={{ color: 'var(--text-muted)' }}>
                            {m.name} · {m.email} · {m.created_at ? new Date(m.created_at).toLocaleString('fr-FR') : ''}
                          </small>
                          <p style={{ margin: '8px 0 0', fontSize: '.9rem', color: 'var(--text-muted)' }}>
                            {String(m.message || '').slice(0, 140)}
                            {String(m.message || '').length > 140 ? '…' : ''}
                          </p>
                        </div>
                      );
                    })
                  ) : (
                    <div className="dash-empty">
                      <span className="dash-empty-ico">
                        <i className="fa-regular fa-envelope" />
                      </span>
                      <p>Aucun message dans cette vue.</p>
                    </div>
                  )}
                </div>
              )}

              {/* 11. Contenus (Blog & Témoignages) */}
              {panel === 'admin-content' && (
                <>
                  <div className="dash-card">
                    <div className="dash-card-head">
                      <div>
                        <h3>
                          <i className="fa-regular fa-newspaper" /> Articles du blog
                        </h3>
                        <p className="dash-card-sub">{blogPosts.length} article(s)</p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setEditingBlog(null);
                          setBlogModalOpen(true);
                        }}
                      >
                        <i className="fa-solid fa-plus" /> Nouvel article
                      </button>
                    </div>

                    <div className="dash-table-wrap">
                      {blogPosts.length ? (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Titre</th>
                              <th>Catégorie</th>
                              <th>Auteur</th>
                              <th>État</th>
                              <th>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {blogPosts.map(p => (
                              <tr key={p.id}>
                                <td style={{ maxWidth: 280 }}>
                                  <b>{(p.title || '').slice(0, 56)}</b>
                                  <br />
                                  <small style={{ color: 'var(--text-muted)' }}>/{p.slug || ''}</small>
                                </td>
                                <td>{p.category}</td>
                                <td>{p.author}</td>
                                <td>
                                  {p.is_draft ? (
                                    <span className="dash-status is-warning">Brouillon</span>
                                  ) : p.published ? (
                                    <span className="dash-status is-success">Publié</span>
                                  ) : (
                                    <span className="dash-status is-info">Dépublié</span>
                                  )}
                                </td>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                  {p.is_draft ? (
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      title="Publier"
                                      style={{ marginRight: 4 }}
                                      onClick={async () => {
                                        await API.update('blog_posts', p.id, { is_draft: false, published: true });
                                        setBlogPosts(prev =>
                                          prev.map(x => (x.id === p.id ? { ...x, is_draft: false, published: true } : x))
                                        );
                                        logAction('Publication article', p.id, p.title);
                                        toast('Article publié.');
                                      }}
                                    >
                                      <i className="fa-solid fa-upload" />
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="btn btn-outline btn-sm"
                                      title={p.published ? 'Dépublier' : 'Publier'}
                                      style={{ marginRight: 4 }}
                                      onClick={async () => {
                                        const next = !p.published;
                                        await API.update('blog_posts', p.id, { published: next });
                                        setBlogPosts(prev =>
                                          prev.map(x => (x.id === p.id ? { ...x, published: next } : x))
                                        );
                                        logAction(next ? 'Publication article' : 'Dépublication article', p.id, p.title);
                                        toast(`Article ${next ? 'publié' : 'dépublié'}.`);
                                      }}
                                    >
                                      <i className={`fa-solid ${p.published ? 'fa-eye-slash' : 'fa-eye'}`} />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    style={{ width: 34, height: 34, display: 'inline-grid', marginRight: 4 }}
                                    title="Modifier"
                                    onClick={() => {
                                      setEditingBlog(p);
                                      setBlogModalOpen(true);
                                    }}
                                  >
                                    <i className="fa-regular fa-pen-to-square" />
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    style={{ width: 34, height: 34, display: 'inline-grid', color: '#ef4444' }}
                                    title="Supprimer"
                                    onClick={() =>
                                      askConfirm('Supprimer définitivement cet article ?', async () => {
                                        await API.remove('blog_posts', p.id);
                                        setBlogPosts(prev => prev.filter(x => x.id !== p.id));
                                        logAction('Suppression article', p.id, p.title);
                                        toast('Article supprimé.', 'info');
                                      })
                                    }
                                  >
                                    <i className="fa-regular fa-trash-can" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <div className="dash-empty">
                          <span className="dash-empty-ico">
                            <i className="fa-regular fa-newspaper" />
                          </span>
                          <p>Aucun article. Créez le premier !</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="dash-card">
                    <div className="dash-card-head">
                      <div>
                        <h3>
                          <i className="fa-regular fa-comment" /> Témoignages « Ils nous font confiance »
                        </h3>
                        <p className="dash-card-sub">{testimonials.length} témoignage(s)</p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setEditingTestimonial(null);
                          setTestimonialModalOpen(true);
                        }}
                      >
                        <i className="fa-solid fa-plus" /> Ajouter un témoignage
                      </button>
                    </div>

                    <div className="dash-table-wrap">
                      {testimonials.length ? (
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Client</th>
                              <th>Fonction</th>
                              <th>Note</th>
                              <th>Date</th>
                              <th>Visible</th>
                              <th>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {[...testimonials]
                              .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
                              .map(t => (
                                <tr key={t.id}>
                                  <td style={{ whiteSpace: 'nowrap' }}>
                                    {t.photo && (
                                      <img
                                        src={t.photo}
                                        alt=""
                                        loading="lazy"
                                        decoding="async"
                                        style={{
                                          width: 34,
                                          height: 34,
                                          borderRadius: '50%',
                                          objectFit: 'cover',
                                          verticalAlign: 'middle',
                                          marginRight: 8
                                        }}
                                      />
                                    )}
                                    <b>{t.name}</b>
                                  </td>
                                  <td>{(t.role || '').slice(0, 40)}</td>
                                  <td>★ {t.rating}</td>
                                  <td>{t.date_ts ? new Date(t.date_ts).toLocaleDateString('fr-FR') : '—'}</td>
                                  <td>
                                    <label className="filter-check" style={{ padding: 0 }}>
                                      <input
                                        type="checkbox"
                                        checked={!!t.visible}
                                        onChange={async e => {
                                          const vis = e.target.checked;
                                          await API.update('testimonials', t.id, { visible: vis });
                                          setTestimonials(prev =>
                                            prev.map(x => (x.id === t.id ? { ...x, visible: vis } : x))
                                          );
                                          logAction(vis ? 'Affichage témoignage' : 'Masquage témoignage', t.id, t.name);
                                          toast(`Témoignage ${vis ? 'affiché' : 'masqué'}.`);
                                        }}
                                      />{' '}
                                      <span>{t.visible ? 'Oui' : 'Non'}</span>
                                    </label>
                                  </td>
                                  <td style={{ whiteSpace: 'nowrap' }}>
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      style={{ width: 32, height: 32, display: 'inline-grid', marginRight: 4 }}
                                      title="Modifier"
                                      onClick={() => {
                                        setEditingTestimonial(t);
                                        setTestimonialModalOpen(true);
                                      }}
                                    >
                                      <i className="fa-regular fa-pen-to-square" />
                                    </button>
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      style={{ width: 32, height: 32, display: 'inline-grid', color: '#ef4444' }}
                                      title="Supprimer"
                                      onClick={() =>
                                        askConfirm('Supprimer ce témoignage ?', async () => {
                                          await API.remove('testimonials', t.id);
                                          setTestimonials(prev => prev.filter(x => x.id !== t.id));
                                          logAction('Suppression témoignage', t.id);
                                          toast('Témoignage supprimé.', 'info');
                                        })
                                      }
                                    >
                                      <i className="fa-regular fa-trash-can" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      ) : (
                        <div className="dash-empty">
                          <span className="dash-empty-ico">
                            <i className="fa-regular fa-comment" />
                          </span>
                          <p>Aucun témoignage. Ajoutez le premier !</p>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
                  </motion.div>
              )}
            </main>
          </div>
        </div>

      {/* Modals */}
      <ProductModal
        open={productModalOpen}
        product={editingProduct}
        categories={categories}
        productFiles={productFiles}
        onClose={() => setProductModalOpen(false)}
        onSaved={(saved, isNew, updatedFiles) => {
          setProducts(prev => (isNew ? [...prev, saved] : prev.map(p => (p.id === saved.id ? { ...p, ...saved } : p))));
          setProductFiles(updatedFiles);
        }}
        onDelete={handleDeleteProduct}
        toast={toast}
        logAction={logAction}
      />

      <DeliveryModal
        order={deliveryOrder}
        orderFiles={orderFiles}
        onClose={() => setDeliveryOrder(null)}
        onOrderFilesChange={setOrderFiles}
        onOrderStatusUpdated={(orderId, status) => {
          const appendHistory = (o: CustomOrder) => {
            const cur = Array.isArray(o.status_history) ? o.status_history : [];
            if (o.status === status) return cur;
            return [...cur, { status, at: Date.now(), by: session?.email || 'admin' }];
          };
          setCustomOrders(prev =>
            prev.map(o => (o.id === orderId ? { ...o, status, status_history: appendHistory(o) } : o))
          );
          setDeliveryOrder(prev =>
            prev && prev.id === orderId ? { ...prev, status, status_history: appendHistory(prev) } : prev
          );
        }}
        toast={toast}
        logAction={logAction}
      />

      <CategoryModal
        open={categoryModalOpen}
        category={editingCategory}
        existingCategories={categories}
        productCount={editingCategory ? products.filter(p => p.category === editingCategory.slug).length : undefined}
        onClose={() => setCategoryModalOpen(false)}
        onSaved={(saved, isNew) => {
          const nextCats = isNew ? [...categories, saved] : categories.map(c => (c.id === saved.id ? { ...c, ...saved } : c));
          setCategories(nextCats);
          void refreshCategories(nextCats);
        }}
        toast={toast}
        logAction={logAction}
      />

      <BlogModal
        open={blogModalOpen}
        post={editingBlog}
        onClose={() => setBlogModalOpen(false)}
        onSaved={(saved, isNew) => {
          setBlogPosts(prev => (isNew ? [...prev, saved] : prev.map(p => (p.id === saved.id ? { ...p, ...saved } : p))));
        }}
        toast={toast}
        logAction={logAction}
      />

      <TestimonialModal
        open={testimonialModalOpen}
        testimonial={editingTestimonial}
        totalCount={testimonials.length}
        onClose={() => setTestimonialModalOpen(false)}
        onSaved={(saved, isNew) => {
          setTestimonials(prev =>
            isNew ? [...prev, saved] : prev.map(t => (t.id === saved.id ? { ...t, ...saved } : t))
          );
        }}
        toast={toast}
        logAction={logAction}
      />

      <ClientModal
        user={selectedClient}
        orders={orders}
        customOrders={customOrders}
        orderFiles={orderFiles}
        messages={messages}
        onClose={() => setSelectedClient(null)}
        onUserUpdated={updated => setUsers(prev => prev.map(u => (u.id === updated.id ? updated : u)))}
        onUserDeleted={uid => setUsers(prev => prev.filter(u => u.id !== uid))}
        toast={toast}
        logAction={logAction}
      />

      <ConversationModal
        message={conversationMsg}
        replies={msgReplies}
        onClose={() => setConversationMsg(null)}
        onReplied={(reply, msgId) => {
          setMsgReplies(prev => [...prev, reply]);
          setMessages(prev => prev.map(m => (m.id === msgId && m.status === 'nouveau' ? { ...m, status: 'lu' } : m)));
        }}
        toast={toast}
        logAction={logAction}
      />

      <DocTypeConfigModal
        docType={editingDocTypeConfig}
        initialConfig={
          editingDocTypeConfig
            ? resolveDocTypeConfig(editingDocTypeConfig.id, docTypeConfigsMap, editingDocTypeConfig.name)
            : null
        }
        onClose={() => setEditingDocTypeConfig(null)}
        onSave={handleSaveDocTypeConfig}
      />

      <CustomOrderInspectorModal
        order={inspectingCustomOrder}
        orderFiles={orderFiles}
        logs={logs}
        writers={writers}
        onClose={() => setInspectingCustomOrder(null)}
        onOrderUpdated={updated => {
          setCustomOrders(prev => prev.map(o => (o.id === updated.id ? updated : o)));
          setInspectingCustomOrder(updated);
        }}
        onOpenDelivery={o => setDeliveryOrder(o)}
        toast={toast}
        logAction={logAction}
      />

      <AdminSecurityModal
        open={securityModalOpen}
        onClose={() => setSecurityModalOpen(false)}
        toast={toast}
      />

      {/* Confirmation dialog */}
      {confirmState && (
        <div
          className="modal-backdrop open"
          onClick={e => {
            if (e.target === e.currentTarget) setConfirmState(null);
          }}
        >
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-head">
              <h3>Confirmation</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setConfirmState(null)}
                aria-label="Fermer"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <p style={{ margin: '0 0 20px', color: 'var(--text-muted)', fontSize: '.95rem' }}>{confirmState.message}</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmState(null)}>
                Annuler
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ background: '#ef4444', borderColor: '#ef4444' }}
                onClick={async () => {
                  const fn = confirmState.onConfirm;
                  setConfirmState(null);
                  await fn();
                }}
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  );
}

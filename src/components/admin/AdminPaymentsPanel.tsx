import React, { useMemo, useState } from 'react';
import { fmtPrice } from '../../lib/api';
import { buildPaymentHistoryEntries, type NormalizedPaymentStatus, type PaymentHistoryEntry } from '../../lib/metrics';
import type { CustomOrder, Order } from '../../types';

interface AdminPaymentsPanelProps {
  orders: Order[];
  customOrders: CustomOrder[];
  globalQuery: string;
  onInspectCustomOrder: (order: CustomOrder) => void;
  onCatalogStatusChange: (orderId: string, status: string) => Promise<void> | void;
  onOrderVerified: (payload: {
    orderKind: 'catalog' | 'custom';
    orderId: string;
    orderStatus: string;
    customStatus?: string;
    txId?: string;
  }) => void;
  onOpenCustomPanel: () => void;
  toast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  logAction: (action: string, target?: string, details?: string) => void;
}

const ORDER_STATUSES = ['en attente', 'payée', 'remboursée', 'annulée'];

function fmtDateTime(ts?: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '—';
  }
}

function paymentStatusBadgeClass(status: NormalizedPaymentStatus): string {
  if (status === 'payée') return 'is-success';
  if (status === 'en attente') return 'is-warning';
  if (status === 'remboursée') return 'is-violet';
  return 'is-danger';
}

function paymentStatusLabel(status: NormalizedPaymentStatus): string {
  if (status === 'payée') return 'Payée';
  if (status === 'en attente') return 'En attente';
  if (status === 'remboursée') return 'Remboursée';
  return 'Annulée / Échouée';
}

export function AdminPaymentsPanel({
  orders,
  customOrders,
  globalQuery,
  onInspectCustomOrder,
  onCatalogStatusChange,
  onOrderVerified,
  onOpenCustomPanel,
  toast,
  logAction
}: AdminPaymentsPanelProps) {
  const [kindFilter, setKindFilter] = useState<'all' | 'custom' | 'catalog'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | NormalizedPaymentStatus>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const summary = useMemo(
    () => buildPaymentHistoryEntries(orders, customOrders),
    [orders, customOrders]
  );

  const filteredEntries = useMemo(() => {
    const q = (localSearch.trim() || globalQuery.trim()).toLowerCase();
    return summary.entries.filter(entry => {
      if (kindFilter !== 'all' && entry.orderKind !== kindFilter) return false;
      if (statusFilter !== 'all' && entry.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.orderNumber.toLowerCase().includes(q) ||
        entry.customerName.toLowerCase().includes(q) ||
        entry.customerEmail.toLowerCase().includes(q) ||
        entry.customerPhone.toLowerCase().includes(q) ||
        entry.paymentRef.toLowerCase().includes(q) ||
        entry.paymentMethod.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q)
      );
    });
  }, [summary.entries, kindFilter, statusFilter, localSearch, globalQuery]);

  const handleVerifyFedaPay = async (entry: PaymentHistoryEntry) => {
    const rawOrderId = entry.orderKind === 'custom' ? entry.customOrder?.id : entry.catalogOrder?.id;
    if (!rawOrderId) return;
    setVerifyingId(entry.id);
    try {
      const resp = await fetch('/api/fedapay/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: rawOrderId,
          order_kind: entry.orderKind,
          tx_id: entry.paymentRef || undefined
        })
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok) {
        toast(data?.error || 'Impossible de vérifier cette transaction auprès de FedaPay.', 'error');
        return;
      }

      const nextStatus = String(data?.order_status || entry.paymentStatus);
      onOrderVerified({
        orderKind: entry.orderKind,
        orderId: rawOrderId,
        orderStatus: nextStatus,
        customStatus: typeof data?.custom_status === 'string' ? data.custom_status : undefined,
        txId: typeof data?.tx_id === 'string' ? data.tx_id : entry.paymentRef
      });

      if (data?.verified || nextStatus === 'payée') {
        logAction('Vérification paiement FedaPay', rawOrderId, `${entry.orderNumber} confirmé payé`);
        toast(
          entry.orderKind === 'custom'
            ? `Paiement confirmé pour ${entry.orderNumber} — transférée dans « Sur mesure ».`
            : `Paiement confirmé pour ${entry.orderNumber}.`
        );
      } else {
        toast(`Statut FedaPay actuel pour ${entry.orderNumber} : ${nextStatus}.`, 'info');
      }
    } catch {
      toast('Erreur réseau lors de la vérification FedaPay.', 'error');
    } finally {
      setVerifyingId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Summary Ledger Strip */}
      <div className="adm-ledger-strip" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
        <button
          type="button"
          className="adm-ledger-cell"
          onClick={() => setStatusFilter('payée')}
        >
          <div className="adm-ledger-top">
            <span>Total encaissé</span>
            <i className="fa-solid fa-sack-dollar" />
          </div>
          <div className="adm-ledger-val">{fmtPrice(summary.totalPaidAmount)}</div>
          <div className="adm-ledger-sub">
            {summary.paidCatalogCount} catalogue · {summary.paidCustomCount} sur mesure
          </div>
        </button>

        <button
          type="button"
          className="adm-ledger-cell"
          onClick={() => setStatusFilter('en attente')}
        >
          <div className="adm-ledger-top">
            <span>Paiements en attente</span>
            <i className="fa-solid fa-hourglass-half" />
          </div>
          <div className="adm-ledger-val">{summary.pendingCount}</div>
          <div className="adm-ledger-sub">
            Montant potentiel : {fmtPrice(summary.pendingAmount)}
          </div>
        </button>

        <button
          type="button"
          className="adm-ledger-cell"
          onClick={() => {
            setKindFilter('custom');
            setStatusFilter('en attente');
          }}
        >
          <div className="adm-ledger-top">
            <span>Sur mesure non payées</span>
            <i className="fa-solid fa-wand-magic-sparkles" />
          </div>
          <div className="adm-ledger-val">{summary.unpaidCustomCount}</div>
          <div className="adm-ledger-sub">Exclues de la file de rédaction tant que non payées</div>
        </button>

        <button
          type="button"
          className="adm-ledger-cell"
          onClick={() => setStatusFilter('annulée')}
        >
          <div className="adm-ledger-top">
            <span>Annulées / Remboursées</span>
            <i className="fa-solid fa-ban" />
          </div>
          <div className="adm-ledger-val">{summary.cancelledOrRefundedCount}</div>
          <div className="adm-ledger-sub">Sur {summary.entries.length} transaction(s) enregistrée(s)</div>
        </button>
      </div>

      {/* Unified Payments Ledger */}
      <div className="dash-card">
        <div className="dash-card-head">
          <div>
            <h3>
              <i className="fa-solid fa-money-check-dollar" /> Journal des paiements &amp; transactions
            </h3>
            <p className="dash-card-sub">
              {filteredEntries.length} transaction(s) affichée(s) sur {summary.entries.length} — inclut les demandes sur mesure en attente de règlement ou annulées.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(kindFilter !== 'all' || statusFilter !== 'all' || localSearch.trim() !== '') && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setKindFilter('all');
                  setStatusFilter('all');
                  setLocalSearch('');
                }}
              >
                <i className="fa-solid fa-filter-circle-xmark" /> Réinitialiser les filtres
              </button>
            )}
            <button type="button" className="btn btn-outline btn-sm" onClick={onOpenCustomPanel}>
              <i className="fa-solid fa-wand-magic-sparkles" /> File Sur mesure payée
            </button>
          </div>
        </div>

        <div className="dash-toolbar">
          <div className="dash-search-box">
            <i className="fa-solid fa-magnifying-glass" />
            <input
              className="form-input"
              placeholder="Rechercher N°, client, email, réf. FedaPay, document…"
              aria-label="Rechercher dans l'historique de paiement"
              value={localSearch}
              onChange={e => setLocalSearch(e.target.value)}
            />
          </div>

          <select
            className="form-select dash-filter-select"
            aria-label="Filtrer par type de commande"
            value={kindFilter}
            onChange={e => setKindFilter(e.target.value as 'all' | 'custom' | 'catalog')}
          >
            <option value="all">Tous les types</option>
            <option value="custom">Sur mesure uniquement</option>
            <option value="catalog">Catalogue uniquement</option>
          </select>

          <select
            className="form-select dash-filter-select"
            aria-label="Filtrer par statut de paiement"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as 'all' | NormalizedPaymentStatus)}
          >
            <option value="all">Tous les statuts</option>
            <option value="payée">Payées</option>
            <option value="en attente">En attente</option>
            <option value="annulée">Annulées / Échouées</option>
            <option value="remboursée">Remboursées</option>
          </select>
        </div>

        <div className="dash-table-wrap">
          {filteredEntries.length ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Réf. &amp; Type</th>
                  <th>Client</th>
                  <th>Prestation / Articles</th>
                  <th style={{ textAlign: 'right' }}>Montant</th>
                  <th>Moyen &amp; Réf. FedaPay</th>
                  <th>Statut paiement</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map(entry => {
                  const canVerify =
                    Boolean(entry.paymentRef) &&
                    !entry.paymentRef.startsWith('FREE-') &&
                    entry.paymentStatus !== 'payée';
                  return (
                    <tr key={entry.id}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '.82rem', color: 'var(--text-muted)' }}>
                        {fmtDateTime(entry.createdAt)}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {entry.orderKind === 'custom' && entry.customOrder ? (
                          <button
                            type="button"
                            onClick={() => onInspectCustomOrder(entry.customOrder!)}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              cursor: 'pointer',
                              color: 'var(--primary)',
                              fontWeight: 800,
                              textAlign: 'left'
                            }}
                          >
                            {entry.orderNumber}
                          </button>
                        ) : (
                          <b>{entry.orderNumber}</b>
                        )}
                        <div style={{ marginTop: 4 }}>
                          <span className={`dash-status ${entry.orderKind === 'custom' ? 'is-violet' : 'is-info'}`}>
                            {entry.orderKind === 'custom' ? 'Sur mesure' : 'Catalogue'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{entry.customerName}</div>
                        <small style={{ color: 'var(--text-muted)', display: 'block' }}>{entry.customerEmail || '—'}</small>
                        {entry.customerPhone ? (
                          <small style={{ color: 'var(--text-muted)', display: 'block' }}>{entry.customerPhone}</small>
                        ) : null}
                      </td>
                      <td style={{ maxWidth: 250 }}>
                        <div style={{ fontSize: '.86rem', fontWeight: 500, lineHeight: 1.35 }}>{entry.summary}</div>
                        {entry.orderKind === 'custom' ? (
                          <small style={{ color: 'var(--text-muted)' }}>
                            Traitement : {entry.workflowStatus}
                          </small>
                        ) : null}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {entry.amount === 0 ? 'Gratuit' : fmtPrice(entry.amount)}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ fontSize: '.85rem', fontWeight: 600 }}>{entry.paymentMethod || '—'}</div>
                        {entry.paymentRef ? (
                          <small style={{ color: 'var(--text-muted)', display: 'block' }}>
                            Réf : #{entry.paymentRef}
                          </small>
                        ) : (
                          <small style={{ color: 'var(--text-muted)', display: 'block' }}>Aucune réf. FedaPay</small>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {entry.orderKind === 'catalog' && entry.catalogOrder ? (
                          <select
                            className="dash-inline-select"
                            aria-label={`Statut de paiement ${entry.orderNumber}`}
                            value={entry.catalogOrder.status || 'en attente'}
                            onChange={e => onCatalogStatusChange(entry.catalogOrder!.id, e.target.value)}
                          >
                            {ORDER_STATUSES.map(s => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className={`dash-status ${paymentStatusBadgeClass(entry.paymentStatus)}`}>
                            {paymentStatusLabel(entry.paymentStatus)}
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          {canVerify && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={verifyingId === entry.id}
                              onClick={() => void handleVerifyFedaPay(entry)}
                              title="Interroger l'API FedaPay pour synchroniser le paiement"
                            >
                              <i className={`fa-solid fa-rotate ${verifyingId === entry.id ? 'fa-spin' : ''}`} />{' '}
                              {verifyingId === entry.id ? 'Vérif…' : 'Vérifier'}
                            </button>
                          )}
                          {entry.orderKind === 'custom' && entry.customOrder && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => onInspectCustomOrder(entry.customOrder!)}
                              title="Consulter les consignes et le détail de la demande"
                            >
                              <i className="fa-regular fa-eye" /> Détails
                            </button>
                          )}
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
                <i className="fa-solid fa-money-check-dollar" />
              </span>
              <p>Aucune transaction ne correspond à ces filtres.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

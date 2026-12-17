import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { API, fmtPrice } from '../lib/api';
import { Auth } from '../lib/auth';
import {
  buildAutoDownloadStorageKey,
  collectReadyProductFiles,
  parseCatalogOrderItems,
  type CatalogDownloadEntry
} from '../lib/catalogDownloads';
import { FileKit, Notify } from '../lib/files';
import { applySeoMeta } from '../lib/seo';
import type { Order, Product, ProductFile, User } from '../types';

type VerifyPhase = 'verifying' | 'paid' | 'pending' | 'failed' | 'error';
type DownloadPhase = 'idle' | 'loading' | 'started' | 'already_started' | 'empty' | 'error';

function readSessionFlag(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeSessionFlag(key: string): void {
  try {
    sessionStorage.setItem(key, '1');
  } catch {
    // ignore storage errors (private browsing / quota)
  }
}

async function recordCatalogDownloads(downloadedProducts: ReadonlyArray<{ id: string; title: string }>): Promise<void> {
  if (!downloadedProducts.length) return;
  const unique = new Map<string, string>();
  for (const item of downloadedProducts) {
    if (item.id && !unique.has(item.id)) {
      unique.set(item.id, item.title || 'document');
    }
  }

  for (const [prodId] of unique.entries()) {
    API.get<Product>('products', prodId, { force: true })
      .then(fresh => API.update('products', prodId, { downloads: (fresh.downloads || 0) + 1 }))
      .catch(() => {});
  }

  const session = Auth.session();
  if (!session) return;

  const titles = Array.from(unique.values())
    .map(t => `« ${t} »`)
    .join(', ');
  Notify.send(
    'admin@wemantche.com',
    'Téléchargement catalogue client',
    `${session.name || session.email} a téléchargé ${titles}.`,
    '/admin'
  ).catch(() => {});

  if (session.userId) {
    API.get<User>('users', session.userId, { force: true })
      .then(u => API.update('users', session.userId, { downloads_count: (u.downloads_count || 0) + unique.size }))
      .catch(() => {});
  }
}

export default function ConfirmationPage() {
  const [searchParams] = useSearchParams();
  const { clearCart, refreshPurchased, toast } = useApp();

  const type = searchParams.get('type') || 'order';
  const orderId = (searchParams.get('order_id') || '').trim();
  const txId = (searchParams.get('id') || searchParams.get('transaction_id') || '').trim();
  const initialNum = searchParams.get('num') || '—';
  const initialTotal = parseInt(searchParams.get('total') || '0', 10) || 0;
  const isFreeParam = searchParams.get('free') === '1';

  const needsVerify = Boolean(orderId || txId);

  const [phase, setPhase] = useState<VerifyPhase>(needsVerify ? 'verifying' : 'error');
  const [resolvedOrderId, setResolvedOrderId] = useState(orderId);
  const [resolvedIsCustom, setResolvedIsCustom] = useState(type === 'custom');
  const [orderNum, setOrderNum] = useState(initialNum);
  const [orderTotal, setOrderTotal] = useState(initialTotal);
  const [verifiedTxId, setVerifiedTxId] = useState(txId);
  const [statusMessage, setStatusMessage] = useState(
    needsVerify ? '' : 'Aucune référence de commande n’a été fournie. Retrouvez vos achats dans votre espace client.'
  );

  const [dlPhase, setDlPhase] = useState<DownloadPhase>('idle');
  const [downloadFiles, setDownloadFiles] = useState<CatalogDownloadEntry[]>([]);
  const [missingProducts, setMissingProducts] = useState<string[]>([]);
  const [dlError, setDlError] = useState('');
  const [dlRetryKey, setDlRetryKey] = useState(0);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [pendingChecks, setPendingChecks] = useState(0);

  const autoDlTriggeredForRef = useRef<string | null>(null);
  const batchCancelRef = useRef<(() => void) | null>(null);
  const MAX_PENDING_AUTO_CHECKS = 18;

  useEffect(() => {
    setResolvedOrderId(orderId);
    setResolvedIsCustom(type === 'custom');
    setOrderNum(initialNum);
    setOrderTotal(initialTotal);
    setVerifiedTxId(txId);
    setDlPhase('idle');
    setDownloadFiles([]);
    setMissingProducts([]);
    setDlError('');
    setPendingChecks(0);
    if (!orderId && !txId) {
      setPhase('error');
      setStatusMessage('Aucune référence de commande n’a été fournie. Retrouvez vos achats dans votre espace client.');
    }
  }, [orderId, txId, type, initialNum, initialTotal]);

  useEffect(() => {
    return () => {
      batchCancelRef.current?.();
      batchCancelRef.current = null;
    };
  }, []);

  const verifyPayment = useCallback(async (options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent);
    if (!orderId && !txId) {
      setPhase('error');
      setStatusMessage('Aucune référence de commande n’a été fournie. Retrouvez vos achats dans votre espace client.');
      return;
    }
    const requestedCustom = type === 'custom';
    if (!silent) {
      setPhase('verifying');
      setStatusMessage('');
      setPendingChecks(0);
    }
    try {
      const res = await fetch('/api/fedapay/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: orderId,
          tx_id: txId,
          order_kind: requestedCustom ? 'custom' : 'catalog'
        })
      });
      const data = await res.json().catch(() => null);

      const nextIsCustom = data?.order_kind === 'custom' ? true : data?.order_kind === 'catalog' ? false : requestedCustom;
      const confirmedOrderId = typeof data?.order_id === 'string' && data.order_id.trim() ? data.order_id.trim() : orderId;

      setResolvedIsCustom(nextIsCustom);
      if (confirmedOrderId) setResolvedOrderId(confirmedOrderId);
      if (data?.order_number) setOrderNum(String(data.order_number));
      if (typeof data?.total === 'number') setOrderTotal(data.total);
      if (data?.tx_id) setVerifiedTxId(String(data.tx_id));

      if (res.ok && (data?.order_status === 'payée' || data?.verified === true)) {
        if (nextIsCustom) {
          API.invalidate('custom_orders');
          try {
            sessionStorage.removeItem('wm_custom_draft');
          } catch {
            // ignore
          }
        } else {
          API.invalidate('orders');
          clearCart();
          void refreshPurchased(true);
          setDlPhase('loading');
        }
        setPendingChecks(0);
        setPhase('paid');
        return;
      }

      if (data?.order_status === 'annulée' || data?.status === 'canceled' || data?.status === 'declined') {
        API.invalidate(nextIsCustom ? 'custom_orders' : 'orders');
        setPendingChecks(0);
        setPhase('failed');
        setStatusMessage(
          data?.error ||
            (nextIsCustom
              ? 'Le paiement a été annulé ou refusé par FedaPay. Votre configuration sur mesure a été conservée.'
              : 'Le paiement a été annulé ou refusé par FedaPay. Votre panier a été conservé.')
        );
        return;
      }

      if (!res.ok) {
        if (!silent) {
          setPhase('error');
          setStatusMessage(data?.error || 'Impossible de vérifier le paiement pour le moment.');
        } else {
          setPendingChecks(c => c + 1);
        }
        return;
      }

      setPhase('pending');
      setStatusMessage(
        'Votre transaction est en attente de confirmation par l’opérateur Mobile Money ou la banque.'
      );
      if (silent) {
        setPendingChecks(c => c + 1);
      }
    } catch {
      if (!silent) {
        setPhase('error');
        setStatusMessage('Erreur réseau lors de la vérification du paiement auprès de FedaPay.');
      } else {
        setPendingChecks(c => c + 1);
      }
    }
  }, [orderId, txId, type, clearCart, refreshPurchased]);

  useEffect(() => {
    if (phase !== 'pending' || !needsVerify || pendingChecks >= MAX_PENDING_AUTO_CHECKS) return;
    const timer = window.setTimeout(() => {
      void verifyPayment({ silent: true });
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [phase, needsVerify, pendingChecks, verifyPayment]);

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

  useEffect(() => {
    if (phase !== 'paid' || resolvedIsCustom || !resolvedOrderId) return;

    let cancelled = false;
    setDlPhase('loading');
    setDlError('');

    const run = async () => {
      try {
        const order = await API.get<Order>('orders', resolvedOrderId, { force: true });
        if (cancelled) return;

        if (!order || order.status !== 'payée') {
          setDlPhase('error');
          setDlError('Cette commande n’est pas encore validée comme payée.');
          return;
        }

        const parsedItems = parseCatalogOrderItems(order.items);
        if (!parsedItems.length) {
          setDownloadFiles([]);
          setMissingProducts([]);
          setDlPhase('empty');
          return;
        }

        let catalogProducts: Product[] = [];
        if (parsedItems.some(item => !item.id)) {
          try {
            const prodRes = await API.list<Product>('products', {
              omit: 'description,extra_info,gallery',
              limit: 2000
            });
            catalogProducts = (prodRes.data || []).filter(p => !p.deleted);
          } catch {
            catalogProducts = [];
          }
        }
        if (cancelled) return;

        const resolvedTargets: Array<{ id: string; title: string }> = [];
        const unresolvedTitles: string[] = [];
        const seenProdIds = new Set<string>();

        for (const item of parsedItems) {
          let pid = item.id;
          if (!pid) {
            const match = catalogProducts.find(
              p => p.title.trim().toLowerCase() === item.title.trim().toLowerCase()
            );
            pid = match?.id || '';
          }
          if (!pid) {
            unresolvedTitles.push(item.title);
            continue;
          }
          if (seenProdIds.has(pid)) continue;
          seenProdIds.add(pid);
          resolvedTargets.push({ id: pid, title: item.title });
        }

        const fileLists = await Promise.all(
          resolvedTargets.map(async target => {
            const pfRes = await API.list<ProductFile>(
              'product_files',
              { product_id: target.id, limit: 100 },
              { force: true }
            );
            return {
              target,
              ready: collectReadyProductFiles(pfRes.data || [], target.id, target.title)
            };
          })
        );
        if (cancelled) return;

        const allReady: CatalogDownloadEntry[] = [];
        const seenFileIds = new Set<string>();
        const missing: string[] = [...unresolvedTitles];
        const productsWithFiles: Array<{ id: string; title: string }> = [];

        for (const { target, ready } of fileLists) {
          if (!ready.length) {
            missing.push(target.title);
            continue;
          }
          productsWithFiles.push(target);
          for (const entry of ready) {
            if (seenFileIds.has(entry.id)) continue;
            seenFileIds.add(entry.id);
            allReady.push(entry);
          }
        }

        setDownloadFiles(allReady);
        setMissingProducts(missing);

        if (!allReady.length) {
          setDlPhase('empty');
          return;
        }

        const storageKey = buildAutoDownloadStorageKey(resolvedOrderId);
        const alreadyTriggered = autoDlTriggeredForRef.current === resolvedOrderId || readSessionFlag(storageKey);

        if (alreadyTriggered) {
          setDlPhase('already_started');
          return;
        }

        autoDlTriggeredForRef.current = resolvedOrderId;
        writeSessionFlag(storageKey);
        setDlPhase('started');

        batchCancelRef.current?.();
        batchCancelRef.current = FileKit.downloadMany(
          allReady.map(f => ({ url: f.fileData, name: f.downloadName })),
          450
        );

        toast(
          allReady.length > 1
            ? `Téléchargement de vos ${allReady.length} fichiers lancé !`
            : `Téléchargement de « ${allReady[0].downloadName} » lancé !`
        );

        void recordCatalogDownloads(productsWithFiles);
      } catch {
        if (cancelled) return;
        setDlPhase('error');
        setDlError('Impossible de récupérer vos fichiers pour le moment. Vous pouvez réessayer ci-dessous.');
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [phase, resolvedIsCustom, resolvedOrderId, dlRetryKey, toast]);

  const handleDownloadSingle = useCallback(
    (entry: CatalogDownloadEntry) => {
      setDownloadingId(entry.id);
      FileKit.download(entry.fileData, entry.downloadName);
      toast(`Téléchargement de « ${entry.downloadName} » lancé.`);
      window.setTimeout(() => {
        setDownloadingId(prev => (prev === entry.id ? null : prev));
      }, 900);
    },
    [toast]
  );

  const handleDownloadAll = useCallback(() => {
    if (!downloadFiles.length) return;
    batchCancelRef.current?.();
    batchCancelRef.current = FileKit.downloadMany(
      downloadFiles.map(f => ({ url: f.fileData, name: f.downloadName })),
      450
    );
    toast(
      downloadFiles.length > 1
        ? `Téléchargement de vos ${downloadFiles.length} fichiers relancé.`
        : `Téléchargement de « ${downloadFiles[0].downloadName} » relancé.`
    );
  }, [downloadFiles, toast]);

  const isFreeOrder = isFreeParam || orderTotal <= 0;
  const distinctProductCount = new Set(downloadFiles.map(f => f.productId)).size;

  const badgeStyle: Record<VerifyPhase, { bgClass: string; icon: string; title: string; subtitle: string }> = {
    verifying: {
      bgClass: 'bg-gradient-to-br from-blue-600 to-blue-700',
      icon: 'fa-solid fa-spinner fa-spin',
      title: isFreeParam ? 'Validation de votre commande…' : 'Vérification du paiement…',
      subtitle: isFreeParam
        ? 'Nous finalisons votre commande gratuite et préparons vos fichiers.'
        : 'Nous confirmons votre transaction directement auprès de FedaPay.'
    },
    paid: {
      bgClass: 'bg-gradient-to-br from-emerald-600 to-emerald-500',
      icon: 'fa-solid fa-check',
      title: resolvedIsCustom
        ? 'Commande sur mesure confirmée !'
        : isFreeOrder
          ? 'Commande confirmée !'
          : 'Paiement confirmé !',
      subtitle: resolvedIsCustom
        ? 'Merci pour votre paiement ! Votre commande sur mesure a bien été transmise à notre équipe de rédaction.'
        : isFreeOrder
          ? 'Merci ! Votre commande gratuite est validée et vos documents sont débloqués.'
          : 'Merci pour votre achat ! Votre paiement a bien été vérifié et vos documents sont débloqués.'
    },
    pending: {
      bgClass: 'bg-gradient-to-br from-amber-600 to-amber-500',
      icon: 'fa-solid fa-hourglass-half',
      title: 'Paiement en attente de validation',
      subtitle: statusMessage || 'Veuillez patienter quelques instants puis cliquer sur « Vérifier à nouveau ».'
    },
    failed: {
      bgClass: 'bg-gradient-to-br from-red-600 to-red-500',
      icon: 'fa-solid fa-xmark',
      title: 'Paiement non abouti',
      subtitle:
        statusMessage ||
        (resolvedIsCustom
          ? 'Le paiement a été annulé ou refusé. Vous pouvez réessayer depuis le configurateur.'
          : 'Le paiement a été annulé ou refusé. Vous pouvez réessayer depuis votre panier.')
    },
    error: {
      bgClass: 'bg-gradient-to-br from-slate-600 to-slate-500',
      icon: 'fa-solid fa-circle-exclamation',
      title: needsVerify ? 'Vérification momentanément indisponible' : 'Référence de commande introuvable',
      subtitle: statusMessage || 'Veuillez réessayer de vérifier votre commande dans un instant.'
    }
  };

  const view = badgeStyle[phase];

  return (
    <Layout>
      <main className="mx-auto w-full max-w-[700px] px-5 py-[70px]">
        <div className="card px-6 py-10 text-center sm:px-9 sm:py-11">
          <div
            className={`mx-auto mb-5 grid h-[84px] w-[84px] place-items-center rounded-full text-4xl text-white ${view.bgClass}`}
          >
            <i className={view.icon} aria-hidden="true" />
          </div>
          <h1 className="m-0 mb-2.5 text-[1.7rem] font-extrabold text-slate-900">{view.title}</h1>
          <p className="m-0 mb-6 text-slate-500">{view.subtitle}</p>

          {needsVerify && (
            <div className="mb-6 rounded-[18px] border border-[var(--border)] bg-[var(--bg-soft)] p-5 text-left">
              <div className="summary-line">
                <span>N° de commande</span>
                <b>{orderNum}</b>
              </div>
              <div className="summary-line">
                <span>Montant</span>
                <b>{orderTotal <= 0 ? 'Gratuit' : fmtPrice(orderTotal)}</b>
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
          )}

          {phase === 'pending' && needsVerify && pendingChecks < MAX_PENDING_AUTO_CHECKS && (
            <div className="mb-6 flex items-center justify-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-900" aria-live="polite">
              <i className="fa-solid fa-spinner fa-spin text-amber-600" aria-hidden="true" />
              <span>
                {resolvedIsCustom
                  ? 'Vérification automatique en cours… Votre commande sera confirmée dès validation.'
                  : 'Vérification automatique en cours… Le téléchargement démarrera dès validation du paiement.'}
              </span>
            </div>
          )}

          {phase === 'paid' && resolvedIsCustom && (
            <div className="mb-6">
              <h3 className="mb-1.5 text-[1.05rem] font-bold text-slate-900">
                <i className="fa-solid fa-list-check mr-1.5 text-[var(--primary)]" aria-hidden="true" />
                Suivi de votre commande
              </h3>
              <p className="m-0 text-sm text-slate-500">
                Suivez chaque étape de rédaction et téléchargez votre document final depuis votre espace client.
              </p>
            </div>
          )}

          {phase === 'paid' && !resolvedIsCustom && (
            <section className="mb-7 rounded-2xl border border-slate-200 bg-white p-5 text-left" aria-live="polite">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
                <h2 className="m-0 flex items-center gap-2 text-[1.05rem] font-bold text-slate-900">
                  <i className="fa-solid fa-download text-[var(--primary)]" aria-hidden="true" />
                  Vos téléchargements
                </h2>
                {downloadFiles.length > 1 && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={handleDownloadAll}>
                    <i className="fa-solid fa-file-arrow-down" aria-hidden="true" /> Tout télécharger ({downloadFiles.length})
                  </button>
                )}
              </div>

              {(dlPhase === 'idle' || dlPhase === 'loading') && (
                <div className="flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-sm text-blue-900">
                  <i className="fa-solid fa-spinner fa-spin text-blue-600" aria-hidden="true" />
                  <span>Préparation et lancement instantané de votre téléchargement…</span>
                </div>
              )}

              {dlPhase === 'started' && (
                <div className="mb-3.5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900">
                  <i className="fa-solid fa-circle-check mt-0.5 text-emerald-600" aria-hidden="true" />
                  <span>
                    Téléchargement lancé automatiquement ! Si votre navigateur l’a bloqué, cliquez sur le fichier ci-dessous.
                  </span>
                </div>
              )}

              {dlPhase === 'already_started' && (
                <div className="mb-3.5 flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-sm text-slate-700">
                  <i className="fa-solid fa-circle-info mt-0.5 text-[var(--primary)]" aria-hidden="true" />
                  <span>
                    Vos documents ont déjà été lancés sur cette session. Cliquez ci-dessous pour les télécharger à nouveau à tout moment.
                  </span>
                </div>
              )}

              {dlPhase === 'empty' && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-900">
                  <i className="fa-solid fa-clock mt-0.5 text-amber-600" aria-hidden="true" />
                  <span>
                    Le fichier source de votre document est en cours de mise en ligne par notre équipe. Vous pourrez le télécharger dès qu’il sera disponible depuis votre espace client.
                  </span>
                </div>
              )}

              {dlPhase === 'error' && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/80 px-4 py-3 text-sm text-red-900">
                  <span className="flex items-start gap-2">
                    <i className="fa-solid fa-circle-exclamation mt-0.5 text-red-600" aria-hidden="true" />
                    <span>{dlError || 'Impossible de récupérer vos fichiers pour le moment.'}</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setDlRetryKey(k => k + 1)}
                  >
                    <i className="fa-solid fa-rotate" aria-hidden="true" /> Réessayer
                  </button>
                </div>
              )}

              {downloadFiles.length > 0 && (
                <div className="grid gap-2.5">
                  {downloadFiles.map(file => {
                    const isBusy = downloadingId === file.id;
                    const metaParts = [
                      distinctProductCount > 1 ? file.productTitle : '',
                      file.fileExt ? file.fileExt.toUpperCase() : '',
                      file.fileSize > 0 ? FileKit.fmtSize(file.fileSize) : ''
                    ].filter(Boolean);
                    return (
                      <div
                        key={file.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-3"
                      >
                        <div className="flex min-w-[200px] flex-1 items-center gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[var(--primary)]/10 text-lg text-[var(--primary)]">
                            <i className={`fa-solid ${FileKit.iconFor(file.fileExt)}`} aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <strong className="block truncate text-sm font-semibold text-slate-900" title={file.title}>
                              {file.title}
                            </strong>
                            <span className="block truncate text-xs text-slate-500">
                              {metaParts.length ? metaParts.join(' · ') : file.downloadName}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm shrink-0"
                          onClick={() => handleDownloadSingle(file)}
                        >
                          <i className={`fa-solid ${isBusy ? 'fa-check' : 'fa-download'}`} aria-hidden="true" />{' '}
                          {isBusy ? 'Lancé' : 'Télécharger'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {downloadFiles.length > 0 && missingProducts.length > 0 && (
                <p className="m-0 mt-3 text-xs text-amber-800">
                  <i className="fa-solid fa-circle-info mr-1 text-amber-600" aria-hidden="true" />
                  En cours de mise en ligne : {missingProducts.join(', ')}. Vous les retrouverez dans votre espace client.
                </p>
              )}

              <p className="m-0 mt-3 text-xs text-slate-500">
                Une copie reste toujours accessible dans votre espace client, rubrique « Mes commandes ».
              </p>
            </section>
          )}

          <div className="flex flex-wrap justify-center gap-3">
            {needsVerify && (phase === 'pending' || phase === 'error') && (
              <button type="button" className="btn btn-primary" onClick={() => void verifyPayment()}>
                <i className="fa-solid fa-rotate" aria-hidden="true" /> Vérifier à nouveau
              </button>
            )}
            {(phase === 'failed' || phase === 'pending') && (
              <Link to={resolvedIsCustom ? '/commande-sur-mesure' : '/panier'} className="btn btn-accent">
                <i className={`fa-solid ${resolvedIsCustom ? 'fa-wand-magic-sparkles' : 'fa-cart-shopping'}`} aria-hidden="true" />{' '}
                {resolvedIsCustom ? 'Retourner au configurateur' : 'Retourner au panier'}
              </Link>
            )}
            <Link to="/espace-client" className={phase === 'paid' && resolvedIsCustom ? 'btn btn-primary' : 'btn btn-outline'}>
              <i className="fa-regular fa-user" aria-hidden="true" /> Mon espace client
            </Link>
            <Link to="/catalogue" className="btn btn-outline">
              <i className="fa-solid fa-store" aria-hidden="true" /> Continuer mes achats
            </Link>
          </div>
        </div>
      </main>
    </Layout>
  );
}

import type { Express, Request, Response } from 'express';
import { Db } from './db.ts';
import {
  ADMIN_ROLES,
  STAFF_ROLES,
  WRITER_ROLES,
  hashPasswordServer,
  resolveAppOrigin,
  resolveAuthenticatedUser,
  sanitizeUserForClient,
} from './authRoutes.ts';
import {
  isSmtpConfigured,
  isValidEmailAddress,
  renderBrandedEmail,
  sendDeliveryReadyEmail,
  sendEmail,
  sendWriterAccountCreatedEmail,
} from './mailer.ts';

const WRITER_ALLOWED_CUSTOM_STATUSES = new Set([
  'attribuée',
  'en rédaction',
  'en révision',
  'livrée',
  'terminée',
]);

const NEUTRAL_CLIENT_STATUS_LABELS: Record<string, string> = {
  reçue: 'Commande reçue',
  'paiement confirmé': 'Paiement confirmé',
  'en analyse': 'En cours d’analyse',
  attribuée: 'Prise en charge',
  'en rédaction': 'Rédaction en cours',
  'en révision': 'Contrôle qualité',
  livrée: 'Livrée',
  terminée: 'Terminée',
  annulée: 'Annulée',
};

function isOrderAssignedToUser(order: Record<string, any> | null | undefined, user: Record<string, any>): boolean {
  if (!order || order.deleted) return false;
  const userId = String(user.id || '').trim();
  const assignedWriterId = String(order.assigned_writer_id || '').trim();
  if (assignedWriterId) {
    return assignedWriterId === userId;
  }
  const assignedTo = String(order.assigned_to || '').trim().toLowerCase();
  if (!assignedTo) return false;
  const userEmail = String(user.email || '').trim().toLowerCase();
  const userName = String(user.name || '').trim().toLowerCase();
  return (userEmail !== '' && assignedTo === userEmail) || (userName !== '' && assignedTo === userName);
}

export function registerWriterRoutes(app: Express) {
  // Admin-only: Create a new writer account or promote/demote/update status
  app.post('/api/auth/admin-manage-writer', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
      }

      const body = req.body || {};
      const action = String(body.action || '').trim();
      const now = Date.now();

      if (action === 'create_writer') {
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const phone = String(body.phone || '').trim();
        const password = String(body.password || '');
        const sendWelcomeEmail = body.sendWelcomeEmail !== false;

        if (!name || name.length < 2) {
          return res.status(400).json({ error: 'Renseignez le nom complet du rédacteur.' });
        }
        if (!isValidEmailAddress(email)) {
          return res.status(400).json({ error: 'Adresse email invalide.' });
        }
        if (password.length < 6) {
          return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
        }

        const existingUsers = await Db.list('users', { filters: { email }, limit: 20 });
        const conflict = existingUsers.find(
          u => !u.deleted && String(u.email || '').trim().toLowerCase() === email
        );
        if (conflict) {
          return res.status(409).json({
            error: 'Un compte existe déjà avec cet email. Utilisez la promotion sur le compte existant.',
          });
        }

        const created = await Db.create('users', {
          name: name.slice(0, 120),
          email,
          phone: phone.slice(0, 40),
          password_hash: hashPasswordServer(password),
          role: 'redacteur',
          status: 'actif',
          reset_code: '',
          must_reset: false,
          downloads_count: 0,
          created_at: now,
          updated_at: now,
        });

        await Db.create('admin_logs', {
          admin_email: auth.user.email || 'admin',
          action: 'Création compte rédacteur',
          target: created.id,
          details: `${name} (${email})`,
          created_ts: now,
        }).catch(() => {});

        let emailSent = false;
        if (sendWelcomeEmail && isSmtpConfigured()) {
          const mailRes = await sendWriterAccountCreatedEmail({
            to: email,
            name: name.slice(0, 120),
            appUrl: resolveAppOrigin(req),
          }).catch(() => ({ sent: false }));
          emailSent = Boolean(mailRes?.sent);
        }

        return res.status(201).json({
          ok: true,
          user: sanitizeUserForClient(created),
          emailSent,
        });
      }

      if (action === 'set_role') {
        const userId = String(body.userId || '').trim();
        const role = String(body.role || '').trim();
        const status = body.status !== undefined ? String(body.status || '').trim() : undefined;

        if (!userId) {
          return res.status(400).json({ error: 'Identifiant utilisateur requis.' });
        }
        if (userId === auth.user.id) {
          return res.status(400).json({ error: 'Vous ne pouvez pas modifier votre propre rôle.' });
        }
        if (role !== 'redacteur' && role !== 'client') {
          return res.status(400).json({ error: 'Rôle invalide (redacteur ou client attendu).' });
        }
        if (status !== undefined && !['actif', 'suspendu', 'désactivé'].includes(status)) {
          return res.status(400).json({ error: 'Statut utilisateur invalide.' });
        }

        const targetUser = await Db.get('users', userId);
        if (!targetUser || targetUser.deleted) {
          return res.status(404).json({ error: 'Utilisateur introuvable.' });
        }
        if (ADMIN_ROLES.has(String(targetUser.role || ''))) {
          return res.status(403).json({
            error: 'Impossible de rétrograder un administrateur via la gestion des rédacteurs.',
          });
        }

        const patch: Record<string, any> = { role, updated_at: now };
        if (status !== undefined) {
          patch.status = status;
        }
        const updated = await Db.update('users', userId, patch);

        await Db.create('admin_logs', {
          admin_email: auth.user.email || 'admin',
          action: 'Changement rôle rédacteur',
          target: userId,
          details: `${targetUser.email || targetUser.name} -> ${role}${status ? ` (${status})` : ''}`,
          created_ts: now,
        }).catch(() => {});

        return res.json({
          ok: true,
          user: sanitizeUserForClient(updated || { ...targetUser, ...patch }),
        });
      }

      return res.status(400).json({ error: 'Action invalide.' });
    } catch (err: any) {
      console.error('[Writer Admin] Error:', err?.message || err);
      return res.status(500).json({ error: 'Erreur serveur lors de la gestion des rédacteurs.' });
    }
  });

  // Writer workspace: ONLY orders explicitly assigned to the authenticated writer
  app.get('/api/writer/orders', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !STAFF_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux rédacteurs.' });
      }

      const targetUser = auth.user;
      const writerEmail = String(targetUser.email || '').trim().toLowerCase();

      const [allCustom, allCatalog, allFiles, allLogs, settingsRows, notifRows] = await Promise.all([
        Db.list('custom_orders', { limit: 2000 }).catch(() => []),
        Db.list('orders', { limit: 2000 }).catch(() => []),
        Db.list('order_files', { limit: 2000 }).catch(() => []),
        Db.list('admin_logs', { limit: 2000 }).catch(() => []),
        Db.list('settings', { limit: 100 }).catch(() => []),
        writerEmail ? Db.list('notifications', { filters: { user_email: writerEmail }, limit: 200 }).catch(() => []) : Promise.resolve([]),
      ]);

      const customOrders = (allCustom || [])
        .filter((o: any) => isOrderAssignedToUser(o, targetUser))
        .sort((a: any, b: any) => (b.created_at || 0) - (a.created_at || 0));

      const orders = (allCatalog || [])
        .filter((o: any) => isOrderAssignedToUser(o, targetUser))
        .sort((a: any, b: any) => (b.created_at || 0) - (a.created_at || 0));

      const assignedOrderIds = new Set<string>([
        ...customOrders.map((o: any) => String(o.id)),
        ...orders.map((o: any) => String(o.id)),
      ]);

      const orderFiles = (allFiles || [])
        .filter((f: any) => !f.deleted && assignedOrderIds.has(String(f.order_id || '')))
        .map((f: any) => {
          const dataVal = String(f.file_data || '');
          const isSmallUrl = dataVal.startsWith('/') || dataVal.startsWith('http');
          return {
            ...f,
            file_data: isSmallUrl ? dataVal : '',
          };
        })
        .sort((a: any, b: any) => (b.uploaded_at || 0) - (a.uploaded_at || 0));

      const notes = (allLogs || [])
        .filter(
          (l: any) =>
            !l.deleted &&
            assignedOrderIds.has(String(l.target || '')) &&
            (l.action === 'Note interne sur mesure' || l.action === 'Note interne rédaction')
        )
        .sort((a: any, b: any) => (b.created_ts || 0) - (a.created_ts || 0));

      const notifications = (notifRows || [])
        .filter((n: any) => !n.deleted && String(n.user_email || '').trim().toLowerCase() === writerEmail)
        .sort((a: any, b: any) => (b.created_ts || 0) - (a.created_ts || 0));

      const maxDlSetting = (settingsRows || []).find((s: any) => s.key === 'max_downloads');
      const maxDownloads = Math.max(1, parseInt(String(maxDlSetting?.value || '3'), 10) || 3);

      return res.json({
        customOrders,
        orders,
        orderFiles,
        notes,
        notifications,
        maxDownloads,
      });
    } catch (err: any) {
      console.error('[Writer Orders] Error:', err?.message || err);
      return res.status(500).json({ error: 'Erreur lors du chargement de votre espace rédaction.' });
    }
  });

  // Scoped file download for assigned orders
  app.get('/api/writer/files/:id', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !STAFF_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux rédacteurs.' });
      }
      const file = await Db.get('order_files', String(req.params.id || ''));
      if (!file || file.deleted) {
        return res.status(404).json({ error: 'Fichier introuvable.' });
      }
      if (WRITER_ROLES.has(String(auth.user.role || ''))) {
        const orderId = String(file.order_id || '');
        const customOrder = await Db.get('custom_orders', orderId);
        const catalogOrder = customOrder ? null : await Db.get('orders', orderId);
        const targetOrder = customOrder || catalogOrder;
        if (!isOrderAssignedToUser(targetOrder, auth.user)) {
          return res.status(403).json({ error: 'Ce fichier n’appartient pas à une commande qui vous est attribuée.' });
        }
      }
      return res.json(file);
    } catch {
      return res.status(500).json({ error: 'Erreur lors de la récupération du fichier.' });
    }
  });

  // Update assigned custom order production status + neutral client notification
  app.post('/api/writer/custom-orders/:id/status', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !STAFF_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux rédacteurs.' });
      }
      const orderId = String(req.params.id || '').trim();
      const status = String(req.body?.status || '').trim();
      const note = String(req.body?.note || '').trim();
      const notifyClient = req.body?.notifyClient !== false;

      if (!WRITER_ALLOWED_CUSTOM_STATUSES.has(status)) {
        return res.status(400).json({ error: 'Statut rédactionnel non autorisé.' });
      }

      const order = await Db.get('custom_orders', orderId);
      if (!order || order.deleted) {
        return res.status(404).json({ error: 'Commande introuvable.' });
      }
      if (WRITER_ROLES.has(String(auth.user.role || '')) && !isOrderAssignedToUser(order, auth.user)) {
        return res.status(403).json({ error: 'Cette commande ne vous est pas attribuée.' });
      }

      const now = Date.now();
      const prevHistory = Array.isArray(order.status_history) ? order.status_history : [];
      const nextHistory = [
        ...prevHistory,
        {
          status,
          at: now,
          by: auth.user.email || auth.user.name || 'redacteur',
          ...(note ? { note } : {}),
        },
      ];

      const updated = await Db.update('custom_orders', orderId, {
        status,
        status_history: nextHistory,
        updated_at: now,
      });

      await Db.create('admin_logs', {
        admin_email: auth.user.email || auth.user.name || 'redacteur',
        action: 'Statut rédaction sur mesure',
        target: orderId,
        details: `${order.order_number || orderId} -> ${status}`,
        created_ts: now,
      }).catch(() => {});

      const clientEmail = String(order.customer_email || '').trim().toLowerCase();
      if (notifyClient && clientEmail) {
        const neutralLabel = NEUTRAL_CLIENT_STATUS_LABELS[status] || status;
        await Db.create('notifications', {
          user_email: clientEmail,
          title: `Mise à jour commande ${order.order_number || ''}`,
          message: `Votre demande sur mesure est maintenant : ${neutralLabel}.`,
          link: '/espace-client',
          read: false,
          created_ts: now,
        }).catch(() => {});

        if (isSmtpConfigured() && isValidEmailAddress(clientEmail)) {
          const appUrl = resolveAppOrigin(req);
          const { html, text } = renderBrandedEmail({
            preheader: `Mise à jour de votre commande ${order.order_number || ''}`,
            heading: `Mise à jour commande ${order.order_number || ''}`,
            greeting: `Bonjour ${order.customer_name || 'Client'},`,
            paragraphs: [
              `Le statut de votre commande sur mesure ${order.order_number || ''} est désormais : ${neutralLabel}.`,
            ],
            infoRows: [
              { label: 'Commande', value: String(order.order_number || '—') },
              { label: 'Nouveau statut', value: neutralLabel },
            ],
            ctaLabel: 'Suivre dans mon espace client',
            ctaUrl: `${appUrl}/espace-client`,
          });
          await sendEmail({
            to: clientEmail,
            toName: String(order.customer_name || ''),
            subject: `Commande ${order.order_number || ''} — ${neutralLabel}`,
            template: 'custom_status',
            html,
            text,
          }).catch(() => {});
        }
      }

      return res.json({ ok: true, order: updated || { ...order, status, status_history: nextHistory } });
    } catch (err: any) {
      console.error('[Writer Status] Error:', err?.message || err);
      return res.status(500).json({ error: 'Erreur lors de la mise à jour du statut.' });
    }
  });

  // Internal production note on assigned order
  app.post('/api/writer/orders/:id/note', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !STAFF_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux rédacteurs.' });
      }
      const orderId = String(req.params.id || '').trim();
      const orderKind = String(req.body?.orderKind || 'custom') === 'catalog' ? 'catalog' : 'custom';
      const note = String(req.body?.note || '').trim();

      if (!note) {
        return res.status(400).json({ error: 'Saisissez une note interne avant d’enregistrer.' });
      }

      const table = orderKind === 'catalog' ? 'orders' : 'custom_orders';
      const order = await Db.get(table, orderId);
      if (!order || order.deleted) {
        return res.status(404).json({ error: 'Commande introuvable.' });
      }
      if (WRITER_ROLES.has(String(auth.user.role || '')) && !isOrderAssignedToUser(order, auth.user)) {
        return res.status(403).json({ error: 'Cette commande ne vous est pas attribuée.' });
      }

      const created = await Db.create('admin_logs', {
        admin_email: auth.user.email || auth.user.name || 'redacteur',
        action: orderKind === 'catalog' ? 'Note interne rédaction' : 'Note interne sur mesure',
        target: orderId,
        details: note.slice(0, 1500),
        created_ts: Date.now(),
      });

      return res.status(201).json({ ok: true, note: created });
    } catch (err: any) {
      console.error('[Writer Note] Error:', err?.message || err);
      return res.status(500).json({ error: 'Erreur lors de l’ajout de la note.' });
    }
  });

  // Deliver final file for assigned custom or catalog order + neutral client notification
  app.post('/api/writer/deliver', async (req: Request, res: Response) => {
    try {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !STAFF_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Accès réservé aux rédacteurs.' });
      }

      const orderId = String(req.body?.orderId || '').trim();
      const orderKind = String(req.body?.orderKind || 'custom') === 'catalog' ? 'catalog' : 'custom';
      const fileName = String(req.body?.fileName || '').trim();
      const fileExt = String(req.body?.fileExt || '').trim().toLowerCase();
      const fileSize = Math.max(0, Number(req.body?.fileSize || 0) || 0);
      const fileData = String(req.body?.fileData || '').trim();
      const replaceFileId = String(req.body?.replaceFileId || '').trim();

      if (!orderId || !fileName || !fileData) {
        return res.status(400).json({ error: 'Paramètres de livraison incomplets.' });
      }

      const table = orderKind === 'catalog' ? 'orders' : 'custom_orders';
      const order = await Db.get(table, orderId);
      if (!order || order.deleted) {
        return res.status(404).json({ error: 'Commande introuvable.' });
      }
      if (WRITER_ROLES.has(String(auth.user.role || '')) && !isOrderAssignedToUser(order, auth.user)) {
        return res.status(403).json({ error: 'Cette commande ne vous est pas attribuée.' });
      }

      const existingFiles = await Db.list('order_files', { filters: { order_id: orderId }, limit: 200 });
      const matchingPrevious = existingFiles.filter(
        (f: any) =>
          !f.deleted &&
          f.order_kind === orderKind &&
          f.is_current &&
          ((replaceFileId && f.id === replaceFileId) || f.file_name === fileName)
      );
      const nextVersion =
        matchingPrevious.reduce((max: number, f: any) => Math.max(max, Number(f.version || 1)), 0) + 1;

      await Promise.all(
        matchingPrevious.map((prev: any) => Db.update('order_files', prev.id, { is_current: false }))
      );

      const now = Date.now();
      const createdFile = await Db.create('order_files', {
        order_id: orderId,
        order_kind: orderKind,
        file_name: fileName.slice(0, 220),
        file_ext: fileExt.slice(0, 20),
        file_size: fileSize,
        file_data: fileData,
        version: nextVersion,
        is_current: true,
        downloads_used: 0,
        uploaded_by: auth.user.email || auth.user.name || 'redacteur',
        uploaded_at: now,
      });

      let updatedOrder = order;
      if (orderKind === 'custom' && order.status !== 'terminée') {
        const prevHistory = Array.isArray(order.status_history) ? order.status_history : [];
        const nextHistory = [
          ...prevHistory,
          {
            status: 'terminée',
            at: now,
            by: auth.user.email || auth.user.name || 'redacteur',
            note: `Livrable déposé (${fileName})`,
          },
        ];
        updatedOrder =
          (await Db.update('custom_orders', orderId, {
            status: 'terminée',
            status_history: nextHistory,
            updated_at: now,
          })) || { ...order, status: 'terminée', status_history: nextHistory };
      }

      await Db.create('admin_logs', {
        admin_email: auth.user.email || auth.user.name || 'redacteur',
        action: 'Livraison rédacteur',
        target: orderId,
        details: `${order.order_number || orderId} — ${fileName} (v${nextVersion})`,
        created_ts: now,
      }).catch(() => {});

      const clientEmail = String(order.customer_email || '').trim().toLowerCase();
      if (clientEmail) {
        await Db.create('notifications', {
          user_email: clientEmail,
          title: 'Votre document est prêt !',
          message: `Le fichier « ${fileName} » pour la commande ${order.order_number || ''} est disponible dans votre espace client.`,
          link: '/espace-client',
          read: false,
          created_ts: now,
        }).catch(() => {});

        if (isSmtpConfigured() && isValidEmailAddress(clientEmail)) {
          await sendDeliveryReadyEmail({
            to: clientEmail,
            name: String(order.customer_name || ''),
            orderNumber: String(order.order_number || ''),
            docType: orderKind === 'catalog' ? 'Commande catalogue' : String(order.doc_type || 'Document sur mesure'),
            fileName,
            appUrl: resolveAppOrigin(req),
          }).catch(() => {});
        }
      }

      return res.status(201).json({
        ok: true,
        file: createdFile,
        order: updatedOrder,
      });
    } catch (err: any) {
      console.error('[Writer Deliver] Error:', err?.message || err);
      return res.status(500).json({ error: 'Erreur lors du dépôt du livrable.' });
    }
  });
}

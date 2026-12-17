import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { createServer as createViteServer } from 'vite';
import { Db } from './server/db.ts';
import { registerFedaPayRoutes, registerFedaPayWebhookRoute } from './server/fedapay.ts';
import { ADMIN_ROLES, registerAuthAndMailRoutes, resolveAuthenticatedUser } from './server/authRoutes.ts';
import { registerWriterRoutes } from './server/writerRoutes.ts';
import { registerAiRoutes } from './server/aiRoutes.ts';
import { injectDynamicSeoIntoHtml, registerSeoRoutes } from './server/seoRoutes.ts';

const gzipAsync = promisify(gzip);
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

const ALLOWED_UPLOAD_FOLDERS: Record<string, 'image' | 'doc' | 'order_doc'> = {
  'products/images': 'image',
  'products/thumbs': 'image',
  'products/gallery': 'image',
  'products/covers': 'image',
  'products/files': 'doc',
  'blog/images': 'image',
  'blog/gallery': 'image',
  'testimonials/photos': 'image',
  'orders/files': 'order_doc',
};

const UPLOAD_IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'svg']);
const UPLOAD_DOC_EXTS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'odt',
  'ods',
  'odp',
  'rtf',
  'txt',
  'zip',
  'rar',
]);
const UPLOAD_ORDER_DOC_EXTS = new Set([...UPLOAD_DOC_EXTS, 'jpg', 'jpeg', 'png', 'webp']);

function sanitizeUploadBaseName(fileName: string): string {
  const base = path.basename(fileName, path.extname(fileName));
  const ascii = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');
  return (ascii || 'fichier').slice(0, 60);
}

function parseMultipartUpload(
  body: Buffer,
  contentType: string
): { folder: string; fileName: string; buffer: Buffer } | null {
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  if (!match) return null;
  const boundary = match[1] || match[2];
  const sep = Buffer.from(`--${boundary}`);
  const headerEndMarker = Buffer.from('\r\n\r\n');

  let folder = 'products/files';
  let fileName = '';
  let fileBuffer: Buffer | null = null;

  let pos = body.indexOf(sep);
  while (pos !== -1) {
    const startAfterSep = pos + sep.length;
    if (body[startAfterSep] === 45 && body[startAfterSep + 1] === 45) break;
    const headerStart =
      body[startAfterSep] === 13 && body[startAfterSep + 1] === 10
        ? startAfterSep + 2
        : startAfterSep;
    const headerEnd = body.indexOf(headerEndMarker, headerStart);
    if (headerEnd === -1) break;

    const headerText = body.subarray(headerStart, headerEnd).toString('utf8');
    const contentStart = headerEnd + headerEndMarker.length;
    const nextBoundary = body.indexOf(sep, contentStart);
    if (nextBoundary === -1) break;

    let contentEnd = nextBoundary;
    if (contentEnd >= 2 && body[contentEnd - 2] === 13 && body[contentEnd - 1] === 10) {
      contentEnd -= 2;
    }

    const nameMatch = /name="([^"]+)"/i.exec(headerText);
    const filenameMatch = /filename="([^"]*)"/i.exec(headerText);
    const fieldName = nameMatch?.[1] || '';
    const partData = body.subarray(contentStart, contentEnd);

    if (fieldName === 'folder') {
      folder = partData.toString('utf8').trim() || folder;
    } else if (fieldName === 'file' && filenameMatch) {
      fileName = path.basename(filenameMatch[1] || 'fichier.bin');
      fileBuffer = partData;
    }

    pos = nextBoundary;
  }

  if (!fileBuffer || !fileName) return null;
  return { folder, fileName, buffer: fileBuffer };
}

async function sendCompressedJson(req: Request, res: Response, status: number, payload: unknown) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Accept-Encoding');
  const jsonText = JSON.stringify(payload);
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  if (jsonText.length >= 1024 && acceptEnc.includes('gzip')) {
    try {
      const zipped = await gzipAsync(Buffer.from(jsonText, 'utf-8'));
      res.status(status);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', String(zipped.length));
      return res.send(zipped);
    } catch {
      // Fallback to uncompressed JSON below
    }
  }
  res.status(status).type('application/json; charset=utf-8').send(jsonText);
}

type GeoPayload = {
  country: string;
  country_code: string;
  region: string;
  city: string;
  source: string;
};

const geoCache = new Map<string, { data: GeoPayload; expiresAt: number }>();

function extractClientPublicIp(req: Request): string {
  const rawCandidates: string[] = [];
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string') rawCandidates.push(cfIp);
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string') {
    for (const part of xff.split(',')) rawCandidates.push(part.trim());
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string') rawCandidates.push(realIp);
  if (req.ip) rawCandidates.push(req.ip);
  if (req.socket?.remoteAddress) rawCandidates.push(req.socket.remoteAddress);

  for (const raw of rawCandidates) {
    const clean = raw.replace(/^::ffff:/i, '').trim();
    if (!clean) continue;
    if (
      clean === '127.0.0.1' ||
      clean === '::1' ||
      clean.startsWith('10.') ||
      clean.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(clean) ||
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('fe80:')
    ) {
      continue;
    }
    return clean;
  }
  return '';
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  // Raw body route for FedaPay webhook HMAC verification MUST precede express.json()
  registerFedaPayWebhookRoute(app);

  // Support up to 25mb payloads for file uploads (images & documents)
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // FedaPay JSON API endpoints (/api/fedapay/config, /create-transaction, /verify)
  registerFedaPayRoutes(app);

  // Auth (OTP, password management) & SMTP Mail endpoints (/api/auth/*, /api/mail/*)
  registerAuthAndMailRoutes(app);

  // Assistant IA Landing Page (Groq Qwen / DeepSeek)
  registerAiRoutes(app);

  // Dynamic SEO, AEO & GEO endpoints (/robots.txt, /sitemap.xml, /llms.txt, /llms-full.txt, /ai-context.json)
  registerSeoRoutes(app);

  // Serve uploaded files from /uploads (force attachment for downloadable catalog product files)
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      maxAge: '7d',
      setHeaders: (res, filePath) => {
        const normalized = filePath.replace(/\\/g, '/');
        if (normalized.includes('/products/files/')) {
          res.setHeader('Content-Disposition', 'attachment');
          res.setHeader('X-Content-Type-Options', 'nosniff');
        }
      },
    })
  );

  // Upload endpoint matching LWS public/upload.php (/upload & /upload.php)
  app.post(
    ['/upload', '/upload.php'],
    express.raw({ type: 'multipart/form-data', limit: '25mb' }),
    async (req: Request, res: Response) => {
      try {
        let folder = 'products/files';
        let fileName = '';
        let buffer: Buffer | null = null;

        if (Buffer.isBuffer(req.body)) {
          const parsed = parseMultipartUpload(req.body, String(req.headers['content-type'] || ''));
          if (!parsed) {
            return res.status(400).json({ error: 'Aucun fichier reçu.' });
          }
          folder = parsed.folder;
          fileName = parsed.fileName;
          buffer = parsed.buffer;
        } else if (req.body && typeof req.body === 'object') {
          folder = String(req.body.folder || 'products/files').trim();
          fileName = path.basename(String(req.body.fileName || 'fichier.bin').trim());
          const dataUrl = String(req.body.dataUrl || '');
          const m = /^data:[^;]+;base64,(.+)$/s.exec(dataUrl);
          if (!m) {
            return res.status(400).json({ error: 'Format de fichier invalide.' });
          }
          buffer = Buffer.from(m[1], 'base64');
        } else {
          return res.status(400).json({ error: 'Requête de téléversement invalide.' });
        }

        const kind = ALLOWED_UPLOAD_FOLDERS[folder];
        if (!kind) {
          return res.status(400).json({ error: 'Dossier de destination non autorisé.' });
        }

        const ext = path.extname(fileName).replace(/^\./, '').toLowerCase();
        const allowedExts =
          kind === 'image'
            ? UPLOAD_IMAGE_EXTS
            : kind === 'order_doc'
              ? UPLOAD_ORDER_DOC_EXTS
              : UPLOAD_DOC_EXTS;
        if (!ext || !allowedExts.has(ext)) {
          return res.status(400).json({ error: `Extension « .${ext} » non autorisée.` });
        }

        const maxBytes =
          kind === 'image'
            ? 8 * 1024 * 1024
            : kind === 'order_doc'
              ? 20 * 1024 * 1024
              : 10 * 1024 * 1024;
        if (!buffer || buffer.length === 0) {
          return res.status(400).json({ error: 'Le fichier est vide.' });
        }
        if (buffer.length > maxBytes) {
          return res.status(400).json({ error: 'Le fichier dépasse la taille maximale autorisée.' });
        }

        const targetDir = path.join(UPLOADS_DIR, ...folder.split('/'));
        await fs.promises.mkdir(targetDir, { recursive: true });

        const slug = sanitizeUploadBaseName(fileName);
        const storedName = `${slug}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
        const destPath = path.join(targetDir, storedName);
        await fs.promises.writeFile(destPath, buffer);

        return res.status(201).json({
          url: `/uploads/${folder}/${storedName}`,
          fileName,
          storedName,
          ext,
          size: buffer.length,
        });
      } catch (err) {
        console.error('[Upload] Failed:', err);
        return res.status(500).json({ error: 'Erreur serveur lors de l’enregistrement dans uploads.' });
      }
    }
  );

  // Visitor geolocation endpoint matching LWS public/geo.php (/geo & /geo.php)
  app.get(['/geo', '/geo.php'], async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    let headerCode = '';
    for (const key of ['cf-ipcountry', 'x-country-code', 'geoip-country-code', 'x-vercel-ip-country']) {
      const val = String(req.headers[key] || '').trim().toUpperCase();
      if (/^[A-Z]{2}$/.test(val) && val !== 'XX' && val !== 'T1') {
        headerCode = val;
        break;
      }
    }

    const ip = extractClientPublicIp(req);
    if (!ip) {
      return res.json({
        country: '',
        country_code: headerCode,
        region: '',
        city: '',
        source: headerCode ? 'header' : 'local',
      });
    }

    const cached = geoCache.get(ip);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json(cached.data);
    }

    let result: GeoPayload = {
      country: '',
      country_code: headerCode,
      region: '',
      city: '',
      source: headerCode ? 'header' : 'unavailable',
    };

    try {
      const resp = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?lang=fr`, {
        signal: AbortSignal.timeout(1800),
      });
      if (resp.ok) {
        const json = (await resp.json()) as any;
        if (json?.success && json?.country_code) {
          result = {
            country: String(json.country || ''),
            country_code: String(json.country_code).toUpperCase(),
            region: String(json.region || ''),
            city: String(json.city || ''),
            source: 'ipwho',
          };
        }
      }
    } catch {
      // Fallback below
    }

    if (!result.country && result.source !== 'ipwho') {
      try {
        const resp = await fetch(
          `http://ip-api.com/json/${encodeURIComponent(ip)}?lang=fr&fields=status,country,countryCode,regionName,city`,
          { signal: AbortSignal.timeout(1800) }
        );
        if (resp.ok) {
          const json = (await resp.json()) as any;
          if (json?.status === 'success' && json?.countryCode) {
            result = {
              country: String(json.country || ''),
              country_code: String(json.countryCode).toUpperCase(),
              region: String(json.regionName || ''),
              city: String(json.city || ''),
              source: 'ipapi',
            };
          }
        }
      } catch {
        // Ignore external lookup timeout
      }
    }

    if (result.country_code) {
      if (geoCache.size > 500) geoCache.clear();
      geoCache.set(ip, { data: result, expiresAt: Date.now() + 86_400_000 });
    }
    return res.json(result);
  });

  registerWriterRoutes(app);

  const ADMIN_ONLY_TABLES = new Set([
    'admin_logs',
    'auth_otps',
    'email_campaigns',
    'email_logs',
    'newsletter_subscribers',
  ]);

  const ADMIN_PROTECTED_DELETE_TABLES = new Set([
    'products',
    'categories',
    'doc_types',
    'doc_type_configs',
    'deadlines',
    'orders',
    'custom_orders',
    'order_files',
    'product_files',
    'reviews',
    'testimonials',
    'blog_posts',
    'messages',
    'message_replies',
    'settings',
    'users',
  ]);

  const SELF_UPDATABLE_USER_FIELDS = new Set([
    'name',
    'first_name',
    'phone',
    'photo',
    'country',
    'city',
    'downloads_count',
  ]);

  const sanitizeUserRow = (row: Record<string, any>): Record<string, any> => {
    const { password_hash: _ph, reset_code: _rc, ...safe } = row;
    return safe;
  };

  const ensureTableAuthorized = async (req: Request, res: Response, table: string): Promise<boolean> => {
    if (!ADMIN_ONLY_TABLES.has(table)) return true;
    const auth = await resolveAuthenticatedUser(req);
    if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
      res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
      return false;
    }
    return true;
  };

  // RESTful Table API matching original WEMANTCHE routes (/tables/:table)
  app.get('/tables/:table', async (req, res) => {
    if (!Db.isValidTable(req.params.table)) {
      return res.status(400).json({ error: 'Table invalide' });
    }
    if (!(await ensureTableAuthorized(req, res, req.params.table))) return;
    try {
      const limit = Math.min(2000, Math.max(1, parseInt(String(req.query.limit || '100'), 10) || 100));
      const omit =
        typeof req.query.omit === 'string'
          ? req.query.omit
              .split(',')
              .map(s => s.trim())
              .filter(Boolean)
          : [];

      const filters: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.query)) {
        if (k === 'limit' || k === 'omit') continue;
        if (typeof v === 'string' && v !== '') {
          filters[k] = v;
        }
      }

      const effectiveOmit = req.params.table === 'users'
        ? Array.from(new Set([...omit, 'password_hash', 'reset_code']))
        : omit;
      const data = await Db.list(req.params.table, { limit, filters, omit: effectiveOmit });
      await sendCompressedJson(req, res, 200, { data, total: data.length });
    } catch {
      res.status(500).json({ error: 'Erreur serveur lors de la lecture.' });
    }
  });

  app.get('/tables/:table/:id', async (req, res) => {
    if (!Db.isValidTable(req.params.table)) {
      return res.status(400).json({ error: 'Table invalide' });
    }
    if (!(await ensureTableAuthorized(req, res, req.params.table))) return;
    try {
      const item = await Db.get(req.params.table, req.params.id);
      if (!item) return res.status(404).json({ error: 'Introuvable' });
      if (req.params.table === 'users') {
        const { password_hash: _ph, reset_code: _rc, ...safeItem } = item as Record<string, any>;
        await sendCompressedJson(req, res, 200, safeItem);
        return;
      }
      await sendCompressedJson(req, res, 200, item);
    } catch {
      res.status(500).json({ error: 'Erreur serveur lors de la lecture.' });
    }
  });

  app.post('/tables/:table', async (req, res) => {
    const table = req.params.table;
    if (!Db.isValidTable(table)) {
      return res.status(400).json({ error: 'Table invalide' });
    }
    if (!(await ensureTableAuthorized(req, res, table))) return;
    if (table === 'users') {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Création directe de compte réservée aux administrateurs.' });
      }
    }
    try {
      const created = await Db.create(table, req.body || {});
      res.status(201).json(table === 'users' && created ? sanitizeUserRow(created) : created);
    } catch {
      res.status(500).json({ error: 'Erreur serveur lors de la création.' });
    }
  });

  app.patch('/tables/:table/:id', async (req, res) => {
    const table = req.params.table;
    const targetId = req.params.id;
    if (!Db.isValidTable(table)) {
      return res.status(400).json({ error: 'Table invalide' });
    }
    if (!(await ensureTableAuthorized(req, res, table))) return;
    try {
      let payload = (req.body || {}) as Record<string, any>;
      if (table === 'users') {
        const auth = await resolveAuthenticatedUser(req);
        if (!auth) {
          return res.status(401).json({ error: 'Authentification requise.' });
        }
        const isAdmin = ADMIN_ROLES.has(String(auth.user.role || ''));
        if (!isAdmin) {
          if (String(auth.user.id) !== targetId) {
            return res.status(403).json({ error: 'Modification non autorisée.' });
          }
          const filtered: Record<string, any> = {};
          for (const [k, v] of Object.entries(payload)) {
            if (SELF_UPDATABLE_USER_FIELDS.has(k)) {
              filtered[k] = v;
            }
          }
          if (Object.keys(filtered).length === 0) {
            return res.status(403).json({ error: 'Aucun champ autorisé à modifier.' });
          }
          payload = filtered;
        }
      }
      const updated = await Db.update(table, targetId, payload);
      if (!updated) return res.status(404).json({ error: 'Introuvable' });
      res.json(table === 'users' ? sanitizeUserRow(updated) : updated);
    } catch {
      res.status(500).json({ error: 'Erreur serveur lors de la mise à jour.' });
    }
  });

  app.delete('/tables/:table/:id', async (req, res) => {
    const table = req.params.table;
    if (!Db.isValidTable(table)) {
      return res.status(400).json({ error: 'Table invalide' });
    }
    if (!(await ensureTableAuthorized(req, res, table))) return;
    if (ADMIN_PROTECTED_DELETE_TABLES.has(table)) {
      const auth = await resolveAuthenticatedUser(req);
      if (!auth || !ADMIN_ROLES.has(String(auth.user.role || ''))) {
        return res.status(403).json({ error: 'Suppression réservée aux administrateurs.' });
      }
    }
    try {
      const ok = await Db.remove(table, req.params.id);
      if (!ok) return res.status(404).json({ error: 'Introuvable' });
      res.status(204).end();
    } catch {
      res.status(500).json({ error: 'Erreur serveur lors de la suppression.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/aistudio/')) {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          } else if (normalized.includes('/assets/') && /\.(js|css)$/i.test(normalized)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (normalized.endsWith('/index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=604800');
          }
        }
      })
    );
    app.get('*', async (req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
        const rawHtml = await fs.promises.readFile(indexFile, 'utf-8');
        const enrichedHtml = await injectDynamicSeoIntoHtml(req, rawHtml);
        res.type('text/html; charset=utf-8').send(enrichedHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WEMANTCHE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

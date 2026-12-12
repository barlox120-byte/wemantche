import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { createServer as createViteServer } from 'vite';
import { Db } from './server/db.ts';

const gzipAsync = promisify(gzip);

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

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  // Support up to 25mb payloads for demo base64 file uploads (images & documents)
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // RESTful Table API matching original WEMANTCHE routes (/tables/:table)
  app.get('/tables/:table', async (req, res) => {
    if (!Db.isValidTable(req.params.table)) {
      return res.status(400).json({ error: 'Table invalide' });
    }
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

      const data = await Db.list(req.params.table, { limit, filters, omit });
      await sendCompressedJson(req, res, 200, { data, total: data.length });
    } catch {
      res.status(500).json({ error: 'Erreur serveur lors de la lecture.' });
    }
  });

  app.get('/tables/:table/:id', async (req, res) => {
    if (!Db.isValidTable(req.params.table)) {
      return res.status(400).json({ error: 'Table invalide' });
    }
    try {
      const item = await Db.get(req.params.table, req.params.id);
      if (!item) return res.status(404).json({ error: 'Introuvable' });
      await sendCompressedJson(req, res, 200, item);
    } catch {
      res.status(500).json({ error: 'Erreur serveur lors de la lecture.' });
    }
  });

  app.post('/tables/:table', async (req, res) => {
    if (!Db.isValidTable(req.params.table)) {
      return res.status(400).json({ error: 'Table invalide' });
    }
    try {
      const created = await Db.create(req.params.table, req.body || {});
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: 'Erreur serveur lors de la création.' });
    }
  });

  app.patch('/tables/:table/:id', async (req, res) => {
    if (!Db.isValidTable(req.params.table)) {
      return res.status(400).json({ error: 'Table invalide' });
    }
    try {
      const updated = await Db.update(req.params.table, req.params.id, req.body || {});
      if (!updated) return res.status(404).json({ error: 'Introuvable' });
      res.json(updated);
    } catch {
      res.status(500).json({ error: 'Erreur serveur lors de la mise à jour.' });
    }
  });

  app.delete('/tables/:table/:id', async (req, res) => {
    if (!Db.isValidTable(req.params.table)) {
      return res.status(400).json({ error: 'Table invalide' });
    }
    try {
      const ok = await Db.remove(req.params.table, req.params.id);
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
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexFile);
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

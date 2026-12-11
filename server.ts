import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { Db } from './server/db.ts';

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
      const data = await Db.list(req.params.table, limit);
      res.json({ data, total: data.length });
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
      res.json(item);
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
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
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

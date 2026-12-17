import { API, getApiAuthHeaders } from './api';
import type { NotificationItem, SettingItem } from '../types';

const DOC_EXTS: Record<string, { mime: string[]; icon: string; label: string }> = {
  pdf:  { mime: ['application/pdf'], icon: 'fa-file-pdf', label: 'PDF' },
  doc:  { mime: ['application/msword'], icon: 'fa-file-word', label: 'Word' },
  docx: { mime: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'], icon: 'fa-file-word', label: 'Word' },
  xls:  { mime: ['application/vnd.ms-excel'], icon: 'fa-file-excel', label: 'Excel' },
  xlsx: { mime: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], icon: 'fa-file-excel', label: 'Excel' },
  ppt:  { mime: ['application/vnd.ms-powerpoint'], icon: 'fa-file-powerpoint', label: 'PowerPoint' },
  pptx: { mime: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'], icon: 'fa-file-powerpoint', label: 'PowerPoint' },
  odt:  { mime: ['application/vnd.oasis.opendocument.text'], icon: 'fa-file-lines', label: 'OpenDocument' },
  ods:  { mime: ['application/vnd.oasis.opendocument.spreadsheet'], icon: 'fa-file-lines', label: 'OpenDocument' },
  odp:  { mime: ['application/vnd.oasis.opendocument.presentation'], icon: 'fa-file-lines', label: 'OpenDocument' },
  rtf:  { mime: ['application/rtf', 'text/rtf'], icon: 'fa-file-lines', label: 'RTF' },
  txt:  { mime: ['text/plain'], icon: 'fa-file-lines', label: 'TXT' },
  zip:  { mime: ['application/zip', 'application/x-zip-compressed'], icon: 'fa-file-zipper', label: 'ZIP' },
  rar:  { mime: ['application/vnd.rar', 'application/x-rar-compressed', 'application/octet-stream'], icon: 'fa-file-zipper', label: 'RAR' }
};

const IMG_EXTS: Record<string, { mime: string[] }> = {
  jpg: { mime: ['image/jpeg'] },
  jpeg: { mime: ['image/jpeg'] },
  png: { mime: ['image/png'] },
  webp: { mime: ['image/webp'] },
  svg: { mime: ['image/svg+xml'] }
};

const CLIENT_ORDER_IMAGE_EXTS: Record<string, { mime: string[]; icon: string; label: string }> = {
  jpg: { mime: ['image/jpeg'], icon: 'fa-file-image', label: 'JPG' },
  jpeg: { mime: ['image/jpeg'], icon: 'fa-file-image', label: 'JPEG' },
  png: { mime: ['image/png'], icon: 'fa-file-image', label: 'PNG' },
  webp: { mime: ['image/webp'], icon: 'fa-file-image', label: 'WEBP' }
};

export type UploadFolder =
  | 'products/images'
  | 'products/thumbs'
  | 'products/gallery'
  | 'products/covers'
  | 'products/files'
  | 'blog/images'
  | 'blog/gallery'
  | 'testimonials/photos'
  | 'orders/files';

export interface UploadedFileResult {
  url: string;
  fileName: string;
  storedName: string;
  ext: string;
  size: number;
}

export const FileKit = {
  DOC_EXTS,
  IMG_EXTS,
  MAX_DOC_SIZE: 10 * 1024 * 1024,
  MAX_CLIENT_ORDER_DOC_SIZE: 20 * 1024 * 1024,
  MAX_IMG_SIZE: 8 * 1024 * 1024,

  ext(name: string): string {
    const m = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    return m ? m[1] : '';
  },

  fmtSize(bytes: number): string {
    if (!bytes && bytes !== 0) return '—';
    if (bytes < 1024) return bytes + ' o';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' Ko';
    return (bytes / (1024 * 1024)).toFixed(2) + ' Mo';
  },

  iconFor(extension: string): string {
    const ext = String(extension || '').toLowerCase();
    const d = DOC_EXTS[ext] || CLIENT_ORDER_IMAGE_EXTS[ext];
    return d ? d.icon : 'fa-file';
  },

  labelFor(extension: string): string {
    const ext = String(extension || '').toLowerCase();
    const d = DOC_EXTS[ext] || CLIENT_ORDER_IMAGE_EXTS[ext];
    return d ? d.label : (extension || '').toUpperCase();
  },

  validateDoc(file: File): { ok: boolean; ext?: string; error?: string } {
    const extension = this.ext(file.name);
    const spec = DOC_EXTS[extension];
    if (!spec) {
      return { ok: false, error: `Format « .${extension || '?'} » non autorisé. Formats acceptés : PDF, Word, Excel, PowerPoint, OpenDocument, RTF, TXT, ZIP, RAR.` };
    }
    if (file.type && !spec.mime.includes(file.type) && file.type !== 'application/octet-stream') {
      return { ok: false, error: `Le contenu de « ${file.name} » ne correspond pas à son extension (type détecté : ${file.type}).` };
    }
    if (file.size > this.MAX_DOC_SIZE) {
      return { ok: false, error: `« ${file.name} » dépasse la limite maximale de ${this.fmtSize(this.MAX_DOC_SIZE)}.` };
    }
    if (file.size === 0) return { ok: false, error: `« ${file.name} » est vide.` };
    return { ok: true, ext: extension };
  },

  validateClientOrderFile(file: File): { ok: boolean; ext?: string; error?: string } {
    const extension = this.ext(file.name);
    const spec = DOC_EXTS[extension] || CLIENT_ORDER_IMAGE_EXTS[extension];
    if (!spec) {
      return {
        ok: false,
        error: `Format « .${extension || '?'} » non autorisé. Formats acceptés : PDF, Word, Excel, PowerPoint, TXT, ZIP, RAR et images (PNG, JPG, WEBP).`
      };
    }
    if (file.type && !spec.mime.includes(file.type) && file.type !== 'application/octet-stream') {
      return {
        ok: false,
        error: `Le contenu de « ${file.name} » ne correspond pas à son extension (type détecté : ${file.type}).`
      };
    }
    if (file.size > this.MAX_CLIENT_ORDER_DOC_SIZE) {
      return {
        ok: false,
        error: `« ${file.name} » dépasse la limite maximale de ${this.fmtSize(this.MAX_CLIENT_ORDER_DOC_SIZE)}.`
      };
    }
    if (file.size === 0) return { ok: false, error: `« ${file.name} » est vide.` };
    return { ok: true, ext: extension };
  },

  validateImage(file: File): { ok: boolean; ext?: string; error?: string } {
    const extension = this.ext(file.name);
    const spec = IMG_EXTS[extension];
    if (!spec) {
      return { ok: false, error: `Format d'image « .${extension || '?'} » non autorisé. Formats acceptés : JPG, JPEG, PNG, WEBP, SVG.` };
    }
    if (file.type && !spec.mime.includes(file.type)) {
      return { ok: false, error: `Le contenu de « ${file.name} » ne correspond pas à son extension.` };
    }
    if (file.size > this.MAX_IMG_SIZE) {
      return { ok: false, error: `« ${file.name} » dépasse ${this.fmtSize(this.MAX_IMG_SIZE)}.` };
    }
    return { ok: true, ext: extension };
  },

  readAsDataURL(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => reject(new Error('Erreur de lecture du fichier.'));
      r.readAsDataURL(file);
    });
  },

  dataUrlToBlob(dataUrl: string): Blob {
    const parts = dataUrl.split(',');
    const meta = parts[0] || '';
    const base64 = parts[1] || '';
    const mimeMatch = /data:([^;]+);/i.exec(meta);
    const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  },

  async uploadFile(
    file: File | Blob,
    folder: UploadFolder,
    fileName?: string
  ): Promise<UploadedFileResult> {
    const name = fileName || (file instanceof File ? file.name : 'fichier.bin');
    const form = new FormData();
    form.append('folder', folder);
    form.append('file', file, name);

    const res = await fetch('/upload', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'fetch',
        ...getApiAuthHeaders()
      },
      body: form
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.url) {
      throw new Error(data?.error || 'Échec du téléversement vers le dossier uploads.');
    }
    return data as UploadedFileResult;
  },

  async uploadDataUrl(
    dataUrl: string,
    folder: UploadFolder,
    fileName: string
  ): Promise<UploadedFileResult> {
    const blob = this.dataUrlToBlob(dataUrl);
    const adjustedName =
      blob.type === 'image/webp' && /\.(jpe?g|png)$/i.test(fileName)
        ? fileName.replace(/\.(jpe?g|png)$/i, '.webp')
        : fileName;
    return this.uploadFile(blob, folder, adjustedName);
  },

  async compressImage(
    file: File,
    { maxW = 1080, maxH = 810, quality = 0.8, ratio = null }: { maxW?: number; maxH?: number; quality?: number; ratio?: number | null } = {}
  ): Promise<string> {
    if (this.ext(file.name) === 'svg') return this.readAsDataURL(file);
    const dataUrl = await this.readAsDataURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Image illisible ou corrompue.'));
      i.src = dataUrl;
    });

    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    let sx = 0;
    let sy = 0;
    if (ratio) {
      const current = sw / sh;
      if (current > ratio) {
        const nw = sh * ratio;
        sx = (sw - nw) / 2;
        sw = nw;
      } else if (current < ratio) {
        const nh = sw / ratio;
        sy = (sh - nh) / 2;
        sh = nh;
      }
    }
    const scale = Math.min(1, maxW / sw, maxH / sh);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(sw * scale);
    canvas.height = Math.round(sh * scale);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    }
    const webpUrl = canvas.toDataURL('image/webp', quality);
    if (webpUrl.startsWith('data:image/webp')) {
      return webpUrl;
    }
    return canvas.toDataURL('image/jpeg', quality);
  },

  async makeThumbnail(file: File): Promise<string> {
    return this.compressImage(file, { maxW: 360, maxH: 270, quality: 0.72, ratio: 4 / 3 });
  },

  download(urlOrDataUrl: string, fileName: string) {
    const clean = String(urlOrDataUrl || '').trim();
    if (!clean) return;

    let href = clean;
    let objectUrl: string | null = null;
    if (clean.startsWith('data:')) {
      const commaIdx = clean.indexOf(',');
      if (commaIdx !== -1) {
        const header = clean.slice(5, commaIdx);
        const payload = clean.slice(commaIdx + 1);
        const parts = header.split(';');
        const mime = parts[0] || 'application/octet-stream';
        const isBase64 = parts.includes('base64');
        try {
          const blob = isBase64
            ? (() => {
                const binary = atob(payload.replace(/\s+/g, ''));
                const bytes = new Uint8Array(binary.length);
                for (let i = 0; i < binary.length; i++) {
                  bytes[i] = binary.charCodeAt(i);
                }
                return new Blob([bytes], { type: mime });
              })()
            : new Blob([decodeURIComponent(payload)], { type: mime });
          objectUrl = URL.createObjectURL(blob);
          href = objectUrl;
        } catch {
          href = clean;
        }
      }
    }

    const a = document.createElement('a');
    a.href = href;
    a.download = fileName || 'document';
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => a.remove(), 1000);

    if (objectUrl) {
      const toRevoke = objectUrl;
      window.setTimeout(() => URL.revokeObjectURL(toRevoke), 60_000);
    }
  },

  downloadMany(files: ReadonlyArray<{ url: string; name: string }>, delayMs = 450): () => void {
    const valid = files.filter(f => Boolean(f.url && f.url.trim()));
    const timers: number[] = [];
    valid.forEach((f, idx) => {
      if (idx === 0) {
        this.download(f.url, f.name);
      } else {
        const timer = window.setTimeout(() => {
          this.download(f.url, f.name);
        }, idx * delayMs);
        timers.push(timer);
      }
    });
    return () => {
      timers.forEach(timer => window.clearTimeout(timer));
    };
  }
};

export const Notify = {
  async send(email: string, title: string, message: string, link = ''): Promise<void> {
    try {
      await API.create('notifications', {
        user_email: String(email || '').toLowerCase(),
        title,
        message,
        link,
        read: false,
        created_ts: Date.now()
      });
    } catch (e) {
      console.error('Notification non envoyée', e);
    }
  },

  async listFor(email: string): Promise<NotificationItem[]> {
    try {
      const clean = String(email || '').trim().toLowerCase();
      if (!clean) return [];
      const res = await API.list<NotificationItem>('notifications', { user_email: clean, limit: 500 });
      return (res.data || [])
        .filter(n => !n.deleted && (n.user_email || '').toLowerCase() === clean)
        .sort((a, b) => (b.created_ts || 0) - (a.created_ts || 0));
    } catch {
      return [];
    }
  },

  async markRead(id: string): Promise<void> {
    try {
      await API.update('notifications', id, { read: true });
    } catch {
      // ignore
    }
  }
};

export async function getMaxDownloads(): Promise<number> {
  try {
    const res = await API.list<SettingItem>('settings', { key: 'max_downloads', limit: 50 });
    const s = (res.data || []).find(x => x.key === 'max_downloads' && !x.deleted);
    const n = parseInt(s?.value || '', 10);
    return Number.isFinite(n) && n > 0 ? n : 3;
  } catch {
    return 3;
  }
}

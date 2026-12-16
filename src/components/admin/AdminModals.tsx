import React, { useEffect, useRef, useState } from 'react';
import { API, fmtPrice, slugify } from '../../lib/api';
import { Auth, notifyMailEvent } from '../../lib/auth';
import {
  CUSTOM_ORDER_STATUS_OPTIONS,
  getCustomOrderStatusMeta,
  parseCustomOrderMeta,
  SCHEMA_VERSION,
  serializeCustomOrderInstructions
} from '../../lib/customConfig';
import { FileKit, Notify } from '../../lib/files';
import { estimateReadingStats, htmlToMarkdown } from '../../lib/markdown';
import { getClientDownloadCount } from '../../lib/metrics';
import { MarkdownRenderer } from '../MarkdownRenderer';
import type {
  AdminLog,
  BlogPost,
  Category,
  CustomOrder,
  Message,
  MessageReply,
  Order,
  OrderFile,
  Product,
  ProductFile,
  Testimonial,
  User
} from '../../types';

const PRODUCT_TYPES = [
  'Exposé',
  'Mini mémoire',
  'Mémoire',
  'CV',
  'Rapport de stage',
  'Contrat',
  'Facture',
  'Devis',
  'Attestation',
  'Business plan',
  'Présentation',
  'Projet',
  'Autre'
];

const PRODUCT_LEVELS = ['Scolaire', 'Licence', 'Master', 'Doctorat', 'Professionnel', 'Tous niveaux'];
const SCHOOL_CLASSES = ['6ème', '5ème', '4ème', '3ème', 'Seconde', 'Première', 'Terminale'];
const FORMAT_OPTIONS = ['PDF', 'Word', 'Excel', 'PowerPoint', 'OpenDocument', 'RTF', 'TXT', 'ZIP', 'RAR'];

export interface EditableProductFile {
  id?: string;
  title: string;
  description: string;
  file_name: string;
  file_ext: string;
  file_size: number;
  file_data: string;
  cover_image?: string;
  sort_order: number;
  _new?: boolean;
  _deleted?: boolean;
}

/* ================= MODAL PRODUIT ================= */
export function ProductModal({
  open,
  product,
  categories,
  productFiles,
  onClose,
  onSaved,
  onDelete,
  toast,
  logAction
}: {
  open: boolean;
  product: Product | null;
  categories: Category[];
  productFiles: ProductFile[];
  onClose: () => void;
  onSaved: (saved: Product, isNew: boolean, updatedFiles: ProductFile[]) => void;
  onDelete?: (product: Product) => void;
  toast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  logAction: (action: string, target?: string, details?: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [shortDesc, setShortDesc] = useState('');
  const [type, setType] = useState('Exposé');
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [featured, setFeatured] = useState<'oui' | 'non'>('non');
  const [price, setPrice] = useState('5000');
  const [promoPrice, setPromoPrice] = useState('0');
  const [pages, setPages] = useState('10');
  const [level, setLevel] = useState('Tous niveaux');
  const [schoolClass, setSchoolClass] = useState('6ème');
  const [status, setStatus] = useState<'publié' | 'brouillon' | 'désactivé'>('publié');
  const [author, setAuthor] = useState('');
  const [isFree, setIsFree] = useState<'oui' | 'non'>('non');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageData, setImageData] = useState('');
  const [imageThumb, setImageThumb] = useState('');
  const [imageBroken, setImageBroken] = useState(false);
  const [gallery, setGallery] = useState<string[]>([]);
  const [formats, setFormats] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [advantages, setAdvantages] = useState('');
  const [extraInfo, setExtraInfo] = useState('');
  const [files, setFiles] = useState<EditableProductFile[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [imgDrag, setImgDrag] = useState(false);
  const [galDrag, setGalDrag] = useState(false);
  const [pffTitle, setPffTitle] = useState('');
  const [pffDesc, setPffDesc] = useState('');
  const [pffFile, setPffFile] = useState<File | null>(null);
  const [pffCover, setPffCover] = useState<File | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const imgFileRef = useRef<HTMLInputElement>(null);
  const galFileRef = useRef<HTMLInputElement>(null);
  const pffFileRef = useRef<HTMLInputElement>(null);
  const pffCoverRef = useRef<HTMLInputElement>(null);
  const initializedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = null;
      return;
    }
    const nextKey = product?.id || '__new__';
    if (initializedKeyRef.current === nextKey) return;
    initializedKeyRef.current = nextKey;

    setTitle(product ? product.title : '');
    setShortDesc(product ? product.short_description || '' : '');
    setType(product ? product.type : 'Exposé');
    setCategory(product ? product.category : categories[0]?.slug || '');
    setSubcategory(product ? product.subcategory || '' : '');
    setFeatured(product?.featured ? 'oui' : 'non');
    setPrice(String(product ? product.price : 5000));
    setPromoPrice(String(product?.promo_price || 0));
    setPages(String(product ? product.pages : 10));
    setLevel(product ? product.level : 'Tous niveaux');
    setSchoolClass(product?.school_class || '6ème');
    setStatus(product ? product.status : 'publié');
    setAuthor(product?.author || '');
    setIsFree(product?.is_free ? 'oui' : 'non');

    const existingImg = product?.image_url || '';
    if (existingImg.startsWith('data:') || existingImg.startsWith('/uploads/')) {
      setImageData(existingImg);
      setImageThumb(product?.image_thumb || '');
      setImageUrlInput('');
    } else {
      setImageData('');
      setImageThumb('');
      setImageUrlInput(existingImg);
    }
    setImageBroken(false);

    setGallery(Array.isArray(product?.gallery) ? [...product.gallery] : []);
    setFormats(Array.isArray(product?.formats) ? [...product.formats] : []);
    setDescription(product ? String(product.description || '').replace(/<[^>]+>/g, '') : '');
    setAdvantages(Array.isArray(product?.advantages) ? product.advantages.join('\n') : '');
    setExtraInfo(product ? String(product.extra_info || '').replace(/<[^>]+>/g, '') : '');

    if (product) {
      setFiles(
        productFiles
          .filter(f => f.product_id === product.id)
          .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
          .map(f => ({
            id: f.id,
            title: f.title,
            description: f.description || '',
            file_name: f.file_name,
            file_ext: f.file_ext,
            file_size: f.file_size,
            file_data: f.file_data,
            cover_image: f.cover_image || '',
            sort_order: f.sort_order
          }))
      );
    } else {
      setFiles([]);
    }

    setPffTitle('');
    setPffDesc('');
    setPffFile(null);
    setPffCover(null);
    setSaving(false);
    setUploadingMedia(false);
    setUploadingFile(false);
  }, [open, product, categories, productFiles]);

  useEffect(() => {
    if (open && !product && !category && categories[0]?.slug) {
      setCategory(categories[0].slug);
    }
  }, [open, product, category, categories]);

  if (!open) return null;

  const previewSrc =
    imageData || (/^(https?:\/\/|\/uploads\/)/.test(imageUrlInput.trim()) && !imageBroken ? imageUrlInput.trim() : '');

  const toJpgName = (name: string) => `${name.replace(/\.[^.]+$/, '') || 'image'}.jpg`;

  const handleProductImage = async (file: File) => {
    const check = FileKit.validateImage(file);
    if (!check.ok) {
      toast(check.error || 'Image invalide.', 'error');
      return;
    }
    setUploadingMedia(true);
    try {
      toast("Enregistrement de l'image dans uploads…", 'info');
      let mainUrl = '';
      let thumbUrl = '';
      if (check.ext === 'svg') {
        const up = await FileKit.uploadFile(file, 'products/images', file.name);
        mainUrl = up.url;
        thumbUrl = up.url;
      } else {
        const [data, thumb] = await Promise.all([
          FileKit.compressImage(file, { maxW: 1200, maxH: 900, quality: 0.82 }),
          FileKit.makeThumbnail(file)
        ]);
        const jpgName = toJpgName(file.name);
        const [mainUp, thumbUp] = await Promise.all([
          FileKit.uploadDataUrl(data, 'products/images', jpgName),
          FileKit.uploadDataUrl(thumb, 'products/thumbs', `thumb-${jpgName}`)
        ]);
        mainUrl = mainUp.url;
        thumbUrl = thumbUp.url;
      }
      setImageData(mainUrl);
      setImageThumb(thumbUrl);
      setImageUrlInput('');
      setImageBroken(false);
      toast('Image optimisée et enregistrée dans uploads.');
    } catch (err: any) {
      toast(err?.message || "Erreur d'enregistrement de l'image.", 'error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const addGalleryImages = async (fileList: FileList) => {
    const added: string[] = [];
    setUploadingMedia(true);
    try {
      for (const file of Array.from(fileList)) {
        const check = FileKit.validateImage(file);
        if (!check.ok) {
          toast(check.error || 'Image invalide.', 'error');
          continue;
        }
        try {
          if (check.ext === 'svg') {
            const up = await FileKit.uploadFile(file, 'products/gallery', file.name);
            added.push(up.url);
          } else {
            const data = await FileKit.compressImage(file, { maxW: 1200, maxH: 900, quality: 0.8 });
            const up = await FileKit.uploadDataUrl(data, 'products/gallery', toJpgName(file.name));
            added.push(up.url);
          }
        } catch (err: any) {
          toast(err?.message || `Erreur d'envoi de « ${file.name} ».`, 'error');
        }
      }
      if (added.length) {
        setGallery(prev => [...prev, ...added]);
        toast(`${added.length} image(s) ajoutée(s) dans uploads.`);
      }
    } finally {
      setUploadingMedia(false);
    }
  };

  const uploadProductFileDraft = async (
    docFile: File,
    coverFile: File | null,
    rawTitle: string,
    rawDesc: string,
    sortOrder: number
  ): Promise<EditableProductFile> => {
    const check = FileKit.validateDoc(docFile);
    if (!check.ok) {
      throw new Error(check.error || 'Fichier invalide.');
    }
    const uploadedDoc = await FileKit.uploadFile(docFile, 'products/files', docFile.name);
    let coverUrl = '';
    if (coverFile) {
      const cv = FileKit.validateImage(coverFile);
      if (cv.ok) {
        if (cv.ext === 'svg') {
          const upCover = await FileKit.uploadFile(coverFile, 'products/covers', coverFile.name);
          coverUrl = upCover.url;
        } else {
          const coverData = await FileKit.compressImage(coverFile, { maxW: 480, maxH: 360, quality: 0.75 });
          const upCover = await FileKit.uploadDataUrl(coverData, 'products/covers', toJpgName(coverFile.name));
          coverUrl = upCover.url;
        }
      }
    }
    const cleanFileName = docFile.name.replace(/\.[^.]+$/, '') || 'Document';
    return {
      title: rawTitle.trim() || title.trim() || cleanFileName,
      description: rawDesc.trim(),
      file_name: docFile.name,
      file_ext: check.ext || uploadedDoc.ext || '',
      file_size: docFile.size,
      file_data: uploadedDoc.url,
      cover_image: coverUrl,
      sort_order: sortOrder,
      _new: true
    };
  };

  const addProductFile = async () => {
    if (!pffFile) {
      toast('Sélectionnez le fichier de la fiche.', 'error');
      return;
    }
    setUploadingFile(true);
    try {
      const draft = await uploadProductFileDraft(
        pffFile,
        pffCover,
        pffTitle,
        pffDesc,
        files.filter(f => !f._deleted).length + 1
      );
      setFiles(prev => [...prev, draft]);
      setPffTitle('');
      setPffDesc('');
      setPffFile(null);
      setPffCover(null);
      if (pffFileRef.current) pffFileRef.current.value = '';
      if (pffCoverRef.current) pffCoverRef.current.value = '';
      toast('Fiche enregistrée dans uploads — liée au produit lors de la sauvegarde.');
    } catch (err: any) {
      toast(err?.message || "Erreur d'envoi du fichier vers uploads.", 'error');
    } finally {
      setUploadingFile(false);
    }
  };

  const activeFiles = files.filter(f => !f._deleted);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast('Le nom du produit est obligatoire.', 'error');
      return;
    }
    const numPrice = parseInt(price, 10) || 0;
    const numPromo = parseInt(promoPrice, 10) || 0;
    if (numPromo > 0 && numPromo >= numPrice) {
      toast('Le prix promotionnel doit être inférieur au prix fixe.', 'error');
      return;
    }

    const effectiveCategory = category || categories[0]?.slug || 'autres';
    const payload: Record<string, any> = {
      title: title.trim(),
      short_description: shortDesc.trim(),
      type,
      category: effectiveCategory,
      subcategory: subcategory.trim(),
      price: numPrice,
      promo_price: numPromo,
      pages: parseInt(pages, 10) || 10,
      level,
      school_class: level === 'Scolaire' ? schoolClass : '',
      status,
      featured: featured === 'oui',
      author: author.trim(),
      is_free: isFree === 'oui',
      image_url: imageData || imageUrlInput.trim(),
      image_thumb: imageThumb || '',
      gallery: [...gallery],
      formats: [...formats],
      description: description.trim(),
      advantages: advantages
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean),
      extra_info: extraInfo.trim()
    };
    if (formats.length) payload.format = formats.join(' + ');

    setSaving(true);
    try {
      const filesToPersist = [...activeFiles];
      if (pffFile) {
        const pendingDraft = await uploadProductFileDraft(
          pffFile,
          pffCover,
          pffTitle,
          pffDesc,
          filesToPersist.length + 1
        );
        filesToPersist.push(pendingDraft);
        setFiles(prev => [...prev, pendingDraft]);
        setPffTitle('');
        setPffDesc('');
        setPffFile(null);
        setPffCover(null);
        if (pffFileRef.current) pffFileRef.current.value = '';
        if (pffCoverRef.current) pffCoverRef.current.value = '';
      }

      let savedProd: Product;
      const isNew = !product?.id;
      if (product?.id) {
        savedProd = await API.update<Product>('products', product.id, payload);
        toast('Produit mis à jour.');
        logAction('Modification produit', product.id, payload.title);
      } else {
        const cat = categories.find(c => c.slug === effectiveCategory);
        savedProd = await API.create<Product>('products', {
          ...payload,
          language: 'Français',
          rating: 0,
          reviews_count: 0,
          downloads: 0,
          icon: cat ? cat.icon : 'fa-file',
          color: cat ? cat.color : 'indigo',
          tags: []
        });
        toast('Produit créé.');
        logAction('Création produit', savedProd.id, payload.title);
      }

      // Persist product_files
      const nextAllFiles = [...productFiles];
      for (let i = 0; i < filesToPersist.length; i++) {
        const f = filesToPersist[i];
        const order = i + 1;
        if (f._new) {
          const row = await API.create<ProductFile>('product_files', {
            product_id: savedProd.id,
            title: f.title,
            description: f.description || '',
            file_name: f.file_name,
            file_ext: f.file_ext,
            file_size: f.file_size,
            file_data: f.file_data,
            cover_image: f.cover_image || '',
            sort_order: order
          });
          nextAllFiles.push(row);
        } else if (f.id && f.sort_order !== order) {
          await API.update('product_files', f.id, { sort_order: order });
          const idx = nextAllFiles.findIndex(x => x.id === f.id);
          if (idx >= 0) nextAllFiles[idx] = { ...nextAllFiles[idx], sort_order: order };
        }
      }
      for (const f of files.filter(x => x._deleted && x.id)) {
        await API.remove('product_files', f.id!);
        const idx = nextAllFiles.findIndex(x => x.id === f.id);
        if (idx >= 0) nextAllFiles.splice(idx, 1);
      }

      onSaved(savedProd, isNew, nextAllFiles);
      onClose();
    } catch (err: any) {
      console.error(err);
      toast(err?.message || "Erreur lors de l'enregistrement.", 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop open"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal">
        <div className="modal-head">
          <h3>{product ? 'Modifier le produit' : 'Nouveau produit'}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="pf-title">
              Nom du produit *
            </label>
            <input className="form-input" id="pf-title" required value={title} onChange={e => setTitle(e.target.value)} />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="pf-short-desc">
              Description courte
            </label>
            <input
              className="form-input"
              id="pf-short-desc"
              maxLength={160}
              placeholder="Résumé en une phrase (affiché dans les listes)"
              value={shortDesc}
              onChange={e => setShortDesc(e.target.value)}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="pf-type">
                Type
              </label>
              <select className="form-select" id="pf-type" value={type} onChange={e => setType(e.target.value)}>
                {PRODUCT_TYPES.map(t => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="pf-category">
                Catégorie
              </label>
              <select className="form-select" id="pf-category" value={category} onChange={e => setCategory(e.target.value)}>
                {categories.map(c => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="pf-subcategory">
                Sous-catégorie (facultatif)
              </label>
              <input
                className="form-input"
                id="pf-subcategory"
                placeholder="Ex : Droit des affaires, Marketing digital…"
                value={subcategory}
                onChange={e => setSubcategory(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="pf-featured">
                Produit vedette ?
              </label>
              <select
                className="form-select"
                id="pf-featured"
                value={featured}
                onChange={e => setFeatured(e.target.value as 'oui' | 'non')}
              >
                <option value="non">Non</option>
                <option value="oui">Oui — mis en avant</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="pf-price">
                Prix fixe (FCFA) *
              </label>
              <input
                className="form-input"
                type="number"
                id="pf-price"
                min={0}
                step={1}
                required
                value={price}
                onChange={e => setPrice(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="pf-promo">
                Prix promotionnel (0 = pas de promo)
              </label>
              <input
                className="form-input"
                type="number"
                id="pf-promo"
                min={0}
                step={1}
                value={promoPrice}
                onChange={e => setPromoPrice(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="pf-pages">
                Pages
              </label>
              <input
                className="form-input"
                type="number"
                id="pf-pages"
                min={1}
                value={pages}
                onChange={e => setPages(e.target.value)}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="pf-level">
                Niveau
              </label>
              <select className="form-select" id="pf-level" value={level} onChange={e => setLevel(e.target.value)}>
                {PRODUCT_LEVELS.map(l => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </div>
            {level === 'Scolaire' && (
              <div className="form-group">
                <label className="form-label" htmlFor="pf-class">
                  Classe
                </label>
                <select
                  className="form-select"
                  id="pf-class"
                  value={schoolClass}
                  onChange={e => setSchoolClass(e.target.value)}
                >
                  {SCHOOL_CLASSES.map(sc => (
                    <option key={sc}>{sc}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="form-group">
              <label className="form-label" htmlFor="pf-status">
                Statut
              </label>
              <select
                className="form-select"
                id="pf-status"
                value={status}
                onChange={e => setStatus(e.target.value as 'publié' | 'brouillon' | 'désactivé')}
              >
                <option value="publié">Publié</option>
                <option value="brouillon">Brouillon</option>
                <option value="désactivé">Désactivé</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="pf-author">
                Auteur
              </label>
              <input
                className="form-input"
                id="pf-author"
                placeholder="Nom de l'auteur / rédacteur"
                value={author}
                onChange={e => setAuthor(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="pf-free">
                Document gratuit ?
              </label>
              <select
                className="form-select"
                id="pf-free"
                value={isFree}
                onChange={e => setIsFree(e.target.value as 'oui' | 'non')}
              >
                <option value="non">Non — payant (achat requis)</option>
                <option value="oui">Oui — téléchargement direct</option>
              </select>
            </div>
          </div>

          {/* Image principale */}
          <div className="form-group">
            <label className="form-label">Image principale du produit</label>
            <div
              className={`upload-zone ${imgDrag ? 'dragover' : ''}`}
              tabIndex={0}
              role="button"
              aria-label="Téléverser une image"
              style={{ padding: 20 }}
              onClick={() => imgFileRef.current?.click()}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  imgFileRef.current?.click();
                }
              }}
              onDragOver={e => {
                e.preventDefault();
                setImgDrag(true);
              }}
              onDragLeave={e => {
                e.preventDefault();
                setImgDrag(false);
              }}
              onDrop={e => {
                e.preventDefault();
                setImgDrag(false);
                if (e.dataTransfer.files.length) handleProductImage(e.dataTransfer.files[0]);
              }}
            >
              <i className="fa-regular fa-image" style={{ fontSize: '1.6rem', display: 'block', marginBottom: 8 }} />
              Glissez une image ici ou <b style={{ color: 'var(--primary)' }}>cliquez pour parcourir</b>
              <br />
              <small>JPG, JPEG, PNG, WEBP, SVG — compression &amp; miniature automatiques</small>
              <input
                ref={imgFileRef}
                type="file"
                hidden
                accept=".jpg,.jpeg,.png,.webp,.svg,image/jpeg,image/png,image/webp,image/svg+xml"
                onChange={e => {
                  if (e.target.files?.length) handleProductImage(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </div>
            <div className="form-group" style={{ margin: '10px 0 0' }}>
              <input
                className="form-input"
                type="text"
                placeholder="… ou collez une URL d'image (https:// ou /uploads/…)"
                value={imageUrlInput}
                onChange={e => {
                  setImageData('');
                  setImageThumb('');
                  setImageBroken(false);
                  setImageUrlInput(e.target.value);
                }}
              />
            </div>
            {previewSrc && (
              <div style={{ marginTop: 10 }}>
                <img
                  src={previewSrc}
                  alt="Aperçu de l'image du produit"
                  loading="lazy"
                  decoding="async"
                  onError={() => setImageBroken(true)}
                  style={{ maxWidth: '100%', maxHeight: 160, borderRadius: 10, border: '1px solid var(--border)' }}
                />
                <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => imgFileRef.current?.click()}>
                    <i className="fa-solid fa-rotate" /> Remplacer
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ color: '#ef4444' }}
                    onClick={() => {
                      setImageData('');
                      setImageThumb('');
                      setImageUrlInput('');
                      toast('Image supprimée.', 'info');
                    }}
                  >
                    <i className="fa-regular fa-trash-can" /> Supprimer
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Galerie multi-images */}
          <div className="form-group">
            <label className="form-label">Galerie d&apos;images (facultatif — plusieurs images)</label>
            <div
              className={`upload-zone ${galDrag ? 'dragover' : ''}`}
              tabIndex={0}
              role="button"
              aria-label="Ajouter des images à la galerie"
              style={{ padding: 14 }}
              onClick={() => galFileRef.current?.click()}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  galFileRef.current?.click();
                }
              }}
              onDragOver={e => {
                e.preventDefault();
                setGalDrag(true);
              }}
              onDragLeave={e => {
                e.preventDefault();
                setGalDrag(false);
              }}
              onDrop={e => {
                e.preventDefault();
                setGalDrag(false);
                if (e.dataTransfer.files.length) addGalleryImages(e.dataTransfer.files);
              }}
            >
              <i className="fa-regular fa-images" /> Ajouter des images à la galerie (sélection multiple)
              <input
                ref={galFileRef}
                type="file"
                hidden
                multiple
                accept=".jpg,.jpeg,.png,.webp,.svg,image/jpeg,image/png,image/webp,image/svg+xml"
                onChange={e => {
                  if (e.target.files?.length) addGalleryImages(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
            {gallery.length > 0 && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
                {gallery.map((src, i) => (
                  <div key={i} style={{ position: 'relative', width: 92 }}>
                    <img
                      src={src}
                      alt={`Image ${i + 1} de la galerie`}
                      loading="lazy"
                      decoding="async"
                      style={{
                        width: 92,
                        height: 66,
                        objectFit: 'cover',
                        borderRadius: 8,
                        border: '1px solid var(--border)'
                      }}
                    />
                    <div style={{ display: 'flex', gap: 2, justifyContent: 'center', marginTop: 3 }}>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24, fontSize: '.7rem' }}
                        title="Monter"
                        disabled={i === 0}
                        onClick={() =>
                          setGallery(prev => {
                            const next = [...prev];
                            [next[i - 1], next[i]] = [next[i], next[i - 1]];
                            return next;
                          })
                        }
                      >
                        <i className="fa-solid fa-chevron-up" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24, fontSize: '.7rem' }}
                        title="Descendre"
                        disabled={i === gallery.length - 1}
                        onClick={() =>
                          setGallery(prev => {
                            const next = [...prev];
                            [next[i], next[i + 1]] = [next[i + 1], next[i]];
                            return next;
                          })
                        }
                      >
                        <i className="fa-solid fa-chevron-down" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24, fontSize: '.7rem', color: '#f59e0b' }}
                        title="Définir comme image principale"
                        onClick={() => {
                          const chosen = gallery[i];
                          setGallery(prev => {
                            const next = [...prev];
                            if (imageData) next.splice(i, 1, imageData);
                            else next.splice(i, 1);
                            return next;
                          });
                          setImageData(chosen);
                          setImageThumb('');
                          setImageUrlInput('');
                          setImageBroken(false);
                          toast('Image principale mise à jour.');
                        }}
                      >
                        <i className="fa-solid fa-star" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24, fontSize: '.7rem', color: '#ef4444' }}
                        title="Supprimer"
                        onClick={() => setGallery(prev => prev.filter((_, idx) => idx !== i))}
                      >
                        <i className="fa-solid fa-xmark" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="form-hint">▲/▼ pour réorganiser · ★ pour définir comme image principale · ✕ pour supprimer</p>
          </div>

          {/* Fiches / documents du produit */}
          <div className="form-group">
            <label className="form-label">Fiches / Documents du produit</label>
            <p className="form-hint" style={{ marginTop: 0 }}>
              Les fichiers réellement livrés au client après achat (PDF, Word, Excel, PowerPoint, ZIP…). Un produit peut
              contenir plusieurs fiches.
            </p>
            <div style={{ marginBottom: 10 }}>
              {activeFiles.length ? (
                activeFiles.map((f, i) => (
                  <div
                    key={f.id || `new-${i}`}
                    draggable
                    onDragStart={() => setDragIdx(i)}
                    onDragEnd={() => setDragIdx(null)}
                    onDragOver={e => e.preventDefault()}
                    onDrop={e => {
                      e.preventDefault();
                      if (dragIdx === null || dragIdx === i) return;
                      const moved = activeFiles[dragIdx];
                      const arr = [...activeFiles];
                      arr.splice(arr.indexOf(moved), 1);
                      arr.splice(i, 0, moved);
                      setFiles([...arr, ...files.filter(x => x._deleted)]);
                      setDragIdx(null);
                    }}
                    style={{
                      display: 'flex',
                      gap: 10,
                      alignItems: 'center',
                      padding: '8px 10px',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      marginBottom: 6,
                      fontSize: '.87rem',
                      opacity: dragIdx === i ? 0.4 : 1
                    }}
                  >
                    <i className="fa-solid fa-grip-vertical" style={{ color: 'var(--text-muted)', cursor: 'grab' }} title="Glisser pour réorganiser" />
                    {f.cover_image ? (
                      <img src={f.cover_image} alt="" loading="lazy" decoding="async" style={{ width: 36, height: 28, objectFit: 'cover', borderRadius: 5 }} />
                    ) : (
                      <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} style={{ color: 'var(--primary)' }} />
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b>{f.title}</b>
                      <small style={{ color: 'var(--text-muted)', display: 'block' }}>
                        {f.file_name} · {FileKit.fmtSize(f.file_size || 0)}
                        {f.description ? ` · ${f.description.slice(0, 36)}` : ''}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28 }}
                      title="Monter"
                      disabled={i === 0}
                      onClick={() => {
                        const arr = [...activeFiles];
                        [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
                        setFiles([...arr, ...files.filter(x => x._deleted)]);
                      }}
                    >
                      <i className="fa-solid fa-chevron-up" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28 }}
                      title="Descendre"
                      disabled={i === activeFiles.length - 1}
                      onClick={() => {
                        const arr = [...activeFiles];
                        [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
                        setFiles([...arr, ...files.filter(x => x._deleted)]);
                      }}
                    >
                      <i className="fa-solid fa-chevron-down" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28, color: '#ef4444' }}
                      title="Supprimer"
                      onClick={() => {
                        setFiles(prev => {
                          if (f.id) return prev.map(x => (x === f ? { ...x, _deleted: true } : x));
                          return prev.filter(x => x !== f);
                        });
                      }}
                    >
                      <i className="fa-regular fa-trash-can" />
                    </button>
                  </div>
                ))
              ) : (
                <p style={{ fontSize: '.85rem', color: 'var(--text-muted)', margin: '0 0 6px' }}>
                  Aucune fiche pour le moment.
                </p>
              )}
            </div>

            <div style={{ border: '1px dashed var(--border)', borderRadius: 10, padding: 14 }}>
              <div className="form-row">
                <div className="form-group" style={{ marginBottom: 8 }}>
                  <input
                    className="form-input"
                    placeholder="Titre de la fiche *"
                    style={{ fontSize: '.9rem' }}
                    value={pffTitle}
                    onChange={e => setPffTitle(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 8 }}>
                  <input
                    className="form-input"
                    placeholder="Description (facultatif)"
                    style={{ fontSize: '.9rem' }}
                    value={pffDesc}
                    onChange={e => setPffDesc(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                  <i className="fa-solid fa-paperclip" />{' '}
                  <span>{pffFile ? pffFile.name.slice(0, 28) : 'Choisir le fichier *'}</span>
                  <input
                    ref={pffFileRef}
                    type="file"
                    hidden
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.rtf,.txt,.zip,.rar"
                    onChange={e => setPffFile(e.target.files?.[0] || null)}
                  />
                </label>
                <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                  <i className="fa-regular fa-image" />{' '}
                  <span>{pffCover ? pffCover.name.slice(0, 22) : 'Couverture (facultatif)'}</span>
                  <input
                    ref={pffCoverRef}
                    type="file"
                    hidden
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    onChange={e => setPffCover(e.target.files?.[0] || null)}
                  />
                </label>
                <button type="button" className="btn btn-primary btn-sm" onClick={addProductFile} disabled={uploadingFile}>
                  <i className={`fa-solid ${uploadingFile ? 'fa-spinner fa-spin' : 'fa-plus'}`} />{' '}
                  {uploadingFile ? 'Envoi…' : 'Ajouter la fiche'}
                </button>
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Formats disponibles (livrés au client)</label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {FORMAT_OPTIONS.map(fmt => (
                <label
                  key={fmt}
                  className="filter-check"
                  style={{ padding: '4px 10px', border: '1px solid var(--border)', borderRadius: 8 }}
                >
                  <input
                    type="checkbox"
                    checked={formats.includes(fmt)}
                    onChange={e =>
                      setFormats(prev => (e.target.checked ? [...prev, fmt] : prev.filter(x => x !== fmt)))
                    }
                  />{' '}
                  {fmt}
                </label>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="pf-description">
              Description complète
            </label>
            <textarea
              className="form-textarea"
              id="pf-description"
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="pf-advantages">
              Avantages (un par ligne)
            </label>
            <textarea
              className="form-textarea"
              id="pf-advantages"
              style={{ minHeight: 70 }}
              placeholder={"Prêt à l'emploi immédiatement\nMise en page professionnelle\nSources vérifiées"}
              value={advantages}
              onChange={e => setAdvantages(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="pf-extra">
              Informations complémentaires (facultatif)
            </label>
            <textarea
              className="form-textarea"
              id="pf-extra"
              style={{ minHeight: 60 }}
              placeholder="Conditions d'utilisation, mises à jour incluses…"
              value={extraInfo}
              onChange={e => setExtraInfo(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            {product && onDelete && (
              <button
                type="button"
                className="btn btn-outline"
                disabled={saving}
                style={{ color: '#ef4444', borderColor: '#fecaca' }}
                onClick={() => {
                  onClose();
                  onDelete(product);
                }}
              >
                <i className="fa-regular fa-trash-can" /> Supprimer
              </button>
            )}
            <button
              type="submit"
              className="btn btn-primary"
              style={{ flex: 1 }}
              disabled={saving || uploadingMedia || uploadingFile}
            >
              <i className={`fa-regular ${saving ? 'fa-hourglass-half' : 'fa-floppy-disk'}`} />{' '}
              {saving ? 'Enregistrement…' : uploadingMedia || uploadingFile ? 'Téléversement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ================= MODAL LIVRAISON DOCUMENT FINAL ================= */
export function DeliveryModal({
  order,
  orderFiles,
  onClose,
  onOrderFilesChange,
  onOrderStatusUpdated,
  toast,
  logAction
}: {
  order: CustomOrder | null;
  orderFiles: OrderFile[];
  onClose: () => void;
  onOrderFilesChange: (next: OrderFile[]) => void;
  onOrderStatusUpdated: (orderId: string, status: string) => void;
  toast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  logAction: (action: string, target?: string, details?: string) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteFileId, setConfirmDeleteFileId] = useState<string | null>(null);
  const replaceIdRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!order) return null;

  const all = orderFiles
    .filter(f => f.order_id === order.id && f.order_kind !== 'custom_ref')
    .sort((a, b) => (b.uploaded_at || 0) - (a.uploaded_at || 0));
  const current = all.filter(f => f.is_current);
  const history = all.filter(f => !f.is_current);

  const handleFiles = async (fileList: FileList) => {
    const files = Array.from(fileList);
    const replacing = replaceIdRef.current;
    replaceIdRef.current = null;
    const hadFiles = current.length > 0;
    const session = Auth.session();
    let uploaded = 0;
    let nextOrderFiles = [...orderFiles];

    setUploading(true);
    try {
      for (const file of files) {
        const check = FileKit.validateDoc(file);
        if (!check.ok) {
          toast(check.error || 'Fichier invalide.', 'error');
          continue;
        }
        try {
          const uploadedDoc = await FileKit.uploadFile(file, 'orders/files', file.name);
          let version = 1;
          if (replacing) {
            const old = nextOrderFiles.find(x => x.id === replacing);
            if (old) {
              version = (old.version || 1) + 1;
              await API.update('order_files', old.id, { is_current: false });
              nextOrderFiles = nextOrderFiles.map(x => (x.id === old.id ? { ...x, is_current: false } : x));
            }
          } else {
            const same = nextOrderFiles.filter(
              x => x.order_id === order.id && x.order_kind !== 'custom_ref' && x.is_current && x.file_name === file.name
            );
            for (const s of same) {
              version = Math.max(version, (s.version || 1) + 1);
              await API.update('order_files', s.id, { is_current: false });
              nextOrderFiles = nextOrderFiles.map(x => (x.id === s.id ? { ...x, is_current: false } : x));
            }
          }

          const row = await API.create<OrderFile>('order_files', {
            order_id: order.id,
            order_kind: 'custom',
            file_name: file.name,
            file_ext: check.ext || uploadedDoc.ext || '',
            file_size: file.size,
            file_data: uploadedDoc.url,
            version,
            is_current: true,
            downloads_used: 0,
            uploaded_by: session?.email || 'admin',
            uploaded_at: Date.now()
          });
          nextOrderFiles.push(row);
          uploaded++;
          if (replacing) break;
        } catch (err: any) {
          console.error(err);
          toast(err?.message || `Erreur lors du téléversement de « ${file.name} ».`, 'error');
        }
      }
    } finally {
      setUploading(false);
    }

    if (!uploaded) return;
    onOrderFilesChange(nextOrderFiles);
    logAction('Livraison document', order.id, `${order.order_number} (${uploaded} fichier(s))`);
    toast(`${uploaded} fichier(s) déposé(s).`);

    if (!hadFiles || order.status !== 'terminée') {
      try {
        const nextHistory = Array.isArray(order.status_history) ? [...order.status_history] : [];
        if (order.status !== 'terminée') {
          nextHistory.push({
            status: 'terminée',
            at: Date.now(),
            by: session?.email || 'admin'
          });
        }
        await API.update('custom_orders', order.id, {
          status: 'terminée',
          ...(nextHistory.length > 0 ? { status_history: nextHistory } : {})
        });
        onOrderStatusUpdated(order.id, 'terminée');
        toast('Statut de la commande → terminée.');
      } catch {
        toast('Fichier déposé mais erreur de mise à jour du statut.', 'error');
      }
    }
    if (order.customer_email) {
      Notify.send(
        order.customer_email,
        'Votre document est prêt 🎉',
        `Le document final de votre commande ${order.order_number || ''} (${order.doc_type || 'document'}) est disponible dans votre espace personnel.`,
        '/espace-client'
      );
      void notifyMailEvent({
        eventType: 'delivery_ready',
        to: order.customer_email,
        name: order.customer_name,
        orderNumber: order.order_number,
        docType: order.doc_type,
        fileName: files[0]?.name || '',
      });
    }
  };

  const handleDelete = async (fileId: string, fileName?: string) => {
    try {
      await API.remove('order_files', fileId);
      onOrderFilesChange(orderFiles.filter(x => x.id !== fileId));
      setConfirmDeleteFileId(null);
      logAction('Suppression fichier livré', fileId, fileName || order.order_number);
      toast('Fichier supprimé.', 'info');
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de la suppression.', 'error');
    }
  };

  return (
    <div
      className="modal-backdrop open"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 640 }}>
        <div className="modal-head">
          <h3>Déposer le document final — {order.order_number}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <p style={{ fontSize: '.9rem', color: 'var(--text-muted)', marginTop: 0 }}>
          <b>{order.customer_name}</b> · {order.customer_email} · {order.doc_type}
          {order.subject ? (
            <>
              {' '}
              — <i>{order.subject.slice(0, 60)}</i>
            </>
          ) : null}
        </p>

        <div
          className={`upload-zone ${dragging ? 'dragging' : ''}`}
          tabIndex={0}
          role="button"
          aria-label="Téléverser les documents finaux"
          onClick={() => {
            if (uploading) return;
            replaceIdRef.current = null;
            fileInputRef.current?.click();
          }}
          onKeyDown={e => {
            if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
              e.preventDefault();
              replaceIdRef.current = null;
              fileInputRef.current?.click();
            }
          }}
          onDragOver={e => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={e => {
            e.preventDefault();
            setDragging(false);
          }}
          onDrop={e => {
            e.preventDefault();
            setDragging(false);
            if (!uploading && e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
          }}
        >
          <i
            className={`fa-solid ${uploading ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`}
            style={{ fontSize: '2rem', display: 'block', marginBottom: 10 }}
          />
          {uploading ? (
            <b>Téléversement vers uploads en cours…</b>
          ) : (
            <>
              Glissez le ou les fichiers ici ou <b style={{ color: 'var(--primary)' }}>cliquez pour parcourir</b>
            </>
          )}
          <br />
          <small>PDF, Word, Excel, PowerPoint, OpenDocument, RTF, TXT, ZIP, RAR — 10 Mo max par fichier</small>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.rtf,.txt,.zip,.rar"
            onChange={e => {
              if (e.target.files?.length) handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        <div style={{ marginTop: 16 }}>
          {current.length ? (
            <>
              <h4 style={{ margin: '0 0 10px', fontSize: '.92rem' }}>
                <i className="fa-solid fa-paperclip" /> Fichiers livrés ({current.length})
              </h4>
              {current.map(f => (
                <div
                  key={f.id}
                  className="review-item"
                  style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', padding: '10px 12px' }}
                >
                  <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} style={{ fontSize: '1.3rem', color: 'var(--primary)' }} />
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <b style={{ fontSize: '.9rem', wordBreak: 'break-all' }}>{f.file_name}</b>
                    <br />
                    <small style={{ color: 'var(--text-muted)' }}>
                      {FileKit.labelFor(f.file_ext)} · {FileKit.fmtSize(f.file_size || 0)} · v{f.version || 1} ·{' '}
                      {f.uploaded_at ? new Date(f.uploaded_at).toLocaleString('fr-FR') : ''} · {f.downloads_used || 0}{' '}
                      téléchargement(s) client
                    </small>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 34, height: 34 }}
                      title="Télécharger"
                      onClick={() => f.file_data && FileKit.download(f.file_data, f.file_name)}
                    >
                      <i className="fa-solid fa-download" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 34, height: 34 }}
                      title="Remplacer (nouvelle version)"
                      onClick={() => {
                        replaceIdRef.current = f.id;
                        fileInputRef.current?.click();
                      }}
                    >
                      <i className="fa-solid fa-rotate" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 34, height: 34, color: '#ef4444' }}
                      title="Supprimer"
                      onClick={() => setConfirmDeleteFileId(f.id)}
                    >
                      <i className="fa-regular fa-trash-can" />
                    </button>
                  </div>
                  {confirmDeleteFileId === f.id && (
                    <div
                      style={{
                        width: '100%',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        paddingTop: 8,
                        borderTop: '1px dashed var(--border)'
                      }}
                    >
                      <small style={{ color: '#ef4444' }}>Supprimer définitivement ce fichier ?</small>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmDeleteFileId(null)}>
                          Annuler
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ background: '#ef4444', borderColor: '#ef4444' }}
                          onClick={() => handleDelete(f.id, f.file_name)}
                        >
                          Confirmer
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </>
          ) : (
            <p style={{ fontSize: '.88rem', color: 'var(--text-muted)' }}>
              <i className="fa-regular fa-folder-open" /> Aucun fichier livré pour le moment.
            </p>
          )}
        </div>

        {history.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <details>
              <summary style={{ cursor: 'pointer', fontSize: '.85rem', color: 'var(--text-muted)' }}>
                <i className="fa-solid fa-clock-rotate-left" /> Historique des versions ({history.length})
              </summary>
              {history.map(f => (
                <div
                  key={f.id}
                  style={{
                    display: 'flex',
                    gap: 10,
                    alignItems: 'center',
                    padding: '6px 0',
                    fontSize: '.82rem',
                    color: 'var(--text-muted)',
                    borderBottom: '1px dashed var(--border)'
                  }}
                >
                  <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} />
                  <span style={{ flex: 1, wordBreak: 'break-all' }}>
                    {f.file_name} — v{f.version || 1} · {FileKit.fmtSize(f.file_size || 0)} ·{' '}
                    {f.uploaded_at ? new Date(f.uploaded_at).toLocaleString('fr-FR') : ''}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 30, height: 30 }}
                    title="Télécharger cette version"
                    onClick={() => f.file_data && FileKit.download(f.file_data, f.file_name)}
                  >
                    <i className="fa-solid fa-download" />
                  </button>
                </div>
              ))}
            </details>
          </div>
        )}

        <p
          style={{
            fontSize: '.78rem',
            color: 'var(--text-muted)',
            margin: '16px 0 0',
            borderTop: '1px solid var(--border)',
            paddingTop: 12
          }}
        >
          <i className="fa-solid fa-circle-info" /> Au premier dépôt : statut → <b>terminée</b>, notification envoyée au
          client et mise à disposition immédiate dans son espace personnel (téléchargements limités).
        </p>
      </div>
    </div>
  );
}

/* ================= MODAL CATÉGORIE ================= */
export function CategoryModal({
  open,
  category,
  existingCategories,
  productCount,
  onClose,
  onSaved,
  toast,
  logAction
}: {
  open: boolean;
  category: Category | null;
  existingCategories: Category[];
  productCount?: number;
  onClose: () => void;
  onSaved: (saved: Category, isNew: boolean) => void;
  toast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  logAction: (action: string, target?: string, details?: string) => void;
}) {
  const [name, setName] = useState('');
  const [group, setGroup] = useState<'Académique' | 'Professionnel' | 'Scolaire'>('Académique');
  const [icon, setIcon] = useState('fa-folder');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('indigo');
  const [active, setActive] = useState<'oui' | 'non'>('oui');
  const [promoEnabled, setPromoEnabled] = useState<'oui' | 'non'>('non');
  const [promoPrice, setPromoPrice] = useState('');
  const [saving, setSaving] = useState(false);
  const initializedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = null;
      return;
    }
    const nextKey = category?.id || '__new__';
    if (initializedKeyRef.current === nextKey) return;
    initializedKeyRef.current = nextKey;

    setName(category?.name || '');
    setGroup(category?.group || 'Académique');
    setIcon(category?.icon || 'fa-folder');
    setDescription(category?.description || '');
    setColor(category?.color || 'indigo');
    setActive(!category || category.active ? 'oui' : 'non');
    setPromoEnabled(category?.promo_enabled ? 'oui' : 'non');
    setPromoPrice(category?.promo_price && category.promo_price > 0 ? String(category.promo_price) : '');
    setSaving(false);
  }, [open, category]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast('Le nom est obligatoire.', 'error');
      return;
    }
    const isPromoOn = promoEnabled === 'oui';
    const parsedPromo = parseInt(promoPrice, 10) || 0;
    if (isPromoOn && parsedPromo <= 0) {
      toast('Veuillez saisir un prix promo supérieur à 0 FCFA.', 'error');
      return;
    }

    const data: Record<string, any> = {
      name: name.trim(),
      group,
      icon: icon.trim() || 'fa-folder',
      description: description.trim(),
      color,
      promo_enabled: isPromoOn,
      promo_price: isPromoOn ? parsedPromo : 0,
      active: active === 'oui'
    };
    setSaving(true);
    try {
      if (category?.id) {
        const updated = await API.update<Category>('categories', category.id, data);
        logAction(
          'Modification catégorie',
          category.id,
          `${data.name}${isPromoOn ? ` (Promo ${fmtPrice(parsedPromo)})` : ''}`
        );
        onSaved(updated, false);
        toast(isPromoOn ? `Catégorie mise à jour — promo à ${fmtPrice(parsedPromo)}.` : 'Catégorie mise à jour.');
      } else {
        let slug = slugify(name.trim());
        if (existingCategories.some(c => c.slug === slug)) slug += '-' + Date.now().toString(36).slice(-4);
        data.slug = slug;
        const created = await API.create<Category>('categories', data);
        logAction(
          'Création catégorie',
          created.id,
          `${data.name}${isPromoOn ? ` (Promo ${fmtPrice(parsedPromo)})` : ''}`
        );
        onSaved(created, true);
        toast(isPromoOn ? `Catégorie créée — promo à ${fmtPrice(parsedPromo)}.` : 'Catégorie créée.');
      }
      onClose();
    } catch (err: any) {
      toast(err?.message || "Erreur lors de l'enregistrement.", 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop open"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 540 }}>
        <div className="modal-head">
          <h3>{category ? 'Modifier la catégorie' : 'Nouvelle catégorie'}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="cf-name">
              Nom *
            </label>
            <input className="form-input" id="cf-name" required value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="cf-group">
                Groupe
              </label>
              <select
                className="form-select"
                id="cf-group"
                value={group}
                onChange={e => setGroup(e.target.value as 'Académique' | 'Professionnel' | 'Scolaire')}
              >
                <option>Académique</option>
                <option>Professionnel</option>
                <option>Scolaire</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="cf-icon">
                Icône Font Awesome
              </label>
              <input
                className="form-input"
                id="cf-icon"
                placeholder="fa-folder"
                value={icon}
                onChange={e => setIcon(e.target.value)}
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="cf-description">
              Description courte
            </label>
            <input
              className="form-input"
              id="cf-description"
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="cf-color">
                Couleur
              </label>
              <select className="form-select" id="cf-color" value={color} onChange={e => setColor(e.target.value)}>
                <option value="indigo">Bleu</option>
                <option value="cyan">Cyan</option>
                <option value="emerald">Vert</option>
                <option value="amber">Ambre</option>
                <option value="violet">Violet</option>
                <option value="rose">Rose</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="cf-active">
                Active
              </label>
              <select
                className="form-select"
                id="cf-active"
                value={active}
                onChange={e => setActive(e.target.value as 'oui' | 'non')}
              >
                <option value="oui">Oui — visible sur le site</option>
                <option value="non">Non — masquée</option>
              </select>
            </div>
          </div>

          <div
            style={{
              padding: 14,
              borderRadius: 12,
              border: `1px solid ${promoEnabled === 'oui' ? 'rgba(244,63,94,0.35)' : 'var(--border)'}`,
              background: promoEnabled === 'oui' ? 'rgba(244,63,94,0.05)' : 'var(--bg-soft)',
              marginBottom: 16
            }}
          >
            <div className="form-group" style={{ marginBottom: promoEnabled === 'oui' ? 12 : 4 }}>
              <label className="form-label" htmlFor="cf-promo-enabled">
                <i className="fa-solid fa-tags" style={{ color: '#f43f5e' }} /> Promotion catégorie (prix unique)
              </label>
              <select
                className="form-select"
                id="cf-promo-enabled"
                value={promoEnabled}
                onChange={e => {
                  const val = e.target.value as 'oui' | 'non';
                  setPromoEnabled(val);
                  if (val === 'oui' && (!promoPrice || parseInt(promoPrice, 10) <= 0)) {
                    setPromoPrice('2000');
                  }
                }}
              >
                <option value="non">Non — chaque produit garde son prix individuel</option>
                <option value="oui">Oui — mettre tous les produits de cette catégorie au même prix</option>
              </select>
            </div>

            {promoEnabled === 'oui' && (
              <div className="form-group" style={{ marginBottom: 6 }}>
                <label className="form-label" htmlFor="cf-promo-price">
                  Prix promo unique pour toute la catégorie (FCFA) *
                </label>
                <input
                  className="form-input"
                  type="number"
                  id="cf-promo-price"
                  min={1}
                  step={1}
                  required
                  placeholder="Ex : 2000"
                  value={promoPrice}
                  onChange={e => setPromoPrice(e.target.value)}
                />
              </div>
            )}

            <p className="form-hint" style={{ margin: 0 }}>
              {promoEnabled === 'oui'
                ? `Tous les produits payants${
                    typeof productCount === 'number' ? ` (${productCount} produit(s) actuellement)` : ''
                  } de cette catégorie seront affichés et vendus à ce même prix. Les documents gratuits restent gratuits.`
                : 'Activez cette option pour appliquer temporairement un tarif promo unique sur toute la catégorie sans modifier les prix individuels.'}
            </p>
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
            <i className="fa-regular fa-floppy-disk" /> Enregistrer
          </button>
        </form>
      </div>
    </div>
  );
}

/* ================= MODAL ARTICLE DE BLOG ================= */
export function BlogModal({
  open,
  post,
  onClose,
  onSaved,
  toast,
  logAction
}: {
  open: boolean;
  post: BlogPost | null;
  onClose: () => void;
  onSaved: (saved: BlogPost, isNew: boolean) => void;
  toast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  logAction: (action: string, target?: string, details?: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState('');
  const [author, setAuthor] = useState('');
  const [tags, setTags] = useState('');
  const [image, setImage] = useState('');
  const [imgBroken, setImgBroken] = useState(false);
  const [gallery, setGallery] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDesc, setSeoDesc] = useState('');
  const [state, setState] = useState<'publie' | 'depublie' | 'brouillon'>('publie');
  const [editorMode, setEditorMode] = useState<'write' | 'split' | 'preview'>('split');
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [imgDrag, setImgDrag] = useState(false);
  const blogImgRef = useRef<HTMLInputElement>(null);
  const blogGalRef = useRef<HTMLInputElement>(null);
  const blogInlineImgRef = useRef<HTMLInputElement>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const initializedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = null;
      return;
    }
    const nextKey = post?.id || '__new__';
    if (initializedKeyRef.current === nextKey) return;
    initializedKeyRef.current = nextKey;

    setTitle(post?.title || '');
    setSlug(post?.slug || '');
    setCategory(post?.category || '');
    setAuthor(post?.author || '');
    setTags(Array.isArray(post?.tags) ? post.tags.join(', ') : '');
    setImage(post?.image_url || '');
    setImgBroken(false);
    setGallery(Array.isArray(post?.gallery) ? post.gallery.join('\n') : '');
    setExcerpt(post?.excerpt || '');
    setContent(post ? htmlToMarkdown(String(post.content || '')) : '');
    setSeoTitle(post?.seo_title || '');
    setSeoDesc(post?.seo_description || '');
    setState(post ? (post.is_draft ? 'brouillon' : post.published ? 'publie' : 'depublie') : 'publie');
    setEditorMode(typeof window !== 'undefined' && window.innerWidth < 760 ? 'write' : 'split');
    setSaving(false);
    setUploadingImg(false);
  }, [open, post]);

  if (!open) return null;

  const readingStats = estimateReadingStats(content);

  const applyWrap = (before: string, after: string, placeholder: string) => {
    const el = contentTextareaRef.current;
    if (!el) {
      setContent(prev => `${prev}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const selected = content.slice(start, end) || placeholder;
    const next = `${content.slice(0, start)}${before}${selected}${after}${content.slice(end)}`;
    setContent(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const applyLinePrefix = (prefix: string, placeholder: string) => {
    const el = contentTextareaRef.current;
    if (!el) {
      setContent(prev => `${prev ? `${prev}\n` : ''}${prefix}${placeholder}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const lineStart = content.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const lineEndIdx = content.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? content.length : lineEndIdx;
    const block = content.slice(lineStart, lineEnd) || placeholder;
    const prefixed = block
      .split('\n')
      .map((line, i) => {
        if (prefix === '1. ') return `${i + 1}. ${line.replace(/^\d+\.\s+/, '')}`;
        return line.startsWith(prefix) ? line : `${prefix}${line}`;
      })
      .join('\n');
    const next = `${content.slice(0, lineStart)}${prefixed}${content.slice(lineEnd)}`;
    setContent(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart, lineStart + prefixed.length);
    });
  };

  const insertSnippet = (snippet: string) => {
    const el = contentTextareaRef.current;
    if (!el) {
      setContent(prev => `${prev ? `${prev}\n\n` : ''}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const prefix = start > 0 && content[start - 1] !== '\n' ? '\n\n' : '';
    const suffix = end < content.length && content[end] !== '\n' ? '\n\n' : '';
    const inserted = `${prefix}${snippet}${suffix}`;
    const next = `${content.slice(0, start)}${inserted}${content.slice(end)}`;
    setContent(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const caret = start + inserted.length;
      el.setSelectionRange(caret, caret);
    });
  };

  const handleInlineImageUpload = async (file: File) => {
    const check = FileKit.validateImage(file);
    if (!check.ok) {
      toast(check.error || 'Image invalide.', 'error');
      return;
    }
    setUploadingImg(true);
    try {
      let url = '';
      if (check.ext === 'svg') {
        const up = await FileKit.uploadFile(file, 'blog/images', file.name);
        url = up.url;
      } else {
        const data = await FileKit.compressImage(file, { maxW: 1200, maxH: 900, quality: 0.82 });
        const up = await FileKit.uploadDataUrl(data, 'blog/images', toBlogJpgName(file.name));
        url = up.url;
      }
      const alt = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Illustration';
      insertSnippet(`![${alt}](${url})`);
      toast("Image insérée dans l'article.");
    } catch (err: any) {
      toast(err?.message || "Erreur d'envoi de l'image.", 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const toBlogJpgName = (name: string) => `${name.replace(/\.[^.]+$/, '') || 'article'}.jpg`;

  const handleBlogImage = async (file: File) => {
    const check = FileKit.validateImage(file);
    if (!check.ok) {
      toast(check.error || 'Image invalide.', 'error');
      return;
    }
    setUploadingImg(true);
    try {
      let url = '';
      if (check.ext === 'svg') {
        const up = await FileKit.uploadFile(file, 'blog/images', file.name);
        url = up.url;
      } else {
        const data = await FileKit.compressImage(file, { maxW: 1200, maxH: 900, quality: 0.82 });
        const up = await FileKit.uploadDataUrl(data, 'blog/images', toBlogJpgName(file.name));
        url = up.url;
      }
      setImgBroken(false);
      setImage(url);
      toast("Image de l'article enregistrée dans uploads.");
    } catch (err: any) {
      toast(err?.message || "Erreur d'envoi de l'image.", 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleBlogGalleryFiles = async (fileList: FileList) => {
    const added: string[] = [];
    setUploadingImg(true);
    try {
      for (const file of Array.from(fileList)) {
        const check = FileKit.validateImage(file);
        if (!check.ok) {
          toast(check.error || 'Image invalide.', 'error');
          continue;
        }
        try {
          if (check.ext === 'svg') {
            const up = await FileKit.uploadFile(file, 'blog/gallery', file.name);
            added.push(up.url);
          } else {
            const data = await FileKit.compressImage(file, { maxW: 1200, maxH: 900, quality: 0.8 });
            const up = await FileKit.uploadDataUrl(data, 'blog/gallery', toBlogJpgName(file.name));
            added.push(up.url);
          }
        } catch (err: any) {
          toast(err?.message || `Erreur d'envoi de « ${file.name} ».`, 'error');
        }
      }
      if (added.length) {
        setGallery(prev => [prev.trim(), ...added].filter(Boolean).join('\n'));
        toast(`${added.length} image(s) ajoutée(s) dans uploads.`);
      }
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast('Le titre est obligatoire.', 'error');
      return;
    }
    const data = {
      title: title.trim(),
      slug: slug.trim() ? slugify(slug.trim()) : slugify(title.trim()),
      category: category.trim() || 'Conseils',
      author: author.trim() || 'Équipe WEMANTCHE REDACTION',
      tags: tags
        .split(',')
        .map(t => t.trim())
        .filter(Boolean),
      image_url: image.trim(),
      gallery: gallery
        .split('\n')
        .map(u => u.trim())
        .filter(u => /^(https?:\/\/|\/uploads\/)/.test(u)),
      excerpt: excerpt.trim(),
      content: content.trim(),
      seo_title: seoTitle.trim(),
      seo_description: seoDesc.trim(),
      published: state === 'publie',
      is_draft: state === 'brouillon'
    };
    setSaving(true);
    try {
      if (post?.id) {
        const updated = await API.update<BlogPost>('blog_posts', post.id, data);
        logAction('Modification article', post.id, data.title);
        onSaved(updated, false);
        toast('Article mis à jour.');
      } else {
        const created = await API.create<BlogPost>('blog_posts', {
          ...data,
          icon: 'fa-newspaper',
          color: 'indigo'
        });
        logAction('Création article', created.id, data.title);
        onSaved(created, true);
        toast('Article créé.');
      }
      onClose();
    } catch (err: any) {
      toast(err?.message || "Erreur lors de l'enregistrement.", 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop open"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: editorMode === 'split' ? 980 : 760 }}>
        <div className="modal-head">
          <h3>{post ? "Modifier l'article" : 'Nouvel article'}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="bf-title">
              Titre *
            </label>
            <input className="form-input" id="bf-title" required value={title} onChange={e => setTitle(e.target.value)} />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="bf-slug">
                Slug (URL personnalisée)
              </label>
              <input
                className="form-input"
                id="bf-slug"
                placeholder="généré automatiquement si vide"
                value={slug}
                onChange={e => setSlug(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="bf-category">
                Catégorie
              </label>
              <input
                className="form-input"
                id="bf-category"
                placeholder="Ex : Conseils, Méthodologie…"
                value={category}
                onChange={e => setCategory(e.target.value)}
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="bf-author">
                Auteur
              </label>
              <input
                className="form-input"
                id="bf-author"
                placeholder="Équipe WEMANTCHE REDACTION"
                value={author}
                onChange={e => setAuthor(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="bf-tags">
                Tags (séparés par des virgules)
              </label>
              <input
                className="form-input"
                id="bf-tags"
                placeholder="mémoire, rédaction, conseils"
                value={tags}
                onChange={e => setTags(e.target.value)}
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bf-image">
              Image principale
            </label>
            <div
              className={`upload-zone ${imgDrag ? 'dragover' : ''}`}
              tabIndex={0}
              role="button"
              aria-label="Téléverser l'image principale de l'article"
              style={{ padding: 14, marginBottom: 8 }}
              onClick={() => blogImgRef.current?.click()}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  blogImgRef.current?.click();
                }
              }}
              onDragOver={e => {
                e.preventDefault();
                setImgDrag(true);
              }}
              onDragLeave={e => {
                e.preventDefault();
                setImgDrag(false);
              }}
              onDrop={e => {
                e.preventDefault();
                setImgDrag(false);
                if (e.dataTransfer.files.length) handleBlogImage(e.dataTransfer.files[0]);
              }}
            >
              <i className="fa-regular fa-image" />{' '}
              Glissez une image ici ou <b style={{ color: 'var(--primary)' }}>cliquez pour parcourir</b> (enregistrée dans uploads)
              <input
                ref={blogImgRef}
                type="file"
                hidden
                accept=".jpg,.jpeg,.png,.webp,.svg,image/jpeg,image/png,image/webp,image/svg+xml"
                onChange={e => {
                  if (e.target.files?.length) handleBlogImage(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </div>
            <input
              className="form-input"
              type="text"
              id="bf-image"
              placeholder="… ou collez une URL d'image (https:// ou /uploads/…)"
              value={image}
              onChange={e => {
                setImgBroken(false);
                setImage(e.target.value);
              }}
            />
            {/^(https?:\/\/|\/uploads\/)/.test(image.trim()) && !imgBroken && (
              <div style={{ marginTop: 10 }}>
                <img
                  src={image.trim()}
                  alt="Aperçu de l'image principale"
                  loading="lazy"
                  decoding="async"
                  onError={() => setImgBroken(true)}
                  style={{ maxWidth: '100%', maxHeight: 140, borderRadius: 10, border: '1px solid var(--border)' }}
                />
              </div>
            )}
          </div>
          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <label className="form-label" htmlFor="bf-gallery" style={{ marginBottom: 0 }}>
                Galerie d&apos;images (une URL par ligne)
              </label>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => blogGalRef.current?.click()}
                disabled={uploadingImg}
              >
                <i className="fa-regular fa-images" /> Ajouter depuis le PC
              </button>
              <input
                ref={blogGalRef}
                type="file"
                hidden
                multiple
                accept=".jpg,.jpeg,.png,.webp,.svg,image/jpeg,image/png,image/webp,image/svg+xml"
                onChange={e => {
                  if (e.target.files?.length) handleBlogGalleryFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
            <textarea
              className="form-textarea"
              id="bf-gallery"
              style={{ minHeight: 70 }}
              placeholder={"https://…/photo-1.jpg\n/uploads/blog/gallery/photo-2.jpg"}
              value={gallery}
              onChange={e => setGallery(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bf-excerpt">
              Extrait (résumé court)
            </label>
            <textarea
              className="form-textarea"
              id="bf-excerpt"
              style={{ minHeight: 60 }}
              value={excerpt}
              onChange={e => setExcerpt(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bf-content">
              Contenu de l&apos;article (Markdown) *
            </label>
            <div className="md-editor-shell">
              <div className="md-editor-bar">
                <div className="md-editor-toolbar" role="toolbar" aria-label="Outils de mise en forme Markdown">
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Titre H2"
                    onClick={() => applyLinePrefix('## ', 'Titre de section')}
                    disabled={editorMode === 'preview'}
                  >
                    H2
                  </button>
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Titre H3"
                    onClick={() => applyLinePrefix('### ', 'Sous-titre')}
                    disabled={editorMode === 'preview'}
                  >
                    H3
                  </button>
                  <span className="md-tool-sep" aria-hidden="true" />
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Gras (Ctrl+B)"
                    aria-label="Gras"
                    onClick={() => applyWrap('**', '**', 'texte en gras')}
                    disabled={editorMode === 'preview'}
                  >
                    <i className="fa-solid fa-bold" />
                  </button>
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Italique (Ctrl+I)"
                    aria-label="Italique"
                    onClick={() => applyWrap('*', '*', 'texte en italique')}
                    disabled={editorMode === 'preview'}
                  >
                    <i className="fa-solid fa-italic" />
                  </button>
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Barré"
                    aria-label="Barré"
                    onClick={() => applyWrap('~~', '~~', 'texte barré')}
                    disabled={editorMode === 'preview'}
                  >
                    <i className="fa-solid fa-strikethrough" />
                  </button>
                  <span className="md-tool-sep" aria-hidden="true" />
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Liste à puces"
                    aria-label="Liste à puces"
                    onClick={() => applyLinePrefix('- ', 'Élément de liste')}
                    disabled={editorMode === 'preview'}
                  >
                    <i className="fa-solid fa-list-ul" />
                  </button>
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Liste numérotée"
                    aria-label="Liste numérotée"
                    onClick={() => applyLinePrefix('1. ', 'Étape 1')}
                    disabled={editorMode === 'preview'}
                  >
                    <i className="fa-solid fa-list-ol" />
                  </button>
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Citation"
                    aria-label="Citation"
                    onClick={() => applyLinePrefix('> ', 'Citation ou conseil clé')}
                    disabled={editorMode === 'preview'}
                  >
                    <i className="fa-solid fa-quote-left" />
                  </button>
                  <span className="md-tool-sep" aria-hidden="true" />
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Lien (Ctrl+K)"
                    aria-label="Lien"
                    onClick={() => applyWrap('[', '](https://)', 'texte du lien')}
                    disabled={editorMode === 'preview'}
                  >
                    <i className="fa-solid fa-link" />
                  </button>
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Code en ligne"
                    aria-label="Code"
                    onClick={() => applyWrap('`', '`', 'code')}
                    disabled={editorMode === 'preview'}
                  >
                    <i className="fa-solid fa-code" />
                  </button>
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Insérer un tableau"
                    aria-label="Tableau"
                    onClick={() =>
                      insertSnippet('| Critère | Détail |\n| :--- | :--- |\n| Exemple | Valeur |')
                    }
                    disabled={editorMode === 'preview'}
                  >
                    <i className="fa-solid fa-table" />
                  </button>
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Ligne de séparation"
                    aria-label="Séparateur"
                    onClick={() => insertSnippet('---')}
                    disabled={editorMode === 'preview'}
                  >
                    <i className="fa-solid fa-minus" />
                  </button>
                  <button
                    type="button"
                    className="md-tool-btn"
                    title="Téléverser et insérer une image dans le texte"
                    onClick={() => blogInlineImgRef.current?.click()}
                    disabled={editorMode === 'preview' || uploadingImg}
                  >
                    <i className="fa-regular fa-image" /> Image
                  </button>
                  <input
                    ref={blogInlineImgRef}
                    type="file"
                    hidden
                    accept=".jpg,.jpeg,.png,.webp,.svg,image/jpeg,image/png,image/webp,image/svg+xml"
                    onChange={e => {
                      if (e.target.files?.length) handleInlineImageUpload(e.target.files[0]);
                      e.target.value = '';
                    }}
                  />
                </div>
                <div className="md-editor-tabs" role="tablist" aria-label="Mode d'édition">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={editorMode === 'write'}
                    className={`md-editor-tab ${editorMode === 'write' ? 'active' : ''}`}
                    onClick={() => setEditorMode('write')}
                  >
                    Écrire
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={editorMode === 'split'}
                    className={`md-editor-tab ${editorMode === 'split' ? 'active' : ''}`}
                    onClick={() => setEditorMode('split')}
                  >
                    Partagé
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={editorMode === 'preview'}
                    className={`md-editor-tab ${editorMode === 'preview' ? 'active' : ''}`}
                    onClick={() => setEditorMode('preview')}
                  >
                    Aperçu
                  </button>
                </div>
              </div>

              <div className={`md-editor-split ${editorMode === 'split' ? 'is-split' : ''}`}>
                {editorMode !== 'preview' && (
                  <textarea
                    ref={contentTextareaRef}
                    className="md-editor-textarea"
                    id="bf-content"
                    required
                    placeholder={"## Introduction\n\nRédigez votre article en **Markdown** : titres (`##`), listes (`-`), citations (`>`), tableaux et images…"}
                    value={content}
                    onChange={e => setContent(e.target.value)}
                    onKeyDown={e => {
                      if (!(e.ctrlKey || e.metaKey)) return;
                      const k = e.key.toLowerCase();
                      if (k === 'b') {
                        e.preventDefault();
                        applyWrap('**', '**', 'texte en gras');
                      } else if (k === 'i') {
                        e.preventDefault();
                        applyWrap('*', '*', 'texte en italique');
                      } else if (k === 'k') {
                        e.preventDefault();
                        applyWrap('[', '](https://)', 'texte du lien');
                      }
                    }}
                  />
                )}
                {editorMode !== 'write' && (
                  <div className="md-editor-preview" aria-label="Aperçu du rendu Markdown">
                    {content.trim() ? (
                      <MarkdownRenderer content={content} />
                    ) : (
                      <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                        Aucun contenu à prévisualiser. Commencez à écrire en Markdown…
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="md-editor-footer">
                <span>
                  Syntaxe : <code>## Titre</code> · <code>**gras**</code> · <code>*italique*</code> ·{' '}
                  <code>- liste</code> · <code>&gt; citation</code> · <code>[lien](url)</code>
                </span>
                <span>
                  {readingStats.words} mot(s) · ~{readingStats.minutes} min de lecture
                </span>
              </div>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="bf-seo-title">
                Titre SEO
              </label>
              <input
                className="form-input"
                id="bf-seo-title"
                maxLength={70}
                placeholder="70 caractères max"
                value={seoTitle}
                onChange={e => setSeoTitle(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="bf-state">
                État de publication
              </label>
              <select
                className="form-select"
                id="bf-state"
                value={state}
                onChange={e => setState(e.target.value as 'publie' | 'depublie' | 'brouillon')}
              >
                <option value="publie">Publié</option>
                <option value="depublie">Dépublié</option>
                <option value="brouillon">Brouillon</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bf-seo-desc">
              Description SEO
            </label>
            <textarea
              className="form-textarea"
              id="bf-seo-desc"
              style={{ minHeight: 56 }}
              maxLength={160}
              placeholder="160 caractères max"
              value={seoDesc}
              onChange={e => setSeoDesc(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={saving || uploadingImg}>
            <i className="fa-regular fa-floppy-disk" /> {uploadingImg ? 'Téléversement…' : "Enregistrer l'article"}
          </button>
        </form>
      </div>
    </div>
  );
}

/* ================= MODAL TÉMOIGNAGE ================= */
export function TestimonialModal({
  open,
  testimonial,
  totalCount,
  onClose,
  onSaved,
  toast,
  logAction
}: {
  open: boolean;
  testimonial: Testimonial | null;
  totalCount: number;
  onClose: () => void;
  onSaved: (saved: Testimonial, isNew: boolean) => void;
  toast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  logAction: (action: string, target?: string, details?: string) => void;
}) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [rating, setRating] = useState('5');
  const [dateStr, setDateStr] = useState('');
  const [photoData, setPhotoData] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [message, setMessage] = useState('');
  const [order, setOrder] = useState('1');
  const [visible, setVisible] = useState<'oui' | 'non'>('oui');
  const [drag, setDrag] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const initializedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = null;
      return;
    }
    const nextKey = testimonial?.id || '__new__';
    if (initializedKeyRef.current === nextKey) return;
    initializedKeyRef.current = nextKey;

    setName(testimonial?.name || '');
    setRole(testimonial?.role || '');
    setRating(String(testimonial?.rating || 5));
    setDateStr(
      testimonial?.date_ts ? new Date(testimonial.date_ts).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10)
    );
    const p = testimonial?.photo || '';
    if (p.startsWith('data:') || p.startsWith('/uploads/')) {
      setPhotoData(p);
      setPhotoUrl('');
    } else {
      setPhotoData('');
      setPhotoUrl(p);
    }
    setMessage(testimonial ? String(testimonial.message || '').replace(/<[^>]+>/g, '') : '');
    setOrder(String(testimonial ? testimonial.sort_order || 1 : totalCount + 1));
    setVisible(!testimonial || testimonial.visible ? 'oui' : 'non');
    setSaving(false);
    setUploadingPhoto(false);
  }, [open, testimonial, totalCount]);

  if (!open) return null;

  const previewPhoto =
    photoData || (/^(https?:\/\/|\/uploads\/)/.test(photoUrl.trim()) ? photoUrl.trim() : '');

  const handlePhoto = async (file: File) => {
    const check = FileKit.validateImage(file);
    if (!check.ok) {
      toast(check.error || 'Photo invalide.', 'error');
      return;
    }
    setUploadingPhoto(true);
    try {
      let url = '';
      if (check.ext === 'svg') {
        const up = await FileKit.uploadFile(file, 'testimonials/photos', file.name);
        url = up.url;
      } else {
        const data = await FileKit.compressImage(file, { maxW: 300, maxH: 300, quality: 0.8, ratio: 1 });
        const jpgName = `${file.name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`;
        const up = await FileKit.uploadDataUrl(data, 'testimonials/photos', jpgName);
        url = up.url;
      }
      setPhotoData(url);
      setPhotoUrl('');
      toast('Photo optimisée et enregistrée dans uploads.');
    } catch (err: any) {
      toast(err?.message || 'Erreur de traitement de la photo.', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      name: name.trim(),
      role: role.trim(),
      rating: parseFloat(rating),
      message: message.trim(),
      photo: photoData || photoUrl.trim(),
      date_ts: dateStr ? new Date(dateStr + 'T12:00:00').getTime() : Date.now(),
      sort_order: parseInt(order, 10) || 1,
      visible: visible === 'oui'
    };
    setSaving(true);
    try {
      if (testimonial?.id) {
        const updated = await API.update<Testimonial>('testimonials', testimonial.id, data);
        logAction('Modification témoignage', testimonial.id, data.name);
        onSaved(updated, false);
        toast('Témoignage mis à jour.');
      } else {
        const created = await API.create<Testimonial>('testimonials', data);
        logAction('Création témoignage', created.id, data.name);
        onSaved(created, true);
        toast('Témoignage ajouté.');
      }
      onClose();
    } catch (err: any) {
      toast(err?.message || "Erreur lors de l'enregistrement.", 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop open"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 560 }}>
        <div className="modal-head">
          <h3>{testimonial ? 'Modifier le témoignage' : 'Nouveau témoignage'}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="tf-name">
                Nom complet *
              </label>
              <input className="form-input" id="tf-name" required value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="tf-role">
                Fonction (facultatif)
              </label>
              <input
                className="form-input"
                id="tf-role"
                placeholder="Étudiante en Master 2…"
                value={role}
                onChange={e => setRole(e.target.value)}
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="tf-rating">
                Note (étoiles)
              </label>
              <select className="form-select" id="tf-rating" value={rating} onChange={e => setRating(e.target.value)}>
                <option value="5">★★★★★ — 5/5</option>
                <option value="4.5">★★★★½ — 4,5/5</option>
                <option value="4">★★★★ — 4/5</option>
                <option value="3.5">★★★½ — 3,5/5</option>
                <option value="3">★★★ — 3/5</option>
                <option value="2">★★ — 2/5</option>
                <option value="1">★ — 1/5</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="tf-date">
                Date du témoignage
              </label>
              <input
                className="form-input"
                type="date"
                id="tf-date"
                value={dateStr}
                onChange={e => setDateStr(e.target.value)}
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Photo du client</label>
            <div
              className={`upload-zone ${drag ? 'dragover' : ''}`}
              tabIndex={0}
              role="button"
              aria-label="Téléverser la photo du client"
              style={{ padding: 16 }}
              onClick={() => fileRef.current?.click()}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileRef.current?.click();
                }
              }}
              onDragOver={e => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={e => {
                e.preventDefault();
                setDrag(false);
              }}
              onDrop={e => {
                e.preventDefault();
                setDrag(false);
                if (e.dataTransfer.files.length) handlePhoto(e.dataTransfer.files[0]);
              }}
            >
              <i className="fa-regular fa-image" style={{ fontSize: '1.4rem', display: 'block', marginBottom: 6 }} />
              Glissez la photo ici ou <b style={{ color: 'var(--primary)' }}>cliquez pour parcourir</b>
              <input
                ref={fileRef}
                type="file"
                hidden
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={e => {
                  if (e.target.files?.length) handlePhoto(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </div>
            <input
              className="form-input"
              type="text"
              placeholder="… ou collez une URL de photo (https:// ou /uploads/…)"
              style={{ marginTop: 8 }}
              value={photoUrl}
              onChange={e => {
                setPhotoData('');
                setPhotoUrl(e.target.value);
              }}
            />
            {previewPhoto && (
              <div style={{ marginTop: 10 }}>
                <img
                  src={previewPhoto}
                  alt="Aperçu de la photo"
                  loading="lazy"
                  decoding="async"
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '2px solid var(--primary)'
                  }}
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ color: '#ef4444', marginLeft: 10 }}
                  onClick={() => {
                    setPhotoData('');
                    setPhotoUrl('');
                  }}
                >
                  <i className="fa-regular fa-trash-can" /> Retirer
                </button>
              </div>
            )}
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="tf-message">
              Témoignage *
            </label>
            <textarea
              className="form-textarea"
              id="tf-message"
              required
              value={message}
              onChange={e => setMessage(e.target.value)}
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="tf-order">
                Ordre d&apos;affichage
              </label>
              <input
                className="form-input"
                type="number"
                id="tf-order"
                min={1}
                value={order}
                onChange={e => setOrder(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="tf-visible">
                Visible sur le site ?
              </label>
              <select
                className="form-select"
                id="tf-visible"
                value={visible}
                onChange={e => setVisible(e.target.value as 'oui' | 'non')}
              >
                <option value="oui">Oui</option>
                <option value="non">Non</option>
              </select>
            </div>
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={saving || uploadingPhoto}>
            <i className="fa-regular fa-floppy-disk" /> {uploadingPhoto ? 'Téléversement…' : 'Enregistrer le témoignage'}
          </button>
        </form>
      </div>
    </div>
  );
}

/* ================= MODAL FICHE CLIENT ================= */
export function ClientModal({
  user,
  orders,
  customOrders,
  orderFiles,
  messages,
  onClose,
  onUserUpdated,
  onUserDeleted,
  toast,
  logAction
}: {
  user: User | null;
  orders: Order[];
  customOrders: CustomOrder[];
  orderFiles: OrderFile[];
  messages: Message[];
  onClose: () => void;
  onUserUpdated: (updated: User) => void;
  onUserDeleted: (userId: string) => void;
  toast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  logAction: (action: string, target?: string, details?: string) => void;
}) {
  const [name, setName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [role, setRole] = useState('client');
  const [status, setStatus] = useState('actif');
  const [resetResult, setResetResult] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmDeleteUser, setConfirmDeleteUser] = useState(false);
  const initializedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      initializedUserIdRef.current = null;
      return;
    }
    if (initializedUserIdRef.current === user.id) return;
    initializedUserIdRef.current = user.id;

    setName(user.name || '');
    setFirstName(user.first_name || '');
    setPhone(user.phone || '');
    setCountry(user.country || '');
    setCity(user.city || '');
    setRole(user.role || 'client');
    setStatus(user.status || 'actif');
    setResetResult('');
    setNewPass('');
    setConfirmDeleteUser(false);
  }, [user]);

  if (!user) return null;

  const emailLower = (user.email || '').toLowerCase();
  const uOrders = orders
    .filter(o => (o.customer_email || '').toLowerCase() === emailLower)
    .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  const uCustom = customOrders
    .filter(o => (o.customer_email || '').toLowerCase() === emailLower)
    .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  const uMsgs = messages.filter(m => (m.email || '').toLowerCase() === emailLower);
  const spent = uOrders.filter(o => o.status === 'payée').reduce((s, o) => s + (o.total || 0), 0);
  const nbDl = getClientDownloadCount(user, orders, customOrders, orderFiles);
  const isSelf = Auth.session()?.userId === user.id;

  const initials = (user.name || user.email || '?')
    .split(' ')
    .map(w => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const mergedPurchases = [
    ...uOrders.map(o => ({ ...o, _k: 'Catalogue', _amt: o.total || 0 })),
    ...uCustom.map(o => ({ ...o, _k: 'Sur mesure', _amt: o.estimated_price || 0 }))
  ]
    .sort((a, b) => (b.created_at || 0) - (a.created_at || 0))
    .slice(0, 12);

  const handleSaveProfile = async () => {
    const fields: Record<string, any> = {
      name: name.trim(),
      first_name: firstName.trim(),
      phone: phone.trim(),
      country: country.trim(),
      city: city.trim()
    };
    if (!isSelf) {
      fields.role = role;
      fields.status = status;
    }
    try {
      const updated = await API.update<User>('users', user.id, fields);
      onUserUpdated({ ...user, ...updated });
      logAction('Modification compte client', user.id, user.email + (fields.status ? ' → ' + fields.status : ''));
      toast('Compte mis à jour.');
      onClose();
    } catch {
      toast('Erreur lors de la mise à jour.', 'error');
    }
  };

  const handleGenerateReset = async () => {
    try {
      const res = await Auth.adminResetUser(user.id, 'send_reset_otp');
      setResetResult(
        res.emailedTo
          ? `Code envoyé par email à ${res.emailedTo}`
          : 'Code de réinitialisation envoyé par email.'
      );
      logAction('Envoi code réinitialisation OTP', user.id, user.email);
      toast('Code de réinitialisation envoyé par email au client.');
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de l’envoi du code.', 'error');
    }
  };

  const handleReplacePass = async () => {
    if (newPass.length < 6) {
      toast('Le mot de passe doit contenir au moins 6 caractères.', 'error');
      return;
    }
    try {
      await Auth.adminResetUser(user.id, 'set_password', newPass);
      setNewPass('');
      logAction('Remplacement mot de passe', user.id, user.email);
      toast('Nouveau mot de passe enregistré (PBKDF2-SHA256) et confirmation envoyée.');
    } catch (err: any) {
      toast(err?.message || 'Erreur lors de la mise à jour.', 'error');
    }
  };

  const handleDeleteUser = async () => {
    if (isSelf) return;
    try {
      await API.remove('users', user.id);
      onUserDeleted(user.id);
      logAction('Suppression compte client', user.id, user.email);
      toast('Compte supprimé.', 'info');
      onClose();
    } catch {
      toast('Erreur.', 'error');
    }
  };

  return (
    <div
      className="modal-backdrop open"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 760 }}>
        <div className="modal-head">
          <h3>Fiche client — {user.name || user.email}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', marginBottom: 16 }}>
          {user.photo ? (
            <img
              src={user.photo}
              alt=""
              loading="lazy"
              decoding="async"
              style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--primary)' }}
            />
          ) : (
            <span className="avatar" style={{ width: 64, height: 64, fontSize: '1.3rem', display: 'grid', placeItems: 'center' }}>
              {initials}
            </span>
          )}
          <div style={{ flex: 1, minWidth: 200 }}>
            <b style={{ fontSize: '1.05rem' }}>
              {user.name || '—'}
              {user.first_name ? ` ${user.first_name}` : ''}
            </b>
            <br />
            <small style={{ color: 'var(--text-muted)' }}>
              {user.email} · {user.phone || 'tél. non renseigné'}
              <br />
              {user.country || ''}
              {user.city ? ` · ${user.city}` : ''}
              {user.country || user.city ? <br /> : null}
              Inscrit le {user.created_at ? new Date(user.created_at).toLocaleDateString('fr-FR') : '—'} · Dernière
              connexion : {user.last_login_ts ? new Date(user.last_login_ts).toLocaleString('fr-FR') : 'jamais'}
            </small>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span
              className={`badge ${
                (user.status || 'actif') === 'actif'
                  ? 'badge-green'
                  : user.status === 'suspendu'
                  ? 'badge-amber'
                  : 'badge-red'
              }`}
              style={{ marginRight: 6 }}
            >
              {user.status || 'actif'}
            </span>
            <span className="badge badge-violet">{user.role || 'client'}</span>
          </div>
        </div>

        <div className="stat-cards" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', marginBottom: 16 }}>
          <div className="card stat-card" style={{ padding: 14 }}>
            <div>
              <b>{uOrders.length}</b>
              <span>Commandes</span>
            </div>
          </div>
          <div className="card stat-card" style={{ padding: 14 }}>
            <div>
              <b>{uCustom.length}</b>
              <span>Sur mesure</span>
            </div>
          </div>
          <div className="card stat-card" style={{ padding: 14 }}>
            <div>
              <b>{nbDl}</b>
              <span>Téléchargements</span>
            </div>
          </div>
          <div className="card stat-card" style={{ padding: 14 }}>
            <div>
              <b>{fmtPrice(spent)}</b>
              <span>Total payé</span>
            </div>
          </div>
        </div>

        <details style={{ marginBottom: 10 }} open={uOrders.length > 0 || uCustom.length > 0}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '.92rem' }}>
            <i className="fa-solid fa-bag-shopping" style={{ color: 'var(--primary)' }} /> Historique des achats (
            {uOrders.length + uCustom.length})
          </summary>
          <div style={{ fontSize: '.85rem', marginTop: 8 }}>
            {mergedPurchases.length ? (
              mergedPurchases.map(o => (
                <div
                  key={o.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '5px 0',
                    borderBottom: '1px dashed var(--border)'
                  }}
                >
                  <span>
                    {o.order_number || ''} <small style={{ color: 'var(--text-muted)' }}>({o._k})</small>
                  </span>
                  <span>
                    {fmtPrice(o._amt)} ·{' '}
                    <span className="badge badge-blue" style={{ fontSize: '.7rem' }}>
                      {o.status || ''}
                    </span>
                  </span>
                </div>
              ))
            ) : (
              <p style={{ color: 'var(--text-muted)' }}>Aucun achat.</p>
            )}
          </div>
        </details>

        <details style={{ marginBottom: 16 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '.92rem' }}>
            <i className="fa-regular fa-envelope" style={{ color: 'var(--primary)' }} /> Messages support ({uMsgs.length})
          </summary>
          <div style={{ fontSize: '.85rem', marginTop: 8 }}>
            {uMsgs.length ? (
              uMsgs.slice(0, 8).map(m => (
                <div key={m.id} style={{ padding: '5px 0', borderBottom: '1px dashed var(--border)' }}>
                  <b>{m.subject || ''}</b>{' '}
                  <span className="badge badge-blue" style={{ fontSize: '.7rem' }}>
                    {m.status || ''}
                  </span>
                  <br />
                  <small style={{ color: 'var(--text-muted)' }}>
                    {m.created_at ? new Date(m.created_at).toLocaleString('fr-FR') : ''}
                  </small>
                </div>
              ))
            ) : (
              <p style={{ color: 'var(--text-muted)' }}>Aucun message.</p>
            )}
          </div>
        </details>

        <h4 style={{ margin: '0 0 10px', fontSize: '.95rem', borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <i className="fa-solid fa-user-gear" style={{ color: 'var(--primary)' }} /> Gestion du compte
        </h4>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Nom</label>
            <input className="form-input" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Prénom</label>
            <input className="form-input" value={firstName} onChange={e => setFirstName(e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Téléphone</label>
            <input className="form-input" value={phone} onChange={e => setPhone(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Pays</label>
            <input className="form-input" value={country} onChange={e => setCountry(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Ville</label>
            <input className="form-input" value={city} onChange={e => setCity(e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Rôle</label>
            <select
              className="form-select"
              value={role}
              onChange={e => setRole(e.target.value)}
              disabled={isSelf}
              title={isSelf ? 'Vous ne pouvez pas modifier votre propre rôle.' : ''}
            >
              {['client', 'admin', 'super_admin', 'moderateur', 'redacteur', 'support'].map(r => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Statut</label>
            <select
              className="form-select"
              value={status}
              onChange={e => setStatus(e.target.value)}
              disabled={isSelf}
              title={isSelf ? 'Vous ne pouvez pas suspendre votre propre compte.' : ''}
            >
              {['actif', 'suspendu', 'désactivé'].map(s => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveProfile}>
          <i className="fa-regular fa-floppy-disk" /> Enregistrer les modifications
        </button>

        <h4 style={{ margin: '18px 0 8px', fontSize: '.95rem', borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <i className="fa-solid fa-key" style={{ color: 'var(--primary)' }} /> Mot de passe
        </h4>
        <p style={{ fontSize: '.8rem', color: 'var(--text-muted)', margin: '0 0 10px' }}>
          <i className="fa-solid fa-shield-halved" /> Les mots de passe sont <b>hachés (PBKDF2-SHA256 salé)</b> côté
          serveur : ils ne sont jamais visibles ni récupérables en clair.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={handleGenerateReset}>
            <i className="fa-solid fa-envelope" /> Envoyer un code OTP de réinitialisation
          </button>
          {resetResult && (
            <span style={{ fontSize: '.82rem', color: '#059669', fontWeight: 600, alignSelf: 'center' }}>
              <i className="fa-solid fa-circle-check" /> {resetResult}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            className="form-input"
            type="password"
            placeholder="Définir un nouveau mot de passe (≥ 6 car.)"
            style={{ flex: 1, minWidth: 200 }}
            autoComplete="new-password"
            value={newPass}
            onChange={e => setNewPass(e.target.value)}
          />
          <button type="button" className="btn btn-outline btn-sm" onClick={handleReplacePass}>
            <i className="fa-solid fa-key" /> Remplacer
          </button>
        </div>

        <div style={{ borderTop: '1px solid var(--border)', marginTop: 18, paddingTop: 14 }}>
          {!confirmDeleteUser ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ color: '#ef4444', borderColor: '#ef4444' }}
              disabled={isSelf}
              title={isSelf ? 'Vous ne pouvez pas supprimer votre propre compte.' : ''}
              onClick={() => setConfirmDeleteUser(true)}
            >
              <i className="fa-regular fa-trash-can" /> Supprimer ce compte
            </button>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <small style={{ color: '#ef4444', fontWeight: 600 }}>
                Supprimer définitivement le compte de {user.email} ?
              </small>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmDeleteUser(false)}>
                Annuler
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ background: '#ef4444', borderColor: '#ef4444' }}
                onClick={handleDeleteUser}
              >
                Confirmer la suppression
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================= MODAL CONVERSATION MESSAGE ================= */
export function ConversationModal({
  message,
  replies,
  onClose,
  onReplied,
  toast,
  logAction
}: {
  message: Message | null;
  replies: MessageReply[];
  onClose: () => void;
  onReplied: (reply: MessageReply, msgId: string) => void;
  toast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  logAction: (action: string, target?: string, details?: string) => void;
}) {
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);

  const threadReplies = message
    ? replies
        .filter(r => r.message_id === message.id)
        .sort((a, b) => (a.created_ts || 0) - (b.created_ts || 0))
    : [];

  useEffect(() => {
    if (message && threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [message, threadReplies.length]);

  if (!message) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = replyText.trim();
    if (!body) return;
    const s = Auth.session();
    setSending(true);
    try {
      const row = await API.create<MessageReply>('message_replies', {
        message_id: message.id,
        sender: 'admin',
        sender_name: s?.name || 'Équipe WEMANTCHE REDACTION',
        body,
        created_ts: Date.now()
      });
      if (message.status === 'nouveau') {
        await API.update('messages', message.id, { status: 'lu' });
      }
      Notify.send(
        message.email,
        'Réponse du support',
        `Notre équipe a répondu à votre message « ${message.subject || ''} ». Consultez votre espace client.`,
        '/espace-client'
      );
      void notifyMailEvent({
        eventType: 'support_reply',
        to: message.email,
        name: message.name,
        subject: message.subject || 'Votre message support',
        replyBody: body,
      });
      setReplyText('');
      onReplied(row, message.id);
      logAction('Réponse message', message.id, message.subject || '');
      toast('Réponse envoyée au client.');
    } catch {
      toast("Erreur lors de l'envoi.", 'error');
    } finally {
      setSending(false);
    }
  };

  const renderBubble = (key: string, who: string, senderName: string, body: string, ts?: number) => {
    const isAdmin = who === 'admin';
    return (
      <div
        key={key}
        style={{
          display: 'flex',
          justifyContent: isAdmin ? 'flex-end' : 'flex-start',
          marginBottom: 10
        }}
      >
        <div
          style={{
            maxWidth: '80%',
            padding: '10px 14px',
            borderRadius: 12,
            fontSize: '.9rem',
            ...(isAdmin
              ? { background: 'var(--primary)', color: '#fff', borderBottomRightRadius: 4 }
              : {
                  background: 'var(--bg-soft)',
                  border: '1px solid var(--border)',
                  borderBottomLeftRadius: 4
                })
          }}
        >
          <b
            style={{
              fontSize: '.78rem',
              display: 'block',
              marginBottom: 3,
              color: isAdmin ? 'rgba(255,255,255,.85)' : 'var(--primary)'
            }}
          >
            {senderName}
          </b>
          {body}
          <div
            style={{
              fontSize: '.7rem',
              marginTop: 4,
              color: isAdmin ? 'rgba(255,255,255,.7)' : 'var(--text-muted)'
            }}
          >
            {ts ? new Date(ts).toLocaleString('fr-FR') : ''}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="modal-backdrop open"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 680 }}>
        <div className="modal-head">
          <h3>{message.subject || 'Conversation'}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div ref={threadRef} style={{ maxHeight: 340, overflowY: 'auto', marginBottom: 14 }}>
          {renderBubble('root', 'client', `${message.name} (${message.email})`, message.message, message.created_at)}
          {threadReplies.map(r =>
            renderBubble(
              r.id,
              r.sender,
              r.sender_name || (r.sender === 'admin' ? 'Équipe WEMANTCHE REDACTION' : message.name),
              r.body,
              r.created_ts
            )
          )}
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="conversation-reply">
              Votre réponse
            </label>
            <textarea
              className="form-textarea"
              id="conversation-reply"
              required
              placeholder="Rédigez votre réponse au client…"
              value={replyText}
              onChange={e => setReplyText(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={sending}>
            <i className="fa-solid fa-paper-plane" /> Envoyer la réponse
          </button>
        </form>
      </div>
    </div>
  );
}

/* ================= MODAL INSPECTION COMMANDE SUR MESURE ================= */
export function CustomOrderInspectorModal({
  order,
  orderFiles,
  logs,
  writers = [],
  onClose,
  onOrderUpdated,
  onOpenDelivery,
  toast,
  logAction
}: {
  order: CustomOrder | null;
  orderFiles: OrderFile[];
  logs: AdminLog[];
  writers?: User[];
  onClose: () => void;
  onOrderUpdated: (updated: CustomOrder) => void;
  onOpenDelivery: (order: CustomOrder) => void;
  toast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  logAction: (action: string, target?: string, details?: string) => void;
}) {
  const [status, setStatus] = useState('');
  const [assignedWriterId, setAssignedWriterId] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [confirmedPrice, setConfirmedPrice] = useState('');
  const [notifyClient, setNotifyClient] = useState(true);
  const [internalNote, setInternalNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  const parsed = order ? parseCustomOrderMeta(order) : null;

  useEffect(() => {
    if (!order) return;
    const p = parseCustomOrderMeta(order);
    setStatus(order.status || 'reçue');
    let resolvedId = order.assigned_writer_id || '';
    if (!resolvedId && order.assigned_to) {
      const target = order.assigned_to.trim().toLowerCase();
      const matched = writers.find(
        w => (w.email || '').trim().toLowerCase() === target || (w.name || '').trim().toLowerCase() === target
      );
      if (matched) resolvedId = matched.id;
    }
    setAssignedWriterId(resolvedId);
    setAssignedTo(order.assigned_to || '');
    const priceVal = p.meta?.confirmedPrice ?? order.estimated_price ?? 0;
    setConfirmedPrice(String(priceVal));
    setInternalNote('');
  }, [order, writers]);

  if (!order || !parsed) return null;

  const { meta, consignes, readableText } = parsed;
  const statusMeta = getCustomOrderStatusMeta(order.status);

  const refOrderFiles = orderFiles.filter(
    f => !f.deleted && f.order_id === order.id && f.order_kind === 'custom_ref'
  );
  const deliveredOrderFiles = orderFiles.filter(
    f => !f.deleted && f.order_id === order.id && f.order_kind !== 'custom_ref' && f.is_current
  );
  const fallbackRefs = refOrderFiles.length === 0 ? meta?.referenceFiles || [] : [];

  const orderInternalNotes = logs
    .filter(l => !l.deleted && l.action === 'Note interne sur mesure' && l.target === order.id)
    .sort((a, b) => (b.created_ts || 0) - (a.created_ts || 0));

  const handleSaveChanges = async () => {
    setSaving(true);
    try {
      const nextPriceNum = Math.max(0, Math.round(Number(confirmedPrice) || 0));
      const nextStatus = status || order.status;
      const selectedWriter = writers.find(w => w.id === assignedWriterId);
      const nextWriterId = selectedWriter ? selectedWriter.id : '';
      const nextAssigned = selectedWriter ? selectedWriter.name || selectedWriter.email : assignedTo.trim();
      const s = Auth.session();

      const baseHistory =
        Array.isArray(order.status_history) && order.status_history.length > 0
          ? order.status_history
          : meta?.statusHistory || [];
      const nextHistory = [...baseHistory];
      if (nextStatus !== order.status) {
        nextHistory.push({
          status: nextStatus,
          at: Date.now(),
          by: s?.email || 'admin'
        });
      }

      let nextInstructions = order.instructions || '';
      if (meta) {
        nextInstructions = serializeCustomOrderInstructions(consignes, {
          ...meta,
          schemaVersion: meta.schemaVersion || SCHEMA_VERSION,
          confirmedPrice: nextPriceNum,
          statusHistory: nextHistory
        });
      }

      const patch: Partial<CustomOrder> = {
        status: nextStatus,
        assigned_writer_id: nextWriterId,
        assigned_to: nextAssigned,
        estimated_price: nextPriceNum,
        instructions: nextInstructions,
        status_history: nextHistory,
        ...(!order.city && meta?.city ? { city: meta.city } : {}),
        ...(!order.preferred_contact && meta?.preferredContact
          ? { preferred_contact: meta.preferredContact }
          : {}),
        ...(typeof order.indicative_quote !== 'boolean' && meta?.indicativeQuote !== undefined
          ? { indicative_quote: Boolean(meta.indicativeQuote) }
          : {}),
        ...((!Array.isArray(order.sections_snapshot) || order.sections_snapshot.length === 0) &&
        meta?.sectionsSnapshot
          ? { sections_snapshot: meta.sectionsSnapshot }
          : {}),
        ...((!Array.isArray(order.applied_rules) || order.applied_rules.length === 0) &&
        meta?.appliedRules
          ? { applied_rules: meta.appliedRules }
          : {})
      };

      await API.update('custom_orders', order.id, patch);
      const updatedOrder: CustomOrder = { ...order, ...patch };
      onOrderUpdated(updatedOrder);

      logAction(
        'Mise à jour commande sur mesure',
        order.id,
        `${order.order_number} · ${nextStatus} · ${fmtPrice(nextPriceNum)}`
      );

      if (selectedWriter && nextWriterId !== (order.assigned_writer_id || '')) {
        if (selectedWriter.email) {
          Notify.send(
            selectedWriter.email,
            `Nouvelle commande attribuée : ${order.order_number}`,
            `${order.doc_type}${order.subject ? ` — ${order.subject}` : ''}`,
            '/espace-redacteur'
          );
          void notifyMailEvent({
            eventType: 'writer_assigned',
            to: selectedWriter.email,
            name: selectedWriter.name || selectedWriter.email,
            orderNumber: order.order_number,
            docType: order.doc_type,
            subjectTitle: order.subject || '',
            deadline: order.deadline || 'Standard'
          });
        }
      }

      if (notifyClient && order.customer_email) {
        const clientStatusLbl = getCustomOrderStatusMeta(nextStatus).clientLabel;
        Notify.send(
          order.customer_email,
          'Mise à jour de votre commande sur mesure',
          `Votre commande ${order.order_number} est désormais « ${clientStatusLbl} » (tarif : ${fmtPrice(nextPriceNum)}).`,
          '/espace-client'
        );
        void notifyMailEvent({
          eventType: 'custom_status',
          to: order.customer_email,
          name: order.customer_name,
          orderNumber: order.order_number,
          statusLabel: clientStatusLbl,
          priceLabel: fmtPrice(nextPriceNum),
        });
      }
      toast('Modifications enregistrées.');
    } catch {
      toast('Erreur lors de la mise à jour.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const note = internalNote.trim();
    if (!note) return;
    setSavingNote(true);
    try {
      logAction('Note interne sur mesure', order.id, note);
      setInternalNote('');
      toast('Note interne enregistrée (visible uniquement par les admins).');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDownloadOrderFile = async (f: OrderFile) => {
    try {
      const full = f.file_data ? f : await API.get<OrderFile>('order_files', f.id);
      if (!full?.file_data) {
        toast('Fichier introuvable sur le serveur.', 'error');
        return;
      }
      FileKit.download(full.file_data, full.file_name || f.file_name);
    } catch {
      toast('Erreur lors du téléchargement.', 'error');
    }
  };

  return (
    <div
      className="modal-backdrop open"
      onClick={e => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 920, width: '96vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-head">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0 }}>{order.order_number} — {order.doc_type}</h3>
              <span className={`badge ${statusMeta.badgeClass}`}>{statusMeta.label}</span>
              {order.payment_status && (
                <span className={`badge ${order.payment_status === 'payée' ? 'b-green' : 'b-amber'}`}>
                  Paiement : {order.payment_status}
                </span>
              )}
              {meta?.indicativeQuote && (
                <span className="badge b-amber">Devis indicatif</span>
              )}
            </div>
            <small style={{ color: 'var(--text-muted)' }}>
              Créée le {order.created_at ? new Date(order.created_at).toLocaleString('fr-FR') : '—'}
              {order.payment_ref ? ` · Réf FedaPay : ${order.payment_ref}` : ''}
            </small>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={saving} aria-label="Fermer">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div style={{ overflowY: 'auto', flex: 1, paddingRight: 4, display: 'grid', gap: 16 }}>
          {/* Client + Gestion rapide */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: '.85rem', fontWeight: 800, color: '#0f172a', marginBottom: 8 }}>
                <i className="fa-regular fa-user" style={{ color: 'var(--primary)' }} /> Coordonnées client
              </div>
              <div style={{ display: 'grid', gap: 5, fontSize: '.85rem', color: '#334155' }}>
                <div><b>Nom :</b> {order.customer_name || '—'}</div>
                <div><b>Email :</b> {order.customer_email || '—'}</div>
                <div><b>Téléphone / WhatsApp :</b> {order.phone || '—'}</div>
                {meta?.city && <div><b>Ville :</b> {meta.city}</div>}
                {meta?.preferredContact && <div><b>Contact préféré :</b> {meta.preferredContact}</div>}
                <div><b>Sujet :</b> {order.subject || '—'}</div>
                <div>
                  <b>Paramètres :</b>{' '}
                  {order.pages ? `${order.pages} p. · ` : ''}
                  {order.level && order.level !== 'Non applicable' ? `${order.level} · ` : ''}
                  {order.language || 'Français'} · {order.format || '—'}
                </div>
                <div><b>Délai :</b> {order.deadline || 'Standard'}</div>
                {order.options && order.options.length > 0 && (
                  <div><b>Options :</b> {order.options.join(', ')}</div>
                )}
                {meta?.appliedRules && meta.appliedRules.length > 0 && (
                  <div>
                    <b>Règles appliquées :</b>{' '}
                    {meta.appliedRules.map(r => `${r.label} (+${fmtPrice(r.amount)})`).join(', ')}
                  </div>
                )}
              </div>
            </div>

            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: '.85rem', fontWeight: 800, color: '#0f172a', marginBottom: 10 }}>
                <i className="fa-solid fa-sliders" style={{ color: 'var(--primary)' }} /> Pilotage &amp; tarif confirmé
              </div>
              <div style={{ display: 'grid', gap: 10 }}>
                <div>
                  <label className="form-label" style={{ fontSize: '.78rem', marginBottom: 4 }}>
                    Statut de la commande
                  </label>
                  <select className="form-select" value={status} onChange={e => setStatus(e.target.value)}>
                    {CUSTOM_ORDER_STATUS_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '.78rem', marginBottom: 4 }}>
                      Rédacteur attribué
                    </label>
                    <select
                      className="form-select"
                      value={assignedWriterId}
                      onChange={e => {
                        const wid = e.target.value;
                        setAssignedWriterId(wid);
                        const w = writers.find(x => x.id === wid);
                        setAssignedTo(w ? w.name || w.email : '');
                      }}
                    >
                      <option value="">— Non attribué —</option>
                      {writers
                        .filter(w => !w.deleted && ((w.status || 'actif') === 'actif' || w.id === assignedWriterId))
                        .map(w => (
                          <option key={w.id} value={w.id}>
                            {w.name || w.email}{w.status && w.status !== 'actif' ? ` (${w.status})` : ''}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '.78rem', marginBottom: 4 }}>
                      Prix confirmé (FCFA)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      className="form-input"
                      value={confirmedPrice}
                      onChange={e => setConfirmedPrice(e.target.value)}
                    />
                  </div>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: '.8rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={notifyClient} onChange={e => setNotifyClient(e.target.checked)} />
                  Notifier le client par notification lors de l&apos;enregistrement
                </label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={saving}
                    onClick={handleSaveChanges}
                  >
                    <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-check'}`} /> Enregistrer
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      onClose();
                      onOpenDelivery(order);
                    }}
                  >
                    <i className="fa-solid fa-file-arrow-up" /> Livraison finale ({deliveredOrderFiles.length})
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Réponses structurées du questionnaire */}
          <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: '.88rem', fontWeight: 800, color: '#0f172a', marginBottom: 10 }}>
              <i className="fa-solid fa-list-check" style={{ color: 'var(--primary)' }} /> Réponses au questionnaire personnalisé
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
              <p style={{ margin: 0, fontSize: '.85rem', color: '#64748b' }}>Aucun détail structuré enregistré.</p>
            )}

            {consignes && (
              <div style={{ marginTop: 12, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: '.8rem', fontWeight: 800, color: '#92400e', marginBottom: 4 }}>
                  Informations complémentaires &amp; consignes particulières
                </div>
                <p style={{ margin: 0, fontSize: '.85rem', color: '#451a03', whiteSpace: 'pre-wrap' }}>{consignes}</p>
              </div>
            )}
          </div>

          {/* Pièces jointes envoyées par le client */}
          <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: '.88rem', fontWeight: 800, color: '#0f172a', marginBottom: 10 }}>
              <i className="fa-solid fa-paperclip" style={{ color: 'var(--primary)' }} /> Fichiers envoyés par le client ({refOrderFiles.length || fallbackRefs.length})
            </div>
            {refOrderFiles.length > 0 ? (
              <div style={{ display: 'grid', gap: 8 }}>
                {refOrderFiles.map(f => (
                  <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 12px' }}>
                    <i className={`fa-solid ${FileKit.iconFor(f.file_ext)}`} style={{ color: 'var(--primary)', fontSize: '1.15rem' }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '.86rem', fontWeight: 700, wordBreak: 'break-all' }}>{f.file_name}</div>
                      <small style={{ color: '#64748b' }}>{FileKit.labelFor(f.file_ext)} · {FileKit.fmtSize(f.file_size || 0)}</small>
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleDownloadOrderFile(f)}
                    >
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
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => FileKit.download(f.file_data, f.file_name)}
                    >
                      <i className="fa-solid fa-download" /> Télécharger
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '.84rem', color: '#64748b' }}>Aucune pièce jointe envoyée par le client.</p>
            )}
          </div>

          {/* Notes internes admin uniquement (stockées dans admin_logs, jamais exposées au client) */}
          <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 14, background: '#f8fafc' }}>
            <div style={{ fontSize: '.86rem', fontWeight: 800, color: '#0f172a', marginBottom: 8 }}>
              <i className="fa-solid fa-lock" style={{ color: '#64748b' }} /> Notes internes équipe (privées admin)
            </div>
            <form onSubmit={handleAddInternalNote} style={{ display: 'flex', gap: 8, marginBottom: orderInternalNotes.length ? 10 : 0 }}>
              <input
                className="form-input"
                style={{ flex: 1 }}
                placeholder="Ajouter une note interne sur l'analyse, la faisabilité, le suivi…"
                value={internalNote}
                onChange={e => setInternalNote(e.target.value)}
              />
              <button type="submit" className="btn btn-outline btn-sm" disabled={savingNote || !internalNote.trim()}>
                <i className="fa-solid fa-plus" /> Ajouter
              </button>
            </form>
            {orderInternalNotes.map(n => (
              <div key={n.id} style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px', marginTop: 6, fontSize: '.82rem' }}>
                <div style={{ color: '#0f172a' }}>{n.details}</div>
                <small style={{ color: '#64748b' }}>
                  {n.admin_email || 'Admin'} · {n.created_ts ? new Date(n.created_ts).toLocaleString('fr-FR') : ''}
                </small>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}


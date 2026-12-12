import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { API } from '../lib/api';
import type { BlogPost } from '../types';

export default function ArticlePage() {
  const [searchParams] = useSearchParams();
  const slug = searchParams.get('slug');
  const [loading, setLoading] = useState(true);
  const [post, setPost] = useState<BlogPost | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const applyPost = (res: { data: BlogPost[] }) => {
      if (!active) return;
      const found = (res.data || []).find(p => p.slug === slug && p.published && !p.is_draft && !p.deleted) || null;
      setPost(found);
      if (found) document.title = `${found.title} — WEMANTCHE REDACTION`;
    };
    API.list<BlogPost>('blog_posts', slug ? { slug, limit: 50 } : { limit: 2000 }, { onRevalidate: applyPost })
      .then(applyPost)
      .catch(() => {
        if (active) setPost(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  return (
    <Layout>
      <main className="container" style={{ padding: '42px 20px 70px' }}>
        {loading ? (
          <>
            <div className="skeleton" style={{ height: 40, maxWidth: 600, margin: '0 auto 20px' }} />
            <div className="skeleton" style={{ height: 300, maxWidth: 760, margin: '0 auto' }} />
          </>
        ) : !post ? (
          <div className="empty-state">
            <i className="fa-solid fa-triangle-exclamation" />
            Article introuvable.
            <br />
            <br />
            <Link to="/blog" className="btn btn-primary btn-sm">
              Retour au blog
            </Link>
          </div>
        ) : (
          <>
            <div className="breadcrumb" style={{ maxWidth: 760, margin: '0 auto 20px' }}>
              <Link to="/">Accueil</Link> / <Link to="/blog">Blog</Link> / {post.title.slice(0, 40)}…
            </div>
            <article className="article-content">
              <span className="badge badge-blue">{post.category}</span>
              <h1 style={{ fontSize: 'clamp(1.6rem,3.4vw,2.3rem)', margin: '14px 0', fontWeight: 800 }}>{post.title}</h1>
              <p style={{ color: 'var(--text-muted)', fontSize: '.9rem', marginBottom: 30 }}>
                <i className="fa-regular fa-user" /> {post.author}
                {post.created_at
                  ? ` · ${new Date(post.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`
                  : ''}
              </p>
              {post.image_url && (
                <img
                  src={post.image_url}
                  alt={post.title}
                  loading="eager"
                  fetchPriority="high"
                  decoding="sync"
                  style={{ width: '100%', maxHeight: 380, objectFit: 'cover', borderRadius: 16, marginBottom: 24 }}
                />
              )}
              <div dangerouslySetInnerHTML={{ __html: post.content }} />
              {Array.isArray(post.gallery) && post.gallery.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: 12, marginTop: 24 }}>
                  {post.gallery.map((g, i) => (
                    <img key={i} src={g} alt="" loading="eager" decoding="async" style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 12 }} />
                  ))}
                </div>
              )}
              <div style={{ marginTop: 30, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(post.tags || []).map(t => (
                  <span key={t} className="badge badge-violet">
                    #{t}
                  </span>
                ))}
              </div>
            </article>
          </>
        )}

        <div className="cta-band" style={{ maxWidth: 760, margin: '60px auto 0' }}>
          <h2>Besoin d&apos;aide pour votre document ?</h2>
          <p>Notre équipe rédige des mémoires, business plans et rapports sur mesure, conformes aux exigences de votre établissement.</p>
          <Link to="/commande-sur-mesure" className="btn btn-white">
            <i className="fa-solid fa-wand-magic-sparkles" /> Commander sur mesure
          </Link>
        </div>
      </main>
    </Layout>
  );
}

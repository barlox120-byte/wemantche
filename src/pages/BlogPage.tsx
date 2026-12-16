import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { API } from '../lib/api';
import { prefetchImage, prefetchRoute } from '../lib/prefetch';
import { applySeoMeta, buildBlogSchemaGraph } from '../lib/seo';
import type { BlogPost } from '../types';

export default function BlogPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [activeCat, setActiveCat] = useState('');

  useEffect(() => {
    let active = true;
    const applyPosts = (res: { data: BlogPost[] }) => {
      if (!active) return;
      setPosts((res.data || []).filter(p => p.published && !p.is_draft && !p.deleted));
    };
    API.list<BlogPost>('blog_posts', { omit: 'content,gallery', limit: 2000 }, { onRevalidate: applyPosts })
      .then(applyPosts)
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const cats = [...new Set(posts.map(p => p.category))];
  const visiblePosts = activeCat ? posts.filter(p => p.category === activeCat) : posts;

  useEffect(() => {
    applySeoMeta({
      title: 'Blog & Conseils méthodologiques — WEMANTCHE REDACTION',
      description:
        'Guides pratiques, astuces de méthodologie et conseils d’experts pour réussir vos mémoires, thèses, rapports de stage, CV et business plans.',
      canonicalPath: '/blog',
      keywords: [
        'blog rédaction mémoire',
        'méthodologie mémoire licence master',
        'conseils business plan',
        'réussir rapport de stage',
        'WEMANTCHE REDACTION'
      ],
      schema: buildBlogSchemaGraph(visiblePosts)
    });
  }, [visiblePosts]);

  return (
    <Layout>
      <section className="page-header">
        <div className="container">
          <div className="breadcrumb">
            <Link to="/">Accueil</Link> / Blog
          </div>
          <span className="contact-eyebrow">Ressources &amp; guides</span>
          <h1>Blog &amp; Conseils</h1>
          <p>Guides méthodologiques et astuces pour réussir vos documents académiques et professionnels.</p>
        </div>
      </section>

      <main className="container" style={{ padding: '36px 20px 70px' }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 28 }}>
          <button className={`btn ${activeCat === '' ? 'btn-primary' : 'btn-outline'} btn-sm`} onClick={() => setActiveCat('')}>
            Tous
          </button>
          {cats.map(c => (
            <button
              key={c}
              className={`btn ${activeCat === c ? 'btn-primary' : 'btn-outline'} btn-sm`}
              onClick={() => setActiveCat(c)}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="blog-grid">
          {loading ? (
            <>
              <div className="skeleton" style={{ height: 320 }} />
              <div className="skeleton" style={{ height: 320 }} />
              <div className="skeleton" style={{ height: 320 }} />
            </>
          ) : error ? (
            <div className="empty-state" style={{ gridColumn: '1/-1' }}>
              <i className="fa-solid fa-triangle-exclamation" />
              Erreur de chargement.
            </div>
          ) : visiblePosts.length ? (
            visiblePosts.map((p, idx) => (
              <article key={p.id} className="card blog-card">
                <Link
                  to={`/article?slug=${encodeURIComponent(p.slug)}`}
                  className={`blog-thumb grad-${p.color || 'indigo'}`}
                  aria-hidden="true"
                  onMouseEnter={() => {
                    prefetchRoute('/article');
                    prefetchImage(p.image_url);
                  }}
                >
                  {p.image_url ? (
                    <img
                      src={p.image_url}
                      alt=""
                      loading={idx < 6 ? 'eager' : 'lazy'}
                      fetchPriority={idx < 3 ? 'high' : 'auto'}
                      decoding="async"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <i className={`fa-solid ${p.icon || 'fa-newspaper'}`} />
                  )}
                </Link>
                <div className="blog-body">
                  <span className="blog-kicker">{p.category}</span>
                  <h2 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 700 }}>
                    <Link to={`/article?slug=${encodeURIComponent(p.slug)}`}>{p.title}</Link>
                  </h2>
                  <p style={{ margin: 0, fontSize: '.9rem', color: 'var(--text-muted)' }}>{p.excerpt}</p>
                  <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '.82rem', color: 'var(--text-muted)' }}>
                    <span>
                      <i className="fa-regular fa-user" /> {p.author}
                    </span>
                    <Link to={`/article?slug=${encodeURIComponent(p.slug)}`} style={{ color: 'var(--primary)', fontWeight: 600 }}>
                      Lire →
                    </Link>
                  </div>
                </div>
              </article>
            ))
          ) : (
            <div className="empty-state" style={{ gridColumn: '1/-1' }}>
              <i className="fa-regular fa-newspaper" />
              Aucun article.
            </div>
          )}
        </div>
      </main>
    </Layout>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { API } from '../lib/api';
import { estimateReadingStats, extractHeadings } from '../lib/markdown';
import { applySeoMeta, buildArticleSchemaGraph, truncateSeoText } from '../lib/seo';
import type { BlogPost } from '../types';

export default function ArticlePage() {
  const [searchParams] = useSearchParams();
  const slug = searchParams.get('slug');
  const [loading, setLoading] = useState(true);
  const [post, setPost] = useState<BlogPost | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setHeroImgFailed(false);
    const applyPost = (res: { data: BlogPost[] }) => {
      if (!active) return;
      const found = (res.data || []).find(p => p.slug === slug && p.published && !p.is_draft && !p.deleted) || null;
      setPost(found);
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

  const readingStats = useMemo(() => (post ? estimateReadingStats(post.content || '') : null), [post]);
  const headings = useMemo(() => (post ? extractHeadings(post.content || '') : []), [post]);

  useEffect(() => {
    if (!loading && !post) {
      applySeoMeta({
        title: 'Article introuvable — WEMANTCHE REDACTION',
        description: "Cet article n'est pas disponible sur le blog WEMANTCHE REDACTION.",
        noindex: true
      });
      return;
    }
    if (!post) return;
    applySeoMeta({
      title: post.seo_title ? post.seo_title : `${post.title} — WEMANTCHE REDACTION`,
      description: truncateSeoText(post.seo_description || post.excerpt || post.content, 158),
      canonicalPath: `/article?slug=${encodeURIComponent(post.slug)}`,
      ogType: 'article',
      image: post.image_url || undefined,
      imageAlt: post.title,
      keywords: [post.category, ...(post.tags || [])].filter(Boolean),
      publishedTime: post.created_at ? new Date(post.created_at).toISOString() : undefined,
      modifiedTime: post.updated_at ? new Date(post.updated_at).toISOString() : undefined,
      articleSection: post.category || 'Conseils',
      articleTags: post.tags || [],
      schema: buildArticleSchemaGraph(post, readingStats)
    });
  }, [loading, post, readingStats]);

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
              <Link to="/">Accueil</Link> / <Link to="/blog">Blog</Link> / {post.title.slice(0, 40)}
              {post.title.length > 40 ? '…' : ''}
            </div>
            <article className="article-content">
              <div className="article-meta-line">
                <span className="article-category-kicker">{post.category || 'Conseils'}</span>
                <span aria-hidden="true">·</span>
                <span>{post.author || 'Équipe WEMANTCHE REDACTION'}</span>
                {post.created_at && (
                  <>
                    <span aria-hidden="true">·</span>
                    <time dateTime={new Date(post.created_at).toISOString()}>
                      {new Date(post.created_at).toLocaleDateString('fr-FR', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric'
                      })}
                    </time>
                  </>
                )}
                {readingStats && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span style={{ fontVariantNumeric: 'tabular-nums' }}>{readingStats.minutes} min de lecture</span>
                  </>
                )}
              </div>

              <h1 className="article-title">{post.title}</h1>
              {post.excerpt && <p className="article-lead">{post.excerpt}</p>}

              {post.image_url && !heroImgFailed && (
                <img
                  src={post.image_url}
                  alt={post.title}
                  loading="eager"
                  fetchPriority="high"
                  decoding="sync"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="article-hero-img"
                />
              )}

              {headings.length >= 2 && (
                <nav className="article-toc" aria-label="Sommaire de l'article">
                  <div className="article-toc-title">Dans cet article</div>
                  <ol className="article-toc-list">
                    {headings.map(h => (
                      <li key={h.id} className={h.level >= 3 ? 'is-sub' : undefined}>
                        <a href={`#${h.id}`}>{h.text}</a>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}

              <MarkdownRenderer content={post.content} className="article-markdown" />

              {Array.isArray(post.gallery) && post.gallery.length > 0 && (
                <div className="article-gallery">
                  {post.gallery.map((g, i) => (
                    <img
                      key={i}
                      src={g}
                      alt={`${post.title} — illustration ${i + 1}`}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                    />
                  ))}
                </div>
              )}

              {Array.isArray(post.tags) && post.tags.length > 0 && (
                <div className="article-tags-row">
                  <span className="article-tags-label">Mots-clés :</span>
                  {post.tags.map((t, idx) => (
                    <React.Fragment key={t}>
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span className="article-tag-item">#{t}</span>
                    </React.Fragment>
                  ))}
                </div>
              )}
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

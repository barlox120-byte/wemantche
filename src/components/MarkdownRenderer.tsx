import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { parseMarkdown, type InlineNode, type MarkdownBlock } from '../lib/markdown';

function renderInline(nodes: InlineNode[], keyPrefix = 'in'): React.ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (node.type) {
      case 'text':
        return <React.Fragment key={key}>{node.value}</React.Fragment>;
      case 'break':
        return <br key={key} />;
      case 'code':
        return (
          <code key={key} className="md-inline-code">
            {node.value}
          </code>
        );
      case 'strong':
        return <strong key={key}>{renderInline(node.children, key)}</strong>;
      case 'em':
        return <em key={key}>{renderInline(node.children, key)}</em>;
      case 'del':
        return <del key={key}>{renderInline(node.children, key)}</del>;
      case 'link': {
        const isInternal = node.href.startsWith('/') || node.href.startsWith('#');
        if (isInternal && !node.href.startsWith('#')) {
          return (
            <Link key={key} to={node.href} className="md-link">
              {renderInline(node.children, key)}
            </Link>
          );
        }
        return (
          <a
            key={key}
            href={node.href}
            className="md-link"
            {...(node.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {renderInline(node.children, key)}
          </a>
        );
      }
      case 'image':
        return (
          <img
            key={key}
            src={node.src}
            alt={node.alt}
            title={node.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="md-inline-img"
          />
        );
      default:
        return null;
    }
  });
}

function renderBlock(block: MarkdownBlock, key: string): React.ReactNode {
  switch (block.type) {
    case 'heading': {
      const Tag = `h${block.level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      return (
        <Tag key={key} id={block.id} className={`md-heading md-h${block.level}`}>
          {renderInline(block.children, key)}
        </Tag>
      );
    }
    case 'paragraph':
      return <p key={key}>{renderInline(block.children, key)}</p>;
    case 'blockquote':
      return (
        <blockquote key={key} className="md-blockquote">
          {block.children.map((child, idx) => renderBlock(child, `${key}-bq-${idx}`))}
        </blockquote>
      );
    case 'code':
      return (
        <div key={key} className="md-code-block">
          {block.lang && <div className="md-code-lang">{block.lang}</div>}
          <pre>
            <code>{block.value}</code>
          </pre>
        </div>
      );
    case 'hr':
      return <hr key={key} className="md-hr" />;
    case 'figure':
      return (
        <figure key={key} className="md-figure">
          <img
            src={block.src}
            alt={block.alt}
            title={block.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
          />
          {(block.title || block.alt) && <figcaption>{block.title || block.alt}</figcaption>}
        </figure>
      );
    case 'list': {
      const ListTag = block.ordered ? 'ol' : 'ul';
      const hasTasks = block.items.some(it => typeof it.checked === 'boolean');
      return (
        <ListTag
          key={key}
          start={block.ordered && block.start !== 1 ? block.start : undefined}
          className={hasTasks ? 'md-task-list' : undefined}
        >
          {block.items.map((item, idx) => {
            const itemKey = `${key}-li-${idx}`;
            const isSinglePara = item.children.length === 1 && item.children[0].type === 'paragraph';
            return (
              <li key={itemKey} className={typeof item.checked === 'boolean' ? 'md-task-item' : undefined}>
                {typeof item.checked === 'boolean' && (
                  <input type="checkbox" checked={item.checked} readOnly aria-label="Élément de liste" />
                )}
                {isSinglePara && item.children[0].type === 'paragraph'
                  ? renderInline(item.children[0].children, itemKey)
                  : item.children.map((child, cIdx) => renderBlock(child, `${itemKey}-${cIdx}`))}
              </li>
            );
          })}
        </ListTag>
      );
    }
    case 'table':
      return (
        <div key={key} className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {block.headers.map((cell, cIdx) => (
                  <th key={`${key}-th-${cIdx}`} style={{ textAlign: block.alignments[cIdx] || 'left' }}>
                    {renderInline(cell, `${key}-th-${cIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={`${key}-tr-${rIdx}`}>
                  {row.map((cell, cIdx) => (
                    <td key={`${key}-td-${rIdx}-${cIdx}`} style={{ textAlign: block.alignments[cIdx] || 'left' }}>
                      {renderInline(cell, `${key}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default:
      return null;
  }
}

export function MarkdownRenderer({
  content,
  className = ''
}: {
  content: string;
  className?: string;
}) {
  const blocks = useMemo(() => parseMarkdown(content || ''), [content]);

  if (!blocks.length) {
    return null;
  }

  return (
    <div className={`md-body ${className}`.trim()}>
      {blocks.map((block, idx) => renderBlock(block, `blk-${idx}`))}
    </div>
  );
}

export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'break' }
  | { type: 'code'; value: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'em'; children: InlineNode[] }
  | { type: 'del'; children: InlineNode[] }
  | { type: 'link'; href: string; children: InlineNode[] }
  | { type: 'image'; src: string; alt: string; title?: string };

export interface MarkdownListItem {
  checked?: boolean;
  children: MarkdownBlock[];
}

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; id: string; text: string; children: InlineNode[] }
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'blockquote'; children: MarkdownBlock[] }
  | { type: 'code'; lang: string; value: string }
  | { type: 'list'; ordered: boolean; start: number; items: MarkdownListItem[] }
  | { type: 'table'; headers: InlineNode[][]; alignments: Array<'left' | 'center' | 'right' | null>; rows: InlineNode[][][] }
  | { type: 'hr' }
  | { type: 'figure'; src: string; alt: string; title?: string };

const HTML_BLOCK_OR_FORMAT_RE =
  /<\/?(p|h[1-6]|div|ul|ol|li|blockquote|pre|code|strong|b|em|i|s|del|br|hr|a|img|table|thead|tbody|tr|th|td)\b[^>]*>/i;

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 ? String.fromCharCode(code) : '';
    });
}

export function sanitizeHref(raw: string): string {
  const url = String(raw || '').trim();
  if (!url) return '';
  if (url.startsWith('#')) return url;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  if (/^(https?:|mailto:)/i.test(url)) return url;
  return '';
}

export function sanitizeImageSrc(raw: string): string {
  const url = String(raw || '').trim();
  if (!url) return '';
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  if (/^https?:\/\//i.test(url)) return url;
  return '';
}

export function slugifyHeading(text: string): string {
  const base = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return base || 'section';
}

/**
 * Converts legacy HTML article content into clean Markdown.
 * If the input does not contain HTML formatting tags, returns it untouched.
 */
export function htmlToMarkdown(raw: string): string {
  const source = String(raw || '').replace(/\r\n?/g, '\n');
  if (!source.trim() || !HTML_BLOCK_OR_FORMAT_RE.test(source)) {
    return source;
  }

  let md = source;

  // Code blocks first
  md = md.replace(/<pre[^>]*>\s*<code(?:[^>]*class=["'][^"']*language-([a-z0-9_-]+)[^"']*["'])?[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi, (_, lang, code) => {
    const clean = decodeHtmlEntities(String(code || '').replace(/<[^>]+>/g, '')).trim();
    return `\n\n\`\`\`${lang || ''}\n${clean}\n\`\`\`\n\n`;
  });
  md = md.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, code) => {
    const clean = decodeHtmlEntities(String(code || '').replace(/<[^>]+>/g, '')).trim();
    return `\n\n\`\`\`\n${clean}\n\`\`\`\n\n`;
  });

  // Headings
  md = md.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, lvl, inner) => {
    const hashes = '#'.repeat(Math.min(6, Math.max(1, Number(lvl) || 2)));
    const text = String(inner || '').replace(/<[^>]+>/g, '').trim();
    return `\n\n${hashes} ${text}\n\n`;
  });

  // Horizontal rules
  md = md.replace(/<hr\s*\/?>/gi, '\n\n---\n\n');

  // Blockquotes
  md = md.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => {
    const text = decodeHtmlEntities(String(inner || '').replace(/<\/?p[^>]*>/gi, '\n').replace(/<[^>]+>/g, ''))
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .map(l => `> ${l}`)
      .join('\n');
    return `\n\n${text}\n\n`;
  });

  // Lists (ordered & unordered)
  md = md.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner) => {
    let idx = 1;
    const items = String(inner || '').replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, li) => {
      const clean = String(li || '').replace(/\n+/g, ' ').trim();
      return `${idx++}. ${clean}\n`;
    });
    return `\n\n${items.replace(/<[^>]+>/g, '')}\n`;
  });
  md = md.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner) => {
    const items = String(inner || '').replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, li) => {
      const clean = String(li || '').replace(/\n+/g, ' ').trim();
      return `- ${clean}\n`;
    });
    return `\n\n${items.replace(/<[^>]+>/g, '')}\n`;
  });

  // Images & Links
  md = md.replace(/<img[^>]*src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*\/?>/gi, '![$2]($1)');
  md = md.replace(/<img[^>]*alt=["']([^"']*)["'][^>]*src=["']([^"']+)["'][^>]*\/?>/gi, '![$1]($2)');
  md = md.replace(/<img[^>]*src=["']([^"']+)["'][^>]*\/?>/gi, '![]($1)');
  md = md.replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, text) => {
    const cleanText = String(text || '').replace(/<[^>]+>/g, '').trim() || href;
    return `[${cleanText}](${href})`;
  });

  // Inline formatting
  md = md.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**');
  md = md.replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*');
  md = md.replace(/<(del|s)\b[^>]*>([\s\S]*?)<\/\1>/gi, '~~$2~~');
  md = md.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, '`$1`');

  // Line breaks & paragraphs
  md = md.replace(/<br\s*\/?>/gi, '  \n');
  md = md.replace(/<\/(p|div)>/gi, '\n\n');
  md = md.replace(/<(p|div)\b[^>]*>/gi, '');

  // Strip any remaining unknown tags safely
  md = md.replace(/<[^>]+>/g, '');
  md = decodeHtmlEntities(md);

  return md
    .split('\n')
    .map(line => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function normalizeMarkdownInput(raw: string): string {
  return htmlToMarkdown(raw);
}

function pushText(nodes: InlineNode[], value: string) {
  if (!value) return;
  const last = nodes[nodes.length - 1];
  if (last && last.type === 'text') {
    last.value += value;
  } else {
    nodes.push({ type: 'text', value });
  }
}

export function parseInline(input: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let i = 0;

  while (i < input.length) {
    // Hard line break: two spaces + \n or \ + \n
    if (input[i] === '\\' && input[i + 1] === '\n') {
      nodes.push({ type: 'break' });
      i += 2;
      continue;
    }
    if (input[i] === ' ' && input[i + 1] === ' ' && input[i + 2] === '\n') {
      nodes.push({ type: 'break' });
      i += 3;
      continue;
    }
    if (input[i] === '\n') {
      pushText(nodes, ' ');
      i += 1;
      continue;
    }

    // Backslash escape
    if (input[i] === '\\' && i + 1 < input.length && /[\\`*_{}[\]()#+\-.!~|>]/.test(input[i + 1])) {
      pushText(nodes, input[i + 1]);
      i += 2;
      continue;
    }

    // Inline code `...`
    if (input[i] === '`') {
      const rest = input.slice(i + 1);
      const closeIdx = rest.indexOf('`');
      if (closeIdx !== -1) {
        nodes.push({ type: 'code', value: rest.slice(0, closeIdx) });
        i += closeIdx + 2;
        continue;
      }
    }

    // Image ![alt](url "title")
    if (input[i] === '!' && input[i + 1] === '[') {
      const closeBracket = input.indexOf(']', i + 2);
      if (closeBracket !== -1 && input[closeBracket + 1] === '(') {
        const closeParen = findClosingParen(input, closeBracket + 2);
        if (closeParen !== -1) {
          const alt = input.slice(i + 2, closeBracket);
          const inner = input.slice(closeBracket + 2, closeParen).trim();
          const { url, title } = splitUrlAndTitle(inner);
          const safeSrc = sanitizeImageSrc(url);
          if (safeSrc) {
            nodes.push({ type: 'image', src: safeSrc, alt, title });
            i = closeParen + 1;
            continue;
          }
        }
      }
    }

    // Link [label](url)
    if (input[i] === '[') {
      const closeBracket = findMatchingBracket(input, i + 1);
      if (closeBracket !== -1 && input[closeBracket + 1] === '(') {
        const closeParen = findClosingParen(input, closeBracket + 2);
        if (closeParen !== -1) {
          const label = input.slice(i + 1, closeBracket);
          const inner = input.slice(closeBracket + 2, closeParen).trim();
          const { url } = splitUrlAndTitle(inner);
          const safeHref = sanitizeHref(url);
          if (safeHref) {
            nodes.push({ type: 'link', href: safeHref, children: parseInline(label) });
            i = closeParen + 1;
            continue;
          }
        }
      }
    }

    // Bold + Italic ***...*** or ___...___
    if (
      (input.startsWith('***', i) || input.startsWith('___', i)) &&
      input[i + 3] &&
      input[i + 3] !== ' '
    ) {
      const marker = input.slice(i, i + 3);
      const closeIdx = input.indexOf(marker, i + 3);
      if (closeIdx !== -1 && input[closeIdx - 1] !== ' ') {
        nodes.push({
          type: 'strong',
          children: [{ type: 'em', children: parseInline(input.slice(i + 3, closeIdx)) }]
        });
        i = closeIdx + 3;
        continue;
      }
    }

    // Bold **...** or __...__
    if (
      (input.startsWith('**', i) || input.startsWith('__', i)) &&
      input[i + 2] &&
      input[i + 2] !== ' '
    ) {
      const marker = input.slice(i, i + 2);
      const closeIdx = findClosingDoubleMarker(input, marker, i + 2);
      if (closeIdx !== -1) {
        nodes.push({
          type: 'strong',
          children: parseInline(input.slice(i + 2, closeIdx))
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // Strikethrough ~~...~~
    if (input.startsWith('~~', i) && input[i + 2] && input[i + 2] !== ' ') {
      const closeIdx = input.indexOf('~~', i + 2);
      if (closeIdx !== -1 && input[closeIdx - 1] !== ' ') {
        nodes.push({
          type: 'del',
          children: parseInline(input.slice(i + 2, closeIdx))
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // Italic *...* or _..._
    if ((input[i] === '*' || input[i] === '_') && input[i + 1] && input[i + 1] !== ' ' && input[i + 1] !== input[i]) {
      const marker = input[i];
      const prevChar = i > 0 ? input[i - 1] : ' ';
      const allowUnderscore = marker === '*' || !/[a-zA-Z0-9]/.test(prevChar);
      if (allowUnderscore) {
        const closeIdx = findClosingSingleMarker(input, marker, i + 1);
        if (closeIdx !== -1) {
          nodes.push({
            type: 'em',
            children: parseInline(input.slice(i + 1, closeIdx))
          });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    // Autolink https://... or http://...
    if (input.startsWith('https://', i) || input.startsWith('http://', i)) {
      const match = input.slice(i).match(/^https?:\/\/[^\s<>()]+/);
      if (match) {
        let url = match[0];
        while (/[.,;:!?)]$/.test(url)) {
          url = url.slice(0, -1);
        }
        const safeHref = sanitizeHref(url);
        if (safeHref) {
          nodes.push({ type: 'link', href: safeHref, children: [{ type: 'text', value: url }] });
          i += url.length;
          continue;
        }
      }
    }

    pushText(nodes, input[i]);
    i += 1;
  }

  return nodes;
}

function findMatchingBracket(str: string, start: number): number {
  let depth = 1;
  for (let i = start; i < str.length; i++) {
    if (str[i] === '\\') {
      i++;
      continue;
    }
    if (str[i] === '[') depth++;
    else if (str[i] === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findClosingParen(str: string, start: number): number {
  let depth = 1;
  for (let i = start; i < str.length; i++) {
    if (str[i] === '\\') {
      i++;
      continue;
    }
    if (str[i] === '(') depth++;
    else if (str[i] === ')') {
      depth--;
      if (depth === 0) return i;
    } else if (str[i] === '\n') {
      return -1;
    }
  }
  return -1;
}

function splitUrlAndTitle(raw: string): { url: string; title?: string } {
  const m = raw.match(/^(\S+?)(?:\s+["']([^"']*)["'])?$/);
  if (!m) return { url: raw };
  return { url: m[1].replace(/^<|>$/g, ''), title: m[2] };
}

function findClosingDoubleMarker(str: string, marker: string, start: number): number {
  for (let i = start; i < str.length - 1; i++) {
    if (str[i] === '\\') {
      i++;
      continue;
    }
    if (str[i] === '`') {
      const end = str.indexOf('`', i + 1);
      if (end !== -1) {
        i = end;
        continue;
      }
    }
    if (str.startsWith(marker, i) && str[i - 1] !== ' ') {
      return i;
    }
  }
  return -1;
}

function findClosingSingleMarker(str: string, marker: string, start: number): number {
  for (let i = start; i < str.length; i++) {
    if (str[i] === '\\') {
      i++;
      continue;
    }
    if (str[i] === '`') {
      const end = str.indexOf('`', i + 1);
      if (end !== -1) {
        i = end;
        continue;
      }
    }
    if (str[i] === marker && str[i + 1] !== marker && str[i - 1] !== ' ') {
      if (marker === '_' && i + 1 < str.length && /[a-zA-Z0-9]/.test(str[i + 1])) {
        continue;
      }
      return i;
    }
  }
  return -1;
}

function isTableSeparatorLine(line: string): Array<'left' | 'center' | 'right' | null> | null {
  const trimmed = line.trim();
  if (!trimmed.includes('|') && !trimmed.includes('-')) return null;
  const rawCells = splitTableRow(trimmed);
  if (rawCells.length === 0) return null;
  const aligns: Array<'left' | 'center' | 'right' | null> = [];
  for (const cell of rawCells) {
    const c = cell.trim();
    if (!/^:?-{3,}:?$/.test(c)) return null;
    if (c.startsWith(':') && c.endsWith(':')) aligns.push('center');
    else if (c.endsWith(':')) aligns.push('right');
    else if (c.startsWith(':')) aligns.push('left');
    else aligns.push(null);
  }
  return aligns;
}

function splitTableRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  const cells: string[] = [];
  let current = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') {
      current += '|';
      i++;
    } else if (s[i] === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += s[i];
    }
  }
  cells.push(current.trim());
  return cells;
}

function isBlockStarter(lines: string[], idx: number): boolean {
  const line = lines[idx];
  if (!line || !line.trim()) return true;
  if (/^\s*#{1,6}\s+/.test(line)) return true;
  if (/^\s*(```|~~~)/.test(line)) return true;
  if (/^\s*>\s?/.test(line)) return true;
  if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) return true;
  if (/^\s*([-*+])\s+/.test(line)) return true;
  if (/^\s*\d+\.\s+/.test(line)) return true;
  if (idx + 1 < lines.length && line.includes('|') && isTableSeparatorLine(lines[idx + 1])) return true;
  return false;
}

export function parseMarkdown(raw: string): MarkdownBlock[] {
  const normalized = normalizeMarkdownInput(raw);
  const lines = normalized.split('\n');
  const slugCounts = new Map<string, number>();

  const uniqueSlug = (text: string) => {
    const base = slugifyHeading(text);
    const count = slugCounts.get(base) || 0;
    slugCounts.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  };

  function parseBlocks(blockLines: string[]): MarkdownBlock[] {
    const blocks: MarkdownBlock[] = [];
    let i = 0;

    while (i < blockLines.length) {
      const line = blockLines[i];
      if (!line.trim()) {
        i++;
        continue;
      }

      // Fenced code block
      const fenceMatch = line.match(/^\s*(```+|~~~+)\s*([a-zA-Z0-9_+-]*)\s*$/);
      if (fenceMatch) {
        const fenceChar = fenceMatch[1][0];
        const fenceLen = fenceMatch[1].length;
        const lang = fenceMatch[2] || '';
        const codeLines: string[] = [];
        i++;
        while (i < blockLines.length) {
          const closeMatch = blockLines[i].match(new RegExp(`^\\s*${fenceChar}{${fenceLen},}\\s*$`));
          if (closeMatch) {
            i++;
            break;
          }
          codeLines.push(blockLines[i]);
          i++;
        }
        blocks.push({ type: 'code', lang, value: codeLines.join('\n') });
        continue;
      }

      // Horizontal rule
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
        blocks.push({ type: 'hr' });
        i++;
        continue;
      }

      // Heading
      const headingMatch = line.match(/^\s*(#{1,6})\s+(.*?)\s*#*\s*$/);
      if (headingMatch) {
        const level = headingMatch[1].length as 1 | 2 | 3 | 4 | 5 | 6;
        const text = headingMatch[2].trim();
        blocks.push({
          type: 'heading',
          level,
          id: uniqueSlug(text),
          text,
          children: parseInline(text)
        });
        i++;
        continue;
      }

      // Blockquote
      if (/^\s*>\s?/.test(line)) {
        const quoteLines: string[] = [];
        while (i < blockLines.length && /^\s*>\s?/.test(blockLines[i])) {
          quoteLines.push(blockLines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        blocks.push({
          type: 'blockquote',
          children: parseBlocks(quoteLines)
        });
        continue;
      }

      // Table
      if (i + 1 < blockLines.length && blockLines[i].includes('|')) {
        const alignments = isTableSeparatorLine(blockLines[i + 1]);
        if (alignments) {
          const headerCells = splitTableRow(blockLines[i]).map(c => parseInline(c));
          i += 2;
          const rows: InlineNode[][][] = [];
          while (i < blockLines.length && blockLines[i].trim() && blockLines[i].includes('|')) {
            const rowCells = splitTableRow(blockLines[i]);
            rows.push(
              alignments.map((_, colIdx) => parseInline(rowCells[colIdx] || ''))
            );
            i++;
          }
          blocks.push({
            type: 'table',
            headers: alignments.map((_, colIdx) => headerCells[colIdx] || []),
            alignments,
            rows
          });
          continue;
        }
      }

      // List (unordered or ordered)
      const ulMatch = line.match(/^(\s*)([-*+])\s+(.*)$/);
      const olMatch = line.match(/^(\s*)(\d+)\.\s+(.*)$/);
      if (ulMatch || olMatch) {
        const ordered = Boolean(olMatch);
        const baseIndent = (ulMatch || olMatch)![1].length;
        const start = olMatch ? Math.max(1, Number(olMatch[2]) || 1) : 1;
        const items: MarkdownListItem[] = [];

        while (i < blockLines.length) {
          const cur = blockLines[i];
          if (!cur.trim()) {
            // Stop list if next non-empty line is not a list item at this level
            let nextIdx = i + 1;
            while (nextIdx < blockLines.length && !blockLines[nextIdx].trim()) nextIdx++;
            if (nextIdx >= blockLines.length) break;
            const nextLine = blockLines[nextIdx];
            const nextListMatch = ordered
              ? nextLine.match(/^(\s*)\d+\.\s+/)
              : nextLine.match(/^(\s*)[-*+]\s+/);
            if (!nextListMatch || nextListMatch[1].length < baseIndent) break;
            i = nextIdx;
            continue;
          }

          const itemMatch = ordered
            ? cur.match(/^(\s*)(\d+)\.\s+(.*)$/)
            : cur.match(/^(\s*)([-*+])\s+(.*)$/);

          if (!itemMatch || itemMatch[1].length !== baseIndent) {
            break;
          }

          let firstText = itemMatch[3];
          let checked: boolean | undefined;
          const taskMatch = firstText.match(/^\[([ xX])\]\s+(.*)$/);
          if (taskMatch) {
            checked = taskMatch[1].toLowerCase() === 'x';
            firstText = taskMatch[2];
          }

          const itemSubLines: string[] = [firstText];
          i++;

          while (i < blockLines.length) {
            const sub = blockLines[i];
            if (!sub.trim()) break;
            const subIndent = (sub.match(/^(\s*)/)?.[1] || '').length;
            const sameLevelItem = ordered
              ? sub.match(/^(\s*)\d+\.\s+/)
              : sub.match(/^(\s*)[-*+]\s+/);
            if (sameLevelItem && sameLevelItem[1].length <= baseIndent) break;
            if (subIndent > baseIndent) {
              itemSubLines.push(sub.slice(Math.min(sub.length, baseIndent + 2)));
              i++;
              continue;
            }
            if (!isBlockStarter(blockLines, i)) {
              itemSubLines.push(sub.trim());
              i++;
              continue;
            }
            break;
          }

          items.push({
            checked,
            children: parseBlocks(itemSubLines)
          });
        }

        blocks.push({ type: 'list', ordered, start, items });
        continue;
      }

      // Standalone figure image line: ![alt](src "title")
      const figMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (figMatch) {
        const { url, title } = splitUrlAndTitle(figMatch[2].trim());
        const safeSrc = sanitizeImageSrc(url);
        if (safeSrc) {
          blocks.push({
            type: 'figure',
            src: safeSrc,
            alt: figMatch[1].trim(),
            title
          });
          i++;
          continue;
        }
      }

      // Paragraph
      const paraLines: string[] = [line];
      i++;
      while (i < blockLines.length && blockLines[i].trim() && !isBlockStarter(blockLines, i)) {
        paraLines.push(blockLines[i]);
        i++;
      }
      blocks.push({
        type: 'paragraph',
        children: parseInline(paraLines.join('\n'))
      });
    }

    return blocks;
  }

  return parseBlocks(lines);
}

export function extractHeadings(raw: string): Array<{ id: string; text: string; level: number }> {
  const blocks = parseMarkdown(raw);
  const headings: Array<{ id: string; text: string; level: number }> = [];
  for (const b of blocks) {
    if (b.type === 'heading' && b.level >= 2 && b.level <= 4) {
      headings.push({ id: b.id, text: b.text, level: b.level });
    }
  }
  return headings;
}

export function stripMarkdown(raw: string): string {
  const md = normalizeMarkdownInput(raw);
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*+]\s+(\[[ xX]\]\s+)?/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function estimateReadingStats(raw: string): { words: number; minutes: number } {
  const plain = stripMarkdown(raw);
  if (!plain) return { words: 0, minutes: 1 };
  const words = plain.split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return { words, minutes };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateReadingStats,
  extractHeadings,
  htmlToMarkdown,
  parseInline,
  parseMarkdown,
  sanitizeHref,
  stripMarkdown
} from './markdown.ts';

test('parses headings, paragraphs, lists, quotes, tables, and code blocks', () => {
  const md = [
    '## 1. Choisir un sujet',
    '',
    'Un **bon sujet** avec *précision* et `norme APA`.',
    '',
    '- Critère un',
    '- Critère deux',
    '',
    '> Conseil clé pour la soutenance.',
    '',
    '| Étape | Durée |',
    '| :--- | ---: |',
    '| Plan | 3 jours |',
    '',
    '```ts',
    'const ok = true;',
    '```'
  ].join('\n');

  const blocks = parseMarkdown(md);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'list');
  assert.equal(blocks[3].type, 'blockquote');
  assert.equal(blocks[4].type, 'table');
  assert.equal(blocks[5].type, 'code');

  const headings = extractHeadings(md);
  assert.equal(headings.length, 1);
  assert.equal(headings[0].id, '1-choisir-un-sujet');
});

test('converts legacy HTML articles to clean Markdown', () => {
  const html =
    '<p>Intro <strong>importante</strong>.</p><h3>Section 1</h3><ul><li>Point A</li><li>Point B</li></ul>';
  const md = htmlToMarkdown(html);
  assert.match(md, /Intro \*\*importante\*\*\./);
  assert.match(md, /### Section 1/);
  assert.match(md, /- Point A/);
  assert.match(md, /- Point B/);

  // Leaves existing Markdown untouched
  const pureMd = '## Titre\n\nParagraphe avec **gras**.';
  assert.equal(htmlToMarkdown(pureMd), pureMd);
});

test('blocks unsafe javascript and data URLs in links and images', () => {
  assert.equal(sanitizeHref('javascript:alert(1)'), '');
  assert.equal(sanitizeHref('https://wemantche.com/guide'), 'https://wemantche.com/guide');
  assert.equal(sanitizeHref('/catalogue'), '/catalogue');

  const inline = parseInline('[Cliquez](javascript:alert(1)) et ![img](data:text/html,evil)');
  assert.equal(inline.some(n => n.type === 'link' || n.type === 'image'), false);
});

test('computes reading time and stripped plain text', () => {
  const md = '## Titre\n\nVoici **un texte** avec [un lien](https://example.com).';
  assert.equal(stripMarkdown(md), 'Titre Voici un texte avec un lien.');
  const stats = estimateReadingStats(md);
  assert.equal(stats.words, 7);
  assert.equal(stats.minutes, 1);
});

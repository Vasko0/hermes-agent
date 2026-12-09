/**
 * Writes every exported page's own share card. A page's metadata already points og:image at
 * /docs/og/<page>.png (pageCardHref in src/lib/og-card.ts); this renders that file from the page's
 * og:title, og:description and top sidebar section. A title the card font cannot draw gets a copy
 * of the site-wide card, so no og:image URL is left dangling.
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { SITE_CARD, topSection } from '../../src/lib/og-card.ts';
import { publicHref, SITE_URL } from '../../src/lib/urls.ts';
import { cardPng } from './card.mjs';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export const decode = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);

const meta = (html, key) => {
  const raw = html.match(new RegExp(`<meta[^>]*property="${key}"[^>]*content="([^"]*)"`))?.[1];
  return raw === undefined ? undefined : decode(raw);
};

const CARD_PREFIX = `${SITE_URL}${publicHref('/og/')}`;

/** What an exported page's card shows and where it goes, or null when the page has no card of its own. */
export function pageCard(html) {
  const image = meta(html, 'og:image');
  const title = meta(html, 'og:title');
  if (!image?.startsWith(CARD_PREFIX) || !title) return null;
  const file = image.slice(CARD_PREFIX.length);
  const route = file.replace(/\.png$/, '');
  return { file, text: { title, section: topSection(route), description: meta(html, 'og:description') } };
}

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.html'))
    .map((entry) => path.join(entry.parentPath, entry.name));
}

export function writeShareCards(outputDir) {
  const ogDir = path.join(outputDir, 'og');
  const siteCard = path.join(outputDir, SITE_CARD);
  const written = new Set();
  let fallbacks = 0;
  for (const file of htmlFiles(outputDir)) {
    const card = pageCard(readFileSync(file, 'utf8'));
    if (!card || written.has(card.file)) continue;
    const target = path.join(ogDir, card.file);
    mkdirSync(path.dirname(target), { recursive: true });
    const png = cardPng(card.text);
    if (png) {
      writeFileSync(target, png);
    } else {
      copyFileSync(siteCard, target);
      fallbacks++;
    }
    written.add(card.file);
  }
  return { cards: written.size, fallbacks };
}

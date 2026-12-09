/**
 * One docs page's share card: the page title, its sidebar section and its description, set over a
 * pre-rendered background (navy field, pixel wordmark masthead, wing, footer, tone ramp; see
 * design/README.md). Text is drawn as glyph outlines, so the rasteriser needs no fonts.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import opentype from 'opentype.js';
import UPNG from 'upng-js';

const W = 1200;
const H = 630;
const LEFT = 100;
const INK = '#f2f2f2';
const NAVY = '#00002e';
const DESC_INK = 'rgb(207,207,242)';
const TITLE_MAX_W = 740;
const DESC_MAX_W = 1000;
const DEFAULT_DESCRIPTION = 'Hermes Agent documentation. The self-improving AI agent.';

const assets = path.join(path.dirname(fileURLToPath(import.meta.url)), 'assets');

export function loadFont(file) {
  const buf = readFileSync(path.join(assets, 'fonts', file));
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

let fonts;
let background;

function loaded() {
  fonts ??= {
    title: loadFont('oswald-300.ttf'),
    label: loadFont('mona-sans-condensed-500.ttf'),
    body: loadFont('mona-sans-400.ttf'),
  };
  background ??= `data:image/png;base64,${readFileSync(path.join(assets, 'page-bg.png')).toString('base64')}`;
  return { fonts, background };
}

/** True when every character of `text` has a glyph in `font` (Oswald has no CJK or arrows). */
export const covers = (font, text) => [...text].every((ch) => /\s/.test(ch) || font.charToGlyphIndex(ch) > 0);

/**
 * Glyph-by-glyph layout with pair kerning. opentype.js 2.0's own text shaping (getAdvanceWidth or
 * getPath on a string) throws on the ccmp lookups in Oswald and Mona Sans, and the cards need no
 * substitutions.
 */
function layout(font, text, size, spacing = 0) {
  const scale = size / font.unitsPerEm;
  const glyphs = [...text].map((ch) => font.charToGlyph(ch));
  const xs = [];
  let x = 0;
  glyphs.forEach((glyph, i) => {
    if (i > 0) x += font.getKerningValue(glyphs[i - 1], glyph) * scale + spacing;
    xs.push(x);
    x += (glyph.advanceWidth ?? 0) * scale;
  });
  return { glyphs, xs, width: x };
}

export const width = (font, text, size, spacing = 0) => layout(font, text, size, spacing).width;

const n = (v) => String(Math.round(v * 100) / 100);

/** SVG path data for a glyph outline. Written here because opentype.js 2.0's toPathData prints NaN
 * when a coordinate's fractional part is small enough to stringify in exponent form (5.7e-14). */
function pathData(commands) {
  return commands.map((c) => {
    if (c.type === 'M' || c.type === 'L') return `${c.type}${n(c.x)} ${n(c.y)}`;
    if (c.type === 'Q') return `Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}`;
    if (c.type === 'C') return `C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}`;
    return 'Z';
  }).join('');
}

function textPath(font, text, x, y, size, fill, spacing = 0) {
  const { glyphs, xs } = layout(font, text, size, spacing);
  const d = glyphs.map((glyph, i) => pathData(glyph.getPath(x + xs[i], y, size, {}, font).commands)).join('');
  return `<path fill="${fill}" d="${d}"/>`;
}

/** Greedy word wrap into at most `max` lines; the last line ends in an ellipsis when text is cut. */
export function wrap(font, text, size, maxW, max) {
  const lines = [];
  let cur = '';
  for (const word of text.trim().split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && width(font, next, size) > maxW) {
      lines.push(cur);
      cur = word;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  let last = kept[max - 1];
  while (last && width(font, `${last}…`, size) > maxW) last = last.replace(/\s*\S+$/, '');
  kept[max - 1] = `${last}…`;
  return kept;
}

/** The title's size and lines: one line from 168 px down to 96 px, else two lines from 76 px down to
 * 56 px (two lines taller than that would run into the section chip). */
export function fitTitle(font, title) {
  for (let size = 168; size >= 96; size -= 4) {
    if (width(font, title, size) <= TITLE_MAX_W) return { size, lines: [title] };
  }
  for (let size = 76; size >= 56; size -= 4) {
    const lines = wrap(font, title, size, TITLE_MAX_W, 2);
    if (!lines[1]?.endsWith('…')) return { size, lines };
  }
  return { size: 56, lines: wrap(font, title, 56, TITLE_MAX_W, 2) };
}

/** The card as SVG, or null when the title has characters the display font cannot draw. */
export function cardSvg({ title: rawTitle, section: rawSection = '', description: rawDescription = '' }) {
  const { fonts: f, background: bg } = loaded();
  const title = rawTitle.trim();
  if (!title || !covers(f.title, title)) return null;

  const sectionText = rawSection.trim();
  const section = sectionText && sectionText.toLowerCase() !== title.toLowerCase() && covers(f.label, sectionText)
    ? sectionText.toUpperCase()
    : '';
  const descriptionText = rawDescription.trim() || DEFAULT_DESCRIPTION;
  const description = covers(f.body, descriptionText) ? descriptionText : DEFAULT_DESCRIPTION;

  const out = [];
  if (section) {
    const size = 22;
    const pad = size * 0.45;
    const h = size * 1.45;
    const w = width(f.label, section, size, 1.5);
    out.push(`<rect x="${LEFT}" y="${n(172 - h * 0.74)}" width="${n(w + pad * 2)}" height="${n(h)}" fill="${INK}"/>`);
    out.push(textPath(f.label, section, LEFT + pad, 172, size, NAVY, 1.5));
  }

  const { size, lines } = fitTitle(f.title, title);
  const lead = size * 1.02;
  const lastBaseline = lines.length > 1 ? 346 : section ? 336 : 330;
  const firstBaseline = lastBaseline - lead * (lines.length - 1);
  lines.forEach((line, i) => out.push(textPath(f.title, line, LEFT - 6, firstBaseline + i * lead, size, INK)));

  const descLines = wrap(f.body, description, 29, DESC_MAX_W, 2);
  const descTop = descLines.length === 1 ? 414 : lines.length > 1 ? 401 : 392;
  descLines.forEach((line, i) => out.push(textPath(f.body, line, LEFT, descTop + i * 37, 29, DESC_INK)));

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
    `<image href="${bg}" x="0" y="0" width="${W}" height="${H}"/>`,
    ...out,
    '</svg>',
  ].join('');
}

/** The card as a PNG. A 256-colour palette cuts a card from about 200 KB to 50 KB with no visible
 * change: it is a few flat colours plus anti-aliasing. */
export function cardPng(text) {
  const svg = cardSvg(text);
  if (!svg) return null;
  const image = new Resvg(svg, { fitTo: { mode: 'original' } }).render();
  return Buffer.from(UPNG.encode([new Uint8Array(image.pixels).buffer], image.width, image.height, 256));
}

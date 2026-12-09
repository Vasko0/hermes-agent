import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cardSvg, fitTitle, loadFont, width, wrap } from '../scripts/og-cards/card.mjs';
import { pageCard, writeShareCards } from '../scripts/og-cards/index.mjs';
import { pageCardHref, topSection } from '../src/lib/og-card.ts';

const oswald = loadFont('oswald-300.ttf');

const page = ({ title, image, description = 'Run Hermes &amp; its tools from a native app' }) => `<html><head>
<meta property="og:title" content="${title}"/>
<meta property="og:description" content="${description}"/>
<meta property="og:image" content="${image}"/>
</head><body></body></html>`;

test('English pages get a card under /docs/og; Chinese pages and the docs home do not', () => {
  assert.equal(pageCardHref('/user-guide/desktop'), '/docs/og/user-guide/desktop.png');
  assert.equal(pageCardHref('/integrations/'), '/docs/og/integrations.png');
  assert.equal(pageCardHref('/zh-Hans/user-guide/desktop'), undefined);
  assert.equal(pageCardHref('/'), undefined);
});

test("a page's section is its top-level sidebar category, including for a category's index page", () => {
  assert.equal(topSection('user-guide/desktop'), 'Using Hermes');
  assert.equal(topSection('getting-started/quickstart'), 'Getting Started');
  assert.equal(topSection('integrations'), topSection('integrations/nous-portal'));
  assert.ok(topSection('integrations'));
  assert.equal(topSection('user-stories'), undefined);
});

test('an exported page yields its card file and decoded text', () => {
  const html = page({ title: 'Hermes Desktop', image: 'https://hermesagent.com/docs/og/user-guide/desktop.png' });
  assert.deepEqual(pageCard(html), {
    file: 'user-guide/desktop.png',
    text: { title: 'Hermes Desktop', section: 'Using Hermes', description: 'Run Hermes & its tools from a native app' },
  });
  assert.equal(pageCard(page({ title: 'Docs', image: 'https://hermesagent.com/docs/img/og/docs.png' })), null);
});

test('a title the display font cannot draw has no card of its own', () => {
  assert.equal(cardSvg({ title: '集成' }), null);
  assert.equal(cardSvg({ title: 'Relay ↔ Connector Contract' }), null);
  assert.match(cardSvg({ title: 'Integrations' }), /^<svg/);
});

test('long titles fit the title column on at most two lines', () => {
  const { size, lines } = fitTitle(oswald, 'Running Hermes on a Raspberry Pi behind a corporate proxy with SSO');
  assert.equal(lines.length, 2);
  for (const line of lines) assert.ok(width(oswald, line, size) <= 740);
  assert.deepEqual(fitTitle(oswald, 'Integrations').lines, ['Integrations']);
});

test('wrapped text that runs long ends in an ellipsis', () => {
  const lines = wrap(oswald, 'one two three four five six seven eight nine ten', 40, 200, 2);
  assert.equal(lines.length, 2);
  assert.ok(lines[1].endsWith('…'));
});

test('the export gets a PNG for every card URL, and the site card where the title cannot be drawn', (t) => {
  const out = mkdtempSync(join(tmpdir(), 'docs-og-cards-'));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const write = (route, html) => {
    mkdirSync(join(out, route), { recursive: true });
    writeFileSync(join(out, route, 'index.html'), html);
  };
  mkdirSync(join(out, 'img/og'), { recursive: true });
  writeFileSync(join(out, 'img/og/docs.png'), 'site card');
  write('user-guide/desktop', page({ title: 'Hermes Desktop', image: 'https://hermesagent.com/docs/og/user-guide/desktop.png' }));
  write('developer-guide/relay', page({ title: 'Relay ↔ Connector', image: 'https://hermesagent.com/docs/og/developer-guide/relay.png' }));
  write('zh-Hans/user-guide/desktop', page({ title: '桌面', image: 'https://hermesagent.com/docs/img/og/docs.png' }));

  assert.deepEqual(writeShareCards(out), { cards: 2, fallbacks: 1 });
  const png = readFileSync(join(out, 'og/user-guide/desktop.png'));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.equal(readFileSync(join(out, 'og/developer-guide/relay.png'), 'utf8'), 'site card');
  assert.ok(!existsSync(join(out, 'og/zh-Hans')));
});

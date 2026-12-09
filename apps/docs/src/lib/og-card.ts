import navigation from './navigation-data.ts';
import type { NavigationItem } from './navigation-types';
import { publicHref, splitLocalePath } from './urls.ts';

/** The site-wide share card, and the loop every page shares as og:video (scripts/og-cards/design). */
export const SITE_CARD = '/img/og/docs.png';
export const SITE_VIDEO = '/img/og/docs.mp4';

/**
 * Where a page's own share card lives: /docs/og/<page>.png, written by scripts/og-cards after the
 * export. English pages only (the card fonts have no CJK); the docs home keeps the site-wide card.
 */
export function pageCardHref(pageUrl: string): string | undefined {
  const { locale, path } = splitLocalePath(pageUrl);
  if (locale !== 'en' || path === '/') return undefined;
  return publicHref(`/og${path.replace(/\/+$/, '')}.png`);
}

function contains(item: NavigationItem, id: string): boolean {
  if (typeof item === 'string') return item === id;
  if (item.type === 'doc') return item.id === id;
  if (item.type === 'link') return false;
  return item.link?.id === id || item.items.some((child) => contains(child, id));
}

/** The top-level sidebar category a page sits in, for its card's section chip. */
export function topSection(pagePath: string, items: NavigationItem[] = navigation.docs): string | undefined {
  const id = pagePath.replace(/^\/+|\/+$/g, '');
  for (const item of items) {
    if (typeof item === 'string' || item.type !== 'category') continue;
    if (contains(item, id) || contains(item, `${id}/index`)) return item.label;
  }
  return undefined;
}

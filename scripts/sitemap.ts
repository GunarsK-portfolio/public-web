import { BOSS_KINDS } from '../src/game/world/bosses.ts'
import { SITE } from '../src/site.ts'

export interface SitemapPage {
  path: string
  // When the page last changed; a fixed page claims no date
  lastmod?: string
}

// The pages that exist whatever the API holds
export const FIXED_PAGES = [
  '/',
  '/resume',
  '/projects',
  '/miniatures',
  '/bosses',
  ...BOSS_KINDS.map((kind) => `/bosses/${kind}`),
  '/contact',
]

const urlElement = ({ path, lastmod }: SitemapPage): string =>
  [
    '  <url>',
    `    <loc>${SITE.url}${path}</loc>`,
    ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
    '  </url>',
  ].join('\n')

export const buildSitemap = (apiPages: SitemapPage[] = []): string =>
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...FIXED_PAGES.map((path) => ({ path })), ...apiPages].map(urlElement).join('\n')}
</urlset>
`

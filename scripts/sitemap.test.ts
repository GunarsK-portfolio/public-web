import { describe, it, expect } from 'vitest'
import { BOSS_KINDS } from '../src/game/world/bosses.ts'
import { SITE } from '../src/site.ts'
import { FIXED_PAGES, buildSitemap } from './sitemap.ts'

// Each <url> of a sitemap, which must parse as XML
const urlsOf = (xml: string) => {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  expect(doc.querySelector('parsererror')).toBeNull()
  return [...doc.querySelectorAll('url')].map((url) => ({
    loc: url.querySelector('loc')?.textContent,
    lastmod: url.querySelector('lastmod')?.textContent,
  }))
}

describe('buildSitemap', () => {
  it('lists the fixed pages, undated, when the API gave none', () => {
    expect(urlsOf(buildSitemap())).toEqual(
      FIXED_PAGES.map((path) => ({ loc: `${SITE.url}${path}`, lastmod: undefined }))
    )
  })

  it('lists the page of each boss', () => {
    const locs = urlsOf(buildSitemap()).map((url) => url.loc)
    for (const kind of BOSS_KINDS) expect(locs).toContain(`${SITE.url}/bosses/${kind}`)
  })

  it('adds the API pages after the fixed ones, each with its last change', () => {
    const urls = urlsOf(
      buildSitemap([
        { path: '/projects/portfolio', lastmod: '2026-12-21T10:10:15.200858Z' },
        { path: '/miniatures/themes/1', lastmod: '2026-12-21T10:01:07.875381Z' },
      ])
    )

    expect(urls.slice(0, FIXED_PAGES.length).map((url) => url.loc)).toEqual(
      FIXED_PAGES.map((path) => `${SITE.url}${path}`)
    )
    expect(urls.slice(FIXED_PAGES.length)).toEqual([
      { loc: `${SITE.url}/projects/portfolio`, lastmod: '2026-12-21T10:10:15.200858Z' },
      { loc: `${SITE.url}/miniatures/themes/1`, lastmod: '2026-12-21T10:01:07.875381Z' },
    ])
  })
})

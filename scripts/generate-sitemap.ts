import fs from 'fs'
import path from 'path'
import type { MiniatureTheme, Project } from '../src/types/api.ts'
import { FIXED_PAGES, buildSitemap, type SitemapPage } from './sitemap.ts'

// Absolute public API URL; the app's same-origin VITE_API_URL is unusable at build time
const apiUrl = process.env.SITEMAP_API_URL

const fetchJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status} ${response.statusText}`)
  }
  return (await response.json()) as T
}

const latest = (first: string, ...rest: string[]): string =>
  rest.reduce((newest, date) => (Date.parse(date) > Date.parse(newest) ? date : newest), first)

const fetchApiPages = async (api: string): Promise<SitemapPage[]> => {
  const [projects, themeList] = await Promise.all([
    fetchJson<Project[]>(`${api}/projects`),
    fetchJson<MiniatureTheme[]>(`${api}/miniatures/themes`),
  ])
  // Only the theme by id carries its miniatures
  const themes = await Promise.all(
    themeList.map((theme) => fetchJson<MiniatureTheme>(`${api}/miniatures/themes/${theme.id}`))
  )
  const miniatures = themes.flatMap((theme) => theme.miniatures ?? [])

  return [
    ...projects.map((p) => ({ path: `/projects/${p.slug}`, lastmod: p.updatedAt })),
    // A theme's page lists its miniatures, so it changes with them
    ...themes.map((t) => ({
      path: `/miniatures/themes/${t.id}`,
      lastmod: latest(t.updatedAt, ...(t.miniatures ?? []).map((m) => m.updatedAt)),
    })),
    ...miniatures.map((m) => ({ path: `/miniatures/projects/${m.id}`, lastmod: m.updatedAt })),
  ]
}

let apiPages: SitemapPage[] = []
if (apiUrl) {
  try {
    apiPages = await fetchApiPages(apiUrl)
  } catch (error) {
    console.warn('The API at %s failed:', apiUrl, error)
  }
} else {
  console.log('SITEMAP_API_URL is not set')
}

const outputPath = path.resolve(import.meta.dirname, '../public/sitemap.xml')
fs.writeFileSync(outputPath, buildSitemap(apiPages))
console.log(
  `Sitemap written to ${outputPath}: ${FIXED_PAGES.length} fixed pages, ${apiPages.length} from the API`
)

import { useHead } from '@unhead/vue'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

const BASE_URL = 'https://gunarsk.com'
export const SITE_NAME = 'Gunārs Kunakovs'
const DEFAULT_DESCRIPTION =
  'Full-stack developer specializing in Go, Vue.js, and cloud technologies.'
const DEFAULT_IMAGE = `${BASE_URL}/og-image.png`

type SeoValue = MaybeRefOrGetter<string | null | undefined>

interface SeoOptions {
  title: SeoValue
  description?: SeoValue
  image?: SeoValue
  // Current path, for the canonical URL
  path?: SeoValue
  noindex?: boolean
}

// Sets the page title and its SEO meta tags
export function useSeoMeta({ title, description, image, path, noindex = false }: SeoOptions) {
  const pathUrl = computed(() => {
    const p = toValue(path)
    return p ? `${BASE_URL}${p}` : ''
  })

  useHead({
    title: computed(() => {
      const t = toValue(title)
      return t ? `${t} | ${SITE_NAME}` : `${SITE_NAME} - Full-Stack Developer`
    }),
    meta: computed(() => {
      const t = toValue(title) || SITE_NAME
      const d = toValue(description) || DEFAULT_DESCRIPTION
      const img = toValue(image) || DEFAULT_IMAGE
      const absoluteImg = img.startsWith('http') ? img : `${BASE_URL}${img}`

      const tags = [
        { name: 'description', content: d },
        // Robots
        ...(noindex ? [{ name: 'robots', content: 'noindex, nofollow' }] : []),
        // Open Graph
        { property: 'og:title', content: t },
        { property: 'og:description', content: d },
        { property: 'og:image', content: absoluteImg },
        { property: 'og:url', content: pathUrl.value || BASE_URL },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: SITE_NAME },
        { property: 'og:locale', content: 'en_US' },
        // Twitter Card
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: t },
        { name: 'twitter:description', content: d },
        { name: 'twitter:image', content: absoluteImg },
      ]

      return tags
    }),
    link: computed(() => (pathUrl.value ? [{ rel: 'canonical', href: pathUrl.value }] : [])),
  })
}

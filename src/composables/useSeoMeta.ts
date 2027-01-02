import { useHead } from '@unhead/vue'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { SITE } from '../site'

type SeoValue = MaybeRefOrGetter<string | null | undefined>

interface SeoOptions {
  // Each falls back to the route's title or the site's own
  title?: SeoValue
  description?: SeoValue
  image?: SeoValue
  noindex?: boolean
}

// Sets the page title and its SEO meta tags
export const useSeoMeta = ({ title, description, image, noindex = false }: SeoOptions = {}) => {
  const route = useRoute()
  const router = useRouter()

  // The route's own path, so /resume/ names /resume
  const url = computed(() => {
    const { name, params, path } = route
    return noindex ? undefined : `${SITE.url}${name ? router.resolve({ name, params }).path : path}`
  })
  const pageTitle = computed(() => toValue(title) || route.meta.title)

  useHead({
    title: computed(() => `${pageTitle.value} | ${SITE.name}`),
    meta: computed(() => {
      const t = pageTitle.value
      const d = toValue(description) || SITE.description
      const img = toValue(image) || SITE.image
      const absoluteImg = img.startsWith('http') ? img : `${SITE.url}${img}`

      return [
        { name: 'description', content: d },
        // Robots
        ...(noindex ? [{ name: 'robots', content: 'noindex, nofollow' }] : []),
        // Open Graph
        { property: 'og:title', content: t },
        { property: 'og:description', content: d },
        { property: 'og:image', content: absoluteImg },
        { property: 'og:url', content: url.value ?? SITE.url },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: SITE.name },
        { property: 'og:locale', content: 'en_US' },
        // Twitter Card
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: t },
        { name: 'twitter:description', content: d },
        { name: 'twitter:image', content: absoluteImg },
      ]
    }),
    link: computed(() => (url.value ? [{ rel: 'canonical', href: url.value }] : [])),
  })
}

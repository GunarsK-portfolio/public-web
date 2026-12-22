import { START_LOCATION, type RouteLocationNormalized, type Router } from 'vue-router'
import { useToast } from '../composables/useToast'
import { readStored, store } from '../utils/storage'

// Once for each file, so one that stays missing cannot loop. Without a connection a reload would only lose the page
const canReload = ({ payload }: VitePreloadErrorEvent) => {
  const key = `missing-chunk ${payload.message}`
  if (!navigator.onLine || readStored(key, 'sessionStorage') !== null) return false
  return store(key, '', 'sessionStorage')
}

// A tab opened before a release asks for files that are gone: it reloads, on the page the visitor was going to
export const recoverFailedLoads = (router: Router, reload = () => window.location.reload()) => {
  const toast = useToast()
  let target: RouteLocationNormalized | undefined
  let isReloading = false

  router.beforeEach((to) => {
    target = to
  })

  window.addEventListener('vite:preloadError', (event) => {
    if (!canReload(event)) return
    event.preventDefault()
    isReloading = true
    // The address changes only once a page has loaded
    if (target && target.path !== window.location.pathname) {
      window.history.pushState(null, '', target.fullPath)
    }
    reload()
  })

  router.onError((error, to) => {
    target = undefined
    if (isReloading) {
      isReloading = false
      return
    }
    console.error(error)
    // Nothing is on the screen yet, and the plain version is in the main file
    if (to.name === 'Play' && router.currentRoute.value === START_LOCATION) {
      void router.replace({ name: 'Resume' })
    } else {
      toast.error('The page did not load. Try again.')
    }
  })
}

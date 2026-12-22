import { START_LOCATION, type RouteLocationNormalized, type Router } from 'vue-router'
import { useToast } from '../composables/useToast'
import { reloadForMissingChunk } from '../utils/missingChunk'

const NOT_LOADED = 'The page did not load. Try again.'

// When a page's file does not load: reloads on that page, else says so
export const recoverFailedLoads = (router: Router, reload = () => window.location.reload()) => {
  const toast = useToast()
  let target: RouteLocationNormalized | undefined

  router.beforeEach((to) => {
    target = to
  })
  router.afterEach((_to, _from, failure) => {
    if (!failure) toast.clear(NOT_LOADED)
  })

  router.onError((error: Error, to) => {
    // The visitor has gone to another page since
    if (to !== target) return

    const reloadThere = () => {
      // The address changes only once a page has loaded
      if (to.path !== window.location.pathname) window.history.pushState(null, '', to.fullPath)
      reload()
    }
    if (reloadForMissingChunk(error, reloadThere)) return

    console.error(error)
    // Nothing is on the screen yet, and the plain version is in the main file
    if (to.name === 'Play' && router.currentRoute.value === START_LOCATION) {
      void router.replace({ name: 'Resume' })
    } else {
      toast.error(NOT_LOADED)
    }
  })
}

import { onScopeDispose, ref, shallowRef } from 'vue'
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import { isAxiosError } from 'axios'

// Waits before each retry of a network or gateway failure: four calls over about 7 seconds
const RETRY_DELAYS_MS = [0, 2000, 5000]
const RETRY_STATUSES = new Set([408, 502, 503, 504])
const UNEXPECTED = 'An unexpected error occurred.'
export const UNREACHABLE = 'Unable to connect to the server.'

const statusOf = (error: unknown) => (isAxiosError(error) ? error.response?.status : undefined)

const isRetryable = (error: unknown) => {
  if (!isAxiosError(error)) return false
  return !error.response || RETRY_STATUSES.has(error.response.status)
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const fetchWithRetry = async <T>(fetcher: () => Promise<T>) => {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await fetcher()
    } catch (error) {
      if (!isRetryable(error)) throw error
      await sleep(delay)
    }
  }
  return fetcher()
}

// The API's own `error` text, else what kind of failure it was
const messageOf = (error: unknown) => {
  if (!isAxiosError(error)) return UNEXPECTED
  if (!error.response) return UNREACHABLE
  const body: unknown = error.response.data
  const text = typeof body === 'object' && body !== null && 'error' in body ? body.error : undefined
  return typeof text === 'string' && text ? text : UNEXPECTED
}

// route.path is percent-encoded and the router encodes params again; a malformed escape stays as typed
const decodeSegment = (segment: string) => {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

// False when it leaves the failure to the page; else whether the other page opened
type FailureRoute = (failure: unknown) => false | Promise<boolean>

// A 403 opens the forbidden page; for the one item a page shows, a 400 or 404 opens the 404 page at the same URL
export const useFailureRoute = ({ item = false } = {}): FailureRoute => {
  const router = useRouter()
  const route = useRoute()
  let left = false
  onScopeDispose(() => {
    left = true
  }, true)

  const open = (target: RouteLocationRaw) =>
    router.replace(target).then(
      (navigationFailure) => !navigationFailure,
      () => false
    )

  return (failure) => {
    // A failure arriving after its page is left must not move the visitor off the next one
    if (left) return false
    const status = statusOf(failure)
    // In the game it shows in place, since another page would end the run
    if (status === 403 && route.name !== 'Play') return open({ name: 'Forbidden' })
    if (item && (status === 400 || status === 404)) {
      return open({
        name: 'NotFound',
        params: { pathMatch: route.path.slice(1).split('/').map(decodeSegment) },
        query: route.query,
        hash: route.hash,
      })
    }
    return false
  }
}

// One API read: data, loading, and the failure to show in place; a load's `route` takes the failures that open another page
export const createApiData = <T>(fetcher: () => Promise<T>) => {
  const data = shallowRef<T>()
  const loading = ref(true)
  const error = ref('')
  let pending: Promise<void> | undefined
  // Every page waiting on the run, so one that is still open can route its failure
  const routes = new Set<FailureRoute>()

  const routeAway = async (failure: unknown) => {
    for (const route of routes) {
      const opened = route(failure)
      if (opened) return opened
    }
    return false
  }

  const run = async () => {
    loading.value = true
    error.value = ''
    // A routed failure keeps the spinner until the other page opens, so nothing renders without data; if it cannot open, the failure shows here
    let leaving = false
    try {
      data.value = await fetchWithRetry(fetcher)
    } catch (failure) {
      leaving = await routeAway(failure)
      if (!leaving) error.value = messageOf(failure)
    } finally {
      loading.value = leaving
      pending = undefined
      routes.clear()
    }
  }

  // A call while one is running joins it
  const load = (route?: FailureRoute) => {
    if (route) routes.add(route)
    return (pending ??= run())
  }

  return { data, loading, error, load }
}

export const useApiData = <T>(fetcher: () => Promise<T>, options: { item?: boolean } = {}) => {
  const state = createApiData(fetcher)
  const routed = useFailureRoute(options)
  const load = () => state.load(routed)
  void load()
  return { ...state, load }
}

// The one item the route's param names; it is read once, so a retry still running after the visitor leaves never fetches the next page's
export const useApiItem = <T>(param: string, fetchItem: (key: string) => Promise<T>) => {
  const key = String(useRoute().params[param])
  return useApiData(() => fetchItem(key), { item: true })
}

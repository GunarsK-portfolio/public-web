import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import type { Router } from 'vue-router'
import { blankRouter } from '../__tests__/router'
import { useToast } from '../composables/useToast'
import { recoverFailedLoads } from './recovery'

const { toasts } = useToast()
const reload = vi.fn()

// What Vite's import() does when the file is gone
const loadMissing = (file: string) => {
  const payload = new Error(`Failed to fetch ${file}`)
  const event = Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload })
  window.dispatchEvent(event)
  return event.defaultPrevented ? Promise.resolve() : Promise.reject(payload)
}

const breakPage = (router: Router, name: 'Play' | 'Projects') => {
  const { path } = router.resolve({ name })
  router.addRoute({ name, path, component: () => loadMissing(`${name}.js`) as Promise<never> })
}

// The memory history leaves the window's address alone, so the test moves it as the browser would
const open = async (router: Router, path: string) => {
  await router.push(path).catch(() => {})
  // A failure may open another page
  await flushPromises()
  if (router.currentRoute.value.path === path) window.history.replaceState(null, '', path)
}

const createRouter = () => {
  const router = blankRouter()
  recoverFailedLoads(router, reload)
  return router
}

describe('recoverFailedLoads', () => {
  const listen = vi.spyOn(window, 'addEventListener')

  beforeEach(() => {
    sessionStorage.clear()
    toasts.value = []
    window.history.replaceState(null, '', '/')
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    for (const [type, listener] of listen.mock.calls) window.removeEventListener(type, listener)
  })

  it('reloads on the page the visitor was going to, once', async () => {
    const router = createRouter()
    breakPage(router, 'Projects')
    await open(router, '/contact')

    await open(router, '/projects?tag=go')
    expect(reload).toHaveBeenCalledTimes(1)
    expect(window.location.pathname + window.location.search).toBe('/projects?tag=go')
    expect(toasts.value).toEqual([])

    window.history.replaceState(null, '', '/contact')
    await open(router, '/projects')
    expect(reload).toHaveBeenCalledTimes(1)
    expect(window.location.pathname).toBe('/contact')
    expect(toasts.value).toMatchObject([
      { kind: 'error', text: 'The page did not load. Try again.' },
    ])
  })

  it('reloads the open page when the missing file is not a page', async () => {
    const router = createRouter()
    breakPage(router, 'Projects')
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValueOnce(false)
    await open(router, '/contact')
    await open(router, '/projects')
    expect(reload).not.toHaveBeenCalled()

    await loadMissing('diagram.js')
    expect(reload).toHaveBeenCalledTimes(1)
    expect(window.location.pathname).toBe('/contact')
  })

  it('leaves the page as it is without a connection, and says so', async () => {
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const router = createRouter()
    breakPage(router, 'Projects')
    await open(router, '/contact')
    await open(router, '/projects')
    expect(reload).not.toHaveBeenCalled()
    expect(router.currentRoute.value.name).toBe('Contact')
    expect(toasts.value).toHaveLength(1)
    onLine.mockRestore()
  })

  it('opens the plain version where the site cannot open on the game', async () => {
    // The reload cannot be remembered, so there is none
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const router = createRouter()
    breakPage(router, 'Play')
    await open(router, '/')
    expect(reload).not.toHaveBeenCalled()
    expect(router.currentRoute.value.name).toBe('Resume')
    expect(toasts.value).toEqual([])
    setItem.mockRestore()
  })

  it('does not leave the address while the game reloads', async () => {
    const router = createRouter()
    breakPage(router, 'Play')
    await open(router, '/')
    expect(reload).toHaveBeenCalledTimes(1)
    expect(window.location.pathname).toBe('/')
    expect(router.currentRoute.value.name).toBeUndefined()
  })
})

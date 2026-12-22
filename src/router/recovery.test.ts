import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import type { Router } from 'vue-router'
import { blankRouter } from '../__tests__/router'
import { useToast } from '../composables/useToast'
import { recoverFailedLoads } from './recovery'

const { toasts } = useToast()
const reload = vi.fn()

// The page's file does not load, at once or when the test says so
const breakPage = (router: Router, name: 'Play' | 'Projects', when = Promise.resolve()) => {
  const { path } = router.resolve({ name })
  const component = async () => {
    await when
    throw new Error(`Failed to fetch ${name}.js`)
  }
  router.addRoute({ name, path, component })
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
  beforeEach(() => {
    sessionStorage.clear()
    toasts.value = []
    window.history.replaceState(null, '', '/')
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('reloads on the page the visitor was going to, once, then says so until a page opens', async () => {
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
    expect(router.currentRoute.value.name).toBe('Contact')
    expect(toasts.value).toMatchObject([
      { kind: 'error', text: 'The page did not load. Try again.' },
    ])

    await open(router, '/resume')
    expect(toasts.value).toEqual([])
  })

  it('leaves alone a visitor who has gone to another page since', async () => {
    const router = createRouter()
    let fail = () => {}
    breakPage(router, 'Projects', new Promise((resolve) => (fail = resolve)))
    const late = open(router, '/projects')
    await flushPromises()
    await open(router, '/contact')

    fail()
    await late
    expect(reload).not.toHaveBeenCalled()
    expect(window.location.pathname).toBe('/contact')
    expect(router.currentRoute.value.name).toBe('Contact')
    expect(toasts.value).toEqual([])
  })

  it('opens the plain version where the site cannot open on the game', async () => {
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const router = createRouter()
    breakPage(router, 'Play')
    await open(router, '/')
    expect(reload).not.toHaveBeenCalled()
    expect(router.currentRoute.value.name).toBe('Resume')
    expect(toasts.value).toEqual([])
    onLine.mockRestore()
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

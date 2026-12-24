import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { blankRouter } from '../__tests__/router'

type SystemListener = (event: { matches: boolean }) => void

const html = document.documentElement

// Both scripts keep module state, so each test loads them fresh
const runThemeScript = async (
  stored: string | null,
  { path = '/resume', plain = false, referrer = '', type = 'navigate' } = {}
) => {
  window.history.replaceState(null, '', path)
  vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer)
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
    { type } as PerformanceNavigationTiming,
  ])
  vi.mocked(localStorage.getItem).mockImplementation((key) =>
    key === 'game' ? JSON.stringify({ cls: 'wizard', plain }) : stored
  )
  vi.resetModules()
  // @ts-expect-error public/ holds the plain script the page loads, which has no types
  await import('../../public/theme.js')
}

const loadTheme = async ({
  stored = null,
  systemDark = false,
}: { stored?: string | null; systemDark?: boolean } = {}) => {
  let onSystemChange: SystemListener | undefined
  vi.mocked(localStorage.getItem).mockReturnValue(stored)
  vi.mocked(window.matchMedia).mockReturnValue({
    matches: systemDark,
    addEventListener: (_type: string, listener: SystemListener) => {
      onSystemChange = listener
    },
  } as unknown as MediaQueryList)
  vi.resetModules()
  const { useTheme } = await import('./useTheme')
  return { ...useTheme(), changeSystem: (matches: boolean) => onSystemChange?.({ matches }) }
}

beforeEach(() => {
  html.removeAttribute('data-theme')
})

describe('public/theme.js', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('applies a stored theme', async () => {
    await runThemeScript('dark')
    expect(html.dataset.theme).toBe('dark')
  })

  it('ignores anything but light and dark', async () => {
    await runThemeScript('invalid')
    expect(html.dataset.theme).toBeUndefined()
  })

  it("applies dark on the game's page whatever is stored", async () => {
    await runThemeScript('light', { path: '/' })
    expect(html.dataset.theme).toBe('dark')
    expect(window.location.pathname).toBe('/')
  })

  it.each(['', 'https://www.linkedin.com/'])(
    'opens the plain version in its own theme for who chose it, coming from "%s"',
    async (referrer) => {
      await runThemeScript('light', { path: '/', plain: true, referrer })
      expect(blankRouter().resolve(window.location.pathname).name).toBe('Resume')
      expect(html.dataset.theme).toBe('light')
    }
  )

  it.each([
    { how: 'a link of our own', referrer: `${window.location.origin}/resume` },
    { how: 'a reload', type: 'reload' },
    { how: 'the back button', type: 'back_forward' },
    { how: 'a test run', path: '/?seed=1' },
    { how: 'the fight of a boss', path: '/?fight=creep' },
  ])('leads to the dark game all the same by $how', async ({ path = '/', referrer, type }) => {
    await runThemeScript('light', { path, plain: true, referrer, type })
    expect(window.location.pathname).toBe('/')
    expect(html.dataset.theme).toBe('dark')
  })
})

describe('useTheme', () => {
  it('keeps the stored choice over the system', async () => {
    const { theme } = await loadTheme({ stored: 'light', systemDark: true })
    expect(theme.value).toBe('light')
  })

  it('follows the system without a choice', async () => {
    const { theme, changeSystem } = await loadTheme({ systemDark: true })
    expect(theme.value).toBe('dark')
    changeSystem(false)
    expect(theme.value).toBe('light')
  })

  it('follows the system where the storage is blocked', async () => {
    vi.mocked(localStorage.getItem).mockImplementationOnce(() => {
      throw new Error('blocked')
    })
    const { theme } = await loadTheme({ stored: 'light', systemDark: true })
    expect(theme.value).toBe('dark')
  })

  it('toggles, stores and applies the choice', async () => {
    const { theme, toggleTheme } = await loadTheme()
    toggleTheme()
    expect(theme.value).toBe('dark')
    expect(localStorage.setItem).toHaveBeenCalledWith('theme', 'dark')
    expect(html.dataset.theme).toBe('dark')
  })

  it.each([
    { stored: 'light', after: 'light' },
    { stored: null, after: undefined },
  ])(
    'is dark while the game is open, then goes back to the choice $stored',
    async ({ stored, after }) => {
      const { theme, setAlwaysDark } = await loadTheme({ stored })
      setAlwaysDark(true)
      expect(theme.value).toBe('dark')
      expect(html.dataset.theme).toBe('dark')

      setAlwaysDark(false)
      expect(theme.value).toBe('light')
      expect(html.dataset.theme).toBe(after)
      expect(localStorage.setItem).not.toHaveBeenCalled()
    }
  )
})

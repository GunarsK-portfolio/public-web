import { beforeEach, describe, expect, it, vi } from 'vitest'

type SystemListener = (event: { matches: boolean }) => void

const html = document.documentElement

// Both scripts keep module state, so each test loads them fresh
const runThemeScript = async (stored: string | null, path = '/resume', game?: string) => {
  window.history.replaceState(null, '', path)
  vi.mocked(localStorage.getItem).mockImplementation((key) =>
    key === 'game' ? (game ?? null) : stored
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
  it('applies a stored theme', async () => {
    await runThemeScript('dark')
    expect(html.dataset.theme).toBe('dark')
  })

  it('ignores anything but light and dark', async () => {
    await runThemeScript('invalid')
    expect(html.dataset.theme).toBeUndefined()
  })

  it("applies dark on the game's page whatever is stored", async () => {
    await runThemeScript('light', '/')
    expect(html.dataset.theme).toBe('dark')
  })

  it('keeps the stored theme on / for a visitor who is sent on to the plain version', async () => {
    await runThemeScript('light', '/', JSON.stringify({ cls: 'wizard', plain: true }))
    expect(html.dataset.theme).toBe('light')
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

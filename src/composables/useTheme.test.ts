import { beforeEach, describe, expect, it, vi } from 'vitest'

type SystemListener = (event: { matches: boolean }) => void

const html = document.documentElement

// Both scripts keep module state, so each test loads them fresh
const runThemeScript = async (stored: string | null) => {
  vi.mocked(localStorage.getItem).mockReturnValue(stored)
  vi.resetModules()
  // @ts-expect-error public/ holds the plain script the page loads, which has no types
  await import('../../public/theme.js')
}

const loadTheme = async ({ applied = '', systemDark = false } = {}) => {
  let onSystemChange: SystemListener | undefined
  if (applied) html.dataset.theme = applied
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
})

describe('useTheme', () => {
  it('keeps the applied choice over the system', async () => {
    const { theme } = await loadTheme({ applied: 'light', systemDark: true })
    expect(theme.value).toBe('light')
  })

  it('follows the system without a choice', async () => {
    const { theme, changeSystem } = await loadTheme({ systemDark: true })
    expect(theme.value).toBe('dark')
    changeSystem(false)
    expect(theme.value).toBe('light')
  })

  it('toggles, stores and applies the choice', async () => {
    const { theme, toggleTheme } = await loadTheme()
    toggleTheme()
    expect(theme.value).toBe('dark')
    expect(localStorage.setItem).toHaveBeenCalledWith('theme', 'dark')
    expect(html.dataset.theme).toBe('dark')
  })
})

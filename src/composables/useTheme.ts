// Theme management composable
// Keeps theme logic separate from UI framework specifics

export const THEMES = {
  LIGHT: 'light',
  DARK: 'dark',
  // Future themes can be added here:
  // HIGH_CONTRAST: 'high-contrast',
  // COLORBLIND: 'colorblind',
} as const

type Theme = (typeof THEMES)[keyof typeof THEMES]

const isTheme = (value: unknown): value is Theme => Object.values<unknown>(THEMES).includes(value)

export const getStoredTheme = (): Theme => {
  const savedTheme = localStorage.getItem('theme')

  // Validate saved theme
  if (isTheme(savedTheme)) {
    return savedTheme
  }

  // Check system preference
  if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return THEMES.DARK
  }

  return THEMES.LIGHT
}

export const setStoredTheme = (themeCode: string) => {
  if (isTheme(themeCode)) {
    localStorage.setItem('theme', themeCode)
    return true
  }
  return false
}

export const getThemeLabel = (themeCode: string | null) => {
  const labels: Record<string, string> = {
    [THEMES.LIGHT]: 'Light',
    [THEMES.DARK]: 'Dark',
    // Add labels for future themes
  }
  return (themeCode && labels[themeCode]) || 'Unknown'
}

// Helper to create theme config for UI frameworks
// Usage: createThemeConfig({ [THEMES.DARK]: darkTheme })
export const createThemeConfig = <T>(themeMap: Partial<Record<Theme, T>>) => {
  return {
    [THEMES.LIGHT]: null, // Default to null for light theme
    ...themeMap,
  }
}

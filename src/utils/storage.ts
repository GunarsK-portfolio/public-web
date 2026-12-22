type Area = 'localStorage' | 'sessionStorage'

// Where the browser blocks site data even reaching for the storage throws; the page then goes without
export const readStored = (key: string, area: Area = 'localStorage'): string | null => {
  try {
    return window[area].getItem(key)
  } catch {
    return null
  }
}

// Whether it was stored
export const store = (key: string, value: string, area: Area = 'localStorage'): boolean => {
  try {
    window[area].setItem(key, value)
    return true
  } catch {
    return false
  }
}

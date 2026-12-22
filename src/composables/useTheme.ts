import { computed, ref } from 'vue'
import { readStored, store } from '../utils/storage'

type Theme = 'light' | 'dark'

const STORAGE_KEY = 'theme'

const isTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark'

const systemQuery = window.matchMedia('(prefers-color-scheme: dark)')
const systemDark = ref(systemQuery.matches)
systemQuery.addEventListener('change', (event) => {
  systemDark.value = event.matches
})

// From the storage, not data-theme: public/theme.js sets that to dark on the game's page whatever the choice
const stored = readStored(STORAGE_KEY)
const choice = ref<Theme | null>(isTheme(stored) ? stored : null)
const alwaysDark = ref(false)

const theme = computed<Theme>(() => {
  if (alwaysDark.value) return 'dark'
  return choice.value ?? (systemDark.value ? 'dark' : 'light')
})

// Without a choice the CSS follows the system
const apply = () => {
  const { dataset } = document.documentElement
  const applied = alwaysDark.value ? 'dark' : choice.value
  if (applied) dataset.theme = applied
  else delete dataset.theme
}

// For the game's page; the visitor's choice waits until it is left
const setAlwaysDark = (value: boolean) => {
  alwaysDark.value = value
  apply()
}

const toggleTheme = () => {
  const next = theme.value === 'dark' ? 'light' : 'dark'
  choice.value = next
  apply()
  store(STORAGE_KEY, next)
}

export const useTheme = () => ({ theme, toggleTheme, setAlwaysDark })

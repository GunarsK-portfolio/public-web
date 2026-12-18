import { computed, ref } from 'vue'

type Theme = 'light' | 'dark'

const STORAGE_KEY = 'theme'

const isTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark'

const systemQuery = window.matchMedia('(prefers-color-scheme: dark)')
const systemDark = ref(systemQuery.matches)
systemQuery.addEventListener('change', (event) => {
  systemDark.value = event.matches
})

// public/theme.js sets a stored choice before the first paint; without one the CSS follows the system
const applied = document.documentElement.dataset.theme
const choice = ref<Theme | null>(isTheme(applied) ? applied : null)

const theme = computed<Theme>(() => choice.value ?? (systemDark.value ? 'dark' : 'light'))

const toggleTheme = () => {
  const next = theme.value === 'dark' ? 'light' : 'dark'
  choice.value = next
  document.documentElement.dataset.theme = next
  // Last: it throws where the browser blocks site data, and the page should switch anyway
  localStorage.setItem(STORAGE_KEY, next)
}

export const useTheme = () => ({ theme, toggleTheme })

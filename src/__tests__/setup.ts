import { vi, afterEach } from 'vitest'
import { config } from '@vue/test-utils'

// Mock localStorage
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
}
Object.defineProperty(window, 'localStorage', { value: localStorageMock })

// jsdom has no matchMedia
Object.defineProperty(window, 'matchMedia', {
  value: vi.fn().mockImplementation(() => ({
    matches: false,
    addEventListener: vi.fn(),
  })),
})

// jsdom's dialog has no showModal or close
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
  this.open = false
  this.dispatchEvent(new Event('close'))
}

// Mock @unhead/vue for SEO composable
vi.mock('@unhead/vue', () => ({
  useHead: vi.fn(),
}))

// No test reaches an API; one that reads data mocks ../services with its own
vi.mock('../services', () => ({ api: {} }))

// No default stubs, so <Transition> runs for real; a test stubs what it needs
config.global.stubs = {}

// Reset mocks after each test
afterEach(() => {
  vi.clearAllMocks()
})

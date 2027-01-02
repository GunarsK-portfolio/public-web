import { vi, afterEach } from 'vitest'
import { config, enableAutoUnmount } from '@vue/test-utils'
import { penFor } from './pen'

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

// jsdom animates nothing
Element.prototype.animate = vi.fn()

// jsdom lays out and unpacks nothing: all is in sight and keeps its size, which an observer tells as it starts
class Observer {
  constructor(private readonly tell: (seen: object[]) => void) {}
  observe = () => this.tell([{ isIntersecting: true }])
  disconnect = vi.fn()
}
Object.assign(window, { ResizeObserver: Observer, IntersectionObserver: Observer })
HTMLImageElement.prototype.decode = vi.fn(() => Promise.resolve())

// jsdom's dialog has no showModal or close
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
  this.open = false
  this.dispatchEvent(new Event('close'))
}

// A test reads what was painted on a canvas from the calls of its pen
const pens = new WeakMap<HTMLCanvasElement, never>()
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
  const pen = pens.get(this) ?? penFor(this, { fillRect: vi.fn(), putImageData: vi.fn() })
  pens.set(this, pen)
  return pen
}
HTMLCanvasElement.prototype.toDataURL = () => 'data:,'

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

// Before the mocks are cleared, since hooks after a test run last to first
enableAutoUnmount(afterEach)

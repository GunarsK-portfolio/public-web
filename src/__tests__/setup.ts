import { vi, afterEach } from 'vitest'
import { config, enableAutoUnmount } from '@vue/test-utils'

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

// jsdom's dialog has no showModal or close
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
  this.open = false
  this.dispatchEvent(new Event('close'))
}

// jsdom has no canvas; a test reads what was painted on one from the calls of its pen
const blank = (width: number, height: number) => ({
  data: new Uint8ClampedArray(width * height * 4),
})
const penFor = (canvas: HTMLCanvasElement) => ({
  canvas,
  clearRect: vi.fn(),
  fillRect: vi.fn(),
  createImageData: blank,
  getImageData: (_x: number, _y: number, width: number, height: number) => blank(width, height),
  putImageData: vi.fn(),
})
const pens = new WeakMap<HTMLCanvasElement, ReturnType<typeof penFor>>()
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
  const pen = pens.get(this) ?? penFor(this)
  pens.set(this, pen)
  return pen
} as never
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

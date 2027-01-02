import { flushPromises, type DOMWrapper } from '@vue/test-utils'
import { onTestFinished, vi } from 'vitest'
import { found } from './found'

// The page's <main id="main">, where focus goes when it has nowhere else, until the test ends
export const addMain = () => {
  const main = document.createElement('main')
  main.id = 'main'
  document.body.append(main)
  onTestFinished(() => main.remove())
  return main
}

// The next to ask hears that the visitor wants less motion
export const reduceMotion = () =>
  vi.mocked(window.matchMedia).mockReturnValueOnce({ matches: true } as MediaQueryList)

// Whether an Enter does its work there, pressed or still held down
export const takesEnter = (element: Element, repeat = false) =>
  element.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', repeat, bubbles: true, cancelable: true })
  )

interface Buttons {
  findAll: (selector: 'button') => DOMWrapper<HTMLButtonElement>[]
}

// The button with that text, or whose name for a screen reader begins so
export const buttonOf = (wrapper: Buttons, name: string) => {
  const button = wrapper
    .findAll('button')
    .find((other) => other.text() === name || other.attributes('aria-label')?.startsWith(name))
  return found(button, `button "${name}"`)
}

// Presses it; it takes the focus first, as in a browser
export const press = async (wrapper: Buttons, name: string) => {
  const button = buttonOf(wrapper, name)
  button.element.focus()
  await button.trigger('click')
  await flushPromises()
}

// From here on the storage holds this and keeps what is written, as a browser's does
export function keepStorage(stored: string | null = null) {
  vi.mocked(localStorage.getItem).mockImplementation(() => stored)
  vi.mocked(localStorage.setItem).mockImplementation((_key, value) => {
    stored = value
  })
}

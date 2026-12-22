import { flushPromises, type DOMWrapper } from '@vue/test-utils'

// The page's <main id="main">, where focus goes when it has nowhere else; the test removes it
export const addMain = () => {
  const main = document.createElement('main')
  main.id = 'main'
  document.body.append(main)
  return main
}

// Presses the button of that name, which takes the focus first, as in a browser
export const press = async (
  wrapper: { findAll: (selector: 'button') => DOMWrapper<HTMLButtonElement>[] },
  name: string
) => {
  const button = wrapper.findAll('button').find((other) => other.text() === name)
  if (!button) throw new Error(`No button "${name}"`)
  button.element.focus()
  await button.trigger('click')
  await flushPromises()
}

// Focuses <main>; focusable only while focused from here, so a click in the content keeps Tab going from the click
export const focusMain = (options?: FocusOptions) => {
  const main = document.getElementById('main')
  if (!main) return
  main.tabIndex = -1
  main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true })
  main.focus(options)
}

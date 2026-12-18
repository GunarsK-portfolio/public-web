// Focuses a region; focusable only while focused from here, so a click in it keeps Tab going from the click
export const focusRegion = (region: HTMLElement, options?: FocusOptions) => {
  region.tabIndex = -1
  region.addEventListener('blur', () => region.removeAttribute('tabindex'), { once: true })
  region.focus(options)
}

export const focusMain = (options?: FocusOptions) => {
  const main = document.getElementById('main')
  if (main) focusRegion(main, options)
}

// Hands focus back to the element, else to <main> when it went away, was hidden or was disabled
export const returnFocus = (element: HTMLElement | null) => {
  element?.focus()
  if (document.activeElement !== element) focusMain()
}

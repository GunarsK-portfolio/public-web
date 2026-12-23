// A key held down would press again and again, or press what has the focus by then
export const ignoreHeldKey = (event: KeyboardEvent) => {
  if (event.repeat) event.preventDefault()
}

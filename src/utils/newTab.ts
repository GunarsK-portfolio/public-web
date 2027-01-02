// A link that opens in a tab of its own, which gets no handle on this page and no word of it
export const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' }

// For a click in a panel of the game: leaving the page would end the run, so its links and the texts' own all stay clear of it
export const openInNewTab = ({ target }: Event) => {
  if (!(target instanceof Element)) return
  const link = target.closest('a:not([href^="mailto:"])')
  // Attributes, since a link in a diagram is SVG and has no such properties to set
  for (const [name, value] of Object.entries(NEW_TAB)) link?.setAttribute(name, value)
}

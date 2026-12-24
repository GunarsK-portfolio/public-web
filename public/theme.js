// Runs before the first paint: opens the plain version for whoever chose it, then applies the page's theme
{
  const read = (key) => {
    try {
      return localStorage.getItem(key) ?? ''
    } catch {
      return ''
    }
  }
  const isGame = () => location.pathname === '/'
  const isReturn = () =>
    ['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type)

  const asksFor = (name) => new URLSearchParams(location.search).has(name)

  // A reload, the back button, a link of our own in a new tab, a test run and a boss's fight still lead to the game
  if (
    isGame() &&
    read('game').includes('"plain":true') &&
    !isReturn() &&
    !document.referrer.startsWith(`${location.origin}/`) &&
    !asksFor('seed') &&
    !asksFor('fight')
  ) {
    history.replaceState(null, '', '/resume')
  }

  // The game is always dark, the other pages follow the stored choice
  const theme = isGame() ? 'dark' : read('theme')
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme
}

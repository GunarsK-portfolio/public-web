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

  // A reload, the back button, a link of our own in a new tab and a test run still lead to the game
  if (
    isGame() &&
    read('game').includes('"plain":true') &&
    !isReturn() &&
    !document.referrer.startsWith(`${location.origin}/`) &&
    !new URLSearchParams(location.search).has('seed')
  ) {
    history.replaceState(null, '', '/resume')
  }

  // The game is always dark, the other pages follow the stored choice
  const theme = isGame() ? 'dark' : read('theme')
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme
}

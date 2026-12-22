// Applies the theme before the first paint: dark on the game's page, the stored choice on the others
{
  const read = (key) => {
    try {
      return localStorage.getItem(key) ?? ''
    } catch {
      return ''
    }
  }
  // Whoever chose the plain version is sent on from / to a page in their own theme
  const isGame = location.pathname === '/' && !read('game').includes('"plain":true')
  const theme = isGame ? 'dark' : read('theme')
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme
}

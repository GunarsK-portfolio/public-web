// Applies a stored theme before the first paint; useTheme reads it back from data-theme
{
  const theme = localStorage.getItem('theme')
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme
}

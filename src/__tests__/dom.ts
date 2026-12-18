// The page's <main id="main">, where focus goes when it has nowhere else; the test removes it
export const addMain = () => {
  const main = document.createElement('main')
  main.id = 'main'
  document.body.append(main)
  return main
}

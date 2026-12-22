import { createApp } from 'vue'
import { createHead } from '@unhead/vue/client'
import router from './router'
import App from './App.vue'
import { reloadForMissingChunk } from './utils/missingChunk'

// The per-weight files give each subset its unicode-range, so a page fetches only the subsets it uses
import '@fontsource/pixelify-sans/400.css'
import '@fontsource/pixelify-sans/700.css'
import '@fontsource/atkinson-hyperlegible-next/400.css'
import '@fontsource/atkinson-hyperlegible-next/700.css'
import './css/tokens.css'
import './css/app.css'
import './css/print.css'

window.addEventListener('vite:preloadError', (event) => reloadForMissingChunk(event))

const app = createApp(App)
const head = createHead()

app.use(head)
app.use(router)

// The game's page has no header to flash, so / waits until its route is known, failed or not
const mount = () => app.mount('#app')
if (window.location.pathname === '/') void router.isReady().then(mount, mount)
else mount()

import { createApp } from 'vue'
import { createHead } from '@unhead/vue/client'
import router from './router'
import App from './App.vue'

// The per-weight files give each subset its unicode-range, so a page fetches only the subsets it uses
import '@fontsource/pixelify-sans/400.css'
import '@fontsource/pixelify-sans/700.css'
import '@fontsource/atkinson-hyperlegible-next/400.css'
import '@fontsource/atkinson-hyperlegible-next/700.css'
import './css/tokens.css'
import './css/app.css'
import './assets/styles.css'
import './css/print.css'

const app = createApp(App)
const head = createHead()

app.use(head)
app.use(router)

app.mount('#app')

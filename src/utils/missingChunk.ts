import { readStored, store } from './storage'

// A page opened before a release asks for files that are gone. Reloads once for each, so one that stays missing cannot loop
export const reloadForMissingChunk = (
  event: VitePreloadErrorEvent,
  reload = () => window.location.reload()
) => {
  // Without a connection a reload would only lose the page
  if (!navigator.onLine) return
  const key = `missing-chunk ${event.payload.message}`
  if (readStored(key, 'sessionStorage') !== null) return
  if (!store(key, '', 'sessionStorage')) return
  event.preventDefault()
  reload()
}

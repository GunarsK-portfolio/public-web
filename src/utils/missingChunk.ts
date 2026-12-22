import { readStored, store } from './storage'

// A tab opened before a release asks for files that are gone. Reloads once for each, so one that stays missing cannot loop; false when it does not
export const reloadForMissingChunk = (
  { message }: Error,
  reload = () => window.location.reload()
): boolean => {
  const key = `missing-chunk ${message}`
  // Without a connection a reload would only lose the page
  if (!navigator.onLine || readStored(key, 'sessionStorage') !== null) return false
  if (!store(key, '', 'sessionStorage')) return false
  reload()
  return true
}

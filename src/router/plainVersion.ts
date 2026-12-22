import { START_LOCATION, type NavigationGuardWithThis } from 'vue-router'
import { useGameSave } from '../composables/useGameSave'

// Whether the browser returned to a page it had open, by a reload or its back button
const isReturn = () => {
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  return entry?.type === 'reload' || entry?.type === 'back_forward'
}

// Whoever chose the plain version gets it when they open the site; a link of our own, in a new tab too, still leads to the game
export const openPlainVersion: NavigationGuardWithThis<undefined> = (to, from) => {
  if (to.name !== 'Play' || from !== START_LOCATION || isReturn()) return
  // A test run is asked for by its address
  if ('seed' in to.query) return
  if (document.referrer.startsWith(`${window.location.origin}/`)) return
  if (useGameSave().save.value.plain) return { name: 'Resume', replace: true }
}

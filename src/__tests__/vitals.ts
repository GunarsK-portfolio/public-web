import type { Vitals } from '../game/types'
import { startRun } from './run'

const { health, resource, level, potions, scrolls, second } = startRun('fighter')

// A fighter at the start of a run, a little hurt
export const VITALS: Vitals = {
  health: health - 7,
  maxHealth: health,
  resource,
  maxResource: resource,
  level,
  experience: 50,
  potions,
  scrolls,
  second,
  rests: {},
}

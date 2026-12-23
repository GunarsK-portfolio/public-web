import { createRun } from '../game/run'
import type { HeroClass } from '../game/types'

// The start of a run in the crypt
export const startRun = (cls: HeroClass = 'wizard', seed = 1) =>
  createRun({ cls, seed, setting: 'crypt' })

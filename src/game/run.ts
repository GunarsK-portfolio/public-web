import { CLASSES } from './rules/classes'
import type { HeroClass } from './types'
import type { LevelObject } from './world/level'
import type { SettingId } from './world/settings'

// Seconds a coffee shrine rests between two cups
const REFILL = 60

export interface Run {
  cls: HeroClass
  seed: number
  setting: SettingId
  // Seconds played
  time: number
  health: number
  resource: number
  isSealOpen: boolean
  // By index in the level
  roomsFound: Set<number>
  objectsRead: Set<LevelObject>
  // When each shrine used pours again
  shrines: Map<LevelObject, number>
}

export const randomSeed = () => 1 + Math.floor(Math.random() * 1e6)

export function createRun(choice: Pick<Run, 'cls' | 'seed' | 'setting'>): Run {
  const { health, resource } = CLASSES[choice.cls]
  return {
    ...choice,
    time: 0,
    health,
    resource,
    isSealOpen: false,
    roomsFound: new Set(),
    objectsRead: new Set(),
    shrines: new Map(),
  }
}

// Fills both globes; false while the pot is empty
export function drink(run: Run, shrine: LevelObject): boolean {
  if (run.time < (run.shrines.get(shrine) ?? 0)) return false
  const { health, resource } = CLASSES[run.cls]
  Object.assign(run, { health, resource })
  run.shrines.set(shrine, run.time + REFILL)
  return true
}

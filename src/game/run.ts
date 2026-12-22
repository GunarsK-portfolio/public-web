import { CLASSES } from './rules/classes'
import type { HeroClass } from './types'
import type { LevelObject } from './world/level'
import type { SettingId } from './world/settings'

export interface Run {
  cls: HeroClass
  seed: number
  setting: SettingId
  health: number
  resource: number
  isSealOpen: boolean
  // By index in the level
  roomsFound: Set<number>
  objectsRead: Set<LevelObject>
}

export const randomSeed = () => 1 + Math.floor(Math.random() * 1e6)

export function createRun(choice: Pick<Run, 'cls' | 'seed' | 'setting'>): Run {
  const { health, resource } = CLASSES[choice.cls]
  return {
    ...choice,
    health,
    resource,
    isSealOpen: false,
    roomsFound: new Set(),
    objectsRead: new Set(),
  }
}

import { abilitiesOf, type AbilityId } from './rules/abilities'
import { CLASSES } from './rules/classes'
import type { HeroClass } from './types'
import type { LevelObject } from './world/level'
import { createRandom, type Random } from './world/rng'
import { SETTING_IDS, type SettingId } from './world/settings'

// Seconds a coffee shrine rests between two cups
export const REFILL = 60

// The effects that help him, seen as a ring at his feet and a glow of his globe
const AIDS = ['shield', 'surge'] as const
export type Aid = (typeof AIDS)[number]

// The times between which something cannot be used
export interface Rest {
  from: number
  until: number
}

export interface Run {
  cls: HeroClass
  seed: number
  setting: SettingId
  // For what changes a fight, apart from the level's
  random: Random
  // Seconds played
  time: number
  level: number
  experience: number
  health: number
  resource: number
  potions: number
  scrolls: number
  // The ability a right click uses: the last one but his first
  second: AbilityId
  // By each ability used, its last one
  rests: Map<AbilityId, Rest>
  // The time each of these ends; a web slows him
  until: Record<Aid | 'web', number>
  isSealOpen: boolean
  // By index in the level
  roomsFound: Set<number>
  objectsRead: Set<LevelObject>
  // When each shrine used pours again
  shrines: Map<LevelObject, number>
}

export const randomSeed = () => 1 + Math.floor(Math.random() * 1e6)

// Any place but the last one
export const rollSetting = (last?: SettingId) =>
  createRandom(randomSeed()).pick(SETTING_IDS.filter((id) => id !== last))

// What a hero's globes hold at his level
export const limitsOf = ({ cls, level }: Pick<Run, 'cls' | 'level'>) => ({
  health: CLASSES[cls].health[level - 1] as number,
  resource: CLASSES[cls].resource[level - 1] as number,
})

export const fill = (run: Run) => Object.assign(run, limitsOf(run))

export const noEffects = (): Run['until'] => ({ shield: 0, surge: 0, web: 0 })

export const lasts = ({ until, time }: Run, effect: keyof Run['until']) => time < until[effect]

export const aidOf = (run: Run) => AIDS.find((aid) => lasts(run, aid))

export function createRun({ cls, seed, setting }: Pick<Run, 'cls' | 'seed' | 'setting'>): Run {
  const level = 1
  return {
    cls,
    seed,
    setting,
    random: createRandom(seed),
    time: 0,
    level,
    experience: 0,
    ...limitsOf({ cls, level }),
    potions: 2,
    scrolls: 0,
    second: abilitiesOf(cls)[1] as AbilityId,
    rests: new Map(),
    until: noEffects(),
    isSealOpen: false,
    roomsFound: new Set(),
    objectsRead: new Set(),
    shrines: new Map(),
  }
}

// Fills both globes; false while the pot is empty
export function drink(run: Run, shrine: LevelObject): boolean {
  if (run.time < (run.shrines.get(shrine) ?? 0)) return false
  fill(run)
  run.shrines.set(shrine, run.time + REFILL)
  return true
}

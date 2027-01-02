import { abilitiesOf, type AbilityId } from './rules/abilities'
import { CLASSES } from './rules/classes'
import { spanOf, TOP_LEVEL } from './rules/levels'
import { MOST_POTIONS } from './rules/loot'
import { brings } from './rules/monsters'
import type { HeroClass } from './types'
import type { BossKind } from './world/bosses'
import type { LevelObject } from './world/level'
import { createRandom, type Random } from './world/rng'
import { SETTING_IDS, SETTINGS, type SettingId } from './world/settings'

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
  // The one he came for, and starts in front of at the top level
  boss?: BossKind | undefined
  // For what changes a fight, apart from the level's
  random: Random
  // Seconds it has gone on, those behind the title card among them
  time: number
  level: number
  experience: number
  health: number
  resource: number
  potions: number
  scrolls: number
  // The bosses whose painted figure he has picked up, in that order
  figures: BossKind[]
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

// Where a boss can be met
export const placesOf = (boss: BossKind) =>
  SETTING_IDS.filter((id) => {
    const { miniBosses, finalBosses } = SETTINGS[id]
    return [...miniBosses, ...finalBosses].some((kind) => brings(kind, boss))
  })

// Any place but the last one
export const rollSetting = (last?: SettingId, places = SETTING_IDS) =>
  createRandom(randomSeed()).pick(places.filter((id) => id !== last))

interface Asked {
  boss: BossKind | undefined
  // A test run rolls nothing
  isTest: boolean
  // A place, as the address has it; it counts in a test run or for a boss it has
  asked: unknown
  // The place of his last visit
  last: SettingId | undefined
}

export function startSetting({ boss, isTest, asked, last }: Asked): SettingId {
  const places = boss ? placesOf(boss) : SETTING_IDS
  const wanted = isTest || boss ? places.find((id) => id === asked) : undefined
  // The first is the crypt where no boss is asked for
  const [first] = places
  return wanted ?? (isTest && first ? first : rollSetting(boss ? undefined : last, places))
}

// What a hero's globes hold at his level
export const limitsOf = ({ cls, level }: Pick<Run, 'cls' | 'level'>) => ({
  health: CLASSES[cls].health[level - 1] as number,
  resource: CLASSES[cls].resource[level - 1] as number,
})

export const fill = (run: Run) => Object.assign(run, limitsOf(run))

export const noEffects = (): Run['until'] => ({ shield: 0, surge: 0, web: 0 })

export const lasts = ({ until, time }: Run, effect: keyof Run['until']) => time < until[effect]

export const aidOf = (run: Run) => AIDS.find((aid) => lasts(run, aid))

// What the visitor chose, or the address
export type Choice = Pick<Run, 'cls' | 'seed' | 'setting' | 'boss'>

export function createRun({ cls, seed, setting, boss }: Choice): Run {
  const level = boss ? TOP_LEVEL : 1
  return {
    cls,
    seed,
    setting,
    boss,
    random: createRandom(seed),
    time: 0,
    level,
    experience: spanOf(level).levelStart,
    ...limitsOf({ cls, level }),
    potions: boss ? MOST_POTIONS : 2,
    scrolls: 0,
    figures: [],
    second: abilitiesOf(cls)[1] as AbilityId,
    rests: new Map(),
    until: noEffects(),
    isSealOpen: Boolean(boss),
    roomsFound: new Set(),
    objectsRead: new Set(),
    shrines: new Map(),
  }
}

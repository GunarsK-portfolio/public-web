import type { Run } from '../run'
import type { HeroClass } from '../types'
import { written, type Dice } from './dice'
import type { ProjectileKind } from './projectiles'

export type AbilityId =
  | 'firebolt'
  | 'missile'
  | 'shield'
  | 'step'
  | 'fireball'
  | 'strike'
  | 'wind'
  | 'cleave'
  | 'shove'
  | 'surge'

// What each rolls for damage or for healing
export const DICE = {
  firebolt: { count: 1, sides: 10 },
  // Each dart
  missile: { count: 1, sides: 4, plus: 1 },
  fireball: { count: 8, sides: 6 },
  strike: { count: 1, sides: 10, plus: 3 },
  wind: { count: 1, sides: 10 },
  cleave: { count: 1, sides: 10, plus: 3 },
  shove: { count: 1, sides: 6, plus: 3 },
} satisfies Partial<Record<AbilityId, Dice>>
// The level that doubles the dice of Fire Bolt and the swings of the Longsword
const DOUBLES_AT = 5
export const timesAt = (level: number) => (level >= DOUBLES_AT ? 2 : 1)
export const DARTS = 3
// Seconds Shield and Action Surge last
export const EFFECT_SECONDS = 6
// Half the blows: what Shield leaves of those that hit
export const SHIELDED = 0.5
// Twice as fast, a third less: what Action Surge leaves of a swing's time, of its rest and of the damage he takes
export const SURGE = { time: 0.55, rest: 0.5, damage: 0.67 }
// Squares, which are cells: how far Misty Step gets, and a charge pushes
export const STEP_RANGE = 5
export const PUSHES = 3

interface AbilityRules {
  name: string
  cls: HeroClass
  // The level that teaches it, and its key
  level: number
  // In mana or stamina
  cost: number
  // Seconds until it can be used again
  cooldown: number
  // Meant for a monster, or for a spot on the floor
  aim?: 'monster' | 'spot'
  // How far a blow lands, in cells
  reach?: number
  // What it sends off, only when nothing is in its way
  throws?: ProjectileKind
  // Thrown from no further away, in cells
  range?: number
  // A scroll stands in for its level and its mana
  hasScroll?: boolean
  // The hero's animation, and the seconds it holds him in place
  animation: string
  time: number
  text: string
}

export const ABILITIES: Record<AbilityId, AbilityRules> = {
  firebolt: {
    name: 'Fire Bolt',
    cls: 'wizard',
    level: 1,
    cost: 0,
    cooldown: 0.55,
    aim: 'monster',
    throws: 'bolt',
    range: 9,
    animation: 'cast',
    time: 0.32,
    text: `A mote of fire, ${written(DICE.firebolt)} damage. ${written(DICE.firebolt, timesAt(DOUBLES_AT))} from level ${DOUBLES_AT}.`,
  },
  missile: {
    name: 'Magic Missile',
    cls: 'wizard',
    level: 2,
    cost: 10,
    cooldown: 0.6,
    aim: 'monster',
    throws: 'dart',
    animation: 'cast',
    time: 0.32,
    text: `${DARTS} darts that never miss, ${written(DICE.missile)} each.`,
  },
  shield: {
    name: 'Shield',
    cls: 'wizard',
    level: 3,
    cost: 10,
    cooldown: 1,
    animation: 'cast',
    time: 0.2,
    text: `A ward that turns aside half the blows aimed at you for ${EFFECT_SECONDS} seconds.`,
  },
  step: {
    name: 'Misty Step',
    cls: 'wizard',
    level: 4,
    cost: 10,
    cooldown: 0.8,
    aim: 'spot',
    animation: 'cast',
    time: 0.15,
    text: `Teleport up to ${STEP_RANGE} squares to a spot you can see.`,
  },
  fireball: {
    name: 'Fireball',
    cls: 'wizard',
    level: 5,
    cost: 20,
    cooldown: 1.2,
    aim: 'monster',
    throws: 'fireball',
    range: 12,
    hasScroll: true,
    animation: 'cast',
    time: 0.32,
    text: `A burst of flame, ${written(DICE.fireball)} to everything nearby.`,
  },
  strike: {
    name: 'Longsword',
    cls: 'fighter',
    level: 1,
    cost: 0,
    cooldown: 0.62,
    aim: 'monster',
    reach: 1.55,
    animation: 'attack',
    time: 0.42,
    text: `A swing with both hands, ${written(DICE.strike)}. Two swings from level ${DOUBLES_AT}.`,
  },
  wind: {
    name: 'Second Wind',
    cls: 'fighter',
    level: 2,
    cost: 10,
    cooldown: 1,
    animation: 'wind',
    time: 0.55,
    text: `Catch your breath and regain ${written(DICE.wind)} + twice your level in health.`,
  },
  cleave: {
    name: 'Cleave',
    cls: 'fighter',
    level: 3,
    cost: 10,
    cooldown: 1.2,
    aim: 'monster',
    reach: 1.7,
    animation: 'cleave',
    time: 0.48,
    text: `A wide sweep that strikes every foe in front of you for ${written(DICE.cleave)}.`,
  },
  shove: {
    name: 'Shoulder Charge',
    cls: 'fighter',
    level: 4,
    cost: 10,
    cooldown: 1,
    aim: 'monster',
    reach: 1.4,
    animation: 'shove',
    time: 0.32,
    text: `Drive your shoulder into a foe for ${written(DICE.shove)}, pushing it back up to ${PUSHES} squares and dazing it.`,
  },
  surge: {
    name: 'Action Surge',
    cls: 'fighter',
    level: 5,
    cost: 20,
    cooldown: 1,
    animation: 'wind',
    time: 0.45,
    text: `For ${EFFECT_SECONDS} seconds you attack twice as fast and take a third less damage.`,
  },
}

// In the order of their keys
export const abilitiesOf = (cls: HeroClass): AbilityId[] =>
  (Object.keys(ABILITIES) as AbilityId[])
    .filter((id) => ABILITIES[id].cls === cls)
    .sort((a, b) => ABILITIES[a].level - ABILITIES[b].level)

// What keeps an ability from him, if anything
export function barTo(
  id: AbilityId,
  { level, resource, scrolls }: Pick<Run, 'level' | 'resource' | 'scrolls'>
): 'level' | 'cost' | undefined {
  const rules = ABILITIES[id]
  if (rules.hasScroll && scrolls > 0) return undefined
  if (level < rules.level) return 'level'
  return resource < rules.cost ? 'cost' : undefined
}

// Whether a scroll pays for it now
export const takesScroll = (id: AbilityId, run: Pick<Run, 'level' | 'resource' | 'scrolls'>) =>
  !barTo(id, run) && barTo(id, { ...run, scrolls: 0 }) !== undefined

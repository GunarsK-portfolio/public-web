import type { SOFT } from '../art/effects'
import { TINTS } from '../art/palette'
import type { ChampionId, MonsterKind } from '../world/level'
import type { ProjectileKind } from './projectiles'

interface MonsterRules {
  name: string
  // The creature of the SRD it is built on
  base: string
  health: number
  // The least and the most a blow takes
  damage: readonly [least: number, most: number]
  // Cells a second, and the pictures of its walk at that speed
  speed: number
  treads: number
  experience: number
  // How far a blow lands, in cells
  reach: number
  // Seconds between two attacks, and those one takes
  cooldown: number
  attackTime: number
  radius: number
  // The radius that must fit where it walks, for one too big for a cell
  girth?: number
  // Pixels above and around its feet that a click hits
  box: readonly [width: number, height: number]
  // Next to a hero's
  shadow: number
  // What it shoots or spits, and from how many cells away
  throws?: ProjectileKind
  range?: number
  // Backs off from a hero nearer than this, to shoot
  keepsOff?: number
  // Has a blow too: throws only every so many seconds, and at no hero nearer than this
  throwsEvery?: number
  bitesAt?: number
  // Gets up once, more seldom when burned
  rises?: boolean
  // A shove moves it less
  isHeavy?: boolean
  // Chips fly at each hit
  isBony?: boolean
  // Trembles, lets one see inside, and bursts as it dies
  isJelly?: boolean
  // Always leaves something, and a scroll to who can read it
  isHoarder?: boolean
  // Breaks into these once it has fallen, and is gone
  splits?: readonly MonsterKind[]
  // Swings with either arm, the one that has room, and breaks the ground
  isTwoArmed?: boolean
  // What its fire throws on the floor around it
  glow?: { key: keyof typeof SOFT; scale: number; alpha: number }
}

export const MONSTERS: Record<MonsterKind, MonsterRules> = {
  rat: {
    name: 'Race Condition',
    base: 'Giant rat',
    health: 9,
    damage: [1, 3],
    speed: 3.1,
    treads: 14,
    experience: 50,
    reach: 0.85,
    cooldown: 0.9,
    attackTime: 0.5,
    radius: 0.22,
    box: [28, 22],
    shadow: 0.8,
  },
  skel: {
    name: 'Legacy Code',
    base: 'Skeleton',
    health: 17,
    damage: [3, 6],
    speed: 2,
    treads: 10,
    experience: 100,
    reach: 1.05,
    cooldown: 1.3,
    attackTime: 0.75,
    radius: 0.3,
    box: [24, 42],
    shadow: 1,
    isBony: true,
  },
  archer: {
    name: 'Flaky Test',
    base: 'Skeleton archer',
    health: 14,
    damage: [2, 5],
    speed: 1.8,
    treads: 10,
    experience: 100,
    reach: 1,
    cooldown: 1.8,
    attackTime: 0.65,
    radius: 0.3,
    box: [24, 42],
    shadow: 1,
    throws: 'arrow',
    range: 7,
    keepsOff: 2.6,
    isBony: true,
  },
  zombie: {
    name: 'Zombie Process',
    base: 'Zombie',
    health: 28,
    damage: [3, 7],
    speed: 1.2,
    treads: 8,
    experience: 100,
    reach: 1.05,
    cooldown: 1.6,
    attackTime: 0.7,
    radius: 0.32,
    box: [26, 42],
    shadow: 1.05,
    rises: true,
  },
  spider: {
    name: 'Web Crawler',
    base: 'Giant spider',
    health: 30,
    damage: [3, 7],
    speed: 2.7,
    treads: 14,
    experience: 400,
    reach: 1.1,
    cooldown: 1.3,
    attackTime: 0.5,
    radius: 0.4,
    box: [46, 30],
    shadow: 1.6,
    throws: 'web',
    range: 5.5,
    throwsEvery: 5,
    bitesAt: 2.2,
  },
  mimic: {
    name: 'Mock Object',
    base: 'Mimic',
    health: 52,
    damage: [6, 10],
    speed: 1.5,
    treads: 10,
    experience: 900,
    reach: 1.15,
    cooldown: 1.4,
    attackTime: 0.55,
    radius: 0.38,
    box: [32, 26],
    shadow: 1.3,
    isHoarder: true,
  },
  cube: {
    name: 'Docker Container',
    base: 'Gelatinous cube',
    health: 70,
    damage: [4, 7],
    speed: 0.9,
    treads: 10,
    experience: 900,
    reach: 1,
    cooldown: 0.9,
    attackTime: 0.55,
    radius: 0.7,
    box: [44, 48],
    shadow: 2.1,
    isHeavy: true,
    isJelly: true,
  },
  monolith: {
    name: 'The Monolith',
    base: 'Stone golem',
    health: 170,
    damage: [6, 10],
    speed: 0.9,
    treads: 4.2,
    experience: 1400,
    reach: 2.2,
    cooldown: 2.2,
    attackTime: 1.05,
    radius: 0.7,
    girth: 0.8,
    box: [92, 84],
    shadow: 4.4,
    isHeavy: true,
    splits: ['micro', 'micro', 'micro'],
    isTwoArmed: true,
    glow: { key: 'glow', scale: 2.4, alpha: 0.42 },
  },
  micro: {
    name: 'Microservice',
    base: 'Small golem',
    health: 26,
    damage: [2, 5],
    speed: 2.3,
    treads: 16,
    experience: 100,
    reach: 0.9,
    cooldown: 1,
    attackTime: 0.55,
    radius: 0.3,
    box: [26, 24],
    shadow: 0.9,
    glow: { key: 'glowBlue', scale: 0.7, alpha: 0.35 },
  },
}

// Any other squeezes through where a cell is open
export const girthOf = (kind: MonsterKind) =>
  MONSTERS[kind].girth ?? Math.min(0.4, MONSTERS[kind].radius)

export const WIDEST = Math.max(...(Object.keys(MONSTERS) as MonsterKind[]).map(girthOf))

// A champion is a common monster with these numbers multiplied
interface ChampionRules {
  name: string
  health: number
  damage: number
  speed: number
  experience: number
  scale: number
  tint: number
  opacity: number
}

export const CHAMPIONS: Record<ChampionId, ChampionRules> = {
  spaghetti: {
    name: 'Spaghetti Code',
    health: 2.6,
    damage: 1.25,
    speed: 1,
    experience: 4,
    scale: 1.3,
    tint: TINTS.spaghetti,
    opacity: 1,
  },
  nda: {
    name: 'The NDA Shade',
    health: 2.2,
    damage: 1.25,
    speed: 1.25,
    experience: 4,
    scale: 1,
    tint: TINTS.nda,
    opacity: 0.5,
  },
}

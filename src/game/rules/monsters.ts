import type { GlowArt } from '../art/effects'
import { TINTS } from '../art/palette'
import { BOSS_KINDS, type BossKind } from '../world/bosses'
import type { ChampionId, MonsterKind } from '../world/level'
import type { Harm } from './combat'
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
  // These are a final boss's numbers already
  isKeeper?: boolean
  // How near the hero wakes it, where not from as far as any
  wakesAt?: number
  // The direction it never faces, for that picture of it reads poorly
  shuns?: number
  // Such harm does it half
  resists?: Harm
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
  // The cells a shove moves it, where not as far as any
  shoved?: number
  // Chips fly at each hit
  isBony?: boolean
  // Trembles, lets one see inside, and bursts as it dies
  isJelly?: boolean
  // Always leaves something, and a scroll to who can read it
  isHoarder?: boolean
  // Breaks into these once it has fallen, and is gone
  splits?: readonly MonsterKind[]
  // They stand beside it where it is the mini boss
  escorts?: readonly MonsterKind[]
  // Every so many-th of his bolts and blows goes back to him
  turnsBack?: number
  // Larger and stronger the longer it is awake
  grows?: boolean
  // Flies at him from afar
  swoops?: boolean
  // What its fire throws on the floor around it
  glow?: GlowArt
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
    shoved: 1,
    isJelly: true,
  },
  reviewer: {
    name: 'The Code Reviewer',
    base: 'Templar',
    health: 220,
    damage: [4, 7],
    speed: 1.6,
    treads: 9,
    experience: 700,
    reach: 1.8,
    cooldown: 1.8,
    attackTime: 0.8,
    radius: 0.42,
    box: [32, 62],
    shadow: 1.3,
    escorts: ['opinion', 'opinion'],
    turnsBack: 3,
  },
  opinion: {
    name: 'Second Opinion',
    base: 'Knight',
    health: 68,
    damage: [3, 5],
    speed: 1.8,
    treads: 9,
    experience: 260,
    reach: 1.25,
    cooldown: 1.6,
    attackTime: 0.75,
    radius: 0.34,
    box: [24, 46],
    shadow: 1.05,
  },
  check: {
    name: 'The Required Check',
    base: 'High lord',
    health: 375,
    damage: [5, 9],
    speed: 1.3,
    treads: 8,
    experience: 1000,
    reach: 2,
    cooldown: 2,
    attackTime: 1,
    radius: 0.45,
    box: [38, 64],
    shadow: 1.5,
  },
  conflict: {
    name: 'Merge Conflict',
    base: 'Orc berserker',
    health: 300,
    damage: [2, 4],
    speed: 2,
    treads: 12,
    experience: 900,
    reach: 1.4,
    cooldown: 1.6,
    attackTime: 1,
    radius: 0.45,
    box: [48, 56],
    shadow: 1.6,
  },
  creep: {
    name: 'Scope Creep',
    base: 'Bat demon',
    health: 300,
    damage: [4, 6],
    speed: 2.1,
    treads: 8,
    experience: 1100,
    reach: 1.3,
    cooldown: 1.5,
    attackTime: 0.8,
    radius: 0.45,
    box: [46, 78],
    shadow: 1.4,
    grows: true,
  },
  monolith: {
    name: 'The Monolith',
    base: 'Stone golem',
    health: 340,
    damage: [5, 8],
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
    shoved: 1,
    splits: ['micro', 'micro', 'micro'],
    glow: { key: 'glow', scale: 2.4, alpha: 0.42 },
  },
  angel: {
    name: 'The Deadline',
    base: 'Archangel',
    health: 300,
    damage: [5, 9],
    speed: 1.7,
    treads: 8,
    experience: 1300,
    reach: 1.45,
    cooldown: 1.6,
    attackTime: 0.85,
    radius: 0.4,
    box: [44, 58],
    shadow: 1.15,
    swoops: true,
  },
  dragon: {
    name: 'Ashmaw, the Deprecated',
    base: 'Bone dragon',
    health: 380,
    damage: [7, 12],
    speed: 0.9,
    treads: 10,
    experience: 3600,
    reach: 2.6,
    cooldown: 2.2,
    attackTime: 0.75,
    radius: 1.6,
    girth: 0.9,
    box: [150, 120],
    shadow: 5,
    isKeeper: true,
    wakesAt: 6,
    shuns: 1,
    shoved: 0,
    resists: 'fire',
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

// A boss and those that stand beside it
export const partyOf = (boss: BossKind): readonly MonsterKind[] => [
  boss,
  ...(MONSTERS[boss].escorts ?? []),
]
// Whether one is met where the other is drawn
export const brings = (drawn: BossKind, boss: BossKind) => partyOf(drawn).includes(boss)
// All that stand where a boss is met
export const metWith = (boss: BossKind) =>
  BOSS_KINDS.filter((drawn) => brings(drawn, boss)).flatMap(partyOf)

// The kinds whose pictures a fight with one of these needs: its own, and of what it breaks into
export const drawnFor = (kinds: readonly MonsterKind[]) => [
  ...new Set(kinds.flatMap((kind) => [kind, ...(MONSTERS[kind].splits ?? [])])),
]

// Any other squeezes through where a cell is open
export const girthOf = (kind: MonsterKind) =>
  MONSTERS[kind].girth ?? Math.min(0.4, MONSTERS[kind].radius)

export const WIDEST = Math.max(...(Object.keys(MONSTERS) as MonsterKind[]).map(girthOf))

// A champion is a common monster with these numbers multiplied
export const CHAMPIONS = {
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
} satisfies Record<ChampionId, object>

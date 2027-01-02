import type { BossKind } from './bosses'
import type { MonsterKind, PropKind } from './level'

// The rooms that hold the portfolio
export const CONTENT_ROLES = [
  'library',
  'armory',
  'records',
  'treasury',
  'workshop',
  'making',
] as const
export type RoomRole = (typeof CONTENT_ROLES)[number] | 'entrance' | 'lair' | 'shrine' | 'filler'

export type SettingId = 'crypt' | 'castle' | 'mines' | 'forest' | 'city' | 'swamp'

type Pool = readonly MonsterKind[]

export interface Setting {
  name: string
  // Rooms with a torn edge, and passages that wind
  isRagged?: boolean
  // Cells across a passage, an odd number
  passage: number
  // Things hang on the walls; elsewhere all of it stands free
  hasBackWalls?: boolean
  // Water lies around all floor
  hasWater?: boolean
  // What half of the plain rooms are
  courtyard?: { floor: string; clutter: readonly PropKind[] }
  // Floor kinds as tiles.json names them; a role without its own takes `room`
  floors: { room: string; corridor: string } & Partial<Record<RoomRole, string>>
  // The way he came in
  entrance: PropKind
  // What lights the rooms, and the corners of the lair
  light: PropKind
  lairLight: PropKind
  // It stands in the hall of records
  stone: PropKind
  clutter: readonly PropKind[]
  // By depth, the shallowest rooms' first
  monsters: readonly [Pool, Pool, ...Pool[]]
  // One of these is met on the way, and one of those keeps the lair
  miniBosses: readonly BossKind[]
  finalBosses: readonly BossKind[]
  // Those a final boss calls
  helpers: Pool
  // Light with no lamp near
  ambient: number
  // What the light there leaves of red, green and blue
  tint: readonly [red: number, green: number, blue: number]
  // The lair is named after its boss
  roomNames: Partial<Record<RoomRole, string>>
}

export const SETTINGS: Record<SettingId, Setting> = {
  crypt: {
    name: 'Crypt',
    passage: 3,
    hasBackWalls: true,
    floors: {
      room: 'stone',
      corridor: 'stone',
      library: 'wood',
      records: 'carpet',
      treasury: 'marble',
      workshop: 'wood',
      making: 'wood',
      lair: 'scorch',
    },
    entrance: 'stairs',
    light: 'torch',
    lairLight: 'pillar',
    stone: 'pillar',
    clutter: ['barrel', 'crate', 'barrel', 'bones', 'cobweb'],
    monsters: [
      ['rat', 'rat', 'skel'],
      ['skel', 'archer', 'rat', 'zombie'],
      ['zombie', 'archer', 'spider', 'skel'],
      ['spider', 'zombie', 'archer', 'cube'],
    ],
    miniBosses: ['reviewer', 'creep'],
    finalBosses: ['monolith', 'dragon'],
    helpers: ['zombie', 'zombie', 'archer', 'spider'],
    ambient: 0.12,
    tint: [1, 1, 1],
    roomNames: {
      entrance: 'The descent',
      library: 'The library',
      armory: 'The armory',
      records: 'The hall of records',
      treasury: 'The treasury',
      workshop: 'The workshop',
      making: "The masons' lodge",
    },
  },
  castle: {
    name: 'Castle',
    passage: 3,
    hasBackWalls: true,
    courtyard: {
      floor: 'grass',
      clutter: ['haycart', 'trough', 'dummy', 'barrel', 'crate'],
    },
    floors: {
      room: 'flag',
      corridor: 'flag',
      library: 'wood',
      records: 'carpet',
      treasury: 'marble',
      workshop: 'wood',
      making: 'wood',
      lair: 'scorch',
    },
    entrance: 'gate',
    light: 'torch',
    lairLight: 'pillar',
    stone: 'pillar',
    clutter: ['armor', 'barrel', 'crate', 'armor', 'bannerpole'],
    monsters: [
      ['rat', 'skel', 'skel'],
      ['skel', 'archer', 'zombie'],
      ['archer', 'skel', 'zombie', 'spider'],
      ['archer', 'skel', 'zombie', 'cube'],
    ],
    miniBosses: ['check', 'reviewer', 'conflict'],
    finalBosses: ['angel', 'dragon'],
    helpers: ['archer', 'archer', 'skel', 'zombie'],
    ambient: 0.13,
    tint: [1, 1, 1.03],
    roomNames: {
      entrance: 'The gatehouse',
      library: 'The library',
      armory: 'The armory',
      records: 'The great hall',
      treasury: 'The treasury',
      workshop: 'The workshop',
      making: "The architect's study",
    },
  },
  mines: {
    name: 'Mines',
    isRagged: true,
    passage: 3,
    floors: {
      room: 'rockf',
      corridor: 'dirt',
      library: 'plank',
      workshop: 'plank',
      making: 'plank',
    },
    entrance: 'cart',
    light: 'lantern',
    lairLight: 'lantern',
    stone: 'pillar',
    clutter: ['cart', 'crystal', 'boulder', 'timber', 'barrel', 'crate'],
    monsters: [
      ['rat', 'rat', 'spider'],
      ['spider', 'skel', 'rat'],
      ['spider', 'cube', 'zombie', 'skel'],
      ['cube', 'spider', 'zombie', 'archer'],
    ],
    miniBosses: ['conflict', 'creep'],
    finalBosses: ['monolith'],
    helpers: ['spider', 'spider', 'zombie', 'skel'],
    ambient: 0.08,
    tint: [1, 0.97, 0.92],
    roomNames: {
      entrance: 'The shaft',
      library: "The surveyor's office",
      armory: 'The tool store',
      records: 'The tally room',
      treasury: 'The strongroom',
      workshop: 'The cutting room',
      making: 'The drafting shed',
    },
  },
  forest: {
    name: 'Forest',
    isRagged: true,
    passage: 3,
    floors: { room: 'grass', corridor: 'dirt', lair: 'ash' },
    entrance: 'wagon',
    light: 'campfire',
    lairLight: 'campfire',
    stone: 'boulder',
    clutter: ['stump', 'boulder', 'mushroom', 'bush', 'log', 'tree'],
    monsters: [
      ['rat', 'rat', 'spider'],
      ['spider', 'archer', 'rat'],
      ['spider', 'zombie', 'archer'],
      ['spider', 'archer', 'zombie', 'spider'],
    ],
    miniBosses: ['creep', 'conflict'],
    finalBosses: ['angel', 'dragon'],
    helpers: ['spider', 'spider', 'zombie', 'archer'],
    ambient: 0.3,
    tint: [0.84, 0.92, 1.12],
    roomNames: {
      entrance: 'The forest road',
      library: "The hermit's camp",
      armory: "The hunters' camp",
      records: 'The standing stones',
      treasury: "The robbers' hoard",
      workshop: "The woodcarver's clearing",
      making: "The mapmaker's camp",
    },
  },
  city: {
    name: 'City',
    passage: 5,
    floors: {
      room: 'cobble',
      corridor: 'cobble',
      library: 'flag',
      records: 'flag',
      treasury: 'marble',
      lair: 'flag',
    },
    entrance: 'well',
    light: 'lamp',
    lairLight: 'pillar',
    stone: 'boulder',
    clutter: ['barrel', 'crate', 'cart', 'stall', 'well', 'barrel', 'fountain', 'stocks', 'sacks'],
    monsters: [
      ['rat', 'rat', 'zombie'],
      ['zombie', 'archer', 'rat'],
      ['zombie', 'archer', 'skel'],
      ['archer', 'zombie', 'skel', 'cube'],
    ],
    miniBosses: ['reviewer', 'creep'],
    finalBosses: ['angel', 'monolith'],
    helpers: ['zombie', 'zombie', 'archer', 'skel'],
    ambient: 0.24,
    tint: [0.9, 0.93, 1.06],
    roomNames: {
      entrance: 'The city gate',
      library: 'The scriptorium',
      armory: 'The smithy yard',
      records: 'The guild hall',
      treasury: 'The counting house',
      workshop: "The artisans' row",
      making: "The builders' guild",
    },
  },
  swamp: {
    name: 'Swamp',
    isRagged: true,
    passage: 3,
    hasWater: true,
    floors: { room: 'mud', corridor: 'plank', lair: 'ash' },
    entrance: 'boat',
    light: 'lantern',
    lairLight: 'campfire',
    stone: 'boulder',
    clutter: ['deadtree', 'reeds', 'stump', 'reeds', 'mushroom', 'log'],
    monsters: [
      ['rat', 'zombie', 'rat'],
      ['zombie', 'spider', 'rat'],
      ['zombie', 'spider', 'archer'],
      ['zombie', 'spider', 'cube'],
    ],
    miniBosses: ['conflict', 'creep'],
    finalBosses: ['monolith', 'dragon'],
    helpers: ['zombie', 'zombie', 'spider', 'archer'],
    ambient: 0.22,
    tint: [0.86, 1.02, 0.88],
    roomNames: {
      entrance: 'The landing',
      library: "The witch's hut",
      armory: "The poacher's camp",
      records: 'The drowned shrine',
      treasury: "The smugglers' cache",
      workshop: 'The reed weavers',
      making: "The mapmaker's hut",
    },
  },
}

export const SETTING_IDS = Object.keys(SETTINGS) as SettingId[]

export const isSettingId = (value: unknown): value is SettingId =>
  SETTING_IDS.some((id) => id === value)

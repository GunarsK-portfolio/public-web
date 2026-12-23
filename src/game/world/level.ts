import type { Point } from '../iso'
import type { RoomRole, SettingId } from './settings'

export type PropKind =
  | 'anvil'
  | 'armor'
  | 'banner'
  | 'bannerpole'
  | 'barrel'
  | 'board'
  | 'boat'
  | 'bones'
  | 'boulder'
  | 'bush'
  | 'campfire'
  | 'cart'
  | 'chest'
  | 'chestOpen'
  | 'cobweb'
  | 'crate'
  | 'crystal'
  | 'deadtree'
  | 'diplomas'
  | 'drafting'
  | 'dummy'
  | 'fountain'
  | 'gate'
  | 'gold'
  | 'haycart'
  | 'lamp'
  | 'lantern'
  | 'lectern'
  | 'log'
  | 'minis'
  | 'mushroom'
  | 'pillar'
  | 'rack'
  | 'reeds'
  | 'sacks'
  | 'seal'
  | 'shelf'
  | 'shrine'
  | 'sign'
  | 'stairs'
  | 'stall'
  | 'stocks'
  | 'stump'
  | 'table'
  | 'tapestry'
  | 'timber'
  | 'torch'
  | 'tree'
  | 'trough'
  | 'wagon'
  | 'well'

// Lies on the floor: walked over, and drawn under all else
export const FLAT: readonly PropKind[] = ['gold', 'bones']

export type MonsterKind =
  'rat' | 'skel' | 'archer' | 'zombie' | 'spider' | 'mimic' | 'cube' | 'monolith' | 'micro'

export const CHAMPION_IDS = ['spaghetti', 'nda'] as const
export type ChampionId = (typeof CHAMPION_IDS)[number]

// What a visitor reads at an object
export type PanelId =
  | 'intro'
  | 'about'
  | 'skills'
  | 'experience'
  | 'project'
  | 'miniatures'
  | 'certifications'
  | 'built'
  | 'contact'

// The shrine is drunk from, and some chests hold loot
export type ContentId = PanelId | 'shrine' | 'loot'

export interface LevelObject {
  kind: PropKind
  x: number
  y: number
  // The wall it hangs on: north is towards -y, west towards -x
  wall?: 'north' | 'west'
  blocks?: boolean
  // May go when it walls off a pocket of floor
  loose?: boolean
  // It burns, also when its kind has no light of its own
  brazier?: boolean
  hidden?: boolean
  content?: ContentId
  // Which project a chest holds
  project?: number
  // A monster that passes for a chest until it wakes
  mimic?: boolean
}

// Where a monster stands when the run starts
export interface Spawn {
  kind: MonsterKind
  x: number
  y: number
  champion?: ChampionId
  // The one that keeps the lair
  isFinal?: boolean
}

// Cells from the middle of its cell to where a prop at a wall stands or hangs
const TO_WALL: Partial<Record<PropKind, number>> = {
  torch: 0.46,
  banner: 0.46,
  tapestry: 0.47,
  diplomas: 0.47,
  shelf: 0.3,
  rack: 0.36,
  minis: 0.28,
}
export const leanOf = ({ kind, wall }: LevelObject): Point => {
  const off = wall ? (TO_WALL[kind] ?? 0) : 0
  return wall === 'west' ? { x: -off, y: 0 } : { x: 0, y: -off }
}

// The projects that get a chest
export const MOST_CHESTS = 3

// Whether it holds something for a visitor, and is there now
export const isUsable = ({ content, hidden }: LevelObject) => Boolean(content) && !hidden

export interface Room {
  index: number
  role: RoomRole
  x: number
  y: number
  w: number
  h: number
  cx: number
  cy: number
  // How many rooms it is from the entrance
  depth: number
  floor: string
  name?: string | undefined
}

export interface Level {
  seed: number
  setting: SettingId
  width: number
  height: number
  // By cell, row after row: the floor's kind, water among them, or null for rock
  floor: (string | null)[]
  // The room's index, or -1
  room: Int16Array
  blocked: Uint8Array
  rooms: Room[]
  entrance: Room
  lair: Room
  // The cells that close the lair's only way in
  seal: Point[]
  objects: LevelObject[]
  monsters: Spawn[]
}

export type Carved = Omit<Level, 'seed' | 'setting' | 'objects' | 'monsters'>

type Width = Pick<Level, 'width'>
export type Size = Pick<Level, 'width' | 'height'>

// Where a cell stands in the arrays by cell, and back
export const indexAt = ({ width }: Width, x: number, y: number) => y * width + x
export const pointAt = ({ width }: Width, index: number): Point => ({
  x: index % width,
  y: Math.floor(index / width),
})
// The same for the cell a point is in
export const cellIndexAt = (size: Width, { x, y }: Point) =>
  indexAt(size, Math.floor(x), Math.floor(y))

export const isInside = ({ width, height }: Size, x: number, y: number) =>
  x >= 0 && y >= 0 && x < width && y < height

// The room a point is in, if it is no corridor
export const roomAt = (level: Carved, point: Point): Room | undefined =>
  level.rooms[level.room[cellIndexAt(level, point)] ?? -1]

export const isFloor = (level: Carved, x: number, y: number) =>
  isInside(level, x, y) && level.floor[indexAt(level, x, y)] !== null

// Floor to see and shoot across, and blocked for whoever walks
export const WATER = 'water'
export const isWater = (level: Carved, x: number, y: number) =>
  isInside(level, x, y) && level.floor[indexAt(level, x, y)] === WATER
export const isLand = (level: Carved, x: number, y: number) =>
  isFloor(level, x, y) && !isWater(level, x, y)

// Rock is drawn tall unless floor lies behind it, which a tall wall would hide
export const isTall = (level: Carved, x: number, y: number) =>
  !isFloor(level, x, y) &&
  !isFloor(level, x - 1, y) &&
  !isFloor(level, x, y - 1) &&
  !isFloor(level, x - 1, y - 1)

export const isOpen = (level: Carved, x: number, y: number) =>
  isFloor(level, x, y) && !level.blocked[indexAt(level, x, y)]

// What a shot crosses
export const isOpenOrWater = (level: Carved, x: number, y: number) =>
  isOpen(level, x, y) || isWater(level, x, y)

export const isOpenIn = (level: Carved, room: Room, x: number, y: number) =>
  level.room[indexAt(level, x, y)] === room.index && isOpen(level, x, y)

// Row after row, those that are no floor of its own among them
export const cellsOf = ({ x, y, w, h }: Room): Point[] =>
  Array.from({ length: w * h }, (_, i) => ({ x: x + (i % w), y: y + Math.floor(i / w) }))

// The middle stays clear for the portfolio's object and the hero
export const isMiddle = ({ cx, cy }: Room, x: number, y: number) =>
  Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 1

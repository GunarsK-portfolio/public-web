import type props from '../art/sheets/props.json'
import { cellsAround, nearest, type Point } from '../iso'
import type { RoomRole, SettingId } from './settings'

// As the sheet names them, what lies on the floor as loot among them
export type PropKind = keyof typeof props.index

// Lies on the floor: walked over, and drawn under all else
export const FLAT: readonly PropKind[] = ['gold', 'bones']

// The painted miniatures, in the order they are shown in
export const BOSS_KINDS = [
  'reviewer',
  'opinion',
  'check',
  'conflict',
  'creep',
  'monolith',
  'angel',
  'dragon',
] as const
export type BossKind = (typeof BOSS_KINDS)[number]
export const isBossKind = (value: unknown): value is BossKind =>
  BOSS_KINDS.some((kind) => kind === value)
export type MonsterKind =
  'rat' | 'skel' | 'archer' | 'zombie' | 'spider' | 'mimic' | 'cube' | 'micro' | BossKind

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
  // Its flame is blown out for a while
  isOut?: boolean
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
// There, as far from the object's own x and y
export const leanOf = ({ kind, wall, x, y }: LevelObject): Point => {
  const off = wall ? (TO_WALL[kind] ?? 0) : 0
  return wall === 'west' ? { x: x - off, y } : { x, y: y - off }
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

export type Carved = Omit<Level, 'setting' | 'objects' | 'monsters'>

export type Size = Pick<Level, 'width' | 'height'>

// Where a cell stands in the arrays by cell, and back
export const indexAt = ({ width }: Size, x: number, y: number) => y * width + x
export const pointAt = ({ width }: Size, index: number): Point => ({
  x: index % width,
  y: Math.floor(index / width),
})
// The same for the cell a point is in
export const cellIndexAt = (size: Size, { x, y }: Point) =>
  indexAt(size, Math.floor(x), Math.floor(y))

export const isInside = ({ width, height }: Size, x: number, y: number) =>
  x >= 0 && y >= 0 && x < width && y < height

// The final boss, which keeps the lair
export const keeperOf = <One extends Pick<Spawn, 'isFinal'>>(monsters: readonly One[]) =>
  monsters.find(({ isFinal }) => isFinal)

// Where no common monster lives
export const EMPTY_ROLES: readonly RoomRole[] = ['entrance', 'shrine', 'lair']
// The deepest of the other rooms, the first of several as deep
export const miniBossRoomOf = ({ rooms }: Pick<Level, 'rooms'>) =>
  nearest(
    rooms.filter(({ role }) => !EMPTY_ROLES.includes(role)),
    ({ depth }) => -depth
  ) as Room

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

// A wall stands on each rock cell that touches floor
export const hasWall = (level: Carved, cell: Point) =>
  !isFloor(level, cell.x, cell.y) && cellsAround(cell, 1).some(({ x, y }) => isFloor(level, x, y))

// Rock is drawn tall unless floor lies behind it, which a tall wall would hide
export const isTall = (level: Carved, x: number, y: number) =>
  !isFloor(level, x, y) &&
  !isFloor(level, x - 1, y) &&
  !isFloor(level, x, y - 1) &&
  !isFloor(level, x - 1, y - 1)

export const hasHighWall = (level: Carved, cell: Point) =>
  isTall(level, cell.x, cell.y) && hasWall(level, cell)

// Which of a fence's frames stands on a rock cell that is not tall: along the floor behind it on one side, or round a corner
export function fenceAt(level: Carved, x: number, y: number): 0 | 1 | 2 | 3 {
  const isAbove = isFloor(level, x, y - 1)
  if (isFloor(level, x - 1, y)) return isAbove ? 2 : 1
  return isAbove ? 0 : 3
}

export const isOpen = (level: Carved, x: number, y: number) =>
  isFloor(level, x, y) && !level.blocked[indexAt(level, x, y)]

// What a shot crosses
export const isOpenOrWater = (level: Carved, x: number, y: number) =>
  isOpen(level, x, y) || isWater(level, x, y)

export const isOpenIn = (level: Carved, room: Room, x: number, y: number) =>
  level.room[indexAt(level, x, y)] === room.index && isOpen(level, x, y)

// The floor between four walls
export type Floor = Pick<Room, 'x' | 'y' | 'w' | 'h'>
// Whether a point lies on it, or no more than so many cells beside it
export const isIn = ({ x, y, w, h }: Floor, at: Point, beyond = 0) =>
  at.x >= x - beyond && at.x < x + w + beyond && at.y >= y - beyond && at.y < y + h + beyond
// Row after row, those that are no floor of its own among them
export const cellsOf = ({ x, y, w, h }: Floor): Point[] =>
  Array.from({ length: w * h }, (_, i) => ({ x: x + (i % w), y: y + Math.floor(i / w) }))

export const openCellsOf = (level: Carved, room: Room) =>
  cellsOf(room).filter(({ x, y }) => isOpenIn(level, room, x, y))

// The middle stays clear for the portfolio's object and the hero
export const isMiddle = ({ cx, cy }: Room, x: number, y: number) =>
  Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 1

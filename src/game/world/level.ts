import type { Point } from '../iso'
import type { RoomRole, SettingId } from './settings'

export type PropKind =
  | 'anvil'
  | 'banner'
  | 'barrel'
  | 'bones'
  | 'chest'
  | 'chestOpen'
  | 'cobweb'
  | 'crate'
  | 'diplomas'
  | 'drafting'
  | 'gold'
  | 'lectern'
  | 'minis'
  | 'pillar'
  | 'rack'
  | 'seal'
  | 'shelf'
  | 'shrine'
  | 'sign'
  | 'stairs'
  | 'table'
  | 'tapestry'
  | 'torch'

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

// The shrine is drunk from
export type ContentId = PanelId | 'shrine'

export interface LevelObject {
  kind: PropKind
  x: number
  y: number
  // The wall it hangs on: north is towards -y, west towards -x
  wall?: 'north' | 'west'
  blocks?: boolean
  // May go when it walls off a pocket of floor
  loose?: boolean
  brazier?: boolean
  hidden?: boolean
  content?: ContentId
  // Which project a chest holds
  project?: number
}

// Whether a visitor can use it now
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
  floor: string
  name?: string | undefined
}

export interface Level {
  seed: number
  setting: SettingId
  width: number
  height: number
  // By cell, row after row: the floor's kind, or null for rock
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
}

export type Carved = Omit<Level, 'seed' | 'setting' | 'objects'>

type Size = Pick<Level, 'width'>

// Where a cell stands in the arrays by cell, and back
export const indexAt = ({ width }: Size, x: number, y: number) => y * width + x
export const pointAt = ({ width }: Size, index: number): Point => ({
  x: index % width,
  y: Math.floor(index / width),
})

export const isFloor = (level: Carved, x: number, y: number) =>
  x >= 0 &&
  y >= 0 &&
  x < level.width &&
  y < level.height &&
  level.floor[indexAt(level, x, y)] !== null

// Rock is drawn tall unless floor lies behind it, which a tall wall would hide
export const isTall = (level: Carved, x: number, y: number) =>
  !isFloor(level, x, y) &&
  !isFloor(level, x - 1, y) &&
  !isFloor(level, x, y - 1) &&
  !isFloor(level, x - 1, y - 1)

export const isOpen = (level: Carved, x: number, y: number) =>
  isFloor(level, x, y) && !level.blocked[indexAt(level, x, y)]

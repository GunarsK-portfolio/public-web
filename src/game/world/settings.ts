import type { MonsterKind, PropKind } from './level'

export type RoomRole =
  | 'entrance'
  | 'library'
  | 'armory'
  | 'records'
  | 'treasury'
  | 'workshop'
  | 'making'
  | 'lair'
  | 'shrine'
  | 'filler'

export type SettingId = 'crypt'

type Pool = readonly MonsterKind[]

export interface Setting {
  // Floor kinds as tiles.json names them; a role without its own takes `room`
  floors: { room: string; corridor: string } & Partial<Record<RoomRole, string>>
  clutter: readonly PropKind[]
  // By depth, the shallowest rooms' first
  monsters: readonly [Pool, Pool, ...Pool[]]
  // The one that waits in the lair
  keeper: MonsterKind
  // Those it calls
  helpers: Pool
  // Light with no torch near: everywhere, and what a room and the lair add to it
  ambient: { all: number; room: number; lair: number }
  roomNames: Partial<Record<RoomRole, string>>
}

export const SETTINGS: Record<SettingId, Setting> = {
  crypt: {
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
    clutter: ['barrel', 'crate', 'barrel', 'bones', 'cobweb'],
    monsters: [
      ['rat', 'rat', 'skel'],
      ['skel', 'archer', 'rat', 'zombie'],
      ['zombie', 'archer', 'spider', 'skel'],
      ['spider', 'zombie', 'archer', 'cube'],
    ],
    keeper: 'monolith',
    helpers: ['zombie', 'zombie', 'archer', 'spider'],
    ambient: { all: 0.12, room: 0.1, lair: 0.14 },
    roomNames: {
      entrance: 'The descent',
      library: 'The library',
      armory: 'The armory',
      records: 'The hall of records',
      treasury: 'The treasury',
      workshop: 'The workshop',
      making: "The masons' lodge",
      lair: "The Monolith's hall",
    },
  },
}

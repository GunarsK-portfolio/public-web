import type { PropKind } from './level'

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

export interface Setting {
  // Floor kinds as tiles.json names them; a role without its own takes `room`
  floors: { room: string; corridor: string } & Partial<Record<RoomRole, string>>
  clutter: readonly PropKind[]
  // Light with no torch near
  ambient: number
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
    ambient: 0.12,
    roomNames: {
      entrance: 'The descent',
      library: 'The library',
      armory: 'The armory',
      records: 'The hall of records',
      treasury: 'The treasury',
      workshop: 'The workshop',
      making: "The masons' lodge",
      lair: "Ashmaw's lair",
    },
  },
}

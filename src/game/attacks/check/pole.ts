import { aroundOf, MONSTER_SHEETS } from '../../art/sheets'
import { DEGREE, pixelsTo, placeRound } from '../../iso'
import type { Actor } from '../../rules/actor'
import type { Swung } from '../trails'

// The hammer and the burning censer, one at each end of his pole

export const SHEET = aroundOf(MONSTER_SHEETS.check)

// Each by the pictures of his blow with the hammer, measured on his sheet: degrees to his right from where he looks, cells from him, and pixels up
export const IRON: readonly Swung[] = [
  [105, 1.35, 43],
  [110, 1.32, 47],
  [116, 1.26, 52],
  [75, 1.54, 44],
  [33, 1.57, 29],
  [1, 1.72, 17],
  [8, 1.75, 20],
  [61, 1.57, 40],
]
export const CENSER: readonly Swung[] = [
  [-54, 1.5, 12],
  [-42, 1.5, 16],
  [-30, 1.5, 20],
  [-48, 1.8, 20],
  [-90, 1.8, 20],
  [-126, 1.35, 32],
  [-120, 1.5, 28],
  [-66, 1.8, 20],
]
// By those of his blow with the censer, as it comes round
export const CENSER_ROUND = {
  2: [-60, 1.94, 24],
  3: [-43, 1.92, 21],
  4: [-18, 1.7, 25],
} as const satisfies Record<number, Swung>
export type CenserPicture = keyof typeof CENSER_ROUND

export function pose(boss: Actor, animation: string, picture: number, facing: number) {
  boss.poseAt(animation, picture)
  boss.facing = facing
}

// Where an end is seen from his foot, in pixels
export const endAt = ([angle, cells, up]: Swung, facing: number) =>
  pixelsTo(facing, placeRound(angle * DEGREE, cells, up))

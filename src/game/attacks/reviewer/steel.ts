import { sparks, type Recipe, type Span } from '../../art/bursts'
import { FROST, STEEL, tintOf } from '../../art/palette'
import { area, type Pen } from '../../art/pictures'
import type { Px } from '../../art/px'
import { aroundOf, MONSTER_SHEETS } from '../../art/sheets'
import { ORIGIN, placeFrom, type Place, type Point } from '../../iso'
import { band, type Way } from '../trails'

// What the attacks of The Code Reviewer share: his sheet, the air his weapons cut, the shapes they leave on the floor and their cold light

export const SHEET = aroundOf(MONSTER_SHEETS.reviewer)
// The parts of a cut through the air
const PARTS = 24

// Whether a place of one who looks that way is on our side of him
export function isBefore(way: Point, place: Place) {
  const { x, y } = placeFrom(ORIGIN, way, place)
  return x + y >= 0
}
// How far to the right of the screen a way goes: 1 at most, or -1 to the left
export const rightOf = ({ x, y }: Point) => (x - y) / Math.SQRT2

// The way of a weapon through the air, and which of it is on our side of him
export interface Cut {
  way: Way
  isNear: (share: number) => boolean
}

// The parts of a cut that go before him or behind him, as from and to
export const partsOf = ({ isNear }: Pick<Cut, 'isNear'>, isFront: boolean, from = 0, to = 1) =>
  Array.from({ length: PARTS }, (_, i) => [i / PARTS, (i + 1) / PARTS] as const).filter(
    ([start]) => isNear(start) === isFront && start >= from && start < to
  )

// A strip of one colour along those
export function bandOn(
  px: Px,
  { way }: Cut,
  parts: ReturnType<typeof partsOf>,
  colour: string,
  sides: (share: number) => readonly [number, number]
) {
  for (const part of parts) band(px, way, part, colour, sides, 1)
}

// A shape on the floor: its corners ahead of a point and to the right of it, all moved so many cells down the screen
export type Shape = readonly (readonly [ahead: number, right: number])[]
export function flatShape(pen: Pen, colour: string, at: Point, way: Point, shape: Shape, down = 0) {
  const corners = shape.map((corner) => {
    const { x, y } = placeFrom(at, way, corner)
    return [x + down, y + down] as const
  })
  area(pen, colour, corners)
}

// The cold light of his great axe, from dark to light
export const COLD = ['#39445c', '#64789a', '#9db2cc', STEEL[2], STEEL[3]] as const
// Sparks off steel that is cold
export const coldSparks = (count: number, speed: Span, up: number): Recipe => ({
  ...sparks(count, speed, up),
  colours: [STEEL[3], FROST[3], FROST[2]].map(tintOf),
})

import { scatterOf, type Span } from '../../art/bursts'
import { EIGHTH, pixelsTo, type Point } from '../../iso'
import type { Act } from '../../rules/act'
import { groundGrit } from '../debris'

// What the attacks of The Deadline share: where its spear is, and the air around it

// Both ends of its spear, in pixels from its feet on the screen
export interface Held {
  hand: Point
  tip: Point
}

// The same by the way it faces, measured on its sheet: to the right of its feet and above them
type Row = readonly [handRight: number, handUp: number, tipRight: number, tipUp: number]
const heldIn = (rows: readonly Row[]) => (direction: number) => {
  const [handRight, handUp, tipRight, tipUp] = rows[direction % rows.length] as Row
  return { hand: { x: handRight, y: -handUp }, tip: { x: tipRight, y: -tipUp } }
}

// Raised for a cut, on its way down, and thrust out. As long as it is painted anew, for its wings hide much of its own
export const raised = heldIn([
  [-14, 50, -41, 104],
  [-9, 50, -11, 110],
  [0, 50, 36, 98],
  [8, 54, 43, 98],
  [11, 56, 28, 99],
  [9, 58, 6, 106],
  [4, 54, -21, 104],
  [-5, 57, -35, 93],
])
export const swinging = heldIn([
  [-5, 39, -48, 41],
  [2, 41, 50, 38],
  [7, 43, 56, 54],
  [8, 42, 52, 73],
  [10, 45, 25, 95],
  [0, 55, -21, 95],
  [-12, 56, -56, 78],
  [-14, 46, -62, 57],
])
export const thrust = heldIn([
  [-17, 30, -49, 5],
  [2, 14, 4, -3],
  [18, 25, 53, 8],
  [43, 34, 72, 34],
  [30, 49, 48, 59],
  [-1, 50, -3, 69],
  [-30, 50, -53, 57],
  [-40, 36, -72, 31],
])
// As a cut has ended, and with the blade in the floor: its hand and the point so many radians to its left
const swept =
  (far: number, up: number) =>
  (direction: number): Held => ({
    hand: pixelsTo(direction + 0.2 / EIGHTH, [0.4, 0, 44]),
    tip: pixelsTo(direction + 0.75 / EIGHTH, [far, 0, up]),
  })
export const ended = swept(2.14, 18)
export const sunk = swept(2.5, 8)

// Dust off the floor from the beat of its wings
export const stirDust = (act: Act, at: Point, count: number, speed: Span) =>
  act.show.burst(
    { ...groundGrit(act, count, speed, 10, at), life: [0.2, 0.5], size: [2, 1], gravity: 30 },
    at,
    2
  )

// Between 0 and 1, always the same for the same number
export const chanceAt = scatterOf(127.1, 3.7, 43758.5)

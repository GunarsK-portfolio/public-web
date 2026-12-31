import type { Around, Picture } from '../../art/pictures'
import { clamp, DEGREE, mix, pixelsTo, placeRound, toScreen, wayOf, type Place } from '../../iso'
import type { Act } from '../../rules/act'
import { sideNear, smooth, type Way } from '../trails'
import { bandOn, isBefore, partsOf, type Cut } from './steel'

// The two swings of his long axe, and the crescent each leaves in the air

// Where the head of the axe is: degrees to his right, cells from him, and pixels up
type Knot = readonly [turn: number, far: number, up: number]

export interface Swing {
  name: string
  // The step its path begins with, and a knot of that for each step from there on
  first: number
  path: readonly [Knot, ...Knot[]]
  // The steps between which it cuts the air
  trail: readonly [from: number, to: number]
  // Which way he is drawn at a step as he looks in a direction, and the picture of his attack
  poseAt: (direction: number, step: number) => readonly [direction: number, picture: number]
}

// Eighths by which he turns away with the axe before it comes round, by the direction he looks in, so that it slants out beside him
const TURNS_AWAY = [-2, -1, -1, -2, 2, 1, -1, -1]
export const ROUND: Swing = {
  name: 'round',
  first: 2,
  path: [
    [114, 1.1, 48],
    [101, 1.5, 42],
    [-15, 1.78, 35],
    [-80, 1.83, 40],
    [-68, 2, 25],
    [-55, 1.18, 5],
  ],
  trail: [3, 5],
  poseAt: (direction, step) => [
    (direction + 8 + (step > 0 && step < 4 ? (TURNS_AWAY[direction] ?? 0) : 0)) % 8,
    step,
  ],
}

// For each direction the four pictures from upright over his head to the floor: ten times the way he is drawn, and the picture
const FALLS = [
  [72, 74, 76, 77],
  [72, 4, 6, 7],
  [35, 25, 26, 17],
  [35, 34, 26, 27],
  [35, 44, 41, 31],
  [54, 45, 46, 47],
  [54, 64, 56, 57],
  [72, 74, 66, 67],
]
export const DOWN: Swing = {
  name: 'down',
  first: 0,
  path: [
    [0, 0, 66],
    [0, 0.65, 60],
    [0, 1.25, 39],
    [0, 1.5, 3],
  ],
  trail: [0, 3],
  poseAt: (direction, step) => {
    const code = FALLS[direction]?.[step] ?? 0
    return [Math.floor(code / 10), code % 10]
  },
}

// Where the head of the axe is at a time between two steps
export function headAt({ path, first }: Swing, step: number): Place {
  const at = (axis: 0 | 1 | 2) =>
    smooth(
      path.map((knot) => knot[axis]),
      step - first
    )
  return placeRound(at(0) * DEGREE, at(1), at(2))
}

// The size of a picture of the air, and where his feet are on it
export const AIR: Around = { w: 112, h: 112, x: 56, y: 82 }
// A crescent has so many parts, and is so many pixels wide where it is widest
export const PARTS = 6
const WIDE = 10
// The hand that holds the axe
const HAND: Place = [0.2, 0, 38]
// Each over the one before, as shares of its width from its rim to his hand
const TONES = [
  { colour: '#5d7ba6', from: 0.6, to: 1 },
  { colour: '#a9c6ea', from: 0.3, to: 0.65 },
  { colour: '#ffffff', from: 0, to: 0.35 },
]

// From one of its parts to another, the half before him or the one behind him: white at the rim and pointed at both ends
export function crescent(
  act: Act,
  swing: Swing,
  direction: number,
  tail: number,
  head: number,
  isFront: boolean
): Picture {
  const [begins, ends] = swing.trail
  const [from, to] = [mix(begins, ends, tail / PARTS), mix(begins, ends, head / PARTS)]
  const key = `${swing.name}-${direction}-${tail}-${head}-${isFront ? 'front' : 'back'}`
  return act.pictureIn(key, AIR, (px) => {
    const looks = wayOf(direction)
    // Straight towards us or away the fall would be a line: there it bends to the side, as the axe does in his pictures
    const bend = swing === DOWN && direction % 4 === 1 ? 24 : 0
    // Round, away from us, it goes behind his shoulders and not over his helmet
    const sunk = swing === ROUND ? Math.max(0, -1.3 * toScreen(looks).y) : 0
    const way: Way = (share) => {
      const step = mix(from, to, clamp(share, 0, 1))
      const { x, y } = pixelsTo(direction, headAt(swing, step))
      return { x: x - bend * Math.sin((Math.PI * step) / 3), y: y + sunk }
    }
    const cut: Cut = {
      way,
      isNear: (share) => isBefore(looks, headAt(swing, mix(from, to, share))),
    }
    const inward = sideNear(way, 0.5, pixelsTo(direction, HAND))
    const most = WIDE * Math.min(1, (1.4 * (to - from)) / (ends - begins))
    const wide = (share: number) => most * Math.sin(Math.PI * share ** 1.7)
    const parts = partsOf(cut, isFront).filter(([a, b]) => wide((a + b) / 2) > 1.4)
    for (const { colour, from: rim, to: core } of TONES)
      bandOn(px, cut, parts, colour, (share) => {
        const reach = inward * wide(share)
        return [reach * rim, reach * core]
      })
  })
}

// Whether some of it goes before him, and whether some goes behind him
export const halvesOf = (swing: Swing, direction: number) => {
  const isNear = (share: number) =>
    isBefore(wayOf(direction), headAt(swing, mix(...swing.trail, share)))
  return [true, false].filter((isFront) => partsOf({ isNear }, isFront).length)
}

// All that are seen as it grows and as it runs out
export function crescents(act: Act, swing: Swing, direction: number) {
  const grown = Array.from({ length: PARTS - 1 }, (_, i) => [0, i + 2] as const)
  const spent = Array.from({ length: PARTS - 2 }, (_, i) => [i + 1, PARTS] as const)
  return halvesOf(swing, direction).flatMap((isFront) =>
    [...grown, ...spent].map(([tail, head]) => crescent(act, swing, direction, tail, head, isFront))
  )
}

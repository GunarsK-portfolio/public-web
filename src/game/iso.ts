// A cell is a 32 x 16 px diamond
export const HALF_W = 16
export const HALF_H = 8
// Pixels it is high, if it is as high as it is wide
export const CELL_HIGH = 19.6
// How flat the floor is drawn, against how it is
export const FLATNESS = HALF_H / HALF_W

// In radians: a whole turn, from one of the eight directions to the next, and a degree
export const TURN = 2 * Math.PI
export const EIGHTH = TURN / 8
export const DEGREE = TURN / 360

export interface Point {
  x: number
  y: number
}
export const ORIGIN: Point = { x: 0, y: 0 }

// To the right or to the left
export type Side = 1 | -1

export const clamp = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value))
// So far from one number to another
export const mix = (from: number, to: number, share: number) => from + (to - from) * share
// Which of so many steps that share of the time falls into, from 0 on
export const stepIn = (share: number, many: number) => Math.min(many - 1, Math.floor(share * many))
// The same place on a round so long, from 0 on
export const wrap = (value: number, round: number) => ((value % round) + round) % round

// Where something is now, though it goes on
export const pointOf = ({ x, y }: Point): Point => ({ x, y })
export const cellOf = ({ x, y }: Point): Point => ({ x: Math.floor(x), y: Math.floor(y) })
export const centreOf = ({ x, y }: Point): Point => ({ x: x + 0.5, y: y + 0.5 })
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const lengthOf = ({ x, y }: Point) => Math.hypot(x, y)
// How far one place is from another on each axis
export const offset = (from: Point, to: Point): Point => ({ x: to.x - from.x, y: to.y - from.y })

// A step of length 1 that way
export const towards = (from: Point, to: Point): Point => {
  const length = distance(from, to) || 1
  return { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
}

// So many cells that way
export const along = ({ x, y }: Point, way: Point, far: number): Point => ({
  x: x + way.x * far,
  y: y + way.y * far,
})
// A place, or as near to it as so many cells get
export const upTo = (from: Point, to: Point, most: number) =>
  along(from, towards(from, to), Math.min(most, distance(from, to)))
// How many cells further that way one place is than another, below zero behind it
export const farAlong = (from: Point, to: Point, way: Point) =>
  (to.x - from.x) * way.x + (to.y - from.y) * way.y
// To the right of that way, or to its left below zero
export const asideOf = ({ x, y }: Point, side = 1): Point => ({ x: -y * side, y: x * side })
// So far from one place to another
export const partWay = (from: Point, to: Point, share: number): Point => ({
  x: mix(from.x, to.x, share),
  y: mix(from.y, to.y, share),
})

// Radians, from +x towards +y
export const angleOf = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x)
export const angleAlong = ({ x, y }: Point) => Math.atan2(y, x)
// A step of length 1 at such an angle
export const stepAt = (angle: number): Point => ({ x: Math.cos(angle), y: Math.sin(angle) })
// So many of them, evenly all round
export const waysRound = (many: number) =>
  Array.from({ length: many }, (_, i) => stepAt((i * TURN) / many))
// Which of so many ways in a round is the nearest to it
export const nearestWay = (ways: number, angle: number) =>
  wrap(Math.round((angle / TURN) * ways), ways)
// A way as the nearest of so many that pictures are painted for: its number, and a step of length 1
export function paintedWay(ways: number, way: Point) {
  const number = nearestWay(ways, angleAlong(way))
  return { number, step: stepAt((number * TURN) / ways) }
}
// The shorter turn from one angle to another, below zero the other way round
export const turnTo = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from))
// A point turned so many radians round the one it is counted from
export function turned({ x, y }: Point, angle: number): Point {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

// Of two as near, the first
export function nearest<T>(items: Iterable<T>, awayOf: (item: T) => number): T | undefined {
  let found: T | undefined
  let least = Infinity
  for (const item of items) {
    const away = awayOf(item)
    if (away >= least) continue
    found = item
    least = away
  }
  return found
}

// Those up to so many cells away on each axis, its own among them
export const cellsAround = (point: Point, reach: number): Point[] => {
  const { x, y } = cellOf(point)
  const steps = Array.from({ length: 2 * reach + 1 }, (_, i) => i - reach)
  return steps.flatMap((dy) => steps.map((dx) => ({ x: x + dx, y: y + dy })))
}

export const toScreen = ({ x, y }: Point): Point => ({
  x: (x - y) * HALF_W,
  y: (x + y) * HALF_H,
})

// The same in whole pixels
export const pixelAt = (point: Point): Point => {
  const at = toScreen(point)
  return { x: Math.round(at.x), y: Math.round(at.y) }
}

export const toWorld = ({ x, y }: Point): Point => ({
  x: (x / HALF_W + y / HALF_H) / 2,
  y: (y / HALF_H - x / HALF_W) / 2,
})

// Where one place is seen from another, in pixels
export const pixelsFrom = (from: Point, to: Point) => toScreen(offset(from, to))
// The place on the floor that is seen so many pixels from another
export const onFloor = (from: Point, seen: Point) => along(from, toWorld(seen), 1)

// To which side of the screen a way leads: right 1, left -1
export const sideOf = ({ x, y }: Point): Side => (x > y ? 1 : -1)
// The same for one who leans that way, and neither if it leads straight up or down
export const tiltOf = (way: Point) => Math.sign(Math.round(toScreen(way).x))
// Whether it leads up the screen, away from the eye
export const isAway = ({ x, y }: Point) => x + y < -0.1
// The angle on the screen of what goes so many cells that way while it rises so many pixels
export function seenAngle(way: Point, cells = 1, rise = 0) {
  const { x, y } = toScreen(along(ORIGIN, way, cells))
  return Math.atan2(y - rise, x)
}

// At one point of the level, from the lowest to the topmost
const LAYERS = {
  flat: -4,
  fallen: -3,
  shadow: -1,
  drop: -1,
  inside: -0.5,
  body: 0,
  wall: 0,
  prop: 1,
  ring: 1,
  hung: 2,
  flame: 3,
  shot: 4,
  dust: 5,
  spark: 6,
}
export type Layer = keyof typeof LAYERS
// What stands further down the screen is drawn later
export const depthAt = ({ x, y }: Point, layer: Layer) => 100 + (x + y) * 10 + LAYERS[layer]
// How much later one is drawn that stands there than one that stands here
export const depthTo = (from: Point, to: Point) => (to.x + to.y - from.x - from.y) * 10
// Under all of those, and over them
export const DEPTHS = { floor: 0, shade: 1, glow: 9000, number: 9500 }

// The sheets hold eight directions, counted from +y towards +x
export const directionOf = ({ x, y }: Point) => nearestWay(8, Math.atan2(x, y))
export const directionTo = (from: Point, to: Point) => directionOf(offset(from, to))
// The one that is seen the same way, turned round left to right
export const mirrorOf = (direction: number) => (10 - direction) % 8
// The one he is seen in who faces that way, from 8 on turned round left to right
export const seenAs = (facing: number) => (facing < 8 ? facing : mirrorOf(facing % 8))
// The shorter way round from one to another in eighths, below zero the other way
export const eighthsTo = (from: number, to: number) => wrap(to - from + 3, 8) - 3

// Radians, and a step of length 1, in one of them
export const angleAt = (direction: number) => TURN / 4 - direction * EIGHTH
export const wayOf = (direction: number) => stepAt(angleAt(direction))

// A place as one sees it who looks some way: so many cells ahead of him and so many to his right, and if it is on his body so many pixels up
export type Place = readonly [ahead: number, right: number, up: number]
type Spot = readonly [ahead: number, right: number, up?: number]
// One by the radians it is round to the right, and how many cells off
export const placeRound = (angle: number, far: number, up: number): Place => [
  Math.cos(angle) * far,
  Math.sin(angle) * far,
  up,
]
// Where it is on the floor, for one who stands there and looks that way
export const placeFrom = ({ x, y }: Point, way: Point, [ahead, right]: Spot): Point => ({
  x: x + way.x * ahead - way.y * right,
  y: y + way.y * ahead + way.x * right,
})
// From the feet of one who faces that way, in cells and as it is seen, in pixels. From 8 on he faces as in the picture of eight less, turned round left to right
export function cellsTo(facing: number, place: Spot): Point {
  const { x, y } = placeFrom(ORIGIN, wayOf(facing % 8), place)
  return facing < 8 ? { x, y } : { x: y, y: x }
}
export function pixelsTo(facing: number, place: Place): Point {
  const { x, y } = toScreen(cellsTo(facing, place))
  return { x, y: y - place[2] }
}

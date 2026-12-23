// A cell is a 32 x 16 px diamond
export const HALF_W = 16
export const HALF_H = 8
// How flat the floor is drawn, against how it is
export const FLATNESS = HALF_H / HALF_W

export interface Point {
  x: number
  y: number
}

export const cellOf = ({ x, y }: Point): Point => ({ x: Math.floor(x), y: Math.floor(y) })
export const centreOf = ({ x, y }: Point): Point => ({ x: x + 0.5, y: y + 0.5 })
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const lengthOf = ({ x, y }: Point) => Math.hypot(x, y)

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

// Radians, from +x towards +y
export const angleOf = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x)
// A step of length 1 at such an angle
export const stepAt = (angle: number): Point => ({ x: Math.cos(angle), y: Math.sin(angle) })

// The shorter turn from one angle to another, below zero the other way round
export const turnTo = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from))

// Of two as near, the first
export function nearest<T>(items: readonly T[], awayOf: (item: T) => number): T | undefined {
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
// What stands further down the screen is drawn later
export const depthAt = ({ x, y }: Point, layer: keyof typeof LAYERS) =>
  100 + (x + y) * 10 + LAYERS[layer]
// Under all of those, and over them
export const DEPTHS = { floor: 0, shade: 1, glow: 9000, number: 9500 }

// The sheets hold eight directions, counted from +y towards +x
export const directionOf = ({ x, y }: Point) =>
  (Math.round(Math.atan2(x, y) / (Math.PI / 4)) + 8) % 8
export const directionTo = (from: Point, to: Point) =>
  directionOf({ x: to.x - from.x, y: to.y - from.y })

// A step of length 1 in one of them
export const wayOf = (direction: number): Point => {
  const angle = (direction * Math.PI) / 4
  return { x: Math.sin(angle), y: Math.cos(angle) }
}

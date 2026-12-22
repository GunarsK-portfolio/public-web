// A cell is a 32 x 16 px diamond
export const HALF_W = 16
export const HALF_H = 8

export interface Point {
  x: number
  y: number
}

export const cellOf = ({ x, y }: Point): Point => ({ x: Math.floor(x), y: Math.floor(y) })
export const centreOf = ({ x, y }: Point): Point => ({ x: x + 0.5, y: y + 0.5 })
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export const nearest = <T>(items: readonly T[], awayOf: (item: T) => number): T | undefined =>
  [...items].sort((a, b) => awayOf(a) - awayOf(b))[0]

export const toScreen = (x: number, y: number): Point => ({
  x: (x - y) * HALF_W,
  y: (x + y) * HALF_H,
})

export const toWorld = (x: number, y: number): Point => ({
  x: (x / HALF_W + y / HALF_H) / 2,
  y: (y / HALF_H - x / HALF_W) / 2,
})

// What stands further down the screen is drawn later
export const depthAt = (x: number, y: number) => 100 + (x + y) * 10

// The sheets hold eight directions, counted from +y towards +x
export const directionOf = (dx: number, dy: number) =>
  (Math.round(Math.atan2(dx, dy) / (Math.PI / 4)) + 8) % 8

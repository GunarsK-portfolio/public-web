import {
  along,
  cellsAround,
  centreOf,
  clamp,
  distance,
  nearest,
  ORIGIN,
  towards,
  type Point,
} from '../iso'
import {
  cellIndexAt,
  indexAt,
  isInside,
  isOpen,
  openCellsOf,
  roomAt,
  type Level,
  type Size,
} from './level'

// Whether a cell can be walked on
export type Walk = (x: number, y: number) => boolean

// The seal closes the lair too, so a click on the gate, drawn over the lair's floor, leads up to it
export function walkOn(level: Level, isSealOpen: () => boolean, canCross = isOpen): Walk {
  const sealed = new Set(level.seal.map((cell) => cellIndexAt(level, cell)))
  const isSealed = (cell: number) => sealed.has(cell) || level.room[cell] === level.lair.index
  return (x, y) => canCross(level, x, y) && (isSealOpen() || !isSealed(indexAt(level, x, y)))
}

export function canStand(walk: Walk, { x, y }: Point, radius: number): boolean {
  for (let cy = Math.floor(y - radius); cy <= Math.floor(y + radius); cy++)
    for (let cx = Math.floor(x - radius); cx <= Math.floor(x + radius); cx++)
      if (!walk(cx, cy)) return false
  return true
}

// A body already caught on furniture may take any step onto open floor, or it could never leave
export const canStep = (walk: Walk, from: Point, to: Point, radius: number) =>
  canStand(walk, to, radius) || (!canStand(walk, from, radius) && canStand(walk, to, 0))

// Cells between two looks along a line, and how near its ends nothing counts as in the way
const LOOK_EVERY = 0.1
const AT_END = 0.35

// Whether something this wide gets from one point to the other in a straight line
export function hasClearWay(walk: Walk, from: Point, to: Point, radius: number): boolean {
  const way = towards(from, to)
  const end = distance(from, to) - AT_END
  for (let far = AT_END; far < end; far += LOOK_EVERY)
    if (!canStand(walk, along(from, way, far), radius)) return false
  return true
}

// How far something this wide gets that way, so many cells at most, and where that is
export function wayFrom(walk: Walk, from: Point, way: Point, most: number, radius: number) {
  let far = 0
  while (far < most) {
    const next = Math.min(most, far + LOOK_EVERY)
    if (!canStand(walk, along(from, way, next), radius)) break
    far = next
  }
  return { ...along(from, way, far), far, isStopped: far < most }
}

// The same on the way to a place, and no further
export const wayTowards = (walk: Walk, from: Point, to: Point, radius = 0) =>
  wayFrom(walk, from, towards(from, to), distance(from, to), radius)

// There, or at the nearest place around where something this wide fits
export function fitNear(walk: Walk, at: Point, radius: number): Point {
  if (canStand(walk, at, radius)) return at
  // Just inside a cell, or as far off its side as it is wide
  const insets = [0.01, Math.min(radius + 0.01, 0.5)]
  const within = (value: number, cell: number) =>
    insets.map((inset) => clamp(value, cell + inset, cell + 1 - inset))
  const spots = cellsAround(at, 4)
    .flatMap((cell) =>
      within(at.x, cell.x).flatMap((x) => within(at.y, cell.y).map((y) => ({ x, y })))
    )
    .filter((spot) => canStand(walk, spot, radius))
  return nearest(spots, (spot) => distance(spot, at)) ?? at
}

// Cells nearer to it or further off that a clear way is worth
const CLEARED = 1.8
// Cells from the others there within which each cell nearer counts against a spot
const APART = 3

// The free cell of a monster's room, or around one in a passage, that is about so many cells from it, rather with a clear way this wide to it, and not beside another
export function spotBefore(level: Level, monster: Point, away: number, radius: number): Point {
  const walk: Walk = (x, y) => isOpen(level, x, y)
  const foe = centreOf(monster)
  const room = roomAt(level, monster)
  // Of two as near, the one on the camera's side, or the monster would hide him
  const spots = (room ? openCellsOf(level, room) : cellsAround(monster, Math.ceil(away)))
    .filter(({ x, y }) => walk(x, y))
    .filter((cell) => !level.monsters.some(({ x, y }) => x === cell.x && y === cell.y))
    .map(centreOf)
    .reverse()
  const others = level.monsters.map(centreOf).filter((at) => distance(at, foe))
  const off = (spot: Point) =>
    Math.abs(distance(spot, foe) - away) +
    (hasClearWay(walk, spot, foe, radius) ? 0 : CLEARED) +
    others.reduce((sum, at) => sum + Math.max(0, APART - distance(spot, at)), 0)
  return nearest(spots, off) ?? foe
}

const AROUND = cellsAround(ORIGIN, 1).filter(({ x, y }) => x || y)

// The cells a step away, with no corner cut
export const stepsFrom = (walk: Walk, { x, y }: Point): Point[] =>
  AROUND.filter(
    ({ x: dx, y: dy }) =>
      walk(x + dx, y + dy) && (!dx || !dy || (walk(x + dx, y) && walk(x, y + dy)))
  ).map((step) => ({ x: x + step.x, y: y + step.y }))

// Where no way leads
export const FAR = 0xffff

// How many steps each cell is from the goal, up to the most asked for
export function flowTo(
  size: Size,
  walk: Walk,
  goal: Point,
  steps: Uint16Array = new Uint16Array(size.width * size.height),
  most = Infinity
) {
  steps.fill(FAR)
  steps[indexAt(size, goal.x, goal.y)] = 0
  const queue = [goal]
  // What is added on the way is walked too, the nearest first
  for (const cell of queue) {
    const next = (steps[indexAt(size, cell.x, cell.y)] ?? 0) + 1
    if (next > most) break
    for (const other of stepsFrom(walk, cell)) {
      const index = indexAt(size, other.x, other.y)
      if (steps[index] !== FAR) continue
      steps[index] = next
      queue.push(other)
    }
  }
  return steps
}

// A* in eight directions that never cuts a corner; the cells to walk, without the first
export function findPath(walk: Walk, from: Point, to: Point): Point[] | null {
  if (!walk(to.x, to.y)) return null
  interface Node extends Point {
    cost: number
    guess: number
    parent?: Node
  }
  const guess = ({ x, y }: Point) => {
    const dx = Math.abs(x - to.x)
    const dy = Math.abs(y - to.y)
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy)
  }
  // By number, on a map of any width
  const key = ({ x, y }: Point) => (y << 16) | x
  const start: Node = { ...from, cost: 0, guess: guess(from) }
  const open = new Map([[key(start), start]])
  const done = new Set<number>()

  for (;;) {
    const node = nearest(open.values(), (other) => other.cost + other.guess)
    if (!node) return null
    if (node.x === to.x && node.y === to.y) {
      const path: Point[] = []
      for (let step = node; step.parent; step = step.parent) path.unshift({ x: step.x, y: step.y })
      return path
    }
    open.delete(key(node))
    done.add(key(node))
    for (const cell of stepsFrom(walk, node)) {
      const id = key(cell)
      if (done.has(id)) continue
      const cost = node.cost + (cell.x !== node.x && cell.y !== node.y ? Math.SQRT2 : 1)
      if (cost < (open.get(id)?.cost ?? Infinity))
        open.set(id, { ...cell, cost, guess: guess(cell), parent: node })
    }
  }
}

// How (column, row) of the first octant turns into a step on the map, for all eight
const OCTANTS = [
  [1, 0, 0, 1],
  [0, 1, 1, 0],
  [0, -1, 1, 0],
  [-1, 0, 0, 1],
  [-1, 0, 0, -1],
  [0, -1, -1, 0],
  [0, 1, -1, 0],
  [1, 0, 0, -1],
] as const

// Recursive shadowcasting: marks in `seen` each cell in sight of the origin, the walls that stop it included
export function look(size: Size, isOpaque: Walk, origin: Point, radius: number, seen: Uint8Array) {
  seen.fill(0)
  seen[indexAt(size, origin.x, origin.y)] = 1
  for (const [xx, xy, yx, yy] of OCTANTS) {
    const cast = (firstRow: number, from: number, end: number) => {
      let start = from
      for (let row = firstRow; row <= radius && start >= end; row++) {
        let wasOpaque = false
        let nextStart = start
        for (let col = -row; col <= 0; col++) {
          const left = (col - 0.5) / (-row + 0.5)
          const right = (col + 0.5) / (-row - 0.5)
          if (start < right) continue
          if (end > left) break
          const x = origin.x + col * xx - row * xy
          const y = origin.y + col * yx - row * yy
          const inside = isInside(size, x, y)
          if (inside && col * col + row * row < radius * radius) seen[indexAt(size, x, y)] = 1
          const opaque = !inside || isOpaque(x, y)
          if (opaque && !wasOpaque) cast(row + 1, start, left)
          if (!opaque && wasOpaque) start = nextStart
          if (opaque) nextStart = right
          wasOpaque = opaque
        }
        if (wasOpaque) break
      }
    }
    cast(1, 1, 0)
  }
}

import type { Point } from '../iso'
import { indexAt, isOpen, type Level } from './level'

// Whether a cell can be walked on
export type Walk = (x: number, y: number) => boolean

// The seal closes the lair too, so a click on the gate, drawn over the lair's floor, leads up to it
export function walkOn(level: Level, isSealOpen: () => boolean): Walk {
  const sealed = new Set(level.seal.map(({ x, y }) => indexAt(level, x, y)))
  const isSealed = (cell: number) => sealed.has(cell) || level.room[cell] === level.lair.index
  return (x, y) => isOpen(level, x, y) && (isSealOpen() || !isSealed(indexAt(level, x, y)))
}

export function canStand(walk: Walk, { x, y }: Point, radius: number): boolean {
  for (let cy = Math.floor(y - radius); cy <= Math.floor(y + radius); cy++)
    for (let cx = Math.floor(x - radius); cx <= Math.floor(x + radius); cx++)
      if (!walk(cx, cy)) return false
  return true
}

// A body already caught on furniture may take any step onto open floor, or it could never leave
export const canStep = (walk: Walk, from: Point, to: Point, radius: number) =>
  canStand(walk, to, radius) ||
  (!canStand(walk, from, radius) && walk(Math.floor(to.x), Math.floor(to.y)))

const DIAGONAL = Math.SQRT2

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
    return Math.max(dx, dy) + (DIAGONAL - 1) * Math.min(dx, dy)
  }
  const key = ({ x, y }: Point) => `${x},${y}`
  const start: Node = { ...from, cost: 0, guess: guess(from) }
  const open = new Map([[key(start), start]])
  const done = new Set<string>()

  while (open.size) {
    const node = [...open.values()].reduce((best, other) =>
      other.cost + other.guess < best.cost + best.guess ? other : best
    )
    if (node.x === to.x && node.y === to.y) {
      const path: Point[] = []
      for (let step = node; step.parent; step = step.parent) path.unshift({ x: step.x, y: step.y })
      return path
    }
    open.delete(key(node))
    done.add(key(node))
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const cell = { x: node.x + dx, y: node.y + dy }
        const id = key(cell)
        if (done.has(id) || !walk(cell.x, cell.y)) continue
        if (dx && dy && !(walk(cell.x, node.y) && walk(node.x, cell.y))) continue
        const cost = node.cost + (dx && dy ? DIAGONAL : 1)
        if (cost < (open.get(id)?.cost ?? Infinity))
          open.set(id, { ...cell, cost, guess: guess(cell), parent: node })
      }
  }
  return null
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
export function look(
  size: Pick<Level, 'width' | 'height'>,
  isOpaque: Walk,
  origin: Point,
  radius: number,
  seen: Uint8Array
) {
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
          const inside = x >= 0 && y >= 0 && x < size.width && y < size.height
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

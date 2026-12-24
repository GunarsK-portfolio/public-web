import {
  cellOf,
  cellsAround,
  centreOf,
  directionOf,
  directionTo,
  distance,
  lengthOf,
  nearest,
  type Point,
} from '../iso'
import { canStand, canStep, findPath, spotBefore, type Walk } from '../world/grid'
import type { BossKind, Level } from '../world/level'
import { girthOf } from './monsters'
import { isWide } from './steering'

export const HERO_RADIUS = 0.28
// Cells between him and the boss he came for as he begins, and one with a wide body
const BEFORE = 4.2
const BEFORE_WIDE = 5.5
// Cells a second
const SPEED = 3.1
// How near the end of his way he stops
export const ARRIVED = 0.02
// How far from a click on a wall the hero looks for floor
const NEAR = 2
// Seconds before an ability's end that the next one may start
export const EARLY = 0.12
const FLINCH = 0.22
const FLASH = 0.1

// What he does on the spot: the animation, and how far through it he is
interface Action {
  animation: string
  time: number
  length: number
}

// Where he begins and rises again, and what he looks at there
interface Home extends Point {
  facing?: Point
}

// In front of the boss he came for, else at the entrance
export function homeOf(level: Level, boss?: BossKind): Home {
  const { cx, cy } = level.entrance
  const foe = level.monsters.find(({ kind }) => kind === boss)
  if (!foe) return centreOf({ x: cx, y: cy + 1 })
  const away = isWide(girthOf(foe.kind)) ? BEFORE_WIDE : BEFORE
  return { ...spotBefore(level, foe, away, HERO_RADIUS), facing: centreOf(foe) }
}

// Where the hero stands and walks, in cells
export class Hero {
  x: number
  y: number
  direction = 1
  isWalking = false
  // The cells his feet have covered
  gait = 0
  // The share of his speed that something leaves him
  pace = 1
  action: Action | undefined
  // Seconds left of a flinch, and of the flash of a hit
  flinch = 0
  flash = 0
  // Seconds since he fell
  downFor: number | undefined
  private path: Point[] = []

  constructor(
    private readonly home: Home,
    private readonly walk: Walk
  ) {
    this.x = home.x
    this.y = home.y
    if (home.facing) this.face(home.facing)
  }

  get cell(): Point {
    return cellOf(this)
  }

  // Whether his next picture differs from the last by more than a breath
  get isOnTheMove() {
    return this.isWalking || this.path.length > 0 || Boolean(this.action) || this.flinch > 0
  }

  get isBusy() {
    return this.action !== undefined && this.action.length - this.action.time > EARLY
  }

  act(animation: string, length: number) {
    this.action = { animation, time: 0, length }
    this.isWalking = false
  }

  // The picture of a hit
  react() {
    this.flash = FLASH
    this.flinch = FLINCH
  }

  fall() {
    this.stop()
    this.action = undefined
    this.isWalking = false
    this.downFor = 0
  }

  revive() {
    this.downFor = undefined
    this.stop()
    this.moveTo(this.home)
    if (this.home.facing) this.face(this.home.facing)
  }

  // From there he goes on to where he was sent
  moveTo({ x, y }: Point) {
    const end = this.path.at(-1)
    this.x = x
    this.y = y
    this.stop()
    if (end) this.goTo(end)
  }

  face(point: Point) {
    this.direction = directionTo(this, point)
  }

  stop() {
    this.path = []
  }

  // Tells whether there is a way
  goTo(point: Point): boolean {
    const cell = this.nearestFloor(point)
    const path = cell && findPath(this.walk, this.cell, cell)
    if (!path) return false
    // Already in the cell he goes to its middle, within reach of what stands beside it
    this.path = (path.length ? path : [cell]).map(centreOf)
    if (canStand(this.walk, point, HERO_RADIUS)) this.path.splice(-1, 1, point)
    return true
  }

  // steer: the way the keys point, over the path
  update(dt: number, steer: Point | null) {
    this.flash = Math.max(0, this.flash - dt)
    this.flinch = Math.max(0, this.flinch - dt)
    if (this.downFor !== undefined) {
      this.downFor += dt
      return
    }
    if (steer) this.stop()
    if (this.action) {
      this.action.time += dt
      if (this.action.time < this.action.length) return
      this.action = undefined
    }
    const way = steer ?? this.wayAlongPath()
    this.isWalking = false
    if (!way) return
    const length = lengthOf(way)
    const reach = Math.min(SPEED * this.pace * dt, steer ? Infinity : length)
    this.direction = directionOf(way)
    const moved = this.move((way.x / length) * reach, (way.y / length) * reach)
    // Straight against a wall he stands
    this.isWalking = moved >= reach / 100
    this.gait += moved
    if (!this.isWalking) this.stop()
  }

  private nearestFloor(point: Point): Point | undefined {
    const wanted = cellOf(point)
    if (this.walk(wanted.x, wanted.y)) return wanted
    const cells = cellsAround(wanted, NEAR).filter(({ x, y }) => this.walk(x, y))
    // Of two as near, the one on the hero's side
    return nearest(
      cells,
      (cell) => distance(centreOf(cell), point) + distance(centreOf(cell), this) / 100
    )
  }

  private wayAlongPath(): Point | null {
    for (let next = this.path[0]; next; next = this.path[0]) {
      const isLast = this.path.length === 1
      if (distance(this, next) > (isLast ? ARRIVED : 0.35))
        return { x: next.x - this.x, y: next.y - this.y }
      this.path.shift()
    }
    return null
  }

  // One axis at a time, so a wall is slid along
  private move(dx: number, dy: number) {
    const before = { x: this.x, y: this.y }
    if (canStep(this.walk, this, { x: this.x + dx, y: this.y }, HERO_RADIUS)) this.x += dx
    if (canStep(this.walk, this, { x: this.x, y: this.y + dy }, HERO_RADIUS)) this.y += dy
    return distance(before, this)
  }
}

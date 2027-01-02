import {
  cellOf,
  cellsAround,
  centreOf,
  directionOf,
  directionTo,
  distance,
  lengthOf,
  nearest,
  offset,
  pointOf,
  type Point,
} from '../iso'
import { canStand, canStep, findPath, spotBefore, type Walk } from '../world/grid'
import type { BossKind } from '../world/bosses'
import type { Level } from '../world/level'
import { girthOf } from './monsters'
import { isWide } from './steering'

export const HERO_RADIUS = 0.28
// Cells between him and the boss he came for as he begins, and one with a wide body
const BEFORE = 4.2
const BEFORE_WIDE = 5.5
// Cells a second
export const SPEED = 3.1
// How near the end of his way he stops
export const ARRIVED = 0.02
// How far from a click on a wall the hero looks for floor
const NEAR = 2
// Seconds before an ability's end that the next one may start
export const EARLY = 0.12
// Cells between two looks along a throw
const LOOK_EVERY = 0.2
const FLINCH = 0.22
const FLASH = 0.1

// What he does on the spot: the animation, and how far through it he is
interface Action {
  animation: string
  time: number
  length: number
}

// Off his feet: which way, how many cells of how many are left, how many a second, and how many pixels up at most
interface Flight {
  way: Point
  left: number
  cells: number
  speed: number
  hop: number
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
  // Seconds he has only stood and breathed
  idleFor = 0
  // Pixels above the floor, radians he leans to the right, and what his colours are multiplied by
  lift = 0
  turn = 0
  tint: string | undefined
  private flight: Flight | undefined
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
    const { isWalking, path, action, flinch, isThrown } = this
    return isWalking || path.length > 0 || Boolean(action) || flinch > 0 || isThrown
  }

  get isBusy() {
    const { action, isThrown } = this
    return isThrown || (action !== undefined && action.length - action.time > EARLY)
  }

  get isThrown() {
    return this.flight !== undefined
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

  // Off his feet that way, until a wall or its end stops him; one who has fallen lies where he is
  throw(way: Point, cells: number, speed: number, hop: number) {
    if (this.downFor !== undefined) return
    this.drop()
    this.flight = { way, left: cells, cells, speed, hop }
  }

  fall() {
    this.drop()
    this.downFor = 0
  }

  revive(home = this.home) {
    this.downFor = undefined
    this.drop()
    this.moveTo(home)
    if (home.facing) this.face(home.facing)
  }

  moveTo({ x, y }: Point) {
    this.x = x
    this.y = y
    this.goOn()
  }

  face(point: Point) {
    this.direction = directionTo(this, point)
  }

  stop() {
    this.path = []
  }

  // All he was doing
  private drop() {
    this.stop()
    this.action = undefined
    this.isWalking = false
    this.flight = undefined
    this.lift = 0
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

  // To where he was sent, by the way from here
  private goOn() {
    const end = this.path.at(-1)
    this.stop()
    if (end) this.goTo(end)
  }

  // steer: the way the keys point, over the path
  update(dt: number, steer: Point | null) {
    this.flash = Math.max(0, this.flash - dt)
    this.flinch = Math.max(0, this.flinch - dt)
    this.idleFor = this.isWalking || this.action ? 0 : this.idleFor + dt
    if (this.downFor !== undefined) {
      this.downFor += dt
      return
    }
    if (this.flight) return this.fly(dt, this.flight)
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

  private fly(dt: number, flight: Flight) {
    const { way, cells, speed, hop } = flight
    const far = Math.min(flight.left, speed * dt)
    flight.left -= far
    // In short steps, so that he lands as near to a wall on a slow device
    const steps = Math.ceil(far / LOOK_EVERY)
    let moved = 0
    for (let step = 0; step < steps; step++)
      moved += this.move((way.x * far) / steps, (way.y * far) / steps)
    const isOver = flight.left <= 0 || moved < far / 100
    this.lift = isOver ? 0 : Math.sin((Math.PI * flight.left) / cells) * hop
    if (!isOver) return
    this.flight = undefined
    this.goOn()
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
      if (distance(this, next) > (isLast ? ARRIVED : 0.35)) return offset(this, next)
      this.path.shift()
    }
    return null
  }

  // One axis at a time, so a wall is slid along
  private move(dx: number, dy: number) {
    const before = pointOf(this)
    if (canStep(this.walk, this, { x: this.x + dx, y: this.y }, HERO_RADIUS)) this.x += dx
    if (canStep(this.walk, this, { x: this.x, y: this.y + dy }, HERO_RADIUS)) this.y += dy
    return distance(before, this)
  }
}

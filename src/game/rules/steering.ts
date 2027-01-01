import {
  along,
  angleAlong,
  angleAt,
  cellOf,
  cellsAround,
  centreOf,
  directionOf,
  distance,
  EIGHTH,
  lengthOf,
  nearest,
  offset,
  ORIGIN,
  pointOf,
  towards,
  turned,
  turnTo,
  type Point,
} from '../iso'
import { canStand, FAR, flowTo, hasClearWay, stepsFrom, type Walk } from '../world/grid'
import { indexAt, isInside, type Size } from '../world/level'

// A body with a larger radius than this does not fit in every open cell
const WIDE = 0.5
// The steps it is led over; from further off it knows no way
const LED = 60
// How near the hero a monster comes straight at him, in cells
const STRAIGHT = 3.5
// The share of its radius that must fit all along, or a body beside a wall would never go straight
const SLIM = 0.95
// Turns tried when the body does not fit, in radians
const TURNS = [0, 0.5, -0.5, 1, -1, 1.5, -1.5]
// Seconds without headway, and the cells that count as some
const PATIENCE = 1.5
const HEADWAY = 0.4
// Seconds it then keeps to the field, and squeezes past if that led nowhere either
const DETOUR = 2.5
const SQUEEZE = 2
export const SQUEEZED = 0.45
// Seconds it stands before it turns to the hero
const STILL_AFTER = 0.15
// Radians beside the way it faces from which it turns: past the border to the next, or it would flick there and back
const TURNS_FROM = 0.7 * EIGHTH
// The share of the way it faces that is left after a 60th of a second
const KEPT = 0.82

export const isWide = (radius: number) => radius > WIDE

// The way to the hero from the cells around him, for a common body and for a wide one
export class Ways {
  private readonly common: Uint16Array
  private readonly wide: Uint16Array
  private from: Point | undefined
  private hasWide = false

  constructor(
    private readonly size: Size,
    private readonly walk: Walk,
    // The radius of the widest body
    private readonly girth: number
  ) {
    this.common = new Uint16Array(size.width * size.height).fill(FAR)
    this.wide = this.common.slice()
  }

  // Again when the hero changes his cell, and for a wide body once there is one
  update(hero: Point, needsWide: boolean) {
    const from = cellOf(hero)
    const isNew = from.x !== this.from?.x || from.y !== this.from.y
    this.from = from
    if (isNew) flowTo(this.size, this.walk, from, this.common, LED)
    if (needsWide && (isNew || !this.hasWide))
      flowTo(this.size, this.fits(from), from, this.wide, LED)
    this.hasWide = needsWide
  }

  // Has the next update start over, as when a cell opens
  remake() {
    this.from = undefined
  }

  // The middle of the next cell on the way: of those as many steps off the one nearest to him, or it would zigzag
  next(body: Point, radius: number): Point | undefined {
    const hero = this.from
    const from = cellOf(body)
    const usesWide = isWide(radius) && this.hasWide
    const isLost = usesWide && this.stepsAt(this.wide, from) === FAR
    const back = isLost ? this.nearestWide(body) : undefined
    if (back) return back
    const field = usesWide && !isLost ? this.wide : this.common
    const here = this.stepsAt(field, from)
    if (!hero || here === FAR) return undefined
    const open: Walk = (x, y) => this.stepsAt(field, { x, y }) < FAR
    const nearer = stepsFrom(open, from).filter((cell) => this.stepsAt(field, cell) < here)
    const best = nearest(nearer, (cell) => distance(cell, hero))
    return best && centreOf(best)
  }

  // A cell counts for a wide body where all of it fits, and right beside the hero
  private fits(hero: Point): Walk {
    // The field asks for a cell up to sixteen times
    const known: (boolean | undefined)[] = []
    return (x, y) => {
      if (Math.abs(x - hero.x) <= 1 && Math.abs(y - hero.y) <= 1) return this.walk(x, y)
      if (!isInside(this.size, x, y)) return false
      return (known[indexAt(this.size, x, y)] ??= canStand(
        this.walk,
        centreOf({ x, y }),
        this.girth
      ))
    }
  }

  // Standing where the wide field does not reach, it heads for the nearest cell it does, if nothing is in between
  private nearestWide(body: Point): Point | undefined {
    const from = cellOf(body)
    const cells = cellsAround(from, 2).filter(
      (cell) =>
        this.stepsAt(this.wide, cell) < FAR && hasClearWay(this.walk, body, centreOf(cell), 0)
    )
    const best = nearest(
      cells,
      (cell) => distance(cell, from) + this.stepsAt(this.wide, cell) / 100
    )
    return best && centreOf(best)
  }

  private stepsAt(field: Uint16Array, { x, y }: Point): number {
    return isInside(this.size, x, y) ? (field[indexAt(this.size, x, y)] ?? FAR) : FAR
  }
}

// A monster's body: where it is, which way it faces, and how it gets about
export class Body {
  x: number
  y: number
  direction: number
  isWalking = false
  private heading = ORIGIN
  private still = 0
  private detour = 0
  private squeeze = 0
  private since = 0
  private mark: Point

  constructor(
    { x, y }: Point,
    readonly radius: number,
    direction: number
  ) {
    this.x = x
    this.y = y
    this.mark = pointOf(this)
    this.direction = direction
  }

  // Whether it needs the wide field
  get isWide() {
    return isWide(this.radius)
  }

  // Which of the eight it takes for a way
  directionFor(way: Point) {
    return directionOf(way)
  }

  face(point: Point) {
    this.direction = this.directionFor(offset(this, point))
    this.heading = ORIGIN
  }

  // Stands, and forgets which way it went
  halt() {
    this.isWalking = false
    this.heading = ORIGIN
  }

  // Goes there if it fits; tells whether it did
  stepTo(to: Point, walk: Walk, radius = this.radius) {
    const fits = canStand(walk, to, radius)
    if (fits) Object.assign(this, to)
    return fits
  }

  // Straight at the hero when near and all of it fits along the way, else by the field
  wayTo(hero: Point, isSeen: boolean, walk: Walk, ways: Ways): Point | undefined {
    const isStraight =
      isSeen &&
      !this.detour &&
      distance(this, hero) < STRAIGHT &&
      hasClearWay(walk, this, hero, this.radius * SLIM)
    const next = isStraight ? hero : ways.next(this, this.radius)
    return next && towards(this, next)
  }

  // Moves by so many cells a second, and faces where it really goes: held by a corner it neither treads nor twitches
  move(dt: number, way: Point, speed: number, walk: Walk, hero: Point) {
    const from = pointOf(this)
    if (lengthOf(way) > 0.2) this.steer({ x: way.x * dt, y: way.y * dt }, walk)
    const step = offset(from, this)
    const kept = KEPT ** (dt * 60)
    const eased = (from: number, to: number) => from * kept + to * (1 - kept)
    this.heading = { x: eased(this.heading.x, step.x), y: eased(this.heading.y, step.y) }
    this.isWalking = lengthOf(step) > speed * dt * 0.2
    this.still = this.isWalking ? 0 : this.still + dt
    const off = turnTo(angleAt(this.direction), angleAlong(this.heading))
    if (this.isWalking && lengthOf(this.heading) > speed * dt * 0.3 && Math.abs(off) > TURNS_FROM)
      this.direction = this.directionFor(this.heading)
    if (this.still > STILL_AFTER) this.face(hero)
  }

  // Without headway it goes round by the field for a while; without any there, a wide body squeezes past
  heed(dt: number, isOnItsWay: boolean) {
    this.detour = Math.max(0, this.detour - dt)
    this.squeeze = Math.max(0, this.squeeze - dt)
    this.since += dt
    if (isOnItsWay && this.since < PATIENCE) return
    if (isOnItsWay && distance(this, this.mark) < HEADWAY) {
      if (this.detour) this.squeeze = SQUEEZE
      this.detour = DETOUR
    }
    this.since = 0
    this.mark = pointOf(this)
  }

  private steer(step: Point, walk: Walk) {
    // Where it does not fit as it stands, no step of its own width would lead it out
    const isTight = this.squeeze > 0 || !canStand(walk, this, this.radius)
    const radius = isTight ? Math.min(this.radius, SQUEEZED) : this.radius
    const goes = (by: Point) => this.stepTo(along(this, by, 1), walk, radius)
    if (TURNS.some((turn) => goes(turned(step, turn)))) return
    // Slid along one axis
    goes({ x: step.x, y: 0 })
    goes({ x: 0, y: step.y })
  }
}

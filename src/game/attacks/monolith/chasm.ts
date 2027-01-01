import { scatterOf } from '../../art/bursts'
import {
  along,
  angleOf,
  asideOf,
  centreOf,
  clamp,
  distance,
  EIGHTH,
  farAlong,
  mix,
  nearest,
  placeFrom,
  stepAt,
  turnTo,
  type Point,
  type Side,
} from '../../iso'
import type { Act } from '../../rules/act'
import type { Fight } from '../../rules/fight'
import { wayFrom } from '../../world/grid'
import { isLand } from '../../world/level'

// The crack that the golem tears open: where it runs, and how it opens and shuts

// Seconds from its blades going in: it pulls twice in vain, with the third pull the ground gives, and it holds that open
export const PULLS = [0, 0.26, 0.56] as const
export const pullAt = (time: number) => PULLS.filter((at) => time >= at).length - 1
export const OPENS = 0.86
export const HOLDS = 1.6
// From when on it shuts, once the golem lets go
const LETS_GO = 0.15
// Seconds its seam cools
const COOLS = 1.4
// How far each pull parts the ground at the golem's feet and heaves it up beside the crack, of 1
const GAPES = [0, 0.12, 0.28]
const HEAVES = [0.15, 0.4, 0.75]
// The share of the way to that in a second, the first moment's pace
const YIELDS = 22

// Cells a second at which it opens and shuts away from the golem, and the seconds each spot takes to
export const TEARS = 34
export const SHUTS = 15
const PARTS = 0.12
const JOINS = 0.3
// Cells: from the golem to where it begins, from there to an edge, beside that where one is in it still, along which a pull is felt, and at most
const START = 0.95
export const HALF = 0.95
const BRINK = 0.16
const FELT = 6
const LONGEST = 12
// Pixels down to the fire at most
export const DEPTH = 15
// Radians from straight down the screen: past that the golem would hide it
export const WIDEST = 2.46
// Radians beside the way to him that it tries, for a pillar may stand too near
const TURNS = [0, 0.13, -0.13, 0.26, -0.26]
// What of him must fit beside it, and how far off its middle
const LANDS = { radius: 0.3, aside: HALF + 0.85 }

export interface Course {
  way: Point
  long: number
}

// So far along and off the crack, to which side, and how far off the edge will be there
interface Spot {
  s: number
  off: number
  side: Side
  reach: number
}

export const chance = scatterOf(127.1, 311.7, 43758.5)
// Between -1 and 1, bent at every whole number
export function crooked(at: number, seed: number) {
  const i = Math.floor(at)
  return 2 * mix(chance(i, seed), chance(i + 1, seed), at - i) - 1
}

// What stands on the floor, whatever it holds: the crack ends before that
const pillarsOf = ({ level, walk }: Fight) =>
  level.objects
    .filter(({ hidden, x, y }) => !hidden && isLand(level, x, y) && !walk(x, y))
    .map(centreOf)

// From the golem to him, or to where he will be when the ground gives, or a little beside that; none where something stops it before
export function courseTo(
  fight: Fight,
  golem: Point,
  there: Point = fight.hero
): Course | undefined {
  const straight = angleOf(golem, fight.hero)
  const aside = turnTo(straight, angleOf(golem, there))
  // It gets no further before one who walks up to it
  const lead = Math.abs(aside) > 2.2 ? 0 : clamp(aside, -1.7, 1.7)
  const away = distance(golem, there)
  const pillars = pillarsOf(fight)
  const courses = TURNS.map((turn) => {
    const wide = clamp(turnTo(EIGHTH, straight + turn + lead), -WIDEST, WIDEST)
    const way = stepAt(EIGHTH + wide)
    const beside = pillars.map((pillar) => ({
      end: farAlong(golem, pillar, way) - START - 0.7,
      off: Math.abs(farAlong(golem, pillar, asideOf(way))),
    }))
    const ends = beside.filter(({ end, off }) => end > -0.7 && off < HALF + 0.35)
    const { far } = wayFrom(fight.walk, golem, way, LONGEST + 1, 0.3)
    // A wall on the near side stands before it
    const wall = far - (way.x + way.y > 0.3 ? 1.05 : 0.75)
    const long = Math.min(LONGEST, wall, ...ends.map(({ end }) => end))
    return { way, long, missedBy: Math.abs(turn) * away }
  })
  // It tapers at its end, so the further beside him it runs, the further past him it must get; a shorter one would be no more than a hole
  const met = courses.filter(
    ({ long, missedBy }) => long > 1.2 && long - missedBy > away - START && missedBy < 0.8
  )
  return nearest(met, ({ long, missedBy }) => 2 * missedBy - Math.min(long, 5))
}

export class Chasm {
  readonly way: Point
  readonly across: Point
  readonly long: number
  readonly from: Point
  // How far down the screen its right side lies
  readonly down: number
  readonly seed: number
  // Seconds since the blades went in; it goes on by itself, also once the golem has fallen
  time = 0
  // How far its cracks have run, how hot they are, and how high the floor is heaved up beside it
  front = -3
  heat = 0
  heave = 0
  private gape = 0
  private shutsAt = OPENS + HOLDS + LETS_GO

  constructor(
    private readonly act: Act,
    { way, long }: Course
  ) {
    this.way = way
    this.long = long
    this.across = asideOf(way)
    this.from = along(act.boss, way, START)
    this.down = way.x - way.y || 0.01
    this.seed = act.random.between(0, 50)
  }

  // Seconds until all of it is shut
  private get closes() {
    return this.shutsAt - LETS_GO + this.long / SHUTS + 0.4
  }

  // What is left of it, down to 0 as the seam is cold
  get left() {
    return 1 - clamp((this.time - this.closes) / COOLS, 0, 1)
  }

  get isShutting() {
    return this.time > this.shutsAt
  }

  get isShut() {
    return this.time > this.shutsAt + 1
  }

  step(dt: number) {
    this.time += dt
    const { act, time, closes, left } = this
    // Without the golem nothing holds it open
    if (act.isOver) this.shutsAt = Math.min(this.shutsAt, time)
    if (time < OPENS) {
      const pull = pullAt(time)
      const share = Math.min(1, dt * YIELDS)
      this.gape += ((GAPES[pull] ?? 0) - this.gape) * share
      this.heave += ((HEAVES[pull] ?? 0) - this.heave) * share
      this.front = time * 50 - 3
      this.heat = 0.45 + (0.15 * time) / OPENS
    } else {
      this.front = Infinity
      this.heave = Math.min(1, left / 0.6)
      const isHeld = time < this.shutsAt - LETS_GO
      this.heat = isHeld ? 0.7 : 0.5 * clamp(1 - (time - closes + 0.3) / 0.9, 0, 1)
    }
  }

  // How far to the right of its line the crack runs there
  bendAt(s: number) {
    return 0.17 * crooked(s / 0.55, this.seed)
  }

  // On that line, or so many cells to its right
  placeAt(s: number, aside = 0): Point {
    return placeFrom(this.from, this.way, [s, aside])
  }

  whereIs(at: Point): Spot {
    const { from, way, across, long, seed } = this
    const s = farAlong(from, at, way)
    const t = farAlong(from, at, across) - this.bendAt(s)
    const side = t < 0 ? -1 : 1
    const taper = (clamp((s + 0.1) / 0.9, 0, 1) * clamp((long - s) / 0.8, 0, 1)) ** 0.6
    const reach = HALF * (1 + 0.14 * crooked(s / 0.4, seed + side)) * taper
    return { s, off: Math.abs(t), side, reach }
  }

  // Pixels down to the fire: less where the hole looks narrow
  depthOf(edge = HALF) {
    return Math.min(DEPTH, (0.9 * edge * 16) / Math.abs(this.down))
  }

  // From 0 to 1, how far its pulls have parted it there: a wedge that is widest at its feet
  gapeAt(s: number) {
    return this.gape * clamp(1 - s / FELT, 0, 1)
  }

  // Seconds since it has torn there, below zero before that
  tornFor(s: number) {
    return this.time - OPENS - s / TEARS
  }

  // From 0 to 1, how far it is open there in all
  openAt(s: number) {
    const opened = Math.max(this.gapeAt(s), clamp(this.tornFor(s) / PARTS, 0, 1))
    const shut = clamp((this.time - this.shutsAt - s / SHUTS) / JOINS, 0, 1)
    return opened * (1 - shut ** 2)
  }

  // So many cells one there is within it as far as it is open now, below zero beside it
  insideAt({ s, off, reach }: Spot) {
    const open = this.openAt(s)
    return s < 0 || s > this.long || open < 0.3 ? -1 : reach * open + BRINK - off
  }

  // To which side he leaves it: the one with more room, else his own, or as it tears from the middle the one nearer to the eye, so that the fire is behind him. Later none if he fits beside it on neither
  exitFrom({ s, side, off, reach }: Spot, isTorn: boolean): Side | undefined {
    const { act, down, way } = this
    const near = isTorn && off < 0.4 && Math.abs(down) > 0.4 ? (down < 0 ? -1 : 1) : side
    const exits = ([near, near === 1 ? -1 : 1] as const).map((to) => ({
      to,
      room: act.ray(this.placeAt(s), asideOf(way, to), LANDS.aside, LANDS.radius).far,
    }))
    const best = nearest(exits, ({ room }) => -room)
    return best && (isTorn || best.room >= reach + BRINK) ? best.to : undefined
  }
}

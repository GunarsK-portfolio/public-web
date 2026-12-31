import {
  along,
  angleOf,
  clamp,
  distance,
  farAlong,
  pixelsFrom,
  pointOf,
  stepAt,
  towards,
  turnTo,
  type Point,
} from '../../iso'
import type { Act, Script } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import { HERO_RADIUS } from '../../rules/hero'
import { canStand, hasClearWay } from '../../world/grid'
import { isHidden } from './knights'

// Where each of the two stands round the hero, and how he gets there

// Cells from the hero, the best first, and how much further off he only waits; how near his place he is there
const FAR = [2.1, 1.7]
const WAITS_OFF = 1.8
const THERE = 0.01
// Radians round the hero from his own side, after the one asked for; behind the hero he only waits
const TURNS = [0.8, -0.8, 1.05, -1.05, 1.4, -1.4]
const BEHIND = [2.7, 3.1, 3.6]
// Radians from his own side within which he may strike
const ASKEW = 1.1
// Cells: how near they come to the hero and to one another on their way
const OFF_HERO = 0.95
const OFF_OTHER = 0.9
// Cells towards the eye at which something tall would hide him
const HIDES = [0.6, 1.2, 1.8, 2.4]
// Points to a cell in which the floor is searched for a way, and the cells round the hero that are
const FINE = 4
const SEARCHED = 4.2
// Looks a cell along a straight way
const LOOKS = 12
// Radians he turns aside past a corner he brushes against
const ASIDE = [0, 0.7, -0.7, 1.4, -1.4]

// A place on his side of the hero; from an idle one he does not strike
interface Spot extends Point {
  isIdle: boolean
}

// One of the two: the side of the hero that is his in radians, the place he goes to, and his blow while it lasts
export interface Knight {
  body: Actor
  home: number
  spot: Spot | undefined
  deed: Script | undefined
  // When its axe came down
  landedAt: number
}

// How far round the hero one is from that side
export const askewOf = ({ hero }: Act, body: Point, home: number) =>
  Math.abs(turnTo(angleOf(hero, body), home))

export const isAtHome = (act: Act, { body, home }: Knight) => askewOf(act, body, home) < ASKEW

// Where he may stand, the best first: near the middle of his side, not hidden by a pillar. Else he only waits, behind the hero or, with the hero in a corner, well behind the other knight
export function spotsOf(act: Act, { body, home }: Knight, tilt: number): Spot[] {
  const { hero, walk } = act
  const { radius } = body
  const spots = [tilt, 0, -tilt, ...TURNS, ...BEHIND].flatMap((turn) => {
    const way = stepAt(home + turn)
    const off = BEHIND.includes(turn) ? WAITS_OFF : 0
    const isIdle = Math.abs(turn) > ASKEW
    return FAR.map((far) => ({ ...along(hero, way, far + off), way, isIdle }))
  })
  return spots
    .filter((at) => canStand(walk, at, radius) && hasClearWay(walk, at, hero, radius))
    .map(({ x, y, way, isIdle }) => {
      const isIll = isHidden(act, along({ x, y }, way, 0.4), HIDES)
      return { x, y, isIdle, ill: isIdle ? 2 : Number(isIll) }
    })
    .sort((one, other) => one.ill - other.ill)
}

// A point the search has come to, and the one before it
interface Step extends Point {
  i: number
  j: number
  before?: Step
}

// The points one gets to from there, the nearest first, up to the first that will do
function stepsFrom(from: Point, isFree: (at: Point) => boolean, isEnough: (at: Point) => boolean) {
  const steps: Step[] = [
    { ...pointOf(from), i: Math.round(from.x * FINE), j: Math.round(from.y * FINE) },
  ]
  const seen = new Set<number>()
  for (const step of steps) {
    if (isEnough(step)) break
    for (const i of [step.i, step.i - 1, step.i + 1])
      for (const j of [step.j, step.j - 1, step.j + 1]) {
        const id = (i << 16) | j
        if (seen.has(id)) continue
        seen.add(id)
        const at = { x: i / FINE, y: j / FINE, i, j, before: step }
        if (isFree(at)) steps.push(at)
      }
  }
  return steps
}

// The first of those places he gets to, and the next point on a way there clear of furniture, the hero and the other knight. The points searched lie fast in the room, or his way would change with every step
export function seek<Place extends Point>(
  act: Act,
  body: Actor,
  spots: readonly Place[],
  other: Actor | undefined,
  berth = OFF_HERO
) {
  const { hero, walk } = act
  // Who is nearer to one of them already comes no nearer
  const offHero = Math.min(berth, distance(body, hero)) - 0.01
  const offOther = other ? Math.min(OFF_OTHER, distance(body, other)) - 0.01 : 0
  const isFree = (at: Point) =>
    distance(at, hero) >= offHero &&
    (!other || distance(at, other) >= offOther) &&
    canStand(walk, at, body.radius)
  const free = spots.filter(isFree)
  const [best] = free
  if (best && distance(body, best) < THERE) return { spot: best }
  const isClear = (to: Point) => {
    const [way, far] = [towards(body, to), distance(body, to)]
    for (let gone = 0; gone < far; gone += 1 / LOOKS)
      if (!isFree(along(body, way, gone))) return false
    return true
  }
  // Mostly nothing is in the way, and the search is dear
  if (best && isClear(best)) return { spot: best, goal: best }

  const most = Math.max(SEARCHED, distance(body, hero) + 0.5)
  const isIn = (at: Point) => distance(at, hero) < most && isFree(at)
  const isAt = (at: Point, spot: Point | undefined) =>
    spot !== undefined && distance(at, spot) < 1 / FINE
  const steps = stepsFrom(body, isIn, (at) => isAt(at, best))
  for (const spot of free) {
    const end = steps.find((step) => isAt(step, spot))
    if (!end) continue
    // The furthest point on the way that he sees straight before him
    let goal: Point = spot
    let before: Step | undefined = end
    while (before?.before && !isClear(goal)) [goal, before] = [before, before.before]
    return { spot, goal: distance(body, spot) > THERE ? goal : undefined }
  }
  return {}
}

// Has him take a step towards there, or a little aside past a corner he brushes against; tells whether one fits
export function stepTowards(body: Point, goal: Point, step: (way: Point) => boolean) {
  const ahead = angleOf(body, goal)
  return ASIDE.some((turn) => step(stepAt(ahead + turn)))
}

// To his place, so many cells a second, and there on guard, his eyes on the hero
export function guard(
  act: Act,
  knight: Knight,
  other: Knight | undefined,
  tilt: number,
  speed: number
) {
  const { hero, walk, dt } = act
  const { body } = knight
  const off = other ? distance(body, other.body) : Infinity
  // First he makes room for the blow of the other one
  const { spot, goal } =
    other?.deed && off < 2 * body.radius
      ? { spot: undefined, goal: along(body, towards(other.body, body), 1) }
      : seek(act, body, spotsOf(act, knight, tilt), other?.body)
  knight.spot = spot
  // From behind a wall he comes the way the game leads its monsters, but not into the one before him
  const isFirst = other && !other.deed && distance(body, hero) < distance(other.body, hero)
  const led = isFirst ? speed : Math.min(speed, (off - OFF_OTHER) / dt)
  const isWalled = !spot && led > 0.1 && !hasClearWay(walk, body, hero, body.radius)
  if (isWalled && body.follow(led)) return
  // Beside one who walks he goes no faster than he, or he would stop at every other step
  const pace = spot ? Math.min(speed, distance(body, spot) / dt) : speed
  // In a still moment his place does not move, but he is still walking
  const isGoing = goal
    ? stepTowards(body, goal, (way) => body.tread(way, pace))
    : spot && hero.isWalking
  if (!isGoing) body.idle()
  body.face(hero)
}

// Whether his blow gets to the hero from where he is, over so many cells
export const isInReach = ({ hero, walk }: Act, { body, deed }: Knight, reach: number) =>
  body.isOn && !deed && distance(body, hero) <= reach && hasClearWay(walk, body, hero, HERO_RADIUS)

// The same from his own side, nobody in between, and the two not one behind the other on the screen
export function canStrike(act: Act, knight: Knight, other: Knight | undefined, reach: number) {
  if (!isInReach(act, knight, reach) || !isAtHome(act, knight)) return false
  if (!other) return true
  const { hero } = act
  const { body } = knight
  const [way, far] = [towards(body, hero), distance(body, hero)]
  const ahead = clamp(farAlong(body, other.body, way), 0, far)
  const beside = Math.abs(pixelsFrom(other.body, body).x)
  return distance(along(body, way, ahead), other.body) > 0.8 && beside > 28
}

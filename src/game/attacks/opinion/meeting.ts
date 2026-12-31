import {
  along,
  angleAlong,
  angleOf,
  centreOf,
  clamp,
  distance,
  EIGHTH,
  nearest,
  partWay,
  pixelsFrom,
  pointOf,
  sideOf,
  stepAt,
  towards,
  turnTo,
  type Point,
  type Side,
} from '../../iso'
import type { Act } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import { HERO_RADIUS } from '../../rules/hero'
import { canStand, hasClearWay } from '../../world/grid'
import { cellsOf, type PropKind } from '../../world/level'

// Where the two beat the white axe, and where one is safe from it

// Cells from the axe to each knight as he strikes it, and with his mace up before that
export const APART = 1.35
export const DRAWN = 1.6
// Radians: half the shadow of a knight
export const HALF = 0.5
// The ways from the axe to the first knight and to the second: a line, its mirror picture, and either of them at either end
const LINES = [
  [
    { x: 0.95, y: -0.31 },
    { x: -0.95, y: 0.31 },
  ],
  [
    { x: -0.95, y: 0.31 },
    { x: 0.95, y: -0.31 },
  ],
  [
    { x: -0.31, y: 0.95 },
    { x: 0.31, y: -0.95 },
  ],
  [
    { x: 0.31, y: -0.95 },
    { x: -0.31, y: 0.95 },
  ],
] as const
// Cells from the axe to the hero, at least and at most
const AWAY = [1.5, 4.5] as const
// How ill a place is for each fault: it is further off, has him in a shadow already, or one who takes no part hides it; one with two of them is not taken
const POOR = 900
// Where in a shadow he may go: radians off its middle, and cells from the axe
const HIDES = { turns: [-0.3, 0, 0.3], far: [2.2, 3, 3.9] }
// Cells to it: those he walks without haste, and those for which there is time at all
const WALKS = [1.4, 2.9] as const
// Furniture lower than a man
const LOW: readonly PropKind[] = ['barrel', 'crate', 'table', 'anvil', 'boulder', 'sacks']

// The axe, the way from it to each knight and where he stands, on which side of it the first is, and the floor that it lights
export interface Meeting {
  light: Point
  ways: readonly Point[]
  posts: readonly Point[]
  side: Side
  grounds: Grounds
}

// What stands on the floor, so many pixels wide to each side and high, and those below its foot that it still hides
interface Block extends Point {
  wide: number
  tall: number
  under: number
}

// more: radians on top of a knight's shadow
export const isBehind = ({ light, ways }: Meeting, at: Point, more = 0) =>
  ways.some((way) => Math.abs(turnTo(angleOf(light, at), angleAlong(way))) < HALF + more)
// Whether neither its light nor its steel gets to the hero: the shadow of a knight begins where he stands
export const isSafe = ({ walk, hero }: Act, place: Meeting) =>
  (isBehind(place, hero) && distance(place.light, hero) > APART) ||
  !hasClearWay(walk, place.light, hero, 0)

// The square of cells around the room, a little beyond its doors
function groundsOf({ room: { x, y, w, h } }: Act) {
  const size = Math.max(w, h) + 4
  const corner = { x: x - 2, y: y - 2 }
  const middle = along(corner, { x: 1, y: 1 }, size / 2)
  return { size, corner, middle, cells: cellsOf({ ...corner, w: size, h: size }) }
}
type Grounds = ReturnType<typeof groundsOf>

// One who stands there, so many pixels tall
const bodyAt = (at: Point, tall: number): Block => ({ ...pointOf(at), wide: 34, tall, under: 34 })

function blocksOf(act: Act, { cells }: Grounds): Block[] {
  const low = act.props.filter(({ kind }) => LOW.includes(kind))
  const tallOf = (at: Point) => {
    if (!act.isFloor(at)) return 26
    return low.some((one) => distance(one, at) < 0.1) ? 28 : 58
  }
  const blocks = cells
    .filter((cell) => !act.isOpen(cell))
    .map(centreOf)
    .map((at) => ({ ...at, wide: 27, tall: tallOf(at), under: 0 }))
  return [...blocks, bodyAt(act.hero, 42)]
}

// How much of what stands there they hide on the screen, from 0 to 1
const coverOf = (blocks: readonly Block[], at: Point) =>
  blocks.reduce((most, { x, y, wide, tall, under }) => {
    const off = pixelsFrom(at, { x, y })
    if (Math.abs(off.x) >= wide || off.y <= -under) return most
    return Math.max(most, clamp(off.y > 0 ? (tall - off.y) / 45 : 1 + off.y / under, 0, 1))
  }, 0)

// How far the hero walks into the nearest of the shadows, if he gets to one in time
function walkIn({ hero, walk }: Act, { light, ways }: Meeting) {
  const spots = ways.flatMap((way) =>
    HIDES.turns.flatMap((turn) =>
      HIDES.far.map((far) => along(light, stepAt(angleAlong(way) + turn), far))
    )
  )
  return spots.reduce((least, at) => {
    const far = distance(at, hero)
    if (far >= Math.min(least, WALKS[1]) || !canStand(walk, at, 0.3)) return least
    return hasClearWay(walk, hero, at, HERO_RADIUS) ? far : least
  }, Infinity)
}

// Where the axe goes in, if anywhere: he sees it, a step or two from a shadow and not in front of them, and it is near to them on their side of him
export function meetingPlace(act: Act, knights: readonly Actor[]): Meeting | undefined {
  const { boss, hero, walk } = act
  const fits = (at: Point) => canStand(walk, at, boss.radius)
  const grounds = groundsOf(act)
  const awayOf = (light: Point) => distance(light, hero)
  const lights = cellsOf(act.room)
    .filter(({ x, y }) => walk(x, y))
    .map(centreOf)
    .flatMap(({ x, y }) => [
      { x, y },
      { x: x + 0.5, y },
      { x, y: y + 0.5 },
      { x: x + 0.5, y: y + 0.5 },
    ])
    .filter((light) => awayOf(light) >= AWAY[0] && hasClearWay(walk, light, hero, 0))
    // Once there is a good one near him, those far off are not looked at any further
    .sort((a, b) => awayOf(a) - awayOf(b))
  const plansAt = (light: Point) =>
    LINES.map((line) => {
      const ways = line.slice(0, knights.length)
      const at = (far: number) => ways.map((way) => along(light, way, far))
      return { light, ways, posts: at(APART), drawn: at(DRAWN), side: sideOf(line[0]), grounds }
    }).filter(({ posts, drawn }) => [...posts, ...drawn].every(fits))
  type Plan = ReturnType<typeof plansAt>[number]

  // They run straight there, through nothing, and rather not past him
  const runOf = ({ posts }: Plan) =>
    Math.max(
      ...posts.map((post, i) => {
        const from = knights[i] ?? post
        if (!hasClearWay(walk, from, post, 0.3)) return Infinity
        return distance(post, from) + (act.hitsLine(from, post, 0.6) ? 100 : 0)
      })
    )
  // Those who are awake and take no part: where they are, about where they will wait, and half way there
  const others = act.fight.monsters
    .filter(({ isAwake, actor }) => isAwake && !actor)
    .flatMap((one) => {
      const waits = along(hero, towards(hero, one), AWAY[1])
      return [one, partWay(one, waits, 0.5), waits].map((at) => bodyAt(at, one.box[1]))
    })
  const blocks = [...blocksOf(act, grounds), ...others]
  // What speaks against a place, the cheapest to find first; nothing speaks for one
  const costs = [
    (plan: Plan) => {
      const away = awayOf(plan.light)
      const faults = Number(away > AWAY[1]) + Number(isBehind(plan, hero, 0.28))
      return Math.max(0, away - 3) + POOR * (faults + coverOf(others, plan.light))
    },
    (plan: Plan) => 2.5 * runOf(plan),
    ({ light, drawn }: Plan) =>
      drawn.reduce((sum, at) => sum + 60 * coverOf(blocks, at), 120 * coverOf(blocks, light)),
    (plan: Plan) => {
      const over = walkIn(act, plan) - WALKS[0]
      return over > 0 ? 40 * over ** 2 : -4 * over
    },
    // Walls swallow light and steel
    ({ light }: Plan) =>
      [0, 1, 2, 3, 4, 5, 6, 7].reduce((sum, turn) => {
        const { far } = act.ray(light, stepAt(turn * EIGHTH), 3, 0.05)
        return sum + 9 * (3 - far) ** 2
      }, 0),
  ]
  let least = 2 * POOR
  const illOf = (plan: Plan) => {
    let ill = 0
    for (const cost of costs) {
      ill += cost(plan)
      // Worse than the best so far already
      if (ill >= least) return Infinity
    }
    least = ill
    return ill
  }
  return nearest(lights.flatMap(plansAt), illOf)
}

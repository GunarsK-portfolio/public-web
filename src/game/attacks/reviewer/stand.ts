import {
  along,
  asideOf,
  clamp,
  distance,
  farAlong,
  isAway,
  nearest,
  offset,
  ORIGIN,
  placeFrom,
  type Point,
} from '../../iso'
import type { Act, Prop } from '../../rules/act'
import { HERO_RADIUS } from '../../rules/hero'
import { canStand, hasClearWay } from '../../world/grid'
import { isIn } from '../../world/level'
import { SOFT } from '../debris'
import { FACINGS, headFrom, type Facing } from './dead'
import { LONGEST } from './rift'

// Where he sinks his axe into the floor, and where the dead come up on both sides of it

// Cells from the hero's line to the way he leaves open, no further than he can walk in time, and behind the hero to where he strikes
const ASIDES = [2.2, -2.2, 2.5, -2.5, 1.9, -1.9]
const BACKS = [1.5, 2.1, 2.8, 3.6, 4.4, 5.2, 6]
// Cells from that way to the first of the dead, and from one of them to the next, by whether they run to the right of the screen or down it
const GAP = 2.1
const APART = { across: 3.05, along: 2.3 }

// Place and way of the blow, with where the axe goes in
export interface Stand extends Point {
  facing: Facing
  struck: Point
  // The ways to both walls from there
  sides: readonly [Point, Point]
}

// One of the dead
export interface Post extends Point {
  // Cells from the open way, and those he has to run
  off: number
  runs: number
  // He comes up with his axe over his shoulder and not on the floor
  waits: boolean
  // Without room for his swing he keeps his axe up
  holds: boolean
  // Whether the way of his axe is seen
  shines: boolean
  // How far before others at his place he is drawn
  z: number
}

// How far the floor of the room goes that way, furniture or not
export function floorTo(act: Act, from: Point, way: Point) {
  const { room } = act
  const isThere = (at: Point) => isIn(room, at) && act.isFloor(at)
  let far = 0
  while (far < LONGEST - 1 && isThere(along(from, way, far))) far += 0.1
  return far
}

// How far the hero is beside the ground one of them takes, the way of his axe with him unless it stays up
export function missOf(act: Act, one: Point & Pick<Post, 'holds'>, facing: Facing) {
  const across = { x: facing.way.y, y: facing.way.x }
  const beside = farAlong(one, act.hero, across)
  const reach = one.holds ? 0 : farAlong(one, headFrom(one, facing), across)
  return Math.abs(beside - clamp(beside, Math.min(0, reach), Math.max(0, reach)))
}

// Their places on one side of him as far as the wall, a ragged line along the rift; strays: how far off it one stands, so many cells at most
export function placesOn(
  act: Act,
  { struck, facing }: Pick<Stand, 'struck' | 'facing'>,
  side: Point,
  strays: (cells: number) => number
): Post[] {
  const { way } = facing
  const floor = floorTo(act, struck, side)
  // How far their axes go to that side
  const reach = farAlong(struck, headFrom(struck, facing), side)
  // The first on our side of him would swing across the open way
  const isCrossing = !isAway(side)
  // Nearer he would stand in the living man, and further out his axe would go into the wall, which covers more there
  const least = Math.max(1.8, 1.75 - reach)
  const first = Math.max(GAP, isCrossing ? least : 1.95 - reach)
  const span = floor - Math.max(0.6, reach + (isCrossing ? 0.8 : 0.4)) - first
  const isTight = span < 0
  if (isTight && floor - 0.6 < least) return []
  // No wider apart than their axes reach
  const more = span > 1 ? Math.ceil(span / (way.x ? APART.across : APART.along)) : 0
  return Array.from({ length: more + 1 }, (_, i) => {
    const isWithin = i > 0 && i < more
    const even = first + (more ? (span * i) / more : span / 2) + (isWithin ? strays(0.2) : 0)
    const off = isTight ? floor - 0.6 : even
    // Or his axe would hang before the face of the living man
    const ahead = way.x > 0 && isCrossing && !i ? 0.55 : strays(0.45)
    const spotAt = (far: number) => along(along(struck, side, off), way, far + ahead)
    const spot = [0, -0.6, 0.6, -1, 1].map(spotAt).find((at) => act.isOpen(at)) ?? spotAt(0)
    return {
      ...spot,
      off,
      runs: floorTo(act, spot, way),
      waits: way.x !== 0 && i % 2 > 0,
      holds: isTight || (isCrossing && !i),
      // The last beyond him would swing into the wall
      shines: isCrossing || i < more,
      z: isTight && !isCrossing ? 15 : 0,
    }
  })
}

// Beside the hero's line, with dead on both sides of him, the room before him and a way for the hero to the light of his axe
export function standFor(act: Act, props: readonly Prop[]): Stand {
  const { boss, hero, walk, room } = act
  const isBlocked = (from: Point, to: Point, radius = HERO_RADIUS) =>
    !hasClearWay(walk, from, to, radius)
  // What stands straight down the screen from a place covers it, a pillar from afar
  const isCovered = (at: Point) =>
    props.some((one) => {
      const half = SOFT.includes(one.kind) ? 1.2 : 2.7
      const isInLine = Math.abs(farAlong(at, one, { x: 1, y: -1 })) < 1.5
      return isInLine && Math.abs(farAlong(at, one, { x: 1, y: 1 }) - half) < half
    })
  const standAt = (facing: Facing, struck: Point): Stand => {
    const sides = [asideOf(facing.way), asideOf(facing.way, -1)] as const
    return { ...offset(headFrom(ORIGIN, facing), struck), facing, struck, sides }
  }
  const costOf = (stand: Stand) => {
    const { struck, facing, sides } = stand
    const { way } = facing
    // Where the hero stands safe, and where he would stand behind them all
    const toHero = farAlong(struck, hero, way)
    const before = along(struck, way, toHero)
    const behind = floorTo(act, struck, { x: -way.x, y: -way.y })
    const ranks = sides.map((side) => placesOn(act, stand, side, () => 0))
    const dead = ranks.flat()
    const costs = [
      // Rather past a corner than through it
      distance(boss, stand) + 20 * [HERO_RADIUS, 0].filter((r) => isBlocked(boss, stand, r)).length,
      3 * Math.max(0, behind - 1.8),
      (isBlocked(hero, before) ? 4 : 0) + (isBlocked(struck, before) ? 6 : 0),
      isAway(way) ? 8 : 0,
      12 * ranks.filter((rank) => !rank.length).length + Math.max(0, 4 - dead.length),
      floorTo(act, struck, way) < 2 ? 9 : 0,
      dead.some((one) => missOf(act, one, facing) < 0.75) ? 0 : 9,
      // They come at the hero from afar
      5 * Math.max(0, 2.6 - toHero),
      isCovered(stand) ? 5 : 0,
      isCovered(struck) ? 10 : 0,
      isCovered(along(struck, way, 1)) ? 4 : 0,
    ]
    return costs.reduce((sum, cost) => sum + cost)
  }
  const stands = FACINGS.flatMap((facing) =>
    ASIDES.flatMap((aside) =>
      BACKS.map((back) => standAt(facing, placeFrom(hero, facing.way, [-back, aside])))
    )
  ).filter((at) => isIn(room, at) && canStand(walk, at, boss.radius))
  const [first] = FACINGS
  return nearest(stands, costOf) ?? standAt(first, headFrom(boss, first))
}

import { cellOf, directionOf, pointOf, upTo, type Point } from '../../iso'
import type { Act } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import { hasClearWay, type Walk } from '../../world/grid'

// The direction it is shown in for each it looks in, so that both wings are seen: from any other they are but a line
const OPEN = [1, 1, 1, 4, 4, 5, 6, 6]
// How many ways the marks of its claws are painted for
export const WAYS = 16
// Cells a second it rises round him, and goes after him at the most
export const ROUND = 9

// Seconds until time goes on after a still moment, in which all that flies would stand on one point
export const NEXT = 0.03
// What it draws from him, from dark to light
export const GORE = ['#5e1220', '#8a1c2a', '#b02836'] as const

// Turned that way with both wings in sight, as it hangs in the air
export const openTo = (boss: Actor, way: Point) =>
  Object.assign(boss, { direction: OPEN[directionOf(way)] ?? 1 })

// A place that goes after him no faster than it flies, for he may be elsewhere all at once
export function markOn(act: Act) {
  const mark = pointOf(act.hero)
  return () => Object.assign(mark, upTo(mark, act.hero, ROUND * act.dt))
}

// Whether nothing stands between them; what is under it as it hangs there does not, nor does water
export function isOpenTo({ hero, fight }: Act, from: Point) {
  const under = cellOf(from)
  const air: Walk = (x, y) => fight.overWater(x, y) || (x === under.x && y === under.y)
  return hasClearWay(air, from, hero, 0)
}

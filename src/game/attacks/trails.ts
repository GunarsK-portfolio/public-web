import { boxAround, originIn, type Around } from '../art/pictures'
import { cornerOf, type Corner, type Px } from '../art/px'
import {
  along,
  asideOf,
  clamp,
  distance,
  mix,
  partWay,
  towards,
  type Point,
  type Side,
} from '../iso'
import type { Act } from '../rules/act'
import type { Actor } from '../rules/actor'
import type { Thing, ThingOptions } from '../rules/things'

// What a weapon leaves in the air behind it

// A way through the air: where it is after so much of it, from 0 to 1, in pixels
export type Way = (share: number) => Point

// From one place to another, drawn aside towards a third
export const bent =
  (from: Point, over: Point, to: Point): Way =>
  (share) =>
    partWay(partWay(from, over, share), partWay(over, to, share), share)

// An end of a weapon in each picture of a swing, as measured there, by its angle, how far out it is and a third number; here in one of them or between two
export type Swung = readonly [angle: number, far: number, third: number]
export function swungAt(path: readonly Swung[], picture: number): Swung {
  const at = clamp(picture, 0, path.length - 1)
  const [from, to] = [path[Math.floor(at)] ?? [0, 0, 0], path[Math.ceil(at)] ?? [0, 0, 0]]
  const between = (i: 0 | 1 | 2) => mix(from[i], to[i], at % 1)
  return [between(0), between(1), between(2)]
}

// A number between measured ones on a smooth curve through all of them; at: the place of one of them, or between two
export function smooth(values: readonly number[], at: number) {
  const i = Math.floor(at)
  const valueAt = (n: number) => values[clamp(i + n, 0, values.length - 1)] ?? 0
  const [p, q, r, s, t] = [valueAt(-1), valueAt(0), valueAt(1), valueAt(2), at - i]
  return q + (t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)))) / 2
}

// So many pixels to the right of it as it goes, or to its left below zero
export function beside(way: Way, share: number, pixels: number): Point {
  const ahead = towards(way(share - 0.01), way(share + 0.01))
  return along(way(share), asideOf(ahead), pixels)
}

// To which side of it that point is: its right 1, its left -1
export const sideNear = (way: Way, share: number, point: Point): Side =>
  distance(beside(way, share, 1), point) < distance(way(share), point) ? 1 : -1

// Paints what lies between two lines, given at the same places along both
export function strip(px: Px, places: readonly (readonly [Corner, Corner])[], colour: string) {
  places.slice(1).forEach(([one, other], i) => {
    px.polygon([...(places[i] ?? []), other, one], colour)
  })
}

// A strip of the air behind a weapon, by places along both its edges in pixels from the feet
interface Strip {
  colour: string
  places: readonly (readonly [Point, Point])[]
}
// Some of them, the last on top, on a picture no larger than they are
export function airPicture(act: Act, key: string, strips: readonly Strip[]) {
  const box = boxAround(
    strips.flatMap(({ places }) => places.flat()),
    1
  )
  const art = act.pictureIn(key, box, (px) => {
    for (const { colour, places } of strips) {
      const corners = places.map(([one, other]) => [cornerOf(one), cornerOf(other)] as const)
      strip(px, corners, colour)
    }
  })
  return { art, origin: originIn(box) }
}

// Paints what lies along a part of a way; sides: how far to its right it begins and ends there
export function band(
  px: Px,
  way: Way,
  [from, to]: readonly [number, number],
  colour: string,
  sides: (share: number) => readonly [number, number],
  parts = 24
) {
  const places = Array.from({ length: parts + 1 }, (_, i) => {
    const share = mix(from, to, i / parts)
    const [one, other] = sides(share)
    return [cornerOf(beside(way, share, one)), cornerOf(beside(way, share, other))] as const
  })
  strip(px, places, colour)
}

// A picture fast to a body, the boss's if no other is named, until look has none left for its age
export function hang(
  act: Act,
  around: Around,
  look: (age: number) => ThingOptions | undefined,
  { actor = act.boss, ...looks }: ThingOptions & { actor?: Actor }
) {
  const follow = (thing: Thing) => {
    const now = actor.isOn && look(thing.age)
    if (!now) return true
    Object.assign(thing, actor.stance, now)
  }
  const thing = act.put('speck', {
    layer: 'body',
    origin: originIn(around),
    isLit: false,
    holder: actor.monster,
    ...looks,
    each: follow,
  })
  follow(thing)
  return thing
}

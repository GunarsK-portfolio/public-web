import { dueIn, sparks } from '../../art/bursts'
import { INK, VOID } from '../../art/palette'
import type { Corner } from '../../art/px'
import {
  along,
  angleOf,
  asideOf,
  distance,
  mix,
  ORIGIN,
  placeFrom,
  sideOf,
  stepAt,
  toScreen,
  towards,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import { groundKey, GROUNDS, strew, throwGround, type Ground } from '../debris'

// What an axe does to the floor when it goes through it: a black rent that runs on ahead of it

// The canvas of a rent, which begins in its middle
const AREA = { w: 180, h: 100 }
// It bends to and fro and narrows to nothing: how far along it, how far aside, and half as wide
const SPINE = [
  [0, 0, 0.6],
  [0.04, 0, 1.2],
  [0.1, -0.1, 0.8],
  [0.17, 0.2, 1.15],
  [0.24, 0.1, 0.7],
  [0.33, -0.2, 1],
  [0.42, -0.1, 0.5],
  [0.52, 0.15, 0.65],
  [0.62, 0.1, 0.25],
  [0.72, -0.1, 0.35],
  [0.84, 0, 0.12],
  [1, 0.05, 0],
] as const
// What branches off it, corner by corner
const BRANCHES: readonly (readonly [Corner, Corner, Corner])[] = [
  [
    [0.17, 1.2],
    [0.32, 1.9],
    [0.5, 2.4],
  ],
  [
    [0.33, -1.1],
    [0.46, -1.8],
    [0.7, -2.1],
  ],
  [
    [0.52, 0.7],
    [0.64, 1.2],
    [0.8, 1.3],
  ],
]
// Two slabs of the floor tilted out of it: how far along it and beside it, the face, and the broken side under that
interface Slab {
  along: number
  beside: number
  face: readonly [Corner, Corner, Corner, Corner]
  side: readonly Corner[]
}
const SLABS: readonly Slab[] = [
  {
    along: 0.38,
    beside: 0.5,
    face: [
      [1, 8],
      [7, 1],
      [17, 5],
      [12, 10],
    ],
    side: [
      [1, 8],
      [12, 10],
      [17, 5],
      [17, 8],
      [12, 13],
      [1, 11],
    ],
  },
  {
    along: 0.74,
    beside: 0.4,
    face: [
      [1, 5],
      [9, 2],
      [15, 8],
      [6, 9],
    ],
    side: [
      [1, 5],
      [6, 9],
      [15, 8],
      [15, 10],
      [6, 12],
      [1, 8],
    ],
  },
]
// The share of it from which sparks run along it, the one to which, and the seconds they take
const RUN = { from: 0.25, to: 0.85, seconds: 0.12 }
// Seconds in which all of it fades
const FADE = 0.4

export const crumbs = (act: Act, at: Point, count: number) =>
  throwGround(act, at, count, [30, 110], 100, 2)
const sparkle = (act: Act, at: Point, count: number) =>
  strew(act, sparks(count, [40, 150], 70), at, 3)

function rentPicture(act: Act, from: Point, to: Point) {
  const ground = groundKey(act, from)
  const [dark, , light] = GROUNDS[ground]
  // So that two nearly the same share their picture
  const turn = Math.round(angleOf(from, to) * 12)
  const long = Math.round(distance(from, to) * 5) / 5
  const { x, y } = stepAt(turn / 12)
  // As black whichever way it runs, and its upper edge the upper one on the screen
  const wide = 0.08 * (x - y) + 0.16 * Math.sign(x - y)
  const at = (share: number, aside: number, down = 0) => {
    const spot = toScreen(placeFrom(ORIGIN, { x, y }, [share * long, aside * wide]))
    return [AREA.w / 2 + spot.x, AREA.h / 2 + spot.y + down] as const
  }
  return act.picture(`rent-${ground}-${turn}-${long}`, AREA.w, AREA.h, (px) => {
    for (const [first, second, third] of BRANCHES)
      px.line(...at(...first), ...at(...second), VOID).line(...at(...second), ...at(...third), VOID)
    const upper = (down: number) =>
      SPINE.map(([share, aside, half]) => at(share, aside - half, down))
    const lower = (down: number) =>
      SPINE.map(([share, aside, half]) => at(share, aside + half, down)).reverse()
    // Its rim in the light, its far wall under the upper edge, and the dark
    for (const [down, tone] of [
      [1, light],
      [-1, light],
      [0, dark],
    ] as const)
      px.polygon([...upper(down), ...lower(down)], tone)
    px.polygon([...upper(2), ...lower(0)], VOID)
  })
}

const slabPicture = (act: Act, ground: Ground, number: number, { face, side }: Slab) => {
  const [dark, middle, light] = GROUNDS[ground]
  return act.picture(`slab-${ground}-${number}`, 19, 15, (px) =>
    px
      .polygon(face, middle)
      .polygon(side, dark)
      .line(...face[0], ...face[1], light)
      .outline(INK)
  )
}

// Of the floor there
export const slabPictures = (act: Act, at: Point) =>
  SLABS.map((slab, i) => slabPicture(act, groundKey(act, at), i, slab))

// The floor splits from there to there for so many seconds; two slabs of it jump up, and sparks run along it to its end
export function rend(act: Act, from: Point, to: Point, seconds: number) {
  const { show } = act
  act.lay(rentPicture(act, from, to), { ...from, life: seconds, fade: FADE })
  const [way, long] = [towards(from, to), distance(from, to)]
  // Behind it as one looks at it, so that they hide neither it nor his feet
  const behind = asideOf(way, -sideOf(way))
  SLABS.forEach((slab, i) => {
    const at = along(along(from, way, long * slab.along), behind, slab.beside)
    if (!act.isOpen(at)) return
    act.put(slabPicture(act, groundKey(act, from), i, slab), {
      ...at,
      height: 1,
      rise: 90,
      gravity: 520,
      origin: [0.5, 0.75],
      life: seconds,
      fade: FADE,
    })
  })
  show.flare(from, 6, 1.8, 0.2)
  act.pool('glow', {
    ...from,
    isBright: true,
    scale: 2.4,
    alpha: 0.6,
    tint: '#ffd9a0',
    life: 0.16,
    fade: 0.16,
  })
  crumbs(act, from, 14)
  sparkle(act, from, 14)
  act.go(
    act.phase(RUN.seconds, (share) => {
      const at = along(from, way, long * mix(RUN.from, RUN.to, share))
      sparkle(act, at, dueIn(act.dt, 120))
    })
  )
}

import { within, type Recipe } from '../../art/bursts'
import { INK, tintOf } from '../../art/palette'
import { area, type Picture } from '../../art/pictures'
import { cornerOf } from '../../art/px'
import { along, pointOf, stepAt, type Point } from '../../iso'
import type { Act } from '../../rules/act'
import { groundKey, GROUNDS, strew, type Ground } from '../debris'

// The floor where his hammer lands

// Cells the picture of the hole is wide
const WIDE = 4
// Of slabs of stone: their tops, their shaded side, where they are broken, their edge and that of a splinter, and their dust
const STONES = {
  tops: ['#6a6382', '#5d5672', '#746d8c', '#534d69', '#645d7b'],
  shaded: '#3b354b',
  broken: '#2f293d',
  edge: '#8d86a0',
  gleam: '#9a93ad',
  dust: ['#6d6778', '#8d8797', '#4a4556'],
} as const
// The slabs round it: where each begins and ends, in radians off the way of the blow, and how many cells out it was broken off
const RIM = [
  [-0.9, 0.05, 0.7],
  [0.05, 1.5, 0.95],
  [1.5, 2.3, 0.66],
  [2.3, 3.9, 0.88],
  [3.9, 5.38, 0.74],
] as const
// The clefts that run on from it: radians off that way, cells, and how far they bend
const CLEFTS = [
  [-0.35, 1.95, 0.14],
  [0.45, 1.6, -0.16],
] as const
// The slabs thrown up on their edge: radians off that way, cells out, and pixels wide
const THROWN = [
  [-1.25, 0.75, 20],
  [0.15, 0.95, 15],
  [1.5, 0.8, 15],
] as const
// The splinters, each so many pixels long
const CHIPS = [4, 6, 5, 8, 5, 4, 6, 5, 8, 5]

// The same of any floor
function tonesOf(ground: Ground) {
  if (ground === 'stone') return STONES
  const [broken, shaded, top, edge] = GROUNDS[ground]
  const tops = [top, top, edge, top, top] as const
  return { tops, shaded, broken, edge, gleam: edge, dust: [top, edge, shaded] }
}

export const dust = (ground: Ground, count = 4): Recipe => ({
  count,
  colours: tonesOf(ground).dust.map(tintOf),
  speed: [30, 110],
  life: [0.25, 0.6],
  size: [2, 1],
  gravity: 160,
  up: 30,
})

// Five slabs tipped into a black hole, and two clefts that run on the way of the blow, which is one for each name
const holePicture = (act: Act, ground: Ground, name: string, angle: number) =>
  act.floorPicture(`hole-${ground}-${name}`, WIDE, (pen) => {
    const { tops, shaded } = tonesOf(ground)
    const out = (turn: number, far: number) =>
      cornerOf(along({ x: WIDE / 2, y: WIDE / 2 }, stepAt(angle + turn), far))
    for (const [turn, far, bend] of CLEFTS) {
      const line = [
        [0, 0.5],
        [bend, 0.9],
        [-bend * 0.4, 1.1],
        [bend * 0.5, far],
      ] as const
      const edge = (wide: number) =>
        line.map(([aside, at]) => out(turn + aside + (wide * (far - at)) / at, at))
      area(pen, INK, [...edge(0.13), ...edge(-0.13).reverse()])
    }
    RIM.forEach(([from, to, rim], i) => {
      const slab = (near: number, far: number, gap: number) => [
        out(from + gap / near, near),
        out(from + gap / far, far),
        out((from + to) / 2, far * 1.1),
        out(to - gap / far, far * 0.92),
        out(to - gap / near, near),
      ]
      area(pen, INK, [out(0, 0), ...slab(0.2, rim + 0.06, -0.04)])
      area(pen, tops[i] ?? shaded, slab(0.42, rim, 0.055))
      area(pen, shaded, slab(0.42, rim * 0.72, 0.055))
    })
  })

// A slab on its edge, its outer side high
const slabPicture = (act: Act, ground: Ground, wide: number) =>
  act.picture(`slab-${ground}-${wide}`, wide + 2, 15, (px) => {
    const { tops, broken, edge } = tonesOf(ground)
    const down = wide > 16 ? 0 : 3
    const [left, dip, right] = [6 + down, 3 + down, 1 + down]
    px.polygon(
      [
        [1, left],
        [4, 2 + down],
        [8, dip],
        [10, right],
        [wide, 10],
        [wide - 4, 10],
        [wide - 5, 13],
      ],
      tops[1]
    )
      .polygon(
        [
          [1, left],
          [wide - 6, 12],
          [wide - 7, 14],
          [2, 11],
        ],
        broken
      )
      .line(4, 2 + down, 8, dip, edge)
      .line(10, right, 13, 4 + down, edge)
      .outline(INK)
  })

const chipPicture = (act: Act, ground: Ground, long: number) =>
  act.picture(`chip-${ground}-${long}`, long + 2, 6, (px) => {
    const { tops, broken, gleam } = tonesOf(ground)
    px.polygon(
      [
        [1, 4],
        [2, 2],
        [long, 1],
        [long - 2, 4],
      ],
      tops[0]
    )
      .line(1, 4, long - 2, 4, broken)
      .line(2, 2, long - 2, 2, gleam)
  })

// What a blow there and that way shows of the floor, to have it painted before it lands
export function shatterPictures(act: Act, at: Point, name: string, angle: number): Picture[] {
  const ground = groundKey(act, at)
  return [
    holePicture(act, ground, name, angle),
    ...THROWN.map(([, , wide]) => slabPicture(act, ground, wide)),
    ...CHIPS.map((long) => chipPicture(act, ground, long)),
  ]
}

// In the still moment of the blow all that it throws up hangs in the air already
export function shatter(act: Act, at: Point, name: string, angle: number) {
  const { show } = act
  const ground = groundKey(act, at)
  show.play('boom')
  show.freeze(0.1)
  show.shake(0.28, 4)
  // Beyond the hole, so that the light falls on the slabs and not on his robe
  show.flare(along(at, stepAt(angle), 0.8), 2.4, 0.75, 0.25)
  act.lay(holePicture(act, ground, name, angle), { ...pointOf(at), life: 3, fade: 0.9 })
  for (const [turn, far, wide] of THROWN) {
    const way = stepAt(angle + turn)
    act.put(slabPicture(act, ground, wide), {
      ...along(at, way, far),
      height: 7,
      rise: 80,
      gravity: 900,
      layer: 'dust',
      isMirrored: way.x > way.y,
      life: 3,
      fade: 0.9,
      onLand: (slab) => strew(act, dust(ground), slab, 2),
    })
  }
  CHIPS.forEach((long, i) => {
    const way = stepAt(i * 0.63 + within([-0.3, 0.3]))
    const [speed, height] = [within([1.5, 3.5]), within([4, 26])]
    act.put(chipPicture(act, ground, long), {
      ...along(at, way, within([0.4, 0.8])),
      height,
      layer: 'dust',
      origin: [0.5, 0.7],
      vx: way.x * speed,
      vy: way.y * speed,
      rise: 160 + height * 7,
      spin: within([-9, 9]),
      gravity: 900,
      bounce: 0.25,
      drag: 1,
      walls: 0,
      life: 2,
      fade: 0.5,
      onLand: (chip) => void Object.assign(chip, { spin: 0, turn: 0, drag: 6 }),
    })
    strew(act, dust(ground), along(at, way, 0.5), 3)
  })
}

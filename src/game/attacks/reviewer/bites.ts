import { within } from '../../art/bursts'
import { FIRE, INK } from '../../art/palette'
import { paintedWay, type Point } from '../../iso'
import type { Act } from '../../rules/act'
import {
  groundKey,
  groundOf,
  GROUNDS,
  isSoil,
  layWound,
  spray,
  strew,
  type Ground,
} from '../debris'
import { flatShape, type Shape } from './steel'

// What his long axe does to the floor: the marks it leaves, the bits that fly and the sparks

// What is cut into the floor, along the cut and across it, in cells
const MARKS = {
  groove: [
    [-0.17, -0.06],
    [0.17, -0.06],
    [0.17, 0.06],
    [-0.17, 0.06],
  ],
  gash: [
    [-0.55, 0],
    [-0.15, -0.11],
    [0.2, -0.1],
    [0.6, 0],
    [0.25, 0.12],
    [-0.2, 0.1],
  ],
  split: [
    [-0.8, 0],
    [-0.4, -0.13],
    [-0.1, -0.09],
    [0.15, -0.14],
    [0.45, -0.06],
    [0.8, 0],
    [0.4, 0.1],
    [0.1, 0.08],
    [-0.15, 0.15],
    [-0.45, 0.07],
  ],
} satisfies Record<string, Shape>
// What glows in one, hot, warm and dim: each colour over the one before, and its share of the width
const HEATS = [
  [
    ['#e0641e', 1],
    ['#ffd27a', 0.5],
  ],
  [
    ['#a83c14', 1],
    ['#f08a30', 0.5],
  ],
  [['#6b2416', 1]],
] as const
// Seconds after which it cools down one, and those it is there
const COOLS = [0.3, 0.55, 0.85]
const STAYS = 3

// The bits that fly from it, and their sides in the light
const CHIPS = [
  { bit: ['..##.', '.####', '####.', '.#...'], light: ['..#..', '.##..', '#....'] },
  { bit: ['..#', '###', '##.'], light: ['..#', '##.'] },
  { bit: ['###', '.#.'], light: ['##.'] },
]

// Cut that way: its far edge catches the light, and it cools to dark
export function mark(act: Act, name: keyof typeof MARKS, at: Point, way: Point) {
  if (!act.isLand(at)) return
  const { number, step } = paintedWay(32, way)
  const ground = groundKey(act, at)
  const look = (heat: number) =>
    act.floorPicture(`${name}-${ground}-${number}-${heat}`, 2, (pen) => {
      const cut = (colour: string, wide = 1, down = 0) => {
        const shape = MARKS[name].map(([long, aside]) => [long, aside * wide] as const)
        flatShape(pen, colour, { x: 1, y: 1 }, step, shape, down)
      }
      if (name !== 'groove') cut(GROUNDS[ground][3], 1, -1 / 16)
      cut(INK)
      for (const [colour, wide] of HEATS[heat] ?? []) cut(colour, wide)
    })
  layWound(act, at, STAYS, COOLS, look, ground)
}

const chipPicture = (act: Act, which: number, ground: Ground) =>
  act.picture(`chip-${ground}-${which}`, 7, 6, (px) => {
    const { bit = [], light = [] } = CHIPS[which] ?? {}
    const [, , tone, edge] = GROUNDS[ground]
    px.dots(1, 1, bit, tone).dots(1, 1, light, edge).outline(INK)
  })

// Bits of the floor, which bounce once and lie there
export function throwChips(act: Act, at: Point, count: number) {
  for (let i = 0; i < count; i++) {
    const from = { x: at.x + within([-0.3, 0.3]), y: at.y + within([-0.3, 0.3]) }
    // It would stay where it begins
    if (!act.isOpen(from)) continue
    act.put(chipPicture(act, i % CHIPS.length, groundKey(act, at)), {
      ...from,
      height: within([1, 12]),
      vx: within([-4, 4]),
      vy: within([-4, 4]),
      rise: within([40, 110]),
      gravity: 350,
      bounce: 0.3,
      drag: 3,
      walls: 0,
      layer: 'dust',
      life: within([1.5, 2.2]),
      fade: 0.5,
    })
  }
}

export const sparkle = (act: Act, at: Point, count: number) =>
  strew(act, spray(act, count, [40, 150], 70, at), at, 2)

// The axe goes into the floor
export function bite(act: Act, at: Point) {
  const { show } = act
  show.play('hit')
  show.freeze(0.08)
  show.shake(0.2, 3)
  show.flare(at, 3.5, 0.9, 0.25)
  sparkle(act, at, 16)
  act.glow('glowGold', { ...at, height: 4, layer: 'spark', life: 0.25, fade: 0.25 })
  throwChips(act, at, 6)
}

// It is dragged through the floor: sparks thrown back from it, and a groove
export function scrape(act: Act, at: Point, way: Point) {
  const isTorn = isSoil(act, at)
  const colours = isTorn ? groundOf(act, at) : FIRE.slice(1)
  for (let i = 0; i < 5; i++) {
    const [back, aside] = [within([-5, -1]), within([-1, 1])]
    act.put('speck', {
      ...at,
      height: 1,
      vx: way.x * back - way.y * aside,
      vy: way.y * back + way.x * aside,
      rise: within([20, 95]),
      gravity: 260,
      fill: colours[i % colours.length],
      isLit: isTorn,
      layer: 'spark',
      origin: [0.5, 0.5],
      life: within([0.18, 0.36]),
      fade: 0.1,
    })
  }
  mark(act, 'groove', at, way)
}

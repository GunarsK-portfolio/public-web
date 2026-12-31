import { INK } from '../../art/palette'
import type { Picture } from '../../art/pictures'
import { along, clamp, type Point, type Side } from '../../iso'
import type { Act } from '../../rules/act'
import { GROUNDS, type Ground } from '../debris'
import { BACK, EDGE } from './executioner'
import { COLD, flatShape, type Shape } from './steel'

// What the great axe does to the floor before his feet: its shadow, and the trench it leaves

// Cells from his feet to where it bites
export const BITE = 2.1
// The pictures are so many cells wide, and their middle is so many ahead of his feet
const CELLS = 5
export const MIDDLE = 2
// Cells of the floor under the mouth of the trench, wall by wall, and the last of them
const DEEP = 0.08
const ABYSS = '#060309'
// How hot the light deep down in it is at first
export const HOTTEST = 5
// Parts of the trench, how wide each is, how far it wanders, and how far its floor is pushed up
const PARTS = 10
const WIDTHS = [0.55, 1, 0.7, 1.1, 0.6, 0.95, 0.8]
const WANDERS = [0, 0.12, -0.06, 0.1, 0, -0.14, 0.03, 0.13, -0.05, 0.08, -0.02]
const LIPS = [0.2, 0.44, 0.3, 0.38, 0.24]

type Paint = (colour: string, shape: Shape, down?: number) => void
const aheadPicture = (
  act: Act,
  name: string,
  way: Point,
  draw: (paint: Paint, clip: () => void) => void
): Picture =>
  act.floorPicture(`${name}-${way.x ? 'right' : 'left'}`, CELLS, (pen) => {
    const feet = along({ x: CELLS / 2, y: CELLS / 2 }, way, -MIDDLE)
    draw(
      (colour, shape, down) => flatShape(pen, colour, feet, way, shape, down),
      () => pen.clip()
    )
  })

// The haft from his feet on, and the head where the blade will land
export const shadowPicture = (act: Act, way: Point) =>
  aheadPicture(act, 'shadow', way, (paint) => {
    const half: Shape = [
      [0, -0.32],
      [0.5, -0.32],
      [0.8, -0.15],
      [2.3, -0.15],
    ]
    const mirrored = [...half].reverse().map(([ahead, right]) => [ahead, -right] as const)
    paint(INK, [...half, ...mirrored])
    const head = [...BACK, [35, 10], ...EDGE, [41, 10]] as const
    paint(
      INK,
      head.map(([long, out]) => [BITE + (long - 37) * 0.066, (out - 3) * 0.037] as const)
    )
  })

// One torn side of it from his front foot on, so many cells, running out in a crack, when so much of it is open
const edgeOf = (long: number, side: Side, open: number) =>
  WANDERS.map((wanders, i) => {
    const ends = Math.min(1, i * 0.4, (PARTS - i) * 0.17)
    const wide = 0.5 * open * (WIDTHS[(i * 3 + side + 1) % WIDTHS.length] ?? 1) * ends
    const ahead = 1 + ((long - 1) * i) / PARTS + 0.07 * Math.sin(i * 2.3 + side)
    return [ahead, side * wide + wanders] as const
  })
const mouth = (long: number, open: number): Shape => [
  ...edgeOf(long, -1, open),
  ...edgeOf(long, 1, open).reverse(),
]

export const trenchPicture = (act: Act, ground: Ground, way: Point, long: number, open: number) =>
  aheadPicture(act, `trench-${ground}-${long}-${open}`, way, (paint, clip) => {
    const [bottom, dark, light, edge] = GROUNDS[ground]
    for (const side of [-1, 1] as const) {
      const spots = edgeOf(long, side, open)
      spots.slice(1).forEach(([x, y], n) => {
        const i = n + 1
        const [fromX, fromY] = spots[n] ?? [x, y]
        // From each side one crack runs on into the floor, the way of the blow
        const far = side * open * 0.4
        if (i === 4 + side)
          paint(INK, [
            [x - 0.12, y],
            [x + 0.12, y],
            [x + 0.4, y + far],
            [x + 0.75, y + far * 1.1],
            [x + 1.3, y + far * 2],
            [x + 0.7, y + far * 1.35],
            [x + 0.3, y + far * 1.2],
          ])
        const ends = Math.min(1, i * 0.4, (PARTS + 0.5 - i) * 0.24)
        const out = side * open * (LIPS[(i * 3 + side) % LIPS.length] ?? 0) * ends
        const plate = (gap: number): Shape => [
          [fromX + gap, fromY],
          [x - gap, y],
          [x - 0.05 - gap, y + out - side * gap],
          [fromX + 0.09 + gap, fromY + out * 0.8 - side * gap],
        ]
        paint(INK, plate(-0.04), 0.07)
        paint(edge, plate(0.02), -0.02)
        paint(i % 2 ? light : dark, plate(0.02), 0.03)
      })
    }
    paint(INK, mouth(long, open), -0.05)
    paint(light, mouth(long, open))
    clip()
    ;[dark, bottom, ABYSS].forEach((colour, i) => paint(colour, mouth(long, open), DEEP * (i + 1)))
  })

// The light between its walls: white at its hottest, then colder and narrower
export const heatPicture = (act: Act, way: Point, long: number, heat: number) =>
  aheadPicture(act, `heat-${long}-${heat}`, way, (paint) => {
    for (const i of [1, 2]) {
      const colour = COLD[clamp(heat - 3 + i, 0, COLD.length - 1)] ?? COLD[0]
      paint(colour, mouth(long, (0.08 + 0.01 * heat * heat) / i), 0.1)
    }
  })

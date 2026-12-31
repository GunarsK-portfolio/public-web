import { within } from '../../art/bursts'
import { BLAZE, FIRE, INK, STEEL, WOOD } from '../../art/palette'
import { area, type Pen } from '../../art/pictures'
import { between, fill, pixelsOf } from '../../art/px'
import { stillOf } from '../../art/sheets'
import {
  along,
  angleAlong,
  centreOf,
  distance,
  HALF_H,
  HALF_W,
  lengthOf,
  offset,
  stepAt,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import { hasClearWay } from '../../world/grid'
import { APART, HALF, isBehind, type Meeting } from './meeting'
import { SHEET } from './knights'

// The pictures of the white axe: what its light and its steel do to the floor, the axe itself, and the knights before it

// What lies on the floor around it, in the order it is painted
const LAYERS = ['pool', 'shade', 'crack', 'burns', 'hearts'] as const
export type FloorLayer = (typeof LAYERS)[number]
// Its light, from far out to near: cells, and the colour that is added to the floor
const LIGHT = [
  [16, '#0e0501'],
  [9.5, '#140802'],
  [6.5, '#1e0c03'],
  [5, '#301405'],
  [3.7, '#4c2206'],
  [2.4, '#7a3c10'],
  [0.6, '#a86a28'],
] as const
// The cracks around its edge: radians, and cells
const CRACKS = [
  [-0.5, 0.9],
  [0.9, 0.6],
  [2.2, 0.8],
  [3.7, 0.6],
] as const
// Cells to where the shadows reach, past every room
const FAR = 30
// How opaque a pixel is painted at least to be there, a little under half, or thin lines would have gaps
const SOLID = 105

// A line burnt into the floor: radians, and cells from the axe and on from there
type Streak = readonly [angle: number, from: number, long: number]

// A shape around the axe, each corner an angle and so many cells
const shape = (pen: Pen, colour: string, corners: readonly (readonly [number, number])[]) =>
  area(
    pen,
    colour,
    corners.map(([angle, far]) => [Math.cos(angle) * far, Math.sin(angle) * far] as const)
  )
// All round it, about so many cells away
const raggedAt = (far: number) =>
  Array.from({ length: 40 }, (_, i) => [(i * Math.PI) / 20, far * within([0.93, 1.03])] as const)
// Runs outwards, thickest near its beginning
function streak(pen: Pen, colour: string, [angle, from, long]: Streak, half: number) {
  const middle = from + long * 0.4
  const aside = half / middle
  shape(pen, colour, [
    [angle, from],
    [angle + aside, middle],
    [angle, from + long],
    [angle - aside, middle],
  ])
}

// What the steel burns into the floor, everywhere but in the shadows; close together around the axe, so that those stay clean wedges
function streaksOf(act: Act, place: Meeting): Streak[] {
  const isBurnt = (at: Point) =>
    act.isOpen(at) && !isBehind(place, at) && hasClearWay(act.walk, place.light, at, 0)
  return Array.from({ length: 90 }, (_, i): Streak => {
    const from = 0.5 + 5 * within([0, 1]) ** 2
    return [i * 2.4 + within([0, 0.3]), from, within([0.7, 2])]
  }).filter(([angle, from, long]) =>
    [from, from + long].every((far) => isBurnt(along(place.light, stepAt(angle), far)))
  )
}

// The hard shadows of the knights, of the walls and of all that stands in the room
function paintShade(act: Act, pen: Pen, { light, ways, grounds }: Meeting) {
  const knights = ways.map((way) => ({
    x: way.x * APART,
    y: way.y * APART,
    radius: APART * Math.sin(HALF - 0.03),
  }))
  const blocks = grounds.cells
    .filter((cell) => !act.isOpen(cell))
    .map((cell) => ({
      ...offset(light, centreOf(cell)),
      radius: act.isFloor(cell) ? 0.4 : 0.55,
    }))
  Object.assign(pen, { strokeStyle: INK, lineWidth: 0.2 })
  for (const block of [...knights, ...blocks]) {
    const [far, angle] = [lengthOf(block), angleAlong(block)]
    const half = Math.asin(Math.min(0.95, block.radius / far))
    shape(pen, INK, [
      [angle - half, far],
      [angle - half, FAR],
      [angle + half, FAR],
      [angle + half, far],
    ])
    // So that no hair of light is left between two of them
    pen.stroke()
  }
}

// Of this one use, so they are gone from memory with the last that shows them
export function floorPictures(act: Act, place: Meeting) {
  const { light, grounds } = place
  const { size, corner, cells } = grounds
  const [width, height] = [2 * size * HALF_W, 2 * size * HALF_H]
  const streaks = streaksOf(act, place)
  const paints: Record<FloorLayer, (pen: Pen) => void> = {
    pool: (pen) => {
      for (const [far, colour] of LIGHT) shape(pen, colour, raggedAt(far))
    },
    shade: (pen) => paintShade(act, pen, place),
    crack: (pen) => {
      for (const [angle, long] of CRACKS) streak(pen, INK, [angle, 0.05, long], 0.08)
    },
    burns: (pen) => {
      for (const burnt of streaks) streak(pen, INK, burnt, 0.055)
    },
    // The red in every second of them, which goes out first
    hearts: (pen) =>
      streaks.forEach(([angle, from, long], i) => {
        const heart = [angle, from + long * 0.1, long * 0.6] as const
        if (i % 2) streak(pen, FIRE[i % 4 === 1 ? 0 : 1], heart, 0.04)
      }),
  }
  // As a floor picture of the act, but drawn flattened at once: of a whole room that takes a tenth of the time
  return LAYERS.map((layer) => {
    const picture = act.picture(layer, width, height, (_, pen) => {
      pen.setTransform(HALF_W, HALF_H, -HALF_W, HALF_H, width / 2, 0)
      pen.translate(light.x - corner.x, light.y - corner.y)
      pen.beginPath()
      for (const cell of cells)
        if (act.isFloor(cell)) pen.rect(cell.x - light.x, cell.y - light.y, 1, 1)
      pen.clip()
      paints[layer](pen)
      const painted = pixelsOf(pen, 0, 0, width, height)
      fill(pen, width, height, (_x, _y, i) => {
        const pixel = painted[i] ?? 0
        return pixel >>> 24 < SOLID ? 0 : pixel | (255 << 24)
      })
    })
    return [layer, { ...picture, version: 1 }] as const
  })
}

// The axe, its edge in the stone and its haft to him who drove it in; from cold at 0 to white-hot at 3, and hotter from its back to its edge
export const axePicture = (act: Act, heat: number) =>
  act.picture(`axe-${heat}`, 48, 32, (px) => {
    const at = (u: number, v: number) =>
      [19 - 0.77 * u + 0.64 * v, 21 + 0.64 * u + 0.77 * v] as const
    px.line(...at(-29, 0), ...at(2, 0), WOOD[0], 2)
      .line(...at(-29, 0), ...at(-6, 0), WOOD[1])
      .outline(INK)
    const [rim = INK, ...tones] = heat
      ? [INK, ...BLAZE, STEEL[3]].slice(heat - 1, heat + 4)
      : [INK, STEEL[0], STEEL[1], STEEL[2], STEEL[2]]
    const head = [
      at(-3, -4),
      at(3, -4),
      at(4, 3),
      at(9, 8),
      at(10, 14),
      at(0, 17),
      at(-10, 14),
      at(-9, 8),
      at(-4, 3),
    ]
    const core = at(-1, 16)
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const)
      px.polygon(
        head.map(([x, y]) => [x + dx, y + dy] as const),
        rim
      )
    tones.forEach((tone, i) =>
      px.polygon(
        head.map((corner) => between(corner, core, i * 0.2)),
        tone
      )
    )
  })

// How steel glows so far from the middle of the heat, from 0 to 1: from white to red
const HEATS = [STEEL[3], FIRE[3], FIRE[2], FIRE[1]] as const
const heatOf = (far: number) => HEATS[Math.floor(far * 5)] ?? FIRE[0]

// A picture of a knight with his mace, how far he leans to the axe in radians, and where in it the hot head is
export interface Pose {
  picture: number
  lean: number
  mace: Point
}
// Rows of it from his crown down to his knee, those that belong to one edge, and the pixels between two that do not
const KNEE = 47
const EDGE = { rows: 7, step: 4 }

// Once the light is on: its edge along his front, and his mace, still hot from the stroke
export const glarePicture = (act: Act, { picture, mace }: Pose) =>
  act.picture(`glare-${picture}`, SHEET.w, SHEET.h, (px, _, copy) => {
    const still = copy(stillOf('opinion', 'attack2', 2, picture))
    const pixels = pixelsOf(still, 0, 0, SHEET.w, SHEET.h)
    const isHis = (x: number, y: number) => Boolean(pixels[y * SHEET.w + x])
    const front = Array.from({ length: KNEE }, (_, y) => {
      let x = SHEET.w - 1
      while (x >= 0 && !isHis(x, y)) x--
      return x
    })
    const frontAt = (y: number) => front[y] ?? Infinity
    let top = 0
    for (let y = 1; y <= KNEE; y++) {
      if (Math.abs(frontAt(y) - frontAt(y - 1)) < EDGE.step) continue
      // Lone bright pixels would look like eyes
      const run = y - top > EDGE.rows ? front.slice(top, y) : []
      run.forEach((x, i) => {
        if (x <= 0) return
        const row = top + i
        const back = Math.min(x, frontAt(row + 1) + 1, (run[i - 1] ?? Infinity) + 1)
        const hollow = Math.max(...run.slice(Math.max(0, i - 4), i + 5)) - x
        const far = Math.hypot(62 - x, 50 - row) / 45
        px.dots(back, row, ['#'.repeat(x - back + 1)], heatOf(far + hollow * 0.13))
      })
      top = y
    }
    for (let y = mace.y - 6; y <= mace.y + 6; y++)
      for (let x = mace.x - 6; x <= mace.x + 6; x++) {
        const far = distance(mace, { x, y })
        if (far < 6 && isHis(x, y)) px.dots(x, y, ['#'], heatOf((far + 1) / 7))
      }
  })

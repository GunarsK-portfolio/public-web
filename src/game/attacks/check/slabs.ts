import { INK } from '../../art/palette'
import type { Copy, Pen, Picture } from '../../art/pictures'
import { between, type Corner, type Px } from '../../art/px'
import { TILE, TILES } from '../../art/sheets'
import {
  CELL_HIGH,
  mix,
  ORIGIN,
  placeFrom,
  pointOf,
  stepAt,
  toScreen,
  TURN,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import type { Thing } from '../../rules/things'
import type { Ground } from '../debris'
import { chanceOf, EARTH, GLINT, LIT } from './tones'

// The flagstones of the floor, torn up with the earth under them

// Pictures of one on its way up
export const LEVELS = 5
// How far it is lifted, in cells, and tipped, in radians: from close to him to the walls, then the lower ones on the near side of the room
const SIZES = [
  [0.55, 0.85],
  [0.65, 0.85],
  [0.85, 0.9],
  [1.1, 1],
  [0.45, 0.6],
  [0.55, 0.65],
  [0.7, 0.7],
  [0.85, 0.7],
] as const
export const NEAR_SIZES = 4
// Those that lie so near him that they shine
const LIT_SIZES = 2
// Its corners, in cells from its middle; the first and the last are lifted highest
const HALF = 0.48
const CORNERS = [
  [-HALF, -HALF],
  [HALF, -HALF],
  [HALF, HALF],
  [-HALF, HALF],
] as const
// How thick the stone is, in cells
const THICK = 0.14
const SHADE = 'rgba(13, 9, 18, 0.35)'
const SIZE = 64
// Where the middle of its cell is on the picture
const MIDDLE = { x: 32, y: 52 }

export interface Stone {
  // What the floor there is of, and its picture
  ground: Ground
  tile: number
  // Quarter turns of its raised edge
  quarter: number
  size: number
  // Only worked loose, and not one of a row
  isLoose?: boolean
}

type Spot = readonly [u: number, v: number, z: number]
type Ring<Item> = readonly [Item, Item, Item, Item]
const RING = [0, 1, 2, 3] as const
type Side = (typeof RING)[number]

const ringOf = <Item>(itemAt: (side: Side) => Item): Ring<Item> => [
  itemAt(0),
  itemAt(1),
  itemAt(2),
  itemAt(3),
]
const nextTo = (side: Side) => RING[(side + 1) % 4] ?? 0
// Twice the area of a ring of points; below zero one sees its back
const areaOf = (ring: Ring<Corner>) =>
  RING.reduce<number>((sum, side) => {
    const [[x, y], [nextX, nextY]] = [ring[side], ring[nextTo(side)]]
    return sum + x * nextY - nextX * y
  }, 0)

// share: how far up it is, from 0 to 1
function paintStone(px: Px, pen: Pen, copy: Copy, stone: Stone, share: number) {
  const { ground, tile, quarter, size, isLoose = false } = stone
  const [earth, lit] = [EARTH[ground], LIT[ground]]
  const [most, steepest] = SIZES[size] ?? SIZES[0]
  const [lift, tilt] = [most * share, steepest * share]
  const seed = quarter * 5 + size * 9 + (isLoose ? share * 5 : 0)
  const isLit = !isLoose && size < LIT_SIZES
  const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)]
  const way = stepAt((quarter * TURN) / 4 + (chanceOf(seed) - 0.5) * 0.5 * share)
  // One corner higher, or a row of them is a fence
  const askew = (chanceOf(seed + 7) < 0.5 ? -0.25 : 0.25) * (isLoose ? 1.5 : 1) * share
  const layer = (deep: number) =>
    ringOf<Spot>((side) => {
      const [u, v] = CORNERS[side]
      const out = HALF - u
      const high = lift + out * (sin + v * askew) - deep * cos
      return [HALF - out * cos - deep * sin, v, Math.max(0, high)]
    })
  const [top, under] = [layer(0), layer(THICK)]
  const foot = ringOf<Spot>((side) => [...CORNERS[side], 0])
  // The earth under it is ragged
  const waist = ringOf<Spot>((side) => {
    const [[ua, va, za], [ub, vb, zb]] = [under[side], foot[side]]
    const off = (k: number) => (chanceOf(seed + side * 2 + k) - 0.5) * 0.24
    return [mix(ua, ub, 0.5) + off(0), mix(va, vb, 0.5) + off(1), mix(za, zb, 0.5)]
  })
  const seen = (ring: Ring<Spot>) =>
    ringOf<Corner>((side) => {
      const [u, v, z] = ring[side]
      const { x, y } = toScreen(placeFrom(ORIGIN, way, [u, v]))
      return [MIDDLE.x + x, MIDDLE.y + y - CELL_HIGH * z]
    })
  const [face, neck, belly, floor] = [seen(top), seen(under), seen(waist), seen(foot)]
  const walls = (high: Ring<Corner>, low: Ring<Corner>, tone: string, raised: string) => {
    for (const side of RING) {
      const next = nextTo(side)
      const wall = [high[side], high[next], low[next], low[side]] as const
      if (areaOf(wall) >= 0) continue
      px.polygon(wall, side === 3 ? raised : tone)
      const split = (above: Corner, below: Corner, seedOf: number) =>
        between(above, below, 0.3 + 0.4 * chanceOf(seedOf))
      px.polygon(
        [
          split(wall[0], wall[1], seed + side),
          wall[1],
          wall[2],
          split(wall[3], wall[2], seed + side + 9),
        ],
        SHADE
      )
    }
  }
  px.polygon(floor, INK)
  walls(belly, floor, earth[0], earth[1])
  walls(neck, belly, earth[1], isLit ? lit[0] : earth[2])
  walls(face, neck, earth[3], isLit ? lit[1] : earth[3])
  if (areaOf(face) > 0) {
    px.polygon(face, earth[2])
    // The tile keeps lying as it lay
    const [back, right, front, left] = ringOf((side) => face[RING[(side + 4 - quarter) % 4] ?? 0])
    const { x, y, w, h } = TILE
    pen.imageSmoothingEnabled = false
    pen.setTransform(
      (right[0] - left[0]) / w,
      (right[1] - left[1]) / w,
      (front[0] - back[0]) / h,
      (front[1] - back[1]) / h,
      ...between(back, front, 0.5)
    )
    const { canvas } = copy({ sheet: TILES, frame: tile })
    pen.drawImage(canvas, x, y, w, h, -w / 2, -h / 2, w, h)
    pen.resetTransform()
  }
  // Its raised edge catches the light, that of a loose one here and there
  const [from, to] = isLoose ? [0.4 * chanceOf(seed + 3), 0.55 + 0.4 * chanceOf(seed + 5)] : [0, 1]
  const isBright = isLit || size >= NEAR_SIZES || (isLoose && chanceOf(seed + 2) < 0.25)
  const edge = [between(face[0], face[3], from), between(face[0], face[3], to)] as const
  px.line(...edge[0], ...edge[1], isBright ? GLINT : lit[1]).outline(INK)
}

export function stonePicture(act: Act, stone: Stone, level: number): Picture {
  const { ground, tile, quarter, size, isLoose = false } = stone
  const key = `stone-${ground}-${tile}-${quarter}-${size}-${isLoose ? 'loose-' : ''}${level}`
  return act.picture(key, SIZE, SIZE, (px, pen, copy) =>
    paintStone(px, pen, copy, stone, level / LEVELS)
  )
}

export const putStone = (act: Act, stone: Stone & Point, level: number, each?: Thing['each']) =>
  act.put(stonePicture(act, stone, level), {
    ...pointOf(stone),
    origin: [0.5, MIDDLE.y / SIZE],
    layer: 'shadow',
    each,
  })

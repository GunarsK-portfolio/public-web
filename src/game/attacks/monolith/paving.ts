import { blueOf, greenOf, hexOf, redOf, rgbOf } from '../../art/palette'
import type { Copy } from '../../art/pictures'
import { pixelsOf } from '../../art/px'
import { TILE, tileOf, TILES } from '../../art/sheets'
import type { Point } from '../../iso'
import type { Act } from '../../rules/act'
import { groundKey, GROUNDS, type Ground } from '../debris'

// The floor as the level laid it, to paint what the golem breaks out of it

// A colour of broken stone, as such a piece of that ground has it
export function toneOf(ground: Ground, stone: string) {
  const [from, to] = [rgbOf(GROUNDS.stone[2]), rgbOf(GROUNDS[ground][2])]
  return hexOf(...rgbOf(stone).map((value, i) => (value * (to[i] ?? 0)) / (from[i] ?? 1)))
}

// The tile of a cell, what that is of, and its place in a pattern that comes again every four cells
export interface Paving extends Point {
  frame: number
  ground: Ground
}
export function pavingAt(act: Act, cell: Point): Paving | undefined {
  const frame = tileOf(act.level, cell)
  if (frame === undefined) return undefined
  return { frame, ground: groundKey(act, cell), x: cell.x & 3, y: cell.y & 3 }
}

// Many pictures are painted from the few tiles there are, some of them in the same step
const known = new Map<number, Uint32Array>()
export function tilePixels(copy: Copy, frame: number) {
  const { x, y, w, h } = TILE
  const pixels = known.get(frame) ?? pixelsOf(copy({ sheet: TILES, frame }), x, y, w, h)
  known.set(frame, pixels)
  return pixels
}

// Broken, a tile is of its own colour: in its shade, at its side and at its lit edge
const TONES = [0.6, 1.15, 1.65]
export interface Rubble {
  dark: string
  light: string
  edge: string
}
const broken = new Map<number, Rubble>()
// Only known once something of it has been painted
export const rubbleIn = (frame: number) => broken.get(frame)
export function rubbleOf(copy: Copy, frame: number): Rubble {
  const known = broken.get(frame)
  if (known) return known
  const pixels = tilePixels(copy, frame).filter((colour) => colour)
  const mean = [redOf, greenOf, blueOf].map((of) => {
    return pixels.reduce((sum, colour) => sum + of(colour), 0) / Math.max(1, pixels.length)
  })
  const [dark = '', light = '', edge = ''] = TONES.map((tone) =>
    hexOf(...mean.map((value) => value * tone))
  )
  const rubble = { dark, light, edge }
  broken.set(frame, rubble)
  return rubble
}

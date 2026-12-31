import { cellOf, HALF_H, HALF_W, toWorld, type Point } from '../iso'
import { fill, penOn, pixelsOf, type Corner, type Px } from './px'
import type { Sheet } from './sheets'

export type Pen = CanvasRenderingContext2D

// A frame of a sheet
export interface Still {
  sheet: Sheet
  frame: number
}

// The size of a picture painted around a body, and where its feet are on it
export interface Around {
  w: number
  h: number
  x: number
  y: number
}
export const originIn = ({ w, h, x, y }: Around) => [x / w, y / h] as const

// No larger than what is painted between these places from its feet, and so many pixels more on each side
export function boxAround(places: readonly Point[], spare: number): Around {
  const [xs, ys] = [places.map(({ x }) => x), places.map(({ y }) => y)]
  const [x, y] = [spare - Math.floor(Math.min(...xs)), spare - Math.floor(Math.min(...ys))]
  return {
    x,
    y,
    w: Math.ceil(Math.max(...xs)) + x + spare,
    h: Math.ceil(Math.max(...ys)) + y + spare,
  }
}
// The same along a way
export const boxAlong = (way: (share: number) => Point, spare: number) =>
  boxAround([0, 0.2, 0.4, 0.6, 0.8, 1].map(way), spare)

// Gives a frame of a sheet on a canvas of its own
export type Copy = (still: Still) => Pen

// A picture painted in code as it is first shown
export interface Picture {
  // Of those with the same key only the first is painted
  key: string
  width: number
  height: number
  paint: (px: Px, pen: Pen, copy: Copy) => void
  // Of one that changes while it is shown: painted anew with each number, and dropped with its last thing
  version?: number
}

// Pixels to a cell while a floor picture is painted, before it is turned and flattened
const FINE = 32
// The alpha of a pixel as palette.ts packs it: painted half through at least it is there, and then wholly
const HALF = 128 << 24
const WHOLE = 255 << 24

// A shape with straight edges, in cells or in pixels as the pen is scaled
export function area(pen: Pen, colour: string, corners: readonly Corner[]) {
  pen.fillStyle = colour
  pen.beginPath()
  for (const [x, y] of corners) pen.lineTo(x, y)
  pen.fill()
}

// Something flat on the floor, so many cells wide and long: draw paints it in cells as seen from above
export function floorPicture(key: string, cells: number, draw: (pen: Pen) => void): Picture {
  const [width, height] = [Math.round(2 * cells * HALF_W), Math.round(2 * cells * HALF_H)]
  const paint = (_: Px, pen: Pen) => {
    const size = Math.ceil(cells * FINE)
    const above = penOn(size, size)
    above.scale(FINE, FINE)
    draw(above)
    const from = pixelsOf(above, 0, 0, size, size)
    fill(pen, width, height, (column, row) => {
      const at = toWorld({ x: column + 0.5 - width / 2, y: row + 0.5 })
      const { x, y } = cellOf({ x: at.x * FINE, y: at.y * FINE })
      if (Math.min(x, y) < 0 || Math.max(x, y) >= size) return 0
      const pixel = from[y * size + x] ?? 0
      return pixel & HALF ? pixel | WHOLE : 0
    })
  }
  return { key, width, height, paint }
}

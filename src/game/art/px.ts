import { mix, type Point } from '../iso'

export function penFor(
  canvas: HTMLCanvasElement,
  settings?: CanvasRenderingContext2DSettings
): CanvasRenderingContext2D {
  const pen = canvas.getContext('2d', settings)
  if (!pen) throw new Error('This browser has no 2D canvas')
  return pen
}

// On a new canvas of that size, which Phaser reads back when it makes a texture of it
export function penOn(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return penFor(canvas, { willReadFrequently: true })
}

// Its pixels there, each as palette.ts packs a colour
export const pixelsOf = (
  pen: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number
) => new Uint32Array(pen.getImageData(x, y, width, height).data.buffer)

// Puts each pixel of a picture in the colour it is told, and clears what it is told none for
export function fill(
  pen: CanvasRenderingContext2D,
  width: number,
  height: number,
  colourAt: (x: number, y: number, i: number) => number
) {
  const image = pen.createImageData(width, height)
  const pixels = new Uint32Array(image.data.buffer)
  for (let i = 0; i < pixels.length; i++) pixels[i] = colourAt(i % width, Math.floor(i / width), i)
  pen.putImageData(image, 0, 0)
}

// The size a picture has on the page: twice its own, in rem, so it grows with the text
export const shownAt = (size: number) => `${(2 * size) / 16}rem`

// One of a shape's
export type Corner = readonly [x: number, y: number]
export const cornerOf = ({ x, y }: Point): Corner => [x, y]
// So far from one to another
export const between = ([ax, ay]: Corner, [bx, by]: Corner, share: number): Corner => [
  mix(ax, bx, share),
  mix(ay, by, share),
]

// A small picture painted pixel by pixel, so its shapes have no soft edges
export class Px {
  constructor(
    width: number,
    height: number,
    readonly pen = penOn(width, height)
  ) {}

  get canvas() {
    return this.pen.canvas
  }

  // Over what is there: each pixel in the colour it is told, or as it is
  each(colourAt: (x: number, y: number) => string | undefined) {
    const { width, height } = this.canvas
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const colour = colourAt(x, y)
        if (!colour) continue
        this.pen.fillStyle = colour
        this.pen.fillRect(x, y, 1, 1)
      }
    return this
  }

  // Each '#' of the rows is a pixel
  dots(left: number, top: number, rows: readonly string[], colour: string) {
    this.pen.fillStyle = colour
    rows.forEach((row, y) =>
      [...row].forEach((dot, x) => {
        if (dot === '#') this.pen.fillRect(left + x, top + y, 1, 1)
      })
    )
    return this
  }

  // With a hole in it, a ring
  ellipse(cx: number, cy: number, rx: number, ry: number, colour: string, hole = 0) {
    this.pen.fillStyle = colour
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const away = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)
        if (away <= 1 && away >= hole) this.pen.fillRect(x, y, 1, 1)
      }
    return this
  }

  polygon(corners: readonly Corner[], colour: string) {
    this.pen.fillStyle = colour
    const rows = corners.map(([, y]) => y)
    for (let y = Math.floor(Math.min(...rows)); y < Math.max(...rows); y++) {
      const middle = y + 0.5
      const crossed = corners.flatMap(([ax, ay], i) => {
        const [bx, by] = corners[(i + 1) % corners.length] ?? [ax, ay]
        return ay <= middle === by <= middle ? [] : [ax + ((middle - ay) / (by - ay)) * (bx - ax)]
      })
      const edges = crossed.sort((a, b) => a - b).map(Math.round)
      for (let i = 0; i + 1 < edges.length; i += 2) {
        const [from = 0, to = 0] = edges.slice(i)
        this.pen.fillRect(from, y, to - from, 1)
      }
    }
    return this
  }

  // So many pixels thick
  line(fromX: number, fromY: number, toX: number, toY: number, colour: string, thick = 1) {
    this.pen.fillStyle = colour
    const steps = Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY))
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(fromX + ((toX - fromX) * i) / steps)
      const y = Math.round(fromY + ((toY - fromY) * i) / steps)
      this.pen.fillRect(x, y, thick, thick)
    }
    return this
  }

  // A line around what is painted so far
  outline(colour: string) {
    const { width, height } = this.canvas
    const { data } = this.pen.getImageData(0, 0, width, height)
    const isPainted = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < width && y < height && Boolean(data[(y * width + x) * 4 + 3])
    this.pen.fillStyle = colour
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const isBeside =
          isPainted(x - 1, y) || isPainted(x + 1, y) || isPainted(x, y - 1) || isPainted(x, y + 1)
        if (isBeside && !isPainted(x, y)) this.pen.fillRect(x, y, 1, 1)
      }
    return this
  }
}

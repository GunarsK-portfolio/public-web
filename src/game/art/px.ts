export function penFor(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const pen = canvas.getContext('2d')
  if (!pen) throw new Error('This browser has no 2D canvas')
  return pen
}

// On a new canvas of that size
export function penOn(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return penFor(canvas)
}

// A small picture painted pixel by pixel, so its shapes have no soft edges
export class Px {
  private readonly pen: CanvasRenderingContext2D

  constructor(width: number, height: number) {
    this.pen = penOn(width, height)
  }

  get canvas() {
    return this.pen.canvas
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, colour: string) {
    this.pen.fillStyle = colour
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1)
          this.pen.fillRect(x, y, 1, 1)
    return this
  }

  triangle(tip: [x: number, y: number], left: number, right: number, base: number, colour: string) {
    this.pen.fillStyle = colour
    const [tipX, tipY] = tip
    for (let y = Math.floor(tipY); y < base; y++) {
      const down = Math.max(0, (y + 0.5 - tipY) / (base - tipY))
      const from = Math.round(tipX + (left - tipX) * down)
      const to = Math.round(tipX + (right - tipX) * down)
      this.pen.fillRect(from, y, to - from, 1)
    }
    return this
  }
}

const blank = (width: number, height: number) => ({
  data: new Uint8ClampedArray(width * height * 4),
})
const gradient = () => ({ addColorStop: () => {} })

// jsdom has no canvas: a pen that takes all it is asked for and paints nothing; told: what a test looks at
export function penFor(canvas: HTMLCanvasElement, told: object = {}) {
  const known: Record<string | symbol, unknown> = {
    canvas,
    createImageData: blank,
    getImageData: (_x: number, _y: number, width: number, height: number) => blank(width, height),
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    ...told,
  }
  return new Proxy(known, { get: (pen, name) => pen[name] ?? (() => {}) }) as never
}

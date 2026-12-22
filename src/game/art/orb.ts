type Colour = readonly [r: number, g: number, b: number]

// Half the size it is shown at, so each of its pixels is four of the page's
export const ORB_SIZE = 48
const MIDDLE = ORB_SIZE / 2
const SOCKET = 5
const RADIUS = MIDDLE - SOCKET
// Of the way to a new level, how much a second covers
const EASE = 8

const hex = (code: string): Colour => [
  parseInt(code.slice(1, 3), 16),
  parseInt(code.slice(3, 5), 16),
  parseInt(code.slice(5, 7), 16),
]
const mix = (a: Colour, b: Colour, share: number): Colour => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share,
]

// Each from its darkest colour to its brightest
const LIQUIDS = {
  'Hit points': ['#120103', '#2e030a', '#560710', '#8a0f18', '#c01e1e', '#e8553a', '#ffb08a'],
  Mana: ['#01031a', '#030f3a', '#091f69', '#1536a2', '#2a5ed6', '#6797fb', '#c6daff'],
  Stamina: ['#130901', '#2e1805', '#55300b', '#875114', '#bd8022', '#e6b455', '#fff0c0'],
}
const BRONZE = ['#1c1209', '#3a2712', '#5e421d', '#87642e', '#b38a47', '#dcbb72'].map(hex)
const OUTLINE = hex('#070505')
const DARK_GLASS = hex('#040304')
const WHITE = hex('#ffffff')

export type Liquid = keyof typeof LIQUIDS

// From the upper left, a little in front; one unit long
const LIGHT = { x: -0.45, y: -0.6, z: 0.66 }

// A 4 x 4 Bayer matrix, centred on zero: it breaks the steps between two shades into a pattern
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(
  (step) => (step + 0.5) / 16 - 0.5
)

function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff
}

// Smooth random hills, from 0 to 1
function noise(x: number, y: number) {
  const left = Math.floor(x)
  const top = Math.floor(y)
  const fx = x - left
  const fy = y - top
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = hash(left, top)
  const b = hash(left + 1, top)
  const c = hash(left, top + 1)
  const d = hash(left + 1, top + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

const shadeAt = (shades: Colour[], index: number) =>
  shades[Math.max(0, Math.min(shades.length - 1, index))] as Colour

// One pixel of the ball: what of it no level or swirl changes
interface GlassPixel {
  offset: number
  // From the middle, in radii; the third way is towards the viewer
  x: number
  y: number
  z: number
  // Squared distance from the middle
  far: number
  lit: number
  dither: number
  // How bright the glass is with nothing in it
  empty: number
  isShiny: boolean
  // Shades brighter or darker, for the glint and the edge
  shift: number
}

// A globe of the HUD: a small glass ball in a bronze socket, cut down to a few colours, its liquid slowly turning
export class Orb {
  private readonly image: ImageData
  private readonly glass: GlassPixel[] = []
  private readonly liquid: Colour[]
  private readonly dark: Colour[]
  private readonly shine: Colour
  private readonly highlight: Colour
  private share = 1
  private time = 0

  constructor(
    private readonly pen: CanvasRenderingContext2D,
    liquid: Liquid
  ) {
    const key = LIQUIDS[liquid].map(hex) as [Colour, Colour, Colour, Colour, Colour, Colour, Colour]
    // Ten shades; the brightest key colour is kept for the highlight
    this.liquid = Array.from({ length: 10 }, (_, i) => {
      const at = (i / 9) * 5
      const from = Math.min(4, Math.floor(at))
      return mix(key[from] as Colour, key[from + 1] as Colour, at - from)
    })
    this.dark = Array.from({ length: 7 }, (_, i) => mix(DARK_GLASS, key[3], (i / 6) * 0.55))
    this.shine = mix(key[5], key[6], 0.5)
    this.highlight = mix(key[6], WHITE, 0.45)
    this.image = pen.createImageData(ORB_SIZE, ORB_SIZE)
    this.build()
  }

  // A share of the whole globe, at once
  show(share: number) {
    this.share = share
    this.draw()
  }

  // The liquid turns on and nears its level
  update(dt: number, share: number) {
    this.time += dt
    this.share += (share - this.share) * Math.min(1, dt * EASE)
    this.draw()
  }

  // Paints the socket and the hard highlight for good and lists the rest of the ball
  private build() {
    for (let py = 0; py < ORB_SIZE; py++)
      for (let px = 0; px < ORB_SIZE; px++) {
        const dx = px + 0.5 - MIDDLE
        const dy = py + 0.5 - MIDDLE
        const away = Math.hypot(dx, dy)
        if (away > MIDDLE - 0.25) continue
        const offset = (py * ORB_SIZE + px) * 4
        const dither = BAYER[(py & 3) * 4 + (px & 3)] ?? 0
        if (away > RADIUS) this.paint(offset, socketAt(dx / away, dy / away, away, dither))
        else this.addGlass(offset, dx / RADIUS, dy / RADIUS, dither)
      }
  }

  private addGlass(offset: number, x: number, y: number, dither: number) {
    // A slanted ellipse up and to the left
    const hx = (x + 0.37) * 0.87 + (y + 0.47) * 0.5
    const hy = (y + 0.47) * 0.87 - (x + 0.37) * 0.5
    const highlight = hx ** 2 / 0.07 + hy ** 2 / 0.021
    if (highlight < 0.42) {
      this.paint(offset, this.highlight)
      return
    }
    const far = x * x + y * y
    const z = Math.sqrt(Math.max(0, 1 - far))
    const angle = Math.atan2(y, x)
    const rim = (1 - z) ** 2.2 * (0.55 + 0.45 * Math.max(0, -(x * 0.6 + y * 0.8)))
    const isArc = far > 0.5 && far < 0.64 && angle > -2.7 && angle < -1.75
    const isGlint = far > 0.74 && far < 0.88 && angle > 0.3 && angle < 1.15
    this.glass.push({
      offset,
      x,
      y,
      z,
      far,
      lit: Math.max(0, x * LIGHT.x + y * LIGHT.y + z * LIGHT.z),
      dither,
      empty: 0.1 + 0.7 * rim + (isArc ? 0.22 : 0),
      isShiny: highlight < 1,
      shift: isGlint ? 2 : far > 0.93 ? -1 : 0,
    })
  }

  private draw() {
    const { share, time } = this
    // The surface has waves unless the globe is full or empty
    const hasSurface = share > 0.01 && share < 0.99
    const level = 1 - 2 * share
    for (const pixel of this.glass) {
      const wave =
        Math.sin(pixel.x * 5 + time * 2.1) * 0.035 + Math.sin(pixel.x * 9 - time * 3.3) * 0.015
      const depth = pixel.y - level - (hasSurface ? wave : 0)
      const colour =
        depth >= 0
          ? this.liquidAt(pixel, hasSurface && depth < 1.4 / RADIUS)
          : this.glassAt(pixel, share > 0.01 ? -depth : Infinity)
      this.paint(pixel.offset, colour)
    }
    this.pen.putImageData(this.image, 0, 0)
  }

  // Streaks that turn round the middle, a glow from inside, darker towards the rim
  private liquidAt({ x, y, z, far, lit, dither, isShiny, shift }: GlassPixel, isSurface: boolean) {
    const { time } = this
    // The rim falls behind and catches up: a twist that only grew would grind the streaks to grain
    const turn = time * 0.7 - 3 * Math.sin(time / 6) * Math.sqrt(far)
    const sx = x * Math.cos(turn) - y * Math.sin(turn)
    const sy = x * Math.sin(turn) + y * Math.cos(turn)
    const bend = noise(sx * 2.2 + 4, sy * 2.2 + time * 0.12)
    const streaks =
      0.6 * noise(sx * 4.2 + bend * 3 + 9, sy * 4.2 - bend * 2.2 + time * 0.1) +
      0.4 * noise(sx * 8 - bend * 2 + 1, sy * 8 + bend * 3 - time * 0.3)
    const glow = 0.3 + 0.16 * lit + 0.7 * (streaks - 0.5) + 0.22 * (1 - far)
    const bright = glow * (0.45 + 0.55 * z) + 0.12
    const shade = Math.round((isSurface ? Math.max(bright, 0.9) : bright) * 9 + dither * 0.9)
    return shadeAt(this.liquid, shade + (isShiny ? 4 : shift))
  }

  // above: how far over the liquid it is, which lights it a little from below
  private glassAt({ dither, empty, isShiny, shift }: GlassPixel, above: number) {
    if (isShiny) return this.shine
    const bright = empty + 0.38 * Math.max(0, 1 - above * 2.2)
    return shadeAt(this.dark, Math.round(bright * 6 + dither * 0.6) + shift)
  }

  private paint(offset: number, [r, g, b]: Colour) {
    const { data } = this.image
    data[offset] = r
    data[offset + 1] = g
    data[offset + 2] = b
    data[offset + 3] = 255
  }
}

// From the glass outwards: a shadowed lip, the inner slope, the rounded top, a black outline
function socketAt(x: number, y: number, away: number, dither: number): Colour {
  const across = (away - RADIUS) / SOCKET
  if (across > 0.82) return OUTLINE
  const lit = -(x * LIGHT.x + y * LIGHT.y) / Math.hypot(LIGHT.x, LIGHT.y)
  let bright = 0.08
  // The slope faces the middle; the top catches the light up and to the left
  if (across >= 0.42) bright = 0.5 + 0.4 * lit * Math.cos((across - 0.62) * 4)
  else if (across >= 0.2) bright = 0.42 - 0.34 * lit
  return shadeAt(BRONZE, Math.round(bright * 5 + dither * 0.6))
}

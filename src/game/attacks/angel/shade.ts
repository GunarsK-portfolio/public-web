import { colourOf } from '../../art/palette'
import type { Pen, Picture } from '../../art/pictures'
import {
  asideOf,
  clamp,
  distance,
  farAlong,
  HALF_H,
  HALF_W,
  mix,
  toWorld,
  turnTo,
  wayOf,
  type Point,
} from '../../iso'
import type { Act, Script } from '../../rules/act'
import type { Thing, ThingOptions } from '../../rules/things'
import { isIn, type Floor } from '../../world/level'
import { chanceAt } from './spear'

// The floor under the stolen fires: the light on it, the shade behind its wings and the pillars, and what the ring of fire leaves

// Seconds in which the floor is measured, from the start of the attack on
const MEASURED = 0.3
// How the ring runs: cells from the angel where it begins, and cells a second
export const RING = { first: 1.5, speed: 13 }
// Seconds from one picture of what changes all the time to the next, and while it changes little
const REPAINTS = 1 / 15
const RESTS = 0.1
// Cells before a wall from where on the shade stays as it is, or a feather that begins there would leave a thread of light
const EDGE = 0.25

// A part of the screen, in pixels of the level
export interface Frame {
  left: number
  top: number
  w: number
  h: number
}

// A picture that is painted anew while it is shown
export class Moving {
  readonly thing: Thing
  private version = 0
  private paintedAt = -Infinity

  constructor(
    private readonly act: Act,
    private readonly key: string,
    readonly frame: Frame,
    options: ThingOptions
  ) {
    const { left, top, w, h } = frame
    const looks = { origin: [0.5, 0.5], isLit: false, isSeen: true, isVisible: false } as const
    const middle = toWorld({ x: left + w / 2, y: top + h / 2 })
    this.thing = act.put('speck', { ...middle, ...looks, ...options })
  }

  // Unless it was only just now; tells whether it was
  repaint(paint: Picture['paint'], isResting = false) {
    const { act, key, frame, thing } = this
    // Rounding must not cost it a step
    if (act.time - this.paintedAt < (isResting ? RESTS : REPAINTS) - 1e-3) return false
    this.paintedAt = act.time
    const art = { ...act.picture(key, frame.w, frame.h, paint), version: ++this.version }
    Object.assign(thing, { art, isVisible: true })
    return true
  }
}

// Tells how far any place lies behind what shades it, its wings or a pillar, and 0 in the light. All shade runs on to the walls
export type Shade = (at: Point) => number
export function shadeBehind(act: Act, from: Point, direction: number, room: Floor): Shade {
  const way = wayOf(direction)
  const right = asideOf(way)
  // off: radians from straight behind the angel; deep: cells behind it, side: beside that
  const seen = (at: Point) => {
    const [deep, across] = [farAlong(at, from, way), farAlong(at, from, right)]
    return { far: distance(at, from), off: Math.atan2(across, deep), deep, side: Math.abs(across) }
  }
  // half: radians to each side that it hides
  const posts = act.props
    .filter(({ kind }) => kind !== 'campfire')
    .map(seen)
    .map((post) => ({ ...post, half: Math.atan(0.55 / post.far) }))
  // Its robe, and beside it wings: feathers hang from them towards the light, and stand out along both edges, longer and longer
  const isBehindWings = (deep: number, side: number) => {
    if (deep <= -0.12) return false
    if (side < 0.24 + 0.3 * deep) return true
    const hangs = (side * 1.25 + 0.45) % 1
    if (deep <= 1.45 - 0.4 * side - 0.65 * hangs ** 1.3) return false
    const stands = (Math.log(Math.max(deep, 0) + 1) * 2.8) % 1
    return side < 1.6 + deep * (0.3 + 0.32 * stands ** 0.7)
  }
  return ({ x, y }) => {
    const { far, off, deep, side } = seen({
      x: clamp(x, room.x + EDGE, room.x + room.w - EDGE),
      y: clamp(y, room.y + EDGE, room.y + room.h - EDGE),
    })
    if (isBehindWings(deep, side)) return far + 0.01
    const post = posts.find((one) => {
      if (far <= one.far) return false
      const beside = Math.abs(turnTo(one.off, off))
      // A strip of light between a pillar and the wings would be too narrow to stand in, and is none
      const share = off / one.off
      const isBetween = one.deep > 1 && one.side < 3.2 + one.deep * 0.45 && share > 0 && share < 1
      const isInLine = isBetween || beside < one.half
      return isInLine && far * Math.cos(beside) > one.far
    })
    return post ? far - post.far + 0.01 : 0
  }
}

// So much of a colour, from 0 to 1
const thinned = (colour: string, alpha: number) => colourOf(colour, Math.round(alpha * 255))

// Colours until so many seconds after the fire has passed, in twentieths of one
type Cooling = readonly (readonly [until: number, colour: string, alpha?: number])[]
const cooled = (steps: Cooling) =>
  Uint32Array.from({ length: 200 }, (_, i) => {
    const [, colour = '#000000', alpha = 1] = steps.find(([until]) => i / 20 < until) ?? []
    return thinned(colour, alpha)
  })
const BURNT = cooled([
  [0.1, '#ffffff'],
  [0.17, '#ffe9a8'],
  [0.3, '#d9983a', 0.92],
  [0.5, '#7a4622', 0.85],
  [0.7, '#33201a', 0.8],
  [Infinity, '#120e12', 0.6],
])
// The shade goes and leaves clean stone
const DUSK = '#06040e'
const SHADED = cooled([
  [0.5, DUSK, 0.9],
  [0.6, DUSK, 0.6],
  [0.7, DUSK, 0.36],
  [0.8, DUSK, 0.16],
  [Infinity, DUSK, 0],
])
// The light of the spear so many twentieths of a cell from it, in the four steps in which it grows, and as it is held
const LIT = (
  [
    ['#ff9a3c', 0.08, 0.14],
    ['#ffa648', 0.18, 0.14],
    ['#ffb052', 0.28, 0.14],
    ['#ffbc60', 0.38, 0.14],
    ['#ffe2a0', 0.6, 0.3],
  ] as const
).map(([colour, power, least]) =>
  Uint32Array.from({ length: 480 }, (_, i) =>
    thinned(colour, power * mix(least, 1, Math.exp(-i / 48)))
  )
)
export const HELD_LIGHT = LIT.length - 1

// Between 0 and 1, always the same for the same place, in soft patches a cell wide
function patches(x: number, y: number) {
  const [left, top] = [Math.floor(x), Math.floor(y)]
  const [across, down] = [x - left, y - top]
  const corner = (dx: number, dy: number) => chanceAt(left + dx + (top + dy) * 2.452)
  const upper = mix(corner(0, 0), corner(1, 0), across)
  const lower = mix(corner(0, 1), corner(1, 1), across)
  return mix(upper, lower, down)
}

// How the floor looks now
interface Look {
  // Which light of the spear lies on it, and how many times as near it is drawn in
  level: number
  drawn: number
  // Cells the shade has grown to, and the ring has run
  reach: number
  front: number
  // What is left of it all, from 1 to 0
  left: number
}

export class LitFloor {
  private readonly picture: Moving
  // Of each pixel of floor: cells from the light and into the shade, how ragged and how fast it cools
  private readonly pixels: number[] = []
  private readonly far: Float32Array
  private readonly shade: Float32Array
  private readonly rag: Float32Array
  private readonly cools: Float32Array
  private image: ImageData | undefined
  private last: Look | undefined

  constructor(
    private readonly act: Act,
    private readonly from: Point,
    private readonly shadeAt: Shade,
    private readonly room: Floor
  ) {
    const { x, y, w, h } = room
    const frame = {
      left: (x - y - h) * HALF_W,
      top: (x + y) * HALF_H,
      w: (w + h) * HALF_W,
      h: (w + h) * HALF_H,
    }
    this.picture = new Moving(act, 'floor', frame, { isFlat: true, isBright: true })
    const size = frame.w * frame.h
    this.far = new Float32Array(size)
    this.shade = new Float32Array(size)
    this.rag = new Float32Array(size)
    this.cools = new Float32Array(size)
  }

  // Once, some rows in each step
  *measure(): Script {
    const { act, room } = this
    const { left, top, w, h } = this.picture.frame
    for (let row = 0; row < h; row++) {
      if (row / h > act.time / MEASURED) yield
      for (let column = 0; column < w; column++) {
        const at = toWorld({ x: left + column + 0.5, y: top + row + 0.5 })
        if (isIn(room, at) && act.isFloor(at)) this.measureAt(row * w + column, at, w)
      }
    }
  }

  private measureAt(i: number, at: Point, w: number) {
    const { from, shadeAt, pixels, far, shade, rag, cools } = this
    pixels.push(i)
    far[i] = distance(from, at)
    shade[i] = shadeAt(at)
    const rough = 0.6 * patches(at.x * 1.7, at.y * 1.7) + 0.4 * patches(at.x * 5, at.y * 5)
    rag[i] = rough
    // Embers glow on here and there, and along the edges of the shade
    const isEmber = !shade[i] && rough > 0.6 && Math.random() < 0.05
    cools[i] = (27 - 14 * rough) * (isEmber ? 0.35 : 1)
    for (const next of [i - 1, i - 2, i - w])
      if (!shade[i] !== !shade[next] && Math.random() < 0.6)
        cools[shade[i] ? next : i] = (27 - 14 * rough) * 0.4
  }

  // For slow computers no oftener than it must
  paint(look: Look, isResting: boolean) {
    const { last } = this
    const keys = ['level', 'drawn', 'reach', 'front', 'left'] as const
    if (last && keys.every((key) => look[key] === last[key])) return
    if (this.picture.repaint((_, pen) => this.fill(pen, look), isResting)) this.last = look
  }

  remove() {
    this.picture.thing.remove()
  }

  private fill(pen: Pen, { level, drawn, reach, front, left }: Look) {
    const { far, shade, rag, cools } = this
    const { w, h } = this.picture.frame
    const image = (this.image ??= pen.createImageData(w, h))
    const canvas = new Uint32Array(image.data.buffer)
    const lit = LIT[level] ?? BURNT
    const isRunning = front > RING.first + 0.5
    for (const i of this.pixels) {
      const [away, deep, rough] = [far[i] ?? 0, shade[i] ?? 0, rag[i] ?? 0]
      const since = isRunning ? (front + 0.15 + 0.5 * rough - away) / RING.speed : -1
      const step = Math.min(199, Math.floor(Math.max(0, since * (cools[i] ?? 0))))
      if (rough > left) canvas[i] = 0
      else if (deep && deep < reach) canvas[i] = SHADED[step] ?? 0
      else if (since >= 0) canvas[i] = BURNT[step] ?? 0
      else canvas[i] = lit[Math.min(479, Math.floor(away * 20 * drawn))] ?? 0
    }
    pen.putImageData(image, 0, 0)
  }
}

import { oneOf, within } from '../../art/bursts'
import { blueOf, greenOf, packed, redOf, shaded } from '../../art/palette'
import type { Copy, Pen, Picture } from '../../art/pictures'
import { pixelsOf } from '../../art/px'
import { tileOf, TILES } from '../../art/sheets'
import {
  along,
  cellsAround,
  centreOf,
  clamp,
  distance,
  ORIGIN,
  pixelAt,
  placeFrom,
  stepAt,
  toScreen,
  towards,
  toWorld,
  type Point,
} from '../../iso'
import type { Act, Script } from '../../rules/act'
import { chance, crooked, DEPTH, HALF, OPENS, type Chasm } from './chasm'

// The torn floor as a relief: each of its pixels has a height, and a near one is painted over those behind it

// Its picture, large enough for the longest crack any way
const W = 352
const H = 208
// Cells to each side of its middle that reach into it
const TILES_AROUND = 13
// How far beside the crack and past its ends the floor is still part of it, in cells
const MARGIN = 1.4
// In how many steps it is worked out, and seconds between two of its pictures
const PARTS = 4
const EVERY = 1 / 15

// From the dark of its cracks to white hot
const HEAT = [0xff1a0b12, 0xff100f2c, 0xff0c1a5e, 0xff1e32b8, 0xff2c78f2, 0xff4ac9ff, 0xffc4f3ff]
const heatOf = (step: number) => HEAT[step] ?? 0
// Its walls from the edge down to the fire, and its edges in the shade and in the light
const WALL = [0xff28202e, 0xff2a2343, 0xff1e286a, 0xff18369c, 0xff1e56d9]
const RIM = { dark: 0xff284aa0, light: 0xff60b0ff }

// In warm light from below
const warmed = (colour: number, warm: number) =>
  packed(redOf(colour) + 200 * warm, greenOf(colour) + 100 * warm, blueOf(colour) + 30 * warm)

// Where both blades of the golem are
type Ends = readonly [Point, Point]

// A pixel of a fine crack beside it: how many steps colder than its heart it is, and how far the crack has run when it is seen
interface Vein {
  cold: number
  after: number
}

// A pixel of the floor that moves, with all of it that stays the same
interface Grain {
  i: number
  s: number
  // Cells off the crack, and the same with its side
  off: number
  t: number
  reach: number
  // Pixels its slab is heaved up at most, seconds that one falls late, and how much colder it glows
  high: number
  late: number
  dim: number
  // Cells from the edge over which that slab leans
  lip: number
  isJoint: boolean
  isLit: boolean
  isNear: boolean
  // Pixels its hot heart is wide there
  heart: number
  vein: Vein | undefined
}

export class Relief {
  // The pixel in the middle of its picture
  private readonly middle: Point
  // The floor as it was
  private stone: Uint32Array | undefined
  private grains: Grain[] = []
  private readonly veins = new Map<number, Vein>()
  // How far down each pixel of it is now, below zero up, and its colour
  private readonly depths = new Float32Array(W * (H + 1))
  private readonly tones = new Uint32Array(W * (H + 1))
  // Pixels of the screen to a cell off the crack
  private readonly thin: number
  private version = 0
  private paintedAt = -Infinity

  // light: how warm the lamps down there make the floor so far along
  constructor(
    private readonly act: Act,
    private readonly chasm: Chasm,
    private readonly light: (s: number) => number
  ) {
    const { across, down, long } = chasm
    this.middle = pixelAt(chasm.placeAt(long / 2))
    const sideways = Math.max(0.01, Math.abs(across.x - across.y))
    this.thin = Math.min(16 / Math.abs(down), 32 / sideways)
  }

  get place() {
    return toWorld(this.middle)
  }

  // Shown unseen before the ground cracks, for it takes a look at the floor
  get blank(): Picture {
    const paint = (_: unknown, pen: Pen, copy: Copy) => this.paint(pen, copy)
    return { ...this.act.picture('chasm', W, H, paint), version: this.version }
  }

  // Painted anew so many times a second
  get picture(): Picture {
    const { time } = this.chasm
    if (time >= this.paintedAt + EVERY) {
      this.paintedAt = time
      this.version++
    }
    return this.blank
  }

  // A part of it in each step, for it takes long; dug, torn: where both blades go in and where they are when it is open
  *build(dug: Ends, torn: Ends): Script {
    this.crackFrom(dug, torn)
    for (let part = 0; part < PARTS; part++) {
      yield
      // Column by column, from far to near
      for (let n = (W * H * part) / PARTS; n < (W * H * (part + 1)) / PARTS; n++) {
        const grain = this.grainAt(n % H, Math.floor(n / H))
        if (grain) this.grains.push(grain)
      }
    }
  }

  // Fine cracks run from the blades to the crack, on to where those will tear, and off to both sides
  private crackFrom(dug: Ends, torn: Ends) {
    const { chasm } = this
    const { long, seed } = chasm
    const onCrack = (s: number) => chasm.placeAt(s, chasm.bendAt(s))
    const thinning = (share: number, n: number) => {
      const cold = chance(n, seed) < 0.6 - share / 2 ? 1 : 9
      return share < 0.55 ? [cold, 9] : [cold]
    }
    const broad = (share: number, n: number) =>
      [1, 9, 9, 9, 0].slice(share < 0.12 ? 2 : 0, 2 + 4 * chance(n, seed))
    for (const blade of [0, 1] as const) {
      this.crack(dug[blade], torn[blade], 4, broad, () => Infinity)
      this.crack(dug[blade], onCrack(0), 5, thinning, (share) => 3 * share - 3)
    }
    let side = oneOf([1, -1])
    let s = within([0.8, 1.7])
    for (let n = 0; s < long - 0.8 && n < 4; n++) {
      const at = s
      const [turn, size] = [within([0.5, 0.9]), within([0.7, 1.6])]
      const step = along(ORIGIN, stepAt(turn), size)
      const end = chasm.placeAt(at + step.x, chasm.bendAt(at) + side * step.y)
      this.crack(onCrack(at), end, 2, thinning, (share) => at + share * size)
      s += within([1.3, 3.2])
      side *= -1
    }
  }

  // One from there to there, so many pixels crooked: the shades of its pixels one below the other, and how far the great one has run when it is seen
  private crack(
    from: Point,
    to: Point,
    bend: number,
    shadesAt: (share: number, n: number) => readonly number[],
    runsAt: (share: number) => number
  ) {
    const [start, end] = [this.onPicture(from), this.onPicture(to)]
    const steps = Math.ceil(distance(start, end))
    const way = towards(start, end)
    for (let n = 0; n <= steps; n++) {
      const off = bend * crooked(n / 6, from.x) * Math.min(1, n / 6, (steps - n) / 6)
      const { x, y } = placeFrom(start, way, [n, off])
      const column = Math.round(x)
      // Beside the picture it would show at the other end of it
      if (column < 0 || column >= W) continue
      shadesAt(n / steps, n >> 2).forEach((cold, row) =>
        this.veins.set((Math.round(y) + row) * W + column, { cold, after: runsAt(n / steps) })
      )
    }
  }

  // Where a point of the level is on it
  private onPicture(at: Point): Point {
    const { x, y } = toScreen(at)
    return { x: x - this.middle.x + W / 2, y: y - this.middle.y + H / 2 }
  }

  private grainAt(row: number, column: number): Grain | undefined {
    const { chasm, middle } = this
    const { across, down, long, seed } = chasm
    const i = row * W + column
    const vein = this.veins.get(i)
    const x = middle.x + column + 0.5 - W / 2
    const { s, off, side, reach } = chasm.whereIs(toWorld({ x, y: middle.y + row + 0.5 - H / 2 }))
    const isFar = s < -MARGIN || s > long + MARGIN || off > HALF + MARGIN
    if (isFar && !vein) return undefined
    // One between two slabs of the edge at every whole number
    const bent = 0.3 * crooked(s * 0.6, seed + 9) + off * (0.35 + 0.5 * chance(side, seed))
    const cut = 9 + s / 0.8 + bent
    const slab = Math.floor(cut) + side * 40
    // Lower towards both ends, in three steps
    const steps = Math.round(clamp((3 * Math.min(s + 0.1, long - s)) / 0.7, 0, 3)) / 3
    const jointed = 0.095 * Math.hypot(across.x - across.y, down / 2)
    return {
      i,
      s,
      off,
      t: off * side,
      reach,
      high: (4 + 5 * chance(slab, seed + 1)) * steps,
      late: 0.14 * chance(slab, seed + 2),
      dim: 0.8 * chance(slab, 7),
      lip: 0.5 + 0.5 * chance(slab, seed),
      isJoint: cut % 1 < jointed && chance(slab, seed + 3) < 0.3,
      isLit: side * (across.y - 3 * across.x) > 0,
      isNear: side * down > 0.35,
      heart: crooked(s * 1.3, seed + 5) > -0.3 ? 1.1 : 0,
      vein,
    }
  }

  private paint(pen: Pen, copy: Copy) {
    this.stone ??= this.lookAtFloor(pen, copy)
    const { chasm, depths, grains, light, stone, tones } = this
    const states = Array.from({ length: Math.ceil(chasm.long * 20) + 1 }, (_, n) => ({
      open: chasm.openAt(n / 20),
      warm: light(n / 20),
    }))
    for (const grain of grains) {
      const state = states[clamp(Math.round(grain.s * 20), 0, states.length - 1)]
      if (!state) continue
      const edge = grain.reach * state.open
      if (grain.off < edge) this.lookInside(grain, edge, stone)
      else this.lookOutside(grain, edge, state, stone)
    }
    const image = pen.createImageData(W, H)
    const pixels = new Uint32Array(image.data.buffer)
    for (const { i, s, off } of grains) {
      const tone = tones[i] ?? 0
      const top = i + W * Math.round(depths[i] ?? 0)
      const next = i + W * Math.round(depths[i + W] ?? 0)
      // The whole floor before the hole hides what is down in it
      if (!tone) pixels[i] = 0
      else
        for (let at = top; at === top || at <= next; at += W) {
          const isWall = at > top && next - top > 3 * W
          if (stone[at]) pixels[at] = isWall ? this.wallAt((at - i) / W, s, off) : tone
        }
    }
    pen.putImageData(image, 0, 0)
  }

  // Under it, the tiles as the level laid them
  private lookAtFloor(pen: Pen, copy: Copy) {
    const { act } = this
    const { ax, ay } = TILES.meta
    const tiles = new Map<number, HTMLCanvasElement>()
    for (const cell of cellsAround(this.place, TILES_AROUND)) {
      const frame = act.isLand(cell) ? tileOf(act.level, cell) : undefined
      if (frame === undefined) continue
      const tile = tiles.get(frame) ?? copy({ sheet: TILES, frame }).canvas
      tiles.set(frame, tile)
      const { x, y } = this.onPicture(centreOf(cell))
      pen.drawImage(tile, x - ax, y - ay)
    }
    return pixelsOf(pen, 0, 0, W, H)
  }

  private wallAt(depth: number, s: number, off: number) {
    const spot = Math.floor(s * 3.2 + off * 2) + Math.floor(depth / 4) * 9
    const { chasm } = this
    const step = (depth / chasm.depthOf()) * 4.4 + chance(spot, chasm.seed) * 1.6 - 0.6
    return WALL[clamp(Math.floor(step), 0, 4)] ?? 0
  }

  // It flows
  private fireAt(s: number, t: number) {
    const { time } = this.chasm
    const onwards = s * 3.1 + 1.8 * Math.sin(t * 4.3 + time * 0.9)
    const sideways = t * 6.5 - time * 1.3 + 2.1 * Math.sin(s * 2.3)
    const vein = Math.abs(Math.sin(onwards) + Math.sin(sideways))
    if (vein < 0.16) return heatOf(6)
    if (vein < 0.5) return heatOf(5)
    return heatOf(vein < 1.25 ? 4 : 3)
  }

  // Slabs that fall in, then two slopes and the fire between them
  private lookInside(grain: Grain, edge: number, stone: Uint32Array) {
    const { chasm, depths, tones } = this
    const { i, s, off, t, reach, late, isJoint, isNear } = grain
    const deepest = chasm.depthOf(edge)
    const towardsEnd = 0.3 + 0.5 * (s + 0.5 * crooked(t * 4, chasm.seed + 4))
    const slope = isNear ? 1 : 0.45 + (1.45 * (edge - off)) / edge
    const bottom = deepest * Math.min(1, towardsEnd, slope)
    const isGone = chasm.isShutting || off < reach * chasm.gapeAt(s)
    const falls = Math.max(0, chasm.tornFor(s) - late)
    const fallen = isGone ? bottom : 260 * falls ** 2 + 60 * falls * (1 - off / reach)
    depths[i] = Math.min(bottom, fallen)
    if (fallen < bottom)
      tones[i] = isJoint ? heatOf(1) : shaded(stone[i] ?? 0, 1.2 - fallen / DEPTH / 2)
    else tones[i] = bottom < deepest ? this.wallAt(bottom, s, off) : this.fireAt(s, t)
  }

  // The floor beside it, heaved up at the edge, and the fine cracks
  private lookOutside(
    grain: Grain,
    edge: number,
    { open, warm }: { open: number; warm: number },
    stone: Uint32Array
  ) {
    const { chasm, depths, thin, tones } = this
    const { i, s, off, vein, high, dim, lip, heart, isLit, isNear } = grain
    const near = 1 - (off - edge) / lip
    const rim = (off - edge) * thin
    const isCrack = open <= 0.1
    // It is hottest before its feet until the ground gives
    const more = s < 1.5 && chasm.time < OPENS ? 1 : 0
    const glow = clamp(Math.floor(chasm.heat * 6.9 - dim + more), 0, 5)
    depths[i] = tones[i] = 0
    if (near > 0 && s > -0.1 && s < Math.min(chasm.long, chasm.front)) {
      // The near side tips in when it opens, or it would hide the fire
      depths[i] = -high * near * chasm.heave * (isNear ? 1 - 1.25 * open : 1)
      if (isCrack && rim < heart + 1) tones[i] = heatOf(rim < heart ? glow : 0)
      else if (!isCrack && rim < 1.1) tones[i] = isLit ? RIM.light : RIM.dark
      else tones[i] = warmed(shaded(stone[i] ?? 0, 1 + (isLit ? 0.4 : -0.4) * near), warm)
    }
    if (vein && vein.after <= chasm.front) tones[i] = heatOf(Math.max(0, glow - vein.cold))
  }
}

import { BLAZE, colourOf, coloursOf } from '../../art/palette'
import type { Picture } from '../../art/pictures'
import { fill } from '../../art/px'
import {
  along,
  asideOf,
  farAlong,
  pointOf,
  stepAt,
  toWorld,
  type Point,
  type Side,
} from '../../iso'
import type { Act } from '../../rules/act'
import type { Thing } from '../../rules/things'
import { groundOf } from '../debris'
import { chanceOf } from './tones'

// The floor round him breaks into plates, no two alike: some sink away, some tip, and what lies under them glows

// The picture of them in pixels, how many there are to a side, and how many cells apart
const SIZE = { w: 288, h: 144 }
const SIDE = 48
const APART = 0.42
// How deep one has to be broken to be gone
const HOLE = 0.5
// Times a second they are painted anew at most, and seconds between two looks of what cools
const PAINTS = 15
const COOLS = 0.1
// Seconds they lie there at most, those from the end of it on, and in which they fade
const LIES = { most: 10, after: 2, fade: 0.8 }

const DARK = colourOf('#15121c')
const GLOWS = coloursOf(BLAZE)
const NONE = 0

// Their middles, in cells from him
const MIDDLES = Array.from({ length: SIDE * SIDE }, (_, i): Point => {
  const [across, down] = [i % SIDE, Math.floor(i / SIDE)]
  return {
    x: (across - SIDE / 2 + 0.95 * chanceOf(i)) * APART,
    y: (down - SIDE / 2 + 0.95 * chanceOf(i * 7 + 5)) * APART,
  }
})
// Whose each pixel of the picture is: that of the nearest middle
const OWNERS = Uint16Array.from({ length: SIZE.w * SIZE.h }, (_, dot) => {
  const { x, y } = toWorld({
    x: (dot % SIZE.w) - SIZE.w / 2 + 0.5,
    y: Math.floor(dot / SIZE.w) - SIZE.h / 2 + 0.5,
  })
  const here = (Math.floor(y / APART) + SIDE / 2) * SIDE + Math.floor(x / APART) + SIDE / 2
  let [owner, least] = [here, Infinity]
  for (const row of [-SIDE, 0, SIDE])
    for (const column of [-1, 0, 1]) {
      const middle = MIDDLES[here + row + column]
      const away = middle ? (middle.x - x) ** 2 + (middle.y - y) ** 2 : Infinity
      if (away < least) [owner, least] = [here + row + column, away]
    }
  return owner
})

// Where something breaks the floor: how far out, how deep in its middle, seconds it glows, and how much longer it is that way than wide
interface Crack {
  size: number
  power: number
  glows?: number
  long?: number
  way?: Point
}

export class Plates {
  // Of each plate: how deep it is broken, for how long it glows, since when, and what the floor there is of, from dark to light
  private readonly deep = new Float64Array(MIDDLES.length)
  private readonly glows = new Float64Array(MIDDLES.length)
  private readonly brokenAt = new Float64Array(MIDDLES.length)
  private readonly tones: number[][] = []
  private readonly stones: Picture
  private readonly coals: Picture
  private readonly floor: Thing
  private readonly light: Thing
  private version = 0
  private paintedAt = 0
  private isBroken = false
  // Until when some of it glows
  private hotUntil = 0

  constructor(
    private readonly act: Act,
    private readonly from: Point
  ) {
    const pictureOf = (name: string, dotAt: (dot: number) => number) =>
      act.picture(name, SIZE.w, SIZE.h, (_, pen) =>
        fill(pen, SIZE.w, SIZE.h, (_x, _y, dot) => (this.deepAt(dot) ? dotAt(dot) : NONE))
      )
    this.stones = pictureOf('plates', (dot) => this.stoneAt(dot))
    this.coals = pictureOf('coals', (dot) => this.coalAt(dot))
    const looks = { ...pointOf(from), z: 2, life: LIES.most, fade: LIES.fade }
    this.floor = act.lay({ ...this.stones, version: 0 }, { ...looks, each: () => this.cool() })
    this.light = act.lay({ ...this.coals, version: 0 }, { ...looks, isBright: true })
  }

  private get age() {
    return this.floor.age
  }

  // The nearer to that place the deeper: a hole, then plates that tip, then cracks
  crack(at: Point, { size, power, glows = 0, long = 1, way = stepAt(0) }: Crack) {
    const { act, from, deep, age } = this
    MIDDLES.forEach((middle, i) => {
      const place = along(from, middle, 1)
      const far = Math.hypot(farAlong(at, place, way) / long, farAlong(at, place, asideOf(way)))
      const now = power * (1 - far / size) * (0.75 + 0.5 * chanceOf(i * 3))
      if (now <= (deep[i] ?? 0) || !act.isFloor(place)) return
      deep[i] = now
      this.glows[i] = glows
      this.tones[i] = coloursOf(groundOf(act, place))
      this.brokenAt[i] = age
      this.isBroken = true
    })
    this.hotUntil = Math.max(this.hotUntil, age + glows * 1.5)
  }

  // Shows at once what is broken, as a blow lands
  show() {
    this.version++
    this.paintedAt = this.age
    if (this.isBroken) this.floor.art = { ...this.stones, version: this.version }
    this.light.art = { ...this.coals, version: this.version }
    this.isBroken = false
  }

  // The floor closes again
  close() {
    for (const thing of [this.floor, this.light]) thing.life = thing.age + LIES.after
  }

  // Soon where it breaks on, now and then where it only cools
  private cool() {
    const { age, paintedAt, isBroken, hotUntil } = this
    const waits = isBroken ? 1 / PAINTS : age < hotUntil + COOLS ? COOLS : Infinity
    if (age - paintedAt >= waits) this.show()
  }

  private deepAt(dot: number) {
    return this.deep[OWNERS[dot] ?? 0] ?? 0
  }

  private isEdge(dot: number, by: Side) {
    const plate = OWNERS[dot]
    return OWNERS[dot + by] !== plate || OWNERS[dot + by * SIZE.w] !== plate
  }

  // Further out only some of them
  private isCrack(dot: number) {
    const isDeep = this.deepAt(dot) > 0.17
    return this.isEdge(dot, 1) && (isDeep || chanceOf((OWNERS[dot] ?? 0) * 13) > 0.55)
  }

  // How many pixels under the upper rim of a hole
  private underRim(dot: number) {
    let under = 1
    while (under < 9 && this.deepAt(dot - under * SIZE.w) > HOLE) under++
    return under
  }

  // Of a hole one sees the far wall and the dark, of a plate its lit edges, of a crack a line
  private stoneAt(dot: number) {
    const [tones, deep] = [this.tones[OWNERS[dot] ?? 0] ?? [], this.deepAt(dot)]
    if (deep > HOLE) {
      const under = this.underRim(dot)
      return (under < 3 ? tones[1] : under < 7 ? tones[0] : DARK) ?? DARK
    }
    if (this.isCrack(dot)) return DARK
    if (deep < 0.17) return NONE
    const isLight = chanceOf(OWNERS[dot] ?? 0) > 0.45
    return tones[this.isEdge(dot, -1) ? 3 : isLight ? 2 : 1] ?? DARK
  }

  // What glows in them cools down
  private coalAt(dot: number) {
    const plate = OWNERS[dot] ?? 0
    const [deep, glows] = [this.deepAt(dot), this.glows[plate] ?? 0]
    const lasts = glows * (0.4 + 1.1 * Math.min(1, deep * 1.6))
    const left = 1 - (this.age - (this.brokenAt[plate] ?? 0)) / lasts
    if (!glows || left <= 0) return NONE
    const isIn = deep > HOLE
    const isBeside = deep > 0.28 && (this.isEdge(dot - 1, 1) || this.isEdge(dot - SIZE.w, 1))
    const isLit = isIn
      ? this.isEdge(dot, 1) && chanceOf(plate * 11) > 0.6
      : this.isCrack(dot) || isBeside
    const isWall = isIn && this.underRim(dot) < 7
    const tone = isLit ? left * 3.6 + chanceOf(dot) * 0.8 - 0.4 : isWall ? left * 3 - 1 : -1
    return tone < 0 ? NONE : (GLOWS[Math.min(3, Math.floor(tone))] ?? NONE)
  }
}

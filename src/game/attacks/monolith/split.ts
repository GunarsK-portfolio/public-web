import { FIRE, INK, SMOKE } from '../../art/palette'
import { originIn, type Picture } from '../../art/pictures'
import { between, type Corner } from '../../art/px'
import {
  along,
  angleAlong,
  asideOf,
  clamp,
  ORIGIN,
  paintedWay,
  placeFrom,
  toScreen,
  turned,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import { groundGrit, groundKey, strew, type Ground } from '../debris'
import { onLand, toneOf } from './paving'

// The floor that breaks open ahead of the golem, and the slabs of it that are thrown up on both sides

// The torn edge of a floor of stone
export const LIP = '#7d7a86'

// Cells ahead of its feet, cells long, and those of its picture
const FROM = 0.7
const LONG = 2.8
const CELLS = 4
// Seconds what is broken stays, and those in which it fades
const STAYS = { life: 4.5, fade: 1.5 }
// Its two edges as they go away from the golem: the share of its length, and cells beside the straight line
const LEFT = [
  [0, -0.05],
  [0.09, -0.22],
  [0.15, -0.36],
  [0.37, -0.3],
  [0.43, -0.38],
  [0.6, -0.2],
  [0.67, -0.27],
  [0.86, -0.1],
  [1, 0.02],
] as const
const RIGHT = [
  [0, 0.05],
  [0.07, 0.25],
  [0.29, 0.38],
  [0.36, 0.24],
  [0.54, 0.33],
  [0.61, 0.18],
  [0.78, 0.24],
  [0.84, 0.1],
  [1, 0.02],
] as const
const OUTLINE = [...LEFT, ...[...RIGHT].reverse()]

// What is painted in it from the outside in: the share of its width, and cells down the screen
interface CrackLayer {
  colour: string
  share: number
  down: number
}
// Deep: its far wall is seen, and what is below lies further down the screen
const BARE: readonly CrackLayer[] = [
  { colour: LIP, share: 1, down: 0.07 },
  { colour: '#33263a', share: 1, down: 0 },
  { colour: INK, share: 1, down: 0.13 },
]
// What glows in it as it cools
const HEATS = [[1, 0.8, 0.55, 0.3], [0.95, 0.65, 0.3], [0.8, 0.35], [0.5]].map((shares) =>
  shares.map((share, i): CrackLayer => ({ colour: FIRE[i] ?? FIRE[0], share, down: 0.1 }))
)
// Seconds it is as hot as at first, and those of each heat after that
const COOLS = { after: 0.45, each: 0.33 }

// The slabs, a near pair and a far one: where along it and on which side, cells long, pixels high, and radians askew
const SLABS = [
  { share: 0.28, side: 1, long: 1.35, high: 25, skew: 0.12 },
  { share: 0.34, side: -1, long: 1.25, high: 28, skew: 0.2 },
  { share: 0.8, side: -1, long: 1.2, high: 22, skew: -0.22 },
  { share: 0.75, side: 1, long: 1.1, high: 25, skew: -0.15 },
] as const
const PAIRS = { near: SLABS.slice(0, 2), far: SLABS.slice(2) }
type Slab = (typeof SLABS)[number]
// From which second on they stand at such a share of their height, and whether the fire still lights them
const TILTS = [
  { after: 0, up: 0.45, isHot: true },
  { after: 0.03, up: 1.15, isHot: true },
  { after: 0.09, up: 1, isHot: true },
  { after: 1, up: 0.65, isHot: false },
  { after: 1.07, up: 0.3, isHot: false },
]
// Their picture in pixels, and where their middle is on it
const AROUND = { w: 80, h: 80, x: 40, y: 52 }
// The torn edge of one: shares of its length and of its height
const TORN = [
  [-0.5, 0.5],
  [-0.38, 0.92],
  [-0.16, 0.7],
  [0.14, 1],
  [0.34, 0.74],
  [0.5, 0.52],
] as const

// The one that lies along the way it strikes, as far as the next wall
export class Split {
  // The share of its length that fits
  readonly open: number
  // The way that its pictures are painted for, and what the floor is of where the blade goes in
  private readonly painted: ReturnType<typeof paintedWay>
  private readonly ground: Ground

  constructor(
    private readonly act: Act,
    private readonly way: Point
  ) {
    const { far } = act.ray(act.boss, way, FROM + LONG)
    this.open = Math.max(0.25, Math.round(((far - FROM) / LONG) * 8) / 8)
    this.painted = paintedWay(32, way)
    this.ground = groundKey(act, this.spotAt(0.3))
  }

  // So far along, as a share of its whole length
  spotAt(share: number) {
    return this.spotFrom(this.act.boss, share)
  }

  private spotFrom(from: Point, share: number) {
    return along(from, this.way, FROM + LONG * share)
  }

  // The soonest first
  get pictures(): Picture[] {
    const slabs = TILTS.flatMap((_, step) => SLABS.map((slab) => this.slabPicture(slab, step)))
    const heats = HEATS.map((_, heat) => this.heatPicture(heat))
    return [this.barePicture, ...heats.slice(0, 1), ...slabs, ...heats]
  }

  // It once it is open and as it cools, as the land lets one strike it from there
  cracksFrom(from: Point): [bare: Picture, ...heats: Picture[]] {
    const here = (picture: Picture) => onLand(this.act, picture, this.spotFrom(from, 0.5), 1.6)
    return [here(this.barePicture), ...HEATS.map((_, heat) => here(this.heatPicture(heat)))]
  }

  // Hot inside, and bare once that has cooled
  breakOpen() {
    const { act } = this
    const at = this.spotAt(0.5)
    const [bare, ...heats] = this.cracksFrom(act.boss)
    act.lay(bare, { ...at, ...STAYS })
    act.lay(heats[0] ?? bare, {
      ...at,
      isBright: true,
      life: 1.8,
      fade: 0.3,
      each: (slit) => {
        const colder = Math.floor((slit.age - COOLS.after) / COOLS.each) + 1
        slit.art = heats[clamp(colder, 0, heats.length - 1)] ?? bare
      },
    })
  }

  // One pair of slabs, on open floor
  raise(pair: keyof typeof PAIRS) {
    const { act, way, open } = this
    for (const slab of PAIRS[pair]) {
      const place = along(this.spotAt(slab.share * open), asideOf(way, slab.side), 0.58)
      if (!act.isOpen(place)) continue
      act.put(this.slabPicture(slab, 0), {
        ...place,
        ...STAYS,
        origin: originIn(AROUND),
        each: (one) => {
          const step = TILTS.filter(({ after }) => one.age >= after).length - 1
          one.art = this.slabPicture(slab, step)
        },
      })
      strew(act, groundGrit(act, 4, [20, 90], 110, place), place, 8)
    }
  }

  // Turned as it runs
  private crackPicture(look: string, layers: readonly CrackLayer[]): Picture {
    const { act, painted, open } = this
    return act.floorPicture(`crack-${painted.number}-${open}-${look}`, CELLS, (pen) => {
      const trace = (share: number, down: number) => {
        pen.save()
        pen.translate(CELLS / 2 + down, CELLS / 2 + down)
        pen.rotate(angleAlong(painted.step))
        pen.beginPath()
        for (const [far, aside] of OUTLINE) pen.lineTo((far * open - 0.5) * LONG, aside * share)
        pen.restore()
      }
      layers.forEach(({ colour, share, down }, i) => {
        pen.fillStyle = colour
        trace(share, down)
        pen.fill()
        // All but its pale lip shows only within it
        if (i) return
        trace(1, 0)
        pen.clip()
      })
    })
  }

  private get barePicture() {
    const { ground } = this
    const toned = BARE.map((layer) => ({ ...layer, colour: toneOf(ground, layer.colour) }))
    return this.crackPicture(`bare-${ground}`, toned)
  }

  private heatPicture(heat: number) {
    return this.crackPicture(`hot-${heat}`, HEATS[heat] ?? BARE)
  }

  // One as the wedge it is: its high edge at the split, its low one away from it
  private slabPicture(slab: Slab, step: number): Picture {
    const { act, painted, ground } = this
    const { side, long, high, skew } = slab
    const { up: tilt, isHot } = TILTS[step] ?? { up: 1, isHot: false }
    const key = `slab-${ground}-${painted.number}-${long}-${step}`
    return act.picture(key, AROUND.w, AROUND.h, (px) => {
      const way = turned(painted.step, skew)
      const out = asideOf(way, side)
      // Those between the split and the eye stand lower, not to hide it
      const rise = high * tilt * (out.x + out.y > 0.2 ? 0.55 : 1)
      const at = (share: number, beyond: number, up = 0): Corner => {
        const { x, y } = toScreen(placeFrom(ORIGIN, way, [share * long, beyond * side]))
        return [AROUND.x + x, AROUND.y + y - up]
      }
      // A corner of its torn side, no higher than a share of the height
      const torn = (n: number, share = 9): Corner => {
        const [far, up] = TORN[n] ?? [0, 0]
        return at(far, 0.15 * tilt - 0.3, rise * Math.min(up, share * (n % 2 ? 1.15 : 0.85)))
      }
      const row = (share?: number) => TORN.map((_, n) => torn(n, share))
      const foot = row(0).reverse()
      const [start, left] = [at(-0.48, 0.3), at(-0.12, 0.42)]
      const [right, end] = [at(0.12, 0.42), at(0.44, 0.24)]
      const tone = (stone: string) => toneOf(ground, stone)
      const dark = tone(SMOKE[0])

      // Only a side turned to the eye, whose corners go round the right way; tells whether it is
      const face = (corners: readonly Corner[], colour: string, sense = -1) => {
        const turned = corners.reduce((sum, [x, y], n) => {
          const [fromX, fromY] = corners.at(n - 1) ?? [x, y]
          return sum + fromX * y - x * fromY
        }, 0)
        const isSeen = turned * side * sense > 0
        if (isSeen) px.polygon(corners, colour)
        return isSeen
      }
      const line = ([ax, ay]: Corner, [bx, by]: Corner, colour: string) =>
        px.line(ax, ay, bx, by, colour)
      const half = (one: Corner, other: Corner) => between(one, other, 0.5)

      // Stones of the floor that still hold together, in two rows
      face([torn(0), torn(1), torn(2), at(-0.12, 0.3), start], tone('#5f5b68'), 1)
      face([torn(3), torn(4), torn(5), end, at(0.12, 0.24)], tone('#57535f'), 1)
      const isTopSeen = face([torn(2), torn(3), right, left], tone('#6b6774'), 1)
      if (isTopSeen) {
        line(torn(2), left, dark)
        line(torn(3), right, dark)
        line(half(torn(0), start), half(torn(2), left), dark)
        line(half(torn(3), right), half(torn(5), end), dark)
        line(torn(0), start, INK)
        line(torn(5), end, INK)
      }
      face([torn(5), end, torn(5, 0)], dark)
      face([torn(0), torn(0, 0), start], dark)
      face([...row(), ...foot], tone('#4a3640'))
      if (isHot) {
        face([...row(0.5), ...foot], FIRE[0])
        face([...row(0.22), ...foot], FIRE[1])
      }
      const edges = TORN.slice(1).map((_, n) => [torn(n), torn(n + 1)] as const)
      // Its low edge is still one with the floor, so no line goes round it there
      if (isTopSeen) for (const [[ax, ay], [bx, by]] of edges) px.line(ax, ay - 1, bx, by - 1, INK)
      else px.outline(INK)
      for (const [from, to] of edges) line(from, to, isHot ? FIRE[isTopSeen ? 1 : 0] : tone(LIP))
    })
  }
}

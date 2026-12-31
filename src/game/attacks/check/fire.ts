import { BLAZE, STEEL } from '../../art/palette'
import { originIn, type Pen, type Picture } from '../../art/pictures'
import { clamp, distance, mix, pointOf, toScreen, type Point } from '../../iso'
import type { Act } from '../../rules/act'
import type { Thing } from '../../rules/things'
import { chanceOf } from './tones'

// The fire of the censer as it flies: torn back in tongues along the way it came, and licking up from it

// A tongue: its place among the colours of the blaze, pixels to the side, seconds it lasts, and pixels wide
const TONGUES = [
  [1, -6, 0.15, 7],
  [1, 1, 0.21, 10],
  [1, 7, 0.17, 6],
  [2, -4, 0.11, 6],
  [2, 2, 0.16, 8],
  [2, 6, 0.1, 4],
  [3, 1, 0.11, 6],
  [4, 0, 0.05, 4],
] as const
// Seconds of its way that are kept, pixels between two places of it, which of them is the first beyond the iron, and pixels a second it rises
const WAY = { seconds: 0.26, step: 2, first: 6, rises: 50 }
// The largest round spot it is made of, in halves of a pixel
const LARGEST = 28
// The flames that lick up: so many to each side of the middle one, and by their tone their height next to the lowest
const LICKS = { aside: 2, heights: [0, 1, 0.72, 0.42] }
// Their pictures, round and round, so many a second
const FLICKERS = { count: 8, speed: 14 }
// Pixels from one height of them to the next that is painted, and from one depth under the iron
const SIZES = { licks: 8, wraps: 4 }
const FLAME = { w: 72, h: 128, x: 36, y: 98 }

// A round spot of hard pixels
function blob(pen: Pen, x: number, y: number, radius: number) {
  for (let row = -Math.floor(radius); row <= radius; row++) {
    const half = Math.sqrt(radius * radius - row * row)
    pen.fillRect(Math.round(x - half), Math.round(y) + row, Math.max(1, Math.round(half * 2)), 1)
  }
}

// White, to be tinted; size: halves of a pixel
const spotPicture = (act: Act, size: number): Picture => {
  const wide = 2 * Math.ceil(size / 2) + 2
  return act.picture(`spot-${size}`, wide, wide, (_, pen) => {
    pen.fillStyle = STEEL[3]
    blob(pen, wide / 2, wide / 2, size / 2)
  })
}

// Flames that lick so many pixels high and hang down round the iron by so many
const flamePicture = (act: Act, licks: number, wraps: number, flicker: number): Picture =>
  act.picture(`flame-${licks}-${wraps}-${flicker}`, FLAME.w, FLAME.h, (_, pen) => {
    LICKS.heights.forEach((share, tone) => {
      if (!share) return
      pen.fillStyle = BLAZE[tone] ?? BLAZE[0]
      for (let i = -LICKS.aside; i <= LICKS.aside; i++) {
        const step = Math.floor(flicker + i * 0.4 + FLICKERS.count) % FLICKERS.count
        const tall =
          9 + licks * share * (1 - i * i * 0.13) * (0.55 + 0.6 * chanceOf(i + 9 + step * 5))
        for (let up = 0; up < tall; up += 2) {
          const wave = Math.sin(up * 0.16 + i * 2 - (flicker * 22) / FLICKERS.speed)
          const x = i * (7 - tone * 1.3) * (1 - up / tall / 3) + wave * Math.min(4, up * 0.08)
          const wide = Math.min(8, 3 + licks / 9) * (0.3 + 0.7 * share) * (1 - up / tall) ** 0.7
          blob(pen, FLAME.x + x, FLAME.y + 2 + wraps * (1 - i * i * 0.2) - up, wide)
        }
      }
    })
  })

// Where it was: on the screen, pixels above the floor, and when
interface Past extends Point {
  height: number
  time: number
}
// A place of its way: seconds ago, and how far down the screen its fire is by now
interface Place extends Point {
  age: number
  top: number
}

export class Fire {
  // How large its tongues are, how many pixels high it licks, and how many it hangs down round the iron
  blaze = 0.6
  licks = 46
  wraps = 16
  private at = { x: 0, y: 0, height: 0 }
  // How near the eye it is, next to its place
  private depth = 0
  private past: Past[] = []
  private readonly spots: Thing[] = []
  private readonly flame: Thing

  constructor(private readonly act: Act) {
    const origin = originIn(FLAME)
    this.flame = act.put('speck', { layer: 'shot', isLit: false, origin })
  }

  // The iron in it is before it, but for a while, in which the flames hang round it
  get ironDepth() {
    if (this.wraps > 9) return this.depth - 0.5
    return this.licks > 0 ? this.depth + 1 : 1
  }

  // It is there now, so many pixels above the floor
  move(at: Point, height: number) {
    this.at = { ...pointOf(at), height }
    this.past = [{ ...toScreen(at), height, time: this.act.time }, ...this.past.slice(0, 40)]
  }

  draw() {
    const way = this.wayBack()
    const [first, middle] = [way[0], way[way.length >> 1]]
    // As near as their middle, or walls would cut them off
    this.depth = first && middle ? Math.max(0, middle.y - first.y) * 1.25 : 0
    this.drawFlame()
    this.drawTongues(way)
  }

  remove() {
    for (const thing of [this.flame, ...this.spots]) thing.remove()
  }

  private wayBack(): Place[] {
    const { act, past, blaze } = this
    return past.slice(1).flatMap((was, i) => {
      const next = past[i] ?? was
      if (act.time - next.time > WAY.seconds * blaze) return []
      const long = distance(next, was) + Math.abs(next.height - was.height)
      const count = Math.ceil(long / WAY.step) || 1
      return Array.from({ length: count }, (_, k) => {
        const between = (key: keyof Past) => mix(next[key], was[key], k / count)
        const age = act.time - between('time')
        const y = between('y')
        return { x: between('x'), y, age, top: y - between('height') - age * WAY.rises }
      })
    })
  }

  private drawFlame() {
    const { act, at, flame, licks, wraps, depth } = this
    const [high, low] = [
      Math.round(licks / SIZES.licks) * SIZES.licks,
      Math.round(wraps / SIZES.wraps) * SIZES.wraps,
    ]
    const flicker = Math.floor(act.time * FLICKERS.speed) % FLICKERS.count
    // Over all of the tongues
    Object.assign(flame, at, { z: depth + 0.5, isVisible: licks > 0 })
    if (licks > 0) flame.art = flamePicture(act, high, low, flicker)
  }

  // Each a row of round spots, the darkest first, that get smaller and sway about the way it came
  private drawTongues(way: readonly Place[]) {
    const { act, spots, blaze, depth } = this
    const { x, y, height } = this.at
    const { time } = act
    const [first] = way
    let used = 0
    const draw = (aside: number, down: number, radius: number, tone: number) => {
      const spot = (spots[used++] ??= act.put('speck', {
        layer: 'shot',
        isLit: false,
        origin: [0.5, 0.5],
      }))
      Object.assign(spot, {
        x,
        y,
        aside,
        height: Math.round(height - down),
        z: depth + tone * 0.1,
        art: spotPicture(act, clamp(Math.round(radius * 2), 1, LARGEST)),
        tint: BLAZE[tone],
        isVisible: true,
      })
    }
    TONGUES.forEach(([tone, aside, seconds, wide], k) => {
      const lasts = seconds * blaze * (0.8 + 0.45 * chanceOf(k + Math.floor(time / 0.08) * 7))
      const end = way.findIndex(({ age }) => age >= lasts)
      const length = end < 0 ? way.length : end
      for (let i = WAY.first; i < length;) {
        const place = way[i]
        const next = way[Math.min(i + 4, way.length - 1)]
        if (!first || !place || !next) return
        const spent = Math.max(place.age / lasts, i / length)
        const [right, down] = [next.x - place.x, next.top - place.top]
        const long = Math.hypot(right, down) || 1
        const wave = Math.sin(i * (0.1 + 0.04 * (k % 3)) + k * 2 - time * 30)
        const off = (aside * (1 - spent * 0.4) + wave * Math.min(i * 0.08, 3.5)) / long
        const swell = 0.8 + 0.3 * Math.sin(i * 0.23 + k * 3 - time * 20)
        const radius = wide * (1 - spent) ** 0.8 * blaze * swell
        draw(place.x - first.x - down * off, place.top - first.top + right * off, radius, tone)
        // The larger they are the further apart, their edge stays as smooth
        i += Math.max(1, Math.round(Math.sqrt(radius)))
      }
    })
    for (const spot of spots.slice(used)) spot.isVisible = false
  }
}

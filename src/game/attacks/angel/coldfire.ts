import { tintOf } from '../../art/palette'
import type { Recipe } from '../../art/bursts'
import type { Pen, Picture } from '../../art/pictures'
import type { Act } from '../../rules/act'
import { chanceAt } from './spear'

// Cold fire: how it burns on the spear and in the cleft

export const [RIM, DARK, GOLD, PALE, WHITE] = [
  '#4a3513',
  '#94702c',
  '#d9b45a',
  '#f8edba',
  '#ffffff',
] as const

// How the licks of a flame are, in shares of it
interface Look {
  // The colours from rim to core, each so wide and so long within a lick
  tones: readonly { colour: string; wide: number; tall: number }[]
  // How thick its foot is, and how wide and long its licks are
  foot: number
  half: number
  tall: number
  // How far they stray, bend and trail
  stray: number
  bend: number
  trail: number
  // How much smaller they are at its top, and how far up they have their white core
  taper: number
  core: number
  // How many tear out of its edges
  torn: number
}
export interface Flame {
  w: number
  h: number
  look: Look
}

const tonesOf = (wide: readonly number[], tall: readonly number[]) =>
  [RIM, DARK, GOLD, PALE, WHITE].map((colour, i) => ({
    colour,
    wide: wide[i] ?? 1,
    tall: tall[i] ?? 1,
  }))
const WILD: Look = {
  tones: tonesOf([1, 0.86, 0.66, 0.4, 0.18], [1, 0.92, 0.8, 0.62, 0.45]),
  foot: 0.55,
  half: 0.2,
  tall: 1,
  stray: 0.55,
  bend: 0.5,
  trail: 0,
  taper: 0.6,
  core: 0.45,
  torn: 0,
}
const TIGHT: Look = {
  tones: tonesOf([1, 0.88, 0.72, 0.5, 0.24], [1, 0.96, 0.9, 0.82, 0.74]),
  foot: 0.8,
  half: 0.24,
  tall: 1.2,
  stray: 0.2,
  bend: 0.2,
  trail: 0,
  taper: 0.8,
  core: 0.85,
  torn: 4,
}
const TORCH: Look = {
  ...WILD,
  foot: 0.3,
  half: 0.23,
  tall: 1.35,
  stray: 0.42,
  bend: 0.4,
  taper: 0.7,
  torn: 5,
}

// On the spear: wild while it follows him, a blade as it stands still and falls, short and broad if it falls towards us
export const TORCHES: readonly Flame[] = [
  { w: 20, h: 34, look: TORCH },
  { w: 30, h: 66, look: TORCH },
  { w: 40, h: 104, look: TORCH },
  { w: 48, h: 150, look: TORCH },
]
export const BLADE: Flame = {
  w: 48,
  h: 140,
  look: { ...TIGHT, trail: -0.24, tall: 1.5, foot: 0.35 },
}
export const LOOMING: readonly [Flame, Flame] = [
  { w: 60, h: 88, look: TIGHT },
  { w: 78, h: 66, look: TIGHT },
]
// In the cleft: as it bursts, then in three heights
export const BURST: Flame = { w: 34, h: 62, look: WILD }
export const HIGH: Flame = { w: 32, h: 54, look: WILD }
export const KNEE: Flame = { w: 26, h: 38, look: WILD }
export const LOW: Flame = { w: 18, h: 22, look: WILD }

// The pictures of one flame, its kinds, no two of which are alike, and pictures a second
const STEPS = 5
export const KINDS = 3
const PACE = 12

// A drop with its tip up: its foot at x and y
interface Lick {
  x: number
  y: number
  half: number
  long: number
  bend: number
  // How many of the colours it has
  tones: number
}

function paintLick(pen: Pen, { x, y, half, long, bend }: Lick, colour: string) {
  pen.fillStyle = colour
  for (let row = 0; row < long; row++) {
    const down = (row + 0.5) / long
    const isBase = down >= 0.7
    const round = isBase ? Math.sqrt(1 - Math.min(1, (down - 0.7) / 0.3) ** 2) : (down / 0.7) ** 0.9
    const wide = half * round
    // Its tip may be one pixel wide, its foot not: that would be a stray dot
    if (isBase && wide < 1) continue
    const left = Math.round(x + bend * (1 - down) ** 2 - wide)
    pen.fillRect(left, Math.round(y - long + row), Math.max(1, Math.round(wide * 2)), 1)
  }
}

// Many licks that climb a little in each picture, and some that tear out of its edges
function licksOf({ w, h, look }: Flame, step: number, kind: number): Lick[] {
  const { foot, half, tall, stray, bend, trail, taper, core, torn } = look
  const many = Math.max(6, Math.round(h / 5))
  const climbing = Array.from({ length: many }, (_, i) => {
    const up = (i + step / STEPS) / many
    const size = Math.min(1, foot + up * 4) * (1 - up * taper)
    const n = i + kind * 31
    return {
      x: w / 2 + (chanceAt(n) - 0.5) * w * stray * size,
      y: h - 1 - up * (h - w * 0.45),
      half: w * half * size,
      long: w * tall * (0.5 + chanceAt(n + 50) * 0.6) * size,
      bend: ((chanceAt(n + 90) - 0.5) * bend + trail * size * (0.4 + chanceAt(n + 20) * 1.2)) * w,
      tones: up < core ? 5 : up < core + 0.35 ? 4 : 3,
    }
  })
  const tearing = Array.from({ length: torn }, (_, i) => {
    const up = 0.1 + (i + step / STEPS) * 0.16
    const side = i % 2 && !trail ? 1 : -1
    return {
      x: w / 2 + side * w * 0.2 * (1 - up),
      y: h - 1 - up * h,
      half: w * 0.12,
      long: w * (0.5 + chanceAt(i + step * 9) * 0.4),
      bend: side * 0.26 * w,
      tones: 4,
    }
  })
  return [...climbing, ...tearing]
}

const flamePicture = (act: Act, flame: Flame, step: number, kind: number) => {
  const { w, h, look } = flame
  return act.picture(`fire-${w}-${h}-${step}-${kind}`, w, h, (_, pen) => {
    const licks = licksOf(flame, step, kind)
    look.tones.forEach(({ colour, wide, tall }, tone) => {
      for (const lick of licks) {
        // No longer than there is room over its foot, or the edge would cut it straight
        const long = Math.min(lick.long, lick.y) * tall
        if (tone < lick.tones) paintLick(pen, { ...lick, half: lick.half * wide, long }, colour)
      }
    })
  })
}

// As it burns after so many seconds, or so many times as fast
export const flameAt = (act: Act, flame: Flame, seconds: number, kind: number, pace = 1) =>
  flamePicture(act, flame, Math.floor(seconds * PACE * pace) % STEPS, kind)

export const flamePictures = (act: Act, flame: Flame, kinds = 1): Picture[] =>
  Array.from({ length: STEPS * kinds }, (_, i) =>
    flamePicture(act, flame, i % STEPS, Math.floor(i / STEPS))
  )

// What it throws up
export const goldSparks = (count: number): Recipe => ({
  count,
  colours: [GOLD, PALE, WHITE].map(tintOf),
  speed: [30, 150],
  life: [0.3, 0.8],
  size: [1.5, 0.5],
  gravity: 160,
  up: 90,
  glows: true,
})

import { FIRE, INK, STEEL } from '../../art/palette'
import { originIn, type Pen, type Picture } from '../../art/pictures'
import { along, clamp, farAlong, mix, offset, pointOf, type Point } from '../../iso'
import type { Act } from '../../rules/act'
import { beside, smooth, type Way } from '../trails'

// The air behind an end of his pole

// In each of its pictures: from share to share of the way, and how many pixels wide
const SMEARS = {
  steel: [
    [0, 0.33, 14],
    [0.02, 0.66, 16],
    [0.16, 0.83, 16],
    [0.42, 0.83, 13],
    [0.58, 0.83, 9],
    [0.7, 0.83, 5],
  ],
  fire: [
    [0, 0.25, 10],
    [0, 0.5, 10],
    [0.1, 0.75, 10],
    [0.35, 1, 10],
    [0.6, 1, 7],
    [0.8, 1, 4],
  ],
} as const
type Smeared = keyof typeof SMEARS
const TONES = { steel: ['#33415c', ...STEEL], fire: FIRE }
const AIR = { w: 144, h: 128, x: 72, y: 96 }
// Pixels from his foot up to his chest, and how finely a smear is painted along its way
const CHEST = 30
const PARTS = 160

// A smooth line past those points
function past(points: readonly Point[]): Way {
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)]
  return (share) => {
    const at = clamp(share, 0, 0.9999) * (points.length - 1)
    return { x: smooth(xs, at), y: smooth(ys, at) }
  }
}

// The fire is whitest at its outer edge and torn; the steel is a blur in streaks, lightest where the hammer is
function paintSmear(
  pen: Pen,
  kind: Smeared,
  way: Way,
  [from, to, wide]: readonly [number, number, number]
) {
  const isFire = kind === 'fire'
  for (let i = 0; i <= PARTS; i++) {
    const share = i / PARTS
    const at = mix(from, to, share)
    const [on, right] = [way(at), beside(way, at, 1)]
    const across = offset(on, right)
    const outward = farAlong({ x: 0, y: -CHEST }, on, across) > 0 ? 1 : -1
    const swell = isFire ? share ** 0.7 * Math.min(1, 0.4 + (1 - share) * 7) : 0.3 + 0.7 * share
    const width = wide * swell
    for (let inward = 0; inward <= width; inward += 0.5) {
      const spot = along(on, across, outward * (wide * 0.4 - inward))
      const [x, y] = [Math.round(AIR.x + spot.x), Math.round(AIR.y + spot.y)]
      const torn = (isFire ? x * 5 + y * 3 : Math.floor(inward / 2) * 3 + 1) % 7
      const isGone = torn > share * (isFire ? 15 : 8)
      if (isGone || (isFire && torn > 10.5 - (inward * 7) / width)) continue
      const tone = isFire
        ? 3 - (inward / width) * 4
        : share * 3.3 - 0.5 + ((x + y) % 2) * 0.35 + (inward < 1.5 ? 1 : 0)
      pen.fillStyle = TONES[kind][clamp(Math.ceil(tone), 0, 3)] ?? INK
      pen.fillRect(x, y, 1, 1)
    }
  }
}

// One for each of his, and two or three more in which it goes out; points: where that end is seen from his foot on its way
export const smearPictures = (
  act: Act,
  kind: Smeared,
  facing: number,
  points: readonly Point[]
): Picture[] =>
  SMEARS[kind].map((part, i) =>
    act.picture(`${kind}-${facing}-${i}`, AIR.w, AIR.h, (_, pen) =>
      paintSmear(pen, kind, past(points), part)
    )
  )

// It goes along with him, each picture for so many seconds
export function smear(act: Act, pictures: readonly Picture[], seconds: number, z: number) {
  const { boss, time: began } = act
  act.put('speck', {
    origin: originIn(AIR),
    layer: 'spark',
    isLit: false,
    z,
    each: (thing) => {
      const art = pictures[Math.floor((act.time - began) / seconds + 0.01)]
      if (!art) return true
      Object.assign(thing, { ...pointOf(boss), art })
    },
  })
}

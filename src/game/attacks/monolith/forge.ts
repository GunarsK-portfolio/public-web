import { scatterOf } from '../../art/bursts'
import { blueOf, coloursOf, FIRE, INK, redOf } from '../../art/palette'
import type { Picture } from '../../art/pictures'
import { stillOf } from '../../art/sheets'
import {
  along,
  clamp,
  distance,
  isAway,
  mix,
  partWay,
  stepAt,
  wayOf,
  type Place,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import type { Ground } from '../debris'
import { airPicture } from '../trails'
import { repaint, tipAt, TIPS, type Arm } from './golem'
import { toneOf } from './paving'

// What is seen of the three blows on one beat: the air behind an arm, one that glows like iron from the forge, and the pit it strikes into the floor

const ARM_STONE = ['#302d39', '#4f4b58', '#746f7a', '#a39da3'] as const
// From dull red to white hot, and in how many steps an arm gets there
const HEAT = coloursOf(['#5c160e', ...FIRE])
export const STEPS = 4

// The pictures of an arm that glows: raised, on its way, and in the stone
export const RAISED = 4
export const FALLING = 5
export const LANDED = 8
export type Hot = typeof RAISED | typeof FALLING | typeof LANDED
// How thick the arm is there, in pixels, and its bow from the shoulder over there to the tip
const BOWS: Record<Hot, { thick: number; from: Place; over: Place }> = {
  [RAISED]: { thick: 14, from: [-1.1, 1.1, 66], over: [-1.7, 1.3, 100] },
  [FALLING]: { thick: 13, from: [-0.35, 1.3, 66], over: [1.9, 1.8, 86] },
  [LANDED]: { thick: 8, from: [1.2, 0.9, 66], over: [1.65, 0.4, 24] },
}
const BOW_PARTS = 30
// Where its blade meets the floor: radians across from where it looks, and cells
export const GRIP = { across: 0.35, far: 1.35 }

type Bow = readonly [from: Place, over: Place, to: Place]
// What a blow leaves in the air. The point it lies towards, seen from before it and from behind, is never on its edge; its tones from the rim in, with tears
interface Trail {
  bowFor: (arm: Arm) => Bow
  ends: readonly [before: Place, behind: Place]
  tones: readonly (string | undefined)[]
}
export type Kind = 'sweep' | 'chop'
const TRAILS: Record<Kind, Trail> = {
  sweep: {
    bowFor: () => [
      [0, 2.7, 44],
      [2.9, 0.6, 30],
      [0.9, -1.7, 4],
    ],
    ends: [
      [1, -1, 66],
      [0.5, 1, 0],
    ],
    tones: [
      '#d8cfc4',
      ARM_STONE[3],
      ARM_STONE[3],
      ARM_STONE[2],
      ARM_STONE[2],
      ARM_STONE[1],
      undefined,
      ARM_STONE[1],
      undefined,
      ARM_STONE[0],
    ],
  },
  chop: {
    bowFor: (arm) => [
      TIPS[arm][RAISED],
      [3, 0.8, 86],
      [GRIP.far * Math.cos(GRIP.across), -GRIP.far * Math.sin(GRIP.across), 0],
    ],
    ends: [
      [-0.5, -1, 40],
      [-1, 1, 66],
    ],
    tones: [
      '#ffd890',
      FIRE[1],
      FIRE[1],
      '#c8451c',
      '#c8451c',
      '#8a2814',
      undefined,
      '#8a2814',
      undefined,
      '#5c160e',
    ],
  },
}
// What part of that way is seen as the blow comes, as it lands, and as it thins out
const SPANS = [
  [0, 0.55],
  [0.13, 1],
  [0.45, 1],
] as const
const TRAIL_PARTS = 24

// The pit and its cracks, and the fire in them: how thick and long each layer is and where its middle is, in cells
interface PitLayer {
  colour: string
  thick: number
  long: number
  middle: number
}
const PIT: Record<'cold' | 'hot', readonly PitLayer[]> = {
  cold: [
    { colour: ARM_STONE[1], thick: 0.24, long: 1, middle: 2.56 },
    { colour: INK, thick: 0.26, long: 1, middle: 2.5 },
  ],
  hot: [
    { colour: FIRE[0], thick: 0.18, long: 0.9, middle: 2.5 },
    { colour: FIRE[1], thick: 0.13, long: 0.7, middle: 2.5 },
    { colour: FIRE[3], thick: 0.1, long: 0.35, middle: 2.5 },
  ],
}
const PIT_CRACKS = 9
// The shards of the floor round it: pixels to the right and down, and their size. The first four stand behind the blade
interface Shard {
  x: number
  y: number
  w: number
  h: number
}
const BEFORE: readonly Shard[] = [
  { x: -15, y: 6, w: 14, h: 13 },
  { x: -2, y: 9, w: 23, h: 17 },
  { x: 12, y: 8, w: 11, h: 10 },
  { x: 21, y: 3, w: 16, h: 24 },
]
export const SHARDS: readonly Shard[] = [
  { x: -21, y: -4, w: 21, h: 46 },
  { x: -9, y: -11, w: 12, h: 20 },
  { x: 6, y: -13, w: 15, h: 27 },
  { x: 18, y: -7, w: 20, h: 34 },
  ...BEFORE,
]
// They outgrow its back where that hides the pit
export const TALL_SHARDS: readonly Shard[] = [
  { x: -29, y: -4, w: 25, h: 70 },
  { x: -10, y: -11, w: 20, h: 62 },
  { x: 9, y: -13, w: 22, h: 74 },
  { x: 27, y: -7, w: 25, h: 66 },
  ...BEFORE,
]
export const PIECE = { w: 15, h: 8 }

const scatter = scatterOf(91.7, 0, 43.3)

// So far along a bow, from 0 to 1
function placeOn([from, over, to]: Bow, share: number): Place {
  const mixed = (i: 0 | 1 | 2) =>
    from[i] * (1 - share) * (1 - 2 * share) +
    over[i] * 4 * share * (1 - share) +
    to[i] * share * (2 * share - 1)
  return [mixed(0), mixed(1), mixed(2)]
}
// Where a glowing arm is so far from its shoulder to its tip, in pixels from its feet
function onArm(direction: number, arm: Arm, picture: Hot, share: number) {
  const { from, over } = BOWS[picture]
  return tipAt(direction, arm, placeOn([from, over, TIPS[arm][picture]], share))
}
// The point its light comes from: raised, the arm ends in a hook, and that is under it
export const lightOn = (direction: number, arm: Arm, picture: Hot) =>
  onArm(direction, arm, picture, picture === RAISED ? 0.5 : 1)

// What glows of its body, painted over its own stone: the arm, and the fire in its chest. It heats from the shoulder on, and cools from there
export function heatPicture(act: Act, arm: Arm, picture: Hot, step: number): Picture {
  const { direction } = act.boss
  const still = stillOf('monolith', arm, direction, picture)
  return repaint(act, `heat-${arm}-${picture}-${step}`, [still], ([own]) => {
    const heat = step / STEPS
    const { thick } = BOWS[picture]
    const points = Array.from({ length: BOW_PARTS }, (_, n) =>
      onArm(direction, arm, picture, (n + 1) / BOW_PARTS)
    )
    const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)]
    const [left, right] = [Math.min(...xs) - thick, Math.max(...xs) + thick]
    const [top, bottom] = [Math.min(...ys) - thick, Math.max(...ys) + thick]
    // Its own body hides the arm when it bends away from us
    const isHidden = picture === LANDED && isAway(wayOf(direction))
    return (x, y, i) => {
      const colour = own?.[i]
      if (!colour) return 0
      let share = 0
      // Squared, and next to its thickness
      let far = 1
      if (!isHidden && x > left && x < right && y > top && y < bottom)
        for (const [n, point] of points.entries()) {
          const away = ((point.x - x) ** 2 + (point.y - y) ** 2) / thick ** 2
          if (away >= far) continue
          far = away
          share = (n + 1) / BOW_PARTS
        }
      const red = redOf(colour)
      const fire = red - blueOf(colour)
      let tone = fire > 84 ? fire / 30 - 3 * (1 - heat) : -1
      const warmth =
        picture === LANDED ? 1 - (1 - heat) * (1.2 - 0.7 * share) : clamp(2 * heat - share, 0, 1)
      if (share && warmth) {
        // By its own light and shade; dull at the shoulder, where it fades into the stone, and hottest at the tip
        const dull = Math.max(0, 0.4 - share) * (3 + 8 * far)
        const light = Math.min(1.8 + 5 * share, (red - 34) / 34)
        tone = light + 0.7 * share - 5 * (1 - warmth) - dull
      }
      return tone < 0 ? 0 : (HEAT[Math.min(4, Math.floor(tone))] ?? 0)
    }
  })
}
// The way of its blade through the air, in strands
export function trailPicture(act: Act, arm: Arm, direction: number, kind: Kind, part: number) {
  const { bowFor, ends, tones } = TRAILS[kind]
  const [from, to] = SPANS[part] ?? [0, 1]
  const middle = tipAt(direction, arm, ends[isAway(wayOf(direction)) ? 1 : 0])
  const bow = bowFor(arm)
  // So many strands in from its edge
  const at = (i: number, inwards: number) => {
    const edge = tipAt(direction, arm, placeOn(bow, mix(from, to, i / TRAIL_PARTS)))
    const wide = inwards * 3 * (i / TRAIL_PARTS) ** 0.8
    return partWay(edge, middle, Math.min(0.8, wide / (distance(edge, middle) || 1)))
  }
  const strips = tones.flatMap((colour, n) => {
    if (!colour) return []
    const first = Math.floor(n * 1.2 + 5 * scatter(n + 2))
    const places = Array.from({ length: Math.max(0, TRAIL_PARTS + 1 - first) }, (_, i) => {
      return [at(first + i, n), at(first + i, n + 1)] as const
    })
    return { colour, places }
  })
  return airPicture(act, `${kind}-${arm}-${direction}-${part}`, strips)
}

export const pitPicture = (act: Act, look: keyof typeof PIT, ground: Ground) =>
  act.floorPicture(`pit-${look}-${ground}`, 5, (pen) => {
    for (const { colour, thick, long, middle } of PIT[look]) {
      pen.fillStyle = look === 'hot' ? colour : toneOf(ground, colour)
      for (let i = 0; i < PIT_CRACKS; i++) {
        const size = 0.7 * long
        pen.fillRect(middle - size * scatter(i), middle - size * scatter(i + 40), size, size)
        const steps = (40 + 34 * scatter(i + 5)) * long
        let at: Point = { x: middle, y: middle }
        for (let n = 0; n < steps; n++) {
          // It runs straight, then turns sharply
          const bend = 1.9 * (scatter(9 * i + Math.floor(n / 9)) - 0.5)
          at = along(at, stepAt((i + 0.6 * scatter(i)) * 0.7 + bend), 0.04)
          const wide = thick * (1 - n / steps)
          pen.fillRect(at.x - wide / 2, at.y - wide / 2, wide, wide)
        }
      }
    }
  })

// A shard forced up and to the left, away from the pit on its right, whose fire lights the edge of one that stands
export function shardPicture(act: Act, shard: Pick<Shard, 'w' | 'h'>, ground: Ground) {
  const { w, h } = shard
  const isHot = shard !== PIECE
  return act.picture(`shard-${ground}-${w}-${h}`, w + 4, h + 4, (px) => {
    const tone = (i: 0 | 1 | 2 | 3) => toneOf(ground, ARM_STONE[i])
    const at = (x: number, y: number) => {
      const ragged = y % 1 && 4 * scatter(x + 9 * y + h) - 2
      return [2 + w * x + 3 * scatter(9 * x + y + w) - 1.5, 2 + h * y + ragged] as const
    }
    const face = [at(0, 0), at(0.16, 0.5), at(0.3, 0.66), at(0.34, 1), at(0.7, 1), at(0.5, 0.42)]
    const side = [at(0, 0), at(0.5, 0.42), at(0.7, 1), at(1, 1), at(0.84, 0.62), at(0.6, 0.3)]
    const shade = [at(0.6, 0.55), at(0.7, 1), at(1, 1), at(0.84, 0.62)]
    px.polygon(face, tone(2))
      .polygon(side, tone(1))
      .polygon(shade, tone(0))
      .line(...at(0, 0), ...at(0.16, 0.5), tone(3))
      .outline(INK)
    if (isHot)
      px.line(...at(0.86, 0.6), ...at(1, 0.96), FIRE[1]).line(
        ...at(0.6, 0.3),
        ...at(0.86, 0.6),
        FIRE[0]
      )
  })
}

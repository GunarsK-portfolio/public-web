import { FIRE, INK } from '../../art/palette'
import { boxAlong, boxAround, originIn, type Pen } from '../../art/pictures'
import { cornerOf } from '../../art/px'
import {
  along,
  asideOf,
  clamp,
  distance,
  offset,
  partWay,
  placeFrom,
  towards,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import { band, bent } from '../trails'
import type { Frame } from './shade'
import { raised, thrust, type Held } from './spear'

// The pictures of the stolen fires: on their way to the spear, on it, and as the ring it lets go

// Fire that has been through the spear, from its rim to its heart
export const HOLY = ['#8a5a1c', '#d9a43a', '#ffe08a', '#fff6d8', '#ffffff'] as const
// Its point in white heat, in gold, in red and cold: rim, dark side, bright side, and how thick the blade is
const HEATS = [
  { rim: '#c98f2e', side: '#ffe9a8', bright: '#ffffff', thick: 1 },
  { rim: '#b8522a', side: '#f2a03c', bright: '#ffd977', thick: 0.85 },
  { rim: '#3a1a18', side: '#7a2c1a', bright: '#b8522a', thick: 0.7 },
  { rim: '#22222e', side: '#59606e', bright: '#a9b0bd', thick: 0.6 },
] as const
export const [WHITE_HOT, GOLDEN, RED, COLD] = [0, 1, 2, 3] as const

// The three sizes of the flames of the ring, and their tongues: where each stands, how tall and how wide, in shares of that
const CRESTS = [
  {
    w: 40,
    h: 34,
    tongues: [
      [0.24, 0.8, 0.2],
      [0.52, 1, 0.24],
      [0.78, 0.6, 0.18],
    ],
  },
  {
    w: 50,
    h: 60,
    tongues: [
      [0.2, 0.42, 0.19],
      [0.46, 1, 0.25],
      [0.76, 0.6, 0.2],
    ],
  },
  {
    w: 60,
    h: 92,
    tongues: [
      [0.18, 0.3, 0.17],
      [0.4, 0.62, 0.22],
      [0.62, 1, 0.23],
      [0.84, 0.36, 0.16],
    ],
  },
] as const
export const CREST_STEPS = 4

// Which of the colours a tongue has there, or none; up: how far up the picture, from 0 to 1
function bandOf(
  [stands, tall, wide]: readonly [number, number, number],
  beat: number,
  x: number,
  y: number,
  isTorn: boolean
) {
  const up = y / (tall * (0.86 + 0.14 * Math.sin(beat)))
  const off = Math.abs(x - stands - 0.1 * up * up - 0.13 * up * Math.sin(up * 6 - beat))
  // Its tip tears off
  if (up > 1) return isTorn && Math.abs(up - 1.08) / 0.08 + off / 0.04 < 1 ? 1 : -1
  const belly = up < 0.3 ? 0.8 + 0.2 * Math.sin((up / 0.3) * 1.57) : ((1 - up) / 0.7) ** 1.25
  const out = off / (wide * belly * (1 + 0.22 * Math.sin(up * 13 - beat)))
  if (out > 1) return -1
  const edges = [0.95 - 0.25 * up, 0.86 - 0.55 * up, 0.66 - 0.75 * up, 0.42 - 0.9 * up]
  return edges.filter((edge) => out < edge).length
}

// A piece of the ring: tongues with round bellies that whip the more the higher they are
export function crestPicture(act: Act, size: number, step: number) {
  const { w, h, tongues } = CRESTS[size] ?? CRESTS[0]
  return act.picture(`crest-${size}-${step}`, w, h, (px) =>
    px.each((left, row) => {
      // Lower to both sides, as a part of a ring
      const top = row + Math.round(5 * ((left * 2) / w - 1) ** 2)
      if (top >= h) return undefined
      const [x, y] = [(left + 0.5) / w, 1.06 - (top + 0.5) / h]
      const bands = tongues.map((tongue, n) =>
        bandOf(tongue, step * 1.57 + n * 2.3, x, y, step % 2 > 0)
      )
      return HOLY[Math.max(...bands)]
    })
  )
}
export const crestPictures = (act: Act) =>
  CRESTS.flatMap((_, size) =>
    Array.from({ length: CREST_STEPS }, (_, step) => crestPicture(act, size, step))
  )

const HELD = { raised, thrust }
export type Hold = keyof typeof HELD
export const heldAt = (hold: Hold, direction: number): Held => HELD[hold](direction)

// The spear over its own picture: a blade that swells with its fire, on a shaft down to its hand. Only such a share of it is out
export function bladePicture(act: Act, hold: Hold, direction: number, heat: number, out = 1) {
  const { hand, tip } = heldAt(hold, direction)
  const box = boxAround([hand, tip], 9)
  const picture = act.pictureIn(`blade-${hold}-${direction}-${heat}-${out}`, box, (px, pen) => {
    const { rim, side, bright, thick } = HEATS[heat] ?? HEATS[0]
    const long = distance(hand, tip)
    const [end, wide] = [Math.min(30, long * 0.8), Math.min(6, long / 5) * thick]
    const way = towards(tip, hand)
    // From its point as far as that is out, and so far beside it
    const at = (far: number, off: number) =>
      cornerOf(placeFrom(tip, way, [long * (1 - out) + far, off]))
    const pixelOf = (far: number) => {
      const [x, y] = at(far, 0)
      return [Math.round(x), Math.round(y)] as const
    }
    const [top, foot] = [pixelOf(end - 2), pixelOf(long)]
    px.line(top[0] - 1, top[1] - 1, foot[0] - 1, foot[1] - 1, INK, 4)
      .line(...top, ...foot, '#3c3a44', 2)
      .line(...top, ...foot, '#7d8492')
      .polygon(
        [at(-3, 0), at(end * 0.32, wide), at(end, 1), at(end, -1), at(end * 0.32, -wide)],
        rim
      )
    for (const [half, colour] of [
      [1, side],
      [-1, bright],
    ] as const)
      px.polygon(
        [at(0, 0), at(end * 0.32, half * (wide - 1.5)), at(end * 0.9, half / 2), at(end * 0.32, 0)],
        colour
      )
    // What is not out yet is behind its shoulder
    if (out < 1) pen.clearRect(-box.x, Math.round(hand.y), box.w, box.h)
  })
  return { picture, origin: originIn(box) }
}

// The stroke of the spear from raised to thrust, bent outwards, thickest near its end
export function crescentPicture(act: Act, direction: number) {
  const [from, to] = [raised(direction).tip, thrust(direction).tip]
  const { x, y } = offset(from, to)
  const out = Math.sign(x * (from.y + to.y + 90) - y * (from.x + to.x))
  const over = along(partWay(from, to, 0.5), asideOf({ x, y }), out / 2)
  const way = bent(from, over, to)
  const box = boxAlong(way, 8)
  const picture = act.pictureIn(`crescent-${direction}`, box, (px) => {
    HOLY.slice(1).forEach((colour, i) => {
      const half = (share: number) => ((9 - 2.4 * i) * Math.sin(Math.PI * share ** 2)) / 2
      band(px, way, [0, 1], colour, (share) => [-half(share), half(share)])
    })
  })
  return { picture, origin: originIn(box) }
}

// The first light on the point
export const sparkPicture = (act: Act) =>
  act.picture('spark', 15, 15, (px) =>
    px.line(7, 0, 7, 14, '#a9b0bd').line(0, 7, 14, 7, '#a9b0bd').ellipse(7.5, 7.5, 3, 3, '#fff6d8')
  )

// A flame on its way: from where it burns, in pixels of the level, and so many to the side
export interface Stolen {
  root: Point
  bow: number
}
// Where it is so far on its way to that point
const onWay = ({ root, bow }: Stolen, to: Point, share: number): Point => {
  const arch = 4 * share * (1 - share)
  return along(partWay(root, to, share), { x: bow, y: -34 }, arch)
}

// All that the fires need on their way to the spear, wherever its point is meanwhile
export function frameOf(fires: readonly Stolen[], points: readonly Point[]): Frame {
  const places = fires.flatMap((fire) =>
    points.flatMap((point) => [0, 0.25, 0.5, 0.75, 1].map((share) => onWay(fire, point, share)))
  )
  const { x, y, w, h } = boxAround([...points, ...places], 26)
  // Even, or its middle would lie between two pixels
  return { left: -x, top: -y, w: w + (w % 2), h: h + (h % 2) }
}

// Ribbons that swell and lick, thick at the root; the first sets off at once, each other a little later
export function paintRibbons(
  pen: Pen,
  { left, top }: Frame,
  fires: readonly Stolen[],
  to: Point,
  since: number
) {
  // How far it has come, or its end, so many seconds after it began
  const gone = (seconds: number, takes: number) => clamp(seconds / takes, 0, 1)
  FIRE.forEach((colour, tone) => {
    pen.fillStyle = colour
    const thick = [1, 0.74, 0.48, 0.24][tone] ?? 1
    fires.forEach((fire, n) => {
      const head = gone(since - n * 0.06, 0.32) ** 1.4
      const tail = gone(since - n * 0.06 - 0.42, 0.36) ** 1.6
      const leans = Math.sign(fire.root.x - to.x) * 1.3
      for (let share = tail; share < head; share += 0.009) {
        const sway = Math.sin(share * 11 - since * 16 + n * 2) * 28 * share * (1 - share)
        const beat = Math.sin(share * 23 - since * 34 + n) * Math.sin(share * 9 + since * 11)
        const thin = Math.min(1, (share - tail) * 9 + 0.3)
        const swell = (14 - 8 * share) * (0.8 + 0.3 * beat)
        const size = Math.max(2, Math.round(swell * thick * thin))
        const at = onWay(fire, to, share)
        const x = Math.round(at.x + sway - left - size / 2)
        const y = Math.round(at.y + sway * 0.6 - top - size / 2)
        pen.fillRect(x, y + 1, size, Math.max(1, size - 2))
        if (size > 2) pen.fillRect(x + 1, y, size - 2, size)
        const high = Math.max(0, Math.sin(share * 61 - since * 29 + n) - 0.3) * size * 0.8
        for (let up = 1; up <= Math.round(high); up++)
          pen.fillRect(Math.trunc(x + size / 2 + leans * up), y - up, up < high / 2 ? 3 : 2, 1)
      }
    })
  })
}

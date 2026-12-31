import { greenOf, INK, redOf, STEEL } from '../../art/palette'
import { boxAround, originIn, type Picture } from '../../art/pictures'
import { fill, pixelsOf } from '../../art/px'
import { stillOf } from '../../art/sheets'
import {
  asideOf,
  clamp,
  distance,
  farAlong,
  mix,
  pixelsTo,
  placeRound,
  towards,
  wayOf,
  type Place,
} from '../../iso'
import type { Act } from '../../rules/act'
import { beside, sideNear, swungAt, type Swung, type Way } from '../trails'
import { bandOn, isBefore, partsOf, SHEET, type Cut } from './steel'

// His mace and his axe as he strikes with one after the other: where their heads are, the steel in his hands and the air they cut

// A strip across a cut, as from and to of its width; one that does not last is torn for longer
interface Band {
  from: number
  to: number
  tone: number
  lasts?: boolean
}

export interface Weapon {
  name: string
  animation: 'attack' | 'attack2'
  // The head in each picture of the swing, measured on his sheet, and the place that makes
  path: readonly Swung[]
  placeOf: (head: Swung) => Place
  // Where the cut runs, a little outside of that
  airOf: (head: Swung, direction: number) => Swung
  // The pictures between which the air is cut, one cut after another
  cuts: readonly (readonly [from: number, to: number])[]
  // Pixels a cut is thick, the share of that outside the way of the head, and what is left of it at the head itself
  thick: number
  outside: number
  end: number
  bands: readonly Band[]
  // Where he holds it
  grip: Place
  // Eighths he turns away to raise it, by the direction he looks in, so that his body never hides it, and the pictures it takes to come back from there
  coil: readonly number[]
  unwinds: number
}

export const MACE: Weapon = {
  name: 'mace',
  animation: 'attack',
  // How steep, and the cells to his right
  path: [
    [4, 0.9, 0],
    [4, 0.9, 0],
    [3.4, 0.9, 0],
    [2.8, 0.88, 0],
    [0, 1.53, 0],
    [-0.67, 1.69, 0],
    [-0.83, 1.71, 0],
    [-0.85, 1.7, 0],
  ],
  placeOf: ([steep, far, right]) => [
    Math.cos(steep) * far,
    right + 0.05 * Math.max(0, steep),
    40 + 19 * Math.sin(steep) * far,
  ],
  // Towards us it comes down aslant, or one would see only a line
  airOf: ([steep, far, right], direction) =>
    direction === 1 && steep > 0
      ? [0.62 * steep, far + 0.1 * steep, 0.3 * steep]
      : [steep, far + 0.25 * Math.max(0, Math.sin(steep)), right],
  cuts: [
    [3.1, 4],
    [3.5, 5],
  ],
  thick: 8,
  outside: 0.5,
  end: 1,
  bands: [
    { from: 0, to: 0.2, tone: 2, lasts: true },
    { from: 0.2, to: 0.42, tone: 1 },
    { from: 0.42, to: 0.6, tone: 1, lasts: true },
    { from: 0.6, to: 0.85, tone: 0 },
    { from: 0.85, to: 1, tone: 1, lasts: true },
  ],
  grip: [0, 0.2, 40],
  coil: [0, 1, 0, -1, -2, 0, 1, 0],
  unwinds: 0,
}

export const AXE: Weapon = {
  name: 'axe',
  animation: 'attack2',
  // How far round to his right, and the pixels up
  path: [
    [3.57, 1.1, 50],
    [2.39, 1.1, 50],
    [1.21, 1.1, 50],
    [0.96, 1.25, 46],
    [-0.27, 1.8, 43],
    [-1.41, 1.82, 44],
    [-1.18, 2, 25],
    [-0.97, 1.21, 6],
  ],
  placeOf: (head) => placeRound(...head),
  airOf: ([round, far, up]) => [round, Math.max(far, 1.55 + 0.25 * Math.cos(round)), up],
  cuts: [
    [2.2, 4],
    [3.4, 5],
    [5, 6],
  ],
  thick: 11,
  outside: 0.2,
  end: 0.4,
  bands: [
    { from: 0, to: 0.4, tone: 2, lasts: true },
    { from: 0.4, to: 0.7, tone: 1, lasts: true },
    { from: 0.7, to: 1, tone: 0 },
  ],
  grip: [0, 0, 42],
  coil: [0, 0, -1, -2, -3, 0, 0, 0],
  unwinds: 0.66,
}

// Shares of a cut: older than these it is dim, and torn, a strip that does not last more of it
const DIM = 13 / 24
const TORN = { lasting: 6 / 24, fading: 15 / 24 }
// What a cut loses of its thickness from one picture to the next, in pixels
const THINS = 2.5

// Of the pixels of the sheet: his hand and the head of the mace, right of his feet and up, by the picture and the direction it is turned to
type Hold = readonly [handX: number, handUp: number, headX: number, headUp: number]
const HOLDS: Partial<Record<number, Partial<Record<number, Hold>>>> = {
  // Raised
  3: { 0: [-8, 51, 9, 54], 2: [-11, 43, -17, 52], 7: [2, 54, 19, 48] },
  // As it lands
  4: {
    0: [-14, 33, -25, 28],
    1: [-8, 38, 1, 24],
    2: [11, 32, 23, 27],
    3: [18, 32, 34, 39],
    4: [16, 36, 24, 52],
    6: [-10, 45, -24, 52],
    7: [-16, 37, -35, 39],
  },
}

export const headOf = ({ path, placeOf }: Weapon, picture: number) =>
  placeOf(swungAt(path, picture))

// The mace, heavier than the sheet has it: a flanged iron head on its shaft, or only the edges that catch the light; none where he hides it
export function macePicture(act: Act, direction: number, picture: number, isEdge: boolean) {
  const hold = HOLDS[picture]?.[direction]
  if (!hold) return undefined
  const [handX, handUp, headX, headUp] = hold
  const [hand, head] = [
    { x: handX, y: -handUp },
    { x: headX, y: -headUp },
  ]
  const box = boxAround([hand, head], 10)
  const way = towards(hand, head)
  const aside = asideOf(way)
  // By how far along the shaft and across it: a round head cut into flanges, with a spike on top
  const partAt = (x: number, y: number) => {
    const long = farAlong(head, { x, y }, way)
    const across = Math.abs(farAlong(head, { x, y }, aside))
    if (long > 4 && long < 7.5 && across < 1) return 'flange'
    if (Math.abs(long) > 4.6 || across > 5.4 - 0.12 * long * long) return undefined
    return across > 1.2 && across < 2.6 && Math.abs(long) < 3.6 ? 'gap' : 'flange'
  }
  const toneAt = (x: number, y: number) => {
    const part = partAt(x, y)
    const isRim = part && !partAt(x - 1, y - 1)
    if (isEdge) return isRim ? STEEL[3] : undefined
    const around = [partAt(x - 1, y), partAt(x + 1, y), partAt(x, y - 1), partAt(x, y + 1)]
    if (part !== 'flange') return part || around.some(Boolean) ? INK : undefined
    if (isRim) return STEEL[2]
    return x + y > head.x + head.y + 3 ? STEEL[0] : STEEL[1]
  }
  const key = `mace-${direction}-${picture}-${isEdge ? 'edge' : 'iron'}`
  const art = act.pictureIn(key, box, (px) => {
    const shaft = [hand.x, hand.y, head.x, head.y] as const
    if (!isEdge)
      px.line(hand.x - 1, hand.y - 1, head.x - 1, head.y - 1, INK, 4).line(...shaft, STEEL[0], 2)
    px.line(...shaft, isEdge ? STEEL[2] : STEEL[1])
    for (let y = head.y - 9; y <= head.y + 9; y++)
      for (let x = head.x - 9; x <= head.x + 9; x++) {
        const tone = toneAt(x, y)
        if (tone) px.dots(x, y, ['#'], tone)
      }
  })
  return { art, origin: originIn(box) }
}

// The steel of the axe's head alone, cut out of his own picture: pale, with a white edge where the light falls
export function axePicture(act: Act, direction: number, picture: number) {
  const head = pixelsTo(direction, headOf(AXE, picture))
  const box = boxAround([head], 11)
  const art = act.picture(`axe-${direction}-${picture}`, box.w, box.h, (px, _, copy) => {
    const still = copy(stillOf('reviewer', 'attack2', direction, picture))
    const his = pixelsOf(still, SHEET.x - box.x, SHEET.y - box.y, box.w, box.h)
    const isSteel = (column: number, row: number) => {
      const pixel = his[row * box.w + column] ?? 0
      const isGrey = redOf(pixel) >= 60 && Math.abs(redOf(pixel) - greenOf(pixel)) < 20
      const at = { x: column - box.x, y: row - box.y }
      // The robe has the same greys, so what lies before his body is left out
      const robe = at.y > -42 ? 18 : at.y > -55 ? 7 : 0
      return isGrey && distance(at, head) < 10 && Math.abs(at.x) >= robe
    }
    px.each((x, y) => (isSteel(x, y) ? STEEL[isSteel(x, y - 1) ? 2 : 3] : undefined))
  })
  return { art, origin: originIn(box) }
}

// The half of one of its cuts before him or behind him: bright at its outer edge, thin and torn at its old end
export function cutPicture(
  act: Act,
  weapon: Weapon,
  direction: number,
  stage: number,
  isFront: boolean
): Picture | undefined {
  const { name, path, cuts, unwinds, coil, grip, airOf, placeOf } = weapon
  const { thick, outside, end, bands } = weapon
  const span = cuts[stage]
  if (!span) return undefined
  // The first begins where he had it raised
  const from = span[0] + (stage ? 0 : unwinds * (coil[direction] ?? 0))
  const headAt = (share: number) =>
    placeOf(airOf(swungAt(path, mix(from, span[1], share)), direction))
  const way: Way = (share) => pixelsTo(direction, headAt(clamp(share, 0, 1)))
  const cut: Cut = { way, isNear: (share) => isBefore(wayOf(direction), headAt(share)) }
  const key = `cut-${name}-${direction}-${stage}-${isFront ? 'front' : 'back'}`
  return act.pictureIn(key, SHEET, (px, pen) => {
    const outwards = -sideNear(way, 2 / 3, pixelsTo(direction, grip))
    // So much of its width from its outer edge
    const at = (share: number, width: number) => {
      const swells = share < 0.8 ? (share / 0.8) ** 0.9 : 1 - (1 - end) * (share - 0.8) * 5
      return outwards * (thick - stage * THINS) * swells * (outside - width)
    }
    const paint = (isTorn: boolean) => {
      for (const { from: outer, to: inner, tone, lasts } of bands) {
        const torn = lasts ? TORN.lasting : TORN.fading
        const [begins, ends] = isTorn ? [0, torn] : [torn, 1]
        const sides = (share: number) => [at(share, outer), at(share, inner)] as const
        const old = partsOf(cut, isFront, begins, Math.min(ends, DIM))
        const fresh = partsOf(cut, isFront, Math.max(begins, DIM), ends)
        bandOn(px, cut, old, STEEL[Math.max(0, tone - 1)] ?? STEEL[0], sides)
        bandOn(px, cut, fresh, STEEL[tone] ?? STEEL[0], sides)
      }
    }
    // Of what is torn only every second pixel stays
    paint(true)
    const torn = pixelsOf(pen, 0, 0, SHEET.w, SHEET.h)
    fill(pen, SHEET.w, SHEET.h, (x, y, i) => ((x + y) % 2 ? 0 : (torn[i] ?? 0)))
    paint(false)
    for (const part of partsOf(cut, isFront, TORN.lasting)) {
      const [a, b] = part.map((share) => beside(way, share, at(share, 0)))
      if (a && b) px.line(a.x, a.y, b.x, b.y, part[0] < 11 / 24 ? STEEL[2] : STEEL[3])
    }
  })
}

import { within } from '../../art/bursts'
import { INK } from '../../art/palette'
import type { Picture } from '../../art/pictures'
import { fill, type Px } from '../../art/px'
import { clamp, TURN } from '../../iso'
import type { Act } from '../../rules/act'
import { HALF, type Chasm } from './chasm'
import { BLAZING } from './molten'
import { rubbleOf, type Rubble } from './paving'

// What comes out of the torn floor: tongues of fire, and the broken paving round a blade

// Of each kind of tongue the width of its picture and its own, its height, how many ridges it has, and how far it sways
const FLAMES = [
  { w: 30, own: 18, h: 62, ridges: 0, sway: 0.45 },
  { w: 34, own: 30, h: 58, ridges: 13, sway: 0.08 },
  { w: 52, own: 46, h: 38, ridges: 21, sway: 0.08 },
  { w: 34, own: 22, h: 34, ridges: 8, sway: 0.3 },
] as const
type Kind = 0 | 1 | 2 | 3
const KINDS: readonly Kind[] = [0, 1, 2, 3]
// The kinds that take turns; where the pit runs up or down the screen, tall ones would hide it
export const BROADSIDE: readonly Kind[] = [0, 1, 2]
export const STEEP: readonly Kind[] = [2, 3]
const LOW: Kind = 3
const FLICKERS = 8
const highOf = (kind: Kind) => FLAMES[kind].h
// The heat from which each of the colours of a flame is seen
const HOT = [0, 0.07, 0.2, 0.38, 0.62]

function flamePicture(act: Act, kind: Kind, step: number): Picture {
  const { w, own, h, ridges, sway } = FLAMES[kind]
  const phase = (step * TURN) / FLICKERS
  return act.picture(`flame-${kind}-${step}`, w, h, (_, pen) =>
    fill(pen, w, h, (column, row) => {
      const x = (column + 0.5 - w / 2) / own + 0.5
      const up = 1 - row / h
      const aside = 2 * x - 1 + sway * Math.sin(up * 6 - phase) * Math.min(1, up * 2)
      const bent = 1.5 * Math.sin(up * 7 - phase) + 0.5 * Math.sin(up * 15 - phase * 2)
      const ridge = ridges ? 0.5 + 0.5 * Math.sin(x * ridges - 0.4 + bent) : 0.7
      const broad = Math.max(0, 1 - aside ** 2) ** 0.6
      const lively = 0.8 + 0.2 * Math.sin(phase + x * 7)
      const foot = Math.max(0, 0.16 - up) * (2.5 + 9 * aside ** 2)
      const hot = broad * (0.45 + 0.75 * ridge * lively) - up * 0.98 - 0.04 - foot
      return BLAZING[HOT.filter((least) => hot > least).length - 1] ?? 0
    })
  )
}

export const flamePictures = (act: Act) =>
  KINDS.flatMap((kind) => Array.from({ length: FLICKERS }, (_, i) => flamePicture(act, kind, i)))

// Where one is: so far along the pit and aside; seconds it stands at its height; low: the share of that at which it licks on
interface Tongue {
  s: number
  off?: number
  stay?: number
  low?: number
}
// It shoots up as the ground parts there, then falls
export function burnAt(act: Act, chasm: Chasm, kind: Kind, tongue: Tongue) {
  const { s, off = within([-0.3, 0.3]), stay = within([0.12, 0.4]), low = 0 } = tongue
  const { down, long, way } = chasm
  const tall = highOf(kind)
  const falls = within([2.6, 4])
  const phase = within([0, 8])
  // Above the nearer edge and the nearer end
  const ahead = way.x + way.y || 0.01
  const edge = (HALF - off * Math.sign(down)) / Math.abs(down)
  const end = (ahead > 0 ? long - s : s) / Math.abs(ahead)
  const foot = clamp(16 * Math.min(edge, end) - 6, 0, chasm.depthOf() - 2)
  act.put(flamePicture(act, kind, 0), {
    ...chasm.placeAt(s, off),
    height: -foot,
    isLit: false,
    sunk: tall,
    isMirrored: Math.random() < 0.5,
    each: (flame) => {
      const time = chasm.tornFor(s) - 0.02
      const shot = time < stay ? clamp(time * 14, 0, 1) : 1 - (time - stay) * falls
      const licks = low * chasm.openAt(s) * (1 + 0.5 * Math.sin(time * 5 + phase))
      const height = tall * Math.max(shot, licks)
      const shown = height < highOf(LOW) ? LOW : kind
      const step = Math.floor(chasm.time * 14 + phase) % FLICKERS
      flame.art = flamePicture(act, shown, step)
      flame.sunk = clamp(highOf(shown) - height, 0.1, highOf(shown))
      return time > stay && (height <= 0 || chasm.openAt(s) < 0.3)
    },
  })
}

const pebble = (px: Px, x: number, y: number, { dark, light, edge }: Rubble) =>
  px
    .dots(x, y, ['.###', '#####', '.####'], dark)
    .dots(x, y, ['.###', '####'], light)
    .dots(x, y, ['.##'], edge)

export const chipPicture = (act: Act, tile: number) =>
  act.picture(`chip-${tile}`, 5, 3, (px, _, copy) => {
    pebble(px, 0, 0, rubbleOf(copy, tile))
  })

// The floor heaved up around a blade: the size of its picture, and the row where the blade goes in
export const HEAP = { w: 48, h: 32, y: 21 }
interface Shard {
  // Of its foot in the picture, from the middle and down
  x: number
  y: number
  w: number
  h: number
  lean: number
}
interface Heap {
  behind: readonly Shard[]
  before: readonly Shard[]
}
// Round each of the two blades, behind it and before it
const HEAPS: readonly [Heap, Heap] = [
  {
    behind: [
      { x: -8, y: 18, w: 9, h: 13, lean: -4 },
      { x: 5, y: 17, w: 11, h: 16, lean: 4 },
    ],
    before: [
      { x: -14, y: 21, w: 9, h: 8, lean: -6 },
      { x: 14, y: 22, w: 9, h: 11, lean: 6 },
      { x: -5, y: 25, w: 13, h: 9, lean: -3 },
      { x: 6, y: 26, w: 10, h: 7, lean: 2 },
    ],
  },
  {
    behind: [
      { x: -3, y: 17, w: 12, h: 15, lean: -6 },
      { x: 9, y: 18, w: 8, h: 9, lean: 4 },
    ],
    before: [
      { x: 16, y: 22, w: 8, h: 6, lean: 5 },
      { x: -13, y: 22, w: 10, h: 12, lean: -7 },
      { x: 5, y: 25, w: 14, h: 10, lean: 3 },
      { x: -6, y: 27, w: 9, h: 6, lean: -2 },
    ],
  },
]

// Broken paving, blunt and three pixels thick, higher on the outside
export const heapPicture = (act: Act, tile: number, blade: 0 | 1, place: keyof Heap): Picture =>
  act.picture(`heap-${tile}-${blade}-${place}`, HEAP.w, HEAP.h, (px, _, copy) => {
    const tones = rubbleOf(copy, tile)
    const middle = HEAP.w / 2
    const isBefore = place === 'before'
    // Behind the blade the gap that it has made
    px.ellipse(middle, HEAP.y + (isBefore ? 2 : -2), 13, 4.5, isBefore ? tones.dark : INK)
    for (const { x, y, w, h, lean } of HEAPS[blade][place]) {
      const [left, right] = lean < 0 ? [h, h * 0.65] : [h * 0.65, h]
      const foot = { x: middle + x, y: y + 1 }
      // So many pixels larger all round, and off to the right by its thickness
      const face = (by: number, off = 0) => {
        const corner = (dx: number, dy: number) =>
          [foot.x + dx + 3 * off, foot.y + dy + off] as const
        return [
          corner(-w / 2 - by, by),
          corner(lean - w * 0.35 - by, -left - by),
          corner(lean + w * 0.35 + by, -right - by),
          corner(w / 2 + by, by),
        ] as const
      }
      px.polygon(face(1), INK)
        .polygon(face(1, 1), INK)
        .polygon(face(0, 1), tones.dark)
        .polygon(face(0), tones.light)
      const [low, high, end] = face(0)
      px.line(...low, ...high, tones.edge).line(...high, ...end, tones.edge)
    }
    if (!isBefore) return
    pebble(px, 3, 24, tones)
    pebble(px, 42, 28, tones)
    pebble(px, blade ? 30 : 21, 29, tones)
  })

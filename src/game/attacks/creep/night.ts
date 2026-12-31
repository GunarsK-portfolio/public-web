import { oneOf, within } from '../../art/bursts'
import { BLAZE, BLOOD, blueOf, coloursOf, greenOf, packed, redOf } from '../../art/palette'
import type { Picture, Still } from '../../art/pictures'
import { fill, pixelsOf } from '../../art/px'
import {
  along,
  angleAlong,
  asideOf,
  clamp,
  lengthOf,
  paintedWay,
  placeFrom,
  pointOf,
  seenAngle,
  sideOf,
  stepAt,
  toScreen,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import { GORE, WAYS } from './body'

// How the dark shows it, and what its claws leave burning

// What the dark leaves of it: its far and its lit edges, and whether its own flesh is seen between them
export interface Rim {
  name: string
  edges: readonly [far: string, lit: string]
  isFlesh?: boolean
}
export const EMBER: Rim = { name: 'ember', edges: ['#8a2418', '#ff7a30'] }
// As it stops, and as it tears him: pale bone between wings of blood
export const GOLD: Rim = { name: 'gold', edges: ['#d08a2c', '#ffe08a'] }
export const FLESH: Rim = { ...GOLD, name: 'flesh', isFlesh: true }
// The tones of its body, from dark to light
const DULL = ['#12070c', '#280c10', '#451316', '#6e1d1a']

// The core and the edge of a gash as it cools, and the seconds until each next heat
const HEATS = [
  [BLAZE[4], '#ffb347'],
  [BLAZE[3], BLAZE[2]],
  [BLAZE[2], BLAZE[1]],
  ['#8a2418', BLAZE[0]],
  ['#0c0712', '#1a1016'],
] as const
const COOLS = [0.06, 0.15, 0.35, 0.7]
// From this heat on it glows no more
const DIM = 3
// The three gashes side by side: which, how many cells later it begins and earlier it ends, and its width in pixels
const GASHES = [
  [-1, 0.5, 3.3],
  [0, 0, 4.8],
  [1, 0.25, 3.6],
] as const
// Cells of floor that one piece of them takes up, and the squares it is painted with
export const PIECE = 0.5
const SQUARES = 16
// The cuts in him, from the outside in: how many pixels wide, and the colour
const FRESH_CUTS = [
  [4, BLAZE[1]],
  [3, HEATS[0][1]],
  [2, HEATS[0][0]],
] as const
const CUTS = [[2, BLAZE[1]]] as const

// It as the dark shows it: horns and wings edged in light, the body a dull red, or its own flesh
export function rimPicture(act: Act, still: Still, { name, edges, isFlesh }: Rim): Picture {
  const { fw, fh } = still.sheet.meta
  return act.picture(`rim-${name}-${still.frame}`, fw, fh, (_, pen, copy) => {
    const pixels = pixelsOf(copy(still), 0, 0, fw, fh)
    const tones = coloursOf([...DULL, ...edges])
    const isBare = (x: number, y: number) => !pixels[y * fw + x]
    // Not in a gap between its arms and its sides, which would look like hands on its hips
    const isEdge = (x: number, y: number, dx: number, dy: number) =>
      isBare(x + dx, y + dy) && isBare(x + 9 * dx, y + 9 * dy)
    const isLit = (x: number, y: number) => isEdge(x, y, -1, 0) || isEdge(x, y, 0, -1)
    // Two pixels wide, or it would break into dots once it is turned
    const isFar = (x: number, y: number) =>
      isEdge(x, y, 1, 0) || isEdge(x, y, 0, 1) || isLit(x - 1, y) || isLit(x, y - 1)
    const isNear = (x: number, y: number) =>
      isBare(x - 2, y) || isBare(x, y - 2) || isBare(x - 3, y) || isBare(x, y - 3)
    const toneOf = (x: number, y: number, light: number) => {
      if (isLit(x, y)) return 5
      if (isFar(x, y)) return 4
      const steps = Number(light > 190) + Number(light > 330) + Number(light > 480)
      return Math.min(3, steps + Number(isNear(x, y)))
    }
    fill(pen, fw, fh, (x, y, i) => {
      const pixel = pixels[i]
      if (!pixel || Math.min(x, y) < 3 || x > fw - 2 || y > fh - 2) return 0
      const [red, green, blue] = [redOf(pixel), greenOf(pixel), blueOf(pixel)]
      const tone = toneOf(x, y, red + green + blue)
      if (!isFlesh || tone > 3) return tones[tone] ?? 0
      // Its wings a deep red, all else as it is
      const isWing = red > 1.35 * blue && red > green
      return isWing ? packed(red * 0.62, green * 0.34, blue * 0.34) : packed(red, green, blue)
    })
  })
}

// One piece of three gashes torn that way, so many pieces in all: they spread as they run, and begin and end in points
function gashPicture(act: Act, way: Point, piece: number, pieces: number, heat: number): Picture {
  const { number, step } = paintedWay(WAYS, way)
  // Cells that a pixel across them is: from the side the floor is seen so flat that they would run into one another
  const pixel = 1 / lengthOf(toScreen(asideOf(step)))
  const long = pieces * PIECE
  return act.floorPicture(`gash-${number}-${piece}-${pieces}-${heat}`, 2, (pen) => {
    const [core, edge] = HEATS[heat] ?? HEATS[0]
    for (const [side, late, wide] of GASHES)
      for (const [share, colour, slide] of [
        [1, '#6d6874', pixel * 0.8],
        [1, edge, 0],
        [0.45, core, 0],
      ] as const) {
        pen.fillStyle = colour
        for (let i = 0; i <= SQUARES; i++) {
          const far = (piece + i / SQUARES) * PIECE
          const point = clamp(Math.min(far - late, (long - late - far) * 0.7) / 0.8, 0, 1)
          const size = share * wide * pixel * point * (0.85 + 0.25 * Math.sin(far * 9 + side * 20))
          const spread = side * pixel * (5.5 + (3.5 * far) / long)
          const aside = spread + 0.03 * Math.sin(far * 6 + side * 3)
          const on = (i / SQUARES - 0.5) * PIECE
          const corner = 1 + slide - size / 2
          const { x, y } = placeFrom({ x: corner, y: corner }, step, [on, aside])
          pen.fillRect(x, y, size, size)
        }
      }
  })
}

// Torn white hot; it glows over the dark until it has cooled
export function layGash(act: Act, at: Point, way: Point, piece: number, pieces: number) {
  const lookAt = (age: number) => {
    const heat = COOLS.filter((time) => age > time).length
    return { art: gashPicture(act, way, piece, pieces, heat), isBright: heat < DIM }
  }
  const { art, isBright } = lookAt(0)
  act.lay(art, {
    ...at,
    isBright,
    life: 5,
    fade: 0.8,
    each: (gash) => void Object.assign(gash, lookAt(gash.age)),
  })
}

// Three curved cuts side by side, as its claws leave them in him: burning, and the next moment a red line each
function cutsPicture(act: Act, isFresh: boolean): Picture {
  return act.picture(isFresh ? 'cuts-fresh' : 'cuts', 60, 60, (_, pen) => {
    for (const [wide, colour] of isFresh ? FRESH_CUTS : CUTS) {
      pen.fillStyle = colour
      for (const cut of [-1, 0, 1])
        for (let share = -1; share <= 1; share += 0.02) {
          const size = Math.round(wide * (1 - share * share) ** 0.7 - (4 - wide) * 0.2)
          const x = 30 + share * 18 - cut * 5
          const y = 27 + share * 11 + share * share * 7 + cut * 8
          pen.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size)
        }
    }
  })
}

export function putCuts(act: Act, way: Point) {
  const side = sideOf(way)
  act.put(cutsPicture(act, true), {
    ...pointOf(act.hero),
    height: 22,
    origin: [0.5, 0.5],
    isMirrored: side < 0,
    turn: side * 0.4 * (way.x + way.y),
    layer: 'spark',
    isLit: false,
    life: 0.14,
    each: (cuts) => void (cuts.art = cutsPicture(act, cuts.age < 0.06)),
  })
}

const dropPicture = (act: Act) =>
  act.picture('drop', 9, 2, (px) => px.dots(0, 0, ['...######', '#######..'], '#ffffff'))

// His blood, dragged out of him along its way
export function spill(act: Act, way: Point) {
  for (let i = 0; i < 16; i++) {
    const [speed, rise] = [within([3, 11]), within([0, 70])]
    const step = stepAt(angleAlong(way) + within([-0.5, 0.5]))
    act.put(dropPicture(act), {
      ...along(act.hero, way, within([0.4, 2])),
      height: within([6, 38]),
      vx: step.x * speed,
      vy: step.y * speed,
      rise,
      gravity: 300,
      turn: seenAngle(step, speed, rise),
      sx: within([0.5, 1.2]),
      fill: oneOf([GORE[1], GORE[2], BLOOD[0]]),
      layer: 'spark',
      life: within([0.2, 0.4]),
    })
  }
}

// All that its claws will show along that line, the hottest first
export const woundPictures = (act: Act, way: Point, pieces: number): Picture[] => [
  ...HEATS.flatMap((_, heat) =>
    Array.from({ length: pieces }, (_, piece) => gashPicture(act, way, piece, pieces, heat))
  ),
  cutsPicture(act, true),
  cutsPicture(act, false),
  dropPicture(act),
]

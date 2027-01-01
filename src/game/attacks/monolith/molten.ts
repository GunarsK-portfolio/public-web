import { scatterOf } from '../../art/bursts'
import {
  BLAZE,
  blueOf,
  colourOf,
  coloursOf,
  FIRE,
  greenOf,
  INK,
  packed,
  redOf,
  shaded,
} from '../../art/palette'
import type { Picture } from '../../art/pictures'
import { fill, pixelsOf } from '../../art/px'
import { stillOf, TILE } from '../../art/sheets'
import {
  CELL_HIGH,
  clamp,
  DEGREE,
  EIGHTH,
  HALF_H,
  HALF_W,
  mix,
  stepAt,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import { onLand } from '../debris'
import { SHEET } from './golem'
import { tilePixels, toneOf, type Paving } from './paving'

// What is seen of the golem's way under the floor: the paving with light in its cracks and its loose slabs, the pits, and its body over the fire

const INKY = colourOf(INK)
export const BLAZING = coloursOf(BLAZE)
// The red crust over the fire
const CRUST = '#8a2412'

// By such a share greyer
const faded = (colour: number, share: number) => {
  const [red, green, blue] = [redOf(colour), greenOf(colour), blueOf(colour)]
  const mean = (red + green + blue) / 3
  return packed(mix(red, mean, share), mix(green, mean, share), mix(blue, mean, share))
}

const grain = scatterOf(12.9, 78.2, 43758)

// Stone is broken into plates half a cell wide, which come again every four cells: the middle of each in its own square
const PLATES = 8
const platesFrom = (dx: number, dy: number) =>
  Array.from({ length: PLATES ** 2 }, (_, k) => {
    return 0.1 + grain((k % PLATES) + dx, Math.floor(k / PLATES) + dy) * 0.8
  })
const PLATES_X = platesFrom(0, 3)
const PLATES_Y = platesFrom(9, 0)
// How much further the second nearest is than the nearest, in cells: near 0 is a crack between two
function gapAt(x: number, y: number) {
  let near = Infinity
  let next = Infinity
  for (let j = Math.floor(y * 2) - 1, down = 0; down < 3; down++, j++)
    for (let i = Math.floor(x * 2) - 1, across = 0; across < 3; across++, i++) {
      const plate = (i & (PLATES - 1)) + PLATES * (j & (PLATES - 1))
      const far = Math.hypot(
        x - (i + (PLATES_X[plate] ?? 0)) / 2,
        y - (j + (PLATES_Y[plate] ?? 0)) / 2
      )
      if (far < near) {
        next = near
        near = far
      } else if (far < next) next = far
    }
  return next - near
}

// The pixels of a cell in which a crack runs, worked out once for each place in the pattern
const known = new Map<string, boolean[]>()
function cracksOf({ x, y }: Paving) {
  const cracks =
    known.get(`${x},${y}`) ??
    Array.from({ length: TILE.w * TILE.h }, (_, i) => {
      const down = (Math.floor(i / TILE.w) + 0.5) / TILE.h
      const across = (i % TILE.w) / TILE.w - 0.48
      return gapAt(x + down + across, y + down - across) < 0.055
    })
  known.set(`${x},${y}`, cracks)
  return cracks
}

// The cracks of a cell, black for heat 0 or with light in them, from a dull red, 1, to white, 5
export function crackPicture(act: Act, paving: Paving, heat: number): Picture {
  const { frame, x, y } = paving
  const { w, h } = TILE
  return act.picture(`cracks-${frame}-${x}-${y}-${heat}`, w, h, (_, pen, copy) => {
    const [floor, cracks] = [tilePixels(copy, frame), cracksOf(paving)]
    const edge = heat > 1 ? colourOf(BLAZE[heat - 2] ?? INK, 170) : 0
    const core = BLAZING[heat - 1] ?? INKY
    const isBeside = (i: number) => cracks[i - 1] || cracks[i + 1] || cracks[i - w] || cracks[i + w]
    fill(pen, w, h, (_x, _y, i) => {
      if (!floor[i]) return 0
      if (cracks[i]) return core
      return isBeside(i) ? edge : 0
    })
  })
}

// Of a slab: its side and its thickness in cells, in how many layers it is painted, the upper edge of its side and that side, and its picture in pixels
const SIDE = 0.85
const THICK = 0.3
const LAYERS = 5
const EDGES = ['#575763', '#3d3639'] as const
const SLAB = 38
// Fire on its lower edge only
export const RIM_LIT = 6

// One of that floor, a corner lost, that leans so many degrees round one of eight axes, with light in its cracks as above
export function slabPicture(act: Act, paving: Paving, axis: number, degrees: number, heat = 0) {
  const { frame, ground, x: paveX, y: paveY } = paving
  // Without light in them its cracks are not seen
  const name = heat ? `${frame}-${paveX}-${paveY}` : frame
  return act.picture(`slab-${name}-${axis}-${degrees}-${heat}`, SLAB, SLAB, (px, pen, copy) => {
    const { x: kx, y: ky } = stepAt(axis * EIGHTH)
    const { x: cos, y: sin } = stepAt(degrees * DEGREE)
    // Pixels to the right and down along such an edge of it, once it leans
    const leant = (x: number, y: number, z: number): Point => {
      const along = (kx * x + ky * y) * (1 - cos)
      const [tx, ty] = [x * cos + ky * z * sin + kx * along, y * cos - kx * z * sin + ky * along]
      const tz = z * cos + (kx * y - ky * x) * sin
      return { x: (tx - ty) * HALF_W * SIDE, y: ((tx + ty) * HALF_H - tz * CELL_HIGH) * SIDE }
    }
    const [byP, byQ, byZ] = [leant(0.94, 0, 0), leant(0, 0.94, 0), leant(0, 0, THICK)]
    const isFaceUp = byP.x * byQ.y > byP.y * byQ.x
    const light = clamp(0.4 - ((isFaceUp ? 1 : -1) * (byZ.x + byZ.y)) / SIDE / 6, 0.6, 1.6)
    const [rim = 0, deep = 0] = coloursOf(EDGES.map((stone) => toneOf(ground, stone)))
    // Stone is greyer where it broke
    const fade = ground === 'stone' ? 0.6 : 0
    const floor = tilePixels(copy, frame)
    const glow = heat && heat < RIM_LIT ? BLAZING[heat - 1] : undefined
    const cracks = glow ? cracksOf(paving) : []
    const topAt = (i: number) => {
      if (!isFaceUp) return deep
      return glow && cracks[i] ? glow : shaded(faded(floor[i] ?? 0, fade), light)
    }
    const pixels = new Uint32Array(SLAB * SLAB)
    for (let layer = 0; layer <= LAYERS; layer++) {
      const z = (isFaceUp ? layer : LAYERS - layer) / LAYERS - 1
      const edge = layer < LAYERS - 1 ? deep : rim
      for (let p = 0.01; p < 1; p += 0.028)
        for (let q = 0.01; q < 1; q += 0.028) {
          if ((frame & 1 ? p : 1 - p) + q * 1.3 < 0.42) continue
          const x = Math.floor(SLAB / 2 + (p - 0.5) * byP.x + (q - 0.5) * byQ.x + z * byZ.x)
          const y = Math.floor(SLAB / 2 + (p - 0.5) * byP.y + (q - 0.5) * byQ.y + z * byZ.y)
          const at = Math.floor((p + q) * 7.95) * TILE.w + Math.floor(HALF_W + (p - q) * 15.9)
          pixels[y * SLAB + x] = layer === LAYERS ? topAt(at) : edge
        }
    }
    const isLitBelow = (i: number) => heat === RIM_LIT && pixels[i] && !pixels[i + SLAB]
    const fire = colourOf(FIRE[1])
    fill(pen, SLAB, SLAB, (_x, _y, i) => (isLitBelow(i) ? fire : (pixels[i] ?? 0)))
    px.outline(INK)
  })
}

// Half the width and height of a pit in pixels, and its picture; reach: cells from its middle to the end of its dark rim
const PIT = { x: 32, y: 16, w: 96, h: 60, reach: 2.1 }
// White hot, under a breaking crust, that crust closed but for some cracks, and cold: the tones of the crust and of the torn far wall
const PITS = [
  { crust: FIRE[1], wall: FIRE[0], gap: 0 },
  { crust: CRUST, wall: '#7a2614', gap: 2.6 },
  { crust: '#3a1a1c', wall: '#3a2226', gap: 1.1 },
  { crust: '#1d141c', wall: '#2a2028', gap: 0.3 },
] as const
export const COLD = PITS.length - 1

// How far out of the middle of a pit, 1 at its torn rim
function rimAt(x: number, y: number) {
  const [u, v] = [x / PIT.x, y / PIT.y]
  const angle = Math.atan2(v, u)
  return Math.hypot(u, v) / (1 + 0.09 * Math.sin(angle * 5 + 1) + 0.07 * Math.sin(angle * 11))
}

// One there, as far as there is land
export function pitPicture(act: Act, stage: number, at: Point): Picture {
  const { w, h } = PIT
  const picture = act.picture(`pit-${stage}`, w, h, (_, pen) => {
    const look = PITS[stage] ?? PITS[0]
    const [crust, wall] = [colourOf(look.crust), colourOf(look.wall)]
    const blazeAt = (heat: number) => BLAZING[clamp(Math.floor(heat), 0, 4)] ?? INKY
    fill(pen, w, h, (u, v) => {
      const [x, y] = [u - w / 2, v - h / 2]
      const far = rimAt(x, y)
      const rock = grain(x >> 2, y >> 1)
      if (far > 1) {
        if (far > 1.12 + rock * 0.16) return 0
        return far < 1.07 && stage < COLD ? blazeAt(2 - stage) : INKY
      }
      if (rimAt(x, y - 8) > 1 && y < 6) {
        if (rimAt(x, y - 3) > 1) return shaded(wall, 0.55)
        return shaded(wall, rock < 0.3 ? 0.7 : 1)
      }
      const gap = gapAt(x / 26, y / 14) * 26 - far * 1.2
      if (!stage) return blazeAt(clamp(Math.floor(5.2 - far * 2.4 - (gap > 3.5 ? 0.8 : 0)), 2, 4))
      if (gap >= look.gap) return shaded(crust, y * 3 + x > 0 ? 0.75 : 1)
      if (stage === COLD) return INKY
      return blazeAt(clamp(4 - stage + (gap < 0.8 ? 1 : 0) - (far > 0.75 ? 1 : 0), 1, 4))
    })
  })
  return onLand(act, picture, at, PIT.reach)
}

// One of its sheet, facing the way in which it goes down and comes up
type Look = readonly [animation: 'attack' | 'attack2' | 'die', picture: number]
// Its body, or two halves of it put together, so many pixels down in the pit, and the heat of its cracks, from red, 1, to white, 4
export interface Pose {
  left: Look
  right?: Look
  sunk: number
  heat: number
}
export const FACES = 1
// Pixels from its middle: up to its fire, how far that spreads by heat, and aside to its arms
const CHEST = 52
const SPREAD = [0, 26, 38, 46, 46]
const ARMS = 41
// Of the halves planted on a blade by their number, how far aside and down the body reaches: past that is the blade
const PLANTED: Partial<Record<number, { wide: number; low: number }>> = {
  0: { wide: 29, low: 158 },
  2: { wide: 41, low: 150 },
}
const reachOf = ([animation, picture]: Look, sunk: number) => {
  const planted = animation === 'die' ? PLANTED[picture] : undefined
  if (planted) return planted
  return sunk > 20 ? { wide: SHEET.w, low: SHEET.h } : { wide: 0, low: 0 }
}

// How near each pixel of its body is to one of a few long cracks, worked out once
let veins: Float32Array | undefined
const veinsOf = () =>
  (veins ??= Float32Array.from({ length: SHEET.w * SHEET.h }, (_, i) => {
    const [x, y] = [i % SHEET.w, Math.floor(i / SHEET.w)]
    const aside = x - SHEET.x
    if (Math.abs(aside) >= ARMS) return Infinity
    const across = (aside + Math.sin(y * 0.6) * 1.3) / 46 + 3
    return gapAt(across, (y - SHEET.y + Math.sin(x * 0.5) * 1.3) / 52 + 6.61) * 52
  }))

// Dark stone, cut off at the rim of the pit but for planted blades, and lit from down there; its fire shows in the hollows of the chest and in the cracks
export function golemPicture(act: Act, pose: Pose): Picture {
  const { w, h, x: middle, y: foot } = SHEET
  const { scale } = act.boss
  const { left, right = left, sunk, heat } = pose
  const halves = pose.right ? [left, pose.right] : [left]
  const key = `golem-${halves.map((half) => half.join('')).join('-')}-${sunk}-${heat}`
  return act.picture(key, w, h, (_, pen, copy) => {
    const [first, second] = [left, right].map((look) =>
      pixelsOf(copy(stillOf('monolith', look[0], FACES, look[1])), 0, 0, w, h)
    )
    // Between the halves hangs the end of a blade that is not there
    const isTip = (x: number, y: number) => pose.right && y > 161 && Math.abs(x - middle) < 8
    const body = Uint32Array.from({ length: w * h }, (_, i) => {
      const x = i % w
      if (isTip(x, Math.floor(i / w))) return 0
      return (x < middle ? first : second)?.[i] ?? 0
    })
    const at = (i: number) => body[i] ?? 0
    const cracks = veinsOf()
    const tones = coloursOf([BLAZE[0], CRUST, ...FIRE])
    const [reachLeft, reachRight] = [reachOf(left, sunk), reachOf(right, sunk)]
    const white = Math.max(0, heat - 3) * 0.8
    const spread = SPREAD[heat] ?? 0
    const dark = 1 - heat * 0.08
    fill(pen, w, h, (x, y, i) => {
      const colour = at(i)
      if (!colour) return 0
      const [aside, down] = [x - middle, y - foot + sunk]
      const far = Math.abs(aside)
      const { wide, low } = aside < 0 ? reachLeft : reachRight
      if (far < wide && y <= low && down > 0 && rimAt(aside * scale, down * scale) > 1) return 0
      const [red, green, blue] = [redOf(colour), greenOf(colour), blueOf(colour)]
      const up = y - foot + CHEST
      const deep = Math.min(3, (spread - Math.hypot(aside, up * (up > 0 ? 1.6 : 1))) / 14)
      if (deep > 0) {
        // Above zero where it is darker than around it
        const around =
          redOf(at(i + 2)) + redOf(at(i - 2)) + redOf(at(i + 2 * w)) + redOf(at(i - 2 * w))
        const hollow = (around / 4 - red) / 14
        let tone = deep > 2.5 && hollow > 0.8 ? -0.6 : -9
        if ((cracks[i] ?? 9) < 1) tone = 1.2 + clamp(hollow, -1, 1)
        if (red - blue > 90) tone = 1 + red / 128
        const heatNow = deep + tone + white
        if (heatNow > 0) return tones[Math.min(5, Math.floor(heatNow))] ?? 0
      }
      const under = sunk ? clamp(1 + down / 60, 0, 1) * Math.min(1, heat / 3) : 0
      const isEdge = !at(i + w) || (far > 20 && !at(i - Math.sign(aside)))
      if (isEdge && under > 0.12 && down < 4) return tones[under > 0.45 ? 3 : 2] ?? 0
      const glow = under ** 2 * clamp(2 - far / 32, 0, 1)
      return packed(
        red * dark * (1 + glow * 0.9),
        green * dark * (1 + glow * 0.2),
        blue * dark * (1 - glow * 0.45)
      )
    })
  })
}

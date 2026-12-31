import { INK, STEEL } from '../../art/palette'
import { area, boxAlong, boxAround } from '../../art/pictures'
import type { Corner } from '../../art/px'
import { angleAlong, asideOf, distance, farAlong, mix, partWay, towards, wayOf } from '../../iso'
import type { Act } from '../../rules/act'
import { GROUNDS, type Ground } from '../debris'
import { bent, beside } from '../trails'
import { ended, raised, sunk, swinging } from './spear'

// The pictures of the late blow: its glaive, the air behind that, and what it opens in the floor

// Pixels it rises for a quick cut and for the late one
export const RISES = { quick: 6, late: 44 }
// Cold for the quick ones, gold for the late one
const COLD = ['#4a5a74', '#8ea2be', '#d3dfec', '#ffffff'] as const
export const GILT = ['#7a5424', '#e08a30', '#ffd36a', '#fffbe8'] as const
const PIT = '#0d0911'
// How hot the blade is: the fire climbs from the hand to the point in four steps, or it flashes cold
export const HOT = 4
export const FLASH = 5
// What the point leaves behind it: the part of its way that is seen in each picture, its breadth, and seconds for each
export const TRAIL = [
  { from: 0, to: 0.55, wide: 0.7 },
  { from: 0.08, to: 1, wide: 1 },
  { from: 0.42, to: 1, wide: 0.75 },
  { from: 0.7, to: 1, wide: 0.45 },
]
export const TRAIL_TIME = 0.035

// Its glaive in a picture of the cut: raised, on its way, at the end, and in the floor
const HELD = { up: raised, mid: swinging, end: ended, low: sunk }
export type Holds = keyof typeof HELD
export const bladeAt = (holds: Holds, direction: number) => HELD[holds](direction)

// Larger than in its own picture, where the wings hide it
export function glaivePicture(act: Act, holds: Holds, direction: number, heat: number) {
  const { hand, tip } = bladeAt(holds, direction)
  const box = boxAround([hand, tip], 8)
  const way = towards(hand, tip)
  const right = asideOf(way)
  const long = distance(hand, tip)
  const key = `glaive-${holds}-${direction}-${heat}`
  const picture = act.picture(key, box.w, box.h, (px) =>
    px.each((column, row) => {
      const at = { x: column - box.x, y: row - box.y }
      const share = farAlong(hand, at, way) / long
      const off = farAlong(hand, at, right)
      // So far up the blade, from its foot to its point: a leaf over a crossbar on a thin shaft
      const blade = (share - 0.45) / 0.55
      const isHot = blade > 0 && blade <= heat / HOT
      const leaf = 3.4 * Math.min(1, 0.5 + blade * 2.4) * (1 - blade) ** 0.6 + (isHot ? 0.5 : 0)
      const half = blade < -0.12 ? 0.9 : blade < 0 ? 2.9 : leaf
      if (share < 0 || share > 1 || Math.abs(off) > half + 1) return undefined
      const isRim = Math.abs(off) > half
      if (isHot) {
        const [, edge, body, core] = heat === FLASH ? COLD : GILT
        const isEdge = isRim || blade > heat / HOT - 0.08
        return isEdge ? edge : Math.abs(off) > half * 0.6 ? body : core
      }
      if (isRim) return INK
      if (blade < 0) return COLD[0]
      return STEEL[off < -half * 0.25 ? 2 : off < half * 0.4 ? 1 : 0]
    })
  )
  return { picture, box }
}

// White at its edge, one tone behind it, and then threads that tear
export function trailPicture(act: Act, direction: number, isLate: boolean, step: number) {
  const { from, to, wide } = TRAIL[step] ?? { from: 0, to: 1, wide: 1 }
  const [, thread, body, edge] = isLate ? GILT : COLD
  const start = raised((direction + 1) % 8).tip
  const end = bladeAt(isLate ? 'low' : 'end', direction).tip
  const top = start.y - RISES[isLate ? 'late' : 'quick']
  // It swings out to the side its arm is on
  const out = Math.sign(start.x + end.x)
  const bend = { x: (start.x + end.x) / 2 + out * 46, y: top * 0.7 + end.y * 0.3 }
  const way = bent({ x: start.x, y: top }, bend, end)
  const box = boxAlong(way, 18)
  const picture = act.pictureIn(`trail-${direction}-${isLate}-${step}`, box, (_, pen) => {
    for (let through = 0; through <= 1; through += 0.002) {
      const share = mix(from, to, through)
      const at = way(share)
      const inner = beside(way, share, out)
      const thins = Math.min(1, 0.15 + through * 1.5, 0.3 + (1 - through) * 7)
      const broad = (isLate ? 14 : 10) * wide * thins
      for (let k = 0; k < broad; k++) {
        const isThread = k > 1 + broad * 0.35
        const isTorn = through < 0.1 * ((k * 3) % 5) || Math.floor(share * 17 + k * 1.7) % 4 === 0
        if (isThread && (k % 2 || isTorn)) continue
        pen.fillStyle = k < 2 ? edge : isThread ? thread : body
        const { x, y } = partWay(at, inner, k)
        pen.fillRect(Math.round(x), Math.round(y), 1, 1)
      }
    }
  })
  return { picture, box }
}

// What it cuts into that ground, so many cells of it; hot, only the light in it
export const gashPicture = (
  act: Act,
  ground: Ground,
  facing: number,
  long: number,
  isHot: boolean
) =>
  act.floorPicture(`gash-${ground}-${facing}-${long}-${isHot}`, 4, (pen) => {
    const crack = (colour: string, points: readonly Corner[], wide: number) => {
      const edge = (side: number) =>
        points.map(([x, y], i) => {
          const swell = Math.sin((Math.PI * (i + 0.5)) / points.length)
          return [x, y + side * wide * swell] as const
        })
      area(pen, colour, [...edge(1), ...edge(-1).reverse()])
    }
    const main = Array.from({ length: 13 }, (_, i) => {
      return [-1.7 + (i * long) / 12, 0.08 * Math.sin(i * 2.6)] as const
    })
    const sides = [
      [-1.2, -0.5, 0.4],
      [-0.7, 0.6, 0.6],
      [-0.2, -0.8, 0.7],
      [0.2, 0.7, 0.8],
      [0.7, -0.5, 0.6],
    ] as const
    // Straight across the screen the floor is seen at its flattest
    const broad = facing % 4 === 3 ? 0.36 : 0.22
    // Its lower edge catches the light
    const layers = isHot
      ? [
          { colour: GILT[1], off: 0, share: 0.6 },
          { colour: GILT[3], off: 0, share: 0.3 },
        ]
      : [
          { colour: GROUNDS[ground][1], off: 0.07, share: 1 },
          { colour: PIT, off: 0, share: 1 },
        ]
    for (const { colour, off, share } of layers) {
      const way = wayOf(facing)
      pen.save()
      pen.translate(2 + off, 2 + off)
      pen.rotate(angleAlong(way))
      crack(colour, main, broad * share)
      if (!off && share > 0.5)
        for (const [x, y, far] of sides) {
          if (x + far >= long - 1.7) continue
          const points = [
            [x, 0],
            [x + far * 0.3, y * 0.5],
            [x + far * 0.7, y * 0.6],
            [x + far, y],
          ] as const
          crack(colour, points, (broad * share) / 2)
        }
      pen.restore()
    }
  })

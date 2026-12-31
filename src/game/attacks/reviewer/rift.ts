import { FROST, STEEL } from '../../art/palette'
import { along, clamp, HALF_H, HALF_W, isAway, mix, type Point } from '../../iso'
import type { Act } from '../../rules/act'
import { groundKey, GROUNDS, type Ground } from '../debris'
import { grain, HOLLOW } from './dead'

// The cuts that split the floor along the walls and the light in them, and the lit way he leaves open

// Cells a cut is long at most, and so much of one between two of its pictures
export const LONGEST = 14
const GROWS_BY = 0.5
// Pixels around it
const PAD = 8
// Seconds a cut stays, and the light in it once it grows no longer
const CUT = { life: 6, fade: 1.5 }
const LIGHT = { life: 1.5, fade: 1.2 }
// How many pixels it wanders: a rift, and what an axe rips
export const RIFT = 7
export const RIP = 1.4

// A part of a cut along +x, from one cell of it to another: dark with a lip of that ground, or the light in it
function linePicture(act: Act, jag: number, of: Ground | 'light', from: number, to: number) {
  const [w, h] = [(to - from) * HALF_W + 2 * PAD, (to - from) * HALF_H + 2 * PAD]
  return act.picture(`line-${of}-${jag}-${from}-${to}`, w, h, (px, pen) => {
    const isRift = jag === RIFT
    const [colour, lip] = of === 'light' ? [STEEL[3], FROST[1]] : [HOLLOW, GROUNDS[of][3]]
    const column = (tone: string, x: number, y: number, deep: number) => {
      pen.fillStyle = tone
      pen.fillRect(x, y, 1, deep)
    }
    for (let x = PAD; x < w - PAD; x++) {
      // Of the whole cut, so that its parts fit together
      const i = x + from * HALF_W
      const y = Math.round(PAD + (x - PAD) / 2 + (grain(i >> 2, 1) - 0.5) * jag)
      const deep = 1 + Math.round(grain(i >> 1, 5) * (isRift ? 2 : 1))
      if (grain(i >> 1, 9) > 0.4) column(lip, x, y, deep + 1)
      column(colour, x, y, deep)
      const forks = isRift && grain(i, 4) > 0.9
      if (forks) px.line(x, y, x + 5, y + (grain(i, 6) > 0.5 ? 5 : -4), colour)
    }
  })
}

// Lays a cut from there on; what it gives back opens it so many cells, and the last so many of them burn anew
export function layCut(act: Act, from: Point, way: Point, jag: number) {
  const place = { isSeen: true, isMirrored: way.y !== 0, isVisible: false }
  const dark = act.lay('speck', { ...place, ...CUT })
  const light = act.lay('speck', { ...place, ...LIGHT, glows: true, isBright: true })
  const ground = groundKey(act, from)
  const rounded = (cells: number) => Math.round(cells / GROWS_BY) * GROWS_BY
  return (cells: number, burns = cells) => {
    const end = clamp(rounded(cells), 0, LONGEST)
    light.age = 0
    for (const line of [dark, light]) {
      const begins = line === light ? Math.max(0, end - rounded(burns)) : 0
      line.isVisible = end > begins
      if (!line.isVisible) continue
      // They are all painted along +x: one that runs up the screen is laid from its far end
      const [first, last] = isAway(way) ? [LONGEST - end, LONGEST - begins] : [begins, end]
      const art = linePicture(act, jag, line === light ? 'light' : ground, first, last)
      const origin = [PAD / art.width, PAD / art.height]
      Object.assign(line, { art, origin }, along(from, way, isAway(way) ? end : begins))
    }
  }
}

// His own light is warm: whatever is blue belongs to the dead
export const WARM = ['#2e2c30', '#5c5852', '#a8a294'] as const
// From the edge of the lit way to its middle: the colour, its share of the width, and the share of the length over which it narrows
const GLEAMS = [
  { colour: WARM[0], wide: 1, narrows: Infinity },
  { colour: WARM[1], wide: 0.65, narrows: 0.75 },
  { colour: WARM[2], wide: 0.3, narrows: 0.3 },
]
// Half its width in pixels, at his axe and at the far wall
const WIDE = [5, 15] as const

// His light on the way that stays open, so many cells to the far wall: wider as it goes, in steps with ragged edges
export const lanePicture = (act: Act, way: Point, cells: number) =>
  act.floorPicture(`lane-${way.x}-${way.y}-${cells}`, cells, (pen) => {
    pen.transform(way.x, way.y, -way.y, way.x, cells / 2, cells / 2)
    const parts = cells * HALF_W
    for (let i = 0; i < parts; i++)
      GLEAMS.forEach(({ colour, wide, narrows }, step) => {
        const share = wide * Math.min(1, 2 - (2 * i) / (narrows * parts))
        const half = Math.round(mix(...WIDE, i / parts) * share + grain(i >> 2, 3 - step) - 0.5)
        if (half <= 0) return
        pen.fillStyle = colour
        pen.fillRect(i / HALF_W - cells / 2, -half / HALF_W, 1 / HALF_W, (2 * half) / HALF_W)
      })
  })

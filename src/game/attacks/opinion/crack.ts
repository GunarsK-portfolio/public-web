import { oneOf, within } from '../../art/bursts'
import type { Pen } from '../../art/pictures'
import {
  along,
  angleAlong,
  asideOf,
  clamp,
  pixelsFrom,
  pointOf,
  sideOf,
  stepAt,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'

// The floor torn open where both weapons bit into it, the edges of the crack thrust up

// The canvas, with the place of the blow in its middle
const AREA = { w: 224, h: 128 }
// Cells: how far it runs, how wide it is where it begins, and how broad its lifted edges are
const RUNS = 2.4
const WIDE = { crack: 0.25, branch: 0.05 }
const EDGE = 0.34
// Cells between two points of it, and points from one bend and from one branch to the next
const STEP = 0.025
const BENDS = 16
const BRANCHES = 30
// Pixels each edge is thrust up from one bend to the next: the far one and the near one
const LIFTS = [
  [0, 4, 6],
  [0, 2, 3],
] as const
// Seconds it lies there, those at the end in which it closes, and the looks it has in one
export const LIES = 3
const CLOSES = 0.6
const LOOKS = 15
// Red, green, blue and strength over any floor: in the crack, the broken face of a lifted slab, its lip, and its top
const STONE = {
  pit: [6, 4, 10, 255],
  face: [16, 12, 24, 220],
  lip: [255, 240, 225, 60],
  top: [240, 230, 240, 30],
} as const

// A point of its middle
interface Rift extends Point {
  // The side of it that is lower on the screen
  down: Point
  lifts: readonly [far: number, near: number]
  wide: number
  // What is left of it from here on, and how much of the whole must be open for it to get here
  left: number
  reach: number
}

// Out of the bitten stone that way, bending to and fro, as far as there is dry floor
function tear(act: Act, from: Point, way: Point): Rift[] {
  const rifts: Rift[] = []
  const run = (start: Point, ahead: Point, far: number, wide: number, before: number) => {
    const isBranch = wide === WIDE.branch
    const down = asideOf(ahead, sideOf(ahead))
    let bend = oneOf([-1, 1])
    let off = 0
    let lifts: Rift['lifts'] = [0, 0]
    for (let i = 0; i * STEP < far; i++) {
      const gone = i * STEP
      if (i % BENDS === 0) {
        bend = -Math.sign(bend) * within([0.3, 0.9])
        if (!isBranch) lifts = [oneOf(LIFTS[0]), oneOf(LIFTS[1])]
      }
      off += bend * STEP
      const at = along(along(start, ahead, gone), down, off)
      if (!act.isLand(at)) return
      rifts.push({ ...at, down, lifts, wide, left: 1 - gone / far, reach: (before + gone) / RUNS })
      if (isBranch || i % BRANCHES !== 20) continue
      const turned = angleAlong(way) + Math.sign(bend) * within([0.6, 1])
      run(at, stepAt(turned), within([0.5, 1.1]), WIDE.branch, gone)
    }
  }
  run(from, way, RUNS, WIDE.crack, 0)
  return rifts
}

// So much of it open, from 0 to 1; it narrows to a point wherever it ends just now
function paint(act: Act, pen: Pen, from: Point, rifts: readonly Rift[], share: number) {
  const picture = pen.createImageData(AREA.w, AREA.h)
  const dot = ({ x, y }: Point, up: number, tone: keyof typeof STONE) => {
    const left = Math.round(AREA.w / 2 + x)
    const top = Math.round(AREA.h / 2 + y - up)
    picture.data.set(STONE[tone], 4 * (top * AREA.w + left))
  }
  for (const { x, y, down, lifts, wide, left, reach } of rifts) {
    const open = Math.min(left, (share - reach) * (share < 1 ? 1 : 9))
    if (open <= 0) continue
    const half = wide * open ** 0.6
    for (let aside = -half - EDGE; aside < half + EDGE; aside += 0.03) {
      const place = along({ x, y }, down, aside)
      if (!act.isLand(place)) continue
      const at = pixelsFrom(from, place)
      const beyond = Math.abs(aside) - half
      if (beyond < 0) {
        dot(at, 0, 'pit')
        continue
      }
      const up = Math.round(lifts[aside > 0 ? 1 : 0] * open * (1 - beyond / EDGE))
      for (let high = 0; high < up; high++) dot(at, high, 'face')
      const isLip = beyond < 0.05
      if (up || (aside > 0 && isLip)) dot(at, up, isLip ? 'lip' : 'top')
    }
  }
  pen.putImageData(picture, 0, 0)
}

// It opens in a tenth of a second and closes again in the end, towards where it began. No two lie alike, so it is painted anew as it moves
export function crack(act: Act, at: Point, ways: readonly Point[]) {
  const rifts = ways.flatMap((way) => tear(act, at, way))
  const lookAt = (age: number) => {
    const time = Math.floor(age * LOOKS) / LOOKS
    const share = clamp(Math.min(0.4 + 6 * time, (LIES - time) / CLOSES), 0, 1)
    const picture = act.picture('crack', AREA.w, AREA.h, (_, pen) =>
      paint(act, pen, at, rifts, share)
    )
    return { ...picture, version: share }
  }
  act.lay(lookAt(0), {
    ...pointOf(at),
    life: LIES,
    each: (thing) => {
      thing.art = lookAt(thing.age)
    },
  })
}

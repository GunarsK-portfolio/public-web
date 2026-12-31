import { INK } from '../../art/palette'
import { area } from '../../art/pictures'
import type { Corner } from '../../art/px'
import {
  along,
  asideOf,
  cellOf,
  clamp,
  depthTo,
  farAlong,
  lengthOf,
  mix,
  ORIGIN,
  placeFrom,
  pointOf,
  toScreen,
  towards,
  type Point,
  type Side,
} from '../../iso'
import type { Act, Script } from '../../rules/act'
import type { Thing } from '../../rules/things'
import { canStand } from '../../world/grid'
import { cellIndexAt } from '../../world/level'
import { groundKey, strew, type Ground } from '../debris'
import {
  BURST,
  DARK,
  flameAt,
  GOLD,
  goldSparks,
  HIGH,
  KINDS,
  KNEE,
  LOW,
  PALE,
  RIM,
} from './coldfire'
import { chanceAt } from './spear'

// The cleft that the fire opens in the floor

// Cells the fire reaches, and half its width as it comes down
export const REACH = 9
const WIDE = 0.3
// Seconds it takes to run out along the floor
export const RACE = 0.18
// Seconds after the blow at which the far end and the near end burn out, and at which the seam is gone
const FAR_OUT = 2.2
const NEAR_OUT = 3.6
const CLOSED = 4.6
// Common blows it burns him for, twice at most, and seconds between
const BURN = { harm: 0.6, times: 2, every: 0.8 }
// The broken floor from dark to light
type Stone = readonly [dark: string, plain: string, light: string]
const STONES: Record<Ground, Stone> = {
  soil: ['#241a14', '#43301f', '#5f4730'],
  wood: ['#35231a', '#69482c', '#a38a6a'],
  stone: ['#2d2838', '#575066', '#857c93'],
}
const HOLE = '#0b070d'
// The cleft is painted in so many parts of so many cells
const PARTS = 4
const PART = 4
// The canvas of a slab, and its middle on it
const SLAB = { w: 72, h: 56, x: 36, y: 40 }
// Tiles a slab is wide and long: one on the near side, and one beyond the seam
const NEAR_SLABS = [
  [2, 1],
  [1, 1],
] as const
const FAR_SLABS = [
  [2, 2],
  [1, 1],
  [1, 2],
  [2, 1],
  [3, 2],
] as const
// The corners of a slab and what lies between them, from its middle
const ROUND = [
  [-1, -1],
  [-0.3, -1],
  [0.4, -1],
  [1, -1],
  [1, -0.4],
  [1, 0.3],
  [1, 1],
  [0.3, 1],
  [-0.4, 1],
  [-1, 1],
  [-1, 0.4],
  [-1, -0.3],
] as const
// Halfway along its sides
const MIDDLES = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] } as const
// Pixels from one flame to the next, by turns
const APART = [8, 11, 9, 12]

// The scorched stone of a lair is as brown as wood
const stoneOf = (act: Act, at: Point) => {
  const { level } = act
  const isScorched = level.floor[cellIndexAt(level, at)] === 'scorch'
  return STONES[isScorched ? 'wood' : groundKey(act, at)]
}

// Light on the floor, smaller where it would shine past the walls into nothing
export function shine(act: Act, { x, y }: Point, size: number, each?: Thing['each']) {
  const fits = (cells: number) =>
    act.isFloor({ x: x + cells * 0.8, y }) && act.isFloor({ x, y: y + cells * 0.8 })
  const scale = [size, 0.7 * size, 0.45 * size].find(fits) ?? 0.3 * size
  return act.pool('glowGold', { x, y, scale, isBright: true, isLit: false, alpha: 0, each })
}

// The line on which the floor will split, towards that place: crooked, as far as the next thing in the way
export class Line {
  private readonly from: Point
  readonly way: Point
  // A step to its right, how far the fire gets, and how far the floor splits, for one too short would not be seen
  readonly side: Point
  private readonly reach: number
  readonly far: number
  readonly seed: number
  // Its far end on the screen, in pixels, how long it is there, and the radians it leans from upright
  readonly end: Point
  readonly long: number
  readonly turn: number
  // To which side the fire falls, to the right 1, and which side of the line lies behind it
  readonly falls: Side
  readonly behind: Side
  readonly isSteep: boolean

  constructor(
    private readonly act: Act,
    aim: Point
  ) {
    const { boss, random } = act
    this.from = pointOf(boss)
    this.way = towards(boss, aim)
    this.side = asideOf(this.way)
    this.reach = act.ray(boss, this.way, REACH, 0.05).far
    this.far = Math.max(1.5, this.reach)
    this.seed = random.int(0, 999999)
    this.end = toScreen(along(ORIGIN, this.way, this.far))
    const { x, y } = this.end
    this.long = lengthOf(this.end)
    this.turn = Math.atan2(x, -y)
    this.falls = x < 0 ? -1 : 1
    this.behind = this.side.x + this.side.y > 0 ? -1 : 1
    this.isSteep = Math.abs(x) < Math.abs(y) * 0.58
  }

  // So many cells along it, and so many to its right
  at(cells: number, aside = 0): Point {
    const part = Math.floor(cells / 0.7)
    const crooked = (i: number) => (chanceAt(this.seed + i) - 0.5) * 0.42
    const off = aside + mix(crooked(part), crooked(part + 1), cells / 0.7 - part)
    return placeFrom(this.from, this.way, [cells, off])
  }

  // Cells to its right
  besideOf(at: Point) {
    return farAlong(this.from, at, this.side)
  }

  // Off it for one who stands there, to his own side if there is room
  wayOff(at: Point): Point {
    const own = this.besideOf(at) < 0 ? -1 : 1
    const off = asideOf(this.way, own)
    const isFree = canStand(this.act.walk, along(at, off, 0.9), 0.3)
    return isFree ? off : asideOf(this.way, -own)
  }

  get isHit() {
    const { act, from, way, reach } = this
    return act.hitsLine(along(from, way, 0.5), along(from, way, reach), WIDE)
  }
}

// A part of the cleft on the floor: the black seam with its broken edge, or the heat in it
function cleftPart(act: Act, line: Line, part: number, isHot: boolean) {
  const { far, seed } = line
  const near = isHot ? 1.4 : 0.5
  const [first, last] = [mix(near, far, part / PARTS), mix(near, far, (part + 1) / PARTS)]
  const middle = line.at((first + last) / 2)
  const wide = (cells: number) =>
    0.24 *
    (0.6 + chanceAt(seed + Math.round(cells * 9)) * 0.9) *
    Math.min(1, (far - cells) / 1.5 + 0.1, (cells - near) / 0.8 + 0.1)
  const layers = isHot
    ? ([
        [0.85, DARK],
        [0.5, GOLD],
        [0.2, PALE],
      ] as const)
    : ([
        [1.6, stoneOf(act, middle)[2]],
        [1.1, HOLE],
      ] as const)
  const art = act.floorPicture(`cleft-${seed}-${part}-${isHot}`, PART, (pen) => {
    for (const [share, colour] of layers) {
      const edge = (side: number) =>
        Array.from({ length: 17 }, (_, i) => {
          const cells = mix(first, last, i / 16)
          const { x, y } = line.at(cells, wide(cells) * share * side)
          return [x - middle.x + PART / 2, y - middle.y + PART / 2] as const
        })
      area(pen, colour, [...edge(1), ...edge(-1).reverse()])
    }
  })
  return { art, middle, cells: (far * (part + 0.5)) / PARTS }
}

// A broken flagstone heaved up beside the seam: cut along the joints of the floor but for its torn edge, which stands up out of the dark towards the fire
function slabOf(act: Act, line: Line, i: number, many: number) {
  const { seed, side, far } = line
  const some = (n: number, least: number, most: number) =>
    mix(least, most, chanceAt(seed + i * 17 + n))
  // One in three lies on the near side
  const isNear = (seed + i) % 3 === 0
  const cells = mix(1.2, far - 0.2, (i + some(1, 0.1, 0.9)) / many)
  const out = isNear ? -line.behind : line.behind
  const sizes = isNear ? NEAR_SLABS : FAR_SLABS
  const [wide, long] = sizes[(seed + i) % sizes.length] ?? [1, 1]
  const [w, d] = [wide / 4, long / 4]
  const middle = line.at(cells, out * (0.25 + 0.7 * (Math.abs(side.x) * w + Math.abs(side.y) * d)))
  const onJoint = (value: number, half: number) => Math.round((value - half) * 2) / 2 + half
  const place = { x: onJoint(middle.x, w), y: onJoint(middle.y, d) }
  const foot = toScreen(place)
  const seam = line.besideOf(line.at(cells))

  // Where it is on the canvas, and how many cells from the seam, no nearer than so many
  const spot = ([m, n]: Corner, torn: number) => {
    const at = { x: place.x + m * w, y: place.y + n * d }
    const off = out * (line.besideOf(at) - seam)
    const { x, y } = toScreen(along(at, side, out * Math.max(0, torn - off)))
    return { x: x - foot.x + SLAB.x, y: y - foot.y + SLAB.y, off: Math.max(off, torn) }
  }
  // One of its corners is broken out, and from there it is cracked
  const [chip, deep] = [3 * Math.floor(some(4, 0, 4)), some(2, 0.1, 0.45)]
  const round = ROUND.map(([m, n], k) => {
    const share = k === chip ? deep : 1
    return [m * share, n * share] as const
  })
  const corners = round.map((at, k) => spot(at, some(5 + k, 0.16, 0.42)))
  const offs = corners.map(({ off }) => off)
  const [least, most] = [Math.min(...offs), Math.max(...offs)]
  // Highest beside the seam; thick: pixels under its top
  const heaved = ({ x, y, off }: ReturnType<typeof spot>, thick: number) => {
    const high = (some(3, 5, 7) + Number(!isNear)) * ((most - off) / (most - least))
    return [x, y - Math.max(0, high - thick)] as const
  }
  const [ground = [], under = [], top = []] = [99, 3, 0].map((thick) =>
    corners.map((corner) => heaved(corner, thick))
  )
  const across = (ends: readonly (Corner | undefined)[]) =>
    ends.flatMap((at) => (at ? heaved(spot(at, 0.42), 0) : [])) as [number, number, number, number]
  const joints = [
    ...(w > 0.25 ? [across([MIDDLES.north, MIDDLES.south])] : []),
    ...(d > 0.25 ? [across([MIDDLES.west, MIDDLES.east])] : []),
    across([round[chip], round[(chip + 5) % ROUND.length]]),
  ]
  const edges = corners.map(({ off }, k) => {
    const next = (k + 1) % corners.length
    const isTorn = Math.max(off, corners[next]?.off ?? 0) < mix(least, most, 0.5)
    return { ends: [k, next] as const, isTorn }
  })
  const [dark, plain, light] = stoneOf(act, place)
  const paint = (name: string, hole: string, torn: string, rim: string) =>
    act.picture(`slab-${seed}-${i}-${name}`, SLAB.w, SLAB.h, (px) => {
      const wall = (low: typeof top, high: typeof top, [k, next]: readonly [number, number]) =>
        [low[k], low[next], high[next], high[k]].flatMap((at) => (at ? [at] : []))
      px.polygon(ground, hole)
      for (const { ends, isTorn } of edges)
        px.polygon(wall(ground, under, ends), hole).polygon(
          wall(under, top, ends),
          isTorn ? torn : dark
        )
      px.polygon(top, plain)
      for (const joint of joints) px.line(...joint, dark)
      px.outline(INK)
      for (const { ends, isTorn } of edges) {
        const [from, to] = ends.map((k) => top[k])
        if (isTorn && from && to) px.line(...from, ...to, rim)
      }
    })
  return {
    cells,
    place,
    hot: paint('hot', RIM, light, GOLD),
    cold: paint('cold', HOLE, dark, light),
  }
}

// What bursts open along that line, and burns until it closes from its far end inwards
export class Rift {
  private readonly parts: Record<'cold' | 'hot', ReturnType<typeof cleftPart>>[]
  private readonly slabs: ReturnType<typeof slabOf>[]

  constructor(
    private readonly act: Act,
    private readonly line: Line
  ) {
    this.parts = Array.from({ length: PARTS }, (_, part) => ({
      cold: cleftPart(act, line, part, false),
      hot: cleftPart(act, line, part, true),
    }))
    const many = clamp(Math.round(line.far * 0.8), 2, 6)
    this.slabs = Array.from({ length: many }, (_, i) => slabOf(act, line, i, many))
  }

  // All that it needs at once
  get pictures() {
    const parts = this.parts.flatMap(({ cold, hot }) => [cold.art, hot.art])
    return [...parts, ...this.slabs.map(({ hot }) => hot)]
  }

  open() {
    this.parts.forEach(({ cold, hot }, i) => {
      this.act.lay(cold.art, { ...cold.middle, life: CLOSED - i * 0.3, fade: 0.6 })
      this.heat(hot)
    })
    this.kindle()
    for (const slab of this.slabs) this.heave(slab)
    this.act.go(this.burn(this.line.isHit ? 1 : 0))
  }

  // How far the fire has run after so many seconds, and when it goes out there
  private frontAt(seconds: number) {
    return mix(1.2, this.line.far, seconds / RACE)
  }
  private diesAt(cells: number) {
    return mix(NEAR_OUT, FAR_OUT, cells / this.line.far)
  }

  // The glowing seam, the light of the fire on the floor and that in the room
  private heat({ art, middle, cells }: ReturnType<typeof cleftPart>) {
    const { act } = this
    const lamp = act.lamp({ ...middle, radius: 4.5, power: 1 })
    const left = (seconds: number, pace: number) =>
      clamp((this.diesAt(cells) - seconds) * pace, 0, 1)
    act.lay(art, {
      ...middle,
      isBright: true,
      isLit: false,
      alpha: 0,
      life: NEAR_OUT,
      each: (seam) => {
        const warm = left(seam.age, 0.7)
        seam.alpha = Math.min(clamp(this.frontAt(seam.age) - cells, 0, 1), warm)
        seam.tint = warm > 0.5 ? undefined : GOLD
      },
    })
    shine(act, middle, 2.6, (pool) => {
      const share = left(pool.age, 1.5)
      const flash = 0.3 * Math.max(0, 1 - pool.age / 0.3)
      pool.alpha = share * (0.42 + flash + act.sway(0.05, 25))
      lamp.power = share
      if (!share) act.putOut(lamp)
      return !share
    })
  }

  // A wall of flames without a gap, its feet a little behind the seam, so that one sees that burn, or on both sides of a steep one
  private kindle() {
    const { line } = this
    const { far, long, isSteep, behind } = line
    const { random } = this.act
    const sizes = isSteep ? [KNEE, KNEE, LOW] : [HIGH, KNEE, KNEE, HIGH, LOW, KNEE, KNEE]
    for (let i = 0, cells = Math.min(1.8, far * 0.8); cells < far - 0.4 || !i; i++) {
      const aside = isSteep
        ? (i % 2 ? 1 : -1) * random.between(0.28, 0.48)
        : behind * random.between(0.05, 0.2)
      this.flame(i, cells, line.at(cells, aside), sizes[i % sizes.length] ?? KNEE)
      cells += ((APART[i % APART.length] ?? 0) * far) / long
    }
  }

  // It shoots up as the fire gets there, thrown that way, and settles at its height
  private flame(i: number, cells: number, at: Point, size: typeof KNEE) {
    const { act, line } = this
    const dies = this.diesAt(cells)
    const { x, y } = cellOf(at)
    const isAtWall = !act.isFloor({ x: x - 1, y }) || !act.isFloor({ x, y: y - 1 })
    act.put('speck', {
      ...at,
      // The next piece of a wall beside it, a cell down the screen, would cut it
      z: isAtWall ? Math.max(-2, depthTo(at, { x, y: y + 1 })) : -2,
      isLit: false,
      isMirrored: Math.random() < 0.5,
      isVisible: false,
      life: dies,
      each: (flame) => {
        const age = ((this.frontAt(flame.age) - cells) / line.far) * RACE
        const bursts = i % 4 ? BURST : HIGH
        const settles = 0.4 + (i % KINDS) * 0.12
        const isLow = dies - flame.age < 0.35 || age < 0.02
        const now = isLow ? LOW : age < 0.045 ? KNEE : age < settles ? bursts : size
        Object.assign(flame, {
          art: flameAt(act, now, flame.age + i * 0.14, i % KINDS),
          isVisible: age > 0,
          height: -10 * clamp(1.5 - age / 0.08, 0, 1),
          turn: Math.sin(line.turn) * 0.6 * clamp(1 - age / 0.4, 0, 1),
        })
      },
    })
  }

  // Up as the fire passes it, and it lies there until the cleft is closed
  private heave({ cells, place, hot, cold }: ReturnType<typeof slabOf>) {
    const { act, line } = this
    const starts = Math.max(0, ((cells - 1.2) / (line.far - 1.2)) * RACE)
    act.later(starts, () => {
      strew(act, goldSparks(10), line.at(cells), 8)
      if (!act.isOpen(place)) return
      act.put(hot, {
        ...place,
        origin: [0.5, SLAB.y / SLAB.h],
        rise: 130,
        gravity: 900,
        life: CLOSED - starts - cells * 0.12,
        fade: 0.6,
        each: (slab) => {
          if (starts + slab.age > this.diesAt(cells) - 0.35) slab.art = cold
        },
      })
    })
  }

  // It burns him twice at the most, once if the blow has hit him, and not where he stands who strikes at the bent boss
  private *burn(times: number): Script {
    const { act, line } = this
    yield* act.phase(NEAR_OUT, (share) => {
      const seconds = share * NEAR_OUT
      const burning = line.far * clamp((NEAR_OUT - seconds) / (NEAR_OUT - FAR_OUT), 0, 1)
      if (seconds < 0.5 || burning < 2 || times >= BURN.times) return
      const isIn = act.hitsLine(line.at(1.9), line.at(burning), 0.05)
      if (isIn && act.harm(BURN.harm, 'heavy', 'cleft', BURN.every)) times++
    })
  }
}

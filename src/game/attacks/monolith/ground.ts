import { oneOf, within, type Recipe } from '../../art/bursts'
import { FIRE, tintOf } from '../../art/palette'
import type { Picture } from '../../art/pictures'
import {
  along,
  angleOf,
  asideOf,
  cellsAround,
  centreOf,
  clamp,
  DEGREE,
  distance,
  EIGHTH,
  farAlong,
  nearest,
  nearestWay,
  pointOf,
  stepAt,
  towards,
  TURN,
  turnTo,
  upTo,
  type Point,
} from '../../iso'
import type { Act, Script } from '../../rules/act'
import { HERO_RADIUS } from '../../rules/hero'
import type { Thing } from '../../rules/things'
import { groundGrit, groundOf, strew } from '../debris'
import { flicker, helpersOf, LEAVES } from './golem'
import { COLD, crackPicture, pitPicture, RIM_LIT, slabPicture } from './molten'
import { pavingAt, type Paving } from './paving'

// The paving over the golem's fire: it cracks and glows, its slabs come loose, and where it bursts a pit is left

// Seconds until a cell or a pit is cold, that both stay then, and in which they fade
const COOLS = 1.1
const LIES = 3
const FADES = 0.8
// The shares of its time at which a pit is colder, and cells round it where nobody can stand while it glows
const AGES = [0.2, 0.65, 1]
export const HOT = 1.6
// All round it
export const WAYS = Array.from({ length: 8 }, (_, i) => stepAt(i * EIGHTH))
// Degrees the slabs at its rim stand up at first
const STANDS = 72
// Degrees between two pictures of a slab, and of one that flies, of which it shows so many a second
const TILTS = 8
const TUMBLES = { degrees: 30, rate: 18 }

const glowing = (count: number, colours: readonly string[], up: number): Recipe => ({
  count,
  colours: colours.map(tintOf),
  speed: [50, up * 1.3],
  life: [0.3, 1],
  size: [3, 1],
  gravity: up * 2,
  up,
  glows: true,
})
export const flames = (count: number, up: number) => glowing(count, FIRE.slice(1), up)

// A cell of the floor that is hot, and how hot it has been
interface Cell extends Point {
  id: string
  paving: Paving
  heat: number
  most: number
}
const heatOf = ({ heat }: Cell) => clamp(Math.ceil(heat * 5), 0, 5)
// The open ones round a point, the hotter the nearer
const cellsRound = (act: Act, point: Point, reach: number, most: number): Cell[] =>
  cellsAround(point, Math.ceil(reach)).flatMap((cell) => {
    const at = centreOf(cell)
    const heat = most * (1 - distance(at, point) / reach)
    const paving = heat > 0 && act.isOpen(at) && pavingAt(act, cell)
    return paving ? { ...at, id: `${cell.x},${cell.y}`, paving, heat, most: heat } : []
  })
// How far a pit heats those round it as it bursts, and how much
const BURSTS = [2.6, 1.2] as const

// By its age the degrees a loose slab leans, the pixels it is up and the cells it is off
type Lean = (age: number) => readonly [degrees: number, up: number, off: number]
// It drops back, and not quite even again
const knocked =
  (most: number, rest: number, off: number): Lean =>
  (age) => [Math.max(rest, most * (1 - (age / 0.25) ** 2)), 0, off]
// The way that a slab leans away from there, as one of eight axes it turns round
const axisFrom = (from: Point, cell: Point) => nearestWay(8, angleOf(from, cell) + TURN / 4)

// What becomes of a slab where a pit bursts open. Behind the pit they sag into it, for leaning away they would lie edge-on; more before it would hide it
function fateOf(cell: Point, pit: Point) {
  const front = cell.x + cell.y - pit.x - pit.y
  const far = distance(cell, pit)
  if (front > 0.9) return far > 1.5 ? 'stirs' : 'stays'
  if (far < 1.1) return 'stays'
  if (far >= 1.8) return 'flies'
  return front < 0 ? 'sags' : 'stands'
}

// How long a slab lies loose, whether it stays as it is in the end, and whether it is before or behind what breaks out there
interface Loose {
  seconds: number
  stays?: boolean
  z?: number
}

export class Ground {
  // The cells that are hot or were, by their place, and the slabs that lie loose on them
  private readonly cells = new Map<string, Cell>()
  private readonly slabs = new Map<string, Thing>()
  private readonly pits: Point[] = []

  constructor(private readonly act: Act) {}

  // Those of a pit that will burst open there, of the slabs that stand up round it at once, and of the cracks
  picturesFor(at: Point): Picture[] {
    const { act } = this
    const cells = cellsRound(act, at, ...BURSTS)
    const rim = cells.flatMap((cell) => {
      const fate = fateOf(cell, at)
      if (fate !== 'sags' && fate !== 'stands') return []
      const heat = fate === 'sags' ? RIM_LIT : 0
      return slabPicture(act, cell.paving, axisFrom(at, cell), STANDS, heat)
    })
    const pits = [0, 1, 2, COLD].map((stage) => pitPicture(act, stage, at))
    return [...rim, ...pits, ...cells.map((cell) => crackPicture(act, cell.paving, heatOf(cell)))]
  }

  // Heats what is open round a point
  warm(point: Point, reach: number, most: number) {
    const { act, cells } = this
    for (const cell of cellsRound(act, point, reach, most)) {
      const known = cells.get(cell.id)
      if (known) {
        known.heat = Math.max(known.heat, cell.heat)
        known.most = Math.max(known.most, cell.heat)
      } else this.light(cell)
    }
  }

  // On both sides of one who goes that way; his lane stays open
  throwOpen(at: Point, way: Point) {
    const { act } = this
    for (const cell of this.cellsNear(at, 1.05)) {
      const off = Math.abs(farAlong(at, cell, asideOf(way)))
      if (this.slabs.has(cell.id) || off < 0.3) continue
      this.loosen(cell, at, knocked(oneOf([24, 32]), 8, 0.3), { seconds: 1.4 })
      strew(act, glowing(6, [...groundOf(act, cell).slice(1, 3), FIRE[1]], 80), cell, 4)
    }
  }

  // What glows is what will burst: for so many seconds its slabs are pushed up and apart over what is molten below
  swell(at: Point, seconds: number) {
    const { act } = this
    this.warm(at, 1.7, 0.9)
    for (const cell of this.cellsNear(at, 1.2)) {
      const far = distance(cell, at)
      const [leans, lifts] = [within([8, 36]) / seconds, within([2, 7]) / seconds]
      const pushed: Lean = (age) => [
        far < 0.5 ? 0 : 4 + age * leans,
        1.2 + age * (lifts - 2.5 * far) + flicker(act, [0, 1.5]),
        age * far * 0.3,
      ]
      // The pit takes them away
      this.loosen(cell, at, pushed, { seconds: seconds + 0.7 })
    }
    const grow = (pit: Thing) => {
      pit.scale = Math.min(1, 0.35 + (pit.age / seconds) * 0.65)
      if (act.isOver) pit.end()
    }
    const looks = { isLit: false, isBright: true, z: 3, life: seconds + 0.1, each: grow }
    act.lay(pitPicture(act, 0, at), { ...at, ...looks, scale: 0.35 })
  }

  // It bursts: a pit with a rim of standing slabs, and others that tumble off, none towards that spot; it goes cold and lies there a while
  burst(point: Point, spot: Point, { cools = COOLS, z = 0 } = {}) {
    const { act, slabs } = this
    const { show } = act
    const at = pointOf(point)
    const lasts = cools + LIES + FADES
    const cool = (pit: Thing) => {
      const stage = AGES.filter((share) => pit.age > share * cools).length
      Object.assign(pit, { art: pitPicture(act, stage, at), isBright: stage < COLD })
    }
    const looks = { isLit: false, z: 3, life: lasts, fade: FADES, each: cool }
    act.lay(pitPicture(act, 0, at), { ...at, ...looks })
    act.go(this.keepOff(at, spot, cools))
    this.warm(at, ...BURSTS)
    for (const loose of slabs.values()) if (distance(loose, at) < 2) loose.remove()
    for (const cell of this.cellsNear(at, 2.2)) {
      const fate = fateOf(cell, at)
      if (fate === 'stirs') this.loosen(cell, at, knocked(16, 8, 0), { seconds: cools, z })
      if (fate === 'stirs' || fate === 'stays') continue
      const falls = knocked(STANDS, -24, 0)
      if (fate === 'stands') this.loosen(cell, at, falls, { seconds: cools, z })
      if (fate === 'sags') this.loosen(cell, at, falls, { seconds: lasts, stays: true, z })
      strew(act, groundGrit(act, 8, [50, 170], 130, cell), cell, 4)
      strew(act, flames(8, 130), cell, 4)
      if (Math.abs(turnTo(angleOf(at, cell), angleOf(at, spot))) >= 1)
        this.throwSlab(cell, towards(at, cell), lasts, z)
    }
    this.pits.push(at)
    show.flare(at, 7, 1.5, cools)
    show.play('boom')
    show.shake(0.45, 4)
  }

  // Those that have been hot, but for what a pit has swallowed
  private cellsNear(at: Point, far: number) {
    const isSwallowed = (cell: Point) => this.pits.some((pit) => distance(cell, pit) < 1.4)
    return [...this.cells.values()].filter((cell) => distance(cell, at) < far && !isSwallowed(cell))
  }

  // It goes out by itself, and where it was hot its cracks stay for a while
  private light(cell: Cell) {
    const { act, cells } = this
    const burn = (thing: Thing, dt: number) => {
      cell.heat -= dt / COOLS
      const isHot = cell.heat > 0
      const left = cell.heat * COOLS + (cell.most > 0.6 ? LIES + FADES : 0)
      if (left <= 0) cells.delete(cell.id)
      Object.assign(thing, {
        art: crackPicture(act, cell.paving, heatOf(cell)),
        isBright: isHot,
        alpha: isHot ? flicker(act, [0.8, 1]) : 1,
        life: thing.age + left,
        fade: isHot ? 0 : FADES,
      })
    }
    cells.set(cell.id, cell)
    act.lay('speck', { ...pointOf(cell), isLit: false, life: COOLS, each: burn })
  }

  // The slab of a cell leans away from there; in the end it drops back, or stays as it is and fades
  private loosen(cell: Cell, from: Point, leanAt: Lean, { seconds, stays = false, z = 0 }: Loose) {
    const { act, slabs } = this
    const axis = axisFrom(from, cell)
    const way = towards(from, cell)
    const lean = (thing: Thing) => {
      const [degrees, up, off] = leanAt(thing.age)
      const share = stays ? 1 : clamp((seconds - thing.age - 0.2) * 5, 0, 1)
      const tilt = Math.round((degrees * share) / TILTS) * TILTS
      const rimHeat = stays && thing.age < COOLS ? RIM_LIT : 0
      Object.assign(thing, along(cell, way, off), {
        art: slabPicture(act, cell.paving, axis, tilt, up ? heatOf(cell) : rimHeat),
        isFlat: Math.abs(tilt) <= TILTS && !up,
        layer: up ? 'flat' : 'body',
        height: up + Math.sin(tilt * DEGREE) * 8,
      })
    }
    slabs.get(cell.id)?.remove()
    const looks = { z, origin: [0.5, 0.5], fade: stays ? FADES : 0.2 } as const
    slabs.set(cell.id, act.put('speck', { ...looks, life: seconds, each: lean }))
  }

  private throwSlab({ x, y, paving }: Cell, way: Point, lasts: number, z: number) {
    const { act } = this
    const axis = oneOf([0, 1, 2, 3])
    const speed = within([2.2, 5])
    const start = oneOf([0, 4, 8])
    const tumble = (slab: Thing) => {
      const turned = Math.round(slab.age * TUMBLES.rate) + start
      const degrees = slab.gravity ? (turned * TUMBLES.degrees) % 360 : 0
      slab.art = slabPicture(act, paving, axis, degrees)
    }
    const land = (slab: Thing) =>
      void Object.assign(slab, { vx: 0, vy: 0, gravity: 0, z: 0, layer: 'shadow' })
    act.put(slabPicture(act, paving, axis, 0), {
      x,
      y,
      height: within([4, 20]),
      vx: way.x * speed,
      vy: way.y * speed,
      rise: within([110, 240]),
      gravity: 520,
      walls: 0.1,
      z,
      origin: [0.5, 0.5],
      life: lasts,
      fade: FADES,
      each: tumble,
      onLand: land,
    })
  }

  // Out of a glowing pit, whoever is in it: to the nearest place at its rim that no wall keeps him from, from its very middle towards that spot
  private *keepOff(pit: Point, spot: Point, seconds: number): Script {
    const { act } = this
    const { hero, walk } = act
    const isIn = (at: Point) => distance(pit, at) < HOT
    const outOf = (at: Point, radius: number) => {
      const ahead = towards(pit, distance(pit, at) ? at : spot)
      const exits = [ahead, ...WAYS].map((way) => along(pit, way, HOT))
      const open = exits.filter((exit) => {
        const far = distance(at, exit)
        return !act.ray(at, towards(at, exit), far, radius).isStopped
      })
      const exit = nearest(open, (exit) => distance(at, exit)) ?? at
      return upTo(at, exit, LEAVES * act.dt)
    }
    yield* act.phase(seconds, () => {
      if (isIn(hero) && !hero.isThrown) act.moveHero(outOf(hero, HERO_RADIUS))
      for (const helper of helpersOf(act))
        if (isIn(helper)) helper.stepTo(outOf(helper, helper.radius), walk)
    })
  }
}

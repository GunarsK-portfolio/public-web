import { along, ORIGIN, stepAt, toScreen, TURN, type Point } from '../iso'
import { dueIn, within } from './bursts'

// Tongues a second over a patch of floor that burns
const OVER_PATCH = 14
// The share of its speed one loses in a second, and what is left of it at a wall
const SLOWS = 0.9
const STOPPED = 0.15
// Pixels above the floor that none sinks below
const LOWEST = 5
// Seconds of a step at most: in a longer one the fastest would pass through a wall
const STEP = 0.05
// How strongly one that hardly moves points up, in pixels a second
const UPWARDS = 18

// Out of a mouth: tongues a second, the cells each goes in one, the radians it flies beside the way at most, and the seconds it lasts
export const SPAT = { each: 240, speed: [10, 14.5], beside: 0.28, life: [0.48, 0.66] } as const

// Where flames shoot from, and the way they go
export interface Jet extends Point {
  // Pixels above the floor, and those they come down in each cell
  height: number
  falls: number
  // Radians
  angle: number
}

// A tongue of flame on its way
interface Tongue extends Point {
  // One of a dragon's
  isBane: boolean
  // Cells a second
  way: Point
  // Pixels above the floor as it sets off, and those it rises in a second
  from: number
  rises: number
  // Seconds since then, and those it lasts
  age: number
  life: number
  // So that no two flicker as one
  phase: number
}

// A step on its way, and slower after it
export function flyOn(flame: Point & { way: Point }, dt: number) {
  Object.assign(flame, along(flame, flame.way, dt))
  flame.way = along(ORIGIN, flame.way, 1 - dt * SLOWS)
}

// Flames that fly, slow down and burn out; the game and the bosses' page draw them
export class Flames {
  tongues: Tongue[] = []

  constructor(
    private readonly isOpen: (at: Point) => boolean,
    // Whether one flies on there: furniture stops none
    private readonly isFree = isOpen
  ) {}

  // Up from a patch of floor that burns
  lick(patch: Point, radius: number, dt: number) {
    for (let due = dueIn(dt, OVER_PATCH); due > 0; due--) {
      const far = Math.sqrt(Math.random()) * radius
      const at = along(patch, stepAt(within([0, TURN])), far)
      if (!this.isOpen(at)) continue
      this.tongues.push({
        ...at,
        isBane: false,
        way: ORIGIN,
        from: 0,
        rises: 10,
        age: 0,
        life: within([0.4, 0.6]),
        phase: within([-4, 4]),
      })
    }
  }

  // Out of a dragon's mouth
  spit({ x, y, height, falls, angle }: Jet, dt: number) {
    for (let due = dueIn(dt, SPAT.each); due > 0; due--) {
      const speed = within(SPAT.speed)
      const way = stepAt(angle + within([-SPAT.beside, SPAT.beside]))
      this.tongues.push({
        x,
        y,
        isBane: true,
        way: along(ORIGIN, way, speed),
        from: height,
        rises: -falls * speed,
        age: 0,
        life: within(SPAT.life),
        phase: within([-4, 4]),
      })
    }
  }

  update(dt: number) {
    if (dt > STEP) this.update(dt - STEP)
    dt = Math.min(dt, STEP)
    for (const tongue of this.tongues) {
      tongue.age += dt
      if (this.isFree(along(tongue, tongue.way, dt))) flyOn(tongue, dt)
      else tongue.way = along(ORIGIN, tongue.way, STOPPED)
    }
    this.tongues = this.tongues.filter(({ age, life }) => age < life)
  }
}

// How one looks now: it grows and thins out, trails behind its way and, unless still, flickers
export function lookOf({ way, from, rises, age, life, phase }: Tongue, isStill: boolean) {
  const share = age / life
  const { x, y } = toScreen(way)
  const skips = !isStill && Math.sin(age * 40 + phase) > 0.6
  const sway = isStill ? 0 : Math.sin(age * 30 + phase) * 0.12
  return {
    // Which of its four pictures
    picture: Math.min(3, Math.floor(share * 4 + Number(skips))),
    // Pixels above the floor
    height: Math.round(Math.max(LOWEST, from + rises * age) + 3 * share),
    scale: Math.round((1 + share * 1.2) * 2) / 2,
    opacity: Math.min(1, (1 - share) * 5),
    // Radians from upright
    turn: Math.atan2(-y - UPWARDS, -x) + TURN / 4 + sway,
  }
}

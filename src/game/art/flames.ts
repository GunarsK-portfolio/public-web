import { along, stepAt, toScreen, type Point } from '../iso'
import { within } from './bursts'

// Tongues a second over a patch of floor that burns
const OVER_PATCH = 14
// The share of its speed one loses in a second, and what is left of it at a wall
const SLOWS = 0.9
const STOPPED = 0.15
// Pixels above the floor that none sinks below
const LOWEST = 5
// How strongly one that hardly moves points up, in pixels a second
const UPWARDS = 18

// A tongue of flame on its way
interface Tongue extends Point {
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

// How many of so many a second fall into this one, by time and not by picture
const dueIn = (dt: number, each: number) => Math.floor(dt * each + Math.random())

// Flames that fly, slow down and burn out; the game and the bosses' page draw them
export class Flames {
  tongues: Tongue[] = []

  constructor(private readonly isOpen: (at: Point) => boolean) {}

  // Up from a patch of floor that burns
  lick(patch: Point, radius: number, dt: number) {
    for (let due = dueIn(dt, OVER_PATCH); due > 0; due--) {
      const far = Math.sqrt(Math.random()) * radius
      const at = along(patch, stepAt(within([0, 2 * Math.PI])), far)
      if (!this.isOpen(at)) continue
      this.tongues.push({
        ...at,
        way: { x: 0, y: 0 },
        from: 0,
        rises: 10,
        age: 0,
        life: within([0.4, 0.6]),
        phase: within([-4, 4]),
      })
    }
  }

  update(dt: number) {
    for (const tongue of this.tongues) {
      tongue.age += dt
      const to = along(tongue, tongue.way, dt)
      const isFree = this.isOpen(to)
      if (isFree) Object.assign(tongue, to)
      const kept = isFree ? 1 - dt * SLOWS : STOPPED
      tongue.way = { x: tongue.way.x * kept, y: tongue.way.y * kept }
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
    turn: Math.atan2(-y - UPWARDS, -x) + Math.PI / 2 + sway,
  }
}

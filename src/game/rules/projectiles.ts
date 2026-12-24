import { along, angleOf, distance, stepAt, turnTo, type Point } from '../iso'
import type { BurstKind } from '../art/bursts'
import type { SoundId } from '../sfx'
import type { Harm } from './combat'
import type { Monster } from './monster'

export type ProjectileKind = 'bolt' | 'reply' | 'dart' | 'fireball' | 'arrow' | 'web'

interface Flight {
  // Cells a second
  speed: number
  // Pixels above the floor
  height: number
  // Seconds until it is spent, unless it ends at a spot
  life?: number
  // Aimed at the hero
  isHostile?: boolean
  isOverFurniture?: boolean
  // Cells to each side that its way must have clear, where it swings out
  berth?: number
  // To a monster
  harm: Harm
  // What it always does, unlike its shooter's blow
  damage?: number
  // What some send back in its place
  answer?: ProjectileKind
  // Seconds it slows the hero
  slows?: number
  // Cells around its end that burn
  blast?: number
  // As it sets off, and on a wall
  sound?: SoundId
  wallSound?: SoundId
  // What is seen where it hits
  burst?: BurstKind
}

export const FLIGHTS: Record<ProjectileKind, Flight> = {
  bolt: {
    speed: 12,
    height: 22,
    life: 0.85,
    harm: 'fire',
    sound: 'fire',
    wallSound: 'tink',
    burst: 'ember',
    answer: 'reply',
  },
  // A bolt on its way back to him
  reply: { speed: 10, height: 24, life: 1.2, isHostile: true, harm: 'fire' },
  dart: {
    speed: 7,
    height: 22,
    life: 2.2,
    isOverFurniture: true,
    berth: 0.23,
    harm: 'force',
    sound: 'zap',
    burst: 'spark',
  },
  fireball: { speed: 9, height: 24, harm: 'fire', blast: 2.4, sound: 'fire' },
  arrow: { speed: 9, height: 20, life: 1.4, isHostile: true, harm: 'blow', sound: 'slash' },
  web: {
    speed: 6,
    height: 8,
    life: 1.4,
    isHostile: true,
    harm: 'blow',
    damage: 2,
    slows: 2.5,
    burst: 'web',
  },
}

// Cells between two looks at what is in the way: less than the thinnest body
const LOOK_EVERY = 0.2
// A dart turns faster and flies faster the longer it is on its way
const TURN = 4
const TURN_GAIN = 10
const DART_GAIN = 10
const DART_SPEED = 13
// A dart without a monster ends this near the spot it was sent to
const AT_SPOT = 0.4

export interface Shot {
  damage: number
  isCritical?: boolean
  // Seconds before it starts
  delay?: number
  // Where it ends if nothing stops it
  end?: Point
  // What a dart steers for: a monster, else a spot
  prey?: Monster | undefined
  spot?: Point
}

export class Projectile {
  x: number
  y: number
  // Where it was one look ago: in the open, though rock has stopped it since
  last: Point
  age = 0
  delay: number
  isSpent = false
  prey: Monster | undefined
  private readonly spot: Point | undefined
  readonly damage: number
  readonly isCritical: boolean
  private readonly life: number
  private speed: number

  constructor(
    readonly kind: ProjectileKind,
    { x, y }: Point,
    // Radians, from +x towards +y
    public angle: number,
    { damage, isCritical = false, delay = 0, end, prey, spot }: Shot
  ) {
    const { speed, life = Infinity } = FLIGHTS[kind]
    this.x = x
    this.y = y
    this.last = { x, y }
    this.damage = damage
    this.isCritical = isCritical
    this.delay = delay
    this.life = end ? distance(this, end) / speed : life
    this.speed = speed
    this.prey = prey
    this.spot = spot
  }

  get flight() {
    return FLIGHTS[this.kind]
  }

  // Moves on in steps too short to pass anything, and gives back what `meet` finds in the way
  fly<Met>(dt: number, meet: (at: Point) => Met | undefined): Met | undefined {
    if (this.delay > 0) {
      this.delay -= dt
      return undefined
    }
    // Not past its end
    const flown = Math.min(dt, this.life - this.age)
    this.age += dt
    const target = this.prey ?? this.spot
    if (target) this.steer(dt, target)
    const steps = Math.ceil((this.speed * flown) / LOOK_EVERY)
    const way = stepAt(this.angle)
    for (let step = 0; step < steps; step++) {
      const met = meet(this)
      if (met) return met
      this.last = { x: this.x, y: this.y }
      Object.assign(this, along(this, way, (this.speed * flown) / steps))
    }
    if (this.age >= this.life) this.isSpent = true
    return undefined
  }

  private steer(dt: number, target: Point) {
    const turn = dt * (TURN + this.age * TURN_GAIN)
    const off = turnTo(this.angle, angleOf(this, target))
    this.angle += Math.max(-turn, Math.min(turn, off))
    this.speed = Math.min(DART_SPEED, this.speed + dt * DART_GAIN)
    if (!this.prey && distance(this, target) < AT_SPOT) this.isSpent = true
  }
}

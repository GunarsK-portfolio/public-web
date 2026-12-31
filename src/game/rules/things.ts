import type { TextureKey } from '../art/effects'
import type { Picture, Still } from '../art/pictures'
import { clamp, type Layer, type Point } from '../iso'
import { canStand, type Walk } from '../world/grid'
import type { Monster } from './monster'

// What it is drawn with
export type Art = TextureKey | Picture | Still
export const isPicture = (art: Art): art is Picture => typeof art !== 'string' && 'paint' in art

// Pixels a second at which one that lands bounces once more
const BOUNCES_AT = 20
// Seconds one takes to go that has to go before its time
const GOES = 0.25

export type ThingOptions = Partial<
  Omit<Thing, 'age' | 'isGone' | 'opacity' | 'step' | 'end' | 'remove'>
>

// A picture a script of an attack puts into the room: where it is, how it looks and how it moves on by itself
export class Thing {
  x = 0
  y = 0
  // Pixels above the floor, and to the right of its place
  height = 0
  aside = 0
  // Cells a second, pixels a second upwards, and radians a second
  vx = 0
  vy = 0
  rise = 0
  spin = 0
  // Pixels a second squared; the shares of its speed it keeps as it bounces and loses in a second
  gravity = 0
  bounce = 0
  drag = 0
  // The radius that turns back at a wall
  walls: number | undefined
  layer: Layer = 'prop'
  // In front of what stands at the same place, or behind it below zero
  z = 0
  scale = 1
  // Its width and height next to that
  sx = 1
  sy = 1
  turn = 0
  alpha = 1
  // Multiplied with its colours, or in place of them
  tint: string | undefined
  fill: string | undefined
  // The one in whose hands or on whose body it is: gone at once when that one's part in the attack ends
  holder: Monster | undefined
  // The hidden one it stands in for: as white as that while it is hit
  body: Monster | undefined
  // Its light is added to what is behind it
  glows = false
  // Takes the light of its place
  isLit = true
  // Lies on the floor, and there over the dark of the room
  isFlat = false
  isBright = false
  isMirrored = false
  isVisible = true
  // Seen out of the hero's sight too
  isSeen = false
  // Pixels of it that are down in the floor
  sunk = 0
  // Where on the picture its place is, from 0 to 1; at its foot, or in the middle of one that is flat
  origin: readonly [x: number, y: number] | undefined
  // Its shadow next to a hero's
  shadow = 0
  // Seconds it is there, and those at their end in which it fades
  life = Infinity
  fade = 0
  age = 0
  isGone = false
  // In every step; gone once it says so
  each: ((thing: Thing, dt: number) => boolean | void) | undefined
  // At each fall, with the pixels a second it came down at
  onLand: ((thing: Thing, speed: number) => void) | undefined
  onWall: ((thing: Thing, way: Point) => void) | undefined

  constructor(
    public art: Art,
    options: ThingOptions = {}
  ) {
    Object.assign(this, options)
  }

  get opacity() {
    return clamp(this.alpha * this.unfaded, 0, 1)
  }

  // The share its end has left of it so far
  private get unfaded() {
    const left = this.life - this.age
    return this.fade && left < this.fade ? left / this.fade : 1
  }

  step(dt: number, walk: Walk) {
    this.age += dt
    if (this.vx || this.vy) this.fly(dt, walk)
    this.turn += this.spin * dt
    if (this.rise || (this.gravity && this.height > 0)) this.fall(dt)
    if (this.each?.(this, dt) || this.age >= this.life) this.isGone = true
  }

  // Goes sooner than it would have, and fades from as it is now
  end(seconds = GOES) {
    const left = Math.min(seconds, this.life - this.age)
    this.fade = left / this.unfaded
    this.life = this.age + left
  }

  remove() {
    this.isGone = true
  }

  private fly(dt: number, walk: Walk) {
    const { x, y, vx, vy, walls } = this
    const to = { x: x + vx * dt, y: y + vy * dt }
    if (walls === undefined || canStand(walk, to, walls)) Object.assign(this, to)
    else {
      const isBesideX = !canStand(walk, { x: to.x, y }, walls)
      const isBesideY = !canStand(walk, { x, y: to.y }, walls)
      if (isBesideX || !isBesideY) this.vx *= -this.bounce
      if (isBesideY || !isBesideX) this.vy *= -this.bounce
      this.onWall?.(this, { x: vx, y: vy })
    }
    const kept = Math.max(0, 1 - this.drag * dt)
    this.vx *= kept
    this.vy *= kept
  }

  private fall(dt: number) {
    this.rise -= this.gravity * dt
    this.height += this.rise * dt
    if (this.height > 0 || this.rise >= 0) return
    const speed = -this.rise
    this.height = 0
    this.rise = speed * this.bounce > BOUNCES_AT ? speed * this.bounce : 0
    this.onLand?.(this, speed)
  }
}

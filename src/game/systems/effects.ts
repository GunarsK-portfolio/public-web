import type { GameObjects, Scene } from 'phaser'
import { numberIn, type GlowArt } from '../art/effects'
import { BLOOD, GOLD, LEAF, STEEL } from '../art/palette'
import { DEPTHS, ORIGIN, toScreen, type Point } from '../iso'
import type { NumberKind } from '../rules/fight'
import type { Lamp } from '../rules/light'
import { addGlow, addPicture, addShape, pictureAt } from './textures'

// The pixels it goes up are its rise
const NUMBERS: Record<NumberKind, { colour: string; scale: number; rise: number }> = {
  dealt: { colour: STEEL[3], scale: 1, rise: 16 },
  critical: { colour: GOLD[1], scale: 2, rise: 22 },
  taken: { colour: BLOOD[1], scale: 1, rise: 16 },
  healed: { colour: LEAF[1], scale: 1, rise: 16 },
}
// Seconds a number is seen, and those at its end in which it fades
const NUMBER_LIFE = 0.75
const NUMBER_FADE = 0.3

// The share of a push of the picture that is left a second later goes this fast
const SWINGS_BACK = 12

// Leaning left, upright and right
const FLAMES = ['flame-0', 'flame-1', 'flame-2'] as const

interface Rising {
  image: GameObjects.Image
  y: number
  way: number
  age: number
}

interface Flare extends Lamp {
  left: number
  life: number
}

interface Glow {
  image: GameObjects.Image
  scale: number
  phase: number
  flame?: GameObjects.Image | undefined
}

// Flames, glows, bursts of light, numbers and shakes; still pictures with reduced motion
export class Effects {
  private readonly glows: Glow[] = []
  private numbers: Rising[] = []
  private flares: Flare[] = []
  private tremor = { left: 0, pixels: 0 }
  private kicked = ORIGIN

  constructor(
    private readonly scene: Scene,
    private readonly isStill: boolean
  ) {}

  glow(x: number, y: number, art: GlowArt, flame?: GameObjects.Image) {
    const image = addGlow(this.scene, art).setPosition(x, y)
    this.glows.push({ image, scale: art.scale, phase: Math.random() * 10, flame })
    return image
  }

  // The flame first, then its glow
  flame(x: number, y: number, depth: number, scale = 1): [GameObjects.Image, GameObjects.Image] {
    const image = addShape(this.scene, FLAMES[1])
      .setPosition(x, y)
      .setOrigin(0.5, 1)
      .setDepth(depth)
      .setScale(scale)
    return [image, this.glow(x, y - 3, { key: 'glow', scale: 0.55 * scale, alpha: 0.5 }, image)]
  }

  // The light's own flicker, as a share of its power
  flickerAt(time: number) {
    const flicker = 0.05 * Math.sin(time * 7.3) + 0.03 * Math.sin(time * 17.1 + 1.3)
    return 0.92 + (this.isStill ? 0 : flicker)
  }

  // Whether more moves than the torches
  get isLively() {
    return this.numbers.length > 0 || this.flares.length > 0 || this.tremor.left > 0
  }

  // The bursts of light, as strong as they are now
  get lamps(): Lamp[] {
    return this.flares.map(({ left, life, ...lamp }) => ({
      ...lamp,
      power: (lamp.power * left) / life,
    }))
  }

  // Whole pixels the picture is off by in a shake and after a push
  get tremble(): Point {
    const { left, pixels } = this.tremor
    const off = () => (left > 0 ? (Math.random() * 2 - 1) * pixels : 0)
    return { x: Math.round(this.kicked.x + off()), y: Math.round(this.kicked.y + off()) }
  }

  readonly number = (kind: NumberKind, amount: number, at: Point, height: number) => {
    const key = `${kind}-${amount}`
    const { textures } = this.scene
    const { colour, scale, rise } = NUMBERS[kind]
    if (!textures.exists(key)) addPicture(textures, key, numberIn(amount, colour))
    const { x, y } = toScreen(at)
    const image = this.scene.add
      .image(Math.round(x + Math.random() * 8 - 4), 0, key)
      .setDepth(DEPTHS.number)
      .setScale(scale)
    const number = { image, y: Math.round(y - height), way: rise, age: 0 }
    // Two that land together would read as one
    while (this.numbers.some((other) => this.meets(number, other))) number.y--
    image.setY(this.heightOf(number))
    this.numbers.push(number)
  }

  readonly flare = ({ x, y }: Point, radius: number, power: number, seconds: number) => {
    this.flares.push({ x, y, radius, power, left: seconds, life: seconds })
  }

  readonly shake = (seconds: number, pixels: number) => {
    if (!this.isStill) this.tremor = { left: seconds, pixels }
  }

  readonly kick = (right: number, down: number) => {
    if (!this.isStill) this.kicked = { x: right, y: down }
  }

  // A light out of sight has no glow and its flame stands still
  update(time: number, dt: number) {
    this.tremor.left -= dt
    const kept = Math.max(0, 1 - dt * SWINGS_BACK)
    this.kicked = { x: this.kicked.x * kept, y: this.kicked.y * kept }
    for (const flare of this.flares) flare.left -= dt
    this.flares = this.flares.filter(({ left }) => left > 0)
    this.raise(dt)
    if (this.isStill) return
    for (const { image, scale, phase, flame } of this.glows) {
      if (!image.visible) continue
      const clock = time * 9 + phase
      image.setScale(scale * (0.94 + 0.08 * Math.sin(clock)))
      flame?.setTexture(pictureAt(FLAMES, clock))
    }
  }

  // Where a number is by now, or so many seconds on: up from its start, fast and then slower
  private heightOf({ y, way, age }: Rising, later = 0) {
    const left = this.isStill ? 0 : Math.max(0, 1 - (age + later) / NUMBER_LIFE)
    return Math.round(y - way * (1 - left ** 3))
  }

  // Whether a new number lies over an older one, or right beside it, before that one begins to fade
  private meets(number: Rising, older: Rising) {
    const [a, b] = [number.image, older.image]
    if (Math.abs(a.x - b.x) >= (a.displayWidth + b.displayWidth) / 2 + 2) return false
    const gapIn = (later: number) => this.heightOf(older, later) - this.heightOf(number, later)
    const now = gapIn(0)
    const then = gapIn(Math.max(0, NUMBER_LIFE - NUMBER_FADE - older.age))
    const room = (a.displayHeight + b.displayHeight) / 2
    // On one side now and on the other then, it passes through
    return Math.min(Math.abs(now), Math.abs(then)) < room || now > 0 !== then > 0
  }

  private raise(dt: number) {
    for (const number of this.numbers) {
      number.age += dt
      number.image
        .setY(this.heightOf(number))
        .setAlpha(Math.min(1, (NUMBER_LIFE - number.age) / NUMBER_FADE))
      if (number.age >= NUMBER_LIFE) number.image.destroy()
    }
    this.numbers = this.numbers.filter(({ age }) => age < NUMBER_LIFE)
  }
}

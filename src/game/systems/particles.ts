import { BlendModes, type GameObjects, type Scene } from 'phaser'
import { SPECK } from '../art/effects'
import {
  BLADE,
  BLOOD,
  BONE,
  FIRE,
  FROST,
  GOLD,
  GRAVE,
  JELLY,
  LEAF,
  MIST,
  SMOKE,
  STEEL,
  tintOf,
} from '../art/palette'
import { depthAt, FLATNESS, toScreen, type Point } from '../iso'
import type { BurstKind } from '../rules/fight'
import { addShape } from './textures'

type Span = readonly [least: number, most: number]

interface Recipe {
  count: number
  colours: readonly number[]
  // Pixels a second
  speed: Span
  // Seconds
  life: Span
  // In pixels, at first and at last
  size: readonly [first: number, last: number]
  // Pixels a second squared, down the screen
  gravity?: number
  glows?: boolean
}

const tints = (...colours: string[]) => colours.map(tintOf)

export type TrailKind = 'fireTrail' | 'dartTrail'

const RECIPES: Record<BurstKind | TrailKind, Recipe> = {
  ember: {
    count: 10,
    colours: tints(FIRE[2], FIRE[1], FIRE[3]),
    speed: [20, 70],
    life: [0.15, 0.4],
    size: [2, 0],
    glows: true,
  },
  spark: {
    count: 6,
    colours: tints(FROST[2], STEEL[3]),
    speed: [20, 60],
    life: [0.1, 0.3],
    size: [2, 0],
    glows: true,
  },
  ward: {
    count: 14,
    colours: tints(FROST[2], STEEL[3], FROST[1]),
    speed: [30, 70],
    life: [0.2, 0.5],
    size: [2, 0],
    glows: true,
  },
  mist: {
    count: 26,
    colours: tints(MIST[2], MIST[1], STEEL[3]),
    speed: [20, 80],
    life: [0.3, 0.7],
    size: [2.5, 0],
    gravity: -40,
    glows: true,
  },
  cut: {
    count: 8,
    colours: tints(STEEL[3], BLADE, BLOOD[0]),
    speed: [30, 90],
    life: [0.1, 0.25],
    size: [2, 0],
  },
  sweep: {
    count: 14,
    colours: tints(BLADE, STEEL[3]),
    speed: [40, 110],
    life: [0.12, 0.3],
    size: [2, 0],
    glows: true,
  },
  shove: {
    count: 12,
    colours: tints(GOLD[1], STEEL[3]),
    speed: [30, 80],
    life: [0.2, 0.4],
    size: [2, 0],
    glows: true,
  },
  breath: {
    count: 20,
    colours: tints(LEAF[1], LEAF[0], STEEL[3]),
    speed: [10, 40],
    life: [0.5, 0.9],
    size: [2, 0],
    gravity: -60,
    glows: true,
  },
  surge: {
    count: 30,
    colours: tints(FIRE[2], FIRE[1], STEEL[3]),
    speed: [30, 90],
    life: [0.3, 0.7],
    size: [2.5, 0],
    gravity: -40,
    glows: true,
  },
  blast: {
    count: 60,
    colours: tints(FIRE[3], FIRE[2], FIRE[1], FIRE[0]),
    speed: [40, 190],
    life: [0.3, 0.8],
    size: [3.5, 0],
    gravity: -40,
    glows: true,
  },
  smoke: {
    count: 22,
    colours: tints(...SMOKE),
    speed: [10, 50],
    life: [0.6, 1.2],
    size: [3, 5],
    gravity: -35,
  },
  bone: {
    count: 4,
    colours: tints(BONE[1], BONE[0]),
    speed: [20, 60],
    life: [0.2, 0.5],
    size: [2, 1],
    gravity: 120,
  },
  jelly: {
    count: 26,
    colours: tints(JELLY[1], JELLY[0], LEAF[1]),
    speed: [30, 90],
    life: [0.3, 0.7],
    size: [3, 0],
    gravity: 80,
  },
  rubble: {
    count: 14,
    colours: tints(STEEL[1], STEEL[0], BONE[0]),
    speed: [30, 110],
    life: [0.3, 0.7],
    size: [3, 1],
    gravity: 120,
  },
  grave: {
    count: 10,
    colours: tints(GRAVE[1], GRAVE[0]),
    speed: [10, 40],
    life: [0.3, 0.6],
    size: [2, 0],
  },
  web: {
    count: 10,
    colours: tints(BONE[1], STEEL[3]),
    speed: [10, 40],
    life: [0.3, 0.6],
    size: [2, 1],
  },
  potion: {
    count: 16,
    colours: tints(BLOOD[1], STEEL[3], BLOOD[0]),
    speed: [10, 40],
    life: [0.4, 0.8],
    size: [2, 0],
    gravity: -60,
    glows: true,
  },
  level: {
    count: 40,
    colours: tints(GOLD[1], GOLD[2], STEEL[3]),
    speed: [10, 50],
    life: [0.6, 1.2],
    size: [2, 0],
    gravity: -90,
    glows: true,
  },
  fireTrail: {
    count: 1,
    colours: tints(FIRE[2], FIRE[1], FIRE[0]),
    speed: [0, 15],
    life: [0.15, 0.35],
    size: [2.5, 0],
    gravity: -30,
    glows: true,
  },
  dartTrail: {
    count: 1,
    colours: tints(FROST[2], STEEL[3]),
    speed: [0, 6],
    life: [0.12, 0.25],
    size: [2, 0],
    glows: true,
  },
}
const MOST = 400
// The share of its speed one loses in a second
const SLOWS = 1.5

interface Particle {
  image: GameObjects.Image
  recipe: Recipe
  x: number
  y: number
  dx: number
  dy: number
  left: number
  life: number
}

// Chance here is the picture's own: drawn from the run's, it would change the fight
const within = ([least, most]: Span) => least + Math.random() * (most - least)

// Sparks, dust and trails, each a pixel or a few; spent ones are used again
export class Particles {
  private flying: Particle[] = []
  private readonly spare: GameObjects.Image[] = []

  constructor(private readonly scene: Scene) {}

  get isLively() {
    return this.flying.length > 0
  }

  // From a point of the level, so many pixels above the floor
  readonly burst = (kind: BurstKind | TrailKind, at: Point, height: number) => {
    const recipe = RECIPES[kind]
    const from = toScreen(at)
    // Those of one blend mode lie together, or each change between the two would be a draw call
    const depth = depthAt(at, recipe.glows ? 'spark' : 'dust')
    for (let i = 0; i < recipe.count && this.flying.length < MOST; i++) {
      const angle = Math.random() * 2 * Math.PI
      const speed = within(recipe.speed)
      const life = within(recipe.life)
      const colour = recipe.colours[Math.floor(Math.random() * recipe.colours.length)]
      const image = (this.spare.pop() ?? addShape(this.scene, 'speck'))
        .setVisible(true)
        .setBlendMode(recipe.glows ? BlendModes.ADD : BlendModes.NORMAL)
        .setDepth(depth)
        .setTint(colour)
      this.flying.push({
        image,
        recipe,
        x: from.x,
        y: from.y - height,
        dx: Math.cos(angle) * speed,
        // Flattened as the floor is
        dy: Math.sin(angle) * speed * FLATNESS,
        left: life,
        life,
      })
    }
  }

  update(dt: number) {
    for (const particle of this.flying) {
      const { image, recipe, life } = particle
      particle.left -= dt
      particle.dy += (recipe.gravity ?? 0) * dt
      particle.x += particle.dx * dt
      particle.y += particle.dy * dt
      particle.dx *= 1 - dt * SLOWS
      particle.dy *= 1 - dt * SLOWS
      const share = Math.max(0, particle.left / life)
      const [first, last] = recipe.size
      const size = Math.max(1, Math.round(last + (first - last) * share))
      image
        .setPosition(Math.round(particle.x), Math.round(particle.y))
        .setScale(size / SPECK)
        .setAlpha(Math.min(1, share * 1.6))
      if (particle.left <= 0) this.spare.push(image.setVisible(false))
    }
    this.flying = this.flying.filter(({ left }) => left > 0)
  }
}

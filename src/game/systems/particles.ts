import { BlendModes, type GameObjects, type Scene } from 'phaser'
import { RECIPES, type BurstKind, type Recipe, type Span } from '../art/bursts'
import { SPECK } from '../art/effects'
import { depthAt, FLATNESS, toScreen, type Point } from '../iso'
import { addShape } from './textures'

const MOST = 400
const SIZE = [2, 0] as const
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
  readonly burst = (kind: BurstKind, at: Point, height: number) => {
    const recipe: Recipe = RECIPES[kind]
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
      const [first, last] = recipe.size ?? SIZE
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

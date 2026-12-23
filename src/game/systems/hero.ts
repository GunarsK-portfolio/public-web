import { BlendModes, type GameObjects, type Scene } from 'phaser'
import { TINTS } from '../art/palette'
import { FALL_FPS, HERO_SHEETS } from '../art/sheets'
import { depthAt, pixelAt } from '../iso'
import type { Hero } from '../rules/hero'
import type { TintFor } from '../rules/light'
import { aidOf, type Aid, type Run } from '../run'
import { addFrame, addShape, frameAt, frameIn, IDLE_FPS, originOf, rangeOf } from './textures'

// The sprite never goes darker than this
const MIN_BRIGHTNESS = 0.7
const RINGS: Record<Aid, number> = { shield: TINTS.none, surge: TINTS.surge }

// The hero, his shadow, and the ring around his feet while something helps him
export class HeroView {
  private readonly image: GameObjects.Image
  private readonly shadow: GameObjects.Image
  private readonly ring: GameObjects.Image
  private idleTime = 0

  constructor(
    scene: Scene,
    private readonly hero: Hero,
    private readonly runOf: () => Run,
    private readonly tintFor: TintFor,
    private readonly isStill: boolean
  ) {
    this.shadow = addShape(scene, 'shadow')
    this.ring = addShape(scene, 'ring').setBlendMode(BlendModes.ADD)
    this.image = addFrame(scene, this.sheet, 0, 0, 0)
  }

  private get sheet() {
    return HERO_SHEETS[this.runOf().cls]
  }

  // Once the run has its new class
  changeClass() {
    this.hero.stride = this.sheet.meta.stride
    this.image.setOrigin(...originOf(this.sheet))
  }

  update(time: number, dt: number, brightness = 1) {
    const { hero } = this
    const run = this.runOf()
    this.idleTime = hero.isWalking || hero.action ? 0 : this.idleTime + dt
    // Rounded as the camera rounds them
    const at = pixelAt(hero)
    const tint = this.tintFor(Math.max(MIN_BRIGHTNESS, brightness))
    this.image
      .setTexture(...frameAt(this.sheet, this.frame()))
      .setPosition(at.x, at.y)
      .setDepth(depthAt(hero, 'body'))
      .setTint(hero.flash > 0 ? TINTS.hurt : tint)
    this.shadow.setPosition(at.x, at.y + 1).setDepth(depthAt(hero, 'shadow'))

    const aid = aidOf(run)
    this.ring.setVisible(aid !== undefined)
    if (!aid) return
    const left = run.until[aid] - run.time
    const pulse = this.isStill ? 0 : Math.sin(time * 8) * 0.2
    this.ring
      .setTint(RINGS[aid])
      .setPosition(at.x, at.y - 1)
      .setDepth(depthAt(hero, 'ring'))
      // It goes out in its last second
      .setAlpha(left > 1 ? 0.7 + pulse : left * 0.6)
  }

  private frame(): number {
    const { action, isWalking, gait, direction, flinch, downFor } = this.hero
    const { meta } = this.sheet
    const show = (animation: string, step: (count: number) => number) => {
      const range = rangeOf(meta.anims, animation)
      return frameIn(meta, range, direction, step(range[1]))
    }
    if (downFor !== undefined) return show('die', () => downFor * FALL_FPS)
    if (action) return show(action.animation, (count) => (action.time / action.length) * count)
    if (isWalking) return show('walk', (count) => gait * count)
    if (flinch > 0) return show('hit', () => 0)
    return show('idle', (count) => (this.idleTime * IDLE_FPS) % count)
  }
}

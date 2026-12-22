import { BlendModes, type GameObjects, type Scene } from 'phaser'
import type { SOFT } from '../art/effects'
import { FLAME_KEYS } from './textures'

// Above everything that stands in the level
const GLOW_DEPTH = 9000

interface Glow {
  image: GameObjects.Image
  scale: number
  phase: number
  flame?: GameObjects.Image | undefined
}

// Flames and the glow around lights; still pictures with reduced motion
export class Effects {
  private readonly glows: Glow[] = []

  constructor(
    private readonly scene: Scene,
    private readonly isStill: boolean
  ) {}

  glow(
    x: number,
    y: number,
    key: keyof typeof SOFT,
    scale: number,
    alpha: number,
    flame?: GameObjects.Image
  ) {
    const image = this.scene.add
      .image(x, y, key)
      .setBlendMode(BlendModes.ADD)
      .setScale(scale)
      .setAlpha(alpha)
      .setDepth(GLOW_DEPTH)
    this.glows.push({ image, scale, phase: Math.random() * 10, flame })
    return image
  }

  // The flame first, then its glow
  flame(x: number, y: number, depth: number, scale = 1): [GameObjects.Image, GameObjects.Image] {
    const image = this.scene.add
      .image(x, y, FLAME_KEYS[1])
      .setOrigin(0.5, 1)
      .setDepth(depth)
      .setScale(scale)
    return [image, this.glow(x, y - 3, 'glow', 0.55 * scale, 0.5, image)]
  }

  // The light's own flicker, as a share of its power
  flickerAt = (time: number) =>
    this.isStill ? 0.92 : 0.92 + 0.05 * Math.sin(time * 7.3) + 0.03 * Math.sin(time * 17.1 + 1.3)

  // A light out of sight has no glow and its flame stands still
  update(time: number) {
    if (this.isStill) return
    for (const { image, scale, phase, flame } of this.glows) {
      if (!image.visible) continue
      image.setScale(scale * (0.94 + 0.08 * Math.sin(time * 9 + phase)))
      flame?.setTexture(
        FLAME_KEYS[Math.floor(time * 9 + phase) % FLAME_KEYS.length] ?? FLAME_KEYS[1]
      )
    }
  }
}

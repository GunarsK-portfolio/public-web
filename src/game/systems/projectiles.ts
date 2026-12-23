import type { GameObjects, Scene } from 'phaser'
import { depthAt, pixelAt, stepAt, toScreen } from '../iso'
import type { Lamp } from '../rules/light'
import type { Projectile, ProjectileKind } from '../rules/projectiles'
import type { Particles, TrailKind } from './particles'
import { addShape, dropGone, pictureAt, type Reel } from './textures'

// How each kind is drawn
interface Flying {
  reel: Reel
  // Points the way it flies
  isTurned?: boolean
  trail?: TrailKind
  light?: Pick<Lamp, 'radius' | 'power'>
}

const FLYING: Record<ProjectileKind, Flying> = {
  bolt: {
    reel: ['bolt-0', 'bolt-1'],
    trail: 'fireTrail',
    light: { radius: 3.2, power: 0.75 },
  },
  dart: { reel: ['dart'], trail: 'dartTrail', light: { radius: 3.2, power: 0.4 } },
  fireball: {
    reel: ['fireball-0', 'fireball-1'],
    trail: 'fireTrail',
    light: { radius: 4.5, power: 1 },
  },
  arrow: { reel: ['arrow'], isTurned: true },
  web: { reel: ['web'] },
}
const FPS = 14
// Specks of a trail each second
const TRAIL = 60

// What flies, drawn while in sight
export class ProjectilesView {
  private readonly images = new Map<Projectile, GameObjects.Image>()

  constructor(
    private readonly scene: Scene,
    private readonly particles: Particles
  ) {}

  update(dt: number, shots: readonly Projectile[], isSeen: (shot: Projectile) => boolean) {
    for (const shot of shots) {
      const { kind, age, angle, flight } = shot
      const { reel, isTurned, trail } = FLYING[kind]
      const image = this.images.get(shot) ?? addShape(this.scene, reel[0])
      this.images.set(shot, image)
      image.setVisible(shot.delay <= 0 && isSeen(shot))
      if (!image.visible) continue
      const at = pixelAt(shot)
      const way = toScreen(stepAt(angle))
      image
        .setTexture(pictureAt(reel, age * FPS))
        .setPosition(at.x, at.y - flight.height)
        .setDepth(depthAt(shot, 'shot'))
      if (isTurned) image.setRotation(Math.atan2(way.y, way.x))
      else image.setFlipX(way.x < 0)
      if (trail && Math.random() < dt * TRAIL) this.particles.burst(trail, shot, flight.height)
    }
    dropGone(this.images, shots, (image) => image.destroy())
  }

  lampsOf(shots: readonly Projectile[]): Lamp[] {
    return shots.flatMap(({ kind, x, y, delay }) => {
      const { light } = FLYING[kind]
      return light && delay <= 0 ? [{ x, y, ...light }] : []
    })
  }
}

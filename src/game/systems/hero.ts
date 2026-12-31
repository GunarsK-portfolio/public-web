import { BlendModes, TintModes, type GameObjects, type Scene } from 'phaser'
import { TINTS, tintOf } from '../art/palette'
import { heroFrameOf, HERO_SHEETS, originOf } from '../art/sheets'
import { along, clamp, type Point } from '../iso'
import type { Hero } from '../rules/hero'
import { multiplyTints, type TintFor } from '../rules/light'
import { aidOf, type Aid, type Run } from '../run'
import { addFrame, addShape, frameAt, showsAt, standAt } from './textures'

// The sprite never goes darker than this
const MIN_BRIGHTNESS = 0.7
const RINGS: Record<Aid, number> = { shield: TINTS.none, surge: TINTS.surge }
// His shape shows through a boss before him, in one colour, or he would seem to stand before it; depth: how far over his own place, pace: how much of it comes or goes in a second
const THROUGH = { tint: tintOf('#8ea6ee'), alpha: 0.42, depth: 120, pace: 6 }
// Points of him in pixels from his feet, and which share of them is covered as it begins to show and as it shows in full
const HIM = [-6, 0, 6].flatMap((x) => [4, 12, 20, 28, 36].map((up) => ({ x, y: -up })))
const COVERED = [0.2, 0.6] as const

// The hero, his shadow, and the ring around his feet while something helps him
export class HeroView {
  private readonly image: GameObjects.Image
  private readonly through: GameObjects.Image
  private readonly shadow: GameObjects.Image
  private readonly ring: GameObjects.Image
  private shown = 0

  constructor(
    scene: Scene,
    private readonly hero: Hero,
    private readonly runOf: () => Run,
    private readonly tintFor: TintFor,
    private readonly isStill: boolean
  ) {
    this.shadow = addShape(scene, 'shadow')
    this.ring = addShape(scene, 'ring').setBlendMode(BlendModes.ADD)
    this.image = addFrame(scene, this.sheet, 0)
    this.through = addFrame(scene, this.sheet, 0).setTint(THROUGH.tint).setTintMode(TintModes.FILL)
  }

  private get sheet() {
    return HERO_SHEETS[this.runOf().cls]
  }

  // bosses: the pictures of all that may stand before him
  update(time: number, dt: number, brightness: number | undefined, bosses: GameObjects.Image[]) {
    const { hero } = this
    const run = this.runOf()
    const { lift, turn, tint, flash } = hero
    const light = this.tintFor(Math.max(MIN_BRIGHTNESS, brightness ?? 1))
    for (const image of [this.image, this.through])
      standAt(image, hero, 'body', lift)
        .setTexture(...frameAt(this.sheet, heroFrameOf(hero, run.cls)))
        .setOrigin(...originOf(this.sheet))
        .setRotation(turn)
    this.image.setTint(flash > 0 ? TINTS.hurt : tint ? multiplyTints(light, tintOf(tint)) : light)
    const wanted = this.coveredBy(bosses)
    this.shown += clamp(wanted - this.shown, -THROUGH.pace * dt, THROUGH.pace * dt)
    this.through.setAlpha(THROUGH.alpha * this.shown).depth += THROUGH.depth
    standAt(this.shadow, hero, 'shadow', -1)

    const aid = aidOf(run)
    this.ring.setVisible(aid !== undefined)
    if (!aid) return
    const left = run.until[aid] - run.time
    const pulse = this.isStill ? 0 : Math.sin(time * 8) * 0.2
    standAt(this.ring, hero, 'ring', 1)
      .setTint(RINGS[aid])
      // It goes out in its last second
      .setAlpha(left > 1 ? 0.7 + pulse : left * 0.6)
  }

  // How much of his shape is to show
  private coveredBy(bosses: GameObjects.Image[]) {
    const { image } = this
    const before = bosses.filter(({ depth }) => depth > image.depth)
    const isCovered = (at: Point) => before.some((other) => showsAt(other, along(image, at, 1)))
    const [begins, full] = COVERED
    return clamp((HIM.filter(isCovered).length / HIM.length - begins) / (full - begins), 0, 1)
  }
}

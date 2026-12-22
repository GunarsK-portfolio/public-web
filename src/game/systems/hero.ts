import type { GameObjects, Scene } from 'phaser'
import { HEROES, type Sheet } from '../art/sheets'
import { centreOf, depthAt, distance, nearest, toScreen, type Point } from '../iso'
import { Hero } from '../rules/hero'
import { tintFor } from '../rules/light'
import type { ActorMeta, HeroClass } from '../types'
import type { Walk } from '../world/grid'
import { isUsable, type Level, type LevelObject } from '../world/level'
import { addFrame, frameAt, originOf } from './textures'

const IDLE_FPS = 3
// How close an object must be to be used, and to be picked by the key
const REACH = 1.45
const KEY_REACH = 1.7
// The sprite never goes darker than this
const MIN_BRIGHTNESS = 0.7

// The hero in the level: his picture, and the object he is on his way to
export class HeroSystem {
  readonly hero: Hero
  private readonly image: GameObjects.Image
  private readonly shadow: GameObjects.Image
  private sheet: Sheet<ActorMeta>
  private goal: LevelObject | undefined
  private idleTime = 0

  constructor(
    scene: Scene,
    private readonly level: Level,
    walk: Walk,
    cls: HeroClass,
    private readonly use: (object: LevelObject) => void
  ) {
    const { cx, cy } = level.entrance
    const start = { x: cx + 0.5, y: cy + 1.5 }
    this.sheet = HEROES[cls]
    this.hero = new Hero(start, walk, this.sheet.meta.stride)
    this.shadow = scene.add.image(0, 0, 'shadow')
    this.image = addFrame(scene, this.sheet, 0, 0, 0)
  }

  // Where he stands in the level's picture
  get at(): Point {
    return toScreen(this.hero.x, this.hero.y)
  }

  // The object he is on his way to, else the one the key would use
  get target(): LevelObject | undefined {
    return this.goal ?? this.inReach()
  }

  setClass(cls: HeroClass) {
    this.sheet = HEROES[cls]
    this.hero.stride = this.sheet.meta.stride
    this.image.setOrigin(...originOf(this.sheet))
  }

  goTo(point: Point) {
    this.goal = undefined
    this.hero.goTo(point)
  }

  // Walks up to the object first
  goUse(object: LevelObject) {
    this.hero.goTo(centreOf(object))
    this.goal = object
  }

  useNearest() {
    const object = this.inReach()
    if (object) this.arrive(object)
  }

  update(dt: number, steer: Point | null) {
    if (steer) this.goal = undefined
    this.hero.update(dt, steer)
    this.idleTime = this.hero.isWalking ? 0 : this.idleTime + dt
    if (!this.goal) return
    if (distance(centreOf(this.goal), this.hero) < REACH) this.arrive(this.goal)
    else if (!this.hero.isWalking) this.goal = undefined
  }

  draw(brightness: number) {
    const { x, y, isWalking, gait, direction } = this.hero
    const [first, count] = this.sheet.meta.anims[isWalking ? 'walk' : 'idle'] ?? [0, 1]
    const step = Math.floor(isWalking ? gait * count : this.idleTime * IDLE_FPS) % count
    // Whole pixels, rounded as the camera rounds them
    const at = { x: Math.round(this.at.x), y: Math.round(this.at.y) }
    this.image
      .setTexture(...frameAt(this.sheet, first + direction * count + step))
      .setPosition(at.x, at.y)
      .setDepth(depthAt(x, y))
      .setTint(tintFor(Math.max(MIN_BRIGHTNESS, brightness)))
    this.shadow.setPosition(at.x, at.y + 1).setDepth(depthAt(x, y) - 1)
  }

  private inReach(): LevelObject | undefined {
    const awayOf = (object: LevelObject) => distance(centreOf(object), this.hero)
    const near = this.level.objects.filter(
      (object) => isUsable(object) && awayOf(object) < KEY_REACH
    )
    return nearest(near, awayOf)
  }

  private arrive(object: LevelObject) {
    this.goal = undefined
    this.hero.stop()
    this.hero.face(centreOf(object))
    this.use(object)
  }
}

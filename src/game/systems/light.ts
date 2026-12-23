import { Textures, type GameObjects, type Scene } from 'phaser'
import { rgbOf, TINTS, VOID } from '../art/palette'
import { cellOf, centreOf, DEPTHS, FLATNESS, HALF_W, toScreen, type Point } from '../iso'
import {
  brightnessAt,
  HERO_LIGHT,
  MEMORY_SHADE,
  shadeFor,
  staticLight,
  uprightFor,
  type Lamp,
  type TintFor,
} from '../rules/light'
import { look } from '../world/grid'
import { cellIndexAt, indexAt, isFloor, pointAt, type Level } from '../world/level'
import type { LevelView } from './level'

const SIGHT = 13
const SHADE_KEY = 'shade'
// Pixels beyond the window's edge still drawn: a sprite's size and the way to the next cell
const MARGIN = 96

// What the hero sees and how bright it is: a shade over the floor, a tint on what stands
export class Light {
  readonly explored: Uint8Array
  readonly inSight: Uint8Array
  private readonly brightness: Float32Array
  private still: Float32Array
  private readonly shade: Textures.CanvasTexture
  private readonly pixels: ImageData
  private lit = new Set<number>()
  // The upright pictures in sight, each with its cell
  private uprights: [cell: number, image: GameObjects.Image][] = []
  private from = -1

  constructor(
    private readonly scene: Scene,
    private readonly level: Level,
    private readonly view: LevelView,
    private readonly tintFor: TintFor
  ) {
    const { width, height } = level
    this.explored = new Uint8Array(width * height)
    this.inSight = new Uint8Array(width * height)
    this.brightness = new Float32Array(width * height)
    this.still = staticLight(level)

    const shade = scene.textures.createCanvas(SHADE_KEY, width, height)
    if (!shade) throw new Error('The shade could not be made')
    this.shade = shade
    this.pixels = shade.context.createImageData(width, height)
    const dark = [...rgbOf(VOID), 255]
    for (let cell = 0; cell < width * height; cell++) this.pixels.data.set(dark, cell * 4)

    // One pixel a cell, turned and flattened onto the floor's diamonds
    const image = scene.add
      .image(0, 0, SHADE_KEY)
      .setOrigin(0)
      .setRotation(Math.PI / 4)
      .setScale(HALF_W * Math.SQRT2)
    scene.add.container(0, 0, [image]).setScale(1, FLATNESS).setDepth(DEPTHS.shade)
  }

  // lamps: the lights that move, but the hero's own
  update(hero: Point, flicker: number, lamps: readonly Lamp[]) {
    const origin = cellOf(hero)
    const from = indexAt(this.level, origin.x, origin.y)
    if (from !== this.from) {
      this.from = from
      this.lookAround(origin)
    }
    const moving = [{ x: hero.x, y: hero.y, radius: HERO_LIGHT, power: 1 }, ...lamps]
    for (const cell of this.lit) {
      const at = centreOf(pointAt(this.level, cell))
      const brightness = brightnessAt((this.still[cell] ?? 0) * flicker, at, moving)
      this.brightness[cell] = brightness
      this.pixels.data[cell * 4 + 3] = shadeFor(brightness)
    }
    for (const [cell, image] of this.uprights)
      image.setTint(this.tintFor(uprightFor(this.brightness[cell] ?? 0)))
    this.shade.context.putImageData(this.pixels, 0, 0)
    // refresh() goes back to nearest under pixelArt, which would draw the light in bands
    this.shade.refresh().setFilter(Textures.FilterMode.LINEAR)
  }

  // At a point in sight; nothing out of it
  readonly brightnessAt = (point: Point): number | undefined => {
    const cell = cellIndexAt(this.level, point)
    return this.inSight[cell] ? this.brightness[cell] : undefined
  }

  // Has the next update look around again, as after the window changed its size or a light came or went
  readonly lookAgain = () => {
    this.still = staticLight(this.level)
    this.from = -1
  }

  destroy() {
    this.scene.textures.remove(SHADE_KEY)
  }

  private lookAround(origin: Point) {
    const { width, height } = this.level
    look(this.level, (x, y) => !isFloor(this.level, x, y), origin, SIGHT, this.inSight)

    // Walls beside floor in sight count as seen, or corners would drop out
    const lit = new Set<number>()
    for (let y = Math.max(1, origin.y - SIGHT); y <= Math.min(height - 2, origin.y + SIGHT); y++)
      for (let x = Math.max(1, origin.x - SIGHT); x <= Math.min(width - 2, origin.x + SIGHT); x++) {
        const cell = indexAt(this.level, x, y)
        if (!this.inSight[cell]) continue
        lit.add(cell)
        if (this.level.floor[cell] === null) continue
        for (const dy of [-width, 0, width])
          for (const dx of [-1, 0, 1])
            if (this.view.walls.has(cell + dy + dx)) lit.add(cell + dy + dx)
      }

    for (const cell of this.lit) if (!lit.has(cell)) this.pixels.data[cell * 4 + 3] = MEMORY_SHADE
    for (const cell of lit) this.explored[cell] = 1
    this.lit = lit
    this.show(origin)
  }

  // Draws what he sees or remembers, as far as the window reaches
  private show(origin: Point) {
    const at = toScreen(origin)
    const reachX = this.scene.scale.width / 2 + MARGIN
    const reachY = this.scene.scale.height / 2 + MARGIN
    this.uprights = []
    for (const [cell, arts] of this.view.cells) {
      if (!this.explored[cell]) continue
      const there = toScreen(pointAt(this.level, cell))
      const isNear = Math.abs(there.x - at.x) < reachX && Math.abs(there.y - at.y) < reachY
      const isLit = this.lit.has(cell)
      for (const { image, object, isGlow, isFlame } of arts) {
        image.setVisible(isNear && !object?.hidden && (isLit || !isGlow))
        if (!image.visible || isGlow) continue
        if (!isLit) image.setTint(TINTS.memory)
        else if (isFlame) image.clearTint()
        else this.uprights.push([cell, image])
      }
    }
  }
}

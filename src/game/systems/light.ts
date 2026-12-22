import { Textures, type GameObjects, type Scene } from 'phaser'
import { cellOf, centreOf, distance, HALF_H, HALF_W, toScreen, type Point } from '../iso'
import {
  brightnessAt,
  MEMORY_SHADE,
  MEMORY_TINT,
  shadeFor,
  staticLight,
  tintForUpright,
} from '../rules/light'
import { look } from '../world/grid'
import { indexAt, isFloor, pointAt, type Level } from '../world/level'
import type { LevelView } from './level'

const SIGHT = 13
const SHADE_KEY = 'shade'
const DARK = [5, 4, 10] as const
// Pixels beyond the window's edge still drawn: a sprite's size and the way to the next cell
const MARGIN = 96

// What the hero sees and how bright it is: a shade over the floor, a tint on what stands
export class Light {
  readonly explored: Uint8Array
  readonly brightness: Float32Array
  private readonly inSight: Uint8Array
  private readonly still: Float32Array
  private readonly shade: Textures.CanvasTexture
  private readonly pixels: ImageData
  private lit = new Set<number>()
  // The upright pictures in sight, each with its cell
  private uprights: [cell: number, image: GameObjects.Image][] = []
  private from = -1

  constructor(
    private readonly scene: Scene,
    private readonly level: Level,
    private readonly view: LevelView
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
    for (let cell = 0; cell < width * height; cell++) this.pixels.data.set([...DARK, 255], cell * 4)

    // One pixel a cell, turned and flattened onto the floor's diamonds
    const image = scene.add
      .image(0, 0, SHADE_KEY)
      .setOrigin(0)
      .setRotation(Math.PI / 4)
      .setScale(HALF_W * Math.SQRT2)
    scene.add
      .container(0, 0, [image])
      .setScale(1, HALF_H / HALF_W)
      .setDepth(1)
  }

  update(hero: Point, flicker: number) {
    const origin = cellOf(hero)
    const from = indexAt(this.level, origin.x, origin.y)
    if (from !== this.from) {
      this.from = from
      this.lookAround(origin)
    }
    for (const cell of this.lit) {
      const away = distance(centreOf(pointAt(this.level, cell)), hero)
      const brightness = brightnessAt(this.still[cell] ?? 0, flicker, away)
      this.brightness[cell] = brightness
      this.pixels.data[cell * 4 + 3] = shadeFor(brightness)
    }
    for (const [cell, image] of this.uprights)
      image.setTint(tintForUpright(this.brightness[cell] ?? 0))
    this.shade.context.putImageData(this.pixels, 0, 0)
    // refresh() goes back to nearest under pixelArt, which would draw the light in bands
    this.shade.refresh().setFilter(Textures.FilterMode.LINEAR)
  }

  // Has the next update look around again, as after the window changed its size
  readonly lookAgain = () => {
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
    const at = toScreen(origin.x, origin.y)
    const reachX = this.scene.scale.width / 2 + MARGIN
    const reachY = this.scene.scale.height / 2 + MARGIN
    this.uprights = []
    for (const [cell, arts] of this.view.cells) {
      if (!this.explored[cell]) continue
      const { x, y } = pointAt(this.level, cell)
      const there = toScreen(x, y)
      const isNear = Math.abs(there.x - at.x) < reachX && Math.abs(there.y - at.y) < reachY
      const isLit = this.lit.has(cell)
      for (const { image, object, isGlow, isFlame } of arts) {
        image.setVisible(isNear && !object?.hidden && (isLit || !isGlow))
        if (!image.visible || isGlow) continue
        if (!isLit) image.setTint(MEMORY_TINT)
        else if (isFlame) image.clearTint()
        else this.uprights.push([cell, image])
      }
    }
  }
}

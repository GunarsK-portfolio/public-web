import type { GameObjects, Scene } from 'phaser'
import { GLEAMS } from '../art/palette'
import { PROPS, TILES } from '../art/sheets'
import {
  along,
  cellsAround,
  centreOf,
  depthAt,
  DEPTHS,
  HALF_H,
  HALF_W,
  toScreen,
  type Point,
} from '../iso'
import { shineOf } from '../rules/light'
import type { FrameRange } from '../types'
import {
  FLAT,
  indexAt,
  isFloor,
  isTall,
  leanOf,
  pointAt,
  type Level,
  type LevelObject,
} from '../world/level'
import type { Effects } from './effects'
import { addFrame, boxOf, frameAt, lightUp, originOf, rangeOf, type Box } from './textures'

// Pixels the floor's texture reaches beyond its cells, for what a tile draws outside its own
const MARGIN = 32
// What a tall wall or prop covers: a hero so many cells behind it, and so many pixels beside or above its foot
const COVERS = { cells: 4, beside: 24, above: 54 }
// Pixels of its top that cover nothing
const TOP = 5
// A prop this high hides more than half of a hero a cell behind it
const TALL = 37
const FADED = 0.4

// One picture in a cell: upright ones take the light's tint, lights shine only while in sight
interface CellArt {
  image: GameObjects.Image
  isGlow?: boolean
  isFlame?: boolean
  object?: LevelObject
}

// What can hide the hero, and so many pixels it covers below its foot
interface Cover {
  image: GameObjects.Image
  below: number
}

// The box an object's drawing fills in the level's picture
interface ObjectArt extends Box {
  object: LevelObject
  cell: number
}

const isHung = ({ wall, blocks }: LevelObject) => wall !== undefined && !blocks

// The same cell always gets the same variant
const variant = (x: number, y: number, [first, count]: FrameRange) =>
  first + ((((x * 73856093) ^ (y * 19349663)) >>> 0) % count)

// The level's pictures: the floor in one texture, walls and props sorted by depth
export class LevelView {
  readonly cells = new Map<number, CellArt[]>()
  readonly walls = new Set<number>()
  // Those a visitor can read
  readonly readable: ObjectArt[] = []
  private readonly floor: GameObjects.RenderTexture
  private readonly covers = new Map<number, Cover>()
  private faded = new Set<GameObjects.Image>()
  private pointed: GameObjects.Image | undefined

  constructor(
    private readonly scene: Scene,
    private readonly level: Level,
    private readonly effects: Effects
  ) {
    this.floor = this.buildFloor()
    this.drawFloor()
    this.buildWalls()
    for (const object of level.objects) this.buildObject(object)
  }

  // Again when the browser gives back a lost WebGL context, which empties the texture
  readonly drawFloor = () => {
    this.floor.render()
  }

  // For the rest of the run, a lost context included: the texture keeps what was drawn on it
  readonly scorch = (point: Point) => {
    const at = toScreen(point)
    this.floor.stamp('scorch', undefined, at.x - this.floor.x, at.y - this.floor.y, {
      alpha: 0.85,
      scale: 1.2,
    })
    this.drawFloor()
  }

  openChest(chest: LevelObject) {
    this.imageOf(chest)?.setTexture(...frameAt(PROPS, rangeOf(PROPS.meta.index, 'chestOpen')[0]))
  }

  // The one under the mouse
  pointAt(target: unknown) {
    const art = this.readable.find(({ object }) => object === target)
    const image = art && this.imageOf(art.object)
    if (image === this.pointed) return
    if (this.pointed) lightUp(this.pointed)
    if (image) lightUp(image, GLEAMS.thing)
    this.pointed = image
  }

  // Tall walls and props between the camera and the hero let him show through
  update(hero: Point) {
    const at = toScreen(hero)
    const { cells, beside, above } = COVERS
    const now = new Set<GameObjects.Image>()
    for (let y = Math.floor(hero.y) - 1; y <= hero.y + cells; y++)
      for (let x = Math.floor(hero.x) - 1; x <= hero.x + cells; x++) {
        const cover = this.covers.get(indexAt(this.level, x, y))
        if (!cover || x + y + 1 <= hero.x + hero.y) continue
        const { image, below } = cover
        const down = image.y - at.y
        if (Math.abs(image.x - at.x) < beside && down < below && down > -above) now.add(image)
      }
    for (const image of this.faded) if (!now.has(image)) image.setAlpha(1)
    for (const image of now) image.setAlpha(FADED)
    this.faded = now
  }

  private imageOf(object: LevelObject) {
    const cell = this.cells.get(this.cellOf(object))
    return cell?.find((art) => art.object === object)?.image
  }

  // What hangs is seen and lit as its wall is
  private cellOf(object: LevelObject) {
    const { x, y, wall } = object
    if (!isHung(object)) return indexAt(this.level, x, y)
    return wall === 'west' ? indexAt(this.level, x - 1, y) : indexAt(this.level, x, y - 1)
  }

  private add(cell: number, art: CellArt) {
    art.image.setVisible(false)
    const there = this.cells.get(cell)
    if (there) there.push(art)
    else this.cells.set(cell, [art])
  }

  private buildFloor() {
    const { width, height, floor, setting } = this.level
    const x0 = -height * HALF_W - MARGIN
    const y0 = -MARGIN
    const [originX, originY] = originOf(TILES)
    const texture = this.scene.add
      .renderTexture(
        x0,
        y0,
        (width + height) * HALF_W + 2 * MARGIN,
        (width + height) * HALF_H + 2 * MARGIN
      )
      .setOrigin(0)
      .setDepth(DEPTHS.floor)
      .preserve(true)
    floor.forEach((kind, cell) => {
      if (kind === null) return
      const { x, y } = pointAt(this.level, cell)
      const at = toScreen(centreOf({ x, y }))
      const [key, frame] = frameAt(
        TILES,
        variant(x, y, rangeOf(TILES.meta.index[setting]?.floor, kind))
      )
      texture.stamp(key, frame, at.x - x0, at.y - y0, { originX, originY })
    })
    return texture
  }

  // A wall stands on each rock cell that touches floor, but for a place in water, which has none
  private buildWalls() {
    const { width, height, setting } = this.level
    const wall = TILES.meta.index[setting]?.wall
    if (!wall) return
    const floorAt = (x: number, y: number) => isFloor(this.level, x, y)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        if (floorAt(x, y) || !cellsAround({ x, y }, 1).some((near) => floorAt(near.x, near.y)))
          continue
        const isHigh = isTall(this.level, x, y)
        const cell = indexAt(this.level, x, y)
        const middle = centreOf({ x, y })
        const at = toScreen(middle)
        const frame = variant(x, y, rangeOf(wall, isHigh ? 'tall' : 'low'))
        const image = addFrame(this.scene, TILES, frame, at.x, at.y).setDepth(
          depthAt(middle, 'wall')
        )
        this.add(cell, { image })
        this.walls.add(cell)
        if (isHigh)
          this.covers.set(cell, { image, below: -boxOf(this.scene, TILES, frame).top - TOP })
      }
  }

  private buildObject(object: LevelObject) {
    const { kind, wall, content } = object
    const cell = this.cellOf(object)
    const middle = centreOf(object)
    const at = toScreen(along(middle, leanOf(object), 1))
    // The second frame faces the other wall, or a way in from the west or the east
    const { lair } = this.level
    const isBeside = object.x < lair.x || object.x >= lair.x + lair.w
    const isTurned = kind === 'seal' ? isBeside : wall === 'west'
    const frame = rangeOf(PROPS.meta.index, kind)[0] + Number(isTurned)
    // What hangs or lies there is under whoever stands in its cell
    const layer = FLAT.includes(kind) ? 'flat' : isHung(object) ? 'hung' : 'prop'
    const foot = layer === 'prop' ? middle : object
    const image = addFrame(this.scene, PROPS, frame, at.x, at.y).setDepth(depthAt(foot, layer))
    this.add(cell, { image, object })
    const { left, top, right, bottom } = boxOf(this.scene, PROPS, frame)
    if (layer === 'prop' && -top >= TALL) this.covers.set(cell, { image, below: -top - TOP })
    if (content) {
      this.readable.push({
        object,
        cell,
        left: at.x + left,
        top: at.y + top,
        right: at.x + right,
        bottom: at.y + bottom,
      })
    }

    const { flame, glow } = shineOf(object) ?? {}
    if (flame) {
      const top = at.y - flame.height
      const images = this.effects.flame(at.x, top, depthAt(foot, 'flame'), flame.scale)
      this.add(cell, { image: images[0], isFlame: true })
      this.add(cell, { image: images[1], isGlow: true })
    }
    if (glow) {
      const { key, height, right = 0, scale, alpha } = glow
      const image = this.effects.glow(at.x + right, at.y - height, key, scale, alpha)
      this.add(cell, { image, object, isGlow: true })
    }
  }
}

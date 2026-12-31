import type { GameObjects, Scene } from 'phaser'
import { GLEAMS } from '../art/palette'
import { originOf, PROPS, rangeOf, tileOf, TILES, variantAt } from '../art/sheets'
import { centreOf, depthAt, DEPTHS, HALF_H, HALF_W, toScreen, type Point } from '../iso'
import type { Gust } from '../rules/act'
import { shineOf } from '../rules/light'
import {
  fenceAt,
  FLAT,
  hasWall,
  indexAt,
  isTall,
  leanOf,
  pointAt,
  type Level,
  type LevelObject,
} from '../world/level'
import type { Effects } from './effects'
import { addFrame, boxOf, frameAt, lightUp, propFrame, standAt, type Box } from './textures'

// Pixels the floor's texture reaches beyond its cells, for what a tile draws outside its own
const MARGIN = 32
// What a tall wall or prop covers: a hero so many cells behind it, and so many pixels beside or above its foot
const COVERS = { cells: 4, beside: 24, above: 54 }
// Pixels of its top that cover nothing
const TOP = 5
// A prop this high hides more than half of a hero a cell behind it
const TALL = 37
const FADED = 0.4
// A flame that nothing blows on
const BURNS: Gust = { burns: 1, lean: 0 }

// One picture in a cell: upright ones take the light's tint, lights shine only while in sight
interface CellArt {
  image: GameObjects.Image
  isGlow?: boolean
  isFlame?: boolean
  object?: LevelObject
  // How opaque a glow is where nothing blows on its flame
  alpha?: number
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

// The level's pictures: the floor in one texture, walls and props sorted by depth
export class LevelView {
  readonly cells = new Map<number, CellArt[]>()
  readonly walls = new Set<number>()
  // Those a visitor can read
  readonly readable: ObjectArt[] = []
  private readonly floor: GameObjects.RenderTexture
  private readonly covers = new Map<number, Cover>()
  private faded = new Set<GameObjects.Image>()
  private blown = new Set<LevelObject>()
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
    this.imageOf(chest)?.setTexture(...frameAt(PROPS, propFrame('chestOpen')))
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

  // Bends and dims each flame as it is blown on, and has it burn again once it is not
  blow(gusts: ReadonlyMap<LevelObject, Gust>) {
    for (const object of this.blown) if (!gusts.has(object)) this.bend(object, BURNS)
    for (const [object, gust] of gusts) this.bend(object, gust)
    this.blown = new Set(gusts.keys())
  }

  private bend(object: LevelObject, { burns, lean }: Gust) {
    for (const art of this.cells.get(this.cellOf(object)) ?? []) {
      if (art.object !== object) continue
      const { image, isFlame, alpha } = art
      if (isFlame) image.setScale(image.scaleX, image.scaleX * burns).setRotation(lean)
      if (alpha !== undefined) image.setAlpha(alpha * burns)
    }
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
    const { width, height, floor } = this.level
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
    floor.forEach((_, index) => {
      const cell = pointAt(this.level, index)
      const tile = tileOf(this.level, cell)
      if (tile === undefined) return
      const at = toScreen(centreOf(cell))
      texture.stamp(...frameAt(TILES, tile), at.x - x0, at.y - y0, { originX, originY })
    })
    return texture
  }

  // A place in water has none
  private buildWalls() {
    const { floor, setting } = this.level
    const wall = TILES.meta.index[setting]?.wall
    if (!wall) return
    floor.forEach((_, cell) => {
      const { x, y } = pointAt(this.level, cell)
      if (!hasWall(this.level, { x, y })) return
      const isHigh = isTall(this.level, x, y)
      const frame =
        !isHigh && wall.fence
          ? wall.fence[0] + fenceAt(this.level, x, y)
          : variantAt({ x, y }, rangeOf(wall, isHigh ? 'tall' : 'low'))
      const image = standAt(addFrame(this.scene, TILES, frame), centreOf({ x, y }), 'wall')
      this.add(cell, { image })
      this.walls.add(cell)
      if (isHigh)
        this.covers.set(cell, { image, below: -boxOf(this.scene, TILES, frame).top - TOP })
    })
  }

  private buildObject(object: LevelObject) {
    const { kind, wall, content } = object
    const cell = this.cellOf(object)
    const middle = centreOf(object)
    const at = toScreen(centreOf(leanOf(object)))
    // The second frame faces the other wall, or a way in from the west or the east
    const { lair } = this.level
    const isBeside = object.x < lair.x || object.x >= lair.x + lair.w
    const isTurned = kind === 'seal' ? isBeside : wall === 'west'
    const frame = propFrame(kind) + Number(isTurned)
    // What hangs or lies there is under whoever stands in its cell
    const layer = FLAT.includes(kind) ? 'flat' : isHung(object) ? 'hung' : 'prop'
    const foot = layer === 'prop' ? middle : object
    const image = addFrame(this.scene, PROPS, frame)
      .setPosition(at.x, at.y)
      .setDepth(depthAt(foot, layer))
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
      this.add(cell, { image: images[0], object, isFlame: true })
      this.add(cell, { image: images[1], object, isGlow: true, alpha: images[1].alpha })
    }
    if (glow) {
      const { height, right = 0 } = glow
      const image = this.effects.glow(at.x + right, at.y - height, glow)
      this.add(cell, { image, object, isGlow: true, alpha: image.alpha })
    }
  }
}

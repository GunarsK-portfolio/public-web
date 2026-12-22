import type { GameObjects, Scene } from 'phaser'
import { PROPS, TILES } from '../art/sheets'
import { depthAt, HALF_H, HALF_W, toScreen, type Point } from '../iso'
import type { FrameRange } from '../types'
import {
  indexAt,
  isFloor,
  isTall,
  pointAt,
  type Level,
  type LevelObject,
  type PropKind,
} from '../world/level'
import type { Effects } from './effects'
import { addFrame, boxOf, frameAt, originOf, type Box } from './textures'

// Cells from a hung prop's cell to its wall
const TO_WALL: Partial<Record<PropKind, number>> = {
  torch: 0.46,
  banner: 0.46,
  tapestry: 0.47,
  diplomas: 0.47,
  shelf: 0.3,
  rack: 0.36,
  minis: 0.28,
}
const FLAT: PropKind[] = ['gold', 'bones']
const FADED = 0.4

// One picture in a cell: upright ones take the light's tint, lights shine only while in sight
interface CellArt {
  image: GameObjects.Image
  isGlow?: boolean
  isFlame?: boolean
  object?: LevelObject
}

// The box an object's drawing fills in the level's picture
interface ObjectArt extends Box {
  object: LevelObject
  cell: number
}

// The same cell always gets the same variant
const variant = (x: number, y: number, [first, count]: FrameRange) =>
  first + ((((x * 73856093) ^ (y * 19349663)) >>> 0) % count)

function frames(ranges: Record<string, FrameRange> | undefined, kind: string): FrameRange {
  const range = ranges?.[kind]
  if (!range) throw new Error(`The art has no ${kind}`)
  return range
}

// The level's pictures: the floor in one texture, walls and props sorted by depth
export class LevelView {
  readonly cells = new Map<number, CellArt[]>()
  readonly walls = new Set<number>()
  // Those a visitor can read
  readonly readable: ObjectArt[] = []
  private readonly floor: GameObjects.RenderTexture
  private readonly tall = new Map<number, GameObjects.Image>()
  private faded = new Set<GameObjects.Image>()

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

  openChest(chest: LevelObject) {
    const art = this.cells
      .get(indexAt(this.level, chest.x, chest.y))
      ?.find(({ object }) => object === chest)
    art?.image.setTexture(...frameAt(PROPS, frames(PROPS.meta.index, 'chestOpen')[0]))
  }

  // Tall walls between the camera and the hero let him show through
  update(hero: Point) {
    const at = toScreen(hero.x, hero.y)
    const now = new Set<GameObjects.Image>()
    for (let y = Math.floor(hero.y) - 1; y <= hero.y + 4; y++)
      for (let x = Math.floor(hero.x) - 1; x <= hero.x + 4; x++) {
        const wall = this.tall.get(indexAt(this.level, x, y))
        if (!wall || x + y + 1 <= hero.x + hero.y) continue
        if (Math.abs(wall.x - at.x) < 24 && wall.y - at.y < 42 && wall.y - at.y > -54) now.add(wall)
      }
    for (const wall of this.faded) if (!now.has(wall)) wall.setAlpha(1)
    for (const wall of now) wall.setAlpha(FADED)
    this.faded = now
  }

  private add(cell: number, art: CellArt) {
    art.image.setVisible(false)
    const there = this.cells.get(cell)
    if (there) there.push(art)
    else this.cells.set(cell, [art])
  }

  private buildFloor() {
    const { width, height, floor, setting } = this.level
    const x0 = -height * HALF_W - 32
    const y0 = -32
    const [originX, originY] = originOf(TILES)
    const texture = this.scene.add
      .renderTexture(x0, y0, (width + height) * HALF_W + 64, (width + height) * HALF_H + 80)
      .setOrigin(0)
      .setDepth(0)
      .preserve(true)
    floor.forEach((kind, cell) => {
      if (kind === null) return
      const { x, y } = pointAt(this.level, cell)
      const at = toScreen(x + 0.5, y + 0.5)
      const [key, frame] = frameAt(
        TILES,
        variant(x, y, frames(TILES.meta.index[setting]?.floor, kind))
      )
      texture.stamp(key, frame, at.x - x0, at.y - y0, { originX, originY })
    })
    return texture
  }

  // A wall stands on each rock cell that touches floor
  private buildWalls() {
    const { width, height, setting } = this.level
    const wall = TILES.meta.index[setting]?.wall
    const floorAt = (x: number, y: number) => isFloor(this.level, x, y)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const near = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => floorAt(x + dx, y + dy)))
        if (floorAt(x, y) || !near) continue
        const isHigh = isTall(this.level, x, y)
        const cell = indexAt(this.level, x, y)
        const at = toScreen(x + 0.5, y + 0.5)
        const frame = variant(x, y, frames(wall, isHigh ? 'tall' : 'low'))
        const image = addFrame(this.scene, TILES, frame, at.x, at.y).setDepth(depthAt(x + 1, y))
        this.add(cell, { image })
        this.walls.add(cell)
        if (isHigh) this.tall.set(cell, image)
      }
  }

  private buildObject(object: LevelObject) {
    const { kind, x, y, wall, blocks, brazier, content } = object
    // What hangs is seen and lit as its wall is
    const isHung = wall && !blocks
    const cell = indexAt(
      this.level,
      isHung && wall === 'west' ? x - 1 : x,
      isHung && wall === 'north' ? y - 1 : y
    )
    const off = wall ? (TO_WALL[kind] ?? 0) : 0
    const at = toScreen(
      x + 0.5 - (wall === 'west' ? off : 0),
      y + 0.5 - (wall === 'north' ? off : 0)
    )
    // The second frame faces the other wall
    const frame = frames(PROPS.meta.index, kind)[0] + (wall === 'west' ? 1 : 0)
    const image = addFrame(this.scene, PROPS, frame, at.x, at.y)
    if (FLAT.includes(kind)) image.setDepth(depthAt(x, y) - 4)
    else if (isHung) image.setDepth(depthAt(x, y) + 2)
    else image.setDepth(depthAt(x + 1, y) + 1)
    this.add(cell, { image, object })
    if (content) {
      const { left, top, right, bottom } = boxOf(this.scene, PROPS, frame)
      this.readable.push({
        object,
        cell,
        left: at.x + left,
        top: at.y + top,
        right: at.x + right,
        bottom: at.y + bottom,
      })
    }

    if (kind === 'torch') this.addFlame(cell, at.x, at.y - 33, depthAt(x, y) + 3)
    if (brazier) this.addFlame(cell, at.x, at.y - 47, depthAt(x + 1, y) + 3, 1.6)
    if (kind === 'shrine')
      this.add(cell, {
        image: this.effects.glow(at.x, at.y - 18, 'glowBlue', 0.9, 0.5),
        isGlow: true,
      })
    if (kind === 'seal')
      this.add(cell, {
        image: this.effects.glow(at.x, at.y - 22, 'glowRed', 1, 0.45),
        isGlow: true,
      })
  }

  private addFlame(cell: number, x: number, y: number, depth: number, scale?: number) {
    const [flame, glow] = this.effects.flame(x, y, depth, scale)
    this.add(cell, { image: flame, isFlame: true })
    this.add(cell, { image: glow, isGlow: true })
  }
}

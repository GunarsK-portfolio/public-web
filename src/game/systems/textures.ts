import { BlendModes, TintModes, type GameObjects, type Scene } from 'phaser'
import { SHAPES, SOFT, type GlowArt, type TextureKey } from '../art/effects'
import { penOn } from '../art/px'
import { PROPS, type Sheet } from '../art/sheets'
import { depthAt, DEPTHS, pixelAt, type Layer, type Point } from '../iso'
import type { FrameRange } from '../types'
import type { PropKind } from '../world/level'

const pageKey = (name: string, page: number) => `${name}-${page}`

export const pagesOf = ({ name, meta, urls }: Sheet) =>
  urls.map((url, page) => ({
    key: pageKey(name, page),
    url,
    frame: { frameWidth: meta.fw, frameHeight: meta.fh },
  }))
export type Page = ReturnType<typeof pagesOf>[number]

export const hasPage = ({ textures }: Scene, { key }: Page) => textures.exists(key)

export const hasSheet = (scene: Scene, sheet: Sheet) =>
  pagesOf(sheet).every((page) => hasPage(scene, page))

export function loadPage(scene: Scene, page: Page) {
  if (!hasPage(scene, page)) scene.load.spritesheet(page.key, page.url, page.frame)
}

// Frees its memory; nothing may show it any more
export function dropSheet(scene: Scene, sheet: Sheet) {
  for (const page of pagesOf(sheet)) if (hasPage(scene, page)) scene.textures.remove(page.key)
}

// Where frame i of a sheet is: its page's texture and its number there
export const frameAt = ({ name, meta }: Sheet, i: number): [key: string, frame: number] => [
  pageKey(name, Math.floor(i / meta.perPage)),
  i % meta.perPage,
]

export function rangeOf(ranges: Record<string, FrameRange> | undefined, kind: string): FrameRange {
  const range = ranges?.[kind]
  if (!range) throw new Error(`The art has no ${kind}`)
  return range
}

export const propFrame = (kind: PropKind) => rangeOf(PROPS.meta.index, kind)[0]

export const originOf = ({ meta }: Sheet): [x: number, y: number] => [
  meta.ax / meta.fw,
  meta.ay / meta.fh,
]

// A picture of a sheet's frame, standing on its point of the ground
export const addFrame = (scene: Scene, sheet: Sheet, i: number): GameObjects.Image =>
  scene.add.image(0, 0, ...frameAt(sheet, i)).setOrigin(...originOf(sheet))

export const addShape = (scene: Scene, key: TextureKey): GameObjects.Image =>
  scene.add.image(0, 0, key)

// On a point of the level, so many pixels above the floor, in whole pixels as the camera rounds them
export function standAt(image: GameObjects.Image, point: Point, layer: Layer, height = 0) {
  const { x, y } = pixelAt(point)
  return image.setPosition(x, y - height).setDepth(depthAt(point, layer))
}

// Shines in that colour, however dark it is there; without one only the light's tint is left
export const lightUp = (image: GameObjects.Image, colour = 0) =>
  image.setTint2(colour).setTintMode(TintModes.MULTIPLY_ADD)

// One picture after another
export type Reel = readonly [TextureKey, ...TextureKey[]]
export const pictureAt = (reel: Reel, step: number) =>
  reel[Math.floor(step) % reel.length] ?? reel[0]

export const addGlow = (scene: Scene, { key, scale, alpha }: GlowArt) =>
  addShape(scene, key)
    .setBlendMode(BlendModes.ADD)
    .setScale(scale)
    .setAlpha(alpha)
    .setDepth(DEPTHS.glow)

// Takes away the pictures of what is no longer there
export function dropGone<Thing, Look>(
  looks: Map<Thing, Look>,
  things: readonly Thing[],
  destroy: (look: Look) => void
) {
  for (const [thing, look] of looks) {
    if (things.includes(thing)) continue
    destroy(look)
    looks.delete(thing)
  }
}

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

const boxes = new Map<string, Box>()

// The box around what a frame draws, from the point it stands on
export function boxOf({ textures }: Scene, sheet: Sheet, i: number): Box {
  const id = `${sheet.name}-${i}`
  const known = boxes.get(id)
  if (known) return known
  const { fw, fh, ax, ay } = sheet.meta
  const { cutX, cutY, source } = textures.getFrame(...frameAt(sheet, i))
  const pen = penOn(fw, fh)
  pen.drawImage(source.image as HTMLImageElement, cutX, cutY, fw, fh, 0, 0, fw, fh)
  const { data } = pen.getImageData(0, 0, fw, fh)
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  for (let pixel = 0; pixel < fw * fh; pixel++) {
    if (!data[pixel * 4 + 3]) continue
    const x = (pixel % fw) - ax
    const y = Math.floor(pixel / fw) - ay
    box.left = Math.min(box.left, x)
    box.top = Math.min(box.top, y)
    box.right = Math.max(box.right, x + 1)
    box.bottom = Math.max(box.bottom, y + 1)
  }
  boxes.set(id, box)
  return box
}

// The pictures drawn in code; they outlive a new run
export function paintEffects({ textures }: Scene) {
  if (textures.exists('shadow')) return
  for (const [key, paint] of Object.entries({ ...SHAPES, ...SOFT }))
    textures.addCanvas(key, paint())
}

import { BlendModes, TintModes, type GameObjects, type Scene, type Textures } from 'phaser'
import { SHAPES, SOFT, type GlowArt, type TextureKey } from '../art/effects'
import type { Still } from '../art/pictures'
import { penOn, pixelsOf } from '../art/px'
import { originOf, pageAt, PROPS, rangeOf, type Sheet } from '../art/sheets'
import { clamp, depthAt, DEPTHS, pixelAt, type Layer, type Point } from '../iso'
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

// Frees its memory; nothing may show any of it any more
export function dropSheet(scene: Scene, sheet: Sheet) {
  for (const page of pagesOf(sheet)) if (hasPage(scene, page)) scene.textures.remove(page.key)
}

// One painted in code that stays as it is: Phaser's own addCanvas would read it back and keep a copy
export const addPicture = (
  textures: Textures.TextureManager,
  key: string,
  canvas: HTMLCanvasElement
) => textures.create(key, canvas)?.add('__BASE', 0, 0, 0, canvas.width, canvas.height)

// Where frame i of a sheet is: its page's texture and its number there
export function frameAt(sheet: Sheet, i: number): [key: string, frame: number] {
  const [page, frame] = pageAt(sheet, i)
  return [pageKey(sheet.name, page), frame]
}

export const propFrame = (kind: PropKind) => rangeOf(PROPS.meta.index, kind)[0]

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

// How much of a shadow is left under what is so many pixels above it
export const shadeAt = (height: number) => clamp(1 - height / 400, 0.35, 1)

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

// A frame of a sheet on a canvas of its own
export function penOfFrame({ textures }: Scene, { sheet, frame }: Still) {
  const { fw, fh } = sheet.meta
  const { cutX, cutY, source } = textures.getFrame(...frameAt(sheet, frame))
  const pen = penOn(fw, fh)
  pen.drawImage(source.image as HTMLImageElement, cutX, cutY, fw, fh, 0, 0, fw, fh)
  return pen
}

const boxes = new Map<string, Box>()

// The box around what a frame draws, from the point it stands on
export function boxOf(scene: Scene, sheet: Sheet, i: number): Box {
  const id = `${sheet.name}-${i}`
  const known = boxes.get(id)
  if (known) return known
  const { fw, fh, ax, ay } = sheet.meta
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  pixelsOf(penOfFrame(scene, { sheet, frame: i }), 0, 0, fw, fh).forEach((pixel, at) => {
    if (!pixel) return
    const x = (at % fw) - ax
    const y = Math.floor(at / fw) - ay
    box.left = Math.min(box.left, x)
    box.top = Math.min(box.top, y)
    box.right = Math.max(box.right, x + 1)
    box.bottom = Math.max(box.bottom, y + 1)
  })
  boxes.set(id, box)
  return box
}

// Of a sheet's page or a painted picture every so many pixels across and down, all read at once
const SPARSE = 4
const masks = new WeakMap<Textures.TextureSource, Uint32Array>()

function maskOf(source: Textures.TextureSource): Uint32Array {
  const known = masks.get(source)
  if (known) return known
  const [wide, high] = [Math.ceil(source.width / SPARSE), Math.ceil(source.height / SPARSE)]
  const pen = penOn(wide, high)
  pen.imageSmoothingEnabled = false
  const image = source.image as HTMLImageElement
  pen.drawImage(image, 0, 0, wide * SPARSE, high * SPARSE, 0, 0, wide, high)
  const mask = pixelsOf(pen, 0, 0, wide, high)
  masks.set(source, mask)
  return mask
}

// Reads the page of a frame before showsAt asks for it: the first time takes as long as a picture
export const readPage = ({ textures }: Scene, { sheet, frame }: Still) =>
  maskOf(textures.getFrame(...frameAt(sheet, frame)).source)

// Whether it shows something at a point of the level's picture, to within those pixels
export function showsAt(image: GameObjects.Image, { x, y }: Point) {
  const { cutX, cutY, cutWidth, cutHeight, source } = image.frame
  const at = image.getLocalPoint(x, y)
  if (!(at.x >= 0 && at.y >= 0 && at.x < cutWidth && at.y < cutHeight)) return false
  const row = Math.floor((cutY + at.y) / SPARSE) * Math.ceil(source.width / SPARSE)
  return Boolean(maskOf(source)[row + Math.floor((cutX + at.x) / SPARSE)])
}

// The pictures drawn in code; they outlive a new run
export function paintEffects({ textures }: Scene) {
  if (textures.exists('shadow')) return
  for (const [key, paint] of Object.entries({ ...SHAPES, ...SOFT }))
    addPicture(textures, key, paint())
}

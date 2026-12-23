import { BlendModes, TintModes, type GameObjects, type Scene } from 'phaser'
import type { Sheet } from '../art/sheets'
import type { ActorMeta, FrameRange } from '../types'
import { SHAPES, SOFT, type TextureKey } from '../art/effects'
import { penOn } from '../art/px'
import { DEPTHS } from '../iso'

const pageKey = (name: string, page: number) => `${name}-${page}`

export function loadSheet(scene: Scene, { name, meta, urls }: Sheet) {
  urls.forEach((url, page) => {
    if (scene.textures.exists(pageKey(name, page))) return
    scene.load.spritesheet(pageKey(name, page), url, { frameWidth: meta.fw, frameHeight: meta.fh })
  })
}

export const hasSheet = ({ textures }: Scene, { name, meta }: Sheet) =>
  textures.exists(pageKey(name, meta.pages - 1))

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

// Pictures a second of a body that only breathes
export const IDLE_FPS = 3

// The frame of an animation so many steps in, facing that way; past its end the last one
export const frameIn = (
  { dirs }: ActorMeta,
  [first, count]: FrameRange,
  direction: number,
  step: number
) => first + (direction % dirs) * count + Math.min(count - 1, Math.floor(step))

export const originOf = ({ meta }: Sheet): [x: number, y: number] => [
  meta.ax / meta.fw,
  meta.ay / meta.fh,
]

// A picture of a sheet's frame, standing on (x, y)
export const addFrame = (
  scene: Scene,
  sheet: Sheet,
  i: number,
  x: number,
  y: number
): GameObjects.Image => scene.add.image(x, y, ...frameAt(sheet, i)).setOrigin(...originOf(sheet))

export const addShape = (scene: Scene, key: TextureKey): GameObjects.Image =>
  scene.add.image(0, 0, key)

// Shines in that colour, however dark it is there; without one only the light's tint is left
export const lightUp = (image: GameObjects.Image, colour = 0) =>
  image.setTint2(colour).setTintMode(TintModes.MULTIPLY_ADD)

// One picture after another
export type Reel = readonly [TextureKey, ...TextureKey[]]
export const pictureAt = (reel: Reel, step: number) =>
  reel[Math.floor(step) % reel.length] ?? reel[0]

export const addGlow = (
  scene: Scene,
  x: number,
  y: number,
  key: keyof typeof SOFT,
  scale: number,
  alpha: number
): GameObjects.Image =>
  addShape(scene, key)
    .setPosition(x, y)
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
  const drawn = Array.from({ length: fw * fh }, (_, pixel) => pixel).filter((p) => data[p * 4 + 3])
  const xs = drawn.map((pixel) => pixel % fw)
  const ys = drawn.map((pixel) => Math.floor(pixel / fw))
  const box = {
    left: Math.min(...xs) - ax,
    top: Math.min(...ys) - ay,
    right: Math.max(...xs) + 1 - ax,
    bottom: Math.max(...ys) + 1 - ay,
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

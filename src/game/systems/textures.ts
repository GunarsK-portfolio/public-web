import type { GameObjects, Scene } from 'phaser'
import type { Sheet } from '../art/sheets'
import { flame, SOFT } from '../art/effects'
import { penOn } from '../art/px'

const pageKey = (name: string, page: number) => `${name}-${page}`

export function loadSheet(scene: Scene, { name, meta, urls }: Sheet) {
  urls.forEach((url, page) => {
    if (scene.textures.exists(pageKey(name, page))) return
    scene.load.spritesheet(pageKey(name, page), url, { frameWidth: meta.fw, frameHeight: meta.fh })
  })
}

// Where frame i of a sheet is: its page's texture and its number there
export const frameAt = ({ name, meta }: Sheet, i: number): [key: string, frame: number] => [
  pageKey(name, Math.floor(i / meta.perPage)),
  i % meta.perPage,
]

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

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

// The box around what a frame draws, from the point it stands on
export function boxOf({ textures }: Scene, sheet: Sheet, i: number): Box {
  const { fw, fh, ax, ay } = sheet.meta
  const { cutX, cutY, source } = textures.getFrame(...frameAt(sheet, i))
  const pen = penOn(fw, fh)
  pen.drawImage(source.image as HTMLImageElement, cutX, cutY, fw, fh, 0, 0, fw, fh)
  const { data } = pen.getImageData(0, 0, fw, fh)
  const drawn = Array.from({ length: fw * fh }, (_, pixel) => pixel).filter((p) => data[p * 4 + 3])
  const xs = drawn.map((pixel) => pixel % fw)
  const ys = drawn.map((pixel) => Math.floor(pixel / fw))
  return {
    left: Math.min(...xs) - ax,
    top: Math.min(...ys) - ay,
    right: Math.max(...xs) + 1 - ax,
    bottom: Math.max(...ys) + 1 - ay,
  }
}

// Leaning left, upright and right
export const FLAME_KEYS = ['flame-0', 'flame-1', 'flame-2'] as const

// The pictures drawn in code; they outlive a new run
export function paintEffects({ textures }: Scene) {
  if (textures.exists('shadow')) return
  FLAME_KEYS.forEach((key, i) => textures.addCanvas(key, flame(i - 1)))
  for (const [key, paint] of Object.entries(SOFT)) textures.addCanvas(key, paint())
}

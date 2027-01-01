import { BlendModes, TintModes, type GameObjects, type Scene, type Textures } from 'phaser'
import { GLEAMS, TINTS, tintOf } from '../art/palette'
import { Px } from '../art/px'
import { clamp, DEPTHS } from '../iso'
import { multiplyTints, type TintFor } from '../rules/light'
import type { Stage } from '../rules/stage'
import { isPicture, type Art, type Thing } from '../rules/things'
import {
  addPicture,
  addShape,
  dropGone,
  frameAt,
  lightUp,
  penOfFrame,
  readPage,
  shadeAt,
  standAt,
} from './textures'

// Milliseconds of each frame in which it paints ahead
const AHEAD = 3
// Pixels of painted pictures it keeps for their next use, some 40 MB of them
const KEPT = 5e6
// How bright one is that is seen out of his sight
const UNSEEN = 0.6
// The depths of what is flat, under the dark of the room and over it
const FLAT = { under: DEPTHS.floor + 0.5, over: DEPTHS.shade + 0.5 }

interface Look {
  image: GameObjects.Image
  shadow?: GameObjects.Image | undefined
}

// Of a painted picture: how large it is, and which one was painted last of those that change while they are shown
interface Painted {
  pixels: number
  version: number | undefined
}

// What the scripts of the attacks put into the room
export class ThingsView {
  private readonly looks = new Map<Thing, Look>()
  // By key, the one shown longest ago first
  private readonly painted = new Map<string, Painted>()

  constructor(
    private readonly scene: Scene,
    private readonly tintFor: TintFor
  ) {}

  update(stage: Stage, brightnessAt: (thing: Thing) => number | undefined, pointedAt: unknown) {
    // A page takes all the time there is in a frame
    const unread = stage.unread.shift()
    if (unread) readPage(this.scene, unread)
    else this.paintAhead(stage.awaited)
    // A shot may have felled a boss since the last step of the stage
    const things = stage.things.filter(({ isGone }) => !isGone)
    for (const thing of things)
      this.draw(thing, brightnessAt(thing), thing.body !== undefined && thing.body === pointedAt)
    dropGone(this.looks, things, ({ image, shadow }) => {
      image.destroy()
      shadow?.destroy()
    })
    this.forget(things)
  }

  destroy() {
    for (const key of this.painted.keys()) this.scene.textures.remove(key)
  }

  // Those that stand for a boss, unless they fade away
  get bodies() {
    return [...this.looks].flatMap(([{ body }, { image }]) =>
      body && image.visible && image.alpha > 0.5 ? [image] : []
    )
  }

  // A few in each frame, so that none is late when its moment comes
  private paintAhead(awaited: Stage['awaited']) {
    const until = performance.now() + AHEAD
    for (const [key, picture] of awaited) {
      if (performance.now() > until) return
      awaited.delete(key)
      this.textureOf(picture)
    }
  }

  // Of what is not shown: those that change at once, and the oldest of the others once there are too many
  private forget(things: readonly Thing[]) {
    const shown = new Set(things.map(({ art }) => isPicture(art) && art.key))
    let kept = 0
    for (const { pixels } of this.painted.values()) kept += pixels
    for (const [key, { pixels, version }] of this.painted) {
      if (shown.has(key) || (version === undefined && kept <= KEPT)) continue
      this.painted.delete(key)
      this.scene.textures.remove(key)
      kept -= pixels
    }
  }

  private textureOf(art: Art): [key: string, frame?: number] {
    if (typeof art === 'string') return [art]
    if (!isPicture(art)) return frameAt(art.sheet, art.frame)
    const { key, width, height, paint, version } = art
    const { textures } = this.scene
    const paintOn = (px: Px) => paint(px, px.pen, (still) => penOfFrame(this.scene, still))
    const was = this.painted.get(key)
    if (!was) {
      const px = new Px(width, height)
      paintOn(px)
      if (version === undefined) addPicture(textures, key, px.canvas)
      else textures.addCanvas(key, px.canvas)
    } else if (was.version !== version) {
      const texture = textures.get(key) as Textures.CanvasTexture
      texture.context.clearRect(0, 0, width, height)
      paintOn(new Px(width, height, texture.context))
      texture.refresh()
    }
    // The last of them now
    this.painted.delete(key)
    this.painted.set(key, { pixels: width * height, version })
    return [key]
  }

  private draw(thing: Thing, brightness: number | undefined, isPointedAt: boolean) {
    const { height, aside, scale, sx, sy, isMirrored, turn, glows, isFlat, isBright, z } = thing
    const [key, frame] = this.textureOf(thing.art)
    const look = this.looks.get(thing) ?? { image: this.scene.add.image(0, 0, key, frame) }
    this.looks.set(thing, look)
    const { image } = look
    const isSeen = thing.isVisible && (brightness !== undefined || thing.isSeen)
    look.shadow?.setVisible(isSeen)
    image.setVisible(isSeen)
    if (!isSeen) return

    const [originX, originY] = thing.origin ?? (isFlat ? [0.5, 0.5] : [0.5, 1])
    standAt(image.setTexture(key, frame), thing, thing.layer, height)
      .setOrigin(originX, originY)
      .setScale(scale * sx * (isMirrored ? -1 : 1), scale * sy)
      .setRotation(turn)
      .setAlpha(thing.opacity)
      .setBlendMode(glows ? BlendModes.ADD : BlendModes.NORMAL)
    image.x += Math.round(aside)
    image.setDepth(isFlat ? (isBright ? FLAT.over : FLAT.under) + z / 1000 : image.depth + z)
    this.sink(image, thing, originY)

    // What lies under the room's dark takes its light from that
    const isLit = thing.isLit && !glows && (!isFlat || isBright)
    const light = isLit ? this.tintFor(brightness ?? UNSEEN) : TINTS.none
    const { tint, fill, body } = thing
    const isHit = body !== undefined && body.flash > 0
    const colour = isHit && !body.isWide ? TINTS.none : fill && tintOf(fill)
    if (colour) image.setTint(colour).setTintMode(TintModes.FILL)
    else {
      image.setTint(tint ? multiplyTints(light, tintOf(tint)) : light)
      // As the body itself would
      lightUp(image, isPointedAt !== isHit ? GLEAMS.foe : undefined)
    }

    if (!thing.shadow) return
    look.shadow ??= addShape(this.scene, 'shadow')
    standAt(look.shadow, thing, 'shadow', -1).setAlpha(thing.opacity)
    look.shadow.setScale(thing.shadow * shadeAt(height)).x += Math.round(aside)
  }

  // As deep in the floor as it is, cut off there
  private sink(image: GameObjects.Image, { sunk, scale, sy }: Thing, originY: number) {
    if (!sunk) {
      if (image.isCropped) image.setCrop()
      return
    }
    const { width, height } = image.frame
    image.y += Math.round(sunk)
    image.setCrop(0, 0, width, clamp(height * originY - sunk / (scale * sy), 0, height))
  }
}

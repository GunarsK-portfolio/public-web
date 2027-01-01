import type { GameObjects, Scene } from 'phaser'
import { Flames, lookOf, type Jet } from '../art/flames'
import type { Point } from '../iso'
import { FIRE_RADIUS, FIRE_SECONDS, type Fire } from '../rules/fight'
import { addShape, pictureAt, standAt } from './textures'

const TONGUES = ['tongue-0', 'tongue-1', 'tongue-2', 'tongue-3'] as const
const BANES = ['bane-0', 'bane-1', 'bane-2', 'bane-3'] as const
// A patch puts out no more of them in its last moment
const DIES_DOWN = 0.3

// The flames over what burns, each image used again for the next tongue
export class FlamesView {
  private readonly flames: Flames
  private readonly images: GameObjects.Image[] = []

  constructor(
    private readonly scene: Scene,
    isOpen: (at: Point) => boolean,
    isFree: (at: Point) => boolean,
    private readonly isStill: boolean
  ) {
    this.flames = new Flames(isOpen, isFree)
  }

  get isLively() {
    return this.flames.tongues.length > 0
  }

  update(dt: number, fires: readonly Fire[], jets: Iterable<Jet>, isSeen: (at: Point) => boolean) {
    const { flames, images } = this
    for (const fire of fires)
      if (fire.age < FIRE_SECONDS - DIES_DOWN && isSeen(fire)) flames.lick(fire, FIRE_RADIUS, dt)
    for (const jet of jets) flames.spit(jet, dt)
    flames.update(dt)
    flames.tongues.forEach((tongue, i) => {
      const { picture, height, scale, opacity, turn } = lookOf(tongue, this.isStill)
      const image = (images[i] ??= addShape(this.scene, TONGUES[0]).setOrigin(0.5, 0.75))
      image
        .setVisible(isSeen(tongue))
        .setTexture(pictureAt(tongue.isBane ? BANES : TONGUES, picture))
        .setScale(scale)
        .setAlpha(opacity)
        .setRotation(turn)
      standAt(image, tongue, 'dust', height)
    })
    for (const image of images.slice(flames.tongues.length)) image.setVisible(false)
  }
}

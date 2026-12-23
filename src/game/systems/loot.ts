import type { GameObjects, Scene } from 'phaser'
import { GLEAMS } from '../art/palette'
import { PROPS } from '../art/sheets'
import { depthAt, pixelAt } from '../iso'
import type { TintFor } from '../rules/light'
import type { Drop } from '../rules/loot'
import { addFrame, addGlow, dropGone, lightUp, rangeOf } from './textures'

interface Look {
  image: GameObjects.Image
  glow: GameObjects.Image
}

// What lies on the floor, drawn while in sight
export class LootView {
  private readonly looks = new Map<Drop, Look>()

  constructor(
    private readonly scene: Scene,
    private readonly tintFor: TintFor
  ) {}

  update(
    drops: readonly Drop[],
    brightnessAt: (drop: Drop) => number | undefined,
    pointedAt: unknown
  ) {
    for (const drop of drops) {
      const { image, glow } = this.looks.get(drop) ?? this.dress(drop)
      const brightness = brightnessAt(drop)
      const isSeen = brightness !== undefined
      image.setVisible(isSeen)
      glow.setVisible(isSeen)
      if (!isSeen) continue
      const at = pixelAt(drop)
      const top = at.y - Math.round(drop.height)
      // It shows a little brighter than what lies around it
      image.setPosition(at.x, top).setTint(this.tintFor(brightness + 0.3))
      lightUp(image, drop === pointedAt ? GLEAMS.thing : undefined)
      glow.setPosition(at.x, top - 4)
    }
    dropGone(this.looks, drops, ({ image, glow }) => {
      image.destroy()
      glow.destroy()
    })
  }

  private dress(drop: Drop): Look {
    const [frame] = rangeOf(PROPS.meta.index, drop.kind)
    const look = {
      // The hero stands over it
      image: addFrame(this.scene, PROPS, frame, 0, 0).setDepth(depthAt(drop, 'drop')),
      glow: addGlow(this.scene, 0, 0, 'glow', 0.3, 0.5),
    }
    this.looks.set(drop, look)
    return look
  }
}

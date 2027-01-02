import type { GameObjects, Scene } from 'phaser'
import { GLEAMS } from '../art/palette'
import { PROPS } from '../art/sheets'
import type { TintFor } from '../rules/light'
import type { Drop } from '../rules/loot'
import { isBossKind } from '../world/bosses'
import { addFrame, addGlow, dropGone, lightUp, propFrame, standAt } from './textures'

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
      // It shows a little brighter than what lies around it
      standAt(image, drop, 'drop', Math.round(drop.height)).setTint(this.tintFor(brightness + 0.3))
      lightUp(image, drop === pointedAt ? GLEAMS.thing : undefined)
      glow.setPosition(image.x, image.y - 4)
    }
    dropGone(this.looks, drops, ({ image, glow }) => {
      image.destroy()
      glow.destroy()
    })
  }

  private dress(drop: Drop): Look {
    const { kind } = drop
    const isFigure = isBossKind(kind)
    const look = {
      image: addFrame(this.scene, PROPS, propFrame(isFigure ? 'figure' : kind)),
      glow: addGlow(this.scene, {
        key: isFigure ? 'glowGold' : 'glow',
        scale: isFigure ? 0.8 : 0.3,
        alpha: 0.5,
      }),
    }
    this.looks.set(drop, look)
    return look
  }
}

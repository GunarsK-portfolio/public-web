import { TintModes, type GameObjects, type Scene } from 'phaser'
import { GLEAMS, TINTS } from '../art/palette'
import { CUBE_INSIDE, FALL_FPS, fallOf, MONSTER_SHEETS } from '../art/sheets'
import { depthAt, FLATNESS, pixelAt } from '../iso'
import { multiplyTints, type TintFor } from '../rules/light'
import type { Monster } from '../rules/monster'
import {
  addFrame,
  addGlow,
  addShape,
  frameAt,
  frameIn,
  hasSheet,
  IDLE_FPS,
  lightUp,
} from './textures'

// How much of what floats in the cube its jelly hides
const JELLY = 0.78

interface Look {
  image: GameObjects.Image
  shadow: GameObjects.Image
  // What floats in the cube
  inside?: GameObjects.Image | undefined
  // The light of its fire on the floor
  glow?: GameObjects.Image | undefined
  // So that no two of a kind move as one
  phase: number
}

// The first of these the sheet has names the picture
function animationOf({ state, isWalking, isSecondArm, flinch }: Monster): string[] {
  if (state === 'dead' || state === 'down') return ['die']
  if (state === 'attacking') return [isSecondArm ? 'attack2' : 'attack']
  if (state === 'stunned' || flinch > 0) return ['hit', 'idle']
  return isWalking ? ['walk'] : ['idle']
}

// The monsters in sight, as the fight has them
export class MonstersView {
  private readonly looks = new Map<Monster, Look>()

  constructor(
    private readonly scene: Scene,
    private readonly tintFor: TintFor,
    private readonly isStill: boolean
  ) {}

  update(
    time: number,
    monsters: readonly Monster[],
    brightnessAt: (monster: Monster) => number | undefined,
    pointedAt: unknown
  ) {
    for (const monster of monsters) {
      const brightness = brightnessAt(monster)
      const look = this.looks.get(monster) ?? (brightness ? this.dress(monster) : undefined)
      if (!look) continue
      const isGone = this.sinkOf(monster) >= 1
      const isSeen = brightness !== undefined && !isGone
      look.image.setVisible(isSeen)
      for (const part of [look.shadow, look.inside, look.glow])
        part?.setVisible(isSeen && monster.isAlive)
      if (isSeen) this.draw(monster, look, time, brightness, monster === pointedAt)
    }
  }

  // Nothing before its sheet has loaded
  private dress(monster: Monster): Look | undefined {
    const { kind, scale, rules, title } = monster
    const sheet = MONSTER_SHEETS[kind]
    if (!hasSheet(this.scene, sheet)) return undefined
    const { glow } = rules
    const look: Look = {
      shadow: addShape(this.scene, 'shadow').setScale(rules.shadow * scale),
      inside: rules.isJelly ? addFrame(this.scene, CUBE_INSIDE, 0, 0, 0) : undefined,
      glow:
        glow &&
        addGlow(this.scene, 0, 0, glow.key, glow.scale, glow.alpha).setScale(
          glow.scale,
          glow.scale * FLATNESS
        ),
      image: addFrame(this.scene, sheet, 0, 0, 0)
        .setScale(scale)
        .setAlpha(rules.isJelly ? JELLY : (title?.opacity ?? 1)),
      phase: Math.random() * 10,
    }
    this.looks.set(monster, look)
    return look
  }

  // How far one that leaves no body has gone, from 0 to 1: without a picture of its fall it sinks away
  private sinkOf({ kind, state, time, rules }: Monster) {
    const isGoing = state === 'dead' && (rules.splits || !MONSTER_SHEETS[kind].meta.anims.die)
    return isGoing ? Math.min(1, time / fallOf(kind)) : 0
  }

  private draw(
    monster: Monster,
    look: Look,
    time: number,
    brightness: number,
    isPointedAt: boolean
  ) {
    const { image, shadow, inside } = look
    const { kind, isAlive, title, flash, rules } = monster
    const at = pixelAt(monster)
    const clock = time + look.phase
    image
      .setTexture(...frameAt(MONSTER_SHEETS[kind], this.frameOf(monster, clock)))
      .setPosition(at.x, at.y)
      .setDepth(depthAt(monster, isAlive ? 'body' : 'fallen'))
    for (const under of [shadow, look.glow])
      under?.setPosition(at.x, at.y + 1).setDepth(depthAt(monster, 'shadow'))
    if (rules.isJelly) this.wobble(monster, look, clock)
    inside
      ?.setPosition(image.x, image.y)
      .setDepth(depthAt(monster, 'inside'))
      .setTint(this.tintFor(brightness))

    const isHit = flash > 0
    // White all over, one that fills the window would flicker
    if (isHit && !monster.isWide) {
      image.setTint(TINTS.none).setTintMode(TintModes.FILL)
      return
    }
    const tint = this.tintFor(brightness)
    image.setTint(title ? multiplyTints(tint, title.tint) : tint)
    // Under the mouse it gleams already, so there a hit puts that out
    lightUp(image, isPointedAt !== isHit ? GLEAMS.foe : undefined)
  }

  private frameOf(monster: Monster, clock: number): number {
    const { kind, state, time, direction, rules } = monster
    const { meta } = MONSTER_SHEETS[kind]
    const { anims } = meta
    const name = animationOf(monster).find((animation) => animation in anims)
    const range = anims[name ?? 'walk'] ?? anims.idle ?? [0, 1]
    const [, count] = range
    let step = 0
    if (name === 'die') step = time * FALL_FPS
    else if (state === 'attacking') step = (time / rules.attackTime) * count
    else if (name === 'walk') step = (clock * monster.treads) % count
    else if (name === 'idle') step = (clock * IDLE_FPS) % count
    return frameIn(meta, range, direction, step)
  }

  // Jelly: it trembles, faster as it slides along, swells as it strikes and sinks when it dies
  private wobble(monster: Monster, { image }: Look, clock: number) {
    const { state, time, isWalking, rules, scale } = monster
    const wave = this.isStill
      ? 0
      : Math.sin(clock * (isWalking ? 7 : 3)) * (isWalking ? 0.06 : 0.035)
    const heave = state === 'attacking' ? Math.sin((time / rules.attackTime) * Math.PI) : 0
    const sunk = this.sinkOf(monster)
    image
      .setScale(
        scale * (1 - wave) * (1 + 0.2 * heave),
        scale * (1 + wave) * (1 - 0.16 * heave) * (1 - 0.8 * sunk)
      )
      .setAlpha(JELLY * (1 - sunk))
  }
}

import { TintModes, type GameObjects, type Scene } from 'phaser'
import { GLEAMS, TINTS, tintOf } from '../art/palette'
import { CUBE_INSIDE, fallOf, frameOf, MONSTER_SHEETS } from '../art/sheets'
import { FLATNESS } from '../iso'
import { easedPool, multiplyTints, type TintFor } from '../rules/light'
import type { Monster } from '../rules/monster'
import { isBossKind } from '../world/bosses'
import type { Level } from '../world/level'
import { addFrame, addGlow, addShape, frameAt, lightUp, shadeAt, standAt } from './textures'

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

// What it is seen doing, and for how long: a breath and a walk go on from one to the next
function pictureOf(monster: Monster, clock: number): [animation: string, seconds: number] {
  const { state, time, isWalking, act, flinch, speed, rules } = monster
  if (state === 'dead' || state === 'down') return ['die', time]
  if (state === 'attacking') return ['attack', time]
  if (state === 'acting') return [act, time]
  if (state === 'stunned' || flinch > 0) return ['hit', clock]
  return isWalking ? ['walk', (clock * speed) / rules.speed] : ['idle', clock]
}

// The monsters in sight, as the fight has them
export class MonstersView {
  private readonly looks = new Map<Monster, Look>()
  private time = 0
  // Seconds of this step
  private dt = 0

  constructor(
    private readonly scene: Scene,
    private readonly tintFor: TintFor,
    private readonly isStill: boolean,
    private readonly level: Level
  ) {}

  update(
    time: number,
    monsters: readonly Monster[],
    brightnessAt: (monster: Monster) => number | undefined,
    pointedAt: unknown
  ) {
    this.dt = time - this.time
    this.time = time
    for (const monster of monsters) {
      const brightness = brightnessAt(monster)
      const look = this.looks.get(monster) ?? (brightness ? this.dress(monster) : undefined)
      if (!look) continue
      const isGone = this.sinkOf(monster) >= 1
      const isSeen = brightness !== undefined && !isGone && monster.actor?.isVisible !== false
      look.image.setVisible(isSeen)
      for (const part of [look.shadow, look.inside, look.glow])
        part?.setVisible(isSeen && monster.isAlive)
      if (isSeen) this.draw(monster, look, time, brightness, monster === pointedAt)
      // It grows again wherever it comes up
      else look.glow?.setScale(0)
    }
  }

  // Those a hero can vanish behind
  get bosses() {
    return [...this.looks].flatMap(([{ isAlive, kind }, { image }]) =>
      isAlive && image.visible && isBossKind(kind) ? [image] : []
    )
  }

  private dress(monster: Monster): Look {
    const { kind, rules, title } = monster
    const { glow } = rules
    const look: Look = {
      shadow: addShape(this.scene, 'shadow'),
      inside: rules.isJelly ? addFrame(this.scene, CUBE_INSIDE, 0) : undefined,
      glow: glow && addGlow(this.scene, glow).setScale(0),
      image: addFrame(this.scene, MONSTER_SHEETS[kind], 0).setAlpha(title?.opacity ?? 1),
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
    const { image, shadow, inside, glow } = look
    const { kind, isAlive, title, flash, rules, direction, scale, lift, actor } = monster
    // A boss in the hands of a script stands as that wants it
    const { sx, sy, turn, shade } = actor ?? { sx: 1, sy: 1, turn: 0, shade: 1 }
    const aside = Math.round(actor?.aside ?? 0)
    const clock = time + look.phase
    const [animation, seconds] = pictureOf(monster, clock)
    const frame = actor?.frame ?? frameOf(kind, animation, direction, seconds)
    image.setTexture(...frameAt(MONSTER_SHEETS[kind], frame))
    standAt(image, monster, isAlive ? 'body' : 'fallen', lift)
    image.setScale(scale * sx, scale * sy).setRotation(turn).x += aside
    standAt(shadow, monster, 'shadow', -1).setScale(rules.shadow * scale * shade * shadeAt(lift))
    if (glow) {
      const most = (rules.glow?.scale ?? 1) * scale
      const lit = easedPool(this.level, monster, most, glow.scaleX, this.dt)
      standAt(glow, monster, 'shadow', lift / 2 - 1).setScale(lit, lit * FLATNESS).x += aside
    }
    if (rules.isJelly) this.wobble(monster, look, clock)
    if (inside) standAt(inside, monster, 'inside').setTint(this.tintFor(brightness))

    const isHit = flash > 0
    // White all over, one that fills the window would flicker
    if (isHit && !monster.isWide) {
      image.setTint(TINTS.none).setTintMode(TintModes.FILL)
      return
    }
    const light = this.tintFor(brightness)
    const tint = actor?.tint ? tintOf(actor.tint) : title?.tint
    image.setTint(tint === undefined ? light : multiplyTints(light, tint))
    // Under the mouse it gleams already, so there a hit puts that out
    lightUp(image, isPointedAt !== isHit ? GLEAMS.foe : undefined)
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

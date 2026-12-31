import { sparks } from '../../art/bursts'
import { originIn } from '../../art/pictures'
import {
  along,
  asideOf,
  clamp,
  directionTo,
  distance,
  farAlong,
  mirrorOf,
  partWay,
  placeFrom,
  pointOf,
  toScreen,
  towards,
  wayOf,
  wrap,
  type Point,
  type Side,
} from '../../iso'
import { EASES, type Act, type Blow, type Script } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import type { Lamp } from '../../rules/light'
import type { Thing } from '../../rules/things'
import { groundGrit, groundKey, strew } from '../debris'
import {
  bladeAt,
  FLASH,
  gashPicture,
  GILT,
  glaivePicture,
  HOT,
  RISES,
  TRAIL,
  TRAIL_TIME,
  trailPicture,
  type Holds,
} from './glaive'
import { stirDust } from './spear'

// The cut from one shoulder, the one from the other, and the late one
const FIRST = {
  harm: 0.5,
  // Seconds: winding up, in the last of which its aim is set and follows him no more, the blow, held at its end, standing up
  wind: 0.55,
  locks: 0.25,
  falls: 0.05,
  held: 0.12,
  ends: 0.3,
  // Pixels
  rises: RISES.quick,
  // Cells: how far it lands, a little less than it looks, the longest step into it, and how near he is wanted before and at its end
  reach: 2.15,
  step: 0.15,
  from: 1.75,
  near: 1.75,
  // Radians to both sides of him it aims at: a cut comes across from one side, the late one straight down
  sweeps: [-0.6, 0.9],
}
const SECOND = { ...FIRST, harm: 0.6, wind: 0.18, locks: 0.14, held: 0.09, step: 0.35 }
const LATE = {
  harm: 1.2,
  wind: 0.95,
  locks: 0.6,
  falls: 0.1,
  held: 0.6,
  ends: 0.3,
  rises: RISES.late,
  reach: 2.55,
  step: 1.5,
  from: 2.4,
  near: 1.85,
  sweeps: [-0.32, 0.32],
}
type Cut = typeof FIRST
// Seconds in which it tugs at the blade in the floor, in which that goes back up between two cuts, and in which it flashes once a cut is aimed
const TUGS = 0.35
const LIFTS = 0.04
const FLASHES = 0.07
// Cells a second it follows him at, or draws back from him who is under its blade
const COMES = 2.8
// Cells the blade opens the floor for, as far as there is room
const GASHES = [3.4, 2.3, 1.3]
// How it holds its glaive in the pictures of the cut
const HOLDS = new Map<number, Holds>([
  [0.35, 'up'],
  [0.45, 'mid'],
  [0.55, 'end'],
])

// One use of it: which way it cuts and from which shoulder, and how it holds its glaive
class Phrase {
  private facing: number
  // From its right shoulder 1, from its left -1
  private side: Side = 1
  private heat = 0
  private holds: Holds | undefined
  private lamp: Lamp | undefined
  private readonly boss: Actor
  private readonly glow: Thing
  private readonly glaive: Thing

  constructor(private readonly act: Act) {
    this.boss = act.boss
    this.facing = act.boss.direction
    const { monster } = this.boss
    const looks = { layer: 'body', isLit: false, isVisible: false } as const
    this.glow = act.glow('glowGold', { ...looks, holder: monster })
    this.glaive = act.put('speck', { ...looks, body: monster, each: () => this.wield() })
  }

  *run(isLate: boolean): Script {
    yield* this.first()
    yield* isLate ? this.late() : this.second()
    this.glow.remove()
    this.glaive.remove()
  }

  // Its sheet knows only the right shoulder: from the left it is the picture of the mirrored way, turned over
  private shownAt(facing: number) {
    return this.side > 0 ? facing : mirrorOf(facing)
  }

  // A cut ends an eighth of a turn aside of where it faces, so it turns by that to bring it down on him
  private get turned() {
    return wrap(this.facing - this.side, 8)
  }

  // The glaive in its hands, and the light round the blade; where it strikes away from the viewer, its wings hide them
  private wield() {
    const { act, boss, glaive, glow, holds, heat } = this
    glaive.isVisible = glow.isVisible = holds !== undefined
    if (!holds) return
    const { direction, stance } = boss
    const { hand, tip } = bladeAt(holds, direction)
    const { picture, box } = glaivePicture(act, holds, direction, heat)
    const isBehind = Math.abs(direction - 4) < 2 && (holds === 'end' || holds === 'low')
    const z = isBehind ? -1 : 1
    Object.assign(glaive, stance, { z, art: picture, origin: originIn(box) })
    // Two thirds of the way to the point; the glow is 64 pixels wide
    const middle = partWay(hand, tip, 2 / 3)
    Object.assign(glow, stance, {
      z: z - 0.5,
      alpha: heat === FLASH ? 0 : heat * 0.18,
      origin: [0.5 - middle.x / 64, 0.5 - middle.y / 64],
    })
  }

  private pose(share: number) {
    const { boss, facing, side } = this
    Object.assign(boss, { direction: this.shownAt(facing), sx: side })
    boss.pose('attack', share)
    this.holds = HOLDS.get(share)
  }

  // By how far to the right of the screen it faces; radians at most
  private lean(angle: number) {
    this.boss.turn = (angle * toScreen(wayOf(this.facing)).x) / 22.6
  }

  // Gets him at the length of its blade, and in line with one of the eight ways that can go
  private stalk(from: number) {
    const { act, boss } = this
    const { hero } = act
    this.facing = directionTo(boss, hero)
    const way = wayOf(this.facing)
    const step = COMES * act.dt
    const on = clamp(farAlong(boss, hero, way) - from, -step, step)
    const across = clamp(farAlong(boss, hero, asideOf(way)), -step, step)
    boss.stepTo(placeFrom(boss, way, [on, across]))
  }

  // What the blade opens in the floor that way, cold and then hot, if there is room for it
  private gashes(facing: number) {
    const { act, boss } = this
    const way = wayOf(facing)
    const { far } = act.ray(boss, way, 4)
    const long = GASHES.find((cells) => cells + 0.5 < far)
    const ground = groundKey(act, along(boss, way, 1.9))
    return long ? [false, true].map((isHot) => gashPicture(act, ground, facing, long, isHot)) : []
  }

  // All of a blow while the blade is up, so that the blow itself waits for none
  private prepare(isLate: boolean) {
    const { act, facing } = this
    const [now, then] = [this.shownAt(facing), this.shownAt(this.turned)]
    act.prepare(...TRAIL.map((_, step) => trailPicture(act, then, isLate, step).picture))
    if (!isLate) return
    const held = (holds: Holds, direction: number) => (heat: number) =>
      glaivePicture(act, holds, direction, heat).picture
    act.prepare(...[1, 2, 3, 4].map(held('up', now)))
    act.prepare(held('mid', then)(HOT), ...[4, 3, 2, 1].map(held('low', then)))
    act.prepare(...this.gashes(facing))
  }

  // The blade goes up while it follows him; then its aim is set, and it holds still: a quick one flashes, the late one takes fire
  private *windUp(cut: Cut, shares: readonly number[]): Script {
    const { act, boss } = this
    const { wind, locks, from, rises } = cut
    const isLate = cut === LATE
    yield* act.phase(wind - locks, (through) => {
      this.stalk(from)
      const back = EASES.out(through)
      const share = shares[Math.min(shares.length - 1, Math.floor(through * shares.length))]
      this.pose(share ?? 0)
      boss.lift = rises * back
      this.lean(-0.13 * back)
    })
    this.prepare(isLate)
    if (!isLate) {
      yield* act.phase(locks, (through) => {
        this.heat = through * locks < FLASHES ? FLASH : 0
      })
      return
    }
    act.show.play('ward')
    const lamp = act.lamp({ ...pointOf(boss), radius: 3.5, power: 0 })
    this.lamp = lamp
    yield* act.phase(locks, (through) => {
      this.heat = Math.min(HOT, Math.floor(5 * through))
      lamp.power = 0.9 * through
    })
  }

  // The air behind the blade: before him it hits, or behind its body where it strikes straight away from the viewer
  private sweep(isLate: boolean) {
    const { act, boss, side } = this
    const direction = this.shownAt(this.facing)
    const pictures = TRAIL.map((_, step) => trailPicture(act, direction, isLate, step))
    const follow = (trail: Thing) => {
      // The last one stays for two
      const step = Math.min(TRAIL.length - 1, Math.floor(trail.age / TRAIL_TIME))
      Object.assign(trail, { ...pointOf(boss), art: pictures[step]?.picture ?? 'speck' })
    }
    const box = pictures[0]?.box
    act.put('speck', {
      layer: 'body',
      z: direction === 4 ? -1 : 24,
      isLit: false,
      origin: box && originIn(box),
      scale: boss.scale,
      sx: side,
      life: TRAIL_TIME * (TRAIL.length + 1),
      holder: boss.monster,
      each: follow,
    })
  }

  // The blade comes down from one shoulder upon him it aims at, with a step as far as he is away but no further
  private *fall(cut: Cut): Script {
    const { act, boss } = this
    const { hero } = act
    const { falls, step, near, rises } = cut
    const isLate = cut === LATE
    const way = wayOf(this.facing)
    const swing = () => {
      this.facing = this.turned
      this.sweep(isLate)
      this.pose(0.45)
      this.lean(0.1)
    }
    if (!isLate) swing()
    stirDust(act, boss, 6, [20, 70])
    const comes = boss.stride(way, clamp(distance(boss, hero) - near, 0, step), 'linear')
    let shades = 0
    yield* act.phase(falls, (through) => {
      comes(through)
      boss.lift = rises * (1 - through ** 1.5)
      // The late one drops with its blade still up, and swings only close over him
      if (!isLate || shades > 1 || through < (shades + 1) / 3) return
      act.leaveGhost(boss, 0.4, 0.14, { z: -1, tint: GILT[2] })
      if (++shades > 1) swing()
    })
    this.pose(0.55)
    this.lean(0.15)
    boss.lift = isLate ? -8 : -2
    if (isLate) this.holds = 'low'
    this.hit(cut, way)
  }

  private hit(cut: Cut, way: Point) {
    const { act, boss, side } = this
    const { hero, show } = act
    const [least = 0, most = 0] = cut.sweeps
    const aside = act.heroOff(way) * side
    const isMet = act.reaches(cut.reach) && aside >= least && aside <= most
    // The late one is heard by what it breaks
    if (!isMet || cut !== LATE) show.play('slash')
    if (!isMet) return
    const isHit = act.harm(cut.harm, cut === LATE ? 'heavy' : 'light')
    const at = along(hero, towards(hero, boss), 0.3)
    show.burst(isHit ? 'cut' : sparks(14, [90, 220], 40), at, 28)
    if (!isHit) return show.play('tink')
    show.freeze(0.05)
    show.shake(0.12, 1.5)
  }

  private *recover({ ends }: Cut): Script {
    this.pose(0.85)
    yield* this.act.tween(this.boss, { turn: 0, lift: 0 }, ends, 'out')
  }

  // One, from its right shoulder; and the blade goes up over the left. What comes then he cannot know yet
  private *first(): Script {
    yield* this.windUp(FIRST, [0.15, 0.25, 0.35])
    yield* this.fall(FIRST)
    yield FIRST.held
    this.pose(0.45)
    Object.assign(this.boss, { lift: 2, turn: 0 })
    yield LIFTS
    this.side = -1
  }

  // Two, on the beat
  private *second(): Script {
    yield* this.windUp(SECOND, [0.35])
    yield* this.fall(SECOND)
    yield SECOND.held
    yield* this.recover(SECOND)
  }

  // Or one beat of its wings takes it up over him, where it hangs until the fire is at the point; it drops with all its weight, and has to pull the blade out of the floor
  private *late(): Script {
    const { act, boss } = this
    stirDust(act, boss, 18, [40, 110])
    yield* this.windUp(LATE, [0.25, 0.35])
    const { facing } = this
    yield* this.fall(LATE)
    this.split(facing)
    yield* act.phase(LATE.held, (through) => {
      this.heat = Math.ceil(HOT * (1 - through))
    })
    boss.play('attack', TUGS, { from: 0.65, to: 0.79 })
    yield TUGS
    const tip = along(boss, wayOf(facing), 1.9)
    strew(act, groundGrit(act, 18, [40, 130], 100, tip), tip, 3)
    yield* this.recover(LATE)
  }

  // The floor opens under the blade, as far as there is floor, and cools
  private split(facing: number) {
    const { act, boss, lamp } = this
    const { show } = act
    const at = (far: number) => along(boss, wayOf(facing), far)
    const tip = at(1.9)
    show.play('boom')
    show.freeze(0.1)
    show.shake(0.3, 3)
    strew(act, groundGrit(act, 18, [40, 130], 100, tip), tip, 2)
    strew(act, sparks(14, [90, 220], 80), tip, 4)
    stirDust(act, at(1.8), 20, [30, 100])
    if (lamp) {
      Object.assign(lamp, tip)
      act.go(act.tween(lamp, { power: 0 }, 1, 'linear'))
    }
    const [cold, hot] = this.gashes(facing)
    if (!cold || !hot) return
    act.lay(cold, { ...at(2), life: 2.6, fade: 0.8 })
    act.lay(hot, {
      ...at(2),
      isBright: true,
      isLit: false,
      life: 1.3,
      fade: 0.5,
      each: (heat) => {
        heat.tint = heat.age < 0.25 ? undefined : GILT[heat.age < 0.6 ? 2 : 1]
      },
    })
  }
}

// The late blow: it cuts from one shoulder and then, on an even beat, from the other. Now and then it rises instead, hangs there while its blade takes fire, and drops. Step aside, and strike while the blade is in the floor
export const LATE_BLOW: Blow = {
  name: 'late',
  reach: 2.4,
  rest: 0.8,
  // The late one after one to three pairs; at once after one pair for him who backs off or keeps his distance
  *run(act) {
    const { boss, hero, random } = act
    const memo = act.memo(() => ({ pairs: 0, most: 1 }))
    const isLeaving = act.heroGoes(towards(boss, hero)) > 0.3
    const isLate = memo.pairs >= (isLeaving || distance(boss, hero) > 2 ? 1 : memo.most)
    Object.assign(memo, isLate ? { pairs: 0, most: random.int(1, 3) } : { pairs: memo.pairs + 1 })
    yield* new Phrase(act).run(isLate)
    // Tugging the blade out was half of it
    if (isLate) boss.rest /= 2
  },
}

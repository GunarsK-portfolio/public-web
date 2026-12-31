import { sparks, within } from '../../art/bursts'
import type { Picture } from '../../art/pictures'
import {
  along,
  angleAt,
  asideOf,
  clamp,
  directionTo,
  distance,
  EIGHTH,
  farAlong,
  mix,
  ORIGIN,
  pointOf,
  stepAt,
  toScreen,
  towards,
  wayOf,
  wrap,
  type Point,
} from '../../iso'
import type { Act, Blow, Script } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import type { Hero } from '../../rules/hero'
import { groundGrit, groundKey, spray, strew } from '../debris'
import { airPicture, signOf, TIPS, type Arm } from './golem'
import { onLand, toneOf } from './paving'
import { LIP, Split } from './split'

// Cells from its middle: where the blade scrapes the floor as it mows, and as near as it comes to him
const SCRAPES = 2.2
const NEAR = 1.6
// Seconds it draws back, until when it turns after him, for each picture of the swing, and back to its stance
const MOW = { harm: 0.7, reach: 2.55, back: 0.55, aimed: 0.36, each: 0.045, recovers: 0.36 }
// The same, with the moments at which the arm comes into its next picture, the last at its height; wide: cells to either side
const FELL = {
  harm: 1.3,
  reach: 4.35,
  wide: 0.4,
  back: 0.95,
  up: [0.1, 0.24, 0.37, 0.48],
  top: 0.48,
  aimed: 0.66,
  each: 0.04,
  stuck: 0.55,
  recovers: 0.24,
}

// Eighths its body is turned towards the arm that strikes, and which picture of that arm's blow it shows
type Step = readonly [turned: number, picture: number]

// The way of a blade; scrapes: the step after which it is down on the floor
interface Swing {
  name: string
  steps: readonly (readonly [turned: number, picture: 1 | 4 | 5 | 6])[]
  scrapes?: number
}
const FELLS: Swing = {
  name: 'fell',
  steps: [
    [0, 4],
    [0, 5],
    [1, 6],
  ],
}
const MOWS: Swing = {
  name: 'mow',
  steps: [
    [1, 1],
    [0, 1],
    [0, 6],
    [-1, 6],
  ],
  scrapes: 1,
}
const MOWS_WIDE: Swing = {
  name: 'wide',
  steps: [
    [2, 1],
    [1, 1],
    [0, 1],
    [0, 6],
  ],
  scrapes: 2,
}
// For each way it faces the arm that mows, how, and the arm that falls: with the others its body would hide the blow or him
const ARMS: readonly { mows: Arm; how: Swing; fells: Arm }[] = [
  { mows: 'attack2', how: MOWS, fells: 'attack' },
  { mows: 'attack', how: MOWS, fells: 'attack' },
  { mows: 'attack', how: MOWS, fells: 'attack2' },
  { mows: 'attack', how: MOWS_WIDE, fells: 'attack2' },
  { mows: 'attack2', how: MOWS, fells: 'attack' },
  { mows: 'attack2', how: MOWS, fells: 'attack' },
  { mows: 'attack', how: MOWS, fells: 'attack2' },
  { mows: 'attack2', how: MOWS_WIDE, fells: 'attack' },
]

// How many pixels up its shoulder is
const SHOULDER = 74
// Pixels the blade comes lower where it scrapes the floor
const DIPS = 27
// The stone seen in the air: how much of the arm it covers at its widest, from the tip inwards, and where on the way it begins
const SHADES = [
  { most: 0.3, colour: '#7d7a86', tail: 0 },
  { most: 0.15, colour: '#a9a6ad', tail: 0.2 },
  { most: 0.03, colour: '#c3bcbb', tail: 0.1 },
]
const SHADE_PARTS = 30

const chips = (count: number, up: number) => sparks(count, [40, 150], up)

// One use of it: an arm goes back or up, comes round or down, and finds back to its stance
class Stroke {
  // Where it strikes and faces, and the floor it would split: fixed once it no longer turns after him
  private way: Point = ORIGIN
  private direction = 0
  private split!: Split
  // Where it stands once it has struck
  private end: Point = ORIGIN
  private readonly boss: Actor
  private readonly hero: Hero

  constructor(
    private readonly act: Act,
    private readonly arm: Arm,
    private readonly swing: Swing
  ) {
    this.boss = act.boss
    this.hero = act.hero
    this.aim()
  }

  // The quick one: its body turned away with the arm out wide behind it, then round with all its weight
  *mow(): Script {
    const { act } = this
    const { steps, scrapes = 0 } = this.swing
    yield* this.windUp(MOW.back, MOW.aimed, (time) => {
      const step = clamp(Math.floor((time - 0.08) / 0.09), 0, scrapes)
      this.show([step, time < 0.08 ? 0 : 1])
      this.lean(time < 0.4 ? -0.7 * (time / 0.4) : -0.7 - (time - 0.4) * 5)
    })
    // It does not go after one who got away
    yield* this.strike(MOW.each, act.reaches(MOW.reach) ? 0.25 : 0)
    act.show.shake(0.12, 2)
    const [end] = steps.at(-1) ?? [0]
    const back: Step[] = [
      [end, 6],
      [end, 7],
      [0, 7],
      [0, 8],
      [0, 9],
      [0, 10],
    ]
    yield* this.recover(back, MOW.recovers, 0.1)
  }

  // The heavy one: the arm heaved straight up, held there, and down into the floor, where the blade stays for a moment
  *fell(): Script {
    const { act, boss } = this
    const { up, top, back } = FELL
    const lamp = act.lamp({ ...pointOf(boss), radius: 4, power: 0 })
    yield* this.windUp(back, FELL.aimed, (time) => {
      this.show([0, up.filter((at) => time >= at).length])
      this.lean(-Math.min(1, time / top) - Math.max(0, time - back + 0.12) * 4)
      // The jolt of its weight as it stops up there
      if (lamp.power < 1 && time >= top) act.show.shake(0.08, 1)
      lamp.power = Math.min(1, time / top)
    })
    yield* this.strike(FELL.each, 0.3)
    act.putOut(lamp)
    yield* this.breakFloor()
    yield FELL.stuck
    const blade = along(boss, this.way, 1.2)
    strew(act, groundGrit(act, 8, [20, 90], 60, blade), blade, 6)
    const pull: Step[] = [
      [1, 7],
      [0, 7],
      [0, 8],
      [0, 9],
      [0, 10],
    ]
    yield* this.recover(pull, FELL.recovers, 0.2)
  }

  // Leans into its blow, or back from it below zero
  private lean(share: number) {
    this.boss.turn = toScreen(wayOf(this.direction)).x * 0.0056 * share
  }

  private show([turned, picture]: Step) {
    const { boss, arm, direction } = this
    boss.direction = wrap(direction - signOf(arm) * turned, 8)
    boss.poseAt(arm, picture)
  }

  private aim() {
    const { act, boss, hero } = this
    this.way = towards(boss, hero)
    this.direction = directionTo(boss, hero)
    this.split = new Split(act, this.way)
  }

  // Draws back and steps back, more if he is close, turning after him for so many seconds
  private *windUp(seconds: number, aimed: number, work: (time: number) => void): Script {
    const { act, boss, hero } = this
    const back = clamp(NEAR + 0.2 - distance(boss, hero), 0.12, 0.45)
    const stride = boss.stride(this.way, -back, 'inOut')
    let isAimed = false
    yield* act.phase(seconds, (share) => {
      const time = share * seconds
      if (time < aimed) this.aim()
      else if (!isAimed) {
        isAimed = true
        act.prepare(...this.pictures)
      }
      stride(share)
      work(time)
    })
  }

  // The blade goes through its pictures, so many seconds each, with a step of so many cells
  private *strike(each: number, step: number): Script {
    const { act, boss, hero } = this
    const { steps, scrapes = -1 } = this.swing
    const last = steps.length - 1
    const cells = clamp(distance(boss, hero) - NEAR, 0, step)
    const lunge = boss.stride(this.way, cells)
    this.end = act.ray(boss, this.way, cells, boss.radius)
    act.prepare(...(this.swing === FELLS ? this.split.cracksFrom(this.end) : [this.scratchPicture]))
    const looks = { layer: 'body', alpha: 0.85, isVisible: false, holder: boss.monster } as const
    const trail = act.put('speck', looks)
    let shown = 0
    yield* act.phase(each * last, (share) => {
      lunge(share)
      this.lean(share * 2 - 0.8)
      const now = Math.min(last, 1 + Math.floor(share * last - 1e-6))
      const middle = this.armAt(now - 0.5)
      Object.assign(trail, this.blurPicture(Math.max(2, now)), {
        ...pointOf(boss),
        turn: boss.turn,
        z: (middle.x + middle.y) * 8,
        isVisible: now > 1,
      })
      this.show(steps[now] ?? [0, 6])
      // A slow computer may skip the very picture after it
      if (shown <= scrapes && now > scrapes) this.cut()
      shown = now
    })
    const ends = scrapes < 0 ? { life: 0.05 } : { life: 0.12, fade: 0.05 }
    Object.assign(trail, this.blurPicture(last, true), { age: 0, ...ends })
  }

  // Back to its stance, picture by picture, and so many cells back
  private *recover(pictures: readonly Step[], seconds: number, back: number): Script {
    const stride = this.boss.stride(this.way, -back, 'inOut')
    yield* this.act.phase(seconds, (share) => {
      const now = Math.min(pictures.length - 1, Math.floor(share * pictures.length))
      this.show(pictures[now] ?? [0, 10])
      stride(share)
      this.lean(1 - share)
    })
  }

  // The blade is down, and meets him if he is before it: it takes him along, even if his armour holds
  private cut() {
    const { act, arm, boss, hero, way } = this
    const { show } = act
    this.scrape()
    show.play('slash')
    const to = towards(boss, hero)
    if (!act.reaches(MOW.reach) || farAlong(ORIGIN, to, way) < 0) return
    act.harm(MOW.harm, 'light')
    const drag = along(asideOf(way, -signOf(arm)), way, 0.4)
    act.throwHero(towards(ORIGIN, drag), 0.45, { speed: 8 })
    for (const far of [-0.24, -0.12, 0, 0.12, 0.24])
      show.burst(chips(2, 40), along(hero, drag, far), within([16, 32]))
    // Lit up by his own blow, it would stay so for that moment
    boss.monster.flash = 0
    show.freeze(0.06)
  }

  // Where the tip scrapes over the floor, so many eighths of that way on
  private scrapesAt(eighth: number) {
    return this.armAt((this.swing.scrapes ?? 0) + 0.18 + eighth * 0.08)
  }

  // What the blade throws up as it meets the floor, and a scratch of its way
  private scrape() {
    const { act, boss } = this
    for (let i = 0; i <= 8; i += 2) {
      const at = along(boss, this.scrapesAt(i), 1)
      strew(act, spray(act, 4, [40, 150], 40, at), at, within([0, 4]))
    }
    act.lay(this.scratchPicture, { ...pointOf(this.end), life: 1.5, fade: 0.7 })
  }

  private get scratchPicture() {
    const { act, arm, end, direction, swing } = this
    const ground = groundKey(act, end)
    const key = `scratch-${ground}-${swing.name}-${arm}-${direction}`
    const scratch = act.floorPicture(key, 6, (pen) => {
      // A pale lip, and the groove beside it, with breaks where the blade leaps
      for (const [colour, middle] of [
        [LIP, 3.07],
        ['#1d1626', 3],
      ] as const) {
        pen.fillStyle = toneOf(ground, colour)
        for (let i = 0; i <= 8; i += 0.04) {
          const { x, y } = this.scrapesAt(i)
          if (Math.sin(i * 4) > -0.7) pen.fillRect(x + middle, y + middle, 0.09, 0.09)
        }
      }
    })
    return onLand(act, scratch, end, 3)
  }

  // The floor breaks open straight ahead of it, hot inside, and its slabs are thrown up on both sides
  private *breakFloor(): Script {
    const { act, boss, hero, split } = this
    const { show } = act
    const heart = split.spotAt(0.3)
    show.play('boom')
    show.shake(0.25, 3)
    show.kick(0, 3)
    show.flare(heart, 4.5, 1, 0.5)
    act.glow('glow', { ...heart, height: 4, scale: 1.6, layer: 'spark', life: 0.35, fade: 0.3 })
    for (let i = 0; i < 14; i++)
      strew(act, chips(2, 90), split.spotAt(within([0, split.open])), within([0, 4.5]) ** 2)
    split.breakOpen()
    split.raise('near')
    if (act.reaches(FELL.reach) && act.hitsLine(boss, split.spotAt(split.open), FELL.wide)) {
      show.play('slash')
      act.harm(FELL.harm, 'light')
      act.throwHero(towards(boss, hero), 1)
    }
    boss.monster.flash = 0
    show.freeze(0.11)
    yield 0.07
    if (split.open > 0.5) split.raise('far')
  }

  // All that the blow will show, the soonest first
  private get pictures(): Picture[] {
    const last = this.swing.steps.length - 1
    const blurs = [this.blurPicture(2), this.blurPicture(last), this.blurPicture(last, true)]
    const broken = this.swing === FELLS ? this.split.pictures : []
    return [...blurs.map(({ art }) => art), ...broken]
  }

  // Where the tip is in one of the steps: its angle round the body, cells from the middle, and pixels up
  private tipIn(step: number) {
    const { arm, direction, swing } = this
    const [turned, picture] = swing.steps[step] ?? [0, 6]
    const [ahead, aside, up] = TIPS[arm][picture]
    const off = Math.atan2(aside, ahead) + turned * EIGHTH
    const angle = angleAt(direction) + signOf(arm) * off
    return { angle, far: Math.hypot(ahead, aside), up }
  }

  // Where the arm is so far through the steps, seen from the middle of the body, which it goes round: the tip, or for a lesser share nearer to the shoulder
  private armAt(through: number, share = 1): Point & { height: number } {
    const { steps, scrapes } = this.swing
    const { scale } = this.boss
    const step = clamp(Math.floor(through), 0, steps.length - 2)
    const part = through - step
    const [from, to] = [this.tipIn(step), this.tipIn(step + 1)]
    // Half way through a mow the blade is as far out as it strikes, and scrapes the floor
    const low = step === scrapes ? 4 * part * (1 - part) : 0
    const far = mix(mix(from.far, to.far, part) * scale, SCRAPES, low) * share
    const up = mix(from.up, to.up, part) - DIPS * low
    const way = stepAt(mix(from.angle, to.angle, part))
    return { ...along(ORIGIN, way, far), height: mix(SHOULDER, up, share) * scale }
  }

  // The stone in the air behind the blade as it comes to one of its steps, and the end of it when it is late
  private blurPicture(to: number, isLate = false) {
    const { act, arm, direction, swing } = this
    const back = Math.min(to, 1.8)
    const startOf = (tail: number) => {
      if (isLate) return 0.55 + tail * 0.4
      return swing === FELLS ? 0.35 + tail * 0.5 : tail
    }
    const pixel = (through: number, share: number): Point => {
      const at = this.armAt(through, share)
      const { x, y } = toScreen(at)
      return { x, y: y - at.height }
    }
    const strips = SHADES.map(({ most, colour, tail }) => {
      const places = Array.from({ length: SHADE_PARTS + 1 }, (_, i) => {
        const wide = most * (i / SHADE_PARTS) ** 0.7 * Math.min(1, (SHADE_PARTS + 1 - i) / 6)
        const through = to - back * (1 - startOf(tail)) * (1 - i / SHADE_PARTS)
        return [pixel(through, 1), pixel(through, 1 - wide)] as const
      })
      return { colour, places }
    })
    const key = `blur-${swing.name}-${arm}-${direction}-${to}${isLate ? '-late' : ''}`
    return airPicture(act, key, strips)
  }
}

// Two blows of the scythes it has for arms. Out wide, an arm mows level: one gets back. Up high, it breaks the floor straight ahead: one steps aside
export const SCYTHES: Blow = {
  name: 'scythes',
  reach: 2,
  rest: 0.9,
  *run(act) {
    const { boss, hero } = act
    // It opens with the heavy one, and he gets that sooner again who stands there
    const memo = act.memo(() => ({ mows: 2 }))
    const isHeavy = memo.mows >= (hero.isWalking ? 2 : 1)
    memo.mows = isHeavy ? 0 : memo.mows + 1
    const { mows, how, fells } = ARMS[directionTo(boss, hero)] as (typeof ARMS)[number]
    if (isHeavy) yield* new Stroke(act, fells, FELLS).fell()
    else yield* new Stroke(act, mows, how).mow()
    boss.face(hero)
  },
}

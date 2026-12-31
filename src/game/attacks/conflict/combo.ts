import type { Span } from '../../art/bursts'
import {
  along,
  angleAlong,
  angleOf,
  clamp,
  distance,
  EIGHTH,
  farAlong,
  lengthOf,
  mix,
  ORIGIN,
  pointOf,
  stepAt,
  toScreen,
  towards,
  toWorld,
  turned,
  type Point,
  type Side,
} from '../../iso'
import { EASES, type Act, type Blow, type Script } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import { HERO_RADIUS, type Hero } from '../../rules/hero'
import { canStand } from '../../world/grid'
import {
  flingShards,
  groundGrit,
  prepareTear,
  strew,
  strikeGround,
  tear,
  type Splits,
} from '../debris'
import { CHOP, otherThan, sweep, sweepPictures, SWORD, type Weapon } from './weapons'

// Seconds into the blow at which each of the three lands, and how long a weapon comes down
const BEATS = [0.5, 0.85, 1.75] as const
const FALL = 0.07
// Cells: how far a cut finds one, how near he ever treads, and from where he lets one go
const CUT = { harm: 1, reach: 1.95, near: 1.2, lost: 3.8 }
// Seconds the axe goes up, his eye is on one place, he is in the air, it is in the stone and it comes out; cells and pixels at most
const LEAP = {
  harm: 2.8,
  up: 0.15,
  sure: 0.12,
  seconds: 0.25,
  buried: 0.8,
  torn: 0.3,
  most: 3.4,
  high: 26,
}
// Radians: back before a blow, the least and the most over it, and how far up or down the screen he ever strikes
const LEAN = { back: -0.12, bow: [-0.08, 0.3], slope: 0.87 } as const
// Shares of his attack in which each weapon goes up and comes down, and in which the axe is torn out again
const RAISED = { sword: [0.02, 0.28], axe: [0.28, 0.36] } as const
const FALLS = { sword: [0.3, 0.46], axe: [0.6, 0.79] } as const
const OVERHEAD = 0.45
const TORN = [0.8, 0.99] as const
// Where the head of the axe is when it is down, in pixels from his foot
const HEAD = { x: 30, y: 7 }
// How the floor splits: ahead, from half a cell short of the axe on, and to its sides
const AHEAD: Splits = { ways: [[0, 2.25]], cools: [0.12, 0.45, 1.1], life: 3.5 }
const BESIDE: Splits = {
  ways: [0.9, -1.15, 2.1, -2.3].map((turn) => [turn, 1] as const),
  cools: [0.12, 0.45, 0.9],
  life: 3.5,
}
// Turns of a step where furniture is in the way, in radians
const TURNS = [0, 0.4, -0.4, 0.8, -0.8]

const isSword = (weapon: Weapon) => weapon === SWORD

// One use of it: he is drawn from his right side, or mirrored, and turns round only for a man who is far past him
class Combo {
  private side: Side = 1
  private near = CUT.near
  private readonly boss: Actor
  private readonly hero: Hero

  constructor(private readonly act: Act) {
    this.boss = act.boss
    this.hero = act.hero
  }

  *run(first: Weapon): Script {
    const { act, boss, hero } = this
    const second = otherThan(first)
    const isNear = () => distance(boss, hero) < CUT.lost
    yield* this.cut(first, BEATS[0], true)
    if (isNear()) yield* this.cut(second, BEATS[1], false)
    if (isNear()) yield* this.chop(BEATS[2], second)
    else yield* act.tween(boss, { turn: 0 }, 0.2)
    // Back on his feet and round to his man in one picture
    boss.turn = 0
    boss.face(hero)
    boss.idle()
  }

  // From straight to the right on the screen, clockwise
  private seenTurn(at: Point) {
    return angleOf(this.boss, at) + EIGHTH
  }

  private turnRound(at: Point, past: number) {
    if (Math.cos(this.seenTurn(at)) * this.side < -past) this.side = this.side > 0 ? -1 : 1
  }

  // The angle of a blow. Never straight up or down, where his own back would hide it: there he steps a little round his man
  private aim(at: Point = this.hero) {
    const turn = this.seenTurn(at)
    const { slope: most } = LEAN
    const slope = clamp(Math.atan2(Math.sin(turn), Math.cos(turn) * this.side), -most, most)
    return (this.side > 0 ? slope : Math.PI - slope) - EIGHTH
  }

  private pose(direction: number, share: number) {
    Object.assign(this.boss, { direction, sx: this.side })
    this.boss.pose('attack', share)
  }

  // How far he bows over a blow that way: the head of the axe comes down on the line to his man
  private bowTo(angle: number) {
    const { x, y } = toScreen(stepAt(angle))
    const slope = angleAlong(HEAD) + Math.atan2(y, x * this.side)
    return this.side * clamp(slope, ...LEAN.bow)
  }

  // From his foot to the place on the floor where the head of the axe comes down, in cells
  private armTo(angle: number) {
    return toWorld(turned({ x: HEAD.x * this.side, y: -HEAD.y }, this.bowTo(angle)))
  }

  // Cells between the two at which floor is seen between them
  private gapAt(angle: number) {
    return clamp(32 / lengthOf(toScreen(stepAt(angle))), 1.45, 1.8)
  }

  // Where a step that way takes him, or one a little off it where furniture is in the way; never into his man
  private stepFrom(from: Point, way: Point, far: number) {
    const { act, boss, hero, near } = this
    const ahead = angleAlong(way)
    const places = TURNS.map((turn) => along(from, stepAt(ahead + turn), far))
    return places.find((to) => {
      const gap = distance(to, hero)
      const isClear = gap > near || gap > distance(from, hero)
      return isClear && canStand(act.walk, to, boss.radius)
    })
  }

  // Towards that place, so many cells at most, there at that second
  private stride(
    goal: Point,
    most: number,
    second: number,
    work: (share: number, far: number) => void
  ) {
    const way = towards(this.boss, goal)
    const far = Math.min(most, distance(this.boss, goal))
    let gone = 0
    return this.act.until(second, (share) => {
      const to = this.stepFrom(this.boss, way, far * share - gone)
      if (to) this.boss.stepTo(to)
      gone = far * share
      work(share, far)
    })
  }

  private backOff(far: number, second: number, work: (share: number) => void) {
    const { boss, hero } = this
    return this.stride(along(boss, towards(hero, boss), far), far, second, work)
  }

  // Down with the weapon by that second, the air behind it fast to his body
  private *swing(
    weapon: Weapon,
    direction: number,
    angle: number,
    second: number,
    share: number
  ): Script {
    const { act, boss } = this
    const { turn, lift } = boss
    const falls: Span = isSword(weapon) ? FALLS.sword : FALLS.axe
    this.pose(direction, falls[0])
    // Not before the weapon itself is seen to fall
    act.later(FALL / 2, () => sweep(act, weapon))
    yield* act.until(second, (done) => {
      this.pose(direction, mix(...falls, done))
      boss.turn = mix(turn, this.bowTo(angle) * share, done)
      boss.lift = lift * (1 - done)
    })
  }

  // A quick one with a step into it, both feet on the floor
  private *cut(weapon: Weapon, second: number, isFirst: boolean): Script {
    const { act, boss, hero } = this
    this.turnRound(hero, isFirst ? 0.2 : 0.48)
    // The sword is seen from the front only when it goes down the screen
    const direction = isSword(weapon) && toScreen(stepAt(this.aim())).y > 4 ? 2 : 3
    act.prepare(...sweepPictures(act, weapon, direction))
    if (!isFirst) yield 0.08
    const from = boss.turn
    const raised: Span = isSword(weapon) ? RAISED.sword : RAISED.axe
    yield* act.until(second - FALL - (isFirst ? 0.15 : 0.12), (share) => {
      this.pose(direction, mix(...raised, isFirst ? Math.min(1, share * 2) : 1))
      boss.turn = mix(from, LEAN.back * this.side, EASES.inOut(Math.min(1, share / 0.7)))
    })
    const angle = this.aim()
    const goal = along(hero, stepAt(angle), -this.gapAt(angle))
    yield* this.stride(goal, isFirst ? 1.3 : 1, second - FALL, (share) => {
      boss.turn = LEAN.back * this.side * (1 - share)
    })
    yield* this.swing(weapon, direction, angle, second, 0.5)
    act.show.play('slash')
    const isBehind = Math.abs(act.heroOff(stepAt(angle))) > 1.3
    if (isBehind || !act.reaches(CUT.reach) || !act.harm(CUT.harm, 'light')) return
    act.show.burst('blood', hero, 24)
    act.later(0.03, () => act.show.freeze(0.03))
  }

  // Where his man will be if he does nothing but run away from him: aside he is not followed
  private markOf(was: Point & { at: number }) {
    const { act, boss, hero } = this
    const way = towards(boss, hero)
    const gone = farAlong(was, hero, way)
    const speed = gone / Math.max(0.03, act.time - was.at)
    return act.ray(hero, way, clamp(speed * (LEAP.sure + LEAP.seconds), 0, 1.1), HERO_RADIUS)
  }

  // How far off that place the axe comes down if he leaps for it now
  private missOf(mark: Point) {
    const { boss } = this
    const goal = along(mark, this.armTo(this.aim(mark)), -1)
    const way = towards(boss, goal)
    const far = Math.min(LEAP.most, distance(boss, goal))
    let end = pointOf(boss)
    for (let gone = 0; gone < far; gone += 0.15)
      end = this.stepFrom(end, way, Math.min(0.15, far - gone)) ?? end
    return distance(end, goal)
  }

  // Past one who stands still he leaps nearer, and for want of room on this side of him comes down on the other
  private takeSide(mark: Point) {
    const { side } = this
    this.near = 0.8
    const miss = this.missOf(mark)
    this.side = side > 0 ? -1 : 1
    if (this.missOf(mark) + 0.2 > miss) this.side = side
  }

  // The heavy one: a step back with the axe over his head, dead still, then he leaps after his man and buries it
  private *chop(second: number, before: Weapon): Script {
    const { act, boss, hero } = this
    this.turnRound(hero, 0.48)
    act.prepare(...sweepPictures(act, CHOP, 3))
    yield 0.08
    act.show.play('roar')
    const from = boss.turn
    // The point of the sword is then before his man and not in him; from one who is far off he does not step back
    const lack = this.gapAt(this.aim()) + 0.6 - distance(boss, hero)
    yield* this.backOff(clamp(lack, lack < -0.2 ? 0 : 0.25, 0.7), act.time + LEAP.up, (share) => {
      // After a cut with it the axe comes up from the floor
      const isUp = isSword(before) || share >= 0.7
      this.pose(3, isUp ? OVERHEAD : mix(...TORN, share / 0.7))
      boss.turn = mix(from, LEAN.back * this.side, share)
    })
    const leaps = second - LEAP.seconds
    let was = { ...pointOf(hero), at: act.time }
    let mark: Point = hero
    yield* act.until(leaps, () => {
      const left = leaps - act.time
      if (left > LEAP.sure + 0.1) was = { ...pointOf(hero), at: act.time }
      if (left > LEAP.sure) mark = this.markOf(was)
    })
    this.turnRound(mark, 0.48)
    if (!hero.isWalking) this.takeSide(mark)
    const angle = this.aim(mark)
    const arm = this.armTo(angle)
    const goal = along(mark, arm, -1)
    this.split(prepareTear, mark, towards(ORIGIN, arm))
    yield* this.stride(goal, LEAP.most, second - FALL, (share, far) => {
      this.pose(3, OVERHEAD)
      boss.turn = LEAN.back * this.side * (1 - share)
      boss.lift = Math.sin(Math.PI * share * 0.8) * LEAP.high * clamp(0.35 + far / 3, 0, 1)
    })
    yield* this.swing(CHOP, 3, angle, second, 1)
    yield* this.tearOut(second + LEAP.buried, this.bury(angle))
  }

  // Tells where the axe is
  private bury(angle: number) {
    const { act, boss, hero } = this
    const { show } = act
    const at = along(boss, this.armTo(angle), 1)
    const way = towards(boss, at)
    show.play('boom')
    strikeGround(act, at, 5, 0.3, 1.2)
    // Only who is under the head of the axe or its haft
    const isUnder = act.hitsLine(along(at, way, -0.5), at, 0.2) && act.reaches(2.35)
    if (isUnder && act.harm(LEAP.harm, 'heavy')) {
      show.burst('blood', hero, 24)
      act.throwHero(way, 0.7, { speed: 8, hop: 7 })
    }
    act.later(0.03, () => show.freeze(0.09))
    if (act.isOpen(at)) {
      this.split(tear, at, way)
      flingShards(act, at, angleAlong(way), 1.3, 1.6, [12, 6, 9, 6])
    }
    return at
  }

  // The floor splits round the axe, hot for a moment from the steel, or work only has that prepared
  private split(work: typeof prepareTear, at: Point, way: Point) {
    const angle = angleAlong(way)
    work(this.act, along(at, way, -0.5), angle, AHEAD)
    work(this.act, at, angle, BESIDE)
  }

  // Bent over the haft he does not stir, then tears it free with a step back, so that it comes up in front of his man
  private *tearOut(second: number, at: Point): Script {
    const { act, boss, hero } = this
    const { turn } = boss
    yield* act.until(second)
    act.show.shake(0.08, 1)
    act.show.play('tink')
    strew(act, groundGrit(act, 6, [30, 90], 110, at), at, 4)
    yield* this.backOff(0.8, second + LEAP.torn, (share) => {
      // With a wall behind him it stays low
      const up = distance(boss, hero) > 2 ? share : Math.min(share, 0.5)
      this.pose(3, mix(...TORN, up))
      boss.turn = turn * (1 - share)
    })
  }
}

// Axe, sword, axe: two cuts by turns, then the axe goes up over his head, stays there, and comes down with a leap
export const COMBO: Blow = {
  name: 'combo',
  reach: 2.3,
  rest: 0.5,
  *run(act) {
    const memo = act.memo(() => ({ first: SWORD }))
    memo.first = otherThan(memo.first)
    yield* new Combo(act).run(memo.first)
  },
}

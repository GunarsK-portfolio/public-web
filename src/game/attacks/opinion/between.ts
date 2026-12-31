import { distance, EIGHTH, nearest } from '../../iso'
import type { Act, Blow, Script } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import type { Monster } from '../../rules/monster'
import { BLADE, cleave, cleavePictures, GOES } from './cleave'
import { askewOf, canStrike, guard, isAtHome, isInReach, spotsOf, type Knight } from './flank'

// Their sides of the hero in radians: there no body hides another on the screen, and the axe stands clear of him
const SIDES = [-EIGHTH, 3 * EIGHTH] as const
// Radians beside the middle of his side at which each stands, by turns to the right and to the left
const TILT = 0.35
// Cells a second: to their places, and round him after the blows
const PACE = { run: 3.2, prowl: 1.2 }
// Cells from the hero up to which the other one takes part, and from which a blow gets to him
const NEAR = 6
const REACH = GOES + BLADE
// Seconds one is waited for, he holds his axe up, it is stuck, the next one begins after it came down, and the floor stays split
interface Beat {
  wait: number
  hold: number
  stuck: number
  next: number
  trace: number
}
const PAIR: readonly Beat[] = [
  { wait: 1.6, hold: 0.42, stuck: 0.72, next: 0.4, trace: 1.4 },
  { wait: 1.2, hold: 0.42, stuck: 0.72, next: 0.4, trace: 2.4 },
]
// The last one strikes twice himself, the second time in anger
const ALONE: readonly Beat[] = [
  { wait: 1.6, hold: 0.42, stuck: 0.34, next: Infinity, trace: 1.2 },
  { wait: 0.4, hold: 0.3, stuck: 0.72, next: Infinity, trace: 2.4 },
]
// Seconds they prowl round him when it is over, and a blow takes at the very most
const PROWLS = 0.5
const LONGEST = 4

// Theirs together: who struck last, and how each stands on his side
interface Memo {
  last: Monster | undefined
  tilt: number
}

class Between {
  // One that has fallen or is dazed is no longer in it
  private knights: Knight[]
  private readonly isPair: boolean
  private speed = PACE.run
  private readonly memo: Memo

  constructor(private readonly act: Act) {
    const { boss } = act
    const partner = act.takePartner(NEAR)
    this.memo = act.memo(() => ({ last: undefined, tilt: TILT }))
    const knightOf = (body: Actor, home: number): Knight => ({
      body,
      home,
      spot: undefined,
      deed: undefined,
      landedAt: Infinity,
    })
    this.isPair = partner !== undefined
    this.knights = [knightOf(boss, SIDES[0])]
    if (partner) this.knights.push(knightOf(partner, SIDES[1]))
  }

  *run(): Script {
    const { act, memo } = this
    act.prepare(...cleavePictures(act))
    let last: Knight | undefined
    for (const beat of this.isPair ? PAIR : ALONE) {
      this.takeSides()
      const wanted = this.nextAfter(last)
      yield* this.goOn(beat.wait, () => this.isTime(wanted, last))
      const inReach = this.knights.filter((one) => isInReach(act, one, REACH))
      // In a corner neither may ever stand well to the other: then the one in front strikes
      const striker =
        [wanted, ...inReach].find((one) => one && this.canStrike(one)) ??
        nearest(inReach, ({ body }) => distance(body, act.hero))
      if (!striker) break
      last = striker
      memo.last = striker.body.monster
      striker.landedAt = Infinity
      striker.deed = cleave(act, striker, beat)
      const isOver = () => !striker.deed || !striker.body.isOn
      yield* this.goOn(LONGEST, () => isOver() || striker.landedAt + beat.next < act.time)
    }
    yield* this.goOn(LONGEST, () => this.knights.every(({ deed }) => !deed))
    // Round him, slowly, to where the next two come from
    if (last) {
      memo.tilt *= -1
      this.speed = PACE.prowl
      yield* this.goOn(PROWLS, () => false)
    }
  }

  private mateOf(knight: Knight) {
    return this.knights.find((one) => one !== knight)
  }

  // Each at what he does, for so many seconds or until something is so
  private *goOn(seconds: number, isDone: () => boolean): Script {
    const { act, memo } = this
    for (let time = 0; time < seconds && !isDone(); time += act.dt) {
      this.knights = this.knights.filter(({ body }) => body.isOn)
      for (const knight of this.knights) {
        if (knight.deed && !knight.deed.next().done) continue
        knight.deed = undefined
        guard(act, knight, this.mateOf(knight), memo.tilt, this.speed)
      }
      yield
    }
  }

  // Who goes to which side, so that both have the shorter way
  private takeSides() {
    const { act, knights } = this
    const waysFrom = (first: number) =>
      knights.reduce((sum, { body }, i) => sum + askewOf(act, body, sideAt(first + i)), 0)
    const first = waysFrom(1) < waysFrom(0) ? 1 : 0
    knights.forEach((knight, i) => {
      knight.home = sideAt(first + i)
    })
  }

  // The one nearest to his place, but never the same again while the other has a place to strike from
  private nextAfter(last: Knight | undefined) {
    const { act, memo } = this
    return nearest(this.knights, (knight) => {
      const { body, home } = knight
      const spot = knight.spot ?? spotsOf(act, knight, memo.tilt)[0]
      const again = knight === last ? 9 : body.monster === memo.last ? 1 : 0
      return again + (!spot || spot.isIdle ? 20 : 0) + askewOf(act, body, home)
    })
  }

  // Not while the other still crosses in front of the hero; but one who walks is struck by the first who has him from his side
  private isTime(wanted: Knight | undefined, last: Knight | undefined) {
    const { act, knights, isPair } = this
    if (act.hero.isWalking)
      return knights.some((one) => (one !== last || !isPair) && this.canStrike(one))
    const isAside = (one: Knight) =>
      one === wanted || Boolean(one.deed) || !one.spot || one.spot.isIdle || isAtHome(act, one)
    return wanted !== undefined && this.isReady(wanted) && knights.every(isAside)
  }

  private isReady(knight: Knight) {
    const { body, spot } = knight
    return spot !== undefined && distance(body, spot) < 0.35 && this.canStrike(knight)
  }

  private canStrike(knight: Knight) {
    return canStrike(this.act, knight, this.mateOf(knight), REACH)
  }
}

const sideAt = (number: number) => (number % 2 ? SIDES[1] : SIDES[0])

// Whether the other one is at blows of his own, begun while this one was far off or dazed
const isTaken = ({ fight, boss: { monster } }: Act) =>
  fight.monsters.some(
    (one) => one !== monster && one.kind === monster.kind && one.actor && !one.actor.act.isSpecial
  )

// They take him between them. One splits the floor in a line at him; while his axe sits in the stone the other does the same from the far side
export const BETWEEN: Blow = {
  name: 'between',
  reach: 4,
  rest: 0.2,
  *run(act) {
    if (!isTaken(act)) yield* new Between(act).run()
  },
}

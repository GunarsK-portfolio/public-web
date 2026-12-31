import {
  along,
  angleAlong,
  angleOf,
  clamp,
  directionOf,
  distance,
  mix,
  ORIGIN,
  partWay,
  placeFrom,
  pointOf,
  stepAt,
  toScreen,
  towards,
  TURN,
  turnTo,
  wayOf,
  type Place,
  type Point,
} from '../../iso'
import { easeOf, type Act, type Blow, type Ease, type Script } from '../../rules/act'
import { HERO_RADIUS } from '../../rules/hero'
import { hang } from '../trails'
import { bite, mark, scrape, sparkle, throwChips } from './bites'
import { rightOf } from './steel'
import {
  AIR,
  crescent,
  crescents,
  DOWN,
  halvesOf,
  headAt,
  PARTS,
  ROUND,
  type Swing,
} from './swings'

type Kind = 'chop' | 'sweep' | 'rush'

// Times a common blow
const HARM: Record<Kind, number> = { chop: 0.85, sweep: 1.1, rush: 1 }
// Cells: the axe's length, nearer than which he does not step on, how far off it finds one, and half the width of its edge
const AXE = { long: 1.35, reach: 3.35, edge: 0.1 }
// Pixels: higher than this it is still over his head and cuts nothing
const OVERHEAD = 44
// Cells from him where the stone begins and ends to split before him
const SPLIT = { from: 0.85, to: 2.45 }
// Of his run: from how far off, cells a second, cells at most, how near he ends it, radians a second he can still turn, and cells of two strides
const RUN = { from: 2.4, speed: 5.2, most: 3.6, near: 2, turns: 1.9, stride: 2.7 }
// The head of the axe on the floor beside him as he runs, and the cells between two grooves of it
const DRAGGED: Place = [0.7, -0.65, 0]
const GROOVE_EVERY = 0.3
// Round what stands between them: cells a second, and seconds at most
const DETOUR = { speed: 2.4, seconds: 3 }
// Seconds the axe sits fast in the stone, and after it has gone through flesh
const FAST = 0.8
const LOOSE = 0.3
// Seconds the crescent stands, and those in which each of its parts goes
const STANDS = 0.09
const GOES = 0.025

// One movement of a blow: the steps of the swing, how far he leans into it, the cells he goes, how many times a common blow the axe cuts, and how many seconds ahead he still aims
interface Beat {
  steps: readonly [from: number, to: number]
  lean: number
  stride?: number
  ease?: Ease
  cuts?: number
  lead?: number
}

// One use of it
class AxeBlow {
  private way = ORIGIN
  private swing: Swing = DOWN
  // How far he is in the swing, and how far he leans the way he strikes, in radians
  private step = 0
  private lean = 0
  // What it meets it meets once
  private hasMet = false
  private isHit = false

  constructor(private readonly act: Act) {}

  *run(memo: { last?: Kind }): Script {
    yield* this.goRound()
    if (!this.canReach()) return
    const kind = this.choose(memo.last)
    memo.last = kind
    this.way = towards(this.act.boss, this.act.hero)
    yield* this[kind](HARM[kind])
  }

  // Whether his axe finds him, or nothing stands in the way to an axe's length of him
  private canReach() {
    const { act } = this
    const { boss, hero } = act
    const far = distance(boss, hero)
    if (far < 1.9) return true
    return far < 5 && !act.ray(boss, towards(boss, hero), far - AXE.long, boss.radius).isStopped
  }

  // The way the game leads its monsters
  private *goRound(): Script {
    const { act } = this
    for (let time = 0; time < DETOUR.seconds && !this.canReach(); time += act.dt) {
      if (!act.boss.follow(DETOUR.speed)) return
      yield
    }
  }

  // From afar the run, unless the hero comes by himself; near him round and down by turns, and only down where he has no room to step back
  private choose(last: Kind | undefined): Kind {
    const { act } = this
    const { boss, hero } = act
    const far = distance(boss, hero)
    const comes = far < 2.8 && act.heroGoes(towards(hero, boss)) > 0.4
    if (far > RUN.from && !comes) return 'rush'
    const hasRoom = !act.ray(hero, towards(boss, hero), 1.7, HERO_RADIUS).isStopped
    return last === 'sweep' || !hasRoom ? 'chop' : 'sweep'
  }

  // Where the hero will be in so many seconds, but not where he would run him over
  private ahead(seconds: number): Point {
    const { act } = this
    const at = act.aheadOf(seconds)
    return distance(act.boss, at) < 0.6 ? act.hero : at
  }

  // Forward or back, so that the axe's length is between them
  private pace(least: number, most: number) {
    return clamp(distance(this.act.boss, this.act.hero) - AXE.long, least, most)
  }

  private *chop(harm: number): Script {
    const stride = this.pace(-0.4, 0.4)
    yield* this.beat(0.2, { steps: [3, 0], lean: -0.05, stride, ease: 'out', lead: 0.4 })
    yield* this.fell(harm)
  }

  // The axe stands over his head, then falls, and the stone splits in a line before him. The way is set from the hold on
  private *fell(harm: number): Script {
    const { act, way } = this
    yield* this.beat(0.36, { steps: [0, 0], lean: -0.09 })
    yield* this.beat(0.1, { steps: [0, 3], lean: 0.1, stride: 0.35, ease: 'in', cuts: harm })
    const [near, end] = [along(act.boss, way, SPLIT.from), along(act.boss, way, SPLIT.to)]
    this.meet(end, harm)
    bite(act, near)
    mark(act, 'split', along(act.boss, way, (SPLIT.from + SPLIT.to) / 2), way)
    act.go(this.tearOn(near, end))
    yield* this.wrench(near, [3, 2])
  }

  // Sparks and chips run on along the split
  private *tearOn(from: Point, to: Point): Script {
    for (const share of [0.35, 0.65, 0.95]) {
      yield 0.03
      const at = partWay(from, to, share)
      sparkle(this.act, at, 7)
      throwChips(this.act, at, 2)
    }
  }

  // The axe goes up and stays there, then all of him goes round with it, down into the stone
  private *sweep(harm: number): Script {
    const { act } = this
    this.swing = ROUND
    const stride = this.pace(-0.45, 0)
    yield* this.beat(0.2, { steps: [0.4, 2], lean: -0.06, stride, ease: 'out', lead: 0.3 })
    yield* this.beat(0.4, { steps: [2, 2], lean: -0.08, lead: 0.2 })
    yield* this.beat(0.1, { steps: [2, 3], lean: -0.05, stride: 0.35 })
    yield* this.beat(0.19, { steps: [3, 7], lean: 0.09, stride: 0.3, ease: 'in', cuts: harm })
    const at = placeFrom(act.boss, wayOf(directionOf(this.way)), headAt(ROUND, 7))
    bite(act, at)
    mark(act, 'gash', at, towards(act.boss, at))
    yield* this.wrench(at, [7, 6])
  }

  // Slowed by flesh it is soon free, else it sits fast in the stone
  private *wrench(at: Point, [stuck, free]: Beat['steps']): Script {
    const { act } = this
    yield* this.beat(this.isHit ? LOOSE : FAST, { steps: [stuck, stuck], lean: 0.05 })
    throwChips(act, at, 3)
    act.show.play('tink')
    yield* this.beat(0.2, { steps: [stuck, free], lean: -0.03, stride: -0.12, ease: 'out' })
  }

  // He runs him down: the axe set on the floor, long strides with it through the stone, and it is torn up over his head
  private *rush(harm: number): Script {
    const { act } = this
    const { show } = act
    yield* this.beat(0.28, { steps: [3, 3], lean: -0.08, stride: -0.25, ease: 'out', lead: 0 })
    show.play('tink')
    const at = yield* this.runUp()
    sparkle(act, at, 12)
    show.play('tink')
    yield* this.beat(0.18, { steps: [3, 0], lean: -0.05, stride: 0.35, ease: 'out', lead: 0.45 })
    yield* this.fell(harm)
  }

  // Until he is near, has run far enough or something stops him; tells where the axe is then
  private *runUp(): Generator<undefined, Point, void> {
    const { act } = this
    const { boss, hero } = act
    const looks = { height: 2, scale: 0.8, layer: 'spark', holder: boss.monster } as const
    const light = act.glow('glow', { ...pointOf(boss), ...looks, isVisible: false })
    const lamp = act.lamp({ ...pointOf(boss), radius: 2.5, power: 0.6 })
    let at: Point = pointOf(boss)
    let scraped = 0
    for (let gone = 0; gone < RUN.most; gone += RUN.speed * act.dt) {
      if (distance(boss, this.ahead(0.5)) <= RUN.near) break
      const angle = angleAlong(this.way)
      const most = RUN.turns * act.dt
      this.way = stepAt(angle + clamp(turnTo(angle, angleOf(boss, hero)), -most, most))
      if (!boss.stepTo(along(boss, this.way, RUN.speed * act.dt))) break
      this.lean += (0.1 - this.lean) * Math.min(1, act.dt * 15)
      const strides = gone / RUN.stride
      boss.pose('walk', (strides + 0.1) % 1)
      Object.assign(boss, {
        direction: directionOf(this.way),
        turn: this.lean * rightOf(this.way),
        lift: Math.round(2 * Math.abs(Math.sin(strides * TURN))),
      })
      at = placeFrom(boss, this.way, DRAGGED)
      Object.assign(light, { ...at, isVisible: true })
      Object.assign(lamp, at)
      for (; gone >= scraped; scraped += GROOVE_EVERY) scrape(act, at, this.way)
      yield
    }
    light.remove()
    act.putOut(lamp)
    return at
  }

  private *beat(
    seconds: number,
    { steps, lean, stride = 0, ease = 'inOut', cuts, lead }: Beat
  ): Script {
    const { act, swing, lean: leant } = this
    const { boss, hero, show } = act
    this.step = steps[0]
    act.prepare(...crescents(act, swing, directionOf(this.way)))
    if (cuts) {
      show.play('slash')
      for (const isFront of halvesOf(swing, directionOf(this.way))) this.trail(isFront)
    }
    let was = 0
    yield* act.phase(seconds, (through) => {
      const share = easeOf(ease)(through)
      if (lead !== undefined) this.way = towards(boss, this.ahead(lead))
      const far = stride * (share - was)
      if (far < 0 || distance(boss, hero) > AXE.long) boss.stepTo(along(boss, this.way, far))
      this.lean = mix(leant, lean, share)
      this.step = mix(...steps, share)
      this.pose()
      // In parts, for in one step it goes far
      for (let i = 1; i <= 8 && cuts; i++) {
        const head = headAt(swing, mix(...steps, mix(was, share, i / 8)))
        if (head[2] < OVERHEAD) this.meet(placeFrom(boss, this.way, head), cuts)
      }
      was = share
    })
  }

  private pose() {
    const { act, way, swing, step, lean } = this
    const [direction, picture] = swing.poseAt(directionOf(way), Math.round(step))
    act.boss.poseAt('attack2', picture)
    Object.assign(act.boss, { direction, turn: lean * rightOf(way), lift: 0 })
  }

  // The axe on its way there
  private meet(at: Point, harm: number) {
    const { act, way } = this
    const { boss, hero, show } = act
    if (this.hasMet || !act.hitsLine(boss, at, AXE.edge) || !act.reaches(AXE.reach)) return
    this.hasMet = true
    this.isHit = act.harm(harm, 'heavy')
    show.burst(this.isHit ? 'cut' : 'spark', hero, 24)
    if (!this.isHit) return
    const { x, y } = toScreen(way)
    show.freeze(0.08)
    show.kick(x / 8, y / 4)
    act.throwHero(way, 0.35)
  }

  // The half of the crescent before him or behind him: it grows with the swing, stands a moment and runs out
  private trail(isFront: boolean) {
    const { act, swing } = this
    const direction = directionOf(this.way)
    const [from, to] = swing.trail
    let [head, stood] = [0, 0]
    const look = () => {
      head = Math.max(head, Math.round(clamp((this.step - from) / (to - from), 0, 1) * PARTS))
      if (head === PARTS) stood += act.dt
      // Seen from behind only its last half, or it would stand out on both sides of him like wings
      const least = swing === ROUND && direction === 5 ? head - 3 : 0
      const tail = Math.max(0, least, Math.floor((stood - STANDS) / GOES))
      if (tail >= PARTS - 1) return undefined
      if (head <= tail + 1) return { alpha: 0 }
      return { art: crescent(act, swing, direction, tail, head, isFront), alpha: 1 }
    }
    hang(act, AIR, look, { z: isFront ? 12 : -0.5 })
  }
}

// Near, round in a half circle: step back. From afar a run and the axe over his head: step aside. Then it sits fast in the stone
export const AXE_BLOW: Blow = {
  name: 'axe',
  reach: 4.5,
  rest: 0.75,
  *run(act) {
    yield* new AxeBlow(act).run(act.memo(() => ({})))
  },
}

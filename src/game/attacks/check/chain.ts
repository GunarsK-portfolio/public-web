import { oneOf, within } from '../../art/bursts'
import { BLAZE } from '../../art/palette'
import { originOf } from '../../art/sheets'
import {
  along,
  angleOf,
  clamp,
  DEGREE,
  distance,
  mix,
  nearest,
  nearestWay,
  onFloor,
  pointOf,
  stepAt,
  toScreen,
  towards,
  TURN,
  turnTo,
  wrap,
  type Point,
} from '../../iso'
import type { Act, Script, Special } from '../../rules/act'
import type { Fight } from '../../rules/fight'
import { HERO_RADIUS, type Hero } from '../../rules/hero'
import type { Thing } from '../../rules/things'
import { hasClearWay } from '../../world/grid'
import { roomAt } from '../../world/level'
import { swungAt } from '../trails'
import { Flail, type Held } from './flail'
import { Obstacles, type Stand } from './obstacles'
import { piecePictures, throwGrit, throwSparks, throwUp } from './pieces'
import { Plates } from './plates'
import { CENSER } from './pole'

// From further off he strides up first: cells, those where the walls of a passage or a door hold the iron in, cells a second, and seconds at most
const COMES = { near: 4, narrow: 3, speed: 3, most: 1.1 }
// Cells the iron is out as it is let go, as the whirl begins and ends, and at most and at least where it finds one
const WIDE = { drops: 3.2, begins: 3.2, ends: 4.4, most: 6.2, least: 2.4 }
// Rounds a second, those in which it tears up the floor at the end, and those from the blow to a bite: at least, and between two of so many
const ROUNDS = { pace: 1.34, ploughs: 0.15, least: 1.2, step: 0.04, count: 22 }
// Seconds the hammer is up, and those at their end in which the fire flares up
const HIGH = { seconds: 0.62, flares: 0.28 }
// Times a common blow, how near it has to come, and how far it throws, in cells; under his arms the iron finds nobody
const IRON = { harm: 1.5, bites: 1, throws: 1.5, arm: 1.7 }
// throws: how far from him it leaves one, spares: seconds after that in which the iron finds nobody
const HAMMER = { harm: 0.6, radius: 1, throws: 2.9, spares: 0.4 }
// Cells a second the iron goes out or in, those it is hauled in before a wall, and how many rounds ahead he looks for one
const GIVES = 14
const HAULS = 28
const LOOKS = [0.02, 0.04, 0.06, 0.08, 0.1, 0.12, 0.14, 0.16]
// The share of the way up or down it goes in a second, and seconds between two knocks
const HEAVES = 22
const KNOCKS = 0.14

// By the eighth of a round he looks to: which way the iron goes round him, the pictures before he hews and with the hammer high, the ways he is drawn from then and as it falls, and where it strikes, in pixels from his foot
const HEWS = [
  { round: 1, before: 3, raised: 2, lifts: 8, falls: 8, hole: { x: 27, y: 3 } },
  { round: 1, before: 3, raised: 2, lifts: 9, falls: 9, hole: { x: 2, y: 9 } },
  { round: -1, before: 3, raised: 2, lifts: 0, falls: 0, hole: { x: -27, y: 3 } },
  { round: -1, before: 2, raised: 3, lifts: 7, falls: 7, hole: { x: -38, y: -5 } },
  { round: -1, before: 2, raised: 3, lifts: 7, falls: 6, hole: { x: -26, y: -12 } },
  { round: -1, before: 2, raised: 3, lifts: 7, falls: 6, hole: { x: -26, y: -12 } },
  { round: 1, before: 2, raised: 3, lifts: 15, falls: 14, hole: { x: 26, y: -12 } },
  { round: 1, before: 2, raised: 3, lifts: 15, falls: 15, hole: { x: 38, y: -5 } },
] as const
type Hew = (typeof HEWS)[number]
const hewing = (picture: number, seen: number): Held => ({ swing: 'attack', picture, seen })

// One use of it: he lets the burning censer out on its whole chain, hews, and with that whirls it round him until it bites into the stone
class Chain {
  // Where he stands, and radians to where he looks
  private readonly from: Point
  private readonly facing: number
  private readonly hew: Hew
  // Where the hammer strikes
  private readonly under: Point
  private readonly hero: Hero
  private readonly flail: Flail
  private readonly plates: Plates
  private readonly obstacles: Obstacles
  // How far out the iron lands at first
  private readonly drop: number
  // Until when, by the act's time, the iron finds nobody
  private sparedUntil = 0
  // Until when a stand it has knocked on stays silent
  private readonly silentUntil = new Map<Stand, number>()
  private pieces: Thing[] = []

  constructor(private readonly act: Act) {
    const { boss, hero } = act
    this.hero = hero
    this.from = pointOf(boss)
    this.facing = angleOf(boss, hero)
    this.hew = HEWS[nearestWay(HEWS.length, this.facing)] ?? HEWS[0]
    this.under = onFloor(this.from, this.hew.hole)
    this.obstacles = new Obstacles(act, this.from)
    const { angle, drop } = this.restFor()
    this.drop = drop
    this.plates = new Plates(act, this.from)
    this.flail = new Flail(act, this.from, angle, this.hew.round)
    this.hold(this.hew.before, this.hew.lifts)
  }

  *run(): Script {
    const { act, flail, hew } = this
    const { raised, lifts, falls } = hew
    flail.draw()
    act.go(this.draw())
    act.prepare(...flail.pictures([hewing(raised, lifts), hewing(4, falls), hewing(5, falls)]))
    yield* this.letDown()
    yield* this.raise()
    this.strike()
    yield* this.whirl()
    yield* this.bite()
    yield* this.haul()
    this.takeIn()
    yield 0.25
  }

  private hold(picture: number, seen: number) {
    this.flail.held = hewing(picture, seen)
  }

  // Draws all that is out in each step, and at last the flames that go out at his pole
  private *draw(): Script {
    const { act, flail } = this
    const { fire } = flail
    for (; flail.isOut; yield) flail.draw()
    act.go(act.tween(fire, { wraps: 0, licks: 0 }, 0.25, 'out'))
    yield* act.phase(0.25, () => fire.draw())
    fire.remove()
  }

  // Where the iron comes down at first: where it is seen, but never straight up the screen, where it would burn behind his head
  private restFor() {
    const { facing, hew, obstacles, from } = this
    const [arm] = swungAt(CENSER, hew.raised)
    const rests = [0.2, 0.55, -0.15, 0.9, 1.3].flatMap((off, i) =>
      [0, 0.4, 0.8].map((less) => {
        const drop = WIDE.drops - less
        const angle = facing + hew.round * (off - arm * DEGREE)
        const at = along(from, stepAt(angle), obstacles.wayOut(angle, drop))
        const isBehind = Math.abs(turnTo(angle, -135 * DEGREE)) < 0.7
        const aside = Math.abs(toScreen(stepAt(angle)).x) / 8
        const ill = obstacles.faultsAt(at, 23) + (isBehind ? 9 : 0) + i * 0.6 - drop * 2 - aside
        return { angle, drop, ill }
      })
    )
    return nearest(rests, ({ ill }) => ill) ?? { angle: facing, drop: WIDE.drops }
  }

  // The iron drops on the stones
  private *letDown(): Script {
    const { act, flail, obstacles, hew } = this
    const { show } = act
    const { fire } = flail
    show.play('fire')
    act.go(act.tween(fire, { wraps: 0, licks: 14 }, 0.3, 'out'))
    act.go(act.tween(fire, { blaze: 1 }, 0.32, 'linear'))
    const far = obstacles.wayOut(flail.angle, this.drop)
    act.go(act.tween(flail, { far }, 0.32, 'linear'))
    yield* act.tween(flail, { height: 10 }, 0.32, (t) => t - 6.6 * t * (1 - t))
    show.play('tink')
    show.shake(0.15, 2)
    show.flare(flail.at, 4, 0.6, 0.3)
    throwGrit(act, flail.at, 10)
    act.dark(0.5, 0.5)
    this.hold(hew.raised, hew.lifts)
  }

  // The hammer is up over him and stays there; the fire flares up before it comes down
  private *raise(): Script {
    const { act, flail, hew } = this
    act.go(act.tween(flail, { lean: 0.3, slack: 0 }, 0.4, 'out'))
    yield HIGH.seconds - HIGH.flares
    act.show.play('fire')
    act.go(act.tween(flail.fire, { licks: 54 }, 0.26))
    act.go(act.tween(flail.light, { power: 1.8 }, 0.26))
    yield* act.phase(HIGH.flares, () => {
      flail.tremor = act.tremor()
    })
    flail.tremor = 0
    this.hold(4, hew.falls)
    yield* act.tween(flail, { lean: 0.2 }, 0.06, 'in')
  }

  // Down: it throws back all who are near, and its other end tears the iron away
  private strike() {
    const { act, hero, flail, hew, under, from, plates } = this
    const { show } = act
    this.hold(5, hew.falls)
    flail.fire.licks = 0
    act.go(act.tween(flail, { lag: 0.4 }, 0.3))
    show.play('roar')
    show.play('boom')
    show.freeze(0.07)
    show.shake(0.25, 4)
    show.flare(under, 4.5, 1, 0.35)
    throwGrit(act, under, 26, 90)
    plates.crack(under, { size: 1, power: 0.16 })
    plates.show()
    if (this.obstacles.shelters(hero)) return
    const far = distance(from, hero)
    if (distance(under, hero) < HAMMER.radius) act.harm(HAMMER.harm, 'heavy')
    if (far >= HAMMER.throws - 0.6) return
    this.sparedUntil = act.time + HAMMER.spares
    act.throwHero(towards(from, hero), HAMMER.throws - far, { speed: 9, hop: 10 })
  }

  // Whether the iron can find him where he stands
  private canFind() {
    const { act, hero, from, sparedUntil, obstacles } = this
    const far = distance(from, hero)
    const isInReach = far > IRON.arm && far < WIDE.most + 0.6
    return act.time > sparedUntil && isInReach && !obstacles.shelters(hero)
  }

  // Round and further out, until it ploughs into the floor
  private *whirl(): Script {
    const { act, hero, from, flail, facing, obstacles } = this
    const { round } = flail
    const { rounds, far: end } = this.roomiest()
    const began = act.time
    const start = flail.angle
    const bites = along(from, stepAt(start + round * rounds * TURN), end)
    act.prepare(...piecePictures(act, bites))
    const freeIn = (on: number) => obstacles.wayOut(flail.angle + round * on * TURN, WIDE.most)
    while (flail.gone < rounds) {
      const { dt } = act
      const before = flail.gone
      const left = rounds - before
      const digs = clamp(1 - left / ROUNDS.ploughs, 0, 1)
      const gains = Math.min(1, 0.3 + 0.9 * (act.time - began))
      const next = Math.min(left, ROUNDS.pace * gains * (1 - 0.35 * digs) * dt)
      // Too far out for a wall right before it, it goes no further round until it is in
      const freeNext = freeIn(next)
      const step = flail.far - freeNext > HAULS * dt ? 0 : next
      // Rounds until it is where he is, and until it touches him
      const far = distance(from, hero)
      const ahead = round * (angleOf(from, hero) - flail.angle) + 0.25
      const comes = (wrap(ahead, TURN) - 0.25) / TURN
      const meets = comes - 0.42 / far / TURN
      const canFind = this.canFind()
      const isComing = canFind && comes < 0.16
      const isHit = canFind && meets < step && far < flail.far + IRON.bites
      flail.gone += isHit ? Math.max(0, meets) : step
      flail.angle = start + round * flail.gone * TURN
      if (Math.floor(flail.gone * 2) > Math.floor(before * 2)) act.show.play('slash')
      // Until then the hammer is down
      if (round * (flail.angle - facing) > 2.86) flail.held = undefined
      const wide = mix(WIDE.begins, WIDE.ends, flail.gone / rounds)
      const most = isComing ? clamp(far, WIDE.least, WIDE.most) : left < 0.3 ? end : wide
      const gives = clamp(most, flail.far - GIVES * dt, flail.far + GIVES * dt)
      // Hauled in just in time before each wall that comes until it bites, or meets him if it gets out to him
      const meetsHim = isComing && far < flail.far + (GIVES * comes) / ROUNDS.pace + IRON.bites
      const until = (meetsHim ? Math.min(comes, left) : left) - step
      const walls = LOOKS.filter((on) => on < until).map(
        (on) => freeIn(on) + (on * HAULS) / ROUNDS.pace
      )
      const hauled = Math.max(Math.min(gives, freeNext, ...walls), flail.far - HAULS * dt)
      const free = freeIn(0)
      flail.far = Math.min(free, isHit ? most : hauled)
      const over = obstacles.heightAt(flail.angle, flail.far, (stand) => this.ring(stand))
      const height = isComing && comes < 0.13 ? 15 : mix(7, over, 1 - digs)
      flail.height += (height - flail.height) * Math.min(1, HEAVES * dt)
      this.trail(digs)
      if (free < most - 0.1) this.scrape()
      if (isHit) this.hit()
      yield
    }
  }

  // It tears up the floor where it is low, else its embers die on the stones
  private trail(digs: number) {
    const { act, flail, plates } = this
    const { at, height, angle } = flail
    if (digs && height < 18) {
      plates.crack(at, {
        size: 0.3 + 0.55 * digs,
        power: 0.6 + 0.45 * digs,
        glows: 0.4 + digs,
        long: 1.4,
        way: stepAt(angle + TURN / 4),
      })
      throwGrit(act, at, 1 + Math.round(3 * digs))
      throwSparks(act, at, 4, 2)
    } else if (this.isDue()) {
      act.put('speck', {
        ...at,
        height: height + 8,
        rise: 20,
        gravity: 260,
        bounce: 0.3,
        isLit: false,
        layer: 'spark',
        fill: oneOf(BLAZE.slice(2, 4)),
        life: within([0.6, 1]),
        fade: 0.3,
      })
    }
  }

  // Now and then
  private isDue() {
    const { time, dt } = this.act
    return time % KNOCKS < dt
  }

  // Sparks off the top of what it flies over
  private ring(stand: Stand) {
    const { act, silentUntil } = this
    if (act.time < (silentUntil.get(stand) ?? 0)) return
    silentUntil.set(stand, act.time + 0.3)
    this.knock()
    throwSparks(act, stand, 50, 14)
  }

  private scrape() {
    const { act, from, flail } = this
    throwSparks(act, along(from, stepAt(flail.angle), flail.far + 0.4), 16, 3)
    if (this.isDue()) this.knock()
  }

  private knock() {
    this.act.show.play('tink')
    this.act.show.shake(0.1, 1.5)
  }

  // The iron meets him: for a moment all stands still, he bright against it, then he is thrown on along its way
  private hit() {
    const { act, hero, from, flail } = this
    const { show } = act
    // Once is enough, whatever Shield does to it
    this.sparedUntil = Infinity
    if (!act.harm(IRON.harm, 'heavy')) return
    // No red over him, which would make him dark
    hero.flash = 0
    const still = act.heroStill
    const follow = (one: Thing) =>
      void Object.assign(one, { ...pointOf(hero), height: hero.lift, art: act.heroStill })
    const looks = { fill: BLAZE[4], layer: 'body', z: 0.5 } as const
    follow(act.put(still, { ...looks, origin: originOf(still.sheet), life: 0.06, each: follow }))
    show.play('hit')
    show.freeze(0.11)
    show.shake(0.25, 4)
    show.flare(hero, 3, 0.9, 0.2)
    throwSparks(act, hero, 20, 20)
    const way = stepAt(angleOf(from, hero) + flail.round * 0.9)
    act.throwHero(way, IRON.throws, { speed: 10, hop: 10 })
  }

  // After how many rounds the iron has the most room to bite and is seen best, away from where it has thrown him but in his sight from there, and how far out that is
  private roomiest() {
    const { act, hero, from, flail, facing, obstacles } = this
    const { round, angle: start } = flail
    const thrown = act.ray(hero, stepAt(facing + round * 0.9), 1.5, HERO_RADIUS)
    const places = Array.from({ length: ROUNDS.count }, (_, i) => {
      // Once past him
      const gone = (round * (start - facing)) / TURN
      const rounds = ROUNDS.least + i * ROUNDS.step - gone
      const angle = start + round * rounds * TURN
      const far = obstacles.wayOut(angle, 3.9)
      const at = along(from, stepAt(angle), far)
      const blocked = [0, ROUNDS.ploughs / 2, ROUNDS.ploughs].filter((off) =>
        obstacles.isBlocked(angle - round * off * TURN, far)
      )
      const { x, y } = toScreen(stepAt(angle))
      const isOff = distance(thrown, at) >= 2.3 && hasClearWay(act.fight.overhead, thrown, at, 0)
      const ill = obstacles.faultsAt(at, 36) + blocked.length * 5 + (isOff ? 0 : 16)
      return { rounds, far, ill: ill - far * 3 - Math.abs(x) / 8 - y / 9 }
    })
    return nearest(places, ({ ill }) => ill) ?? { rounds: ROUNDS.least, far: WIDE.ends }
  }

  // It bites into the stone, and he hangs on its chain
  private *bite(): Script {
    const { act, flail, plates } = this
    const { show } = act
    const { at, fire } = flail
    Object.assign(flail, { isSunk: true, height: 9, lag: 0, lean: -0.3, slack: 0, held: undefined })
    fire.licks = 62
    plates.crack(at, {
      size: 1.15,
      power: 1.15,
      glows: 2.4,
      long: 1.6,
      way: stepAt(flail.angle + TURN / 4),
    })
    plates.show()
    if (act.hits(at, IRON.bites) && this.canFind()) this.hit()
    show.play('boom')
    show.freeze(0.12)
    show.shake(0.45, 4)
    show.flare(at, 8, 1.3, 0.6)
    act.dark(0, 0.8)
    // All that flies, flies after the still moment
    yield 0.07
    this.pieces = throwUp(act, at)
    act.go(act.tween(fire, { licks: 10 }, 0.4, (t) => clamp(t * 1.6 - 0.6, 0, 1)))
    act.go(act.tween(flail, { lean: 0.45, slack: 7 }, 0.4, 'back'))
  }

  // The moment to strike him: twice he heaves in vain, then he tears it out
  private *haul(): Script {
    const { act, flail } = this
    const { show } = act
    const { at, fire } = flail
    for (const rests of [0.45, 0.12]) {
      yield rests
      yield* act.tween(flail, { lean: 0.95, slack: -2, height: 11, lag: 0.3 }, 0.1, 'in')
      this.knock()
      throwSparks(act, at, 24, 5)
      throwGrit(act, at, 6)
      yield* act.tween(flail, { lean: 0.45, slack: 7, height: 9, lag: 0 }, 0.28, 'out')
    }
    yield* act.tween(flail, { lean: 0.95, slack: -2 }, 0.18, 'in')
    Object.assign(flail, { isSunk: false, slack: 0 })
    fire.licks = 0
    act.go(act.tween(fire, { wraps: 16, licks: 46 }, 0.3, (t) => t ** 3))
    show.play('boom')
    show.shake(0.15, 2)
    throwGrit(act, at, 24, 110)
    yield* act.tween(flail, { far: 1.8, height: 24, lean: 0 }, 0.3, 'in')
  }

  // The iron is back at his pole, and the floor closes
  private takeIn() {
    const { act, flail, plates, pieces } = this
    act.show.play('hit')
    throwSparks(act, flail.at, 24, 8)
    flail.takeIn()
    plates.close()
    for (const piece of pieces) Object.assign(piece, { life: piece.age + 2, fade: 0.8 })
    act.later(1.35, () => {
      for (const piece of pieces) throwGrit(act, piece, 2, 10)
    })
  }
}

// How near he comes for it
function nearFor({ level, hero }: Pick<Fight, 'level' | 'hero'>, boss: Point) {
  const room = roomAt(level, boss)
  return room && room === roomAt(level, hero) ? COMES.near : COMES.narrow
}

// Close to him it cannot reach, nor behind a pillar: once the hammer has fallen one gets in to him
export const CHAIN: Special = {
  name: 'chain',
  // From further off the iron would not get to him
  isFor: (fight, boss) =>
    distance(boss, fight.hero) < nearFor(fight, boss) + COMES.speed * COMES.most,
  *run(act) {
    const { boss, hero } = act
    const near = nearFor(act, boss)
    while (act.time < COMES.most && distance(boss, hero) > near && boss.follow(COMES.speed)) yield
    yield* new Chain(act).run()
  },
}

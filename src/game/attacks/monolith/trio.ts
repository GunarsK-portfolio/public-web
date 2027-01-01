import { dueIn, sparks, within, type Recipe } from '../../art/bursts'
import { hexOf } from '../../art/palette'
import {
  along,
  angleAt,
  angleOf,
  asideOf,
  depthTo,
  directionOf,
  distance,
  eighthsTo,
  isAway,
  nearest,
  offset,
  onFloor,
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
import { groundKey, onLand, spray, strew, throwGround } from '../debris'
import { hang } from '../trails'
import {
  FALLING,
  GRIP,
  heatPicture,
  LANDED,
  lightOn,
  PIECE,
  pitPicture,
  RAISED,
  shardPicture,
  SHARDS,
  STEPS,
  TALL_SHARDS,
  trailPicture,
  type Hot,
  type Kind,
} from './forge'
import { flicker, otherOf, PICTURES, SHEET, signOf, type Arm } from './golem'

// Seconds: from one beat to the next, how much later the first one comes, and what an arm needs from its height to the blow
const BEAT = 0.55
const LEAD = 0.1
const FALLS = 0.1
// Cells but for the arc, in radians to each side; strides: how far each of the two takes it
const SWEEP = { harm: 0.65, reach: 2.25, arc: 1.35, strides: [0.35, 0.7], shove: 0.4 }
// lock: seconds before it lands from which it no longer turns; ahead: how much of his way since the glow it reckons with; stuck: seconds
const CHOP = {
  harm: 1.6,
  radius: 0.55,
  beside: 0.3,
  stride: 0.9,
  lock: 0.35,
  ahead: 0.5,
  stuck: 1,
  comesOut: 0.36,
  shove: 2,
}
// Cells: beyond the first it lets him go, and its middle comes no nearer than the second
const LOST = 4.4
const KEEPS_OFF = 1.2
// The pictures of its arm in a sweep, drawn back and across, and that to which it is lifted for each kind
const BACK = 1
const ACROSS = 6
const LIFTED = { sweep: BACK, chop: RAISED } as const
// Seconds between two eighths that it turns
const TURNS = 0.05
// How much of the way to a lean its body goes in a second, the first moment's pace
const LEANS = 15
// Seconds a shard comes up in, and sinks back in once the blade comes out
const SHARD = { up: 0.06, down: 0.5 }

// Off the hot arm
const EMBER: Recipe = { ...sparks(1, [20, 50], 10), life: [0.3, 0.7], size: [2, 1] }

// One use of it: a sweep with each arm, a rest, and the heavy one
class Trio {
  // Where it strikes, and how many radians beside him it looks then
  private way: Point = ORIGIN
  private aside = 0
  private turnsAt = 0
  // Seconds of its beat that are over
  private played = 0
  // The picture of its glowing arm, and where and since when that is in the stone
  private hot: Hot = RAISED
  private buried: (Point & { at: number }) | undefined
  private readonly boss: Actor
  private readonly hero: Hero

  constructor(
    private readonly act: Act,
    private arm: Arm
  ) {
    this.boss = act.boss
    this.hero = act.hero
  }

  *run(): Script {
    const isNear = () => distance(this.boss, this.hero) < LOST
    let beat = LEAD
    for (const stride of SWEEP.strides) {
      beat += BEAT
      if (isNear()) yield* this.sweep(beat, stride)
      this.arm = otherOf(this.arm)
    }
    if (isNear()) yield* this.chop(beat + 2 * BEAT)
  }

  // Works in each step until that second of the blow, told how much of the wait is over
  private *until(second: number, work: (share: number) => void): Script {
    const seconds = Math.max(0, second - this.played)
    this.played += seconds
    yield* this.act.phase(seconds, work)
  }

  private settle(second: number, ahead: number, aside = 0) {
    return this.until(second, () => this.lean(ahead, aside))
  }

  // Leans on its feet, into the blow or away from it below zero, and over the arm that strikes
  private lean(ahead: number, aside: number) {
    const { act, arm, boss, way } = this
    const share = Math.min(1, act.dt * LEANS)
    const to = toScreen(way)
    const over = toScreen(asideOf(way, signOf(arm)))
    boss.turn += ((ahead * to.x + aside * over.x) / 22 - boss.turn) * share
    boss.sy += (1 - ahead * 0.035 * Math.abs(to.y) - boss.sy) * share
  }

  // What this kind of blow needs the way it faces now, the soonest first
  private prepare(kind: Kind) {
    const { act, arm, boss } = this
    const { direction } = boss
    const heats = Array.from({ length: STEPS }, (_, i) => i + 1)
    const heatOf = (picture: Hot) => (step: number) => heatPicture(act, arm, picture, step)
    if (kind === 'chop') act.prepare(...heats.map(heatOf(RAISED)), heatOf(FALLING)(STEPS))
    act.prepare(...[0, 1, 2].map((part) => trailPicture(act, arm, direction, kind, part).art))
    if (kind === 'sweep') return
    act.prepare(...this.brokenAt(this.hero), ...heats.reverse().map(heatOf(LANDED)))
  }

  private get shards() {
    return this.isFromBehind ? TALL_SHARDS : SHARDS
  }

  // What it breaks out of the floor there
  private brokenAt(at: Point) {
    const { act } = this
    const ground = groundKey(act, at)
    return [
      pitPicture(act, 'cold', ground),
      pitPicture(act, 'hot', ground),
      ...[...this.shards, PIECE].map((shard) => shardPicture(act, shard, ground)),
    ]
  }

  private get isFromBehind() {
    return isAway(wayOf(this.boss.direction))
  }

  // Turns after him, an eighth at a time
  private follow(kind: Kind) {
    const { act, boss, hero, aside } = this
    this.way = towards(boss, hero)
    const wanted = directionOf(stepAt(angleOf(boss, hero) + aside))
    // Counted back from there, so that half a turn goes round to its right
    const back = eighthsTo(wanted, boss.direction)
    if (!back || act.time <= this.turnsAt) return
    boss.direction = wrap(boss.direction - Math.sign(back), 8)
    this.turnsAt = act.time + TURNS
    this.prepare(kind)
  }

  // Brings the arm up within so many seconds and holds it there until that second of the blow; from the lock on it no longer turns but takes one heavy stride
  private *raise(kind: Kind, seconds: number, second: number, lock = Infinity, stride = 0): Script {
    const { act, boss, hero } = this
    const from = act.time
    yield* this.until(second, () => {
      const { time, dt } = act
      if (time < lock) this.follow(kind)
      else if (distance(boss, hero) > KEEPS_OFF) {
        boss.stepTo(along(boss, this.way, (stride * dt) / (second - lock)))
        boss.lift = 5 * Math.sin((Math.PI * (time - lock)) / (second - lock))
      }
      const share = seconds ? Math.min(1, (time - from) / seconds) : 1
      boss.poseAt(this.arm, Math.round(LIFTED[kind] * share))
      this.lean(-0.08 * share, 0.05 * share)
    })
    boss.lift = 0
  }

  // The torn air behind the arm that lands at that second; behind its back when it strikes away from us
  private trail(kind: Kind, second: number) {
    const { act, arm, boss } = this
    const { direction } = boss
    const look = () => {
      const late = act.time - second
      const part = late < -0.04 ? 0 : late < 0.07 ? 1 : 2
      return trailPicture(act, arm, direction, kind, part)
    }
    const z = this.isFromBehind ? -6 : 8
    hang(act, SHEET, look, { layer: 'shot', z, life: FALLS + 0.15, fade: 0.06 })
  }

  // A quick one, from the side of its arm across to the other
  private *sweep(second: number, stride: number): Script {
    const { act, arm, boss, hero } = this
    const { show } = act
    this.aside = 0
    this.prepare('sweep')
    yield* this.raise('sweep', 0.26, second - FALLS, second - 0.32, stride)
    const { way } = this
    this.trail('sweep', second)
    yield* this.settle(second - FALLS / 2, 0.12, -0.04)
    boss.poseAt(arm, ACROSS)
    yield* this.settle(second, 0.16, -0.08)
    // Its tip scrapes over the floor, to its other side
    const across = asideOf(way, -signOf(arm))
    for (const far of [0.5, 1, 1.5]) {
      const at = along(along(boss, way, 2.4 - far), across, far)
      spray(act, at, 3, [40, 130], 50, 4)
    }
    const isThere = Math.abs(act.heroOff(way)) < SWEEP.arc && act.reaches(SWEEP.reach)
    const isHit = isThere && act.harm(SWEEP.harm, 'light')
    show.play('slash')
    show.shake(0.14, isHit ? 2 : 1)
    if (isHit) {
      show.burst('blood', hero, 24)
      act.throwHero(across, SWEEP.shove, { speed: 7 })
      show.freeze(0.05)
    } else if (isThere) {
      show.burst(sparks(6, [40, 130], 50), hero, 24)
      show.play('tink')
    }
    yield* this.settle(second + 0.1, 0.12, -0.08)
  }

  // Where the blade meets the floor when it stands there
  private gripFrom(at: Point) {
    const { aside, boss } = this
    return along(at, stepAt(angleAt(boss.direction) - aside), GRIP.far * boss.scale)
  }

  private pitAt(grip: Point, look: 'cold' | 'hot') {
    const { act } = this
    return onLand(act, pitPicture(act, look, groundKey(act, grip)), grip, 2.5)
  }

  // The arm goes up and stays; it glows one beat before it comes down, and is stuck in the stone then
  private *chop(second: number): Script {
    const { act, arm, boss, hero } = this
    const { show } = act
    this.aside = signOf(arm) * GRIP.across
    this.prepare('chop')
    yield* this.raise('chop', 0.34, second - BEAT)
    const from = pointOf(hero)
    act.go(this.glow())
    act.dark(0.5, 0.2)
    yield* this.raise('chop', 0, second - CHOP.lock)
    // One who only walks on walks into it
    const spot = along(hero, offset(from, hero), CHOP.ahead)
    yield* this.settle(second - FALLS, -0.11, 0.04)
    this.trail('chop', second)
    this.hot = FALLING
    boss.poseAt(arm, FALLING)
    yield* this.leapTo(spot, second)
    this.hot = LANDED
    boss.poseAt(arm, LANDED)
    const { way } = this
    const grip = this.gripFrom(boss)
    this.buried = { ...grip, at: act.time }
    // The room's light comes back slowly, so that nothing is as bright as the pit
    act.dark(0, 1.4)
    this.breakFloor(grip)
    const isMet = act.hits(grip, CHOP.radius) || act.hitsLine(boss, grip, CHOP.beside)
    if (isMet && act.reaches(LOST) && act.harm(CHOP.harm, 'heavy')) {
      show.burst('blood', hero, 24)
      // The way the arm swings, the other way or straight on: where its body hides him least
      const hiddenAt = (to: Point) => {
        const { x, y } = toScreen(along(along(ORIGIN, way, GRIP.far), to, CHOP.shove))
        return -Math.abs(x) - y
      }
      const ways = [asideOf(way, -signOf(arm)), asideOf(way, signOf(arm)), way]
      act.throwHero(nearest(ways, hiddenAt) ?? way, CHOP.shove, { speed: 11, hop: 8 })
    }
    // Still for a moment, with all of it in the air; then his chance
    yield* this.settle(second + 0.06, 0.14, -0.03)
    show.freeze(0.1)
    yield* this.settle(second + CHOP.stuck, 0.14, -0.03)
    throwGround(act, grip, 14, [20, 70], 55, 4)
    boss.play(arm, CHOP.comesOut, { from: LANDED / PICTURES })
    yield* this.settle(second + CHOP.stuck + CHOP.comesOut, 0)
  }

  // So that the blade comes down there, or as near to it as its stride takes it
  private *leapTo(spot: Point, second: number): Script {
    const { act, boss } = this
    const from = pointOf(boss)
    const grip = this.gripFrom(from)
    const way = towards(grip, spot)
    const most = Math.min(CHOP.stride, distance(grip, spot))
    const { far, ...there } = act.ray(from, way, most, boss.radius)
    const lands = this.gripFrom(there)
    act.prepare(this.pitAt(lands, 'cold'), this.pitAt(lands, 'hot'), ...this.brokenAt(lands))
    yield* this.until(second, (share) => {
      Object.assign(boss, along(from, way, far * share))
      this.lean(0.14, -0.04)
    })
  }

  // The heat over its own picture, and its light, until it has cooled
  private *glow(): Script {
    const { act, arm, boss } = this
    const { show } = act
    const from = act.time
    const over = act.putDouble(boss, { isLit: false, z: 0.5 })
    const halo = act.glow('glow', { layer: 'body', holder: boss.monster })
    const lamp = act.lamp({ ...pointOf(boss), radius: 5, power: 0 })
    show.play('fire')
    for (let heat = 1; heat > 0;) {
      const { buried, hot } = this
      const { direction, scale, x, y, turn, sy } = boss
      heat = buried
        ? Math.max(0, 1 - (act.time - buried.at) / CHOP.stuck)
        : Math.min(1, 0.3 + (act.time - from) / 0.32)
      const light = lightOn(direction, arm, hot)
      const aside = light.x * scale
      const height = -light.y * scale
      const tip = buried ?? onFloor(boss, { x: aside, y: 0 })
      // It trembles until it falls; the hotter the arm, the darker the rest of it
      boss.aside = buried ? 0 : act.tremor()
      const grey = 255 - 120 * heat
      boss.tint = hexOf(grey, grey, grey)
      const art = heatPicture(act, arm, hot, Math.max(1, Math.ceil(heat * STEPS)))
      Object.assign(over, { art, x, y, turn, sy, aside: boss.aside })
      const isBehind = buried && this.isFromBehind
      const looks = { z: isBehind ? -0.6 : 0.6, scale: flicker(act, [1.5, 1.7]), alpha: 0.6 * heat }
      Object.assign(halo, { x, y, aside, height, ...looks })
      Object.assign(lamp, { ...pointOf(tip), power: (buried ? 0.5 : 0.9) * heat })
      const embers = { ...EMBER, count: dueIn(act.dt, 36 * heat) }
      if (buried) strew(act, embers, buried, 4)
      else show.burst(embers, tip, height)
      yield
    }
    over.remove()
    halo.remove()
    act.putOut(lamp)
  }

  // The pit, its fire, and the shards round it
  private breakFloor(grip: Point) {
    const { act, boss, isFromBehind: isHidden } = this
    const { show } = act
    // Behind its back the fire has to rise over its shoulders to be seen
    const light = isHidden ? { height: 50, z: -30, scale: 3 } : { height: 6, scale: 1.8 }
    show.play('boom')
    show.shake(0.35, 4)
    show.flare(grip, 6, 0.45, 0.25)
    act.glow('glow', { ...grip, ...light, layer: 'spark', life: 0.4, fade: 0.3 })
    for (const up of isHidden ? [150, 220, 290, 360] : [150]) {
      const jet = sparks(isHidden ? 16 : 34, [60, 280], up)
      strew(act, { ...jet, life: [0.2, 0.2 + up / 450] }, grip, up / 6 - 15)
    }
    throwGround(act, grip, 24, [60, 200], 150, 3)
    act.lay(this.pitAt(grip, 'cold'), { ...grip, life: 4.5, fade: 1.5 })
    const looks = { z: 1, isBright: true, isLit: false, life: 1.6, fade: 1 }
    act.lay(this.pitAt(grip, 'hot'), { ...grip, ...looks })
    this.shards.forEach(({ x, y, w, h }, i) => {
      const at = onFloor(grip, { x, y })
      if (!act.isLand(at)) return
      // Behind its blade, or before it
      const depth = depthTo(at, boss)
      const isBack = i < 4
      const z = isBack ? Math.min(0, depth - 2) : isHidden ? 0 : Math.max(0, depth + 1)
      act.put(shardPicture(act, { w, h }, groundKey(act, grip)), {
        ...at,
        z,
        isMirrored: x > 0,
        tint: '#8f8794',
        sunk: h,
        life: CHOP.stuck + SHARD.down,
        // Up at once; when the blade comes out it tips over and sinks
        each: (shard) => {
          const gone = Math.max(0, (shard.age - CHOP.stuck) / SHARD.down)
          shard.sunk = Math.max(1, h * (1 - shard.age / SHARD.up), h * gone ** 2)
          shard.turn = 0.5 * Math.sign(x) * gone
        },
      })
      // From every other one a piece is thrown off, and lies flat where it falls
      if (i % 2) this.throwPiece(grip, offset(grip, at))
    })
  }

  private throwPiece(from: Point, way: Point) {
    const { act } = this
    act.put(shardPicture(act, PIECE, groundKey(act, from)), {
      ...from,
      height: 6,
      vx: 4 * way.x + within([-1, 1]),
      vy: 4 * way.y + within([-1, 1]),
      rise: within([130, 210]),
      spin: within([5, 11]),
      gravity: 420,
      bounce: 0.25,
      drag: 1,
      walls: 0.1,
      origin: [0.5, 0.6],
      shadow: 0.3,
      life: 1.8,
      fade: 0.5,
      onLand: (piece) => void Object.assign(piece, { turn: 0, spin: 0, drag: 6 }),
    })
  }
}

// It strikes on a beat: two quick sweeps, a rest, and one whose raised arm glows red before it falls. Step back from the sweeps and out from under the arm: then it is stuck in the stone
export const TRIO: Blow = {
  name: 'trio',
  reach: 2.3,
  rest: 0.8,
  run: (act) => new Trio(act, act.random.pick(['attack', 'attack2'])).run(),
}

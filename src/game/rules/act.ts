import type { Span } from '../art/bursts'
import type { Jet } from '../art/flames'
import { floorPicture, type Around, type Pen, type Picture, type Still } from '../art/pictures'
import type { Px } from '../art/px'
import { HERO_SHEETS, heroFrameOf, originOf } from '../art/sheets'
import {
  along,
  angleAlong,
  angleOf,
  centreOf,
  clamp,
  distance,
  farAlong,
  FLATNESS,
  mix,
  ORIGIN,
  pointOf,
  seenAs,
  towards,
  turnTo,
  wayOf,
  type Point,
} from '../iso'
import { canStand, fitNear, wayFrom } from '../world/grid'
import {
  cellIndexAt,
  FLAT,
  isFloor,
  isIn,
  isLand,
  roomAt,
  type Floor,
  type LevelObject,
  type PropKind,
} from '../world/level'
import { Actor } from './actor'
import type { Force } from './combat'
import type { Fight } from './fight'
import { HERO_RADIUS, SPEED } from './hero'
import { easedPool, flamesOf, poolSize, type Flame, type Lamp } from './light'
import type { Monster } from './monster'
import { SQUEEZED } from './steering'
import { Thing, type Art, type ThingOptions } from './things'

// What an attack does: at each yield it waits for the next step of the rules, or for so many seconds
export type Script = Generator<number | undefined, void, void>

interface Thread {
  script: Script
  // Seconds until it goes on; below zero it is so late, and what it does next is so much shorter
  wait: number
  // It goes on at the next step, whenever that is
  isStepping: boolean
  isDone: boolean
}

// How the way from one state to another goes, from 0 to 1
export const EASES = {
  linear: (t: number) => t,
  in: (t: number) => t * t,
  out: (t: number) => 1 - (1 - t) ** 2,
  inOut: (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2),
  // A little past its end and back
  back: (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
}
export type Ease = keyof typeof EASES | ((share: number) => number)
export const easeOf = (ease: Ease) => (typeof ease === 'function' ? ease : EASES[ease])

// One way a boss attacks; its script plays the whole of it, what is seen and heard too
export interface Attack {
  // Its pictures' first name
  name: string
  run: (act: Act) => Script
}

// An ordinary one: from how near it opens, and the seconds it rests from its end on
export interface Blow extends Attack {
  reach: number
  rest: number
}

// One it does now and then, where it can be used
export interface Special extends Attack {
  isFor?: (fight: Fight, monster: Monster) => boolean
}

// The room he is in too, if it is in one
export function sharedRoom({ level, hero }: Pick<Fight, 'level' | 'hero'>, at: Point) {
  const room = roomAt(level, at)
  return room === roomAt(level, hero) ? room : undefined
}
// For one that needs him in the same room; in a corridor it needs nothing
export const isWithHim = (fight: Fight, monster: Monster) =>
  !roomAt(fight.level, monster) || sharedRoom(fight, monster) !== undefined

export interface Attacks {
  blows: readonly Blow[]
  specials: readonly Special[]
  // Seconds from the end of a special to the next, where not as with any
  every?: Span
  // What it does as it wakes, before all else
  wakes?: Attack
}

// A piece of furniture, at the middle of its cell
export interface Prop extends Point {
  kind: PropKind
  object: LevelObject
}

// How a flame burns while something blows on it: next to its height, and the radians it leans
export interface Gust {
  burns: number
  lean: number
}

// Cells to each side of a boss that count as its room in a corridor
const AROUND = 5
// Seconds after harm in which the same thing does him none
const ONCE = 0.6
// How fast a body trembles
const TREMBLES = 70

// One use of an attack: its script, those that go on beside it, and all they may do
export class Act {
  time = 0
  // Seconds of this step
  dt = 0
  // Its script has ended or was cut short
  isOver = false
  readonly boss: Actor
  private readonly actors = new Map<Monster, Actor>()
  private threads: Thread[] = []
  // The one that runs just now
  private thread: Thread | undefined
  private readonly main: Thread
  private readonly things: Thing[] = []
  private readonly lamps: Lamp[] = []
  private readonly jets: Jet[] = []
  // When each thing of it harmed him last
  private readonly harmedAt = new Map<string, number>()

  constructor(
    readonly fight: Fight,
    monster: Monster,
    readonly attack: Attack,
    readonly isSpecial: boolean
  ) {
    this.boss = this.hold(monster)
    this.main = this.start(attack.run(this))
  }

  // At once, before the next step
  begin() {
    this.run(this.main)
  }

  get hero() {
    return this.fight.hero
  }

  get walk() {
    return this.fight.walk
  }

  // For what flies over the furniture
  get overhead() {
    return this.fight.overhead
  }

  get show() {
    return this.fight.show
  }

  get level() {
    return this.fight.level
  }

  // The run's chance: for all that changes the fight
  get random() {
    return this.fight.run.random
  }

  // Whether nothing of it is left to do
  get isDone() {
    return this.isOver && !this.threads.length
  }

  // Of this attack from one use to the next, whichever of those in it begins that
  memo<Memo extends object>(fresh: () => Memo): Memo {
    const { attack, boss, actors } = this
    const memo = (boss.monster.moves?.memos.get(attack) as Memo | undefined) ?? fresh()
    for (const { moves } of actors.keys()) moves?.memos.set(attack, memo)
    return memo
  }

  // Another of its kind that fights and does nothing just now, in the same hands until the end
  takePartner(within = Infinity): Actor | undefined {
    const { monster } = this.boss
    const isMate = (one: Monster) =>
      one !== monster &&
      one.kind === monster.kind &&
      one.isFree &&
      distance(one, this.hero) < within
    const partner = this.fight.monsters.find(isMate)
    if (!partner) return undefined
    // No sooner at him again than the one who began
    partner.rest = Math.max(partner.rest, monster.rest)
    return this.hold(partner)
  }

  // Back to its own ways
  release({ monster }: Actor) {
    if (this.actors.has(monster)) monster.enter('chasing')
  }

  // Time

  // A script that goes on beside this one, and to its end when this one has ended
  go(script: Script) {
    this.start(script)
  }

  later(seconds: number, work: () => void) {
    this.go(
      (function* () {
        yield seconds
        work()
      })()
    )
  }

  // Works in each step for so many seconds, told how much of them is over, from 0 to 1
  *phase(seconds: number, work?: (share: number) => void): Script {
    const { thread } = this
    let time = Math.max(0, -(thread?.wait ?? 0))
    if (time >= seconds && seconds > 0) work?.(1)
    while (time < seconds) {
      yield
      time += this.dt
      work?.(Math.min(1, time / seconds))
    }
    if (thread) thread.wait = Math.min(0, seconds - time)
  }

  // The same until that second of the attack, from as late as it is
  *until(second: number, work?: (share: number) => void): Script {
    const late = Math.max(0, -(this.thread?.wait ?? 0))
    yield* this.phase(Math.max(0, second - this.time + late), work)
  }

  // Takes numbers of anything from what they are to these
  *tween<Key extends string>(
    target: Record<NoInfer<Key>, number>,
    to: Record<Key, number>,
    seconds: number,
    ease: Ease = 'inOut'
  ): Script {
    const ways = (Object.keys(to) as Key[]).map((key) => ({ key, from: target[key], end: to[key] }))
    yield* this.phase(seconds, (share) => {
      for (const { key, from, end } of ways) target[key] = mix(from, end, easeOf(ease)(share))
    })
  }

  // Pictures

  // Of the same key only the first is painted, however often it is asked for
  picture(key: string, width: number, height: number, paint: Picture['paint']): Picture {
    return { key: this.keyOf(key), width, height, paint }
  }

  // One that goes with a body, painted in pixels from its feet
  pictureIn(key: string, { w, h, x, y }: Around, paint: (px: Px, pen: Pen) => void): Picture {
    return this.picture(key, w, h, (px, pen) => {
      pen.translate(x, y)
      paint(px, pen)
    })
  }

  // One flat on the floor, painted in cells as seen from above
  floorPicture(key: string, cells: number, draw: (pen: Pen) => void): Picture {
    return floorPicture(this.keyOf(key), cells, draw)
  }

  // Has them painted before they are shown, a few in each frame
  prepare(...pictures: Picture[]) {
    this.fight.stage.prepare(pictures)
  }

  put(art: Art, options?: ThingOptions): Thing {
    const thing = new Thing(art, options)
    this.things.push(thing)
    this.fight.stage.things.push(thing)
    return thing
  }

  // Flat on the floor
  lay(art: Art, options?: ThingOptions): Thing {
    return this.put(art, { isFlat: true, ...options })
  }

  // A light in the air, round about its place
  glow(art: Art, options?: ThingOptions): Thing {
    return this.put(art, { glows: true, origin: [0.5, 0.5], ...options })
  }

  // One that lies on the floor
  pool(art: Art, { scale = 1, ...options }: ThingOptions & Point): Thing {
    const looks = { glows: true, sy: FLATNESS, scale: poolSize(this.level, options, scale) }
    return this.lay(art, { ...looks, ...options })
  }

  // Takes one there, as large as there is room for it
  movePool(pool: Thing, at: Point, most: number) {
    const scale = easedPool(this.level, at, most, pool.scale, this.dt)
    Object.assign(pool, pointOf(at), { scale })
  }

  // A picture of it as it is now, in its place
  putDouble({ still, stance, monster: holder }: Actor, options?: ThingOptions) {
    const origin = originOf(still.sheet)
    return this.put(still, { ...stance, layer: 'body', origin, holder, ...options })
  }

  // One that it leaves behind as it moves on; none for who wants less motion
  leaveGhost(actor: Actor, alpha: number, seconds: number, options?: ThingOptions) {
    if (this.show.isStill) return
    this.putDouble(actor, { alpha, life: seconds, fade: seconds, holder: undefined, ...options })
  }

  // The hero as he looks now, to paint from
  get heroStill(): Still {
    const { cls } = this.fight.run
    return { sheet: HERO_SHEETS[cls], frame: heroFrameOf(this.hero, cls) }
  }

  // Light and air

  // A light that stays until it is put out or the attack is over
  lamp(lamp: Lamp): Lamp {
    this.lamps.push(lamp)
    this.fight.stage.lamps.add(lamp)
    return lamp
  }

  putOut(lamp: Lamp) {
    this.fight.stage.lamps.delete(lamp)
  }

  // Flames that shoot from there until it is shut or the attack is over
  jet(jet: Jet): Jet {
    this.jets.push(jet)
    this.fight.stage.jets.add(jet)
    return jet
  }

  shut(jet: Jet) {
    this.fight.stage.jets.delete(jet)
  }

  // So much of the room's light and of the hero's goes, from 0 to 1
  dark(share: number, seconds: number) {
    this.fight.stage.dim(this, share, seconds)
  }

  // Bends a flame, or blows it out: then its light is gone too
  gust(object: LevelObject, gust: Gust) {
    this.fight.stage.gust(this, object, gust)
  }

  // To and fro by so much at most; still for who wants less motion
  sway(most: number, pace = 40) {
    return this.show.isStill ? 0 : most * Math.sin(this.time * pace)
  }

  // Pixels by which a body trembles
  tremor(pixels = 1) {
    return Math.round(this.sway(pixels, TREMBLES))
  }

  // The room

  // The boss's, or the hero's while it is in a corridor
  get room(): Floor {
    const { level, hero, boss } = this
    return (
      roomAt(level, boss) ??
      roomAt(level, hero) ?? {
        x: Math.floor(boss.x) - AROUND,
        y: Math.floor(boss.y) - AROUND,
        w: 2 * AROUND + 1,
        h: 2 * AROUND + 1,
      }
    )
  }

  isInRoom(at: Point) {
    return isIn(this.room, at)
  }

  // What stands in it that holds nothing for a visitor
  get props(): Prop[] {
    const { level, room } = this
    const isProp = (object: LevelObject) => {
      const { kind, wall, hidden, content } = object
      const isThere = isIn(room, object) && level.blocked[cellIndexAt(level, object)] === 1
      return isThere && !wall && !hidden && !content && !FLAT.includes(kind)
    }
    return level.objects
      .filter(isProp)
      .map((object) => ({ ...centreOf(object), kind: object.kind, object }))
  }

  // What burns in it and on its walls
  get flames(): Flame[] {
    const { level, room } = this
    return flamesOf(level).filter(({ object }) => isIn(room, object, 1))
  }

  // Whether he sees it
  isSeen(at: Point) {
    return this.fight.isSeen(at)
  }

  // Whether one can walk there
  isOpen(at: Point) {
    return canStand(this.walk, at, 0)
  }

  // The same whatever stands on it: any floor, and any but water
  isFloor({ x, y }: Point) {
    return isFloor(this.level, Math.floor(x), Math.floor(y))
  }

  isLand({ x, y }: Point) {
    return isLand(this.level, Math.floor(x), Math.floor(y))
  }

  // Floor that something stands on
  isBlocked(at: Point) {
    return this.isFloor(at) && !this.isOpen(at)
  }

  // Takes what stands or lies there away for the rest of the run
  breakUp(object: LevelObject) {
    this.fight.clearAway(object)
  }

  // A patch of floor that burns for a while and hurts who stands on it
  setAlight(at: Point) {
    this.fight.setAlight(at)
  }

  // How far something this wide gets that way, and where that is
  ray(from: Point, way: Point, most: number, radius = 0) {
    return wayFrom(this.walk, from, way, most, radius)
  }

  // The hero

  // Where he will be in so many seconds if he goes on as he does
  aheadOf(seconds: number, most = Infinity): Point {
    const { hero } = this
    const far = hero.isWalking ? Math.min(most, SPEED * hero.pace * seconds) : 0
    return this.ray(hero, wayOf(hero.direction), far, HERO_RADIUS)
  }

  // How much of his walk goes that way, from 1 down to -1 for the way back; 0 while he stands
  heroGoes(way: Point) {
    const { isWalking, direction } = this.hero
    return isWalking ? farAlong(ORIGIN, wayOf(direction), way) : 0
  }

  // Radians he is round to the right of that way, seen from the boss
  heroOff(way: Point) {
    return turnTo(angleAlong(way), angleOf(this.boss, this.hero))
  }

  // Whether something so wide touches him there
  hits(at: Point, radius: number) {
    return this.fight.touchesHero(at, radius)
  }

  // The same all along a line
  hitsLine(from: Point, to: Point, radius: number) {
    const way = towards(from, to)
    const far = clamp(farAlong(from, this.hero, way), 0, distance(from, to))
    return this.hits(along(from, way, far), radius)
  }

  // Whether a blow from so many cells away gets to him, through no wall
  reaches(cells: number) {
    return this.fight.isHeroUp && this.fight.canStrike(this.boss.monster, cells)
  }

  // Does him so many times the harm of a common blow; tells whether it got through. What has a name harms him only every so often
  harm(share: number, force: Force, name?: string, every = ONCE): boolean {
    const { fight, time } = this
    if (!fight.isHeroUp) return false
    if (name) {
      if (time - (this.harmedAt.get(name) ?? -Infinity) < every) return false
      this.harmedAt.set(name, time)
    }
    return fight.hurt(this.boss.monster.harmOf(share, this.random), force)
  }

  // Off his feet that way, unless something stops him; hop: pixels
  throwHero(way: Point, cells: number, { speed = 10, hop = 0 } = {}) {
    this.hero.throw(way, cells, speed, hop)
  }

  // By hand, where he fits; tells whether he does
  moveHero(to: Point) {
    const isFree = canStand(this.walk, to, HERO_RADIUS)
    if (isFree) Object.assign(this.hero, pointOf(to))
    return isFree
  }

  // A step of the rules for all its scripts
  update(dt: number) {
    // One cut short is tidied by then
    if (this.isDone) return
    this.dt = dt
    this.time += dt
    for (const thread of [...this.threads]) this.run(thread)
    this.threads = this.threads.filter(({ isDone }) => !isDone)
    for (const actor of this.actors.values()) actor.update(dt)
    if (this.isDone) this.tidy()
  }

  // One of them has gone its own way: without the boss there is no attack, without its partner it goes on
  lose({ monster, facing }: Actor) {
    this.actors.delete(monster)
    // It goes on looking where its picture did, from where it can walk on
    monster.direction = seenAs(facing)
    Object.assign(monster, fitNear(this.walk, monster, Math.min(SQUEEZED, monster.radius)))
    for (const thing of this.things)
      if (thing.holder === monster || thing.body === monster) thing.remove()
    if (monster === this.boss.monster) this.cut()
  }

  // In the middle of it, as the boss falls or he is up again: what lies on the floor stays its time, all else goes
  private cut() {
    if (this.isOver) return
    for (const thread of this.threads) thread.isDone = true
    this.threads = []
    for (const thing of this.things) if (!thing.isFlat) thing.end()
    this.finish()
    this.tidy()
  }

  private finish() {
    this.isOver = true
    for (const actor of [...this.actors.values()]) this.release(actor)
    this.fight.stage.close(this)
  }

  // What has no end of its own ends with it
  private tidy() {
    for (const thing of this.things) if (thing.life === Infinity) thing.end()
    for (const lamp of this.lamps) this.putOut(lamp)
    for (const jet of this.jets) this.shut(jet)
    this.fight.stage.calm(this)
    Object.assign(this.hero, { turn: 0, tint: undefined })
  }

  private hold(monster: Monster): Actor {
    const actor = new Actor(this, monster)
    monster.follow(actor)
    this.actors.set(monster, actor)
    return actor
  }

  private start(script: Script): Thread {
    const thread = { script, wait: 0, isStepping: false, isDone: false }
    this.threads.push(thread)
    return thread
  }

  private run(thread: Thread) {
    this.thread = thread
    thread.wait = thread.isStepping ? 0 : thread.wait - this.dt
    // Rounding must not cost it a step
    while (!thread.isDone && thread.wait < 1e-6) {
      const { done, value } = thread.script.next()
      if (done) thread.isDone = true
      thread.isStepping = !value
      if (!value) break
      thread.wait += value
    }
    if (thread === this.main && thread.isDone && !this.isOver) this.finish()
  }

  private keyOf(key: string) {
    return `${this.boss.monster.kind}/${this.attack.name}/${key}`
  }
}

import {
  along,
  angleAlong,
  angleAt,
  centreOf,
  distance,
  eighthsTo,
  ORIGIN,
  towards,
  turnTo,
  wayOf,
  wrap,
  type Point,
} from '../iso'
import { fallOf, impactOf, MONSTER_SHEETS } from '../art/sheets'
import { hasClearWay } from '../world/grid'
import type { ChampionId, MonsterKind, Spawn } from '../world/level'
import type { Random } from '../world/rng'
import type { Actor } from './actor'
import type { Fight } from './fight'
import { HERO_RADIUS } from './hero'
import { CHAMPIONS, girthOf, MONSTERS } from './monsters'
import type { Moves } from './stage'
import { Body } from './steering'

// How near the hero wakes one that sees him, in cells, if its rules name no other
const WAKES_AT = 9
// Cells beyond its reach that it starts an attack from, and that the blow still lands at
const EAGER = 0.25
export const LENIENT = 0.7
// Seconds one that gets up again stays down
const DOWN = 1.6
const FLINCH = 0.15
const FLASH = 0.09
// What the lair's keeper has of its kind's health and size
const KEEPER = { health: 1.8, scale: 1.12 }

// How far off one flies at him, how fast in cells a second, and for how long at most
const SWOOP = { least: 3.4, most: 9, speed: 8, seconds: 0.75 }
// Seconds until its first swoop, and tenths of one until the next
const FIRST_SWOOP = 1.5
const NEXT_SWOOP = [45, 65] as const
// And seconds from the end of a boss's own attack at least, for one of them draws off as far as a swoop may start from
const AFTER_ATTACK = 1.2
// How often one that grows does, in seconds, by how much and up to what; and what a size more adds to its damage
const GROWS_EVERY = 6
const GROWTH = { step: 0.1, most: 1.5, damage: 1.4 }
// How near to him a boss waits while another is in a special, in cells
const WAITS_AT = 4
// Pixels a second at which one cut off in the air comes down
const FALLS = 320

type MonsterState = 'asleep' | 'chasing' | 'attacking' | 'acting' | 'stunned' | 'down' | 'dead'

export class Monster extends Body {
  readonly kind: MonsterKind
  readonly champion: ChampionId | undefined
  readonly isFinal: boolean
  readonly maxHealth: number
  health: number
  hasRisen = false
  hasCalled = false
  state: MonsterState = 'asleep'
  // Seconds in its state
  time = 0
  // Seconds left of a flinch, and of the flash of a hit
  flinch = 0
  flash = 0
  // What it does while acting, as its sheet names the pictures
  act = ''
  // A boss's attacks, and what plays the one it is at
  moves: Moves | undefined
  actor: Actor | undefined
  // Pixels above the floor, below zero with its weapon down in it
  lift = 0
  // Seconds until it can attack
  rest: number
  private isDazedNext = false
  // Seconds it has grown for since it woke
  private grownFor = 0
  // Of his bolts and blows, for one that turns some back
  private met = 0
  private stun = 0
  private hasStruck = false
  private isThrowing = false
  // Seconds until it can throw
  private throwRest = 2
  private swoopRest = FIRST_SWOOP
  // The way it flies
  private way = ORIGIN

  constructor({ kind, champion, isFinal, ...cell }: Spawn, random: Random) {
    super(centreOf(cell), girthOf(kind), random.int(0, 7))
    this.kind = kind
    this.champion = champion
    this.isFinal = isFinal ?? false
    this.maxHealth = Math.round(this.rules.health * (this.gain?.health ?? 1))
    this.health = this.maxHealth
    this.rest = random.int(3, 10) / 10
    this.direction = this.directionFor(wayOf(this.direction))
  }

  get rules() {
    return MONSTERS[this.kind]
  }

  get title() {
    return this.champion && CHAMPIONS[this.champion]
  }

  get name() {
    return this.title?.name ?? this.rules.name
  }

  // What makes it more than its kind
  private get gain() {
    return this.isFinal && !this.rules.isKeeper ? KEEPER : this.title
  }

  // Next to its size as it woke
  private get growth() {
    return Math.min(GROWTH.most, 1 + GROWTH.step * Math.floor(this.grownFor / GROWS_EVERY))
  }

  get scale() {
    return (this.gain?.scale ?? 1) * this.growth
  }

  get isAlive() {
    return this.state !== 'dead'
  }

  get isAwake() {
    return this.isAlive && this.state !== 'asleep'
  }

  // Whether a blow or a shot finds it
  get canBeHit() {
    return this.isAlive && !this.actor?.isOutOfReach
  }

  // A run goes up and down by two pixels
  get isInAir() {
    return this.lift > 2
  }

  // Whether a script may take it: it does nothing and stands on the floor
  get isFree() {
    return this.state === 'chasing' && !this.lift
  }

  // Whether its fall is still to be seen
  get isFalling() {
    return !this.isAlive && this.time < fallOf(this.kind)
  }

  // The radius a blow or a shot finds
  get breadth() {
    return this.rules.radius * this.scale
  }

  // The box of its rules at its own size
  get box(): [width: number, height: number] {
    const [width, height] = this.rules.box
    return [width * this.scale, height * this.scale]
  }

  get speed() {
    return this.rules.speed * (this.title?.speed ?? 1)
  }

  get experience() {
    return this.rules.experience * (this.title?.experience ?? 1)
  }

  private get strength() {
    return (this.title?.damage ?? 1) * (1 + GROWTH.damage * (this.growth - 1))
  }

  rollDamage(random: Random) {
    return Math.round(random.int(...this.rules.damage) * this.strength)
  }

  // Of an attack so many times as hard as its common blow, a tenth more or less
  harmOf(share: number, random: Random) {
    const [least, most] = this.rules.damage
    const common = ((least + most) / 2) * this.strength
    return Math.max(1, Math.round(common * share * random.between(0.9, 1.1)))
  }

  // Counts a bolt or a blow that would hit it, and tells whether this one goes back; none does while it stands open
  turnsBack() {
    const { turnsBack } = this.rules
    if (turnsBack === undefined || this.actor?.isOpen) return false
    return ++this.met % turnsBack === 0
  }

  // Seconds of its fall that are over already as it dies: it lies there, or a script shows it bent
  private get fallen() {
    if (this.state === 'down') return this.time
    const [animation, share = 0] = this.actor?.picture ?? []
    return animation === 'die' ? share * fallOf(this.kind) : 0
  }

  enter(state: MonsterState) {
    const { actor } = this
    this.time = state === 'dead' ? this.fallen : 0
    this.state = state
    this.halt()
    this.actor = undefined
    this.isDazedNext = false
    if (state === 'asleep') {
      this.grownFor = 0
      this.swoopRest = FIRST_SWOOP
    }
    actor?.act.lose(actor)
  }

  // Into the hands of a script, until it enters another state
  follow(actor: Actor) {
    this.enter('acting')
    this.act = ''
    this.actor = actor
    this.swoopRest = Math.max(this.swoopRest, AFTER_ATTACK)
  }

  // Nothing stops a special, and in the air it is dazed as it lands
  daze(seconds: number) {
    const { actor } = this
    if (actor?.act.isSpecial) return
    this.stun = seconds
    if (actor && this.isInAir) this.isDazedNext = true
    else this.enter('stunned')
  }

  // Past the one it shuns: the nearer beside that
  override directionFor(way: Point) {
    const direction = super.directionFor(way)
    const { shuns } = this.rules
    if (direction !== shuns) return direction
    const off = turnTo(angleAt(shuns), angleAlong(way))
    // Halfway between the two it keeps the one it has, or it would twitch
    if (Math.abs(off) < 0.2 && Math.abs(eighthsTo(this.direction, shuns)) === 1)
      return this.direction
    return wrap(off > 0 ? shuns - 1 : shuns + 1, 8)
  }

  // Asleep where it stands, its wounds kept
  calm() {
    if (this.state === 'down') this.recover()
    if (this.isAwake) this.enter('asleep')
  }

  // The picture of a hit; one in the middle of its own attack goes on with it
  react() {
    this.flash = FLASH
    this.flinch = FLINCH
  }

  update(dt: number, around: Fight) {
    const { isFalling } = this
    this.time += dt
    this.flash = Math.max(0, this.flash - dt)
    this.flinch = Math.max(0, this.flinch - dt)
    if (this.rules.grows && this.isAwake && around.isHeroUp) this.grow(dt, around)
    // Killed with its feet below the floor it falls from there, or it would hop up
    const lowest = this.isAlive ? 0 : Math.min(0, this.lift)
    if (!this.actor) this.lift = Math.max(lowest, this.lift - FALLS * dt)
    else if (this.isDazedNext && !this.isInAir) this.enter('stunned')
    // Its script does all else, to its end once he has fallen too, and none of its rests runs down
    else return
    switch (this.state) {
      case 'dead':
        if (this.rules.splits && isFalling && !this.isFalling) around.split(this)
        return
      case 'asleep':
        if (around.isHeroUp && this.notices(around)) around.wake(this)
        return
      case 'down':
        if (this.time < DOWN) return
        this.recover()
        this.enter('chasing')
        around.rise(this)
        return
      case 'stunned':
        if (this.time >= this.stun) this.enter('chasing')
        return
    }
    this.rest -= dt
    this.throwRest -= dt
    this.swoopRest -= dt
    // Nothing left to strike
    if (!around.isHeroUp) this.enter('chasing')
    else if (this.state === 'attacking') this.attack(around)
    else if (this.state === 'acting') this.swoop(dt, around)
    else this.chase(dt, around)
  }

  private recover() {
    this.health = Math.round(this.maxHealth / 3)
  }

  // The one that keeps the lair sleeps for as long as the seal holds
  private notices(around: Fight) {
    if (this.isFinal && !around.isSealOpen) return false
    return around.isSeen(this) && distance(this, around.hero) < (this.rules.wakesAt ?? WAKES_AT)
  }

  private begin({ hero, stage }: Fight, isThrowing: boolean) {
    if (this.moves) return stage.strike(this, this.moves)
    this.enter('attacking')
    this.hasStruck = false
    this.isThrowing = isThrowing
    this.rest = this.rules.cooldown
    this.face(hero)
  }

  private attack(around: Fight) {
    const { reach, attackTime, throws } = this.rules
    const impact = impactOf(MONSTER_SHEETS[this.kind], 'attack') ?? 0.6
    this.face(around.hero)
    if (!this.hasStruck && this.time >= impact * attackTime) {
      this.hasStruck = true
      if (throws && this.isThrowing) around.shoot(this, throws)
      else if (around.canStrike(this, reach + LENIENT)) around.strikeHero(this)
    }
    if (this.time >= attackTime) this.enter('chasing')
  }

  private grow(dt: number, { show }: Fight) {
    const { growth } = this
    this.grownFor += dt
    if (this.growth === growth) return
    show.play('roar')
    show.burst('surge', this, this.box[1] / 2)
  }

  private takeOff({ hero, run, show }: Fight) {
    this.enter('acting')
    this.act = 'swoop'
    this.face(hero)
    this.way = towards(this, hero)
    this.swoopRest = run.random.int(...NEXT_SWOOP) / 10
    show.play('slash')
  }

  // Straight on until something is in its way or he is in reach, and strikes at once, unless another's special is due
  private swoop(dt: number, around: Fight) {
    const isClear = this.stepTo(along(this, this.way, SWOOP.speed * dt), around.walk)
    const isThere = around.canStrike(this, this.rules.reach + EAGER)
    if (isClear && !isThere && this.time < SWOOP.seconds) return
    if (this.moves && around.stage.isTaken) this.enter('chasing')
    else this.begin(around, false)
  }

  private chase(dt: number, around: Fight) {
    const { hero, walk, ways } = around
    const { reach, throws, range = 0, keepsOff = 0, throwsEvery, bitesAt = 0 } = this.rules
    const away = distance(this, hero)
    const isSeen = around.isSeen(this)
    // They take turns, or nobody could tell their specials apart
    const isWaiting = this.moves !== undefined && around.stage.isTaken
    const canSwoop =
      this.rules.swoops &&
      !isWaiting &&
      this.swoopRest <= 0 &&
      isSeen &&
      away > SWOOP.least &&
      away < SWOOP.most &&
      hasClearWay(walk, this, hero, this.radius)
    if (canSwoop) return this.takeOff(around)

    const hasShot =
      throws !== undefined && isSeen && away <= range && around.fliesTo(throws, this, hero)
    const isBacking = isWaiting ? away < WAITS_AT : hasShot && away < keepsOff
    // Without a blow of its own it throws whenever it attacks
    const isShooter = throws !== undefined && !throwsEvery
    // A boss steps into its blows: with furniture before it, it comes round that first, as near as any of its kind
    const { blow } = this.moves ?? {}
    const opensAt =
      (blow && hasClearWay(walk, this, hero, HERO_RADIUS) ? blow.reach : reach) + EAGER
    const canHit = isShooter && hasShot ? !isBacking : around.canStrike(this, opensAt)

    if (canHit && !isWaiting && this.rest <= 0) return this.begin(around, isShooter)
    if (throwsEvery && hasShot && away > bitesAt && this.throwRest <= 0) {
      this.throwRest = throwsEvery
      return this.begin(around, true)
    }

    let way: Point | undefined
    if (isBacking) way = towards(hero, this)
    else if (isWaiting ? away > WAITS_AT + 1 : !canHit) {
      way = this.wayTo(hero, isSeen, walk, ways)
      if (!way && away > 14) return this.enter('asleep')
    }
    const speed = this.speed * (isBacking ? 0.8 : 1)
    this.heed(dt, Boolean(way) && !isBacking)
    this.move(dt, this.pushed(way, speed, around), speed, walk, hero)
    if (isBacking || !way) this.face(hero)
  }

  // Its way, kept apart from the other monsters and off the hero
  private pushed(way: Point | undefined, speed: number, { hero, monsters }: Fight): Point {
    let push = { x: (way?.x ?? 0) * speed, y: (way?.y ?? 0) * speed }
    const from = (other: Point, room: number, force: number) => {
      if (distance(this, other) < room) push = along(push, towards(other, this), force)
    }
    for (const other of monsters)
      if (other !== this && other.isAlive) from(other, (this.radius + other.radius) * 1.1, 1.2)
    from(hero, this.radius + HERO_RADIUS + 0.05, 1)
    return push
  }
}

import { along, centreOf, distance, towards, type Point } from '../iso'
import { fallOf, impactsOf, MONSTER_SHEETS } from '../art/sheets'
import { canStand, hasClearWay, type Walk } from '../world/grid'
import type { ChampionId, MonsterKind, Spawn } from '../world/level'
import type { Random } from '../world/rng'
import type { Fight } from './fight'
import { HERO_RADIUS } from './hero'
import { CHAMPIONS, girthOf, MONSTERS } from './monsters'
import { Body } from './steering'

// How near the hero wakes one that sees him, in cells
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
// How often one that grows does, in seconds, by how much and up to what; and what a size more adds to its damage
const GROWS_EVERY = 6
const GROWTH = { step: 0.1, most: 1.5, damage: 1.4 }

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
  // The arm it strikes with, as its sheet names the pictures
  swing: 'attack' | 'attack2' = 'attack'
  // What it does while acting, named the same way
  act = ''
  // Seconds it has grown for since it woke
  private grownFor = 0
  // Of his bolts and blows, for one that turns some back
  private met = 0
  private stun = 0
  // The blows of this attack that have landed
  private struck = 0
  private isThrowing = false
  // Seconds until it can attack, and throw
  private rest: number
  private throwRest = 2
  private swoopRest = FIRST_SWOOP
  // The way it flies
  private way: Point = { x: 0, y: 0 }

  constructor({ kind, champion, isFinal, ...cell }: Spawn, random: Random) {
    super(centreOf(cell), girthOf(kind), random.int(0, 7))
    this.kind = kind
    this.champion = champion
    this.isFinal = isFinal ?? false
    this.maxHealth = Math.round(this.rules.health * (this.gain?.health ?? 1))
    this.health = this.maxHealth
    this.rest = random.int(3, 10) / 10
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
    return this.isFinal ? KEEPER : this.title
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

  rollDamage(random: Random) {
    const strength = (this.title?.damage ?? 1) * (1 + GROWTH.damage * (this.growth - 1))
    return Math.round(random.int(...this.rules.damage) * strength)
  }

  // Counts a bolt or a blow that would hit it, and tells whether this one goes back
  turnsBack() {
    const { turnsBack } = this.rules
    return turnsBack !== undefined && ++this.met % turnsBack === 0
  }

  enter(state: MonsterState) {
    // One killed where it lies does not fall again
    if (this.state !== 'down' || state !== 'dead') this.time = 0
    this.state = state
    this.isWalking = false
    if (state !== 'asleep') return
    this.grownFor = 0
    this.swoopRest = FIRST_SWOOP
  }

  daze(seconds: number) {
    this.stun = seconds
    this.enter('stunned')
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
    // Nothing left to strike: it ends its blow and stands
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
    return around.isSeen(this) && distance(this, around.hero) < WAKES_AT
  }

  private begin({ hero, walk }: Fight, isThrowing: boolean) {
    this.enter('attacking')
    if (this.rules.isTwoArmed) this.changeArm(hero, walk)
    this.struck = 0
    this.isThrowing = isThrowing
    this.rest = this.rules.cooldown
    this.face(hero)
  }

  // The one with more room beside it, else the other one in turn
  private changeArm(hero: Point, walk: Walk) {
    const { x, y } = towards(this, hero)
    const ahead = along(this, { x, y }, 0.6)
    const roomTo = (side: Point) =>
      [1, 1.6, 2.2].filter((far) => canStand(walk, along(ahead, side, far), 0)).length
    const first = roomTo({ x: -y, y: x })
    const second = roomTo({ x: y, y: -x })
    const isSecond = first === second ? this.swing === 'attack' : second > first
    this.swing = isSecond ? 'attack2' : 'attack'
  }

  private attack(around: Fight) {
    const { reach, attackTime, throws, breaksGround, burns } = this.rules
    const impacts = impactsOf(MONSTER_SHEETS[this.kind], this.swing) ?? [0.6]
    const impact = impacts[this.struck]
    this.face(around.hero)
    if (impact !== undefined && this.time >= impact * attackTime) {
      this.struck++
      if (breaksGround) around.slam(this)
      if (burns && this.swing === 'attack2') around.burn(this)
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

  // Straight on until something is in its way or he is in reach, and strikes at once
  private swoop(dt: number, around: Fight) {
    const isFree = this.stepTo(along(this, this.way, SWOOP.speed * dt), around.walk)
    const isThere = around.canStrike(this, this.rules.reach + EAGER)
    if (!isFree || isThere || this.time >= SWOOP.seconds) this.begin(around, false)
  }

  private chase(dt: number, around: Fight) {
    const { hero, walk, ways } = around
    const { reach, throws, range = 0, keepsOff = 0, throwsEvery, bitesAt = 0 } = this.rules
    const away = distance(this, hero)
    const isSeen = around.isSeen(this)
    const canSwoop =
      this.rules.swoops &&
      this.swoopRest <= 0 &&
      isSeen &&
      away > SWOOP.least &&
      away < SWOOP.most &&
      hasClearWay(walk, this, hero, this.radius)
    if (canSwoop) return this.takeOff(around)

    const hasShot =
      throws !== undefined && isSeen && away <= range && around.fliesTo(throws, this, hero)
    const isBacking = hasShot && away < keepsOff
    // Without a blow of its own it throws whenever it attacks
    const isShooter = throws !== undefined && !throwsEvery
    const canHit = isShooter && hasShot ? !isBacking : around.canStrike(this, reach + EAGER)

    if (canHit && this.rest <= 0) return this.begin(around, isShooter)
    if (throwsEvery && hasShot && away > bitesAt && this.throwRest <= 0) {
      this.throwRest = throwsEvery
      return this.begin(around, true)
    }

    let way: Point | undefined
    if (isBacking) way = towards(hero, this)
    else if (!canHit) {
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

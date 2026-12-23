import { along, centreOf, distance, towards, type Point } from '../iso'
import { fallOf, impactOf, MONSTER_SHEETS } from '../art/sheets'
import { canStand, type Walk } from '../world/grid'
import type { ChampionId, MonsterKind, Spawn } from '../world/level'
import type { Random } from '../world/rng'
import { HERO_RADIUS } from './hero'
import { CHAMPIONS, girthOf, MONSTERS } from './monsters'
import type { ProjectileKind } from './projectiles'
import { Body, type Ways } from './steering'

// How near the hero wakes one that sees him, in cells
const WAKES_AT = 9
// Cells beyond its reach that it starts an attack from, and that the blow still lands at
const EAGER = 0.25
const LENIENT = 0.7
// Seconds one that gets up again stays down
const DOWN = 1.6
const FLINCH = 0.15
const FLASH = 0.09
// How much tougher the lair's keeper is than its kind
const KEEPER_HEALTH = 1.8

type MonsterState = 'asleep' | 'chasing' | 'attacking' | 'stunned' | 'down' | 'dead'

// What a monster meets
export interface Surroundings {
  readonly hero: Point
  readonly isHeroUp: boolean
  readonly isSealOpen: boolean
  readonly walk: Walk
  readonly ways: Ways
  readonly monsters: readonly Monster[]
  isSeen: (point: Point) => boolean
  // Whether that kind of shot meets nothing on its way
  fliesTo: (kind: ProjectileKind, from: Point, to: Point) => boolean
  // Whether a blow that lands so many cells away gets to the hero
  canStrike: (monster: Monster, reach: number) => boolean
  wake: (monster: Monster) => void
  strikeHero: (monster: Monster) => void
  shoot: (monster: Monster, kind: ProjectileKind) => void
  rise: (monster: Monster) => void
  slam: (monster: Monster) => void
  split: (monster: Monster) => void
}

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
  // Its other arm's turn
  isSecondArm = false
  private stun = 0
  private hasStruck = false
  private isThrowing = false
  // Seconds until it can attack, and throw
  private rest: number
  private throwRest = 2

  constructor({ kind, champion, isFinal, ...cell }: Spawn, random: Random) {
    super(centreOf(cell), girthOf(kind), random.int(0, 7))
    this.kind = kind
    this.champion = champion
    this.isFinal = isFinal ?? false
    const toughness = this.isFinal ? KEEPER_HEALTH : (this.title?.health ?? 1)
    this.maxHealth = Math.round(this.rules.health * toughness)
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

  get scale() {
    return this.title?.scale ?? 1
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

  // Pictures a second of its walk
  get treads() {
    return this.rules.treads * (this.title?.speed ?? 1)
  }

  get experience() {
    return this.rules.experience * (this.title?.experience ?? 1)
  }

  rollDamage(random: Random) {
    return Math.round(random.int(...this.rules.damage) * (this.title?.damage ?? 1))
  }

  enter(state: MonsterState) {
    // One killed where it lies does not fall again
    if (this.state !== 'down' || state !== 'dead') this.time = 0
    this.state = state
    this.isWalking = false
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

  update(dt: number, around: Surroundings) {
    const { isFalling } = this
    this.time += dt
    this.flash = Math.max(0, this.flash - dt)
    this.flinch = Math.max(0, this.flinch - dt)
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
    // Nothing left to strike: it ends its blow and stands
    if (!around.isHeroUp) this.enter('chasing')
    else if (this.state === 'attacking') this.attack(around)
    else this.chase(dt, around)
  }

  private recover() {
    this.health = Math.round(this.maxHealth / 3)
  }

  // The one that keeps the lair sleeps for as long as the seal holds
  private notices(around: Surroundings) {
    if (this.isFinal && !around.isSealOpen) return false
    return around.isSeen(this) && distance(this, around.hero) < WAKES_AT
  }

  private begin({ hero, walk }: Surroundings, isThrowing: boolean) {
    this.enter('attacking')
    if (this.rules.isTwoArmed) this.changeArm(hero, walk)
    this.hasStruck = false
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
    this.isSecondArm = first === second ? !this.isSecondArm : second > first
  }

  private attack(around: Surroundings) {
    const { reach, attackTime, throws } = this.rules
    const impact = impactOf(MONSTER_SHEETS[this.kind], 'attack') ?? 0.6
    this.face(around.hero)
    if (!this.hasStruck && this.time >= impact * attackTime) {
      this.hasStruck = true
      if (this.rules.isTwoArmed) around.slam(this)
      if (throws && this.isThrowing) around.shoot(this, throws)
      else if (around.canStrike(this, reach + LENIENT)) around.strikeHero(this)
    }
    if (this.time >= attackTime) this.enter('chasing')
  }

  private chase(dt: number, around: Surroundings) {
    const { hero, walk, ways } = around
    const { reach, throws, range = 0, keepsOff = 0, throwsEvery, bitesAt = 0 } = this.rules
    const away = distance(this, hero)
    const isSeen = around.isSeen(this)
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
  private pushed(way: Point | undefined, speed: number, { hero, monsters }: Surroundings): Point {
    const push = { x: (way?.x ?? 0) * speed, y: (way?.y ?? 0) * speed }
    const from = (other: Point, room: number, force: number) => {
      const away = distance(this, other)
      if (away >= room || away < 0.001) return
      const off = towards(other, this)
      push.x += off.x * force
      push.y += off.y * force
    }
    for (const other of monsters)
      if (other !== this && other.isAlive) from(other, (this.radius + other.radius) * 1.1, 1.2)
    from(hero, this.radius + HERO_RADIUS + 0.05, 1)
    return push
  }
}

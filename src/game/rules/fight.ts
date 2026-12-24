import type { BurstKind } from '../art/bursts'
import { HERO_SHEETS, impactsOf } from '../art/sheets'
import {
  along,
  angleOf,
  cellOf,
  cellsAround,
  centreOf,
  distance,
  nearest,
  stepAt,
  towards,
  turnTo,
  wayOf,
  type Point,
} from '../iso'
import { fill, lasts, limitsOf, noEffects, REFILL, type Run } from '../run'
import type { SoundId } from '../sfx'
import { canStand, FAR, flowTo, hasClearWay, walkOn, type Walk } from '../world/grid'
import {
  cellIndexAt,
  indexAt,
  isFloor,
  isOpenOrWater,
  isUsable,
  isWater,
  keeperOf,
  roomAt,
  type Level,
  type LevelObject,
  type MonsterKind,
} from '../world/level'
import { SETTINGS } from '../world/settings'
import {
  ABILITIES,
  abilitiesOf,
  barTo,
  DARTS,
  DICE,
  EFFECT_SECONDS,
  PUSHES,
  STEP_RANGE,
  SURGE,
  takesScroll,
  timesAt,
  type AbilityId,
} from './abilities'
import { heal, hurtHero, wound, type Harm } from './combat'
import { roll } from './dice'
import { ARRIVED, HERO_RADIUS, type Hero } from './hero'
import { hoardOf, Lair } from './lair'
import { FINDING, gain, readingOf } from './levels'
import { canDrink, chestOf, dropsOf, healingOf, Loot } from './loot'
import { Monster } from './monster'
import { drawnFor, MONSTERS, WIDEST } from './monsters'
import { FLIGHTS, Projectile, type ProjectileKind, type Shot } from './projectiles'
import { Ways } from './steering'

// The rules go on in steps no longer than this, so he walks, his darts turn and blows land on a slow device as on a fast one
export const RULE_STEP = 0.05
// Mana or stamina that comes back each second
const RECOVERY = 10 / 30
// What a web leaves of his pace
const WEBBED = 0.55
// How far off an ability without a target finds its monster
const FINDS = 11
// A monster behind something counts as this many cells further away
const HIDDEN = 6
// How far off a dart whose monster has died finds another
const DART_FINDS = 6
// Radians between two darts as they set off
const DART_SPREAD = 0.55
// Cells to each side at which a shot finds a body, and that its way must have clear
const SHOT_HITS = 0.2
const BERTH = 0.14
// In front of him, when there is nothing to aim at
const AHEAD = 4
// A monster wakes those around it, and a bolt on a wall those that hear it
const WAKES = 3.5
const HEARS = 4
// How near the hero a mimic gives itself away
export const MIMIC_WAKES = 1.8
// Seconds the readout stays with a monster he went for
const REMEMBERS = 3
// Cells the hero's blow is lenient by
const LENIENT = 0.4
// The share of a body's radius that a blow and a blast find it from
const EDGE = 0.6
// A body this near needs no aim
const BESIDE = 0.6
// Radians either side of where he points: a swing or a shove, and a sweep
const SWING = 0.9
const SWEEP = 1.9
// Seconds from a Longsword's blow to its second
const SECOND_SWING = 0.2
// The share of his attacks that hit twice as hard: the wizard's, the fighter's, and his from a level on
const BOLT_CRITICAL = 0.06
const SWORD_CRITICAL = 0.05
const SHARP_CRITICAL = 0.1
const SHARP_AT = 3
// Seconds a charge dazes, and the lair's keeper; and the cells it moves that one at most
const DAZES = 1.4
const DAZES_KEEPER = 0.8
const PUSHES_KEEPER = 1
// How near the lair's keeper is while the readout stays with it, in cells
const STAYS = 12
// Cells between two looks along a leap or a push
const LOOK_EVERY = 0.25
// The share of a bolt or a blow that one who turns it back gives him
const TURNED = 0.6
// The floor a censer sets alight: cells from it at most, its radius and how far beside it burns him still
const CENSER_REACH = 1.8
export const FIRE_RADIUS = 0.85
const SINGES = 0.2
// The seconds it burns, until it hurts first, and from then on
export const FIRE_SECONDS = 3.2
const FIRST_BURN = 0.25
const BURNS_EVERY = 0.5
const BURN = [2, 3] as const
// Pixels above the floor
const CHEST_HIGH = 20
const OVERHEAD = 44

// A point, or as near to it as so many cells get
const upTo = (from: Point, to: Point, most: number) =>
  along(from, towards(from, to), Math.min(most, distance(from, to)))

export type NumberKind = 'dealt' | 'critical' | 'taken' | 'healed'

// What there is to see and to hear of a fight; the scene draws and plays it
export interface Show {
  number: (kind: NumberKind, amount: number, at: Point, height: number) => void
  burst: (kind: BurstKind, at: Point, height: number) => void
  // A light that fades
  flare: (at: Point, radius: number, power: number, seconds: number) => void
  shake: (seconds: number, pixels: number) => void
  scorch: (at: Point) => void
  play: (sound: SoundId) => void
  // He must look around anew: an object of the level came or went, or he rose elsewhere
  change: () => void
  // Only its cost keeps an ability from him
  refuse: () => void
}

// A patch of floor alight
export interface Fire extends Point {
  // Seconds it has burned, and until it hurts again
  age: number
  hurtsIn: number
}

// What an ability is meant for; a monster takes the aim along
export type Aim = Monster | Point

// What a blow or a blast looks at: a monster, or a mimic that still passes for a chest
type Struck = Point & Pick<Monster, 'breadth'>

// What a shot can run into
type Met = Monster | 'hero' | 'wall'

// The monsters, what flies and what lies there, what the hero does to them and they to him, and what he gains by it
export class Fight {
  readonly monsters: Monster[] = []
  // Those whose pictures are still on their way
  private awaited: Monster[]
  projectiles: Projectile[] = []
  fires: Fire[] = []
  readonly ways: Ways
  readonly loot: Loot
  readonly lair: Lair
  // Darts fly over the furniture, and all that is thrown over water
  private readonly overhead: Walk
  private readonly overWater: Walk
  private readonly mimics: LevelObject[]
  private lastFoe: { monster: Monster; at: number } | undefined
  // What is still to come, by the run's time
  private pending: { at: number; act: () => void }[] = []

  constructor(
    readonly level: Level,
    readonly hero: Hero,
    readonly walk: Walk,
    private readonly inSight: Uint8Array,
    readonly show: Show,
    private readonly runOf: () => Run,
    // Whether the pictures of a kind are there
    private readonly hasArt: (kind: MonsterKind) => boolean
  ) {
    const { random } = this.run
    this.awaited = level.monsters.map((spawn) => new Monster(spawn, random))
    const keeper = keeperOf(this.awaited)
    this.letIn()
    this.overhead = walkOn(level, () => this.run.isSealOpen, isFloor)
    this.overWater = walkOn(level, () => this.run.isSealOpen, isOpenOrWater)
    this.mimics = level.objects.filter(({ mimic }) => mimic)
    this.ways = new Ways(level, walk, WIDEST)
    this.loot = new Loot(walk, hoardOf(level))
    this.lair = new Lair(level, keeper, show, this.isSeen, this.isFree, this.canJoin)
  }

  get isHeroUp() {
    return this.run.health > 0
  }

  get isSealOpen() {
    return this.run.isSealOpen
  }

  // Whether more moves than a breath
  get isLively() {
    return (
      this.projectiles.length > 0 ||
      this.loot.drops.some((drop) => drop.height > 0 && this.isSeen(drop)) ||
      this.monsters.some(
        (monster) =>
          this.isSeen(monster) && (monster.isAwake || monster.flash > 0 || monster.isFalling)
      )
    )
  }

  // The living ones he sees and could get to
  get seen(): Monster[] {
    const { isSealOpen } = this
    return this.monsters.filter(
      (monster) => monster.isAlive && this.isSeen(monster) && (isSealOpen || !monster.isFinal)
    )
  }

  // The one he hit a moment ago
  get foe(): Monster | undefined {
    const { lastFoe, run } = this
    const isFresh = lastFoe?.monster.isAlive && run.time - lastFoe.at < REMEMBERS
    return isFresh ? lastFoe.monster : undefined
  }

  // The lair's, while it is up and near
  get keeper(): Monster | undefined {
    const { keeper } = this.lair
    if (!keeper?.isAwake) return undefined
    return this.isSeen(keeper) || distance(keeper, this.hero) < STAYS ? keeper : undefined
  }

  get run() {
    return this.runOf()
  }

  private get random() {
    return this.run.random
  }

  update(dt: number) {
    const { run, hero } = this
    hero.pace = lasts(run, 'web') ? WEBBED : 1
    this.letIn()

    const due = this.pending.filter(({ at }) => at <= run.time)
    this.pending = this.pending.filter(({ at }) => at > run.time)
    if (this.isHeroUp) {
      run.resource = Math.min(limitsOf(run).resource, run.resource + dt * RECOVERY)
      for (const { act } of due) act()
      this.find()
      this.wakeMimics((chest) => distance(chest, hero) < MIMIC_WAKES)
      if (this.lair.update(dt, run)) this.ways.remake()
    }
    const awake = this.monsters.filter(({ isAwake }) => isAwake)
    if (awake.length)
      this.ways.update(
        hero,
        awake.some(({ isWide }) => isWide)
      )
    for (const monster of this.monsters) monster.update(dt, this)
    this.fly(dt)
    this.smoulder(dt)
    if (this.loot.update(dt, this.isHeroUp ? hero : undefined, run)) this.show.play('tink')
  }

  // Whether an object does something for him now; a chest gives its loot once
  canUse(object: LevelObject) {
    return isUsable(object) && !(object.content === 'loot' && this.run.objectsRead.has(object))
  }

  // An object of the portfolio or a chest of loot; tells whether it was the first time
  read(object: LevelObject): boolean {
    const { run, hero } = this
    if (run.objectsRead.has(object)) return false
    run.objectsRead.add(object)
    const { x, y } = centreOf(object)
    if (object.content === 'loot') this.loot.drop(chestOf(run), { x, y: y + 0.9 }, hero)
    else this.earn(readingOf(object.content))
    return true
  }

  drinkPotion() {
    const { run, show } = this
    if (!this.isHeroUp) return
    if (!canDrink(run, limitsOf(run).health)) return show.play('tink')
    run.potions--
    this.restore(healingOf(this.random), 'potion', 'heal')
  }

  // Fills both globes from a coffee shrine; false while its pot is empty
  drinkAt(shrine: LevelObject): boolean {
    const { run } = this
    if (run.time < (run.shrines.get(shrine) ?? 0)) {
      this.show.play('tink')
      return false
    }
    run.shrines.set(shrine, run.time + REFILL)
    const { health, resource } = limitsOf(run)
    run.resource = resource
    this.restore(health - run.health, 'potion', 'heal')
    return true
  }

  // Back where he began with both globes full; the monsters fall asleep where they stand
  revive() {
    fill(this.run)
    this.hero.revive()
    // What he saw from where he fell must wake nothing
    this.inSight.fill(0)
    this.show.change()
    this.projectiles = []
    this.fires = []
    this.pending = []
    this.lastFoe = undefined
    for (const monster of this.monsters) monster.calm()
  }

  readonly isSeen = (point: Point) => this.inSight[cellIndexAt(this.level, point)] === 1

  // Whether it can be drawn, with what it breaks into
  private readonly canJoin = ({ kind }: Monster) => drawnFor([kind]).every(this.hasArt)

  // Asleep where they belong, unless somebody stands there
  private letIn() {
    const ready = this.awaited.filter(
      (monster) => this.canJoin(monster) && this.isFree(cellOf(monster))
    )
    this.monsters.push(...ready)
    this.awaited = this.awaited.filter((monster) => !ready.includes(monster))
  }

  // Whether nobody stands on any of a cell
  private readonly isFree = ({ x, y }: Point) => {
    const isBeside: Walk = (cx, cy) => cx !== x || cy !== y
    const bodies = this.monsters.filter(({ isAlive }) => isAlive)
    return (
      canStand(isBeside, this.hero, HERO_RADIUS) &&
      bodies.every((body) => canStand(isBeside, body, body.radius))
    )
  }

  // The one an ability takes when it is pointed at nothing: the nearest, sooner one with nothing in between
  foeFor(id: AbilityId): Monster | undefined {
    const { hero } = this
    const { aim, throws } = ABILITIES[id]
    if (aim !== 'monster') return undefined
    const isFree = (monster: Monster) =>
      throws
        ? this.fliesTo(throws, hero, monster)
        : this.canReach(id, monster) || hasClearWay(this.walk, hero, monster, BERTH)
    return nearest(
      this.seen.filter((monster) => distance(monster, hero) < FINDS),
      (monster) => distance(monster, hero) + (isFree(monster) ? 0 : HIDDEN)
    )
  }

  // Whether an ability gets to a monster from where he stands
  canReach(id: AbilityId, monster: Monster): boolean {
    const { reach, throws, range = Infinity } = ABILITIES[id]
    if (reach) return this.canHit(monster, reach)
    if (!throws) return true
    return distance(monster, this.hero) < range && this.fliesTo(throws, this.hero, monster)
  }

  // Where he goes to use an ability on a monster: what he throws needs only the nearest spot with a clear way, across water too
  spotFor(id: AbilityId, monster: Monster): Point {
    const { throws, range = FINDS } = ABILITIES[id]
    if (!throws) return monster
    const { level, walk, hero } = this
    const steps = flowTo(level, walk, hero.cell)
    const stepsTo = (cell: Point) => steps[indexAt(level, cell.x, cell.y)] ?? FAR
    const spots = cellsAround(monster, Math.ceil(range))
      .filter((cell) => walk(cell.x, cell.y) && stepsTo(cell) < FAR)
      .sort((a, b) => stepsTo(a) - stepsTo(b))
      .map(centreOf)
    // He stops a hair beside it, and must get there from that point too
    const isGood = (at: Point) =>
      distance(at, monster) < range - ARRIVED && this.fliesTo(throws, at, monster, ARRIVED)
    return spots.find(isGood) ?? monster
  }

  // Rested, and he has his hands free
  isReady(id: AbilityId) {
    return this.run.time >= (this.run.rests.get(id)?.until ?? 0) && !this.hero.isBusy
  }

  // At a monster, a point, or what lies ahead; tells whether he does it
  use(id: AbilityId, target?: Aim): boolean {
    const { run, hero, show } = this
    const { cost, cooldown, cls, animation, time, reach, aim: meantFor } = ABILITIES[id]
    if (!this.isHeroUp) return false
    const bar = barTo(id, run)
    if (bar !== 'level' && !this.isReady(id)) return false
    const at = target ?? along(hero, wayOf(hero.direction), AHEAD)
    // The spot he sees now: a monster that comes at him meanwhile would leave him none
    const aim = meantFor === 'spot' ? this.landingFor(at) : at
    if (bar || !aim) {
      show.play('tink')
      if (bar === 'cost') show.refuse()
      return false
    }

    if (takesScroll(id, run)) run.scrolls--
    else run.resource -= cost
    const hasSurge = lasts(run, 'surge')
    const seconds = time * (hasSurge ? SURGE.time : 1)
    const rest = cooldown * (hasSurge ? SURGE.rest : 1)
    run.rests.set(id, { from: run.time, until: run.time + rest })
    if (id !== abilitiesOf(run.cls)[0]) run.second = id
    // What he does for himself ends no walk
    if (meantFor) {
      hero.stop()
      hero.face(aim)
      if (aim instanceof Monster) this.lastFoe = { monster: aim, at: run.time }
    }
    hero.act(animation, seconds)
    if (reach) show.play('slash')
    const [impact = 0] = impactsOf(HERO_SHEETS[cls], animation) ?? []
    this.after(impact * seconds, () => this.abilities[id](aim))
    return true
  }

  wake(monster: Monster) {
    if (monster.state !== 'asleep') return
    monster.enter('chasing')
    if (monster.isFinal) {
      this.show.play('roar')
      this.show.shake(0.5, 1)
    }
    for (const other of this.monsters)
      if (other.state === 'asleep' && !other.isFinal && distance(other, monster) < WAKES)
        other.enter('chasing')
  }

  strikeHero(monster: Monster) {
    this.show.play('slash')
    this.hurt(monster.rollDamage(this.random))
  }

  shoot(monster: Monster, kind: ProjectileKind) {
    this.launch(kind, monster, angleOf(monster, this.hero), {
      damage: FLIGHTS[kind].damage ?? monster.rollDamage(this.random),
    })
  }

  rise(monster: Monster) {
    this.show.burst('grave', monster, CHEST_HIGH)
    this.show.play('roar')
  }

  // It has fallen, and breaks into others
  split(monster: Monster) {
    this.show.play('boom')
    this.show.burst('smoke', monster, CHEST_HIGH)
    this.gather(monster.rules.splits ?? [], monster, [0.5, 1.8], 'rubble')
  }

  // The ground breaks in front of it
  slam(monster: Monster) {
    this.show.shake(0.14, 1)
    this.show.burst('rubble', along(monster, towards(monster, this.hero), 1.2), 4)
  }

  // Its censer lands at the hero, or as near to him as it gets
  burn(monster: Monster) {
    const at = upTo(monster, this.hero, CENSER_REACH)
    if (!canStand(this.walk, at, 0)) return
    this.fires.push({ ...at, age: 0, hurtsIn: FIRST_BURN })
    this.show.play('boom')
    this.show.burst('ember', at, 6)
  }

  // Whether such a shot meets nothing on its way; spare: cells that must be clear on top of its own
  fliesTo(kind: ProjectileKind, from: Point, to: Point, spare = 0) {
    return hasClearWay(this.walkOf(kind), from, to, (FLIGHTS[kind].berth ?? BERTH) + spare)
  }

  // Whether a blow of its that lands so many cells away gets to the hero
  canStrike(monster: Monster, reach: number) {
    return this.lands(distance(monster, this.hero), reach, monster)
  }

  // Up from a chest's place, which is open floor from now on
  private wakeMimic(chest: LevelObject) {
    chest.hidden = true
    this.level.blocked[cellIndexAt(this.level, chest)] = 0
    this.ways.remake()
    const mimic = this.join('mimic', chest)
    this.show.change()
    this.show.play('roar')
    return mimic
  }

  // One more, awake, in that cell
  private join(kind: MonsterKind, { x, y }: Point) {
    const monster = new Monster({ kind, x, y }, this.random)
    monster.face(this.hero)
    this.monsters.push(monster)
    this.wake(monster)
    return monster
  }

  // Several at once around another, so many cells away; in its own cell where there is no room
  private gather(
    kinds: readonly MonsterKind[],
    from: Monster,
    [least, most]: readonly [number, number],
    burst: BurstKind
  ) {
    const isFree = (cell: Point) => {
      const at = centreOf(cell)
      const far = distance(at, from)
      return (
        far >= least &&
        far <= most &&
        this.walk(cell.x, cell.y) &&
        hasClearWay(this.walk, from, at, 0)
      )
    }
    const cells = this.random.shuffle(cellsAround(from, Math.ceil(most)).filter(isFree))
    kinds.forEach((kind, i) => {
      this.show.burst(burst, this.join(kind, cells[i] ?? cellOf(from)), CHEST_HIGH)
    })
    this.show.shake(0.4, 2)
  }

  // The type asks for one for each ability
  private readonly abilities: Record<AbilityId, (aim: Aim) => void> = {
    firebolt: (aim) => {
      const isCritical = this.random.chance(BOLT_CRITICAL)
      const times = timesAt(this.run.level) * (isCritical ? 2 : 1)
      this.throwAt('firebolt', aim, {
        damage: roll(this.random, DICE.firebolt, times),
        isCritical,
      })
    },
    missile: (aim) => {
      for (let i = 0; i < DARTS; i++) {
        const shot = {
          damage: roll(this.random, DICE.missile),
          delay: i * 0.05,
          prey: aim instanceof Monster ? aim : undefined,
          spot: { x: aim.x, y: aim.y },
        }
        this.throwAt('missile', aim, shot, (i - (DARTS - 1) / 2) * DART_SPREAD)
      }
    },
    shield: () => {
      this.run.until.shield = this.run.time + EFFECT_SECONDS
      this.show.play('ward')
      this.show.burst('ward', this.hero, CHEST_HIGH)
    },
    step: (landing) => {
      this.show.play('blink')
      this.show.burst('mist', this.hero, CHEST_HIGH)
      this.hero.moveTo(landing)
      this.show.burst('mist', this.hero, CHEST_HIGH)
      this.show.flare(landing, 4, 0.8, 0.4)
    },
    fireball: (aim) => {
      this.throwAt('fireball', aim, {
        damage: roll(this.random, DICE.fireball),
        end: upTo(this.hero, aim, ABILITIES.fireball.range ?? Infinity),
      })
    },
    strike: (aim) => {
      this.swing(aim)
      if (timesAt(this.run.level) < 2) return
      this.after(SECOND_SWING, () => {
        this.show.play('slash')
        this.swing(aim)
      })
    },
    wind: () => {
      this.restore(roll(this.random, DICE.wind) + 2 * this.run.level, 'breath', 'ward')
    },
    cleave: (aim) => {
      const angle = angleOf(this.hero, aim)
      this.show.burst('sweep', this.inFrontOf(this.hero, angle), CHEST_HIGH)
      // One of them may turn it back and fell him
      for (const monster of this.metBy(angle, 'cleave', SWEEP))
        if (this.isHeroUp) this.cut(monster, roll(this.random, DICE.cleave))
    },
    shove: (aim) => {
      const monster = this.foeMetBy(aim, 'shove')
      if (!monster) return
      this.show.burst('shove', monster, CHEST_HIGH)
      this.show.shake(0.12, 1)
      this.hit(monster, roll(this.random, DICE.shove), 'blow')
      if (!monster.isAlive) return
      const { shoved = PUSHES } = monster.rules
      this.push(monster, monster.isFinal ? Math.min(PUSHES_KEEPER, shoved) : shoved)
      if (monster.state !== 'down') monster.daze(monster.isFinal ? DAZES_KEEPER : DAZES)
    },
    surge: () => {
      this.run.until.surge = this.run.time + EFFECT_SECONDS
      this.show.play('roar')
      this.show.burst('surge', this.hero, CHEST_HIGH)
      this.show.flare(this.hero, 5, 0.8, 0.6)
    },
  }

  private restore(health: number, burst: BurstKind, sound: SoundId) {
    this.show.play(sound)
    heal(this.run, health)
    if (health > 0) this.show.number('healed', health, this.hero, OVERHEAD)
    this.show.burst(burst, this.hero, CHEST_HIGH)
  }

  private earn(experience: number) {
    const { hero, show } = this
    // His last bolt may land after his fall, and a new level would fill his globes
    if (!experience || !this.isHeroUp || !gain(this.run, experience)) return
    show.play('win')
    show.burst('level', hero, 4)
    show.flare(hero, 6, 0.9, 1.2)
  }

  private find() {
    const room = roomAt(this.level, this.hero)
    const { roomsFound } = this.run
    if (!room || roomsFound.has(room.index)) return
    roomsFound.add(room.index)
    if (room !== this.level.entrance) this.earn(FINDING)
  }

  private after(seconds: number, act: () => void) {
    this.pending.push({ at: this.run.time + seconds, act })
  }

  // Where a shot starts: an arm's length ahead, unless that is past its end or inside a wall
  private inFrontOf(from: Point, angle: number, end?: Point): Point {
    const at = along(from, stepAt(angle), end ? Math.min(0.45, distance(from, end)) : 0.45)
    return canStand(this.overWater, at, 0) ? at : { x: from.x, y: from.y }
  }

  // The living one among them that something so wide touches there
  private bodyAt(at: Point, radius: number, among: readonly Monster[] = this.monsters) {
    return among.find((body) => body.isAlive && distance(at, body) < body.breadth + radius)
  }

  // The furthest spot that way he sees, fits on and has to himself
  private landingFor(aim: Point): Point | undefined {
    const { hero } = this
    const way = towards(hero, aim)
    for (let far = Math.min(STEP_RANGE, distance(hero, aim)); far >= 1; far -= LOOK_EVERY) {
      const at = along(hero, way, far)
      const isFree = canStand(this.walk, at, HERO_RADIUS) && !this.bodyAt(at, HERO_RADIUS)
      if (isFree && this.isSeen(at)) return at
    }
    return undefined
  }

  // What that ability throws, from the hero
  private throwAt(id: AbilityId, aim: Point, shot: Shot, off = 0) {
    const { throws } = ABILITIES[id]
    if (throws) this.launch(throws, this.hero, angleOf(this.hero, aim), shot, off)
  }

  // off: radians it flies beside the way to its target
  private launch(kind: ProjectileKind, shooter: Point, angle: number, shot: Shot, off = 0) {
    const { sound } = FLIGHTS[kind]
    if (sound) this.show.play(sound)
    const start = this.inFrontOf(shooter, angle, shot.end)
    this.projectiles.push(new Projectile(kind, start, angle + off, shot))
  }

  // What lets that kind through
  private walkOf(kind: ProjectileKind) {
    return FLIGHTS[kind].isOverFurniture ? this.overhead : this.overWater
  }

  private gapTo(body: Struck, from: Point) {
    return distance(body, from) - body.breadth * EDGE
  }

  // Whether a blow between him and a body gets there, over the furniture but through no wall
  private lands(gap: number, reach: number, body: Point) {
    return gap <= BESIDE || (gap <= reach && hasClearWay(this.overhead, this.hero, body, 0))
  }

  private canHit(body: Struck, reach: number) {
    return this.lands(this.gapTo(body, this.hero), reach, body)
  }

  // Those a blow that way gets to, right beside him any; it finds out a mimic too
  private metBy(angle: number, id: AbilityId, width: number): Monster[] {
    const isMet = (body: Struck) => {
      if (!this.canHit(body, (ABILITIES[id].reach ?? 0) + LENIENT)) return false
      const off = Math.abs(turnTo(angle, angleOf(this.hero, body)))
      return off <= width || this.gapTo(body, this.hero) <= BESIDE
    }
    this.wakeMimics(isMet)
    return this.monsters.filter((monster) => monster.isAlive && isMet(monster))
  }

  // The monster a blow is meant for while it is near, else the nearest one it meets
  private foeMetBy(aim: Aim, id: AbilityId): Monster | undefined {
    const met = this.metBy(angleOf(this.hero, aim), id, SWING)
    return aim instanceof Monster && met.includes(aim)
      ? aim
      : nearest(met, (other) => distance(other, this.hero))
  }

  private swing(aim: Aim) {
    const monster = this.foeMetBy(aim, 'strike')
    if (!monster) return
    const isCritical = this.random.chance(
      this.run.level >= SHARP_AT ? SHARP_CRITICAL : SWORD_CRITICAL
    )
    this.cut(monster, roll(this.random, DICE.strike, isCritical ? 2 : 1), isCritical)
  }

  private cut(monster: Monster, damage: number, isCritical = false) {
    this.show.burst('cut', monster, monster.box[1] * 0.6)
    this.hit(monster, damage, 'blow', isCritical)
  }

  private push(monster: Monster, cells: number) {
    const way = towards(this.hero, monster)
    for (let pushed = 0; pushed < cells; pushed += LOOK_EVERY)
      if (!monster.stepTo(along(monster, way, LOOK_EVERY), this.walk)) return
  }

  // answer: what comes back where the monster turns it
  private hit(
    monster: Monster,
    damage: number,
    harm: Harm,
    isCritical = false,
    answer?: ProjectileKind
  ) {
    if (!monster.isAlive) return
    this.lastFoe = { monster, at: this.run.time }
    if ((harm === 'blow' || answer) && monster.turnsBack())
      return this.turnBack(monster, Math.ceil(damage * TURNED), answer)
    this.show.number(isCritical ? 'critical' : 'dealt', damage, monster, monster.box[1] * 0.9)
    this.show.play('hit')
    if (monster.rules.isBony) this.show.burst('bone', monster, CHEST_HIGH)
    this.wake(monster)
    monster.react()
    const fate = wound(this.random, monster, damage, harm)
    if (fate === 'down') monster.enter('down')
    if (fate === 'dead') this.kill(monster)
    // Past half its health the lair's keeper calls for help, once
    const isHalfDown = fate === 'hurt' && monster.health < monster.maxHealth / 2
    if (!monster.isFinal || !isHalfDown || monster.hasCalled) return
    monster.hasCalled = true
    this.show.play('roar')
    this.gather(SETTINGS[this.level.setting].helpers, monster, [2, 3.5], 'grave')
  }

  // It takes nothing, and he takes a share: from a bolt on its way back, or at once from his own blow
  private turnBack(monster: Monster, damage: number, answer: ProjectileKind | undefined) {
    this.show.play('tink')
    this.show.burst('ward', monster, monster.box[1] * 0.6)
    this.wake(monster)
    if (answer) this.launch(answer, monster, angleOf(monster, this.hero), { damage })
    else this.hurt(damage)
  }

  private kill(monster: Monster) {
    monster.enter('dead')
    this.show.play('kill')
    if (monster.rules.isJelly) this.show.burst('jelly', monster, CHEST_HIGH)
    this.earn(monster.experience)
    const { x, y } = monster
    this.loot.drop(dropsOf(this.run, monster), { x, y: y + 0.3 }, monster)
  }

  // A blow at the hero, or what is sure to hurt him
  private hurt(damage: number, isSure = false) {
    const { run, hero, show } = this
    const taken = hurtHero(run, damage, isSure)
    if (taken) {
      show.number('taken', taken, hero, OVERHEAD)
      show.play('hurt')
      hero.react()
      if (!this.isHeroUp) {
        run.until = noEffects()
        hero.fall()
      }
    } else if (lasts(run, 'shield')) {
      show.burst('ward', hero, CHEST_HIGH)
      show.play('tink')
    }
  }

  private mimicAt({ x, y }: Point) {
    return this.mimics.find((chest) => !chest.hidden && chest.x === x && chest.y === y)
  }

  // Those that still pass for a chest, each as large as the monster it is
  private wakeMimics(isMet: (chest: Struck) => boolean) {
    const { radius: breadth } = MONSTERS.mimic
    for (const chest of this.mimics)
      if (!chest.hidden && isMet({ ...centreOf(chest), breadth })) this.wakeMimic(chest)
  }

  // For a dart whose monster has died
  private preyFor(dart: Projectile): Monster | undefined {
    const awayOf = (monster: Monster) => distance(monster, dart)
    const near = this.seen.filter(
      (monster) => awayOf(monster) < DART_FINDS && this.fliesTo(dart.kind, dart, monster)
    )
    return nearest(near, awayOf)
  }

  private fly(dt: number) {
    for (const shot of this.projectiles) {
      if (shot.prey && !shot.prey.isAlive) shot.prey = this.preyFor(shot)
      const met = shot.fly(dt, (at) => this.meet(shot, at))
      if (met || shot.isSpent) this.land(shot, met)
    }
    this.projectiles = this.projectiles.filter(({ isSpent }) => !isSpent)
  }

  // Bodies first, so one close to the furniture can still be hit
  private meet(shot: Projectile, at: Point): Met | undefined {
    if (shot.flight.isHostile) {
      if (this.isHeroUp && distance(at, this.hero) < HERO_RADIUS + SHOT_HITS) return 'hero'
    } else {
      const body = this.bodyAt(at, SHOT_HITS, shot.prey && [shot.prey])
      if (body) return body
    }
    const cell = cellOf(at)
    // A dart sent at a mimic does not fly over it
    if (!shot.prey && this.mimicAt(cell)) return 'wall'
    return this.walkOf(shot.kind)(cell.x, cell.y) ? undefined : 'wall'
  }

  private land(shot: Projectile, met: Met | undefined) {
    const { damage, isCritical, flight } = shot
    shot.isSpent = true
    if (flight.blast) return this.explode(shot, flight.blast, met)
    if (met === 'hero') {
      if (flight.slows) this.run.until.web = this.run.time + flight.slows
      if (flight.burst) this.show.burst(flight.burst, this.hero, flight.height)
      return this.hurt(damage)
    }
    if (flight.isHostile) return
    if (flight.burst) this.show.burst(flight.burst, shot, flight.height)
    if (met instanceof Monster) return this.hit(met, damage, flight.harm, isCritical, flight.answer)
    if (met !== 'wall') return
    if (flight.wallSound) this.show.play(flight.wallSound)
    const chest = this.mimicAt(cellOf(shot))
    if (chest) this.hit(this.wakeMimic(chest), damage, flight.harm, isCritical)
    for (const monster of this.monsters) if (distance(monster, shot) < HEARS) this.wake(monster)
  }

  // The floor that burns, and him on it
  private smoulder(dt: number) {
    this.fires = this.fires.filter(({ age }) => age + dt < FIRE_SECONDS)
    for (const fire of this.fires) {
      fire.age += dt
      fire.hurtsIn -= dt
      const isOnIt = this.isHeroUp && distance(fire, this.hero) < FIRE_RADIUS + SINGES
      if (!isOnIt || fire.hurtsIn > 0) continue
      fire.hurtsIn = BURNS_EVERY
      this.hurt(this.random.int(...BURN), true)
    }
  }

  private explode(shot: Projectile, blast: number, met: Met | undefined) {
    const { show, level } = this
    const { x, y } = cellOf(shot)
    // In rock it burns what lies at its foot
    const burnt = cellsAround(shot, isFloor(level, x, y) ? 0 : 1)
    show.play('boom')
    show.shake(0.26, 2)
    show.burst('blast', shot, CHEST_HIGH)
    show.burst('smoke', shot, CHEST_HIGH)
    show.flare(shot, 6, 1.6, 0.55)
    if (!burnt.some((cell) => isWater(level, cell.x, cell.y))) show.scorch(shot)
    // A corner may stand between it and the middle of the one it bursts on
    const isBurned = (body: Struck) =>
      body === met ||
      (this.gapTo(body, shot) < blast && hasClearWay(this.overhead, shot.last, body, 0))
    this.wakeMimics(isBurned)
    for (const monster of this.monsters.filter(isBurned))
      this.hit(monster, shot.damage, shot.flight.harm)
  }
}

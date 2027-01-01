import type { Span } from '../art/bursts'
import type { Jet } from '../art/flames'
import type { Picture, Still } from '../art/pictures'
import { clamp, distance, nearest } from '../iso'
import type { LevelObject } from '../world/level'
import type { Random } from '../world/rng'
import { Act, type Attack, type Attacks, type Blow, type Gust, type Special } from './act'
import type { Fight } from './fight'
import type { Lamp } from './light'
import type { Monster } from './monster'
import type { Thing } from './things'

// Seconds from a boss's waking to its first special, and from the end of one to the next if its attacks name no other
const FIRST_SPECIAL = 2
const NEXT_SPECIAL: Span = [8, 11]
// Seconds one that is due waits, where there are several bosses, until all have ended their blows: the longest takes 6.3
const FOR_OTHERS = 6.5
// How near the hero one begins it, in cells
const SPECIAL_AT = 10
// Seconds the room's light takes to come back
const LIGHTS_UP = 0.35

// One of several at random, the same one twice running at most while another is open
class Draw<Item> {
  private last: Item | undefined
  private isAgain = false

  constructor(readonly items: readonly Item[]) {}

  next(random: Random, isOpen: (item: Item) => boolean = () => true): Item | undefined {
    const { last, isAgain } = this
    const open = this.items.filter(isOpen)
    if (!open.length) return undefined
    const fresh = open.filter((item) => !isAgain || item !== last)
    const item = random.pick(fresh.length ? fresh : open)
    this.isAgain = item === last
    this.last = item
    return item
  }
}

// What a boss has to choose from
export class Moves {
  // Its next blow, known before, for it walks up as near as that one needs
  blow: Blow
  // What an attack keeps from one use to the next
  readonly memos = new Map<Attack, object>()
  private readonly blows: Draw<Blow>
  private readonly specials: Draw<Special>

  constructor(
    readonly attacks: Attacks,
    private readonly random: Random
  ) {
    this.blows = new Draw(attacks.blows)
    this.specials = new Draw(attacks.specials)
    this.blow = this.blows.next(random) as Blow
  }

  // Takes the next one, and draws the one after it
  takeBlow(): Blow {
    const { blow } = this
    this.blow = this.blows.next(this.random) as Blow
    return blow
  }

  hasSpecial(isOpen: (special: Special) => boolean) {
    return this.specials.items.some(isOpen)
  }

  drawSpecial(isOpen: (special: Special) => boolean) {
    return this.specials.next(this.random, isOpen)
  }
}

// Where the bosses' attacks are played: what they put into the room, its light, and whose turn it is
export class Stage {
  things: Thing[] = []
  readonly lamps = new Set<Lamp>()
  readonly jets = new Set<Jet>()
  readonly gusts = new Map<LevelObject, Gust>()
  // Pictures that will be shown soon, by key
  readonly awaited = new Map<string, Picture>()
  // Pages of sheets that will be, each by a picture on it
  readonly unread: Still[] = []
  // What is gone of the room's light and the hero's
  darkness = 0
  private dimming = { to: 0, seconds: LIGHTS_UP }
  // The last that took light from the room, or air from its flames
  private dimmer: Act | undefined
  private acts: Act[] = []
  private special: Act | undefined
  private specialIn = FIRST_SPECIAL
  // Whose the last one was
  private lastKind: Monster['kind'] | undefined
  // Whether one is due and waits until all bosses have ended their blows
  private isClearing = false

  constructor(private readonly fight: Fight) {}

  // Whether something of it still moves
  get isLively() {
    return this.acts.length > 0 || this.things.length > 0 || this.darkness > 0
  }

  // Whether all begin nothing
  get isTaken() {
    return this.special !== undefined || this.isClearing
  }

  // The bosses that are awake
  get bosses() {
    return this.fight.monsters.filter(({ moves, isAwake }) => moves && isAwake)
  }

  // Its next ordinary attack; the rest after it counts from its end, for in a script none runs down
  strike(monster: Monster, moves: Moves) {
    const blow = moves.takeBlow()
    monster.rest = blow.rest
    this.begin(monster, blow)
  }

  // Has it do that now, whatever it was at
  begin(monster: Monster, attack: Attack, isSpecial = false) {
    const act = new Act(this.fight, monster, attack, isSpecial)
    if (isSpecial) this.special = act
    this.acts.push(act)
    act.begin()
  }

  update(dt: number) {
    this.mayBegin(dt)
    for (const act of [...this.acts]) act.update(dt)
    this.acts = this.acts.filter(({ isDone }) => !isDone)
    for (const thing of [...this.things]) thing.step(dt, this.fight.walk)
    this.things = this.things.filter(({ isGone }) => !isGone)
    const { to, seconds } = this.dimming
    const step = dt / Math.max(dt, seconds)
    this.darkness += clamp(to - this.darkness, -step, step)
  }

  prepare(pictures: readonly Picture[]) {
    for (const picture of pictures) this.awaited.set(picture.key, picture)
  }

  dim(act: Act, share: number, seconds: number) {
    this.dimmer = act
    this.dimming = { to: share, seconds }
  }

  gust(act: Act, object: LevelObject, gust: Gust) {
    this.dimmer = act
    const wasOut = this.gusts.get(object)?.burns === 0
    this.gusts.set(object, gust)
    if (wasOut !== (gust.burns === 0)) this.relight(object, gust.burns === 0)
  }

  // As it ends every flame burns again and the room is as bright as before, unless another has taken its light since
  calm(act = this.dimmer) {
    if (act !== this.dimmer) return
    this.dimming = { to: 0, seconds: LIGHTS_UP }
    for (const [object, { burns }] of this.gusts) if (burns === 0) this.relight(object, false)
    this.gusts.clear()
  }

  // One has ended
  close(act: Act) {
    if (act !== this.special) return
    this.special = undefined
    this.specialIn = this.fight.run.random.between(
      ...(act.boss.monster.moves?.attacks.every ?? NEXT_SPECIAL)
    )
  }

  // Nothing is left of any
  clear() {
    this.acts = []
    this.things = []
    this.lamps.clear()
    this.jets.clear()
    this.awaited.clear()
    this.special = undefined
    this.calm()
  }

  private relight(object: LevelObject, isOut: boolean) {
    object.isOut = isOut
    this.fight.show.change()
  }

  // One special at a time, whoever's it is, and the kinds by turns
  private mayBegin(dt: number) {
    const { fight, bosses: casters } = this
    this.isClearing = false
    if (!casters.length) {
      this.specialIn = FIRST_SPECIAL
      this.lastKind = undefined
    }
    if (this.special || !casters.length || !fight.isHeroUp) return
    this.specialIn -= dt
    if (this.specialIn > 0) return
    const { lastKind } = this
    const away = (monster: Monster) => distance(monster, fight.hero)
    const suits =
      (monster: Monster) =>
      ({ isFor }: Special) =>
        !isFor || isFor(fight, monster)
    const able = casters.filter(
      (one) => fight.isSeen(one) && away(one) < SPECIAL_AT && one.moves?.hasSpecial(suits(one))
    )
    this.isClearing = casters.length > 1 && able.length > 0 && this.specialIn > -FOR_OTHERS
    // A swoop is the start of a blow
    if (this.isClearing && casters.some(({ state }) => state === 'acting')) return
    const free = able.filter(({ isFree }) => isFree)
    const others = free.filter(({ kind }) => kind !== lastKind)
    // At first the weakest, who might fall before its turn
    const caster = nearest(others.length ? others : free, lastKind ? away : ({ health }) => health)
    const special = caster?.moves?.drawSpecial(suits(caster))
    if (!caster || !special) return
    this.lastKind = caster.kind
    this.begin(caster, special, true)
  }
}

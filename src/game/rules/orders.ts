import { centreOf, distance, nearest, type Point } from '../iso'
import type { ActionId } from '../types'
import type { LevelObject } from '../world/level'
import { ABILITIES, abilitiesOf, barTo, type AbilityId } from './abilities'
import type { Aim, Fight } from './fight'
import { Drop } from './loot'
import { Monster } from './monster'
import { placeOf, type Pointable } from './report'

// How close an object must be to be used, and to be picked by the key
const REACH = 1.45
const KEY_REACH = 1.7
// Seconds between two looks at where a monster has gone
const FOLLOW_EVERY = 0.4
// Seconds of steering by the keys until a monster he wants to use an ability on is forgotten
const FORGETS_AFTER = 1

// What he is on his way to: an object to use or a drop to pick up, or a monster to use an ability on
type Goal = { thing: LevelObject | Drop } | { monster: Monster; ability: AbilityId }

// What the hero is told to do, and what he is on his way to
export class Orders {
  private goal: Goal | undefined
  private followIn = 0
  // Seconds of steering until the ability asked for last is forgotten; none if it was before the keys
  private wantedFor = 0
  // What is asked of him while his hands are full: an ability, and then the ways he is sent, of which the last counts
  next: (() => void) | undefined
  private after: (() => void)[] = []

  constructor(
    private readonly fight: Fight,
    private readonly use: (object: LevelObject) => void
  ) {}

  get hero() {
    return this.fight.hero
  }

  // The monster he is on his way to or hit a moment ago, else the lair's keeper, else the object or the drop he is on his way to, else the object the key would use
  get target(): Pointable | undefined {
    const { goal, fight, foe = fight.foe ?? fight.keeper } = this
    return foe ?? (goal && 'thing' in goal ? goal.thing : this.inReach())
  }

  // The monster he is on his way to
  get foe(): Monster | undefined {
    return this.goal && 'monster' in this.goal ? this.goal.monster : undefined
  }

  goTo(point: Point) {
    this.setOff(() => {
      // One away from any floor is no order
      if (this.hero.goTo(point)) this.goal = undefined
    })
  }

  // Up to an object first, or over a drop, which picks it up
  goUse(thing: LevelObject | Drop) {
    this.setOff(() => {
      this.hero.goTo(placeOf(thing))
      this.goal = { thing }
    })
  }

  useNearest() {
    const object = this.inReach()
    if (object) this.arrive(object)
  }

  // With the ability of that key, from 0; in place he does not walk up to anything
  actWith(key: number, aim?: Aim, isInPlace = false) {
    const ability = this.abilities[key]
    if (ability) this.act(ability, aim, isInPlace)
  }

  // With the one he used last, but for his first
  repeat(aim?: Aim) {
    this.act(this.fight.run.second, aim)
  }

  // An ability on a monster, at a point, or without either on the nearest monster
  act(id: ActionId, aim?: Aim, isInPlace = false) {
    const { fight, next } = this
    if (id === 'potion') return fight.drinkPotion()
    this.wantedFor = FORGETS_AFTER
    const isLocked = barTo(id, fight.run) === 'level'
    const target = aim ?? fight.foeFor(id)
    if (!this.hero.isBusy || isLocked) {
      this.begin(id, target, isInPlace)
      return
    }
    // His first one throws out no other that waits
    if (next && id === this.abilities[0]) return
    const ways = [...this.after]
    this.next = () => {
      const now = aim ?? fight.foeFor(id)
      // The swing he was in may have killed the one it was for
      const isGone = target instanceof Monster && !(now instanceof Monster && now.canBeHit)
      const isVain = isGone && ABILITIES[id].aim === 'monster'
      // What waited before it has its turn if this one comes to nothing
      if (isVain || !this.begin(id, now, isInPlace)) next?.()
      else if (ABILITIES[id].aim) this.after = this.after.filter((go) => !ways.includes(go))
    }
  }

  // His first one again, for as long as its key or the button is held: it takes the place of no other
  hold(aim?: Aim) {
    const { goal, fight } = this
    const [first] = this.abilities
    if (!first || this.hero.isBusy) return
    const isAtMonster = aim instanceof Monster
    if (goal && 'monster' in goal && !(isAtMonster && goal.ability === first)) return
    // The one he struck may have left the mouse, which is over the floor now
    this.begin(first, isAtMonster ? aim : (fight.foe ?? aim ?? fight.foeFor(first)), false)
    // Under the keys, held on, it is for what is in reach only
    if (!goal && this.wantedFor) this.goal = undefined
  }

  // steer: the way the keys point, over where he was sent
  update(dt: number, steer: Point | null) {
    const { hero, fight } = this
    if (!fight.isHeroUp) this.next = this.goal = undefined
    if (steer || !fight.isHeroUp) this.after = []
    this.wantedFor = steer ? this.wantedFor - dt : 0
    hero.update(dt, steer)
    if (this.next && !hero.isBusy) {
      const { next } = this
      this.next = undefined
      next()
      for (const go of this.after.splice(0)) go()
    }
    // The keys call him off, though not at once from an ability asked for under them
    if (steer && (!this.foe || this.wantedFor <= 0)) this.goal = undefined
    const { goal } = this
    if (!goal) return
    if ('monster' in goal) return this.follow(dt, goal.monster, goal.ability, !steer)
    const { thing } = goal
    const isDrop = thing instanceof Drop
    if (isDrop ? !fight.loot.drops.includes(thing) : thing.hidden) this.giveUp()
    else if (!isDrop && distance(centreOf(thing), hero) < REACH) this.arrive(thing)
    else if (!hero.isOnTheMove) this.goal = undefined
  }

  private get abilities() {
    return abilitiesOf(this.fight.run.cls)
  }

  // Uses it, or sets off for a monster out of its reach; tells whether either came of it
  private begin(id: AbilityId, target: Aim | undefined, isInPlace: boolean): boolean {
    const { goal, fight } = this
    const isOnHisWay = goal && 'monster' in goal && goal.ability === id
    if (isOnHisWay && !isInPlace && (!target || target === goal.monster)) return true
    const canPay = !barTo(id, fight.run)
    const isTooFar = target instanceof Monster && canPay && !fight.canReach(id, target)
    if (isTooFar && !isInPlace) {
      this.goal = { monster: target, ability: id }
      this.followIn = 0
      return true
    }
    const isUsed = fight.use(id, target)
    if (isUsed && ABILITIES[id].aim) this.goal = undefined
    return isUsed
  }

  // At once, or after an ability that waits, which would stop him again
  private setOff(go: () => void) {
    if (this.next) this.after.push(go)
    else go()
  }

  // Lets go of what he was after
  private giveUp() {
    this.goal = undefined
    this.hero.stop()
  }

  private follow(dt: number, monster: Monster, ability: AbilityId, canWalk: boolean) {
    if (!monster.canBeHit) {
      this.giveUp()
    } else if (this.fight.canReach(ability, monster)) {
      this.hero.stop()
      if (!this.fight.isReady(ability)) return
      this.goal = undefined
      this.fight.use(ability, monster)
    } else if (canWalk) {
      this.followIn -= dt
      if (this.followIn > 0) return
      this.followIn = FOLLOW_EVERY
      this.hero.goTo(this.fight.spotFor(ability, monster))
      if (!this.hero.isOnTheMove) this.goal = undefined
    }
  }

  private inReach(): LevelObject | undefined {
    if (!this.fight.isHeroUp) return undefined
    const awayOf = (object: LevelObject) => distance(centreOf(object), this.hero)
    const near = this.fight.level.objects.filter(
      (object) => this.fight.canUse(object) && awayOf(object) < KEY_REACH
    )
    return nearest(near, awayOf)
  }

  private arrive(object: LevelObject) {
    this.giveUp()
    this.hero.face(centreOf(object))
    this.use(object)
  }
}

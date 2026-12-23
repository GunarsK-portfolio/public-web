import { centreOf, distance, nearest, type Point } from '../iso'
import type { Run } from '../run'
import type { ActionId } from '../types'
import type { Level, LevelObject } from '../world/level'
import { ABILITIES, abilitiesOf, barTo, type AbilityId } from './abilities'
import type { Aim, Fight } from './fight'
import type { Drop } from './loot'
import { Monster } from './monster'
import type { Pointable } from './report'

// How close an object must be to be used, and to be picked by the key
const REACH = 1.45
const KEY_REACH = 1.7
// Seconds between two looks at where a monster has gone
const FOLLOW_EVERY = 0.4

// What he is on his way to: an object to use, a drop to pick up, or a monster to use an ability on
type Goal = { object: LevelObject } | { drop: Drop } | { monster: Monster; ability: AbilityId }

// What the hero is told to do, and what he is on his way to
export class Orders {
  private goal: Goal | undefined
  private followIn = 0
  // What is asked of him while his hands are full
  next: (() => void) | undefined

  constructor(
    private readonly level: Level,
    private readonly fight: Fight,
    private readonly runOf: () => Run,
    private readonly use: (object: LevelObject) => void
  ) {}

  get hero() {
    return this.fight.hero
  }

  // The monster he is on his way to or hit a moment ago, else the lair's keeper, else the object or the drop he is on his way to, else the object the key would use
  get target(): Pointable | undefined {
    const { goal, foe = this.fight.foe ?? this.fight.keeper } = this
    if (foe) return foe
    if (goal && 'object' in goal) return goal.object
    return goal && 'drop' in goal ? goal.drop : this.inReach()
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

  // Walks up to the object first
  goUse(object: LevelObject) {
    this.setOff(() => {
      this.hero.goTo(centreOf(object))
      this.goal = { object }
    })
  }

  // Walking there picks it up
  goPick(drop: Drop) {
    this.setOff(() => {
      this.hero.goTo(drop)
      this.goal = { drop }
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
    this.act(this.runOf().second, aim)
  }

  // An ability on a monster, at a point, or without either on the nearest monster
  act(id: ActionId, aim?: Aim, isInPlace = false) {
    const { fight } = this
    if (id === 'potion') return fight.drinkPotion()
    const isLocked = barTo(id, this.runOf()) === 'level'
    const target = aim ?? fight.foeFor(id)
    if (!this.hero.isBusy || isLocked) return this.begin(id, target, isInPlace)
    // His first one throws out no other that waits
    if (this.next && id === this.abilities[0]) return
    this.next = () => {
      const now = aim ?? fight.foeFor(id)
      // The swing he was in may have killed the one it was for
      const isGone = target instanceof Monster && !(now instanceof Monster && now.isAlive)
      if (!isGone || ABILITIES[id].aim !== 'monster') this.begin(id, now, isInPlace)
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
  }

  // steer: the way the keys point, over what he is on his way to
  update(dt: number, steer: Point | null) {
    const { hero, fight } = this
    if (steer || !fight.isHeroUp) this.goal = undefined
    if (!fight.isHeroUp) this.next = undefined
    hero.update(dt, steer)
    if (this.next && !hero.isBusy) {
      const { next } = this
      this.next = undefined
      next()
    }
    const { goal } = this
    if (!goal) return
    if ('monster' in goal) return this.follow(dt, goal.monster, goal.ability)
    const isGone = 'drop' in goal ? !fight.loot.drops.includes(goal.drop) : goal.object.hidden
    if (isGone) this.giveUp()
    else if ('object' in goal && distance(centreOf(goal.object), hero) < REACH)
      this.arrive(goal.object)
    else if (!hero.isOnTheMove) this.goal = undefined
  }

  private get abilities() {
    return abilitiesOf(this.runOf().cls)
  }

  // Uses it, or sets off for a monster out of its reach
  private begin(id: AbilityId, target: Aim | undefined, isInPlace: boolean) {
    const { goal, fight } = this
    const isOnHisWay = goal && 'monster' in goal && goal.ability === id
    if (isOnHisWay && !isInPlace && (!target || target === goal.monster)) return
    const canPay = !barTo(id, this.runOf())
    const isTooFar = target instanceof Monster && canPay && !fight.canReach(id, target)
    if (isTooFar && !isInPlace) {
      this.goal = { monster: target, ability: id }
      this.followIn = 0
    } else if (fight.use(id, target) && ABILITIES[id].aim) {
      this.goal = undefined
    }
  }

  // At once, or after an ability that waits, which would stop him again
  private setOff(go: () => void) {
    const { next } = this
    if (!next) return go()
    this.next = () => {
      next()
      go()
    }
  }

  // What he was after is gone
  private giveUp() {
    this.goal = undefined
    this.hero.stop()
  }

  private follow(dt: number, monster: Monster, ability: AbilityId) {
    if (!monster.isAlive) {
      this.giveUp()
    } else if (this.fight.canReach(ability, monster)) {
      this.hero.stop()
      if (!this.fight.isReady(ability)) return
      this.goal = undefined
      this.fight.use(ability, monster)
    } else {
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
    const near = this.level.objects.filter(
      (object) => this.fight.canUse(object) && awayOf(object) < KEY_REACH
    )
    return nearest(near, awayOf)
  }

  private arrive(object: LevelObject) {
    this.goal = undefined
    this.hero.stop()
    this.hero.face(centreOf(object))
    this.use(object)
  }
}

import type { Picture } from '../../art/pictures'
import {
  along,
  angleOf,
  cellsAround,
  clamp,
  directionTo,
  distance,
  EIGHTH,
  eighthsTo,
  nearest,
  ORIGIN,
  pointOf,
  stepAt,
  towards,
  upTo,
  wrap,
  type Point,
  type Side,
} from '../../iso'
import type { Act, Script, Special } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import { HERO_RADIUS, type Hero } from '../../rules/hero'
import type { Thing } from '../../rules/things'
import type { SoundId } from '../../sfx'
import { canStand } from '../../world/grid'
import { strew } from '../debris'
import { flames, Ground, HOT, WAYS } from './ground'
import { FACES, golemPicture, type Pose } from './molten'

// As they are seen
const [TO_US, AWAY] = [stepAt(EIGHTH), stepAt(5 * EIGHTH)]
const [RIGHT, LEFT] = [stepAt(7 * EIGHTH), stepAt(3 * EIGHTH)]

// Seconds from one sound of its way to the next, and that its light stands still under him
const RUMBLES = 0.45
const PRESS = 0.9
// Seconds until the pit it comes out of is cold
const LAST = 1.5
// Cells a second of its fire, what that gains every second, and the seconds it is ahead of one who walks
const PACE = { first: 2, gains: 6, lead: 0.55 }
// From within so many cells it comes round in a bow, and turns so many radians aside at first
const NEAR = 3.5
const SWERVE = 1.75
// Cells round the breach that its body fills, and how far it throws him
const BREACH = { harm: 1.9, reach: 1.1, throws: 4.2 }

// Its body for so many seconds, and the sound with which it heaves
interface Step extends Pose {
  seconds: number
  sound?: SoundId
}
const RAISE = (
  [
    [1, 1, 0.07],
    [2, 1, 0.07],
    [3, 2, 0.12],
    [3, 3, 0.24],
    [4, 4, 0.1],
    [5, 4, 0.06],
  ] as const
).map(([picture, heat, seconds]): Step => ({
  left: ['attack', picture],
  right: ['attack2', picture],
  sunk: 0,
  heat,
  seconds,
}))
const diveTo = (sunk: number, seconds: number, sound?: SoundId): Step => ({
  left: ['attack2', 6],
  right: ['attack', 6],
  sunk,
  heat: 4,
  seconds,
  ...(sound && { sound }),
})
const STILL = diveTo(14, 0.06)
const DIVE = [
  STILL,
  diveTo(14, 0.1, 'door'),
  diveTo(32, 0.08, 'hit'),
  diveTo(56, 0.07, 'hit'),
  diveTo(80, 0.06, 'hit'),
]
// The arm on his side is drawn in if he stands there
type Arm = 0 | 2
const riseWith = (arm: Arm): Step[] => [
  { left: ['attack2', 4], sunk: 84, heat: 4, seconds: 0.03 },
  { left: ['attack2', 4], sunk: 84, heat: 4, seconds: 0.06 },
  { left: ['attack2', 4], sunk: 52, heat: 4, seconds: 0.08 },
  { left: ['die', arm], right: ['attack2', 4], sunk: 26, heat: 4, seconds: 0.13 },
  { left: ['die', arm], right: ['attack2', 5], sunk: 26, heat: 4, seconds: 0.06 },
]
const HEAVES: readonly Pick<Step, 'sunk' | 'heat' | 'seconds' | 'sound'>[] = [
  { sunk: 24, heat: 4, seconds: 0.34 },
  { sunk: 18, heat: 4, seconds: 0.1, sound: 'door' },
  { sunk: 15, heat: 3, seconds: 0.3 },
  { sunk: 9, heat: 3, seconds: 0.1, sound: 'door' },
  { sunk: 6, heat: 2, seconds: 0.28 },
  { sunk: 0, heat: 2, seconds: 0.12, sound: 'door' },
]
const climbWith = (arm: Arm): Step[] => [
  ...HEAVES.map((heave): Step => ({ left: ['die', arm], right: ['die', 2], ...heave })),
  { left: ['die', 1], sunk: 0, heat: 1, seconds: 0.1 },
  { left: ['die', 0], sunk: 0, heat: 1, seconds: 0 },
]

// One use of it: it dives through the floor, its fire hunts him under the paving, and where that stops it breaks out
class Beneath {
  // Where it dives, where its fire is, and where that goes
  private readonly start: Point
  private readonly head: Point
  private goal: Point
  private readonly ground: Ground
  private readonly body: Thing
  private isMirrored = false
  private readonly boss: Actor
  private readonly hero: Hero

  constructor(private readonly act: Act) {
    const { boss, hero } = act
    this.boss = boss
    this.hero = hero
    this.start = pointOf(boss)
    this.head = pointOf(boss)
    this.goal = this.head
    this.ground = new Ground(act)
    this.body = act.putDouble(boss, { body: boss.monster, isVisible: false })
  }

  *run(): Script {
    const { act, boss, body, ground, head } = this
    const { show } = act
    act.prepare(...this.posesOf([...RAISE, ...DIVE]), ...ground.picturesFor(head))
    for (const arm of [2, 0] as const)
      act.prepare(...this.posesOf([...riseWith(arm), ...climbWith(arm)]))
    show.play('roar')
    yield* this.turnTo(FACES)
    boss.isVisible = false
    show.shake(0.5, 1)
    yield* this.move(RAISE)
    ground.burst(head, this.hero)
    // So that the still moment has the sparks in the air
    yield* this.move([STILL])
    show.freeze(0.08)
    act.dark(0.72, 0.5)
    boss.isOutOfReach = true
    yield* this.move(DIVE)
    body.isVisible = false
    const lamp = act.lamp({ ...head, radius: 3.8, power: 1.1 })
    const looks = { isBright: true, scale: 2.3, z: 5, alpha: 0.7 }
    const follow = () => {
      for (const one of [lamp, boss]) Object.assign(one, head)
      act.movePool(glow, head, looks.scale)
    }
    const glow = act.pool('glow', { ...head, ...looks, each: follow })
    yield* this.hunt()
    yield* this.press()
    glow.remove()
    act.putOut(lamp)
    yield* this.rise()
    // The same picture, but with its own light on the floor
    boss.pose('idle')
    boss.isVisible = true
    Object.assign(body, { z: 0.2, shadow: 0.01 })
    body.end(0.25)
    yield 0.25
    yield* this.turnTo()
  }

  // An eighth at a time, that way or to him
  private *turnTo(to?: number): Script {
    const { boss, hero } = this
    const wanted = to ?? directionTo(boss, hero)
    while (boss.direction !== wanted) {
      boss.direction = wrap(boss.direction + Math.sign(eighthsTo(boss.direction, wanted)), 8)
      yield 0.045
    }
  }

  private posesOf(steps: readonly Step[]): Picture[] {
    return steps.map((step) => golemPicture(this.act, step))
  }

  private *move(steps: readonly Step[]): Script {
    const { act, boss, body } = this
    for (const step of steps) {
      const { sunk, seconds, sound } = step
      boss.lift = -sunk * boss.scale
      Object.assign(body, {
        art: golemPicture(act, step),
        isVisible: true,
        height: boss.lift,
        shadow: sunk ? 0.01 : boss.shadow,
        isMirrored: sunk > 0 && this.isMirrored,
      })
      if (sound) {
        act.show.play(sound)
        act.show.shake(0.15, 3)
        for (const way of WAYS) strew(act, flames(3, 90), along(body, way, 1.4), 4)
      }
      yield seconds
    }
  }

  // Its fire comes after him in cracks, faster and faster, and throws the paving open on either side; from near by it comes round him
  private *hunt(): Script {
    const { act, ground, head, hero } = this
    const { show } = act
    let swerve = distance(head, hero) < NEAR ? act.random.pick([-SWERVE, SWERVE]) : 0
    for (let time = 0; time < 0.35 || distance(head, this.goal) > 0.25; time += act.dt) {
      if (time % RUMBLES < act.dt) show.play('door')
      yield
      // In the end where he is now, or one who turns to and fro would never be reached
      this.goal = act.aheadOf(PACE.lead * clamp(3.4 - time, 0, 1))
      const far = distance(head, this.goal)
      const aside = swerve * clamp((0.7 - time) * 2, 0, 1)
      const way = stepAt(angleOf(head, this.goal) + aside)
      // Round the other side, or straight on
      if (swerve && !act.isOpen(along(head, way, 0.8))) swerve = time ? 0 : -swerve
      const speed = PACE.first + PACE.gains * time
      Object.assign(head, along(head, way, Math.min(far, speed * act.dt)))
      ground.warm(head, 1.5, 1.2)
      show.shake(0.1, 1)
      if (far >= 1.2) ground.throwOpen(head, way)
    }
  }

  // Where its fire stands still: as near to him as there is room for the pit, or at least for its body
  private get place(): Point {
    const { act, boss, goal, start } = this
    const spots = cellsAround(ORIGIN, 8).map((cell) => along(goal, cell, 1 / 4))
    const awayOf = (at: Point) => distance(at, goal)
    const fitting = (radius: number, most: number) =>
      nearest(
        spots.filter((at) => awayOf(at) < most && canStand(act.walk, at, radius)),
        awayOf
      )
    return fitting(1.25, 1.1) ?? fitting(boss.radius, 3) ?? start
  }

  // It stands still under him, and the cracks go white
  private *press(): Script {
    const { act, ground, head } = this
    const { show } = act
    Object.assign(head, this.place)
    act.prepare(...ground.picturesFor(head))
    ground.swell(head, PRESS)
    show.play('fire')
    show.shake(PRESS, 1)
    yield* act.phase(PRESS, (share) => ground.warm(head, 1.7, 0.9 + share * 1.1))
  }

  // Up through the floor, one blade high; that bites into the rim on the side where he is not, and the golem hauls itself out on both
  private *rise(): Script {
    const { act, body, boss, head, hero } = this
    const { show } = act
    const at = { ...head }
    // Where most room is: to the right or left of the screen, down or up, or any other way
    const sides = act.random.chance(0.5) ? [RIGHT, LEFT] : [LEFT, RIGHT]
    const ways = [...sides, TO_US, AWAY, ...WAYS]
    const spots = ways.map((way) => act.ray(at, way, BREACH.throws, 0.6))
    const spot = nearest(spots, ({ far }) => -far) ?? at
    const isRight = (point: Point) => point.x - point.y > at.x - at.y
    const isHit = act.hits(at, BREACH.reach) && act.harm(BREACH.harm, 'heavy')
    if (isHit) this.hurl(spot, isRight(spot) ? 1 : -1)
    else if (act.reaches(2.6)) this.blow(at, spot)
    // Killed on its way out, it falls on from how it climbs
    boss.poseAt('die', 2)
    // Behind whoever it hits
    Object.assign(body, at, { z: -9 })
    this.isMirrored = isRight(isHit ? spot : hero)
    this.ground.burst(at, spot, { cools: LAST, z: body.z })
    show.play('roar')
    const arm = isHit ? 2 : 0
    for (const [i, step] of riseWith(arm).entries()) {
      // Until then the pit hides most of it, and killed it would lie before that
      if (i === 3) boss.isOutOfReach = false
      yield* this.move([step])
      // While he is black against the pit, or it stands highest
      if (i === (isHit ? 0 : 3)) show.freeze(0.11)
    }
    show.play('hit')
    const tip = along(at, TO_US, 3 * boss.scale)
    const beside = this.isMirrored ? LEFT : RIGHT
    strew(act, flames(7, 70), along(tip, beside, 2.3 * boss.scale), 4)
    body.z = 0
    act.dark(0, 1.4)
    yield* this.move(climbWith(arm))
  }

  // By the blast, clear of its arms; from its very middle, or where a wall would hold him in the pit, to that spot
  private blow(at: Point, spot: Point) {
    const { act, hero } = this
    const [far, way] = [distance(at, hero), towards(at, hero)]
    const isFree = far > 0 && !act.ray(hero, way, HOT - far, HERO_RADIUS).isStopped
    const to = isFree ? along(at, way, 3) : upTo(at, spot, 3)
    act.throwHero(towards(hero, to), distance(hero, to), { speed: 9, hop: 8 })
  }

  // Away before it is up, tumbling to that side
  private hurl(spot: Point, side: Side) {
    const { act, hero } = this
    const [cells, speed] = [distance(hero, spot), 17]
    act.throwHero(towards(hero, spot), cells, { speed, hop: 30 })
    // All the way
    hero.flinch = 0.4
    act.go(
      (function* () {
        for (let left = cells; hero.isThrown; left -= speed * act.dt) {
          hero.turn = 0.7 * side * clamp(left, 0, 1)
          yield
        }
        hero.turn = 0
      })()
    )
  }
}

// It dives through the floor and its fire comes after him under the paving. Where that stops it breaks up out of the ground: he must be gone by then
export const BENEATH: Special = {
  name: 'beneath',
  run: (act) => new Beneath(act).run(),
}

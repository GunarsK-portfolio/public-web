import { INK } from '../../art/palette'
import {
  along,
  clamp,
  depthTo,
  distance,
  lengthOf,
  mix,
  pointOf,
  towards,
  turnTo,
  type Point,
} from '../../iso'
import { EASES, type Act, type Script, type Special } from '../../rules/act'
import { seenAt, type Actor } from '../../rules/actor'
import { HERO_RADIUS } from '../../rules/hero'
import type { Lamp } from '../../rules/light'
import type { Thing } from '../../rules/things'
import { canStand } from '../../world/grid'
import { strew } from '../debris'
import {
  BLADE,
  BURST,
  DARK,
  flameAt,
  flamePictures,
  GOLD,
  goldSparks,
  HIGH,
  KINDS,
  KNEE,
  LOOMING,
  LOW,
  PALE,
  TORCHES,
  WHITE,
  type Flame,
} from './coldfire'
import { Line, RACE, REACH, Rift, shine } from './rift'
import { raised, swinging, thrust, type Held } from './spear'

// Seconds: the spear goes up, the fire climbs and turns with him, it stands still, each picture of its fall, the spear is in the floor, and is pulled out
const SECONDS = { raise: 0.3, climb: 0.65, hold: 0.53, falls: 0.05, stuck: 1.25, pull: 0.35 }
// Common blows, cells he is thrown aside, and pixels up
const BLOW = { harm: 2.3, throws: 1.4, hop: 16 }
// How far ahead of one who walks it aims, by his way of so many seconds until now: in seconds, and in cells at most
const LEAD = { past: 0.25, seconds: 0.5, most: 1.55 }
// Pixels it hangs above the floor, and seconds until it does
const HANGS = { high: 14, seconds: 0.8 }
// Pixels from its hand to where the fire comes out of the spear, and from there on its blade is in the floor
const HEAD = 14
const REST = 42
// Radians it leans its body at most: before the blow, and in it
const LEAN = 0.17
const BOW = 0.4
// How bent the fire is in the two pictures of its fall, and where that falls towards us
const FALLS = [0.6, 1.1] as const
const FALLS_AT_US = [0.42, 0.7] as const
// Pixels it still is above the floor in them
const LIFTS = [9, 4] as const
// The spear in the floor cools
const COOLING = [WHITE, '#f0dca8', '#cdb27a', '#9a8a68'] as const

// Its spear by the way it faces, unless its wings hide it there: raised, half way down, and in the floor
type Step = 0 | 1 | 2
function spearAt(step: Step, direction: number): Held | undefined {
  if (step === 0) return raised(direction)
  if (step === 1) {
    if (direction === 4) return { hand: { x: 33, y: -50 }, tip: { x: 75, y: -77 } }
    if (direction === 5) return { hand: { x: 7, y: -52 }, tip: { x: 9, y: -102 } }
    return swinging(direction)
  }
  if (direction < 3) return thrust(direction)
  if (direction === 3) return { hand: { x: 11, y: -29 }, tip: { x: 59, y: -14 } }
  if (direction === 7) return { hand: { x: -23, y: -28 }, tip: { x: -69, y: -10 } }
  return undefined
}
// Radians it leans from upright, to the right
const leanOf = ({ hand, tip }: Held) => Math.atan2(tip.x - hand.x, hand.y - tip.y)

const spearPicture = (act: Act) =>
  act.picture('spear', 9, 46, (px) =>
    px
      .line(3, 33, 3, 44, DARK, 3)
      .outline(INK)
      .line(3, 12, 3, 33, GOLD, 3)
      .line(4, 12, 4, 40, GOLD)
      .line(4, 12, 4, 35, PALE)
      .polygon(
        [
          [4.5, 0],
          [8, 10],
          [6, 20],
          [3, 20],
          [1, 10],
        ],
        PALE
      )
      .polygon(
        [
          [4.5, 3],
          [7, 10],
          [5, 27],
          [4, 27],
          [2, 10],
        ],
        WHITE
      )
  )

// Where the fire is rooted, in pixels to the right of its feet and above them, and how it leans
type Root = Pick<Thing, 'aside' | 'height' | 'turn'>
const outOf = ({ aside, height, turn }: Root, far: number): Root => ({
  aside: aside + Math.sin(turn) * far,
  height: height + Math.cos(turn) * far,
  turn,
})

// The glowing spear in its hand, the fire on it, and the light of both, on the floor and on its own upper edges
class Torch {
  readonly spear: Thing
  readonly fire: Thing
  private readonly rim: Thing
  private readonly glow: Thing
  private readonly pool: Thing
  private readonly lamp: Lamp
  // The way it faces while the spear is up
  private facing = 0
  private readonly boss: Actor

  constructor(private readonly act: Act) {
    const { boss } = act
    this.boss = boss
    const at = pointOf(boss)
    const looks = { ...at, isLit: false, isVisible: false }
    this.rim = act.putDouble(boss, { z: -1, fill: GOLD, isVisible: false })
    this.spear = act.put(spearPicture(act), { ...looks, z: 1, holder: boss.monster })
    this.fire = act.put('speck', { ...looks, z: 0.5 })
    this.glow = act.glow('glowGold', { ...looks, z: -3, isVisible: true, alpha: 0, scale: 2 })
    this.pool = shine(act, at, 3.6)
    this.lamp = act.lamp({ ...at, radius: 3, power: 0.2 })
  }

  leanAt(step: Step) {
    const held = spearAt(step, this.facing)
    return held ? leanOf(held) : 0
  }

  // The body turns round its feet, as far as it may, until its own spear leans so far; the glowing one lies on it
  wield(step: Step, turn: number) {
    const { boss, spear } = this
    const held = spearAt(step, this.facing)
    spear.isVisible = held !== undefined
    boss.turn = held ? clamp(turnTo(leanOf(held), turn), -BOW, BOW) : 0
    if (!held) return
    const { x, y } = seenAt(boss, held.hand)
    Object.assign(spear, { aside: x, height: -y, turn })
  }

  burn(flame: Flame, long: number, wide: number, root: Root = outOf(this.spear, HEAD)) {
    const { act, fire, glow } = this
    const art = flameAt(act, flame, act.time, 0, TORCHES.includes(flame) ? 1 : 1.6)
    Object.assign(fire, { ...root, art, sx: wide, sy: long / flame.h })
    const { aside, height } = outOf(root, long * 0.4)
    Object.assign(glow, { aside, height })
  }

  // Raised, its strength from 0 to 1, leaning so far away from how it is held; how far it has drawn together into a blade
  hold(power: number, back = 0, drawn = 0) {
    const { act, boss, spear, fire, glow, pool, lamp, rim } = this
    this.facing = boss.direction
    const long = mix(mix(34, 142, power), BLADE.h, drawn)
    this.wield(0, this.leanAt(0) + back)
    const torch = TORCHES.find(({ h }) => h * 1.15 >= long) ?? BLADE
    this.burn(drawn ? BLADE : torch, long, drawn ? mix(1.3, 1, drawn) : 1)
    spear.isVisible = fire.isVisible = power > 0
    glow.alpha = (drawn ? 0.45 : 0.3) * power
    pool.alpha = power * (0.25 + act.sway(0.05))
    lamp.radius = 3 + (drawn ? 13 : 10) * power
    lamp.power = 0.3 + (drawn ? 1 : 0.85) * power
    const { still: art, lift, turn } = boss
    Object.assign(rim, { art, height: lift + 1, turn, isVisible: power > 0.3 })
  }

  // The fire falls: no light is behind its body any more
  drop() {
    this.rim.remove()
  }

  // What lights the room from now on is the cleft
  dim() {
    this.glow.remove()
    this.pool.remove()
    this.act.putOut(this.lamp)
  }
}

// One use of it
class Cleaving {
  private readonly torch: Torch
  private readonly boss: Actor
  // Where he was, and when
  private readonly steps: (Point & { time: number })[] = []

  constructor(private readonly act: Act) {
    this.boss = act.boss
    this.torch = new Torch(act)
    act.prepare(
      ...[BLADE, ...LOOMING].flatMap((flame) => flamePictures(act, flame)),
      ...[LOW, KNEE, HIGH, BURST].flatMap((flame) => flamePictures(act, flame, KINDS))
    )
  }

  *run(): Script {
    yield* this.climb()
    const line = new Line(this.act, this.aim())
    const rift = new Rift(this.act, line)
    yield* this.hold(line, rift)
    yield* this.fall(line)
    this.land(line, rift)
    yield* this.burnOut(line)
    yield* this.cool()
    yield* this.pullOut(line)
  }

  // The fire climbs from the raised spear, which follows him
  private *climb(): Script {
    const { act, boss, torch } = this
    const { hero, show } = act
    const { raise, climb } = SECONDS
    act.dark(0.6, 0.8)
    show.play('ward')
    boss.play('attack', raise, { to: 0.35 })
    while (act.time < raise + climb) {
      const high = clamp((act.time - raise) / 0.45, 0, 1)
      boss.face(hero)
      this.steps.push({ time: act.time, ...pointOf(hero) })
      boss.lift = HANGS.high * EASES.inOut(clamp(act.time / HANGS.seconds, 0, 1))
      boss.tint = high > 0.35 ? '#a89c92' : undefined
      if (high && !torch.fire.isVisible) show.play('fire')
      torch.hold(high)
      yield
    }
  }

  // Where he will be if he walks on
  private aim(): Point {
    const { act, boss } = this
    const { hero, walk, time } = act
    const past = this.steps.filter((step) => step.time < time - LEAD.past).at(-1)
    if (!past || !hero.isWalking) return pointOf(hero)
    const ahead = Math.min(LEAD.most, (distance(past, hero) / (time - past.time)) * LEAD.seconds)
    const places = [ahead, ahead / 2].map((far) => along(hero, towards(past, hero), far))
    const isFree = (at: Point) => canStand(walk, at, HERO_RADIUS) && distance(at, boss) > 0.6
    return places.find(isFree) ?? pointOf(hero)
  }

  // It stands still: the fire draws together into a blade, and nothing else moves until that falls
  private *hold({ falls, way }: Line, rift: Rift): Script {
    const { act, boss, torch } = this
    boss.face(along(boss, way, 1))
    act.show.play('zap')
    act.dark(0.75, 0.5)
    act.prepare(...rift.pictures)
    yield* act.phase(SECONDS.hold, (share) => {
      const drawn = clamp((share * SECONDS.hold) / 0.1, 0.01, 1)
      torch.hold(1, -falls * LEAN * drawn, drawn)
    })
  }

  // Down in two pictures, as the eye sees a tower fall: towards us it grows short and broad and leaves nothing behind it
  private *fall({ falls, end }: Line): Script {
    const { act, boss, torch } = this
    const { fire } = torch
    act.show.play('slash')
    act.dark(0.15, 0.05)
    torch.drop()
    boss.tint = undefined
    fire.isMirrored = falls < 0
    const isAtUs = boss.direction === 1
    const isVeiled = boss.direction === 4 || boss.direction === 5
    for (const step of [0, 1] as const) {
      const bent = (isAtUs ? FALLS_AT_US : FALLS)[step]
      const { aside, height, turn } = fire
      const over = Math.sin(bent) * end.x
      const up = Math.cos(bent) * BLADE.h - Math.sin(bent) * end.y
      boss.lift = LIFTS[step]
      const share = step && !isAtUs && !isVeiled ? 0.45 : 0.35
      boss.pose(step && isVeiled ? 'attack2' : 'attack', share)
      torch.wield(isAtUs ? 0 : step, Math.atan2(over, up))
      if (isAtUs) torch.burn(LOOMING[step], LOOMING[step].h, 1)
      else torch.burn(BLADE, Math.hypot(over, up), 1.1)
      if (!isAtUs && !act.show.isStill) {
        const { art, x, y, sy, isMirrored } = fire
        act.put(art, {
          x,
          y,
          sy,
          isMirrored,
          aside: mix(aside, fire.aside, 0.6),
          height: mix(height, fire.height, 0.6),
          turn: turn + turnTo(turn, fire.turn) * 0.6,
          z: -0.5,
          isLit: false,
          glows: true,
          alpha: 0.35,
          fill: GOLD,
          life: SECONDS.falls,
        })
      }
      yield SECONDS.falls
    }
  }

  // Lays the blade of fire into the line, from beside its feet to the far end; tells how long it is
  private lay({ end, far, long, turn, isSteep }: Line) {
    const wide = isSteep ? 1.2 : Math.min(1.1, 0.5 + long / 200)
    const share = 0.9 / far
    const left = long * (1 - share)
    this.torch.burn(BLADE, left, wide, { aside: end.x * share, height: -end.y * share, turn })
    return left
  }

  // How the spear leans to point into the line from where its hand is
  private leanInto({ end, far }: Line) {
    const { aside, height } = this.torch.spear
    const own = this.torch.leanAt(2)
    const ways = Array.from({ length: 30 }, (_, i) => {
      const share = (1 + i / 10) / far
      return { x: end.x * share - aside, y: end.y * share + height }
    })
    const { x, y } = ways.find((way) => lengthOf(way) > REST) ?? { x: 0, y: 1 }
    return own + clamp(turnTo(own, Math.atan2(x, -y)), -BOW, BOW)
  }

  // Down: the spear is in the floor and the blade lies in the line, which bursts open
  private land(line: Line, rift: Rift) {
    const { act, boss, torch } = this
    const { hero, show } = act
    boss.lift = 0
    boss.pose(boss.direction > 2 ? 'attack' : 'attack2', 0.55)
    // Aimed twice, for with the body its hand moves too
    for (let i = 0; i < 2; i++) torch.wield(2, this.leanInto(line))
    // In that picture the spear points an eighth of a turn to its left: turned back, it lies in the cleft
    if (boss.direction > 2) boss.direction--
    this.lay(line)
    // Behind him whom it hits, so that he is black against it but his shadow is not, and before or behind him who stepped aside
    const depth = depthTo(boss, hero)
    const isBehind = line.isHit || line.besideOf(hero) * line.behind < 0
    torch.fire.z = isBehind ? depth - 1.5 : Math.max(depth + 2, line.end.y > 0 ? 12 : -2)
    torch.dim()
    rift.open()
    show.play('boom')
    show.flare(line.at(line.far / 2), 13, 2.4, 0.4)
    show.freeze(0.12)
    show.shake(0.5, 4)
    act.dark(0.55, 0.5)
    if (line.isHit && act.harm(BLOW.harm, 'heavy'))
      act.throwHero(line.wayOff(hero), BLOW.throws, { hop: BLOW.hop })
  }

  // The flames that run out along the cleft eat the blade from its foot: it lies under them all, and its cut end stays hidden behind the first
  private *burnOut(line: Line): Script {
    const { act, boss, torch } = this
    const { fire } = torch
    const end = along(boss, line.way, line.far)
    yield* act.phase(RACE * 1.3, (share) => {
      const eaten = 1.3 * share - 0.3
      const long = this.lay(line)
      if (eaten > -0.25) fire.z = Math.min(0, depthTo(boss, end)) - 3
      fire.sunk = Math.round(long * Math.max(0, eaten))
      fire.height += fire.sunk
      fire.sx *= 1 - (0.5 * fire.sunk) / long
    })
    fire.remove()
    act.show.play('fire')
  }

  // It rises a little from the blow, still bent over the spear, which cools in the floor
  private *cool(): Script {
    const { act, torch } = this
    const { spear } = torch
    const { turn } = spear
    const back = turnTo(turn, torch.leanAt(2)) * 0.3
    yield* act.phase(SECONDS.stuck - RACE * 1.3, (cold) => {
      torch.wield(2, turn + back * EASES.inOut(Math.min(1, cold * 3)))
      spear.alpha = Math.min(1, 2 - cold * 2)
      spear.tint = COOLING[Math.min(COOLING.length - 1, Math.floor(cold * 6))]
    })
    spear.remove()
    act.dark(0, 2)
  }

  private *pullOut(line: Line): Script {
    const { act, boss } = this
    const { pull } = SECONDS
    yield* act.tween(boss, { lift: -3 }, 0.08, 'out')
    strew(act, goldSparks(16), line.at(1.6), 8)
    act.show.play('tink')
    boss.face(along(boss, line.way, 1))
    boss.play('attack', pull - 0.08, { from: 0.8 })
    yield* act.tween(boss, { lift: 8, turn: 0 }, 0.09, 'out')
    yield* act.tween(boss, { lift: 0 }, pull - 0.17, 'in')
  }
}

// The burning cleft: cold fire climbs from its raised spear and follows him, stands still for a moment, and comes down in its whole length. Step aside when it stops, and strike while the spear is in the floor
export const CLEFT: Special = {
  name: 'cleft',
  isFor: ({ hero }, boss) => distance(boss, hero) < REACH,
  run: (act) => new Cleaving(act).run(),
}

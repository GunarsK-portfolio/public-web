import { sparks } from '../../art/bursts'
import {
  along,
  angleAlong,
  angleOf,
  clamp,
  directionOf,
  distance,
  mix,
  nearest,
  onFloor,
  ORIGIN,
  partWay,
  pixelsFrom,
  pointOf,
  sideOf,
  stepAt,
  toScreen,
  towards,
  upTo,
  type Point,
} from '../../iso'
import { easeOf, type Act, type Blow, type Ease, type Script } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import { HERO_RADIUS } from '../../rules/hero'
import { canStand, fitNear, hasClearWay, wayFrom } from '../../world/grid'
import { groundGrit, strew } from '../debris'
import { bent, type Way } from '../trails'
import { isOpenTo, markOn, NEXT, openTo, ROUND } from './body'
import { bleed, markPictures, slash, tearFloor } from './marks'

// A blow out of the air. Seconds: it rises beside him, hangs still with its aim fixed, dives, flies on and rests
interface Dive {
  // Next to a common blow
  harm: number
  rise: number
  wait: number
  dive: number
  on: number
  rest: number
  // Pixels it is up, and cells: how far off him it hangs, how far beside its claws they find him, and how far past him it ends
  lift: number
  off: readonly [least: number, most: number]
  wide: number
  past: number
}
const CLAW: Dive = {
  harm: 0.85,
  rise: 0.26,
  wait: 0.32,
  dive: 0.18,
  on: 0.4,
  rest: 0.6,
  lift: 14,
  off: [2.2, 2.7],
  wide: 0.36,
  past: 1.7,
}
const STOOP: Dive = {
  harm: 1.5,
  rise: 0.36,
  wait: 0.45,
  dive: 0.22,
  on: 0.32,
  rest: 0.3,
  lift: 46,
  off: [2.7, 3.1],
  wide: 0.42,
  past: 2.3,
}
// Cells a second it dives and flies on, on average, and those at which it catches up with its course once a wall has held it up
const SPEED = 15
const CATCHES_UP = 30
// Cells from which the claw of its wing strikes, and those by which it leads one who walks at the most
const ARM = 1.25
const LEAD = 1.8
// Pixels from the floor up to it as it stands on the tips of its wings and out to those, and the seconds it stands
const STILTS = { lift: 21, reach: 50, seconds: 1 }
// Pixels to his left or right from which it hides nothing of him: in the air, and on its wings beside him or up the screen
const CLEAR = { inAir: 26, beside: 60, behind: 46 }
// How it drifts round behind him while it rests: cells a second, cells off him, and those from which it walks after him
const PROWL = { speed: 0.9, off: 1.7, leaves: 2.6 }
// Seconds of its rest that it only stands, for a special may begin then
const PAUSE = 0.1
// Radians it may go round him, the best first: beside him as it rises, on after its claw and on after its talons
const RISES = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.5, -1.5]
const ROUNDS = [2.3, 2.7, 1.9, 1.5, -2.3, -2.7, -1.9, -1.5, 1, -1, 0.3, -0.3]
const PASSES = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.6, -2.6]

// Radians it leans on the screen to go that way
const leanTo = ({ x, y }: Point, share: number) => (x - y) * 0.7 * share
// Which way round him, 1 or -1, leads behind him and not before him, where it would hide him
const behind = ({ boss, hero }: Act) => -sideOf(towards(hero, boss))

// In flight, but never from the front, where its beating wings would fold up behind its head
function glide(boss: Actor, way: Point) {
  const direction = directionOf(way)
  boss.facing = direction === 1 ? 1 + sideOf(way) : direction
}
// One of two views in which a wing sweeps low, mirrored so that it is the one on his side
function sweepWing(boss: Actor, way: Point, share: number) {
  const isUp = way.x + way.y < 0
  boss.pose('attack', share)
  boss.facing = (isUp ? 4 : 2) + (isUp === way.x > way.y ? 0 : 8)
}
const leaveShade = (act: Act) => act.leaveGhost(act.boss, 0.55, 0.14, { z: -8, tint: '#b85a50' })
const stirDust = (act: Act, at: Point, count: number) =>
  strew(act, groundGrit(act, count, [15, 60], 30, at), at, 1)

// Whether it gets there in a straight line: over furniture and water, but through no wall
const canFly = ({ fight }: Act, from: Point, to: Point) =>
  !wayFrom(fight.overhead, from, towards(from, to), distance(from, to), 0).isStopped

// Its ways through the air, in cells
const straight =
  (from: Point, to: Point): Way =>
  (share) =>
    partWay(from, to, share)
// Round a place, which may move, by so many radians and to so many cells from it
function round(boss: Actor, centreNow: () => Point, by: number, far: number): Way {
  const centre = centreNow()
  const [angle, near] = [angleOf(centre, boss), distance(centre, boss)]
  return (share) => along(centreNow(), stepAt(angle + by * share), mix(near, far, share))
}

// Along a course while its lift and lean change, and along a wall that is in its way
function* fly(
  act: Act,
  seconds: number,
  ease: Ease,
  course: Way,
  { lift, turn }: { lift: number; turn: number },
  work?: (share: number, way: Point) => void
): Script {
  const { boss } = act
  const from = { lift: boss.lift, turn: boss.turn }
  // Where it is by now, unless a wall has held it up
  let last = course(0)
  yield* act.phase(seconds, (time) => {
    const share = easeOf(ease)(time)
    const next = course(share)
    const to = distance(boss, last) > 0.01 ? upTo(boss, next, CATCHES_UP * act.dt) : next
    last = next
    const way = towards(boss, to)
    const { x, y } = boss
    const free = [to, { x: to.x, y }, { x, y: to.y }].find((at) => canFly(act, boss, at))
    Object.assign(boss, free)
    Object.assign(boss, { lift: mix(from.lift, lift, share), turn: mix(from.turn, turn, share) })
    work?.(share, way)
  })
}

// A place to go to: so many radians round another one, so many cells from it
interface Perch extends Point {
  by: number
  far: number
}
interface Search {
  around: Point
  // Radians: the angle it goes on from, and how much further it may go
  angle: number
  turns: readonly number[]
  far: number
  // Cells it may be nearer or further
  steps?: readonly number[]
  // Where he is, if not there
  him?: Point
  isOnWings?: boolean
}

// The best of them: where its body fits, sees him and hides nothing of him
function perchFor(act: Act, { around, angle, turns, far, ...search }: Search): Perch {
  const { boss, walk } = act
  const { steps = [0, -0.5, -1], him = around, isOnWings = false } = search
  const perches = turns.flatMap((by) =>
    steps.map((step) => ({ ...along(around, stepAt(angle + by), far + step), by, far: far + step }))
  )
  const illOf = (perch: Perch) => {
    const { x: right, y: down } = pixelsFrom(him, perch)
    const clear = isOnWings ? (down > -4 ? CLEAR.beside : CLEAR.behind) : CLEAR.inAir
    const faults = [
      canFly(act, around, perch) ? 0 : 99,
      canFly(act, him, perch) ? 0 : 9,
      canStand(walk, perch, boss.radius) ? 0 : 9,
      Math.abs(right) < clear * boss.scale ? 4 : 0,
      down > 2 ? 2.6 : 0,
      distance(perch, him) < 1.2 * boss.scale ? 2 : 0,
      hasClearWay(walk, him, perch, 0.2) ? 0 : 3,
    ]
    const off = Math.abs(perch.by - (turns[0] ?? 0)) / 2 + Math.abs(perch.far - far)
    return faults.reduce((sum, fault) => sum + fault, off)
  }
  return nearest(perches, illOf) ?? { ...pointOf(boss), by: 0, far }
}

// What it aims at, the way there, and where it hangs
interface Aim {
  aim: Point
  way: Point
  from: Point
}

// Up on its wings and beside him. There it stops with them wide open, and from then on it no longer follows him: it comes where he will be if he goes on as he does
function* hover(
  act: Act,
  { rise, wait, dive, lift, off }: Dive
): Generator<number | undefined, Aim, void> {
  const { boss, hero } = act
  const { by, far } = perchFor(act, {
    around: hero,
    angle: angleOf(hero, boss),
    turns: RISES,
    far: clamp(distance(hero, boss) + 0.4, ...off),
  })
  const seconds = Math.max(rise, (Math.abs(by) * far) / ROUND)
  boss.play('walk', seconds, { from: 0.3, to: 0.99 })
  yield* fly(act, seconds, 'out', round(boss, markOn(act), by, far), { lift, turn: 0 }, () =>
    glide(boss, towards(boss, hero))
  )
  boss.pose('walk', 0.15)
  const aim = pointOf(act.aheadOf(wait + dive, LEAD))
  const way = towards(boss, distance(boss, aim) < 0.5 ? hero : aim)
  openTo(boss, way)
  return { aim, way, from: pointOf(boss) }
}

// It meets him: a still moment, then blood, or sparks off his armour
function land(act: Act, harm: number, way: Point, cells: number, still: number) {
  const { hero, show } = act
  show.play('slash')
  const isHurt = act.harm(harm, 'light')
  show.freeze(still)
  // The red of a hit would make him a dark lump in it
  hero.flash = 0
  act.throwHero(way, cells, { speed: 9 })
  act.later(NEXT, () => {
    if (isHurt) return bleed(act, way)
    show.burst(sparks(14, [30, 130], 50), hero, 26)
    show.play('tink')
  })
  act.go(reel(act, leanTo(way, 0.2)))
}

function* reel(act: Act, turn: number): Script {
  yield* act.tween(act.hero, { turn }, 0.05, 'out')
  yield* act.tween(act.hero, { turn: 0 }, 0.12)
}

// Close behind him, so that it hides nothing of him
const behindOf = ({ x, y }: Point): Point => ({ x: x - 0.35, y: y - 0.35 })

// Where its claw strikes from: its body beside him and a little behind, or its wing would hide him. With a wall there, so far off that only the tip gets to him
function strikesFrom(act: Act, aim: Point, way: Point): Point {
  const { boss } = act
  const back = toScreen(along(ORIGIN, way, -Math.min(ARM, distance(boss, aim))))
  const beside = (pixels: number, down: number) => {
    const right = Math.max(Math.abs(back.x), pixels * boss.scale) * (back.x > 0 ? 1 : -1)
    return onFloor(aim, { x: right, y: down })
  }
  const places = [
    beside(32, Math.min(back.y, -4)),
    ...[8, 20, 32].map((down) => beside(56, Math.max(back.y, down))),
  ]
  return places.find((at) => canFly(act, aim, at)) ?? behindOf(aim)
}

// The light one: down on him with one claw and past his shoulder. What stands between them saves him from this and from the other
function* claw(act: Act): Script {
  const { boss, hero, show } = act
  const { aim, way, from } = yield* hover(act, CLAW)
  act.prepare(...markPictures(act, aim, way, false))
  yield CLAW.wait
  const at = strikesFrom(act, aim, way)
  const seconds = Math.max(CLAW.dive, distance(boss, at) / SPEED)
  boss.play('walk', seconds, { from: 0.26, to: 0.49 })
  boss.facing = directionOf(way)
  const down = { lift: 0, turn: leanTo(way, 0.18) }
  yield* fly(act, seconds, 'in', straight(from, at), down, (share) => {
    if (share > 0.55) sweepWing(boss, way, 0.45)
  })
  leaveShade(act)
  sweepWing(boss, way, 0.52)
  // A shove up there ends it here, before it strikes
  yield
  slash(act, aim, way)
  if (act.hits(aim, CLAW.wide) && isOpenTo(act, from)) land(act, CLAW.harm, way, 0.25, 0.06)
  else show.play('slash')
  // Its body follows the wing through
  yield* fly(act, 0.13, 'out', straight(pointOf(boss), along(boss, way, 0.25)), down)
  // And round him no further than it can fly in the time
  const past = CLAW.past * boss.scale
  const most = (SPEED * CLAW.on) / Math.max(distance(hero, boss), past)
  const { by, far } = perchFor(act, {
    around: hero,
    angle: angleOf(hero, boss),
    turns: ROUNDS.filter((turn) => Math.abs(turn) < most).map((turn) => turn * behind(act)),
    far: past,
  })
  boss.play('walk', CLAW.on * 0.7, { from: 0.5, to: 0.86 })
  const centre = pointOf(hero)
  const away = round(boss, () => centre, by, far)
  yield* fly(act, CLAW.on, 'out', away, { lift: 4, turn: 0 }, (share, on) => {
    if (share < 0.95) return glide(boss, on)
    boss.pose('hit')
    openTo(boss, towards(boss, hero))
  })
}

// The heavy one: high up, then through him with its talons in the floor
function* stoop(act: Act): Script {
  const { boss, hero, show, walk } = act
  const { aim, way, from } = yield* hover(act, STOOP)
  act.prepare(...markPictures(act, aim, way, true))
  show.play('roar')
  yield* act.tween(boss, { turn: leanTo(way, -0.16) }, 0.15, 'out')
  yield STOOP.wait - 0.15
  boss.pose('walk', 0.7)
  glide(boss, way)
  for (const angle of [0, 1.57, 3.14, 4.71]) stirDust(act, along(boss, stepAt(angle), 0.5), 5)
  const end = behindOf(aim)
  const seconds = Math.max(STOOP.dive, distance(from, aim) / SPEED)
  let shades = 0
  const low = { lift: -8, turn: leanTo(way, 0.5) }
  yield* fly(act, seconds, 'in', straight(from, end), low, (share) => {
    if (shades > 1 || share * 3 < shades + 1) return
    shades++
    leaveShade(act)
  })
  const strike = (isMet: boolean) => {
    const isStruck = isMet && isOpenTo(act, from)
    // All its blows get harder as it grows, the heaviest less than the others
    if (isStruck) land(act, STOOP.harm / boss.scale, way, 0.7, 0.1)
    return isStruck
  }
  // A shove up there ends it here, before it strikes
  yield
  tearFloor(act, aim, way)
  let isStruck = strike(act.hitsLine(from, aim, STOOP.wide))
  // On past him, and banking off to where its wings are clear of him
  const perch = perchFor(act, {
    around: aim,
    angle: angleAlong(way),
    turns: PASSES,
    far: STOOP.past * boss.scale,
    steps: [0, 0.4, 0.8, 1.2, 1.6],
    him: isStruck ? fitNear(walk, along(hero, way, 0.7), HERO_RADIUS) : hero,
    isOnWings: true,
  })
  boss.play('walk', STOOP.on, { from: 0.63, to: 0.86 })
  const past = bent(end, along(aim, way, 1.4), perch)
  const up = { lift: (STILTS.lift + 3) * boss.scale, turn: 0 }
  yield* fly(act, STOOP.on, 'out', past, up, (_, on) => {
    glide(boss, on)
    const isNear = distance(aim, boss) < 1
    if (!isStruck && isNear) isStruck = strike(act.hits(boss, STOOP.wide))
  })
  if (!isStruck) show.play('slash')
  yield* standOnWings(act)
}

// It plants both wings in the floor and stands on them: his moment. Then it pulls them out
function* standOnWings(act: Act): Script {
  const { boss, hero } = act
  const { lift, reach, seconds } = STILTS
  boss.pose('die', 0.5)
  boss.facing = 1
  for (const side of [-1, 1])
    stirDust(act, onFloor(boss, { x: side * reach * boss.scale, y: 0 }), 7)
  yield* act.tween(boss, { lift: lift * boss.scale }, 0.25, 'out')
  yield seconds - 0.25
  boss.pose('hit')
  openTo(boss, towards(boss, hero))
  yield* act.tween(boss, { lift: 0 }, 0.15, 'out')
}

// While it rests it does not stand either, but drifts round behind him with its eyes on him, or walks after him
function* prowl(act: Act, seconds: number): Script {
  const { boss, hero, walk } = act
  const by = 0.15 * behind(act)
  act.go(act.tween(boss, { lift: 0 }, 0.05))
  yield* act.phase(seconds - PAUSE, () => {
    // Off the wall that held it up, for no step of its own leads out of there
    Object.assign(boss, upTo(boss, fitNear(walk, boss, boss.radius), PROWL.speed * act.dt))
    if (distance(boss, hero) > PROWL.leaves) return void boss.follow(boss.monster.speed)
    if (boss.monster.flinch > 0) boss.pose('hit')
    else boss.idle()
    openTo(boss, towards(boss, hero))
    const to = along(hero, stepAt(angleOf(hero, boss) + by), PROWL.off * boss.scale)
    boss.stepTo(upTo(boss, to, PROWL.speed * act.dt))
  })
}

// Never where it was: it rises and hangs dead still, aimed at where he is going, then comes with one sweep of a wing or, from high up, right through him
export const CLAWS: Blow = {
  name: 'claws',
  reach: 2.6,
  rest: PAUSE,
  *run(act) {
    const { boss, hero, walk, random } = act
    const memo = act.memo(() => ({ light: 1 }))
    // Heavy after one or two light ones
    const isDue = memo.light > 1 || (memo.light === 1 && random.chance(0.5))
    const isHeavy = isDue && hasClearWay(walk, boss, hero, 0.3)
    memo.light = isHeavy ? 0 : memo.light + 1
    yield* isHeavy ? stoop(act) : claw(act)
    yield* prowl(act, (isHeavy ? STOOP : CLAW).rest)
  },
}

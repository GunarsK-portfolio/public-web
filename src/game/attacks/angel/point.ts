import { sparks } from '../../art/bursts'
import { boxAlong, originIn } from '../../art/pictures'
import {
  along,
  clamp,
  directionTo,
  distance,
  mix,
  nearest,
  offset,
  partWay,
  pixelsFrom,
  pixelsTo,
  placeRound,
  pointOf,
  tiltOf,
  towards,
  wayOf,
  type Point,
} from '../../iso'
import { easeOf, EASES, type Act, type Blow, type Ease, type Script } from '../../rules/act'
import { seenAt, type Actor } from '../../rules/actor'
import { HERO_RADIUS } from '../../rules/hero'
import type { Thing } from '../../rules/things'
import { canStand, hasClearWay } from '../../world/grid'
import { groundGrit, strew } from '../debris'
import { band, bent } from '../trails'
import {
  breakStone,
  crackPictures,
  EMBER,
  FLAME,
  kindle,
  LEVELLED,
  OVER,
  partAir,
  RAISED,
  WHITE,
} from './litpoint'
import { ended, stirDust } from './spear'

// Seconds in which it draws off, and cells a second
const OFF = { least: 0.26, most: 0.36, pace: 11 }
// Times a common blow, seconds and cells
const THRUST = {
  harm: 0.8,
  follows: 0.14,
  draws: 0.42,
  lunge: 0.08,
  goesOn: 0.09,
  held: 0.75,
  up: 0.2,
  stance: 3.4,
  drawn: 0.5,
  // How near him it lunges, with a step no shorter and no longer
  ends: 2.8,
  step: [0.7, 1.7],
  // And on past him who stepped aside
  past: 1.1,
  reach: 3.45,
  wide: 0.18,
} as const
// The same, and pixels it rises
const LEAP = {
  harm: 1.05,
  hang: 0.42,
  fall: 0.13,
  held: 1,
  up: 0.18,
  away: 3,
  high: 32,
  reach: 2.42,
  radius: 0.4,
}
// Cells he is thrown off its point
const THROWS = 1
// One who stands nearer than this is leapt on rather than thrust at, this share of the time
const NEAR = 1.9
const SUITS = 0.7
// Cells it would go further to be seen, by the way it faces: turned away, its wings hide the spear and him
const HIDDEN = [0, 1.8, 0, 0, 3.24, 3.24, 3.24, 0]
// Radians it leans back before a blow, and over it
const LEANS = { thrust: [-0.1, 0.16], leap: [-0.12, 0.16] } as const

// Its point in the first picture of the fall, and how far the fall is when the second one comes
const FALLING = placeRound(-0.31, 2.08, 62)
const SWINGS = 0.7
// The light the point draws after it, each picture until so many seconds after the fall began: how far that is then, from which share of the way on it is seen, and its pixels at the point
const TRAILS = [
  { until: 0.049, fallen: 0.25, from: 0.08, wide: 6 },
  { until: 0.081, fallen: 0.5, from: 0.17, wide: 6 },
  { until: 0.114, fallen: 0.75, from: 0.25, wide: 6 },
  { until: 0.15, fallen: 1, from: 0.33, wide: 6 },
  { until: 0.195, fallen: 1, from: 0.45, wide: 5 },
  { until: 0.24, fallen: 1, from: 0.65, wide: 3 },
  { until: 0.285, fallen: 1, from: 0.85, wide: 1 },
]

// One of the eight lines to a place, and where on it one stands
interface Stand extends Point {
  line: number
}

// Leans it that way, to the side the screen shows. Where none shows it goes lower, so that the point gets as deep; pixels
const lean = (boss: Actor, line: number, angle: number) => (boss.turn = angle * tiltOf(wayOf(line)))
const depthOf = (line: number) => (line % 4 === 1 ? -14 : -5)

// Of the eight lines to a place the one it gets on to, so many cells off, with a step of about that length, and is seen from, but through him only if there is no other
function lineTo(act: Act, spot: Point, away: number, step: number): Stand | undefined {
  const { boss, walk } = act
  const stands = HIDDEN.map((hidden, line) => {
    const at = along(spot, wayOf(line), -away)
    const cost =
      Math.abs(distance(boss, at) - step) + hidden + (act.hitsLine(boss, at, 0.22) ? 4 : 0)
    return { line, cost, ...at }
  })
  const isFree = (at: Point) => canStand(walk, at, boss.radius) && hasClearWay(walk, at, spot, 0)
  return nearest(stands.filter(isFree), ({ cost }) => cost)
}

// Where he will be in so many seconds if he walks on as he does now: he need only stop or turn, and who blinks away is lost from sight
function follow(act: Act, seconds: number) {
  const { hero } = act
  const lead = offset(hero, act.aheadOf(seconds))
  let seen = pointOf(hero)
  return () => {
    if (distance(seen, hero) < 1) seen = pointOf(hero)
    return along(seen, lead, 1)
  }
}

// Goes there in so many seconds, slid along what stands in its way; work is told how much of them is over
function* glide(
  act: Act,
  seconds: number,
  goal: () => Point,
  ease: Ease,
  work?: (share: number) => void
): Script {
  const { boss } = act
  const from = pointOf(boss)
  yield* act.phase(seconds, (share) => {
    const { x, y } = partWay(from, goal(), easeOf(ease)(share))
    if (!boss.stepTo({ x, y }) && !boss.stepTo({ x, y: boss.y })) boss.stepTo({ x: boss.x, y })
    work?.(share)
  })
}

const leaveGhost = (act: Act) => act.leaveGhost(act.boss, 0.32, 0.2, { z: -1, tint: '#8d7a66' })
const beatWings = (act: Act) => stirDust(act, act.boss, 14, [14, 60])

// It meets him and throws him off its point, though it may only glance off his armour, or it cuts air; tells whether it met him
function land(act: Act, isMet: boolean, harm: number, way: Point) {
  const { hero, show } = act
  show.play('slash')
  if (!isMet || !act.reaches(9)) return false
  const isHurt = act.harm(harm, 'light')
  show.burst(sparks(9, [40, 130], 50), along(hero, way, 0.2), 24)
  if (isHurt) show.burst('cut', hero, 24)
  else show.play('tink')
  show.freeze(isHurt ? 0.1 : 0.07)
  show.shake(0.15, isHurt ? 2.5 : 1.5)
  show.flare(hero, 2.5, 0.5, 0.15)
  act.throwHero(way, THROWS, { speed: 10, hop: 5 })
  return true
}

// The moment in which he gets his chance: its weight still on the spear, and only then back into its guard
function* recover(
  act: Act,
  animation: string,
  { held, up }: Pick<typeof LEAP, 'held' | 'up'>,
  stuckAt?: Point
): Script {
  const { boss } = act
  boss.play(animation, held, { from: 0.5, to: 0.79 })
  yield held
  if (stuckAt) strew(act, groundGrit(act, 9, [40, 140], 85, stuckAt), stuckAt, 2)
  boss.play(animation, up, { from: 0.8 })
  yield* act.tween(boss, { lift: 0, turn: 0 }, up, 'out')
}

// Draws off from him with its eyes on him, onto the line it will come down, while the spear goes up
function* drawOff(
  act: Act,
  animation: string,
  line: number,
  goal: () => Point,
  liftAt: (share: number) => number
): Script {
  const { boss } = act
  const seconds = clamp(distance(boss, goal()) / OFF.pace, OFF.least, OFF.most)
  boss.direction = line
  boss.play(animation, seconds, { from: 0.05, to: 0.35 })
  beatWings(act)
  act.later(seconds / 2, () => leaveGhost(act))
  yield* glide(act, seconds, goal, 'out', (share) => void (boss.lift = liftAt(share)))
  boss.pose(animation, 0.35)
}

// The spear levelled at him, it burns, leans back as a bow is drawn, and goes down the line
function* thrust(act: Act, line: number): Script {
  const { boss, hero } = act
  const way = wayOf(line)
  const [back, over] = LEANS.thrust
  const stand = () => {
    const goal = follow(act, THRUST.draws + THRUST.lunge)
    return () => along(goal(), way, -THRUST.stance)
  }
  yield* drawOff(act, 'attack2', line, stand(), (share) => 9 * Math.sin(Math.PI * share))
  yield* glide(act, THRUST.follows, stand(), 'linear')
  const quench = kindle(act, LEVELLED)
  const part = partAir(act, line)
  const drawn = along(boss, way, -THRUST.drawn)
  yield* glide(
    act,
    THRUST.draws,
    () => drawn,
    'out',
    (share) => lean(boss, line, back * share)
  )
  leaveGhost(act)
  beatWings(act)
  const end = along(boss, way, clamp(distance(boss, hero) - THRUST.ends, ...THRUST.step))
  let isOut = false
  yield* glide(
    act,
    THRUST.lunge,
    () => end,
    'in',
    (share) => {
      boss.lift = depthOf(line) * share
      lean(boss, line, mix(back, over, share))
      if (share < 0.4 || isOut) return
      isOut = true
      quench()
      boss.pose('attack2', 0.55)
      part()
    }
  )
  // With a wall at his back he can not go, and it gives way instead
  const short = THROWS - act.ray(hero, way, THROWS, HERO_RADIUS).far
  const isOnLine = act.hitsLine(boss, along(boss, way, THRUST.reach), THRUST.wide)
  const isMet = land(act, isOnLine, THRUST.harm, way)
  // With nobody on its point it goes on, to beside him who stepped off the line
  const rest = along(boss, way, isMet ? -short : THRUST.past)
  yield* glide(act, THRUST.goesOn, () => rest, 'out')
  yield* recover(act, 'attack2', THRUST)
}

// How it is so far into its fall onto that line
const fallingAt = (line: number, share: number) => ({
  turn: mix(...LEANS.leap, share) * tiltOf(wayOf(line)),
  lift: mix(LEAP.high, depthOf(line), share ** 2),
})
function pointAt(line: number, share: number) {
  const direction = (line + 7) % 8
  return share < SWINGS ? pixelsTo(direction, FALLING) : ended(direction).tip
}

// What the point leaves in the air as it falls to there from where it hangs; last: where the point is in that picture, from the end of the fall
function trailTo(act: Act, { line, ...end }: Stand) {
  const { scale } = act.boss
  const from = pixelsFrom(end, act.boss)
  // So that two falls nearly the same share their pictures
  const off = { x: Math.round(from.x / 8) * 8, y: Math.round(from.y / 4) * 4 }
  const seen = (place: Point, share: number) =>
    along(seenAt({ ...fallingAt(line, share), scale }, place), off, 1 - share ** 2)
  const first = seen(pixelsTo(line, RAISED.tip), 0)
  const turning = seen(pointAt(line, 0), SWINGS)
  return TRAILS.map(({ until, fallen, from: start, wide }, i) => {
    const last = seen(pointAt(line, fallen), fallen)
    const middle = partWay(first, last, 0.5)
    // Bent so far that it goes through where the point turned
    const over =
      fallen < SWINGS
        ? middle
        : along(middle, towards(middle, turning), 2 * distance(middle, turning))
    const way = bent(first, over, last)
    const box = boxAlong(way, 10)
    const picture = act.pictureIn(`trail-${line}-${off.x}-${off.y}-${i}`, box, (px) => {
      for (const [share, colour] of [
        [1, EMBER],
        [0.7, FLAME],
        [0.4, WHITE],
      ] as const) {
        const half = (at: number) => (wide * share * (at - start)) / (1 - start) / 2
        band(px, way, [start, 1], colour, (at) => [-half(at), half(at)])
      }
    })
    return { until, picture, box, last }
  })
}

// Back and up out of his reach, hangs there with the point burning, and brings it down where he is about to be
function* leap(act: Act): Script {
  const { boss, hero, show } = act
  // Where no line is free it goes straight up, and down again
  const footing = (spot: Point, away: number): Stand =>
    lineTo(act, spot, away, 0) ?? { ...pointOf(boss), line: directionTo(boss, spot) }
  const perch = footing(hero, LEAP.away)
  yield* drawOff(
    act,
    'attack',
    perch.line,
    () => perch,
    (share) => LEAP.high * EASES.out(share)
  )
  const end = footing(act.aheadOf(LEAP.hang + LEAP.fall), LEAP.reach)
  const { line } = end
  const way = wayOf(line)
  boss.direction = line
  lean(boss, line, LEANS.leap[0])
  const quench = kindle(act, RAISED)
  const trails = trailTo(act, end)
  act.prepare(...trails.map(({ picture }) => picture))
  act.prepare(...crackPictures(act, along(pointOf(end), way, LEAP.reach)))
  yield LEAP.hang
  leaveGhost(act)
  let share = 0
  // Its bright end stays on the point
  const drawTrail = (trail: Thing) => {
    const now = trails.find(({ until }) => trail.age < until)
    if (!now) return true
    const { picture, box, last } = now
    const point = seenAt(boss, pointAt(line, share))
    const off = pixelsFrom(end, boss)
    const [aside, down] = [point.x + off.x - last.x, point.y + off.y - last.y]
    Object.assign(trail, { art: picture, origin: originIn(box), aside, height: -down })
  }
  yield* glide(
    act,
    LEAP.fall,
    () => end,
    'in',
    (now) => {
      if (!share) {
        quench()
        const looks = { layer: 'shot', z: OVER, isLit: false, holder: boss.monster } as const
        act.put('speck', { ...pointOf(end), ...looks, each: drawTrail })
      }
      share = now
      // Its hips go round with the blow, which ends to its left
      boss.direction = (line + 7) % 8
      boss.pose('attack', share < SWINGS ? 0.45 : 0.55)
      Object.assign(boss, fallingAt(line, share))
    }
  )
  const point = along(boss, way, LEAP.reach)
  if (!land(act, act.hits(point, LEAP.radius), LEAP.harm, way)) show.freeze(0.07)
  breakStone(act, point)
  yield* recover(act, 'attack', LEAP, point)
}

// The lit point: the point of its spear catches fire, and it comes down that line or out of the air. Be off that spot, then strike while the spear is still out
export const POINT: Blow = {
  name: 'point',
  reach: 3,
  rest: 0.4,
  // Down a line at him who walks or stands off, out of the air at him who stands close; now and then the other, and never one of them three times running
  *run(act) {
    const { boss, hero, random } = act
    const memo = act.memo(() => ({ isThrust: false, times: 0 }))
    const ahead = act.aheadOf(OFF.least + THRUST.follows + THRUST.draws)
    const stand = lineTo(act, ahead, THRUST.stance, 1.3)
    const isFar = hero.isWalking || distance(boss, hero) > NEAR
    const isDue = memo.times > 1 ? !memo.isThrust : isFar === random.chance(SUITS)
    const isThrust = stand !== undefined && isDue
    memo.times = isThrust === memo.isThrust ? memo.times + 1 : 1
    memo.isThrust = isThrust
    yield* isThrust ? thrust(act, stand.line) : leap(act)
  },
}

import { sparks } from '../../art/bursts'
import { INK, STEEL } from '../../art/palette'
import { shareOf } from '../../art/sheets'
import {
  along,
  angleAlong,
  angleOf,
  cellsTo,
  clamp,
  distance,
  lengthOf,
  mix,
  nearest,
  ORIGIN,
  partWay,
  pixelsFrom,
  pixelsTo,
  pointOf,
  stepAt,
  towards,
  TURN,
  turnTo,
  upTo,
  type Place,
  type Point,
} from '../../iso'
import type { Act, Blow, Script } from '../../rules/act'
import { seenAt } from '../../rules/actor'
import type { Thing } from '../../rules/things'
import { canStand, fitNear, hasClearWay } from '../../world/grid'
import {
  flingShards,
  groundGrit,
  heaveUp,
  prepareTear,
  spray,
  strew,
  strikeGround,
  tear,
  type Splits,
} from '../debris'
import { AXE, CHOP, otherThan, sweep, sweepPictures, SWORD, type Weapon } from './weapons'

// Cells: how far a cut finds one, how near he wants to be for one, how far one takes him, and from where on he only leaps
const CUT = {
  harm: 0.95,
  reach: 1.85,
  near: 1.15,
  stride: 1.9,
  far: 2.3,
  // Radians round him that it covers, from just past his nose to the side it comes from
  swept: [-0.32, 2.1],
} as const
// Seconds, pixels and cells; lead: so far ahead of one who walks he comes down
const LEAP = {
  harm: 2.7,
  back: 1.1,
  wind: 0.3,
  hold: 0.28,
  crouch: 0.08,
  up: 0.25,
  hang: 0.08,
  down: 0.17,
  hop: 52,
  lead: 1.4,
  most: 5,
  radius: 0.55,
  stuck: 0.85,
}
const FALLING: Weapon = { ...CHOP, falls: LEAP.hop }
// The ways he faces as he lands if there is room for one of them: the axe is seen to fall and he hides nobody
const LANDINGS = [1, 3, 4, 9, 11, 12]
// Radians a place for a cut may be out of the way: past that he has no room beside the hero
const ODD = 2.2
// The shards along the split: cells ahead of the axe and to its right
const LIPS = [
  [0.06, -0.46],
  [0.74, -0.4],
  [1.5, -0.24],
  [-0.42, 0.36],
  [0.72, 0.43],
  [1.44, 0.34],
] as const
// How the floor splits under the axe and on past it
const SPLITS: Splits = {
  ways: [
    [0, 2.5],
    [-2.2, 1.6],
    [2.2, 1.5],
    [0.8, 1.5],
    [-0.8, 1.5],
  ],
  cools: [0.1, 0.4, 0.9],
  life: 4.5,
}

// A place for a cut with that weapon, and how far out of his way it is
interface Stand extends Point {
  weapon: Weapon
  off: number
}

interface Landing extends Point {
  facing: number
  // Where the axe goes in
  spot: Point
}

const shareAt = (picture: number) => shareOf('conflict', 'attack', picture)
const play = ({ boss }: Act, [from, to]: readonly [number, number], seconds: number) =>
  boss.play('attack', seconds, { from: shareAt(from), to: shareAt(to) })

// Leans him, to the right above zero: about his feet, or so many pixels up about his middle
const lean = ({ boss }: Act, turn: number, middle = 0) =>
  Object.assign(boss, { turn, aside: -middle * Math.sin(turn) })
// So that the side of that end of a weapon goes up by so much, or down below zero
const roll = (act: Act, end: Place, share: number) =>
  lean(act, -share * clamp(pixelsTo(act.boss.facing, end).x / 40, -1, 1))

// Light runs up the weapon that is coming, and flashes at its end
function glint(act: Act, { hand, tip }: Weapon) {
  const { boss } = act
  const streak = act.picture('streak', 12, 3, (px) =>
    px.line(0, 1, 11, 1, STEEL[2]).line(4, 0, 9, 0, STEEL[2]).line(3, 1, 10, 1, STEEL[3])
  )
  const flash = act.picture('flash', 7, 11, (px) =>
    px
      .line(3, 0, 3, 10, STEEL[2])
      .ellipse(3.5, 5.5, 3, 3.5, STEEL[2])
      .ellipse(3.5, 5.5, 2, 2.5, STEEL[3])
  )
  const follow = (thing: Thing) => {
    const share = Math.min(1, thing.age / 0.15)
    const [from, to] = [pixelsTo(boss.facing, hand), pixelsTo(boss.facing, tip)]
    const at = seenAt(boss, partWay(from, to, share))
    Object.assign(thing, {
      ...pointOf(boss),
      aside: at.x + boss.aside,
      height: -at.y,
      art: share < 1 ? streak : flash,
      turn: share < 1 ? angleOf(from, to) + boss.turn : 0,
    })
  }
  const looks = { layer: 'shot', z: 14, isLit: false, origin: [0.5, 0.5] } as const
  follow(act.put(streak, { ...looks, holder: boss.monster, life: 0.23, each: follow }))
}

// Where he has to land, and how to face, for the axe to come down on that spot, or as near to it as he finds room
function landingFor(act: Act, spot: Point): Landing {
  const { boss, walk } = act
  const landingAt = (facing: number) => {
    const to = cellsTo(facing, CHOP.end)
    const off = Math.abs(turnTo(angleOf(boss, spot), angleAlong(to)))
    return { ...along(spot, to, -0.9), facing, spot, off }
  }
  const isFree = (at: Point) => canStand(walk, at, boss.radius) && hasClearWay(walk, spot, at, 0.05)
  const free = nearest(LANDINGS.map(landingAt).filter(isFree), ({ off }) => off)
  if (free) return free
  // Pressed for room he looks any way from the nearest place he fits in, and the axe goes in where it gets to from there
  const pressed = Array.from({ length: 16 }, (_, facing) => {
    const { off, ...wanted } = landingAt(facing)
    const at = fitNear(walk, wanted, boss.radius)
    const axe = pointOf(act.ray(at, towards(wanted, spot), distance(wanted, spot), 0.05))
    const cost = off + 10 * distance(axe, spot) + (LANDINGS.includes(facing) ? 0 : 4)
    return { ...at, facing, spot: axe, cost }
  })
  return nearest(pressed, ({ cost }) => cost) as Landing
}

// His eyes stay on the hero; for a leap he stands as he will come down
function watch(act: Act, weapon: Weapon) {
  const { boss, hero } = act
  if (weapon === FALLING) boss.facing = landingFor(act, hero).facing
  else boss.face(hero)
}

// Strides there; in the second half of the way a weapon goes up, which tells the hero what comes, and he stands with it while it gleams
function* raise(act: Act, weapon: Weapon, to: Point, seconds: number, hold: number): Script {
  const { boss } = act
  const { raised, tip } = weapon
  const from = pointOf(boss)
  const end = act.ray(from, towards(from, to), distance(from, to), boss.radius)
  strew(act, groundGrit(act, 5, [15, 55], 30, from), from, 2)
  act.later(seconds, () => glint(act, weapon))
  yield* act.phase(seconds + hold, (part) => {
    const time = part * (seconds + hold)
    const share = Math.min(1, time / seconds)
    const up = Math.max(0, 2 * share - 1)
    Object.assign(boss, partWay(from, end, share))
    watch(act, weapon)
    if (up) boss.poseAt('attack', mix(...raised, up ** 1.5))
    else boss.pose('walk', share)
    roll(act, tip, 0.2 * up + (0.15 * Math.max(0, time - seconds)) / hold)
    act.prepare(...sweepPictures(act, weapon, boss.direction))
  })
}

// Where he stands for a cut: further round to the side of that arm, but never between the hero and us, nor where his body hides the weapon
function standFor(act: Act, weapon: Weapon): Stand {
  const { boss, hero, walk } = act
  const { side } = weapon
  const wanted = angleOf(hero, boss) - 0.65 * side
  const middle = -0.75 * Math.PI + (side * Math.PI) / 8
  const stands = [0.35, 0.05].flatMap((further, i) =>
    Array.from({ length: 24 }, (_, n) => {
      const angle = (n * TURN) / 24
      const out = Math.max(0, Math.abs(turnTo(middle, angle)) - 1.47)
      const off = Math.abs(turnTo(wanted, angle)) + 4 * out + 0.2 * i
      return { ...along(hero, stepAt(angle), CUT.near + further), weapon, off }
    })
  )
  const isFree = (at: Point) => {
    const far = distance(boss, at)
    if (far >= CUT.stride || !hasClearWay(walk, at, hero, 0.1)) return false
    return !act.ray(boss, towards(boss, at), far, boss.radius).isStopped
  }
  const stand = nearest(stands.filter(isFree), ({ off }) => off)
  return stand ?? { ...pointOf(boss), weapon, off: Infinity }
}

// Round him to one side, a moment with the weapon up, and into the cut. That arm covers its own side only
function* cut(act: Act, { weapon, ...stand }: Stand, hold: number): Script {
  const { boss, hero, show } = act
  const { side, strike, end } = weapon
  yield* raise(act, weapon, stand, 0.24, hold)
  const aim = towards(boss, hero)
  yield 0.1
  const step = clamp(distance(boss, hero) - CUT.near, 0.1, 1.1)
  yield* act.tween(boss, pointOf(act.ray(boss, aim, step, boss.radius)), 0.08, 'in')
  play(act, strike, 0.1)
  roll(act, end, -0.16)
  sweep(act, weapon)
  yield 0.05
  const off = act.heroOff(aim) * side
  const isMet = distance(boss, hero) < 0.8 || (off > CUT.swept[0] && off < CUT.swept[1])
  const to = cellsTo(boss.facing, end)
  show.burst(sparks(9, [40, 120], 55), act.ray(boss, towards(ORIGIN, to), lengthOf(to)), 8)
  show.kick((aim.x - aim.y) * 2, aim.x + aim.y)
  if (isMet && act.reaches(CUT.reach)) {
    if (act.harm(CUT.harm, 'light')) show.burst('blood', hero, 22)
    show.play('slash')
    yield
    show.freeze(0.05)
  } else show.play('slash')
  yield 0.15
}

// Up and across the room, his body bent back, then thrown forward; his shadow is already where the axe will be
function* fly(act: Act, to: Landing): Script {
  const { boss } = act
  const { up, hang, down, hop } = LEAP
  const from = pointOf(boss)
  const side = clamp(pixelsFrom(from, to.spot).x / 30, -1, 1)
  const shade = act.lay(
    act.picture('shade', 44, 22, (px, pen) => {
      pen.globalAlpha = 0.5
      px.ellipse(22, 11, 22, 11, INK).ellipse(22, 11, 18, 9, INK)
    }),
    { ...from, z: 1, holder: boss.monster }
  )
  boss.shade = 0
  let ghosts = 0
  yield* act.phase(up + hang + down, (share) => {
    const time = share * (up + hang + down)
    const rise = Math.min(1, time / up)
    const fall = Math.max(0, time - up - hang) / down
    const slid = Math.min(1, time / 0.2)
    const lift = hop * (rise < 1 ? Math.sin((Math.PI / 2) * rise) : 1 - fall ** 2)
    Object.assign(boss, partWay(from, to, share), { lift })
    const scale = 1 - 0.45 * Math.sin(Math.PI * share)
    Object.assign(shade, partWay(from, to.spot, slid), { scale })
    lean(act, side * mix(-0.35, 0.45, share ** 1.6), 40)
    boss.poseAt('attack', fall > 0.7 ? 8 : fall > 0.25 ? 7 : mix(8.4, 5, rise))
    if (fall > 0.2 + ghosts * 0.25 && ghosts++ < 3) act.leaveGhost(boss, 0.35, 0.12)
  })
  shade.remove()
  Object.assign(boss, { lift: 0, shade: 1 })
}

// The floor splits, its edges heave up, and three pieces fly
function breakFloor(act: Act, at: Point, facing: number, angle: number) {
  tear(act, at, angle, SPLITS)
  LIPS.forEach((lip, i) => {
    const place = along(at, cellsTo(facing, lip), 1)
    heaveUp(act, place, 9 + (i % 3), { life: 4.5, isMirrored: i % 2 > 0 })
  })
  flingShards(act, at, angle, 1, 2.4, [12, 9, 15])
  for (const far of [0, 0.5, 1, 1.5]) {
    const spot = along(at, stepAt(angle), far)
    strew(act, spray(act, 10, [40, 200], 55, spot), spot, 3)
  }
}

// A step back while the axe goes up, then down on the place where he stands, or walks to. It bites deep, and he needs a while to draw it
function* leap(act: Act): Script {
  const { boss, hero, show } = act
  // Back and to the side he will land on, so that he never flies up in front of him, but not out of his reach
  const [ahead, beside] = [towards(boss, hero), towards(hero, landingFor(act, hero))]
  const back = clamp(LEAP.most - distance(boss, hero), 0.2, LEAP.back)
  const behind = along(boss, towards(ahead, beside), back)
  show.play('roar')
  yield* raise(act, FALLING, behind, LEAP.wind, LEAP.hold)
  const lead = act.aheadOf(Infinity, LEAP.lead)
  // As far as he can leap towards that, or the last open floor before it
  let far = Math.min(LEAP.most, distance(boss, lead))
  while (far > 0 && !act.isOpen(upTo(boss, lead, far))) far -= 0.1
  const landing = landingFor(act, upTo(boss, lead, far))
  const { spot } = landing
  const aim = towards(landing, spot)
  prepareTear(act, spot, angleAlong(aim), SPLITS)
  boss.facing = landing.facing
  boss.poseAt('attack', 9)
  yield LEAP.crouch
  strew(act, groundGrit(act, 10, [15, 70], 60, boss), boss, 2)
  yield* fly(act, landing)
  play(act, [8, 10], 0.08)
  roll(act, CHOP.end, -0.26)
  sweep(act, FALLING)
  breakFloor(act, spot, landing.facing, angleAlong(aim))
  show.play('boom')
  strikeGround(act, spot, 5, 0.16, 1.5)
  const isHit = act.hits(spot, LEAP.radius) || act.hits(boss, 0.35)
  if (isHit && act.reaches(2.7) && act.harm(LEAP.harm, 'heavy')) {
    show.burst('blood', hero, 20)
    act.throwHero(aim, 0.9, { hop: 8 })
  }
  yield
  show.freeze(0.09)
  yield LEAP.stuck
  strew(act, groundGrit(act, 10, [15, 85], 90, spot), spot, 2)
}

// Berserker's footwork: near the hero a cut from one side and one from the other, then, or from across the room, a leap on him
export const FOOTWORK: Blow = {
  name: 'footwork',
  reach: 4.5,
  rest: 0.35,
  *run(act) {
    const { boss, hero } = act
    const memo = act.memo(() => ({ isPair: false }))
    // The sword first, but where he finds a better place for the axe, that
    const first = nearest([standFor(act, SWORD), standFor(act, AXE)], ({ off }) => off)
    const canCut = distance(boss, hero) < CUT.far && first !== undefined && first.off < ODD
    memo.isPair = !memo.isPair && canCut
    let last = FALLING
    if (memo.isPair && first) {
      // Slow, then fast with the other weapon
      last = first.weapon
      yield* cut(act, first, 0.3)
      const second = standFor(act, otherThan(last))
      if (distance(boss, hero) < 3 && second.off < ODD) {
        last = second.weapon
        yield* cut(act, second, 0.14)
      }
    } else yield* leap(act)
    // The arms come back to where they hang
    boss.face(hero)
    play(act, last === SWORD ? [6, 7] : [10, 11], 0.2)
    yield* act.tween(boss, { turn: 0, aside: 0 }, 0.2)
  },
}

import { sparks, trailIn } from '../../art/bursts'
import {
  along,
  angleOf,
  directionOf,
  distance,
  farAlong,
  mirrorOf,
  nearest,
  offset,
  onFloor,
  ORIGIN,
  pointOf,
  towards,
  toWorld,
  type Point,
} from '../../iso'
import type { Act, Blow, Script } from '../../rules/act'
import { pastArmour } from '../../rules/combat'
import { canStand, hasClearWay } from '../../world/grid'
import { groundKey, strew } from '../debris'
import { swungAt } from '../trails'
import { CENSER_ROUND, endAt, IRON, pose, type CenserPicture } from './pole'
import { dust, shatter, shatterPictures } from './shatter'
import { smear, smearPictures } from './smear'

// He comes on for so many seconds; cells a second, how near he wants to be for the censer, and to the place he needs for the hammer
const COMES = { least: 0.1, most: 0.32, speed: 3, near: 1.6, there: 0.6 }
// How near him he ever steps, in cells
const NEAR = 0.95
// Seconds, cells, and radians he leans back; ahead: so far before one who walks he aims, follows: cells a second until it is up, short: from further off it falls short
const FALL = {
  harm: 1.1,
  raise: 0.18,
  hold: 0.33,
  each: 0.033,
  stuck: 0.36,
  wrench: 0.12,
  rest: 0.08,
  back: 0.2,
  ahead: 1.4,
  follows: 4.5,
  short: 1.1,
  haft: 0.7,
  radius: 0.45,
  reach: 2.75,
}
// steps: cells he takes before the blow and in it, tip: how far the coals fly in the end, wide: how far beside that way they still get him
const LUNGE = {
  harm: 0.85,
  hold: 0.36,
  stride: 0.12,
  each: 0.05,
  spent: 0.315,
  rest: 0.135,
  ahead: 0.8,
  steps: [0.9, 1.3],
  coals: 0.3,
  tip: 1.7,
  wide: 0.35,
  reach: 2.95,
} as const
// The pictures of his walk in which he strides out
const STRIDES = [2, 6]
// Pixels up from the coals to the haft, where the floor is lit from, and how much nearer and lower he has it as he walks
const COALS = { up: 24, nearer: 0.76, lower: 10 }

interface Fall {
  facing: number
  // The ways he is drawn from as he raises it and as it lands, and how far he is turned then, so that it comes down to the floor
  raised: number
  struck: number
  lean: number
  // Where that is seen, in pixels from his foot
  hole: Point
  // How near the eye the air behind it is
  z: number
}
interface Lunge {
  facing: number
  // The way he is drawn from as he draws it back, then the pictures of the blow and the ways he is drawn from in them
  drawn: number
  pictures: readonly CenserPicture[]
  seen: readonly number[]
  z: number
}

// The way he is drawn from turned round left to right
const turnOver = (seen: number) => seen ^ 8

// None straight up or down the screen, where he would hide it himself
const FALLS: readonly Fall[] = [
  { facing: 0, raised: 0, struck: 0, lean: -0.12, hole: { x: -27, y: 8 }, z: -1 },
  { facing: 6, raised: 7, struck: 12, lean: -0.2, hole: { x: -33, y: -14 }, z: -12 },
  { facing: 7, raised: 7, struck: 11, lean: -0.2, hole: { x: -38, y: 1 }, z: -1 },
].flatMap((fall) => [
  fall,
  {
    ...fall,
    facing: mirrorOf(fall.facing),
    raised: turnOver(fall.raised),
    struck: turnOver(fall.struck),
    lean: -fall.lean,
    hole: { x: -fall.hole.x, y: fall.hole.y },
  },
])
const LEFT: readonly Lunge[] = [
  { facing: 0, drawn: 1, pictures: [4, 3, 4, 4], seen: [1, 0, 0, 10], z: 17 },
  { facing: 6, drawn: 13, pictures: [4, 3, 4, 4], seen: [13, 12, 12, 6], z: -12 },
  { facing: 7, drawn: 1, pictures: [4, 3, 4, 4], seen: [1, 0, 0, 7], z: 2 },
]
const LUNGES: readonly Lunge[] = [
  { facing: 1, drawn: 1, pictures: [3, 4, 3, 4], seen: [1, 1, 0, 0], z: 24 },
  { facing: 5, drawn: 5, pictures: [3, 4, 3, 4], seen: [5, 5, 4, 4], z: -12 },
  ...LEFT,
  ...LEFT.map((lunge) => ({
    ...lunge,
    facing: mirrorOf(lunge.facing),
    drawn: turnOver(lunge.drawn),
    seen: lunge.seen.map(turnOver),
  })),
]

// One step, but never into him
function stepOn({ boss, hero }: Act, way: Point, cells: number) {
  const to = along(boss, way, cells)
  const left = distance(to, hero)
  if (left > NEAR || left > distance(boss, hero)) boss.stepTo(to)
}

// A weapon this heavy never slides off him for nothing: what his armour turns still costs him half; tells whether it got through
function strike(act: Act, share: number, cells: number, hop: number) {
  const { boss, hero, random, fight } = act
  act.show.play('slash')
  // By his armour alone, for Shield turns all of it or nothing
  const isWhole = random.chance(pastArmour(fight.run))
  if (!act.harm(isWhole ? share : share / 2, 'heavy')) return false
  const way = towards(boss, hero)
  // Off the spot at once, so that the still moment shows what hit him
  act.moveHero(along(hero, way, 0.5))
  act.throwHero(way, cells, { speed: 9, hop })
  return true
}

// The nearest place he fits in from where the hammer comes down there
function placeFor(act: Act, aim: Point) {
  const { boss, walk } = act
  const line = towards(boss, aim)
  const places = FALLS.map((fall) => {
    const off = toWorld(fall.hole)
    return { fall, off, ...offset(off, aim) }
  })
  const isFree = ({ off, ...at }: (typeof places)[number]) =>
    farAlong(ORIGIN, off, line) > 0 &&
    canStand(walk, at, boss.radius) &&
    hasClearWay(walk, boss, at, boss.radius)
  return nearest(places.filter(isFree), (place) => distance(boss, place))
}

// Up over his head, drawn back and quite still, then all of it onto the spot; it stays in the stone, and that is his chance
function* bringDown(act: Act, { facing, raised, struck, lean, hole, z }: Fall): Script {
  const { boss, show } = act
  const back = -Math.sign(lean) * FALL.back
  const ironIn = (picture: number) => endAt(swungAt(IRON, picture), raised)
  const held = ironIn(2)
  // From where he has drawn it back to, down into the floor
  const way = [{ x: held.x - back * held.y, y: held.y }, ironIn(3), ironIn(4), hole]
  const air = smearPictures(act, 'steel', facing, way)
  const spot = onFloor(boss, hole)
  const angle = angleOf(boss, spot)
  act.prepare(...air, ...shatterPictures(act, spot, String(facing), angle))
  act.leaveGhost(boss, 0.35, 0.12, { z: -1 })
  pose(boss, 'attack', 1, raised)
  yield* act.phase(FALL.raise, (share) => {
    if (share > 0.5) pose(boss, 'attack', 2, raised)
    // Until it is up he follows him; from then on the spot is chosen
    const [under, aim] = [onFloor(boss, hole), act.aheadOf(Infinity, FALL.ahead)]
    stepOn(act, towards(under, aim), Math.min(distance(under, aim), FALL.follows * act.dt))
  })
  // Further back in four jerks
  yield* act.phase(FALL.hold, (share) => {
    boss.turn = back * (0.4 + 0.15 * Math.min(4, Math.ceil(share * 5.3)))
  })
  show.play('slash')
  boss.turn = 0
  smear(act, air, FALL.each, z)
  for (const picture of [3, 4]) {
    pose(boss, 'attack', picture, raised)
    yield FALL.each
  }
  pose(boss, 'attack', 5, struck)
  boss.turn = lean
  const at = onFloor(boss, hole)
  // All of the haft strikes, for one who stands too near
  const isUnder = act.hitsLine(along(boss, towards(boss, at), FALL.haft), at, FALL.radius)
  if (isUnder && act.reaches(FALL.reach)) strike(act, FALL.harm, 0.6, 6)
  shatter(act, at, String(facing), angle)
  yield FALL.stuck
  // Wrenched out of the stone
  pose(boss, 'attack', 6, struck)
  yield* act.phase(FALL.wrench, (share) => {
    boss.turn = lean * (1 - share)
  })
  strew(act, dust(groundKey(act, at), 12), at, 3)
  pose(boss, 'attack', 7, raised)
  yield FALL.rest
}

// The censer drawn back and blown bright, a stride, and then it comes round after him; its coals burn where it ends
function* comeRound(act: Act, way: Point, { facing, drawn, pictures, seen, z }: Lunge): Script {
  const { boss, show } = act
  const held = endAt(CENSER_ROUND[2], drawn)
  const swing = pictures.map((picture, i) => {
    const facingThen = seen[i] ?? drawn
    return { picture, seen: facingThen, at: endAt(CENSER_ROUND[picture], facingThen) }
  })
  const air = smearPictures(act, 'fire', facing, [held, ...swing.map(({ at }) => at)])
  act.prepare(...air)
  const glow = act.glow('glow', { isLit: false, layer: 'spark', z, holder: boss.monster })
  const lamp = act.lamp({ ...pointOf(boss), radius: 2.6, power: 0 })
  const carry = ({ x, y }: Point, power: number) => {
    const looks = { aside: x, height: -y, alpha: power * 0.9, scale: 0.35 + 0.35 * power }
    Object.assign(glow, { ...pointOf(boss), ...looks })
    Object.assign(lamp, onFloor(boss, { x, y: y + COALS.up }), { power })
  }
  const smoulder = () => show.burst(trailIn(act.dt, 'fireTrail'), lamp, COALS.up)
  // Leans him that way on the screen, by small steps
  const lean = (share: number) => {
    boss.turn = Math.round((way.x - way.y) * share * 2.5) / 25
  }
  pose(boss, 'attack2', 2, drawn)
  yield* act.phase(LUNGE.hold, (share) => {
    carry(held, Math.min(1, 0.1 + share * 1.6))
    smoulder()
    lean(-Math.min(1, share * 2))
  })
  const walked = { x: held.x * COALS.nearer, y: held.y + COALS.lower }
  const [before, during] = LUNGE.steps
  for (const picture of STRIDES) {
    pose(boss, 'walk', picture, drawn)
    yield* act.phase(LUNGE.stride / STRIDES.length, () => {
      stepOn(act, way, (before * act.dt) / LUNGE.stride)
      carry(walked, 1)
      smoulder()
    })
  }
  let hasStruck = false
  const meet = (isMet: boolean) => {
    if (hasStruck || !isMet || !act.reaches(LUNGE.reach)) return
    hasStruck = true
    if (!strike(act, LUNGE.harm, 0.7, 4)) return
    show.freeze(0.08)
    show.shake(0.16, 2)
  }
  show.play('fire')
  smear(act, air, LUNGE.each, z)
  lean(1)
  const lasts = LUNGE.each * (swing.length - 1)
  for (const [i, { picture, seen: facingThen, at }] of swing.entries()) {
    pose(boss, 'attack2', picture, facingThen)
    carry(at, 1)
    if (i === swing.length - 1) break
    yield* act.phase(LUNGE.each, () => {
      stepOn(act, way, (during * act.dt) / lasts)
      carry(at, 1)
      smoulder()
      // It burns all it passes over
      meet(act.hits(lamp, LUNGE.coals))
    })
  }
  const end = along(boss, way, LUNGE.tip)
  meet(act.hitsLine(boss, end, LUNGE.wide))
  act.setAlight(end)
  show.burst(sparks(26, [50, 170], 55), end, 8)
  show.flare(end, 3.5, 0.8, 0.3)
  yield LUNGE.each
  glow.remove()
  act.putOut(lamp)
  yield* act.phase(LUNGE.spent, (share) => lean(1 - share))
  pose(boss, 'attack2', 6, swing.at(-1)?.seen ?? drawn)
  yield LUNGE.rest
}

// One for each end of his pole: the hammer onto the spot for one who stands or circles, the burning censer after one who leaves, and for a change after two hammers
export const HAMMER: Blow = {
  name: 'hammer',
  reach: 2.6,
  rest: 0.6,
  *run(act) {
    const { boss, hero } = act
    const memo = act.memo(() => ({ falls: 0 }))
    const placeNow = () => {
      const isForCenser = act.heroGoes(towards(boss, hero)) > 0.6 || memo.falls >= 2
      return isForCenser ? undefined : placeFor(act, act.aheadOf(Infinity, FALL.ahead))
    }
    // He comes on for a beat, to where he can strike from
    let place = placeNow()
    while (act.time < COMES.most) {
      const far = distance(boss, place ?? hero) - (place ? COMES.there : COMES.near)
      if (act.time > COMES.least && (far < 0 || !place)) break
      if (far > 0) boss.tread(towards(boss, place ?? hero), COMES.speed)
      else boss.face(hero)
      yield
      place = placeNow()
    }
    const isFall = place !== undefined && distance(boss, place) < FALL.short
    memo.falls = isFall ? memo.falls + 1 : 0
    if (place && isFall) yield* bringDown(act, place.fall)
    else {
      const way = towards(boss, act.aheadOf(Infinity, LUNGE.ahead))
      const lunge = LUNGES.find(({ facing }) => facing === directionOf(way))
      if (lunge) yield* comeRound(act, way, lunge)
    }
    boss.face(hero)
  },
}

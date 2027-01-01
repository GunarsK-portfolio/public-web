import { BONE, SMOKE } from '../../art/palette'
import {
  along,
  angleAt,
  angleOf,
  cellsTo,
  DEGREE,
  depthTo,
  eighthsTo,
  mix,
  nearest,
  ORIGIN,
  pixelsTo,
  placeRound,
  pointOf,
  seenAs,
  stepIn,
  towards,
  TURN,
  turnTo,
  wayOf,
  wrap,
} from '../../iso'
import type { Act, Blow, Script } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import { throwGround } from '../debris'
import { airPicture, swungAt, type Swung } from '../trails'

// Seconds: it turns its back, the tail draws up beside it, comes round, trails after, and it turns to him again
const TIMES = { turns: 0.25, draws: 0.5, whips: 0.13, trails: 0.22, returns: 0.22 }
// The pictures of the sheet: up to where the tail is drawn up, and where it has come round
const DRAWN = 5
const ROUND = 7
// Next to a common blow, and cells he is thrown
const HARM = 0.65
const THROWS = 1.3
// Cells beside the tail that it still finds him, and from the middle of the body to its root
const WIDE = 0.3
const ROOT = 1.2
// Pictures of its way between two looks whether it meets him
const LOOKS_EVERY = 0.1

// Its tip in each picture: degrees round to its right from straight behind it, cells from the middle of the body, and pixels up
const TIPS: readonly Swung[] = [
  [40, 4.2, 6],
  [40, 4.2, 6],
  [42, 4, 10],
  [49, 3.2, 12],
  [55, 2.9, 10],
  [56, 3.6, 12],
  [5, 5.2, 6],
  [-10, 5.4, 10],
  [-10, 5.2, 10],
  [15, 5.4, 10],
]
// Where on its way round he should be, in radians
const MIDDLE = 18 * DEGREE

// So much of it from the tip inwards moves the air, in these colours
const SHADES = [
  { most: 0.4, colour: SMOKE[1] },
  { most: 0.2, colour: BONE[0] },
  { most: 0.06, colour: BONE[1] },
]
const PARTS = 24

// A share of the tail in that picture, from its root to its tip, for one who faces that way
const placeAt = (picture: number, share = 1) => {
  const [round, far, up] = swungAt(TIPS, picture)
  // Straight behind is half a turn from where it looks, and its right is on the other side from there
  return placeRound(TURN / 2 - round * DEGREE, mix(ROOT, far, share), mix(24, up, share))
}
// On the floor under that
const spotAt = (boss: Actor, picture: number, share?: number) =>
  along(boss, cellsTo(boss.facing, placeAt(picture, share)), 1)

// How far round to its right from straight behind it he is, for each way it can face; from 8 on its picture is turned round, and the tail with it
function roundOf({ boss, hero }: Act, facing: number) {
  const round = turnTo(angleOf(boss, hero), angleAt(seenAs(facing)) + TURN / 2)
  return facing > 7 ? -round : round
}

// One with its back to him, so that the tail comes round through where he is, and not from the same side again
function facingFor(act: Act, wasMirrored: boolean) {
  const { shuns } = act.boss.monster.rules
  const all = Array.from({ length: 16 }, (_, facing) => facing).filter((one) => one % 8 !== shuns)
  const off = (facing: number) =>
    Math.abs(roundOf(act, facing) - MIDDLE) + (facing > 7 === wasMirrored ? 0.2 : 0)
  return nearest(all, off) ?? 0
}

// Round on its feet to that direction, the shorter way
function* turnBody(act: Act, to: number, seconds: number): Script {
  const { boss } = act
  const from = boss.direction
  const steps = eighthsTo(from, to)
  yield* act.phase(seconds, (share) => {
    const now = wrap(from + Math.round(steps * share), 8)
    boss.direction = boss.monster.directionFor(wayOf(now))
    boss.pose('walk', share)
  })
}

// The air it comes through, up to that picture; the end of it once it is late
function sweepPicture(act: Act, to: number, isLate = false) {
  const { facing } = act.boss
  const strips = SHADES.map(({ most, colour }) => {
    const places = Array.from({ length: PARTS + 1 }, (_, i) => {
      const share = i / PARTS
      const picture = mix(isLate ? mix(DRAWN, to, 0.55) : DRAWN, to, share)
      const pixel = (part: number) => pixelsTo(facing, placeAt(picture, part))
      return [pixel(1), pixel(1 - most * share ** 0.7)] as const
    })
    return { colour, places }
  })
  return airPicture(act, `sweep-${facing}-${to}${isLate ? '-late' : ''}`, strips)
}

// Once round with it: dust flies, and he is swept off his feet
function* whip(act: Act): Script {
  const { boss, hero, show } = act
  const trail = act.put('speck', {
    ...pointOf(boss),
    layer: 'body',
    alpha: 0.8,
    isVisible: false,
    holder: boss.monster,
    // Up the screen from it, where its body hides it
    z: depthTo(boss, spotAt(boss, ROUND)) < 0 ? -2 : 2,
  })
  let looked = DRAWN
  let dusty = DRAWN
  let isMet = false
  const goBy = (picture: number) => {
    const [root, tip] = [spotAt(boss, picture, 0), spotAt(boss, picture)]
    if (isMet || !act.hitsLine(root, tip, WIDE) || !act.reaches(6)) return
    isMet = true
    act.harm(HARM, 'heavy')
    // Along with it, and off
    const sweep = towards(spotAt(boss, picture - 0.2), tip)
    act.throwHero(towards(ORIGIN, along(towards(boss, hero), sweep, 1)), THROWS, { hop: 14 })
    show.freeze(0.06)
  }
  show.play('slash')
  yield* act.phase(TIMES.whips, (share) => {
    const now = mix(DRAWN, ROUND, share)
    // As close together and as much dust however fast the pictures come
    for (; looked < now; looked += LOOKS_EVERY) goBy(looked)
    goBy(now)
    for (; dusty < now; dusty += 0.25) {
      const tip = spotAt(boss, dusty)
      throwGround(act, tip, 12, [20, 100], 40, 2)
    }
    const picture = Math.round(now)
    boss.poseAt('tail', picture)
    if (picture > DRAWN) Object.assign(trail, sweepPicture(act, picture), { isVisible: true })
  })
  Object.assign(trail, sweepPicture(act, ROUND, true), { age: 0, life: 0.12, fade: 0.08 })
  show.shake(0.16, 2)
}

// The tail: it turns its back on him and lashes round. One gets out of its way on the side it comes to last, or close in
export const TAIL: Blow = {
  name: 'tail',
  reach: 3.8,
  rest: 1.5,
  *run(act) {
    const { boss, hero } = act
    const memo = act.memo(() => ({ wasMirrored: false }))
    const facing = facingFor(act, memo.wasMirrored)
    memo.wasMirrored = facing > 7
    yield* turnBody(act, seenAs(facing), TIMES.turns)
    boss.facing = facing
    act.prepare(
      ...[ROUND - 1, ROUND].map((to) => sweepPicture(act, to).art),
      sweepPicture(act, ROUND, true).art
    )
    yield* act.phase(TIMES.draws, (share) => boss.poseAt('tail', stepIn(share, DRAWN + 1)))
    yield* whip(act)
    yield* act.phase(TIMES.trails, (share) => boss.poseAt('tail', ROUND + stepIn(share, 3)))
    boss.facing = seenAs(facing)
    yield* turnBody(act, boss.monster.directionFor(towards(boss, hero)), TIMES.returns)
  },
}

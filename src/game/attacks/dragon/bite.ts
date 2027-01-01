import { BANE, BONE, STEEL } from '../../art/palette'
import { originIn } from '../../art/pictures'
import { along, distance, pointOf, stepIn, towards, upTo, wayOf, type Point } from '../../iso'
import type { Act, Blow, Script } from '../../rules/act'
import { wayTowards } from '../../world/grid'
import { throwGround } from '../debris'
import { band, bent } from '../trails'
import { baneSparks, jawsAt, kindle } from './head'

// Seconds: its head goes up, until when it turns after him, comes down, stays there, and is back
const TIMES = { rears: 0.5, aims: 0.32, strikes: 0.11, stays: 0.13, returns: 0.24 }
// Cells: how far ahead the jaws close, how far beside them they still find him, and how far they throw him
const FAR = 3.1
const WIDE = 0.45
const THROWS = 0.8
// Cells it draws back from there, those a second it goes for that, and those it lunges at most
const DRAWS = 0.45
const STEPS = 3
const LUNGES = 1.4
// Pixels up as it springs there, for each cell it goes after the first half
const SPRINGS = 9

// The ways of its fangs through the air as they close, in pixels from where they meet: from, over and to
const FANGS: readonly (readonly [Point, Point, Point])[] = [
  [
    { x: -16, y: -26 },
    { x: -15, y: -8 },
    { x: -6, y: 3 },
  ],
  [
    { x: -7, y: -31 },
    { x: -4, y: -12 },
    { x: 0, y: 5 },
  ],
  [
    { x: 6, y: -28 },
    { x: 9, y: -10 },
    { x: 6, y: 3 },
  ],
]
const AROUND = { w: 40, h: 44, x: 20, y: 34 }
const fangPicture = (act: Act) =>
  act.pictureIn('fangs', AROUND, (px) => {
    for (const fang of FANGS)
      for (const [colour, wide] of [
        [BONE[0], 1.4],
        [STEEL[3], 0.7],
      ] as const)
        band(px, bent(...fang), [0, 1], colour, (share) => [-wide * share, wide * share])
  })

// Its head goes up and comes down on him: the jaws close where he stood as it stopped turning after him
export function* bite(act: Act): Script {
  const { boss, hero } = act
  let spot = pointOf(hero)
  // From where the jaws of the picture it shows would close on that spot, and so many cells further off
  const standFor = (off = 0): Point => along(spot, wayOf(boss.direction), -FAR - off)
  boss.face(hero)
  const to = upTo(boss, standFor(DRAWS), STEPS * TIMES.rears)
  const { far } = wayTowards(act.walk, boss, to, boss.radius)
  const high = SPRINGS * Math.max(0, far - 0.5)
  let picture = 0
  const light = kindle(act, (age) => ({
    ...jawsAt(boss, 'bite', picture),
    scale: Math.min(0.55, 0.1 + age),
  }))
  yield* act.phase(TIMES.rears, (share) => {
    if (share * TIMES.rears < TIMES.aims) {
      boss.face(hero)
      spot = pointOf(hero)
    }
    boss.stepTo(upTo(boss, standFor(DRAWS), STEPS * act.dt))
    boss.lift = high * Math.sin(Math.PI * share)
    // It holds still for a moment before it comes down
    picture = Math.min(3, stepIn(share, 5))
    boss.poseAt('bite', picture)
  })
  act.prepare(fangPicture(act))

  const lunge = boss.stride(
    towards(boss, standFor()),
    Math.min(LUNGES, distance(boss, standFor())),
    'in'
  )
  act.leaveGhost(boss, 0.35, 0.16, { z: -4 })
  yield* act.phase(TIMES.strikes, (share) => {
    lunge(share)
    picture = 4 + stepIn(share, 3)
    boss.poseAt('bite', picture)
  })
  light.remove()
  close(act, along(boss, wayOf(boss.direction), FAR))
  yield TIMES.stays
  yield* act.phase(TIMES.returns, (share) => boss.poseAt('bite', 7 + stepIn(share, 3)))
  boss.face(hero)
}

// The jaws are shut: on him, or on the floor
function close(act: Act, at: Point) {
  const { boss, hero, show } = act
  const { x, y } = jawsAt(boss, 'bite', 6)
  show.play('slash')
  show.shake(0.14, 2)
  act.put(fangPicture(act), {
    ...pointOf(boss),
    aside: x,
    height: -y,
    layer: 'spark',
    origin: originIn(AROUND),
    isLit: false,
    // The way its head came down
    isMirrored: x < 0,
    life: 0.13,
    fade: 0.09,
  })
  show.burst(baneSparks(BANE.slice(2), 9, [30, 120], 30), at, 16)
  throwGround(act, at, 10, [30, 110], 50, 3)
  if (!act.hits(at, WIDE) || !act.reaches(FAR + 1)) return
  if (act.harm(1, 'heavy')) show.burst('blood', hero, 22)
  act.throwHero(towards(boss, hero), THROWS, { speed: 9, hop: 8 })
  show.freeze(0.07)
}

// The bite: one steps aside while its head is up, or runs in under its neck
export const BITE: Blow = { name: 'bite', reach: 3.8, rest: 1.1, run: bite }

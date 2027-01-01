import {
  along,
  clamp,
  distance,
  nearest,
  partWay,
  pointOf,
  wayOf,
  waysRound,
  type Point,
} from '../../iso'
import { EASES, type Act, type Script } from '../../rules/act'
import type { Fight } from '../../rules/fight'
import type { Monster } from '../../rules/monster'
import { canStand, hasClearWay } from '../../world/grid'
import { stirDust, throwGround } from '../debris'

// How a dragon gets about in the air

// Beats of its wings a second, and how far through one they strike down
const BEATS = 1.2
const STRIKES = 0.35
// Around it, where they blow up dust
const RING = waysRound(10)

// A place to stand, and the way it looks there
interface Stand extends Point {
  direction: number
}

// The nearest place it can fly to that has him straight ahead, so many cells off
export function standBefore({ hero, overhead, walk }: Fight, boss: Monster, far: number) {
  const all = Array.from({ length: 8 }, (_, direction): Stand => ({
    ...along(hero, wayOf(direction), -far),
    direction,
  }))
  const isGood = (at: Stand) =>
    at.direction !== boss.rules.shuns &&
    canStand(walk, at, boss.radius) &&
    hasClearWay(overhead, boss, at, boss.radius * 0.9) &&
    hasClearWay(overhead, at, hero, 0)
  return nearest(all.filter(isGood), (at) => distance(at, boss))
}

const blowDust = (act: Act, far: number, count: number) => {
  for (const way of RING) stirDust(act, along(act.boss, way, far), count, [30, 100])
}

// Up, over to there and down in so many seconds, its wings beating all the while; rises, lands: the seconds of the first and the last of these, and pixels it is up between them
export function* flyTo(
  act: Act,
  to: Stand,
  seconds: number,
  { rises, lands, high }: { rises: number; lands: number; high: number }
): Script {
  const { boss, show } = act
  const from = pointOf(boss)
  boss.direction = to.direction
  let beats = 0
  yield* act.phase(seconds, (share) => {
    const time = share * seconds
    const left = seconds - time
    boss.lift = high * EASES.inOut(clamp(Math.min(time / rises, left / lands), 0, 1))
    Object.assign(boss, partWay(from, to, EASES.inOut(share)))
    const beat = time * BEATS
    boss.pose('fly', beat % 1)
    if (beat < beats + STRIKES) return
    beats++
    show.play('slash')
    blowDust(act, 1.4, boss.lift < 20 ? 3 : 1)
  })
  // All its weight at once
  show.play('boom')
  show.shake(0.3, 3)
  blowDust(act, 1.3, 5)
  for (const ring of RING) {
    const at = along(boss, ring, 1.1)
    throwGround(act, at, 2, [40, 140], 60, 2)
  }
}

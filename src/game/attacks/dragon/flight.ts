import { CELL_HIGH, distance, stepIn } from '../../iso'
import type { Special } from '../../rules/act'
import { bite } from './bite'
import { flyTo, standBefore } from './wings'

// Seconds it crouches, goes up and comes down; cells a second between the two
const CROUCHES = 0.22
const FLIES = { rises: 0.45, lands: 0.4, high: 1.8 * CELL_HIGH }
const SPEED = 6
// Cells from him it lands, and those from which it flies at all
const SHORT = 3.2
const LEAST = 6.5

// The flight: over the furniture to right before him, and at once its jaws
export const FLIGHT: Special = {
  name: 'flight',
  isFor: (fight, boss) =>
    distance(boss, fight.hero) > LEAST && standBefore(fight, boss, SHORT) !== undefined,
  *run(act) {
    const { boss, hero, fight, show } = act
    boss.face(hero)
    show.play('roar')
    yield* act.phase(CROUCHES, (share) => boss.poseAt('roar', stepIn(share, 3)))
    const to = standBefore(fight, boss.monster, SHORT)
    if (to)
      yield* flyTo(act, to, FLIES.lands + Math.max(FLIES.rises, distance(boss, to) / SPEED), FLIES)
    yield* bite(act)
  },
}

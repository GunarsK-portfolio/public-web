import { centreOf, type Point } from '../iso'
import type { Run } from '../run'
import type { Level, LevelObject } from '../world/level'
import type { BurstKind, Show } from './fight'
import { SEAL_LEVEL } from './levels'
import type { Monster } from './monster'

// Seconds from the level that breaks the seal until it does, and from the keeper's fall until the hoard is there
const BREAKS_AFTER = 2.6
const OPENS_AFTER = 1.4

export const hoardOf = ({ objects }: Level) => objects.find(({ content }) => content === 'contact')

// The seal, and the hoard its keeper guards
export class Lair {
  // Whether the keeper can be drawn; until then the seal holds
  isReady = false
  private breaksIn = BREAKS_AFTER

  constructor(
    private readonly level: Level,
    readonly keeper: Monster | undefined,
    private readonly show: Show,
    private readonly isSeen: (point: Point) => boolean
  ) {}

  // Tells whether the way in opened just now
  update(dt: number, run: Run): boolean {
    const { keeper, show } = this
    const hoard = hoardOf(this.level)
    if (hoard?.hidden && keeper && !keeper.isAlive && keeper.time >= OPENS_AFTER) {
      this.turn(hoard, false, 'level')
      show.play('win')
    }
    if (run.isSealOpen || run.level < SEAL_LEVEL) return false
    this.breaksIn -= dt
    if (this.breaksIn > 0 || !this.isReady) return false
    this.breakSeal(run)
    return true
  }

  private breakSeal(run: Run) {
    run.isSealOpen = true
    for (const object of this.level.objects)
      if (object.kind === 'seal') this.turn(object, true, 'ember')
    this.show.play('door')
  }

  // Takes an object away or brings it, with sparks where he sees it
  private turn(object: LevelObject, isHidden: boolean, burst: BurstKind) {
    object.hidden = isHidden
    if (this.isSeen(object)) this.show.burst(burst, centreOf(object), 12)
    this.show.change()
  }
}

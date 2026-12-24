import type { BurstKind } from '../art/bursts'
import { centreOf, type Point } from '../iso'
import type { Run } from '../run'
import { cellIndexAt, type Level, type LevelObject } from '../world/level'
import type { Show } from './fight'
import { SEAL_LEVEL } from './levels'
import type { Monster } from './monster'

// Seconds from the level that breaks the seal until it does, and from the keeper's fall until the hoard is there
const BREAKS_AFTER = 2.6
const OPENS_AFTER = 1.4

export const hoardOf = ({ objects }: Level) => objects.find(({ content }) => content === 'contact')

// The seal, and the hoard its keeper guards
export class Lair {
  private breaksIn = BREAKS_AFTER

  constructor(
    private readonly level: Level,
    readonly keeper: Monster | undefined,
    private readonly show: Show,
    private readonly isSeen: (point: Point) => boolean,
    private readonly isFree: (cell: Point) => boolean,
    // Whether the keeper can be drawn; until then the seal holds
    private readonly isReady: (keeper: Monster) => boolean
  ) {}

  // Tells whether a cell opened or closed just now
  update(dt: number, run: Run): boolean {
    const { keeper, level, show } = this
    const hoard = hoardOf(level)
    const isWon = keeper && !keeper.isAlive && keeper.time >= OPENS_AFTER
    // Its cell closes with it, and nobody could leave a closed one
    if (hoard?.hidden && isWon && this.isFree(hoard)) {
      level.blocked[cellIndexAt(level, hoard)] = 1
      this.turn(hoard, false, 'level')
      show.change()
      show.play('win')
      return true
    }
    if (run.isSealOpen || run.level < SEAL_LEVEL) return false
    this.breaksIn -= dt
    if (this.breaksIn > 0 || (keeper && !this.isReady(keeper))) return false
    this.breakSeal(run)
    return true
  }

  private breakSeal(run: Run) {
    run.isSealOpen = true
    for (const object of this.level.objects)
      if (object.kind === 'seal') this.turn(object, true, 'ember')
    this.show.change()
    this.show.play('door')
  }

  // Takes an object away or brings it, with sparks where he sees it
  private turn(object: LevelObject, isHidden: boolean, burst: BurstKind) {
    object.hidden = isHidden
    if (this.isSeen(object)) this.show.burst(burst, centreOf(object), 12)
  }
}

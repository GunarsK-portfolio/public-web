import { Game, type Types } from 'phaser'
import type { Pace } from '../rules/pace'

// Phaser draws on every tick of the screen; this one only when a picture is due
export class PacedGame extends Game {
  // Pictures so far
  drawn = 0

  constructor(
    config: Types.Core.GameConfig,
    private readonly pace: Pace,
    private readonly isLively: () => boolean
  ) {
    super(config)
  }

  override step(time: number, delta: number) {
    const covered = this.pace.next(delta, this.isLively())
    if (covered !== null) this.draw(time, covered)
  }

  // At once: a canvas is blank after its size changes
  redraw() {
    if (this.isRunning) this.draw(performance.now(), 0)
  }

  private draw(time: number, covered: number) {
    this.drawn++
    super.step(time, covered)
  }
}

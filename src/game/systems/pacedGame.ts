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

  // Nothing is due behind a dialog, so the loop sleeps
  override pause() {
    super.pause()
    this.loop.sleep()
  }

  override resume() {
    super.resume()
    // Or the first picture would cover the whole pause
    this.loop.resetDelta()
    this.loop.wake()
  }

  // Phaser destroys the game in its next step
  override destroy(removeCanvas: boolean) {
    super.destroy(removeCanvas)
    if (this.isPaused) this.loop.wake()
  }

  // At once, paused or not: a canvas is blank after its size changes
  redraw() {
    if (!this.isRunning) return
    const { isPaused } = this
    this.isPaused = false
    this.draw(performance.now(), 0)
    this.isPaused = isPaused
  }

  private draw(time: number, covered: number) {
    this.drawn++
    super.step(time, covered)
  }
}

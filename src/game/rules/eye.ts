import type { Point } from '../iso'

// The share of its way left after a 60th of a second
const LAG = 0.86
// The lag in whole pixels changes only this far from it, so one near a half never flickers
const GRIP = 0.75

// One axis of the picture, in whole pixels
class Axis {
  private target: number | undefined
  // From the target to where the eye is, and as drawn
  private lag = 0
  private drawnLag = 0

  // Target and lag are rounded apart: the hero's own place on the screen never shivers as he walks
  get at() {
    return Math.round(this.target ?? 0) + this.drawnLag
  }

  get isSettled() {
    return this.lag === 0 && this.drawnLag === 0
  }

  follow(target: number, left: number) {
    const from = this.target ?? target
    const lag = (this.lag + from - target) * left
    const isThere = from === target && Math.abs(lag) < 0.5
    const way = Math.sign(target + lag - from - this.lag)
    this.lag = isThere ? 0 : lag

    const drawn = Math.abs(this.lag - this.drawnLag) > GRIP ? Math.round(this.lag) : this.drawnLag
    const step = Math.round(target) + drawn - this.at
    // Rounding may point against the eye's way: it waits then, or the world would twitch back
    this.drawnLag = step * way >= 0 ? drawn : this.at - Math.round(target)
    this.target = target
  }
}

// Where the camera looks: it eases after the hero, as fast on every screen
export class Eye {
  private readonly across = new Axis()
  private readonly down = new Axis()

  get x() {
    return this.across.at
  }

  get y() {
    return this.down.at
  }

  get isSettled() {
    return this.across.isSettled && this.down.isSettled
  }

  follow({ x, y }: Point, dt: number) {
    const left = LAG ** (dt * 60)
    this.across.follow(x, left)
    this.down.follow(y, left)
  }
}

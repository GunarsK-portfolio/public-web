// Pictures a second while something moves
const LIVELY = 60

// When to draw. A screen may tick 240 times a second; the crypt needs 60 while the hero moves and a few for its torches
export class Pace {
  private waited = 0
  private wasLively = true

  // calm: pictures a second while nothing moves
  constructor(private readonly calm: number) {}

  // On every tick of the screen: the milliseconds the next picture covers when it is due, else null
  next(delta: number, isLively: boolean): number | null {
    // Time spent waiting is no time spent walking
    this.waited = isLively && !this.wasLively ? delta : this.waited + delta
    this.wasLively = isLively
    const due = 1000 / (isLively ? LIVELY : this.calm)
    // Every so many whole ticks, so pictures come evenly on a screen that is no multiple of 60
    if (this.waited + 0.8 * delta <= due) return null
    const { waited } = this
    this.waited = 0
    return waited
  }
}

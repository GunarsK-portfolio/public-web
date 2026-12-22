import { describe, expect, it } from 'vitest'
import { Pace } from './pace'

const CALM = 12

// Which of a second's ticks draw, on a screen of that rate
const drawnIn = (pace: Pace, rate: number, isLively: boolean) =>
  Array.from({ length: rate }, () => pace.next(1000 / rate, isLively)).flatMap((ms, tick) =>
    ms === null ? [] : [{ tick, ms }]
  )

describe('Pace', () => {
  it.each([
    [30, 30],
    [60, 60],
    [75, 75],
    [90, 90],
    [120, 60],
    [144, 72],
    [165, 82],
    [240, 60],
  ])('draws evenly on a screen of %i ticks: %i pictures a second', (rate, pictures) => {
    const drawn = drawnIn(new Pace(CALM), rate, true)
    expect(drawn).toHaveLength(pictures)
    const gaps = new Set(drawn.slice(1).map(({ tick }, i) => tick - (drawn[i]?.tick ?? 0)))
    expect(gaps.size).toBe(1)
  })

  it.each([60, 144, 240])('draws about 12 while nothing moves on a screen of %i', (rate) => {
    const { length } = drawnIn(new Pace(CALM), rate, false)
    expect(length).toBeGreaterThanOrEqual(11)
    expect(length).toBeLessThanOrEqual(13)
  })

  it('covers all the time that passes', () => {
    const drawn = drawnIn(new Pace(CALM), 240, true)
    expect(drawn.reduce((sum, { ms }) => sum + ms, 0)).toBeCloseTo(1000)
  })

  it('wakes on the next tick, without a leap for the time it waited', () => {
    const pace = new Pace(CALM)
    drawnIn(pace, 60, false)
    pace.next(1000 / 60, false)
    pace.next(1000 / 60, false)
    expect(pace.next(1000 / 60, true)).toBeCloseTo(1000 / 60)
  })
})

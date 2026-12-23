import { describe, expect, it } from 'vitest'
import { startRun } from '../../__tests__/run'
import { createRandom } from '../world/rng'
import { roll, written, type Dice } from './dice'

const ROLLS = 4000
const FIREBALL: Dice = { count: 8, sides: 6 }
const SWORD: Dice = { count: 1, sides: 10, plus: 3 }

function rolled(dice: Dice, times?: number) {
  const random = createRandom(1)
  const rolls = Array.from({ length: ROLLS }, () => roll(random, dice, times))
  return {
    least: Math.min(...rolls),
    most: Math.max(...rolls),
    average: rolls.reduce((sum, one) => sum + one, 0) / ROLLS,
  }
}

describe('roll', () => {
  it('stays within its dice and meets their average', () => {
    const { least, most, average } = rolled(FIREBALL)
    expect(least).toBeGreaterThanOrEqual(8)
    expect(most).toBeLessThanOrEqual(48)
    expect(average).toBeCloseTo(28, 0)
  })

  it('adds what is added once, however often the dice are thrown', () => {
    expect(rolled(SWORD)).toMatchObject({ least: 4, most: 13 })
    expect(rolled(SWORD, 2)).toMatchObject({ least: 5, most: 23 })
  })

  it('gives the same damage for the same seed', () => {
    const damage = (seed: number) => {
      const { random } = startRun('wizard', seed)
      return Array.from({ length: 20 }, () => roll(random, SWORD))
    }
    expect(damage(7)).toEqual(damage(7))
    expect(damage(8)).not.toEqual(damage(7))
  })
})

describe('written', () => {
  it('has the dice as the SRD does', () => {
    expect(written(FIREBALL)).toBe('8d6')
    expect(written(SWORD)).toBe('1d10 + 3')
    expect(written(SWORD, 2)).toBe('2d10 + 3')
  })
})

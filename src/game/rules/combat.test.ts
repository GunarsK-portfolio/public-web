import { beforeEach, describe, expect, it } from 'vitest'
import { startRun } from '../../__tests__/run'
import type { Run } from '../run'
import type { HeroClass } from '../types'
import { createRandom } from '../world/rng'
import { harmTo, heal, hitChance, hurtHero, wound } from './combat'

const ROLLS = 4000

let run: Run

const start = (cls: HeroClass) => (run = startRun(cls))
beforeEach(() => {
  start('wizard')
})

// The share of blows that take something, each at a fresh hero
const shareHit = () =>
  Array.from({ length: ROLLS }, () => {
    run.health = 1000
    return hurtHero(run, 5)
  }).filter(Boolean).length / ROLLS

describe('hurtHero', () => {
  it('hits the wizard three times in four, and the fighter in his mail more seldom', () => {
    expect(shareHit()).toBeCloseTo(0.75, 1)
    start('fighter')
    expect(hitChance(run)).toBeCloseTo(0.575)
    expect(shareHit()).toBeCloseTo(0.575, 1)
  })

  it('hits half as often while Shield lasts', () => {
    run.until.shield = 6
    expect(shareHit()).toBeCloseTo(0.375, 1)
    run.time = 6
    expect(hitChance(run)).toBe(0.75)
  })

  it('takes a third less while Action Surge lasts, and never nothing', () => {
    start('fighter')
    run.until.surge = 6
    const taken = (damage: number) =>
      new Set(Array.from({ length: 50 }, () => hurtHero(run, damage)).filter(Boolean))
    expect([...taken(9)]).toEqual([6])
    expect([...taken(1)]).toEqual([1])
  })

  it('never misses with what is sure, though Action Surge still takes its third off', () => {
    start('fighter')
    Object.assign(run.until, { shield: 6, surge: 6 })
    run.health = 1000
    expect(new Set(Array.from({ length: 50 }, () => hurtHero(run, 3, 'sure')))).toEqual(
      new Set([2])
    )
  })

  it('leaves no less than nothing', () => {
    for (let blow = 0; blow < 20; blow++) hurtHero(run, 9)
    expect(run.health).toBe(0)
  })
})

describe('heal', () => {
  it('fills the globe no further than his level holds', () => {
    run.health = 5
    heal(run, 8)
    expect(run.health).toBe(13)
    heal(run, 100)
    expect(run.health).toBe(26)
  })
})

describe('harmTo', () => {
  it('halves for one that resists it, and never to nothing', () => {
    expect([9, 8, 1].map((damage) => harmTo('dragon', damage, 'fire'))).toEqual([5, 4, 1])
    expect(harmTo('dragon', 9, 'force')).toBe(9)
    expect(harmTo('monolith', 9, 'fire')).toBe(9)
  })
})

describe('wound', () => {
  const random = createRandom(1)
  const zombie = () => ({ kind: 'zombie' as const, health: 28, hasRisen: false })

  it('hurts, then kills', () => {
    const rat = { kind: 'rat' as const, health: 9, hasRisen: false }
    expect(wound(random, rat, 4, 'blow')).toBe('hurt')
    expect(wound(random, rat, 9, 'blow')).toBe('dead')
    expect(rat.health).toBe(0)
  })

  it('lets a burned zombie up half the time', () => {
    const fates = Array.from({ length: ROLLS }, () => wound(random, zombie(), 30, 'fire'))
    expect(fates.filter((fate) => fate === 'down').length / ROLLS).toBeCloseTo(0.5, 1)
  })
})

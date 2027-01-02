import { describe, expect, it } from 'vitest'
import { map } from '../../__tests__/map'
import { startRun } from '../../__tests__/run'
import { distance, type Point } from '../iso'
import type { Run } from '../run'
import { canStand, hasClearWay } from '../world/grid'
import type { Spawn } from '../world/level'
import { HERO_CLASSES } from './classes'
import { HERO_RADIUS } from './hero'
import { chestOf, dropsOf, Loot, type DropKind, type LootKind } from './loot'
import { Monster } from './monster'

// How often each kind comes in many tries, as a share of them
function sharesOf(run: Run, draw: () => DropKind[]) {
  const TRIES = 4000
  const all = Array.from({ length: TRIES }, draw)
  const share = (kind: LootKind) => all.filter((drops) => drops.includes(kind)).length / TRIES
  return {
    potion: share('potion'),
    scroll: share('scroll'),
    least: Math.min(...all.map((d) => d.length)),
  }
}

const from = (run: Run, spawn: Partial<Spawn>) => {
  const monster = new Monster({ kind: 'skel', x: 1, y: 1, ...spawn }, run.random)
  return sharesOf(run, () => dropsOf(run, monster, []))
}

describe('what a monster leaves', () => {
  it('is a potion one time in four, sooner for a hero without one, and seldom a scroll', () => {
    const run = startRun()
    expect(from(run, {}).potion).toBeCloseTo(0.25, 1)
    expect(from(run, {}).scroll).toBeCloseTo(0.05, 1)
    run.potions = 0
    expect(from(run, {}).potion).toBeCloseTo(0.55, 1)
  })

  it('is always something from a champion and the mimic', () => {
    for (const cls of HERO_CLASSES) {
      expect(from(startRun(cls), { champion: 'nda' }).least).toBe(1)
      expect(from(startRun(cls), { kind: 'mimic' }).least).toBe(1)
    }
    expect(from(startRun('wizard'), { kind: 'mimic' }).scroll).toBe(1)
  })

  it('is no scroll for the fighter, and neither from the one that keeps the lair', () => {
    const run = startRun('fighter')
    expect(from(run, { champion: 'nda' }).scroll).toBe(0)
    expect(sharesOf(run, () => chestOf(run))).toEqual({ potion: 1, scroll: 0, least: 1 })
    expect(from(startRun(), { kind: 'monolith', isFinal: true })).toMatchObject({
      potion: 0,
      scroll: 0,
    })
  })

  it('is one of both from a chest for the wizard', () => {
    const run = startRun()
    const { potion, scroll, least } = sharesOf(run, () => chestOf(run))
    expect(potion).toBeCloseTo(0.5, 1)
    expect(potion + scroll).toBe(1)
    expect(least).toBe(1)
  })
})

describe('Loot', () => {
  const { walk } = map('.......', '..###..', '..#.#..', '..###..', '.......')

  it('lands where the hero can stand over it and get to it', () => {
    const loot = new Loot(walk)
    const below: Point = { x: 3.5, y: 4.5 }
    // On the wall over that spot, with a walled-in cell just as near
    loot.drop(['potion', 'scroll'], { x: 3.5, y: 3.4 }, below)
    expect(loot.drops).toHaveLength(2)
    for (const drop of loot.drops) {
      expect(canStand(walk, drop, HERO_RADIUS)).toBe(true)
      expect(hasClearWay(walk, below, drop, HERO_RADIUS)).toBe(true)
      expect(distance(drop, below)).toBeLessThan(1.5)
    }

    const nowhere = new Loot(() => false)
    nowhere.drop(['potion'], { x: 3.5, y: 3.4 }, below)
    expect(nowhere.drops[0]).toMatchObject(below)
  })

  it('leaps up, falls and lies still', () => {
    const loot = new Loot(walk)
    loot.drop(['potion'], { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 })
    const [drop] = loot.drops
    expect(drop?.height).toBe(18)
    loot.update(0.2, undefined, startRun())
    expect(drop?.height).toBeGreaterThan(18)
    loot.update(0.5, undefined, startRun())
    expect(drop?.height).toBe(0)
  })

  it('goes into the bag of the hero who walks over it, a moment after it fell', () => {
    const run = startRun()
    const loot = new Loot(walk)
    const at = { x: 0.5, y: 0.5 }
    loot.drop(['scroll'], at, at)
    expect(loot.update(0.3, at, run)).toHaveLength(0)
    expect(loot.update(0.3, { x: 1.5, y: 0.5 }, run)).toHaveLength(0)
    expect(loot.update(0.3, at, run)).toHaveLength(1)
    expect(run.scrolls).toBe(1)
    expect(loot.drops).toHaveLength(0)
  })

  it('stays on the floor when he holds four potions', () => {
    const run = startRun()
    run.potions = 3
    const loot = new Loot(walk)
    const at = { x: 0.5, y: 0.5 }
    loot.drop(['potion', 'potion'], at, at)
    loot.update(1, undefined, run)
    expect(loot.drops).toHaveLength(2)
    expect(loot.update(0.1, at, run)).toHaveLength(1)
    expect(run.potions).toBe(4)
    expect(loot.update(0.1, at, run)).toHaveLength(0)
    expect(loot.drops).toHaveLength(1)
  })
})

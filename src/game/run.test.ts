import { describe, expect, it } from 'vitest'
import { startRun } from '../__tests__/run'
import { createRun, drink, lasts, limitsOf, REFILL, rollSetting } from './run'
import type { LevelObject } from './world/level'
import { SETTING_IDS, type SettingId } from './world/settings'

const SHRINE: LevelObject = { kind: 'shrine', x: 1, y: 1 }
const OTHER: LevelObject = { kind: 'shrine', x: 9, y: 9 }

describe('createRun', () => {
  it('starts at level 1 with full globes and two potions', () => {
    const run = startRun('fighter')
    expect(run).toMatchObject({ level: 1, experience: 0, potions: 2, ...limitsOf(run) })
  })

  it('keeps nothing of the run it is made from but the choice', () => {
    const old = startRun()
    Object.assign(old, { level: 4, experience: 3000, time: 90, scrolls: 1 })
    old.rests.set('firebolt', { from: 90, until: 91 })
    old.until.shield = 95
    const run = createRun({ ...old, seed: 2 })
    expect(run).toMatchObject({ seed: 2, level: 1, experience: 0, time: 0, scrolls: 0 })
    expect(run.rests.size).toBe(0)
    expect(lasts(run, 'shield')).toBe(false)
  })
})

describe('rollSetting', () => {
  it('rolls every place in time, and never one twice running', () => {
    const rolled: SettingId[] = []
    for (let i = 0; i < 500; i++) rolled.push(rollSetting(rolled.at(-1)))
    expect(rolled.filter((id, i) => id === rolled[i - 1])).toEqual([])
    expect(new Set(rolled)).toEqual(new Set(SETTING_IDS))
  })

  it('may roll any of them on a first visit', () => {
    const rolled = Array.from({ length: 500 }, () => rollSetting())
    expect(new Set(rolled)).toEqual(new Set(SETTING_IDS))
  })
})

describe('drink', () => {
  it('fills both globes, then the pot is empty for a while', () => {
    const run = startRun('fighter')
    const full = limitsOf(run)
    Object.assign(run, { health: 3, resource: 0 })
    expect(drink(run, SHRINE)).toBe(true)
    expect(run).toMatchObject(full)

    Object.assign(run, { health: 3, time: REFILL - 1 })
    expect(drink(run, SHRINE)).toBe(false)
    expect(run.health).toBe(3)

    run.time = REFILL
    expect(drink(run, SHRINE)).toBe(true)
    expect(run.health).toBe(full.health)
  })

  it('fills them to what his level holds', () => {
    const run = startRun()
    run.level = 5
    drink(run, SHRINE)
    expect(run).toMatchObject(limitsOf(run))
  })

  it('empties each pot on its own', () => {
    const run = startRun()
    expect(drink(run, SHRINE)).toBe(true)
    expect(drink(run, OTHER)).toBe(true)
    expect(drink(run, SHRINE)).toBe(false)
  })
})

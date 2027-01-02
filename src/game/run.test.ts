import { describe, expect, it } from 'vitest'
import { startRun } from '../__tests__/run'
import { MOST_POTIONS } from './rules/loot'
import { metWith } from './rules/monsters'
import { createRun, lasts, limitsOf, placesOf, rollSetting, startSetting } from './run'
import { BOSS_KINDS } from './world/bosses'
import { SETTING_IDS, type SettingId } from './world/settings'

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

describe('a run in front of a boss', () => {
  it('starts at level 5 with its experience, full globes, four potions and the lair open', () => {
    const run = createRun({ cls: 'fighter', seed: 1, setting: 'castle', boss: 'check' })
    expect(run).toMatchObject({ level: 5, experience: 6500, health: 78, resource: 40 })
    expect(run).toMatchObject({ potions: MOST_POTIONS, isSealOpen: true })
  })

  it('knows the places that have it and who stands there, an escort with its leader', () => {
    expect(placesOf('check')).toEqual(['castle'])
    expect(placesOf('opinion')).toEqual(placesOf('reviewer'))
    expect(new Set(metWith('opinion'))).toEqual(new Set(['reviewer', 'opinion']))
    expect(metWith('creep')).toEqual(['creep'])
    expect(BOSS_KINDS.filter((boss) => !placesOf(boss).length)).toEqual([])
  })

  it.each([
    // A test run rolls nothing
    ['creep', true, undefined, ['crypt']],
    ['angel', true, 'crypt', ['castle']],
    ['angel', true, 'forest', ['forest']],
    ['conflict', false, 'swamp', ['swamp']],
    ['conflict', false, 'moon', ['castle', 'mines', 'forest', 'swamp']],
    ['check', false, undefined, ['castle']],
    [undefined, true, 'swamp', ['swamp']],
    [undefined, true, 'moon', ['crypt']],
    [undefined, true, undefined, ['crypt']],
    [undefined, false, 'castle', SETTING_IDS.filter((id) => id !== 'castle')],
  ] as const)(
    'of %s, in a test %s, asked for in %s starts in %s',
    (boss, isTest, asked, places) => {
      const starts = Array.from({ length: 200 }, () =>
        startSetting({ boss, isTest, asked, last: 'castle' })
      )
      expect(new Set(starts)).toEqual(new Set(places))
    }
  )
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

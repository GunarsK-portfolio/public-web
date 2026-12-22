import { describe, expect, it } from 'vitest'
import { createRun, drink } from './run'
import type { LevelObject } from './world/level'

const SHRINE: LevelObject = { kind: 'shrine', x: 1, y: 1 }
const OTHER: LevelObject = { kind: 'shrine', x: 9, y: 9 }

describe('drink', () => {
  it('fills both globes, then the pot is empty for a minute', () => {
    const run = createRun({ cls: 'fighter', seed: 1, setting: 'crypt' })
    Object.assign(run, { health: 3, resource: 0 })
    expect(drink(run, SHRINE)).toBe(true)
    expect(run).toMatchObject({ health: 34, resource: 20 })

    Object.assign(run, { health: 3, time: 59 })
    expect(drink(run, SHRINE)).toBe(false)
    expect(run.health).toBe(3)

    run.time = 60
    expect(drink(run, SHRINE)).toBe(true)
    expect(run.health).toBe(34)
  })

  it('empties each pot on its own', () => {
    const run = createRun({ cls: 'wizard', seed: 1, setting: 'crypt' })
    expect(drink(run, SHRINE)).toBe(true)
    expect(drink(run, OTHER)).toBe(true)
    expect(drink(run, SHRINE)).toBe(false)
  })
})

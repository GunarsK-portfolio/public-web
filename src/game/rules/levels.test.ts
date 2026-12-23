import { describe, expect, it } from 'vitest'
import { startRun } from '../../__tests__/run'
import { limitsOf } from '../run'
import { gain, spanOf } from './levels'

describe('gain', () => {
  it('adds up, and fills both globes at a new level', () => {
    const run = startRun()
    Object.assign(run, { health: 3, resource: 0 })
    const needed = spanOf(2).levelStart
    expect(gain(run, needed - 1)).toBe(false)
    expect(run).toMatchObject({ level: 1, health: 3 })
    expect(gain(run, 1)).toBe(true)
    expect(run).toMatchObject({ level: 2, experience: needed, ...limitsOf(run) })
  })

  it('passes several levels at once, and stops at the fifth', () => {
    const run = startRun()
    expect(gain(run, spanOf(4).levelStart)).toBe(true)
    expect(run.level).toBe(4)
    expect(gain(run, 90000)).toBe(true)
    expect(run.level).toBe(5)
    expect(gain(run, 90000)).toBe(false)
    expect(run).toMatchObject({ level: 5, ...limitsOf(run) })
  })
})

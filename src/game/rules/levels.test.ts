import { describe, expect, it } from 'vitest'
import { startRun } from '../../__tests__/run'
import { limitsOf } from '../run'
import { gain, spanOf } from './levels'

describe('gain', () => {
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

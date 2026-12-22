import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Sfx } from './sfx'

const start = vi.fn()
const resume = vi.fn()
const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() })
const node = (rest: object) => ({ connect: vi.fn((next: unknown) => next), ...rest })

const created = vi.fn()
class FakeContext {
  currentTime = 0
  destination = {}
  resume = resume
  close = vi.fn()
  createGain = () => node({ gain: param() })
  createOscillator = () => node({ frequency: param(), start, stop: vi.fn() })
  constructor() {
    created()
  }
}

beforeEach(() => {
  vi.stubGlobal('AudioContext', FakeContext)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Sfx', () => {
  it('is silent until a press has unlocked it, then plays', () => {
    const sfx = new Sfx(true)
    sfx.open()
    expect(start).not.toHaveBeenCalled()

    sfx.unlock()
    sfx.unlock()
    expect(created).toHaveBeenCalledTimes(1)
    sfx.open()
    expect(start).toHaveBeenCalledTimes(4)
  })

  it('opens no audio while off, and plays once turned on', () => {
    const sfx = new Sfx(false)
    sfx.unlock()
    sfx.open()
    expect(created).not.toHaveBeenCalled()

    sfx.setOn(true)
    sfx.open()
    expect(start).toHaveBeenCalledTimes(4)

    sfx.setOn(false)
    sfx.open()
    expect(start).toHaveBeenCalledTimes(4)
  })

  it('wakes the audio a phone put to sleep, at the next sound', () => {
    const sfx = new Sfx(true)
    sfx.unlock()
    resume.mockClear()
    sfx.heal()
    expect(resume).toHaveBeenCalled()
  })

  it('stays silent on a device without sound', () => {
    vi.stubGlobal('AudioContext', undefined)
    const sfx = new Sfx(true)
    sfx.unlock()
    expect(() => sfx.open()).not.toThrow()
    expect(start).not.toHaveBeenCalled()
  })
})

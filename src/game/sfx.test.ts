import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Sfx } from './sfx'

const start = vi.fn()
const resume = vi.fn()
const param = () => ({
  value: 0,
  setValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
})
const node = (rest: object) => ({ connect: vi.fn((next: unknown) => next), ...rest })

const created = vi.fn()
const suspend = vi.fn()
let state: AudioContextState
let currentTime: number
class FakeContext {
  destination = {}
  get currentTime() {
    return currentTime
  }
  get state() {
    return state
  }
  resume = resume
  suspend = suspend
  createGain = () => node({ gain: param() })
  createOscillator = () => node({ frequency: param(), start, stop: vi.fn() })
  sampleRate = 100
  createBuffer = (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
  createBufferSource = () => node({ start, stop: vi.fn() })
  createBiquadFilter = () => node({ frequency: param() })
  constructor() {
    created()
  }
}

beforeEach(() => {
  state = 'running'
  currentTime = 0
  vi.stubGlobal('AudioContext', FakeContext)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Sfx', () => {
  it('is silent until a press has unlocked it, then plays', () => {
    const sfx = new Sfx(true)
    sfx.play('open')
    expect(start).not.toHaveBeenCalled()

    sfx.unlock()
    sfx.unlock()
    expect(created).toHaveBeenCalledTimes(1)
    sfx.play('open')
    expect(start).toHaveBeenCalled()
  })

  it('mixes tones and noise', () => {
    const sfx = new Sfx(true)
    sfx.unlock()
    sfx.play('hit')
    expect(start).toHaveBeenCalledTimes(2)
  })

  it('plays one sound for all of its kind that begin together, and again a moment later', () => {
    const sfx = new Sfx(true)
    sfx.unlock()
    sfx.play('tink')
    sfx.play('tink')
    expect(start).toHaveBeenCalledTimes(1)

    sfx.play('hurt')
    expect(start).toHaveBeenCalledTimes(2)
    currentTime = 0.05
    sfx.play('tink')
    expect(start).toHaveBeenCalledTimes(3)
  })

  it('opens no audio while off, plays once turned on, and lets the device sleep when off again', () => {
    const sfx = new Sfx(false)
    sfx.unlock()
    sfx.play('open')
    expect(created).not.toHaveBeenCalled()

    sfx.setOn(true)
    sfx.play('open')
    expect(start).toHaveBeenCalled()

    start.mockClear()
    expect(suspend).not.toHaveBeenCalled()
    sfx.setOn(false)
    expect(suspend).toHaveBeenCalled()
    currentTime = 1
    sfx.play('open')
    expect(start).not.toHaveBeenCalled()
  })

  it('wakes the audio a phone put to sleep, and plays nothing until it is awake', () => {
    const sfx = new Sfx(true)
    sfx.unlock()
    resume.mockClear()
    state = 'suspended'
    sfx.play('heal')
    expect(resume).toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()

    state = 'running'
    sfx.play('heal')
    expect(start).toHaveBeenCalled()
  })

  it('stays silent on a device without sound', () => {
    vi.stubGlobal('AudioContext', undefined)
    const sfx = new Sfx(true)
    sfx.unlock()
    expect(() => sfx.play('open')).not.toThrow()
    expect(start).not.toHaveBeenCalled()
  })
})

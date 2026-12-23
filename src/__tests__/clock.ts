import { afterEach, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'

// Each test of the block or file moves the clock itself
export const useFakeClock = () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })
}

// Lets so much time pass, and the page show what came of it
export const after = async (ms: number) => {
  vi.advanceTimersByTime(ms)
  await nextTick()
}

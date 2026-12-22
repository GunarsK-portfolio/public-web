import { afterEach, beforeEach, vi } from 'vitest'

// Each test of the block or file moves the clock itself
export const useFakeClock = () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })
}

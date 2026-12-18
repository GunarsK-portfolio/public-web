import { describe, it, expect, vi, afterEach } from 'vitest'
import { useToast } from './useToast'

const { toasts, dismiss, success, error } = useToast()

afterEach(() => {
  toasts.value.forEach((toast) => dismiss(toast.id))
  vi.useRealTimers()
})

describe('useToast', () => {
  it('does not repeat a text already showing', () => {
    error('Failed to send')
    error('Failed to send')
    expect(toasts.value).toHaveLength(1)
  })

  it('hides a success after a while and keeps an error', () => {
    vi.useFakeTimers()
    success('Sent')
    error('Failed to send')
    vi.advanceTimersByTime(5000)
    expect(toasts.value.map((toast) => toast.text)).toEqual(['Failed to send'])
  })
})

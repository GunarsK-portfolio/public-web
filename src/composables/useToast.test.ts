import { describe, it, expect, vi, afterEach } from 'vitest'
import { useToast } from './useToast'

const { toasts, dismiss, success, error } = useToast()

afterEach(() => {
  toasts.value.forEach((toast) => dismiss(toast.id))
  vi.useRealTimers()
})

describe('useToast', () => {
  it('replaces a text already showing, so it is announced again', () => {
    error('Failed to send')
    const first = toasts.value[0]?.id
    error('Failed to send')
    expect(toasts.value).toHaveLength(1)
    expect(toasts.value[0]?.id).not.toBe(first)
  })

  it('hides a success after a while and keeps an error', () => {
    vi.useFakeTimers()
    success('Sent')
    error('Failed to send')
    vi.advanceTimersByTime(5000)
    expect(toasts.value.map((toast) => toast.text)).toEqual(['Failed to send'])
  })
})

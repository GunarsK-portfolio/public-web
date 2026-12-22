import { describe, it, expect, vi, afterEach } from 'vitest'
import { useToast } from './useToast'

const { toasts, dismiss, success, info, error } = useToast()
const texts = () => toasts.value.map((toast) => toast.text)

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

  it('hides a success and a plain word after a while and keeps an error', () => {
    vi.useFakeTimers()
    success('Sent')
    vi.advanceTimersByTime(5000)
    expect(texts()).toEqual([])

    error('Failed to send')
    info('The seal holds')
    vi.advanceTimersByTime(5000)
    expect(texts()).toEqual(['Failed to send'])
  })

  it('shows one passing text at a time', () => {
    success('Fresh coffee')
    info('The pot is empty')
    expect(texts()).toEqual(['The pot is empty'])
  })

  it('drops an error with the success that makes it untrue', () => {
    error('Failed to send')
    success('Sent')
    expect(texts()).toEqual(['Sent'])
  })
})

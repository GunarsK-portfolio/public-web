import { describe, it, expect, vi } from 'vitest'
import { AxiosError } from 'axios'
import { useFakeClock } from '../__tests__/clock'
import { httpError } from '../__tests__/http'
import { createApiData, useApiData, useApiItem } from './useApiData'

const replace = vi.fn().mockResolvedValue(undefined)

const page = {
  name: 'ProjectDetail',
  path: '/projects/a%20b',
  params: { slug: 'a b' },
  query: { a: '1' },
  hash: '#top',
}
const useRoute = vi.fn(() => page)

vi.mock('vue-router', () => ({
  useRouter: () => ({ replace }),
  useRoute: () => useRoute(),
}))

describe('createApiData', () => {
  useFakeClock()

  it('tries an unreachable API four times over about 7 seconds, then shows one failure', async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValue(new AxiosError('Network Error', AxiosError.ERR_NETWORK))
    const state = createApiData(fetcher)

    const done = state.load()
    await vi.advanceTimersByTimeAsync(6999)
    expect(fetcher).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(1)
    await done

    expect(fetcher).toHaveBeenCalledTimes(4)
    expect(state.error.value).toBe('Unable to connect to the server.')
    expect(state.loading.value).toBe(false)
  })

  it('retries a gateway failure and keeps the data once it answers', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(httpError(503)).mockResolvedValue(['a'])
    const state = createApiData(fetcher)

    const done = state.load()
    await vi.runAllTimersAsync()
    await done
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(state.data.value).toEqual(['a'])
    expect(state.error.value).toBe('')
  })

  it("shows the API's own error text without retrying", async () => {
    const fetcher = vi.fn().mockRejectedValue(httpError(500, { error: 'database unavailable' }))
    const state = createApiData(fetcher)

    await state.load()
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(state.error.value).toBe('database unavailable')
  })

  it('falls back when the body has no error text', async () => {
    const state = createApiData(vi.fn().mockRejectedValue(httpError(429, 'Too Many Requests')))
    await state.load()
    expect(state.error.value).toBe('An unexpected error occurred.')
  })

  it('joins a load already running', async () => {
    const fetcher = vi.fn().mockResolvedValue(1)
    const state = createApiData(fetcher)

    await Promise.all([state.load(), state.load()])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('lets a page that joined the load route its failure when the first page has left', async () => {
    const fetcher = vi.fn().mockRejectedValue(httpError(403))
    const state = createApiData(fetcher)
    const left = vi.fn(() => false as const)
    const open = vi.fn(() => Promise.resolve(true))

    void state.load(left)
    await state.load(open)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(open).toHaveBeenCalled()
    expect(state.error.value).toBe('')
  })
})

describe('useApiItem', () => {
  it("fetches the item the route's param names and opens the 404 page when it is missing", async () => {
    const fetchItem = vi.fn().mockRejectedValue(httpError(404))
    const state = useApiItem('slug', fetchItem)
    await state.load()

    expect(fetchItem).toHaveBeenCalledWith('a b')
    expect(replace).toHaveBeenCalledWith(expect.objectContaining({ name: 'NotFound' }))
  })
})

describe('useApiData', () => {
  it('opens the 404 page at the same URL for a missing item', async () => {
    const state = useApiData(vi.fn().mockRejectedValue(httpError(404)), { item: true })
    await state.load()

    expect(replace).toHaveBeenCalledWith({
      name: 'NotFound',
      params: { pathMatch: ['projects', 'a b'] },
      query: { a: '1' },
      hash: '#top',
    })
    expect(state.error.value).toBe('')
  })

  it('opens the 404 page for an id the API cannot read', async () => {
    const state = useApiData(vi.fn().mockRejectedValue(httpError(400)), { item: true })
    await state.load()
    expect(replace).toHaveBeenCalledWith(expect.objectContaining({ name: 'NotFound' }))
  })

  it('shows a 404 on a list in place, since the API is gone or empty', async () => {
    const state = useApiData(
      vi.fn().mockRejectedValue(httpError(404, { error: 'project not found' }))
    )
    await state.load()
    expect(replace).not.toHaveBeenCalled()
    expect(state.error.value).toBe('project not found')
  })

  it('opens the forbidden page on a 403, keeping the spinner until it does', async () => {
    const fetcher = vi.fn().mockRejectedValue(httpError(403))
    const state = useApiData(fetcher)
    await state.load()
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith({ name: 'Forbidden' })
    expect(state.loading.value).toBe(true)
  })

  it('shows a 403 in place in the game, whose run another page would end', async () => {
    useRoute.mockReturnValueOnce({ ...page, name: 'Play' })
    const state = useApiData(vi.fn().mockRejectedValue(httpError(403, { error: 'forbidden' })))
    await state.load()
    expect(replace).not.toHaveBeenCalled()
    expect(state.loading.value).toBe(false)
    expect(state.error.value).toBe('forbidden')
  })

  it('shows the failure in place when the other page cannot open', async () => {
    replace.mockRejectedValueOnce(new Error('Failed to fetch dynamically imported module'))
    const state = useApiData(vi.fn().mockRejectedValue(httpError(403, { error: 'forbidden' })))
    await state.load()
    expect(state.loading.value).toBe(false)
    expect(state.error.value).toBe('forbidden')
  })
})

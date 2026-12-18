import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '.'

// Runs a call past the mock's delay
const settle = async <T>(call: Promise<T>) => {
  await vi.runAllTimersAsync()
  return call
}

describe('mockApi', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['getProjectById', 'project not found'],
    ['getMiniatureThemeById', 'miniature theme not found'],
    ['getMiniatureById', 'miniature project not found'],
  ] as const)('%s fails an unknown id with a 404, as public-api does', async (method, error) => {
    const failure = expect(mockApi[method]('999')).rejects.toMatchObject({
      isAxiosError: true,
      response: { status: 404, data: { error } },
    })
    await vi.runAllTimersAsync()
    await failure
  })

  it('fails an id that is not a number with a 400, as public-api does', async () => {
    const failure = expect(mockApi.getProjectById('abc')).rejects.toMatchObject({
      response: { status: 400, data: { error: 'invalid id' } },
    })
    await vi.runAllTimersAsync()
    await failure
  })

  it('gives a theme its miniatures', async () => {
    const theme = await settle(mockApi.getMiniatureThemeById('1'))

    expect(theme.miniatures?.map((m) => m.name)).toEqual([
      'Kaladin Stormblessed',
      'Shallan Davar',
      'Dalinar Kholin',
    ])
  })

  it('gives a miniature its theme', async () => {
    const miniature = await settle(mockApi.getMiniatureById('1'))

    expect(miniature.theme?.name).toBe('Stormlight Archive')
  })
})

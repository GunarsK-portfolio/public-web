import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { httpError } from '../__tests__/http'
import { api } from '../services'
import { usePortfolioContent } from './usePortfolioContent'

const replace = vi.fn().mockResolvedValue(undefined)

vi.mock('vue-router', () => ({
  useRouter: () => ({ replace }),
  useRoute: () => ({ path: '/', query: {}, hash: '' }),
}))

vi.mock('../services', () => ({
  api: {
    getProfile: vi.fn(),
    getExperience: vi.fn(),
    getCertifications: vi.fn(),
    getSkills: vi.fn(),
    getProjects: vi.fn(),
  },
}))

describe('usePortfolioContent', () => {
  it('fetches each part once, for every page that uses it', async () => {
    vi.mocked(api.getProjects).mockResolvedValue([])

    usePortfolioContent('projects')
    usePortfolioContent('projects')
    await flushPromises()
    const { projects } = usePortfolioContent('projects')

    expect(api.getProjects).toHaveBeenCalledTimes(1)
    expect(projects.data.value).toEqual([])
    expect(api.getProfile).not.toHaveBeenCalled()
  })

  it('fetches a failed part again on the next use', async () => {
    vi.mocked(api.getSkills).mockRejectedValueOnce(new Error('down')).mockResolvedValue([])

    const { skills } = usePortfolioContent('skills')
    await flushPromises()
    expect(skills.error.value).not.toBe('')

    usePortfolioContent('skills')
    await flushPromises()
    expect(api.getSkills).toHaveBeenCalledTimes(2)
    expect(skills.data.value).toEqual([])
  })

  it('opens the forbidden page on a 403, as every other read does', async () => {
    vi.mocked(api.getProfile).mockRejectedValue(httpError(403))

    const { profile } = usePortfolioContent('profile')
    await flushPromises()
    expect(replace).toHaveBeenCalledWith({ name: 'Forbidden' })
    expect(profile.error.value).toBe('')
  })
})

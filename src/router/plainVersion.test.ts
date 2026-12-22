import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routerAt } from '../__tests__/router'
import { useGameSave } from '../composables/useGameSave'
import { openPlainVersion } from './plainVersion'

const open = (path: string, { referrer = '', type = 'navigate' } = {}) => {
  vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer)
  vi.stubGlobal('performance', { getEntriesByType: () => [{ type }] })
  return routerAt(path, openPlainVersion)
}

const { updateSave } = useGameSave()

describe('openPlainVersion', () => {
  beforeEach(() => {
    updateSave({ plain: true })
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it.each(['', 'https://www.linkedin.com/'])(
    'opens the plain version for who chose it, coming from "%s"',
    async (referrer) => {
      const { currentRoute } = await open('/', { referrer })
      expect(currentRoute.value.name).toBe('Resume')
    }
  )

  it('leaves the site open on the game for everyone else', async () => {
    updateSave({ plain: false })
    const { currentRoute } = await open('/')
    expect(currentRoute.value.name).toBe('Play')
  })

  it('lets a link of our own through, in a new tab and in the same', async () => {
    const newTab = await open('/', { referrer: `${window.location.origin}/resume` })
    expect(newTab.currentRoute.value.name).toBe('Play')

    const sameTab = await open('/projects')
    await sameTab.push('/')
    expect(sameTab.currentRoute.value.name).toBe('Play')
  })

  it('lets a test run through', async () => {
    const { currentRoute } = await open('/?seed=1')
    expect(currentRoute.value.name).toBe('Play')
  })

  it.each(['reload', 'back_forward'])('keeps the game open after a %s', async (type) => {
    const { currentRoute } = await open('/', { type })
    expect(currentRoute.value.name).toBe('Play')
  })
})

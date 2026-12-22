import { describe, expect, it, vi } from 'vitest'

// The save is read once, when the module loads
const loadSave = async (stored: string | null) => {
  vi.mocked(localStorage.getItem).mockReturnValue(stored)
  vi.resetModules()
  const { useGameSave } = await import('./useGameSave')
  return useGameSave()
}

const EMPTY = { cls: 'wizard', plain: false }

describe('useGameSave', () => {
  it('reads what was stored', async () => {
    const { save } = await loadSave('{"cls":"fighter","plain":true}')
    expect(save.value).toEqual({ cls: 'fighter', plain: true })
  })

  it.each([null, '', '{', 'null', '[]', '"fighter"', '{"cls":"toString","plain":"yes"}'])(
    'reads %s as empty',
    async (stored) => {
      const { save } = await loadSave(stored)
      expect(save.value).toEqual(EMPTY)
    }
  )

  it("stores a change and keeps another tab's", async () => {
    const { save, updateSave } = await loadSave(null)
    vi.mocked(localStorage.getItem).mockReturnValue('{"cls":"fighter","plain":false}')
    updateSave({ plain: true })
    expect(save.value).toEqual({ cls: 'fighter', plain: true })
    expect(localStorage.setItem).toHaveBeenCalledWith('game', '{"cls":"fighter","plain":true}')
  })

  it('keeps earlier changes where nothing can be stored', async () => {
    const { save, updateSave } = await loadSave(null)
    vi.mocked(localStorage.setItem).mockImplementationOnce(() => {
      throw new Error('full')
    })
    updateSave({ cls: 'fighter' })
    updateSave({ plain: true })
    expect(save.value).toEqual({ cls: 'fighter', plain: true })
    expect(localStorage.setItem).toHaveBeenLastCalledWith('game', '{"cls":"fighter","plain":true}')
  })
})

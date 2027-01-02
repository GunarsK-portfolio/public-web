import { describe, expect, it, vi } from 'vitest'

// The save is module state, so each test loads it fresh
const loadSave = async (stored: string | null) => {
  vi.mocked(localStorage.getItem).mockReturnValue(stored)
  vi.resetModules()
  const { useGameSave } = await import('./useGameSave')
  return useGameSave()
}

const EMPTY = { cls: 'wizard', sound: true, plain: false, figures: [] }
const CHANGED = {
  cls: 'fighter',
  setting: 'swamp',
  sound: false,
  plain: true,
  figures: ['creep'],
}

describe('useGameSave', () => {
  it('reads what was stored', async () => {
    const { save } = await loadSave(JSON.stringify(CHANGED))
    expect(save.value).toEqual(CHANGED)
  })

  it.each([
    null,
    '',
    '{',
    'null',
    '[]',
    '"fighter"',
    '{"cls":"toString","setting":"moon","sound":0,"plain":"yes","figures":["rat",1]}',
    '{"figures":"creep"}',
  ])('reads %s as empty', async (stored) => {
    const { save } = await loadSave(stored)
    expect(save.value).toEqual(EMPTY)
  })

  it("stores a change and keeps another tab's", async () => {
    const { save, updateSave } = await loadSave(null)
    vi.mocked(localStorage.getItem).mockReturnValue(JSON.stringify({ ...CHANGED, plain: false }))
    updateSave({ plain: true })
    expect(save.value).toEqual(CHANGED)
    expect(localStorage.setItem).toHaveBeenCalledWith('game', JSON.stringify(CHANGED))
  })

  it('keeps each figure once, and the one another tab has won since', async () => {
    const { save, winFigure } = await loadSave(null)
    winFigure('dragon')
    vi.mocked(localStorage.getItem).mockReturnValue('{"figures":["creep"]}')
    winFigure('dragon')
    winFigure('creep')
    expect(save.value.figures).toEqual(['creep'])
    vi.mocked(localStorage.getItem).mockReturnValue('{"figures":["creep","dragon"]}')
    winFigure('dragon')
    expect(save.value.figures).toEqual(['creep', 'dragon'])
  })

  it("reads another tab's change at the next visit", async () => {
    await loadSave(null)
    vi.mocked(localStorage.getItem).mockReturnValue(JSON.stringify(CHANGED))
    const { useGameSave } = await import('./useGameSave')
    expect(useGameSave().save.value).toEqual(CHANGED)
  })

  it('keeps earlier changes where nothing can be stored', async () => {
    const { save, updateSave } = await loadSave(null)
    vi.mocked(localStorage.setItem).mockImplementationOnce(() => {
      throw new Error('full')
    })
    updateSave({ cls: 'fighter', setting: 'swamp', sound: false, figures: ['creep'] })
    updateSave({ plain: true })
    expect(save.value).toEqual(CHANGED)
    expect(localStorage.setItem).toHaveBeenLastCalledWith('game', JSON.stringify(CHANGED))
  })
})

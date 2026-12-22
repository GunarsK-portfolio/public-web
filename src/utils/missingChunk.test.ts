import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reloadForMissingChunk } from './missingChunk'

const missing = (file: string) => new Error(`Failed to fetch ${file}`)

describe('reloadForMissingChunk', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('reloads once for each missing file', () => {
    const reload = vi.fn()
    expect(reloadForMissingChunk(missing('Play-1.js'), reload)).toBe(true)
    expect(reloadForMissingChunk(missing('Play-1.js'), reload)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)

    expect(reloadForMissingChunk(missing('Play-2.js'), reload)).toBe(true)
    expect(reloadForMissingChunk(missing('Play-1.js'), reload)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('leaves the page as it is without a connection', () => {
    const reload = vi.fn()
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect(reloadForMissingChunk(missing('Play-1.js'), reload)).toBe(false)
    expect(reload).not.toHaveBeenCalled()
    onLine.mockRestore()
  })

  it('does not reload where it cannot remember that it did', () => {
    const reload = vi.fn()
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(reloadForMissingChunk(missing('Play-1.js'), reload)).toBe(false)
    expect(reload).not.toHaveBeenCalled()
    setItem.mockRestore()
  })
})

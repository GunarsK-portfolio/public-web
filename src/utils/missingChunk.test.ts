import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reloadForMissingChunk } from './missingChunk'

const missing = (file: string) =>
  Object.assign(new Event('vite:preloadError', { cancelable: true }), {
    payload: new Error(`Failed to fetch ${file}`),
  })

describe('reloadForMissingChunk', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('reloads once for each missing file', () => {
    const reload = vi.fn()
    const first = missing('Play-1.js')
    reloadForMissingChunk(first, reload)
    expect(first.defaultPrevented).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)

    const again = missing('Play-1.js')
    reloadForMissingChunk(again, reload)
    expect(again.defaultPrevented).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)

    reloadForMissingChunk(missing('Play-2.js'), reload)
    expect(reload).toHaveBeenCalledTimes(2)

    reloadForMissingChunk(missing('Play-1.js'), reload)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('leaves the page as it is without a connection', () => {
    const reload = vi.fn()
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const event = missing('Play-1.js')
    reloadForMissingChunk(event, reload)
    expect(event.defaultPrevented).toBe(false)
    expect(reload).not.toHaveBeenCalled()
    onLine.mockRestore()
  })

  it('does not reload where it cannot remember that it did', () => {
    const reload = vi.fn()
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    reloadForMissingChunk(missing('Play-1.js'), reload)
    expect(reload).not.toHaveBeenCalled()
    setItem.mockRestore()
  })
})

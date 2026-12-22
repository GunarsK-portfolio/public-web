import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { routerAt } from '../__tests__/router'
import { useGameSave } from '../composables/useGameSave'
import type { GameEvents, GameHandle, GameOptions } from '../game/types'
import { reloadForMissingChunk } from '../utils/missingChunk'
import Play from './Play.vue'

const handle = { start: vi.fn(), setClass: vi.fn(), destroy: vi.fn() }
const createGame = vi.fn<(parent: HTMLElement, options: GameOptions) => GameHandle>(() => handle)

vi.mock('../game', () => ({
  createGame: (parent: HTMLElement, options: GameOptions) => createGame(parent, options),
}))

vi.mock('../utils/missingChunk', () => ({ reloadForMissingChunk: vi.fn(() => false) }))

const { save, updateSave } = useGameSave()

const render = async (path = '/') =>
  mount(Play, { global: { plugins: [await routerAt(path)] }, attachTo: document.body })

type Wrapper = Awaited<ReturnType<typeof render>>

// The page loads the game once its card has painted
const loaded = async (): Promise<GameEvents> => {
  await vi.waitFor(() => expect(createGame).toHaveBeenCalled())
  await flushPromises()
  const options = createGame.mock.lastCall?.[1]
  if (!options) throw new Error('The game was not created')
  return options.on
}

const enterButton = (wrapper: Wrapper) => wrapper.get('button')
const plainLink = (wrapper: Wrapper) => wrapper.get('a[href="/resume"]')

beforeEach(() => {
  updateSave({ cls: 'wizard', plain: false })
})

describe('Play', () => {
  it('puts the plain version first and shows how far the game has loaded', async () => {
    const wrapper = await render()
    expect(wrapper.find('a, button, input').text()).toBe('Plain version')
    expect(enterButton(wrapper).text()).toBe('Loading')

    const on = await loaded()
    on.progress(0.4)
    await flushPromises()
    expect(enterButton(wrapper).text()).toBe('Loading 40%')
    await enterButton(wrapper).trigger('click')
    expect(handle.start).not.toHaveBeenCalled()

    on.ready()
    await flushPromises()
    expect(enterButton(wrapper).text()).toBe('Enter')
    wrapper.unmount()
  })

  it('starts the game on Enter, and only that forgets the plain version', async () => {
    const wrapper = await render()
    const on = await loaded()
    on.ready()
    await plainLink(wrapper).trigger('click')
    expect(save.value.plain).toBe(true)

    await flushPromises()
    await enterButton(wrapper).trigger('click')
    expect(handle.start).toHaveBeenCalledTimes(1)
    expect(save.value.plain).toBe(false)
    wrapper.unmount()
  })

  it('changes the hero with the choice and remembers it', async () => {
    const wrapper = await render()
    await loaded()
    await wrapper.get('input[value="fighter"]').setValue()
    expect(handle.setClass).toHaveBeenCalledWith('fighter')
    expect(save.value.cls).toBe('fighter')
    wrapper.unmount()
  })

  it('says so when the game cannot start, with the plain version as the main button', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    createGame.mockImplementationOnce(() => {
      throw new Error('Cannot create WebGL context')
    })
    const wrapper = await render()
    await vi.waitFor(() => expect(wrapper.find('[role="alert"]').exists()).toBe(true))
    expect(wrapper.find('button').exists()).toBe(false)
    expect(plainLink(wrapper).classes()).toContain('app-button--main')
    wrapper.unmount()
  })

  it('takes the game down when its art does not load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await render()
    const on = await loaded()
    on.error(new Error('The art did not load: tiles-0'))
    await flushPromises()
    expect(handle.destroy).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    wrapper.unmount()
    expect(handle.destroy).toHaveBeenCalledTimes(1)
  })

  it('hands the focus on when a failure takes away what had it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const main = document.createElement('main')
    main.id = 'main'
    document.body.append(main)
    const wrapper = await render()
    const on = await loaded()
    enterButton(wrapper).element.focus()
    on.error(new Error('The art did not load: tiles-0'))
    await flushPromises()
    expect(document.activeElement).toBe(main)
    wrapper.unmount()
    main.remove()
  })

  it('creates no game for a visitor who has left', async () => {
    const wrapper = await render()
    wrapper.unmount()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(createGame).not.toHaveBeenCalled()
  })

  it.each([7, 0])('takes seed %i and the class of a test run from the address', async (seed) => {
    const wrapper = await render(`/?seed=${seed}&class=fighter`)
    const on = await loaded()
    expect(createGame).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ seed, cls: 'fighter', test: true })
    )
    on.stats({ loadMs: 900, fps: 60 })
    await flushPromises()
    expect(wrapper.text()).toContain('900 ms, 60 fps')
    wrapper.unmount()
  })

  describe('when the engine does not load', () => {
    const wanted = vi.mocked(reloadForMissingChunk)

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.doMock('../game', () => {
        throw new Error('Failed to fetch game.js')
      })
      vi.resetModules()
    })

    it('reloads the page for it, or says so where that does not help', async () => {
      wanted.mockReturnValueOnce(true)
      const reloading = await render()
      await vi.waitFor(() => expect(wanted).toHaveBeenCalledTimes(1))
      await flushPromises()
      expect(reloading.find('[role="alert"]').exists()).toBe(false)
      reloading.unmount()

      vi.resetModules()
      const wrapper = await render()
      await vi.waitFor(() => expect(wrapper.find('[role="alert"]').exists()).toBe(true))
      wrapper.unmount()
    })

    it('leaves alone a visitor who has left', async () => {
      const wrapper = await render()
      wrapper.unmount()
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(wanted).not.toHaveBeenCalled()
      expect(console.error).not.toHaveBeenCalled()
    })
  })
})

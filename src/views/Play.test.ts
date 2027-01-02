import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ada } from '../__tests__/content'
import { addMain, press, reduceMotion } from '../__tests__/dom'
import { found } from '../__tests__/found'
import { routerAt } from '../__tests__/router'
import { VITALS } from '../__tests__/vitals'
import { useGameSave } from '../composables/useGameSave'
import { useToast } from '../composables/useToast'
import type { GameEvents, GameHandle, GameOptions } from '../game/types'
import { MOST_CHESTS } from '../game/world/level'
import { api } from '../services'
import type { Project } from '../types/api'
import { reloadForMissingChunk } from '../utils/missingChunk'
import Play from './Play.vue'

const handle = {
  start: vi.fn(),
  setClass: vi.fn(),
  setSound: vi.fn(),
  use: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  rise: vi.fn(),
  newRun: vi.fn(),
  destroy: vi.fn(),
}
const createGame = vi.fn<(parent: HTMLElement, options: GameOptions) => GameHandle>(() => handle)

// What the game was created with last
const options = () => createGame.mock.lastCall?.[1]

vi.mock('../game', () => ({
  createGame: (parent: HTMLElement, options: GameOptions) => createGame(parent, options),
}))

vi.mock('../utils/missingChunk', () => ({ reloadForMissingChunk: vi.fn(() => false) }))

vi.mock('../services', () => ({
  api: {
    getProfile: () => Promise.resolve(ada),
    getProjects: vi.fn(() => Promise.resolve([{ featured: true }, { featured: false }])),
  },
}))

// Kept as a browser keeps it, since each visit reads the save again
let stored: string | null = null
vi.mocked(localStorage.getItem).mockImplementation(() => stored)
vi.mocked(localStorage.setItem).mockImplementation((_key, value) => {
  stored = value
})

const { save, updateSave } = useGameSave()

const render = async (path = '/') =>
  mount(Play, { global: { plugins: [await routerAt(path)] }, attachTo: document.body })

type Wrapper = Awaited<ReturnType<typeof render>>

// Longer than the title card takes to paint, so what was not called by then never is
const pastPaint = () => new Promise((resolve) => setTimeout(resolve, 50))

// The page loads the game once its card has painted
const loaded = async (): Promise<GameEvents> => {
  await vi.waitFor(() => expect(createGame).toHaveBeenCalled())
  await flushPromises()
  return found(options(), 'game').on
}

const appears = (wrapper: Wrapper, selector: string) =>
  vi.waitFor(() => expect(wrapper.find(selector).exists()).toBe(true))
const goToNewRun = async (wrapper: Wrapper) => {
  await press(wrapper, 'Menu')
  await press(wrapper, 'New run')
  await appears(wrapper, '.title-card')
}

const enterButton = (wrapper: Wrapper) => wrapper.get('button')
const plainLink = (wrapper: Wrapper) => wrapper.get('a[href="/resume"]')

beforeEach(() => {
  updateSave({ cls: 'wizard', setting: undefined, sound: true, plain: false, figures: [] })
})

describe('Play', () => {
  // First: the content is shared module state, so later tests find it loaded
  it('waits for the projects, then builds a level with a chest for each featured one', async () => {
    const down = Promise.reject(new Error('down'))
    vi.mocked(api.getProjects).mockReturnValueOnce(down)
    const without = await render()
    await loaded()
    expect(options()).toMatchObject({ projects: MOST_CHESTS })
    without.unmount()
    createGame.mockClear()

    let answer: (projects: Project[]) => void = () => {}
    vi.mocked(api.getProjects).mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve
      })
    )
    await render()
    await pastPaint()
    expect(createGame).not.toHaveBeenCalled()
    answer([{ featured: true }, { featured: false }] as Project[])
    await loaded()
    expect(options()).toMatchObject({ projects: 1 })
  })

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
  })

  it('changes the hero with the choice and remembers it', async () => {
    const wrapper = await render()
    await loaded()
    await wrapper.get('input[value="fighter"]').setValue()
    expect(handle.setClass).toHaveBeenCalledWith('fighter')
    expect(save.value.cls).toBe('fighter')
  })

  // The place and the seed of the game, or of the last level it was asked for
  const levelNow = () => {
    const { seed, setting } = options() ?? {}
    return handle.newRun.mock.lastCall ?? [seed, setting]
  }
  const chosen = (wrapper: Wrapper) =>
    wrapper.findAll<HTMLInputElement>('input:checked').map(({ element }) => element.value)

  it('rolls another place than the last one at each visit, whatever the address asks, and saves it at once', async () => {
    let last: string | undefined
    for (let visit = 0; visit < 6; visit++) {
      createGame.mockClear()
      const wrapper = await render('/?setting=castle')
      const { setting } = save.value
      expect(setting).toBeDefined()
      expect(setting).not.toBe(last)
      expect(chosen(wrapper)).toEqual(['wizard', setting])
      await loaded()
      expect(levelNow()[1]).toBe(setting)
      wrapper.unmount()
      last = setting
    }
  })

  it('goes to the place picked with the same seed, saves it, and waits for it', async () => {
    updateSave({ setting: 'castle' })
    const wrapper = await render('/?seed=7')
    const on = await loaded()
    expect(save.value.setting).toBe('castle')
    on.ready()
    await flushPromises()
    expect(enterButton(wrapper).text()).toBe('Enter')
    await wrapper.get('input[value="swamp"]').setValue()
    expect(handle.newRun.mock.calls).toEqual([[7, 'swamp']])
    expect(save.value.setting).toBe('swamp')
    expect(enterButton(wrapper).text()).toBe('Loading')
    on.ready()
    await flushPromises()
    expect(enterButton(wrapper).text()).toBe('Enter')
  })

  it('starts in the place picked while the game still loads', async () => {
    const wrapper = await render('/?seed=7')
    await wrapper.get('input[value="swamp"]').setValue()
    await wrapper.get('input[value="mines"]').setValue()
    await loaded()
    expect(options()).toMatchObject({ seed: 7, setting: 'mines' })
    expect(handle.newRun).not.toHaveBeenCalled()
  })

  // Enters the dungeon and hands back what the game would call
  const playing = async (wrapper: Wrapper) => {
    const on = await loaded()
    on.ready()
    await flushPromises()
    await enterButton(wrapper).trigger('click')
    await appears(wrapper, '.game-hud')
    return on
  }
  const play = async () => {
    const wrapper = await render()
    return { wrapper, on: await playing(wrapper) }
  }

  it('shows in play what the game tells', async () => {
    const { wrapper, on } = await play()
    on.hud({ ...VITALS, health: 12 })
    on.target({ title: 'Lectern', about: 'About me' })
    on.banner({ title: 'The library' })
    on.toast('info', 'The seal holds.')
    await flushPromises()
    expect(wrapper.get('[role="meter"]').attributes('aria-valuenow')).toBe('12')
    expect(wrapper.get('.target-readout').text()).toContain('Lectern')
    expect(wrapper.get('.title-banner').text()).toBe('The library')
    expect(useToast().toasts.value.map(({ text }) => text)).toEqual(['The seal holds.'])
  })

  it('hands an ability pressed in the HUD to the game, and shows that the globe lacks for one', async () => {
    const { wrapper, on } = await play()
    on.hud(VITALS)
    await flushPromises()
    await wrapper.get('button[aria-label="Fire Bolt"]').trigger('pointerdown', { button: 0 })
    expect(handle.use).toHaveBeenCalledWith('firebolt')
    on.refused()
    await flushPromises()
    expect(Element.prototype.animate).toHaveBeenCalledTimes(1)
  })

  it('pauses the game while the menu is open', async () => {
    const { wrapper } = await play()
    await press(wrapper, 'Menu')
    expect(handle.pause).toHaveBeenCalledTimes(1)
    expect(handle.resume).not.toHaveBeenCalled()

    await press(wrapper, 'Close')
    expect(handle.resume).toHaveBeenCalledTimes(1)
  })

  it.each(['Rise again', 'Close'])('raises the hero on "%s"', async (name) => {
    const { wrapper, on } = await play()
    on.died()
    await flushPromises()
    expect(wrapper.get('dialog[open] h2').text()).toBe('You died')
    expect(handle.pause).toHaveBeenCalledTimes(1)

    await press(wrapper.get('dialog[open]'), name)
    expect(handle.rise).toHaveBeenCalledTimes(1)
    expect(handle.resume).toHaveBeenCalledTimes(1)
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
  })

  it('leaves the dead hero for a new run, and the focus with the page', async () => {
    const main = addMain()
    const { wrapper, on } = await play()
    on.hud(VITALS)
    await flushPromises()
    wrapper.get<HTMLElement>('.resource-orb').element.focus()
    on.died()
    await flushPromises()
    await press(wrapper.get('dialog[open]'), 'New run')
    expect(handle.newRun).toHaveBeenCalledTimes(1)
    expect(handle.rise).not.toHaveBeenCalled()
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
    expect(document.activeElement).toBe(main)
  })

  it('opens what the hero reads, with the game paused until it closes', async () => {
    const { wrapper, on } = await play()
    on.panel('miniatures')
    await appears(wrapper, 'dialog[open]')
    expect(wrapper.get('dialog[open] h2').text()).toBe('Miniatures')
    expect(handle.pause).toHaveBeenCalledTimes(1)

    await press(wrapper.get('dialog[open]'), 'Close')
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
    expect(handle.resume).toHaveBeenCalledTimes(1)
  })

  it('saves the figure he wins, and shows it with the game paused until it is closed', async () => {
    const { wrapper, on } = await play()
    for (const [times, kind, name] of [
      [1, 'creep', 'Scope Creep'],
      [2, 'dragon', 'Ashmaw, the Deprecated'],
    ] as const) {
      on.figure(kind)
      await appears(wrapper, 'dialog[open]')
      const panel = wrapper.get('dialog[open]')
      expect(panel.get('h2').text()).toBe(name)
      expect(panel.findAll('.photo-gallery__thumb')).toHaveLength(3)
      expect(save.value.figures).toContain(kind)
      expect(handle.pause).toHaveBeenCalledTimes(times)

      // The run goes on in this tab
      await panel.get('a').trigger('click')
      expect(panel.get('a').attributes()).toMatchObject({
        href: `/bosses/${kind}`,
        target: '_blank',
      })
      await press(panel, 'Close')
      expect(wrapper.find('dialog[open]').exists()).toBe(false)
      expect(handle.resume).toHaveBeenCalledTimes(times)
    }
  })

  it('leaves the hoard for a new run', async () => {
    const { wrapper, on } = await play()
    on.panel('contact')
    await vi.waitFor(() => expect(wrapper.find('dialog[open]').text()).toContain('New run'))
    await press(wrapper.get('dialog[open]'), 'New run')
    expect(handle.newRun).toHaveBeenCalledTimes(1)
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
  })

  it('turns the sound off, and remembers it', async () => {
    const { wrapper } = await play()
    await press(wrapper, 'Menu')
    await press(wrapper, 'Turn sound off')
    expect(handle.setSound).toHaveBeenCalledWith(false)
    expect(save.value.sound).toBe(false)
    await press(wrapper, 'Turn sound on')
    expect(handle.setSound).toHaveBeenLastCalledWith(true)
  })

  it('goes back to the title card for a new run, in the same game', async () => {
    const main = addMain()
    const { wrapper, on } = await play()
    on.target({ title: 'Lectern' })
    on.banner({ title: 'The library' })
    on.toast('info', 'Casts Fireball once.')
    await goToNewRun(wrapper)
    expect(handle.newRun).toHaveBeenCalledWith(expect.any(Number), expect.any(String))
    expect(handle.resume).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(main)
    expect(wrapper.get('.play__bar').text()).toBe('Plain version')
    expect(wrapper.get('.title-card button').attributes('aria-busy')).toBe('true')

    on.ready()
    await flushPromises()
    await wrapper.get('.title-card button').trigger('click')
    expect(handle.start).toHaveBeenCalledTimes(2)
    expect(createGame).toHaveBeenCalledTimes(1)
    await appears(wrapper, '.game-hud')
    expect(wrapper.get('.target-readout').text()).toBe('')
    expect(wrapper.get('.title-banner').text()).toBe('')
    expect(useToast().toasts.value).toEqual([])
  })

  it.each([
    ['/', false],
    ['/?seed=7&setting=forest', true],
  ])('at %s a new run keeps the place picked: %s', async (path, isKept) => {
    const wrapper = await render(path)
    for (const picked of ['swamp', 'mines', 'castle']) {
      await wrapper.get(`input[value="${picked}"]`).setValue()
      await playing(wrapper)
      const [seed, setting] = levelNow()
      expect(setting).toBe(picked)
      await goToNewRun(wrapper)
      const [newSeed, newSetting] = levelNow()
      expect(newSeed).not.toBe(seed)
      expect(newSetting === picked).toBe(isKept)
      expect(save.value.setting).toBe(newSetting)
    }
  })

  it('says so when the game cannot start, with the plain version as the main button', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    createGame.mockImplementationOnce(() => {
      throw new Error('Cannot create WebGL context')
    })
    const wrapper = await render()
    await appears(wrapper, '[role="alert"]')
    expect(wrapper.find('.title-card button').exists()).toBe(false)
    expect(plainLink(wrapper).classes()).toContain('app-button--main')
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

  it('reloads the page for a file of a level that is gone since', async () => {
    vi.mocked(reloadForMissingChunk).mockReturnValueOnce(true)
    const wrapper = await render()
    const on = await loaded()
    on.error(new Error('Failed to fetch creep.js'))
    await flushPromises()
    expect(handle.destroy).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('hands the focus on when a failure takes away what had it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const main = addMain()
    const wrapper = await render()
    const on = await loaded()
    enterButton(wrapper).element.focus()
    on.error(new Error('The art did not load: tiles-0'))
    await flushPromises()
    expect(document.activeElement).toBe(main)
  })

  it('creates no game for a visitor who has left', async () => {
    const wrapper = await render()
    wrapper.unmount()
    await pastPaint()
    expect(createGame).not.toHaveBeenCalled()
  })

  it.each([7, 0])(
    'takes seed %i, the class and the place of a test run from the address',
    async (seed) => {
      const wrapper = await render(`/?seed=${seed}&class=fighter&setting=forest`)
      const on = await loaded()
      expect(options()).toMatchObject({ seed, cls: 'fighter', setting: 'forest', test: true })
      on.stats({ loadMs: 900, fps: 60 })
      await flushPromises()
      expect(wrapper.text()).toContain('900 ms, 60 fps')
    }
  )

  it('starts in front of the boss of the address by itself, and saves neither its place nor the choice of the game', async () => {
    updateSave({ setting: 'mines', plain: true })
    const wrapper = await render('/?fight=check')
    expect(wrapper.find('.title-card').exists()).toBe(false)
    expect(wrapper.get('[role="status"]').text()).toBe('Loading the fight')
    const on = await loaded()
    expect(options()).toMatchObject({ boss: 'check', setting: 'castle', test: false })
    expect(handle.start).not.toHaveBeenCalled()
    on.ready()
    await appears(wrapper, '.game-hud')
    expect(handle.start).toHaveBeenCalledTimes(1)
    expect(save.value).toMatchObject({ setting: 'mines', plain: true })

    // A new run is a common one, also after a reload
    await goToNewRun(wrapper)
    expect(wrapper.vm.$route.fullPath).toBe('/')
    on.ready()
    await flushPromises()
    expect(handle.start).toHaveBeenCalledTimes(1)
    expect(save.value.setting).toBe(levelNow()[1])
  })

  it('shows the title card for a boss nobody knows, and when the fight cannot start', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const unknown = await render('/?fight=nobody')
    expect(unknown.find('.title-card').exists()).toBe(true)
    await loaded()
    expect(options()?.boss).toBeUndefined()
    unknown.unmount()
    createGame.mockClear()

    const wrapper = await render('/?fight=creep')
    const on = await loaded()
    on.error(new Error('The art did not load: creep-0'))
    await appears(wrapper, '[role="alert"]')
    expect(plainLink(wrapper).classes()).toContain('app-button--main')
  })

  it('starts the game with the saved sound and the wish for less motion, and as a test only with a seed', async () => {
    updateSave({ sound: false })
    reduceMotion()
    await render('/?class=fighter')
    await loaded()
    const wanted = { cls: 'wizard', sound: false, reducedMotion: true, test: false }
    expect(options()).toMatchObject(wanted)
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
      await appears(wrapper, '[role="alert"]')
    })

    it('leaves alone a visitor who has left', async () => {
      const wrapper = await render()
      wrapper.unmount()
      await pastPaint()
      expect(wanted).not.toHaveBeenCalled()
      expect(console.error).not.toHaveBeenCalled()
    })
  })
})

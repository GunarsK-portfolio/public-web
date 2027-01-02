import { useHead } from '@unhead/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { toValue } from 'vue'
import { after, useFakeClock } from '../__tests__/clock'
import { buttonOf, press, reduceMotion } from '../__tests__/dom'
import { routerAt } from '../__tests__/router'
import { MONSTER_SHEETS } from '../game/art/sheets'
import { Turntable } from '../game/art/turntable'
import { BOSSES, nameOf } from '../game/rules/bosses'
import { MONSTERS } from '../game/rules/monsters'
import { BOSS_KINDS } from '../game/world/bosses'
import { formatDate } from '../utils/date'
import Bosses from './Bosses.vue'

const decode = vi.mocked(HTMLImageElement.prototype.decode)

const render = async (path: string) => {
  const router = await routerAt(path)
  const wrapper = mount(Bosses, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof render>>

const photosIn = (wrapper: Wrapper) =>
  wrapper.findAll('.photo-gallery__thumb img').map((photo) => photo.attributes('alt'))

// The browser has fetched the first photo, or could not
const settlePhoto = async (wrapper: Wrapper, event = 'load') => {
  wrapper.get('.photo-gallery__main img').element.dispatchEvent(new Event(event))
  await flushPromises()
}

describe('Bosses', () => {
  it.each(BOSS_KINDS)('shows %s, its miniature and what it does', async (kind) => {
    const wrapper = await render(`/bosses/${kind}`)
    const { name, base } = MONSTERS[kind]
    const { figure, trick, painted } = BOSSES[kind]
    expect(wrapper.get('h1').text()).toBe(name)
    for (const fact of [base, figure, trick, formatDate(painted)])
      expect(wrapper.text()).toContain(fact)
    expect(wrapper.text().includes('Painted')).toBe(Boolean(painted))
    expect(wrapper.get('a[aria-current="page"]').text()).toBe(name)
    expect(wrapper.get(`a[href="/?fight=${kind}"]`).text()).toBe('Fight it')

    for (const animation of Object.keys(MONSTER_SHEETS[kind].meta.anims))
      expect(buttonOf(wrapper, nameOf(kind, animation))).toBeDefined()

    await settlePhoto(wrapper)
    expect(photosIn(wrapper)).toEqual([`${name} 1`, `${name} 2`, `${name} 3`])
  })

  it('shows the first one at /bosses, one by its id in any case, and no page for a stranger', async () => {
    expect((await render('/bosses')).get('h1').text()).toBe('The Code Reviewer')
    expect((await render('/bosses/Angel')).get('h1').text()).toBe('The Deadline')
    expect((await routerAt('/bosses/nobody')).currentRoute.value.name).toBe('NotFound')
  })

  it('tells the head of the boss it goes to', async () => {
    const wrapper = await render('/bosses/angel')
    const head = vi.mocked(useHead).mock.lastCall?.[0] as Record<'title' | 'link', () => unknown>
    expect(toValue(head.title)).toContain('The Deadline')

    await wrapper.vm.$router.push('/bosses/creep')
    await flushPromises()
    expect(wrapper.get('h1').text()).toBe('Scope Creep')
    expect(toValue(head.title)).toContain('Scope Creep')
    expect(toValue(head.link)).toEqual([
      { rel: 'canonical', href: 'https://gunarsk.com/bosses/creep' },
    ])
  })

  it.each(['load', 'error'])(
    'loads the sprite after the first photo, %s or not, and the other photos last',
    async (event) => {
      const wrapper = await render('/bosses/dragon')
      expect(wrapper.get('[role="status"]').text()).toBe('Loading the animations')
      expect(decode).not.toHaveBeenCalled()
      expect(photosIn(wrapper)).toEqual([])

      let arrive = () => {}
      decode.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)))
      await settlePhoto(wrapper, event)
      expect(decode).toHaveBeenCalledOnce()
      expect(photosIn(wrapper)).toEqual([])

      arrive()
      await flushPromises()
      // The floor and its four pages
      expect(decode).toHaveBeenCalledTimes(5)
      expect(wrapper.get('canvas').attributes('aria-label')).toBe('Ashmaw, the Deprecated')
      expect(photosIn(wrapper)).toHaveLength(3)
    }
  )

  it('takes no photo of the boss just left for the first of the next', async () => {
    const wrapper = await render('/bosses/dragon')
    const late = wrapper.get('.photo-gallery__main img').element
    await wrapper.vm.$router.push('/bosses/angel')
    await flushPromises()
    late.dispatchEvent(new Event('load'))
    await flushPromises()
    expect(decode).not.toHaveBeenCalled()
  })

  it('goes on where a lost page stopped it', async () => {
    decode.mockResolvedValueOnce().mockRejectedValueOnce(new Error('offline'))
    const wrapper = await render('/bosses/dragon')
    await settlePhoto(wrapper)
    expect(wrapper.get('[role="alert"]').text()).toContain('Could not load the animations')
    expect(photosIn(wrapper)).toHaveLength(3)

    await press(wrapper, 'Try again')
    expect(wrapper.find('canvas').exists()).toBe(true)
    expect(decode).toHaveBeenCalledTimes(6)
  })

  it('plays what is asked for, until paused', async () => {
    const wrapper = await render('/bosses')
    await settlePhoto(wrapper)
    expect(buttonOf(wrapper, 'Idle').attributes('aria-pressed')).toBe('true')
    await press(wrapper, 'Pause')

    const play = vi.spyOn(Turntable.prototype, 'play')
    await press(wrapper, 'Flail')
    expect(play).toHaveBeenCalledWith('attack')
    expect(buttonOf(wrapper, 'Idle').attributes('aria-pressed')).toBe('false')
    expect(buttonOf(wrapper, 'Flail').attributes('aria-pressed')).toBe('true')
    expect(buttonOf(wrapper, 'Pause')).toBeDefined()
  })

  describe('moving', () => {
    useFakeClock()
    const turn = vi.spyOn(Turntable.prototype, 'turn')
    const update = vi.spyOn(Turntable.prototype, 'update')
    const draw = vi.spyOn(Turntable.prototype, 'draw')
    const sight = vi.spyOn(window, 'IntersectionObserver')

    it('turns by itself until turned by hand, and stands still while paused', async () => {
      const wrapper = await render('/bosses')
      await settlePhoto(wrapper)
      await after(3300)
      expect(turn.mock.calls).toEqual([[1], [1]])

      turn.mockClear()
      const canvas = wrapper.get('canvas')
      canvas.element.setPointerCapture = vi.fn()
      const isPrimary = true
      await canvas.trigger('pointermove', { isPrimary, clientX: 500 })
      await canvas.trigger('pointerdown', { isPrimary, clientX: 100 })
      await after(2000)
      // A second finger comes and goes
      await canvas.trigger('pointerdown', { clientX: 300 })
      await canvas.trigger('pointermove', { clientX: 500 })
      await canvas.trigger('lostpointercapture')
      expect(turn).not.toHaveBeenCalled()
      await canvas.trigger('pointermove', { isPrimary, clientX: 190 })
      await canvas.trigger('lostpointercapture', { isPrimary })
      await canvas.trigger('pointermove', { isPrimary, clientX: 500 })
      await press(wrapper, 'Turn left')
      await after(5000)
      expect(turn.mock.calls).toEqual([[2], [-1]])

      await press(wrapper, 'Pause')
      update.mockClear()
      await after(5000)
      expect(update).not.toHaveBeenCalled()
      // The same button, so it still has the focus
      expect(document.activeElement).toBe(buttonOf(wrapper, 'Play').element)
    })

    it('stays still out of sight, whatever is pressed, and moves once back in it', async () => {
      const wrapper = await render('/bosses')
      await settlePhoto(wrapper)
      const see = sight.mock.lastCall?.[0] as (seen: object[]) => void
      see([{ isIntersecting: false }])
      update.mockClear()
      await press(wrapper, 'Flail')
      await after(5000)
      expect(update).not.toHaveBeenCalled()

      see([{ isIntersecting: true }])
      expect(update).toHaveBeenCalled()
    })

    it('plays only what is asked for, and once, where the visitor wants no motion', async () => {
      reduceMotion()
      const wrapper = await render('/bosses')
      await settlePhoto(wrapper)
      await after(5000)
      expect(update).not.toHaveBeenCalled()
      // But it is there
      expect(draw).toHaveBeenCalled()

      await press(wrapper, 'Axe')
      await after(1000)
      expect(buttonOf(wrapper, 'Pause')).toBeDefined()
      await after(1000)
      expect(buttonOf(wrapper, 'Play')).toBeDefined()
      expect(turn).not.toHaveBeenCalled()

      // Five pictures of its fall at eight a second, and 14 more on the last
      await press(wrapper, 'Die')
      await after(2300)
      expect(buttonOf(wrapper, 'Pause')).toBeDefined()
      await after(200)
      expect(buttonOf(wrapper, 'Play')).toBeDefined()
    })
  })
})

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { useFakeClock } from '../../__tests__/clock'
import TitleBanner from './TitleBanner.vue'

const DESCENT = { title: 'The descent', about: 'Who I am' }
const LIBRARY = { title: 'The library', about: 'About me' }

const render = () =>
  mount(TitleBanner, {
    props: { card: DESCENT, paused: false },
    global: { stubs: { Transition: true } },
  })

const after = async (ms: number) => {
  vi.advanceTimersByTime(ms)
  await nextTick()
}

useFakeClock()

describe('TitleBanner', () => {
  it('shows a card for about two seconds, and a new one at once', async () => {
    const wrapper = render()
    expect(wrapper.text()).toBe('The descentWho I am')
    await after(1500)
    await wrapper.setProps({ card: LIBRARY })
    await after(1500)
    expect(wrapper.text()).toBe('The libraryAbout me')
    await after(1000)
    expect(wrapper.text()).toBe('')
  })

  it('keeps a card that comes under a dialog until it closes', async () => {
    const wrapper = render()
    await after(2500)
    await wrapper.setProps({ paused: true })
    await wrapper.setProps({ card: LIBRARY })
    await after(9000)
    expect(wrapper.text()).toBe('')

    await wrapper.setProps({ paused: false })
    expect(wrapper.text()).toContain('The library')
    await after(2500)
    expect(wrapper.text()).toBe('')
  })

  it('shows again a card that a dialog covered at once, not one already read', async () => {
    const wrapper = render()
    await after(300)
    await wrapper.setProps({ paused: true })
    expect(wrapper.text()).toBe('')
    await wrapper.setProps({ paused: false })
    expect(wrapper.text()).toContain('The descent')

    await after(1000)
    await wrapper.setProps({ paused: true })
    await wrapper.setProps({ paused: false })
    expect(wrapper.text()).toBe('')
  })
})

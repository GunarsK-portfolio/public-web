import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { after, useFakeClock } from '../../__tests__/clock'
import TitleBanner from './TitleBanner.vue'

const DESCENT = { title: 'The descent', about: 'Who I am' }
const LIBRARY = { title: 'The library', about: 'About me' }

const render = () =>
  mount(TitleBanner, {
    props: { banner: DESCENT, paused: false },
    global: { stubs: { Transition: true } },
  })

useFakeClock()

describe('TitleBanner', () => {
  it('shows a banner for about two seconds, and a new one at once', async () => {
    const wrapper = render()
    expect(wrapper.text()).toBe('The descentWho I am')
    await after(1500)
    await wrapper.setProps({ banner: LIBRARY })
    await after(1500)
    expect(wrapper.text()).toBe('The libraryAbout me')
    await after(1000)
    expect(wrapper.text()).toBe('')
  })

  it('keeps a banner that comes under a dialog until it closes', async () => {
    const wrapper = render()
    await after(2500)
    await wrapper.setProps({ paused: true })
    await wrapper.setProps({ banner: LIBRARY })
    await after(9000)
    expect(wrapper.text()).toBe('')

    await wrapper.setProps({ paused: false })
    expect(wrapper.text()).toContain('The library')
    await after(2500)
    expect(wrapper.text()).toBe('')
  })

  it('shows again a banner that a dialog covered at once, not one already read', async () => {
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

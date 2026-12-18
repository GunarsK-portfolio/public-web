import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import BackToTop from './BackToTop.vue'

describe('BackToTop', () => {
  let scrollY = 0
  let wrapper: VueWrapper
  const scrollTo = vi.fn()
  const originalScrollTo = window.scrollTo
  const originalScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY')

  const scrollToY = async (y: number) => {
    scrollY = y
    window.dispatchEvent(new window.Event('scroll'))
    await nextTick()
  }

  const reducedMotion = (matches: boolean) =>
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches }))

  beforeEach(() => {
    scrollY = 0
    Object.defineProperty(window, 'scrollY', { get: () => scrollY, configurable: true })
    window.scrollTo = scrollTo
    reducedMotion(false)
    wrapper = mount(BackToTop, { attachTo: document.body, global: { stubs: { transition: true } } })
  })

  afterEach(() => {
    wrapper.unmount()
    vi.unstubAllGlobals()
    window.scrollTo = originalScrollTo
    if (originalScrollY) Object.defineProperty(window, 'scrollY', originalScrollY)
  })

  it('shows only once the page is scrolled past 300px', async () => {
    const button = wrapper.get('button')
    expect(button.isVisible()).toBe(false)

    await scrollToY(300)
    expect(button.isVisible()).toBe(false)

    await scrollToY(350)
    expect(button.isVisible()).toBe(true)

    await scrollToY(100)
    expect(button.isVisible()).toBe(false)
  })

  it('names itself', () => {
    expect(wrapper.get('button').attributes('aria-label')).toBe('Back to top')
  })

  it('scrolls to the top smoothly', async () => {
    await wrapper.get('button').trigger('click')
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
  })

  it('takes focus to the content, since it hides at the top', async () => {
    const main = document.createElement('main')
    main.id = 'main'
    document.body.append(main)
    await wrapper.get('button').trigger('click')
    expect(document.activeElement).toBe(main)
    main.remove()
  })

  it('jumps to the top when the user prefers reduced motion', async () => {
    reducedMotion(true)
    await wrapper.get('button').trigger('click')
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
  })

  it('stops listening to scroll once unmounted', () => {
    const removeEventListener = vi.spyOn(window, 'removeEventListener')
    wrapper.unmount()
    expect(removeEventListener).toHaveBeenCalledWith('scroll', expect.any(Function))
    wrapper = mount(BackToTop)
  })
})

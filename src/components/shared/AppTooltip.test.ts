import { describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { after, useFakeClock } from '../../__tests__/clock'
import AppTooltip from './AppTooltip.vue'

const render = (props = {}) =>
  mount(AppTooltip, {
    props: { text: 'Stormlight Blue', ...props },
    slots: {
      default: `<template #default="{ describedby }">
        <button type="button" :aria-describedby="describedby">Paint</button>
      </template>`,
    },
    attachTo: document.body,
  })

describe('AppTooltip', () => {
  it('describes its trigger', () => {
    const wrapper = render()
    const tip = wrapper.get('[role="tooltip"]')
    expect(wrapper.get('button').attributes('aria-describedby')).toBe(tip.attributes('id'))
    wrapper.unmount()
  })

  it('holds what its slot gives instead of a text', () => {
    const wrapper = mount(AppTooltip, { slots: { tip: '<b>Umber</b>' } })
    expect(wrapper.get('[role="tooltip"]').html()).toContain('<b>Umber</b>')
  })

  it('shows on focus, hides on Esc and on blur', async () => {
    const wrapper = render()
    const button = wrapper.get('button')
    const tip = wrapper.get('[role="tooltip"]')
    expect(tip.isVisible()).toBe(false)

    await button.trigger('focusin')
    expect(tip.isVisible()).toBe(true)

    await button.trigger('keydown', { key: 'Escape' })
    expect(tip.isVisible()).toBe(false)

    await button.trigger('focusin')
    await button.trigger('focusout')
    expect(tip.isVisible()).toBe(false)
    wrapper.unmount()
  })

  it.each([
    ['left', { left: -31, right: 200 }, '39px'],
    ['right', { left: 200, right: 420 }, '-68px'],
  ])('moves back inside the window at its %s edge', async (_edge, box, shift) => {
    Object.defineProperty(document.documentElement, 'clientWidth', {
      value: 360,
      configurable: true,
    })
    const wrapper = render()
    const tip = wrapper.get('[role="tooltip"]')
    vi.spyOn(tip.element, 'getBoundingClientRect').mockReturnValue(box as DOMRect)

    await wrapper.get('button').trigger('focusin')
    await flushPromises()
    expect((tip.element as HTMLElement).style.getPropertyValue('--shift')).toBe(shift)
    wrapper.unmount()
  })

  describe('at a tap', () => {
    useFakeClock()

    // The browser takes a tap for a mouse that comes and never leaves
    const tap = async (wrapper: ReturnType<typeof render>) => {
      await wrapper.trigger('pointerenter', { pointerType: 'touch' })
      await wrapper.trigger('pointerdown', { pointerType: 'touch' })
      await wrapper.trigger('mouseenter')
    }

    it.each([
      ['lasting', true],
      ['nothing', false],
    ])('shows %s: %s', async (kind, isShown) => {
      const wrapper = render({ tap: kind })
      const tip = wrapper.get('[role="tooltip"]')
      await tap(wrapper)
      await after(3000)
      expect(tip.isVisible()).toBe(isShown)

      // A mouse opens it either way
      await wrapper.trigger('mouseleave')
      expect(tip.isVisible()).toBe(false)
      await wrapper.trigger('pointerenter', { pointerType: 'mouse' })
      await wrapper.trigger('mouseenter')
      expect(tip.isVisible()).toBe(true)
      wrapper.unmount()
    })

    it('shows for two seconds after each tap when brief', async () => {
      const wrapper = render({ tap: 'brief' })
      const tip = wrapper.get('[role="tooltip"]')
      for (let taps = 0; taps < 2; taps++) {
        await tap(wrapper)
        await after(1900)
        expect(tip.isVisible()).toBe(true)
        await after(200)
        expect(tip.isVisible()).toBe(false)
      }
      wrapper.unmount()
    })

    it.each(['left', 'still there'])(
      'stays for a keyboard focus that follows a tap, the finger %s',
      async (finger) => {
        const wrapper = render({ tap: 'brief' })
        const tip = wrapper.get('[role="tooltip"]')
        await tap(wrapper)
        if (finger === 'left') await wrapper.trigger('mouseleave')
        await wrapper.get('button').trigger('focusin')
        await after(3000)
        expect(tip.isVisible()).toBe(true)
        await wrapper.get('button').trigger('focusout')
        expect(tip.isVisible()).toBe(false)
        wrapper.unmount()
      }
    )
  })

  it('stays while focused after the pointer leaves, and Esc anywhere hides it', async () => {
    const wrapper = render()
    const tip = wrapper.get('[role="tooltip"]')

    await wrapper.get('button').trigger('focusin')
    await wrapper.trigger('mouseenter')
    await wrapper.trigger('mouseleave')
    expect(tip.isVisible()).toBe(true)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(tip.isVisible()).toBe(false)
    wrapper.unmount()
  })
})

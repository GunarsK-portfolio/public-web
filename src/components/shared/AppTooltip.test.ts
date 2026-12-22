import { describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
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

  it('shows for two seconds after each tap when brief', async () => {
    vi.useFakeTimers()
    const wrapper = render({ brief: true })
    const tip = wrapper.get('[role="tooltip"]')
    // The browser takes a tap for a mouse that comes and never leaves
    const tap = async () => {
      await wrapper.trigger('pointerdown', { pointerType: 'touch' })
      await wrapper.trigger('mouseenter')
    }
    for (let taps = 0; taps < 2; taps++) {
      await tap()
      vi.advanceTimersByTime(1900)
      await nextTick()
      expect(tip.isVisible()).toBe(true)
      vi.advanceTimersByTime(200)
      await nextTick()
      expect(tip.isVisible()).toBe(false)
    }
    wrapper.unmount()
    vi.useRealTimers()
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

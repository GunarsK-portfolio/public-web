import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { addMain } from '../../__tests__/dom'
import AppDialog from './AppDialog.vue'

const render = (open: boolean) =>
  mount(AppDialog, {
    props: { title: 'Photo', open, 'onUpdate:open': () => {} },
    slots: { default: '<p>Body</p>' },
    attachTo: document.body,
  })

describe('AppDialog', () => {
  it('opens as a modal when `open` turns true', async () => {
    const wrapper = render(false)
    const dialog = wrapper.get('dialog').element
    expect(dialog.open).toBe(false)

    await wrapper.setProps({ open: true })
    expect(dialog.open).toBe(true)
    wrapper.unmount()
  })

  it('is named by its title', () => {
    const wrapper = render(true)
    const titleId = wrapper.get('h2').attributes('id')
    expect(wrapper.get('dialog').attributes('aria-labelledby')).toBe(titleId)
    wrapper.unmount()
  })

  it('reports the native close event through v-model', async () => {
    const wrapper = render(true)
    wrapper.get('dialog').element.close()
    await nextTick()
    expect(wrapper.emitted('update:open')).toEqual([[false]])
    wrapper.unmount()
  })

  it('closes on a click outside, but not after a press that started inside', async () => {
    const wrapper = render(true)
    const dialog = wrapper.get('dialog')

    await wrapper.get('p').trigger('pointerdown')
    await dialog.trigger('click')
    expect(dialog.element.open).toBe(true)

    await dialog.trigger('pointerdown')
    await dialog.trigger('click')
    expect(dialog.element.open).toBe(false)
    wrapper.unmount()
  })

  it('takes no Enter that is still held from the button that opened it', () => {
    const wrapper = render(true)
    const close = wrapper.get('button[aria-label="Close"]').element
    const enter = (repeat: boolean) =>
      close.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', repeat, bubbles: true, cancelable: true })
      )
    expect(enter(true)).toBe(false)
    expect(enter(false)).toBe(true)
    wrapper.unmount()
  })

  it('closes from its close button', async () => {
    const wrapper = render(true)
    await wrapper.get('button[aria-label="Close"]').trigger('click')
    expect(wrapper.get('dialog').element.open).toBe(false)
    expect(wrapper.emitted('update:open')).toEqual([[false]])
    wrapper.unmount()
  })

  it('hands focus back to its opener, else to the content', async () => {
    const main = addMain()
    const opener = document.createElement('button')
    document.body.append(opener)
    const wrapper = render(false)
    const close = wrapper.get('button[aria-label="Close"]').element as HTMLButtonElement

    opener.focus()
    await wrapper.setProps({ open: true })
    close.focus()
    close.click()
    expect(document.activeElement).toBe(opener)

    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })
    close.focus()
    opener.disabled = true
    close.click()
    expect(document.activeElement).toBe(main)
    wrapper.unmount()
    main.remove()
    opener.remove()
  })
})

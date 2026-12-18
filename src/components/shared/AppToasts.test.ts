import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { useToast } from '../../composables/useToast'
import AppToasts from './AppToasts.vue'

describe('AppToasts', () => {
  it('hands focus back to where it came from when a focused toast is dismissed', async () => {
    const send = document.createElement('button')
    document.body.append(send)
    const wrapper = mount(AppToasts, { attachTo: document.body })
    send.focus()

    useToast().error('Could not send')
    await nextTick()
    const dismiss = wrapper.get('button[aria-label="Dismiss"]').element as HTMLButtonElement
    dismiss.focus()
    dismiss.click()
    await nextTick()

    expect(wrapper.find('button[aria-label="Dismiss"]').exists()).toBe(false)
    expect(document.activeElement).toBe(send)
    wrapper.unmount()
    send.remove()
  })

  it('takes focus to the content when where it came from was disabled', async () => {
    const main = document.createElement('main')
    main.id = 'main'
    const send = document.createElement('button')
    document.body.append(main, send)
    const wrapper = mount(AppToasts, { attachTo: document.body })
    send.focus()

    useToast().error('Could not send')
    await nextTick()
    const dismiss = wrapper.get('button[aria-label="Dismiss"]').element as HTMLButtonElement
    dismiss.focus()
    send.disabled = true
    dismiss.click()
    await nextTick()

    expect(document.activeElement).toBe(main)
    wrapper.unmount()
    main.remove()
    send.remove()
  })
})

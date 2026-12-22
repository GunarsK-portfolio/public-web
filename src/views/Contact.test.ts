import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ada } from '../__tests__/content'
import { routerAt } from '../__tests__/router'
import { useToast } from '../composables/useToast'
import { api } from '../services'
import Contact from './Contact.vue'

vi.mock('../services', () => ({
  api: {
    getProfile: () => Promise.resolve(ada),
    sendContactMessage: vi.fn(() => Promise.resolve()),
  },
}))

const render = async () => {
  const router = await routerAt('/contact')
  const wrapper = mount(Contact, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof render>>

const fill = async (wrapper: Wrapper, values: Record<string, string>) => {
  for (const [name, value] of Object.entries(values)) {
    await wrapper.get(`[name="${name}"]`).setValue(value)
  }
}

const errorOf = (wrapper: Wrapper, name: string) => {
  const id = wrapper.get(`[name="${name}"]`).attributes('aria-describedby')
  return id ? document.getElementById(id)?.textContent : undefined
}

describe('Contact', () => {
  it('reports a bad email and a too-long subject at their fields', async () => {
    const wrapper = await render()
    await fill(wrapper, {
      name: 'Ada',
      email: 'ada@',
      subject: 'x'.repeat(501),
      message: 'About the engine',
    })
    await wrapper.get('form').trigger('submit')

    expect(errorOf(wrapper, 'email')).toBe('Enter a valid email address')
    expect(errorOf(wrapper, 'subject')).toBe('Must be at most 500 characters')
    expect(errorOf(wrapper, 'name')).toBeUndefined()
    expect(api.sendContactMessage).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('sends the message with the trap empty, then clears the form and the error of a failed try', async () => {
    vi.mocked(api.sendContactMessage).mockRejectedValueOnce(new Error('down'))
    const wrapper = await render()
    const message = {
      name: 'Ada',
      email: 'ada@example.com',
      subject: 'Engine',
      message: 'About the engine',
    }
    await fill(wrapper, message)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(useToast().toasts.value).toEqual([
      expect.objectContaining({ kind: 'error', text: 'The message was not sent. Try again.' }),
    ])

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.sendContactMessage).toHaveBeenCalledWith({ ...message, website: '' })
    expect((wrapper.get('[name="message"]').element as HTMLTextAreaElement).value).toBe('')
    expect(useToast().toasts.value).toEqual([
      expect.objectContaining({ kind: 'success', text: 'Message sent.' }),
    ])
    wrapper.unmount()
  })
})

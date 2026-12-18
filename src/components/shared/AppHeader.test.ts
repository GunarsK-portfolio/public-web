import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import AppHeader from './AppHeader.vue'

const render = async (path: string) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }],
  })
  await router.push(path)
  return mount(AppHeader, { global: { plugins: [router] }, attachTo: document.body })
}

describe('AppHeader', () => {
  it("marks the current page's link", async () => {
    const wrapper = await render('/projects')
    const current = wrapper.findAll('a[aria-current="page"]').map((link) => link.text())
    expect(current).toEqual(['Projects', 'Projects'])
    wrapper.unmount()
  })

  it('opens the menu and closes it when a link is chosen', async () => {
    const wrapper = await render('/')
    const dialog = wrapper.get('dialog').element

    await wrapper.get('button[aria-label="Open navigation menu"]').trigger('click')
    expect(dialog.open).toBe(true)

    await wrapper.get('dialog a[href="/contact"]').trigger('click')
    await flushPromises()
    expect(dialog.open).toBe(false)
    wrapper.unmount()
  })

  it('names the theme the button switches to', async () => {
    const wrapper = await render('/')
    const button = wrapper.get('button[aria-label^="Switch to"]')
    const before = button.attributes('aria-label')

    await button.trigger('click')
    expect(button.attributes('aria-label')).not.toBe(before)
    wrapper.unmount()
  })
})

import { describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { routerAt } from './__tests__/router'
import App from './App.vue'

describe('App', () => {
  it("leaves the game's page without a header and dark, and gives both back after it", async () => {
    const router = await routerAt('/')
    const wrapper = mount(App, { global: { plugins: [router] }, attachTo: document.body })
    expect(wrapper.find('header, .skip-link').exists()).toBe(false)
    expect(document.documentElement.dataset.theme).toBe('dark')

    await router.push('/projects')
    await flushPromises()
    expect(wrapper.find('header').exists()).toBe(true)
    expect(wrapper.find('.skip-link').exists()).toBe(true)
    expect(document.documentElement.dataset.theme).toBeUndefined()
    wrapper.unmount()
  })
})

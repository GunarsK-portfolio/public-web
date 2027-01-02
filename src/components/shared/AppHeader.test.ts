import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { routerAt } from '../../__tests__/router'
import AppHeader from './AppHeader.vue'

const render = async (path: string) =>
  mount(AppHeader, {
    global: { plugins: [await routerAt(path)] },
    attachTo: document.body,
  })

type Wrapper = Awaited<ReturnType<typeof render>>

describe('AppHeader', () => {
  it('lists Resume first after the name', async () => {
    const wrapper = await render('/resume')
    const links = wrapper.findAll('header > div a').map((link) => link.text())
    expect(links).toEqual([
      'Gunārs Kunakovs',
      'Resume',
      'Projects',
      'Miniatures',
      'Bosses',
      'Contact',
      'Play the dungeon',
    ])
  })

  it.each([
    ['/projects', 'Projects'],
    ['/bosses/angel', 'Bosses'],
  ])("marks the current page's link at %s", async (path, title) => {
    const wrapper = await render(path)
    const current = wrapper.findAll('a[aria-current="page"]').map((link) => link.text())
    expect(current).toEqual([title, title])
  })

  it.each<[string, (wrapper: Wrapper) => Promise<unknown>]>([
    ['a link is chosen', (wrapper) => wrapper.get('dialog a[href="/contact"]').trigger('click')],
    [
      "the open page's link is chosen",
      (wrapper) => wrapper.get('dialog a[href="/resume"]').trigger('click'),
    ],
    ['another page opens', (wrapper) => wrapper.vm.$router.push('/projects')],
  ])('opens the menu and closes it when %s', async (_, leave) => {
    const wrapper = await render('/resume')
    const dialog = wrapper.get('dialog').element

    await wrapper.get('button[aria-label="Open navigation menu"]').trigger('click')
    expect(dialog.open).toBe(true)

    await leave(wrapper)
    await flushPromises()
    expect(dialog.open).toBe(false)
  })

  it('names the theme the button switches to', async () => {
    const wrapper = await render('/resume')
    const button = wrapper.get('button[aria-label^="Switch to"]')
    const before = button.attributes('aria-label')

    await button.trigger('click')
    expect(button.attributes('aria-label')).not.toBe(before)
  })
})

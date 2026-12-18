import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import LoadState from './LoadState.vue'

describe('LoadState', () => {
  it('keeps focus in its place while Try again reloads the content', async () => {
    const wrapper = mount(LoadState, {
      props: { loading: false, error: 'Network Error', label: 'projects' },
      attachTo: document.body,
    })
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)

    await wrapper.setProps({ loading: true, error: '' })
    expect(document.activeElement).toBe(wrapper.element)
    wrapper.unmount()
  })
})

import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import AppFields from './AppFields.vue'

describe('AppFields', () => {
  it('shows only the fields that have a value', () => {
    const wrapper = mount(AppFields, {
      props: {
        fields: [
          { label: 'Scale', value: '32mm' },
          { label: 'Manufacturer', value: '' },
          { label: 'Years', value: 0 },
          { label: 'Role' },
          { label: 'Team size', value: 4 },
        ],
      },
    })
    expect(wrapper.findAll('dt').map((label) => label.text())).toEqual(['Scale', 'Team size'])
    expect(wrapper.findAll('dd').map((value) => value.text())).toEqual(['32mm', '4'])
  })

  it('renders nothing when no field has a value', () => {
    const wrapper = mount(AppFields, { props: { fields: [{ label: 'Role' }] } })
    expect(wrapper.find('dl').exists()).toBe(false)
  })
})

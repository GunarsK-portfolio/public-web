import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import AppField from './AppField.vue'

const render = (props: Partial<InstanceType<typeof AppField>['$props']> = {}, attrs = {}) =>
  mount(AppField, { props: { label: 'Email', modelValue: '', ...props }, attrs })

describe('AppField', () => {
  it('ties its label to the input', () => {
    const wrapper = render()
    expect(wrapper.get('label').attributes('for')).toBe(wrapper.get('input').attributes('id'))
  })

  it('marks the input invalid and describes it with the error', () => {
    const wrapper = render({ error: 'Enter a valid email' })
    const input = wrapper.get('input')
    const error = wrapper.get('.app-field__error')
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(input.attributes('aria-describedby')).toBe(error.attributes('id'))
    expect(error.text()).toBe('Enter a valid email')
  })

  it('has no error wiring without an error', () => {
    const input = render().get('input')
    expect(input.attributes('aria-invalid')).toBeUndefined()
    expect(input.attributes('aria-describedby')).toBeUndefined()
  })

  it('renders a textarea and passes extra attributes to it', () => {
    const textarea = render({ type: 'textarea' }, { maxlength: '500' }).get('textarea')
    expect(textarea.attributes('maxlength')).toBe('500')
  })

  it('emits what the user types', async () => {
    const wrapper = render()
    await wrapper.get('input').setValue('a@b.lv')
    expect(wrapper.emitted('update:modelValue')).toEqual([['a@b.lv']])
  })
})

import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ChoiceGroup from './ChoiceGroup.vue'

const options = [
  { value: 'tea', name: 'Tea', text: 'Leaves' },
  { value: 'coffee', name: 'Coffee', text: 'Beans' },
]

describe('ChoiceGroup', () => {
  it('names the group and each choice', () => {
    const wrapper = mount(ChoiceGroup, { props: { label: 'Drink', options, modelValue: 'tea' } })
    expect(wrapper.get('fieldset > legend').text()).toBe('Drink')
    expect(wrapper.findAll('label').map((label) => label.text())).toEqual([
      'TeaLeaves',
      'CoffeeBeans',
    ])
  })

  it('has choices of a name alone', () => {
    const plain = [{ value: 'tea', name: 'Tea' }]
    const wrapper = mount(ChoiceGroup, {
      props: { label: 'Drink', options: plain, modelValue: 'tea' },
    })
    expect(wrapper.findAll('label span').map((span) => span.text())).toEqual(['Tea'])
  })

  it('is one set of radios, so the browser moves the choice with the arrow keys', async () => {
    const wrapper = mount(ChoiceGroup, { props: { label: 'Drink', options, modelValue: 'tea' } })
    const radios = wrapper.findAll<HTMLInputElement>('input[type="radio"]')
    const [name, ...others] = radios.map((radio) => radio.element.name)
    expect(name).not.toBe('')
    expect(others).toEqual([name])
    expect(radios.map((radio) => radio.element.checked)).toEqual([true, false])

    await radios[1]?.setValue()
    expect(wrapper.emitted('update:modelValue')).toEqual([['coffee']])
  })
})

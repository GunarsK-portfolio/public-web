import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ChoiceGroup from './ChoiceGroup.vue'

const options = [
  { value: 'tea', name: 'Tea', text: 'Leaves' },
  { value: 'coffee', name: 'Coffee' },
]

const render = () => mount(ChoiceGroup, { props: { label: 'Drink', options, modelValue: 'tea' } })

describe('ChoiceGroup', () => {
  it('names the group and each choice, with a line about it if there is one', () => {
    const wrapper = render()
    expect(wrapper.get('fieldset > legend').text()).toBe('Drink')
    const parts = wrapper
      .findAll('label')
      .map((label) => label.findAll('span').map((span) => span.text()))
    expect(parts).toEqual([['Tea', 'Leaves'], ['Coffee']])
  })

  it('is one set of radios, so the browser moves the choice with the arrow keys', async () => {
    const wrapper = render()
    const radios = wrapper.findAll<HTMLInputElement>('input[type="radio"]')
    const [name, ...others] = radios.map((radio) => radio.element.name)
    expect(name).not.toBe('')
    expect(others).toEqual([name])
    expect(radios.map((radio) => radio.element.checked)).toEqual([true, false])

    await radios[1]?.setValue()
    expect(wrapper.emitted('update:modelValue')).toEqual([['coffee']])
  })
})

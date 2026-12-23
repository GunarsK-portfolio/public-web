import { describe, it, expect, vi } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'
import { takesEnter } from '../../__tests__/dom'
import AppButton from './AppButton.vue'

const render = (props: InstanceType<typeof AppButton>['$props']) =>
  mount(AppButton, {
    props,
    slots: { default: 'Go' },
    global: { stubs: { RouterLink: RouterLinkStub } },
  })

describe('AppButton', () => {
  it('renders a router link for `to`', () => {
    const wrapper = render({ to: '/projects' })
    expect(wrapper.getComponent(RouterLinkStub).props('to')).toBe('/projects')
  })

  it('renders an external link in a new tab for `href`', () => {
    const link = render({ href: 'https://github.com' }).get('a')
    expect(link.attributes()).toMatchObject({
      href: 'https://github.com',
      target: '_blank',
      rel: 'noopener noreferrer',
    })
  })

  it('stays focusable while loading, but neither submits nor runs its click', async () => {
    const onClick = vi.fn()
    const onSubmit = vi.fn((event: Event) => event.preventDefault())
    const form = document.createElement('form')
    form.addEventListener('submit', onSubmit)
    document.body.append(form)
    const wrapper = mount(AppButton, {
      props: { loading: true, type: 'submit' },
      attrs: { onClick },
      slots: { default: 'Send' },
      attachTo: form,
    })
    const button = wrapper.get('button')
    expect(button.attributes()).toMatchObject({
      type: 'submit',
      'aria-busy': 'true',
      'aria-disabled': 'true',
    })
    expect(button.element.disabled).toBe(false)

    await button.trigger('click')
    expect(onClick).not.toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()

    await wrapper.setProps({ loading: false })
    await button.trigger('click')
    expect(onClick).toHaveBeenCalledOnce()
    expect(onSubmit).toHaveBeenCalledOnce()
    wrapper.unmount()
    form.remove()
  })

  it('is pressed once by an Enter held down, link or button', () => {
    for (const props of [{}, { to: '/projects' }, { href: 'https://github.com' }]) {
      const { element } = render(props)
      expect(takesEnter(element)).toBe(true)
      expect(takesEnter(element, true)).toBe(false)
    }
  })

  it('names an icon-only button', () => {
    expect(render({ label: 'Close' }).get('button').attributes('aria-label')).toBe('Close')
  })
})

import { describe, it, expect } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'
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

  it('renders a button, disabled and busy while loading', () => {
    const button = render({ loading: true, type: 'submit' }).get('button')
    expect(button.attributes()).toMatchObject({ type: 'submit', 'aria-busy': 'true' })
    expect(button.element.disabled).toBe(true)
  })

  it('names an icon-only button', () => {
    expect(render({ label: 'Close' }).get('button').attributes('aria-label')).toBe('Close')
  })
})

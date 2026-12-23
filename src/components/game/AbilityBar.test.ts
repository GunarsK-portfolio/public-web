import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { buttonOf } from '../../__tests__/dom'
import { VITALS } from '../../__tests__/vitals'
import type { HeroClass, Vitals } from '../../game/types'
import AbilityBar from './AbilityBar.vue'

const render = (vitals: Partial<Vitals> = {}, cls: HeroClass = 'wizard') =>
  mount(AbilityBar, {
    props: { cls, vitals: { ...VITALS, second: 'missile', ...vitals } },
    attachTo: document.body,
  })

type Wrapper = ReturnType<typeof render>

const cardOf = (wrapper: Wrapper, name: string) => {
  const id = buttonOf(wrapper, name).attributes('aria-describedby') ?? ''
  return [...(document.getElementById(id)?.querySelectorAll('.ability-bar__line') ?? [])].map(
    ({ textContent }) => textContent
  )
}

describe('AbilityBar', () => {
  it('names the class his five by key, with the level of a locked one, and the potions', () => {
    const wizard = render({ level: 3 })
    expect(wizard.findAll('button').map((button) => button.attributes('aria-label'))).toEqual([
      'Fire Bolt',
      'Magic Missile',
      'Shield',
      'Misty Step, level 4',
      'Fireball, level 5',
      'Hotfix Potion, 2',
    ])
    expect(wizard.findAll('kbd').map((key) => key.text())).toEqual(['1', '2', '3', '4', '5', 'Q'])
    wizard.unmount()

    const fighter = render({}, 'fighter')
    expect(buttonOf(fighter, 'Longsword').exists()).toBe(true)
    fighter.unmount()
  })

  it('says which cannot be used now, and marks the one a right click repeats', () => {
    const wrapper = render({ level: 3, resource: 9, rests: { firebolt: { from: 1, until: 2 } } })
    const isOff = (name: string) => buttonOf(wrapper, name).attributes('aria-disabled') === 'true'
    expect(['Fire Bolt', 'Shield', 'Misty Step', 'Hotfix'].map(isOff)).toEqual([
      true,
      true,
      true,
      false,
    ])
    expect(wrapper.findAll('.ability-bar__mark')).toHaveLength(1)
    expect(buttonOf(wrapper, 'Magic Missile').find('.ability-bar__mark').exists()).toBe(true)
    expect(buttonOf(wrapper, 'Misty Step').text()).toContain('Lv 4')
    expect(buttonOf(wrapper, 'Shield').classes()).toContain('ability-bar__button--spent')
    const isDim = (name: string) => buttonOf(wrapper, name).classes('ability-bar__button--dim')
    // One that only rests has its sweep
    expect(['Fire Bolt', 'Shield', 'Misty Step', 'Hotfix'].map(isDim)).toEqual([
      false,
      true,
      true,
      false,
    ])
    wrapper.unmount()

    for (const needless of [{ potions: 0 }, { health: VITALS.maxHealth }]) {
      const other = render(needless)
      expect(buttonOf(other, 'Hotfix').attributes('aria-disabled')).toBe('true')
      expect(buttonOf(other, 'Hotfix').classes()).toContain('ability-bar__button--dim')
      other.unmount()
    }
  })

  it('sweeps for as long as one rests, anew for each use', async () => {
    const wrapper = render({ rests: { firebolt: { from: 1, until: 1.5 } } })
    const sweep = () => buttonOf(wrapper, 'Fire Bolt').find('.ability-bar__rest')
    const first = sweep().element as HTMLElement
    expect(first.style.animationDuration).toBe('0.5s')

    await wrapper.setProps({
      vitals: { ...VITALS, experience: 60, rests: { firebolt: { from: 1, until: 1.5 } } },
    })
    expect(sweep().element).toBe(first)
    await wrapper.setProps({
      vitals: { ...VITALS, rests: { firebolt: { from: 1.5, until: 2 } } },
    })
    expect(sweep().element).not.toBe(first)
    await wrapper.setProps({ vitals: VITALS })
    expect(sweep().exists()).toBe(false)
    wrapper.unmount()
  })

  it('has a card with the cost, the text and the scrolls, one of which stands in for its level', () => {
    const wrapper = render({ resource: 0, scrolls: 2 })
    expect(cardOf(wrapper, 'Fire Bolt')).toEqual([
      'Fire Bolt',
      'A mote of fire, 1d10 damage. 2d10 from level 5.',
    ])
    expect(cardOf(wrapper, 'Fireball')).toEqual([
      'Fireball',
      '20 mana',
      'A burst of flame, 8d6 to everything nearby.',
      '2 scrolls',
    ])
    expect(buttonOf(wrapper, 'Fireball').attributes()).toMatchObject({ 'aria-label': 'Fireball' })
    expect(buttonOf(wrapper, 'Fireball').attributes('aria-disabled')).toBeUndefined()
    // No cost while a scroll pays
    expect(buttonOf(wrapper, 'Fireball').find('.ability-bar__figure').exists()).toBe(false)
    wrapper.unmount()

    const rich = render({ level: 5, resource: 60, scrolls: 2 })
    expect(buttonOf(rich, 'Fireball').get('.ability-bar__figure').text()).toBe('20')
    rich.unmount()
  })

  it('acts once for a press, a second finger, a key or a screen reader, and not for the right button', async () => {
    const wrapper = render()
    const button = buttonOf(wrapper, 'Fire Bolt')
    // A second finger sends no more than this
    await button.trigger('pointerdown', { button: 0 })
    expect(wrapper.emitted('use')).toEqual([['firebolt']])
    await button.trigger('click', { detail: 1, pointerType: 'touch' })
    expect(wrapper.emitted('use')).toHaveLength(1)

    await button.trigger('pointerdown', { button: 2 })
    expect(wrapper.emitted('use')).toHaveLength(1)

    await buttonOf(wrapper, 'Hotfix').trigger('click', { detail: 0 })
    expect(wrapper.emitted('use')).toEqual([['firebolt'], ['potion']])

    // A screen reader's press in Firefox is a click alone
    await buttonOf(wrapper, 'Shield').trigger('click', { detail: 1, pointerType: '' })
    expect(wrapper.emitted('use')).toEqual([['firebolt'], ['potion'], ['shield']])
    wrapper.unmount()
  })
})

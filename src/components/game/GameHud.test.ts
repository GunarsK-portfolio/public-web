import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { after, useFakeClock } from '../../__tests__/clock'
import { found } from '../../__tests__/found'
import { VITALS } from '../../__tests__/vitals'
import type { MapView } from '../../game/types'
import AppTooltip from '../shared/AppTooltip.vue'
import GameHud from './GameHud.vue'

const map: MapView = {
  width: 3,
  height: 2,
  cells: [null, 'wall', null, 'lit', 'floor', 'water'],
  hero: { x: 0.5, y: 1.5 },
  marks: [
    { x: 1.5, y: 1.5, isRead: false },
    { x: 2.5, y: 1.5, isRead: true },
  ],
  foes: [{ x: 1.5, y: 0.5 }],
}

const render = () =>
  mount(GameHud, {
    props: {
      cls: 'fighter',
      vitals: VITALS,
      map,
      target: { title: 'Lectern', about: 'About me' },
      banner: { title: 'The descent', about: 'Who I am' },
      paused: false,
      refusals: 0,
    },
    attachTo: document.body,
  })

// What paints the canvases in a part of the HUD
const pensOf = (wrapper: ReturnType<typeof render>, part: string) =>
  wrapper
    .findAll<HTMLCanvasElement>(`${part} canvas`)
    .map(({ element }) => element.getContext('2d') as CanvasRenderingContext2D)

useFakeClock()

// How many pictures of the globes are drawn in that time
const drawnIn = (pens: CanvasRenderingContext2D[], ms: number) => {
  for (const pen of pens) vi.mocked(pen.putImageData).mockClear()
  vi.advanceTimersByTime(ms)
  return pens.reduce((sum, pen) => sum + vi.mocked(pen.putImageData).mock.calls.length, 0)
}

describe('GameHud', () => {
  it('has a named meter for each globe, with the exact figure on focus', async () => {
    const wrapper = render()
    const meters = wrapper.findAll('[role="meter"]')
    expect(meters.map((meter) => meter.attributes('aria-label'))).toEqual([
      'Health',
      'Experience',
      'Stamina',
    ])
    expect(meters[0]?.attributes()).toMatchObject({
      'aria-valuemin': '0',
      'aria-valuenow': '27',
      'aria-valuemax': '34',
      'aria-valuetext': '27 / 34',
    })

    const [life, experience] = wrapper.findAll('[role="tooltip"]')
    expect(life?.isVisible()).toBe(false)
    await meters[0]?.trigger('focusin')
    expect(life?.isVisible()).toBe(true)
    expect(life?.text()).toBe('Health 27 / 34')
    expect(experience?.text()).toBe('Experience 50 / 300')
  })

  it('shows a figure for a moment at a tap, and no card of an ability over the fight', () => {
    const taps = render()
      .findAllComponents(AppTooltip)
      .map((tip) => tip.props('tap'))
    const abilities = Array<string>(6).fill('nothing')
    expect(taps).toEqual(['brief', 'brief', ...abilities, 'brief'])
  })

  it('shows how far the hero is on the way from his level to the next, if there is one', async () => {
    const wrapper = render()
    const bar = wrapper.get('.experience-bar')
    const width = () => bar.get<HTMLElement>('.meter-bar__fill').element.style.width
    await wrapper.setProps({ vitals: { ...VITALS, level: 3, experience: 1350 } })
    expect(bar.text()).toContain('Level 3')
    expect(width()).toBe('25%')
    expect(bar.get('[role="meter"]').attributes()).toMatchObject({
      'aria-valuemin': '900',
      'aria-valuenow': '1350',
      'aria-valuemax': '2700',
      'aria-valuetext': '1350 / 2700',
    })

    await wrapper.setProps({ vitals: { ...VITALS, level: 5, experience: 6500 } })
    expect(width()).toBe('100%')
    expect(bar.get('[role="meter"]').attributes('aria-valuetext')).toBe('6500')
  })

  it('pulses the life globe below three tenths, and lets it glow while something helps him', async () => {
    const wrapper = render()
    const lit = () => wrapper.findAll('.resource-orb').map((orb) => orb.classes().slice(1))
    expect(lit()).toEqual([[], []])
    await wrapper.setProps({ vitals: { ...VITALS, health: 10, resource: 0 } })
    expect(lit()).toEqual([['resource-orb--low'], []])
    for (const aid of ['shield', 'surge'] as const) {
      await wrapper.setProps({ vitals: { ...VITALS, aid } })
      expect(lit()).toEqual([['resource-orb--aided'], []])
    }
  })

  it('shakes the globe that has not enough, once for each time', async () => {
    const wrapper = render()
    for (const refusals of [1, 2]) await wrapper.setProps({ refusals })
    const shaken = vi.mocked(Element.prototype.animate).mock.contexts as Element[]
    expect(shaken.map((orb) => orb.getAttribute('aria-label'))).toEqual(['Stamina', 'Stamina'])
  })

  it('leaves the focus with the hero and opens no menu of the browser at a press on the foot', () => {
    const wrapper = render()
    const parts = ['.resource-orb', '.experience-bar', '.ability-bar__button']
    for (const part of parts)
      for (const kind of ['mousedown', 'contextmenu']) {
        const event = new MouseEvent(kind, { bubbles: true, cancelable: true })
        wrapper.get(part).element.dispatchEvent(event)
        expect(event.defaultPrevented, `${kind} on ${part}`).toBe(true)
      }
  })

  it('turns the globes twelve times a second, and not while paused or gone', async () => {
    const wrapper = render()
    const globes = pensOf(wrapper, '.resource-orb')
    const drawn = drawnIn(globes, 1000)
    expect(drawn).toBeGreaterThanOrEqual(22)
    expect(drawn).toBeLessThanOrEqual(24)

    await wrapper.setProps({ paused: true })
    expect(drawnIn(globes, 1000)).toBe(0)

    await wrapper.setProps({ paused: false })
    expect(drawnIn(globes, 1000)).toBeGreaterThan(0)
    wrapper.unmount()
    expect(drawnIn(globes, 1000)).toBe(0)
  })

  it('draws the globes only as they change with reduced motion', async () => {
    vi.mocked(window.matchMedia).mockReturnValueOnce({ matches: true } as MediaQueryList)
    vi.mocked(window.matchMedia).mockReturnValueOnce({ matches: true } as MediaQueryList)
    const wrapper = render()
    const globes = pensOf(wrapper, '.resource-orb')
    expect(drawnIn(globes, 1000)).toBe(0)

    await wrapper.setProps({ vitals: { ...VITALS, health: 10 } })
    expect(globes[0]?.putImageData).toHaveBeenCalledTimes(1)
    expect(globes[1]?.putImageData).not.toHaveBeenCalled()

    // Its edge changes for a moment instead of a shake
    const orb = wrapper.findAll('.resource-orb')[1]
    await wrapper.setProps({ refusals: 1 })
    expect(orb?.classes()).toContain('resource-orb--refused')
    await after(300)
    expect(orb?.classes()).not.toContain('resource-orb--refused')
  })

  it('draws each known cell, the monsters, the marks and the hero, hidden from screen readers', async () => {
    const wrapper = render()
    expect(wrapper.get('.mini-map').attributes('aria-hidden')).toBe('true')
    const pen = found(pensOf(wrapper, '.mini-map')[0], 'map')
    const painted = vi.mocked(pen.fillRect).mock.calls
    expect(painted).toEqual([
      // Under each cell its edge
      [1, -1, 4, 4],
      [-1, 1, 4, 4],
      [1, 1, 4, 4],
      [3, 1, 4, 4],
      [2, 0, 2, 2],
      [0, 2, 2, 2],
      [2, 2, 2, 2],
      [4, 2, 2, 2],
      [2, 0, 3, 3],
      [2, 2, 3, 3],
      [4, 2, 3, 3],
      [0, 2, 3, 3],
    ])

    painted.length = 0
    await wrapper.setProps({ map: { ...map, marks: [], foes: [] } })
    expect(painted).toHaveLength(9)
  })

  it('names what the hero is at', async () => {
    const wrapper = render()
    const readout = wrapper.get('.target-readout')
    expect(readout.findAll('p').map((line) => line.text())).toEqual(['Lectern', 'About me'])
    expect(readout.find('[role="meter"]').exists()).toBe(false)

    const monster = { title: 'Legacy Code', about: 'Skeleton', health: 9, maxHealth: 17 }
    await wrapper.setProps({ target: monster })
    expect(readout.text()).toBe('Legacy CodeSkeleton')
    expect(readout.get('[role="meter"]').attributes()).toMatchObject({
      'aria-label': 'Health',
      'aria-valuenow': '9',
      'aria-valuemax': '17',
    })

    await wrapper.setProps({ target: undefined })
    expect(readout.text()).toBe('')
  })
})

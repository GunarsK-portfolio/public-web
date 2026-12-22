import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { useFakeClock } from '../../__tests__/clock'
import type { MapView } from '../../game/types'
import GameHud from './GameHud.vue'

const map: MapView = {
  width: 3,
  height: 2,
  cells: [null, 'wall', null, 'lit', 'floor', null],
  hero: { x: 0.5, y: 1.5 },
  marks: [
    { x: 1.5, y: 1.5, isRead: false },
    { x: 2.5, y: 1.5, isRead: true },
  ],
}

const render = () =>
  mount(GameHud, {
    props: {
      cls: 'fighter',
      vitals: { health: 27, maxHealth: 34, resource: 20, maxResource: 20 },
      map,
      target: { title: 'Lectern', about: 'About me' },
      card: { title: 'The descent', about: 'Who I am' },
      paused: false,
    },
    attachTo: document.body,
  })

const pen = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D

useFakeClock()

// How many pictures of a globe are drawn in that time
const drawnIn = (ms: number) => {
  const pictures = vi.mocked(pen.putImageData).mock.calls
  pictures.length = 0
  vi.advanceTimersByTime(ms)
  return pictures.length
}

describe('GameHud', () => {
  it('has a named meter for each globe, with the exact figure on focus', async () => {
    const wrapper = render()
    const meters = wrapper.findAll('[role="meter"]')
    expect(meters.map((meter) => meter.attributes('aria-label'))).toEqual(['Hit points', 'Stamina'])
    expect(meters[0]?.attributes()).toMatchObject({
      'aria-valuemin': '0',
      'aria-valuenow': '27',
      'aria-valuemax': '34',
      'aria-valuetext': '27 / 34',
    })

    const tip = wrapper.get('[role="tooltip"]')
    expect(tip.isVisible()).toBe(false)
    await meters[0]?.trigger('focusin')
    expect(tip.isVisible()).toBe(true)
    expect(tip.text()).toBe('Hit points 27 / 34')
    wrapper.unmount()
  })

  it('turns the globes twelve times a second, and not while paused or gone', async () => {
    const wrapper = render()
    const drawn = drawnIn(1000)
    expect(drawn).toBeGreaterThanOrEqual(22)
    expect(drawn).toBeLessThanOrEqual(24)

    await wrapper.setProps({ paused: true })
    expect(drawnIn(1000)).toBe(0)

    await wrapper.setProps({ paused: false })
    expect(drawnIn(1000)).toBeGreaterThan(0)
    wrapper.unmount()
    expect(drawnIn(1000)).toBe(0)
  })

  it('draws the globes only as they change with reduced motion', async () => {
    vi.mocked(window.matchMedia).mockReturnValueOnce({ matches: true } as MediaQueryList)
    vi.mocked(window.matchMedia).mockReturnValueOnce({ matches: true } as MediaQueryList)
    const wrapper = render()
    expect(drawnIn(1000)).toBe(0)

    await wrapper.setProps({
      vitals: { health: 10, maxHealth: 34, resource: 20, maxResource: 20 },
    })
    expect(pen.putImageData).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('draws each known cell, the marks and the hero, hidden from screen readers', async () => {
    const wrapper = render()
    expect(wrapper.get('.mini-map').attributes('aria-hidden')).toBe('true')
    const painted = vi.mocked(pen.fillRect).mock.calls
    expect(painted).toEqual([
      [2, 0, 2, 2],
      [0, 2, 2, 2],
      [2, 2, 2, 2],
      [2, 2, 3, 3],
      [4, 2, 3, 3],
      [0, 2, 3, 3],
    ])

    painted.length = 0
    await wrapper.setProps({ map: { ...map, marks: [] } })
    expect(painted).toHaveLength(4)
    wrapper.unmount()
  })

  it('names what the hero is at', async () => {
    const wrapper = render()
    const readout = wrapper.get('.target-readout')
    expect(readout.findAll('p').map((line) => line.text())).toEqual(['Lectern', 'About me'])
    await wrapper.setProps({ target: undefined })
    expect(readout.text()).toBe('')
    wrapper.unmount()
  })
})

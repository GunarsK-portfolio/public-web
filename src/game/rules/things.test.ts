import { describe, expect, it, vi } from 'vitest'
import { map } from '../../__tests__/map'
import { Thing, type ThingOptions } from './things'

const { walk } = map('.....', '.....', '.....')
const STEP = 1 / 60

function flying(options: ThingOptions, seconds: number) {
  const thing = new Thing('speck', { x: 2.5, y: 1.5, ...options })
  for (let t = 0; t < seconds && !thing.isGone; t += STEP) thing.step(STEP, walk)
  return thing
}

describe('Thing', () => {
  it('flies, turns and slows down by itself', () => {
    const free = flying({ vx: 1, spin: 2 }, 1)
    expect([free.x, free.y, free.turn].map((value) => Math.round(value * 10) / 10)).toEqual([
      3.5, 1.5, 2,
    ])
    expect(flying({ vx: 1, drag: 2 }, 1).x).toBeLessThan(3)
  })

  it('comes down, bounces lower and lies still, and tells each fall', () => {
    const falls: number[] = []
    const thing = flying(
      { height: 40, gravity: 400, bounce: 0.5, onLand: (_, speed) => falls.push(speed) },
      3
    )
    expect(thing).toMatchObject({ height: 0, rise: 0 })
    expect(falls.length).toBeGreaterThan(2)
    expect(falls).toEqual([...falls].sort((a, b) => b - a))
  })

  it('turns back at a wall as wide as it is, and passes one without a width', () => {
    const onWall = vi.fn()
    const back = flying({ vx: 4, walls: 0.2, bounce: 0.5, onWall }, 1)
    expect(back.vx).toBe(-2)
    expect(back.x).toBeLessThan(4.8)
    expect(onWall).toHaveBeenCalledWith(back, { x: 4, y: 0 })
    expect(flying({ vx: 4 }, 1).x).toBeGreaterThan(6)
  })

  it('fades at the end of its life, or sooner once it is told to go', () => {
    const thing = flying({ life: 2, fade: 1, alpha: 0.8 }, 1.5)
    expect(thing.opacity).toBeCloseTo(0.4, 1)
    const cut = flying({}, 1)
    cut.end(0.5)
    for (let t = 0; t < 0.25; t += STEP) cut.step(STEP, walk)
    expect(cut.opacity).toBeCloseTo(0.5, 1)
    for (let t = 0; t < 0.3; t += STEP) cut.step(STEP, walk)
    expect(cut.isGone).toBe(true)
  })

  it('fades on from as it is when it is told to go, whatever fade it has', () => {
    for (const [seconds, fade] of [
      [1, 1],
      [3.5, 1],
      [3.9, 1],
      [3.9, 0],
    ] as const) {
      const thing = flying({ life: 4, fade }, seconds)
      const { opacity } = thing
      thing.end()
      expect(thing.opacity).toBeCloseTo(opacity)
      const { age } = thing
      while (!thing.isGone) {
        const before = thing.opacity
        thing.step(STEP, walk)
        expect(thing.opacity).toBeLessThan(before)
      }
      expect(thing.age - age).toBeLessThan(0.3)
    }
  })

  it('is gone as soon as its own step says so', () => {
    const thing = flying({ each: ({ age }) => age > 0.5 }, 2)
    expect(thing.isGone).toBe(true)
    expect(thing.age).toBeLessThan(0.6)
  })
})

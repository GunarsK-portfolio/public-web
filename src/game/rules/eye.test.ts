import { describe, expect, it } from 'vitest'
import { Eye } from './eye'

// The hero's pace along a wall, across the screen: never a whole pixel a picture
const PIXELS_A_SECOND = 49.6

// Follows a hero walking right, then standing or walking back; no two pictures of a real screen cover quite the same time
function walk(rate: number, seconds: number, after = 0, way = 0) {
  const eye = new Eye()
  const seen: number[] = []
  const eyes: number[] = []
  let x = 0
  eye.follow({ x, y: 0 }, 0)
  for (let t = 0; t < (seconds + after) * rate; t++) {
    const dt = (t % 2 ? 0.9 : 1.1) / rate
    x += PIXELS_A_SECOND * dt * (t < seconds * rate ? 1 : way)
    eye.follow({ x, y: 0 }, dt)
    seen.push(Math.round(x) - eye.x)
    eyes.push(eye.x)
  }
  return { eye, x, seen, eyes }
}

const inOrder = (numbers: number[]) => [...numbers].sort((a, b) => a - b)

describe('Eye', () => {
  it('starts on its target', () => {
    const eye = new Eye()
    eye.follow({ x: 700.4, y: 300.6 }, 0.016)
    expect([eye.x, eye.y, eye.isSettled]).toEqual([700, 301, true])
  })

  it('trails a walk by the same distance on every screen', () => {
    const [slow, fast] = [walk(30, 2), walk(144, 2)].map(({ seen }) => seen.at(-1))
    expect(Math.abs((slow ?? 0) - (fast ?? 0))).toBeLessThanOrEqual(1)
  })

  it('keeps the hero in one place on the screen once it trails him', () => {
    const { seen } = walk(60, 3)
    expect(new Set(seen.slice(60)).size).toBe(1)
  })

  it.each([30, 60, 83, 144])(
    'never steps back, nor does he on the screen, at %i a second',
    (rate) => {
      const { seen, eyes } = walk(rate, 2, 1)
      expect(eyes).toEqual(inOrder(eyes))
      const walked = seen.slice(0, 2 * rate)
      const stood = seen.slice(2 * rate)
      expect(walked).toEqual(inOrder(walked))
      expect(stood).toEqual(inOrder(stood).reverse())
    }
  )

  it.each([30, 60, 83, 144])('turns round once when he does, at %i a second', (rate) => {
    // From several places within a pixel
    for (const seconds of [1, 1.05, 1.1, 1.15, 1.2]) {
      const { eyes } = walk(rate, seconds, 1, -1)
      const turn = eyes.indexOf(Math.max(...eyes))
      expect(eyes.slice(0, turn)).toEqual(inOrder(eyes.slice(0, turn)))
      expect(eyes.slice(turn)).toEqual(inOrder(eyes.slice(turn)).reverse())
    }
  })

  it('catches up and settles when he stands', () => {
    const { eye, x } = walk(60, 1, 1)
    expect(eye.isSettled).toBe(true)
    expect(eye.x).toBe(Math.round(x))
  })
})

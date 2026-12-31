import { describe, expect, it } from 'vitest'
import { Eye, upFor } from './eye'

// The hero's pace along a wall, across the screen: never a whole pixel a picture
const PIXELS_A_SECOND = 49.6
const RATES = [30, 60, 83, 144]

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

  it.each(RATES)('never steps back, nor does he on the screen, at %i a second', (rate) => {
    const { seen, eyes } = walk(rate, 2, 1)
    expect(eyes).toEqual(inOrder(eyes))
    const walked = seen.slice(0, 2 * rate)
    const stood = seen.slice(2 * rate)
    expect(walked).toEqual(inOrder(walked))
    expect(stood).toEqual(inOrder(stood).reverse())
  })

  it.each(RATES)('turns round once when he does, at %i a second', (rate) => {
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

  it('looks up and, slower, down again without a jump', () => {
    const eye = new Eye()
    const seen: number[] = []
    const look = (up: number, seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        eye.follow({ x: 0, y: 0 }, 1 / 60, up)
        seen.push(eye.y)
      }
    }
    look(0, 0.1)
    look(30, 1)
    expect(eye.y).toBe(-30)
    look(0, 1)
    expect(eye.y).toBeLessThan(-12)
    look(0, 2)
    expect(eye).toMatchObject({ y: 0, isSettled: true })
    expect(seen.every((y, i) => Math.abs(y - (seen[i - 1] ?? 0)) <= 2)).toBe(true)
  })
})

describe('upFor', () => {
  const hero = { x: 5, y: 5 }
  const [above, below] = [
    { x: 4, y: 4 },
    { x: 7, y: 7 },
  ]

  it('looks further up in a low window while a boss near him stands above him', () => {
    expect(upFor(234, hero, [above, below])).toBeGreaterThan(30)
    expect(upFor(234, hero, [below])).toBe(0)
    expect(upFor(234, { x: 12, y: 12 }, [above])).toBe(0)
    expect(upFor(234, hero, [])).toBe(0)
  })

  it('keeps his feet above the abilities in the lowest', () => {
    expect(upFor(180, hero, [above])).toBe(6)
    expect(upFor(140, hero, [above])).toBe(0)
  })

  it('looks no other way in one that shows enough', () => {
    expect(upFor(390, hero, [above])).toBe(0)
  })
})

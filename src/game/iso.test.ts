import { describe, expect, it } from 'vitest'
import { depthAt, directionOf, toScreen, toWorld } from './iso'

describe('iso', () => {
  it('turns a screen point back into the cell it came from', () => {
    const { x, y } = toScreen(12.5, 3.25)
    expect(toWorld(x, y)).toEqual({ x: 12.5, y: 3.25 })
  })

  it('draws the nearer cell later', () => {
    expect(depthAt(5, 5)).toBeGreaterThan(depthAt(5, 4))
  })

  it.each([
    [0, 1, 0],
    [1, 1, 1],
    [1, 0, 2],
    [0, -1, 4],
    [-1, 0, 6],
    [-1, 1, 7],
  ])('faces (%i, %i) with direction %i', (dx, dy, direction) => {
    expect(directionOf(dx, dy)).toBe(direction)
  })
})

import { describe, expect, it } from 'vitest'
import { depthAt, directionOf, toScreen, toWorld } from './iso'

describe('iso', () => {
  it('turns a screen point back into the cell it came from', () => {
    const point = { x: 12.5, y: 3.25 }
    expect(toWorld(toScreen(point))).toEqual(point)
  })

  it('draws the nearer cell later', () => {
    expect(depthAt({ x: 5, y: 5 }, 'flat')).toBeGreaterThan(depthAt({ x: 5, y: 4 }, 'prop'))
  })

  it.each([
    [0, 1, 0],
    [1, 1, 1],
    [1, 0, 2],
    [0, -1, 4],
    [-1, 0, 6],
    [-1, 1, 7],
  ])('faces (%i, %i) with direction %i', (x, y, direction) => {
    expect(directionOf({ x, y })).toBe(direction)
  })
})

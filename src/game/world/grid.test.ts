import { describe, expect, it } from 'vitest'
import { found } from '../../__tests__/found'
import { map } from '../../__tests__/map'
import { generate } from './generate'
import { canStand, canStep, findPath, look, walkOn } from './grid'

describe('findPath', () => {
  it('walks round a wall without cutting its corners', () => {
    const { walk } = map('....', '.##.', '....')
    const path = findPath(walk, { x: 0, y: 0 }, { x: 3, y: 2 })
    expect(path).toHaveLength(5)
    expect(path?.at(-1)).toEqual({ x: 3, y: 2 })
    expect(path?.every(({ x, y }) => walk(x, y))).toBe(true)
  })

  it('squeezes through no diagonal gap', () => {
    const { walk } = map('.#', '#.')
    expect(findPath(walk, { x: 0, y: 0 }, { x: 1, y: 1 })).toBeNull()
  })

  it('has no way onto a wall, and none to walk when already there', () => {
    const { walk } = map('.#')
    expect(findPath(walk, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeNull()
    expect(findPath(walk, { x: 0, y: 0 }, { x: 0, y: 0 })).toEqual([])
  })
})

describe('canStand and canStep', () => {
  const { walk } = map('...', '.#.', '...')

  it('keeps a body its radius away from a wall', () => {
    expect(canStand(walk, { x: 0.5, y: 1.5 }, 0.3)).toBe(true)
    expect(canStand(walk, { x: 0.8, y: 1.5 }, 0.3)).toBe(false)
  })

  it('lets a body caught on furniture step onto open floor, and no other body', () => {
    const to = { x: 0.8, y: 1.5 }
    expect(canStep(walk, { x: 0.5, y: 1.5 }, to, 0.3)).toBe(false)
    expect(canStep(walk, { x: 0.9, y: 1.5 }, to, 0.3)).toBe(true)
    expect(canStep(walk, { x: 0.9, y: 1.5 }, { x: 1.1, y: 1.5 }, 0.3)).toBe(false)
  })
})

describe('walkOn', () => {
  it('stops at the seal and keeps out of the lair until it opens', () => {
    const level = generate(1, 'crypt', { projects: 0 })
    const cell = found(level.seal[0], 'seal')
    const { lair } = level
    let isOpen = false
    const walk = walkOn(level, () => isOpen)
    expect(walk(cell.x, cell.y)).toBe(false)
    expect(walk(lair.cx, lair.cy)).toBe(false)
    isOpen = true
    expect(walk(cell.x, cell.y)).toBe(true)
    expect(walk(lair.cx, lair.cy)).toBe(true)
  })
})

describe('look', () => {
  function sight(rows: string[], origin: { x: number; y: number }, radius = 9) {
    const { walk, size } = map(...rows)
    const seen = new Uint8Array(size.width * size.height)
    look(size, (x, y) => !walk(x, y), origin, radius, seen)
    return rows.map((_, y) => [...seen.slice(y * size.width, (y + 1) * size.width)].join(''))
  }

  it('sees a whole empty room', () => {
    expect(sight(['.....', '.....', '.....'], { x: 2, y: 1 })).toEqual(['11111', '11111', '11111'])
  })

  it('sees a wall, and nothing behind it', () => {
    expect(sight(['.....', '#####', '.....'], { x: 2, y: 0 })).toEqual(['11111', '11111', '00000'])
  })

  it('reaches as far as its radius', () => {
    expect(sight(['.........'], { x: 0, y: 0 }, 4)).toEqual(['111100000'])
  })
})

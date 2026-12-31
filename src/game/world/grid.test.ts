import { describe, expect, it } from 'vitest'
import { found } from '../../__tests__/found'
import { crypt, map } from '../../__tests__/map'
import { HERO_RADIUS } from '../rules/hero'
import { generate } from './generate'
import { canStand, canStep, findPath, fitNear, look, spotBefore, walkOn, wayFrom } from './grid'
import type { Spawn } from './level'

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

describe('wayFrom and fitNear', () => {
  const { walk } = map('.....', '...#.', '.....')

  it('tells how far a body gets that way, and whether something stops it', () => {
    const right = { x: 1, y: 0 }
    expect(wayFrom(walk, { x: 0.5, y: 0.5 }, right, 3, 0.2)).toMatchObject({
      x: 3.5,
      far: 3,
      isStopped: false,
    })
    const stopped = wayFrom(walk, { x: 0.5, y: 1.5 }, right, 3, 0.2)
    expect(stopped.isStopped).toBe(true)
    expect(stopped.x).toBeGreaterThan(2.5)
    expect(stopped.x).toBeLessThanOrEqual(2.8)
  })

  it('puts a body where it is, or as near to that as it fits', () => {
    const free = { x: 1.2, y: 1.3 }
    expect(fitNear(walk, free, 0.3)).toEqual(free)
    // Off what stands below it, without a step to the side
    expect(fitNear(walk, { x: 3.4, y: 0.95 }, 0.3)).toEqual({ x: 3.4, y: expect.closeTo(0.69) })
    // Out of its cell on the shorter way
    expect(fitNear(walk, { x: 3.1, y: 1.4 }, 0.3)).toEqual({ x: expect.closeTo(2.69), y: 1.4 })
    expect(fitNear(walk, { x: 3.1, y: 1.4 }, 0)).toEqual({ x: expect.closeTo(2.99), y: 1.4 })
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

describe('spotBefore', () => {
  const boss = { kind: 'creep', x: 0, y: 1 } as const
  const spotIn = (rows: string[], away: number, others: Spawn[] = []) =>
    spotBefore(crypt(rows, [boss, ...others]).level, boss, away, HERO_RADIUS)

  it('is the free cell nearest to so far from a monster', () => {
    expect(spotIn(['#######', '.......', '#######'], 5)).toEqual({ x: 5.5, y: 1.5 })
    expect(spotIn(['#######', '.......', '#######'], 3.9)).toEqual({ x: 4.5, y: 1.5 })
  })

  it('is not beside another monster, where there is room', () => {
    const knight = { kind: 'opinion', x: 5, y: 1 } as const
    const room = ['.......', '.......', '.......', '.......', '.......']
    expect(spotIn(room, 5, [knight])).toEqual({ x: 4.5, y: 4.5 })
    expect(spotIn(['#######', '.......', '#######'], 4.6, [knight])).toEqual({ x: 4.5, y: 1.5 })
  })

  it('is in the passage with one that stands in none of the rooms', () => {
    const { level } = crypt(['.......'], [boss])
    level.room.fill(-1)
    expect(spotBefore(level, { x: 1, y: 0 }, 4, HERO_RADIUS)).toEqual({ x: 5.5, y: 0.5 })
  })

  it('is on the side of the camera where two are as near', () => {
    const { level } = crypt(['.....', '.....', '.....', '.....', '.....'])
    expect(spotBefore(level, { x: 2, y: 2 }, 2, HERO_RADIUS)).toEqual({ x: 2.5, y: 4.5 })
  })

  it('has a way to it clear for his whole body, unless that would put him far too near', () => {
    expect(spotIn(['.......', '...o...', '.......'], 3.9)).toEqual({ x: 2.5, y: 2.5 })
    expect(spotIn(['.......', '...o...', '.......'], 5)).toEqual({ x: 5.5, y: 1.5 })
    expect(spotIn(['#######', '.oo....', '#######'], 5)).toEqual({ x: 5.5, y: 1.5 })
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

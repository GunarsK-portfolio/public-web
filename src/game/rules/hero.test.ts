import { describe, expect, it } from 'vitest'
import { map } from '../../__tests__/map'
import { distance, type Point } from '../iso'
import { Hero, HERO_RADIUS } from './hero'

const { walk } = map('.......', '...#...', '...#...', '...#...', '.......')
const FRAME = 1 / 60

const heroAt = (x: number, y: number) => new Hero({ x, y }, walk, 2)

function run(hero: Hero, seconds: number, steer: Point | null = null) {
  for (let t = 0; t < seconds; t += FRAME) hero.update(FRAME, steer)
}

describe('Hero', () => {
  it('walks round a wall to the clicked point and stands still there', () => {
    const hero = heroAt(1.5, 2.5)
    hero.goTo({ x: 5.6, y: 2.4 })
    run(hero, 4)
    expect(distance(hero, { x: 5.6, y: 2.4 })).toBeLessThan(0.03)
    expect(hero.isWalking).toBe(false)
  })

  it('goes to the floor beside a clicked wall, on its own side', () => {
    const hero = heroAt(1.5, 2.5)
    hero.goTo({ x: 3.5, y: 2.5 })
    run(hero, 2)
    expect(hero.cell).toEqual({ x: 2, y: 2 })
  })

  it('steps to the middle of its cell for a wall clicked right beside it', () => {
    const hero = heroAt(2.05, 2.5)
    hero.goTo({ x: 3.5, y: 2.5 })
    run(hero, 1)
    expect(distance(hero, { x: 2.5, y: 2.5 })).toBeLessThan(0.03)
  })

  it('keeps to its path through a picture that covers no time', () => {
    const hero = heroAt(1.5, 2.5)
    hero.goTo({ x: 5.5, y: 2.5 })
    hero.update(0, null)
    expect(hero.isWalking).toBe(true)
    run(hero, 4)
    expect(hero.cell).toEqual({ x: 5, y: 2 })
  })

  it('stays where it is when no floor is near the click', () => {
    const hero = heroAt(1.5, 2.5)
    hero.goTo({ x: 20, y: 20 })
    run(hero, 1)
    expect(hero).toMatchObject({ x: 1.5, y: 2.5, isWalking: false })
  })

  it('slides along a wall under the keys and never into it', () => {
    const hero = heroAt(2.5, 1.5)
    run(hero, 0.5, { x: 1, y: 1 })
    expect(hero.y).toBeGreaterThan(2.3)
    expect(hero.x).toBeLessThanOrEqual(3 - HERO_RADIUS)
  })

  it('stands when the keys push straight into a wall, and steps only what it slides', () => {
    const hero = heroAt(2.5, 2.5)
    run(hero, 0.5, { x: 1, y: 0 })
    const { gait, x, y } = hero
    run(hero, 0.5, { x: 1, y: 0 })
    expect(hero).toMatchObject({ isWalking: false, gait, x, y })

    run(hero, 0.2, { x: 1, y: 1 })
    expect(hero.gait - gait).toBeCloseTo((hero.y - y) / hero.stride)
  })

  it('lets the keys take over from a path', () => {
    const hero = heroAt(1.5, 2.5)
    hero.goTo({ x: 5.5, y: 2.5 })
    hero.update(FRAME, { x: 0, y: 1 })
    run(hero, 1)
    expect(hero.cell).toEqual({ x: 1, y: 2 })
  })

  it('covers 3.1 cells a second, diagonals too, and its feet keep to its stride', () => {
    const hero = heroAt(0.5, 0.5)
    hero.update(0.1, { x: 1, y: 0 })
    expect(hero.x).toBeCloseTo(0.81)
    expect(hero.gait).toBeCloseTo(0.155)
    hero.update(0.1, { x: 1, y: 1 })
    expect(distance(hero, { x: 0.81, y: 0.5 })).toBeCloseTo(0.31)
  })

  it('flashes when it is hit, and flinches a little longer', () => {
    const hero = heroAt(1.5, 2.5)
    hero.react()
    expect(hero.flash).toBeGreaterThan(0)
    run(hero, 0.15)
    expect(hero.flash).toBe(0)
    expect(hero.flinch).toBeGreaterThan(0)
    run(hero, 0.15)
    expect(hero.isOnTheMove).toBe(false)
  })

  it('faces the way it walks', () => {
    const hero = heroAt(1.5, 2.5)
    hero.update(FRAME, { x: -1, y: 0 })
    expect(hero.direction).toBe(6)
    hero.face({ x: 1.5, y: 9 })
    expect(hero.direction).toBe(0)
  })
})

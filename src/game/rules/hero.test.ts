import { describe, expect, it } from 'vitest'
import { map } from '../../__tests__/map'
import { distance, type Point } from '../iso'
import { Hero, HERO_RADIUS } from './hero'

const { walk } = map('.......', '...#...', '...#...', '...#...', '.......')
const FRAME = 1 / 60

const heroAt = (x: number, y: number) => new Hero({ x, y }, walk)

function run(hero: Hero, seconds: number, steer: Point | null = null) {
  for (let t = 0; t < seconds; t += FRAME) hero.update(FRAME, steer)
}

describe('Hero', () => {
  const WALL = { x: 3.5, y: 2.5 }

  // The nearest floor to the wall is as near on either side
  it.each([
    ['walks round a wall to the clicked point', 1.5, { x: 5.6, y: 2.4 }, { x: 5.6, y: 2.4 }],
    ['goes to the floor beside a clicked wall, on its own side', 5.5, WALL, { x: 4.5, y: 2.5 }],
    ['steps to the middle of its cell for a wall right beside it', 2.05, WALL, { x: 2.5, y: 2.5 }],
    [
      'stays where it is when no floor is near the click',
      1.5,
      { x: 20, y: 20 },
      { x: 1.5, y: 2.5 },
    ],
  ])('%s', (_, x, click, end) => {
    const hero = heroAt(x, 2.5)
    hero.goTo(click)
    run(hero, 4)
    expect(distance(hero, end)).toBeLessThan(0.03)
    expect(hero.isWalking).toBe(false)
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
    expect(hero.gait - gait).toBeCloseTo(hero.y - y)
  })

  it('is thrown off his feet with a hop, as far as a wall lets him, and steers nothing meanwhile', () => {
    const hero = heroAt(5.5, 0.5)
    hero.goTo({ x: 1.5, y: 0.5 })
    hero.throw({ x: 0, y: 1 }, 2, 10, 12)
    expect(hero).toMatchObject({ isThrown: true, isBusy: true })
    run(hero, 0.1, { x: 1, y: 0 })
    expect(hero.lift).toBeGreaterThan(8)
    run(hero, 0.2)
    expect(hero).toMatchObject({ isThrown: false, lift: 0, x: 5.5 })
    expect(hero.y).toBeCloseTo(2.5)
    run(hero, 1)
    expect(hero.isWalking).toBe(false)

    hero.throw({ x: -1, y: 0 }, 3, 10, 12)
    run(hero, 1)
    expect(hero.x).toBeGreaterThanOrEqual(4 + HERO_RADIUS)
    expect(hero.isThrown).toBe(false)
  })

  it('goes from where he lands to where he was sent on the way there', () => {
    const { walk } = map('...............', '...............')
    const hero = new Hero({ x: 1.5, y: 0.5 }, walk)
    hero.throw({ x: 1, y: 0 }, 6, 20, 8)
    hero.update(FRAME, null)
    hero.goTo({ x: 12.5, y: 0.5 })
    for (let i = 0; i < 200; i++) {
      const { x } = hero
      hero.update(FRAME, null)
      expect(hero.x).toBeGreaterThanOrEqual(x)
    }
    expect(hero.x).toBeCloseTo(12.5, 0)
  })

  it('lets the keys take over from a path', () => {
    const hero = heroAt(1.5, 2.5)
    hero.goTo({ x: 5.5, y: 2.5 })
    hero.update(FRAME, { x: 0, y: 1 })
    run(hero, 1)
    expect(hero.cell).toEqual({ x: 1, y: 2 })
  })

  it('covers 3.1 cells a second, diagonals too, half in a web of half its pace', () => {
    const hero = heroAt(0.5, 0.5)
    hero.update(0.1, { x: 1, y: 0 })
    expect(hero.x).toBeCloseTo(0.81)
    expect(hero.gait).toBeCloseTo(0.31)
    hero.update(0.1, { x: 1, y: 1 })
    expect(distance(hero, { x: 0.81, y: 0.5 })).toBeCloseTo(0.31)
    const { x, y } = hero
    hero.pace = 0.5
    hero.update(0.1, { x: -1, y: 0 })
    expect(distance(hero, { x, y })).toBeCloseTo(0.155)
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

  it('begins and rises again where it is at home, with its eyes on what waits there', () => {
    const home = { x: 1.5, y: 2.5, facing: { x: 1.5, y: 9 } }
    const hero = new Hero(home, walk)
    expect(hero.direction).toBe(0)
    run(hero, 0.5, { x: -1, y: -1 })
    hero.fall()
    hero.revive()
    expect(hero).toMatchObject({ x: 1.5, y: 2.5, direction: 0 })
  })

  it('faces the way it walks', () => {
    const hero = heroAt(1.5, 2.5)
    hero.update(FRAME, { x: -1, y: 0 })
    expect(hero.direction).toBe(6)
    hero.face({ x: 1.5, y: 9 })
    expect(hero.direction).toBe(0)
  })
})

import { describe, expect, it } from 'vitest'
import { map } from '../../__tests__/map'
import { centreOf, distance, towards, type Point } from '../iso'
import { generate } from '../world/generate'
import { canStand, walkOn } from '../world/grid'
import { pointAt } from '../world/level'
import { createRandom } from '../world/rng'
import { girthOf, MONSTERS, WIDEST } from './monsters'
import { Body, SQUEEZED, Ways } from './steering'

const FRAME = 1 / 60

describe('Ways', () => {
  const { walk, size } = map('.......', '.#####.', '.......')
  const hero = { x: 6.5, y: 2.5 }

  it('leads round a wall, one cell after the other', () => {
    const ways = new Ways(size, walk, WIDEST)
    ways.update(hero, false)
    const seen: Point[] = []
    for (let at: Point | undefined = { x: 1.5, y: 0.5 }; at; at = ways.next(at, 0.3)) seen.push(at)
    expect(seen.at(-1)).toEqual(hero)
    expect(seen.every((at) => canStand(walk, at, 0))).toBe(true)
    expect(seen).toHaveLength(8)
  })

  it('follows the hero, and starts over when told that a cell has opened', () => {
    let isOpen = false
    const door = map('...', '#.#', '...')
    const ways = new Ways(door.size, (x, y) => door.walk(x, y) && (isOpen || y !== 1), WIDEST)
    ways.update({ x: 1.5, y: 2.5 }, false)
    expect(ways.next({ x: 1.5, y: 0.5 }, 0.3)).toBeUndefined()
    isOpen = true
    ways.remake()
    ways.update({ x: 1.5, y: 2.5 }, false)
    expect(ways.next({ x: 1.5, y: 0.5 }, 0.3)).toEqual({ x: 1.5, y: 1.5 })

    ways.update({ x: 0.5, y: 0.5 }, false)
    expect(ways.next({ x: 1.5, y: 0.5 }, 0.3)).toEqual({ x: 0.5, y: 0.5 })
  })

  it('comes straight to him where every way is as many steps', () => {
    const { walk, size } = map(...Array.from({ length: 7 }, () => '.......'))
    const ways = new Ways(size, walk, WIDEST)
    ways.update({ x: 3.5, y: 0.5 }, false)
    const seen: Point[] = []
    for (let at: Point | undefined = { x: 3.5, y: 6.5 }; at; at = ways.next(at, 0.3)) seen.push(at)
    expect(seen).toEqual([6.5, 5.5, 4.5, 3.5, 2.5, 1.5, 0.5].map((y) => ({ x: 3.5, y })))
  })

  it('knows no way from more than sixty steps off', () => {
    const { walk, size } = map('.'.repeat(80))
    const ways = new Ways(size, walk, WIDEST)
    ways.update({ x: 0.5, y: 0.5 }, false)
    expect(ways.next({ x: 60.5, y: 0.5 }, 0.3)).toEqual({ x: 59.5, y: 0.5 })
    expect(ways.next({ x: 61.5, y: 0.5 }, 0.3)).toBeUndefined()
  })

  it('takes a wide body round by the gap it fits, and the rest through the near one', () => {
    const gaps = ['#.#######...#', '#.#######...#']
    const hall = ['.............', '.............', '.............']
    const { walk, size } = map(...hall, ...gaps, ...hall)
    const ways = new Ways(size, walk, WIDEST)
    const hero = { x: 1.5, y: 6.5 }
    // Its own field is made as soon as one needs it, though the hero stands still
    ways.update(hero, false)
    ways.update(hero, true)
    const widthOf = (radius: number) => {
      const seen: number[] = []
      let at: Point | undefined = { x: 1.5, y: 1.5 }
      while (at && distance(at, hero) > 0.1) {
        seen.push(at.x)
        at = ways.next(at, radius)
      }
      expect(at).toEqual(hero)
      return Math.max(...seen)
    }
    expect(widthOf(0.3)).toBe(1.5)
    expect(widthOf(WIDEST)).toBe(10.5)
  })

  it('leads a wide body round a wall that he stands behind, where it fits nowhere on the way', () => {
    const { walk, size } = map('..#..', '..#..', '..#..', '.....')
    const ways = new Ways(size, walk, WIDEST)
    ways.update({ x: 0.5, y: 0.5 }, true)
    expect(ways.next({ x: 3.5, y: 0.5 }, WIDEST)).toEqual({ x: 3.5, y: 1.5 })
  })
})

describe('Body', () => {
  it('goes on facing where it struck, whichever way it came', () => {
    const hero = { x: 5.5, y: 5.5 }
    const body = new Body(hero, 0.3, 0)
    for (let i = 0; i < 9; i++) body.move(FRAME, { x: -2, y: 0 }, 2, () => true, hero)
    body.face({ x: body.x + 1, y: body.y })
    body.move(FRAME, { x: 2, y: 0 }, 2, () => true, hero)
    expect(body.direction).toBe(2)
  })

  it('walks away from a wall that it stands nearer to than it fits', () => {
    const { walk } = map('.......', '.......', '.......')
    const body = new Body({ x: 0.5, y: 1.5 }, WIDEST, 0)
    expect(canStand(walk, body, WIDEST)).toBe(false)
    for (let i = 0; i < 30; i++) body.move(FRAME, { x: 2, y: 0 }, 2, walk, { x: 6, y: 1.5 })
    expect(body.x).toBeCloseTo(1.5)
  })

  it('turns to where it walks as fast at twenty pictures a second as at sixty', () => {
    const [slow, fast] = [1 / 20, FRAME].map((dt) => {
      const body = new Body({ x: 0, y: 0 }, 0.3, 0)
      const walk = (way: Point) => body.move(dt, way, 2, () => true, { x: 9, y: 9 })
      for (let t = 0; t < 1; t += dt) walk({ x: 2, y: 0 })
      let seconds = 0
      for (; body.direction !== 0; seconds += dt) walk({ x: 0, y: 2 })
      return seconds
    })
    expect(Math.abs((slow ?? 0) - (fast ?? 0))).toBeLessThan(0.05)
  })

  it('comes straight at a hero it sees while all of it fits, and by the field on a detour', () => {
    const { walk, size } = map('.....', '..#..', '.....')
    const hero = { x: 3.5, y: 0.7 }
    const ways = new Ways(size, walk, WIDEST)
    ways.update(hero, false)
    const wayFrom = (body: Body) => body.wayTo(hero, true, walk, ways)
    const free = new Body({ x: 1.5, y: 0.5 }, 0.3, 0)
    expect(wayFrom(free)).toEqual(towards(free, hero))
    expect(wayFrom(new Body({ x: 1.5, y: 1.2 }, 0.3, 0))).toEqual({ x: 0, y: -1 })
    // Two seconds without headway
    free.heed(2, true)
    expect(wayFrom(free)).toEqual({ x: 1, y: 0 })
  })
})

// As the prototype's check: the hero stands in the lair and a monster comes to him from 40 places, five seconds each
describe.each(['crypt', 'city', 'mines'] as const)('Body in the %s', (id) => {
  const level = generate(1, id, { projects: 3 })
  const walk = walkOn(level, () => true)
  const { cx, cy } = level.lair
  const hero = centreOf({ x: cx - 3, y: cy })

  it.each(['skel', 'monolith', 'dragon'] as const)(
    'a %s gets on, never walks on the spot and does not twitch',
    (kind) => {
      const radius = girthOf(kind)
      const { speed } = MONSTERS[kind]
      const random = createRandom(5)
      const ways = new Ways(level, walk, radius)
      ways.update(hero, true)
      const isNear = (at: Point) => distance(at, hero) < 1.2
      const starts = Array.from(level.floor, (_, cell) => centreOf(pointAt(level, cell))).filter(
        (at) => canStand(walk, at, radius) && (isNear(at) || ways.next(at, radius))
      )
      let flicks = 0
      for (const start of random.shuffle(starts).slice(0, 40)) {
        const body = new Body(start, radius, 0)
        let turns = 0
        let [before, turnedAt] = [0, -1]
        for (let t = 0; t < 5; t += FRAME) {
          const { x, y, direction } = body
          const way = body.wayTo(hero, false, walk, ways)
          const isThere = isNear(body)
          body.heed(FRAME, !isThere)
          const push = way && !isThere ? { x: way.x * speed, y: way.y * speed } : { x: 0, y: 0 }
          body.move(FRAME, push, speed, walk, hero)
          if (body.isWalking) expect(distance(body, { x, y })).toBeGreaterThan(speed * FRAME * 0.2)
          if (body.direction !== direction) {
            turns++
            // There and back again
            if (body.direction === before && t - turnedAt < 0.3) flicks++
            ;[before, turnedAt] = [direction, t]
          }
          expect(canStand(walk, body, Math.min(radius, SQUEEZED))).toBe(true)
        }
        const spot = `from ${start.x},${start.y}`
        // A wide body that no way fits takes up to three seconds to squeeze past
        const gained = distance(body, start)
        expect(isNear(start) || gained > speed || isNear(body), spot).toBe(true)
        expect(turns, spot).toBeLessThan(20)
      }
      expect(flicks).toBeLessThan(10)
    }
  )
})

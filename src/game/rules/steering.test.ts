import { describe, expect, it } from 'vitest'
import { map } from '../../__tests__/map'
import { centreOf, distance, type Point } from '../iso'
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
      return Math.max(...seen)
    }
    expect(widthOf(0.3)).toBe(1.5)
    expect(widthOf(WIDEST)).toBe(10.5)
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
})

// As the prototype's check: the hero stands in the lair and a monster comes to him from 40 places, five seconds each
describe.each(['crypt', 'city', 'mines'] as const)('Body in the %s', (id) => {
  const level = generate(1, id, { projects: 3 })
  const walk = walkOn(level, () => true)
  const { cx, cy } = level.lair
  const hero = centreOf({ x: cx - 3, y: cy })

  it.each(['skel', 'monolith'] as const)(
    'a %s gets on, never walks on the spot and does not twitch',
    (kind) => {
      const radius = girthOf(kind)
      const { speed } = MONSTERS[kind]
      const random = createRandom(5)
      const ways = new Ways(level, walk, radius)
      ways.update(hero, true)
      const cells = Array.from(level.floor, (_, cell) => pointAt(level, cell)).filter(
        (cell) =>
          canStand(walk, centreOf(cell), radius) &&
          (distance(centreOf(cell), hero) < 1.2 || ways.next(centreOf(cell), radius))
      )
      for (const cell of random.shuffle(cells).slice(0, 40)) {
        const body = new Body(centreOf(cell), radius, 0)
        const from = distance(body, hero)
        let turns = 0
        for (let t = 0; t < 5; t += FRAME) {
          const { x, y, direction } = body
          const way = body.wayTo(hero, false, walk, ways)
          const isThere = distance(body, hero) < 1.2
          body.heed(FRAME, !isThere)
          const push = way && !isThere ? { x: way.x * speed, y: way.y * speed } : { x: 0, y: 0 }
          body.move(FRAME, push, speed, walk, hero)
          if (body.isWalking) expect(distance(body, { x, y })).toBeGreaterThan(speed * FRAME * 0.2)
          if (body.direction !== direction) turns++
          expect(canStand(walk, body, Math.min(radius, SQUEEZED))).toBe(true)
        }
        const spot = `from ${cell.x},${cell.y}`
        // A wide body that no way fits takes up to three seconds to squeeze past
        const gained = distance(body, centreOf(cell))
        expect(from < 1.2 || gained > speed || distance(body, hero) < 1.2, spot).toBe(true)
        expect(turns, spot).toBeLessThan(20)
      }
    }
  )
})

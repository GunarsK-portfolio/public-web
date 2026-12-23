import { describe, expect, it } from 'vitest'
import { cellsAround, centreOf, distance } from '../iso'
import { FINDING, readingOf, SEAL_LEVEL, spanOf } from '../rules/levels'
import { Monster } from '../rules/monster'
import { girthOf, MONSTERS } from '../rules/monsters'
import { depthOf } from './carve'
import { reachable } from './furnish'
import { generate } from './generate'
import { canStand, walkOn } from './grid'
import {
  cellIndexAt,
  CHAMPION_IDS,
  FLAT,
  indexAt,
  isFloor,
  isMiddle,
  isOpen,
  isTall,
  MOST_CHESTS,
  roomAt,
  type Level,
  type MonsterKind,
} from './level'
import { SUBJECTS } from './names'
import { createRandom } from './rng'

const SEEDS = Array.from({ length: 150 }, (_, i) => i + 1)
const LEVELS = SEEDS.map((seed) => generate(seed, 'crypt', { projects: 3 }))

const failing = (check: (level: Level) => boolean) =>
  LEVELS.filter((level) => !check(level)).map(({ seed }) => seed)

// What a hero who fights, reads and finds everything has before the lair
function experienceIn({ monsters, objects, rooms }: Level) {
  const random = createRandom(1)
  const fought = monsters
    .filter(({ isFinal }) => !isFinal)
    .map((spawn) => new Monster(spawn, random).experience)
  const read = objects.filter(({ mimic }) => !mimic).map(({ content }) => readingOf(content))
  return (
    [...fought, ...read].reduce((sum, one) => sum + one, MONSTERS.mimic.experience) +
    (rooms.length - 1) * FINDING
  )
}

describe('generate', () => {
  it('walls off no floor but the corner behind the library shelves', () => {
    expect(
      failing((level) => {
        const { width, height, blocked, objects, rooms } = level
        const used = new Set(objects.map((object) => cellIndexAt(level, object)))
        const library = rooms.find(({ role }) => role === 'library')
        const corner = library && cellIndexAt(level, library)
        return Array.from({ length: width * height }, (_, cell) => cell)
          .filter((cell) => level.floor[cell] !== null && blocked[cell] && !used.has(cell))
          .every((cell) => cell === corner)
      })
    ).toEqual([])
  })

  it('puts every room and every portfolio object within reach', () => {
    const wanted = [...Object.keys(SUBJECTS), 'shrine']
    expect(
      failing((level) => {
        const seen = reachable(level)
        const rooms = level.rooms.every((room) =>
          level.room.some((r, k) => r === room.index && seen[k])
        )
        const objects = level.objects.filter(({ content }) => content)
        return (
          rooms &&
          wanted.every((id) => objects.some(({ content }) => content === id)) &&
          objects.every((object) =>
            cellsAround(object, 1).some(({ x, y }) => seen[indexAt(level, x, y)])
          )
        )
      })
    ).toEqual([])
  })

  it('stands nothing on rock and no two blocking objects in one cell', () => {
    expect(
      failing((level) => {
        const blocking = level.objects.filter(({ blocks }) => blocks).map(({ x, y }) => `${x},${y}`)
        return (
          level.objects.every(({ x, y }) => isFloor(level, x, y)) &&
          new Set(blocking).size === blocking.length
        )
      })
    ).toEqual([])
  })

  it('hangs one thing in one place', () => {
    expect(
      failing(({ objects }) => {
        const hung = objects.filter(({ wall }) => wall).map(({ x, y, wall }) => `${x},${y},${wall}`)
        return new Set(hung).size === hung.length
      })
    ).toEqual([])
  })

  it('hangs nothing on a low wall and gives every entrance its stairs', () => {
    expect(
      failing((level) => {
        const { objects } = level
        const hung = objects.filter(({ wall }) => wall)
        return (
          hung.every(({ x, y, wall }) =>
            wall === 'north' ? isTall(level, x, y - 1) : isTall(level, x - 1, y)
          ) && objects.some(({ kind }) => kind === 'stairs')
        )
      })
    ).toEqual([])
  })

  it('lets the hero walk over what lies flat, in every room', () => {
    expect(
      failing(({ objects }) => objects.every(({ kind, blocks }) => !FLAT.includes(kind) || !blocks))
    ).toEqual([])
  })

  it('puts nothing in the cell of a blocking object', () => {
    expect(
      failing(({ objects }) => {
        const blocking = new Set(objects.filter((o) => o.blocks).map(({ x, y }) => `${x},${y}`))
        return !objects.some((o) => !o.blocks && !o.wall && blocking.has(`${o.x},${o.y}`))
      })
    ).toEqual([])
  })

  it('closes the only way into the lair with the seal', () => {
    expect(
      failing((level) => {
        const blocked = level.blocked.slice()
        for (const cell of level.seal) blocked[cellIndexAt(level, cell)] = 1
        const seen = reachable({ ...level, blocked })
        return (
          level.seal.length > 0 && !level.room.some((r, k) => r === level.lair.index && seen[k])
        )
      })
    ).toEqual([])
  })

  it.each([0, 1, MOST_CHESTS, MOST_CHESTS + 2])(
    'holds a chest for each of %i projects, up to the most',
    (projects) => {
      for (const seed of SEEDS) {
        const { objects } = generate(seed, 'crypt', { projects })
        const chests = objects.filter(({ content }) => content === 'project')
        expect(chests.filter(({ mimic }) => !mimic).map(({ project }) => project)).toEqual(
          Array.from({ length: Math.min(MOST_CHESTS, projects) }, (_, i) => i)
        )
        expect(chests.filter(({ mimic }) => mimic)).toHaveLength(1)
      }
    }
  )

  it('has a chest of loot in six of ten rooms that hold nothing else', () => {
    const count = (of: (level: Level) => number) => LEVELS.reduce((sum, one) => sum + of(one), 0)
    const chests = count(
      ({ objects }) => objects.filter(({ content }) => content === 'loot').length
    )
    const rooms = count((level) => level.rooms.filter(({ role }) => role === 'filler').length)
    expect(chests / rooms).toBeCloseTo(0.6, 1)
  })

  it('counts how many rooms each is from the entrance, over the shortest way', () => {
    // The last room is two away by the loop, four by the tree
    const depth = depthOf([
      [11, 10],
      [10, 9],
      [9, 5],
      [5, 6],
      [11, 7],
      [7, 6],
    ])
    expect(Object.fromEntries(depth)).toEqual({ 11: 0, 10: 1, 7: 1, 9: 2, 6: 2, 5: 3 })
    expect(
      failing(({ rooms, entrance, lair }) => {
        const depths = new Set(rooms.map((room) => room.depth))
        const nearer = [...depths].every((one) => one === 0 || depths.has(one - 1))
        return entrance.depth === 0 && lair.depth > 1 && nearer
      })
    ).toEqual([])
  })

  it('stands every monster on open floor of its own, off the middle of a room it may live in', () => {
    expect(
      failing((level) => {
        const cells = level.monsters.map(({ x, y }) => `${x},${y}`)
        return (
          new Set(cells).size === cells.length &&
          level.monsters.every((monster) => {
            const room = roomAt(level, monster)
            if (!room || !isOpen(level, monster.x, monster.y)) return false
            if (monster.isFinal) return room === level.lair
            const isHome = !['entrance', 'shrine', 'lair'].includes(room.role)
            return isHome && !isMiddle(room, monster.x, monster.y)
          })
        )
      })
    ).toEqual([])
  })

  it('keeps cubes and spiders few, and a cube alone of its kind in a room', () => {
    const count = ({ monsters }: Level, wanted: MonsterKind) =>
      monsters.filter(({ kind }) => kind === wanted).length
    expect(
      failing((level) => {
        const cubes = level.monsters.filter(({ kind }) => kind === 'cube')
        return (
          count(level, 'cube') <= 2 &&
          count(level, 'spider') <= 4 &&
          new Set(cubes.map((cube) => roomAt(level, cube))).size === cubes.length
        )
      })
    ).toEqual([])
    expect(LEVELS.some((level) => count(level, 'cube') === 2)).toBe(true)
  })

  it('has rats in pairs', () => {
    expect(
      failing(({ monsters }) => {
        const rats = monsters.filter(({ kind }) => kind === 'rat')
        return rats.every((_, i) => {
          const [one, other] = rats.slice(i - (i % 2))
          return one && other && distance(one, other) < 3
        })
      })
    ).toEqual([])
  })

  it('has both champions, two rooms or more from the entrance', () => {
    expect(
      failing((level) => {
        const champions = level.monsters.filter(({ champion }) => champion)
        const isDeep = champions.every((one) => (roomAt(level, one)?.depth ?? 0) >= 2)
        return (
          isDeep &&
          champions
            .map(({ champion }) => champion)
            .sort()
            .join() === [...CHAMPION_IDS].sort().join()
        )
      })
    ).toEqual([])
  })

  it('has room for The Monolith where it stands', () => {
    expect(
      failing((level) => {
        const boss = level.monsters.find(({ isFinal }) => isFinal)
        return (
          boss?.kind === 'monolith' &&
          canStand(
            walkOn(level, () => true),
            centreOf(boss),
            girthOf(boss.kind)
          )
        )
      })
    ).toEqual([])
  })

  it('offers the experience for level 5 to most, and for the seal to all', () => {
    const offers = LEVELS.map(experienceIn).sort((a, b) => a - b)
    const median = offers[Math.floor(offers.length / 2)] ?? 0
    expect(median).toBeGreaterThan(8850 * 0.9)
    expect(median).toBeLessThan(8850 * 1.1)

    const without = SEEDS.map((seed) => experienceIn(generate(seed, 'crypt', { projects: 0 })))
    expect(Math.min(...without)).toBeGreaterThan(spanOf(SEAL_LEVEL).levelStart)
  })

  it('gives the same level for the same seed, and another for another', () => {
    expect(generate(7, 'crypt', { projects: 3 })).toEqual(LEVELS[6])
    expect(LEVELS[7]?.objects).not.toEqual(LEVELS[6]?.objects)
    expect(LEVELS[7]?.monsters).not.toEqual(LEVELS[6]?.monsters)
  })
})

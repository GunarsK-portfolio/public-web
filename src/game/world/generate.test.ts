import { describe, expect, it } from 'vitest'
import { reachable } from './furnish'
import { generate } from './generate'
import { indexAt, isFloor, isTall, type ContentId, type Level } from './level'

const SEEDS = Array.from({ length: 150 }, (_, i) => i + 1)
const LEVELS = SEEDS.map((seed) => generate(seed, 'crypt', { projects: 3 }))

const failing = (check: (level: Level) => boolean) =>
  LEVELS.filter((level) => !check(level)).map(({ seed }) => seed)

function hasFloorBeside(level: Level, seen: Uint8Array, x: number, y: number) {
  return [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => seen[indexAt(level, x + dx, y + dy)]))
}

describe('generate', () => {
  it('walls off no floor but the corner behind the library shelves', () => {
    expect(
      failing((level) => {
        const { width, height, blocked, objects, rooms } = level
        const used = new Set(objects.map(({ x, y }) => indexAt(level, x, y)))
        const library = rooms.find(({ role }) => role === 'library')
        const corner = library && indexAt(level, library.x, library.y)
        return Array.from({ length: width * height }, (_, cell) => cell)
          .filter((cell) => level.floor[cell] !== null && blocked[cell] && !used.has(cell))
          .every((cell) => cell === corner)
      })
    ).toEqual([])
  })

  it('puts every room and every portfolio object within reach', () => {
    const wanted: ContentId[] = [
      'intro',
      'about',
      'skills',
      'experience',
      'project',
      'miniatures',
      'certifications',
      'built',
      'shrine',
      'contact',
    ]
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
          objects.every(({ x, y }) => hasFloorBeside(level, seen, x, y))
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
        for (const { x, y } of level.seal) blocked[indexAt(level, x, y)] = 1
        const seen = reachable({ ...level, blocked })
        return (
          level.seal.length > 0 && !level.room.some((r, k) => r === level.lair.index && seen[k])
        )
      })
    ).toEqual([])
  })

  it.each([0, 1, 2, 3, 5])('holds a chest for each of %i projects, three at most', (projects) => {
    for (const seed of SEEDS) {
      const { objects } = generate(seed, 'crypt', { projects })
      const chests = objects.filter(({ kind }) => kind === 'chest').map(({ project }) => project)
      expect(chests).toEqual([0, 1, 2].slice(0, projects))
    }
  })

  it('gives the same level for the same seed, and another for another', () => {
    expect(generate(7, 'crypt', { projects: 3 })).toEqual(LEVELS[6])
    expect(LEVELS[7]?.objects).not.toEqual(LEVELS[6]?.objects)
  })
})

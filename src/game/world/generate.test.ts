import { describe, expect, it } from 'vitest'
import { cellsAround, centreOf, distance } from '../iso'
import { shineOf } from '../rules/light'
import { FINDING, readingOf, SEAL_LEVEL, spanOf } from '../rules/levels'
import { Monster } from '../rules/monster'
import { girthOf, MONSTERS } from '../rules/monsters'
import { depthOf } from './carve'
import { reachable } from './furnish'
import { generate } from './generate'
import { canStand, walkOn } from './grid'
import {
  cellIndexAt,
  cellsOf,
  CHAMPION_IDS,
  FLAT,
  indexAt,
  isFloor,
  isInside,
  isLand,
  isMiddle,
  isOpen,
  isTall,
  isWater,
  MOST_CHESTS,
  pointAt,
  roomAt,
  type Level,
  type LevelObject,
  type MonsterKind,
} from './level'
import { OBJECT_NAMES, SUBJECTS } from './names'
import { createRandom } from './rng'
import { SETTING_IDS, SETTINGS, type RoomRole, type SettingId } from './settings'

const SEEDS = Array.from({ length: 150 }, (_, i) => i + 1)

// What a hero who fights, reads and finds everything has before the lair: the median over many levels
const EXPERIENCE: Record<SettingId, number> = {
  crypt: 8850,
  castle: 7950,
  mines: 9250,
  forest: 7550,
  city: 7650,
  swamp: 9050,
}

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

describe.each(SETTING_IDS)('generate: %s', (id) => {
  const setting = SETTINGS[id]
  const levels = SEEDS.map((seed) => generate(seed, id, { projects: 3 }))
  const failing = (check: (level: Level) => boolean) =>
    levels.filter((level) => !check(level)).map(({ seed }) => seed)
  const cellsWhere = (level: Level, check: (x: number, y: number) => boolean) =>
    Array.from(level.floor, (_, cell) => pointAt(level, cell)).filter(({ x, y }) => check(x, y))

  it('walls off no floor but the corner behind the library shelves, or a cell of a ragged room', () => {
    expect(
      failing((level) => {
        const used = new Set(level.objects.map((object) => cellIndexAt(level, object)))
        const shut = cellsWhere(
          level,
          (x, y) => isLand(level, x, y) && !isOpen(level, x, y) && !used.has(indexAt(level, x, y))
        )
        const library = level.rooms.find(({ role }) => role === 'library')
        const isCorner =
          setting.hasBackWalls && shut[0]?.x === library?.x && shut[0]?.y === library?.y
        return !shut.length || (shut.length === 1 && Boolean(isCorner || setting.isRagged))
      })
    ).toEqual([])
  })

  it('puts every room and every portfolio object within reach, each with a name', () => {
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
          wanted.every((content) => objects.some((object) => object.content === content)) &&
          objects.every(
            (object) =>
              OBJECT_NAMES[object.kind] &&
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

  it('hangs one thing in one place, and none on a low wall', () => {
    expect(
      failing((level) => {
        const hung = level.objects.filter(({ wall }) => wall)
        const places = new Set(hung.map(({ x, y, wall }) => `${x},${y},${wall}`))
        return (
          places.size === hung.length &&
          hung.length > 0 === Boolean(setting.hasBackWalls) &&
          hung.every(({ x, y, wall }) =>
            wall === 'north' ? isTall(level, x, y - 1) : isTall(level, x - 1, y)
          )
        )
      })
    ).toEqual([])
  })

  it('has the way in at the entrance, and four lights in the lair', () => {
    expect(
      failing((level) => {
        const isIn = (role: string) => (object: LevelObject) => roomAt(level, object)?.role === role
        const ways = level.objects
          .filter(isIn('entrance'))
          .filter((o) => o.kind === setting.entrance)
        const lights = level.objects
          .filter(isIn('lair'))
          .filter((o) => o.kind === setting.lairLight && shineOf(o)?.light)
        // Not between the camera and the hero, who starts in the middle
        const isBehind = ways.every(({ x, y }) => x + y < level.entrance.cx + level.entrance.cy)
        return ways.length === 1 && isBehind && lights.length === 4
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

  it('leaves nothing of the lair open behind the closed seal', () => {
    expect(
      failing((level) => {
        const walk = walkOn(level, () => false)
        return !cellsOf(level.lair).some(({ x, y }) => walk(x, y))
      })
    ).toEqual([])
  })

  it('closes the only way into the lair with the seal, across the whole passage', () => {
    expect(
      failing((level) => {
        const blocked = level.blocked.slice()
        for (const cell of level.seal) blocked[cellIndexAt(level, cell)] = 1
        const seen = reachable({ ...level, blocked })
        return (
          level.seal.length >= setting.passage &&
          !level.room.some((r, k) => r === level.lair.index && seen[k])
        )
      })
    ).toEqual([])
  })

  it('has water all around the floor of a place in water but on the edge of the map, and none elsewhere', () => {
    expect(
      failing((level) => {
        const water = cellsWhere(level, (x, y) => isWater(level, x, y))
        if (!setting.hasWater) return !water.length
        return (
          water.every(
            ({ x, y }) =>
              level.room[indexAt(level, x, y)] === -1 &&
              !isOpen(level, x, y) &&
              cellsAround({ x, y }, 1).every((near) => isInside(level, near.x, near.y))
          ) &&
          cellsWhere(level, (x, y) => !isFloor(level, x, y)).every(
            (rock) =>
              !cellsAround(rock, 1).some(({ x, y }) => isLand(level, x, y)) &&
              // Nor a hole one cell wide in it
              !(isWater(level, rock.x - 1, rock.y) && isWater(level, rock.x + 1, rock.y)) &&
              !(isWater(level, rock.x, rock.y - 1) && isWater(level, rock.x, rock.y + 1))
          )
        )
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
    const most = (wanted: MonsterKind) => Math.max(...levels.map((level) => count(level, wanted)))
    const lives = (wanted: MonsterKind) => setting.monsters.flat().includes(wanted)
    expect(most('cube')).toBe(lives('cube') ? 2 : 0)
    expect(most('spider')).toBe(lives('spider') ? 4 : 0)
    expect(
      failing((level) => {
        const cubes = level.monsters.filter(({ kind }) => kind === 'cube')
        return new Set(cubes.map((cube) => roomAt(level, cube))).size === cubes.length
      })
    ).toEqual([])
  })

  it('has rats in pairs', () => {
    // A torn edge can come between two free cells
    const apart = setting.isRagged ? 6 : 3
    expect(
      failing(({ monsters }) => {
        const rats = monsters.filter(({ kind }) => kind === 'rat')
        return rats.every((_, i) => {
          const [one, other] = rats.slice(i - (i % 2))
          return one && other && distance(one, other) < apart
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

  it('has room for the keeper of the lair where it stands', () => {
    expect(
      failing((level) => {
        const boss = level.monsters.find(({ isFinal }) => isFinal)
        return (
          boss?.kind === setting.keeper &&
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
    const offers = levels.map(experienceIn).sort((a, b) => a - b)
    const median = offers[Math.floor(offers.length / 2)] ?? 0
    expect(median).toBeGreaterThan(EXPERIENCE[id] * 0.9)
    expect(median).toBeLessThan(EXPERIENCE[id] * 1.1)

    const without = SEEDS.map((seed) => experienceIn(generate(seed, id, { projects: 0 })))
    expect(Math.min(...without)).toBeGreaterThan(spanOf(SEAL_LEVEL).levelStart)
  })

  it('gives the same level for the same seed, and another for another', () => {
    expect(generate(7, id, { projects: 3 })).toEqual(levels[6])
    expect(levels[7]?.objects).not.toEqual(levels[6]?.objects)
    expect(levels[7]?.monsters).not.toEqual(levels[6]?.monsters)
  })
})

describe('generate', () => {
  const levelsOf = (id: SettingId, projects = 3) =>
    SEEDS.map((seed) => generate(seed, id, { projects }))
  const share = (
    levels: Level[],
    check: (level: Level, index: number) => boolean,
    wanted: RoomRole = 'filler'
  ) => {
    const rooms = levels.flatMap((level) =>
      level.rooms.filter(({ role }) => role === wanted).map(({ index }) => check(level, index))
    )
    return rooms.filter(Boolean).length / rooms.length
  }

  it.each([0, 1, MOST_CHESTS, MOST_CHESTS + 2])(
    'holds a chest for each of %i projects, up to the most',
    (projects) => {
      for (const { objects } of levelsOf('crypt', projects)) {
        const chests = objects.filter(({ content }) => content === 'project')
        expect(chests.filter(({ mimic }) => !mimic).map(({ project }) => project)).toEqual(
          Array.from({ length: Math.min(MOST_CHESTS, projects) }, (_, i) => i)
        )
        expect(chests.filter(({ mimic }) => mimic)).toHaveLength(1)
      }
    }
  )

  it('has a chest of loot in six of ten rooms that hold nothing else', () => {
    const hasLoot = (level: Level, index: number) =>
      level.objects.some(
        (object) => object.content === 'loot' && roomAt(level, object)?.index === index
      )
    expect(share(levelsOf('crypt'), hasLoot)).toBeCloseTo(0.6, 1)
  })

  it('makes a courtyard of half the plain rooms of the castle', () => {
    const { courtyard } = SETTINGS.castle
    const isYard = (level: Level, index: number) => level.rooms[index]?.floor === courtyard?.floor
    expect(share(levelsOf('castle'), isYard)).toBeCloseTo(0.5, 1)
  })

  it.each([
    ['forest', 'shrine', 1],
    ['swamp', 'shrine', 2],
    ['city', 'treasury', 3],
  ] as const)('stands lights in the %s: in a %s %i, unless one closes a way', (id, role, count) => {
    const isLit = (level: Level, index: number) => {
      const lights = level.objects.filter(
        (object) => object.kind === SETTINGS[id].light && roomAt(level, object)?.index === index
      )
      // Far from each other
      const isSpread = lights.every((one, i) =>
        lights.slice(i + 1).every((other) => distance(one, other) > 3)
      )
      return lights.length === count && isSpread
    }
    expect(share(levelsOf(id), isLit, role)).toBeGreaterThan(0.95)
  })

  it('leaves four of ten plain rooms of the forest dark', () => {
    const hasFire = (level: Level, index: number) =>
      level.objects.some(
        (object) => object.kind === 'campfire' && roomAt(level, object)?.index === index
      )
    expect(share(levelsOf('forest'), hasFire)).toBeCloseTo(0.6, 1)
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
    for (const { rooms, entrance, lair } of levelsOf('crypt')) {
      const depths = new Set(rooms.map((room) => room.depth))
      expect([...depths].every((one) => one === 0 || depths.has(one - 1))).toBe(true)
      expect(entrance.depth).toBe(0)
      expect(lair.depth).toBeGreaterThan(1)
    }
  })
})

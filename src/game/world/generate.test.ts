import { describe, expect, it } from 'vitest'
import { crypt } from '../../__tests__/map'
import { cellOf, cellsAround, centreOf, distance } from '../iso'
import { homeOf } from '../rules/hero'
import { seenFrom, shineOf } from '../rules/light'
import { FINDING, readingOf, SEAL_LEVEL, spanOf } from '../rules/levels'
import { Monster } from '../rules/monster'
import { MONSTERS, WIDEST } from '../rules/monsters'
import { placesOf } from '../run'
import { depthOf } from './carve'
import { reachable } from './furnish'
import { generate } from './generate'
import { canStand, walkOn } from './grid'
import { BOSS_KINDS, isBossKind } from './bosses'
import {
  cellIndexAt,
  cellsOf,
  CHAMPION_IDS,
  EMPTY_ROLES,
  fenceAt,
  FLAT,
  indexAt,
  isFloor,
  isInside,
  isLand,
  isMiddle,
  isOpen,
  isTall,
  isWater,
  keeperOf,
  miniBossRoomOf,
  MOST_CHESTS,
  pointAt,
  roomAt,
  WATER,
  type Level,
  type LevelObject,
  type MonsterKind,
  type PropKind,
  type Room,
  type Spawn,
} from './level'
import { LAIRS, OBJECT_NAMES, SUBJECTS } from './names'
import { createRandom } from './rng'
import { SETTING_IDS, SETTINGS, type RoomRole, type SettingId } from './settings'

const SEEDS = Array.from({ length: 150 }, (_, i) => i + 1)
const levelsOf = (id: SettingId, projects: number) =>
  SEEDS.map((seed) => generate(seed, id, { projects }))
const LEVELS = Object.fromEntries(SETTING_IDS.map((id) => [id, levelsOf(id, 3)])) as Record<
  SettingId,
  Level[]
>

// What a hero who fights, reads and finds everything has before the lair: the median over many levels
const EXPERIENCE: Record<SettingId, number> = {
  crypt: 8870,
  castle: 8270,
  mines: 9750,
  forest: 8250,
  city: 7770,
  swamp: 9550,
}

// The mini boss with its escorts, and those that live in its room
const isBoss = ({ kind }: Spawn) => isBossKind(kind)
const inBossRoom = (level: Level) =>
  level.monsters.filter((monster) => roomAt(level, monster) === miniBossRoomOf(level))
const miniBossOf = (level: Level) =>
  inBossRoom(level).find((one) => isBoss(one) && one.kind !== 'opinion')?.kind

function experienceIn({ monsters, objects, rooms }: Level) {
  const random = createRandom(1)
  const fought = monsters
    .filter(({ isFinal }) => !isFinal)
    .map((spawn) => new Monster(spawn, random).experience)
  const read = objects.map(({ content, mimic }) =>
    mimic ? MONSTERS.mimic.experience : readingOf(content)
  )
  return [...fought, ...read].reduce((sum, one) => sum + one, (rooms.length - 1) * FINDING)
}

describe.each(SETTING_IDS)('generate: %s', (id) => {
  const setting = SETTINGS[id]
  const levels = LEVELS[id]
  // Names the seeds whose level breaks the rule
  const always = (name: string, check: (level: Level) => boolean) =>
    it(name, () => {
      expect(SEEDS.filter((_, i) => !check(levels[i] as Level))).toEqual([])
    })
  const cellsWhere = (level: Level, check: (x: number, y: number) => boolean) =>
    Array.from(level.floor, (_, cell) => pointAt(level, cell)).filter(({ x, y }) => check(x, y))
  const isRoomReached = (level: Level, seen: Uint8Array, { index }: Room) =>
    level.room.some((room, cell) => room === index && seen[cell])
  const isReached = (level: Level, seen: Uint8Array, object: LevelObject) =>
    cellsAround(object, 1).some(({ x, y }) => seen[indexAt(level, x, y)])

  always(
    'walls off no floor but the corner behind the library shelves, or a cell of a ragged room',
    (level) => {
      const blocking = level.objects.filter(({ blocks }) => blocks)
      const used = new Set(blocking.map((object) => cellIndexAt(level, object)))
      const shut = cellsWhere(
        level,
        (x, y) => isLand(level, x, y) && !isOpen(level, x, y) && !used.has(indexAt(level, x, y))
      )
      const library = level.rooms.find(({ role }) => role === 'library')
      const isCorner =
        setting.hasBackWalls && shut[0]?.x === library?.x && shut[0]?.y === library?.y
      return !shut.length || (shut.length === 1 && Boolean(isCorner || setting.isRagged))
    }
  )

  always('puts every room and every portfolio object within reach, each with a name', (level) => {
    const wanted = [...Object.keys(SUBJECTS), 'shrine']
    const seen = reachable(level)
    const objects = level.objects.filter(({ content }) => content)
    return (
      level.rooms.every((room) => isRoomReached(level, seen, room)) &&
      wanted.every((content) => objects.some((object) => object.content === content)) &&
      objects.every((object) => OBJECT_NAMES[object.kind] && isReached(level, seen, object))
    )
  })

  always(
    'stands nothing on rock, and in the cell of a blocking object only what hangs',
    (level) => {
      const blocking = level.objects.filter(({ blocks }) => blocks)
      const others = level.objects.filter(({ blocks, wall }) => !blocks && !wall)
      const cells = new Set(blocking.map((object) => cellIndexAt(level, object)))
      return (
        level.objects.every(({ x, y }) => isFloor(level, x, y)) &&
        cells.size === blocking.length &&
        !others.some((object) => cells.has(cellIndexAt(level, object)))
      )
    }
  )

  always('hangs one thing in one place, and none on a low wall', (level) => {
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

  always('has the way in at the entrance, and four lights in the lair', (level) => {
    const isIn = (role: string) => (object: LevelObject) => roomAt(level, object)?.role === role
    const ways = level.objects.filter(isIn('entrance')).filter((o) => o.kind === setting.entrance)
    const lights = level.objects
      .filter(isIn('lair'))
      .filter((o) => o.kind === setting.lairLight && shineOf(o)?.light)
    // Not between the camera and the hero, who starts in the middle
    const isBehind = ways.every(({ x, y }) => x + y < level.entrance.cx + level.entrance.cy)
    return ways.length === 1 && isBehind && lights.length === 4
  })

  always('lets the hero walk over what lies flat, in every room', ({ objects }) =>
    objects.every(({ kind, blocks }) => !FLAT.includes(kind) || !blocks)
  )

  always('leaves nothing of the lair open behind the closed seal', (level) => {
    const walk = walkOn(level, () => false)
    return !cellsOf(level.lair).some(({ x, y }) => walk(x, y))
  })

  always('leaves the cell of the hoard open until it comes', (level) => {
    const hidden = level.objects.filter((object) => object.hidden)
    return hidden.length === 1 && hidden.every(({ x, y }) => isOpen(level, x, y))
  })

  always('closes the lair and nothing else with the seal, across the whole passage', (level) => {
    const blocked = level.blocked.slice()
    for (const cell of level.seal) blocked[cellIndexAt(level, cell)] = 1
    const seen = reachable({ ...level, blocked })
    return (
      level.seal.length >= setting.passage &&
      level.rooms.every((room) => isRoomReached(level, seen, room) === (room !== level.lair)) &&
      level.objects
        .filter(({ content }) => content && content !== 'contact')
        .every((object) => isReached(level, seen, object))
    )
  })

  always(
    'has water all around the floor of a place in water but on the edge of the map, and none elsewhere',
    (level) => {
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
          (rock) => !cellsAround(rock, 1).some(({ x, y }) => isLand(level, x, y))
        )
      )
    }
  )

  always('leaves no gap of four cells or fewer in the water', (level) =>
    cellsWhere(level, (x, y) => isWater(level, x, y)).every(({ x, y }) => {
      const right = [1, 2, 3, 4, 5].find((far) => isFloor(level, x + far, y)) ?? 1
      const down = [1, 2, 3, 4, 5].find((far) => isFloor(level, x, y + far)) ?? 1
      return right === 1 && down === 1
    })
  )

  always('stands no post before what a visitor reads', ({ objects }) => {
    const posts = objects.filter(({ kind }) => kind === 'lamp' || kind === 'lantern')
    return !objects.some(
      ({ content, x, y }) =>
        content && posts.some((post) => post.x - x === post.y - y && [1, 2].includes(post.x - x))
    )
  })

  always('tears the edge of every room of a ragged place, and winds its passages', (level) => {
    const isRock = (x: number, y: number) => !isLand(level, x, y)
    const isTorn = (room: Room) => cellsOf(room).some(({ x, y }) => isRock(x, y))
    // Where the edge of a passage turns; a straight one has few of those
    const turns = cellsWhere(
      level,
      (x, y) =>
        !isRock(x, y) &&
        level.room[indexAt(level, x, y)] === -1 &&
        isRock(x - 1, y) !== isRock(x + 1, y) &&
        isRock(x, y - 1) !== isRock(x, y + 1)
    )
    const isRagged = Boolean(setting.isRagged)
    return level.rooms.every((room) => isTorn(room) === isRagged) && turns.length > 33 === isRagged
  })

  always(
    'fills a courtyard with its own things, and a plain room with those of the place',
    (level) =>
      level.objects
        .filter((object) => object.loose && object.kind !== setting.light)
        .every((object) => {
          const { role, floor } = roomAt(level, object) ?? {}
          const { courtyard, clutter } = setting
          const kinds = floor === courtyard?.floor ? courtyard?.clutter : clutter
          return role !== 'filler' || kinds?.includes(object.kind)
        })
  )

  always('has stones in the hall of records, and three poles where no banner hangs', (level) => {
    const count = (kind: PropKind) =>
      level.objects.filter((o) => o.kind === kind && roomAt(level, o)?.role === 'records').length
    const [stones, poles] = setting.hasBackWalls ? [4, 0] : [2, 3]
    return count(setting.stone) === stones && count('bannerpole') === poles
  })

  always(
    'stands every monster on open floor of its own, off the middle of a room it may live in',
    (level) => {
      const cells = level.monsters.map(({ x, y }) => `${x},${y}`)
      return (
        new Set(cells).size === cells.length &&
        level.monsters.every((monster) => {
          const room = roomAt(level, monster)
          if (!room || !isOpen(level, monster.x, monster.y)) return false
          if (monster.isFinal) return room === level.lair
          return (
            !['entrance', 'shrine', 'lair'].includes(room.role) &&
            !isMiddle(room, monster.x, monster.y)
          )
        })
      )
    }
  )

  it('keeps cubes and spiders few', () => {
    const count = ({ monsters }: Level, wanted: MonsterKind) =>
      monsters.filter(({ kind }) => kind === wanted).length
    const most = (wanted: MonsterKind) => Math.max(...levels.map((level) => count(level, wanted)))
    const lives = (wanted: MonsterKind) => setting.monsters.flat().includes(wanted)
    expect(most('cube')).toBe(lives('cube') ? 2 : 0)
    expect(most('spider')).toBe(lives('spider') ? 4 : 0)
  })

  always('has a cube alone of its kind in a room', (level) => {
    const cubes = level.monsters.filter(({ kind }) => kind === 'cube')
    return new Set(cubes.map((cube) => roomAt(level, cube))).size === cubes.length
  })

  always('has rats in pairs', ({ monsters }) => {
    // A torn edge can come between two free cells
    const apart = setting.isRagged ? 6 : 3
    const rats = monsters.filter(({ kind }) => kind === 'rat')
    return rats.every((_, i) => {
      const [one, other] = rats.slice(i - (i % 2))
      return one && other && distance(one, other) < apart
    })
  })

  always(
    'has both champions, two rooms or more from the entrance and none beside a boss',
    (level) => {
      const champions = level.monsters.filter(({ champion }) => champion)
      const ids = champions.map(({ champion }) => champion)
      return (
        champions.every((one) => (roomAt(level, one)?.depth ?? 0) >= 2) &&
        !inBossRoom(level).some(({ champion }) => champion) &&
        ids.sort().join() === [...CHAMPION_IDS].sort().join()
      )
    }
  )

  always('has one mini boss of its pool, in the deepest room, with two others at most', (level) => {
    const boss = miniBossOf(level)
    const here = inBossRoom(level)
    const others = here.filter(({ kind }) => kind !== boss).map(({ kind }) => kind)
    const { depth: deepest } = miniBossRoomOf(level)
    const isDeeper = ({ role, depth }: Room) => !EMPTY_ROLES.includes(role) && depth > deepest
    const isEscorted = boss === 'reviewer'
    return (
      !level.rooms.some(isDeeper) &&
      setting.miniBosses.some((kind) => kind === boss) &&
      here.length === others.length + 1 &&
      others.length <= 2 &&
      !others.includes('rat') &&
      others.filter((kind) => kind === 'opinion').length === (isEscorted ? 2 : 0) &&
      level.monsters.filter(isBoss).length === (isEscorted ? 4 : 2)
    )
  })

  always(
    'has one final boss of its pool, with room for the widest, and a lair named for it',
    (level) => {
      const keeper = keeperOf(level.monsters)
      if (!keeper) return false
      const walk = walkOn(level, () => true)
      return (
        level.monsters.filter(({ isFinal }) => isFinal).length === 1 &&
        setting.finalBosses.some((kind) => kind === keeper.kind) &&
        canStand(walk, centreOf(keeper), WIDEST) &&
        Boolean(level.lair.name) &&
        level.lair.name === LAIRS[keeper.kind]
      )
    }
  )

  it('meets every boss of its pools over the seeds', () => {
    const met = (kinds: (string | undefined)[]) => [...new Set(kinds)].sort()
    expect(met(levels.map(miniBossOf))).toEqual([...setting.miniBosses].sort())
    expect(met(levels.map(({ monsters }) => keeperOf(monsters)?.kind))).toEqual(
      [...setting.finalBosses].sort()
    )
  })

  always('has a mimic in the treasury, unless the mini boss is there', (level) => {
    const mimics = level.objects.filter(({ mimic }) => mimic)
    return mimics.length === (miniBossRoomOf(level).role === 'treasury' ? 0 : 1)
  })

  it('offers the experience for level 5 to most, and for the seal to all', () => {
    const offers = levels.map(experienceIn).sort((a, b) => a - b)
    const median = offers[Math.floor(offers.length / 2)] ?? 0
    expect(median).toBeGreaterThan(EXPERIENCE[id] * 0.9)
    expect(median).toBeLessThan(EXPERIENCE[id] * 1.1)

    const without = levelsOf(id, 0).map(experienceIn)
    expect(Math.min(...without)).toBeGreaterThan(spanOf(SEAL_LEVEL).levelStart)
  })

  it('gives the same level for the same seed, and another for another', () => {
    expect(generate(7, id, { projects: 3 })).toEqual(levels[6])
    expect(levels[7]?.objects).not.toEqual(levels[6]?.objects)
    expect(levels[7]?.monsters).not.toEqual(levels[6]?.monsters)
  })
})

describe.each(BOSS_KINDS)('generate: in front of %s', (boss) => {
  it.each(placesOf(boss))('has the hero before it in the %s, and no seal', (id) => {
    const isGood = (seed: number) => {
      const level = generate(seed, id, { projects: 3, boss })
      const foe = level.monsters.find(({ kind }) => kind === boss)
      const home = homeOf(level, boss)
      const cell = cellOf(home)
      if (!foe || !isOpen(level, cell.x, cell.y)) return false
      const seen = new Uint8Array(level.width * level.height)
      seenFrom(level, new Set(), cell, seen)
      const off =
        distance(home, centreOf(foe)) - (['monolith', 'dragon'].includes(boss) ? 5.5 : 4.2)
      return (
        !level.seal.length &&
        !level.objects.some(({ kind }) => kind === 'seal') &&
        Boolean(keeperOf(level.monsters)) &&
        Boolean(miniBossOf(level)) &&
        roomAt(level, home) === roomAt(level, foe) &&
        level.monsters.every(({ x, y }) => x !== cell.x || y !== cell.y) &&
        // Furniture may leave a clear way to a mini boss only from nearer
        Math.abs(off) <= (foe.isFinal ? 0.5 : 1.9) &&
        distance(home.facing ?? home, centreOf(foe)) === 0 &&
        seen[cellIndexAt(level, foe)] === 1
      )
    }
    expect(SEEDS.filter((seed) => !isGood(seed))).toEqual([])
  })
})

describe('generate', () => {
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
  const inRoom = (level: Level, index: number, check: (object: LevelObject) => boolean) =>
    level.objects.filter((object) => check(object) && roomAt(level, object)?.index === index)

  it.each([0, 1, MOST_CHESTS, MOST_CHESTS + 2])(
    'holds a chest for each of %i projects, up to the most',
    (projects) => {
      for (const { objects } of levelsOf('crypt', projects)) {
        const chests = objects.filter(({ content }) => content === 'project')
        expect(chests.filter(({ mimic }) => !mimic).map(({ project }) => project)).toEqual(
          Array.from({ length: Math.min(MOST_CHESTS, projects) }, (_, i) => i)
        )
      }
    }
  )

  it('turns a fence with the floor behind it, and round both kinds of corner', () => {
    const { level } = crypt(['...#', '.###', '.###'])
    expect([1, 2, 3].map((x) => fenceAt(level, x, 1))).toEqual([2, 0, 3])
    expect(fenceAt(level, 1, 2)).toBe(1)
  })

  it('has a chest of loot in six of ten rooms that hold nothing else', () => {
    const hasLoot = (level: Level, index: number) =>
      inRoom(level, index, ({ content }) => content === 'loot').length > 0
    expect(share(LEVELS.crypt, hasLoot)).toBeCloseTo(0.6, 1)
  })

  it('makes a courtyard of half the plain rooms of the castle', () => {
    const { courtyard } = SETTINGS.castle
    const isYard = (level: Level, index: number) => level.rooms[index]?.floor === courtyard?.floor
    expect(share(LEVELS.castle, isYard)).toBeCloseTo(0.5, 1)
  })

  it.each([
    ['forest', 'shrine', 1],
    ['swamp', 'shrine', 2],
    ['city', 'treasury', 3],
  ] as const)('stands lights in the %s: in a %s %i, unless one closes a way', (id, role, count) => {
    const isLit = (level: Level, index: number) => {
      const lights = inRoom(level, index, ({ kind }) => kind === SETTINGS[id].light)
      // Far from each other
      const isSpread = lights.every((one, i) =>
        lights.slice(i + 1).every((other) => distance(one, other) > 3)
      )
      return lights.length === count && isSpread
    }
    expect(share(LEVELS[id], isLit, role)).toBeGreaterThan(0.95)
  })

  it.each(['mines', 'city', 'swamp'] as const)('leaves no room of the %s dark', (id) => {
    const isDark = (level: Level, { index }: Room) =>
      !inRoom(level, index, ({ kind }) => kind === SETTINGS[id].light).length
    const hasDark = (level: Level) =>
      level.rooms.some((room) => room !== level.lair && isDark(level, room))
    expect(SEEDS.filter((_, i) => hasDark(LEVELS[id][i] as Level))).toEqual([])
  })

  it('leaves four of ten plain rooms of the forest dark', () => {
    const hasFire = (level: Level, index: number) =>
      inRoom(level, index, ({ kind }) => kind === 'campfire').length > 0
    expect(share(LEVELS.forest, hasFire)).toBeCloseTo(0.6, 1)
  })

  it.each(['mines', 'forest', 'city', 'swamp'] as const)(
    'fills the library of the %s, which has no shelves, with two things of the place',
    (id) => {
      const { clutter, light } = SETTINGS[id]
      const isFull = (level: Level, index: number) =>
        inRoom(level, index, ({ kind }) => kind !== light && clutter.includes(kind)).length === 2
      expect(share(LEVELS[id], isFull, 'library')).toBeGreaterThan(0.9)
    }
  )

  it('grows reeds in three of ten cells of water at a bank, and has trees drown further out', () => {
    const counts = { reeds: 0, bank: 0, deadtree: 0, open: 0 }
    for (const level of LEVELS.swamp) {
      const isGround = (x: number, y: number) => isLand(level, x, y)
      level.floor.forEach((kind, cell) => {
        if (kind !== WATER) return
        const { x, y } = pointAt(level, cell)
        const isAtBank =
          isGround(x - 1, y) || isGround(x + 1, y) || isGround(x, y - 1) || isGround(x, y + 1)
        counts[isAtBank ? 'bank' : 'open']++
      })
      for (const { kind, x, y } of level.objects)
        if (isWater(level, x, y) && (kind === 'reeds' || kind === 'deadtree')) counts[kind]++
    }
    expect(counts.reeds / counts.bank).toBeCloseTo(0.3)
    expect(counts.deadtree / counts.open).toBeCloseTo(0.06)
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
    for (const { rooms, entrance, lair } of LEVELS.crypt) {
      const depths = new Set(rooms.map((room) => room.depth))
      expect([...depths].every((one) => one === 0 || depths.has(one - 1))).toBe(true)
      expect(entrance.depth).toBe(0)
      expect(lair.depth).toBeGreaterThan(1)
    }
  })
})

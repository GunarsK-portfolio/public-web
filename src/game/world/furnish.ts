import type { Point } from '../iso'
import {
  indexAt,
  isOpen,
  isTall,
  type Carved,
  type LevelObject,
  type PropKind,
  type Room,
} from './level'
import type { Random } from './rng'
import type { Setting } from './settings'

// A chest for each project, three at most; the row's fourth place stays free
const CHEST_PLACES = [-3, -1, 1, 3]

const LOOSE = { blocks: true, loose: true }

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const
const AROUND = [...SIDES, [1, 1], [-1, -1], [1, -1], [-1, 1]] as const

export function furnish(
  random: Random,
  setting: Setting,
  level: Carved,
  projects: number
): LevelObject[] {
  const { rooms, seal } = level
  const objects: LevelObject[] = []

  const put = (
    kind: PropKind,
    { x, y }: Point,
    rest: Omit<LevelObject, 'kind' | 'x' | 'y'> = {}
  ) => {
    // A torch gives way to what hangs in its place
    const torch = objects.findIndex(
      (o) => o.kind === 'torch' && o.wall === rest.wall && o.x === x && o.y === y
    )
    if (torch >= 0) objects.splice(torch, 1)
    objects.push({ kind, x, y, ...rest })
    if (rest.blocks) level.blocked[indexAt(level, x, y)] = 1
  }
  const isIn = (room: Room, x: number, y: number) =>
    level.room[indexAt(level, x, y)] === room.index && isOpen(level, x, y)

  // The room's cells along its back walls, where the wall is tall enough to hang things on
  const north = ({ x, y, w }: Room): Point[] =>
    Array.from({ length: w - 2 }, (_, i) => ({ x: x + 1 + i, y })).filter((cell) =>
      isTall(level, cell.x, y - 1)
    )
  const west = ({ x, y, h }: Room): Point[] =>
    Array.from({ length: h - 2 }, (_, i) => ({ x, y: y + 1 + i })).filter((cell) =>
      isTall(level, x - 1, cell.y)
    )
  // Both walls' cells, each with its wall and how far along it is
  const backWalls = (room: Room) => [
    ...north(room).map((cell) => ({ cell, wall: 'north' as const, offset: cell.x - room.x })),
    ...west(room).map((cell) => ({ cell, wall: 'west' as const, offset: cell.y - room.y })),
  ]

  // The middle stays clear for the portfolio's object and the hero
  const isMiddle = ({ cx, cy }: Room, x: number, y: number) =>
    Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 1
  const spot = (room: Room, margin: number): Point | undefined => {
    for (let tries = 0; tries < 80; tries++) {
      const x = random.int(room.x + margin, room.x + room.w - 1 - margin)
      const y = random.int(room.y + margin, room.y + room.h - 1 - margin)
      const crowded = objects.some((o) => Math.abs(o.x - x) + Math.abs(o.y - y) < 2)
      if (isIn(room, x, y) && !isMiddle(room, x, y) && !crowded) return { x, y }
    }
    return undefined
  }
  const scatter = (kind: PropKind, room: Room, margin: number, rest?: Partial<LevelObject>) => {
    const cell = spot(room, margin)
    if (cell) put(kind, cell, rest)
  }
  // Under the ceiling, where the two back walls meet
  const cobweb = ({ x, y }: Room) => {
    const isFree = !objects.some((o) => o.x === x && o.y === y)
    if (isFree && isTall(level, x - 1, y) && isTall(level, x, y - 1)) put('cobweb', { x, y })
  }
  const clutter = (room: Room, count: number, margin: number) => {
    for (let i = 0; i < count; i++) {
      const kind = random.pick(setting.clutter)
      if (kind === 'cobweb') cobweb(room)
      else scatter(kind, room, margin, LOOSE)
    }
  }

  for (const room of rooms) {
    const { x, y, w, h, cx, cy } = room
    const at = (dx: number, dy: number): Point => ({ x: cx + dx, y: cy + dy })
    const onTorch = (offset: number) => offset % 4 === 2
    if (room.role !== 'lair')
      for (const { cell, wall, offset } of backWalls(room))
        if (onTorch(offset)) put('torch', cell, { wall })

    switch (room.role) {
      case 'entrance': {
        // Between two torches where the walls allow it
        const spots = backWalls(room)
        const stairs =
          spots.find(({ offset }) => offset === 4) ?? spots.find(({ offset }) => !onTorch(offset))
        if (stairs) put('stairs', stairs.cell, { wall: stairs.wall, blocks: true })
        const banner = north(room).find((cell) => cell.x === x + 2)
        if (banner) put('banner', banner, { wall: 'north' })
        put('sign', at(2, 0), { content: 'intro', blocks: true })
        break
      }
      case 'library':
        for (const { cell, wall, offset } of backWalls(room))
          if (!onTorch(offset)) put('shelf', cell, { wall, blocks: true })
        put('lectern', at(0, 0), { content: 'about', blocks: true })
        put('table', at(2, 2), LOOSE)
        break
      case 'armory':
        north(room).forEach((cell, i) => {
          if (i % 3 === 0) put('rack', cell, { wall: 'north', blocks: true })
        })
        put('rack', at(0, -1), { content: 'skills', blocks: true })
        put('anvil', at(2, 1), LOOSE)
        scatter('barrel', room, 1, LOOSE)
        scatter('crate', room, 1, LOOSE)
        break
      case 'records': {
        const wall = north(room)
        const middle = wall[Math.floor(wall.length / 2)]
        if (middle) put('tapestry', middle, { wall: 'north', content: 'experience' })
        for (const cell of west(room))
          if ((cell.y - y) % 3 === 1) put('banner', cell, { wall: 'west' })
        for (const dy of [2, -1])
          for (const dx of [-3, 3])
            if (isOpen(level, cx + dx, cy + dy)) put('pillar', at(dx, dy), { blocks: true })
        break
      }
      case 'treasury': {
        const free = random.int(0, CHEST_PLACES.length - 1)
        CHEST_PLACES.filter((_, i) => i !== free)
          .slice(0, projects)
          .forEach((dx, project) =>
            put('chest', at(dx, -1), { content: 'project', project, blocks: true })
          )
        scatter('gold', room, 1)
        scatter('gold', room, 1)
        break
      }
      case 'workshop': {
        const [first, shelf = first] = north(room)
        if (shelf) put('minis', shelf, { wall: 'north', content: 'miniatures', blocks: true })
        const wall = west(room)
        const middle = wall[Math.floor(wall.length / 2)]
        if (middle) put('diplomas', middle, { wall: 'west', content: 'certifications' })
        put('table', at(0, 1), LOOSE)
        put('anvil', at(2, 2), LOOSE)
        break
      }
      case 'making':
        put('drafting', at(0, -1), { content: 'built', blocks: true })
        put('table', at(2, 1), LOOSE)
        clutter(room, 2, 1)
        break
      case 'shrine':
        put('shrine', at(0, 0), { content: 'shrine', blocks: true })
        break
      case 'lair':
        put(
          'chestOpen',
          { x: cx + 1, y: y + 1 },
          { content: 'contact', hidden: true, blocks: true }
        )
        for (const cell of [
          { x: cx - 3, y: y + 2 },
          { x: cx + 3, y: y + 2 },
          { x: cx, y: y + 1 },
        ])
          put('gold', cell)
        for (const dx of [2, w - 3])
          for (const dy of [2, h - 3])
            put('pillar', { x: x + dx, y: y + dy }, { blocks: true, brazier: true })
        for (let i = 0; i < 5; i++) scatter('bones', room, 2)
        break
      case 'filler':
        clutter(room, random.int(2, 4), 0)
        break
    }
  }
  for (const cell of seal) put('seal', cell)
  return clearPockets(level, objects)
}

// Every cell the hero could walk to from the entrance, the seal taken as open
export function reachable(level: Carved): Uint8Array {
  const { width, height, entrance } = level
  const seen = new Uint8Array(width * height)
  const queue = [{ x: entrance.cx, y: entrance.cy }]
  seen[indexAt(level, entrance.cx, entrance.cy)] = 1
  for (let cell = queue.pop(); cell; cell = queue.pop())
    for (const [dx, dy] of SIDES) {
      const x = cell.x + dx
      const y = cell.y + dy
      const index = indexAt(level, x, y)
      if (!isOpen(level, x, y) || seen[index]) continue
      seen[index] = 1
      queue.push({ x, y })
    }
  return seen
}

// Thin props can wall off a pocket of floor: take away the loose ones around it
function clearPockets(level: Carved, objects: LevelObject[]): LevelObject[] {
  let kept = objects
  for (;;) {
    const seen = reachable(level)
    const inPocket = ({ x, y }: LevelObject) =>
      AROUND.some(([dx, dy]) => {
        const nx = x + dx
        const ny = y + dy
        return isOpen(level, nx, ny) && !seen[indexAt(level, nx, ny)]
      })
    const cleared = kept.filter((o) => o.loose && inPocket(o))
    if (!cleared.length) {
      // What fixed furniture still walls off is no floor to stand on
      seen.forEach((yes, cell) => {
        if (!yes) level.blocked[cell] = 1
      })
      return kept
    }
    for (const { x, y } of cleared) level.blocked[indexAt(level, x, y)] = 0
    kept = kept.filter((o) => !cleared.includes(o))
  }
}

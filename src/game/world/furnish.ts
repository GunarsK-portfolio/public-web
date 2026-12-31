import { cellsAround, distance, nearest, type Point } from '../iso'
import { FAR, flowTo } from './grid'
import {
  cellIndexAt,
  FLAT,
  indexAt,
  isLand,
  isMiddle,
  isOpen,
  isOpenIn,
  isTall,
  miniBossRoomOf,
  MOST_CHESTS,
  openCellsOf,
  pointAt,
  WATER,
  type Carved,
  type LevelObject,
  type PropKind,
  type Room,
} from './level'
import type { Random } from './rng'
import type { Setting } from './settings'

// Side by side, a cell between two: a chest for each project, and the mimic among them
const CHEST_PLACES = Array.from({ length: MOST_CHESTS + 1 }, (_, i) => 2 * i - MOST_CHESTS)
const CHEST = { content: 'project', blocks: true } as const

const LOOSE = { blocks: true, loose: true }
// Along a back wall: the cell of its first torch, and the cells from one to the next
const FIRST_TORCH = 2
const TORCH_EVERY = 4
// Where nothing hangs, a room with more cells than this has a third light
const TWO_LIGHTS = 90
// How much of the water has something in it: beside a bank reeds, further out drowned trees
const REEDS = 0.3
const DROWNED = 0.06

// The four a cell shares a side with
const beside = ({ x, y }: Point): Point[] => [
  { x: x + 1, y },
  { x: x - 1, y },
  { x, y: y + 1 },
  { x, y: y - 1 },
]

export function furnish(
  random: Random,
  setting: Setting,
  level: Carved,
  projects: number
): LevelObject[] {
  const { rooms, seal } = level
  const objects: LevelObject[] = []
  const taken = new Set<number>()

  const put = (
    kind: PropKind,
    { x, y }: Point,
    rest: Omit<LevelObject, 'kind' | 'x' | 'y'> = {}
  ) => {
    // A torch gives way to what hangs in its place
    if (rest.wall) {
      const torch = objects.findIndex(
        (o) => o.kind === setting.light && o.wall === rest.wall && o.x === x && o.y === y
      )
      if (torch >= 0) objects.splice(torch, 1)
    }
    objects.push({ kind, x, y, ...rest })
    taken.add(indexAt(level, x, y))
    if (rest.blocks) level.blocked[indexAt(level, x, y)] = 1
  }

  const isDry = ({ x, y }: Point) => isLand(level, x, y)
  const isEmpty = ({ x, y }: Point) => !taken.has(indexAt(level, x, y))
  const emptyCells = (room: Room) => openCellsOf(level, room).filter(isEmpty)
  // A ragged room may have no floor at the place meant
  const emptyNear = (room: Room, place: Point) =>
    nearest(emptyCells(room), (cell) => distance(cell, place)) ?? place

  const canHang = (x: number, y: number) => Boolean(setting.hasBackWalls) && isTall(level, x, y)
  // The room's cells along its back walls, where the wall is tall enough to hang things on
  const north = ({ x, y, w }: Room): Point[] =>
    Array.from({ length: w - 2 }, (_, i) => ({ x: x + 1 + i, y })).filter((cell) =>
      canHang(cell.x, y - 1)
    )
  const west = ({ x, y, h }: Room): Point[] =>
    Array.from({ length: h - 2 }, (_, i) => ({ x, y: y + 1 + i })).filter((cell) =>
      canHang(x - 1, cell.y)
    )
  const middleOf = (cells: Point[]) => cells[Math.floor(cells.length / 2)]
  // Both walls' cells, each with its wall and how far along it is
  const backWalls = (room: Room) => [
    ...north(room).map((cell) => ({ cell, wall: 'north' as const, offset: cell.x - room.x })),
    ...west(room).map((cell) => ({ cell, wall: 'west' as const, offset: cell.y - room.y })),
  ]

  const spot = (room: Room, margin: number): Point | undefined => {
    for (let tries = 0; tries < 80; tries++) {
      const x = random.int(room.x + margin, room.x + room.w - 1 - margin)
      const y = random.int(room.y + margin, room.y + room.h - 1 - margin)
      const crowded = objects.some((o) => Math.abs(o.x - x) + Math.abs(o.y - y) < 2)
      if (isOpenIn(level, room, x, y) && !isMiddle(room, x, y) && !crowded) return { x, y }
    }
    return undefined
  }
  const scatter = (kind: PropKind, room: Room, margin: number, rest?: Partial<LevelObject>) => {
    const cell = spot(room, margin)
    if (cell) put(kind, cell, rest)
  }
  // Under the ceiling, where the two back walls meet
  const cobweb = ({ x, y }: Room) => {
    if (isEmpty({ x, y }) && canHang(x - 1, y) && canHang(x, y - 1)) put('cobweb', { x, y })
  }
  const clutter = (room: Room, count: number, margin: number) => {
    const { courtyard } = setting
    const kinds = room.floor === courtyard?.floor ? courtyard.clutter : setting.clutter
    for (let i = 0; i < count; i++) {
      const kind = random.pick(kinds)
      if (kind === 'cobweb') cobweb(room)
      else scatter(kind, room, margin, FLAT.includes(kind) ? {} : LOOSE)
    }
  }
  // A post there would stand before something with content, as the camera looks
  const hides = ({ x, y }: Point) =>
    objects.some((o) => o.content && x - o.x === y - o.y && [1, 2].includes(x - o.x))
  // Lights that stand on the floor: a fire inside the room, or posts at its rim, far from each other
  const light = (room: Room) => {
    if (setting.light === 'campfire') {
      const isLit = room.role !== 'filler' || random.chance(0.6)
      // Off the walls where the room is large enough
      const place = isLit && (spot(room, 2) ?? spot(room, 1))
      if (place) put('campfire', place, LOOSE)
      return
    }
    const rim = random.shuffle(
      emptyCells(room).filter((cell) => !beside(cell).every(isDry) && !hides(cell))
    )
    const posts = rim.slice(0, 1)
    const awayOf = (cell: Point) => Math.min(...posts.map((post) => distance(cell, post)))
    const count = room.w * room.h > TWO_LIGHTS ? 3 : 2
    while (posts.length < Math.min(count, rim.length))
      posts.push(nearest(rim, (cell) => -awayOf(cell)) as Point)
    for (const post of posts) put(setting.light, post, LOOSE)
  }

  for (const room of rooms) {
    const { x, y, w, h, cx, cy } = room
    const at = (dx: number, dy: number): Point => ({ x: cx + dx, y: cy + dy })
    const onTorch = (offset: number) => offset % TORCH_EVERY === FIRST_TORCH
    if (room.role !== 'lair')
      for (const { cell, wall, offset } of backWalls(room))
        if (onTorch(offset)) put(setting.light, cell, { wall })

    switch (room.role) {
      case 'entrance': {
        // Halfway to the second torch where the walls allow it; on the north wall the banner has the place of the first
        const spots = backWalls(room)
        const stairs =
          spots.find(({ offset }) => offset === FIRST_TORCH + TORCH_EVERY / 2) ??
          spots.find(({ offset }) => !onTorch(offset))
        if (stairs) put(setting.entrance, stairs.cell, { wall: stairs.wall, blocks: true })
        else put(setting.entrance, emptyNear(room, { x, y }), { blocks: true })
        const banner = north(room).find((cell) => cell.x === x + FIRST_TORCH)
        if (banner) put('banner', banner, { wall: 'north' })
        put('sign', at(2, 0), { content: 'intro', blocks: true })
        break
      }
      case 'library':
        for (const { cell, wall, offset } of backWalls(room))
          if (!onTorch(offset)) put('shelf', cell, { wall, blocks: true })
        put('lectern', at(0, 0), { content: 'about', blocks: true })
        put('table', at(2, 2), LOOSE)
        if (!setting.hasBackWalls) clutter(room, 2, 1)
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
        const middle = middleOf(north(room))
        if (middle) put('tapestry', middle, { wall: 'north', content: 'experience' })
        else {
          put('bannerpole', at(0, -2), { content: 'experience', blocks: true })
          for (const dx of [-3, 3]) put('bannerpole', at(dx, -1), { blocks: true })
        }
        for (const cell of west(room))
          if ((cell.y - y) % 3 === 1) put('banner', cell, { wall: 'west' })
        for (const dy of [2, -1])
          for (const dx of [-3, 3])
            if (isOpen(level, cx + dx, cy + dy)) put(setting.stone, at(dx, dy), { blocks: true })
        break
      }
      case 'treasury': {
        const mimic = random.pick(CHEST_PLACES)
        CHEST_PLACES.filter((dx) => dx !== mimic)
          .slice(0, projects)
          .forEach((dx, project) => put('chest', at(dx, -1), { ...CHEST, project }))
        // None beside the mini boss
        if (room !== miniBossRoomOf(level)) put('chest', at(mimic, -1), { ...CHEST, mimic: true })
        scatter('gold', room, 1)
        scatter('gold', room, 1)
        break
      }
      case 'workshop': {
        const [first, shelf = first] = north(room)
        if (shelf) put('minis', shelf, { wall: 'north', content: 'miniatures', blocks: true })
        else put('stall', at(-2, -1), { content: 'miniatures', blocks: true })
        const middle = middleOf(west(room))
        if (middle) put('diplomas', middle, { wall: 'west', content: 'certifications' })
        else put('board', at(2, -1), { content: 'certifications', blocks: true })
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
        put('chestOpen', emptyNear(room, { x: cx + 1, y: y + 1 }), {
          content: 'contact',
          hidden: true,
          blocks: true,
        })
        for (const place of [
          { x: cx - 3, y: y + 2 },
          { x: cx + 3, y: y + 2 },
          { x: cx, y: y + 1 },
        ])
          put('gold', emptyNear(room, place))
        for (const dx of [2, w - 3])
          for (const dy of [2, h - 3])
            put(setting.lairLight, emptyNear(room, { x: x + dx, y: y + dy }), {
              blocks: true,
              brazier: true,
            })
        for (let i = 0; i < 5; i++) scatter('bones', room, 2)
        break
      case 'filler':
        clutter(room, random.int(2, 4), 0)
        if (random.chance(0.6)) scatter('chest', room, 1, { content: 'loot', blocks: true })
        break
    }
    // After the furniture, whose places are given
    if (!setting.hasBackWalls && room.role !== 'lair') light(room)
  }
  for (const cell of seal) put('seal', cell)
  level.floor.forEach((kind, index) => {
    if (kind !== WATER) return
    const cell = pointAt(level, index)
    const isAtBank = beside(cell).some(isDry)
    if (random.chance(isAtBank ? REEDS : DROWNED)) put(isAtBank ? 'reeds' : 'deadtree', cell)
  })
  return clearPockets(level, objects)
}

// Every cell the hero could walk to from the entrance, the seal taken as open
export function reachable(level: Carved): Uint8Array {
  const { cx, cy } = level.entrance
  const steps = flowTo(level, (x, y) => isOpen(level, x, y), { x: cx, y: cy })
  return Uint8Array.from(steps, (far) => Number(far !== FAR))
}

// Thin props can wall off a pocket of floor: take away the loose ones that do
function clearPockets(level: Carved, objects: LevelObject[]): LevelObject[] {
  let kept = objects
  for (;;) {
    const seen = reachable(level)
    const borders = (object: LevelObject, isReached: 0 | 1) =>
      cellsAround(object, 1).some(
        ({ x, y }) => isOpen(level, x, y) && seen[indexAt(level, x, y)] === isReached
      )
    const around = kept.filter((o) => o.loose && borders(o, 0))
    // Those between it and the rest will do, unless they stand two deep
    const between = around.filter((o) => borders(o, 1))
    const cleared = between.length ? between : around
    if (!cleared.length) {
      // What fixed furniture still walls off is no floor to stand on
      seen.forEach((yes, cell) => {
        if (!yes) level.blocked[cell] = 1
      })
      // Open until the hoard is there, though no way to a pocket it would close
      for (const object of kept) if (object.hidden) level.blocked[cellIndexAt(level, object)] = 0
      return kept
    }
    for (const object of cleared) level.blocked[cellIndexAt(level, object)] = 0
    kept = kept.filter((o) => !cleared.includes(o))
  }
}

import { distance, nearest, type Point } from '../iso'
import {
  CHAMPION_IDS,
  isMiddle,
  openCellsOf,
  type Carved,
  type MonsterKind,
  type Room,
  type Spawn,
} from './level'
import type { Random } from './rng'
import type { RoomRole, Setting } from './settings'

// Draws for a room at most, a pair being one; and by its role, on top of two and of one for every three rooms on the way there
const MOST = 5
const EXTRA: Partial<Record<RoomRole, number>> = { treasury: -1, filler: 1 }
// None but the keeper of the lair lives there
const EMPTY: readonly RoomRole[] = ['entrance', 'shrine', 'lair']

interface Habits {
  // In a whole level
  most?: number
  // Always two of them; a pack animal makes no champion
  inPairs?: boolean
  // It fills its cell: one to a room, and no champion either
  isAlone?: boolean
}

const HABITS: Partial<Record<MonsterKind, Habits>> = {
  rat: { inPairs: true },
  spider: { most: 4 },
  cube: { most: 2, isAlone: true },
}
const habitsOf = (kind: MonsterKind): Habits => HABITS[kind] ?? {}
const canLead = ({ kind }: Spawn) => !habitsOf(kind).inPairs && !habitsOf(kind).isAlone

export function populate(random: Random, setting: Setting, level: Carved): Spawn[] {
  const monsters: Spawn[] = []
  // What takes the place of one too many
  const [, common] = setting.monsters
  const deepest = setting.monsters.at(-1) ?? common

  const freeCells = (room: Room): Point[] =>
    openCellsOf(level, room).filter(({ x, y }) => !isMiddle(room, x, y))

  const settle = (room: Room, extra: number): Spawn[] => {
    const pool = setting.monsters[Math.floor(room.depth / 2)] ?? deepest
    const cells = random.shuffle(freeCells(room))
    const here: Spawn[] = []
    const stand = (kind: MonsterKind, cell: Point | undefined) => {
      if (!cell) return
      cells.splice(cells.indexOf(cell), 1)
      here.push({ kind, ...cell })
    }
    const isFull = (kind: MonsterKind) => {
      const count = [...monsters, ...here].filter((other) => other.kind === kind).length
      return count >= (habitsOf(kind).most ?? Infinity)
    }
    const count = Math.min(MOST, 2 + Math.floor(room.depth / 3) + extra)
    for (let i = 0; i < count; i++) {
      const drawn = random.pick(pool)
      const isTooMany = habitsOf(drawn).isAlone && here.some(({ kind }) => kind === drawn)
      const kind =
        isFull(drawn) || isTooMany ? random.pick(common.filter((other) => !isFull(other))) : drawn
      const [cell] = cells
      stand(kind, cell)
      if (cell && habitsOf(kind).inPairs)
        stand(
          kind,
          nearest(cells, (other) => distance(other, cell))
        )
    }
    return here
  }

  const crews: Spawn[][] = []
  for (const room of level.rooms) {
    if (EMPTY.includes(room.role)) continue
    const here = settle(room, EXTRA[room.role] ?? 0)
    monsters.push(...here)
    if (room.depth > 1) crews.push(here.filter(canLead))
  }
  const led = random.shuffle(crews.filter((crew) => crew.length))
  CHAMPION_IDS.forEach((champion, i) => {
    const leader = led[i]?.[0]
    if (leader) leader.champion = champion
  })

  const { cx, cy } = level.lair
  return [...monsters, { kind: setting.keeper, x: cx, y: cy, isFinal: true }]
}

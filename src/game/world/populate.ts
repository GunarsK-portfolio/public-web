import { distance, nearest, type Point } from '../iso'
import { brings, partyOf } from '../rules/monsters'
import type { BossKind } from './bosses'
import {
  CHAMPION_IDS,
  EMPTY_ROLES,
  isMiddle,
  miniBossRoomOf,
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
// Those that stand beside a mini boss at most, its escorts first
const MOST_BESIDE_BOSS = 2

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

// boss: one that must be among them, in a place that has it
export function populate(
  random: Random,
  setting: Setting,
  level: Carved,
  boss?: BossKind
): Spawn[] {
  const crews = new Map<Room, Spawn[]>()
  // What takes the place of one too many
  const [, common] = setting.monsters
  const deepest = setting.monsters.at(-1) ?? common

  const freeCells = (room: Room): Point[] =>
    openCellsOf(level, room).filter(({ x, y }) => !isMiddle(room, x, y))

  const settle = (room: Room): Spawn[] => {
    const pool = setting.monsters[Math.floor(room.depth / 2)] ?? deepest
    const cells = random.shuffle(freeCells(room))
    const here: Spawn[] = []
    const stand = (kind: MonsterKind, cell: Point | undefined) => {
      if (!cell) return
      cells.splice(cells.indexOf(cell), 1)
      here.push({ kind, ...cell })
    }
    const isFull = (kind: MonsterKind) => {
      const count = [...crews.values(), here].flat().filter((other) => other.kind === kind).length
      return count >= (habitsOf(kind).most ?? Infinity)
    }
    const count = Math.min(MOST, 2 + Math.floor(room.depth / 3) + (EXTRA[room.role] ?? 0))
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

  for (const room of level.rooms)
    if (!EMPTY_ROLES.includes(room.role)) crews.set(room, settle(room))

  const bossRoom = miniBossRoomOf(level)
  const canBeLed = [...crews].filter(([{ depth }, crew]) => depth > 1 && crew.some(canLead))
  // Its room is left out after the draw, and the bosses are drawn last: a seed keeps its other monsters
  const led = random.shuffle(canBeLed).filter(([room]) => room !== bossRoom)
  CHAMPION_IDS.forEach((champion, i) => {
    const leader = led[i]?.[1].find(canLead)
    if (leader) leader.champion = champion
  })

  const drawFrom = (pool: readonly BossKind[]) =>
    pool.find((kind) => boss && brings(kind, boss)) ?? random.pick(pool)
  const party = partyOf(drawFrom(setting.miniBosses))
  // Its escorts take the place of those who live there
  const beside = (crews.get(bossRoom) ?? [])
    .filter(({ kind }) => !habitsOf(kind).inPairs)
    .slice(0, MOST_BESIDE_BOSS + 1 - party.length)
  const isFree = (cell: Point) => beside.every((other) => distance(other, cell) > 0)
  const cells = random.shuffle(freeCells(bossRoom).filter(isFree))
  const arrivals = cells.slice(0, party.length).map((cell, i) => ({
    kind: party[i] as MonsterKind,
    ...cell,
  }))
  crews.set(bossRoom, [...arrivals, ...beside])

  const { cx, cy } = level.lair
  const finalBoss = { kind: drawFrom(setting.finalBosses), x: cx, y: cy, isFinal: true }
  return [...crews.values(), finalBoss].flat()
}

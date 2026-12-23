import { cellsAround, distance, towards, type Point } from '../iso'
import {
  cellsOf,
  indexAt,
  isFloor,
  isInside,
  isWater,
  pointAt,
  WATER,
  type Carved,
  type Room,
  type Size,
} from './level'
import { LAIRS } from './names'
import type { Random } from './rng'
import type { RoomRole, Setting } from './settings'

// Each room stands somewhere inside its own slot
const COLS = 4
const ROWS = 3
const SLOT = 18
const SLOTS = COLS * ROWS
const START = SLOTS - 1
const LOOPS = 3

const SIZES: Partial<Record<RoomRole, [w: number, h: number]>> = {
  entrance: [9, 9],
  library: [11, 10],
  armory: [10, 10],
  records: [12, 9],
  treasury: [11, 10],
  workshop: [10, 9],
  making: [10, 9],
  lair: [15, 14],
  shrine: [7, 7],
}
const CONTENT_ROLES: RoomRole[] = ['library', 'armory', 'records', 'treasury', 'workshop', 'making']

// Cells a winding passage strays from its line at most, and from its start until it may stray that far
const MOST_DRIFT = 2
const DRIFTS_IN = 6
// Waves that tear a room's edge: how many go around it, and the share of its size each is deep
const WAVES = [
  [3, 0.12],
  [5, 0.08],
  [7, 0.05],
] as const
// Rings of water around all floor
const WATER_RINGS = 3

type Link = [from: number, to: number]

function neighbours(slot: number) {
  const col = slot % COLS
  const found: number[] = []
  if (col > 0) found.push(slot - 1)
  if (col < COLS - 1) found.push(slot + 1)
  if (slot >= COLS) found.push(slot - COLS)
  if (slot < SLOTS - COLS) found.push(slot + COLS)
  return found
}

// A random tree from the entrance; the deepest slot is a leaf, so the lair gets a single link
function plan(random: Random) {
  const depth = new Map([[START, 0]])
  const links: Link[] = []
  const stack = [START]
  for (let slot = stack.at(-1); slot !== undefined; slot = stack.at(-1)) {
    const next = random.shuffle(neighbours(slot).filter((other) => !depth.has(other)))[0]
    if (next === undefined) {
      stack.pop()
      continue
    }
    depth.set(next, stack.length)
    links.push([slot, next])
    stack.push(next)
  }
  const byDepth = [...depth.keys()].sort((a, b) => (depth.get(a) ?? 0) - (depth.get(b) ?? 0))
  const lair = byDepth.pop() as number

  for (let i = 0; i < LOOPS; i++) {
    const from = random.int(0, SLOTS - 1)
    const to = random.pick(neighbours(from))
    const known = links.some((link) => link.includes(from) && link.includes(to))
    if (from !== lair && to !== lair && !known) links.push([from, to])
  }
  return { links, lair, between: byDepth.slice(1) }
}

// How many rooms each slot is from the entrance, the loops included
export function depthOf(links: Link[]) {
  const depth = new Map([[START, 0]])
  // What is added on the way is walked too, the nearest first
  for (const [slot, rooms] of depth)
    for (const other of links.filter((link) => link.includes(slot)).flat())
      if (!depth.has(other)) depth.set(other, rooms + 1)
  return depth
}

// The content rooms spread evenly over the whole depth; shrines and plain rooms fill the rest
function assignRoles(random: Random, lair: number, between: number[]) {
  const roles = new Map<number, RoomRole>([
    [START, 'entrance'],
    [lair, 'lair'],
  ])
  const step = (between.length - 1) / (CONTENT_ROLES.length - 1)
  random.shuffle(CONTENT_ROLES).forEach((role, i) => {
    roles.set(between[Math.round(i * step)] as number, role)
  })
  const rest = random.shuffle(between.filter((slot) => !roles.has(slot)))
  rest.forEach((slot, i) => roles.set(slot, i < 2 ? 'shrine' : 'filler'))
  return roles
}

function placeRoom(
  random: Random,
  setting: Setting,
  { index, role, depth }: Pick<Room, 'index' | 'role' | 'depth'>
): Room {
  const [w, h] = SIZES[role] ?? [random.int(6, 11), random.int(6, 11)]
  const x = 1 + (index % COLS) * SLOT + random.int(1, SLOT - w - 1)
  const y = 1 + Math.floor(index / COLS) * SLOT + random.int(1, SLOT - h - 1)
  const { courtyard, floors } = setting
  const isCourtyard = role === 'filler' && courtyard && random.chance(0.5)
  return {
    index,
    role,
    x,
    y,
    w,
    h,
    cx: x + Math.floor(w / 2),
    cy: y + Math.floor(h / 2),
    depth,
    floor: isCourtyard ? courtyard.floor : (floors[role] ?? floors.room),
    name: role === 'lair' ? LAIRS[setting.keeper] : setting.roomNames[role],
  }
}

// Whether a cell of a ragged room is inside its torn ellipse; the passages come in along the middle row and column
function insideOf(random: Random, { x, y, w, h, cx, cy }: Room) {
  const waves = WAVES.map(([turns, depth]) => ({ turns, depth, from: random.int(0, 600) / 100 }))
  return (cell: Point) => {
    const u = (cell.x + 0.5 - (x + w / 2)) / (w / 2)
    const v = (cell.y + 0.5 - (y + h / 2)) / (h / 2)
    const angle = Math.atan2(v, u)
    const edge = waves.reduce(
      (sum, { turns, depth, from }) => sum + depth * Math.sin(angle * turns + from),
      1.02
    )
    return cell.x === cx || cell.y === cy || Math.hypot(u, v) <= edge
  }
}

// An L with its bend halfway between the two rooms
function bend(a: Room, b: Room): Point[] {
  const [from, to] = a.index < b.index ? [a, b] : [b, a]
  if (to.index - from.index === 1) {
    const x = Math.floor((from.x + from.w + to.x) / 2)
    return [
      { x: from.cx, y: from.cy },
      { x, y: from.cy },
      { x, y: to.cy },
      { x: to.cx, y: to.cy },
    ]
  }
  const y = Math.floor((from.y + from.h + to.y) / 2)
  return [
    { x: from.cx, y: from.cy },
    { x: from.cx, y },
    { x: to.cx, y },
    { x: to.cx, y: to.cy },
  ]
}

// The middles of a passage from one corner to the next; a winding one sets off from the corner itself, so its stretches meet
function passage(random: Random, isWinding: boolean, from: Point, to: Point): Point[] {
  const way = towards(from, to)
  let drift = 0
  return Array.from({ length: distance(from, to) + 1 }, (_, step) => {
    if (isWinding && step % 2) {
      const next = drift + (random.chance(0.5) ? -1 : 1)
      drift = Math.max(-MOST_DRIFT, Math.min(MOST_DRIFT, next))
    }
    const share = Math.sin((Math.min(1, (step + 1) / DRIFTS_IN) * Math.PI) / 2)
    const off = Math.round(drift * share)
    return {
      x: from.x + way.x * step + Math.abs(way.y) * off,
      y: from.y + way.y * step + Math.abs(way.x) * off,
    }
  })
}

// Whether a cell is so many away from the edge of the map
const isInner = ({ width, height }: Size, x: number, y: number, margin = 1) =>
  isInside({ width: width - 2 * margin, height: height - 2 * margin }, x - margin, y - margin)

// The rock cells between two of water, which would look like holes in it
const holesIn = (level: Carved) =>
  level.floor.flatMap((kind, cell) => {
    if (kind !== null) return []
    const { x, y } = pointAt(level, cell)
    const isBetween = (dx: number, dy: number) =>
      isWater(level, x - dx, y - dy) && isWater(level, x + dx, y + dy)
    return isBetween(1, 0) || isBetween(0, 1) ? [cell] : []
  })

function flood(level: Carved) {
  const fill = (cell: number) => {
    level.floor[cell] = WATER
    level.blocked[cell] = 1
  }
  let shore = level.floor.flatMap((kind, cell) => (kind === null ? [] : [pointAt(level, cell)]))
  for (let ring = 0; ring < WATER_RINGS; ring++) {
    const wet: Point[] = []
    // By hand: cellsAround would make a level of water take twice as long
    for (const cell of shore)
      for (let y = cell.y - 1; y <= cell.y + 1; y++)
        for (let x = cell.x - 1; x <= cell.x + 1; x++) {
          if (!isInner(level, x, y) || isFloor(level, x, y)) continue
          fill(indexAt(level, x, y))
          wet.push({ x, y })
        }
    shore = wet
  }
  // One that closes can leave another beside it
  for (let holes = holesIn(level); holes.length; holes = holesIn(level)) holes.forEach(fill)
}

export function carve(random: Random, setting: Setting): Carved {
  const width = COLS * SLOT + 2
  const height = ROWS * SLOT + 2
  const { links, lair: lairSlot, between } = plan(random)
  const roles = assignRoles(random, lairSlot, between)
  const depth = depthOf(links)
  const rooms = Array.from({ length: SLOTS }, (_, index) =>
    placeRoom(random, setting, {
      index,
      role: roles.get(index) as RoomRole,
      depth: depth.get(index) as number,
    })
  )
  const lair = rooms[lairSlot] as Room
  const level: Carved = {
    width,
    height,
    floor: new Array<string | null>(width * height).fill(null),
    room: new Int16Array(width * height).fill(-1),
    blocked: new Uint8Array(width * height),
    rooms,
    entrance: rooms[START] as Room,
    lair,
    seal: [],
  }

  const isRagged = Boolean(setting.isRagged)
  for (const room of rooms) {
    const isInRoom = isRagged ? insideOf(random, room) : () => true
    for (const { x, y } of cellsOf(room).filter(isInRoom))
      level.floor[indexAt(level, x, y)] = room.floor
  }

  // With room for the water beside it
  const margin = setting.hasWater ? 2 : 1
  for (const [a, b] of links) {
    const corners = bend(rooms[a] as Room, rooms[b] as Room)
    corners.slice(1).forEach((to, i) => {
      for (const middle of passage(random, isRagged, corners[i] as Point, to))
        for (const { x, y } of cellsAround(middle, (setting.passage - 1) / 2))
          if (isInner(level, x, y, margin))
            level.floor[indexAt(level, x, y)] ??= setting.floors.corridor
    })
  }
  // The end of a passage inside a torn edge is the room's too, so the seal closes all of the lair
  for (const room of rooms)
    for (const { x, y } of cellsOf(room))
      if (isFloor(level, x, y)) level.room[indexAt(level, x, y)] = room.index

  for (let y = lair.y - 1; y <= lair.y + lair.h; y++)
    for (let x = lair.x - 1; x <= lair.x + lair.w; x++) {
      const beside = x < lair.x || x === lair.x + lair.w
      const above = y < lair.y || y === lair.y + lair.h
      if (beside !== above && isFloor(level, x, y)) level.seal.push({ x, y })
    }
  if (setting.hasWater) flood(level)
  return level
}

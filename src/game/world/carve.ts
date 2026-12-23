import { indexAt, isFloor, type Carved, type Room } from './level'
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
    floor: setting.floors[role] ?? setting.floors.room,
    name: setting.roomNames[role],
  }
}

// An L with its bend halfway between the two rooms
function bend(a: Room, b: Room): [number, number][] {
  const [from, to] = a.index < b.index ? [a, b] : [b, a]
  if (to.index - from.index === 1) {
    const x = Math.floor((from.x + from.w + to.x) / 2)
    return [
      [from.cx, from.cy],
      [x, from.cy],
      [x, to.cy],
      [to.cx, to.cy],
    ]
  }
  const y = Math.floor((from.y + from.h + to.y) / 2)
  return [
    [from.cx, from.cy],
    [from.cx, y],
    [to.cx, y],
    [to.cx, to.cy],
  ]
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

  for (const { index, x, y, w, h, floor } of rooms)
    for (let cy = y; cy < y + h; cy++)
      for (let cx = x; cx < x + w; cx++) {
        const cell = indexAt(level, cx, cy)
        level.floor[cell] = floor
        level.room[cell] = index
      }

  for (const [a, b] of links) {
    const corners = bend(rooms[a] as Room, rooms[b] as Room)
    corners.slice(1).forEach(([x1, y1], i) => {
      const [x0, y0] = corners[i] as [number, number]
      // Three cells wide
      for (let y = Math.min(y0, y1) - 1; y <= Math.max(y0, y1) + 1; y++)
        for (let x = Math.min(x0, x1) - 1; x <= Math.max(x0, x1) + 1; x++)
          level.floor[indexAt(level, x, y)] ??= setting.floors.corridor
    })
  }

  for (let y = lair.y - 1; y <= lair.y + lair.h; y++)
    for (let x = lair.x - 1; x <= lair.x + lair.w; x++) {
      const beside = x < lair.x || x === lair.x + lair.w
      const above = y < lair.y || y === lair.y + lair.h
      if (beside !== above && isFloor(level, x, y)) level.seal.push({ x, y })
    }
  return level
}

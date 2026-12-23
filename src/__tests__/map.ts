import { walkOn, type Walk } from '../game/world/grid'
import { WATER, type Level, type Room, type Spawn } from '../game/world/level'

// A level drawn in text: '#' stops both the walk and the sight
export function map(...rows: string[]) {
  const walk: Walk = (x, y) => (rows[y]?.[x] ?? '#') !== '#'
  return { walk, size: { width: rows[0]?.length ?? 0, height: rows.length } }
}

// The same as one room of a crypt, with 'o' for furniture that a shot does not pass but the sight does, and '~' for water
export function crypt(rows: string[], monsters: Spawn[] = []) {
  const { size } = map(...rows)
  const cells = rows.join('')
  const room: Room = {
    index: 0,
    role: 'filler',
    x: 0,
    y: 0,
    w: size.width,
    h: size.height,
    cx: 0,
    cy: 0,
    depth: 1,
    floor: 'stone',
  }
  const level: Level = {
    seed: 1,
    setting: 'crypt',
    ...size,
    floor: [...cells].map((cell) => (cell === '#' ? null : cell === '~' ? WATER : 'stone')),
    room: new Int16Array(cells.length),
    blocked: Uint8Array.from(cells, (cell) => Number('o~'.includes(cell))),
    rooms: [room],
    entrance: room,
    lair: room,
    seal: [],
    objects: [],
    monsters,
  }
  return { level, walk: walkOn(level, () => true) }
}

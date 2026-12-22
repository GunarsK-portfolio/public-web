import { indexAt, type Level, type Room } from '../world/level'
import { SETTINGS } from '../world/settings'

// What the hero sees by without a torch near, out to this many cells
export const HERO_LIGHT = 8.2
// Explored cells out of sight stay on the map this dark
export const MEMORY_SHADE = 212
export const MEMORY_TINT = 0x3b3648
const MAX_BRIGHTNESS = 1.3

interface Lamp {
  x: number
  y: number
  radius: number
  power: number
  // Light on a wall stays in its room
  room?: Room | undefined
}

function lampsOf(level: Level): Lamp[] {
  const { objects, rooms, room, seal } = level
  const lamps: Lamp[] = seal.map(({ x, y }) => ({ x, y, radius: 2.5, power: 0.5 }))
  for (const { kind, x, y, wall, brazier } of objects) {
    const own = { x, y, room: rooms[room[indexAt(level, x, y)] ?? -1] }
    if (brazier) lamps.push({ ...own, radius: 5.5, power: 0.9 })
    else if (kind === 'shrine') lamps.push({ ...own, radius: 3.2, power: 0.55 })
    else if (kind === 'torch')
      lamps.push({
        ...own,
        x: wall === 'west' ? x - 0.4 : x,
        y: wall === 'north' ? y - 0.4 : y,
        radius: 4.8,
        power: 0.85,
      })
  }
  return lamps
}

// The light each cell has of its own, before the hero's and the flicker
export function staticLight(level: Level): Float32Array {
  const { width, height, rooms, lair } = level
  const light = new Float32Array(width * height)
  const each = (
    { x, y, w, h }: Pick<Room, 'x' | 'y' | 'w' | 'h'>,
    add: (x: number, y: number) => number
  ) => {
    for (let cy = Math.max(0, y); cy < Math.min(height, y + h); cy++)
      for (let cx = Math.max(0, x); cx < Math.min(width, x + w); cx++) {
        const cell = indexAt(level, cx, cy)
        light[cell] = (light[cell] ?? 0) + add(cx, cy)
      }
  }
  // A room with the walls around it
  const withWalls = ({ x, y, w, h }: Room) => ({ x: x - 1, y: y - 1, w: w + 2, h: h + 2 })

  for (const { x, y, radius, power, room } of lampsOf(level)) {
    const reach = Math.ceil(radius)
    const around = {
      x: Math.floor(x) - reach,
      y: Math.floor(y) - reach,
      w: 2 * reach + 2,
      h: 2 * reach + 2,
    }
    each(
      room ? withWalls(room) : around,
      (cx, cy) => power * Math.max(0, 1 - Math.hypot(cx - x, cy - y) / radius)
    )
  }
  for (const room of rooms) each(withWalls(room), () => 0.1)
  each(withWalls(lair), () => 0.14)
  return light.map((value) => value + SETTINGS[level.setting].ambient)
}

export const brightnessAt = (still: number, flicker: number, distance: number) =>
  Math.min(MAX_BRIGHTNESS, still * flicker + Math.max(0, 1 - distance / HERO_LIGHT))

// The shade's opacity over a cell in sight
export const shadeFor = (brightness: number) =>
  Math.round(255 * Math.min(1, Math.max(0, 1 - brightness * 0.98)))

// The warm tint torchlight gives a sprite
export function tintFor(brightness: number): number {
  const b = Math.min(1.15, Math.max(0, brightness))
  const channel = (value: number) => Math.min(255, Math.round(value))
  return (
    (channel(255 * b) << 16) | (channel(232 * b + 8 * b * b) << 8) | channel(205 * b + 20 * b * b)
  )
}

// Upright faces are baked darker than floors, so they take a little more
export const tintForUpright = (brightness: number) =>
  tintFor(Math.max(0.3, brightness) * 1.15 + 0.06)

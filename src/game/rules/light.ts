import type { GlowArt } from '../art/effects'
import {
  along,
  cellsAround,
  centreOf,
  clamp,
  distance,
  stepAt,
  toWorld,
  TURN,
  type Point,
} from '../iso'
import { look, wayFrom, type Walk } from '../world/grid'
import {
  cellsOf,
  indexAt,
  isFloor,
  isInside,
  leanOf,
  roomAt,
  type Level,
  type LevelObject,
  type PropKind,
  type Room,
} from '../world/level'
import { SETTINGS, type Setting } from '../world/settings'

// He sees every cell nearer than this
const SIGHT = 13
// What he sees by without a torch near, out to this many cells
export const HERO_LIGHT = 8.2
// Explored cells out of sight stay on the map this dark
export const MEMORY_SHADE = 212
const MAX_BRIGHTNESS = 1.3
// What a room and the lair add to the place's own light
const ROOM_LIGHT = 0.1
const LAIR_LIGHT = 0.14

export interface Lamp extends Point {
  radius: number
  power: number
}

// How large a light on the floor may be there and not shine past the two lower walls into nothing
export function poolSize(level: Level, at: Point, most: number) {
  const isThere: Walk = (x, y) => isFloor(level, x, y)
  const rooms = [0, TURN / 4].map((a) => wayFrom(isThere, at, stepAt(a), 0.8 * most, 0).far / 0.8)
  return Math.max(0.3 * most, Math.min(...rooms))
}
// The same for one on its way that was so large before this step: it grows and shrinks by and by
export function easedPool(level: Level, at: Point, most: number, was: number, dt: number) {
  const step = 8 * dt
  return clamp(poolSize(level, at, most), was - step, was + step)
}

// The light of a prop, and the flame or the glow it is drawn with, so many pixels above the floor and to the right
interface Shine {
  light?: Pick<Lamp, 'radius' | 'power'> & { leavesRoom?: boolean }
  flame?: { height: number; scale: number }
  glow?: GlowArt & { height: number; right?: number }
}

const SHINES: Partial<Record<PropKind, Shine>> = {
  torch: { light: { radius: 4.8, power: 0.85 }, flame: { height: 33, scale: 1 } },
  campfire: {
    light: { radius: 6, power: 0.95, leavesRoom: true },
    flame: { height: 5, scale: 1.5 },
  },
  lantern: {
    light: { radius: 5, power: 0.75, leavesRoom: true },
    glow: { key: 'glow', height: 23, right: 6, scale: 0.42, alpha: 0.55 },
  },
  lamp: {
    light: { radius: 5, power: 0.75, leavesRoom: true },
    glow: { key: 'glow', height: 42, scale: 0.5, alpha: 0.6 },
  },
  crystal: {
    light: { radius: 2.5, power: 0.35, leavesRoom: true },
    glow: { key: 'glowBlue', height: 10, scale: 0.5, alpha: 0.45 },
  },
  mushroom: { glow: { key: 'glowBlue', height: 5, scale: 0.3, alpha: 0.3 } },
  shrine: {
    light: { radius: 3.2, power: 0.55 },
    glow: { key: 'glowBlue', height: 18, scale: 0.9, alpha: 0.5 },
  },
  seal: {
    light: { radius: 2.5, power: 0.5 },
    glow: { key: 'glowRed', height: 22, scale: 1, alpha: 0.45 },
  },
  // The hoard
  chestOpen: {
    light: { radius: 3.2, power: 0.55 },
    glow: { key: 'glowGold', height: 10, scale: 1.1, alpha: 0.6 },
  },
}
const BRAZIER: Shine = { light: { radius: 5.5, power: 0.9 }, flame: { height: 47, scale: 1.6 } }

export const shineOf = ({ kind, brazier }: LevelObject) =>
  SHINES[kind] ?? (brazier ? BRAZIER : undefined)

// What burns: where it stands or hangs, and pixels from the floor up to its light
export interface Flame {
  object: LevelObject
  foot: Point
  height: number
}

// Lanterns too; the cold glow of crystals no wind puts out
export const flamesOf = ({ objects }: Level): Flame[] =>
  objects.flatMap((object) => {
    const { flame, glow } = shineOf(object) ?? {}
    const lantern = glow?.key === 'glow' ? glow : undefined
    const height = flame?.height ?? lantern?.height
    if (!height || object.hidden) return []
    // A lantern hangs so many pixels beside its post
    const aside = toWorld({ x: lantern?.right ?? 0, y: 0 })
    return [{ object, foot: along(centreOf(leanOf(object)), aside, 1), height }]
  })

// What of a lamp's light gets to a point
const lightOf = (lamp: Lamp, point: Point) =>
  lamp.power * Math.max(0, 1 - distance(lamp, point) / lamp.radius)

// The light each cell has of its own, before the hero's and the flicker
export function staticLight(level: Level): Float32Array {
  const { width, height, objects, rooms, lair } = level
  const light = new Float32Array(width * height)
  const add = (cells: Point[], lightAt: (cell: Point) => number) => {
    for (const at of cells) {
      if (!isInside(level, at.x, at.y)) continue
      const cell = indexAt(level, at.x, at.y)
      light[cell] = (light[cell] ?? 0) + lightAt(at)
    }
  }
  const withWalls = ({ x, y, w, h }: Room) => cellsOf({ x: x - 1, y: y - 1, w: w + 2, h: h + 2 })

  for (const object of objects) {
    const { light: shine } = shineOf(object) ?? {}
    if (!shine || object.hidden || object.isOut) continue
    const lamp = { ...shine, ...leanOf(object) }
    const room = shine.leavesRoom ? undefined : roomAt(level, object)
    const cells = room ? withWalls(room) : cellsAround(lamp, Math.ceil(lamp.radius))
    add(cells, (cell) => lightOf(lamp, cell))
  }
  for (const room of rooms) add(withWalls(room), () => ROOM_LIGHT)
  add(withWalls(lair), () => LAIR_LIGHT)
  const { ambient } = SETTINGS[level.setting]
  return light.map((value) => value + ambient)
}

// Looks around from a cell: fills inSight, and gives back what is lit then
export function seenFrom(
  level: Level,
  walls: ReadonlySet<number>,
  origin: Point,
  inSight: Uint8Array
): Set<number> {
  const { width, height, floor } = level
  look(level, (x, y) => !isFloor(level, x, y), origin, SIGHT, inSight)
  // Walls beside floor in sight count as seen, or corners would drop out
  const lit = new Set<number>()
  for (let y = Math.max(1, origin.y - SIGHT); y <= Math.min(height - 2, origin.y + SIGHT); y++)
    for (let x = Math.max(1, origin.x - SIGHT); x <= Math.min(width - 2, origin.x + SIGHT); x++) {
      const cell = indexAt(level, x, y)
      if (!inSight[cell]) continue
      lit.add(cell)
      if (floor[cell] === null) continue
      for (const dy of [-width, 0, width])
        for (const dx of [-1, 0, 1]) if (walls.has(cell + dy + dx)) lit.add(cell + dy + dx)
    }
  return lit
}

// By the still light with its flicker, and the lamps that move: the hero's, spells and bursts
export const brightnessAt = (still: number, point: Point, lamps: readonly Lamp[]) =>
  Math.min(
    MAX_BRIGHTNESS,
    lamps.reduce((sum, lamp) => sum + lightOf(lamp, point), still)
  )

// The shade's opacity over a cell in sight
export const shadeFor = (brightness: number) => Math.round(255 * clamp(1 - brightness * 0.98, 0, 1))

// The tint so much light gives a sprite
export type TintFor = (brightness: number) => number

// Warm as torchlight, in the colours of the place
export function createTintFor([red, green, blue]: Setting['tint']): TintFor {
  const channel = (value: number) => Math.min(255, Math.round(value))
  return (brightness) => {
    const b = clamp(brightness, 0, 1.15)
    return (
      (channel(255 * b * red) << 16) |
      (channel((232 * b + 8 * b * b) * green) << 8) |
      channel((205 * b + 20 * b * b) * blue)
    )
  }
}

// Both on one sprite, each taking its share of the light
export function multiplyTints(one: number, other: number): number {
  const channel = (shift: number) =>
    Math.round((((one >> shift) & 255) * ((other >> shift) & 255)) / 255) << shift
  return channel(16) | channel(8) | channel(0)
}

// Upright faces are baked darker than floors, so they take a little more
export const uprightFor = (brightness: number) => Math.max(0.3, brightness) * 1.15 + 0.06

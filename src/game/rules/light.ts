import type { SOFT } from '../art/effects'
import { along, distance, type Point } from '../iso'
import {
  indexAt,
  leanOf,
  roomAt,
  type Level,
  type LevelObject,
  type PropKind,
  type Room,
} from '../world/level'
import { SETTINGS, type Setting } from '../world/settings'

// What the hero sees by without a torch near, out to this many cells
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

// The room it lights with the walls around it, else all that is near
interface FixedLamp extends Lamp {
  room?: Room | undefined
}

// The light of a prop, and the flame or the glow it is drawn with, so many pixels above the floor and to the right
interface Shine {
  light?: Pick<Lamp, 'radius' | 'power'> & { leavesRoom?: boolean }
  flame?: { height: number; scale: number }
  glow?: {
    key: keyof typeof SOFT
    height: number
    right?: number
    scale: number
    alpha: number
  }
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

const lampsOf = (level: Level): FixedLamp[] =>
  level.objects.flatMap((object) => {
    const { light } = shineOf(object) ?? {}
    if (!light || object.hidden) return []
    const { radius, power, leavesRoom } = light
    const { x, y } = along(object, leanOf(object), 1)
    return [{ x, y, radius, power, room: leavesRoom ? undefined : roomAt(level, object) }]
  })

// What of a lamp's light gets to a point
const lightOf = (lamp: Lamp, point: Point) =>
  lamp.power * Math.max(0, 1 - distance(lamp, point) / lamp.radius)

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

  for (const lamp of lampsOf(level)) {
    const { x, y, radius, room } = lamp
    const reach = Math.ceil(radius)
    const around = {
      x: Math.floor(x) - reach,
      y: Math.floor(y) - reach,
      w: 2 * reach + 2,
      h: 2 * reach + 2,
    }
    each(room ? withWalls(room) : around, (cx, cy) => lightOf(lamp, { x: cx, y: cy }))
  }
  for (const room of rooms) each(withWalls(room), () => ROOM_LIGHT)
  each(withWalls(lair), () => LAIR_LIGHT)
  const { ambient } = SETTINGS[level.setting]
  return light.map((value) => value + ambient)
}

// By the still light with its flicker, and the lamps that move: the hero's, spells and bursts
export const brightnessAt = (still: number, point: Point, lamps: readonly Lamp[]) =>
  Math.min(
    MAX_BRIGHTNESS,
    lamps.reduce((sum, lamp) => sum + lightOf(lamp, point), still)
  )

// The shade's opacity over a cell in sight
export const shadeFor = (brightness: number) =>
  Math.round(255 * Math.min(1, Math.max(0, 1 - brightness * 0.98)))

// The tint so much light gives a sprite
export type TintFor = (brightness: number) => number

// Warm as torchlight, in the colours of the place
export function createTintFor([red, green, blue]: Setting['tint']): TintFor {
  const channel = (value: number) => Math.min(255, Math.round(value))
  return (brightness) => {
    const b = Math.min(1.15, Math.max(0, brightness))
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

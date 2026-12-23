import type { SOFT } from '../art/effects'
import { distance, type Point } from '../iso'
import {
  indexAt,
  leanOf,
  roomAt,
  type Level,
  type LevelObject,
  type PropKind,
  type Room,
} from '../world/level'
import { SETTINGS } from '../world/settings'

// What the hero sees by without a torch near, out to this many cells
export const HERO_LIGHT = 8.2
// Explored cells out of sight stay on the map this dark
export const MEMORY_SHADE = 212
const MAX_BRIGHTNESS = 1.3

export interface Lamp extends Point {
  radius: number
  power: number
}

// Light on a wall stays in its room
interface FixedLamp extends Lamp {
  room?: Room | undefined
}

// The light of a prop, and the flame or the glow it is drawn with, so many pixels above the floor
interface Shine extends Pick<Lamp, 'radius' | 'power'> {
  flame?: { height: number; scale: number }
  glow?: { key: keyof typeof SOFT; height: number; scale: number; alpha: number }
}

const SHINES: Partial<Record<PropKind, Shine>> = {
  torch: { radius: 4.8, power: 0.85, flame: { height: 33, scale: 1 } },
  shrine: {
    radius: 3.2,
    power: 0.55,
    glow: { key: 'glowBlue', height: 18, scale: 0.9, alpha: 0.5 },
  },
  seal: { radius: 2.5, power: 0.5, glow: { key: 'glowRed', height: 22, scale: 1, alpha: 0.45 } },
  // The hoard
  chestOpen: {
    radius: 3.2,
    power: 0.55,
    glow: { key: 'glowGold', height: 10, scale: 1.1, alpha: 0.6 },
  },
}
const BRAZIER: Shine = { radius: 5.5, power: 0.9, flame: { height: 47, scale: 1.6 } }

export const shineOf = ({ kind, brazier }: LevelObject) => (brazier ? BRAZIER : SHINES[kind])

const lampsOf = (level: Level): FixedLamp[] =>
  level.objects.flatMap((object) => {
    const shine = shineOf(object)
    if (!shine || object.hidden) return []
    const { radius, power } = shine
    const lean = leanOf(object)
    return [
      { x: object.x + lean.x, y: object.y + lean.y, radius, power, room: roomAt(level, object) },
    ]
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
  const { ambient } = SETTINGS[level.setting]
  for (const room of rooms) each(withWalls(room), () => ambient.room)
  each(withWalls(lair), () => ambient.lair)
  return light.map((value) => value + ambient.all)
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

// The warm tint torchlight gives a sprite
export function tintFor(brightness: number): number {
  const b = Math.min(1.15, Math.max(0, brightness))
  const channel = (value: number) => Math.min(255, Math.round(value))
  return (
    (channel(255 * b) << 16) | (channel(232 * b + 8 * b * b) << 8) | channel(205 * b + 20 * b * b)
  )
}

// Both on one sprite, each taking its share of the light
export function multiplyTints(one: number, other: number): number {
  const channel = (shift: number) =>
    Math.round((((one >> shift) & 255) * ((other >> shift) & 255)) / 255) << shift
  return channel(16) | channel(8) | channel(0)
}

// Upright faces are baked darker than floors, so they take a little more
export const tintForUpright = (brightness: number) =>
  tintFor(Math.max(0.3, brightness) * 1.15 + 0.06)

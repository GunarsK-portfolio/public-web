import type { Point } from './iso'

interface Key {
  // As the browser tells of it
  codes: readonly string[]
  // As the page writes it
  name: string
}

export const USE: Key = { codes: ['KeyE', 'Space'], name: 'E' }
export const DRINK: Key = { codes: ['KeyQ'], name: 'Q' }

// On either block of keys, one for each ability of a hero
export const ABILITY_KEYS = [1, 2, 3, 4, 5].map((key): Key => ({
  codes: [`Digit${key}`, `Numpad${key}`],
  name: `${key}`,
}))

// The way each key points, in cells: up the screen is towards -x and -y
export const STEER: Record<string, Point> = {
  KeyW: { x: -1, y: -1 },
  KeyA: { x: -1, y: 1 },
  KeyS: { x: 1, y: 1 },
  KeyD: { x: 1, y: -1 },
  ArrowUp: { x: -1, y: -1 },
  ArrowLeft: { x: -1, y: 1 },
  ArrowDown: { x: 1, y: 1 },
  ArrowRight: { x: 1, y: -1 },
}

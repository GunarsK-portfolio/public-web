import type { Aid } from '../run'

// The colours several pictures painted in code share, each row from dark to light
export const INK = '#120b1a'
export const FIRE = ['#b8321e', '#f2782c', '#ffc94a', '#fff3c4'] as const
// A tongue of flame, from its rim to its core
export const BLAZE = ['#4a1606', ...FIRE] as const
export const STEEL = ['#475d7d', '#7f98bb', '#c9dbef', '#ffffff'] as const
export const WOOD = ['#80492d', '#ab6e3e'] as const
export const MIST = ['#45205c', '#713d91', '#a66fc4'] as const
export const FROST = ['#232c66', '#3f78c8', '#8ec4ff', '#c8e6ff'] as const
export const BLOOD = ['#c2343f', '#e86a5a'] as const
export const GOLD = ['#b77f1f', '#eebf45', '#fff0a0'] as const
export const LEAF = ['#4eaa48', '#a6e872'] as const
export const BONE = ['#a99f86', '#e6ddc2'] as const
export const JELLY = ['#1d6b63', '#3fa38a'] as const
export const GRAVE = ['#4a4466', '#8fa070'] as const
export const SMOKE = ['#3a3038', '#5a4a48'] as const
export const BLADE = '#d8dee6'
// What helps the hero: the ring at his feet and the glow of his globe
export const AIDS: Record<Aid, string> = { shield: FROST[2], surge: '#ffb050' }
// Where nothing is: the page's own dark, --page in tokens.css
export const VOID = '#050408'

// The small map: its floor, what is lit now, water and the walls, then the marks on it
export const MAP = {
  floor: 'rgb(58 48 46 / 0.8)',
  lit: 'rgb(92 76 60 / 0.8)',
  water: 'rgb(36 62 84 / 0.8)',
  wall: 'rgb(196 160 108)',
  unread: 'rgb(255 214 110)',
  read: 'rgb(120 110 90)',
  foe: 'rgb(230 60 60)',
  hero: 'rgb(255 255 255)',
} as const

export type Rgb = readonly [r: number, g: number, b: number]

export const rgbOf = (colour: string): Rgb => [
  parseInt(colour.slice(1, 3), 16),
  parseInt(colour.slice(3, 5), 16),
  parseInt(colour.slice(5, 7), 16),
]

// As Phaser takes one
export const tintOf = (colour: string) => parseInt(colour.slice(1), 16)

// What a sprite's own colours are multiplied by
export const TINTS = {
  none: tintOf(STEEL[3]),
  // What is explored and out of sight
  memory: tintOf('#3b3648'),
  hurt: tintOf('#ff8080'),
  // The ring of Action Surge; that of Shield is painted in its own colour
  surge: tintOf(AIDS.surge),
  spaghetti: tintOf('#ffd890'),
  nda: tintOf('#a9c0ff'),
} as const

// What is added to a sprite under the mouse: a monster, and what he can use or pick up
export const GLEAMS = { foe: tintOf('#481c14'), thing: tintOf('#403418') } as const

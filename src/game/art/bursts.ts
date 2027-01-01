import {
  BLADE,
  BLOOD,
  BONE,
  FIRE,
  FROST,
  GOLD,
  GRAVE,
  JELLY,
  LEAF,
  MIST,
  SMOKE,
  STEEL,
  tintOf,
} from './palette'

export type Span = readonly [least: number, most: number]
// Chance here is the picture's own: drawn from the run's, it would change the fight
export const within = ([least, most]: Span) => least + Math.random() * (most - least)
export const oneOf = <Item>(items: readonly Item[]) =>
  items[Math.floor(Math.random() * items.length)] as Item

// How many of so many a second fall into this step, by time and not by picture
export const dueIn = (dt: number, each: number) => Math.floor(dt * each + Math.random())

// From 0 to 1 as if by chance, and always the same for the same one or two numbers
export const scatterOf =
  (p: number, q: number, much: number) =>
  (x: number, y = 1) =>
    Math.abs(Math.sin(x * p + y * q) * much) % 1

export interface Recipe {
  count: number
  colours: readonly number[]
  // Pixels a second
  speed: Span
  // Seconds
  life: Span
  // In pixels, at first and at last; most are two and shrink to nothing
  size?: readonly [first: number, last: number]
  // Pixels a second squared, down the screen
  gravity?: number
  // Pixels a second each goes up as well
  up?: number
  glows?: boolean
}

const tints = (...colours: string[]) => colours.map(tintOf)

// Crumbs of what those colours are of, so many pixels a second to the sides and up
export const grit = (
  colours: readonly string[],
  count: number,
  speed: Span,
  up: number
): Recipe => ({
  count,
  colours: tints(...colours),
  speed,
  life: [0.3, 0.8],
  size: [4, 1],
  gravity: 260,
  up,
})

// The same off steel, which glows
export const sparks = (count: number, speed: Span, up: number): Recipe => ({
  ...grit(FIRE.slice(1), count, speed, up),
  life: [0.15, 0.5],
  size: [2.6, 0],
  glows: true,
})

export const RECIPES = {
  ember: {
    count: 10,
    colours: tints(FIRE[2], FIRE[1], FIRE[3]),
    speed: [20, 70],
    life: [0.15, 0.4],
    glows: true,
  },
  spark: {
    count: 6,
    colours: tints(FROST[2], STEEL[3]),
    speed: [20, 60],
    life: [0.1, 0.3],
    glows: true,
  },
  ward: {
    count: 14,
    colours: tints(FROST[2], STEEL[3], FROST[1]),
    speed: [30, 70],
    life: [0.2, 0.5],
    glows: true,
  },
  mist: {
    count: 26,
    colours: tints(MIST[2], MIST[1], STEEL[3]),
    speed: [20, 80],
    life: [0.3, 0.7],
    size: [2.5, 0],
    gravity: -40,
    glows: true,
  },
  cut: {
    count: 8,
    colours: tints(STEEL[3], BLADE, BLOOD[0]),
    speed: [30, 90],
    life: [0.1, 0.25],
  },
  blood: {
    count: 12,
    colours: tints(...BLOOD, '#7d1f2b'),
    speed: [30, 110],
    life: [0.15, 0.45],
    gravity: 300,
    up: 50,
  },
  sweep: {
    count: 14,
    colours: tints(BLADE, STEEL[3]),
    speed: [40, 110],
    life: [0.12, 0.3],
    glows: true,
  },
  shove: {
    count: 12,
    colours: tints(GOLD[1], STEEL[3]),
    speed: [30, 80],
    life: [0.2, 0.4],
    glows: true,
  },
  breath: {
    count: 20,
    colours: tints(LEAF[1], LEAF[0], STEEL[3]),
    speed: [10, 40],
    life: [0.5, 0.9],
    gravity: -60,
    glows: true,
  },
  surge: {
    count: 30,
    colours: tints(FIRE[2], FIRE[1], STEEL[3]),
    speed: [30, 90],
    life: [0.3, 0.7],
    size: [2.5, 0],
    gravity: -40,
    glows: true,
  },
  blast: {
    count: 60,
    colours: tints(FIRE[3], FIRE[2], FIRE[1], FIRE[0]),
    speed: [40, 190],
    life: [0.3, 0.8],
    size: [3.5, 0],
    gravity: -40,
    glows: true,
  },
  smoke: {
    count: 22,
    colours: tints(...SMOKE),
    speed: [10, 50],
    life: [0.6, 1.2],
    size: [3, 5],
    gravity: -35,
  },
  bone: {
    count: 4,
    colours: tints(BONE[1], BONE[0]),
    speed: [20, 60],
    life: [0.2, 0.5],
    size: [2, 1],
    gravity: 120,
  },
  jelly: {
    count: 26,
    colours: tints(JELLY[1], JELLY[0], LEAF[1]),
    speed: [30, 90],
    life: [0.3, 0.7],
    size: [3, 0],
    gravity: 80,
  },
  rubble: {
    count: 14,
    colours: tints(STEEL[1], STEEL[0], BONE[0]),
    speed: [30, 110],
    life: [0.3, 0.7],
    size: [3, 1],
    gravity: 120,
  },
  grave: {
    count: 10,
    colours: tints(GRAVE[1], GRAVE[0]),
    speed: [10, 40],
    life: [0.3, 0.6],
  },
  web: {
    count: 10,
    colours: tints(BONE[1], STEEL[3]),
    speed: [10, 40],
    life: [0.3, 0.6],
    size: [2, 1],
  },
  potion: {
    count: 16,
    colours: tints(BLOOD[1], STEEL[3], BLOOD[0]),
    speed: [10, 40],
    life: [0.4, 0.8],
    gravity: -60,
    glows: true,
  },
  level: {
    count: 40,
    colours: tints(GOLD[1], GOLD[2], STEEL[3]),
    speed: [10, 50],
    life: [0.6, 1.2],
    gravity: -90,
    glows: true,
  },
  fireTrail: {
    count: 1,
    colours: tints(FIRE[2], FIRE[1], FIRE[0]),
    speed: [0, 15],
    life: [0.15, 0.35],
    size: [2.5, 0],
    gravity: -30,
    glows: true,
  },
  dartTrail: {
    count: 1,
    colours: tints(FROST[2], STEEL[3]),
    speed: [0, 6],
    life: [0.12, 0.25],
    glows: true,
  },
} satisfies Record<string, Recipe>

export type BurstKind = keyof typeof RECIPES

// Specks of a trail each second, and as many of them as fall into this step
const TRAIL = 60
export const trailIn = (dt: number, kind: BurstKind): Recipe => ({
  ...RECIPES[kind],
  count: dueIn(dt, TRAIL),
})

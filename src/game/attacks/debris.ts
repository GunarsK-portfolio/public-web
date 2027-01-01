import { dueIn, grit, oneOf, sparks, within, type Recipe, type Span } from '../art/bursts'
import { FIRE, INK, SOIL, STONE, WOOD } from '../art/palette'
import { area, type Pen, type Picture } from '../art/pictures'
import { cornerOf, fill, pixelsOf, type Corner } from '../art/px'
import {
  along,
  angleOf,
  EIGHTH,
  pixelAt,
  placeFrom,
  pointOf,
  stepAt,
  stepIn,
  toWorld,
  TURN,
  wrap,
  type Point,
  type Side,
} from '../iso'
import type { Act, Prop } from '../rules/act'
import type { Thing } from '../rules/things'
import { canStand } from '../world/grid'
import { cellIndexAt, type PropKind } from '../world/level'
import { SETTINGS } from '../world/settings'

// What the attacks do to the floor and to what stands on it

// What comes up out of a floor of each kind, from dark to light
export const GROUNDS = { soil: SOIL, wood: ['#341a14', '#57301f', ...WOOD], stone: STONE } as const
export type Ground = keyof typeof GROUNDS
// All other floors are of stone
const MADE_OF: Partial<Record<string, Ground>> = {
  grass: 'soil',
  dirt: 'soil',
  mud: 'soil',
  ash: 'soil',
  water: 'soil',
  wood: 'wood',
  plank: 'wood',
}

const PIT = '#14101a'
// How hot a wound in the floor is: white, then two steps of red, then cold
const COLD = 3
// Seconds the ground takes to split
export const TEARS = 0.3
// Pixels a second a shard of the ground comes up and sinks back in the end, and the seconds that takes
const HEAVED = { up: 170, down: 40, seconds: 0.4 }

// What the floor there is of, under rock that of most rooms; for the keys of pictures that have its colours
export function groundKey({ level }: Act, at: Point): Ground {
  const floor = level.floor[cellIndexAt(level, at)] ?? SETTINGS[level.setting].floors.room
  return MADE_OF[floor] ?? 'stone'
}
export const groundOf = (act: Act, at: Point) => GROUNDS[groundKey(act, at)]
// Soil and planks are torn up; stone splits and glows from the steel
export const isSoil = (act: Act, at: Point) => groundKey(act, at) !== 'stone'

// Crumbs of it
export const groundGrit = (act: Act, count: number, speed: Span, up: number, at: Point) =>
  grit(groundOf(act, at), count, speed, up)

// Dust off the floor from the beat of wings
export const stirDust = (act: Act, at: Point, count: number, speed: Span) =>
  strew(
    act,
    { ...groundGrit(act, count, speed, 10, at), life: [0.2, 0.5], size: [2, 1], gravity: 30 },
    at,
    2
  )

// Out of open floor that he sees: none from water or from beyond a wall
export function strew(act: Act, burst: Recipe, at: Point, height: number) {
  if (act.isOpen(at) && act.isSeen(at)) act.show.burst(burst, at, height)
}

// A picture that lies there, but for what of it would lie on water or beyond a wall; reach: cells from its middle as far as it is painted
export function onLand(act: Act, picture: Picture, at: Point, reach: number): Picture {
  if (canStand((x, y) => act.isLand({ x, y }), at, reach)) return picture
  const { key, width, height, paint } = picture
  const { x, y } = pixelAt(at)
  const isKept = (column: number, row: number) =>
    act.isLand(toWorld({ x: x + column + 0.5 - width / 2, y: y + row + 0.5 - height / 2 }))
  return {
    ...picture,
    key: `${key}-${x}-${y}`,
    paint: (px, pen, copy) => {
      paint(px, pen, copy)
      const pixels = pixelsOf(pen, 0, 0, width, height)
      fill(pen, width, height, (column, row, i) => (isKept(column, row) ? (pixels[i] ?? 0) : 0))
    },
  }
}

// Crumbs of the floor there, out of it
export const throwGround = (
  act: Act,
  at: Point,
  count: number,
  speed: Span,
  up: number,
  height: number
) => strew(act, groundGrit(act, count, speed, up, at), at, height)

// What steel throws up as it goes over the ground; of soil half as many, the odd one by chance
export const spray = (
  act: Act,
  at: Point,
  count: number,
  speed: Span,
  up: number,
  height: number
) =>
  isSoil(act, at)
    ? throwGround(act, at, dueIn(count, 0.5), speed, up, height)
    : strew(act, sparks(count, speed, up), at, height)

// A cut in the floor in so many parts: where each is and so far aside, how wide it is there, and the sides that throw up a rim
interface Wound {
  parts: number
  at: (part: number, aside: number) => Corner
  wide: (part: number) => number
  sides: readonly Side[]
}

export function paintWound(
  pen: Pen,
  ground: Ground,
  heat: number,
  { parts, at, wide, sides }: Wound
) {
  const tones = GROUNDS[ground]
  const all = Array.from({ length: parts + 1 }, (_, i) => i)
  const cleft = (colour: string, share: number, more = 0) =>
    area(pen, colour, [
      ...all.map((i) => at(i, wide(i) * share + more)),
      ...[...all].reverse().map((i) => at(i, -wide(i) * share - more)),
    ])
  // Wet earth lies in one lip, stone and wood come off in pieces
  const gap = ground === 'soil' ? 0 : 0.15
  cleft(PIT, 1, 0.04)
  for (const i of all.slice(1))
    for (const side of sides) {
      if (wide(i) <= 0.03 || (gap && (i * 3 + side) % 4 === 0)) continue
      const out = 0.075 + ((i * 5 + side) % 4) * 0.025
      area(pen, tones[(i + side) % 3 ? 3 : 2], [
        at(i - 1 + gap, side * wide(i - 1)),
        at(i, side * wide(i)),
        at(i - gap, side * (wide(i) + out)),
        at(i - 1 + gap * 2, side * (wide(i - 1) + out * 0.7)),
      ])
    }
  cleft(PIT, 1)
  if (ground !== 'stone') return cleft(tones[1], 0.45)
  if (heat >= COLD) return
  cleft(FIRE[2 - heat] ?? FIRE[0], 0.85 - heat * 0.15)
  cleft(FIRE[3 - heat] ?? FIRE[0], 0.45 - heat * 0.1)
}

// How hot one is at that age: in stone white, and colder at each of those times
const heatAt = (ground: Ground, age: number, cools: readonly number[]) =>
  ground === 'stone' ? cools.filter((time) => age > time).length : COLD

// Torn into the floor for some seconds. look: its picture at a heat and an age
export function layWound(
  act: Act,
  at: Point,
  life: number,
  cools: readonly number[],
  look: (heat: number, age: number) => Picture,
  ground: Ground
) {
  const lookAt = (age: number) => {
    const heat = heatAt(ground, age, cools)
    return { art: look(heat, age), isBright: heat < COLD, isLit: heat >= COLD }
  }
  const { art, ...rest } = lookAt(0)
  const each = (thing: Thing) => void Object.assign(thing, lookAt(thing.age))
  act.lay(art, { ...pointOf(at), life, fade: 1, each, ...rest })
}

// The ground split open that way: so many quarter cells long, and torn so far
function splitPicture(
  act: Act,
  ground: Ground,
  heat: number,
  angle: number,
  long: number,
  torn: number
): Picture {
  const cells = Math.ceil(long / 4) + 1
  // Up and down the screen a cell looks twice as wide as across it
  const broad = 1.75 - 0.95 * Math.abs(Math.sin(angle + EIGHTH))
  const middle = { x: cells / 2, y: cells / 2 }
  const at = (i: number, aside: number) => {
    const off = ((Math.sin(i * 2.3) + Math.sin(i * 0.9)) * 0.06 + aside) * broad
    return cornerOf(placeFrom(middle, stepAt(angle), [(i - long / 2) / 4, off]))
  }
  const wide = (i: number) => Math.min(1, (torn - i) / 3) * (0.2 - (0.1 * i) / long)
  return act.floorPicture(`split-${ground}-${heat}-${angle}-${long}-${torn}`, cells, (pen) =>
    paintWound(pen, ground, heat, { parts: torn, at, wide, sides: [-1, 1] })
  )
}

// Splits from one place: how many radians each is off a way and how many cells long, when they cool and how long they stay
export interface Splits {
  ways: readonly (readonly [turn: number, cells: number])[]
  cools: readonly number[]
  life: number
}

// Each as far as it is dry, those too short left out: its quarter cells, its middle, and its picture at a heat and an age
const splitsFrom = (act: Act, from: Point, angle: number, { ways }: Splits) =>
  ways.flatMap(([turn, cells]) => {
    const way = stepAt(angle + turn)
    let long = 0
    while (long < Math.round(cells * 4) && act.isLand(along(from, way, (long + 1) / 4))) long++
    if (long < 2) return []
    // So that two nearly the same share their pictures
    const about = Math.round(wrap(angle + turn, TURN) * 20) / 20
    const tornAt = (age: number) => Math.ceil((long * (stepIn(age / TEARS, 4) + 1)) / 4)
    const look = (heat: number, age: number) =>
      splitPicture(act, groundKey(act, from), heat, about, long, tornAt(age))
    return [{ long, middle: along(from, way, long / 8), look }]
  })

// Has their pictures painted before they come, the first of each before the next of any
export function prepareTear(act: Act, from: Point, angle: number, splits: Splits) {
  const { cools } = splits
  const all = splitsFrom(act, from, angle, splits)
  const changes = [0, 1, 2, 3].map((part) => (part * TEARS) / 4).concat(cools)
  // As they look right after each
  for (const age of changes.sort((a, b) => a - b).map((at) => at + 0.01))
    act.prepare(...all.map(({ look }) => look(heatAt(groundKey(act, from), age, cools), age)))
}

// The ground splits; tells how many cells each gets
export function tear(act: Act, from: Point, angle: number, splits: Splits) {
  prepareTear(act, from, angle, splits)
  return splitsFrom(act, from, angle, splits).map(({ long, middle, look }) => {
    layWound(act, middle, splits.life, splits.cools, look, groundKey(act, from))
    return long / 4
  })
}

// A piece of the ground so many pixels high, one side of its ridge in the light
export function shardPicture(act: Act, high: number, ground: Ground): Picture {
  const [dark, , light, edge] = GROUNDS[ground]
  const h = Math.round(high * (ground === 'soil' ? 0.65 : 1))
  const w = Math.round(high * 0.7) + 2
  return act.picture(`shard-${ground}-${high}`, w + 3, h + 3, (px) => {
    const left: Corner[] = [
      [1, h * 0.85],
      [w * 0.1, h * 0.45],
      [w * 0.45, 1],
    ]
    px.polygon([...left, [w * 0.75, h * 0.25], [w + 2, h * 0.75], [w * 0.6, h + 2]], dark)
      .polygon([...left, [w * 0.6, h * 0.5], [w * 0.35, h + 1]], light)
      .line(w * 0.15, h * 0.45, w * 0.4, 2, edge)
      .outline(INK)
  })
}

// One comes up out of open floor after so many seconds, stands there and sinks back
export function heaveUp(
  act: Act,
  at: Point,
  high: number,
  { after = 0, life = 4, isMirrored = false, z = 0 }
) {
  if (!act.isOpen(at)) return undefined
  const sunkAt = (age: number) =>
    high +
    3 -
    Math.min(high, Math.max(0, age - after) * HEAVED.up) +
    Math.max(0, age - life + HEAVED.seconds) * HEAVED.down
  return act.put(shardPicture(act, high, groundKey(act, at)), {
    ...pointOf(at),
    layer: 'body',
    z,
    isMirrored,
    sunk: sunkAt(0),
    life,
    each: (shard) => void (shard.sunk = sunkAt(shard.age)),
  })
}

// Pieces fly off that way and up to so far beside it, and come to rest lying flat on dry floor
function fling(
  act: Act,
  from: Point,
  angle: number,
  spread: number,
  life: number,
  pieces: readonly Picture[]
) {
  pieces.forEach((piece, i) => {
    const way = stepAt(angle + spread * ((2 * i + 1) / pieces.length - 1) + within([-0.1, 0.1]))
    // So that no two are beside each other
    const [far, high] = [(i * 0.62 + 0.1) % 1, (i * 0.38 + 0.5) % 1]
    const start = act.ray(from, way, 0.3 + 0.7 * far)
    // They would pile up before a wall
    if (start.isStopped) return
    const spin = oneOf([-9, -6, 6, 9])
    act.put(piece, {
      ...pointOf(start),
      height: 8 + 28 * high,
      layer: 'shot',
      origin: [0.5, 0.6],
      vx: way.x * (2 + 5 * far),
      vy: way.y * (2 + 5 * far),
      rise: within([70, 110]) + 80 * high,
      gravity: 430,
      bounce: 0.35,
      drag: 1.2,
      walls: 0,
      life: within([life, life + 0.6]),
      fade: 0.5,
      // By quarter turns, or its pixels would smear
      each: (thing) => {
        if (thing.height > 6) thing.turn = (Math.floor(thing.age * spin) * TURN) / 4
      },
      onLand: (thing) => {
        thing.turn = spin > 0 ? 0 : TURN / 2
        if (!act.isLand(thing)) thing.remove()
      },
    })
  })
}

export const flingShards = (
  act: Act,
  from: Point,
  angle: number,
  spread: number,
  life: number,
  highs: readonly number[]
) =>
  fling(
    act,
    from,
    angle,
    spread,
    life,
    highs.map((high) => shardPicture(act, high, groundKey(act, from)))
  )

// Steel goes into the ground: a jolt, and out of open floor its light and grit
export function strikeGround(act: Act, at: Point, z: number, seconds: number, force: number) {
  const { show } = act
  const spot = pointOf(at)
  if (act.isOpen(spot)) {
    act.glow('glowGold', { ...spot, z, height: 10, layer: 'body', life: seconds, fade: 0.15 })
    show.flare(spot, 4, 1, seconds + 0.1)
    throwGround(act, spot, 6, [40, 170], 70, 5)
  }
  show.shake(0.2 * force, 2 * force)
}

// The furniture steel goes through
export const SOFT: readonly PropKind[] = [
  'barrel',
  'crate',
  'sacks',
  'dummy',
  'trough',
  'table',
  'log',
  'stump',
  'bush',
  'mushroom',
  'reeds',
]
// Not reeds in the water: where they fell one could walk
export const isSoft = (act: Act, prop: Prop) => SOFT.includes(prop.kind) && act.isLand(prop)

const stavePicture = (act: Act, long: number) =>
  act.picture(`stave-${long}`, long + 4, 6, (px) =>
    px
      .polygon(
        [
          [1, 3],
          [4, 1],
          [long, 1],
          [long + 2, 2],
          [long - 2, 4],
          [3, 4],
        ],
        WOOD[0]
      )
      .line(4, 2, long - 3, 2, WOOD[1])
      .outline(INK)
  )

// A piece of furniture flies apart, away from what hit it
export function smash(act: Act, prop: Prop, from: Point) {
  act.breakUp(prop.object)
  act.show.burst(grit(WOOD, 14, [40, 170], 70), prop, 12)
  act.show.play('hit')
  const staves = [15, 11, 15, 8].map((long) => stavePicture(act, long))
  fling(act, prop, angleOf(from, prop) - 0.5, 0.8, 1.5, staves)
}

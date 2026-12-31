import { oneOf, within, type Recipe } from '../../art/bursts'
import { tintOf } from '../../art/palette'
import type { Pen } from '../../art/pictures'
import { tileOf } from '../../art/sheets'
import {
  along,
  cellsAround,
  centreOf,
  clamp,
  distance,
  nearest,
  towards,
  type Point,
} from '../../iso'
import type { Act, Script } from '../../rules/act'
import type { Thing } from '../../rules/things'
import { hasClearWay } from '../../world/grid'
import { isIn, roomAt } from '../../world/level'
import { groundKey, strew, type Ground } from '../debris'
import { LEVELS, NEAR_SIZES, putStone, stonePicture, type Stone } from './slabs'
import { EARTH, PIT } from './tones'

// The whole floor of the room, torn up from him to the walls

// Cells round its middle in which the floor lies still and how far out it goes, cells a second it rolls outwards, and cells of it to a row
const ROLLS = { from: 2.2, most: 11, speed: 6, row: 1.5 }
// Seconds from its start until a stone is all the way up, until it falls again, and until it lies
const UP = { rises: 0.06, falls: 0.17, seconds: 0.42 }
// Of these it throws him between two; near: how many cells within that middle's edge it already does
const HITS = { from: 0.08, to: 0.25, near: 0.15 }
// Times a common blow and cells he is thrown in the first row, and what each further one adds to both
const HARM = { least: 1.6, throws: 1, row: 0.15 }
// Seconds from which stones work loose, when the last of them has, and how long they take; about so many, but more of the nearest
const STIRS = { after: 0.4, until: 1.2, over: 0.8, stones: 30, near: 0.75 }
// Seconds the wave takes at most, and between two of its jolts
const LASTS = 2.1
const JOLTS = 0.17
// One of so many breaks, among the first
const BREAKS = { every: 3, most: 75 }

// What is left of a stone that came down: a corner off down to the earth, its joints and its cracks; x and y by turns, from 0 to 1
const BROKEN = [
  {
    corner: [0, 0, 0, 0.55, 0.3, 0.4, 0.32, 0.2, 0.5, 0],
    cracks: [
      [0, 0.55, 0.3, 0.4, 0.32, 0.2, 0.5, 0],
      [0.3, 0.4, 0.56, 0.58, 0.6, 1],
      [0.56, 0.58, 1, 0.5],
      [0, 0.96, 0.6, 0.96],
    ],
  },
  {
    corner: [1, 1, 1, 0.45, 0.7, 0.6, 0.5, 1],
    cracks: [
      [1, 0.45, 0.7, 0.6, 0.5, 1],
      [0.7, 0.6, 0.5, 0.36, 0.2, 0.42, 0, 0.3],
      [0.3, 0.04, 0.96, 0.04, 0.96, 0.45],
    ],
  },
] as const
// A stone that will go up
export interface Slab extends Stone, Point {
  cell: Point
  // Cells out from where the floor lies still, which way, and in which row
  far: number
  way: Point
  row: number
  // Seconds into the wave, and how much of its height it gets to
  begin: number
  most: number
  // Before a wall
  isLast: boolean
  // As it worked loose
  loose?: Thing
}

// Crumbs of earth, up so many pixels a second
export const rubble = (ground: Ground, count: number, up: number, size = 3): Recipe => ({
  count,
  colours: EARTH[ground].slice(1, 4).map(tintOf),
  speed: [up / 4, up],
  life: [0.4, 0.9],
  size: [size, 1],
  gravity: 2.5 * up,
  up,
})

// Something heavy breaks there
export function crash(act: Act, at: Point, seconds: number, pixels: number, stones: Recipe) {
  act.show.play('boom')
  act.show.shake(seconds, pixels)
  strew(act, stones, at, 6)
}

// He is struck once, by the iron or by the floor
export const harmOnce = (act: Act, share: number) => act.harm(share, 'sure', 'blow', LASTS + 1)

const isUnder = ({ hero }: Act, { cell }: Slab) => distance(cell, hero.cell) === 0

// All that the floor will throw up, by when; walls and pillars keep it from what is behind them
export function slabsRound(act: Act, middle: Point): Slab[] {
  const { boss, walk, random, level } = act
  const home = roomAt(level, boss)
  const pillars = act.props.filter(({ kind }) => kind === 'pillar')
  const isBehindOne = (at: Point) =>
    pillars.some((pillar) => {
      const far = distance(boss, pillar)
      const isBefore = far < distance(boss, at)
      return isBefore && distance(pillar, along(boss, towards(boss, at), far)) < 0.45
    })
  const slabs = cellsAround(middle, Math.ceil(ROLLS.from + ROLLS.most)).flatMap((cell): Slab[] => {
    const at = centreOf(cell)
    const [far, way] = [distance(middle, at) - ROLLS.from, towards(middle, at)]
    if (far < 0 || far >= ROLLS.most || !act.isOpen(at)) return []
    if (home && isIn(home, at) ? isBehindOne(at) : !hasClearWay(walk, boss, at, 0)) return []
    const row = Math.round(far / ROLLS.row + random.between(-0.5, 0.5))
    const isFirst = far < 1
    // On either side of the room the torn face is turned to the eye
    const isNear = way.x + way.y >= 0
    const isRight = way.x + within([-0.3, 0.3]) > way.y
    const slab = { ...at, cell, far, way, row: clamp(row, 0, NEAR_SIZES - 1) }
    return [
      {
        ...slab,
        ground: groundKey(act, at),
        tile: tileOf(level, cell) ?? 0,
        size: slab.row + (isNear ? NEAR_SIZES : 0),
        quarter: isNear === isRight ? 2 : 3,
        // The first ring goes up as one
        begin: isFirst ? random.between(0, 0.03) : far / ROLLS.speed + random.between(-0.06, 0.06),
        most: Math.random() < 1 / 7 ? 0.2 : oneOf([0.6, 0.8, 1, 1]),
        isLast: !act.isFloor(along(at, way, 1)),
      },
    ]
  })
  return slabs.sort((p, q) => p.begin - q.begin)
}

const levelAt = (share: number) => Math.max(1, Math.round(share * LEVELS))
// All that will be seen of them, the first ones first, to be painted before
export const slabPictures = (act: Act, slabs: readonly Slab[]) =>
  slabs.flatMap((slab) =>
    Array.from({ length: levelAt(slab.most) }, (_, i) => stonePicture(act, slab, i + 1))
  )

// Beforehand the floor works loose, each stone once and its own way: from the walls inwards, up to those that lie still at his feet
export function* stir(act: Act, slabs: readonly Slab[]): Script {
  const loose = slabs.filter((slab) => {
    const chance = slab.far < 1 ? STIRS.near : STIRS.stones / slabs.length
    return act.isInRoom(slab) && Math.random() < chance
  })
  const { length } = loose
  yield STIRS.after
  act.show.play('door')
  while (loose.length) {
    const left = (length * (STIRS.until - act.time)) / STIRS.over
    for (const slab of loose.splice(Math.max(0, Math.floor(left)))) {
      const { x, y, ground, tile } = slab
      const [size, quarter] = [oneOf([0, 1]), oneOf([0, 1, 2, 3])]
      const stone = { x, y, ground, tile, size, quarter, isLoose: true }
      slab.loose = putStone(act, stone, oneOf([1, 1, 1, 2]))
      strew(act, rubble(ground, 2, 40, 2), slab, 4)
    }
    yield
  }
}

function trace(pen: Pen, points: readonly number[]) {
  pen.beginPath()
  for (let i = 0; i < points.length; i += 2) pen.lineTo(points[i] ?? 0, points[i + 1] ?? 0)
}

function layBroken(act: Act, { x, y, ground, quarter }: Slab) {
  const kind = quarter % 2
  const art = act.floorPicture(`broken-${ground}-${kind}`, 1, (pen) => {
    const { corner, cracks } = BROKEN[kind] ?? BROKEN[0]
    Object.assign(pen, { fillStyle: EARTH[ground][0], strokeStyle: PIT, lineWidth: 0.09 })
    trace(pen, corner)
    pen.fill()
    for (const crack of cracks) {
      trace(pen, crack)
      pen.stroke()
    }
  })
  act.lay(art, { x, y, alpha: 0.85, life: 2.5, fade: 1 })
}

// Up at once, down with its weight
function heave(act: Act, slab: Slab, isBroken: boolean) {
  const { ground, row, loose } = slab
  const most = isUnder(act, slab) ? 1 : slab.most
  loose?.remove()
  if (row > 1) strew(act, rubble(ground, 2, 80), slab, 10)
  putStone(act, slab, 1, (stone) => {
    const { age } = stone
    const falls = Math.max(0, age - UP.falls) / (UP.seconds - UP.falls)
    stone.art = stonePicture(act, slab, levelAt(most * Math.min(age / UP.rises, 1 - falls ** 2)))
    if (falls < 1) return false
    strew(act, rubble(ground, 1 + (row >> 1), 16), slab, 3)
    if (isBroken) layBroken(act, slab)
    return true
  })
}

// The stone under him throws him off his feet and on
function lift(act: Act, { way, row }: Slab) {
  const { hero } = act
  const more = row * HARM.row
  if (!harmOnce(act, HARM.least + more)) return
  act.throwHero(way, HARM.throws + more, { speed: 7, hop: 10 })
  const tilt = (share: number) => Math.min(share * 5, (1 - share) * 1.25)
  act.go(act.tween(hero, { turn: way.x < way.y ? -0.3 : 0.3 }, 0.25, tilt))
  act.show.freeze(0.05)
}

// The floor rolls out from him, row after row, and breaks at the walls
export function* roll(act: Act, slabs: readonly Slab[], middle: Point): Script {
  const { hero, show, time: began } = act
  const inside = slabs.filter((slab) => act.isInRoom(slab))
  const ends = inside.at(-1)?.begin ?? 0
  const walls = inside.filter(({ isLast }) => isLast)
  let wall = nearest(walls, (slab) => distance(slab, hero))
  let [next, jolts] = [0, 1]
  for (let time = 0; time < LASTS; time = act.time - began) {
    for (let slab = slabs[next]; slab && slab.begin <= time; slab = slabs[++next])
      // Out of the room only where he stands
      if (act.isInRoom(slab) || distance(slab, hero) < 2)
        heave(act, slab, next % BREAKS.every === 1 && next < BREAKS.most)
    if (time > jolts * JOLTS && time < ends) {
      if (jolts % 3 === 2) show.play('door')
      show.shake(0.1, 0.75 + 0.25 * jolts++)
    }
    if (wall && time > wall.begin + HITS.from) {
      crash(act, wall, 0.2, 3, rubble(wall.ground, 14, 70, 4))
      wall = undefined
    }
    const under = slabs.find((slab) => isUnder(act, slab))
    const up = time - (under?.begin ?? 0)
    const isUp = up > HITS.from && up < HITS.to
    if (under && isUp && distance(middle, hero) > ROLLS.from - HITS.near) lift(act, under)
    yield
  }
}

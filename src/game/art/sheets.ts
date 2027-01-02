import type {
  ActorMeta,
  FrameRange,
  HeroClass,
  HeroMeta,
  Mouth,
  PropsMeta,
  SheetMeta,
  TilesMeta,
} from '../types'
import { angleAlong, CELL_HIGH, HALF_H, HALF_W, lengthOf, mix, type Point } from '../iso'
import type { Hero } from '../rules/hero'
import { MONSTERS } from '../rules/monsters'
import type { Span } from './bursts'
import type { Jet } from './flames'
import { originIn, type Around, type Still } from './pictures'
import { indexAt, type Level, type MonsterKind } from '../world/level'

export interface Sheet<Meta extends SheetMeta = SheetMeta> {
  name: string
  meta: Meta
  urls: string[]
}

// no-inline: the loader takes files, and a small page would turn into a data URL
const PAGES = import.meta.glob<string>('./sheets/*.png', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
})
const METAS = import.meta.glob<SheetMeta>('./sheets/*.json', { eager: true, import: 'default' })

function sheet<Meta extends SheetMeta>(name: string): Sheet<Meta> {
  const meta = METAS[`./sheets/${name}.json`] as Meta | undefined
  if (!meta) throw new Error(`No sheet is named ${name}`)
  const urls = Array.from({ length: meta.pages }, (_, page) => {
    const url = PAGES[`./sheets/${name}-${page}.png`]
    if (!url) throw new Error(`Sheet ${name} has no page ${page}`)
    return url
  })
  return { name, meta, urls }
}

export const HERO_SHEETS: Record<HeroClass, Sheet<HeroMeta>> = {
  wizard: sheet('wizard'),
  fighter: sheet('fighter'),
}
export const MONSTER_SHEETS: Record<MonsterKind, Sheet<ActorMeta>> = {
  rat: sheet('rat'),
  skel: sheet('skel'),
  archer: sheet('archer'),
  zombie: sheet('zombie'),
  spider: sheet('spider'),
  mimic: sheet('mimic'),
  cube: sheet('cube'),
  reviewer: sheet('reviewer'),
  opinion: sheet('opinion'),
  check: sheet('check'),
  conflict: sheet('conflict'),
  creep: sheet('creep'),
  monolith: sheet('monolith'),
  micro: sheet('micro'),
  angel: sheet('angel'),
  dragon: sheet('dragon'),
}

// One picture of a sheet
export const aroundOf = ({ meta: { fw, fh, ax, ay } }: Sheet): Around => ({
  w: fw,
  h: fh,
  x: ax,
  y: ay,
})

export const originOf = (sheet: Sheet) => originIn(aroundOf(sheet))

// Where frame i of a sheet is: its page, and its number there
export const pageAt = ({ meta }: Sheet, i: number): [page: number, frame: number] => [
  Math.floor(i / meta.perPage),
  i % meta.perPage,
]

export function rangeOf(ranges: Record<string, FrameRange> | undefined, kind: string): FrameRange {
  const range = ranges?.[kind]
  if (!range) throw new Error(`The art has no ${kind}`)
  return range
}

// How far through an attack its first blow lands, from 0 to 1, where the sheet says
export const impactOf = ({ meta }: Sheet<ActorMeta>, animation: string) =>
  meta.impact?.[animation]?.[0]

// Pictures a second of a body that only breathes
const IDLE_FPS = 3

// Pictures a second of a body that falls
const FALL_FPS = 8
// How long a monster's fall is seen; one without pictures of it sinks away
export const fallOf = (kind: MonsterKind) => {
  const { die } = MONSTER_SHEETS[kind].meta.anims
  return die ? die[1] / FALL_FPS : 0.7
}

// The frame of an animation so many steps in, facing that way; past its end the last one
const frameIn = (
  { dirs }: ActorMeta,
  [first, count]: FrameRange,
  direction: number,
  step: number
) => first + (direction % dirs) * count + Math.min(count - 1, Math.floor(step))

// A breath of fire: the seconds it takes to draw it and to breathe out, and its pictures: drawing it, and from the one side to the other
export const BREATHING = { draws: 0.3, breathes: 1.4, drawn: [0, 1], sides: [2, 5] } as const
// Which picture it is so far through drawing it, and between which two as its head goes from one side to the other and back
export const drawnAt = (share: number) => BREATHING.drawn[share < 0.4 ? 0 : 1]
export const sweptAt = (share: number, [from, to]: Span) =>
  mix(from, to, 1 - Math.abs(1 - 2 * share))

// Which picture of a whole breath, or between which two, after so many seconds; then its jaws are shut
export function breathAt(seconds: number) {
  const share = (seconds - BREATHING.draws) / BREATHING.breathes
  if (share < 0) return drawnAt(seconds / BREATHING.draws)
  return share < 1 ? sweptAt(share, BREATHING.sides) : BREATHING.drawn[0]
}

// How many pictures an animation has, how many a second, and whether it goes round until something else comes
export function paceOf(kind: MonsterKind, animation: string) {
  const { attackTime, treads } = MONSTERS[kind]
  const count = rangeOf(MONSTER_SHEETS[kind].meta.anims, animation)[1]
  const round = (fps: number) => ({ count, fps, isRound: true })
  const once = (fps: number) => ({ count, fps, isRound: false })
  switch (animation) {
    case 'idle':
      return round(IDLE_FPS)
    case 'walk':
      return round(treads)
    case 'fly':
      return round(7)
    case 'swoop':
      return round(8)
    case 'attack':
    case 'attack2':
    case 'bite':
    case 'tail':
      return once(count / attackTime)
    case 'breath':
      return once(count / (BREATHING.draws + BREATHING.breathes))
    case 'roar':
      return once(count)
    default:
      return once(FALL_FPS)
  }
}

// How many pictures in it is after so many seconds
function stepAfter(kind: MonsterKind, animation: string, seconds: number) {
  if (animation === 'breath') return Math.round(breathAt(seconds))
  const { count, fps, isRound } = paceOf(kind, animation)
  return isRound ? (seconds * fps) % count : seconds * fps
}

// The frame of an animation so far through it, from 0 to 1; without such pictures it breathes
export function frameAlong(kind: MonsterKind, animation: string, direction: number, share: number) {
  const { meta } = MONSTER_SHEETS[kind]
  const range = meta.anims[animation] ?? meta.anims.idle ?? [0, 1]
  return frameIn(meta, range, direction, Math.max(0, share) * range[1])
}

// How far through an animation that picture of it is shown, from 0 to 1
export const shareOf = (kind: MonsterKind, animation: string, picture: number) =>
  (picture + 0.5) / rangeOf(MONSTER_SHEETS[kind].meta.anims, animation)[1]

// That picture itself, to paint from
export function stillOf(
  kind: MonsterKind,
  animation: string,
  direction: number,
  picture: number
): Still {
  const sheet = MONSTER_SHEETS[kind]
  return {
    sheet,
    frame: frameIn(sheet.meta, rangeOf(sheet.meta.anims, animation), direction, picture),
  }
}

// The frame of a monster's animation at that time, facing that way
export function frameOf(kind: MonsterKind, animation: string, direction: number, seconds: number) {
  const { meta } = MONSTER_SHEETS[kind]
  const { anims } = meta
  // One without such pictures goes on breathing, and without those too stands as it starts to walk
  const name = anims[animation] ? animation : 'idle'
  const range = anims[name]
  if (range) return frameIn(meta, range, direction, stepAfter(kind, name, seconds))
  return frameIn(meta, anims.walk ?? [0, 1], direction, 0)
}

// A picture of each page of its sheet, to read that by: the browser unpacks one as it is first read, which takes as long as a frame
export function firstLooks(kind: MonsterKind): Still[] {
  const sheet = MONSTER_SHEETS[kind]
  return sheet.urls.map((_, page) => ({ sheet, frame: page * sheet.meta.perPage }))
}

// The mouth of one that breathes fire in that picture of its breath, or between two, from its feet
export function mouthOf(kind: MonsterKind, direction: number, picture: number): Jet {
  const all = MONSTER_SHEETS[kind].meta.mouth?.[direction] ?? []
  const [from, to] = [all[Math.floor(picture)], all[Math.ceil(picture)]]
  if (!from || !to) throw new Error(`The breath of ${kind} has no picture ${picture}`)
  const at = (key: keyof Mouth) => mix(from[key], to[key], picture % 1)
  const way = { x: at('fx'), y: at('fy') }
  return {
    x: at('x'),
    y: at('y'),
    height: at('h') * CELL_HIGH,
    falls: (Math.max(0, -at('fh')) / lengthOf(way)) * CELL_HIGH,
    angle: angleAlong(way),
  }
}

// The hero's, for what he does now
export function heroFrameOf(hero: Hero, cls: HeroClass) {
  const { action, isWalking, gait, direction, flinch, downFor, idleFor } = hero
  const { meta } = HERO_SHEETS[cls]
  const show = (animation: string, step: (count: number) => number) => {
    const range = rangeOf(meta.anims, animation)
    return frameIn(meta, range, direction, step(range[1]))
  }
  if (downFor !== undefined) return show('die', () => downFor * FALL_FPS)
  if (action) return show(action.animation, (count) => (action.time / action.length) * count)
  if (isWalking) return show('walk', (count) => ((gait / meta.stride) % 1) * count)
  if (flinch > 0) return show('hit', () => 0)
  return show('idle', (count) => (idleFor * IDLE_FPS) % count)
}

// What floats inside the cube
export const CUBE_INSIDE = sheet<ActorMeta>('cubein')
export const PROPS = sheet<PropsMeta>('props')
export const TILES = sheet<TilesMeta>('tiles')

// The diamond of a tile on its frame, in pixels
export const TILE = {
  x: TILES.meta.ax - HALF_W,
  y: TILES.meta.ay - HALF_H,
  w: 2 * HALF_W,
  h: 2 * HALF_H,
}

// The same cell always gets the same variant
export const variantAt = ({ x, y }: Point, [first, count]: FrameRange) =>
  first + ((((x * 73856093) ^ (y * 19349663)) >>> 0) % count)

// The tile a cell of the floor is laid with
export function tileOf(level: Level, cell: Point) {
  const { setting, floor } = level
  const kind = floor[indexAt(level, cell.x, cell.y)]
  return kind ? variantAt(cell, rangeOf(TILES.meta.index[setting]?.floor, kind)) : undefined
}

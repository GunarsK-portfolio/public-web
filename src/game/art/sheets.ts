import type {
  ActorMeta,
  FrameRange,
  HeroClass,
  HeroMeta,
  PropsMeta,
  SheetMeta,
  TilesMeta,
} from '../types'
import { MONSTERS } from '../rules/monsters'
import type { MonsterKind } from '../world/level'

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
}

// How far through an attack each of its blows lands, from 0 to 1, where the sheet says
export const impactsOf = ({ meta }: Sheet<ActorMeta>, animation: string) => meta.impact?.[animation]

// Pictures a second of a body that only breathes
export const IDLE_FPS = 3

// Pictures a second of a body that falls
export const FALL_FPS = 8
// How long a monster's fall is seen; one without pictures of it sinks away
export const fallOf = (kind: MonsterKind) => {
  const { die } = MONSTER_SHEETS[kind].meta.anims
  return die ? die[1] / FALL_FPS : 0.7
}

// The frame of an animation so many steps in, facing that way; past its end the last one
export const frameIn = (
  { dirs }: ActorMeta,
  [first, count]: FrameRange,
  direction: number,
  step: number
) => first + (direction % dirs) * count + Math.min(count - 1, Math.floor(step))

// How many pictures in it is after so many seconds
function stepAfter(kind: MonsterKind, animation: string, count: number, seconds: number) {
  const { attackTime, treads } = MONSTERS[kind]
  const round = (fps: number) => (seconds * fps) % count
  switch (animation) {
    case 'attack':
    case 'attack2':
      return (seconds / attackTime) * count
    case 'die':
      return seconds * FALL_FPS
    case 'walk':
      return round(treads)
    case 'swoop':
      return round(8)
    case 'idle':
      return round(IDLE_FPS)
    default:
      return 0
  }
}

// The frame of a monster's animation at that time, facing that way
export function frameOf(kind: MonsterKind, animation: string, direction: number, seconds: number) {
  const { meta } = MONSTER_SHEETS[kind]
  const { anims } = meta
  // One without such pictures goes on breathing, and without those too stands as it starts to walk
  const name = anims[animation] ? animation : 'idle'
  const range = anims[name]
  if (range) return frameIn(meta, range, direction, stepAfter(kind, name, range[1], seconds))
  return frameIn(meta, anims.walk ?? [0, 1], direction, 0)
}

// What floats inside the cube
export const CUBE_INSIDE = sheet<ActorMeta>('cubein')
export const PROPS = sheet<PropsMeta>('props')
export const TILES = sheet<TilesMeta>('tiles')

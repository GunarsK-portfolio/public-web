import type { ActorMeta, HeroClass, HeroMeta, PropsMeta, SheetMeta, TilesMeta } from '../types'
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
  monolith: sheet('monolith'),
  micro: sheet('micro'),
}

// How far through an attack its first blow lands, from 0 to 1, where the sheet says
export const impactOf = ({ meta }: Sheet<ActorMeta>, animation: string) =>
  meta.impact?.[animation]?.[0]

// Pictures a second of a body that falls
export const FALL_FPS = 8
// How long a monster's fall is seen; one without pictures of it sinks away
export const fallOf = (kind: MonsterKind) => {
  const { die } = MONSTER_SHEETS[kind].meta.anims
  return die ? die[1] / FALL_FPS : 0.7
}

// What floats inside the cube
export const CUBE_INSIDE = sheet<ActorMeta>('cubein')
export const PROPS = sheet<PropsMeta>('props')
export const TILES = sheet<TilesMeta>('tiles')

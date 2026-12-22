import type { ActorMeta, HeroClass, PropsMeta, SheetMeta, TilesMeta } from '../types'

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

export const HEROES: Record<HeroClass, Sheet<ActorMeta>> = {
  wizard: sheet('wizard'),
  fighter: sheet('fighter'),
}
export const PROPS = sheet<PropsMeta>('props')
export const TILES = sheet<TilesMeta>('tiles')

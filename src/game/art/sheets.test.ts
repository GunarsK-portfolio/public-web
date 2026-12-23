import { describe, expect, it } from 'vitest'
import { CUBE_INSIDE, HERO_SHEETS, MONSTER_SHEETS, PROPS, TILES, type Sheet } from './sheets'
import type { FrameRange } from '../types'
import { WATER } from '../world/level'
import { SETTING_IDS, SETTINGS } from '../world/settings'

const FILES = import.meta.glob<string>('./sheets/*.png', {
  eager: true,
  query: '?inline',
  import: 'default',
})

// What every graphics card takes in one picture, and the bake tools keep to
const MOST_PIXELS = 4096

const actors = [...Object.values(HERO_SHEETS), ...Object.values(MONSTER_SHEETS), CUBE_INSIDE]
const actorRanges = actors.map((sheet): [Sheet, FrameRange[]] => [
  sheet,
  Object.values(sheet.meta.anims).map(([first, count]) => [first, count * sheet.meta.dirs]),
])
const SHEETS: [Sheet, FrameRange[]][] = [
  ...actorRanges,
  [PROPS, Object.values(PROPS.meta.index)],
  [
    TILES,
    Object.values(TILES.meta.index).flatMap(({ wall, floor }) => [
      ...Object.values(wall ?? {}),
      ...Object.values(floor),
    ]),
  ],
]

// A PNG's IHDR holds its size right after the signature
function pngSize(file: string) {
  const base64 = FILES[`./sheets/${file}`]?.split(',')[1] ?? ''
  const png = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  const view = new DataView(png.buffer)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

describe('sheets', () => {
  it('registers every page in the folder', () => {
    const pages = SHEETS.flatMap(([{ name, urls }]) =>
      urls.map((_, page) => `./sheets/${name}-${page}.png`)
    )
    expect(Object.keys(FILES).sort()).toEqual(pages.sort())
  })

  it.each(SHEETS.map(([sheet, ranges]) => ({ name: sheet.name, meta: sheet.meta, ranges })))(
    '$name: the description fits its pages',
    ({ name, meta, ranges }) => {
      const { fw, fh, cols, perPage, pages } = meta
      const sizes = Array.from({ length: pages }, (_, page) => pngSize(`${name}-${page}.png`))
      for (const { width, height } of sizes) {
        expect(width).toBe(fw * cols)
        expect(height % fh).toBe(0)
        expect(Math.max(width, height)).toBeLessThanOrEqual(MOST_PIXELS)
      }
      const lastRows = (sizes.at(-1)?.height ?? 0) / fh
      const last = Math.max(...ranges.map(([first, count]) => first + count))
      expect(last).toBeGreaterThan(perPage * (pages - 1) + (lastRows - 1) * cols)
      expect(last).toBeLessThanOrEqual(perPage * (pages - 1) + lastRows * cols)
    }
  )

  it.each(SETTING_IDS)('hold the walls, the floors and the props of the %s', (id) => {
    const { floors, courtyard, hasWater, entrance, light, lairLight, stone, clutter } = SETTINGS[id]
    const tiles = TILES.meta.index[id]
    const ground = [...Object.values(floors), courtyard?.floor, hasWater && WATER]
    expect(Object.keys(tiles?.floor ?? {})).toEqual(
      expect.arrayContaining(ground.filter((kind) => kind))
    )
    expect(Object.keys(tiles?.wall ?? {})).toEqual(hasWater ? [] : ['tall', 'low'])
    expect(Object.keys(PROPS.meta.index)).toEqual(
      expect.arrayContaining([
        entrance,
        light,
        lairLight,
        stone,
        ...clutter,
        ...(courtyard?.clutter ?? []),
      ])
    )
  })
})

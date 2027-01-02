import { describe, expect, it } from 'vitest'
import {
  CUBE_INSIDE,
  firstLooks,
  frameOf,
  HERO_SHEETS,
  impactOf,
  MONSTER_SHEETS,
  PROPS,
  TILES,
} from './sheets'
import { MONSTERS } from '../rules/monsters'
import type { FrameRange } from '../types'
import { BOSS_KINDS } from '../world/bosses'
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
const SHEETS = [
  ...actors.map((sheet) => ({
    ...sheet,
    ranges: Object.values(sheet.meta.anims).map(([first, count]): FrameRange => [
      first,
      count * sheet.meta.dirs,
    ]),
  })),
  { ...PROPS, ranges: Object.values(PROPS.meta.index) },
  {
    ...TILES,
    ranges: Object.values(TILES.meta.index).flatMap(({ wall, floor }) => [
      ...Object.values(wall ?? {}),
      ...Object.values(floor),
    ]),
  },
]

// A PNG's IHDR holds its size right after the signature
function pngSize(file: string) {
  const base64 = FILES[`./sheets/${file}`]?.split(',')[1] ?? ''
  const png = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  const view = new DataView(png.buffer)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

it('looks at each page of a sheet once', () => {
  expect(firstLooks('dragon').map(({ frame }) => frame)).toEqual([0, 130, 260, 390])
})

describe('frameOf', () => {
  // The frames of an animation facing south, by their place in it
  const stepsOf = (
    kind: 'angel' | 'conflict' | 'dragon' | 'rat',
    animation: string,
    times: number[]
  ) => {
    const [first = 0] = MONSTER_SHEETS[kind].meta.anims[animation] ?? []
    return times.map((seconds) => frameOf(kind, animation, 0, seconds) - first)
  }

  it('spreads an attack over its time and holds its last picture, as a fall does', () => {
    // Ten pictures in 0.85 s, twelve in one, and four of a fall at eight a second
    expect(stepsOf('angel', 'attack2', [0, 0.43, 0.84, 5])).toEqual([0, 5, 9, 9])
    expect(stepsOf('conflict', 'attack', [0, 0.5, 0.99, 5])).toEqual([0, 6, 11, 11])
    expect(stepsOf('angel', 'die', [0, 0.13, 5])).toEqual([0, 1, 3])
  })

  it('goes round in a walk, a breath and a swoop', () => {
    expect(stepsOf('conflict', 'walk', [0, 0.1, 0.7])).toEqual([0, 1, 0])
    expect(stepsOf('angel', 'idle', [0, 0.4, 2.7])).toEqual([0, 1, 0])
    expect(stepsOf('angel', 'swoop', [0, 0.13, 0.26])).toEqual([0, 1, 0])
  })

  it('spreads all Ashmaw does over the time it takes', () => {
    // Ten pictures in 0.75 s, eight in one, and six round at seven a second
    expect(stepsOf('dragon', 'bite', [0, 0.38, 5])).toEqual([0, 5, 9])
    expect(stepsOf('dragon', 'tail', [0, 0.38, 5])).toEqual([0, 5, 9])
    expect(stepsOf('dragon', 'roar', [0, 0.5, 5])).toEqual([0, 4, 7])
    expect(stepsOf('dragon', 'fly', [0, 0.5, 0.9])).toEqual([0, 3, 0])
    // It draws breath, breathes from one side to the other and back, and shuts its jaws
    const breath = [0, 0.2, 0.31, 1, 1.69, 1.8]
    expect(stepsOf('dragon', 'breath', breath)).toEqual([0, 1, 2, 5, 2, 0])
  })

  it('has one without pictures of a hit stand still', () => {
    expect(frameOf('cube', 'hit', 3, 1)).toBe(0)
    expect(stepsOf('rat', 'walk', [0])).toEqual([0])
    expect(frameOf('rat', 'hit', 2, 1)).toBe(frameOf('rat', 'walk', 2, 0))
  })

  it.each(BOSS_KINDS)('finds in the sheet of %s all that its rules ask for', (kind) => {
    const { anims } = MONSTER_SHEETS[kind].meta
    const asked = ['idle', 'walk', 'die']
    // Ashmaw's scripts name all else it does
    if (kind !== 'dragon') asked.push('attack', 'hit')
    if (MONSTERS[kind].swoops) asked.push('swoop')
    expect(Object.keys(anims)).toEqual(expect.arrayContaining(asked))
    if (anims.attack) expect(impactOf(MONSTER_SHEETS[kind], 'attack')).toBeGreaterThan(0)
  })
})

describe('sheets', () => {
  it('registers every page in the folder', () => {
    const pages = SHEETS.flatMap(({ name, urls }) =>
      urls.map((_, page) => `./sheets/${name}-${page}.png`)
    )
    expect(Object.keys(FILES).sort()).toEqual(pages.sort())
  })

  it.each(SHEETS)('$name: the description fits its pages', ({ name, meta, ranges }) => {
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
  })

  it.each(SETTING_IDS)('hold the walls, the floors and the props of the %s', (id) => {
    const { floors, courtyard, hasWater, entrance, light, lairLight, stone, clutter } = SETTINGS[id]
    const tiles = TILES.meta.index[id]
    const ground = [...Object.values(floors), courtyard?.floor, hasWater && WATER]
    expect(Object.keys(tiles?.floor ?? {})).toEqual(
      expect.arrayContaining(ground.filter((kind) => kind))
    )
    const low = id === 'city' ? 'fence' : 'low'
    expect(Object.keys(tiles?.wall ?? {})).toEqual(hasWater ? [] : ['tall', low])
    // One for each answer of fenceAt
    expect(tiles?.wall?.fence?.[1] ?? 4).toBe(4)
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

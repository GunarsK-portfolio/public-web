import { describe, expect, it } from 'vitest'
import { found } from '../../__tests__/found'
import { crypt } from '../../__tests__/map'
import {
  brightnessAt,
  createTintFor,
  easedPool,
  HERO_LIGHT,
  multiplyTints,
  poolSize,
  seenFrom,
  shadeFor,
  staticLight,
} from './light'
import type { Point } from '../iso'
import { generate } from '../world/generate'
import { indexAt, pointAt, type PropKind } from '../world/level'
import { SETTINGS, type SettingId } from '../world/settings'

describe('light', () => {
  const level = generate(1, 'crypt', { projects: 3 })
  const light = staticLight(level)
  const at = (x: number, y: number) => light[indexAt(level, x, y)] ?? 0
  const objectOf = (kind: PropKind) =>
    found(
      level.objects.find((object) => object.kind === kind),
      kind
    )

  it('is brighter at a torch than in the middle of a corridor', () => {
    const torch = objectOf('torch')
    const corridor = level.floor.findIndex(
      (kind, cell) => kind !== null && level.room[cell] === -1 && (light[cell] ?? 0) < 0.2
    )
    expect(corridor).toBeGreaterThan(-1)
    expect(at(torch.x, torch.y)).toBeGreaterThan(3 * (light[corridor] ?? 0))
  })

  it('lies on the floor no larger than there is room for below it, and shrinks by and by', () => {
    const { level: hall } = crypt(Array.from({ length: 7 }, () => '.......'))
    const corner = { x: 6.5, y: 6.5 }
    expect(poolSize(hall, { x: 0.2, y: 0.2 }, 2)).toBeCloseTo(2)
    expect(poolSize(hall, corner, 2)).toBeLessThan(0.7)
    expect(easedPool(hall, corner, 2, 2, 0.05)).toBeCloseTo(1.6)
  })

  it('goes with what gave it', () => {
    const seal = objectOf('seal')
    seal.hidden = true
    expect(staticLight(level)[indexAt(level, seal.x, seal.y)]).toBeLessThan(at(seal.x, seal.y))
    seal.hidden = false
  })

  // The cells all props of a kind light, and those of them that are in no room and no wall around one
  const litBy = (id: SettingId, kind: PropKind) => {
    const place = generate(1, id, { projects: 3 })
    const all = staticLight(place)
    const props = place.objects.filter((object) => object.kind === kind)
    expect(props).not.toHaveLength(0)
    for (const object of props) object.hidden = true
    const without = staticLight(place)
    const lit = [...all.keys()]
      .filter((cell) => all[cell] !== without[cell])
      .map((cell) => pointAt(place, cell))
    const isOutside = ({ x, y }: Point) =>
      place.rooms.every((r) => x < r.x - 1 || y < r.y - 1 || x > r.x + r.w || y > r.y + r.h)
    return { lit: lit.length, outside: lit.filter(isOutside).length }
  }

  it.each([
    ['forest', 'campfire'],
    ['swamp', 'lantern'],
    ['city', 'lamp'],
    ['mines', 'crystal'],
  ] as const)('leaves the room: the %s has a %s', (id, kind) => {
    expect(litBy(id, kind).outside).toBeGreaterThan(0)
  })

  it.each(['torch', 'pillar'] as const)('stays in the room: a %s', (kind) => {
    const { lit, outside } = litBy('crypt', kind)
    expect(lit).toBeGreaterThan(0)
    expect(outside).toBe(0)
  })

  it('does not come from a mushroom, which only glows', () => {
    expect(litBy('forest', 'mushroom').lit).toBe(0)
  })

  it('shows him twelve cells, and the walls beside the floor he sees', () => {
    const { level: hall } = crypt([
      '#'.repeat(20),
      `#${'.'.repeat(18)}#`,
      '###.'.repeat(5),
      '#'.repeat(20),
    ])
    const walls = new Set([...hall.floor.keys()].filter((cell) => hall.floor[cell] === null))
    const inSight = new Uint8Array(hall.floor.length)
    const lit = seenFrom(hall, walls, { x: 1, y: 1 }, inSight)
    const seen = [...inSight.keys()].filter((cell) => inSight[cell])
    expect(seen).toContain(indexAt(hall, 13, 1))
    expect(seen).not.toContain(indexAt(hall, 14, 1))
    // Out of his own sight, beside the last cell in it
    expect(seen).not.toContain(indexAt(hall, 14, 0))
    expect(lit).toContain(indexAt(hall, 14, 0))
  })

  it('falls off to the still light at the edge of what the hero carries', () => {
    const lamp = { x: 0, y: 0, radius: HERO_LIGHT, power: 1 }
    const lit = (x: number) => brightnessAt(0.2, { x, y: 0 }, [lamp])
    expect(lit(HERO_LIGHT)).toBeCloseTo(0.2)
    expect(lit(2)).toBeGreaterThan(lit(4))
  })

  it('adds up the lamps, as far as an eye can take it', () => {
    const lamp = { x: 0, y: 0, radius: 4, power: 0.4 }
    expect(brightnessAt(0.1, { x: 2, y: 0 }, [lamp, lamp])).toBeCloseTo(0.5)
    expect(brightnessAt(1, { x: 0, y: 0 }, [lamp, lamp])).toBe(1.3)
  })

  it('multiplies two tints as light through two panes', () => {
    expect(multiplyTints(0xffffff, 0x336699)).toBe(0x336699)
    expect(multiplyTints(0x804020, 0x000000)).toBe(0)
  })

  it('shades the dark fully and a lit cell not at all', () => {
    expect(shadeFor(0)).toBe(255)
    expect(shadeFor(1.3)).toBe(0)
  })

  it('tints from black to a warm white, and bluer in the forest', () => {
    const [crypt, forest] = [SETTINGS.crypt, SETTINGS.forest].map(({ tint }) => createTintFor(tint))
    expect(crypt?.(0)).toBe(0)
    expect(crypt?.(1)).toBe(0xfff0e1)
    // 255 * 0.84, 240 * 0.92 and 225 * 1.12
    expect(forest?.(1)).toBe(0xd6ddfc)
  })
})

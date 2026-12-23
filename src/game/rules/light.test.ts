import { describe, expect, it } from 'vitest'
import { brightnessAt, HERO_LIGHT, multiplyTints, shadeFor, staticLight, tintFor } from './light'
import { generate } from '../world/generate'
import { indexAt } from '../world/level'

describe('light', () => {
  const level = generate(1, 'crypt', { projects: 3 })
  const light = staticLight(level)
  const at = (x: number, y: number) => light[indexAt(level, x, y)] ?? 0

  it('is brighter at a torch than in the middle of a corridor', () => {
    const torch = level.objects.find(({ kind }) => kind === 'torch')
    const corridor = level.floor.findIndex(
      (kind, cell) => kind !== null && level.room[cell] === -1 && (light[cell] ?? 0) < 0.2
    )
    if (!torch) throw new Error('The level has no torch')
    expect(corridor).toBeGreaterThan(-1)
    expect(at(torch.x, torch.y)).toBeGreaterThan(3 * (light[corridor] ?? 0))
  })

  it('goes with what gave it', () => {
    const seal = level.objects.find(({ kind }) => kind === 'seal')
    if (!seal) throw new Error('The level has no seal')
    seal.hidden = true
    expect(staticLight(level)[indexAt(level, seal.x, seal.y)]).toBeLessThan(at(seal.x, seal.y))
    seal.hidden = false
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

  it('tints from black to a warm white', () => {
    expect(tintFor(0)).toBe(0)
    expect(tintFor(1)).toBe(0xfff0e1)
  })
})

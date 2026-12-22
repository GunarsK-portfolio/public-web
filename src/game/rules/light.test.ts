import { describe, expect, it } from 'vitest'
import { brightnessAt, HERO_LIGHT, shadeFor, staticLight, tintFor } from './light'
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

  it('falls off to the still light at the edge of what the hero carries', () => {
    expect(brightnessAt(0.2, 1, HERO_LIGHT)).toBeCloseTo(0.2)
    expect(brightnessAt(0.2, 1, 2)).toBeGreaterThan(brightnessAt(0.2, 1, 4))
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

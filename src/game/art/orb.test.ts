import { describe, expect, it, vi } from 'vitest'
import { Orb, ORB_SIZE } from './orb'

type Pixel = [r: number, g: number, b: number, a: number]

function orbOn(liquid: 'Hit points' | 'Mana') {
  const data = new Uint8ClampedArray(ORB_SIZE * ORB_SIZE * 4)
  const pen = { createImageData: () => ({ data }), putImageData: vi.fn() }
  const orb = new Orb(pen as unknown as CanvasRenderingContext2D, liquid)
  const at = (x: number, y: number) =>
    [...data.slice((y * ORB_SIZE + x) * 4, (y * ORB_SIZE + x) * 4 + 4)] as Pixel
  // How many of the pixels straight down the middle hold the liquid
  const height = () =>
    Array.from({ length: ORB_SIZE }, (_, y) => at(ORB_SIZE / 2, y)).filter(
      ([r, g]) => r > 50 && g < r / 2
    ).length
  return { orb, at, height }
}

describe('Orb', () => {
  it('is round, with nothing painted in its corners', () => {
    const { orb, at } = orbOn('Hit points')
    orb.show(1)
    expect(at(0, 0)[3]).toBe(0)
    expect(at(ORB_SIZE / 2, 1)[3]).toBe(255)
  })

  it('holds as much of its liquid as it is told', () => {
    const { orb, height } = orbOn('Hit points')
    orb.show(0)
    const empty = height()
    orb.show(0.5)
    const half = height()
    orb.show(1)
    expect(half).toBeGreaterThan(empty + 10)
    expect(height()).toBeGreaterThan(half + 10)
  })

  it('nears a new level over a few pictures', () => {
    const { orb, height } = orbOn('Hit points')
    orb.show(1)
    const full = height()
    orb.update(1 / 12, 0)
    const first = height()
    expect(first).toBeLessThan(full)
    for (let i = 0; i < 24; i++) orb.update(1 / 12, 0)
    expect(height()).toBeLessThan(first)
  })

  it('has its own colour for each liquid', () => {
    const { orb, at } = orbOn('Mana')
    orb.show(1)
    const [r, , b] = at(ORB_SIZE / 2, ORB_SIZE - 12)
    expect(b).toBeGreaterThan(r)
  })
})

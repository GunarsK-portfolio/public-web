import { describe, expect, it } from 'vitest'
import { angleAlong, distance, lengthOf, ORIGIN } from '../iso'
import { Flames, lookOf } from './flames'

const PATCH = { x: 5, y: 5 }
const tongue = {
  ...PATCH,
  isBane: false,
  way: ORIGIN,
  from: 0,
  rises: 10,
  age: 0,
  life: 0.5,
  phase: 0,
}

describe('Flames', () => {
  it.each([1 / 60, 1 / 12])('lick up from a patch as often in pictures of %d s', (dt) => {
    const flames = new Flames(() => true)
    let lit = 0
    for (let t = 0; t < 60; t += dt) {
      flames.tongues = []
      flames.lick(PATCH, 0.85, dt)
      lit += flames.tongues.length
      expect(flames.tongues.every((one) => distance(one, PATCH) <= 0.85)).toBe(true)
    }
    expect(lit / 60).toBeGreaterThan(12)
    expect(lit / 60).toBeLessThan(16)
  })

  it('lick up from open floor only', () => {
    const flames = new Flames(({ x }) => x < 5.3)
    flames.lick(PATCH, 0.85, 10)
    expect(flames.tongues.length).toBeGreaterThan(50)
    expect(flames.tongues.every(({ x }) => x < 5.3)).toBe(true)
  })

  it('burn out', () => {
    const flames = new Flames(() => true)
    flames.lick(PATCH, 0.85, 1)
    expect(flames.tongues.length).toBeGreaterThan(0)
    for (let t = 0; t < 0.7; t += 0.05) flames.update(0.05)
    expect(flames.tongues).toEqual([])
  })

  it('shoot from a mouth as often in slow pictures, down to the floor', () => {
    const jet = { ...PATCH, height: 24, falls: 9, angle: 1 }
    for (const dt of [1 / 60, 1 / 12]) {
      const flames = new Flames(() => false)
      for (let t = 0; t < 10; t += dt) flames.spit(jet, dt)
      expect(flames.tongues.length / 10).toBeGreaterThan(230)
      expect(flames.tongues.length / 10).toBeLessThan(250)
      for (const { x, y, way, from, rises, isBane } of flames.tongues) {
        expect({ x, y, from, isBane }).toEqual({ ...PATCH, from: 24, isBane: true })
        expect(Math.abs(angleAlong(way) - 1)).toBeLessThanOrEqual(0.28)
        expect(rises / lengthOf(way)).toBeCloseTo(-9)
      }
    }
  })

  it('fly over what stops a patch from burning', () => {
    const flames = new Flames(
      ({ x }) => x < 5.5,
      ({ x }) => x < 6.5
    )
    flames.spit({ ...PATCH, height: 24, falls: 9, angle: 0 }, 0.1)
    for (let t = 0; t < 0.4; t += 0.02) flames.update(0.02)
    const furthest = Math.max(...flames.tongues.map(({ x }) => x))
    expect(furthest).toBeGreaterThan(6)
    expect(furthest).toBeLessThan(6.5)
  })

  it('pass through no wall in a slow picture', () => {
    // Rock from 6 to 7
    const flames = new Flames(({ x }) => x < 6 || x > 7)
    flames.tongues.push({ ...tongue, way: { x: 14.5, y: 0 } })
    flames.update(0.2)
    expect(flames.tongues[0]?.x).toBeLessThan(6)
  })

  it('slow down on their way, and stay before a wall', () => {
    const flames = new Flames(({ x }) => x < 6)
    flames.tongues.push({ ...tongue, way: { x: 1, y: 0 } }, { ...tongue, way: { x: 12, y: 0 } })
    for (let t = 0; t < 0.4; t += 0.02) flames.update(0.02)
    const [slow, stopped] = flames.tongues
    expect(slow?.x).toBeGreaterThan(5.3)
    expect(slow?.x).toBeLessThan(5.35)
    expect(stopped?.x).toBeGreaterThan(5.5)
    expect(stopped?.x).toBeLessThan(6)
  })
})

describe('lookOf', () => {
  it('has a flame at rest point up, and one that flies trail behind its way', () => {
    expect(lookOf(tongue, false).turn).toBeCloseTo(0)
    // To the right on the screen, so its tip is on the left
    expect(lookOf({ ...tongue, way: { x: 5, y: -5 } }, false).turn).toBeLessThan(-1)
    expect(lookOf({ ...tongue, way: { x: -5, y: 5 } }, false).turn).toBeGreaterThan(1)
  })

  it('flickers and sways, unless it is to be still', () => {
    const looksOf = (isStill: boolean) =>
      Array.from({ length: 9 }, (_, i) => lookOf({ ...tongue, age: 0.05, phase: i - 4 }, isStill))
    for (const [isStill, pictures, turns] of [
      [false, 2, 9],
      [true, 1, 1],
    ] as const) {
      expect(new Set(looksOf(isStill).map(({ picture }) => picture)).size).toBe(pictures)
      expect(new Set(looksOf(isStill).map(({ turn }) => turn)).size).toBe(turns)
    }
  })

  it('goes through its four pictures as it grows, rises and fades', () => {
    const looks = [0, 0.13, 0.26, 0.45, 0.5].map((age) => lookOf({ ...tongue, age }, false))
    expect(new Set(looks.map(({ picture }) => picture)).size).toBe(4)
    expect(looks.map(({ scale }) => scale)).toEqual([1, 1.5, 1.5, 2, 2])
    expect(looks.map(({ opacity }) => opacity > 0.9)).toEqual([true, true, true, false, false])
    expect(looks.at(-1)?.height).toBeGreaterThan(looks[0]?.height ?? 0)
  })
})

import { describe, expect, it } from 'vitest'
import { ENDLESS, keyOf, lay, playFor, put, startBosses } from '../../../__tests__/fight'
import { cellOf, distance, partWay, pixelsFrom, pointOf, type Point } from '../../iso'
import type { Attack } from '../../rules/act'
import { canStand, hasClearWay } from '../../world/grid'
import { cellIndexAt, pointAt, WATER, type Level } from '../../world/level'
import { createRandom } from '../../world/rng'
import { CLAWS } from './claws'
import { HUNT } from './hunt'

const STEP = 1 / 60
const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1)
// The seed with which it comes with its talons first
const TALONS = 7
// Seconds it has been awake
const SIZES = [
  ['at its first size', 0],
  ['full grown', 60],
] as const

// It begins that at once from there
function begin(attack: Attack, seed: number, at: Point, from: Point, grownFor = 0) {
  const game = startBosses(put('creep', 0, 0))
  const { run, hero, fight, boss } = game
  run.random = createRandom(seed)
  hero.moveTo(at)
  Object.assign(boss, from, { grownFor })
  fight.stage.begin(boss, attack, attack === HUNT)
  // To its end, looked at after each step
  const watch = (look = () => {}, step = STEP, way: Point | null = null) => {
    while (boss.actor) {
      playFor(step, game, { step, move: (dt) => hero.update(dt, way) })
      look()
    }
  }
  // The same; tells where it was before it was let go
  const endOf = (way: Point | null = null) => {
    let end = pointOf(boss)
    watch(() => boss.actor && (end = pointOf(boss)), STEP, way)
    return end
  }
  return { ...game, watch, endOf, lost: () => ENDLESS - run.health }
}

// The cells that it gets from one picture to the next at the most
function furthestOf({ boss, watch }: ReturnType<typeof begin>, way?: Point) {
  let [far, was] = [0, pointOf(boss)]
  const look = () => {
    far = Math.max(far, distance(was, boss))
    was = pointOf(boss)
  }
  watch(look, STEP, way)
  return far
}
// All that it shows until its end
function shownBy({ fight, watch }: ReturnType<typeof begin>, step?: number) {
  const shown = new Set<string>()
  watch(() => fight.stage.things.forEach((thing) => shown.add(keyOf(thing))), step)
  return [...shown]
}
// A wall across the hall with a door in it, from the fifth row to that one
const divide = (hall: Level, last: number) =>
  lay(hall, null, ({ x, y }) => x === 10 && (y < 5 || y > last))
// Barrels on every third cell
const furnish = (hall: Level) =>
  hall.blocked.forEach((_, cell) => {
    const { x, y } = pointAt(hall, cell)
    if (x % 3 === 0 && y % 3 === 0) hall.blocked[cell] = 1
  })

describe('creep in the air', () => {
  it.each([
    ['rises', CLAWS, [0.1, 0.2]],
    ['circles', HUNT, [0.9, 1.2]],
  ] as const)('does not go along at once if he is elsewhere while it %s', (_, attack, times) => {
    for (const time of times) {
      const { hero, boss, play } = begin(attack, 1, { x: 13, y: 6.5 }, { x: 15.5, y: 6.5 })
      play(time)
      const was = pointOf(boss)
      hero.moveTo({ x: 8, y: 6.5 })
      play(STEP)
      expect(distance(was, boss)).toBeLessThan(2.5)
    }
  })

  it.each(SIZES)('flies on past him along the wall at his back, and never leaps, %s', (_, age) => {
    for (const seed of SEEDS) {
      const game = begin(CLAWS, seed, { x: 10.5, y: 1.2 }, { x: 13, y: 1.2 }, age)
      expect(furthestOf(game)).toBeLessThan(0.6)
    }
  })

  it.each(SIZES)('never leaps as it circles one who walks past barrels, %s', (_, age) => {
    for (const seed of SEEDS) {
      const game = begin(HUNT, seed, { x: 2.5, y: 7.5 }, { x: 6.5, y: 7.5 }, age)
      furnish(game.hall)
      expect(furthestOf(game, { x: 1, y: 0 })).toBeLessThan(0.6)
    }
  })

  it('stays on his side of a thin wall, however large it is', () => {
    for (const seed of SEEDS) {
      const { hall, boss, watch } = begin(CLAWS, seed, { x: 4.6, y: 4.5 }, { x: 2.1, y: 4.5 }, 60)
      // A room of six by six cells, and a passage behind its wall
      lay(hall, null, ({ x, y }) => x === 6 || y > 5)
      watch(() => expect(boss.x).toBeLessThan(6))
    }
  })

  it.each(['a barrel', 'water'])('strikes him from over %s', (under) => {
    const lost = SEEDS.map((seed) => {
      const { run, hall, boss, play, watch } = begin(
        CLAWS,
        seed,
        { x: 10.9, y: 6.5 },
        { x: 13.4, y: 6.5 }
      )
      // It hangs still by then
      play(0.5)
      const cell = cellIndexAt(hall, boss)
      hall.blocked[cell] = 1
      if (under === 'water') hall.floor[cell] = WATER
      watch()
      return ENDLESS - run.health
    })
    expect(Math.max(...lost)).toBeGreaterThan(0)
  })

  it.each([STEP, 0.05])('does him nothing after a shove up there, by steps of %f s', (step) => {
    for (const seed of SEEDS) {
      const game = begin(CLAWS, seed, { x: 10.5, y: 6.5 }, { x: 13, y: 6.5 })
      // So that it comes down at another moment of a step each time
      playFor(seed * 0.003, game, { step: seed * 0.003 })
      game.play(0.5)
      game.boss.daze(1)
      const shown = shownBy(game, step)
      expect(shown.filter((key) => /\/(slash|rake|gouge)-/.test(key))).toEqual([])
      expect([game.boss.state, game.lost()]).toEqual(['stunned', 0])
    }
  })
})

describe('creep claws', () => {
  it('come down behind him, where there is no room beside him', () => {
    const { hall, hero, fight, boss, watch } = begin(
      CLAWS,
      1,
      { x: 10.5, y: 5.4 },
      { x: 13, y: 6 },
      60
    )
    // He stands at the wall of a passage three cells wide
    lay(hall, null, ({ y }) => Math.abs(y - 6) > 1)
    let down: number | undefined
    watch(() => {
      if (fight.stage.things.some((thing) => keyOf(thing).includes('/slash-')))
        down ??= pixelsFrom(hero, boss).y
    })
    expect(down).toBeLessThan(-2)
  })

  it.each([
    [6, { x: 9, y: 7.5 }, { x: 7.5, y: 7.5 }],
    [7, { x: 10.5, y: 6.5 }, { x: 11.6, y: 7.6 }],
  ])('leave it standing where he can get at it, with a door up to row %i', (last, at, from) => {
    const { hall, hero, fight, boss, watch } = begin(CLAWS, TALONS, at, from, 60)
    divide(hall, last)
    const isOpen: boolean[] = []
    watch(() => {
      if (boss.actor?.picture?.[0] === 'die')
        isOpen.push(hasClearWay(fight.overhead, hero, boss, 0))
    })
    expect(isOpen.length).toBeGreaterThan(0)
    expect(isOpen).not.toContain(false)
  })

  it.each([
    [0, { x: 10.5, y: 6.5 }, { x: 9.4, y: 7.6 }],
    [60, { x: 9.5, y: 5.5 }, { x: 11, y: 5.5 }],
  ])('leave it where it fits beside a wall, %i s awake', (age, at, from) => {
    const { hall, boss, endOf } = begin(CLAWS, 1, at, from, age)
    divide(hall, 6)
    const end = endOf()
    expect(distance(end, boss)).toBeLessThan(0.1)
  })

  it.each([
    ['flag', 'stone'],
    ['grass', 'soil'],
    ['plank', 'wood'],
  ])('tear out of a floor of %s what that is made of', (floor, ground) => {
    const game = begin(CLAWS, TALONS, { x: 10.5, y: 6.5 }, { x: 13, y: 6.5 })
    game.hall.floor.fill(floor)
    const torn = shownBy(game).filter((key) => /[/-](stone|soil|wood)-/.test(key))
    expect(torn.length).toBeGreaterThan(0)
    for (const key of torn) expect(key).toContain(`${ground}-`)
  })
})

describe('creep hunt', () => {
  // As it hangs still with its line fixed, he among barrels or in the empty hall
  function hang(seed: number, isFurnished = false) {
    const game = begin(HUNT, seed, { x: 10.5, y: 7.5 }, { x: 13.5, y: 8 })
    const { hall, hero, boss, play } = game
    if (isFurnished) furnish(hall)
    play(1)
    for (let was = pointOf(hero); distance(was, boss) > 0; play(STEP)) was = pointOf(boss)
    return game
  }

  it('leaves its cuts burning in the still moment, at 20 pictures a second too', () => {
    const shown = SEEDS.flatMap((seed) =>
      shownBy(begin(HUNT, seed, { x: 10.5, y: 6.5 }, { x: 14.5, y: 6.5 }), 0.05)
    )
    expect(shown).toContain('creep/hunt/cuts-fresh')
  })

  it('is seen behind a wall too as it circles him in the dark', () => {
    const { fight, boss, play } = begin(HUNT, 1, { x: 10.5, y: 6.5 }, { x: 14.5, y: 6.5 })
    play(1)
    const doubles = fight.stage.things.filter(({ body }) => body === boss)
    expect(doubles.map(({ isSeen }) => isSeen)).toEqual([true, true])
  })

  it('hangs where nothing is between them, if he stands among barrels', () => {
    for (const seed of SEEDS) {
      const { hero, fight, boss } = hang(seed, true)
      expect(hasClearWay(fight.walk, boss, hero, 0.28)).toBe(true)
    }
  })

  it('does not strike him through a wall that he has got between them', () => {
    for (const seed of SEEDS) {
      const { hall, hero, boss, watch, lost } = hang(seed)
      const between = cellOf(partWay(boss, hero, 0.6))
      lay(hall, null, (cell) => distance(cell, between) === 0)
      watch()
      expect(lost()).toBe(0)
    }
  })

  it('strikes him from over a barrel', () => {
    for (const seed of SEEDS) {
      const { hall, boss, watch, lost } = hang(seed)
      hall.blocked[cellIndexAt(hall, boss)] = 1
      watch()
      expect(lost()).toBeGreaterThan(0)
    }
  })

  it.each(SIZES)('comes to rest where it fits, with him off into a corner, %s', (_, age) => {
    for (const seed of SEEDS) {
      const { fight, boss, endOf } = begin(HUNT, seed, { x: 4, y: 0.4 }, { x: 7, y: 3.4 }, age)
      expect(canStand(fight.walk, endOf({ x: -0.7, y: -0.7 }), boss.radius)).toBe(true)
    }
  })
})

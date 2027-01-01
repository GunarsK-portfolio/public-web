import { describe, expect, it } from 'vitest'
import { found } from '../../../__tests__/found'
import {
  ENDLESS,
  furnish,
  keyOf,
  lay,
  numbersOf,
  playFor,
  put,
  show,
  startBosses,
  startFight,
  STEP,
  thingsOf,
} from '../../../__tests__/fight'
import { firstLooks, mouthOf, shareOf } from '../../art/sheets'
import {
  along,
  angleAt,
  angleOf,
  CELL_HIGH,
  centreOf,
  DEGREE,
  directionOf,
  directionTo,
  distance,
  EIGHTH,
  farAlong,
  lengthOf,
  pointOf,
  stepAt,
  towards,
  turnTo,
  wayOf,
} from '../../iso'
import { HERO_RADIUS } from '../../rules/hero'
import { Monster } from '../../rules/monster'
import { MONSTERS } from '../../rules/monsters'
import type { Thing } from '../../rules/things'
import type { HeroClass } from '../../types'
import { canStand } from '../../world/grid'
import type { MonsterKind } from '../../world/level'
import { createRandom } from '../../world/rng'
import { loadAttacks } from '..'
import { ATTACKS } from '.'
import { BITE } from './bite'
import { BREATH } from './breath'
import { FLIGHT } from './flight'
import { TAIL } from './tail'

await loadAttacks('dragon')

const SIDES = Array.from({ length: 8 }, (_, side) => side)

// It stands that way from him, so many cells off
function beside(side: number, far: number) {
  const game = startBosses(put('dragon', 14, 6))
  const { boss, hero, run } = game
  run.random = createRandom(side + 1)
  Object.assign(boss, along(hero, stepAt(side * EIGHTH), far))
  return game
}

describe('Ashmaw', () => {
  const start = (cls: HeroClass = 'fighter') => {
    const spawn = { ...put('dragon', 17, 6), isFinal: true }
    const game = startFight(cls, [spawn])
    game.run.health = ENDLESS
    const boss = found(game.fight.monsters[0], 'boss')
    return { ...game, boss, play: (seconds: number) => playFor(seconds, game) }
  }
  const roars = () => show.play.mock.calls.filter(([sound]) => sound === 'roar').length

  it('is as tough and as large in the lair as its rules say, and no shove moves it', () => {
    const { boss, fight, run, hero, play } = start()
    expect(boss).toMatchObject({ maxHealth: MONSTERS.dragon.health, scale: 1 })
    hero.moveTo({ x: boss.x - 2, y: boss.y })
    boss.daze(1000)
    const from = pointOf(boss)
    run.level = 5
    fight.use('shove', boss)
    play(0.5)
    expect(boss.health).toBeLessThan(boss.maxHealth)
    expect(pointOf(boss)).toEqual(from)
  })

  it('wakes from six cells, and roars before all else, once', () => {
    const { boss, hero, play, fight } = start()
    play(1)
    expect(boss.state).toBe('asleep')
    hero.moveTo({ x: boss.x - 5.9, y: boss.y })
    play(0.8)
    expect(boss.actor?.picture?.[0]).toBe('roar')
    expect(roars()).toBe(1)
    play(0.4)
    expect(boss.actor).toBeUndefined()
    // Its first special comes as soon as any boss's
    play(1)
    expect(boss.actor?.act.isSpecial).toBe(true)
    fight.revive()
    expect(boss.state).toBe('asleep')
    expect(fight.stage.isLively).toBe(false)
  })

  it('has each page of its sheet looked at while it is asleep', () => {
    const { boss, fight, play } = start()
    play(0.2)
    expect(boss.state).toBe('asleep')
    expect(fight.stage.unread).toEqual(firstLooks('dragon'))
  })

  it('has them looked at too if they came while he lay there', () => {
    const missing = new Set<MonsterKind>(['dragon'])
    const game = startFight('fighter', [put('dragon', 17, 6)], { missing })
    const { fight, run } = game
    run.health = 0
    missing.clear()
    playFor(1, game)
    fight.revive()
    playFor(0.2, game)
    expect(fight.stage.unread).toEqual(firstLooks('dragon'))
  })

  it('roars as a bolt wakes it, until a shove', () => {
    const { boss, fight, play } = start()
    fight.wake(boss)
    // Seen before its first step, the light in its throat is a small one
    expect(fight.stage.things.map(({ scale }) => scale < 0.2)).toEqual([true])
    play(0.5)
    expect(roars()).toBe(1)
    boss.daze(1)
    expect(boss.state).toBe('stunned')
    play(0.3)
    expect(fight.stage.things).toEqual([])
  })

  it('never looks straight at us, and does not twitch between the two beside that', () => {
    const { boss } = start()
    // He sways about the way it shuns, and it goes on looking to the side of it that it did
    for (const [from, seen] of [
      [0, 2],
      [EIGHTH * 2, 0],
    ] as const) {
      boss.face(along(boss, stepAt(from), 5))
      for (let i = 0; i < 60; i++) {
        const him = along(boss, stepAt(EIGHTH + Math.sin(i) * 0.05), 5)
        boss.face(him)
        expect(directionTo(boss, him)).toBe(1)
        expect(boss.direction).toBe(seen)
      }
    }
    // From elsewhere it takes the nearer, and past the middle it changes over
    for (const [from, off, seen] of [
      [5, -0.2, 2],
      [5, 0.2, 0],
      [0, -0.3, 2],
      [2, 0.3, 0],
    ] as const) {
      boss.direction = from
      boss.face(along(boss, stepAt(EIGHTH + off), 5))
      expect(boss.direction).toBe(seen)
    }
    const random = { ...createRandom(1), int: () => 1 }
    expect(new Monster(put('dragon', 1, 1), random).direction).not.toBe(1)
  })

  it.each([
    ['as it walks to him', undefined],
    ['as it roars', ATTACKS.wakes],
    ['as it bites', BITE],
    ['as its tail comes round', TAIL],
    ['as it breathes', BREATH],
  ])('does not %s either', (_, attack) => {
    const { fight, boss, hero, play } = beside(5, 5)
    expect(directionTo(boss, hero)).toBe(1)
    if (attack) fight.stage.begin(boss, attack, attack === BREATH)
    for (let time = 0; time < 2; time += STEP) {
      play(STEP)
      expect(boss.direction).not.toBe(1)
    }
  })

  it.each([
    ['firebolt', 1, 5],
    ['missile', 2, 6],
  ] as const)('takes of a %s what the number over it says', (id, least, most) => {
    const { boss, fight, run, play } = start('wizard')
    Object.assign(boss, { x: 14.5 })
    boss.daze(1000)
    // Before his firebolt doubles
    run.level = 2
    fight.use(id, boss)
    play(1.2)
    const dealt = numbersOf('dealt')
    expect(dealt.length).toBeGreaterThan(0)
    expect(dealt.reduce((sum, amount) => sum + amount, 0)).toBe(boss.maxHealth - boss.health)
    // A firebolt's ten at most are five here, and a dart is as strong as ever
    expect(Math.min(...dealt)).toBeGreaterThanOrEqual(least)
    expect(Math.max(...dealt)).toBeLessThanOrEqual(most)
  })
})

describe.each([
  ['bite', BITE],
  ['tail', TAIL],
])('its %s', (_, attack) => {
  it.each(SIDES)('gets to him who stands still on side %i of it', (side) => {
    const { fight, boss, play, lost } = beside(side, 3.2)
    fight.stage.begin(boss, attack)
    play(2)
    expect(lost()).toBeGreaterThan(0)
  })

  it.each(SIDES)('from side %i leaves him where he can stand, a wall behind each', (side) => {
    const { hall, fight, boss, hero, play } = beside(side, 2.4)
    const [from, way] = [pointOf(hero), towards(hero, boss)]
    lay(hall, null, (cell) => {
      const far = farAlong(from, centreOf(cell), way)
      return far < -1.1 || far > 4.4
    })
    fight.stage.begin(boss, attack)
    play(2)
    expect(distance(hero, from)).toBeGreaterThan(0.1)
    expect(canStand(fight.walk, hero, HERO_RADIUS)).toBe(true)
    expect(canStand(fight.walk, boss, boss.radius)).toBe(true)
  })

  it('does nothing to him through a wall', () => {
    const { hall, fight, boss, play, lost } = beside(0, 3.2)
    fight.stage.begin(boss, attack)
    // He is round the corner by then
    play(0.45)
    lay(hall, null, ({ x }) => x === 12)
    play(1)
    expect(lost()).toBe(0)
  })
})

it.each([1 / 60, 0.05])('sweeps past nobody with its tail, by steps of %f s', (step) => {
  for (let side = 0; side < 8; side += 0.25) {
    const game = beside(side, 4)
    game.fight.stage.begin(game.boss, TAIL)
    playFor(2, game, { step })
    expect(game.lost(), `side ${side}`).toBeGreaterThan(0)
  }
})

it('springs no higher than it goes far, and not at all with a wall behind it', () => {
  const highestOf = (far: number, wall = Infinity) => {
    const { fight, boss, hall, play } = beside(0, far)
    lay(hall, null, ({ x }) => x >= wall)
    fight.stage.begin(boss, BITE)
    let highest = 0
    for (; boss.actor; play(STEP)) highest = Math.max(highest, boss.lift)
    return highest
  }
  expect(highestOf(1.2)).toBeGreaterThan(5)
  expect(highestOf(8)).toBeLessThan(10)
  // Its body fits right before that wall
  expect(highestOf(1.6, 13)).toBe(0)
})

it.each(SIDES)('stirs the air up to where its tail is seen, he on side %i of it', (side) => {
  const { fight, boss, play } = beside(side, 3)
  fight.stage.begin(boss, TAIL)
  let seen = 0
  while (boss.actor) {
    play(STEP)
    const sweep = thingsOf(fight, 'sweep-').find(({ life }) => life === Infinity)
    if (!sweep?.isVisible) continue
    seen++
    const picture = Number(keyOf(sweep).split('-').at(-1))
    expect(boss.actor?.picture).toEqual(['tail', shareOf('dragon', 'tail', picture)])
  }
  expect(seen).toBeGreaterThan(0)
})

describe('its breath', () => {
  // Has it breathe to its end; tells the second it first burns him, wherever he is taken meanwhile
  function breathe(game: ReturnType<typeof beside>, move?: (seconds: number) => void) {
    const { fight, boss, play } = game
    fight.stage.begin(boss, BREATH, true)
    let seconds = 0
    let first = Infinity
    for (; fight.stage.isLively && seconds < 5; seconds += STEP) {
      move?.(seconds)
      play(STEP)
      if (game.lost()) first = Math.min(first, seconds)
    }
    return first
  }

  it.each(SIDES)(
    'springs back to where he is before its jaws on side %i, and burns him',
    (side) => {
      const game = beside(side, 2)
      const { fight, boss, hero, run } = game
      run.until.shield = Infinity
      // Radians each jet goes beside him
      const offs: number[] = []
      let nearest = Infinity
      const first = breathe(game, () => {
        for (const jet of fight.stage.jets) {
          offs.push(turnTo(jet.angle, angleOf(jet, hero)))
          nearest = Math.min(nearest, distance(boss, hero))
        }
      })
      expect(nearest).toBeGreaterThan(4)
      expect(game.lost()).toBeGreaterThan(0)
      // The roar and the breath it draws come before, and then the way of the flames
      expect(first).toBeGreaterThan(1.5)
      // Over him, from one side to the other
      expect(Math.min(...offs)).toBeLessThan(-0.2)
      expect(Math.max(...offs)).toBeGreaterThan(0.2)
    }
  )

  it('does nothing to him behind it, nor under its neck', () => {
    for (const [ahead, seed] of [
      [-3, 1],
      [1.4, 2],
    ] as const) {
      const game = beside(seed, 5)
      const { boss, hero } = game
      breathe(game, (seconds) => {
        if (seconds > 1) hero.moveTo(along(boss, wayOf(boss.direction), ahead))
      })
      expect(game.lost()).toBe(0)
    }
  })

  it('stops at a wall, one before its mouth too', () => {
    for (const wall of [12, 15]) {
      const game = beside(0, 6.4)
      const { hall, boss } = game
      breathe(game, (seconds) => {
        if (seconds > 1) lay(hall, null, ({ x }) => x === wall && boss.x > wall + 1)
      })
      expect(game.lost()).toBe(0)
    }
  })

  it('burns him though it begins at a wall', () => {
    const game = beside(0, 5)
    const { hall, boss, hero, lost } = game
    lay(hall, null, ({ y }) => y < 1)
    Object.assign(boss, { x: 10, y: 3.5 })
    hero.moveTo({ x: 13.9, y: 1.5 })
    breathe(game)
    expect(lost()).toBeGreaterThan(0)
  })

  it('burns nobody round a corner, though the fire goes by', () => {
    const game = beside(0, 6.4)
    const { hall, hero, lost } = game
    breathe(game, (seconds) => {
      if (seconds < 1) return
      lay(hall, null, ({ x, y }) => x === 12 && y < 5)
      hero.moveTo({ x: 11.5, y: 4.4 })
    })
    expect(lost()).toBe(0)
  })

  it('lights the room at three places, never two at one, and leaves none of a sudden', () => {
    const game = beside(0, 5)
    const { fight } = game
    let most = 0
    const were = new Map<object, number>()
    breathe(game, () => {
      const lamps = [...fight.stage.lamps]
      const lit = lamps.filter(({ power }) => power > 0)
      most = Math.max(most, lit.length)
      for (const [i, one] of lit.entries())
        for (const other of lit.slice(i + 1)) expect(distance(one, other)).toBeGreaterThan(0.4)
      for (const [lamp, power] of were)
        if (!lamps.some((one) => one === lamp)) expect(power).toBeLessThan(0.2)
      were.clear()
      for (const lamp of lamps) were.set(lamp, lamp.power)
    })
    expect(most).toBe(3)
  })

  it('burns no floor onto water', () => {
    const game = beside(0, 5)
    // Two rows of land, so that all of them reach over the bank
    lay(game.hall, 'water', ({ y }) => y < 5 || y > 6)
    const burnt = new Set<Thing>()
    breathe(game, () => thingsOf(game.fight, 'burnt-').forEach((mark) => burnt.add(mark)))
    expect(burnt.size).toBeGreaterThan(0)
    // One there has a picture of its own, cut off at the bank, named by its place
    for (const mark of burnt) expect(keyOf(mark)).toMatch(/burnt-\d-(true|false)-/)
  })

  it('shines smaller beside a wall below it, and never jumps from one size to another', () => {
    const game = beside(0, 5)
    const { fight, hall } = game
    lay(hall, null, ({ y }) => y > 6)
    const were = new Map<Thing, number>()
    let least = Infinity
    breathe(game, () => {
      for (const pool of fight.stage.things) {
        const { art, isFlat, scale, alpha, y } = pool
        if (art !== 'glowGreen' || !isFlat) continue
        expect(Math.abs(scale - (were.get(pool) ?? scale))).toBeLessThan(0.3)
        were.set(pool, scale)
        if (alpha > 0.4 && y > 6.2) least = Math.min(least, scale)
      }
    })
    expect(least).toBeLessThan(1)
  })

  it('leaves the mouth its sheet has in each picture', () => {
    for (const direction of [0, 2, 3, 4, 5, 6, 7])
      for (const picture of [2, 3.5, 5]) {
        const mouth = mouthOf('dragon', direction, picture)
        // Three cells ahead, a good cell up, no more than the sweep of its head aside, and downwards
        expect(directionOf(mouth)).toBe(direction)
        expect(lengthOf(mouth)).toBeCloseTo(3.08, 1)
        expect(mouth.height / CELL_HIGH).toBeCloseTo(1.17, 1)
        expect(Math.abs(turnTo(angleAt(direction), mouth.angle))).toBeLessThan(35 * DEGREE)
        expect(mouth.falls).toBeGreaterThan(0)
      }
  })
})

it('goes on looking to him as an attack of it ends, whichever way it came', () => {
  const { fight, boss, hero, play } = beside(0, 8)
  play(1)
  Object.assign(boss, along(hero, stepAt(2 * EIGHTH), 5))
  fight.stage.begin(boss, BREATH, true)
  while (boss.actor) play(STEP)
  for (let time = 0; time < 1; time += STEP) {
    play(STEP)
    expect(boss.direction).toBe(directionTo(boss, hero))
  }
})

describe('its flight', () => {
  const far = () => startBosses(put('dragon', 18, 6))

  it('is for one far off, with a clear way through the air and a place to land', () => {
    const { fight, boss, hall } = far()
    const isFor = () => FLIGHT.isFor?.(fight, boss)
    expect(isFor()).toBe(true)
    // Over furniture
    furnish(hall, ({ x, y }) => x === 16 && y === 6)
    expect(isFor()).toBe(true)
    lay(hall, null, ({ x }) => x === 16)
    expect(isFor()).toBe(false)
    const near = beside(0, 6.4)
    expect(FLIGHT.isFor?.(near.fight, near.boss)).toBe(false)
  })

  it('comes down on another side where furniture stands right before him, and nowhere if all are full', () => {
    const { fight, boss, hero, hall, play } = far()
    furnish(hall, ({ x, y }) => x === 13 && y === 6)
    fight.stage.begin(boss, FLIGHT, true)
    while (boss.lift || boss.actor?.picture?.[0] !== 'bite') play(STEP)
    expect(canStand(fight.walk, boss, boss.radius)).toBe(true)
    expect(directionTo(hero, boss)).not.toBe(2)
    furnish(hall, (cell) => Math.abs(distance(centreOf(cell), hero) - 3.2) < 0.8)
    boss.x = 18
    expect(FLIGHT.isFor?.(fight, boss)).toBe(false)
  })

  it('takes it over the furniture to right before him, where it fits, and bites', () => {
    const { fight, boss, hero, hall, play, lost } = far()
    furnish(hall, ({ x, y }) => x === 15 && y > 4 && y < 8)
    fight.stage.begin(boss, FLIGHT, true)
    let highest = 0
    while (boss.actor) {
      play(STEP)
      highest = Math.max(highest, boss.lift)
    }
    expect(highest).toBeGreaterThan(30)
    expect(boss.lift).toBe(0)
    expect(distance(boss, hero)).toBeLessThan(4.6)
    expect(canStand(fight.walk, boss, boss.radius)).toBe(true)
    expect(lost()).toBeGreaterThan(0)
  })

  it('goes on into the bite where it finds no place any more', () => {
    const { fight, boss, hall, play } = far()
    fight.stage.begin(boss, FLIGHT, true)
    lay(hall, null, ({ x }) => x === 14)
    play(3)
    expect(boss.actor).toBeUndefined()
    expect(boss.x).toBeGreaterThan(15)
  })
})

import { describe, expect, it, vi } from 'vitest'
import {
  burstsOf,
  keyOf,
  lay,
  leaveRoom,
  numbersOf,
  pixelsIn,
  playFor,
  put,
  show,
  startBosses,
  STEP,
  thingsOf,
} from '../../../__tests__/fight'
import { found } from '../../../__tests__/found'
import { BLAZE, colourOf, SOIL, STONE } from '../../art/palette'
import type { Picture } from '../../art/pictures'
import {
  along,
  cellOf,
  distance,
  mirrorOf,
  pointOf,
  stepAt,
  toScreen,
  toWorld,
  TURN,
  wayOf,
  type Point,
} from '../../iso'
import type { Attack } from '../../rules/act'
import type { Fight } from '../../rules/fight'
import { seenFrom } from '../../rules/light'
import type { Thing } from '../../rules/things'
import { canStand } from '../../world/grid'
import { hasWall, indexAt, isFloor } from '../../world/level'
import { createRandom } from '../../world/rng'
import { CHAIN } from './chain'
import { HAMMER } from './hammer'
import { WHITE_IRON } from './whiteIron'

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1)

// He begins that at once from there, once the test has looked round
function ready(attack: Attack, at: Point, from: Point, seed = 1) {
  const game = startBosses(put('check', 0, 0))
  const { run, hero, fight, boss } = game
  run.random = createRandom(seed)
  hero.moveTo(at)
  Object.assign(boss, from)
  const begin = () => fight.stage.begin(boss, attack, attack !== HAMMER)
  return { ...game, begin }
}

const thingIn = (fight: Fight, name: string) => thingsOf(fight, name)[0]
const ironIn = (fight: Fight) => thingIn(fight, 'iron-')
// He as he is seen while the iron is out
const doubleIn = (fight: Fight) => thingIn(fight, 'bare-')
const isSunk = (iron: Thing | undefined) => Boolean(iron && keyOf(iron).endsWith('-sunk'))

describe('check', () => {
  it.each([
    ['the burning censer', HAMMER, 0.5],
    ['the white iron and its light', WHITE_IRON, 1.2],
    ['the iron on its chain', CHAIN, 1.6],
  ])('leaves nothing of %s in the air once he has fallen', (_, attack, at) => {
    const { fight, boss, begin, play } = ready(attack, { x: 9, y: 6.5 }, { x: 11.5, y: 6.5 })
    const isHis = (thing: Thing) =>
      thing.art === 'glow' ||
      thing.art === 'glowGold' ||
      /\/(shade|iron|link|bare)-/.test(keyOf(thing))
    const left = () => fight.stage.things.filter(isHis).length
    begin()
    // The censer comes after one who leaves
    play(at, { x: -1, y: 0 })
    expect(left()).toBeGreaterThan(0)
    boss.enter('dead')
    play(STEP)
    expect(left()).toBe(0)
  })

  it.each([
    ['grass', 'soil'],
    ['wood', 'wood'],
  ])('breaks a floor of %s into what that is made of', (floor, ground) => {
    for (const attack of [HAMMER, WHITE_IRON, CHAIN]) {
      const { hall, fight, boss, begin, play } = ready(
        attack,
        { x: 10.5, y: 6.5 },
        { x: 13, y: 6.5 }
      )
      Object.assign(hall, { setting: 'castle', floor: hall.floor.map(() => floor) })
      const broken = new Set<string>()
      begin()
      while (boss.actor) {
        play(STEP)
        for (const key of fight.stage.things.map(keyOf))
          if (/\/(hole|slab|chip|stone|broken|crater|piece)-/.test(key)) broken.add(key)
      }
      expect(broken.size).toBeGreaterThan(0)
      for (const key of broken) expect(key).toContain(`-${ground}`)
    }
  })
})

describe('check hammer', () => {
  it('is turned by Shield or gets to him, never both', () => {
    const outcomes = new Set<string>()
    for (const seed of SEEDS) {
      const { run, boss, begin, play } = ready(HAMMER, { x: 10.5, y: 6.5 }, { x: 13, y: 6.5 }, seed)
      run.until.shield = Infinity
      begin()
      while (boss.actor) {
        vi.clearAllMocks()
        play(STEP)
        outcomes.add(`${burstsOf('ward').length} turned, ${numbersOf('taken').length} taken`)
      }
    }
    expect([...outcomes].sort()).toEqual([
      '0 turned, 0 taken',
      '0 turned, 1 taken',
      '1 turned, 0 taken',
    ])
  })
})

describe('check white iron', () => {
  it('throws up no floor behind a wall, as he stands in a passage', () => {
    const lostAt = (at: Point) => {
      const { hall, begin, play, lost } = ready(WHITE_IRON, at, { x: 15.5, y: 6.5 })
      // From the wall on there is but a passage, three cells wide
      leaveRoom(hall, ({ x }) => x >= 12)
      lay(hall, null, ({ x, y }) => x >= 12 && Math.abs(y - 6) > 1)
      begin()
      play(6)
      return lost()
    }
    expect(lostAt({ x: 10.5, y: 6.5 })).toBeGreaterThan(0)
    expect(lostAt({ x: 10.5, y: 2.5 })).toBe(0)
  })

  it('does not strike round a corner', () => {
    const lostBy = (hasWall: boolean) => {
      const { hall, hero, begin, play, lost } = ready(
        WHITE_IRON,
        { x: 12.5, y: 3.6 },
        { x: 9.5, y: 3.6 }
      )
      lay(hall, null, ({ x, y }) => hasWall && x === 10 && y === 3)
      begin()
      play(1)
      hero.moveTo({ x: 11.3, y: 4.28 })
      play(5)
      return lost()
    }
    expect(lostBy(false)).toBeGreaterThan(0)
    expect(lostBy(true)).toBe(0)
  })

  it('strikes one who stands where the iron lands, whichever way that is', () => {
    const from = { x: 10.5, y: 6.5 }
    // Where it breaks the floor, and what he has lost by then to the iron alone
    const strikeAt = (at: Point) => {
      const { fight, begin, play, lost } = ready(WHITE_IRON, at, from)
      begin()
      while (!thingIn(fight, 'crater')) play(STEP)
      return { hole: pointOf(found(thingIn(fight, 'crater'), 'hole')), lost: lost() }
    }
    for (let direction = 0; direction < 8; direction++) {
      const { hole } = strikeAt(along(from, wayOf(direction), 4))
      expect(strikeAt(hole).lost).toBeGreaterThan(0)
    }
  })
})

describe('check chain', () => {
  it('brings him round what stands in his way first', () => {
    const { hall, boss, begin, play } = ready(CHAIN, { x: 10.5, y: 6.5 }, { x: 17.5, y: 6.5 })
    for (const y of [5, 6, 7]) hall.blocked[indexAt(hall, 16, y)] = 1
    // The ways round it are known from the first step on
    play(STEP)
    begin()
    const from = pointOf(boss)
    play(1)
    expect(distance(from, boss)).toBeGreaterThan(2)
  })

  it.each([
    ['a room', false, 4],
    ['a passage', true, 3],
  ])('is let out in %s only from where he comes near enough', (_, isPassage, near) => {
    const { hall, hero, fight, boss, begin, play } = ready(
      CHAIN,
      { x: 2.5, y: 6.5 },
      { x: 5.5 + near, y: 6.5 }
    )
    lay(hall, null, ({ y }) => Math.abs(y - 6) > 1)
    leaveRoom(hall, () => isPassage)
    play(STEP)
    expect(CHAIN.isFor?.(fight, boss)).toBe(true)
    begin()
    play(1.2)
    expect(distance(boss, hero)).toBeLessThan(near + 0.2)
    boss.x = hero.x + near + 3.5
    expect(CHAIN.isFor?.(fight, boss)).toBe(false)
  })

  it('lays the iron and lets it bite where he sees it, with a door between them', () => {
    for (let x = 8.5; x < 13; x++) {
      const { hall, hero, inSight, fight, boss, begin, play } = ready(
        CHAIN,
        { x: 10.5, y: 11.5 },
        { x, y: 7.5 }
      )
      leaveRoom(hall, ({ y }) => y >= 9)
      lay(hall, null, (cell) => cell.y >= 9 && Math.abs(cell.x - 10) > 1)
      const lookRound = () => seenFrom(hall, new Set(), hero.cell, inSight)
      lookRound()
      begin()
      for (let time = STEP; boss.actor; time += STEP) {
        play(STEP)
        lookRound()
        const iron = ironIn(fight)
        const isDown = (time > 0.4 && time < 0.9) || isSunk(iron)
        if (iron && isDown) expect(fight.isSeen(iron)).toBe(true)
      }
    }
  })

  it('takes neither the iron nor himself into a wall at his back', () => {
    const { fight, boss, begin, play } = ready(CHAIN, { x: 10.5, y: 2.5 }, { x: 10.5, y: 0.5 })
    begin()
    while (boss.actor) {
      play(STEP)
      const [iron, double] = [ironIn(fight), doubleIn(fight)]
      if (iron) expect(canStand(fight.overhead, iron, 0)).toBe(true)
      if (double) expect(canStand(fight.walk, double, boss.radius)).toBe(true)
    }
  })

  it('hauls the iron in before each wall, by less than a cell from one picture to the next', () => {
    const besideHim = ({ x, y }: Point) => x === 10 && (y === 4 || y === 8)
    // He stands in the mouth of a passage, so that a wall comes right after him
    const roundHim = ({ x, y }: Point) => x >= 13 && y !== 6
    for (const [at, isWall] of [
      [{ x: 7.5, y: 6.5 }, besideHim],
      [{ x: 7.5, y: 2.5 }, besideHim],
      [{ x: 10.5, y: 9.5 }, besideHim],
      [{ x: 14, y: 6.5 }, roundHim],
    ] as const) {
      const game = ready(CHAIN, at, { x: 10.5, y: 6.5 })
      const { hall, fight, boss, begin } = game
      lay(hall, null, isWall)
      const outs: number[] = []
      begin()
      while (boss.actor) {
        playFor(1 / 60, game, { step: 1 / 60 })
        const iron = ironIn(fight)
        if (!iron) continue
        outs.push(distance(boss, iron))
        expect(canStand(fight.overhead, iron, 0)).toBe(true)
      }
      const steps = outs.map((out, i) => Math.abs(out - (outs[i - 1] ?? out)))
      expect(Math.max(...steps)).toBeLessThan(1)
    }
  })

  it('strikes as many sparks off a wall that holds it in, whatever a step takes', () => {
    const [slow = 0, fast = 0] = [0.05, 1 / 60].map((step) => {
      const game = ready(CHAIN, { x: 7.5, y: 2.5 }, { x: 10.5, y: 6.5 })
      lay(game.hall, null, ({ x }) => x > 12)
      show.burst.mockClear()
      game.begin()
      playFor(4, game, { step })
      const off = show.burst.mock.calls.filter(([, , height]) => height === 16)
      return off.reduce((sum, [{ count }]) => sum + count, 0)
    })
    expect(fast).toBeGreaterThan(20)
    expect(Math.abs(slow / fast - 1)).toBeLessThan(0.4)
  })

  it('shows none of its spike past the foot of a low wall', () => {
    const { hall, fight, boss, begin, play } = ready(
      CHAIN,
      { x: 10.5, y: 10.5 },
      { x: 10.5, y: 12.5 }
    )
    begin()
    while (boss.actor) {
      play(STEP)
      const iron = ironIn(fight)
      if (!iron || isSunk(iron)) continue
      const [, way, short] = /iron-(\d+)-\d(-short)?/.exec(keyOf(iron)) ?? []
      const foot = toScreen(iron)
      const middle = { x: foot.x, y: foot.y - iron.height }
      const tip = along(middle, stepAt((Number(way) / 16) * TURN), short ? -20 : -30)
      const { x, y } = cellOf(toWorld(tip))
      if (tip.y > foot.y) expect(isFloor(hall, x, y) || hasWall(hall, { x, y })).toBe(true)
    }
  })

  it('breaks each cell of the floor into what that is made of', () => {
    const { hall, fight, begin, play } = ready(CHAIN, { x: 10.5, y: 6.5 }, { x: 13.5, y: 6.5 })
    hall.floor = hall.floor.map((floor, cell) => (cell % 2 ? 'grass' : floor))
    begin()
    while (!isSunk(ironIn(fight))) play(STEP)
    const pixels = pixelsIn(found(thingIn(fight, 'plates'), 'plates').art as Picture)
    for (const tone of [SOIL[2], STONE[2]]) expect(pixels).toContain(colourOf(tone))
  })

  it('has him fall looking the way he was seen to', () => {
    for (let at = 1.2; at < 2.6; at += 0.2) {
      const { fight, boss, begin, play } = ready(CHAIN, { x: 10.5, y: 6.5 }, { x: 13.5, y: 6.5 })
      begin()
      play(at)
      const double = found(doubleIn(fight), 'double')
      const direction = Number(keyOf(double).at(-1))
      boss.enter('dead')
      expect(boss.direction).toBe(double.isMirrored ? mirrorOf(direction) : direction)
    }
  })

  it('bites where the high wall before the room does not hide it', () => {
    for (let x = 6.5; x < 15; x += 2) {
      const { hall, fight, begin, play } = ready(CHAIN, { x: x + 2, y: 3.5 }, { x, y: 5.5 })
      // Beyond it runs a passage
      lay(hall, null, ({ y }) => y === 9 || y === 10)
      leaveRoom(hall, ({ y }) => y > 8)
      begin()
      while (!isSunk(ironIn(fight))) play(STEP)
      expect(ironIn(fight)?.y).toBeLessThan(5.7)
    }
  })

  it.each([1 / 60, 0.05])(
    'shows him bright in the air as the iron meets him, by steps of %f s',
    (step) => {
      const game = ready(CHAIN, { x: 10.5, y: 6.5 }, { x: 13.5, y: 6.5 })
      const { hero, fight, boss, begin } = game
      const off: number[] = []
      begin()
      while (boss.actor) {
        playFor(step, game, { step })
        for (const { fill, height } of fight.stage.things)
          if (fill === BLAZE[4]) off.push(height - hero.lift)
      }
      expect(off.length).toBeGreaterThan(0)
      expect(off).toEqual(off.map(() => 0))
    }
  )
})

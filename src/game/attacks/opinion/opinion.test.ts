import { describe, expect, it } from 'vitest'
import { ENDLESS, lay, leaveRoom, playFor, put, startBosses, STEP } from '../../../__tests__/fight'
import { found } from '../../../__tests__/found'
import { penFor } from '../../../__tests__/pen'
import { Px } from '../../art/px'
import {
  along,
  centreOf,
  distance,
  EIGHTH,
  farAlong,
  HALF_W,
  offset,
  ORIGIN,
  pointOf,
  stepAt,
  towards,
  type Point,
} from '../../iso'
import type { Attack } from '../../rules/act'
import { isPicture } from '../../rules/things'
import { canStand } from '../../world/grid'
import { cellIndexAt, isIn, type Level, type Spawn } from '../../world/level'
import { BETWEEN } from './between'
import { cleave } from './cleave'
import { CLOSING } from './closing'
import { WHITE_AXE } from './whiteAxe'

// Two of them in cells of the hall round the hero, who stands at 10.5 and 6.5, whoever else is there, and rock where that says so
function start(
  [first, second]: readonly [Point, Point],
  isRock: (cell: Point) => boolean = () => false,
  ...others: Spawn[]
) {
  const two = [put('opinion', first.x, first.y), put('opinion', second.x, second.y)]
  const game = startBosses(...two, ...others)
  const { hall, fight, run } = game
  lay(hall, null, isRock)
  return {
    ...game,
    other: found(fight.monsters[1], 'other'),
    lost: () => ENDLESS - run.health,
    thing: (name: string) =>
      fight.stage.things.find(({ art }) => isPicture(art) && art.key.includes(`/${name}`)),
  }
}
const SPOTS = [
  { x: 14, y: 6 },
  { x: 7, y: 6 },
] as const

function furnish(hall: Level, cells: readonly Point[]) {
  for (const cell of cells) hall.blocked[cellIndexAt(hall, cell)] = 1
}

describe('opinion whiteAxe', () => {
  // From where they are to their posts
  const expectClearRun = ({ fight, boss, other, play }: ReturnType<typeof start>) => {
    fight.stage.begin(boss, WHITE_AXE, true)
    expect(other.actor).toBeDefined()
    for (let time = 0; time < 1.6; time += STEP) {
      play(STEP)
      expect([boss, other].every((body) => canStand(fight.walk, body, 0))).toBe(true)
    }
  }

  it('goes without the one who is beyond rock, or still in his leap', () => {
    const walled = start([SPOTS[0], { x: 3, y: 6 }], ({ x }) => x === 5)
    const leaping = start(SPOTS)
    leaping.other.lift = 20
    for (const { fight, boss, other } of [walled, leaping]) {
      fight.stage.begin(boss, WHITE_AXE, true)
      expect([boss.state, other.state]).toEqual(['acting', 'chasing'])
    }
  })

  it('has nobody run through rock', () => {
    // The hero in a small room, and they in the passage that leads to its right side
    const room = { x: 4, y: 3, w: 7, h: 7 }
    const isRock = (cell: Point) => !isIn(room, cell) && (cell.x < 11 || cell.y < 5 || cell.y > 7)
    for (const x of [14.5, 16.5]) {
      const game = start(SPOTS, isRock)
      const { hall, hero, boss, other } = game
      Object.assign(hall.entrance, room)
      leaveRoom(hall, (cell) => !isIn(room, cell))
      hero.moveTo({ x: 7.5, y: 6.5 })
      Object.assign(boss, { x, y: 5.5 })
      Object.assign(other, { x: 15.5, y: 5.5 })
      expectClearRun(game)
    }
  })

  it('has nobody run through furniture', () => {
    const game = start(SPOTS)
    // Between one of them and the hero, with a gap
    const row = Array.from({ length: 13 }, (_, y) => ({ x: 12, y }))
    furnish(
      game.hall,
      row.filter(({ y }) => y !== 6)
    )
    expectClearRun(game)
  })

  it('goes in where no other boss stands or goes by', () => {
    const room = { x: 0, y: 0, w: 9, h: 9 }
    const his = { x: 7.5, y: 0.5 }
    const spots = [
      { x: 5, y: 8 },
      { x: 1, y: 8 },
    ] as const
    const axeWith = (place?: Point) => {
      const others = place ? [put('reviewer', 20, 0)] : []
      const game = start(spots, (cell) => !isIn(room, cell), ...others)
      const { hero, fight, boss, play, thing } = game
      hero.moveTo(his)
      if (place) Object.assign(found(fight.monsters[2], 'reviewer'), place)
      fight.stage.begin(boss, WHITE_AXE, true)
      play(2)
      return pointOf(found(thing('axe-'), 'axe'))
    }
    const axe = axeWith()
    const far = distance(his, axe)
    // Half way back to where he waits it would stand in his way
    for (const off of [far, 2 * far - 4.5])
      expect(distance(axeWith(along(his, towards(his, axe), off)), axe)).toBeGreaterThan(1)
  })

  it('paints its shadows where it lays them, in a passage too', () => {
    // Its first step may take him into the next cell
    for (let off = 0; off < 1; off += 0.1) {
      const { hall, fight, boss, play, thing } = start(SPOTS)
      hall.room.fill(-1)
      boss.x = 14 + off
      fight.stage.begin(boss, WHITE_AXE, true)
      play(2)
      const [floor, axe] = [found(thing('shade'), 'shade'), found(thing('axe-'), 'axe')]
      const { art } = floor
      if (!isPicture(art)) throw new Error('The floor is no picture')
      // The axe from the corner of the square that is painted
      let from = ORIGIN
      const translate = (x: number, y: number) => {
        from = { x, y }
      }
      const pen = penFor(document.createElement('canvas'), { translate })
      art.paint(new Px(1, 1, pen), pen, () => pen)
      const half = art.width / (4 * HALF_W)
      expect(axe.x - floor.x).toBeCloseTo(from.x - half)
      expect(axe.y - floor.y).toBeCloseTo(from.y - half)
    }
  })

  it('spares him behind a knight, and not between him and the axe', () => {
    const lostAt = (far: number) => {
      const { fight, boss, hero, play, thing, lost } = start(SPOTS)
      fight.stage.begin(boss, WHITE_AXE, true)
      while (boss.actor) {
        play(STEP)
        const axe = thing('axe-')
        if (axe) hero.moveTo(along(axe, towards(axe, boss), far))
      }
      return lost()
    }
    expect(lostAt(2.5)).toBe(0)
    expect(lostAt(0.8)).toBeGreaterThan(0)
  })

  it('strikes nobody once its boss is dead', () => {
    for (let late = STEP; late < 0.2; late += STEP) {
      const { fight, boss, play, thing, lost } = start(SPOTS)
      fight.stage.begin(boss, WHITE_AXE, true)
      // Full black from the blow on
      while (thing('shade')?.alpha !== 1) play(STEP)
      play(late)
      const before = lost()
      boss.enter('dead')
      play(1)
      expect(lost()).toBe(before)
    }
  })
})

describe('opinion between', () => {
  it('has the one behind a long wall come round it', () => {
    const isRock = ({ x, y }: Point) => y === 8 && x > 3 && x < 17
    const { fight, boss, other, play } = start([SPOTS[0], { x: 10, y: 9 }], isRock)
    const from = pointOf(other)
    fight.stage.begin(boss, BETWEEN)
    expect(other.actor).toBeDefined()
    play(1)
    expect(distance(from, other)).toBeGreaterThan(2)
  })

  it('strikes through no wall', () => {
    const blow: Attack = {
      name: 'between',
      run: (act) => {
        const place = { home: 0, spot: undefined, deed: undefined, landedAt: Infinity }
        return cleave(act, { body: act.boss, ...place }, { hold: 0.4, stuck: 0.7, trace: 1 })
      },
    }
    const lostWith = (isRock?: (cell: Point) => boolean) => {
      const { fight, boss, play, lost } = start([{ x: 12, y: 6 }, SPOTS[1]], isRock)
      fight.stage.begin(boss, blow)
      play(3)
      return lost()
    }
    expect(lostWith()).toBeGreaterThan(0)
    expect(lostWith(({ x }) => x === 11)).toBe(0)
  })

  // Row by row: h is he, a and b the two of them, # rock
  it.each(['hba./....', 'h..ab', '..h./a.../b.../..#.', '.ab/h#.'])(
    'strikes in a room as small as %s, neither in the other nor stepping to and fro',
    (map) => {
      const rows = map.split('/')
      const placeOf = (mark: string) => {
        const y = rows.findIndex((row) => row.includes(mark))
        return { x: rows[y]?.indexOf(mark) ?? 0, y }
      }
      const isRock = ({ x, y }: Point) => (rows[y]?.[x] ?? '#') === '#'
      const { hero, fight, boss, other, play, lost } = start([placeOf('a'), placeOf('b')], isRock)
      hero.moveTo(centreOf(placeOf('h')))
      let back = 0
      let went = [ORIGIN, ORIGIN]
      for (let time = 0; time < 6; time += STEP) {
        if (!boss.actor) fight.stage.begin(boss, BETWEEN)
        const was = fight.monsters.map(pointOf)
        play(STEP)
        expect(distance(boss, other)).toBeGreaterThan(0.35)
        const gone = fight.monsters.map((one, i) => offset(was[i] ?? one, one))
        back += gone.filter((way, i) => farAlong(ORIGIN, way, went[i] ?? way) < 0).length
        went = gone
      }
      expect(back).toBeLessThan(5)
      expect(lost()).toBeGreaterThan(0)
    }
  )

  it('has them walk beside one who walks, not stop at every other step or still moment', () => {
    const game = start(SPOTS)
    const { hero, fight, boss } = game
    // Along the wall, slower than they go
    hero.moveTo({ x: 0.5, y: 12.5 })
    let changes = 0
    let was = [false, false]
    for (let time = 0; time < 8; time += STEP) {
      if (!boss.actor) fight.stage.begin(boss, BETWEEN)
      for (const step of [STEP, STEP / 10000]) {
        playFor(step, game, { step, move: (dt) => hero.update(dt, stepAt(EIGHTH)) })
        const now = fight.monsters.map(({ actor }) => actor?.picture?.[0] === 'walk')
        changes += now.filter((isWalking, i) => isWalking !== was[i]).length
        was = now
      }
    }
    expect(changes).toBeLessThan(20)
  })
})

describe('opinion closing', () => {
  it.each([0.05, 1 / 144])('gets both round what is in their way by steps of %f s', (step) => {
    const game = start([
      { x: 12, y: 8 },
      { x: 13, y: 9 },
    ])
    const { hall, fight, boss, other, thing } = game
    furnish(hall, [
      { x: 12, y: 7 },
      { x: 10, y: 9 },
    ])
    fight.stage.begin(boss, CLOSING, true)
    while (!thing('glint-')) playFor(step, game, { step })
    expect([boss, other].every(({ actor }) => actor?.picture)).toBe(true)
  })

  it('has neither of them stand in a hero who is in a corner', () => {
    const { hero, fight, boss, other, play, thing } = start([
      { x: 5, y: 6 },
      { x: 5, y: 8 },
    ])
    hero.moveTo({ x: 0.5, y: 12.5 })
    fight.stage.begin(boss, CLOSING, true)
    while (!thing('glint-')) play(STEP)
    for (const one of [boss, other]) expect(distance(one, hero)).toBeGreaterThan(0.6)
  })

  it('leaves the one who does not get there out upright', () => {
    const { fight, boss, other, play } = start(SPOTS)
    const from = pointOf(boss)
    fight.stage.begin(boss, CLOSING, true)
    const turnAfter = (seconds: number) => {
      for (let time = 0; time < seconds; time += STEP) {
        play(STEP)
        Object.assign(boss, from)
      }
      return boss.actor?.turn
    }
    expect(turnAfter(1)).not.toBe(0)
    expect(turnAfter(1.3)).toBe(0)
    expect(other.actor).toBeDefined()
  })
})

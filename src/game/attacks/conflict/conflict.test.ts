import { describe, expect, it } from 'vitest'
import {
  keyOf,
  lay,
  leaveRoom,
  playFor,
  put,
  show,
  startBosses,
  STEP,
  thingsOf,
} from '../../../__tests__/fight'
import { found } from '../../../__tests__/found'
import { along, cellsTo, distance, type Point } from '../../iso'
import type { Attack } from '../../rules/act'
import type { Thing } from '../../rules/things'
import { canStand } from '../../world/grid'
import { indexAt, WATER, type LevelObject } from '../../world/level'
import { spray } from '../debris'
import { COMBO } from './combo'
import { FOOTWORK } from './footwork'
import { CHOP } from './weapons'
import { WHIRL } from './whirl'

// Him in the hall beside the hero, who stands at 10.5 and 6.5, and water where that says so
function start(x: number, isWet: (cell: Point) => boolean = () => false) {
  const game = startBosses(put('conflict', x, 6))
  lay(game.hall, WATER, isWet)
  return game
}
type Game = ReturnType<typeof start>

// All that comes out of the floor while he does that
function brokenBy({ fight, boss, play }: Game, attack: Attack, isIt: (thing: Thing) => boolean) {
  fight.stage.begin(boss, attack, attack === WHIRL)
  const broken = new Set<Thing>()
  while (boss.actor) {
    play(STEP)
    for (const thing of fight.stage.things) if (isIt(thing)) broken.add(thing)
  }
  return [...broken]
}
const isHeaved = (thing: Thing) => keyOf(thing).includes('/shard-') && thing.layer === 'body'
const isLight = ({ art }: Thing) => art === 'glowGold'

describe('conflict', () => {
  it('heaves the ground up beside water, and not out of it', () => {
    // A bank right behind the hero, and a way three cells wide that ends there
    const leapt = start(14, ({ x }) => x < 10)
    const whirled = start(7, ({ x, y }) => y < 5 || y > 7 || x > 11)
    for (const [game, attack] of [
      [leapt, FOOTWORK],
      [whirled, WHIRL],
    ] as const) {
      const isOnFloor = (thing: Thing) => canStand(game.fight.walk, thing, 0)
      const isOut = (thing: Thing) => isHeaved(thing) || isLight(thing)
      const things = brokenBy(game, attack, isOut).map(isOnFloor)
      expect(things.length).toBeGreaterThan(0)
      expect(things).not.toContain(false)
    }
  })

  it.each([
    ['flag', 'stone'],
    ['grass', 'soil'],
    ['plank', 'wood'],
  ])('heaves up out of a floor of %s what that is made of', (floor, ground) => {
    const game = start(14)
    game.hall.floor.fill(floor)
    const keys = brokenBy(game, FOOTWORK, isHeaved).map(keyOf)
    expect(keys.length).toBeGreaterThan(0)
    for (const key of keys) expect(key).toContain(`/shard-${ground}-`)
  })

  it('scores no floor with a pool in the way of the sword', () => {
    const scoresWith = (isWet: (cell: Point) => boolean) => {
      const { hero, fight, boss, play } = start(7, isWet)
      Object.assign(boss, { x: 7.68, y: 6.57 })
      hero.moveTo({ x: 9.68, y: 6.57 })
      fight.stage.begin(boss, WHIRL, true)
      play(1.2)
      return thingsOf(fight, 'gouge-').length
    }
    expect(scoresWith(() => false)).toBe(1)
    expect(scoresWith(({ x, y }) => x === 9 && y === 7)).toBe(0)
  })

  it('mows reeds down, but none in the water, where one could walk then', () => {
    const { hall, fight, boss, play } = start(7, ({ x, y }) => x === 9 && y === 4)
    const reeds: LevelObject[] = [
      { kind: 'reeds', x: 9, y: 8 },
      { kind: 'reeds', x: 9, y: 4 },
    ]
    hall.objects.push(...reeds)
    hall.blocked[indexAt(hall, 9, 8)] = 1
    fight.stage.begin(boss, WHIRL, true)
    while (boss.actor) play(STEP)
    expect(reeds.map(({ hidden }) => hidden)).toEqual([true, undefined])
  })

  it('throws up half as many crumbs of soil as sparks off stone, though a few in each step', () => {
    const { hall, fight, boss } = start(14)
    fight.stage.begin(boss, WHIRL, true)
    const { act } = found(boss.actor, 'actor')
    for (const [floor, each] of [
      ['flag', 3],
      ['grass', 1.5],
    ] as const) {
      hall.floor.fill(floor)
      show.burst.mockClear()
      for (let i = 0; i < 2000; i++) spray(act, boss, 3, [30, 120], 40, 3)
      const thrown = show.burst.mock.calls.reduce((sum, [{ count }]) => sum + (count as number), 0)
      expect(thrown / 2000).toBeCloseTo(each, 1)
    }
  })

  it('leaps no further than there is floor at one who has run off round a pond', () => {
    const game = start(14, ({ x }) => x > 7 && x < 13)
    const { hero, fight } = game
    hero.moveTo({ x: 6.5, y: 6.5 })
    const [struck] = brokenBy(game, FOOTWORK, isLight)
    expect(struck && canStand(fight.walk, struck, 0)).toBe(true)
  })

  it('brings the axe down where the floor splits, on one in a corner too', () => {
    const { hero, fight, boss, play, lost } = start(3)
    Object.assign(boss, { x: 3, y: 3 })
    hero.moveTo({ x: 0.6, y: 0.6 })
    fight.stage.begin(boss, FOOTWORK)
    let light: Thing | undefined
    while (boss.actor && !light) {
      play(STEP)
      light = fight.stage.things.find(isLight)
    }
    const axe = along(boss, cellsTo(boss.actor?.facing ?? 0, CHOP.end), 0.9)
    expect(light && distance(light, axe)).toBeLessThan(0.3)
    expect(lost()).toBeGreaterThan(0)
  })

  it('chops one who stands still from his other side where there is no room on this one', () => {
    const { run, fight, boss, play } = start(8, ({ x, y }) => x === 9 && y === 7)
    fight.stage.begin(boss, COMBO)
    play(1.7)
    const { health } = run
    play(0.1)
    expect(run.health).toBeLessThan(health)
  })

  it.each([1 / 60, STEP, 0.04, 0.05])(
    'leaps on one who walks straight on, by steps of %f s',
    (step) => {
      const game = start(13)
      const { hero, fight, boss, lost } = game
      fight.stage.begin(boss, FOOTWORK)
      playFor(1.5, game, { step, move: (dt) => hero.update(dt, { x: 0, y: 1 }) })
      expect(lost()).toBeGreaterThan(0)
    }
  )

  it('paints no picture of the axe coming down that it does not show', () => {
    const { fight, boss, play } = start(14)
    const isSweep = (key: string) => key.includes('/chop-')
    const [asked, shown] = [new Set<string>(), new Set<string>()]
    fight.stage.begin(boss, FOOTWORK)
    while (boss.actor) {
      play(STEP)
      for (const key of fight.stage.awaited.keys()) if (isSweep(key)) asked.add(key)
      for (const key of fight.stage.things.map(keyOf)) if (isSweep(key)) shown.add(key)
    }
    expect(shown.size).toBeGreaterThan(0)
    expect(asked).toEqual(shown)
  })

  it('is stopped by a doorway only in the room the hero is in too', () => {
    // How far he runs past one who steps aside, while the hall is a room so many cells wide and then a corridor
    const endOf = (x: number, wide: number) => {
      const { hall, fight, hero, boss, play } = start(x)
      hall.entrance.w = wide
      leaveRoom(hall, (cell) => cell.x >= wide)
      fight.stage.begin(boss, WHIRL, true)
      play(1.1)
      hero.moveTo({ x: hero.x, y: 1.5 })
      while (boss.actor) play(STEP)
      return boss.x
    }
    // Both in it, then the hero gone from it, then the orc not in it yet
    expect(endOf(7, 11)).toBeCloseTo(11)
    expect(endOf(7, 10)).toBeGreaterThan(12)
    expect(endOf(15, 13)).toBeLessThan(10)
  })
})

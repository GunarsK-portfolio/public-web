import { describe, expect, it } from 'vitest'
import { lay, leaveRoom, playFor, put, show, startBosses, STEP } from '../../../__tests__/fight'
import { found } from '../../../__tests__/found'
import { distance, EIGHTH, pointOf, stepAt, type Point } from '../../iso'
import type { Attack } from '../../rules/act'
import { isPicture } from '../../rules/things'
import { canStand } from '../../world/grid'
import { cellIndexAt } from '../../world/level'
import { throwChips } from './bites'
import { EXECUTION } from './execution'
import { MACE_BLOW } from './mace'
import { RANK } from './rank'

describe('reviewer', () => {
  it.each([EXECUTION, RANK].map((attack) => [attack.name, attack] as const))(
    'takes the gleam on his axe with him as he dies in %s',
    (_, attack) => {
      const { fight, boss, play } = startBosses(put('reviewer', 14, 6))
      const gleams = () =>
        fight.stage.things.filter(({ layer, glows }) => layer === 'spark' && glows)
      fight.stage.begin(boss, attack, true)
      while (!gleams().length) play(STEP)
      boss.enter('dead')
      play(STEP)
      expect(gleams()).toEqual([])
    }
  )
})

describe('reviewer axe', () => {
  it('throws no chips out of the wall it bites beside', () => {
    const { hall, fight, boss, play } = startBosses(put('reviewer', 12, 6))
    lay(hall, null, ({ y }) => y < 6)
    const bites: Attack = {
      name: 'axe',
      *run(act) {
        throwChips(act, { x: 10.5, y: 6.1 }, 60)
        yield
      },
    }
    fight.stage.begin(boss, bites)
    play(STEP)
    const { things } = fight.stage
    expect(things.length).toBeGreaterThan(0)
    expect(things.every((chip) => canStand(fight.walk, chip, 0))).toBe(true)
  })
})

describe('reviewer execution', () => {
  it('has him hold his axe up beside a pillar the hero walks past, with no leap out of it', () => {
    const { hall, fight, boss, play } = startBosses(put('reviewer', 14, 6))
    hall.blocked[cellIndexAt(hall, { x: 12, y: 4 })] = 1
    fight.stage.begin(boss, EXECUTION, true)
    // Until the room is dark
    play(0.6, stepAt(-EIGHTH))
    for (let time = 0; time < 1; time += STEP) {
      const was = pointOf(boss)
      play(STEP, stepAt(-EIGHTH))
      expect(distance(was, boss)).toBeLessThan(0.31)
    }
    expect(canStand(fight.walk, boss, 0)).toBe(true)
  })

  it('pushes no hero along who stands beside him', () => {
    for (const beside of [
      { x: 1.2, y: 0 },
      { x: 0, y: 1.2 },
    ]) {
      const { hero, fight, boss, play } = startBosses(put('reviewer', 14, 6))
      fight.stage.begin(boss, EXECUTION, true)
      play(0.6)
      const at = { x: boss.x + beside.x, y: boss.y + beside.y }
      hero.moveTo(at)
      play(STEP)
      expect(pointOf(hero)).toEqual(at)
    }
  })

  it('is begun only where the hero has room to step aside', () => {
    const { hall, fight, boss } = startBosses(put('reviewer', 14, 6))
    const isFor = () => EXECUTION.isFor?.(fight, boss)
    expect(isFor()).toBe(true)
    lay(hall, null, ({ y }) => y !== 6)
    expect(isFor()).toBe(false)
  })
})

describe('reviewer mace', () => {
  it('has him bleed after the still moment', () => {
    const step = 1 / 60
    const game = startBosses(put('reviewer', 12, 6))
    const { fight, boss } = game
    const flecks = () => show.burst.mock.calls.filter(([kind]) => typeof kind === 'object')
    fight.stage.begin(boss, MACE_BLOW)
    while (!show.freeze.mock.calls.length) playFor(step, game, { step })
    // Next to no time goes by in it
    for (let i = 0; i < 3; i++) fight.update(step / 10000)
    expect(flecks()).toEqual([])
    playFor(2 * step, game, { step })
    expect(flecks().length).toBeGreaterThan(0)
  })
})

describe('reviewer rank', () => {
  // He begins it six cells to the right of the hero, with a pillar there
  const begin = (pillar?: Point) => {
    const game = startBosses(put('reviewer', 16, 6))
    const { hall, fight, boss } = game
    if (pillar) hall.blocked[cellIndexAt(hall, pillar)] = 1
    fight.stage.begin(boss, RANK, true)
    return game
  }

  it('has him stride through nothing that stands in his way', () => {
    const strideWith = (pillar?: Point) => {
      const { fight, boss, play } = begin(pillar)
      return Array.from({ length: 10 }, () => {
        play(STEP)
        return { ...pointOf(boss), isFree: canStand(fight.walk, boss, 0) }
      })
    }
    const pillar = found(strideWith()[3], 'the middle of his way')
    expect(strideWith(pillar).every(({ isFree }) => isFree)).toBe(true)
  })

  it('is begun only by one who is in the room himself', () => {
    const { hall, fight, boss } = startBosses(put('reviewer', 16, 6))
    const isFor = () => RANK.isFor?.(fight, boss)
    expect(isFor()).toBe(true)
    leaveRoom(hall, ({ x }) => x > 14)
    expect(isFor()).toBe(false)
  })

  it('leaves no after-images of the dead for who wants less motion', () => {
    const echoesWith = (isStill: boolean) => {
      Object.assign(show, { isStill })
      const { fight, boss, play } = begin()
      let echoes = 0
      while (boss.actor) {
        play(STEP)
        for (const { art, life } of fight.stage.things)
          if (isPicture(art) && art.key.includes('/dead-') && life < Infinity) echoes++
      }
      return echoes
    }
    expect(echoesWith(true)).toBe(0)
    expect(echoesWith(false)).toBeGreaterThan(0)
  })
})

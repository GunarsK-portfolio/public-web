import { describe, expect, it, vi } from 'vitest'
import {
  keyOf,
  lay,
  playFor,
  put,
  remind,
  show,
  startBosses,
  STEP,
  thingsOf,
} from '../../../__tests__/fight'
import { penFor } from '../../../__tests__/pen'
import { along, depthAt, distance, wayOf } from '../../iso'
import type { Blow } from '../../rules/act'
import { isPicture, type Thing } from '../../rules/things'
import { cellIndexAt } from '../../world/level'
import { CLEFT } from './cleft'
import { FIRES } from './fires'
import { LATE_BLOW } from './late'
import { POINT } from './point'

describe('angel', () => {
  it.each([
    ['point, thrust', POINT],
    ['point, out of the air', POINT, { isThrust: true, times: 2 }],
    ['late, two cuts', LATE_BLOW],
    ['late, the late cut', LATE_BLOW, { pairs: 1, most: 1 }],
    ['fires', FIRES],
  ] as const)(
    'takes all that is on its weapon along as it falls: %s',
    (_, attack, memo: object | undefined = undefined) => {
      // What lies on the floor, its after-images and the flames it drew in or let go may stay
      const isOnIt = ({ art, isFlat }: Thing) =>
        !isFlat && (typeof art === 'string' || (isPicture(art) && !/\/(air|crest)/.test(art.key)))
      for (let at = STEP; at < 3; at += 0.1) {
        const game = startBosses(put('angel', 13, 6))
        const { fight, boss, play } = game
        if (memo) remind(game, attack as Blow, memo)
        fight.stage.begin(boss, attack, attack === FIRES)
        play(at)
        boss.enter('dead')
        play(STEP)
        expect(fight.stage.things.filter(isOnIt).map(keyOf)).toEqual([])
      }
    }
  )
})

describe('angel point', () => {
  it('draws off round him and not through him if there is another way', () => {
    const { hall, hero, fight, boss, play } = startBosses(put('angel', 11, 6))
    // Where a passage bends, with the wall at its back
    lay(hall, null, ({ x, y }) => x > 11 || y < 5 || (y > 7 && x < 9))
    fight.stage.begin(boss, POINT)
    for (let time = 0; time < 0.4; time += STEP) {
      play(STEP)
      expect(distance(boss, hero)).toBeGreaterThan(0.5)
    }
  })
})

describe('angel late blow', () => {
  it.each([1 / 144, STEP, 0.04, 0.05])('steps as far into a cut by steps of %f s', (step) => {
    const game = startBosses(put('angel', 12, 6))
    const { hero, fight, boss } = game
    // As near as it wants him, until its aim is set
    boss.x = 12.25
    fight.stage.begin(boss, LATE_BLOW)
    playFor(0.4, game, { step })
    hero.moveTo({ x: 9.5, y: 6.5 })
    playFor(0.25, game, { step })
    expect(boss.x).toBeCloseTo(12.1)
  })
})

describe('angel fires', () => {
  it('need both of them in the same room', () => {
    const { hall, hero, fight, boss } = startBosses(put('angel', 14, 6))
    expect(FIRES.isFor?.(fight, boss)).toBe(true)
    hall.room[cellIndexAt(hall, hero)] = -1
    expect(FIRES.isFor?.(fight, boss)).toBe(false)
    hall.room.fill(-1)
    expect(FIRES.isFor?.(fight, boss)).toBe(false)
  })

  it('burn him right before the angel, but not behind its wings, nor in the light once they are past', () => {
    // What it costs him who stands so many cells before it as it strikes, and soon after so many
    const costOf = (before: number, after: number) => {
      const { hero, fight, boss, play, lost } = startBosses(put('angel', 14, 6))
      const goTo = (far: number) => hero.moveTo(along(boss, wayOf(boss.direction), far))
      fight.stage.begin(boss, FIRES, true)
      play(1.9)
      goTo(before)
      play(0.5)
      goTo(after)
      play(4)
      return lost()
    }
    expect(costOf(0.7, 0.7)).toBeGreaterThan(0)
    expect(costOf(-1.4, 1.4)).toBe(0)
  })
})

describe('angel cleft', () => {
  it('goes through nothing that stands right before the angel', () => {
    const { hall, fight, boss, play, lost } = startBosses(put('angel', 12, 6))
    // A pillar between them
    lay(hall, null, ({ x, y }) => x === 11 && y === 6)
    fight.stage.begin(boss, CLEFT, true)
    play(6)
    expect(lost()).toBe(0)
  })

  it('has room for each lick of its fire on the picture', () => {
    const { fight, boss } = startBosses(put('angel', 14, 6))
    fight.stage.begin(boss, CLEFT, true)
    const flames = [...fight.stage.awaited.values()].filter(({ key }) => key.includes('/fire-'))
    const tops = flames.map(({ paint }) => {
      const fillRect = vi.fn()
      paint(
        {} as never,
        penFor(document.createElement('canvas'), { fillRect }),
        () => ({}) as never
      )
      return Math.min(...fillRect.mock.calls.map(([, y]) => y as number))
    })
    expect(tops.length).toBeGreaterThan(0)
    expect(Math.min(...tops)).toBeGreaterThanOrEqual(0)
  })

  it('leaves no after-image of its fire for who wants less motion', () => {
    const imagesWith = (isStill: boolean) => {
      Object.assign(show, { isStill })
      const { fight, boss, play } = startBosses(put('angel', 14, 6))
      fight.stage.begin(boss, CLEFT, true)
      let images = 0
      while (boss.actor) {
        play(STEP)
        for (const { art, fill } of fight.stage.things) if (isPicture(art) && fill) images++
      }
      return images
    }
    expect(imagesWith(true)).toBe(0)
    expect(imagesWith(false)).toBeGreaterThan(0)
  })

  it('burns before the wall at its end, which would cut its flames', () => {
    const { hero, fight, boss, play } = startBosses(put('angel', 3, 6))
    hero.moveTo({ x: 0.5, y: 6.5 })
    fight.stage.begin(boss, CLEFT, true)
    play(2)
    const flames = thingsOf(fight, 'fire-').filter(({ x }) => x < 1)
    expect(flames.length).toBeGreaterThan(0)
    for (const { x, y, z, layer } of flames) {
      const nextPiece = { x: -0.5, y: Math.floor(y) + 1.5 }
      expect(depthAt({ x, y }, layer) + z).toBeGreaterThan(depthAt(nextPiece, 'wall'))
    }
  })
})

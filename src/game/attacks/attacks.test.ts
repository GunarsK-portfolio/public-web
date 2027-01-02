import { beforeEach, describe, expect, it } from 'vitest'
import {
  ENDLESS,
  forgetCalls,
  playFor,
  put,
  remind,
  show,
  startBosses,
  STEP,
} from '../../__tests__/fight'
import { RECIPES, type BurstKind, type Recipe } from '../art/bursts'
import type { Picture } from '../art/pictures'
import { penOn, Px } from '../art/px'
import { MONSTER_SHEETS } from '../art/sheets'
import { stepAt } from '../iso'
import type { Attack, Blow } from '../rules/act'
import { isPicture } from '../rules/things'
import { createRandom } from '../world/rng'
import { canStand } from '../world/grid'
import { BOSS_KINDS, type BossKind } from '../world/bosses'
import { attacksOf, loadAttacks } from '.'

// The floors of the hall, by places whose ground is another
const FLOORS = { crypt: 'stone', forest: 'grass' } as const
// More than any attack takes, and than what one leaves on the floor stays
const LONGEST = 8
const STAYS = 12

interface Case {
  kind: BossKind
  attack: Attack
  isSpecial: boolean
  // How many of them there are
  bodies: number
  // What it remembers of its last uses, if not nothing
  memo?: object
}
// With this in mind they strike the other of their two ways
const OTHERWISE: Partial<Record<string, object>> = {
  hammer: { falls: 2 },
  claws: { light: 2 },
  scythes: { mows: 0 },
  point: { isThrust: true, times: 2 },
  late: { pairs: 1, most: 1 },
}

await Promise.all(BOSS_KINDS.map(loadAttacks))
const CASES: Case[] = BOSS_KINDS.flatMap((kind) => {
  const { blows = [], specials = [] } = attacksOf(kind) ?? {}
  // These fight in pairs, or alone once one of them has fallen
  const parties = kind === 'opinion' ? [1, 2] : [1]
  return parties.flatMap((bodies) => [
    ...blows.flatMap((attack) => {
      const one = { kind, attack, isSpecial: false, bodies }
      const memo = OTHERWISE[attack.name]
      return memo ? [one, { ...one, memo }] : [one]
    }),
    ...specials.map((attack) => ({ kind, attack, isSpecial: true, bodies })),
  ])
})
const nameOf = ({ kind, attack, bodies, memo }: Case) =>
  `${kind} ${attack.name}${bodies > 1 ? ', both' : ''}${memo ? ', its other way' : ''}`
const named = (cases: readonly Case[]) => cases.map((one) => [nameOf(one), one] as const)

beforeEach(() => void forgetCalls())

// It begins at once four cells from him, or as near as it opens, and does nothing else after it
function begin(
  { kind, attack, isSpecial, bodies, memo }: Case,
  seed = 1,
  setting: keyof typeof FLOORS = 'crypt'
) {
  const game = startBosses(...[put(kind, 14, 6), put(kind, 7, 6)].slice(0, bodies))
  const { run, hero, fight, hall, boss } = game
  Object.assign(hall, { setting, floor: hall.floor.map(() => FLOORS[setting]) })
  if (memo) remind(game, attack as Blow, memo)
  run.random = createRandom(seed)
  if ('reach' in attack) boss.x = Math.min(boss.x, hero.x + (attack as Blow).reach)
  fight.stage.begin(boss, attack, isSpecial)
  const isOn = () => fight.monsters.some(({ actor }) => actor)
  return { ...game, isOn }
}
type Game = ReturnType<typeof begin>

// How long it takes with him standing there
function lengthOf(one: Case) {
  const { isOn, play } = begin(one)
  let seconds = 0
  for (; isOn() && seconds < LONGEST; seconds += STEP) play(STEP)
  return seconds
}

function expectClean({ fight, hero }: Game) {
  const { stage } = fight
  expect(stage.things).toEqual([])
  expect(stage.lamps.size).toBe(0)
  expect(stage.jets.size).toBe(0)
  expect(stage.gusts.size).toBe(0)
  expect(stage.darkness).toBe(0)
  expect(stage.isLively).toBe(false)
  expect(hero).toMatchObject({ turn: 0, lift: 0, tint: undefined })
}

// A shove takes it out of a blow at once, or as it comes down
describe.each(named(CASES.filter(({ isSpecial }) => !isSpecial)))('%s', (_, one) => {
  it('is ended by a shove at any moment', () => {
    const length = lengthOf(one)
    for (let at = STEP; at < length; at += 0.1) {
      const { boss, play, isOn } = begin(one)
      play(at)
      if (!isOn()) break
      boss.daze(1)
      while (boss.actor) play(STEP)
      expect(boss.state).toBe('stunned')
    }
  })
})

describe.each(named(CASES))('%s', (_, one) => {
  it('hurts him who stands still', () => {
    const losses = [1, 2, 3, 4].map((seed) => {
      const { play, lost } = begin(one, seed)
      play(LONGEST)
      return lost()
    })
    expect(Math.max(...losses)).toBeGreaterThan(0)
  })

  it('leaves him a way out', () => {
    // Wherever he turns: some of them strike whoever only walks straight on
    const isUnhurt = (_: unknown, seed: number) => {
      const { play, isOn, lost } = begin(one)
      const random = createRandom(seed)
      while (isOn() && !lost()) {
        const way = random.chance(0.3) ? null : stepAt((random.int(0, 15) * Math.PI) / 8)
        for (let left = 0.4; isOn() && left > 0; left -= STEP) play(STEP, way)
      }
      return !lost()
    }
    expect(Array.from({ length: 60 }).some(isUnhurt)).toBe(true)
  })

  it('throws as many specks whatever a step takes', () => {
    // Those of each kind on their own, or a trail would be lost among the rest
    const thrownAt = (step: number) => {
      const thrown = new Map<string, number>()
      show.burst.mockClear()
      for (const seed of [1, 2, 3, 4]) playFor(LONGEST, begin(one, seed), { step })
      for (const [burst] of show.burst.mock.calls as [BurstKind | Recipe][]) {
        const { count, ...kind } = typeof burst === 'string' ? RECIPES[burst] : burst
        const key = JSON.stringify(kind)
        thrown.set(key, (thrown.get(key) ?? 0) + count)
      }
      return thrown
    }
    const [slow, fast] = [thrownAt(0.05), thrownAt(1 / 60)]
    // By the picture it would be a third; of a few, chance has too much say
    for (const [kind, count] of fast)
      if (count >= 50) expect(Math.abs((slow.get(kind) ?? 0) / count - 1), kind).toBeLessThan(0.4)
  })

  it('ends by itself, and nothing of it stays', () => {
    expect(lengthOf(one)).toBeLessThan(LONGEST)
    const game = begin(one)
    const { fight, play } = game
    play(LONGEST)
    for (const monster of fight.monsters) {
      expect([monster.state, monster.lift]).toEqual(['chasing', 0])
      expect(canStand(fight.walk, monster, Math.min(0.4, monster.radius))).toBe(true)
    }
    play(STAYS)
    expectClean(game)
  })

  it.each([
    ['its death', ({ boss }: Game) => boss.enter('dead')],
    ['his rising', ({ fight }: Game) => fight.revive()],
  ])('is cut off by %s at any moment', (_, cut) => {
    const length = lengthOf(one)
    for (let at = STEP; at < length; at += 0.2) {
      const game = begin(one)
      game.play(at)
      cut(game)
      game.play(0.5)
      expect(game.isOn()).toBe(false)
      const { stage } = game.fight
      expect(stage.things.filter(({ isFlat }) => !isFlat)).toEqual([])
      expect([stage.lamps, stage.jets, stage.gusts].map(({ size }) => size)).toEqual([0, 0, 0])
      expect(stage.darkness).toBe(0)
      game.play(STAYS)
      expectClean(game)
    }
  })

  it('goes on to its end when he falls, at any moment', () => {
    const length = lengthOf(one)
    for (let at = STEP; at < length; at += 0.2) {
      const game = begin(one)
      game.play(at)
      game.fight.hurt(2 * ENDLESS, 'sure')
      game.play(LONGEST)
      expect(game.isOn()).toBe(false)
      game.play(STAYS)
      expectClean(game)
    }
  })

  it('asks its sheet for no animation that is not in it', () => {
    const { fight, play, isOn } = begin(one)
    const asked = new Set<string>()
    while (isOn()) {
      play(STEP)
      for (const { actor } of fight.monsters) if (actor?.picture) asked.add(actor.picture[0])
    }
    const { anims } = MONSTER_SHEETS[one.kind].meta
    expect(Object.keys(anims)).toEqual(expect.arrayContaining([...asked]))
  })

  it.each(['crypt', 'forest'] as const)('paints pictures of its own names in the %s', (setting) => {
    const { fight, play, isOn } = begin(one, 1, setting)
    const painted = new Set<string>()
    const paint = ({ key, width, height, paint: draw, version }: Picture) => {
      const name = `${key} ${version ?? ''}`
      if (painted.has(name)) return
      painted.add(name)
      expect(key.startsWith(`${one.kind}/${one.attack.name}/`)).toBe(true)
      const px = new Px(width, height)
      draw(px, px.pen, () => penOn(1, 1))
    }
    const { stage } = fight
    while (isOn()) {
      play(STEP)
      const shown = stage.things.map(({ art }) => art).filter(isPicture)
      for (const picture of [...stage.awaited.values(), ...shown]) paint(picture)
      stage.awaited.clear()
    }
    expect(painted.size).toBeGreaterThan(0)
  })
})

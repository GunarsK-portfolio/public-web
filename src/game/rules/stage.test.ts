import { describe, expect, it, vi } from 'vitest'
import { found } from '../../__tests__/found'
import { ENDLESS, HALL, numbersOf, playFor, put, startFight } from '../../__tests__/fight'
import { frameOf } from '../art/sheets'
import { distance, mirrorOf, pointOf, type Point } from '../iso'
import { createRandom } from '../world/rng'
import type { MonsterKind } from '../world/level'
import type { Act, Attack, Attacks, Blow, Script, Special } from './act'
import type { Force } from './combat'
import { RULE_STEP as STEP } from './fight'
import { Moves } from './stage'

function* idle(seconds: number): Script {
  yield seconds
}
const blowOf = (name: string, run: Attack['run'], more?: Partial<Blow>): Blow => ({
  name,
  reach: 2,
  rest: 1,
  run,
  ...more,
})
const nothing = blowOf('nothing', () => idle(0), { reach: 0 })

// A hero who is hard to kill, and bosses with these attacks instead of their own, awake at once
function start(
  spots: ReturnType<typeof put>[],
  {
    blows = [nothing],
    specials = [],
    rows = HALL,
    ...more
  }: Partial<Attacks> & { rows?: string[] } = {}
) {
  const game = startFight('fighter', spots, { rows })
  const { run, fight } = game
  Object.assign(run, { health: ENDLESS, random: createRandom(1) })
  for (const monster of fight.monsters) {
    monster.moves = new Moves({ blows, specials, ...more }, run.random)
    monster.rest = 0
    monster.enter('chasing')
  }
  const play = (seconds: number) => playFor(seconds, game)
  return { ...game, stage: fight.stage, boss: found(fight.monsters[0], 'boss'), play }
}
const near = (kind: MonsterKind = 'conflict') => [put(kind, 12, 6)]

describe('an ordinary blow', () => {
  it('begins from its own reach, and the next one so long after its end', () => {
    const begun: number[] = []
    const blow = blowOf(
      'far',
      function* (act) {
        begun.push(act.fight.run.time)
        yield 2
      },
      { reach: 5, rest: 0.5 }
    )
    const { play, boss, hero } = start([put('conflict', 18, 6)], { blows: [blow] })
    while (!begun.length) play(STEP)
    expect(distance(boss, hero)).toBeGreaterThan(4.8)
    play(3)
    expect((begun[1] ?? 0) - (begun[0] ?? 0)).toBeCloseTo(2.5, 0)
  })

  it('begins over no furniture, but where it has come round that', () => {
    const begun: Point[] = []
    const blow = blowOf('step', ({ boss }) => (begun.push(pointOf(boss)), idle(0.5)), { reach: 3 })
    // A row of it right beside him
    const rows = HALL.map((row, y) =>
      y > 3 && y < 9 ? `${row.slice(0, 12)}o${row.slice(13)}` : row
    )
    const { play, hero } = start([put('conflict', 13, 6)], { blows: [blow], rows })
    play(8)
    expect(begun.length).toBeGreaterThan(0)
    const isBeyond = ({ x, y }: Point) => x > 12 && y > 4 && y < 9
    expect(begun.some(isBeyond)).toBe(false)
    expect(hero.x).toBe(10.5)
  })

  it('ends a swoop', () => {
    const begun: number[] = []
    const cut = blowOf('cut', ({ boss, hero }) => (begun.push(distance(boss, hero)), idle(0.5)))
    const { play, boss } = start([put('angel', 19, 6)], { blows: [cut] })
    while (boss.act !== 'swoop') play(STEP)
    expect(begun).toEqual([])
    play(0.8)
    expect(begun).toHaveLength(1)
    expect(begun[0]).toBeLessThan(2.3)
  })

  it('is one of its own at random, the same one twice running at most', () => {
    const drawn: string[] = []
    const blows = ['one', 'two'].map((name) =>
      blowOf(name, () => (drawn.push(name), idle(0)), { rest: 0 })
    )
    start(near(), { blows }).play(20)
    expect(drawn.length).toBeGreaterThan(50)
    expect(drawn.join(' ')).toMatch(/one one|two two/)
    expect(drawn.join(' ')).not.toMatch(/one one one|two two two/)
  })

  it('ends as he shoves it, and in the air once it has landed', () => {
    const landed = vi.fn()
    const leap = blowOf('leap', function* ({ boss }) {
      yield 0.5
      boss.lift = 30
      yield 1
      boss.lift = 0
      landed()
      yield 5
    })
    const { play, boss } = start(near(), { blows: [leap] })
    play(0.3)
    boss.daze(1)
    expect(boss.state).toBe('stunned')
    play(5)
    expect(landed).toHaveBeenCalledTimes(1)

    const second = start(near(), { blows: [leap] })
    second.play(1)
    second.boss.daze(1)
    expect(second.boss.state).toBe('acting')
    second.play(0.7)
    expect(second.boss).toMatchObject({ state: 'stunned', lift: 0 })
  })

  it('that turned its picture round leaves it looking the way that did', () => {
    const turned = blowOf('turned', function* ({ boss }) {
      boss.facing = 8 + 3
      yield ENDLESS
    })
    const { play, boss } = start(near(), { blows: [turned] })
    play(0.3)
    boss.daze(1)
    expect(boss.direction).toBe(mirrorOf(3))
  })

  it('that is cut off in the air lets it fall', () => {
    const leap = blowOf('leap', function* ({ boss }) {
      boss.lift = 40
      yield 5
    })
    const { play, boss } = start(near(), { blows: [leap] })
    play(0.2)
    boss.enter('dead')
    expect(boss.lift).toBe(40)
    play(0.3)
    expect(boss.lift).toBe(0)
  })

  it('that shows it half down has its fall go on from there', () => {
    const bow = blowOf('bow', function* ({ boss }) {
      boss.poseAt('die', 2)
      yield 5
    })
    const { play, boss } = start(near(), { blows: [bow] })
    play(0.2)
    const shown = boss.actor?.frame
    boss.enter('dead')
    expect(frameOf(boss.kind, 'die', boss.direction, boss.time)).toBe(shown)
  })
})

describe('a special', () => {
  const begun = vi.fn<(at: number, name: string) => void>()
  const special = (name: string, seconds = 2, isFor?: Special['isFor']): Special => ({
    name,
    run: function* (act) {
      begun(act.fight.run.time, name)
      yield seconds
    },
    ...(isFor && { isFor }),
  })

  it.each([
    ['eight to eleven', {}, [7.9, 11.3]],
    ['as many as its attacks name', { every: [5.5, 7.5] }, [5.4, 7.8]],
  ] as const)(
    'comes two seconds after it wakes, and again %s after its end',
    (_, more, [least, most]) => {
      const specials = [special('one'), special('two')]
      const { run, play } = start(near(), { specials, ...more })
      const woken = run.time
      play(60)
      const times = begun.mock.calls.map(([at]) => at - woken)
      expect(times[0]).toBeCloseTo(2, 0)
      const waits = times.slice(1).map((at, i) => at - (times[i] ?? 0) - 2)
      expect(waits.length).toBeGreaterThan(3)
      expect(Math.min(...waits)).toBeGreaterThan(least)
      expect(Math.max(...waits)).toBeLessThan(most)
    }
  )

  it('waits for one that fits, for him to be near, and for all others to have ended', () => {
    start(near(), { specials: [special('never', 2, () => false)] }).play(5)
    const far = start([put('conflict', 20, 0)], { specials: [special('far')] })
    // It stays where it is
    vi.spyOn(far.boss, 'stepTo').mockReturnValue(false)
    far.play(5)
    expect(begun).not.toHaveBeenCalled()

    const both = [put('opinion', 12, 6), put('opinion', 8, 6)]
    const { play } = start(both, { specials: [special('long', 20)] })
    play(18)
    expect(begun).toHaveBeenCalledTimes(1)
  })

  it('is the same one again and again while no other can be used', () => {
    const specials = [special('open', 1), special('shut', 1, () => false)]
    start(near(), { specials }).play(60)
    expect(begun.mock.calls.length).toBeGreaterThan(4)
  })

  it('has the others wait four cells away, and strike again after it', () => {
    const struck: { at: number; isTaken: boolean }[] = []
    const cut = blowOf('cut', function* ({ fight }) {
      struck.push({ at: fight.run.time, isTaken: fight.stage.isTaken })
      yield 0.2
    })
    const party = [put('reviewer', 12, 6), put('opinion', 8, 6), put('opinion', 10, 9)]
    const { fight, stage, hero, play } = start(party, {
      blows: [cut],
      specials: [special('long', 6)],
    })
    while (!stage.isTaken) play(STEP)
    play(4)
    const others = fight.monsters.filter(({ state }) => state !== 'acting')
    expect(others).toHaveLength(2)
    for (const other of others) {
      expect(distance(other, hero)).toBeGreaterThan(3.9)
      expect(distance(other, hero)).toBeLessThan(5.2)
    }
    play(5)
    expect(struck.some(({ isTaken }) => isTaken)).toBe(false)
    const [began = Infinity] = begun.mock.calls[0] ?? []
    expect(struck.some(({ at }) => at > began + 6)).toBe(true)
  })

  it('begins not over him once he has fallen', () => {
    const { run, stage, hero, play } = start(near(), { specials: [special('late')] })
    play(1.8)
    run.health = 0
    hero.fall()
    play(1)
    expect(begun).not.toHaveBeenCalled()
    expect(stage.isTaken).toBe(false)
  })

  it('goes to one of the same kind at once where no other can have it', () => {
    const party = [put('reviewer', 12, 6), put('opinion', 6, 6)]
    const { fight, stage, play } = start(party, { specials: [special('one', 1)] })
    // Out of his sight for good
    const reviewer = found(fight.monsters[0], 'reviewer')
    vi.spyOn(fight, 'isSeen').mockImplementation((point) => point !== reviewer)
    play(30)
    const times = begun.mock.calls.map(([at]) => at)
    expect(times.length).toBeGreaterThan(2)
    expect(Math.max(...times.slice(1).map((at, i) => at - (times[i] ?? 0)))).toBeLessThan(12.3)
    expect(stage.isTaken).toBe(false)
  })

  it('holds back none of several where nobody can have it', () => {
    const struck: number[] = []
    const cut = blowOf('cut', ({ fight }) => (struck.push(fight.run.time), idle(0.2)), {
      rest: 0.1,
    })
    const party = [put('reviewer', 12, 6), put('opinion', 8, 6)]
    start(party, { blows: [cut], specials: [special('never', 1, () => false)] }).play(10)
    const waits = struck.slice(1).map((at, i) => at - (struck[i] ?? 0))
    expect(Math.max(...waits)).toBeLessThan(1)
  })

  it('waits for the end of a swoop, which strikes no blow then', () => {
    const struck: number[] = []
    const cut = blowOf('cut', ({ fight }) => (struck.push(fight.run.time), idle(0.2)))
    const party = [put('angel', 19, 6), put('reviewer', 7, 6)]
    const { run, fight, stage, play } = start(party, { blows: [cut], specials: [special('one')] })
    const [angel, reviewer] = fight.monsters
    // It keeps to itself, so that all blows are the angel's
    if (reviewer) reviewer.rest = Infinity
    while (angel?.act !== 'swoop') play(STEP)
    Object.assign(stage, { specialIn: 0.2 })
    while (!begun.mock.calls.length) play(STEP)
    expect(run.time).toBeGreaterThan(0.2)
    expect(struck).toEqual([])
  })

  it('begins among several once all have ended their blows, and before any begins another', () => {
    const states: string[][] = []
    const watched: Special = {
      name: 'watched',
      run: function* ({ fight }) {
        states.push(fight.monsters.map(({ state }) => state))
        yield 1
      },
    }
    const long = blowOf('long', () => idle(3), { reach: 9, rest: 0.1 })
    const party = [put('reviewer', 12, 6), put('opinion', 6, 6), put('opinion', 10, 9)]
    start(party, { blows: [long], specials: [watched] }).play(40)
    expect(states.length).toBeGreaterThan(2)
    for (const at of states) expect(at.filter((state) => state === 'acting')).toHaveLength(1)
  })

  it('goes to the weakest first and then to the kinds by turns, however near one of them stands', () => {
    const party = [put('reviewer', 12, 6), put('opinion', 6, 6)]
    const { stage, play } = start(party, { specials: [special('one', 1)] })
    const kinds: string[] = []
    const beginNext = stage.begin.bind(stage)
    vi.spyOn(stage, 'begin').mockImplementation((monster, attack, isSpecial) => {
      if (isSpecial) kinds.push(monster.kind)
      beginNext(monster, attack, isSpecial)
    })
    play(60)
    expect(kinds.length).toBeGreaterThan(4)
    expect(kinds[0]).toBe('opinion')
    expect(kinds.every((kind, i) => kind !== kinds[i + 1])).toBe(true)
  })

  it('is not ended by a shove, which only wounds', () => {
    const { fight, boss, play, hero } = start(near(), { specials: [special('one', 20)] })
    play(3)
    const { health, x } = boss
    hero.moveTo({ x: boss.x - 1, y: boss.y })
    fight.use('shove', boss)
    play(1)
    expect(boss).toMatchObject({ state: 'acting', x })
    expect(boss.health).toBeLessThan(health)
  })
})

describe('what a script may do', () => {
  // Has one do that at once, and gives the act back
  function acting(run: (act: Act) => Script, kind: MonsterKind = 'conflict') {
    const game = start(near(kind))
    let act: Act | undefined
    game.stage.begin(game.boss, {
      name: 'test',
      run: (given) => {
        act = given
        return run(given)
      },
    })
    return { ...game, act: found(act, 'act') }
  }

  it('harm as he is armoured and shielded, or past both', () => {
    const throughOf = (force: Force) => {
      const { act, run } = acting(() => idle(ENDLESS))
      run.until.shield = Infinity
      return Array.from({ length: 200 }, () => act.harm(0.1, force)).filter(Boolean).length
    }
    // A fighter's armour stops four in ten, and Shield half of the rest
    expect(throughOf('light')).toBeGreaterThan(40)
    expect(throughOf('light')).toBeLessThan(75)
    expect(throughOf('heavy')).toBeGreaterThan(80)
    expect(throughOf('heavy')).toBeLessThan(120)
    expect(throughOf('sure')).toBe(200)
  })

  it('harm in shares of its common blow, more as it grows, and by one name only every so often', () => {
    const { act, boss, play } = acting(() => idle(ENDLESS), 'creep')
    const common = (boss.rules.damage[0] + boss.rules.damage[1]) / 2
    act.harm(10, 'sure')
    act.harm(10, 'sure')
    const [first = 0, second = 0] = numbersOf('taken')
    for (const taken of [first, second]) expect(taken / common / 10).toBeCloseTo(1, 0)
    expect([1, 2, 3].map(() => act.harm(1, 'sure', 'cut'))).toEqual([true, false, false])
    play(0.7)
    expect(act.harm(1, 'sure', 'cut')).toBe(true)
    play(60)
    act.harm(10, 'sure')
    expect(numbersOf('taken').at(-1)).toBeGreaterThan(first * 1.4)
  })

  it('wait, go on beside itself and share a time out, in steps of any length', () => {
    const told: string[] = []
    const { play, act } = acting(function* (act) {
      act.later(0.5, () => told.push('later'))
      const shares: number[] = []
      yield* act.phase(0.3, (share) => shares.push(share))
      told.push(`phase ${shares.at(-1)}`)
      const at = { x: 0 }
      yield* act.tween(at, { x: 4 }, 0.1)
      told.push(`tween ${at.x}`)
      yield 0.3
      told.push('end')
    })
    play(1)
    expect(told).toEqual(['phase 1', 'tween 4', 'later', 'end'])
    expect(act.isDone).toBe(true)
  })

  it('last as long in ten short parts as in one, however long the steps', () => {
    const ends = [1 / 144, 1 / 60, 1 / 30, 0.05].map((step) => {
      const game = start(near())
      let end = 0
      game.stage.begin(game.boss, {
        name: 'parts',
        run: function* (act) {
          for (let i = 0; i < 5; i++) {
            yield* act.phase(0.07)
            yield 0.03
          }
          end = act.time
        },
      })
      playFor(1, game, { step })
      return end
    })
    for (const end of ends) {
      expect(end).toBeGreaterThan(0.499)
      expect(end).toBeLessThan(0.551)
    }
  })

  it('take it out of his reach, and have it turn nothing back', () => {
    const { fight, boss, act, hero, play } = acting(() => idle(ENDLESS), 'reviewer')
    act.boss.isOutOfReach = true
    expect(fight.seen).toEqual([])
    const { health } = boss
    hero.face(boss)
    fight.use('cleave')
    play(1)
    expect(boss.health).toBe(health)

    Object.assign(act.boss, { isOutOfReach: false, isOpen: true })
    expect([1, 2, 3, 4, 5, 6].some(() => boss.turnsBack())).toBe(false)
  })

  it('take another of its kind along, which goes back to its own ways when one of them falls', () => {
    const { fight, stage, play, boss } = start([put('opinion', 12, 6), put('opinion', 8, 6)])
    const [, other] = fight.monsters
    const partnerOf = vi.fn()
    const together: Attack = {
      name: 'together',
      run: function* (act) {
        partnerOf(act.takePartner()?.monster)
        yield ENDLESS
      },
    }
    stage.begin(boss, together)
    expect(partnerOf).toHaveBeenCalledWith(other)
    play(0.1)
    expect(other?.state).toBe('acting')
    boss.enter('dead')
    expect(other).toMatchObject({ state: 'chasing', actor: undefined })
  })

  it('keep something from one use to the next, for all that took part in it', () => {
    const { fight, stage, boss, play } = start([put('opinion', 12, 6), put('opinion', 8, 6)])
    const memos: object[] = []
    const together: Attack = {
      name: 'together',
      run: (act) => {
        // The first time alone
        if (memos.length) act.takePartner()
        memos.push(act.memo(() => ({ use: memos.length })))
        return idle(0)
      },
    }
    const other = found(fight.monsters[1], 'other')
    for (const one of [other, boss, other]) {
      stage.begin(one, together)
      play(0.1)
    }
    expect(memos).toEqual([{ use: 0 }, { use: 1 }, { use: 1 }])
  })

  it('leave the room dark at their end for one that took its light meanwhile', () => {
    const { stage, boss, play } = start([put('opinion', 12, 6), put('opinion', 8, 6)])
    const dim = (seconds: number): Attack => ({
      name: 'dim',
      run: function* (act) {
        act.dark(0.8, 0.1)
        // One of its own goes on beside it
        act.later(seconds, () => {})
        yield 0.1
      },
    })
    stage.begin(boss, dim(1))
    play(0.5)
    stage.begin(boss, dim(2))
    play(1)
    expect(stage.darkness).toBeCloseTo(0.8)
    play(2)
    expect(stage.darkness).toBe(0)
  })

  it('put a double in its place and more into its hands, which go in the step in which it falls', () => {
    const { act, stage, boss, play } = acting(function* (act) {
      act.putDouble(act.boss)
      act.put('glow', { holder: act.boss.monster })
      act.put('speck')
      yield ENDLESS
    })
    expect(stage.things).toHaveLength(3)
    boss.enter('dead')
    play(STEP)
    expect(stage.things.map(({ art }) => art)).toEqual(['speck'])
    expect(act.isOver).toBe(true)
  })

  it('put a flame out and dim the room, until the special is over', () => {
    const { hall, fight, stage, boss, play } = start(near())
    const torch = { kind: 'torch', x: 10, y: 0, wall: 'left' } as never
    hall.objects.push(torch)
    stage.begin(
      boss,
      {
        name: 'dark',
        run: function* (act) {
          act.dark(0.8, 0.1)
          for (const { object } of act.flames) act.gust(object, { burns: 0, lean: 0 })
          yield 1
        },
      },
      true
    )
    play(0.5)
    expect(stage.darkness).toBeCloseTo(0.8)
    expect(torch).toMatchObject({ isOut: true })
    expect(fight.show.change).toHaveBeenCalledTimes(1)
    play(1)
    expect(stage.darkness).toBe(0)
    expect(torch).toMatchObject({ isOut: false })
  })
})

import { describe, expect, it, vi } from 'vitest'
import { found } from '../../__tests__/found'
import {
  burstsOf,
  dummyOf,
  HALL,
  HERO,
  lostBy,
  numbersOf,
  playFor,
  put,
  show,
  startFight,
  strike,
} from '../../__tests__/fight'
import { along, distance, pointOf, towards, type Point } from '../iso'
import { fill, limitsOf, REFILL, type Run } from '../run'
import type { HeroClass } from '../types'
import { BOSS_KINDS, isBossKind } from '../world/bosses'
import {
  cellIndexAt,
  type ContentId,
  type Level,
  type LevelObject,
  type MonsterKind,
} from '../world/level'
import { ABILITIES, abilitiesOf, DARTS, SURGE, type AbilityId } from './abilities'
import { MIMIC_WAKES, RULE_STEP as STEP, type Fight } from './fight'
import { EARLY, HERO_RADIUS, type Hero } from './hero'
import { LENIENT, type Monster } from './monster'
import { FLIGHTS, type Projectile, type ProjectileKind } from './projectiles'

// The hall with one mark in a row's column
const withMark = (mark: string, column: number, isMarked: (y: number) => boolean = () => true) =>
  HALL.map((row, y) =>
    isMarked(y) ? `${row.slice(0, column)}${mark}${row.slice(column + 1)}` : row
  )
// What stands between two, and whether a blow gets past it
const BETWEEN = [
  ['o', true],
  ['#', false],
] as const

const ids = Object.keys(ABILITIES) as AbilityId[]
const thrown = ids.filter((id) => ABILITIES[id].throws)

let run: Run
let hero: Hero
let fight: Fight
let inSight: Uint8Array
let hall: Level

function start(...given: Parameters<typeof startFight>) {
  ;({ run, hero, fight, inSight, hall } = startFight(...given))
}

const play = (seconds: number, step = STEP) => playFor(seconds, { run, hero, fight }, { step })

const dummy = (monster = fight.monsters[0]) => dummyOf(monster)

// What each of these takes from it, used one after another
const lossesOf = (monster: Monster, uses: readonly AbilityId[]) =>
  uses.map((id) => {
    const { health } = monster
    run.rests.clear()
    fill(run)
    fight.use(id, monster)
    play(2)
    return health - monster.health
  })
const damageOf = (id: AbilityId, uses = 60) =>
  lossesOf(
    dummy(),
    Array.from({ length: uses }, () => id)
  )

describe('abilities', () => {
  it.each(ids)('%s costs what it says and rests as long', (id) => {
    const { cls, cost, cooldown, time, level, aim } = ABILITIES[id]
    start(cls, [put('skel', 11, 6)], { level: Math.max(level, 2) })
    const target = aim === 'spot' ? { x: 10.5, y: 9.5 } : dummy()
    const press = () => {
      fill(run)
      hero.moveTo(HERO)
      const { resource } = run
      const isUsed = fight.use(id, target)
      expect(resource - run.resource).toBe(isUsed ? cost : 0)
      return isUsed
    }
    expect(press()).toBe(true)

    // Until it may be used again, a second press does nothing
    play(Math.max(cooldown, time - EARLY) - STEP)
    expect(press()).toBe(false)
    play(2 * STEP)
    expect(press()).toBe(true)
  })

  it.each(ids.filter((id) => ABILITIES[id].level > 1))('%s waits for its level', (id) => {
    const { cls, level } = ABILITIES[id]
    start(cls, [put('skel', 11, 6)], { level: level - 1 })
    fight.use(id, dummy())
    expect(hero.action).toBeUndefined()
    expect(show.play).toHaveBeenLastCalledWith('tink')
  })

  it('stops at an empty globe, and says so for each press that only the cost stops', () => {
    start('wizard', [put('skel', 14, 6)], { level: 4 })
    run.resource = 9
    const monster = dummy()
    fight.use('missile', monster)
    fight.use('shield')
    expect(run.resource).toBe(9)
    expect(fight.projectiles).toHaveLength(0)
    expect(show.refuse).toHaveBeenCalledTimes(2)

    // Not for a locked one, one that rests, or one a scroll pays for
    fight.use('fireball', monster)
    run.resource = 10
    fight.use('missile', monster)
    play(0.3)
    fight.use('missile', monster)
    run.scrolls = 1
    play(1)
    fight.use('fireball', monster)
    expect(run.scrolls).toBe(0)
    expect(show.refuse).toHaveBeenCalledTimes(2)
  })

  it('holds the hero in place until its end', () => {
    start('wizard', [put('skel', 14, 6)])
    fight.use('firebolt', dummy())
    hero.update(STEP, { x: 1, y: 0 })
    expect(hero).toMatchObject({ x: HERO.x, isWalking: false })
    play(0.4)
    hero.update(STEP, { x: 1, y: 0 })
    expect(hero.x).toBeGreaterThan(HERO.x)
  })

  it('Fire Bolt does one die of ten, two from level 5', () => {
    start('wizard', [put('skel', 14, 6)], { level: 1 })
    const first = damageOf('firebolt')
    expect(Math.min(...first)).toBeGreaterThanOrEqual(1)
    expect(Math.max(...first)).toBeLessThanOrEqual(20)
    start('wizard', [put('skel', 14, 6)])
    const fifth = damageOf('firebolt')
    expect(Math.min(...fifth)).toBeGreaterThanOrEqual(2)
    expect(average(fifth)).toBeGreaterThan(1.5 * average(first))
  })

  it('Magic Missile sends three darts over the furniture, and none misses', () => {
    const rows = withMark('o', 13, (y) => y > 3 && y < 9)
    start('wizard', [put('skel', 15, 6)], { rows })
    for (const damage of damageOf('missile', 20)) {
      expect(damage).toBeGreaterThanOrEqual(6)
      expect(damage).toBeLessThanOrEqual(15)
    }
  })

  it('Magic Missile sparks for each of its darts', () => {
    start('wizard', [put('skel', 14, 6)])
    fight.use('missile', dummy())
    play(2)
    expect(show.play).toHaveBeenCalledWith('zap')
    expect(burstsOf('spark')).toHaveLength(DARTS)
  })

  it('Magic Missile has all three hit what stands right before him, and past a wall beside him', () => {
    for (const [monster, y, seconds] of [
      [put('rat', 11, 6), HERO.y, 0.6],
      [put('skel', 16, 0), 0.3, 1],
    ] as const) {
      start('wizard', [monster])
      hero.moveTo({ x: HERO.x, y })
      const target = Object.assign(dummy(), { y })
      show.number.mockClear()
      fight.use('missile', target)
      play(seconds, 1 / 60)
      expect(show.number).toHaveBeenCalledTimes(3)
    }
  })

  it('Magic Missile flies on to another monster when its own has died, over the furniture too', () => {
    start('wizard', [put('rat', 14, 6), put('skel', 16, 6)], { rows: withMark('o', 15) })
    const [rat, skeleton] = fight.monsters
    const other = dummy(skeleton)
    fight.use('missile', dummy(rat))
    play(0.2)
    rat?.enter('dead')
    play(2)
    expect(lostBy(other)).toBeGreaterThanOrEqual(6)
  })

  it('Shield lasts six seconds', () => {
    start('wizard')
    fight.use('shield')
    play(0.2)
    expect(run.until.shield).toBeCloseTo(6.1, 0)
    expect(hero.action).toBeUndefined()
  })

  it('Misty Step takes him five cells at most, and no further than the room', () => {
    start('wizard')
    fight.use('step', { x: 20.5, y: 6.5 })
    play(0.3)
    expect(hero).toMatchObject({ x: 15.5, y: 6.5 })
    play(1)
    hero.moveTo({ x: 18.5, y: 6.5 })
    fight.use('step', { x: 30, y: 6.5 })
    play(0.3)
    expect(hero.x).toBe(20.5)
  })

  it('Misty Step takes him to no spot he does not see', () => {
    start('wizard')
    hall.floor.forEach((_, cell) => {
      if (cell % hall.width >= 13) inSight[cell] = 0
    })
    fight.use('step', { x: 15.5, y: 6.5 })
    play(0.3)
    expect(hero.x).toBeGreaterThan(12)
    expect(hero.x).toBeLessThan(13)
  })

  it('Misty Step lands him beside a monster it is pointed at, not on it', () => {
    start('wizard', [put('skel', 14, 6)])
    const monster = dummy()
    fight.use('step', monster)
    play(0.3)
    expect(hero.x).toBeGreaterThan(HERO.x + 2)
    expect(distance(hero, monster)).toBeGreaterThanOrEqual(HERO_RADIUS + monster.breadth)
  })

  it('Misty Step takes him to the spot he saw, though a monster comes at him meanwhile', () => {
    start('wizard', [put('skel', 11, 6)])
    const monster = dummy()
    monster.x = HERO.x + 1.8
    fight.use('step', monster)
    monster.x -= 0.3
    play(0.3)
    expect(hero.x).toBeGreaterThanOrEqual(HERO.x + 1)
  })

  it('Fireball hurts everything near where it lands', () => {
    start('wizard', [put('skel', 15, 6), put('skel', 16, 7), put('skel', 5, 6)])
    const [near, beside, far] = fight.monsters.map(dummy)
    fight.use('fireball', { x: 15.5, y: 6.5 })
    play(1.5)
    for (const monster of [near, beside]) {
      expect(lostBy(monster)).toBeGreaterThanOrEqual(8)
      expect(lostBy(monster)).toBeLessThanOrEqual(48)
    }
    expect(lostBy(far)).toBe(0)
    expect(show.scorch).toHaveBeenCalledTimes(1)
  })

  it('Fireball burns nothing behind the wall it bursts at', () => {
    start('wizard', [put('skel', 13, 8), put('skel', 15, 6)], { rows: withMark('#', 14) })
    const [before, behind] = fight.monsters.map(dummy)
    // From here its last step ends well inside the wall
    hero.moveTo({ x: 10.54, y: 6.5 })
    fight.use('fireball', behind)
    play(1.5)
    expect(lostBy(before)).toBeGreaterThan(0)
    expect(lostBy(behind)).toBe(0)
  })

  it('Fireball burns what it bursts on, though a corner stands between them', () => {
    const rows = HALL.map((row, y) => (y < 7 ? row : `${'#'.repeat(12)}${row.slice(12)}`))
    start('wizard', [put('cube', 12, 7)], { rows })
    const cube = Object.assign(dummy(), { x: 12.42, y: 7.42 })
    hero.moveTo({ x: 8, y: 6.6 })
    fight.use('fireball', { x: 12.4, y: 6.8 })
    play(1.5)
    expect(lostBy(cube)).toBeGreaterThan(0)
  })

  it.each(['firebolt', 'fireball'] as const)('%s burns: half the zombies stay down', (id) => {
    start('wizard', [put('zombie', 12, 6)])
    const zombie = dummy()
    const risen = Array.from({ length: 60 }, () => {
      zombie.daze(1000)
      Object.assign(zombie, { health: 1, hasRisen: false })
      run.rests.clear()
      fill(run)
      fight.use(id, zombie)
      play(0.7)
      return zombie.state === 'down'
    })
    expect(Math.abs(risen.filter(Boolean).length / 60 - 0.5)).toBeLessThan(0.2)
  })

  // The dice of ten twice, and what is added once
  it.each([
    ['firebolt', 1, 0.06, 10, 20],
    ['strike', 1, 0.05, 13, 23],
    ['strike', 3, 0.1, 13, 23],
  ] as const)('%s at level %i hits critically at times, for twice the dice', (...given) => {
    const [id, level, odds, most, mostCritical] = given
    start(ABILITIES[id].cls, [put('skel', 11, 6)], { level })
    const monster = dummy()
    for (let use = 0; use < 1000; use++) {
      fight.use(id, monster)
      play(0.65)
    }
    const criticals = numbersOf('critical')
    expect(Math.abs(criticals.length / 1000 - odds)).toBeLessThan(0.02)
    expect(Math.max(...numbersOf('dealt'))).toBe(most)
    expect(Math.max(...criticals)).toBeGreaterThan(most)
    expect(Math.max(...criticals)).toBeLessThanOrEqual(mostCritical)
  })

  it.each([0.1, 5])('Fireball bursts right on a spot %d cells away', (away) => {
    start('wizard')
    const spot = { x: HERO.x + away, y: HERO.y }
    fight.use('fireball', spot)
    play(1.5)
    expect(distance(show.scorch.mock.lastCall?.[0] as Point, spot)).toBeCloseTo(0)
  })

  it('a scroll casts Fireball before its level, once, for no mana', () => {
    start('wizard', [put('skel', 15, 6)], { level: 1 })
    run.scrolls = 1
    const monster = dummy()
    fight.use('fireball', monster)
    play(2)
    expect(run).toMatchObject({ scrolls: 0, resource: 20 })
    expect(lostBy(monster)).toBeGreaterThanOrEqual(8)
    fight.use('fireball', monster)
    expect(hero.action).toBeUndefined()
  })

  it('Longsword swings once, twice from level 5', () => {
    start('fighter', [put('skel', 11, 6)], { level: 1 })
    const first = damageOf('strike')
    expect(Math.min(...first)).toBeGreaterThanOrEqual(4)
    expect(Math.max(...first)).toBeLessThanOrEqual(23)
    start('fighter', [put('skel', 11, 6)])
    expect(Math.min(...damageOf('strike'))).toBeGreaterThanOrEqual(8)
  })

  it('a blow lands on its frame, not before', () => {
    start('fighter', [put('skel', 11, 6)], { level: 1 })
    const monster = dummy()
    fight.use('strike', monster)
    play(0.2, 0.01)
    expect(lostBy(monster)).toBe(0)
    play(0.02, 0.01)
    expect(lostBy(monster)).toBeGreaterThan(0)
  })

  it('Second Wind heals', () => {
    start('fighter')
    run.health = 10
    fight.use('wind')
    play(0.1)
    expect(run.health).toBeGreaterThanOrEqual(21)
    expect(run.health).toBeLessThanOrEqual(30)
  })

  it('Cleave strikes all within reach in front of him', () => {
    start('fighter', [
      put('skel', 11, 6),
      put('skel', 11, 7),
      put('skel', 13, 6),
      put('skel', 9, 6),
      // One that has backed off a little, as for every blow
      put('skel', 12, 6),
    ])
    const [front, side, far, behind, back] = fight.monsters.map(dummy)
    fight.use('cleave', { x: 12.5, y: 6.5 })
    play(1)
    for (const met of [front, side, back]) expect(lostBy(met)).toBeGreaterThanOrEqual(4)
    for (const missed of [far, behind]) expect(lostBy(missed)).toBe(0)
  })

  it('strikes over the furniture, and through no wall', () => {
    for (const [mark, isHit] of BETWEEN) {
      start('fighter', [put('skel', 12, 6), put('skel', 10, 1)], { rows: withMark(mark, 11) })
      hero.moveTo({ x: 10.7, y: 6.5 })
      const monster = dummy()
      monster.x = 12.3
      expect(fight.canReach('cleave', monster)).toBe(isHit)
      expect(fight.foeFor('cleave') === monster).toBe(isHit)
      fight.use('cleave', monster)
      play(0.5)
      expect(lostBy(monster) > 0).toBe(isHit)
    }
  })

  it.each([
    ['cube', 1],
    ['skel', 3],
    ['creep', 3],
  ] as const)('Shoulder Charge pushes a %s as far as it goes: %i', (kind, cells) => {
    start('fighter', [put(kind, 11, 6)])
    fight.use('shove', dummy())
    play(0.5)
    expect(fight.monsters[0]?.x).toBeCloseTo(11.5 + cells)
  })

  it('Shoulder Charge dazes, and stops at a wall', () => {
    start('fighter', [put('skel', 11, 6)])
    const monster = dummy()
    fight.use('shove', monster)
    play(0.5)
    expect(monster.state).toBe('stunned')
    expect(lostBy(monster)).toBeGreaterThanOrEqual(4)
    // Not for as long as a dummy is
    play(1.2)
    expect(monster.state).toBe('chasing')

    dummy()
    hero.moveTo({ x: 18.5, y: 6.5 })
    monster.x = 19.5
    fight.use('shove', monster)
    play(0.5)
    expect(monster.x).toBeLessThan(21 - monster.radius)
  })

  it('Action Surge halves the time of his swings', () => {
    start('fighter', [put('skel', 11, 6)])
    fight.use('surge')
    play(1.1)
    fight.use('strike', dummy())
    const { time, cooldown } = ABILITIES.strike
    expect(hero.action?.length).toBeCloseTo(time * SURGE.time)
    expect((run.rests.get('strike')?.until ?? 0) - run.time).toBeCloseTo(cooldown * SURGE.rest)
  })

  it('wants more room beside a corner for the darts, which swing out, than for a bolt', () => {
    start('wizard', [put('skel', 14, 6)], { rows: withMark('#', 12, (y) => y === 5) })
    hero.moveTo({ x: HERO.x, y: 6.2 })
    const monster = Object.assign(dummy(), { y: 6.2 })
    expect(fight.canReach('firebolt', monster)).toBe(true)
    expect(fight.canReach('missile', monster)).toBe(false)
  })

  it('finds no way for the darts past a corner that one would touch', () => {
    // The outer ones swing out the furthest where pictures come fast
    for (let off = 0.2; off < 0.25; off += 0.01) {
      start('wizard', [put('skel', 14, 6)], { rows: withMark('#', 12, (y) => y === 5) })
      hero.moveTo({ x: 11, y: 6 + off })
      const monster = Object.assign(dummy(), { y: 6 + off })
      if (!fight.canReach('missile', monster)) continue
      show.number.mockClear()
      fight.use('missile', monster)
      play(1, 0.01)
      expect(show.number, String(off)).toHaveBeenCalledTimes(DARTS)
    }
  })

  it('for himself leaves the monster under the mouse alone', () => {
    start('wizard', [put('skel', 14, 6)])
    fight.use('shield', fight.monsters[0])
    expect(fight.foe).toBeUndefined()
  })

  it('on a monster keeps it his foe for three seconds', () => {
    start('fighter', [put('skel', 11, 6)], { level: 1 })
    const monster = dummy()
    fight.use('strike', monster)
    // The blow itself lands a moment later
    play(3.1)
    expect(fight.foe).toBe(monster)
    play(0.3)
    expect(fight.foe).toBeUndefined()
  })

  it('finds a monster in sight without an aim, sooner a free one, though none may be', () => {
    const rows = withMark('o', 12, (y) => y === 6)
    start('wizard', [put('skel', 14, 6), put('skel', 10, 1)], { rows })
    const [behind, free] = fight.monsters
    expect(fight.foeFor('firebolt')).toBe(free)
    free?.enter('dead')
    expect(fight.foeFor('firebolt')).toBe(behind)
  })

  it('finds a monster on his own bank before a nearer one across the water, unless he throws', () => {
    for (const [cls, isAcross] of [
      ['fighter', false],
      ['wizard', true],
    ] as const) {
      start(cls, [put('skel', 14, 6), put('skel', 5, 6)], { rows: withMark('~', 13) })
      const [across, beside] = fight.monsters
      const [first] = abilitiesOf(cls)
      expect(fight.foeFor(first as AbilityId)).toBe(isAcross ? across : beside)
    }
  })

  it('knows what is within its reach', () => {
    for (const [mark, isReached] of [
      ['#', [false, false, false]],
      // Darts fly over it
      ['o', [false, true, false]],
    ] as const) {
      const rows = withMark(mark, 12, (y) => y === 6)
      start('wizard', [put('skel', 14, 6), put('skel', 11, 6)], { rows })
      const [behind, near] = fight.monsters.map(dummy) as [Monster, Monster]
      expect(thrown.map((id) => fight.canReach(id, behind))).toEqual(isReached)
      expect(thrown.every((id) => fight.canReach(id, near))).toBe(true)
      expect(fight.canReach('strike', behind)).toBe(false)
      expect(fight.canReach('strike', near)).toBe(true)
      expect(fight.foeFor('missile')).toBe(near)
      expect(fight.foeFor('shield')).toBeUndefined()
    }
  })
})

const average = (numbers: number[]) => numbers.reduce((sum, one) => sum + one, 0) / numbers.length

describe('projectiles', () => {
  it('pass no wall and no monster in steps of a twentieth of a second', () => {
    const wall = withMark('#', 15)
    for (let shift = 0; shift < 1; shift += 0.07) {
      start('wizard', [put('rat', 17, 6)], { rows: wall })
      hero.moveTo({ x: 10 + shift, y: 6.5 })
      const behind = dummy()
      fight.use('firebolt', { x: 17.5, y: 6.5 })
      play(1.5)
      expect(lostBy(behind)).toBe(0)

      // Nor one right at his feet
      for (const x of [14.5, 10.1 + shift]) {
        start('wizard', [put('rat', 14, 6)])
        hero.moveTo({ x: 10 + shift, y: 6.5 })
        const monster = Object.assign(dummy(), { x })
        fight.use('firebolt', { x: 17.5, y: 6.5 })
        play(1.5)
        expect(lostBy(monster), `at ${x} from ${10 + shift}`).toBeGreaterThan(0)
      }
    }
  })

  it('cross water, which neither he nor a monster does', () => {
    start('wizard', [put('skel', 16, 6)], { rows: withMark('~', 13) })
    const behind = dummy()
    fight.use('firebolt', behind)
    play(1)
    expect(lostBy(behind)).toBeGreaterThan(0)

    start('wizard', [put('archer', 16, 6), put('skel', 16, 8)], { rows: withMark('~', 13) })
    const [, skeleton] = fight.monsters
    expect(hero.goTo({ x: 15.5, y: 6.5 })).toBe(false)
    playFor(8, { run, hero, fight }, { move: (dt) => hero.update(dt, { x: 1, y: 0 }) })
    expect(hero.x).toBeGreaterThan(HERO.x + 1)
    expect(hero.x).toBeLessThan(13)
    expect(skeleton).toMatchObject({ isAwake: true })
    expect(skeleton?.x).toBeGreaterThan(14)
    expect(show.number).toHaveBeenCalledWith('taken', expect.any(Number), hero, expect.any(Number))
  })

  it('pass no closed seal, over water either', () => {
    start('wizard', [], { rows: withMark('~', 13) })
    // The lair begins behind the water
    hall.room.forEach((_, cell) => {
      if (cell % hall.width <= 13) hall.room[cell] = -1
    })
    const kinds = Object.keys(FLIGHTS) as ProjectileKind[]
    for (const isOpen of [true, false]) {
      run.isSealOpen = isOpen
      const flying = kinds.filter((kind) => fight.fliesTo(kind, hero, { x: 16.5, y: 6.5 }))
      expect(flying).toEqual(isOpen ? kinds : [])
    }
  })

  it('burn a mark into the floor, and none into water', () => {
    start('wizard', [], { rows: withMark('~', 13) })
    for (const [x, marks] of [
      [13.5, 0],
      [15.5, 1],
    ] as const) {
      fight.use('fireball', { x, y: 6.5 })
      play(2)
      expect(show.scorch).toHaveBeenCalledTimes(marks)
    }
    expect(burstsOf('blast')).toHaveLength(2)
  })

  it.each([
    ['.', 1],
    ['~', 0],
  ])('stopped by rock behind %s leave %i marks', (mark, marks) => {
    const rows = withMark(mark, 13).map((row) => `${row.slice(0, 14)}#${row.slice(15)}`)
    start('wizard', [], { rows })
    fight.use('fireball', { x: 16.5, y: 6.5 })
    play(2)
    expect(show.burst).toHaveBeenCalledWith('blast', expect.anything(), expect.any(Number))
    expect(show.scorch).toHaveBeenCalledTimes(marks)
  })

  it('wake those who hear a bolt hit a wall', () => {
    start('wizard', [put('skel', 14, 9), put('skel', 1, 1)], { rows: withMark('#', 15) })
    const [near, far] = fight.monsters
    inSight.fill(0)
    fight.use('firebolt', { x: 20, y: 6.5 })
    play(0.7)
    expect(near?.isAwake).toBe(true)
    expect(far?.isAwake).toBe(false)
  })
})

describe('monsters', () => {
  const chest = (x: number, y: number): LevelObject => ({
    kind: 'chest',
    x,
    y,
    content: 'project',
    blocks: true,
    mimic: true,
  })
  const one = () => found(fight.monsters[0], 'monster')

  it('wake when they see the hero, with those around them, and come to blows', () => {
    // The second one is too far off to notice him by itself
    start('wizard', [put('skel', 16, 6), put('skel', 19, 6), put('skel', 1, 1)])
    const [seen, beside, far] = fight.monsters
    inSight[cellIndexAt(hall, { x: 1, y: 1 })] = 0
    play(0.1)
    expect([seen, beside, far].map((monster) => monster?.isAwake)).toEqual([true, true, false])
    play(6)
    expect(run.health).toBeLessThan(limitsOf(run).health)
    expect(show.number).toHaveBeenCalledWith('taken', expect.any(Number), hero, expect.any(Number))
  })

  it('join asleep once their pictures are there, and never where he stands', () => {
    const missing = new Set<MonsterKind>(['creep'])
    start('wizard', [put('skel', 1, 1), put('creep', 10, 6)], { missing })
    inSight.fill(0)
    play(1)
    expect(fight.monsters.map(({ kind }) => kind)).toEqual(['skel'])
    missing.clear()
    play(1)
    expect(fight.monsters).toHaveLength(1)
    hero.moveTo({ x: 14.5, y: 6.5 })
    play(STEP)
    expect(fight.monsters.map(({ kind, state }) => [kind, state])).toEqual([
      ['skel', 'asleep'],
      ['creep', 'asleep'],
    ])
  })

  it("wake no lair's keeper beside them", () => {
    start('wizard', [{ ...put('monolith', 14, 6), isFinal: true }, put('skel', 16, 6)])
    inSight.fill(0)
    const [keeper, skeleton] = fight.monsters
    fight.wake(found(skeleton, 'skeleton'))
    expect(skeleton?.isAwake).toBe(true)
    expect(keeper?.isAwake).toBe(false)
  })

  it('give up on a hero who is too far off to be led to', () => {
    const rows = HALL.map((row) => row.repeat(4))
    start('wizard', [put('skel', 75, 6), put('skel', 60, 6)], { rows })
    for (const monster of fight.monsters) monster.enter('chasing')
    play(STEP)
    expect(fight.monsters.map(({ state }) => state)).toEqual(['asleep', 'chasing'])
  })

  it('leave a fallen hero alone', () => {
    start('wizard', [put('skel', 12, 6)])
    run.health = 0
    play(3)
    expect(one().isAwake).toBe(false)
  })

  it('end the blow that felled him', () => {
    start('wizard', [put('skel', 11, 6)])
    while (run.health) {
      run.health = Math.min(run.health, 1)
      play(STEP)
    }
    play(STEP)
    expect(one()).toMatchObject({ state: 'chasing', isWalking: false })
  })

  it('strike over the furniture, and through no wall', () => {
    for (const [mark, isHit] of BETWEEN) {
      start('wizard', [put('rat', 12, 6)], { rows: withMark(mark, 11) })
      // As near as the two get with a cell between them
      hero.moveTo({ x: 11 - HERO_RADIUS, y: 6.5 })
      const rat = one()
      rat.x = 12 + rat.radius
      expect(distance(rat, hero)).toBeLessThan(rat.rules.reach + LENIENT)
      expect(fight.canStrike(rat, rat.rules.reach + LENIENT)).toBe(isHit)
    }
  })

  it('are seen while they live and he looks their way', () => {
    start('wizard', [put('skel', 12, 6), put('skel', 14, 6), put('skel', 16, 6)])
    const [near, dead, far] = fight.monsters
    dead?.enter('dead')
    if (far) inSight[cellIndexAt(hall, far)] = 0
    expect(fight.seen).toEqual([near])
  })

  it('call for a calm picture until one wakes, and again once a body has fallen', () => {
    start('wizard', [put('skel', 14, 6)])
    expect(fight.isLively).toBe(false)
    one().enter('chasing')
    expect(fight.isLively).toBe(true)
    one().enter('dead')
    expect(fight.isLively).toBe(true)
    play(1.1)
    expect(fight.isLively).toBe(false)
  })

  it('an archer shoots from afar and backs off up close', () => {
    start('wizard', [put('archer', 16, 6)])
    let arrows = 0
    for (let t = 0; t < 2; t += STEP) {
      play(STEP)
      arrows = Math.max(arrows, fight.projectiles.length)
    }
    expect(arrows).toBe(1)
    expect(one().x).toBeGreaterThan(15)

    hero.moveTo({ x: one().x - 1.5, y: 6.5 })
    const { x } = one()
    play(0.5)
    expect(one().x).toBeGreaterThan(x)
    expect(one().direction).toBe(6)
  })

  it('a spider spits a web that slows him', () => {
    start('wizard', [put('spider', 15, 6)])
    let slowest = 1
    for (let t = 0; t < 8; t += STEP) {
      fill(run)
      hero.moveTo(HERO)
      const monster = one()
      if (distance(monster, hero) < 3) Object.assign(monster, { x: 15.5, y: 6.5 })
      play(STEP)
      slowest = Math.min(slowest, hero.pace)
    }
    expect(slowest).toBe(0.55)
  })

  it('a zombie gets up once', () => {
    start('fighter', [put('zombie', 11, 6)])
    const zombie = one()
    zombie.health = 1
    fight.use('strike', zombie)
    // Its second swing would finish it
    run.level = 1
    play(0.4)
    expect(zombie.state).toBe('down')
    play(1.7)
    expect(zombie).toMatchObject({ isAwake: true, health: 9 })
    zombie.health = 1
    fight.use('strike', zombie)
    play(0.4)
    expect(zombie.isAlive).toBe(false)
  })

  it('a zombie killed where it lies does not fall again', () => {
    start('fighter', [put('zombie', 11, 6)], { level: 1 })
    const zombie = one()
    zombie.enter('down')
    play(1)
    zombie.health = 1
    zombie.enter('dead')
    expect(zombie.time).toBeCloseTo(1)
  })

  // The least and the most of many blows
  const spanOf = (monster: Monster) => {
    const blows = Array.from({ length: 300 }, () => monster.rollDamage(run.random))
    return [Math.min(...blows), Math.max(...blows)]
  }

  it('champions are tougher and hit harder', () => {
    start('fighter', [
      { ...put('skel', 16, 6), champion: 'spaghetti' },
      { ...put('skel', 16, 8), champion: 'nda' },
    ])
    const [spaghetti, nda] = fight.monsters as [Monster, Monster]
    expect(spaghetti).toMatchObject({ name: 'Spaghetti Code', maxHealth: 44, scale: 1.3 })
    expect(nda).toMatchObject({ name: 'The NDA Shade', maxHealth: 37, speed: 2.5 })
    expect(spanOf(spaghetti)).toEqual([4, 8])
  })

  it('The Code Reviewer turns every third bolt or blow back, one count for both', () => {
    start('wizard', [put('reviewer', 11, 6)], { level: 1 })
    const uses = ['firebolt', 'strike', 'firebolt', 'strike', 'strike', 'strike'] as const
    const isHurt = lossesOf(dummy(), uses).map((lost) => lost > 0)
    expect(isHurt).toEqual([true, true, false, true, true, false])
    expect(burstsOf('ward')).toHaveLength(2)
    // A number for each that landed, and none for the others
    expect([...numbersOf('dealt'), ...numbersOf('critical')]).toHaveLength(4)
  })

  it('The Code Reviewer takes every dart and fireball', () => {
    start('wizard', [put('reviewer', 14, 6)])
    const reviewer = dummy()
    for (const id of ['missile', 'fireball'] as const)
      expect(lossesOf(reviewer, [id, id, id, id]).every(Boolean)).toBe(true)
    expect(burstsOf('ward')).toHaveLength(0)
  })

  // Ready to turn back what comes next
  const prime = (reviewer: Monster) => {
    for (let met = 0; met < 2; met++) reviewer.turnsBack()
  }
  const turning = (cls: HeroClass, x: number) => {
    start(cls, [put('reviewer', x, 6)], { level: 4 })
    prime(one())
    return one()
  }

  it('what he turns back is a bolt of six tenths, which passes the other monsters', () => {
    start('wizard', [put('reviewer', 16, 6), put('skel', 1, 1)], { level: 1 })
    const [reviewer, skeleton] = fight.monsters.map(dummy) as [Monster, Monster]
    prime(reviewer)
    fight.use('firebolt', reviewer)
    let sent: Projectile | undefined
    for (let t = 0; t < 1.5 && sent?.kind !== 'reply'; t += STEP) {
      const [bolt] = fight.projectiles
      play(STEP)
      if (fight.projectiles[0]?.kind === 'reply')
        expect(fight.projectiles[0].damage).toBe(Math.ceil((bolt?.damage ?? 0) * 0.6))
      sent = fight.projectiles[0]
    }
    expect(sent?.kind).toBe('reply')
    Object.assign(skeleton, { x: 13.5, y: 6.5 })
    show.play.mockClear()
    run.random = { ...run.random, chance: () => true }
    play(1)
    expect(lostBy(skeleton)).toBe(0)
    expect(show.play).toHaveBeenCalledWith('hurt')
  })

  it('what he turns back hits the hero as any blow does, behind Shield half as often', () => {
    const shareTaken = (cls: HeroClass, id: AbilityId, x: number, shield: number) => {
      const reviewer = turning(cls, x)
      dummyOf(reviewer)
      show.number.mockClear()
      for (let round = 0; round < 300; round++) {
        run.until.shield = shield
        lossesOf(reviewer, [id])
        prime(reviewer)
      }
      return numbersOf('taken').length / 300
    }
    expect(Math.abs(shareTaken('wizard', 'firebolt', 13, 0) - 0.75)).toBeLessThan(0.1)
    expect(Math.abs(shareTaken('wizard', 'firebolt', 13, Infinity) - 0.375)).toBeLessThan(0.1)
    expect(Math.abs(shareTaken('fighter', 'strike', 11, 0) - 0.575)).toBeLessThan(0.1)
  })

  it('a blow he turns back wakes him', () => {
    const reviewer = turning('fighter', 11)
    inSight.fill(0)
    fight.use('strike', reviewer)
    play(0.1)
    expect(reviewer.isAwake).toBe(false)
    play(0.3)
    expect(reviewer).toMatchObject({ isAwake: true, health: reviewer.maxHealth })
  })

  it('a sweep he turns back ends with the hero it fells', () => {
    start('fighter', [put('reviewer', 11, 6), put('opinion', 11, 7)])
    const [reviewer, knight] = fight.monsters.map(dummy) as [Monster, Monster]
    prime(reviewer)
    run.health = 1
    run.random = { ...run.random, chance: () => true }
    fight.use('cleave', reviewer)
    play(0.5)
    expect(fight.isHeroUp).toBe(false)
    expect(lostBy(knight)).toBe(0)
  })

  it('a charge he turns back moves and dazes him all the same', () => {
    const reviewer = turning('fighter', 11)
    fight.use('shove', reviewer)
    play(0.4)
    expect(reviewer).toMatchObject({ state: 'stunned', health: reviewer.maxHealth })
    expect(reviewer.x).toBeCloseTo(14.5)
  })

  it('floor set alight hurts him who stands on it, through Shield too', () => {
    for (const [off, times] of [
      [0, 6],
      [1, 6],
      [1.1, 0],
    ] as const) {
      start('fighter')
      run.until.shield = Infinity
      fight.setAlight({ x: 11, y: 6.5 })
      expect(fight.fires).toMatchObject([{ x: 11, y: 6.5 }])
      hero.moveTo({ x: 11 - off, y: 6.5 })
      show.number.mockClear()
      play(0.2)
      expect(show.number).not.toHaveBeenCalled()
      play(5)
      const taken = numbersOf('taken')
      // After a quarter of a second, then twice a second until it has burned 3.2
      expect(taken).toHaveLength(times)
      expect(taken.every((amount) => amount === 2 || amount === 3)).toBe(true)
      expect(fight.fires).toEqual([])
    }
  })

  it('where two patches of it burn, he is hurt no more than by one', () => {
    start('fighter')
    fight.setAlight(hero)
    play(1)
    fight.setAlight(hero)
    show.number.mockClear()
    play(2)
    expect(numbersOf('taken')).toHaveLength(4)
  })

  it('only open floor burns, and no more once he rises', () => {
    for (const [mark, count] of [
      ['.', 1],
      ['~', 0],
      ['o', 0],
      ['#', 0],
    ] as const) {
      start('fighter', [], { rows: withMark(mark, 13) })
      fight.setAlight({ x: 13.5, y: 6.5 })
      expect(fight.fires).toHaveLength(count)
      fight.revive()
      expect(fight.fires).toEqual([])
    }
  })

  it('Scope Creep grows by a tenth every six seconds, up to half as large again, until it sleeps', () => {
    start('fighter', [put('creep', 12, 6)])
    const creep = dummy()
    play(5.9)
    expect(creep.scale).toBe(1)
    expect(spanOf(creep)).toEqual([4, 6])
    play(0.2)
    expect(creep.scale).toBeCloseTo(1.1)
    play(24)
    expect(creep.scale).toBe(1.5)
    expect(creep.breadth).toBeCloseTo(0.45 * 1.5)
    expect(spanOf(creep)).toEqual([7, 10])
    play(30)
    expect(creep.scale).toBe(1.5)

    creep.health = 40
    creep.calm()
    expect(creep).toMatchObject({ scale: 1, health: 40 })
    expect(spanOf(creep)).toEqual([4, 6])
  })

  // The Deadline seven cells from him, on its way
  const swooping = () => {
    start('fighter', [put('angel', 17, 6)])
    const strike = vi.spyOn(fight, 'strikeHero').mockImplementation(() => {})
    const angel = one()
    // It comes nearer on foot until then
    angel.enter('chasing')
    for (let t = 0; t < 3 && angel.state !== 'acting'; t += STEP) play(STEP)
    return { angel, strike }
  }

  it('The Deadline swoops at him from afar and strikes as it gets there', () => {
    const { angel, strike } = swooping()
    expect(angel).toMatchObject({ state: 'acting', act: 'swoop' })
    const from = angel.x
    play(0.5)
    expect(angel.state).toBe('attacking')
    expect(from - angel.x).toBeGreaterThan(2)
    expect(fight.canStrike(angel, angel.rules.reach + 0.25)).toBe(true)
    play(0.5)
    expect(strike).toHaveBeenCalledTimes(1)
  })

  it('a swoop ends where something is in the way, after three quarters of a second, or by a daze', () => {
    const { angel } = swooping()
    const from = pointOf(angel)
    hall.blocked[cellIndexAt(hall, along(angel, towards(angel, hero), 2))] = 1
    hero.moveTo({ x: 10.5, y: 0.5 })
    play(0.4)
    expect(angel.state).toBe('attacking')
    expect(distance(angel, from)).toBeLessThan(2)

    const free = swooping().angel
    hero.moveTo({ x: 10.5, y: 0.5 })
    play(0.7)
    expect(free.state).toBe('acting')
    play(0.1)
    expect(free.state).toBe('attacking')

    const dazed = swooping().angel
    dazed.daze(1)
    play(0.3)
    expect(dazed.state).toBe('stunned')
  })

  it('no swoop starts from three cells away, nor past something in its way', () => {
    for (const [x, mark] of [
      [13, '.'],
      [17, 'o'],
    ] as const) {
      start('fighter', [put('angel', x, 6)], { rows: withMark(mark, 14, (y) => y > 3 && y < 9) })
      vi.spyOn(fight, 'strikeHero').mockImplementation(() => {})
      let isFlying = false
      for (let t = 0; t < 2; t += STEP) {
        // On foot it would be in reach before its first swoop
        if (mark === '.') hero.moveTo({ x: one().x - 3, y: 6.5 })
        play(STEP)
        isFlying ||= one().state === 'acting'
      }
      expect(isFlying).toBe(false)
    }
  })

  it('The Deadline waits for its first swoop again once it has slept', () => {
    start('fighter', [put('angel', 12, 6)])
    vi.spyOn(fight, 'strikeHero').mockImplementation(() => {})
    const angel = one()
    // Too near to fly, though it may
    play(3)
    angel.calm()
    angel.x = 17.5
    play(1.4)
    expect(angel.state).toBe('chasing')
    play(0.2)
    expect(angel.state).toBe('acting')
  })

  it('a mimic wakes when the hero comes near, and opens its cell', () => {
    const mimic = chest(13, 6)
    start('fighter', [], { objects: [mimic] })
    play(1)
    expect(fight.monsters).toHaveLength(0)
    expect(fight.walk(13, 6)).toBe(false)
    hero.moveTo({ x: 11.9, y: 6.5 })
    play(STEP)
    expect(mimic.hidden).toBe(true)
    expect(one()).toMatchObject({ kind: 'mimic', isAwake: true })
    expect(fight.walk(13, 6)).toBe(true)
    expect(show.change).toHaveBeenCalledTimes(1)
    play(1)
    expect(fight.monsters).toHaveLength(1)
  })

  it('a mimic that leaves its place opens a way to the others', () => {
    const objects = [chest(13, 6)]
    const rows = withMark('#', 13, (y) => y !== 6)
    start('wizard', [put('skel', 16, 6)], { rows, objects })
    const skeleton = dummy()
    play(STEP)
    expect(fight.ways.next(skeleton, skeleton.radius)).toBeUndefined()
    fight.use('firebolt', { x: 13.5, y: 6.5 })
    play(1)
    expect(fight.ways.next(skeleton, skeleton.radius)).toBeDefined()
  })

  it.each(thrown)('a mimic wakes when a %s hits it', (id) => {
    const mimic = chest(15, 6)
    start('wizard', [], { objects: [mimic] })
    fight.use(id, { x: 15.5, y: 6.5 })
    play(1)
    expect(mimic.hidden).toBe(true)
    expect(one().health).toBeLessThan(one().maxHealth)
  })

  it('a mimic burns at the edge of a blast as any other of its size', () => {
    const { blast = 0 } = FLIGHTS.fireball
    // Its middle is out of the blast, and its body is not
    const away = blast + 0.1
    start('wizard', [put('mimic', 14, 3)], { objects: [chest(14, 9)] })
    hero.moveTo({ x: 3.5, y: 6.5 })
    const monster = dummy()
    monster.y = 6.5 - away
    monster.x = 14.5
    const sleeping = { x: 14.5, y: 9.5 }
    for (const at of [
      { x: 14.5, y: 6.5 },
      { x: 14.5, y: sleeping.y - away },
    ]) {
      run.rests.clear()
      fill(run)
      fight.use('fireball', at)
      play(3)
    }
    expect(lostBy(monster)).toBeGreaterThan(0)
    expect(fight.monsters.filter(({ kind }) => kind === 'mimic')).toHaveLength(2)
  })

  it.each(ids.filter((id) => ABILITIES[id].reach))('a mimic wakes when a %s gets to it', (id) => {
    start('fighter', [], { objects: [chest(12, 6)] })
    // Too far off for it to wake by itself
    hero.moveTo({ x: 12.5 - MIMIC_WAKES - 0.05, y: 6.5 })
    play(STEP)
    expect(fight.monsters).toHaveLength(0)
    fight.use(id, { x: 12.5, y: 6.5 })
    play(0.5)
    expect(one().health).toBeLessThan(one().maxHealth)
  })
})

describe('what he gains', () => {
  const object = (content: ContentId): LevelObject => ({ kind: 'chest', x: 13, y: 6, content })

  it('experience for a kill, four times as much and something to pick up for a champion', () => {
    start('fighter', [put('skel', 11, 6), { ...put('skel', 11, 6), champion: 'nda' }], { level: 1 })
    for (const experience of [100, 500]) {
      const next = found(
        fight.monsters.find(({ isAlive }) => isAlive),
        'monster'
      )
      for (const other of fight.monsters) if (other !== next) other.daze(1000)
      hero.moveTo({ x: next.x - 1, y: next.y })
      next.health = 1
      fight.use('strike', next)
      play(0.7)
      expect(run.experience).toBe(experience)
    }
    expect(run.level).toBe(2)
    expect(fight.loot.drops).not.toHaveLength(0)
    expect(show.burst).toHaveBeenCalledWith('level', hero, expect.any(Number))
  })

  it.each(BOSS_KINDS)(
    'the painted figure of %s, one a run, and no other monster has one',
    (kind) => {
      const keeper = { ...put(kind, 6, 6), isFinal: true }
      start('fighter', [keeper, put(kind, 11, 6), put('skel', 14, 8), put(kind, 17, 6)])
      const fell = (monster: Monster) => {
        strike({ run, hero, fight }, monster, 1)
        expect(monster.isAlive).toBe(false)
      }
      const figures = () => fight.loot.drops.filter((drop) => isBossKind(drop.kind))
      const last = found(fight.monsters.at(-1), 'last one')
      for (const monster of fight.monsters) if (monster !== last) fell(monster)
      expect([...run.figures, ...figures().map((drop) => drop.kind)]).toEqual([kind])

      for (const figure of figures()) hero.moveTo(figure)
      play(1)
      expect(show.play).toHaveBeenCalledWith('win')
      fell(last)
      expect(figures()).toHaveLength(0)
      expect(run.figures).toEqual([kind])
    }
  )

  it('experience for reading, once for each object, and none for loot or the hoard', () => {
    start('wizard', [], { level: 1 })
    run.health = 1
    const lectern = object('about')
    expect(fight.read(lectern)).toBe(true)
    expect(fight.read(lectern)).toBe(false)
    for (const content of ['loot', 'contact'] as const)
      expect(fight.read(object(content))).toBe(true)
    expect(run).toMatchObject({ experience: 150, level: 1, health: 1 })

    // The second one makes it 300: level 2, with both globes full
    fight.read(object('skills'))
    expect(run).toMatchObject({ experience: 300, level: 2, ...limitsOf(run) })
    expect(show.play).toHaveBeenLastCalledWith('win')
  })

  it('experience for each room but the entrance, once', () => {
    start('wizard', [], { level: 1, rooms: 2 })
    play(1)
    expect([...run.roomsFound]).toEqual([0])
    expect(run.experience).toBe(0)
    hero.moveTo({ x: 1.5, y: 1.5 })
    play(1)
    hero.moveTo(HERO)
    play(1)
    hero.moveTo({ x: 1.5, y: 1.5 })
    play(1)
    expect([...run.roomsFound]).toEqual([0, 1])
    expect(run.experience).toBe(50)
  })

  it('what a chest holds, in front of it, and once', () => {
    start('fighter')
    const chest = object('loot')
    expect(fight.canUse(chest)).toBe(true)
    fight.read(chest)
    expect(fight.canUse(chest)).toBe(false)
    expect(fight.loot.drops).toMatchObject([{ kind: 'potion', x: 13.5, y: 7.4 }])
    hero.moveTo({ x: 13.5, y: 7.4 })
    play(1)
    expect(run.potions).toBe(3)
    expect(show.play).toHaveBeenLastCalledWith('tink')
  })

  it('health from a potion, while he has one and needs it', () => {
    start('fighter')
    fight.drinkPotion()
    expect(run.potions).toBe(2)
    for (const left of [1, 0, 0]) {
      run.health = 10
      fight.drinkPotion()
      expect(run.potions).toBe(left)
    }
    expect(run.health).toBe(10)
    expect(show.number).toHaveBeenCalledTimes(2)
    for (const [kind, amount] of show.number.mock.calls as [string, number][]) {
      expect(kind).toBe('healed')
      expect(amount).toBeGreaterThanOrEqual(16)
      expect(amount).toBeLessThanOrEqual(40)
    }
  })
})

describe('a coffee shrine', () => {
  const shrine: LevelObject = { kind: 'shrine', x: 13, y: 6, content: 'shrine' }

  it('fills both globes, and shows what it healed as a potion does', () => {
    start('fighter')
    const { health } = limitsOf(run)
    Object.assign(run, { health: 10, resource: 0 })
    expect(fight.drinkAt(shrine)).toBe(true)
    expect(run).toMatchObject(limitsOf(run))
    expect(show.number).toHaveBeenCalledWith('healed', health - 10, hero, expect.any(Number))
    expect(show.play).toHaveBeenLastCalledWith('heal')

    Object.assign(run, { health: 10, time: REFILL - 1 })
    expect(fight.drinkAt(shrine)).toBe(false)
    expect(run.health).toBe(10)
    expect(show.play).toHaveBeenLastCalledWith('tink')
    expect(show.number).toHaveBeenCalledTimes(1)

    // Nothing to heal, and nothing to show
    run.time = REFILL
    fill(run)
    expect(fight.drinkAt(shrine)).toBe(true)
    expect(show.number).toHaveBeenCalledTimes(1)
  })

  it('empties its own pot only', () => {
    start('fighter')
    expect(fight.drinkAt(shrine)).toBe(true)
    expect(fight.drinkAt({ ...shrine })).toBe(true)
    expect(fight.drinkAt(shrine)).toBe(false)
  })
})

describe('death', () => {
  it('ends in rising at the entrance, whole, among sleeping monsters with their wounds', () => {
    const spawns = [put('skel', 12, 6), put('zombie', 13, 6), put('rat', 1, 1), put('rat', 5, 8)]
    start('wizard', spawns)
    const [skeleton, zombie, rat, prey] = fight.monsters as [Monster, Monster, Monster, Monster]
    const { experience } = run
    play(0.2)
    hero.moveTo({ x: 9.5, y: 6.5 })
    skeleton.health = 5
    zombie.health = 0
    zombie.enter('down')
    rat.enter('dead')
    dummy(prey).health = 1
    run.health = 1
    run.until.web = run.time + 9
    fight.use('firebolt', { x: 0, y: 12 })
    play(0.2)
    while (run.health) fight.strikeHero(skeleton)
    expect(hero.downFor).toBe(0)
    expect(run.until.web).toBe(0)

    // Dead, he does nothing more, and a last bolt teaches him nothing
    fight.use('firebolt', skeleton)
    fight.drinkPotion()
    fight.read({ kind: 'lectern', x: 1, y: 1, content: 'about' })
    play(0.5)
    expect(prey.isAlive).toBe(false)
    expect(run).toMatchObject({ health: 0, potions: 2, experience })

    hero.goTo({ x: 12.5, y: 6.5 })
    fight.revive()
    expect(hero).toMatchObject({ ...HERO, downFor: undefined, isOnTheMove: false })
    expect(run).toMatchObject(limitsOf(run))
    expect(fight.projectiles).toHaveLength(0)
    // The scene looks around again before anything is seen from the entrance
    expect(inSight.some(Boolean)).toBe(false)
    expect(show.change).toHaveBeenCalledTimes(1)
    expect(skeleton).toMatchObject({ state: 'asleep', health: 5 })
    expect(zombie).toMatchObject({ state: 'asleep', health: 9 })
    expect(rat.isAlive).toBe(false)
  })

  it('puts him back in front of the boss he came for, wherever that is by then', () => {
    start('fighter', [put('check', 2, 2)])
    run.boss = 'check'
    const check = dummy()
    // Where he began
    Object.assign(check, HERO)
    fight.revive()
    expect(distance(hero, check)).toBeCloseTo(4.2, 0)
    check.enter('dead')
    fight.revive()
    expect(hero).toMatchObject(HERO)
  })
})

describe('recovery', () => {
  it('brings ten back in thirty seconds, up to the brim', () => {
    start('wizard')
    run.resource = 40
    play(30)
    expect(run.resource).toBeCloseTo(50)
    play(60)
    expect(run.resource).toBe(limitsOf(run).resource)
  })
})

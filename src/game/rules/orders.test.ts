import { describe, expect, it, vi } from 'vitest'
import { found } from '../../__tests__/found'
import {
  burstsOf,
  dummyOf,
  HALL,
  HERO,
  lostBy,
  playFor,
  put,
  show,
  startFight,
} from '../../__tests__/fight'
import { distance, pointOf, type Point } from '../iso'
import type { LevelObject } from '../world/level'
import { RULE_STEP as STEP, type Aim } from './fight'
import { Orders } from './orders'

const use = vi.fn<(object: LevelObject) => void>()

let game: ReturnType<typeof startFight>
let orders: Orders

function start(...given: Parameters<typeof startFight>) {
  game = startFight(...given)
  orders = new Orders(game.fight, use)
}

const play = (seconds: number, steer: Point | null = null) =>
  playFor(seconds, game, { move: (dt) => orders.update(dt, steer) })

// With the first ability asked for in each picture, as while its key is held
const hold = (seconds: number, aim: Aim, steer: Point | null = null) =>
  playFor(seconds, game, {
    move: (dt) => {
      orders.hold(aim)
      orders.update(dt, steer)
    },
  })

const AHEAD = { x: 1, y: 0 }
const AWAY = { x: -1, y: 0 }

const lectern = (x: number): LevelObject => ({ kind: 'lectern', x, y: 6, content: 'about' })

describe('an object', () => {
  it('is walked up to and used once', () => {
    const object = lectern(15)
    start('wizard', [], { objects: [object] })
    orders.goUse(object)
    expect(orders.target).toBe(object)
    play(0.5)
    expect(use).not.toHaveBeenCalled()
    orders.act('shield')
    play(3)
    expect(game.run.rests.has('shield')).toBe(true)
    expect(use.mock.calls).toEqual([[object]])
    expect(game.hero.isOnTheMove).toBe(false)
  })

  it('is used after a swing that was on when he was sent', () => {
    const object = lectern(15)
    start('fighter', [], { objects: [object] })
    orders.actWith(0)
    play(STEP)
    orders.goUse(object)
    play(3)
    expect(use).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['fighter', 'wind'],
    ['wizard', 'step'],
  ] as const)('is gone to after what a %s still waits to do when he is sent', (cls, id) => {
    const object = lectern(15)
    start(cls, [], { objects: [object] })
    orders.actWith(0)
    play(STEP)
    orders.act(id)
    orders.goUse(object)
    play(4)
    expect(game.run.rests.has(id)).toBe(true)
    // The next one that waits does not send him there again
    orders.actWith(0)
    play(STEP)
    orders.act(id)
    play(4)
    expect(use).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['used after another press of that one', () => orders.act('wind'), 1],
    ['used though a click where no floor is follows', () => orders.goTo({ x: -9, y: -9 }), 1],
    [
      'used though one aimed at a monster comes to nothing',
      () => {
        game.run.resource = 0
        orders.act('cleave')
      },
      1,
    ],
    ['given up for a later click on the floor', () => orders.goTo({ x: 5.5, y: 6.5 }), 0],
    ['given up for one aimed at a monster', () => orders.act('cleave'), 0],
    ['given up when the keys steer him', () => play(STEP, AWAY), 0],
  ])('waits behind what he does for himself, and is %s', (_, press, times) => {
    const object = lectern(15)
    start('fighter', [], { objects: [object] })
    orders.actWith(0)
    play(STEP)
    orders.act('wind')
    orders.goUse(object)
    press()
    play(4)
    expect(use).toHaveBeenCalledTimes(times)
  })

  it('that waits for him is forgotten when he falls', () => {
    const object = lectern(11)
    start('wizard', [], { objects: [object] })
    orders.actWith(0)
    play(STEP)
    orders.act('shield')
    orders.goUse(object)
    game.run.health = 0
    play(1)
    // Nor does it come back in his next life
    game.fight.revive()
    orders.actWith(0)
    play(STEP)
    orders.act('shield')
    play(1)
    expect(use).not.toHaveBeenCalled()
  })

  it('stays what he is on his way to when he is sent where no floor is', () => {
    const object = lectern(15)
    start('wizard', [], { objects: [object] })
    orders.goUse(object)
    orders.goTo({ x: -9, y: -9 })
    play(3)
    expect(use).toHaveBeenCalledTimes(1)
  })

  it('is given up when it goes away, and when the keys steer him', () => {
    for (const giveUp of [
      (object: LevelObject) => (object.hidden = true),
      () => play(STEP, HERO),
    ]) {
      const object = lectern(15)
      start('wizard', [], { objects: [object] })
      orders.goUse(object)
      play(0.2)
      giveUp(object)
      play(2 * STEP)
      expect(game.hero.isOnTheMove).toBe(false)
      play(3)
      expect(use).not.toHaveBeenCalled()
      expect(orders.target).toBeUndefined()
    }
  })

  it('is not used in passing while the keys steer him', () => {
    const object = lectern(13)
    start('wizard', [], { objects: [object] })
    game.run.resource = 0
    orders.act('shield')
    orders.goUse(object)
    play(0.9, AHEAD)
    expect(use).not.toHaveBeenCalled()
  })

  it('is the nearest one in reach for the key', () => {
    const [near, far] = [lectern(11), lectern(9)]
    start('wizard', [], { objects: [far, near] })
    game.hero.moveTo({ x: 10.4, y: 7.5 })
    expect(orders.target).toBe(far)
    game.hero.moveTo({ x: 10.8, y: 7.5 })
    orders.useNearest()
    expect(use.mock.calls).toEqual([[near]])
  })
})

describe("the lair's keeper", () => {
  it('stays the target while it is awake and near', () => {
    start('fighter', [{ ...put('monolith', 15, 6), isFinal: true }])
    expect(orders.target).toBeUndefined()
    const keeper = dummyOf(game.fight.monsters[0])
    expect(orders.target).toBe(keeper)
  })
})

describe('a drop', () => {
  it('is what he is on his way to until he has it', () => {
    start('fighter')
    game.fight.loot.drop(['potion'], { x: 14.5, y: 6.5 }, HERO)
    const drop = found(game.fight.loot.drops[0], 'drop')
    orders.goUse(drop)
    play(0.5)
    expect(orders.target).toBe(drop)
    play(3)
    expect(orders.target).toBeUndefined()
    expect(game.run.potions).toBe(3)
  })
})

describe('an ability', () => {
  it('on a monster out of reach has him walk up first, unless in place', () => {
    start('fighter', [put('skel', 15, 6)])
    const monster = dummyOf(game.fight.monsters[0])
    orders.actWith(0, monster, true)
    expect(orders.foe).toBeUndefined()
    expect(orders.target).toBe(monster)
    play(1)
    expect(game.hero.x).toBe(HERO.x)

    orders.actWith(0, monster)
    // Neither what he does for himself nor a key held over the floor takes him off it
    orders.act('wind', monster)
    hold(2 * STEP, HERO)
    expect(orders.foe).toBe(monster)
    hold(3, HERO)
    const lost = lostBy(monster)
    expect(lost).toBeGreaterThan(0)
    expect(orders.foe).toBeUndefined()
    monster.x += 3
    hold(3, HERO)
    expect(lostBy(monster)).toBeGreaterThan(lost)
  })

  it.each([
    ['across the water', '~'],
    ['round the furniture', 'o'],
  ])('thrown at a monster out of range takes him only as far as it flies from: %s', (_, mark) => {
    // One way leads past it, at the far end of the hall
    const rows = HALL.map((row, y) => (y < 12 ? `${row.slice(0, 8)}${mark}${row.slice(9)}` : row))
    start('wizard', [put('skel', 13, 1)], { rows })
    game.hero.moveTo({ x: 2.5, y: 1.5 })
    const monster = dummyOf(game.fight.monsters[0])
    orders.act('firebolt', monster)
    const { hero } = game
    let walked = 0
    const move = (dt: number) => {
      const from = pointOf(hero)
      orders.update(dt, null)
      walked += distance(from, hero)
    }
    playFor(9, game, { move })
    expect(lostBy(monster)).toBeGreaterThan(0)
    if (mark === '~') expect(walked).toBeLessThan(3)
  })

  it('thrown from the very edge of its range is thrown, though he stops a hair short', () => {
    start('wizard', [put('skel', 8, 8)])
    game.hero.moveTo({ x: 1.5, y: 1.5 })
    const monster = Object.assign(dummyOf(game.fight.monsters[0]), { x: 8.86, y: 8.86 })
    orders.act('firebolt', monster)
    play(4)
    expect(lostBy(monster)).toBeGreaterThan(0)
  })

  it('on a monster out of reach waits while the keys steer him: he strikes once he can', () => {
    start('fighter', [put('skel', 14, 6)])
    const monster = dummyOf(game.fight.monsters[0])
    orders.act('cleave', monster)
    play(0.95, AHEAD)
    play(0.5)
    expect(burstsOf('sweep')).toHaveLength(1)
    expect(lostBy(monster)).toBeGreaterThan(0)
  })

  it('is forgotten a second of steering elsewhere after the last press', () => {
    start('fighter', [put('skel', 14, 6)])
    const monster = dummyOf(game.fight.monsters[0])
    for (let press = 0; press < 2; press++) {
      orders.act('cleave', monster)
      play(0.9, AWAY)
      expect(orders.foe).toBe(monster)
    }
    expect(game.hero.x).toBeCloseTo(HERO.x - 1.8 * 3.1)
    play(0.2, AWAY)
    expect(orders.foe).toBeUndefined()
  })

  it('asked for while the keys steer him sends him off once they are let go, and a tap calls him back', () => {
    start('fighter', [put('skel', 17, 6)])
    const { hero, fight } = game
    const goTo = vi.spyOn(hero, 'goTo')
    orders.act('cleave', dummyOf(fight.monsters[0]))
    play(0.5, AWAY)
    expect(goTo).not.toHaveBeenCalled()
    play(STEP)
    expect(hero.isOnTheMove).toBe(true)

    play(STEP, AWAY)
    expect(orders.foe).toBeUndefined()
    play(STEP)
    expect(hero.isOnTheMove).toBe(false)
  })

  it('asked for before the keys goes with them, held on or waiting for a swing', () => {
    start('fighter', [put('skel', 17, 6)])
    const monster = dummyOf(game.fight.monsters[0])
    hold(STEP, monster)
    hold(0.5, monster, AWAY)
    expect(orders.foe).toBeUndefined()
    // Nor does another press under them bring it back
    orders.hold(monster)
    orders.act('wind')
    hold(0.9, monster, AWAY)
    expect(orders.foe).toBeUndefined()

    play(1)
    orders.actWith(0, monster, true)
    play(STEP)
    orders.act('cleave', monster)
    play(STEP)
    while (game.hero.isBusy) {
      play(STEP, AWAY)
      expect(orders.foe).toBeUndefined()
    }
  })

  it('has him stop when the monster he walks up to dies', () => {
    start('fighter', [put('skel', 17, 6)])
    const monster = dummyOf(game.fight.monsters[0])
    orders.actWith(0, monster)
    play(0.5)
    expect(game.hero.isOnTheMove).toBe(true)
    monster.enter('dead')
    play(2 * STEP)
    expect(game.hero.isOnTheMove).toBe(false)
    expect(orders.foe).toBeUndefined()
  })

  it('he cannot pay for keeps him where he stands', () => {
    start('fighter', [put('skel', 15, 6)])
    game.run.resource = 5
    orders.act('cleave', dummyOf(game.fight.monsters[0]))
    expect(orders.foe).toBeUndefined()
    expect(show.refuse).toHaveBeenCalledTimes(1)
  })

  it('without a target takes the nearest monster', () => {
    start('wizard', [put('skel', 15, 9), put('skel', 12, 6)])
    const [far, near] = game.fight.monsters.map(dummyOf)
    orders.act('firebolt')
    play(1)
    expect(lostBy(near)).toBeGreaterThan(0)
    expect(lostBy(far)).toBe(0)
  })

  it('pressed in the middle of a swing waits for its end, though the swing goes on being asked for', () => {
    start('fighter', [put('skel', 11, 6)])
    const monster = dummyOf(game.fight.monsters[0])
    hold(0.1, monster)
    orders.act('cleave', monster)
    // Nor does a press of the first one throw it out
    orders.actWith(0, monster)
    expect(game.hero.action?.animation).toBe('attack')
    hold(0.3, monster)
    expect(game.hero.action?.animation).toBe('cleave')

    // Once
    hold(2, monster)
    expect(burstsOf('sweep')).toHaveLength(1)
  })

  it('pressed in the middle of another waits even if it is his first', () => {
    start('fighter', [put('skel', 11, 6)])
    const monster = dummyOf(game.fight.monsters[0])
    orders.act('surge')
    play(STEP)
    orders.act('strike')
    play(1)
    expect(lostBy(monster)).toBeGreaterThan(0)
  })

  it('pressed for a monster that the swing kills is let go, or takes another where he aimed at none', () => {
    for (const [id, beside, isAimed, isDone] of [
      ['cleave', [], true, false],
      ['cleave', [], false, false],
      ['cleave', [put('skel', 11, 7)], true, false],
      ['cleave', [put('skel', 11, 7)], false, true],
      // What he does for himself is meant for none
      ['wind', [], true, true],
    ] as const) {
      start('fighter', [put('skel', 11, 6), ...beside])
      for (const each of game.fight.monsters) dummyOf(each)
      const monster = dummyOf(game.fight.monsters[0])
      monster.health = 1
      orders.act('strike', monster)
      play(STEP)
      orders.act(id, isAimed ? monster : undefined)
      play(1)
      expect(monster.isAlive).toBe(false)
      expect(game.run.rests.has(id)).toBe(isDone)
    }
  })

  it('ends as its monster goes where nothing finds it', () => {
    start('fighter', [put('monolith', 17, 6)])
    const { fight, hero } = game
    const monster = dummyOf(fight.monsters[0])
    orders.act('strike', monster)
    play(0.5)
    expect(hero.isOnTheMove).toBe(true)
    vi.spyOn(monster, 'canBeHit', 'get').mockReturnValue(false)
    play(2 * STEP)
    expect(hero.isOnTheMove).toBe(false)
    expect(fight.foe).toBeUndefined()
  })

  it('he has not learned is refused at once and leaves one that waits', () => {
    start('wizard', [put('skel', 14, 6)], { level: 3 })
    orders.actWith(0, dummyOf(game.fight.monsters[0]))
    play(STEP)
    orders.act('shield')
    orders.act('step')
    expect(show.play).toHaveBeenLastCalledWith('tink')
    play(1)
    expect(game.run.until.shield).toBeGreaterThan(0)
  })

  it.each([
    ['fighter', 'cleave', 'wind', 'cleave'],
    ['wizard', 'firebolt', 'shield', 'fireball'],
  ] as const)(
    'of a %s in the middle of %s: %s waits on, though a %s comes to nothing',
    (...given) => {
      const [cls, first, waiting, vain] = given
      start(cls, [put('skel', 11, 6)])
      orders.act(first, dummyOf(game.fight.monsters[0]))
      game.run.resource = 10
      play(2 * STEP)
      orders.act(waiting)
      orders.act(vain)
      play(1)
      expect(game.run.rests.has(waiting)).toBe(true)
    }
  )

  it('has its turn when the later one was for a monster that the swing kills', () => {
    start('fighter', [put('skel', 11, 6)])
    const monster = dummyOf(game.fight.monsters[0])
    monster.health = 1
    orders.act('strike', monster)
    play(STEP)
    orders.act('wind')
    orders.act('cleave', monster)
    play(1)
    expect(monster.isAlive).toBe(false)
    expect(game.run.rests.has('wind')).toBe(true)
  })

  it('he walks up for is not taken back by the first one still held', () => {
    start('fighter', [put('skel', 15, 6)])
    const monster = dummyOf(game.fight.monsters[0])
    hold(STEP, monster)
    orders.act('cleave', monster)
    hold(3, monster)
    expect(burstsOf('sweep')).toHaveLength(1)
  })

  it('a right click repeats is the last one but his first', () => {
    start('wizard', [put('skel', 14, 6)])
    orders.act('shield')
    play(1)
    orders.actWith(0, dummyOf(game.fight.monsters[0]))
    play(1)
    orders.repeat()
    play(1)
    expect(burstsOf('ward')).toHaveLength(2)
  })
})

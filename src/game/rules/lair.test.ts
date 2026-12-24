import { beforeEach, describe, expect, it, vi } from 'vitest'
import { found } from '../../__tests__/found'
import { HALL, HERO, playFor, put, show, startFight } from '../../__tests__/fight'
import { centreOf, distance } from '../iso'
import type { Run } from '../run'
import { isOpen, type LevelObject } from '../world/level'
import type { Fight } from './fight'
import type { Hero } from './hero'
import type { Monster } from './monster'

let run: Run
let hero: Hero
let fight: Fight
let inSight: Uint8Array
let keeper: Monster
let seals: LevelObject[]
let hoard: LevelObject

function start(rows = HALL) {
  seals = [6, 7].map((y) => ({ kind: 'seal', x: 0, y }))
  hoard = { kind: 'chestOpen', x: 19, y: 1, content: 'contact', hidden: true }
  const monsters = [{ ...put('monolith', 15, 6), isFinal: true }]
  ;({ run, hero, fight, inSight } = startFight('fighter', monsters, {
    rows,
    objects: [...seals, hoard],
  }))
  keeper = found(fight.monsters[0], 'keeper')
}

const play = (seconds: number) => playFor(seconds, { run, fight }, (dt) => hero.update(dt, null))
const kinds = () => fight.monsters.filter(({ isAlive }) => isAlive).map(({ kind }) => kind)
// One blow of a hero it does not strike back, at so much health
const strike = (health: number) => {
  keeper.daze(1000)
  hero.moveTo({ x: keeper.x - 1.2, y: keeper.y })
  Object.assign(run, { level: 1, health: 30 })
  run.rests.clear()
  keeper.health = health
  fight.use('strike', keeper)
  play(0.5)
}

beforeEach(() => start())

describe('the seal', () => {
  beforeEach(() => {
    run.isSealOpen = false
    run.level = 3
  })

  it('breaks a moment after level 4', () => {
    fight.lair.isReady = true
    const remake = vi.spyOn(fight.ways, 'remake')
    play(5)
    run.level = 4
    play(2.5)
    expect(run.isSealOpen).toBe(false)
    play(0.2)
    expect(run.isSealOpen).toBe(true)
    expect(seals.every(({ hidden }) => hidden)).toBe(true)
    expect(show.play).toHaveBeenCalledWith('door')
    expect(show.change).toHaveBeenCalledTimes(1)
    expect(remake).toHaveBeenCalledTimes(1)
  })

  it('waits for the pictures of what is behind it', () => {
    run.level = 4
    play(5)
    expect(run.isSealOpen).toBe(false)
    fight.lair.isReady = true
    play(0.1)
    expect(run.isSealOpen).toBe(true)
  })

  it('keeps the one behind it out of his aim', () => {
    expect(fight.seen).toEqual([])
    run.isSealOpen = true
    expect(fight.seen).toEqual([keeper])
  })
})

describe('the keeper of the lair', () => {
  it('is tougher than its kind, and wakes when it sees him past the open seal', () => {
    expect(keeper.maxHealth).toBe(306)
    run.isSealOpen = false
    play(1)
    run.isSealOpen = true
    expect(fight.keeper).toBeUndefined()
    play(0.1)
    expect(fight.keeper).toBe(keeper)
    expect(show.play).toHaveBeenCalledWith('roar')
  })

  it('keeps its readout within twelve cells though he does not see it', () => {
    keeper.daze(1000)
    inSight.fill(0)
    for (const [away, target] of [
      [11.9, keeper],
      [12.1, undefined],
    ] as const) {
      hero.moveTo({ x: keeper.x - away, y: keeper.y })
      expect(fight.keeper).toBe(target)
    }
  })

  it('is dazed for less than a second', () => {
    hero.moveTo({ x: keeper.x - 1.2, y: keeper.y })
    keeper.daze(1000)
    fight.use('shove', keeper)
    play(0.4)
    expect(keeper.state).toBe('stunned')
    play(0.8)
    expect(keeper.state).not.toBe('stunned')
  })

  it('calls for help past half its health, once', () => {
    strike(200)
    expect(kinds()).toEqual(['monolith'])
    strike(154)
    expect(kinds()).toEqual(['monolith', 'zombie', 'zombie', 'archer', 'spider'])
    expect(fight.monsters.every(({ isAwake }) => isAwake)).toBe(true)
    strike(100)
    expect(kinds()).toHaveLength(5)
  })

  it('swings the arm that has room', () => {
    const swingBeside = (wall: number) => {
      start(HALL.map((row, y) => (y === wall ? '#'.repeat(row.length) : row)))
      hero.moveTo({ x: 13.5, y: 6.5 })
      for (let step = 0; step < 100 && keeper.state !== 'attacking'; step++) play(0.05)
      expect(keeper.state).toBe('attacking')
      return keeper.swing
    }
    // He is to its west: its right hand is to the north
    expect(swingBeside(5)).toBe('attack2')
    expect(swingBeside(7)).toBe('attack')
  })

  it('breaks into three once it lies, and leaves the hoard though he dies right then', () => {
    strike(1)
    expect(keeper.isAlive).toBe(false)
    expect(kinds()).toEqual([])

    run.health = 0
    hero.fall()
    play(0.5)
    expect(kinds()).toEqual(['micro', 'micro', 'micro'])
    expect(hoard.hidden).toBe(true)
    play(3)
    fight.revive()
    play(0.1)
    expect(hoard.hidden).toBe(false)
    expect(show.play).toHaveBeenCalledWith('win')
  })

  it('leaves the hoard once nobody stands in its place, which closes then', () => {
    strike(1)
    hero.moveTo({ x: 18.8, y: 1.5 })
    play(5)
    expect(hoard.hidden).toBe(true)
    const golem = found(fight.monsters[1], 'golem')
    golem.daze(1000)
    // Only its side reaches into the cell
    Object.assign(golem, { x: hoard.x - 0.1, y: hoard.y + 0.5 })
    hero.moveTo({ x: 18.5, y: 1.5 })
    play(0.1)
    expect(hoard.hidden).toBe(true)
    golem.enter('dead')
    show.change.mockClear()
    const remake = vi.spyOn(fight.ways, 'remake')
    play(0.1)
    expect(hoard.hidden).toBe(false)
    expect(isOpen(fight.level, hoard.x, hoard.y)).toBe(false)
    expect(show.change).toHaveBeenCalledTimes(1)
    expect(remake).toHaveBeenCalledTimes(1)
  })

  it('has nothing fall where the hoard will stand', () => {
    const there = centreOf(hoard)
    for (const x of [there.x, hoard.x - 0.1]) fight.loot.drop(['potion'], { x, y: there.y }, there)
    expect(fight.loot.drops.map((drop) => distance(drop, there))).toEqual([1, 1])
  })

  it('sleeps again after his death, with its wounds, until he is back', () => {
    strike(200)
    const { health } = keeper
    run.health = 0
    hero.fall()
    fight.revive()
    expect(keeper).toMatchObject({ state: 'asleep', health })
    expect(run.isSealOpen).toBe(true)
    expect(hero).toMatchObject(HERO)
    play(1)
    expect(keeper.isAwake).toBe(false)
    inSight.fill(1)
    play(0.1)
    expect(keeper.isAwake).toBe(true)
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { found } from '../../__tests__/found'
import { startRun } from '../../__tests__/run'
import { centreOf, type Point } from '../iso'
import { createRun, type Run } from '../run'
import type { MapView, Vitals } from '../types'
import { generate } from '../world/generate'
import { indexAt, WATER, type Level } from '../world/level'
import { Drop } from './loot'
import { Monster } from './monster'
import { Report, type Pointable } from './report'

const level = generate(1, 'crypt', { projects: 3 })
const CELLS = level.width * level.height

const on = {
  hud: vi.fn(),
  target: vi.fn(),
  map: vi.fn(),
  banner: vi.fn(),
  toast: vi.fn(),
  figure: vi.fn(),
  died: vi.fn(),
}

const roomOf = (role: string) =>
  found(
    level.rooms.find((room) => room.role === role),
    role
  )
const objectOf = (kind: string) =>
  found(
    level.objects.find((object) => object.kind === kind && object.content),
    kind
  )

const HOME = centreOf({ x: level.entrance.cx, y: level.entrance.cy })

let run: Run
let explored: Uint8Array
let inSight: Uint8Array
let walls: Set<number>
let report: Report
let foes: Point[]

const reportOn = (of: Level) =>
  new Report(on, of, { explored, inSight, walls }, () => foes, run.level)
const update = (hero: Point = HOME, target?: Pointable, dt = 1) =>
  report.update(dt, run, hero, target)
const lastMap = () => on.map.mock.lastCall?.[0] as MapView

beforeEach(() => {
  run = startRun()
  explored = new Uint8Array(CELLS)
  inSight = new Uint8Array(CELLS)
  walls = new Set()
  foes = []
  report = reportOn(level)
})

describe('Report', () => {
  it('tells the figures once, and again only when a shown one changes', () => {
    update()
    update()
    expect(on.hud.mock.calls).toEqual([
      [
        {
          health: 26,
          maxHealth: 26,
          resource: 20,
          maxResource: 20,
          level: 1,
          experience: 0,
          potions: 2,
          scrolls: 0,
          second: 'missile',
          rests: {},
        },
      ],
    ])

    run.health = 25.4
    run.resource = 20.9
    update()
    expect(on.hud).toHaveBeenCalledTimes(1)

    run.health = 24.9
    update()
    expect(on.hud).toHaveBeenLastCalledWith(expect.objectContaining({ health: 25 }))
  })

  it('tells what helps him, for as long as it does', () => {
    run.until.surge = 5
    for (const time of [0, 4, 6]) {
      run.time = time
      update()
    }
    expect(on.hud.mock.calls.map(([vitals]) => (vitals as Vitals).aid)).toEqual([
      'surge',
      undefined,
    ])
  })

  it('tells what his globes hold by his class and his level', () => {
    run = startRun('fighter')
    run.level = 3
    update()
    expect(on.hud).toHaveBeenCalledWith(
      expect.objectContaining({ health: 34, maxHealth: 56, maxResource: 30, level: 3 })
    )
  })

  it('tells when an ability starts to rest and when it is ready, and nothing in between', () => {
    update()
    on.hud.mockClear()
    const rest = { from: 10, until: 10.5 }
    run.rests.set('firebolt', rest)
    for (const time of [10, 10.2, 10.4, 10.5, 10.7]) {
      run.time = time
      update()
    }
    const told = on.hud.mock.calls.map(([vitals]) => (vitals as Vitals).rests)
    expect(told).toEqual([{ firebolt: rest }, {}])

    // The next one starts in the picture that ends the last
    run.rests.set('firebolt', { from: 11, until: 11.5 })
    run.time = 11
    update()
    run.rests.set('firebolt', { from: 11.5, until: 12 })
    run.time = 11.5
    update()
    expect(on.hud).toHaveBeenCalledTimes(4)
  })

  it('names the object the hero is at, and says when there is none', () => {
    update()
    expect(on.target).not.toHaveBeenCalled()
    update(HOME, objectOf('rack'))
    update(HOME, objectOf('rack'))
    expect(on.target.mock.calls).toEqual([[{ title: 'Weapon rack', about: 'Skills' }]])
    update(HOME, objectOf('shrine'))
    expect(on.target).toHaveBeenLastCalledWith({ title: 'Coffee shrine', about: undefined })
    update()
    expect(on.target).toHaveBeenLastCalledWith(undefined)
  })

  it('calls a sleeping mimic what it calls a chest', () => {
    const projects = level.objects.filter(({ content }) => content === 'project')
    const mimic = projects.find((object) => object.mimic)
    update(
      HOME,
      projects.find((object) => !object.mimic)
    )
    update()
    update(HOME, mimic)
    const [chest, , told] = on.target.mock.calls
    expect(told).toEqual(chest)
  })

  it('names a monster with its health, again at every wound', () => {
    const skeleton = new Monster({ kind: 'skel', x: 1, y: 1 }, run.random)
    update(HOME, skeleton)
    update(HOME, skeleton)
    skeleton.health = 9
    update(HOME, skeleton)
    const told = { title: 'Legacy Code', about: 'Skeleton', maxHealth: 17, isFinal: false }
    expect(on.target.mock.calls).toEqual([[{ ...told, health: 17 }], [{ ...told, health: 9 }]])
  })

  it('names what lies on the floor', () => {
    update(HOME, new Drop('potion', HOME))
    expect(on.target).toHaveBeenLastCalledWith({
      title: 'Hotfix Potion',
      about: 'Potion of Greater Healing',
    })
    update(HOME, new Drop('creep', HOME))
    expect(on.target).toHaveBeenLastCalledWith({
      title: 'Painted miniature',
      about: 'Scope Creep',
    })
  })

  it('tells of each figure picked up, one at a time', () => {
    run.figures.push('creep', 'dragon')
    update()
    // Redrawn while the game is paused
    update(HOME, undefined, 0)
    expect(on.figure.mock.calls).toEqual([['creep']])
    update()
    update()
    expect(on.figure.mock.calls).toEqual([['creep'], ['dragon']])
  })

  it('shows the monsters he sees on the map, and sends it again as they move', () => {
    const skeleton = new Monster({ kind: 'skel', x: 1, y: 1 }, run.random)
    foes.push(skeleton)
    update()
    expect(lastMap().foes).toEqual([{ x: 1.5, y: 1.5 }])

    on.map.mockClear()
    update()
    expect(on.map).not.toHaveBeenCalled()
    skeleton.x += 0.2
    update()
    expect(lastMap().foes).toEqual([{ x: 1.7, y: 1.5 }])
  })

  it('shows a banner for a room found, once in a run, and none for a room without a name', () => {
    for (const role of ['entrance', 'library', 'shrine']) {
      run.roomsFound.add(roomOf(role).index)
      update(HOME, undefined, 5)
      update(HOME, undefined, 5)
    }
    expect(on.banner.mock.calls).toEqual([
      [{ title: 'The descent', about: 'Who I am' }],
      [{ title: 'The library', about: 'About me' }],
    ])
  })

  it('shows the banners of a room and of the levels it brings one after another', () => {
    run.roomsFound.add(roomOf('library').index)
    run.level = 3
    const seen = Array.from({ length: 60 }, () => {
      update(HOME, undefined, 0.1)
      return on.banner.mock.calls.length
    })
    expect(on.banner.mock.calls).toEqual([
      [{ title: 'The library', about: 'About me' }],
      [{ title: 'Level 2', about: 'Magic Missile learned' }],
      [{ title: 'Level 3', about: 'Shield learned' }],
    ])
    // Each for as long as the page shows one
    expect([1, 2, 3].map((count) => seen.indexOf(count))).toEqual([0, 22, 44])
  })

  it('says what a scroll does when he picks one up, not when he casts it', () => {
    update()
    run.scrolls = 1
    update()
    update()
    run.scrolls = 0
    update()
    expect(on.toast.mock.calls).toEqual([
      ['info', 'Scroll of Friday Deploy: Casts Fireball once. What could go wrong.'],
    ])
  })

  it('tells of his death once he lies still, and of the next one', () => {
    const lie = (downFor?: number) => report.update(0.1, run, { ...HOME, downFor }, undefined)
    lie(1.2)
    expect(on.died).not.toHaveBeenCalled()
    lie(1.3)
    lie(1.4)
    expect(on.died).toHaveBeenCalledTimes(1)
    lie()
    lie(1.3)
    expect(on.died).toHaveBeenCalledTimes(2)
  })

  it('says why the seal is closed each time the hero comes up to it', () => {
    const cell = found(level.seal[0], 'seal')
    update(centreOf(cell))
    update(centreOf(cell))
    expect(on.toast.mock.calls).toEqual([
      ['info', 'The seal holds. It opens for a level 4 wizard.'],
    ])
    update()
    update(centreOf(cell))
    expect(on.toast).toHaveBeenCalledTimes(2)

    // Its pictures may still be on their way then
    update()
    run.level = 4
    update(centreOf(cell))
    expect(on.toast).toHaveBeenCalledTimes(2)
  })

  it('shows a banner when the seal breaks and when the hoard opens', () => {
    const hoard = objectOf('chestOpen')
    run.isSealOpen = true
    update()
    hoard.hidden = false
    update(HOME, undefined, 5)
    update(HOME, undefined, 5)
    hoard.hidden = true
    expect(on.banner.mock.calls).toEqual([
      [{ title: 'The seal breaks', about: "Ashmaw's lair" }],
      [{ title: 'Ashmaw falls', about: 'The hoard is open' }],
    ])
  })

  it('shows no banner of a level or of the seal to one who starts in front of a boss', () => {
    run = createRun({ cls: 'wizard', seed: 1, setting: 'crypt', boss: 'monolith' })
    report = reportOn(generate(1, 'crypt', { projects: 3, boss: 'monolith' }))
    update()
    update(HOME, undefined, 5)
    expect(on.banner).not.toHaveBeenCalled()
  })

  it('says what a cup at the shrine filled, or that the pot is empty', () => {
    report.tellShrine(run, true)
    expect(on.toast).toHaveBeenLastCalledWith('success', 'Fresh coffee. Health and mana restored.')
    report.tellShrine(run, false)
    const empty = 'The pot is empty. It refills within 60 seconds.'
    expect(on.toast).toHaveBeenLastCalledWith('info', empty)
  })

  it('draws the map as the hero knows it', () => {
    const { x, y } = level.entrance
    const corner = indexAt(level, x, y)
    const rock = level.floor.indexOf(null)
    explored[corner] = explored[corner + 1] = explored[corner - 1] = explored[rock] = 1
    inSight[corner] = 1
    walls.add(corner - 1)
    update()

    const { cells, hero, width, height } = lastMap()
    expect({ width, height }).toEqual({ width: level.width, height: level.height })
    expect(hero).toEqual(HOME)
    expect([cells[corner - 1], cells[corner], cells[corner + 1]]).toEqual(['wall', 'lit', 'floor'])
    expect(cells.filter(Boolean)).toHaveLength(3)
  })

  it('draws water as such, in sight or not', () => {
    const swamp = generate(1, 'swamp', { projects: 3 })
    const water = swamp.floor.flatMap((kind, cell) => (kind === WATER ? [cell] : [])).slice(0, 2)
    for (const cell of water) explored[cell] = 1
    inSight[water[0] ?? 0] = 1
    report = reportOn(swamp)
    update()
    expect(water.map((cell) => lastMap().cells[cell])).toEqual(['water', 'water'])
  })

  it('marks the objects found, dimmer once read, and never the hidden hoard', () => {
    explored.fill(1)
    update()
    const readable = level.objects.filter(({ content }) => content)
    expect(lastMap().marks).toHaveLength(readable.length - 1)
    expect(lastMap().marks.some(({ isRead }) => isRead)).toBe(false)

    const sign = objectOf('sign')
    run.objectsRead.add(sign)
    update()
    expect(lastMap().marks.filter(({ isRead }) => isRead)).toEqual([
      { ...centreOf(sign), isRead: true },
    ])

    // The hoard's comes though all stand still
    const hoard = objectOf('chestOpen')
    hoard.hidden = false
    update()
    hoard.hidden = true
    expect(lastMap().marks).toHaveLength(readable.length)
  })

  it('sends the map five times a second while the hero moves', () => {
    for (let picture = 0; picture < 60; picture++)
      update({ x: HOME.x + picture / 100, y: HOME.y }, undefined, 1 / 60)
    expect(on.map.mock.calls.length).toBeGreaterThanOrEqual(5)
    expect(on.map.mock.calls.length).toBeLessThanOrEqual(6)
  })
})

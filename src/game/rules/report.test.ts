import { beforeEach, describe, expect, it, vi } from 'vitest'
import { centreOf, type Point } from '../iso'
import { createRun, type Run } from '../run'
import type { MapView } from '../types'
import { generate } from '../world/generate'
import { indexAt, type LevelObject } from '../world/level'
import { Report } from './report'

const level = generate(1, 'crypt', { projects: 3 })
const CELLS = level.width * level.height

const on = { hud: vi.fn(), target: vi.fn(), map: vi.fn(), card: vi.fn(), toast: vi.fn() }

const roomOf = (role: string) => {
  const room = level.rooms.find((other) => other.role === role)
  if (!room) throw new Error(`No ${role}`)
  return room
}
const objectOf = (kind: string) => {
  const object = level.objects.find((other) => other.kind === kind && other.content)
  if (!object) throw new Error(`No ${kind}`)
  return object
}
const middleOf = ({ cx, cy }: { cx: number; cy: number }): Point => centreOf({ x: cx, y: cy })

const HOME = middleOf(level.entrance)

let run: Run
let explored: Uint8Array
let inSight: Uint8Array
let walls: Set<number>
let report: Report

const update = (hero: Point = HOME, target?: LevelObject, dt = 1) =>
  report.update(dt, run, hero, target)
const lastMap = () => on.map.mock.lastCall?.[0] as MapView

beforeEach(() => {
  run = createRun({ cls: 'wizard', seed: 1, setting: 'crypt' })
  explored = new Uint8Array(CELLS)
  inSight = new Uint8Array(CELLS)
  walls = new Set()
  report = new Report(on, level, { explored, inSight, walls })
})

describe('Report', () => {
  it('tells the figures once, and again only when a shown one changes', () => {
    update()
    update()
    expect(on.hud.mock.calls).toEqual([
      [{ health: 26, maxHealth: 26, resource: 20, maxResource: 20 }],
    ])

    run.health = 25.4
    run.resource = 20.9
    update()
    expect(on.hud).toHaveBeenCalledTimes(1)

    run.health = 24.9
    update()
    expect(on.hud).toHaveBeenLastCalledWith(expect.objectContaining({ health: 25 }))
  })

  it('tells the figures of another class', () => {
    update()
    run = createRun({ ...run, cls: 'fighter' })
    update()
    expect(on.hud).toHaveBeenLastCalledWith(expect.objectContaining({ health: 34, maxHealth: 34 }))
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

  it('has a name for every object a visitor can read', () => {
    for (const object of level.objects.filter(({ content }) => content)) {
      update()
      update(HOME, object)
      expect(on.target, object.kind).toHaveBeenLastCalledWith(
        expect.objectContaining({ title: expect.any(String) as string })
      )
    }
  })

  it('shows a card for a room found, once in a run, and none for a room without a name', () => {
    update()
    update(middleOf(roomOf('library')))
    update(middleOf(roomOf('shrine')))
    update()
    expect(on.card.mock.calls).toEqual([
      [{ title: 'The descent', about: 'Who I am' }],
      [{ title: 'The library', about: 'About me' }],
    ])
    expect(run.roomsFound.size).toBe(3)
  })

  it('says why the seal is closed each time the hero comes up to it', () => {
    const [cell] = level.seal
    if (!cell) throw new Error('No seal')
    update(centreOf(cell))
    update(centreOf(cell))
    expect(on.toast.mock.calls).toEqual([
      ['info', 'The seal holds. It opens for a level 4 wizard.'],
    ])
    update()
    update(centreOf(cell))
    expect(on.toast).toHaveBeenCalledTimes(2)

    update()
    run.isSealOpen = true
    update(centreOf(cell))
    expect(on.toast).toHaveBeenCalledTimes(2)
  })

  it('says what a cup at the shrine filled, or that the pot is empty', () => {
    report.tellShrine(run, true)
    expect(on.toast).toHaveBeenLastCalledWith('success', 'Fresh coffee. Health and mana restored.')
    report.tellShrine(run, false)
    expect(on.toast).toHaveBeenLastCalledWith('info', 'The pot is empty. It refills in a minute.')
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
  })

  it('sends the map five times a second while the hero moves, and not while he stands', () => {
    for (let picture = 0; picture < 60; picture++)
      update({ x: HOME.x + picture / 100, y: HOME.y }, undefined, 1 / 60)
    expect(on.map.mock.calls.length).toBeGreaterThanOrEqual(5)
    expect(on.map.mock.calls.length).toBeLessThanOrEqual(6)

    update(HOME)
    on.map.mockClear()
    update(HOME)
    expect(on.map).not.toHaveBeenCalled()
  })
})

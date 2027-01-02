import { describe, expect, it, vi } from 'vitest'
import { penFor } from '../../__tests__/pen'
import { BOSS_KINDS } from '../world/bosses'
import { MONSTER_SHEETS, paceOf } from './sheets'
import { Turntable } from './turntable'

// What is painted on a stage of that size: the frame of the sheet, or undefined while its page is missing
function look(table: Turntable, files = table.urls.length, size = { width: 800, height: 640 }) {
  const images = table.urls.slice(0, files).map((src) => Object.assign(new Image(), { src }))
  const drawImage = vi.fn()
  const setTransform = vi.fn()
  const translate = vi.fn()
  table.draw(penFor(size as HTMLCanvasElement, { drawImage, setTransform, translate }), images)
  // The boss is cut out of a page that is not the floor's
  const body = drawImage.mock.calls.find(
    ([image]) => image instanceof Image && image !== images[0]
  ) as [HTMLImageElement, number, number] | undefined
  return {
    body: body?.slice(1, 3),
    zoom: setTransform.mock.calls[0]?.[0] as number,
    // How far to the right of its feet each flame is
    fires: translate.mock.calls.map(([x]) => x as number),
  }
}

describe('Turntable', () => {
  it.each(BOSS_KINDS)(
    'plays all %s can do to its end, rests there unless it goes round, and starts over',
    (kind) => {
      const table = new Turntable(kind)
      for (const animation of Object.keys(MONSTER_SHEETS[kind].meta.anims)) {
        const { count, fps, isRound } = paceOf(kind, animation)
        const rest = animation === 'die' ? 14 : 6
        const lasts = (isRound ? count : count + rest) / fps
        table.play(animation)
        const first = look(table).body
        expect(first).toBeDefined()
        expect(table.update(lasts - 0.01)).toBe(false)
        const last = look(table).body
        expect(table.update(0.02)).toBe(true)
        expect(look(table).body).toEqual(isRound ? first : last)
        expect(table.update(0.02)).toBe(false)
        expect(look(table).body).toEqual(first)
      }
    }
  )

  it('asks for a new picture only when there is one', () => {
    const table = new Turntable('reviewer')
    // It breathes at three pictures a second
    expect(table.next).toBeCloseTo(1 / 3)
    table.update(0.25)
    expect(table.next).toBeCloseTo(1 / 3 - 0.25)
    // Eight pictures in 0.8 s, and six more on the last of them
    table.play('attack')
    table.update(0.71)
    expect(table.next).toBeCloseTo(0.69)
  })

  it('breathes fire in every picture, from its mouth on, and turns it along', () => {
    const table = new Turntable('dragon')
    table.play('breath')
    table.update(0.2)
    expect(look(table).fires).toEqual([])
    table.update(0.3)
    expect(table.next).toBe(0)
    const { fires } = look(table)
    expect(fires.length).toBeGreaterThan(20)
    expect(Math.max(...fires)).toBeLessThan(0)
    table.turn(4)
    expect(Math.min(...look(table).fires)).toBeGreaterThan(0)
    // Its jaws are shut, and the last flame is out
    for (let i = 0; i < 20; i++) table.update(0.1)
    expect(look(table).fires).toEqual([])
    expect(table.next).toBeGreaterThan(0)
  })

  it('shows another side with each turn, the first again after eight', () => {
    const table = new Turntable('angel')
    const sides = Array.from({ length: 9 }, () => {
      const side = JSON.stringify(look(table).body)
      table.turn(1)
      return side
    })
    expect(new Set(sides).size).toBe(8)
    expect(sides[8]).toBe(sides[0])
  })

  it('draws it as large as it fits in whole pixels, and smaller where it does not fit', () => {
    const zoomOf = (kind: 'dragon' | 'reviewer', width: number, height: number) =>
      look(new Turntable(kind), undefined, { width, height }).zoom
    // Of his frames 160 high the pictures fill 86, of its 306 they fill 301
    expect(zoomOf('reviewer', 800, 640)).toBe(7)
    expect(zoomOf('dragon', 815, 611)).toBe(2)
    expect(zoomOf('dragon', 386, 400)).toBe(1)
    expect(zoomOf('dragon', 193, 400)).toBe(0.5)
  })

  it('draws nothing before the page is there', () => {
    const table = new Turntable('dragon')
    table.play('die')
    // Its floor and four pages, of which a fall is on the last
    expect(table.filesFor('idle')).toBe(2)
    expect(table.filesFor('die')).toBe(5)
    expect(look(table, 4).body).toBeUndefined()
    expect(look(table, 5).body).toBeDefined()
  })
})

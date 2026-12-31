import { grit, sparks } from '../../art/bursts'
import { INK } from '../../art/palette'
import type { Picture } from '../../art/pictures'
import { along, stepAt, TURN, type Point } from '../../iso'
import type { Act } from '../../rules/act'
import { groundKey, groundOf, GROUNDS, strew, type Ground } from '../debris'
import { chanceOf } from './tones'

// What flies as the iron meets the floor: grit, sparks, and pieces of it that lie there for a while

const COUNT = 13
// By the kind of a piece, so many of them, where its corners are, across and down from 0 to 1
const KINDS = 5
const CORNERS = [
  [0, 0.45],
  [0.4, 0],
  [1, 0.3],
  [0.65, 1],
  [0.15, 0.9],
] as const

// wide: in pixels, speed: cells a second, seconds: until it lies; none before the hole, where it would hide it
const PIECES = Array.from({ length: COUNT }, (_, i) => ({
  way: stepAt(((i + 0.8 * chanceOf(i + 13)) / COUNT) * TURN),
  kind: i % KINDS,
  wide: 7 + Math.round(chanceOf(i * 7 + 13) ** 2 * 13),
  speed: 2 + 3.5 * chanceOf(i * 3 + 13),
  seconds: 0.38 + 0.12 * chanceOf(i + 3),
})).filter(({ way }) => way.x + way.y <= 1)

export const throwGrit = (act: Act, at: Point, count: number, up = 70) =>
  strew(act, grit(groundOf(act, at).slice(1), count, [30, 130], up), at, 4)
export const throwSparks = (act: Act, at: Point, height: number, count: number) =>
  act.show.burst(sparks(count, [40, 150], 40), at, height)

// Its broken sides are dark
const piecePicture = (act: Act, ground: Ground, kind: number, wide: number): Picture =>
  act.picture(`piece-${ground}-${kind}-${wide}`, wide + 6, wide + 6, (px) => {
    const tones = GROUNDS[ground]
    const tall = wide * (0.35 + 0.25 * chanceOf(kind))
    const lean = 1.4 * chanceOf(kind + 7) - 0.7
    const thick = 2 + (wide >> 2)
    const face = (down: number) =>
      CORNERS.map(([x, y], i) => {
        const across = 0.75 * x + 0.25 * chanceOf(kind * 5 + i)
        const top = wide + 2 - thick - tall + down
        return [3 + wide * across, top + tall * (y + lean * (across - 0.5))] as const
      })
    for (let down = thick; down >= 0; down--)
      px.polygon(face(down), tones[down > 1 ? 0 : down ? 1 : 2])
    const [left = [0, 0], back = [0, 0]] = face(0)
    px.line(...left, ...back, tones[3]).outline(INK)
  })

export const piecePictures = (act: Act, at: Point) =>
  PIECES.map(({ kind, wide }) => piecePicture(act, groundKey(act, at), kind, wide))

// Gives the pieces, which lie there until one takes them away
export const throwUp = (act: Act, at: Point) =>
  PIECES.map(({ way, kind, wide, speed, seconds }) => {
    const from = along(at, way, 0.9)
    throwSparks(act, from, 6, 4)
    throwGrit(act, from, 5, 130)
    return act.put(piecePicture(act, groundKey(act, at), kind, wide), {
      ...from,
      vx: way.x * speed,
      vy: way.y * speed,
      rise: 160 / seconds,
      gravity: 320 / seconds ** 2,
      walls: 0.2,
      onLand: (piece) => void Object.assign(piece, { vx: 0, vy: 0 }),
    })
  })

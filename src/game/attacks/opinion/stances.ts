import { INK } from '../../art/palette'
import { originIn, type Around } from '../../art/pictures'
import type { Px } from '../../art/px'
import { stillOf } from '../../art/sheets'
import {
  along,
  angleOf,
  distance,
  mix,
  ORIGIN,
  stepAt,
  toScreen,
  towards,
  TURN,
  wayOf,
  wrap,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import { SHEET } from './knights'

// How the two stand as they close in on the hero, and what their weapons look like as they come down

// One of their pictures: the attack, and its number in it
type Shot = readonly [animation: string, picture: number]

// All pixels are to the right of his foot and up
interface Stance {
  // Drawn back, and where the head of his weapon is then
  coil: Shot
  tip: Point
  // Bent over the blow, how far that reaches in cells, and the radians he leans to the right
  blow: Shot
  arm: number
  lean: number
  // Where his hands are then, in the pictures that show no weapon
  hands?: Point
}

// By the direction he faces
const STANCES: readonly Stance[] = [
  {
    coil: ['attack', 3],
    tip: { x: -17, y: 46 },
    blow: ['attack2', 4],
    arm: 1.3,
    lean: -0.1,
    hands: { x: -7, y: 17 },
  },
  {
    coil: ['attack2', 3],
    tip: { x: 21, y: 40 },
    blow: ['attack2', 5],
    arm: 1.2,
    lean: 0,
    hands: { x: 2, y: 15 },
  },
  {
    coil: ['attack2', 3],
    tip: { x: 9, y: 46 },
    blow: ['attack', 4],
    arm: 1.3,
    lean: 0.1,
    hands: { x: 8, y: 18 },
  },
  { coil: ['attack2', 3], tip: { x: -10, y: 45 }, blow: ['attack', 4], arm: 1, lean: 0.17 },
  { coil: ['attack2', 3], tip: { x: -22, y: 39 }, blow: ['attack', 4], arm: 1.4, lean: 0.17 },
  { coil: ['attack', 2], tip: { x: 19, y: 38 }, blow: ['attack', 5], arm: 1.2, lean: 0 },
  { coil: ['attack', 2], tip: { x: 20, y: 44 }, blow: ['attack2', 5], arm: 1.55, lean: -0.17 },
  { coil: ['attack', 2], tip: { x: 8, y: 51 }, blow: ['attack2', 5], arm: 1, lean: -0.17 },
]
export const stanceOf = ({ direction }: Pick<Actor, 'direction'>) => STANCES[direction] as Stance

// The steel of their weapons, from dark to light
const TONES = { a: '#2b3440', b: '#55636f', c: '#8794a2', d: '#c3ced8', e: '#f4f8ff' } as const
// The head of a mace as far as it stands out of the stone, and a fist, each letter one of those
const MACE = [
  '......d......',
  '..d..adb..c..',
  '..adacdcacb..',
  '...ddacacb...',
  '.aedcacbabba.',
  'ddddcacbabbbb',
  '.aedcacbabba.',
  '...dcacbab...',
]
const FIST = ['.ccb.', 'cdcbb', 'ccbba', '.bba.']

function inTones(px: Px, left: number, top: number, rows: readonly string[]) {
  for (const [letter, tone] of Object.entries(TONES))
    px.dots(
      left,
      top,
      rows.map((row) => row.replace(/[a-e]/g, (dot) => (dot === letter ? '#' : '.'))),
      tone
    )
}

// A mace whose head is in the stone in the middle of the picture, its haft rising to two fists so many pixels from there
export const macePicture = (act: Act, x: number, y: number) =>
  act.picture(`mace-${x}-${y}`, 100, 100, (px) => {
    const at = (share: number) =>
      [Math.round(50 + x * share), Math.round(45 + (y + 5) * share)] as const
    const haft = [...at(0), ...at(1)] as const
    px.line(...haft, TONES.b, 2).line(...haft, TONES.c)
    inTones(px, 44, 42, MACE)
    for (const share of [0.7, 1]) {
      const [handX, handY] = at(share)
      inTones(px, handX - 2, handY - 1, FIST)
    }
    px.outline(INK)
  })

// The canvas of a stroke, and where his foot is on it
export const STROKE = { w: 140, h: 115, x: 70, y: 92 }
const SHOULDER = { x: 0, y: -28 }
// What each of its pictures shows of the way down, from the raised steel at 0 to the stone at 1
const STEPS = [
  [0, 0.38],
  [0.3, 1],
] as const
// How much of that each streak trails, from the edge in, and their tones from there on
const STREAKS = [1, 0.8, 0.94, 0.55, 0.84, 0.42, 0.72, 0.34, 0.6]
const FADES = [TONES.e, TONES.d, TONES.c, TONES.b, TONES.a]

// The smear of a heavy head swung round his shoulder down into the stone: bright at the steel, dark and torn behind it
const strokePicture = (act: Act, direction: number, [from, to]: (typeof STEPS)[number]) =>
  act.pictureIn(`stroke-${direction}-${to}`, STROKE, (_, pen) => {
    const { tip, arm } = stanceOf({ direction })
    const bite = toScreen(along(ORIGIN, wayOf(direction), arm))
    const endAt = (at: Point) => ({ angle: angleOf(SHOULDER, at), far: distance(SHOULDER, at) })
    const [raised, down] = [endAt({ x: tip.x, y: -tip.y }), endAt(bite)]
    const side = Math.round(bite.x) < 0 ? -1 : 1
    const sweep = wrap(side * (down.angle - raised.angle), TURN)
    const paint = (long: number, inwards: number) => {
      // Its outer edge is ahead, as a blade's is
      for (let t = to - (to - from) * long; t <= to - 0.016 * inwards; t += 0.002) {
        const far = mix(raised.far, down.far, t) + 9 * Math.sin(Math.PI * t) + 4 - inwards
        const { x, y } = along(SHOULDER, stepAt(raised.angle + side * sweep * t), far)
        const fade = Math.floor(inwards * 0.55 + (4.5 * (to - t)) / (to - from))
        pen.fillStyle = FADES[fade] ?? TONES.a
        pen.fillRect(Math.round(x), Math.round(y), 1, 1)
      }
    }
    for (let i = STREAKS.length - 1; i >= 0; i--) paint(STREAKS[i] ?? 0, i)
  })
export const strokePictures = (act: Act, { direction }: Actor) =>
  [strokePicture(act, direction, STEPS[0]), strokePicture(act, direction, STEPS[1])] as const

// In so many pictures light runs so far up the drawn weapon
const GLINTS = 8
const RUNS = { from: -13, to: 11 }
const HANDS = { x: 0, y: 30 }

export const glintPictures = (act: Act, { direction }: Actor) =>
  Array.from({ length: GLINTS }, (_, step) => {
    const { tip, coil } = stanceOf({ direction })
    const far = mix(RUNS.from, RUNS.to, (step + 0.5) / GLINTS)
    const { x, y } = along(tip, towards(HANDS, tip), far)
    // What is lit of it at a time
    const lit: Around = { w: 6, h: 12, x: 3 - Math.round(x), y: 6 - Math.round(-y) }
    const { w, h } = lit
    const art = act.picture(`glint-${direction}-${step}`, w, h, (_, pen, copy) => {
      const { canvas } = copy(stillOf('opinion', coil[0], direction, coil[1]))
      pen.drawImage(canvas, SHEET.x - lit.x, SHEET.y - lit.y, w, h, 0, 0, w, h)
      pen.globalCompositeOperation = 'source-in'
      pen.fillStyle = '#a9bccf'
      pen.fillRect(0, 0, w, h)
    })
    return { art, origin: originIn(lit) }
  })

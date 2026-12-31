import { oneOf, sparks, within, type Span } from '../../art/bursts'
import { INK } from '../../art/palette'
import { originIn, type Picture } from '../../art/pictures'
import { cornerOf, type Corner } from '../../art/px'
import {
  along,
  angleAlong,
  isAway,
  mix,
  ORIGIN,
  paintedWay,
  placeFrom,
  pointOf,
  stepAt,
  toScreen,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import type { ThingOptions } from '../../rules/things'
import { groundKey, groundOf, isSoil, strew } from '../debris'
import { GORE, NEXT, WAYS } from './body'

// What the claws of its wings and its talons leave in the air, in the floor and on it

// Where one of three talons is after so much of its way, from 0 to 1, in pixels from the place it strikes
type Course = (share: number, talon: number) => Corner

const TALONS = [-1, 0, 1]
// Of the air behind them, from its tail to its head
const TRAIL = ['#6b2a2c', '#b9604e', '#f2b99c', '#fff1dc']
// How much of the way each picture of it shows, and seconds of one
const WINDOWS = [
  [0, 0.6],
  [0.05, 1],
  [0.35, 1],
  [0.72, 1],
] as const
const WINDOW_TIME = 0.035
// The canvas of it, and where on it the place is that it strikes
const AIR = { w: 200, h: 140, x: 100, y: 90 }
// Cells of one of the three pieces of a wound in the floor
const PIECE = 0.85
// Drops and crumbs
const CRUMBS = [['.##.', '###.', '.#..'], ['.##', '##.'], ['##']]
// Of the blood behind him: cells on and aside, and its size
const SMEAR = [
  [-0.35, 0.05, 2.6],
  [-0.2, -0.04, 3.4],
  [0, 0.03, 2.8],
  [0.17, -0.06, 2],
  [0.33, 0.07, 1.4],
  [0.5, -0.02, 1],
] as const

// For what is painted along a way: its number, the pixels to a place so many cells on and to its right, and the cells between two talons
function trackOf(way: Point) {
  const { number, step } = paintedWay(WAYS, way)
  const on = (far: number, right: number) =>
    cornerOf(toScreen(placeFrom(ORIGIN, step, [far, right])))
  return { number, on, isUp: isAway(step), apart: 0.36 + 0.14 * Math.abs(step.x - step.y) }
}

// Three lines along that course: dark tails, and a core that brightens
const trailPictures = (act: Act, name: string, course: Course): Picture[] =>
  WINDOWS.map(([tail, head], n) =>
    act.picture(`${name}-${n}`, AIR.w, AIR.h, (_, pen) => {
      TRAIL.forEach((colour, tone) => {
        pen.fillStyle = colour
        for (const talon of TALONS)
          for (let share = tone * 0.22; share <= 1; share += 0.01) {
            const [x, y] = course(mix(tail, head, share), talon)
            const swell = (talon ? 2.4 : 3.2) * Math.sin(Math.PI * share ** 1.6)
            const thick = Math.round(1 + swell) - Math.max(0, tone - 1)
            const [left, top] = [AIR.x + x - thick / 2, AIR.y + y - thick / 2]
            if (thick > 0) pen.fillRect(Math.round(left), Math.round(top), thick, thick)
          }
      })
    })
  )

// Of the claws on its wing, from its shoulder down through him to the floor beyond
const slashPictures = (act: Act) =>
  trailPictures(act, 'slash', (share, talon) => [
    -30 + 56 * share + talon * 5,
    -52 + 56 * share ** 1.4 - talon * 5,
  ])

// Of its talons, low along its way
function rakePictures(act: Act, way: Point) {
  const { number, on, isUp, apart } = trackOf(way)
  return trailPictures(act, `rake-${number}`, (share, talon) => {
    const [x, y] = on((share - 0.6) * 4, talon * apart)
    // Up the screen the height it comes from would hide how far it comes
    return [x, y - 3 - (isUp ? 6 : 40) * (1 - share) ** 2]
  })
}

function putTrail(act: Act, at: Point, pictures: Picture[], age: number, options: ThingOptions) {
  const artAt = (now: number) =>
    pictures[Math.min(pictures.length - 1, Math.floor(now / WINDOW_TIME))] ?? 'speck'
  const trail = act.put(artAt(age), {
    ...pointOf(at),
    origin: originIn(AIR),
    layer: 'spark',
    z: 14,
    isLit: false,
    life: 0.14,
    each: (thing) => void (thing.art = artAt(thing.age)),
    ...options,
  })
  trail.age = age
}

// There with the wing, not before it
export const slash = (act: Act, at: Point, way: Point) =>
  putTrail(act, at, slashPictures(act), 0.03, { isMirrored: way.x < way.y })
const rake = (act: Act, at: Point, way: Point) =>
  putTrail(act, at, rakePictures(act, way), 0, { scale: act.boss.scale })

// One of three pieces of the wound its talons tear, deepest in the middle one
function gougePicture(act: Act, at: Point, way: Point, piece: number): Picture {
  const { number, on, apart } = trackOf(way)
  const [, , lip] = groundOf(act, at)
  const thickAt = (far: number, talon: number) =>
    Math.round(3.8 - 1.8 * Math.abs(far - talon * 0.12) - 0.9 * Math.abs(talon))
  return act.picture(`gouge-${groundKey(act, at)}-${number}-${piece}`, 80, 56, (_, pen) => {
    for (const [colour, down] of [
      [lip, 1],
      [INK, 0],
    ] as const) {
      pen.fillStyle = colour
      for (const talon of TALONS)
        for (let part = -0.5; part <= 0.5; part += 0.02) {
          const far = piece + part
          const thick = thickAt(far, talon)
          // Its lip is broken
          if (thick < 1 || (down && Math.sin(far * 13 + talon * 2) < -0.1)) continue
          const [x, y] = on(part * PIECE, talon * apart)
          const aside = Math.sin(far * 9 + talon * 4) > 0.6 ? 1 : 0
          pen.fillRect(Math.round(40 + x), Math.round(28 + y) + aside + down, thick, thick)
        }
    }
  })
}

// Piece 0 is where they strike, -1 the one before it
const pieceAt = (aim: Point, way: Point, piece: number) => along(aim, way, piece * PIECE)
function gouge(act: Act, aim: Point, way: Point, piece: number) {
  const at = pieceAt(aim, way, piece)
  if (act.isOpen(at)) act.lay(gougePicture(act, at, way, piece), { ...at, life: 4, fade: 1 })
}

// How crumbs fly: how many, from how many pixels up, cells a second, pixels a second up, and radians to either side
interface Scatter {
  count: number
  height: number
  speed: Span
  rise: Span
  aside: Span
  life: number
}
const DROPS: Scatter = {
  count: 16,
  height: 22,
  speed: [2, 7],
  rise: [0, 80],
  aside: [0, 0.45],
  life: 2,
}
const RUBBLE: Scatter = {
  count: 10,
  height: 5,
  speed: [1.5, 5],
  rise: [60, 160],
  aside: [0.3, 1.2],
  life: 3,
}

const crumbPictures = (act: Act, name: string, colours: readonly string[]) =>
  CRUMBS.map((rows, n) =>
    act.picture(`${name}-${n}`, 5, 4, (px) => px.dots(0, 0, rows, colours[n] ?? INK))
  )

// Flung along the blow; they fall, and lie on dry floor until they fade
function scatter(act: Act, at: Point, way: Point, pictures: Picture[], how: Scatter) {
  for (let i = 0; i < how.count; i++) {
    const { x, y } = stepAt(angleAlong(way) + within(how.aside) * oneOf([-1, 1]))
    const speed = within(how.speed)
    act.put(oneOf(pictures), {
      ...pointOf(at),
      height: how.height + within([-5, 5]),
      origin: [0.5, 0.5],
      layer: 'dust',
      walls: 0,
      vx: x * speed,
      vy: y * speed,
      rise: within(how.rise),
      gravity: 480,
      life: within([how.life, how.life + 0.3]),
      fade: 0.8,
      onLand: (crumb) => {
        Object.assign(crumb, { vx: 0, vy: 0, layer: 'fallen' })
        if (!act.isLand(crumb)) crumb.remove()
      },
    })
  }
}

const dropPictures = (act: Act) => crumbPictures(act, 'blood', [...GORE].reverse())
const rubblePictures = (act: Act, at: Point) =>
  crumbPictures(act, groundKey(act, at), [...groundOf(act, at)].reverse())

// Its talons go through the floor where he stood, and on past it once time goes on
export function tearFloor(act: Act, aim: Point, way: Point) {
  const { show } = act
  rake(act, aim, way)
  for (const piece of [-1, 0]) gouge(act, aim, way, piece)
  show.shake(0.2, 3)
  show.flare(aim, 2.8, 0.6, 0.25)
  act.later(NEXT, () => {
    gouge(act, aim, way, 1)
    scatter(act, aim, way, rubblePictures(act, aim), RUBBLE)
    if (isSoil(act, aim)) return
    for (const piece of [0, 1]) strew(act, sparks(14, [30, 130], 50), pieceAt(aim, way, piece), 2)
    show.play('tink')
  })
}

function smearPicture(act: Act, way: Point) {
  const { number, on } = trackOf(way)
  return act.picture(`smear-${number}`, 60, 40, (px) => {
    for (const [far, right, size] of SMEAR) {
      const [x, y] = on(far, right)
      px.ellipse(30 + x, 20 + y, size * 1.5, size * 0.7, GORE[far < 0.1 ? 0 : 1])
    }
  })
}

// Out of him along the blow, and a smear of it on the floor behind him
export function bleed(act: Act, way: Point) {
  const { hero } = act
  scatter(act, along(hero, way, 0.25), way, dropPictures(act), DROPS)
  const behind = along(hero, way, 0.7)
  if (act.isLand(behind)) act.lay(smearPicture(act, way), { ...behind, life: 3, fade: 1 })
}

// All that a blow there and that way will show
export function markPictures(act: Act, aim: Point, way: Point, isHeavy: boolean): Picture[] {
  const pictures = isHeavy
    ? [
        ...rakePictures(act, way),
        ...[-1, 0, 1].map((piece) => gougePicture(act, pieceAt(aim, way, piece), way, piece)),
        ...rubblePictures(act, aim),
      ]
    : slashPictures(act)
  return [...pictures, ...dropPictures(act), smearPicture(act, way)]
}

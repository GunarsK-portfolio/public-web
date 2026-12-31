import {
  along,
  clamp,
  distance,
  mix,
  onFloor,
  sideOf,
  towards,
  type Point,
  type Side,
} from '../../iso'
import type { Act, Script } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import { band, bent, beside, hang } from '../trails'
import type { Knight } from './flank'
import { AXE, axeStill, SHEET, wield } from './knights'
import { crumbs, rend, slabPictures } from './rent'

// The blow of one of the two between whom the hero stands

// Cells from his foot to where the blade comes down
export const BLADE = 1.4
// Cells he goes at most to bring it there, and from where on he leaps
export const GOES = 3.4
const LEAPS_FROM = 1.7
// Times a common blow, and the cells he throws one back
const HARM = 1.1
const THROWS = 0.8
// Seconds the axe goes up, he drives it down from near by or with a leap, and he draws it out again
const SECONDS = { raise: 0.18, drive: 0.14, leap: 0.24, draw: 0.2 }
// Cells he steps back as it goes up, and how far off the hero that is to bring him
const BACK = [0.25, 0.8] as const
const OFF = 1.1
// Pixels a leap goes up, the shortest and the longest
const HOPS = [12, 26] as const
// Cells the floor splits from his foot, and how far beside that it finds one
const RENT = { far: 3.5, wide: 0.34 }
// Where the blade goes in: pixels ahead of his foot and below it
const EDGE = { x: 19, y: 1 }
// Pixels of his picture from its top down to the hands that hold the axe up
const RAISED = 18
// How far up its edge the gleam is in one picture after the other, and the seconds each is seen
const GLEAMS = [0, 1, 2, 3, 4, 4, 0]
const GLEAM = 0.03
// The canvas of the trail, where his foot is on it, and the way of the axe from over his shoulder into the floor
const TRAIL = { w: 90, h: 90, x: 62, y: 78 }
const SWING = [
  { x: 10, y: -52 },
  { x: -46, y: -62 },
  { x: -25, y: 0 },
] as const
// Its tail goes first: where on that way it begins in each picture, and the seconds each is seen
const TAILS = [0, 0.4, 0.7]
const TAIL = 0.04
const [DULL, PALE] = ['#54657a', '#9fb2c8']
// From the outside in, each over the one before: its share of the width
const TONES = [
  { colour: DULL, share: 1 },
  { colour: PALE, share: 0.75 },
  { colour: '#ffffff', share: 0.4 },
]
// Two thinner streaks beside it, torn off sooner: so many pixels off, and to where
const STREAKS = [
  { off: 4, to: 0.72, colour: PALE },
  { off: 8, to: 0.55, colour: DULL },
]

// Seconds he holds it raised, it is stuck, and the floor stays split
interface Pace {
  hold: number
  stuck: number
  trace: number
}

// The axe held up by itself, painted twice, or it would be as grey as he is, with a gleam that runs up its edge
const shinePicture = (act: Act, picture: number, gleam: number) =>
  act.picture(`shine-${picture}-${gleam}`, SHEET.w, SHEET.h, (px, pen, copy) => {
    const { canvas } = copy(axeStill(picture))
    const paint = () => pen.drawImage(canvas, 0, 0, SHEET.w, RAISED, 0, 0, SHEET.w, RAISED)
    paint()
    Object.assign(pen, { globalCompositeOperation: 'lighter', globalAlpha: 0.45 })
    paint()
    Object.assign(pen, { globalCompositeOperation: 'source-over', globalAlpha: 1 })
    const y = SHEET.y - 51
    if (gleam) px.line(SHEET.x, y, SHEET.x + 2 * gleam, y - 1.5 * gleam, '#ffffff', 2)
  })

// Bent over his axe, which has gone through the floor: the head is the raised one, turned over
const buriedPicture = (act: Act) =>
  act.picture('buried', SHEET.w, SHEET.h, (px, pen, copy) => {
    const { x, y } = SHEET
    pen.drawImage(copy(axeStill(AXE.down)).canvas, 0, 0)
    pen.clearRect(x - 28, y - 30, 14, 18)
    const haft = [x - 11, y - 20, x - 23, y - 5] as const
    px.line(...haft, '#20252e', 3).line(...haft, '#8d97a5')
    pen.setTransform(-1, 0, 0, -1, x - 17, y + 7)
    pen.drawImage(copy(axeStill(AXE.raised)).canvas, x - 1, y - 58, 17, 13, 0, 0, 17, 13)
    pen.resetTransform()
    pen.clearRect(0, y + 1, x - 10, 20)
  })

const trailPicture = (act: Act, tail: number) =>
  act.pictureIn(`trail-${tail}`, TRAIL, (px) => {
    const way = bent(...SWING)
    const wide = (share: number) => 8 * Math.sin(Math.PI * ((share - tail) / (1 - tail)) ** 1.7)
    for (const { colour, share } of TONES)
      band(px, way, [tail, 1], colour, (at) => [0, -wide(at) * share])
    for (const { off, to, colour } of STREAKS)
      for (let share = tail; share < to; share += 0.006) {
        const { x, y } = beside(way, share, -wide(share) - off)
        px.dots(Math.round(x), Math.round(y), ['#'], colour)
      }
  })

export const cleavePictures = (act: Act) => [
  ...GLEAMS.map((gleam) => shinePicture(act, AXE.raised, gleam)),
  shinePicture(act, AXE.falls, 0),
  buriedPicture(act),
  ...TAILS.map((tail) => trailPicture(act, tail)),
  ...slabPictures(act, act.hero),
]

// The way to a point, and the side of the screen it leads to
const aimAt = (body: Point, at: Point) => {
  const way = towards(body, at)
  return { way, side: sideOf(way) }
}

// A step back while the axe goes up, his eyes on the hero
function* raise(act: Act, body: Actor): Script {
  const { hero } = act
  const back = clamp(BLADE + OFF - distance(body, hero), ...BACK)
  let gone = 0
  yield* act.phase(SECONDS.raise, (share) => {
    const { way, side } = aimAt(body, hero)
    wield(body, side, share < 0.4 ? AXE.low : share < 0.7 ? AXE.falls : AXE.raised)
    body.turn = side * -0.06 * share
    body.stepTo(along(body, way, gone - back * share))
    gone = back * share
  })
}

// Down with it, along the floor to one who is near, over it to one who is far
function* drive(act: Act, body: Actor, way: Point, side: Side, far: number): Script {
  const leap = (far - LEAPS_FROM) / (GOES - LEAPS_FROM)
  const high = leap > 0 ? mix(...HOPS, leap) : 0
  const stride = body.stride(way, far, 'linear')
  let ghosts = 0
  yield* act.phase(high ? SECONDS.leap : SECONDS.drive, (share) => {
    // Two of them, a third of the way apart
    if (share < 0.95 && share * 3 >= ghosts + 1) {
      ghosts++
      act.leaveGhost(body, 0.5, 0.16)
    }
    stride(share)
    wield(body, side, share > 0.35 ? AXE.falls : AXE.raised)
    Object.assign(body, {
      lift: high * Math.sin(Math.PI * share),
      turn: side * (0.25 * share - 0.11),
    })
  })
}

// The blade goes in and the floor splits on past it, under the furniture too, but it hurts only as far as he could walk, and through no wall
function land(act: Act, body: Actor, way: Point, side: Side, trace: number) {
  const { show } = act
  const trail = TAILS.map((tail) => trailPicture(act, tail))
  const lookOf = (age: number) => {
    const art = trail[Math.floor(age / TAIL)]
    return art && { art, turn: 0 }
  }
  hang(act, TRAIL, lookOf, { actor: body, layer: 'shot', z: 8 })
  let end = BLADE
  while (end < RENT.far && act.isLand(along(body, way, end + 0.1))) end += 0.1
  const edge = onFloor(body, { x: side * EDGE.x, y: EDGE.y })
  rend(act, edge, along(body, way, end), trace)
  show.kick(side * 4, 1)
  show.play('boom')
  show.shake(0.25, 3)
  show.freeze(0.09)
  const reach = Math.max(BLADE, act.ray(body, way, end).far)
  const isMet = act.hitsLine(along(body, way, 0.3), along(body, way, reach), RENT.wide)
  return isMet && act.fight.canStrike(body.monster, Infinity)
}

// He raises his axe, holds it while its edge gleams, and drives it into the floor where the hero stands or runs to; there it sticks. It yields no seconds, for it is played step by step
export function* cleave(act: Act, knight: Knight, { hold, stuck, trace }: Pace): Script {
  const { body } = knight
  const { hero, show } = act
  yield* raise(act, body)
  // From here on nothing turns it
  const goal = act.aheadOf(hold + SECONDS.drive)
  const { way, side } = aimAt(body, goal)
  const most = clamp(distance(body, goal) - BLADE, 0.1, GOES)
  const { far } = act.ray(body, way, most, body.radius)
  wield(body, side, AXE.raised)
  const { frame: raised } = axeStill(AXE.raised)
  const lookOf = (age: number) => {
    const isRaised = body.still.frame === raised
    const gleam = isRaised ? (GLEAMS[Math.floor(age / GLEAM)] ?? 0) : 0
    return { art: shinePicture(act, isRaised ? AXE.raised : AXE.falls, gleam) }
  }
  const shine = hang(act, SHEET, lookOf, { actor: body, z: 0.5 })
  show.flare(body, 3, 0.6, 0.6)
  yield* act.phase(hold, (share) => {
    body.turn = side * (-0.06 - 0.05 * share)
  })
  show.play('slash')
  yield* drive(act, body, way, side, far)

  shine.remove()
  Object.assign(body, { lift: 0, turn: 0, isVisible: false })
  const buried = (age: number) =>
    body.isVisible
      ? undefined
      : { art: buriedPicture(act), turn: side * 0.1 * Math.max(0, 1 - age / 0.12) }
  hang(act, SHEET, buried, { actor: body, isLit: true, shadow: body.shadow, body: body.monster })
  knight.landedAt = act.time
  const isHit = land(act, body, way, side, trace)
  // The still moment first, then what it does to him
  yield* act.phase(0.02)
  if (isHit && act.harm(HARM, 'heavy')) {
    show.burst('blood', hero, 24)
    act.throwHero(way, THROWS, { speed: 8, hop: 7 })
  }
  yield* act.phase(stuck)
  body.isVisible = true
  crumbs(act, onFloor(body, { x: side * EDGE.x, y: EDGE.y }), 6)
  wield(body, side, AXE.drawn)
  const back = body.stride(way, -0.25, 'linear')
  yield* act.phase(SECONDS.draw, (share) => {
    back(share)
    body.turn = side * -0.1 * Math.sin(Math.PI * share)
  })
  Object.assign(body, { sx: 1, turn: 0 })
}

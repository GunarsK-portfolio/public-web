import { BLAZE, INK } from '../../art/palette'
import type { Pen, Picture } from '../../art/pictures'
import { cornerOf } from '../../art/px'
import { stillOf } from '../../art/sheets'
import {
  along,
  asideOf,
  cellOf,
  cellsTo,
  clamp,
  DEGREE,
  EIGHTH,
  farAlong,
  mix,
  nearestWay,
  ORIGIN,
  paintedWay,
  partWay,
  pixelsTo,
  placeFrom,
  placeRound,
  stepAt,
  toScreen,
  toWorld,
  TURN,
  turned,
  wrap,
  type Point,
  type Side,
} from '../../iso'
import type { Act } from '../../rules/act'
import type { Lamp } from '../../rules/light'
import type { Thing } from '../../rules/things'
import { hasWall } from '../../world/level'
import { swungAt } from '../trails'
import { Fire } from './fire'
import { CENSER, CENSER_ROUND, endAt, pose, SHEET, type CenserPicture } from './pole'
import { chanceOf } from './tones'

// The censer out on its chain: him without it, the links, the iron, its fire and their light

// The iron of the chain and of the censer, from dark to light
const METAL = ['#1d1a26', '#343144', '#5a5a70', '#8d90a6', '#cfd4e0'] as const
// The square round the censer that is painted over, its middle and how far from there it can reach, in pixels
const PATCH = { size: 29, middle: 14, hot: 13 }
// How far down the pole he holds the chain, and how many pixels higher than it is there
const FIST = { share: 0.3, higher: 14 }
const IRON = { size: 70, middle: 35, ways: 16, rolls: 4 }
// Pixels from the middle of the iron to its shackle, to the end of its spike and to that before a low wall, and those below it that are in the stone
const SHACKLE = 21
const SPIKE = { long: 30, short: 20 }
const SUNK = 10
const LINK = { size: 19, middle: 9, ways: 8, apart: 8.5, most: 20 }
// Radians off straight up at which the shackle leans towards him while the iron is in the stone
const LEANS = 0.8

// A picture of him with the pole, and the way he is drawn from
export type Held = { seen: number } & (
  { swing: 'attack'; picture: number } | { swing: 'attack2'; picture: CenserPicture }
)
const censerOf = (held: Held) =>
  held.swing === 'attack' ? swungAt(CENSER, held.picture) : CENSER_ROUND[held.picture]

// How he holds it as it goes round, clockwise or below zero the other way: in each eighth his arms go first, then he steps after them
function holding(angle: number, round: Side): Held {
  const on = (round > 0 ? angle : TURN / 4 - angle) / EIGHTH - 2 / 3
  const step = Math.floor(on)
  const direction = wrap(-step, 8)
  const picture = on - step < 0.3 ? 2 : on - step < 0.75 ? 3 : 4
  return { swing: 'attack2', picture, seen: round > 0 ? direction : direction + 8 }
}

// Takes the censer out of his picture; the hole before his robe takes what is beside it
function takeOff(pen: Pen, left: number, top: number) {
  const { size, middle, hot } = PATCH
  const patch = pen.getImageData(left, top, size, size)
  const { data } = patch
  const farOff = (i: number) => Math.hypot((i % size) - middle, Math.floor(i / size) - middle)
  const kinds = Array.from({ length: size * size }, (_, i) => {
    const [red = 0, green = 0, blue = 0] = data.subarray(i * 4, i * 4 + 3)
    if (red > 50 && red > blue * 1.45 && farOff(i) < hot) return 'hot'
    return Math.max(red, green, blue) > 60 ? 'body' : 'none'
  })
  const isBody = (i: number) => kinds[i] === 'body'
  const around = [-size - 1, -size, 1 - size, -1, 1, size - 1, size, size + 1]
  kinds.forEach((kind, i) => {
    const beside = around.filter((off) => isBody(i + off)).length
    const isKept = kind === 'body' ? beside > 2 : kind === 'none' && beside > 0
    if (isKept || farOff(i) > middle) return
    // How far it is to his robe on either side, where there is more of it than the pole
    const rimTo = (way: Side) => {
      const far = [1, 2, 3, 4, 5, 6, 7, 8].find((off) => isBody(i + off * way))
      if (far === undefined) return undefined
      const rim = i + far * way
      return [way, 2 * way, size, -size].every((off) => isBody(rim + off)) ? far : undefined
    }
    const [before, after] = [rimTo(-1), rimTo(1)]
    const isRobe = before !== undefined && after !== undefined
    const from = isRobe ? i + (before <= after ? -before - 1 : after + 1) : undefined
    const colour = from === undefined ? [0, 0, 0, 0] : data.slice(from * 4, from * 4 + 4)
    data.set(colour, i * 4)
  })
  pen.putImageData(patch, left, top)
}

const barePicture = (act: Act, held: Held): Picture => {
  const { swing, picture, seen } = held
  const direction = seen % 8
  return act.picture(`bare-${swing}-${picture}-${direction}`, SHEET.w, SHEET.h, (_, pen, copy) => {
    pen.drawImage(copy(stillOf('check', swing, direction, picture)).canvas, 0, 0)
    const { x, y } = along(SHEET, endAt(censerOf(held), direction), 1)
    takeOff(pen, Math.round(x - PATCH.middle), Math.round(y - PATCH.middle))
  })
}

// Ribs round a fire, a cap with a shackle, thorns and a long spike, the shackle to one of the ways and rolled on by quarters; with a short spike, or its end in the stone
const ironPicture = (act: Act, way: number, roll: number, look: '' | '-short' | '-sunk'): Picture =>
  act.picture(`iron-${way}-${roll}${look}`, IRON.size, IRON.size, (px, pen) => {
    const axis = stepAt((way / IRON.ways) * TURN)
    const middle = { x: IRON.middle, y: IRON.middle }
    const at = (far: number, across: number) => cornerOf(placeFrom(middle, axis, [far, across]))
    for (const [from, to, half, tone] of [
      [15, 22, 3.5, METAL[3]],
      [17, 20, 1.4, INK],
    ] as const)
      px.polygon([at(from, -half), at(to, -half), at(to, half), at(from, half)], tone)
    for (let i = 0; i < 5; i++) {
      const side = Math.sin(((i + roll / IRON.rolls) / 5) * TURN)
      px.polygon([at(0, side * 8), at(-8, side * 19), at(-8, side * 8)], METAL[2]).line(
        ...at(-2, side * 8),
        ...at(-8, side * 19),
        METAL[3]
      )
    }
    const spike = look === '-short' ? SPIKE.short : SPIKE.long
    px.polygon([at(-9, -5), at(-spike, 0), at(-9, 5)], METAL[1]).line(
      ...at(-10, -1.5),
      ...at(2 - spike, 0),
      METAL[3]
    )
    px.each((x, y) => {
      const dot = { x: x + 0.5, y: y + 0.5 }
      const [far, across] = [farAlong(middle, dot, axis), farAlong(middle, dot, asideOf(axis))]
      if (far > 16 || far < -13) return undefined
      const round = 9 * Math.sqrt(Math.max(0, 1 - ((far - 0.5) / 15) ** 2)) + (far > 6 ? 1.5 : 0)
      const share = across / (far > 8 ? 17.6 - far * 0.95 : round)
      if (!(Math.abs(share) < 1)) return undefined
      const rib = (Math.asin(share) / (TURN / 6) + roll / IRON.rolls + 20) % 1
      const isCap = far > 7 || far < -9.5
      const shade = isCap ? 0 : rib < 0.16 ? 0.2 : 1.4
      const edge = far > 7 && far < 9 ? 0.9 : 0
      const slope = (0.9 * axis.y - 1.2 * axis.x) * share
      const light = 1.2 + slope + (1 - share * share) * 0.5 + edge - shade
      const waves = 0.7 * Math.sin(far * 0.7 + roll * 2 + across * 0.8)
      const heat = 4.9 - 3.2 * Math.abs(share) ** 1.5 - Math.abs(far + 1) * 0.24 + waves
      const isMetal = isCap || rib < 0.36
      const tone = isMetal
        ? METAL[clamp(Math.floor(light), 0, 4)]
        : BLAZE[clamp(Math.floor(heat), 1, 4)]
      return tone ?? INK
    }).outline(INK)
    if (look !== '-sunk') return
    for (let x = 0; x < IRON.size; x++)
      pen.clearRect(x, IRON.middle + SUNK + Math.round(chanceOf(x >> 2) * 3), 1, IRON.size)
  })

// A link lying to one of the ways, from the front or from its side
const linkPicture = (act: Act, way: number, isSide: boolean): Picture =>
  act.picture(`link-${way}${isSide ? '-side' : ''}`, LINK.size, LINK.size, (px) => {
    const axis = stepAt((way / LINK.ways) * Math.PI)
    const middle = { x: LINK.middle, y: LINK.middle }
    const half = isSide ? 1.3 : 3.4
    px.each((x, y) => {
      const dot = { x, y }
      const [far, off] = [farAlong(middle, dot, axis), farAlong(middle, dot, asideOf(axis))]
      if (Math.hypot(Math.max(0, Math.abs(far) - 6 + half), off) > half) return undefined
      const isHole = !isSide && Math.abs(off) < 1.3 && Math.abs(far) < 2.7
      const light = 2.6 - 0.5 * off * Math.sign(axis.x + 0.01) - 0.12 * far
      return isHole ? INK : METAL[clamp(Math.floor(light), 2, 4)]
    }).outline(INK)
  })

export class Flail {
  // The iron: cells from him, pixels above the floor, and whether it is in it
  far = 1.8
  height = 24
  isSunk = false
  // Cells he hangs away from it or goes after it below zero, radians it is ahead of him, and pixels the chain hangs through
  lean = 0
  lag = 0
  slack = 3
  // The picture he holds; without one he goes round with it
  held: Held | undefined
  // Until it is back at his pole
  isOut = true
  // Rounds it has flown, and pixels he trembles
  gone = 0
  tremor = 0
  readonly fire: Fire
  readonly light: Lamp
  private readonly embers: Lamp
  private readonly body: Thing
  private readonly glow: Thing
  private readonly iron: Thing
  private readonly links: Thing[]

  // from: where he stands, angle: radians from there to the iron, round: which way it will go round him, clockwise or not
  constructor(
    private readonly act: Act,
    readonly from: Point,
    public angle: number,
    readonly round: Side
  ) {
    const { x, y } = from
    const { boss } = act
    const looks = { x, y, layer: 'shot', origin: [0.5, 0.5], holder: boss.monster } as const
    this.body = act.putDouble(boss, { body: boss.monster, shadow: boss.shadow })
    this.glow = act.glow('glow', { ...looks, z: -1, alpha: 0.55, tint: '#ff9a50', scale: 1.7 })
    this.fire = new Fire(act)
    this.iron = act.put('speck', { ...looks, isLit: false, shadow: 1 })
    this.links = Array.from({ length: LINK.most }, () => act.put('speck', looks))
    this.light = act.lamp({ x, y, radius: 7.5, power: 1.2 })
    this.embers = act.lamp({ x, y, radius: 3, power: 0.7 })
    boss.isVisible = false
  }

  // Where the iron is, over the floor
  get at() {
    return along(this.from, stepAt(this.angle), this.far)
  }

  // Those of him with the pole held so, and all that he will be seen in as it goes round
  pictures(held: readonly Held[]): Picture[] {
    const { act, round } = this
    const rounds = Array.from({ length: 24 }, (_, i) => holding(((i + 0.5) / 24) * TURN, round))
    return [...held, ...rounds].map((one) => barePicture(act, one))
  }

  // The iron is back at his pole: he is seen himself again, and what was out is gone
  takeIn() {
    const { act, body, glow, iron, links } = this
    const { boss } = act
    this.isOut = false
    pose(boss, 'attack2', 2, holding(this.angle, this.round).seen)
    boss.isVisible = true
    for (const thing of [body, glow, iron, ...links]) thing.remove()
    for (const lamp of [this.light, this.embers])
      act.go(act.tween(lamp, { power: 0 }, 0.6, 'linear'))
  }

  draw() {
    const { act, angle, round, lag, lean, height, at, fire } = this
    const held = this.held ?? holding(angle - round * lag, round)
    const [toIron, back] = [stepAt(angle), lean * 0.7]
    // No further back than he fits, or the wall there would hide half of him
    const { far } = act.ray(this.from, stepAt(angle + TURN / 2), back, act.boss.radius)
    const place = along(this.from, toIron, -Math.min(back, far))
    const turn = (-lean * toScreen(toIron).x) / 40
    const [art, isMirrored] = [barePicture(act, held), held.seen > 7]
    Object.assign(this.body, { ...place, art, isMirrored, turn, aside: this.tremor })
    // The hidden one turns along, for he is the one that is seen to fall
    act.boss.facing = held.seen
    fire.move(at, height)
    fire.draw()
    this.drawChain(held, place, turn)
    Object.assign(this.light, at)
    Object.assign(this.glow, at, { height })
  }

  // From his fist to the shackle of the iron, which hangs after it, or leans towards him in the stone
  private drawChain(held: Held, place: Point, turn: number) {
    const { act, at, height, isSunk, slack, links, fire } = this
    const [angle, cells, high] = censerOf(held)
    const { share: part, higher } = FIST
    const grip = placeRound(angle * DEGREE, cells * part, high * part + higher)
    const off = cellsTo(held.seen, grip)
    const [fist, under] = [along(place, off, 1), toScreen(off)]
    // Leaning with him
    const seen = turned(pixelsTo(held.seen, grip), turn)
    const [aside, up] = [seen.x - under.x, under.y - seen.y]
    const [from, to] = [toScreen(fist), toScreen(at)]
    const [right, down] = [from.x + aside - to.x, from.y - up - to.y + height]
    const leans = right < 0 ? -LEANS : LEANS
    const back = isSunk ? leans - TURN / 4 : Math.atan2(down, right)
    const ring = along(ORIGIN, stepAt(back), SHACKLE)
    const long = Math.hypot(right - ring.x, down - ring.y)
    const count = clamp(Math.round(long / LINK.apart), 1, LINK.most)
    const lies = nearestWay(LINK.ways, 2 * Math.atan2(down - ring.y, right - ring.x))
    links.forEach((link, i) => {
      const share = Math.min(1, (i + 0.5) / count)
      const hangs = slack * 4 * share * (1 - share)
      Object.assign(link, partWay(fist, at, share), {
        isVisible: i < count,
        art: linkPicture(act, lies, i % 2 === 1),
        height: mix(up, height - ring.y, share) - hangs,
        aside: mix(aside, ring.x, share),
      })
    })
    const roll = Math.floor(this.gone * 10) % IRON.rolls
    const { number, step } = paintedWay(IRON.ways, stepAt(back))
    // Whether a long spike comes out past the foot of a low wall before it
    const tip = along({ x: to.x, y: to.y - height }, step, -SPIKE.long)
    const cell = cellOf(toWorld(tip))
    const isOut = tip.y > to.y && !act.isFloor(cell) && !hasWall(act.level, cell)
    const art = ironPicture(act, number, roll, isSunk ? '-sunk' : isOut ? '-short' : '')
    Object.assign(this.iron, at, { height, art, z: fire.ironDepth })
  }
}

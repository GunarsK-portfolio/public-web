import { sparks, type Recipe } from '../../art/bursts'
import { BLOOD, FROST, INK, STEEL, tintOf } from '../../art/palette'
import {
  along,
  asideOf,
  clamp,
  depthTo,
  distance,
  EIGHTH,
  farAlong,
  ORIGIN,
  pixelsTo,
  placeFrom,
  stepIn,
  towards,
  wayOf,
  wrap,
  type Place,
  type Point,
} from '../../iso'
import type { Act, Blow, Script } from '../../rules/act'
import type { Force } from '../../rules/combat'
import type { Lamp } from '../../rules/light'
import type { Thing } from '../../rules/things'
import type { SoundId } from '../../sfx'
import { canStand, wayTowards } from '../../world/grid'
import { spray, throwGround } from '../debris'
import { hang } from '../trails'
import { AXE, axePicture, cutPicture, headOf, MACE, macePicture, type Weapon } from './arms'
import { flatShape, rightOf, SHEET, type Shape } from './steel'

// Seconds: a weapon is up so long after it begins to rise, so long before it lands he turns no more, and so long before it he comes
const RAISED = 0.2
const LOCK = 0.24
const RUSH = 0.12
// Seconds after it has landed at which the next pictures of the fall come, and those the axe lies in the floor
const FALL = [0.06, 0.11, 0.16]
const REST = 0.6
// Cells between the two when it lands, so that its head meets him, and from where on nobody is left to strike with the axe
const STANDS = 1.6
const LETS_GO = 2.9
// Cells he steps off the line when he would have to strike straight up the screen, hidden behind himself: that is this many eighths round
const ASIDE = 0.8
const AWAY = -3

interface Stroke {
  weapon: Weapon
  // Seconds into the blow at which it goes up and lands, and the picture in which it is up
  begins: number
  lands: number
  up: number
  // Cells at most of the step into it, and the eighths it carries him round in the end, by the direction he looks in
  stride: number
  carry: readonly number[]
  // Whom it finds: cells off, cells beside its line, and radians to either side
  reach: number
  beside: number
  turn: number
  // What it does to him: the way and the cells he is thrown, seconds all stands still, and where along that way it bleeds
  harm: number
  force: Force
  thrown: Place
  cells: number
  stills: number
  bleeds: readonly number[]
  sound: SoundId
}

const FIRST: Stroke = {
  weapon: MACE,
  begins: 0,
  lands: 0.66,
  up: 3,
  stride: 1.1,
  carry: [],
  reach: 1.9,
  beside: 0.47,
  turn: 1.5,
  harm: 0.7,
  force: 'light',
  thrown: [1, 0, 0],
  cells: 0.2,
  stills: 0.05,
  bleeds: [-0.1, 0.05, 0.2],
  sound: 'slash',
}
const SECOND: Stroke = {
  weapon: AXE,
  begins: 0.82,
  lands: 1.42,
  up: 2,
  stride: 0.4,
  carry: [0, 0, 0, -1, 1, 0, 0, 0],
  reach: 2.25,
  beside: Infinity,
  turn: 1.7,
  harm: 1.4,
  force: 'heavy',
  thrown: [0.4, -0.9, 0],
  cells: 0.8,
  stills: 0.1,
  bleeds: [-0.5, -0.35, -0.2, -0.05, 0.1, 0.25, 0.4],
  sound: 'hit',
}
// Turned aside by his armour or his Shield it still pushes him so many cells, and all stands still for so long
const STOPPED = { cells: 0.1, stills: 0.03 }

// The size of the weapon's light on the floor
const POOL = 1.8

// Where the edge of the axe has gone into the floor
const SCAR: Shape = [
  [0.05, -0.36],
  [-0.06, -0.14],
  [-0.3, -0.24],
  [-0.09, -0.03],
  [-0.09, 0.12],
  [-0.08, 0.38],
  [0.05, 0.17],
  [0.28, 0.27],
  [0.09, 0.04],
  [0.09, -0.12],
]

// The weapon in his hands, and the cold light that gathers on it
class Held {
  private readonly lamp: Lamp
  // The glow lies behind him, so that the weapon stands out against it, and on the floor
  private readonly halo: Thing
  private readonly pool: Thing
  private readonly iron: Thing
  private readonly steel: Thing

  constructor(
    private readonly act: Act,
    private readonly weapon: Weapon
  ) {
    const { x, y, monster } = act.boss
    const looks = { x, y, alpha: 0, layer: 'body' } as const
    this.lamp = act.lamp({ x, y, radius: 3, power: 0 })
    this.halo = act.glow('glowBlue', { ...looks, z: -0.2, holder: monster })
    this.pool = act.pool('glowBlue', { x, y, alpha: 0, isBright: true, scale: POOL })
    this.iron = act.put('speck', { ...looks, body: monster })
    this.steel = act.put('speck', { ...looks, isLit: false, body: monster })
  }

  // He in a picture of the swing, with so much light on the weapon; tells where its head is over the floor
  show(picture: number, light: number, direction: number, z = 0.2): Point {
    const { act, weapon, lamp, halo, pool, iron, steel } = this
    const { boss } = act
    boss.direction = direction
    boss.poseAt(weapon.animation, picture)
    const head = headOf(weapon, picture)
    const at = placeFrom(boss, wayOf(direction), head)
    const over = pixelsTo(direction, head)
    const { x, y, turn, scale } = boss
    Object.assign(lamp, at, { power: 0.9 * light })
    Object.assign(halo, { x, y, aside: over.x, height: -over.y })
    Object.assign(halo, { alpha: 0.6 * light, scale: 0.4 + 0.3 * light })
    act.movePool(pool, at, POOL)
    pool.alpha = 0.4 * light
    const place = { x, y, z, turn, scale, alpha: 0 }
    const held = weapon === MACE && macePicture(act, direction, picture, false)
    Object.assign(iron, place, held && { ...held, alpha: 1 })
    const edge =
      weapon === MACE
        ? macePicture(act, direction, picture, true)
        : light && axePicture(act, direction, picture)
    Object.assign(steel, place, edge && { ...edge, alpha: light })
    return at
  }

  drop() {
    for (const thing of [this.halo, this.pool, this.iron, this.steel]) thing.remove()
    this.act.putOut(this.lamp)
  }
}

// One of the two: up, held there while the light gathers on it, and down
class Strike {
  private way: Point
  // Of the two directions nearest to his way, the one he rather takes, in eighths
  private leans = 0

  constructor(
    private readonly act: Act,
    private readonly stroke: Stroke
  ) {
    this.way = towards(act.boss, act.hero)
  }

  // Tells where the head of the weapon is in the end
  *run(): Generator<number | undefined, Point, void> {
    const { act, stroke } = this
    const { boss, hero } = act
    const { weapon, begins, lands, up } = stroke
    const held = new Held(act, weapon)
    boss.turn = 0
    const sets = boss.stride(this.stepAside(), 1)
    yield* act.until(begins + RAISED, (share) => {
      sets(share)
      this.way = towards(boss, hero)
      const picture = 1 + stepIn(share, up)
      held.show(picture, 0, this.coiled(Math.min(1, 1.5 * share)))
      this.prepare()
    })
    yield* act.until(lands - RUSH, (share) => {
      if (act.time < lands - LOCK) this.way = towards(boss, hero)
      held.show(up, share, this.coiled(1))
      this.prepare()
    })
    const comes = boss.stride(this.way, clamp(this.farOff, 0, stroke.stride), 'in')
    yield* act.until(lands, (share) => {
      comes(share)
      const isComing = share >= 0.5
      // The axe takes him round with it, and is seen from the side on its way
      held.show(isComing ? 3 : up, 1, this.coiled(isComing && weapon.unwinds ? 0.5 : 1))
    })
    return yield* this.land(held)
  }

  // Cells he is too far from the hero to strike him
  private get farOff() {
    return distance(this.act.boss, this.act.hero) - STANDS
  }

  // How far round his way is, and to which side he keeps where that is straight up the screen
  private get eighths() {
    return Math.atan2(this.way.x, this.way.y) / EIGHTH + this.leans
  }
  private get side() {
    if (Math.round(this.eighths) !== AWAY) return 0
    return this.eighths > AWAY ? 1 : -1
  }

  // Which of the eight directions he strikes in, and the one he has turned to with the weapon raised, or so far on his way there
  private get aim() {
    return wrap(Math.round(this.eighths) + this.side, 8)
  }
  private coiled(share: number) {
    const { coil } = this.stroke.weapon
    return wrap(this.aim + Math.trunc((coil[this.aim] ?? 0) * share), 8)
  }

  // The cells he goes as he raises it: to where it will reach the hero, and out of the line; never through that, unless he stands on it
  private stepAside(): Point {
    const { act, way, side, stroke } = this
    const { boss, walk } = act
    const back = clamp(this.farOff, -0.35, stroke.stride / 4)
    const other = Math.abs(this.eighths - AWAY) < 0.2 ? -ASIDE : 0
    const stepTo = (off: number) => placeFrom(ORIGIN, way, [back, off * side])
    const isFree = (step: Point) => canStand(walk, along(boss, step, 1), boss.radius)
    return [ASIDE, ASIDE / 2, other].map(stepTo).find(isFree) ?? stepTo(ASIDE)
  }

  // All that is shown of it from now on
  private prepare() {
    const { act, aim, stroke } = this
    const { weapon, up } = stroke
    const steel =
      weapon === AXE
        ? [
            axePicture(act, this.coiled(1), up),
            axePicture(act, this.coiled(0.5), 3),
            ...[4, 5, 6].map((picture) => axePicture(act, aim, picture)),
          ]
        : [true, false].map((isEdge) => macePicture(act, aim, 4, isEdge))
    const air = weapon.cuts.flatMap((_, stage) =>
      [true, false].map((isFront) => cutPicture(act, weapon, aim, stage, isFront))
    )
    const pictures = [...steel.map((one) => one?.art), ...air]
    act.prepare(...pictures.filter((one) => one !== undefined))
  }

  // The first picture of the fall is the one in which it meets him, and it stands
  private *land(held: Held): Generator<number | undefined, Point, void> {
    const { act, stroke, way } = this
    const { boss, hero, show } = act
    const turn = act.heroOff(way)
    const beside = Math.abs(farAlong(boss, hero, asideOf(way)))
    const isOnIt = beside < stroke.beside && Math.abs(turn) < stroke.turn
    const isMet = isOnIt && act.reaches(stroke.reach)
    boss.turn = 0.07 * rightOf(way)
    // Of the two pictures nearest to his way a miss shows the one that falls clear of the hero
    if (!isMet) this.leans = 0.45 * Math.sign(turn)
    const { aim } = this
    const z = this.depth(isMet)
    let at = held.show(4, 1, aim, 0.5 + (isMet ? Math.max(0, z) : z))
    const goOn = this.cutAir(isMet, z)
    if (isMet) yield* this.meet()
    else show.play('slash')
    for (const [i, time] of FALL.entries()) {
      yield* act.until(stroke.lands + time)
      const carried = i === FALL.length - 1 ? (stroke.carry[aim] ?? 0) : 0
      at = held.show(5 + i, 1 - (i + 1) / FALL.length, aim + carried)
      goOn()
      if (!act.isFloor(at)) show.burst(sparks(14, [40, 130], 45), this.before(at), 30)
    }
    held.drop()
    return at
  }

  // How far before himself the blow is drawn: over him whom it meets, and behind the picture of one whom it misses
  private depth(isMet: boolean) {
    const { boss, hero } = this.act
    const { x, y } = wayOf(this.aim)
    const ahead = 13 * (x + y) + 4
    const depth = depthTo(boss, hero)
    return isMet ? Math.max(ahead, depth + 1) : Math.min(ahead, depth - 1)
  }

  // The air behind the weapon; tells how to go on to its next cut
  private cutAir(isMet: boolean, z: number) {
    const { act, stroke, aim } = this
    const { x, y } = wayOf(aim)
    const behind = x + y > 0.1 ? -0.3 : z
    let stage = 0
    for (const isFront of [true, false]) {
      const look = () => {
        const art = cutPicture(act, stroke.weapon, aim, stage, isFront)
        return art && { art }
      }
      hang(act, SHEET, look, { z: !isMet ? z : isFront ? Math.max(0.3, z) : behind })
    }
    return () => void stage++
  }

  // The mace may glance off his armour, the axe off his Shield alone
  private *meet(): Script {
    const { act, stroke, way } = this
    const { hero, show } = act
    show.play(stroke.sound)
    const isHurt = act.harm(stroke.harm, stroke.force)
    if (!isHurt) show.play('tink')
    const thrown = placeFrom(ORIGIN, way, stroke.thrown)
    const { cells, stills } = isHurt ? stroke : STOPPED
    act.throwHero(thrown, cells)
    if (stroke.weapon === AXE) show.flare(hero, 3, 0.7, 0.15)
    yield 0.04
    show.freeze(stills)
    const flecks: Recipe = {
      ...sparks(2, [60, 240], 30),
      size: [2, 1],
      colours: (isHurt ? [STEEL[3], ...BLOOD] : [STEEL[3], STEEL[2]]).map(tintOf),
      glows: !isHurt,
    }
    // After the still moment and all along the cut, or they would stand on him in a lump
    act.later(0.01, () => {
      for (const off of stroke.bleeds) show.burst(flecks, along(hero, thrown, off), 32 - 14 * off)
    })
    // The picture in which it meets him stands in that moment
    yield
  }

  // The last place before the wall or the furniture where the weapon meets it
  before(at: Point): Point {
    const { act } = this
    return wayTowards(act.walk, act.boss, at)
  }
}

// The edge goes into the stone and stays there; what light it still had goes out in the crack
function scar(act: Act, at: Point, met: Point) {
  const { show } = act
  const { direction } = act.boss
  const picture = (name: string, colour: string, size: number) =>
    act.floorPicture(`${name}-${direction}`, 1, (pen) => {
      const shape = SCAR.map(([ahead, right]) => [ahead * size, right * size] as const)
      flatShape(pen, colour, { x: 0.5, y: 0.5 }, wayOf(direction), shape)
    })
  if (act.isOpen(at)) {
    act.lay(picture('scar', INK, 1), { ...at, life: 1.4, fade: 0.5 })
    const ember = { z: 1, isBright: true, isLit: false, life: 0.4, fade: 0.3 }
    act.lay(picture('ember', FROST[3], 0.6), { ...at, ...ember })
  }
  throwGround(act, met, 7, [40, 100], 80, 3)
  spray(act, met, 14, [40, 130], 45, 3)
  show.flare(met, 3.5, 0.8, 0.15)
  show.shake(0.2, 2.5)
  show.play('tink')
}

// The mace straight down, then the axe all the way across: step out of the line of the first and back out of the second
export const MACE_BLOW: Blow = {
  name: 'mace',
  reach: 2.45,
  rest: 0.9,
  *run(act) {
    yield* new Strike(act, FIRST).run()
    if (distance(act.boss, act.hero) < LETS_GO) {
      const strike = new Strike(act, SECOND)
      const at = yield* strike.run()
      scar(act, at, strike.before(at))
    }
    yield REST
  },
}

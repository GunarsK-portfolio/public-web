import { oneOf, within } from '../../art/bursts'
import { STEEL } from '../../art/palette'
import {
  along,
  angleAt,
  angleOf,
  cellOf,
  centreOf,
  clamp,
  depthTo,
  directionOf,
  distance,
  EIGHTH,
  nearest,
  nearestWay,
  onFloor,
  pixelsFrom,
  pointOf,
  stepAt,
  toScreen,
  towards,
  TURN,
  turnTo,
  upTo,
  wrap,
  type Point,
} from '../../iso'
import { EASES, type Act, type Prop, type Script, type Special } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import { HERO_RADIUS, type Hero } from '../../rules/hero'
import type { Lamp } from '../../rules/light'
import type { Thing } from '../../rules/things'
import { wayFrom } from '../../world/grid'
import { hasHighWall, isIn, roomAt } from '../../world/level'
import {
  flingShards,
  groundGrit,
  groundKey,
  heaveUp,
  isSoil,
  layWound,
  paintWound,
  prepareTear,
  smash,
  SOFT,
  spray,
  strew,
  strikeGround,
  tear,
  TEARS,
  type Ground,
  type Splits,
} from '../debris'

// Seconds each part takes; aimed: from then on his line is fixed. After a miss he is spent so much longer
const SECONDS = {
  wind: 0.3,
  hold: 0.45,
  sweep: 0.33,
  aimed: 0.15,
  bite: 0.55,
  wrench: 0.22,
  spent: 1.16,
  missed: 0.5,
}
// Cells a second as he sets off and along his line, to one who is near or far, and what he gains in a second
const SETS_OFF = 2.5
const NEAR = { most: 4.8, gains: 6.6 }
const FAR = { most: 6.4, gains: 12 }
// Times a common blow, and the cells he throws one aside
const HARM = 4
const THROWS = 2.4
// Cells: how far off his prey is struck, how far the tip of the sword scores the floor, and how thick he is where he runs
const REACH = 2.04
const SCORE = 1.9
const BODY = 0.41
// Cells between two places of his line, how many there are at most, and those he still runs once he has struck or missed
const STEP = 0.1
const LINE = 80
const PAST = 19
// Of his attack: the sword low, the same seen past his back, bent over the axe, tearing it out, and up again
const POSES = { low: 0.46, away: 0.54, bent: 0.7, torn: 0.79, up: 0.95 }
// The sides his sword is painted at
const SIDES = 16

// Pixels to the right and up from his feet to the tip of the low sword, for each direction
const TIPS = [
  [-41, 6],
  [-8, -2],
  [29, 1],
  [50, 18],
  [41, 37],
  [8, 47],
  [-28, 42],
  [-50, 27],
] as const
// Where he winds back to from a prey in each direction, so that one sees both blades
const COILS = [4, 7, 7, 0, 0, 2, 3, 4]
// The directions in which the axe is seen to reach the floor, and the lowest point of its head as above
const AXES = [
  { direction: 0, head: [-39, 6] },
  { direction: 3, head: [38, 5] },
  { direction: 4, head: [39, 21] },
  { direction: 7, head: [-37, 23] },
] as const
// The gouges of the sword, each hacked otherwise: how many parts, and how wide at most
const GOUGES = [
  { parts: 30, wide: 0.1 },
  { parts: 22, wide: 0.16 },
  { parts: 15, wide: 0.125 },
]
const GOUGE_PART = 0.084
// How the floor splits round the axe
const SPLITS: Splits = {
  ways: [
    [-0.3, 1.5],
    [0.8, 1.25],
    [-1.5, 1],
    [2.1, 1.25],
    [-2.6, 0.75],
  ],
  cools: [0.2, 0.8, 2],
  life: 5,
}
// What each blade leaves in the air: how high, so many radians before the sword, how long and how wide, and its tones
const BLADES = [
  { height: 22, ahead: 0, span: 2.6, wide: 0.36, tones: [STEEL[3], STEEL[2], STEEL[1]] },
  {
    height: 55,
    ahead: TURN / 4,
    span: 1.5,
    wide: 0.3,
    tones: ['#b9c0cc', '#8a93a3', '#5d6577'],
  },
] as const
// Each is torn into three: from and to of its width, and the share of its length
const STRANDS = [
  [0, 0.42, 1],
  [0.52, 0.76, 0.66],
  [0.86, 1, 0.4],
] as const
const AIR = { w: 112, h: 92, y: 84, across: 45, down: 22.5 }

// Whether the orc there hides one who stands here
function hides(front: Point, back: Point) {
  const { x, y } = pixelsFrom(back, front)
  return Math.abs(x) < 24 && y > 0 && y < 60
}

// The half of both cuts that is before him or behind him, with the sword pointing at one of the sides; broader for the great blow
function cutPicture(act: Act, isFront: boolean, side: number, isGreat: boolean) {
  const key = `cut-${isFront ? 'front' : 'back'}-${side}${isGreat ? '-great' : ''}`
  return act.picture(key, AIR.w, AIR.h, (px) => {
    for (const { height, ahead, span, wide, tones } of BLADES)
      px.each((x, y) => {
        const u = (x + 0.5 - AIR.w / 2) / AIR.across
        const v = (y + 0.5 - AIR.y + height) / AIR.down
        const inward = (1 - Math.hypot(u, v)) / (isGreat && !ahead ? wide * 1.5 : wide)
        if (v >= 0 !== isFront || inward < 0 || inward > 1) return undefined
        const behind = wrap(Math.atan2(v, u) + (side * TURN) / SIDES + ahead, TURN) / span
        const strand = STRANDS.findIndex(([from, to, long]) => {
          const thin = ((to - from) / 2) * (behind / long) ** 1.5
          return behind < long && inward >= from + thin && inward <= to - thin
        })
        return strand < 0 ? undefined : tones[Math.min(2, strand + (behind > 0.55 ? 1 : 0))]
      })
  })
}

// Which way from him one of its parts lies, as the sword came round to one of the sides
const gougeWay = (side: number, part: number) =>
  stepAt((side * TURN) / SIDES + (part - 5) * GOUGE_PART)

// The gouge of the sword's tip as it came round to one of the sides
function gougePicture(
  act: Act,
  ground: Ground,
  heat: number,
  side: number,
  { parts, wide }: (typeof GOUGES)[number]
) {
  const cells = 4.5
  return act.floorPicture(`gouge-${ground}-${heat}-${side}-${parts}`, cells, (pen) =>
    paintWound(pen, ground, heat, {
      parts,
      sides: [1],
      at: (i, aside) => {
        const way = gougeWay(side, i)
        const far = SCORE + aside + Math.sin(i * 1.3) * 0.03
        return [cells / 2 + way.x * far, cells / 2 + way.y * far]
      },
      wide: (i) => {
        const swell = Math.sin(Math.PI * (i / parts) ** 0.55) ** 1.5
        return 0.02 + wide * (0.8 + 0.25 * Math.sin(i * 2.1 + parts)) * swell
      },
    })
  )
}

// Where the axe would go into the floor, and how ill that suits
interface Footing {
  direction: number
  foot: Point
  ill: number
}

// One use of it. He drags his sword back and brings it round into the ground, which splits towards his prey; then he comes along that line, whirling
class Whirl {
  // Radians: where his sword points now, and his line
  private aim: number
  private heading = 0
  private path: Point[] = []
  private pace = NEAR
  private speed = SETS_OFF
  // How opaque the cuts are
  private alpha = 0
  private isGreat = true
  private hasStruck = false
  private isOut = false
  // The wood in the room, and the shards of the split
  private soft: Prop[]
  private heaved: (Thing | undefined)[] = []
  private readonly boss: Actor
  private readonly hero: Hero
  private readonly lamp: Lamp
  private readonly cuts: Thing[]

  constructor(private readonly act: Act) {
    const { boss, hero } = act
    this.boss = boss
    this.hero = hero
    this.aim = angleAt(boss.direction)
    this.lamp = act.lamp({ ...pointOf(boss), radius: 4.5, power: 0.6 })
    // Where reeds in the water fell one could walk
    this.soft = act.props.filter((prop) => SOFT.includes(prop.kind) && act.isLand(prop))
    const looks = { layer: 'body', origin: [0.5, AIR.y / AIR.h], isLit: false, alpha: 0 } as const
    this.cuts = [-1, 12].map((z) => act.put(cutPicture(act, z > 0, 0, true), { ...looks, z }))
  }

  *run(): Script {
    yield* this.coil()
    yield* this.sweep()
    yield* this.bite()
    while (this.goOn()) yield
    yield* this.bury()
  }

  // He drags the sword back over the floor, the long way round from his prey, and holds it there
  private *coil(): Script {
    const { act, boss, hero, lamp } = this
    const { show } = act
    // Those of the great blow are shown first
    for (const isGreat of [true, false])
      for (let i = 0; i < 2 * SIDES; i++) act.prepare(cutPicture(act, i % 2 > 0, i >> 1, isGreat))
    const grind = (count: number) => {
      const [right, up] = TIPS[boss.direction] as (typeof TIPS)[number]
      Object.assign(lamp, onFloor(boss, { x: right, y: 0 }))
      strew(act, spray(act, count, [30, 120], 60, lamp), lamp, up + 1)
    }
    boss.face(hero)
    boss.pose('attack', POSES.low)
    show.play('slash')
    show.play('door')
    const steps = wrap(boss.direction - (COILS[boss.direction] ?? 0), 8)
    for (let step = 0; step < steps; step++) {
      boss.direction = wrap(boss.direction - 1, 8)
      grind(5)
      yield SECONDS.wind / steps
    }
    yield* act.phase(SECONDS.hold, (share) => {
      const time = share * SECONDS.hold
      boss.aside = time > 0.18 && time < 0.41 ? act.tremor() : 0
      lamp.power = 0.6 + 2 * time
      if (time % 0.05 < act.dt) grind(4)
    })
    boss.aside = 0
    this.aim = angleAt(boss.direction)
  }

  // Him, the cuts behind his blades and their light, with the sword where it points now; wood in its way flies apart
  private show() {
    const { act, boss, hero, lamp, aim, alpha, isGreat } = this
    boss.direction = directionOf(stepAt(aim))
    const side = nearestWay(SIDES, -aim - EIGHTH)
    // The cut behind one who stands before him is hidden by him, or it would seem to reach him
    const z = [clamp(depthTo(boss, hero) - 1, -40, -1), 12]
    this.cuts.forEach((cut, i) =>
      Object.assign(cut, {
        art: cutPicture(act, i > 0, side, isGreat),
        ...pointOf(boss),
        z: z[i],
        alpha,
        turn: boss.turn,
      })
    )
    Object.assign(lamp, along(boss, stepAt(aim), SCORE))
    this.smash((prop) => {
      const far = distance(boss, prop)
      return far < 1.2 || (far < 2.2 && wrap(angleOf(boss, prop) - aim, TURN) < 0.8)
    })
  }

  private smash(isStruck: (prop: Prop) => boolean) {
    const struck = this.soft.filter(isStruck)
    this.soft = this.soft.filter((prop) => !struck.includes(prop))
    for (const prop of struck) smash(this.act, prop, this.boss)
    if (struck.length) this.act.show.freeze(0.03)
  }

  // Whether nothing firm stands there
  private isOpen(at: Point) {
    if (this.act.isOpen(at)) return true
    const middle = centreOf(cellOf(at))
    return this.soft.some((prop) => distance(prop, middle) < 0.1)
  }

  // The places he runs through that way. What he only grazes he scrapes along; a doorway stops him only in the room his prey is in too
  private lineAt(angle: number) {
    const { act, boss, hero } = this
    const straight = Math.round((angle * 4) / TURN) * (TURN / 4)
    const angles = Math.abs(angle - straight) < 0.6 ? [angle, straight] : [angle]
    const ways = angles.map(stepAt)
    const home = roomAt(act.level, boss)
    const room = home === roomAt(act.level, hero) ? home : undefined
    const isFree = (at: Point) =>
      (!room || isIn(room, at)) &&
      [-BODY, BODY].every((dx) =>
        [-BODY, BODY].every((dy) => this.isOpen({ x: at.x + dx, y: at.y + dy }))
      )
    const places: Point[] = [pointOf(boss)]
    let last = places[0]
    while (last && places.length <= LINE) {
      const from = last
      last = ways.map((way) => along(from, way, STEP)).find(isFree)
      if (last) places.push(last)
    }
    return places
  }

  // Straight at his prey, or to where it is going, or past that as closely as what is firm lets him
  private headingNow() {
    const { act, boss, hero } = this
    const prey = act.aheadOf(Infinity, Math.min(3.4, distance(boss, hero) * 0.55))
    const angles = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].map(
      (n) => angleOf(boss, prey) + n * 0.15
    )
    const missedBy = (angle: number) =>
      Math.max(1, Math.min(...this.lineAt(angle).map((at) => distance(at, prey))))
    return nearest(angles, missedBy) ?? this.heading
  }

  // From behind him the sword comes round in one great blow, faster and faster, to where his prey stands
  private *sweep(): Script {
    const { act } = this
    const from = this.aim
    act.show.play('slash')
    yield* act.phase(SECONDS.sweep, (share) => {
      if (share * SECONDS.sweep < SECONDS.sweep - SECONDS.aimed) this.heading = this.headingNow()
      this.alpha = share
      // A full turn more if his prey has run round behind him
      this.aim = from - (1 + wrap(from - this.heading - 1, TURN)) * share ** 2
      this.show()
    })
  }

  // The gouge of the sword's tip on its way round him, if there is dry floor for one of them
  private gouge(angle: number) {
    const { act, boss, lamp } = this
    const side = nearestWay(SIDES, angle)
    const isDry = ({ parts }: (typeof GOUGES)[number]) =>
      Array.from({ length: parts + 1 }, (_, i) => along(boss, gougeWay(side, i), SCORE)).every(
        (at) => act.isLand(at)
      )
    const open = GOUGES.filter(isDry)
    if (!open.length) return
    const [gouge, ground] = [oneOf(open), groundKey(act, lamp)]
    const look = (heat: number) => gougePicture(act, ground, heat, side, gouge)
    layWound(act, boss, 5, [0.15, 1.1, 2.6], look, ground)
  }

  // The sword bites into the ground, pointing along his line, and the ground splits ahead of it, under his prey and beyond: he roars and leans into it
  private *bite(): Script {
    const { act, boss, hero, heading } = this
    const { show } = act
    const way = stepAt(heading)
    const far = distance(boss, hero)
    const tip = along(boss, way, SCORE)
    // Up the screen his back is before the tip, and what flies up there would hang round his head
    const isAway = boss.direction === 5
    this.path = this.lineAt(heading)
    this.pace = far > 4 ? FAR : NEAR
    const isMet = act.hitsLine(boss, along(boss, way, 2.3), 0.12) && act.reaches(2.8)
    const isHit = isMet && this.maul(heading)
    // There he stands beside the cleft, or he would hide it; so many pixels
    const beside = isAway && !isHit ? 13 : 0
    const hold = isHit ? SECONDS.wrench : SECONDS.bite
    if (!isHit) {
      strikeGround(act, tip, 2, hold, 1)
      if (isAway) boss.pose('attack', POSES.away)
      this.split(tip, Math.min(far + 1.6, this.path.length * STEP + 1.2) - SCORE)
    }
    this.gouge(heading)
    show.play('roar')
    show.play('hit')
    if (!isSoil(act, tip)) act.dark(0.35, 0.3)
    yield* act.phase(hold, (share) => {
      const leans = beside ? -0.12 : toScreen(way).x * 0.008
      boss.turn = leans * Math.min(1, share * 2)
      const out = clamp(Math.min(share, 0.95 - share) * 8, 0, 1)
      boss.aside = (share < 0.85 ? act.tremor() : 0) - beside * out
      for (const cut of this.cuts) cut.alpha = Math.max(0, 1 - share * hold * 7)
      if (!isAway) strew(act, spray(act, Math.round(180 * act.dt), [40, 180], 110, tip), tip, 3)
    })
    if (!isAway) strew(act, groundGrit(act, 12, [60, 220], 90, tip), tip, 4)
    show.play('slash')
    boss.pose('attack', POSES.low)
    Object.assign(this, { isGreat: false, alpha: 0.3 })
  }

  // It heaves up shards of itself on both sides, smaller and smaller, and low where they stand before the cleft
  private split(tip: Point, cells: number) {
    const { act, heading } = this
    const ways = [[0, clamp(cells, 0.5, 6)]] as const
    const [long = 0] = tear(act, tip, heading, { ways, cools: [0.4, 0.9, 1.5], life: 4 })
    this.heaved = Array.from({ length: Math.floor(long * 2) }, (_, i) => {
      const share = (i + 0.5) / (long * 2)
      const aside = stepAt(heading + ((i % 2 ? 1 : -1) * TURN) / 4)
      const tall = 14 - 7 * share + ((i * 5) % 4)
      const high = Math.round((tall * (toScreen(aside).y > 2 ? 0.55 : 1)) / 3) * 3
      const at = along(along(tip, stepAt(heading), share * long), aside, 0.4 - 0.15 * share)
      return heaveUp(act, at, high, { after: TEARS * share, isMirrored: i % 4 > 1 })
    })
  }

  // The sword goes through his prey, stretched out at him in that still moment, and throws him aside, rather to where the orc's back does not hide him
  private maul(angle: number): boolean {
    const { act, boss, hero } = this
    const { show } = act
    // One hit in each use, whatever Shield does to it
    this.hasStruck = true
    if (!act.harm(HARM, 'heavy')) {
      this.runOut(hero)
      return false
    }
    Object.assign(this, { aim: angle - 0.1, alpha: 1, isGreat: true })
    this.show()
    Object.assign(this.cuts[1] ?? {}, { z: 40 })
    const fall = (way: Point) => act.ray(hero, way, THROWS, HERO_RADIUS)
    const ways = [4, 3, 2, 1, 0]
      .flatMap((n) => [angle - (n * TURN) / 16, angle + (n * TURN) / 16])
      .map(stepAt)
    const thrown = nearest(ways, (way) => {
      const { far, ...at } = fall(way)
      return (THROWS - far) * 2 + (hides(boss, at) ? 3 : 0) - toScreen(way).y / 30
    })
    if (thrown) {
      // One it has felled lies where he was
      this.runOut(hero.downFor === undefined ? fall(thrown) : hero)
      act.throwHero(thrown, THROWS, { speed: 11, hop: 12 })
    }
    show.burst('blood', hero, 22)
    show.play('hit')
    show.freeze(0.12)
    show.shake(0.25, 3)
    return true
  }

  // Near his way, on floor, seen by the player and not on him or before him
  private footingAt(from: Point, prey: Point): Footing {
    const { act, heading } = this
    const isHigh = (at: Point) =>
      act.isLand(at) ? !this.isOpen(at) : hasHighWall(act.level, cellOf(at))
    const before = [
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      ...[0.6, 1, 1.4, 1.8, 2.2, 2.6].map((off) => ({ x: off, y: off })),
    ]
    const footings = AXES.map(({ direction, head: [right, up] }) => {
      const foot = onFloor(from, { x: right, y: 4 - up })
      const faults = [
        this.isOpen(foot) ? 0 : 9,
        before.some((off) => isHigh(along(foot, off, 1))) ? 4 : 0,
        hides(from, prey) || distance(foot, prey) < 1.9 ? 3 : 0,
      ]
      const off = Math.abs(turnTo(heading, angleAt(direction)))
      return { direction, foot, ill: faults.reduce((sum, fault) => sum + fault, off) }
    })
    return nearest(footings, ({ ill }) => ill) as Footing
  }

  // He has struck or passed his prey: carried on as far as he can, but rather less far than to turn about with the axe
  private runOut(prey: Point) {
    const rest = this.path.slice(0, PAST + 1)
    const footings = rest.map((at, i) => ({ ...this.footingAt(at, prey), i }))
    const last = nearest(footings, ({ ill, i }) => ill - i * 0.03)
    this.path = rest.slice(0, (last?.i ?? 0) + 1)
    this.isOut = true
    if (last) prepareTear(this.act, last.foot, angleAt(last.direction), SPLITS)
  }

  // One step along his line with the blades going round, at every turn into the floor; false once it is over
  private goOn(): boolean {
    const { act, boss, hero, heading, lamp } = this
    const { show, dt } = act
    const closest = Math.min(...this.path.map((at) => distance(at, hero)))
    const isPast = closest >= distance(boss, hero) - 0.01
    if (!this.isOut && (isPast || (closest > REACH && this.path.length < PAST))) this.runOut(hero)
    this.speed = Math.min(this.pace.most, this.speed + this.pace.gains * dt)
    let step = this.speed * dt
    while (step > 0 && this.path[0]) {
      const next = this.path[0]
      const far = distance(boss, next)
      Object.assign(boss, upTo(boss, next, step))
      if (far <= step) this.path.shift()
      step -= far
    }
    const before = turnTo(heading, this.aim)
    this.aim -= TURN * 3 * dt
    this.alpha = Math.min(0.95, this.alpha + 5 * dt)
    this.show()
    const after = turnTo(heading, this.aim)
    if (Math.abs(after) < 0.7)
      strew(act, spray(act, Math.round(240 * dt), [30, 120], 40, lamp), lamp, 3)
    if (before > 0 && before < 1.5 && after <= 0) {
      show.play('slash')
      this.gouge(heading + within([-0.35, 0.35]))
      strikeGround(act, lamp, -2, 0.18, 0.4)
      if (isSoil(act, lamp)) flingShards(act, lamp, heading - 0.6, 0.9, 0.6, [6, 9, 3, 6, 3])
    }
    // Whoever is before him is struck as soon as the sword gets to him, one behind him only if it goes through him
    const angle = angleOf(boss, hero)
    const isBefore = Math.abs(turnTo(heading, angle)) < 1.9
    const isMet = isBefore || wrap(angle - this.aim, TURN) < BLADES[0].span
    if (!this.hasStruck && isMet && act.reaches(REACH)) this.maul(angle)
    return this.path.length > 0
  }

  // The axe goes into the floor: he stands at once, the stone flies on
  private *bury(): Script {
    const { act, boss, hero } = this
    const { show } = act
    for (const cut of this.cuts) cut.remove()
    act.putOut(this.lamp)
    const { direction, foot } = this.footingAt(boss, hero)
    const facing = angleAt(direction)
    Object.assign(boss, { direction, turn: 0, aside: 0 })
    boss.pose('attack', POSES.bent)
    this.smash((prop) => distance(foot, prop) < 1)
    // Struck away, or the axe would vanish among them
    for (const shard of this.heaved) if (shard && distance(foot, shard) < 1.5) shard.remove()
    const slabs = this.standSlabs(foot)
    tear(act, foot, facing, SPLITS)
    const level = depthTo(foot, boss)
    strikeGround(act, foot, level - 3, isSoil(act, foot) ? 0.4 : 0.2, 2)
    strew(act, spray(act, 12, [60, 260], 90, foot), foot, 6)
    // From beyond the axe, not to hide it in the still moment
    flingShards(act, along(foot, stepAt(facing), 0.3), facing, 1.4, 2.2, [9, 12, 15, 6, 15, 9])
    show.play('boom')
    yield 0.05
    show.freeze(0.13)
    yield 0.1
    act.dark(0, 2)
    // His chest heaves
    const [seconds, breaths] = this.hasStruck ? [0, 2] : [SECONDS.missed, 3]
    const heaves = (share: number) => (1 - Math.cos(share * breaths * TURN)) / 2
    yield* act.tween(boss, { sy: 0.96 }, SECONDS.spent + seconds, heaves)
    strew(act, groundGrit(act, 10, [40, 170], 70, foot), foot, 4)
    show.play('tink')
    boss.pose('attack', POSES.torn)
    yield 0.12
    boss.pose('attack', POSES.up)
    for (const slab of slabs) if (slab) slab.z = 0
    yield* act.tween(boss, { sy: 1 }, 0.18, EASES.out)
  }

  // The floor broken up to both sides of the axe, and before it. The head of the axe is part of his picture, so they are sorted with him
  private standSlabs(foot: Point) {
    const { act, boss } = this
    const level = depthTo(foot, boss)
    return [
      { aside: -0.55, high: 15, z: -2 },
      { aside: 0.55, high: 12, z: -2 },
      { aside: -0.35, high: 9, z: 2 },
      { aside: 0.3, high: 6, z: 2 },
    ].map(({ aside, high, z }) => {
      const at = along(foot, stepAt(-EIGHTH), aside)
      return heaveUp(act, at, high, { life: 4.3, isMirrored: aside > 0, z: level + z })
    })
  }
}

// Step across his line and he is carried past, buries his axe in the floor and can be struck
export const WHIRL: Special = {
  name: 'whirl',
  // From afar only with nothing in the way until his blades are there: he runs straight, and would go past one who stands behind something
  isFor: ({ hero, walk }, orc) => {
    const far = distance(orc, hero)
    return far < 2.5 || !wayFrom(walk, orc, towards(orc, hero), far - 1.8, 0.4).isStopped
  },
  run: (act) => new Whirl(act).run(),
}

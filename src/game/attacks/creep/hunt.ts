import { sparks, type Recipe } from '../../art/bursts'
import { FIRE, SMOKE, tintOf } from '../../art/palette'
import { stillOf } from '../../art/sheets'
import {
  along,
  angleOf,
  clamp,
  depthTo,
  distance,
  farAlong,
  lengthOf,
  mix,
  nearest,
  pointOf,
  sideOf,
  stepAt,
  toScreen,
  towards,
  TURN,
  type Point,
} from '../../iso'
import { EASES, isWithHim, type Act, type Script, type Special } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import type { Hero } from '../../rules/hero'
import { flamesOf, type Flame, type Lamp } from '../../rules/light'
import type { Thing } from '../../rules/things'
import { fitNear, hasClearWay, wayFrom } from '../../world/grid'
import { groundGrit, strew } from '../debris'
import { isOpenTo, markOn, openTo } from './body'
import {
  EMBER,
  FLESH,
  GOLD,
  layGash,
  PIECE,
  putCuts,
  rimPicture,
  spill,
  woundPictures,
  type Rim,
} from './night'

// Seconds it circles him, radians it goes round him, and those a second on average at most, or it whips from one side of him to the other
const CIRCLES = { seconds: [0.7, 1.05], radians: [2, 4], pace: 4.5 } as const
// The same again, so many times at most, while something stands between them or it is too near to come at him
const AGAIN = { seconds: 0.35, radians: 0.8, most: 2 }
// Seconds that a beat of its wings takes, about
const BEAT = 0.62
// Seconds it stands still with its line fixed, and then draws back, by so many cells
const HOLD = { still: 0.42, back: 0.2, by: 0.5 }
// Cells a second as it comes, and seconds it lies on its claws before it rises
const SPEED = 23
const REST = 1
// Times a common blow, less by as much as it has grown, and the cells round its claws that they tear
const HARM = 2.7
const REACH = 0.73
// Pixels before its feet at which its claws are in him, those it flies over the floor, and from its feet up to where it turns
const BEFORE = 35
const FLOWN = 17
const CHEST = 46
// Cells off him that it starts from, those it needs at least, and those behind him where it comes to rest
const FAR = 4
const RUN = 1.2
const BEYOND = 2.8
// Cells its line has to be free to each side, those it likes to have where it lands, and from the middle of its flight to a wall
const BODY = 0.28
const WINGS = 0.6
const SPARE = 0.7
// Shares of the light that go with the beat of its wings, and with the last flame
const DUSK = 0.25
const NIGHT = 0.84
// Cells from him within which every flame goes out
const NEAR = 12
// Of its walk: wings up, swept back, open as it strikes, folded on its claws; and how many there are
const POSES = { up: 0, swept: 4.5, open: 3.5, folded: 5.5 }
const PICTURES = 8
// Steps after its claws are in him at which the gold bursts into flesh: in the still moment no time goes by
const BURSTS_AT = 3
// What is left of a flame: its wick as it dies, and the smoke of that
const EMBERS = [FIRE[1], FIRE[0], '#5a1a16']
const WISP: Recipe = {
  count: 2,
  colours: SMOKE.map(tintOf),
  speed: [1, 7],
  life: [0.6, 1.1],
  size: [2, 4],
  gravity: -34,
}

// A flame near him: how far it is from the wings that put it out, and which way they blow it
interface Light extends Flame {
  far: number
  away: Point
}

// The line it comes along: which way, how far his place is, how far it goes, and from where on its claws tear the floor in how many pieces
interface Line {
  way: Point
  near: number
  all: number
  first: number
  pieces: number
}

const lightsNear = ({ level, boss, hero }: Act): Light[] =>
  flamesOf(level)
    .filter(({ foot }) => distance(foot, hero) < NEAR)
    .map((flame) => ({
      ...flame,
      far: distance(boss, flame.foot),
      away: towards(boss, flame.foot),
    }))

// Seconds that so many radians round him take it at the least
const timeFor = (turn: number) => Math.abs(turn) / CIRCLES.pace

// As it flies it is seen from behind, to the right or to the left
const flightTo = (way: Point) => 5 - sideOf(way)
const FLIGHTS = [4, 6]

// One use of it. A wingbeat kills every light; it circles him in the dark, stops with its wings up, and stoops on him claws first
class Hunt {
  private readonly boss: Actor
  private readonly hero: Hero
  private readonly lights: Light[]
  // How many of them are out
  private out = 0
  // It as the room lights it, and over that as the dark shows it
  private readonly body: Thing
  private readonly edge: Thing
  private rim = EMBER
  // Round him in the dark, and round it as it stops
  private readonly pool: Lamp
  private readonly glow: Lamp
  // Steps since its claws came to where he is
  private metFor: number | undefined
  // It has come down, and the lights may burn again
  private isDone = false

  constructor(private readonly act: Act) {
    const { boss, hero } = act
    this.boss = boss
    this.hero = hero
    this.lights = lightsNear(act)
    this.pool = act.lamp({ ...pointOf(hero), radius: 3.3, power: 0 })
    this.glow = act.lamp({ ...pointOf(boss), radius: 3, power: 0 })
    this.body = act.putDouble(boss, { body: boss.monster })
    this.edge = act.putDouble(boss, { body: boss.monster, isLit: false, alpha: 0 })
    this.body.each = () => this.follow()
    // Of itself only its shadow is left
    boss.sx = 0
  }

  *run(): Script {
    const { act, boss } = this
    yield* this.darken()
    // In the dark he sees it behind walls too, or he would lose it
    for (const picture of [this.body, this.edge]) picture.isSeen = true
    const { seconds, radians } = CIRCLES
    yield* this.circle(act.random.between(...radians), act.random.between(...seconds))
    for (let i = 0; i < AGAIN.most && !this.isFree(boss); i++)
      yield* this.circle(AGAIN.radians, AGAIN.seconds)
    const line = this.lineNow()
    yield* this.stop(line)
    yield* this.comeThrough(line)
    yield* this.rise()
  }

  // Both pictures turn about its chest, for it flies
  private follow() {
    const { act, boss, hero, body, edge, rim, metFor } = this
    if (metFor !== undefined) {
      if (metFor === BURSTS_AT) this.rim = FLESH
      this.metFor = metFor + 1
    }
    const { x, y, lift, turn, scale, still } = boss
    const high = CHEST * scale
    const aside = -high * Math.sin(turn)
    const place = { x, y, aside, height: lift + high * (1 - Math.cos(turn)), turn, scale }
    const isWhole = edge.alpha < 1 && metFor === undefined
    const z = isWhole ? 0 : this.behind(boss, 3)
    Object.assign(body, place, { art: still, z })
    if (edge.alpha > 0)
      Object.assign(edge, place, { art: rimPicture(act, still, rim), z: z + 0.01 })
    Object.assign(this.pool, pointOf(hero))
    Object.assign(this.glow, { x, y })
  }

  // What puts a picture there behind it, and that close to him behind him too, who would be lost in its wings
  private behind(at: Point, near: number) {
    const { boss, hero } = this
    const before = distance(at, hero) < near ? hero : at
    return Math.min(0, depthTo(at, boss) - 0.2, depthTo(at, before) - 0.2)
  }

  // Its pictures of the walk, each painted before it is seen
  private prepare(directions: readonly number[], rim: Rim, steps: readonly number[]) {
    const { act, boss } = this
    for (const direction of directions)
      for (const step of steps)
        act.prepare(rimPicture(act, stillOf(boss.monster.kind, 'walk', direction, step), rim))
  }

  private pose(step: number) {
    this.boss.pose('walk', step / PICTURES)
  }

  // The wings go up, and with one beat the lights die from it to the walls
  private *darken(): Script {
    const { act, boss, hero, lights } = this
    const { show } = act
    openTo(boss, towards(boss, hero))
    this.pose(POSES.up)
    this.prepare([boss.direction], EMBER, [0, 1, 2, 3, 4])
    this.prepare(FLIGHTS, EMBER, [4, 5, 6, 7, 0, 1, 2, 3])
    show.play('roar')
    yield* act.tween(boss, { lift: FLOWN }, 0.2, 'out')
    yield 0.35
    show.play('boom')
    show.shake(0.3, 3)
    act.dark(lights.length ? DUSK : NIGHT, 0.45)
    act.go(act.tween(this.edge, { alpha: 1 }, 0.5, 'in'))
    act.go(act.tween(this.pool, { power: 0.95 }, 0.5, 'in'))
    for (const light of lights) act.go(this.blowOut(light))
    boss.play('walk', 0.2, { to: 0.6 })
    yield 0.2
  }

  // The gust bends a flame over and tears it off its wick, which smokes on while its last ember dies. When it has come down the flame catches again
  private *blowOut({ object, foot, height, far, away }: Light): Script {
    const { act, boss, lights } = this
    const { show } = act
    // None of it is drawn where he does not see it
    const spark = (at: Point, up: number) => {
      if (act.isSeen(foot)) show.burst('ember', at, height + up)
    }
    yield Math.min(0.45, far / 20)
    act.gust(object, { burns: 1, lean: sideOf(away) })
    yield 0.1
    act.gust(object, { burns: 0, lean: 0 })
    this.out++
    act.dark(mix(DUSK, NIGHT, this.out / lights.length), 0.4)
    spark(along(foot, away, 0.3), 1)
    const looks = { layer: 'hung', isLit: false, life: 1.1 } as const
    const wick = act.put('speck', { ...foot, height: height - 1, ...looks })
    for (let i = 0; i < 9; i++) {
      wick.fill = EMBERS[Math.floor(i / 3)]
      if (act.isSeen(foot)) show.burst(WISP, foot, height + 2)
      yield 0.13
    }
    while (!this.isDone) yield
    yield 0.1 + distance(foot, boss) * 0.07
    act.gust(object, { burns: 1, lean: 0 })
    spark(foot, 3)
    show.flare(foot, 3, 0.6, 0.3)
  }

  // How far from there it can fly that way over the floor
  private leash(from: Point, angle: number) {
    const { act, boss } = this
    const spare = SPARE * boss.scale
    const { far } = wayFrom(act.fight.overhead, from, stepAt(angle), FAR + spare, 0)
    return Math.max(0.5, far - spare)
  }

  // Whether it can come at him from there: not too near, and nothing between
  private isFree(at: Point) {
    const { act, hero } = this
    return distance(at, hero) > RUN && hasClearWay(act.walk, at, hero, BODY)
  }

  // How far round to its place: there in time, far off him, nothing between, room for its wings behind him, across the screen rather than down it
  private turnFrom(from: number, wanted: number, seconds: number) {
    const { act, hero } = this
    const turns = Array.from({ length: 48 }, (_, i) => ((i + 1) / 24 - 1) * TURN)
    const down = (angle: number) => Math.cos(angle) + Math.sin(angle)
    const illOf = (turn: number) => {
      const end = from + turn
      const path = [0.2, 0.4, 0.6, 0.8].map((share) => from + turn * share)
      const { far } = act.ray(hero, stepAt(end), FAR, BODY)
      const beyond = act.ray(hero, stepAt(end + Math.PI), BEYOND, WINGS * this.boss.scale).far
      const tightest = Math.min(...path.map((angle) => this.leash(hero, angle)))
      const isFree = this.isFree(along(hero, stepAt(end), this.leash(hero, end)))
      const faults =
        1.5 * Math.abs(Math.abs(turn) - wanted) +
        10 * Math.max(0, timeFor(turn) - seconds) +
        (isFree ? 0 : 8) +
        7 * Math.max(0, Math.abs(down(end)) - 0.5) +
        2 * Math.max(0, ...path.map(down))
      return faults - 3 * far - 2 * beyond - tightest - act.random.between(0, 1)
    }
    return nearest(turns, illOf) ?? wanted
  }

  // Round him, leaning into its flight, with slow beats that begin and end down, in so many seconds if it can
  private circle(radians: number, seconds: number): Script {
    const { act, boss, hero } = this
    const from = angleOf(hero, boss)
    const turn = this.turnFrom(from, radians, seconds)
    const takes = Math.max(seconds, timeFor(turn))
    const beats = Math.round(takes / BEAT)
    const markNow = markOn(act)
    let radius = distance(hero, boss)
    return act.phase(takes, (share) => {
      const mark = markNow()
      const angle = from + turn * EASES.inOut(share)
      radius += (this.leash(mark, angle) - radius) * Math.min(1, 9 * act.dt)
      const way = stepAt(angle + (Math.sign(turn) * Math.PI) / 2)
      Object.assign(boss, along(mark, stepAt(angle), radius), {
        direction: flightTo(way),
        turn: 0.4 * (way.x - way.y) * Math.sin(Math.PI * share),
      })
      this.pose(PICTURES * ((0.6 + beats * share) % 1))
    })
  }

  // It comes to rest where its wings have room if it can, and before him if he stands at a wall
  private lineNow(): Line {
    const { act, boss, hero } = this
    const mark = pointOf(hero)
    const straight = towards(boss, mark)
    const roomFor = (radius: number) => act.ray(mark, straight, BEYOND, radius * boss.scale).far
    const [roomy, narrow] = [roomFor(WINGS), roomFor(BODY)]
    const beyond = roomy >= 1.5 ? roomy : narrow >= 0.9 ? narrow : -0.9
    // Where all of it fits, for from there it walks on
    const end = fitNear(act.walk, along(mark, straight, beyond), boss.radius)
    const way = towards(boss, end)
    const [near, all] = [farAlong(boss, mark, way) + HOLD.by, distance(boss, end) + HOLD.by]
    const first = Math.max(0, Math.min(near - 1.4, all - 2))
    return { way, near, all, first, pieces: Math.floor((all - first) / PIECE) }
  }

  // Its wings snap up and its edges turn to gold, until it comes
  private *stop({ way, pieces }: Line): Script {
    const { act, boss } = this
    boss.direction = flightTo(way)
    act.show.play('roar')
    this.rim = GOLD
    act.go(act.tween(this.glow, { power: 1 }, 0.1))
    boss.play('walk', 0.08, { from: 0.6, to: 0 })
    this.prepare([boss.direction], GOLD, [4, 3, 5])
    this.prepare([boss.direction], FLESH, [3, 5, 6])
    act.prepare(...woundPictures(act, way, pieces))
    yield HOLD.still
    const back = along(boss, way, -HOLD.by)
    const drawn = { ...back, lift: FLOWN + 8, turn: -0.15 * sideOf(way) }
    yield* act.tween(boss, drawn, HOLD.back, 'out')
  }

  // Head first through where he stood, tearing the floor open, until its claws have braked it
  private *comeThrough({ way, near, all, first, pieces }: Line): Script {
    const { act, boss, hero } = this
    const { show } = act
    const from = { ...pointOf(boss), lift: boss.lift, turn: boss.turn }
    const side = sideOf(way)
    const before = (BEFORE * boss.scale) / lengthOf(toScreen(way))
    const lean = side * (1 + 0.35 * (way.x + way.y))
    const low = 26 - CHEST * boss.scale
    let [gone, torn, left] = [0, 0, 0]
    show.play('slash')
    while (gone < all - 0.02) {
      yield
      for (; left < 2 && gone >= left * 1.4 && gone < near - 1.5; left++) this.leaveEdge()
      // Where on its line its claws are in him
      const ahead = farAlong(from, hero, way) - before
      const met = clamp(ahead, gone, all - 0.02)
      const next = Math.min(all, gone + SPEED * clamp((all - gone) / 0.9, 0.12, 1) * act.dt)
      gone = this.metFor === undefined ? Math.min(met, next) : next
      // Its wings sweep back, open as it strikes, and fold as it comes up on its claws
      const fallen = Math.min(1, gone / Math.max(0.5, near - before))
      const risen = 1 - clamp((all - gone) / clamp(all - near + before, 0.2, 1.4), 0, 1)
      const dived = fallen > 0.8 ? POSES.open : fallen > 0.15 ? POSES.swept : POSES.up
      this.pose(risen > 0.5 ? POSES.folded : dived)
      const lift = low + (from.lift - low) * (1 - fallen) ** 1.5 + (-8 * boss.scale - low) * risen
      const turn = mix(from.turn, lean, Math.min(1, fallen * 2.5)) + (side * 0.25 - lean) * risen
      Object.assign(boss, along(from, way, gone), { lift, turn })
      for (; torn < pieces && first + (torn + 1) * PIECE <= gone; torn++) {
        const at = along(from, way, first + (torn + 0.5) * PIECE)
        if (!act.isLand(at)) continue
        layGash(act, at, way, torn, pieces)
        strew(act, sparks(4, [50, 210], 70), at, 4)
        strew(act, groundGrit(act, 3, [30, 130], 120, at), at, 4)
      }
      if (this.metFor !== undefined || gone < met) continue
      this.metFor = 0
      show.flare(boss, 7, 1, 0.35)
      const claws = along(boss, way, before - 0.5)
      // What he got between them saves him, as it hung there and as it is here
      const isOpen = [along(from, way, HOLD.by), boss].every((at) => isOpenTo(act, at))
      if (isOpen && act.hits(claws, REACH) && act.harm(HARM / boss.scale, 'heavy')) this.maul(way)
    }
  }

  // Where it was a moment ago it still hangs in the dark
  private leaveEdge() {
    const { act, boss, edge } = this
    const { art, aside, height } = edge
    const each = (ghost: Thing) => void (ghost.z = this.behind(ghost, Infinity))
    act.leaveGhost(boss, 0.45, 0.18, { art, aside, height, sx: 1, isLit: false, each })
  }

  // The moment itself: its claws are in him, drag his blood out along its way, and time stands still
  private maul(way: Point) {
    const { act, hero } = this
    const { show } = act
    const side = sideOf(way)
    show.play('hit')
    show.shake(0.35, 4)
    act.throwHero(way, 0.8, { speed: 9, hop: 10 })
    // The red of a hit would hide him in it
    Object.assign(hero, { flash: 0, turn: side * 0.3 })
    act.go(act.tween(hero, { turn: 0 }, 0.3, 'in'))
    putCuts(act, way)
    spill(act, way)
    show.freeze(0.14)
  }

  // On its claws, its back to him and its wings on the floor, until it has its breath again. The lights catch again, and the blood goes out of its wings
  private *rise(): Script {
    const { act, boss } = this
    const { show } = act
    this.isDone = true
    show.play('boom')
    show.shake(0.25, 3)
    show.burst(sparks(14, [50, 210], 70), boss, 3)
    show.flare(boss, 5, 1, 0.7)
    act.dark(0, 0.5)
    for (const lamp of [this.pool, this.glow]) act.go(act.tween(lamp, { power: 0 }, 0.35))
    act.go(act.tween(this.edge, { alpha: 0 }, 0.8))
    yield* act.phase(REST, (share) => {
      const breath = Math.sin(share * REST * 7)
      boss.pose('walk', breath < -0.3 ? 0.8 : 0.68)
      boss.lift = breath * 1.5 - 8 * boss.scale
    })
    act.go(act.tween(boss, { lift: 0, turn: 0 }, 0.45))
    boss.play('walk', 0.2, { from: 0.8, to: 0.99 })
    yield 0.2
    boss.play('attack', 0.3, { from: 0.75, to: 1 })
    yield 0.3
    for (const picture of [this.body, this.edge]) picture.remove()
    boss.sx = 1
  }
}

// When it stops, step across its line, and its back is yours
export const HUNT: Special = {
  name: 'hunt',
  isFor: isWithHim,
  run: (act) => new Hunt(act).run(),
}

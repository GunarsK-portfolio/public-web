import { within } from '../../art/bursts'
import { tintOf } from '../../art/palette'
import {
  along,
  asideOf,
  clamp,
  directionTo,
  distance,
  mix,
  nearest,
  partWay,
  pixelsFrom,
  pointOf,
  stepAt,
  toScreen,
  towards,
  TURN,
  wayOf,
  type Point,
} from '../../iso'
import { EASES, isWithHim, type Act, type Script, type Special } from '../../rules/act'
import { seenAt, type Actor } from '../../rules/actor'
import type { Hero } from '../../rules/hero'
import type { Flame, Lamp } from '../../rules/light'
import type { Thing, ThingOptions } from '../../rules/things'
import { canStand, hasClearWay } from '../../world/grid'
import { roomAt } from '../../world/level'
import {
  bladePicture,
  COLD,
  crescentPicture,
  CREST_STEPS,
  crestPicture,
  crestPictures,
  frameOf,
  GOLDEN,
  heldAt,
  HOLY,
  paintRibbons,
  RED,
  sparkPicture,
  WHITE_HOT,
  type Hold,
  type Stolen,
} from './holyfire'
import { HELD_LIGHT, LitFloor, Moving, RING, shadeBehind, type Shade } from './shade'

// Seconds: its flight, the flames on their way, the held moment, and the end of that, when all light is drawn in
const LANDS = 0.32
const GATHERS = 0.85
const HOLDS = 0.9
const DRAWN = 0.18
// Seconds from the stroke to the still moment, of its opening, for each flame that burns again at most, of the marks on the floor and until those are gone
const BURSTS = 0.12
const OPENS = 1.6
const REKINDLES = 0.2
const MARKED = 3
const FADES = 0.9
// Times a common blow, and cells he is thrown
const HARM = 2.5
const THROWS = 1.8
// Cells: how near it lands at most, and pixels it rises before the stroke
const NEAR = 2.6
const RISES = 16
// Cells it would rather fly than look away from us, by the way it faces: one would see nothing but its back
const AWAY = [0, 2, 0, 2, 6, 6, 6, 2]
// The flames of the ring: how many, how large by turns, and pictures a second
const PIECES = 40
const SIZES = [1, 0, 2, 1, 0, 1, 2, 1, 0, 2]
const WHIPS = 18
// What is left of a flame that is drawn off
const EMBERS = 0.1
// How near him a shade still spares him, in cells
const SAFE = 0.2
const SPARKS = {
  count: 6,
  colours: HOLY.slice(0, 4).map(tintOf),
  speed: [15, 90],
  life: [0.3, 1.1],
  size: [2, 1],
  gravity: 60,
  up: 60,
  glows: true,
} as const

// A flame of the room, as it burns now, and its way to the spear
interface Fire extends Flame, Stolen {
  burns: number
  lean: number
}

// A flame of the ring
interface Piece {
  thing: Thing
  way: Point
  size: number
  phase: number
  // Where the ring was as this one came to a wall
  stoppedAt?: number
}

// Where it is or near him, with open floor at its back for him to run to, and facing down the screen
function landingSpot(act: Act): Point {
  const { boss, hero, walk } = act
  const own = pointOf(boss)
  const isGood = (at: Point) => {
    const way = wayOf(directionTo(at, hero))
    return (
      distance(at, hero) < NEAR + 0.2 &&
      act.isInRoom(at) &&
      hasClearWay(walk, at, hero, 0.3) &&
      [0, -1.2, -2].every((far) => canStand(walk, along(at, way, far), 0.4))
    )
  }
  const spots = [NEAR, 2, 1.5].flatMap((far) =>
    Array.from({ length: 24 }, (_, i) => along(hero, stepAt((i * TURN) / 24), far))
  )
  const cost = (at: Point) =>
    distance(at, own) + 3 * (NEAR - distance(at, hero)) + (AWAY[directionTo(at, hero)] ?? 0)
  return nearest([own, ...spots].filter(isGood), cost) ?? own
}

// Through the air to there, in the time a wing beats
function flyTo(act: Act, to: Point) {
  const { boss } = act
  if (distance(boss, to) < 0.3) return boss.play('attack', LANDS, { to: 0.29 })
  boss.play('swoop', LANDS)
  act.go(act.tween(boss, { lift: 34 }, LANDS, (share) => Math.sin(Math.PI * share ** 0.7)))
  act.go(act.tween(boss, pointOf(to), LANDS, 'in'))
  for (const after of [0.12, 0.24])
    act.later(after, () => act.leaveGhost(boss, 0.4, 0.2, { z: -30, fill: HOLY[1] }))
}

// The flames of the room. Their ways to the spear are bent away from the hero, and far where he would stand behind one
function firesOf({ flames, hero }: Act): Fire[] {
  return flames.map((flame) => {
    const { x, y } = toScreen(flame.foot)
    const own = toScreen(hero)
    const isBehind = y > own.y && Math.abs(x - own.x) < 60
    const bow = (x < own.x ? -1 : 1) * (isBehind ? 70 : 14)
    return { ...flame, root: { x, y: y - flame.height - 6 }, bow, burns: 1, lean: 0 }
  })
}

// Its spear drinks all flames of the room and lets them go as one ring
class Rite {
  private readonly began: number
  private readonly boss: Actor
  private readonly hero: Hero
  private readonly fires: Fire[]
  private readonly air: Moving
  private readonly blade: Thing
  private readonly glint: Thing
  private readonly glow: Thing
  private readonly lamp: Lamp
  // Which light lies on the floor, how far that is drawn in, and cells the shade has grown to
  private look = { level: 0, drawn: 1, reach: 0 }
  // Cells the ring has run, and its flames
  private front = 0
  private pieces: Piece[] = []
  private caughtAt = -Infinity

  constructor(
    private readonly act: Act,
    private readonly from: Point,
    private readonly direction: number,
    private readonly shadeAt: Shade,
    private readonly floor: LitFloor
  ) {
    const { boss, hero, time } = act
    this.began = time
    this.boss = boss
    this.hero = hero
    this.fires = firesOf(act)
    const looks = this.looks
    this.blade = act.put('speck', { ...looks, z: 5 })
    this.glint = act.put(sparkPicture(act), { ...looks, scale: 1, z: 6 })
    this.glow = act.glow('glow', { ...looks, scale: 0.4 })
    this.lamp = act.lamp({ ...from, radius: 9, power: 0.3 })
    // The light of the spear on its own body
    act.putDouble(boss, {
      glows: true,
      z: 0.6,
      alpha: 0,
      life: looks.life,
      each: (shine) => {
        const alpha = this.lamp.power - 0.72
        Object.assign(shine, { art: boss.still, height: boss.lift, alpha })
      },
    })
    const points = [0, RISES].map((lift) => {
      const { x, y } = this.goalOf(this.pointAt('raised', 0))
      return { x, y: y - lift }
    })
    this.air = new Moving(act, 'air', frameOf(this.fires, points), { layer: 'spark', z: 200 })
  }

  *run(): Script {
    const { act, boss, direction, fires, lamp } = this
    const { show } = act
    this.gather(0)
    show.play('door')
    show.play('fire')
    act.dark(0.95, GATHERS)
    act.go(this.course())
    yield GATHERS
    show.play('zap')
    show.shake(HOLDS - DRAWN, 1)
    const blades = [WHITE_HOT, GOLDEN, RED, COLD].map(
      (heat) => bladePicture(act, 'thrust', direction, heat).picture
    )
    act.prepare(crescentPicture(act, direction).picture, ...blades, ...crestPictures(act))
    yield HOLDS
    this.burst()
    yield BURSTS
    show.shake(0.45, 4)
    show.freeze(0.12)
    act.go(act.tween(boss, { lift: 3 }, OPENS, (share) => Math.sin(3 * Math.PI * share) ** 2))
    yield OPENS - this.rekindles * fires.length
    act.dark(0, 1.4)
    for (const fire of fires) yield* this.rekindle(fire)
    boss.play('attack2', 0.3, { from: 0.7 })
    act.putOut(lamp)
    yield 0.3
  }

  // Quicker where there are many
  private get rekindles() {
    return Math.min(REKINDLES, OPENS / 2 / this.fires.length)
  }

  // What shines on its spear
  private get looks() {
    const { from, boss } = this
    return {
      ...from,
      layer: 'spark',
      origin: [0.5, 0.5],
      isLit: false,
      holder: boss.monster,
      scale: boss.scale,
      life: GATHERS + HOLDS + 1.4,
    } as const satisfies ThingOptions
  }

  // All that changes in each step, from the first shade until the marks are gone
  private *course(): Script {
    const { act, began, floor } = this
    const ends = GATHERS + HOLDS + MARKED
    for (let since = 0; since < ends + FADES;) {
      since = act.time - began
      if (this.pieces.length) this.roll()
      else this.gather(since)
      this.showHero(since)
      const left = 1 - Math.max(0, (since - ends) / FADES)
      floor.paint({ ...this.look, front: this.front, left }, this.front > 24 && left === 1)
      yield
    }
    floor.remove()
  }

  private hides({ x, y }: Point) {
    const { shadeAt } = this
    return [-SAFE, 0, SAFE].some((off) => shadeAt({ x: x + off, y }) || shadeAt({ x, y: y + off }))
  }

  // Light on him from the ring as it seizes him, and dusk where he is safe
  private showHero(since: number) {
    const { act, hero, from } = this
    const isCaught = act.time - this.caughtAt < 0.5
    const isSafe = since > 0.4 && this.front < 14 && this.hides(hero)
    hero.tint = isCaught ? '#ffd8a8' : isSafe ? '#c8c4e4' : undefined
    hero.turn = isCaught && hero.isThrown ? -0.4 * Math.sign(pixelsFrom(hero, from).x) : 0
  }

  // Where so far from the point to the hand is on the screen, from its feet
  private pointAt(hold: Hold, share: number) {
    const { hand, tip } = heldAt(hold, this.direction)
    return seenAt(this.boss, partWay(tip, hand, share))
  }

  // Where the flames fly to for that, in pixels of the level: a little below it
  private goalOf({ x, y }: Point) {
    const foot = toScreen(this.from)
    return { x: foot.x + x, y: foot.y + y + 8 }
  }

  // Puts the light on its spear as it holds that now, so much of it out
  private light(hold: Hold, heat: number, out = 1) {
    const { act, boss, blade, glow, direction } = this
    const { picture: art, origin } = bladePicture(act, hold, direction, heat, out)
    Object.assign(blade, { art, origin, height: boss.lift })
    const middle = this.pointAt(hold, 1 - 0.75 * out)
    Object.assign(glow, { aside: middle.x, height: -middle.y })
  }

  // The cold spear shoots up from behind its shoulder, the flames are drawn off and pressed into its point, and at last all light runs back into it
  private gather(since: number) {
    const { act, boss, air, fires, glint, glow, lamp } = this
    const grown = clamp((since - 0.2) / (GATHERS - 0.2), 0, 1)
    const pressed = clamp((since - GATHERS) / 0.15, 0, 1)
    const drawn = clamp((since - GATHERS - HOLDS + DRAWN) / 0.06, 0, 1)
    boss.lift = RISES * EASES.inOut(clamp(since / (GATHERS + HOLDS - DRAWN), 0, 1))
    const out = clamp(Math.ceil(since * 34) / 4, 0.25, 1)
    const heat = pressed ? WHITE_HOT : grown > 0.5 ? GOLDEN : grown > 0.1 ? RED : COLD
    this.light('raised', heat, out)
    const point = this.pointAt('raised', 1 - out)
    const isGlinting = out === 1 && since < 0.24
    Object.assign(glint, { aside: point.x, height: -point.y - 3, isVisible: isGlinting })
    if (since > GATHERS + 0.15) air.thing.remove()
    else air.repaint((_, pen) => paintRibbons(pen, air.frame, fires, this.goalOf(point), since))
    fires.forEach((fire, n) => {
      const rest = 1 - clamp((since - n * 0.06) / 0.5, 0, 1)
      const lean = 0.7 * Math.sign(pixelsFrom(fire.foot, this.from).x)
      this.gust(fire, EMBERS + 1.15 * rest, lean)
    })
    glow.art = pressed ? 'glowGold' : 'glow'
    glow.scale = 0.4 + grown * 1.6 - 0.8 * (pressed + drawn) + act.sway(0.05)
    lamp.power = 0.3 + 0.5 * grown + 0.35 * pressed - 0.75 * drawn
    lamp.radius = 9 - 4 * drawn
    const growing = pressed ? HELD_LIGHT : Math.min(3, Math.floor(since / 0.15))
    this.look = {
      level: drawn === 1 ? 1 : growing,
      drawn: 1 + 4 * drawn,
      reach: 14 * clamp((since - 0.1) / 0.3, 0, 1),
    }
  }

  private gust(fire: Fire, burns: number, lean: number) {
    Object.assign(fire, { burns, lean })
    this.act.gust(fire.object, { burns, lean })
  }

  // The stroke, and the ring tears off the point
  private burst() {
    const { act, boss, from, direction } = this
    const { show } = act
    boss.lift = 0
    boss.pose('attack2', 0.6)
    const { picture, origin } = crescentPicture(act, direction)
    act.put(picture, { ...this.looks, origin, z: 40, life: 0.09 })
    this.pieces = Array.from({ length: PIECES }, (_, i) => {
      const way = stepAt((i * TURN) / PIECES)
      const thing = act.put(crestPicture(act, 0, 0), {
        ...from,
        layer: 'dust',
        // Behind the angel over what stands there
        z: way.x + way.y < 0 ? 14 : 0,
        isLit: false,
        isSeen: true,
        isVisible: false,
        isMirrored: way.x < way.y,
      })
      return { thing, way, size: SIZES[i % SIZES.length] ?? 0, phase: i * 3 }
    })
    this.front = RING.first
    this.look = { level: HELD_LIGHT, drawn: 1, reach: 99 }
    show.play('slash')
    show.play('boom')
    show.play('fire')
    show.flare(from, 13, 1.2, 0.5)
  }

  // It closes behind the angel, runs on, leaps up at the walls and burns down there; it is not where shade is
  private roll() {
    const { act, glow, lamp, front: was } = this
    this.front += RING.speed * act.dt
    const since = (this.front - RING.first) / RING.speed
    Object.assign(lamp, { radius: 11, power: Math.max(0.55, 1.4 - since) })
    this.light('thrust', Math.min(COLD, Math.floor(since / 0.4)))
    Object.assign(glow, { scale: 0.9, alpha: Math.max(0, 1 - since / 0.15) })
    for (const piece of this.pieces) if (!piece.thing.isGone) this.runOn(piece)
    // It tears off the spear, so at first it is all the way from there
    this.seize(was > RING.first ? this.front - 0.6 : 0)
  }

  private runOn(piece: Piece) {
    const { act, from, front, shadeAt } = this
    const { thing, way, size, phase } = piece
    const at = along(from, way, front)
    const beside = (far: number) => along(at, asideOf(way), far)
    const [one, other] = [shadeAt(beside(0.7)), shadeAt(beside(-0.7))]
    if (piece.stoppedAt === undefined && !(act.isFloor(at) && act.isInRoom(at)))
      piece.stoppedAt = front
    const { stoppedAt } = piece
    const spent = stoppedAt === undefined ? 0 : Math.floor((front - stoppedAt) / 1.5)
    const isSeen = stoppedAt === undefined ? !shadeAt(at) : thing.isVisible && spent < 3
    if (thing.isVisible && !isSeen) act.show.burst(SPARKS, thing, within([4, 36]))
    // Small at the edge of the shade and as it begins, and higher at a wall before it burns down
    const running = Math.min(size, front < NEAR ? 1 : 2)
    const atWall = clamp(Math.min(2, size + 1) - spent, 0, 2)
    const now = one || other ? 0 : stoppedAt === undefined ? running : atWall
    thing.art = this.crest(now, phase)
    thing.isVisible = isSeen
    if (stoppedAt === undefined)
      Object.assign(thing, !one === !other ? at : beside(one ? -0.5 : 0.5))
    if (spent > 2) thing.remove()
  }

  private crest(size: number, phase = 0) {
    const { act } = this
    return crestPicture(act, size, (Math.floor(act.time * WHIPS) + phase) % CREST_STEPS)
  }

  // It seizes him where it is in the light, no nearer than so many cells, and flings him once time goes on
  private seize(least: number) {
    const { act, from, hero, front } = this
    const far = distance(from, hero)
    const isMet = far >= least && far < front + 0.6 && act.isInRoom(hero)
    if (!isMet || this.hides(hero) || !act.harm(HARM, 'sure', 'ring', 3)) return
    this.caughtAt = act.time
    act.show.shake(0.25, 3)
    act.put(this.crest(0), {
      layer: 'body',
      z: 1,
      isLit: false,
      life: 0.5,
      each: (fire) => {
        Object.assign(fire, { ...pointOf(hero), height: hero.lift, art: this.crest(0) })
      },
    })
    act.go(this.fling())
  }

  // Slower than it runs, so that it rolls over him in the air
  private *fling(): Script {
    const { act, from, hero } = this
    while (this.front <= RING.first + RING.speed * (BURSTS + 0.03)) yield
    act.throwHero(towards(from, hero), THROWS, { speed: 9, hop: 16 })
  }

  // Back on its pillar, a little too high at first
  private *rekindle(fire: Fire): Script {
    const { act } = this
    const { foot, burns, lean } = fire
    act.show.play('fire')
    act.show.flare(foot, 6, 0.8, 0.4)
    yield* act.phase(this.rekindles, (share) => {
      const eased = share + 1.2 * Math.sin(Math.PI * share)
      this.gust(fire, mix(burns, 1, eased), mix(lean, 0, eased))
    })
  }
}

// Stolen fires: its spear drinks every flame in the room, then lets them go as one ring of fire that rolls to the walls. Only what stands in a shadow, behind a pillar or behind its wings, is spared
export const FIRES: Special = {
  name: 'fires',
  // Light, shade and ring go by the four walls around both of them
  isFor: (fight, boss) => roomAt(fight.level, boss) !== undefined && isWithHim(fight, boss),
  *run(act) {
    const { boss, hero, show, room } = act
    const from = landingSpot(act)
    const direction = directionTo(from, hero)
    show.play('ward')
    boss.face(hero)
    flyTo(act, from)
    const shadeAt = shadeBehind(act, from, direction, room)
    const floor = new LitFloor(act, from, shadeAt, room)
    yield* floor.measure()
    yield Math.max(0, LANDS + 0.03 - act.time)
    Object.assign(boss, { ...from, direction, lift: 0 })
    boss.pose('attack', 0.32)
    show.shake(0.15, 2)
    yield* new Rite(act, from, direction, shadeAt, floor).run()
  },
}

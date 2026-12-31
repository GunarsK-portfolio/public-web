import { oneOf, RECIPES, sparks, within, type Recipe } from '../../art/bursts'
import { STEEL, tintOf } from '../../art/palette'
import { originIn } from '../../art/pictures'
import { along, clamp, distance, farAlong, isAway, pointOf, type Point } from '../../iso'
import { isWithHim, type Act, type Prop, type Script, type Special } from '../../rules/act'
import type { Lamp } from '../../rules/light'
import type { Thing, ThingOptions } from '../../rules/things'
import { roomAt } from '../../world/level'
import { groundGrit, smash, SOFT, strew } from '../debris'
import { AROUND, deadPicture, headFrom, LOOK_NAMES, type LookName, type Move } from './dead'
import { lanePicture, layCut, RIFT, RIP, WARM } from './rift'
import { floorTo, missOf, placesOn, standFor, type Post, type Stand } from './stand'
import { coldSparks } from './steel'

// Seconds: he strides aside, holds his axe up, theirs are up, and his stays in the stone once they have broken
const STRIDES = 0.34
const RAISED = 0.35
const HELD = 0.32
const REST = 0.35
// Times a common blow, and the cells one is thrown
const HARM = 2.5
const THROWS = 2
// Cells: from the axe of one to what it cuts, how far off he meets one, how many he runs in a second, and how many the rift opens
const CUTS = 0.6
const WIDE = CUTS + 0.28
const SPEED = 11
const TEARS = 26
// Seconds in which he gets up speed
const SETS_OFF = 0.09
// Cells he runs from one picture of the fall of his axe to the next, and between two that hang in the air behind him
const FALLS_EVERY = 0.7
const ECHOES = 0.9
// Seconds between two pictures of his rags, and those each picture of his ash is seen
const FLUTTERS = 0.07
const CRUMBLES = 0.08

const ASH: Recipe = {
  count: 26,
  colours: ['#1b1723', '#2f2a38', '#4d4655', '#686069'].map(tintOf),
  speed: [15, 90],
  life: [0.5, 1.4],
  size: [3, 1],
  gravity: 60,
  up: 40,
}
const WOUND: Recipe = {
  ...RECIPES.blood,
  count: 20,
  speed: [90, 380],
  life: [0.25, 0.6],
  gravity: 200,
}
const WARM_SPARKS: Recipe = {
  ...sparks(30, [60, 260], 90),
  colours: [STEEL[3], '#fff8ea', WARM[2], WARM[1]].map(tintOf),
}

// Bits of the floor come up there
const crumbs = (act: Act, at: Point) => strew(act, groundGrit(act, 14, [30, 110], 40, at), at, 2)

const gleam = (act: Act, options: ThingOptions) =>
  act.glow(
    act.picture('gleam', 64, 64, (_, pen) => {
      const round = pen.createRadialGradient(32, 32, 0, 32, 32, 32)
      round.addColorStop(0, '#fffaeaf0')
      round.addColorStop(0.4, '#ffe9bc50')
      round.addColorStop(1, '#ffdc9c00')
      pen.fillStyle = round
      pen.fillRect(0, 0, 64, 64)
    }),
    { layer: 'spark', ...options }
  )

// Side by side, until the last of them has ended
function* together(act: Act, scripts: readonly Script[]): Script {
  let left = scripts.length
  for (const script of scripts)
    act.go(
      (function* () {
        yield* script
        left--
      })()
    )
  while (left) yield
}

// One of the dead: he comes up out of the rift, raises his axe and runs to the far wall, where he breaks into ash
class Fallen {
  private readonly thing: Thing
  private readonly lamp: Lamp

  constructor(
    private readonly act: Act,
    private readonly stand: Stand,
    private readonly place: Post,
    // Whatever stands in his way
    private readonly strike: (at: Point) => void
  ) {
    const { x, y, z, waits } = place
    this.lamp = act.lamp({ x, y, radius: 2.2, power: 0 })
    this.thing = act.put(this.picture(waits ? 'waits' : 'stands'), {
      x,
      y,
      z,
      sunk: 60,
      layer: 'body',
      isLit: false,
      isVisible: false,
      shadow: 1,
      origin: originIn(AROUND),
      tint: oneOf(['#ffffff', '#e4def0', '#ccd8f0']),
      // Seen from behind they stand before the hero
      each: (thing) => {
        const isInFront = isAway(this.way) && distance(thing, act.hero) < 1.8
        thing.alpha = isInFront ? 0.45 : 1
      },
    })
  }

  private get way() {
    return this.stand.facing.way
  }

  private picture(name: LookName) {
    return deadPicture(this.act, this.stand.facing, name)
  }

  *rise(): Script {
    const { act, thing, lamp, place } = this
    yield 0.05 + place.off * 0.025
    thing.isVisible = true
    lamp.power = 0.35
    crumbs(act, place)
    yield* act.tween(thing, { sunk: 0 }, 0.4, 'out')
  }

  // Up goes his axe, and the floor he is about to cross lights up; he trembles until he is let go
  *draw(): Script {
    const { act, thing, lamp, place, way } = this
    yield 0.03 + place.off * 0.01
    thing.art = this.picture('draws')
    act.go(act.tween(lamp, { ...along(lamp, way, 1), power: 0.8 }, 0.2))
    yield* act.tween(thing, along(thing, way, -0.35), 0.15, 'out')
    yield* act.phase(HELD, () => {
      thing.aside = act.tremor()
    })
    thing.aside = 0
  }

  // His axe is up; it falls as he reaches the hero and rips through the floor to the wall
  *charge(): Script {
    const { act, thing, lamp, place, stand, way } = this
    const { hero } = act
    const { runs, off, holds, z } = place
    const from = pointOf(thing)
    const end = Math.max(0.5, runs - 0.35)
    // The wave runs outwards from the living man
    yield 0.01 + off * 0.04
    // The axes of those that pass the hero by fall sooner or later
    const passes = farAlong(from, hero, way) - within([0.75, 2.75])
    let fallsAt = holds ? Infinity : clamp(passes, 0.5, Math.max(0.5, runs - 3))
    let [time, far, hung, stuck, torn] = [0, 0, 0, 0, 0]
    let rip: ReturnType<typeof layCut> | undefined
    while (far < end) {
      yield
      stuck -= act.dt
      if (stuck < 0) time += act.dt
      far = Math.min(end, SPEED * (time - SETS_OFF * (1 - Math.exp(-time / SETS_OFF))))
      Object.assign(thing, along(from, way, far))
      Object.assign(lamp, along(from, way, far + 1))
      const miss = missOf(act, { ...pointOf(thing), holds }, stand.facing)
      const ahead = farAlong(from, hero, way)
      const axe = headFrom(thing, stand.facing)
      // If he meets the hero it comes down on him
      if (far < Math.min(ahead, fallsAt) && miss < WIDE) fallsAt = Math.max(far, ahead - 1.9)
      const fallen = clamp(1 + Math.floor((far - fallsAt) / FALLS_EVERY), 0, 3)
      thing.art = this.picture(this.lookAt(fallen, miss > WIDE, Math.floor(time / FLUTTERS) % 2))
      // The hero is never lost behind them, nor his axe behind the wall
      thing.z = distance(thing, hero) < 2 ? -24 : z
      for (; far > hung; hung += ECHOES) this.echo()
      // The blow stops him, and the hero flies on
      if (act.hitsLine(thing, holds ? thing : axe, CUTS) && this.cut())
        [stuck, fallsAt] = [0.2, far - 0.75]
      this.strike(thing)
      if (fallen < 2) continue
      strew(act, coldSparks(2, [30, 140], 60), axe, 2)
      if (!rip && act.isLand(axe)) {
        rip = layCut(act, axe, way, RIP)
        torn = far
      }
      rip?.(far - torn, 3)
    }
    yield* this.crumble(along(from, way, runs - 0.2))
  }

  // How far his axe has come down; one whose way is not seen drags it on, as all do in the end
  private lookAt(fallen: number, isPast: boolean, flutters: number): LookName {
    if (fallen > 2 || (fallen > 1 && isPast && !this.place.shines))
      return flutters ? 'trails' : 'drags'
    if (!fallen) return flutters ? 'flutters' : 'runs'
    return fallen > 1 ? 'lands' : 'strikes'
  }

  // The light on his edges hangs in the air behind him
  private echo() {
    if (this.act.show.isStill) return
    const { x, y, z, art, origin } = this.thing
    const looks = { layer: 'body', glows: true, alpha: 0.5, life: 0.3, fade: 0.3 } as const
    this.act.put(art, { x, y, z: z - 1, origin, ...looks })
  }

  // Of them all only the first who meets him, and only once; tells whether it did
  private cut(): boolean {
    const { act, way } = this
    const { hero, show } = act
    if (!act.harm(HARM, 'sure', 'rank', Infinity)) return false
    // The red of a wound would make him as dark as they are in the moment that stands still
    hero.flash = 0
    show.play('slash')
    act.throwHero(way, THROWS, { speed: 11, hop: 12 })
    show.burst(WOUND, hero, 24)
    show.flare(hero, 3, 0.9, 0.3)
    show.shake(0.25, 3)
    // When he is off the axe, and one sees both
    act.later(0.1, () => show.freeze(0.12))
    return true
  }

  private *crumble(wall: Point): Script {
    const { act, thing, lamp, place } = this
    const { show } = act
    if (place.off < 4) show.play('boom')
    show.shake(0.25, 2)
    show.burst(coldSparks(14, [30, 140], 60), wall, 6)
    show.burst(ASH, thing, 26)
    for (const name of ['crumbles', 'scatters', 'vanishes'] as const) {
      thing.art = this.picture(name)
      yield* act.tween(lamp, { power: lamp.power - 0.25 }, CRUMBLES)
    }
    thing.remove()
    act.putOut(lamp)
  }
}

// One use of it
class Rank {
  private readonly stand: Stand
  // What of the furniture nobody has struck yet
  private props: readonly Prop[]
  // At his axe; the lit way and the gleam go out with it
  private readonly lamp: Lamp

  constructor(private readonly act: Act) {
    this.props = act.props
    this.stand = standFor(act, this.props)
    this.lamp = act.lamp({ ...pointOf(this.stand), radius: 3.4, power: 0 })
  }

  *run(): Script {
    const { act, stand, lamp } = this
    const { boss, show } = act
    const { struck, sides, facing } = stand
    act.go(act.tween(lamp, { power: 0.8 }, 0.5))
    const cells = Math.max(1, Math.round(2 * floorTo(act, struck, facing.way)) / 2)
    act.prepare(...LOOK_NAMES.map((name) => deadPicture(act, facing, name)))
    act.prepare(lanePicture(act, facing.way, cells))
    yield* this.sink()
    boss.isOpen = true
    const rifts = sides.map((side) => this.split(side))
    show.play('door')
    const strays = (most: number) => act.random.between(-most, most)
    const dead = sides
      .flatMap((side) => placesOn(act, stand, side, strays))
      .map((place) => new Fallen(act, stand, place, (at) => this.strike(at, 0.9)))
    yield* together(
      act,
      dead.map((one) => one.rise())
    )
    this.order(cells)
    for (const burn of rifts) burn()
    yield* together(
      act,
      dead.map((one) => one.draw())
    )
    yield* together(
      act,
      dead.map((one) => one.charge())
    )
    act.dark(0, 0.9)
    yield REST
    this.pose('over')
    show.play('tink')
    crumbs(act, struck)
    act.go(this.fade())
    yield 0.18
  }

  private pose(move: Move) {
    this.act.boss.poseAt('attack2', this.stand.facing.moves[move])
  }

  // One hard stride to the side, his axe going up; it stays there, gathers light, and comes down
  private *sink(): Script {
    const { act, stand } = this
    const { boss, show } = act
    const { x, y, struck, facing } = stand
    boss.direction = facing.direction
    show.play('slash')
    act.go(act.tween(boss, { x, y }, STRIDES, 'out'))
    for (const move of ['down', 'over', 'up', 'up', 'up'] as const) {
      this.pose(move)
      act.leaveGhost(boss, 0.4, 0.2)
      yield STRIDES / 5
    }
    act.dark(0.5, RAISED)
    show.play('ward')
    const { up } = facing
    const place = { x, y, aside: up.x, height: -up.y, holder: boss.monster }
    const light = gleam(act, { ...place, scale: 0.1, life: RAISED + 0.04 })
    yield* act.tween(light, { scale: 0.8 }, RAISED, 'in')
    this.pose('over')
    yield 0.1
    this.pose('down')
    show.play('boom')
    show.shake(0.3, 3)
    show.flare(struck, 5, 1, 0.35)
    gleam(act, { ...struck, height: 4, scale: 1.7, life: 0.35, fade: 0.3 })
    crumbs(act, struck)
    show.burst(WARM_SPARKS, struck, 3)
    yield 0.04
    show.freeze(0.07)
    gleam(act, {
      ...struck,
      height: 3,
      scale: 0.5,
      each: (one) => {
        one.alpha = this.lamp.power * (show.isStill ? 1 : within([0.9, 1.2]))
        return this.lamp.power <= 0
      },
    })
    // The open way is free of wood
    for (const far of [0.4, 1.4]) this.strike(along(struck, facing.way, far), 1.2, true)
  }

  // The stone splits from his axe to a wall; tells how to have its light flare up again
  private split(side: Point) {
    const { act, stand } = this
    const open = layCut(act, stand.struck, side, RIFT)
    const most = floorTo(act, stand.struck, side) - 0.3
    act.go(act.phase(most / TEARS, (share) => open(most * share)))
    return () => open(most)
  }

  // The light in his axe runs down the open way
  private order(cells: number) {
    const { act, stand, lamp } = this
    const { struck, facing } = stand
    const pools = Array.from({ length: Math.ceil(cells / 1.5) }, (_, i) =>
      act.lamp({ ...along(struck, facing.way, 0.7 + i * 1.5), radius: 1.9, power: 0 })
    )
    act.lay(lanePicture(act, facing.way, cells), {
      ...along(struck, facing.way, cells / 2),
      glows: true,
      isBright: true,
      isSeen: true,
      alpha: 0,
      each: (lane) => {
        lane.alpha = Math.min(1, lane.age / 0.2) * clamp(lamp.power * 1.25, 0, 1)
        for (const pool of pools) pool.power = lane.alpha * 0.7
        return lamp.power <= 0
      },
    })
    act.show.play('roar')
    act.show.shake(0.3, 2)
    act.show.flare(struck, 4, 0.7, 0.3)
  }

  private *fade(): Script {
    const { act, lamp } = this
    while (lamp.power > 0) {
      yield
      lamp.power -= act.dt * 2.4
    }
    act.putOut(lamp)
  }

  // What stands so near to there: wood bursts, stone and iron throw sparks
  private strike(at: Point, near: number, isWoodOnly = false) {
    const { act, props } = this
    const isWood = (prop: Prop) => SOFT.includes(prop.kind) && act.isLand(prop)
    const struck = props.filter(
      (prop) => distance(prop, at) < near && (isWood(prop) || !isWoodOnly)
    )
    if (!struck.length) return
    this.props = props.filter((prop) => !struck.includes(prop))
    for (const prop of struck) {
      if (isWood(prop)) {
        smash(act, prop, at)
        continue
      }
      act.show.play('tink')
      act.show.burst(coldSparks(18, [30, 140], 60), prop, 24)
    }
  }
}

// The dead of his order charge from wall to wall, and only the way before him stays open: get in front of him, and strike him while his axe is down
export const RANK: Special = {
  name: 'rank',
  isFor: (fight, boss) => roomAt(fight.level, boss) !== undefined && isWithHim(fight, boss),
  run: (act) => new Rank(act).run(),
}

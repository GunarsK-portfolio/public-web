import { grit, type Recipe, type Span } from '../../art/bursts'
import { hexOf } from '../../art/palette'
import { originIn, type Picture } from '../../art/pictures'
import {
  along,
  asideOf,
  clamp,
  directionOf,
  distance,
  farAlong,
  mix,
  nearest,
  ORIGIN,
  pointOf,
  towards,
  upTo,
  wayOf,
  type Point,
} from '../../iso'
import type { Act, Script, Special } from '../../rules/act'
import { HERO_RADIUS } from '../../rules/hero'
import type { Lamp } from '../../rules/light'
import type { Thing } from '../../rules/things'
import { canStand, fitNear } from '../../world/grid'
import { groundKey, GROUNDS, strew, type Ground } from '../debris'
import {
  armsPicture,
  AROUND,
  axeSpot,
  bodyPicture,
  MOMENTS,
  roundOf,
  streakPicture,
  STRIDE,
} from './executioner'
import { COLD, coldSparks } from './steel'
import { BITE, heatPicture, HOTTEST, MIDDLE, shadowPicture, trenchPicture } from './trench'

// Seconds: the room goes dark, the axe goes up, he holds it with his foot set, it is fast in the floor, he heaves at it, and it tears loose
const DUSK = 0.5
const CLIMB = 0.9
const HOLD = 0.6
const STUCK = 0.65
const HEAVE = 0.25
const TEAR = 0.12
// Seconds before the hold in which he begins to reckon with where the hero is walking
const FORESEES = 0.6
// Seconds the trench stays open, and those each step of its closing takes: how much of it is open then
const STAYS = 4.07
const CLOSES = 0.14
const CLOSING = [0.7, 0.4, 0.15]
// Times a common blow, and the cells he throws one out of the trench
const HARM = 2.2
const THROWS = 1.3
// Cells: his pace with the hero a second, between the two, half the width under the blade, and how far the trench goes
const PACE = 9
const GAP = 2
const HALF_WIDTH = 0.36
const LENGTH = 3.5
// The two ways down the screen: he always stands above the hero, where he never hides him
const WAYS: readonly Point[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
]
const LOOK = {
  layer: 'body',
  origin: originIn(AROUND),
  isLit: false,
} as const

const crumbs = (ground: Ground, count: number, speed: Span = [20, 80], up = 40): Recipe => ({
  ...grit(GROUNDS[ground].slice(1), count, speed, up),
  size: [3, 1],
})

// Behind that place, and so far off that the blade comes down on floor and not in the wall before it
function placeFor(act: Act, way: Point, mark: Point): Point {
  const back = { x: -way.x, y: -way.y }
  const gap = clamp(BITE + 0.2 - act.ray(mark, way, 1).far, GAP, GAP + 0.3)
  // He is broader than the hero: along a wall he stands a little off it
  return fitNear(act.walk, pointOf(act.ray(mark, back, gap, HERO_RADIUS)), act.boss.radius)
}

// Where the hero will be when it falls if he walks on, but never so far onwards that he would stand on him
function markOf(act: Act, way: Point, seconds: number): Point {
  const { hero } = act
  const at = act.aheadOf(seconds)
  const onwards = farAlong(hero, at, way)
  return along(at, way, Math.min(0, 1 - onwards))
}

// The light shrinks to the two of them, and he is gone
function* goDark(act: Act): Script {
  const { boss, hero, show } = act
  boss.isOpen = true
  boss.face(hero)
  show.play('ward')
  act.dark(0.93, 0.35)
  const last = act.putDouble(boss, { isLit: false, alpha: 0.9, life: DUSK, body: boss.monster })
  boss.isVisible = false
  const { low, raised, bent } = MOMENTS
  const steps = Array.from({ length: 8 }, (_, step) => bodyPicture(act, raised, step))
  const [goesUp, bends] = [momentsBetween(low, raised), momentsBetween(raised, bent)]
  act.prepare(...goesUp.flatMap((at) => himAt(act, at)), ...steps)
  act.prepare(...bends.flatMap((at) => himAt(act, at)))
  yield* act.tween(last, { alpha: 0 }, DUSK, 'in')
}

// The moments from one to another of which there are pictures, and all of him at one of them
const momentsBetween = (first: number, last: number) => [
  ...new Set(Array.from({ length: 13 }, (_, i) => roundOf(mix(first, last, i / 12)))),
]
const himAt = (act: Act, moment: number, step?: number) => [
  armsPicture(act, moment, false),
  armsPicture(act, moment, true),
  bodyPicture(act, Math.max(MOMENTS.raised, moment), step),
]

// He stands over the hero with the axe going up, sets his foot, and it comes down through the floor
class Execution {
  // Down the screen, from him to the hero
  private readonly way: Point
  // The moment he is at, how much of him the light shows, and how far the shadow of the axe still is from its place
  private readonly look: Record<'moment' | 'dim' | 'slide', number> = {
    moment: MOMENTS.low,
    dim: 0,
    slide: 1,
  }
  // The picture of his walk he stands on, if he does not stand on both feet
  private step: number | undefined
  // How far before him his arms are
  private over = 30
  private readonly body: Thing
  private readonly back: Thing
  private readonly front: Thing
  private readonly shadow: Thing
  private readonly lamp: Lamp

  constructor(private readonly act: Act) {
    const { boss, hero } = act
    // Where there is room for him, and rather in the line the hero walks along, or the one he comes from
    const his = hero.isWalking ? wayOf(hero.direction) : towards(boss, hero)
    const offAt = (way: Point) =>
      -Math.abs(farAlong(ORIGIN, his, way)) -
      20 * Math.min(GAP, distance(hero, placeFor(act, way, hero)))
    this.way = nearest(WAYS, offAt) ?? { x: 1, y: 0 }
    Object.assign(boss, placeFor(act, this.way, hero), { direction: directionOf(this.way) })
    this.lamp = act.lamp({ ...pointOf(boss), radius: 4, power: 0 })
    this.shadow = act.lay(shadowPicture(act, this.way), { alpha: 0, z: 2 })
    // Before the flame of a torch in his own cell
    const looks = { ...LOOK, body: boss.monster, isMirrored: this.way.y > 0 }
    const { low, raised } = MOMENTS
    this.back = act.put(armsPicture(act, low, false), { ...looks, z: 3.5 })
    this.front = act.put(armsPicture(act, low, true), looks)
    this.body = act.put(bodyPicture(act, raised, undefined), {
      ...looks,
      z: 4,
      shadow: boss.shadow,
      each: () => this.show(),
    })
    this.show()
  }

  *run(): Script {
    yield* this.raise()
    yield* this.hold()
    yield* this.drop()
    yield* this.drawOut()
  }

  private show() {
    const { act, look, way } = this
    const { moment, dim, slide } = look
    const { x, y } = act.boss
    const grey = 238 * dim
    const looks = { x, y, tint: hexOf(grey, grey, grey), alpha: Math.min(1, dim * 2) }
    const at = roundOf(moment)
    Object.assign(this.body, looks, {
      art: bodyPicture(act, Math.max(MOMENTS.raised, at), this.step),
    })
    Object.assign(this.back, looks, { art: armsPicture(act, at, false) })
    // As it lands the blade is over the man it goes through
    const z = at < MOMENTS.falling ? 4.5 : this.over
    Object.assign(this.front, looks, { art: armsPicture(act, at, true), z })
    Object.assign(this.shadow, along({ x, y }, way, MIDDLE - slide), {
      alpha: Math.max(0, 0.95 - 1.2 * slide),
    })
  }

  // He follows the hero while the axe goes up, or goes before him
  private *raise(): Script {
    const { act, look, way, lamp } = this
    const { boss, hero } = act
    act.show.play('door')
    act.go(act.tween(look, { dim: 1 }, 0.25))
    act.go(act.tween(look, { moment: MOMENTS.raised, slide: 0 }, CLIMB))
    let walked = 0
    let to = pointOf(boss)
    yield* act.phase(CLIMB, (share) => {
      const left = (1 - share) * CLIMB
      const foreseen = clamp(1 - left / FORESEES, 0, 1)
      const place = placeFor(act, way, markOf(act, way, HOLD * foreseen))
      // Round a corner it may be further off than he still gets
      if (distance(boss, place) <= PACE * (left + act.dt)) to = place
      const far = Math.min(distance(boss, to), PACE * act.dt)
      Object.assign(boss, upTo(boss, to, far))
      walked += far
      this.step = far > 0.01 ? Math.floor(walked * 2.4) % 8 : undefined
      // With his back to a wall he gives no ground, but keeps the hero before him
      const isBeside = Math.abs(farAlong(boss, hero, asideOf(way))) > 0.8
      const push = isBeside ? 0 : clamp(0.9 - farAlong(boss, hero, way), 0, 5 * act.dt)
      if (push) act.moveHero(along(hero, way, push))
      Object.assign(lamp, along(boss, way, BITE), {
        radius: 2.7 + 2 * look.slide,
        power: 1.8 * look.dim,
      })
    })
  }

  // His foot is set and the edge gleams: neither he nor the light moves any more, and the shadow of the axe lies hard and still
  private *hold(): Script {
    const { act, look, lamp } = this
    const { boss, show } = act
    const { raised, bent } = MOMENTS
    Object.assign(look, { moment: raised, slide: 0 })
    this.step = undefined
    show.play('tink')
    show.shake(0.08, 1)
    strew(act, crumbs(this.ground, 8, [20, 80], 10), boss, 2)
    Object.assign(lamp, { radius: 2.5, power: 3.2 })
    act.go(act.tween(lamp, { power: 2.6 }, 0.3))
    const [right, up] = axeSpot(raised, 35, 21)
    act.glow('glow', {
      ...pointOf(boss),
      holder: boss.monster,
      aside: this.way.y > 0 ? -right : right,
      height: up,
      layer: 'spark',
      fill: COLD[2],
      scale: 0.6,
      life: 0.25,
      fade: 0.2,
    })
    act.prepare(...this.picturesOfFall())
    yield* act.tween(look, { moment: bent }, HOLD, (t) => 1 - (1 - t) ** 3)
  }

  // Cells the floor will split: as long as there is any, for behind a pillar one is safe
  private get long() {
    const { act, way } = this
    return clamp(Math.floor((act.ray(act.boss, way, LENGTH).far + 0.2) * 2) / 2, 1.5, LENGTH)
  }

  // What the floor is of where he bites into it
  private get ground() {
    return groundKey(this.act, along(this.act.boss, this.way, BITE))
  }

  // All that is shown from then on, in that order
  private picturesOfFall(): Picture[] {
    const { act, way, long, ground } = this
    const { falling, landed, sunk, heaved, loose } = MOMENTS
    const heats = Array.from({ length: HOTTEST + 1 }, (_, i) =>
      heatPicture(act, way, long, HOTTEST - i)
    )
    const openAt = (open: number) => trenchPicture(act, ground, way, long, open)
    const down = [
      [landed, sunk],
      [sunk, heaved],
      [heaved, loose],
    ] as const
    return [
      streakPicture(act),
      ...himAt(act, falling, STRIDE),
      ...himAt(act, landed, STRIDE),
      openAt(1),
      ...heats,
      ...down
        .flatMap(([from, to]) => momentsBetween(from, to))
        .flatMap((at) => himAt(act, at, STRIDE)),
      ...CLOSING.map(openAt),
    ]
  }

  private *drop(): Script {
    const { act, look } = this
    const { falling, landed, sunk } = MOMENTS
    act.show.play('slash')
    look.moment = falling
    this.step = STRIDE
    const { x, y, isMirrored } = this.body
    const streak = act.put(streakPicture(act), { ...LOOK, x, y, isMirrored, z: 29 })
    yield 0.035
    streak.remove()
    look.moment = landed
    this.strikeFloor()
    this.over = 12
    yield* act.tween(look, { moment: sunk }, 0.2, 'out')
  }

  private strikeFloor() {
    const { act, way, long, ground, lamp } = this
    const { show, boss } = act
    const from = pointOf(boss)
    const bite = along(from, way, BITE)
    show.play('boom')
    show.play('hit')
    show.freeze(0.1)
    show.shake(0.45, 4)
    // A cold flash up all the walls, and from then on the light comes out of the trench
    show.flare(bite, 14, 2, 0.4)
    act.dark(0, 1.2)
    Object.assign(lamp, bite, { radius: 5, power: 1.6 })
    this.shadow.isVisible = false
    const middle = along(from, way, MIDDLE)
    act.lay(trenchPicture(act, ground, way, long, 1), {
      ...middle,
      z: 3,
      life: STAYS + CLOSING.length * CLOSES,
      each: (trench) => {
        const open = CLOSING[Math.floor((trench.age - STAYS) / CLOSES)] ?? 1
        trench.art = trenchPicture(act, ground, way, long, open)
      },
    })
    act.lay(heatPicture(act, way, long, HOTTEST), {
      ...middle,
      z: 4,
      isBright: true,
      isLit: false,
      life: 0.6,
      each: (light) => {
        const heat = clamp(Math.ceil(HOTTEST + 1 - light.age * 10), 0, HOTTEST)
        light.art = heatPicture(act, way, long, heat)
      },
    })
    act.go(this.throwStones(middle))
    if (!act.hitsLine(along(from, way, 0.4), along(from, way, long), HALF_WIDTH)) return
    // Up the screen, out of the trench, where the hero does not hide it
    const up = way.x ? { x: 0, y: -1 } : { x: -1, y: 0 }
    if (act.harm(HARM, 'heavy')) act.throwHero(up, THROWS, { speed: 8, hop: 8 })
  }

  // Not before time goes on, or all of it would hang there in one white lump; and in the end the trench closes again
  private *throwStones(middle: Point): Script {
    const { act, way, ground } = this
    const { show } = act
    yield 0.07
    for (const far of [-0.7, -0.2, 0.3, 0.8]) {
      const at = along(middle, way, far)
      strew(act, coldSparks(6, [70, 230], 60), at, 6)
      strew(act, { ...crumbs(ground, 10, [30, 150], 150), gravity: 420 }, at, 4)
    }
    yield STAYS - 0.07
    show.play('door')
    for (let i = 0; i < CLOSING.length; i++) {
      for (const far of [-1, 0, 1]) strew(act, crumbs(ground, 4), along(middle, way, far), 1)
      yield CLOSES
    }
  }

  // Dead still over it, then one heave with all of him, and the stone lets go
  private *drawOut(): Script {
    const { act, look, way, lamp } = this
    const { boss, show } = act
    act.go(act.tween(lamp, { power: 0 }, 0.8))
    yield STUCK
    show.play('door')
    yield* act.tween(look, { moment: MOMENTS.heaved }, HEAVE, 'in')
    show.play('tink')
    show.shake(0.12, 2)
    for (const far of [-0.8, -0.4, 0, 0.4])
      strew(act, crumbs(this.ground, 6, [30, 120], 90), along(boss, way, BITE + far), 4)
    yield* act.tween(look, { moment: MOMENTS.loose }, TEAR, 'in')
    for (const thing of [this.back, this.body, this.front, this.shadow]) thing.remove()
    act.putOut(lamp)
    // Turned round left to right like the painted one, for looking down to the left he has his axe on the other side
    Object.assign(boss, { isVisible: true, facing: way.y > 0 ? 10 : 2 })
    boss.play('attack2', 0.3, { from: 0.78 })
    yield 0.3
  }
}

// The shadow of his axe lies still where the hero stands, or is walking to: step out of it, and he is bent over the axe for a while
export const EXECUTION: Special = {
  name: 'execution',
  // There must be floor up the screen from the hero for him to stand on, and room for the hero to step aside
  isFor: ({ hero, walk }) =>
    WAYS.some(
      (way) =>
        [0.6, 1.2].every((far) => canStand(walk, along(hero, way, -far), 0)) &&
        [0.7, -0.7].some((far) => canStand(walk, along(hero, asideOf(way), far), HERO_RADIUS))
    ),
  *run(act) {
    yield* goDark(act)
    yield* new Execution(act).run()
  },
}

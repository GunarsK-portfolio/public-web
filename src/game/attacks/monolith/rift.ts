import { grit, oneOf, within, type Recipe } from '../../art/bursts'
import { FIRE, tintOf } from '../../art/palette'
import { tileOf } from '../../art/sheets'
import {
  along,
  angleOf,
  asideOf,
  cellOf,
  centreOf,
  clamp,
  depthTo,
  directionOf,
  distance,
  mix,
  pointOf,
  stepAt,
  type Point,
} from '../../iso'
import type { Act, Script, Special } from '../../rules/act'
import type { Lamp } from '../../rules/light'
import type { Thing, ThingOptions } from '../../rules/things'
import type { LevelObject } from '../../world/level'
import { groundOf, strew } from '../debris'
import { Chasm, courseTo, HOLDS, OPENS, PULLS, SHUTS, TEARS, WIDEST, type Course } from './chasm'
import { bladesOf, Crouched, IN, REARS, SPREAD, type Blade } from './crouch'
import { flicker, helpersOf, LEAVES } from './golem'
import { BROADSIDE, burnAt, chipPicture, flamePictures, HEAP, heapPicture, STEEP } from './outbreak'
import { rubbleIn } from './paving'
import { Relief } from './relief'

// Seconds until it turns no more
const AIMED = 0.6
// Times a common blow: as it tears under him, and every so many seconds in it
const HARM = { torn: 2, burnt: 0.35, every: 1.5 }
// Pixels by which it throws itself back at each pull
const HAULS = [-3, 4, 7]
// Seconds in which it straightens up again
const RISES = 0.6
// Seconds after which the ground is shut for certain
const LASTS = 8
// The lamps down there: cells along it, and how far each warms the floor
const LAMPS = [1, 3.5, 6, 8.5, 11]
const WARMS = 6
// Broken paving round each of its two blades, half of it before that
const HEAPS = ([0, 1] as const).flatMap((blade) =>
  (['behind', 'before'] as const).map((place) => ({ blade, place }))
)

const embers = (count: number, up: number, gravity: number): Recipe => ({
  count,
  colours: [tintOf(FIRE[1]), tintOf(FIRE[2])],
  speed: [8, 40],
  life: [0.4, 1.1],
  size: [2, 1],
  gravity,
  up,
  glows: true,
})

interface Glow {
  s: number
  lamp: Lamp
  warmth: Thing
}

// One use of it, from when it no longer turns: it tears the ground open, holds that, and lets it go
class Rift {
  private readonly chasm: Chasm
  private readonly relief: Relief
  private readonly floor: Thing
  // Where its blades go in, and where they are once its arms are torn apart
  private readonly dug: readonly [Blade, Blade]
  private readonly torn: readonly [Blade, Blade]
  private readonly tile: number
  private heaps: ((typeof HEAPS)[number] & { thing: Thing })[] = []
  private glows: Glow[] = []
  private hasStruck = false

  constructor(
    private readonly act: Act,
    private readonly golem: Crouched,
    course: Course
  ) {
    this.chasm = new Chasm(act, course)
    this.relief = new Relief(act, this.chasm, (s) => this.warmthAt(s))
    this.dug = bladesOf(act, IN)
    this.torn = bladesOf(act, SPREAD)
    this.tile = tileOf(act.level, cellOf(act.boss)) ?? 0
    const { blank, place } = this.relief
    const looks = { ...place, z: 5, isVisible: false, isSeen: true, life: LASTS }
    this.floor = act.lay(blank, { ...looks, each: () => act.isOver })
    act.go(this.relief.build(this.dug, this.torn))
    this.prepare()
  }

  private prepare() {
    const { act, golem, chasm, tile } = this
    const heaps = HEAPS.map(({ blade, place }) => heapPicture(act, tile, blade, place))
    act.prepare(chipPicture(act, tile), ...golem.picturesFor(chasm.way), ...heaps)
    act.prepare(...flamePictures(act))
  }

  *run(): Script {
    const { act, golem } = this
    yield* act.phase(REARS - AIMED, (share) => golem.rear(mix(AIMED, REARS, share)))
    golem.leaveGhost(0.5, 0.12, true)
    yield* this.pull()
    yield* this.hold()
    yield* this.letGo()
    golem.remove()
  }

  // The heaps go where the blades are, on land; once those are out all of it lies behind them
  private settle(blades: readonly [Blade, Blade], isOut = false) {
    const { act } = this
    for (const { thing, blade, place } of this.heaps) {
      const { x, y, isHidden } = blades[blade]
      const behind = depthTo({ x, y }, act.boss)
      const isBefore = place === 'before' && !isHidden && !isOut
      const z = isBefore ? Math.max(0, behind + 0.3) : behind - 0.3
      Object.assign(thing, { x, y, z, isVisible: act.isLand({ x, y }) })
    }
  }

  // Crumbs of this very floor
  private crumble(at: Point, count: number, up: number) {
    const { act, tile } = this
    const { light, edge } = rubbleIn(tile) ?? {}
    const colours = light && edge ? [light, edge] : groundOf(act, at)
    strew(act, { ...grit(colours, count, [20, 90], up), size: [3, 1] }, at, 2)
  }

  private shine(powerAt: (s: number) => number) {
    for (const { s, lamp, warmth } of this.glows) {
      lamp.power = powerAt(s) * flicker(this.act, [0.92, 1.08])
      warmth.alpha = 0.3 * lamp.power
    }
  }

  // As the fire goes
  private dim() {
    const { chasm } = this
    this.shine((s) => 0.7 * chasm.openAt(s) + 0.2 * chasm.heat)
  }

  private warmthAt(s: number) {
    const warmths = this.glows.map(
      ({ s: at, lamp }) => 0.4 * lamp.power * (1 - Math.abs(s - at) / WARMS)
    )
    return Math.max(0, ...warmths)
  }

  // A crack runs to where he goes, and it pulls twice in vain: the time to get off it
  private *pull(): Script {
    const { act, chasm, dug, floor, golem, relief, tile } = this
    const { show } = act
    const { from, way, long } = chasm
    this.glows = LAMPS.filter((s) => s < long).map((s) => {
      const at = along(from, way, s)
      return {
        s,
        lamp: act.lamp({ ...at, radius: 4.5, power: 0 }),
        warmth: act.pool('glow', { ...at, alpha: 0, scale: 5 }),
      }
    })
    const looks: ThingOptions = { layer: 'body', origin: [0.5, HEAP.y / HEAP.h] }
    this.heaps = HEAPS.map(({ blade, place }) => ({
      blade,
      place,
      thing: act.put(heapPicture(act, tile, blade, place), looks),
    }))
    this.settle(dug)
    floor.isVisible = true
    floor.each = (_, dt) => {
      chasm.step(dt)
      Object.assign(floor, { art: relief.picture, alpha: Math.min(1, chasm.left * 5) })
      // Cut short, its light still goes with the fire; before the ground gave, it only fades
      if (act.isDone) this.dim()
      if (act.isOver && chasm.time < OPENS) floor.end()
      return chasm.left <= 0
    }
    act.dark(0.35, 0.6)
    show.freeze(0.05)
    PULLS.forEach((at, pull) => act.later(at, () => this.jolt(pull)))
    yield* act.phase(OPENS, (share) => {
      const time = share * OPENS
      const pull = PULLS.filter((at) => time >= at).length - 1
      const since = time - (PULLS[pull] ?? 0)
      const force = clamp(1.25 - since / 0.2, 0, Math.min(1, since / 0.05 + 0.4))
      const shivers = act.sway(pull * 0.4, 60)
      golem.crouch(way, IN, 0.3 + 0.7 * share, true, (HAULS[pull] ?? 0) * force + shivers)
      this.shine(() => 0.5 * share)
    })
  }

  private jolt(pull: number) {
    const { act, chasm, dug } = this
    const { show } = act
    if (pull) show.play('door')
    else {
      show.play('slash')
      show.play('boom')
    }
    show.shake(pull ? 0.15 : 0.25, pull || 3)
    for (const blade of dug) this.crumble(blade, pull ? 6 : 14, pull ? 70 : 100)
    if (pull) for (let s = 0.3; s < chasm.long; s += 1.1) this.crumble(chasm.placeAt(s), 3, 50)
  }

  // Its arms part and tear both blades outwards, and the ground gives: it holds that open and can be struck
  private *hold(): Script {
    const { act, chasm, golem, torn } = this
    const { show } = act
    const { way, long } = chasm
    show.play('boom')
    show.play('fire')
    show.shake(0.5, 4)
    act.later(clamp(long / TEARS + 0.05, 0.16, 0.34), () => {
      if (!this.hasStruck) show.freeze(0.09)
    })
    // What lies on the floor there goes down with it
    act.later(0.12, () => {
      for (const object of act.level.objects) if (this.takes(object)) act.breakUp(object)
    })
    golem.leaveGhost(0.4, 0.1)
    this.settle(torn)
    this.throwChips()
    for (let s = 0.4; s < long; s += 0.7)
      act.later(0.03 + s / TEARS, () => {
        const at = chasm.placeAt(s, within([-0.6, 0.6]))
        strew(act, embers(4, within([90, 210]), 260), at, 0)
      })
    act.go(this.guard())
    this.light()
    yield* act.phase(HOLDS, (share) => {
      const time = share * HOLDS
      if (Math.random() < act.dt * 22)
        strew(act, embers(1, 45, -30), chasm.placeAt(within([0.8, long])), 0)
      const shivers = act.sway(0.6, 60)
      const haul = 8 * Math.max(0, 1 - time / 0.25) ** 2 + shivers
      golem.crouch(way, SPREAD, flicker(act, [0.85, 1]), true, haul)
      const flares = time < 0.5 ? 1.3 : 0.8
      this.shine((s) => Math.max(0.5, flares * chasm.openAt(s)))
    })
  }

  private takes(object: LevelObject) {
    const { blocks, wall, content, hidden } = object
    const { off, reach } = this.chasm.whereIs(centreOf(object))
    const isLoose = !blocks && !wall && !content && !hidden && this.act.isLand(object)
    return isLoose && reach > 0 && off < reach + 0.4
  }

  private throwChips() {
    const { act, dug, torn, tile } = this
    for (const blade of ([0, 1] as const).filter((n) => act.isLand(torn[n])))
      for (let i = 0; i < 10; i++) {
        const way = stepAt(angleOf(dug[blade], torn[blade]) + within([-0.4, 0.4]))
        const speed = within([3, 7])
        act.put(chipPicture(act, tile), {
          ...pointOf(torn[blade]),
          height: 3,
          vx: way.x * speed,
          vy: way.y * speed,
          rise: within([60, 180]),
          gravity: 460,
          bounce: 0.35,
          drag: 1.2,
          walls: 0.1,
          life: within([0.7, 1.1]),
          fade: 0.25,
        })
      }
  }

  // Tongues of fire all along it
  private light() {
    const { act, chasm } = this
    const { way, long } = chasm
    const isSteep = Math.abs(way.x + way.y) > 1
    const kinds = isSteep ? STEEP : BROADSIDE
    let n = oneOf([0, 1, 2])
    for (let s = Math.min(1.1, long - 1); s < long - 0.9; n++) {
      burnAt(act, chasm, kinds[n % kinds.length] ?? 2, { s, low: n % 2 ? within([0.3, 0.5]) : 0 })
      s += within(isSteep ? [1.5, 1.9] : [0.6, 1.1])
    }
  }

  // The tearing throws him well clear of it; later that is a wall to him and to its helpers, and only he who lands inside is burnt and thrown back
  private *guard(): Script {
    const { act, chasm } = this
    const { fight, hero, show, walk } = act
    const outOf = (at: Point) => {
      const spot = chasm.whereIs(at)
      const inside = chasm.insideAt(spot)
      // A wall may keep it from leaving on its own side
      const side = (inside > 0.3 && chasm.exitFrom(spot, false)) || spot.side
      return along(at, asideOf(chasm.way, side), clamp(inside, 0, LEAVES * act.dt))
    }
    for (; !chasm.isShut; yield) {
      for (const helper of helpersOf(act)) helper.stepTo(outOf(helper), walk)
      if (!fight.isHeroUp) {
        act.moveHero(outOf(hero))
        continue
      }
      const spot = chasm.whereIs(hero)
      const { s, off, reach } = spot
      const inside = chasm.insideAt(spot)
      if (inside < 0 || hero.isThrown) continue
      const isTorn = !this.hasStruck && chasm.tornFor(s) < 0.3
      if (!isTorn && inside < 0.3) {
        const out = asideOf(chasm.way, spot.side)
        // Only one who walks straight into it stops there: beside it he walks on
        if (act.moveHero(along(hero, out, inside + 0.02)) && act.heroGoes(out) < -0.8) hero.stop()
        continue
      }
      if (!isTorn) act.harm(HARM.burnt, 'heavy', 'rift', HARM.every)
      const side = chasm.exitFrom(spot, isTorn)
      if (!side) continue
      if (isTorn) {
        this.hasStruck = true
        const isHurt = act.harm(HARM.torn, 'heavy', 'rift')
        // It stands behind him while time stands still, and he is still red
        burnAt(act, chasm, 1, { s, off: -0.2 * side, stay: 0.4 })
        act.later(0.07, () => {
          if (isHurt) hero.flash = 0.1
          show.freeze(0.1)
        })
      }
      const clear = reach + (isTorn ? 0.9 : 0.6) - side * spot.side * off
      act.throwHero(asideOf(chasm.way, side), clear, { speed: 7, hop: isTorn ? 28 : 8 })
    }
  }

  // The ground shuts away from it, and it straightens up
  private *letGo(): Script {
    const { act, chasm, golem, torn } = this
    const { show } = act
    const { way, long } = chasm
    show.play('door')
    act.dark(0, 0.8)
    act.go(this.cool())
    for (let s = 0; s < long; s += 0.9)
      act.later(0.45 + s / SHUTS, () => {
        this.crumble(chasm.placeAt(s), 8, 110)
        show.shake(0.12, 2)
        if (!s) show.play('boom')
      })
    act.later(0.14, () => {
      for (const blade of torn) this.crumble(blade, 14, 110)
      this.settle(torn, true)
    })
    yield* act.phase(RISES, (share) => {
      const time = share * RISES
      const isDug = time < 0.14
      const up = Math.min(3, Math.floor((time - 0.14) / 0.12))
      golem.crouch(way, isDug ? SPREAD : 3 - up, 1 - share, isDug, isDug ? time * 50 : 0)
    })
  }

  // The light goes with the fire, and the broken paving sinks into the dust
  private *cool(): Script {
    const { act, chasm, glows, heaps } = this
    for (const { thing } of heaps)
      Object.assign(thing, { life: thing.age + chasm.long / SHUTS + 1.3, fade: 0.5 })
    while (chasm.left > 0) {
      this.dim()
      yield
    }
    for (const { lamp, warmth } of glows) {
      act.putOut(lamp)
      warmth.remove()
    }
  }
}

// How it stands to strike that way: in profile one blade would hide the other
function facingFor({ way }: Course) {
  const direction = directionOf(way)
  return direction === 3 ? 2 : direction % 7
}

// It drives both scythes into the floor, a crack runs to where he is going, and with the third pull it tears the hall open down to the fire. He must be off the crack by then, and while it holds that open it can be struck
export const RIFT: Special = {
  name: 'rift',
  // While its body would hide the rift, or no crack gets to him, it waits for him to move
  isFor: (fight, golem) => {
    const { hero } = fight
    const least = Math.SQRT2 * Math.cos(WIDEST) * distance(golem, hero)
    return hero.x + hero.y - golem.x - golem.y > least && Boolean(courseTo(fight, golem))
  },
  *run(act) {
    const { boss, hero, fight } = act
    const golem = new Crouched(act)
    let course = courseTo(fight, boss)
    let turnsAt = 0
    act.show.play('roar')
    yield* act.phase(AIMED, (share) => {
      const time = share * AIMED
      const seconds = REARS - time + OPENS - 0.12 + distance(boss, hero) / TEARS
      // It goes after him until something is in the way
      const next = courseTo(fight, boss, act.aheadOf(seconds)) ?? course
      // Of two ways as good the better one changes from step to step: it turns only when its own has not come up for a moment
      if (next && (facingFor(next) === boss.direction || time > turnsAt)) {
        course = next
        boss.direction = facingFor(next)
        turnsAt = time + 0.1
      }
      golem.rear(time)
    })
    if (course) yield* new Rift(act, golem, course).run()
  },
}

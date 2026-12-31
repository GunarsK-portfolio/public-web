import { sparks } from '../../art/bursts'
import {
  along,
  clamp,
  distance,
  mix,
  ORIGIN,
  pointOf,
  towards,
  type Point,
  type Side,
} from '../../iso'
import { EASES, type Act, type Ease, type Script, type Special } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import type { Thing, ThingOptions } from '../../rules/things'
import { hang } from '../trails'
import { axePicture, floorPictures, glarePicture, type FloorLayer, type Pose } from './forge'
import { across, AXE, knightsOf, SHEET, wield } from './knights'
import { APART, DRAWN, isSafe, meetingPlace, type Meeting } from './meeting'
import { crumbs } from './rent'
import { scour } from './steel'

// Of their blows with the mace, in the one direction in which they are drawn
const POSES = {
  raised: { picture: 3, lean: -0.16, mace: { x: 43, y: 13 } },
  swing: { picture: 4, lean: 0.08, mace: { x: 60, y: 27 } },
  down: { picture: 6, lean: 0.12, mace: { x: 57, y: 42 } },
  thrown: { picture: 4, lean: -0.08, mace: { x: 60, y: 27 } },
  spent: { picture: 6, lean: 0.26, mace: { x: 57, y: 42 } },
} satisfies Record<string, Pose>
const SMITING = 2
// Cells a second they run to it, faster from far off, the seconds that takes at least and at most, and those the first leaps at its end
const RUN = { speed: 6, seconds: [0.5, 1.5], leap: 0.5 } as const
// Pixels over the floor: the middle of the light
const HOT = 9
// Seconds the maces are up before the blow
const HELD = 0.5
// Seconds after the blow until each layer of the floor begins to go, and those it takes; the light goes with the fire
const COOLS = [
  { layer: 'shade', wait: 0.35, seconds: 0.8 },
  { layer: 'hearts', wait: 0, seconds: 1.5 },
  { layer: 'burns', wait: 2.4, seconds: 1 },
  { layer: 'crack', wait: 2.4, seconds: 1 },
] as const
// How bright the knights stand before the light, and as it goes; and the hero in a shadow and out of it
const BLACK = '#38344a'
const BRIGHTENS = ['#6a6478', '#a49fae', undefined]
const HERO = { hidden: '#4a465c', lit: '#fff0d8' }

// One of the two at the axe
interface Smith {
  body: Actor
  pose: Pose
  // The way from the axe to him, and the side of the screen on which it is for him
  way: Point
  inwards: Side
  // From where he runs to his post, that way and so many cells
  from: Point
  run: Point
  far: number
}

// One use of it
class WhiteAxe {
  private readonly smiths: Smith[]
  private readonly floor: Record<FloorLayer, Thing>
  // The light on the front of each of them
  private readonly glares: Thing[] = []
  private readonly fire = { power: 0 }
  private blownAt = Infinity

  constructor(
    private readonly act: Act,
    private readonly place: Meeting,
    knights: readonly Actor[]
  ) {
    const { ways, posts, side, grounds } = place
    this.smiths = knights.map((body, i): Smith => {
      const [way = ORIGIN, post = body] = [ways[i], posts[i]]
      return {
        body,
        pose: POSES.raised,
        way,
        inwards: i ? side : across(side),
        from: pointOf(body),
        run: towards(body, post),
        far: distance(body, post),
      }
    })
    // Over the dark of the room, but for what is black itself
    const layer = (options?: ThingOptions) =>
      act.lay('speck', { ...grounds.middle, alpha: 0, isSeen: true, isBright: true, ...options })
    this.floor = {
      pool: layer({ glows: true }),
      shade: layer({ z: 5 }),
      crack: layer({ isBright: false }),
      burns: layer({ isBright: false }),
      hearts: layer(),
    }
  }

  *run(): Script {
    const { act, place } = this
    act.prepare(
      ...[0, 1, 2, 3].map((heat) => axePicture(act, heat)),
      ...[POSES.raised, POSES.swing, POSES.down].map((pose) => glarePicture(act, pose))
    )
    act.go(this.paintFloor())
    yield* this.plant()
    const axe = act.put(axePicture(act, 0), {
      ...place.light,
      isMirrored: place.side < 0,
      // In front of the maces that strike it
      layer: 'shot',
      z: 9,
    })
    yield 0.08
    yield* this.stoke(axe, 1)
    yield* this.stoke(axe, 2)
    yield* this.hold(axe)
    yield* this.strike(axe)
    yield* this.breathe()
    axe.remove()
    yield* this.drawOut()
  }

  // Those who still stand
  private get up() {
    return this.smiths.filter(({ body }) => body.isOn)
  }

  private stand(smith: Smith, pose: Pose) {
    const { body, inwards } = smith
    smith.pose = pose
    Object.assign(body, {
      direction: SMITING,
      lift: 0,
      aside: 0,
      sx: inwards,
      turn: inwards * pose.lean,
    })
    body.poseAt('attack2', pose.picture)
  }

  // The first with the axe in his hands, leaning over it or back from it, so many pixels up
  private heft(picture: number, lean = 0, lift = 0) {
    const { act, place } = this
    const inwards = across(place.side)
    wield(act.boss, inwards, picture)
    Object.assign(act.boss, { turn: inwards * lean, lift })
  }

  // Both nearer to the axe or away from it, with a hop of so many pixels
  private move(from: number, to: number, seconds: number, pose: Pose, hop = 0) {
    return this.act.phase(seconds, (share) => {
      for (const smith of this.up) {
        this.stand(smith, pose)
        Object.assign(smith.body, along(this.place.light, smith.way, mix(from, to, share)))
        smith.body.lift = hop * Math.sin(share * Math.PI)
      }
    })
  }

  private burn(from: number, to: number, seconds: number, ease?: Ease) {
    this.fire.power = from
    this.act.go(this.act.tween(this.fire, { power: to }, seconds, ease))
  }

  private spray(count: number, most: number, up = 40) {
    this.act.show.burst(sparks(count, [20, most], up), this.place.light, HOT)
  }

  // One layer a step, for each takes some milliseconds
  private *paintFloor(): Script {
    for (const [layer, art] of floorPictures(this.act, this.place)) {
      this.floor[layer].art = art
      yield
    }
  }

  // They run to their posts; at the end the first leaps, and drives his axe into the stone
  private *plant(): Script {
    const { act, smiths, floor, place } = this
    const { show } = act
    const longest = Math.max(...smiths.map(({ far }) => far))
    const seconds = clamp(longest / RUN.speed + 0.1, ...RUN.seconds)
    yield* act.phase(seconds, (part) => {
      const time = part * seconds
      const leap = 1 - (seconds - time) / RUN.leap
      for (const smith of this.up) {
        const { body, from, run, far } = smith
        const isFirst = body === act.boss
        const share = Math.min(1, time / (seconds - (isFirst ? 0 : 0.1)))
        if (isFirst && leap > 0) {
          const picture = leap < 0.15 ? AXE.low : leap < 0.85 ? AXE.raised : AXE.falls
          this.heft(picture, -0.12, 24 * Math.sin(leap * Math.PI))
        } else if (share < 1) body.tread(run, far / seconds)
        else this.stand(smith, POSES.raised)
        Object.assign(body, along(from, run, far * share))
      }
    })
    this.heft(AXE.down, 0.2)
    floor.crack.alpha = 1
    crumbs(act, place.light, 14)
    show.play('hit')
    show.play('door')
    show.shake(0.2, 3)
    show.freeze(0.06)
  }

  // Each strikes it once, the second first; one alone strikes twice
  private *stoke(axe: Thing, heat: number): Script {
    const { act, up } = this
    const { show } = act
    const striker = heat === 1 ? up.at(-1) : up[0]
    const pose = (strikes: Pose) => {
      for (const smith of this.up) this.stand(smith, smith === striker ? strikes : POSES.raised)
    }
    pose(POSES.raised)
    yield 0.1
    pose(POSES.swing)
    yield
    if (heat === 1) this.kindle()
    pose(POSES.down)
    Object.assign(axe, { art: axePicture(act, heat), isLit: false })
    this.burn(0.7 + heat * 0.2, 0.45 + heat * 0.15, 0.14)
    show.play('fire')
    show.play('hit')
    show.play('tink')
    show.shake(0.14, 1 + heat)
    this.spray(12 + heat * 8, 170 + heat * 35, 90)
    yield 0.14
  }

  // The first stroke wakes the light, and at once the shadows stand as they will at the blow
  private kindle() {
    const { act, floor } = this
    floor.shade.alpha = 0.9
    for (const smith of this.up) {
      Object.assign(smith.body, { tint: BLACK, shade: 0 })
      const look = () => ({ art: glarePicture(act, smith.pose) })
      this.glares.push(hang(act, SHEET, look, { actor: smith.body, layer: 'prop' }))
    }
    act.dark(0.75, 0.08)
    act.go(this.shine())
  }

  // From now on all light comes from the axe, as strong as its fire, until that is out
  private *shine(): Script {
    const { act, place, floor, fire } = this
    const lamp = act.lamp({ ...place.light, radius: 8, power: 0 })
    // It is behind them and him who hides, so they stand black before it
    const glow = act.glow('glow', { ...place.light, height: HOT, layer: 'body', z: -30, scale: 0 })
    while (fire.power > 0) {
      const power = fire.power * (1 + act.sway(0.06, 55))
      lamp.power = power
      glow.scale = power
      floor.pool.alpha = power * 0.8
      // He sees on himself whether he is hidden: as black as they, or in the full light
      const isHidden = isSafe(act, place)
      const isOver = act.time > this.blownAt + 0.35
      act.hero.tint = isOver ? undefined : isHidden ? HERO.hidden : HERO.lit
      yield
    }
    act.putOut(lamp)
    glow.remove()
    floor.pool.remove()
  }

  // Not a spark: they draw back and lean away, the light sinks, and swells until they strike
  private *hold(axe: Thing): Script {
    const { act } = this
    this.burn(0.6, 0.33, 0.08)
    yield* this.move(APART, DRAWN, 0.12, POSES.raised)
    this.burn(0.33, 1.1, HELD, (share) => share ** 3)
    yield* act.phase(HELD, (share) => {
      const lean = POSES.raised.lean - 0.12 * EASES.out(Math.min(1, (share * HELD) / 0.3))
      for (const { body, inwards } of this.up)
        Object.assign(body, { turn: inwards * lean, aside: share > 0.7 ? act.tremor() : 0 })
      if (share > 0.6) axe.art = axePicture(act, 3)
    })
  }

  // Both maces at once, and when the steel is in the air all stands still
  private *strike(axe: Thing): Script {
    const { act, floor } = this
    const { show } = act
    show.play('slash')
    yield* this.move(DRAWN, APART, 0.1, POSES.swing, 6)
    this.blownAt = act.time
    floor.shade.alpha = 1
    for (const smith of this.up) this.stand(smith, POSES.down)
    this.burn(1.6, 0.7, 0.13, 'out')
    show.play('boom')
    show.play('hit')
    this.spray(30, 260)
    yield 0.05
    for (const smith of this.up) this.stand(smith, POSES.thrown)
    scour(act, this.place)
    yield 0.13
    show.shake(0.45, 4)
    show.freeze(0.1)
    yield 0.07
    // The burnt floor cools where no shadow lay
    floor.hearts.alpha = 1
    floor.burns.alpha = 0.75
    for (const { layer, wait, seconds } of COOLS) {
      const thing = floor[layer]
      Object.assign(thing, { life: thing.age + wait + seconds, fade: seconds })
    }
    const cools = (thing: Thing) => {
      const heat = Math.max(0, 3 - Math.floor(thing.age * 2.2))
      Object.assign(thing, { art: axePicture(act, heat), isLit: heat === 0 })
    }
    Object.assign(axe, { age: 0, each: cools })
    act.go(this.lightUp())
  }

  // The dark stays until the steel has struck
  private *lightUp(): Script {
    yield 0.3
    this.act.dark(0, 0.8)
    this.burn(0.7, 0, 0.6)
    for (const tint of BRIGHTENS) {
      for (const { body } of this.up) Object.assign(body, { tint, shade: tint ? 0 : 1 })
      yield 0.25
    }
  }

  // Bent over their maces, which lie on the axe, they breathe and stand open
  private *breathe(): Script {
    yield* this.move(APART, APART + 0.25, 0.12, POSES.thrown)
    yield* this.move(APART + 0.25, APART, 0.2, POSES.spent)
    for (const glare of this.glares) glare.end(0.7)
    for (const lift of [0, 1, 0]) {
      for (const { body } of this.up) body.lift = lift
      yield 0.45
    }
  }

  // The first tears his axe out of the stone, and they fight on
  private *drawOut(): Script {
    const { act, place } = this
    this.heft(AXE.raised)
    crumbs(act, place.light, 14)
    act.show.play('slash')
    act.show.play('tink')
    yield 0.14
  }
}

// One drives his axe into the floor and they beat it white-hot with their maces; then both strike it at once, and burning steel scours the room. Only in a shadow does it not reach him
export const WHITE_AXE: Special = {
  name: 'whiteAxe',
  *run(act) {
    const both = knightsOf(act, RUN.speed * RUN.seconds[1])
    const forBoth = meetingPlace(act, both)
    // The first alone where the other could only come through something
    const knights = forBoth ? both : [act.boss]
    for (const one of both) if (!knights.includes(one)) act.release(one)
    const place = forBoth ?? meetingPlace(act, knights)
    if (place) yield* new WhiteAxe(act, place, knights).run()
  },
}

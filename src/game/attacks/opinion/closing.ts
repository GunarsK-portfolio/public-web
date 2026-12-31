import { oneOf, sparks, within, type Span } from '../../art/bursts'
import { FIRE } from '../../art/palette'
import { along, asideOf, clamp, nearest, pixelsFrom, pointOf, tiltOf, type Point } from '../../iso'
import { isWithHim, type Act, type Script, type Special } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import type { Thing } from '../../rules/things'
import { groundKey, shardPicture } from '../debris'
import { hang } from '../trails'
import { Runner, standRound, type Post, type Stand } from './approach'
import { crack, LIES } from './crack'
import { afterImage, knightsOf, SHEET } from './knights'
import { glintPictures, macePicture, stanceOf, STROKE, strokePictures } from './stances'

// One time they close in: seconds they run at least and stand still, and whether it is the last
interface Beat {
  least: number
  hold: number
  isLast: boolean
}
const BOTH: readonly Beat[] = [{ least: 0.65, hold: 0.66, isLast: true }]
// The last one alone strikes twice, the second time sooner
const ALONE: readonly Beat[] = [
  { least: 0.5, hold: 0.66, isLast: false },
  { least: 0.3, hold: 0.5, isLast: true },
]
// Times a common blow: of both together, and each of one alone
const HARM = { both: 2.7, alone: 1.6 }
// Cells a second they are to run at, and those ahead of one who walks at which they aim to have him between them
const PACE = 8.5
const LEAD = 1.45
// Seconds they run at the longest, and cells one may be off his post then and still take part
const LONGEST = 2
const LATE = 1
// Cells from the middle within which the blow finds him, and those it throws him
const WIDTH = 0.72
const THROWS = 2.4
// Seconds: the last of the still ones, with light on the steel; the way down; the weapons in the stone, and between two heaves at them
const GLINT = 0.26
const FALLS = 0.1
const LOCKED = { last: 1.35, first: 0.2 }
const HEAVE = 0.12
// The light that goes with each of them, as they run and as they stand still
const LAMPS = { run: { radius: 2.4, power: 0.55 }, hold: { radius: 1.6, power: 0.8 } }
// Seconds the flames of the room are pressed low, those until they are, and those in which they rise again
const WIND = { lasts: 0.8, comes: 0.08, goes: 0.4 }
// What the room's light does with them: how much is gone, in so many seconds, and when the next begins
const BLINK = [
  { gone: 0, seconds: 0.05, next: 0.1 },
  { gone: 0.4, seconds: 0.1, next: 0.3 },
  { gone: 0, seconds: 0.4, next: 0 },
]
const SPILT = ['#5c0f18', '#8e1d28']

// One who takes part in the blow
interface Striker {
  body: Actor
  post: Post
}

// The ways to the right and to the left of one
const sidesOf = (way: Point) => [asideOf(way), asideOf(way, -1)]
// Aside from there, no two quite the same way
const scatter = (way: Point, speed: Span) => {
  const { x, y } = along({ x: within([-0.7, 0.7]), y: within([-0.7, 0.7]) }, way, within(speed))
  return { vx: x, vy: y }
}

// One use of it: they run to either side of him, stand quite still, and strike down from both sides at once
class Closing {
  private knights: Actor[]
  private middle: Point
  private strikers: Striker[] = []
  private isHeld = false
  private isOpen = false

  constructor(private readonly act: Act) {
    this.middle = pointOf(act.hero)
    this.knights = knightsOf(act)
  }

  *run(): Script {
    const { act, knights } = this
    act.dark(0.35, 0.5)
    for (const body of knights) act.go(this.light(body))
    for (const beat of knights.length > 1 ? BOTH : ALONE) {
      yield* this.closeRound(beat.least)
      if (!this.strikers.length) break
      yield* this.hold(beat.hold)
      this.strikers = this.strikers.filter(({ body }) => body.isOn)
      if (!this.strikers.length) break
      yield* this.strikeDown(beat.isLast)
    }
    this.isOpen = true
  }

  // Goes with him until the last blow has fallen
  private *light(body: Actor): Script {
    const { act } = this
    const lamp = act.lamp({ ...pointOf(body), ...LAMPS.run })
    while (!this.isOpen && body.isOn) {
      Object.assign(lamp, pointOf(body), this.isHeld ? LAMPS.hold : LAMPS.run)
      yield
    }
    act.putOut(lamp)
  }

  // They run round him until he stands between them, wherever he goes meanwhile; both brake at once, slide on away from him and lean back, and from then on nothing of them moves
  private *closeRound(least: number): Script {
    const { act } = this
    act.show.play('slash')
    let runners = this.knights.map((body, i) => new Runner(act, body, this.knights[1 - i]))
    let stand: Stand | undefined
    let end: number | undefined
    for (let time = act.dt; ; time += act.dt) {
      runners = runners.filter(({ body }) => body.isOn)
      const aim = act.aheadOf(Infinity, LEAD)
      const bodies = runners.map(({ body }) => body)
      stand = standRound(act, bodies, aim, stand, time)
      const { middle, posts } = stand
      const legs = posts.flatMap((post, i) => {
        const runner = runners[i]
        return runner ? [{ runner, post, leg: runner.legTo(middle, post) }] : []
      })
      end ??= clamp(Math.max(...legs.map(({ leg }) => leg.path)) / PACE, least, 1)
      const isThere = time > least && legs.every(({ leg }) => leg.away < 0.25)
      if (time > LONGEST || isThere) {
        const there = legs.filter(({ leg }) => leg.away < LATE)
        for (const { runner, post } of there) this.brake(runner, middle, post)
        this.strikers = there.map(({ runner, post }) => ({ body: runner.body, post }))
        this.middle = middle
        break
      }
      for (const { runner, leg } of legs) runner.goOn(leg, middle, end - time)
      yield
    }
    act.show.play('tink')
    this.knights = this.strikers.map(({ body }) => body)
    // Who found no way takes no part; the boss itself stays in these hands, for the attack ends with it
    for (const { body } of runners) {
      if (this.knights.includes(body)) continue
      if (body === act.boss) {
        body.idle()
        body.turn = 0
      } else act.release(body)
    }
  }

  private brake(runner: Runner, middle: Point, { way, far }: Post) {
    const { act } = this
    const { body } = runner
    runner.drawBack(middle)
    const end = { ...along(middle, way, far), turn: 0.1 * tiltOf(way) }
    act.go(act.tween(body, end, 0.15, 'out'))
    // Off his heels
    for (let i = 0; i < 5; i++)
      act.put('speck', {
        ...along(body, way, 0.25),
        ...scatter(way, [1, 3.5]),
        height: 2,
        rise: within([15, 50]),
        gravity: 250,
        scale: 0.5,
        fill: oneOf(FIRE.slice(1)),
        glows: true,
        life: 0.25,
        fade: 0.1,
      })
  }

  // The dark closes round them, and the last thing one sees is the light running up the steel
  private *hold(seconds: number): Script {
    const { act, strikers } = this
    this.isHeld = true
    act.dark(0.65, 0.2)
    for (const { body } of strikers) {
      const glints = glintPictures(act, body).map(({ art }) => art)
      act.prepare(...glints, ...strokePictures(act, body))
    }
    act.prepare(this.shard)
    yield seconds - GLINT
    act.show.play('tink')
    for (const { body } of strikers) {
      const glints = glintPictures(act, body)
      const look = (age: number) => glints[Math.floor((age / GLINT) * glints.length)]
      hang(act, SHEET, look, { actor: body, glows: true, z: 1 })
    }
    yield GLINT
  }

  // One step in, and their weapons come down on the place where he stood and hold in the stone; after the last blow they are long in getting them out
  private *strikeDown(isLast: boolean): Script {
    const { act, middle, strikers } = this
    const { hero, show } = act
    show.play('slash')
    const maces = strikers.flatMap((striker) => this.swing(striker) ?? [])
    yield FALLS / 2
    for (const { body } of strikers) {
      afterImage(act, body)
      body.poseAt(...stanceOf(body).blow)
    }
    yield FALLS / 2
    const stuck = maces.map((mace) =>
      act.put(mace, { ...middle, origin: [0.5, 0.5], layer: 'body', z: 1 })
    )
    const ways = strikers.map(({ post }) => post.way)
    const [way = { x: 1, y: 0 }] = ways
    const harm = strikers.length > 1 ? HARM.both : HARM.alone
    const isHit = act.hits(middle, WIDTH) && act.harm(harm, 'heavy')
    if (isHit) this.bleed(way)
    show.flare(middle, 8, isLast ? 1.3 : 0.8, 0.4)
    show.burst(sparks(isLast ? 34 : 18, [58, 230], 90), middle, 4)
    this.chip(isLast ? 10 : 5)
    if (isLast) {
      crack(act, middle, ways.length > 1 ? ways : [way, { x: -way.x, y: -way.y }])
      this.press()
    }
    show.play('boom')
    show.play('tink')
    show.shake(0.3, isLast ? 3 : 2)
    this.isHeld = false
    this.isOpen = isLast
    // The sparks are in the air when all stands still
    yield 0.05
    show.freeze(0.12)
    yield 0.02
    if (isHit) {
      // Out by an open side, the one towards the viewer if there is room
      const open = nearest(
        sidesOf(way),
        (side) => -act.ray(hero, side, THROWS, 0.3).far - 0.1 * (side.x + side.y)
      )
      if (open) act.throwHero(open, THROWS, { speed: 8, hop: 12 })
    }
    yield* this.heave(isLast ? LOCKED.last : LOCKED.first)
    this.drawOut(stuck)
    yield isLast ? 0.3 : 0.15
  }

  // The weapons come out of the stone, and each steps back with his
  private drawOut(stuck: readonly Thing[]) {
    const { act, middle, strikers } = this
    act.show.play('tink')
    act.show.burst(sparks(10, [40, 160], 80), middle, 4)
    this.chip(4)
    for (const mace of stuck) Object.assign(mace, { rise: 90, life: mace.age + 0.1 })
    for (const { body, post } of strikers) {
      if (!body.isOn) continue
      const [animation] = stanceOf(body).blow
      body.play(animation, 0.3, { from: 0.75, to: 0.99 })
      const back = pointOf(act.ray(body, post.way, 0.3, body.radius))
      act.go(act.tween(body, { ...back, turn: 0, aside: 0 }, 0.15, 'out'))
    }
  }

  // A step in with the weapon coming down; gives the mace that will stand in the stone, where his picture shows none
  private swing({ body, post: { way, far } }: Striker) {
    const { act, middle } = this
    const { arm, lean, hands } = stanceOf(body)
    const end = along(middle, way, Math.min(arm, far))
    afterImage(act, body)
    act.go(act.tween(body, { ...end, turn: lean }, FALLS, 'linear'))
    const [first, second] = strokePictures(act, body)
    const look = (age: number) =>
      age < FALLS + 0.02 ? { art: age > FALLS / 2 ? second : first, turn: 0 } : undefined
    hang(act, STROKE, look, { actor: body, z: 30 })
    if (!hands) return undefined
    const { x, y } = pixelsFrom(middle, end)
    const mace = macePicture(act, Math.round(x + hands.x), Math.round(y - hands.y))
    act.prepare(mace)
    return mace
  }

  // They heave at them, and the stone holds, as long as both are there
  private *heave(seconds: number): Script {
    const { act, middle, strikers } = this
    const { show } = act
    for (let i = 0; i * HEAVE < seconds && strikers.every(({ body }) => body.isOn); i++) {
      strikers.forEach(({ body }, n) => {
        body.aside = show.isStill ? 0 : (i % 2) * (n ? 1 : -1)
      })
      show.burst(sparks(3, [22, 90], 70), middle, 3)
      show.flare(middle, 3, within([0.2, 0.6]), 0.12)
      if (i % 3 === 2) show.play('tink')
      yield HEAVE
    }
  }

  // A bit of the floor between them
  private get shard() {
    return shardPicture(this.act, 6, groundKey(this.act, this.middle))
  }

  // Such bits are thrown up, fall and lie there
  private chip(count: number) {
    const { act, middle, shard } = this
    for (let i = 0; i < count; i++)
      act.put(shard, {
        ...middle,
        height: 3,
        vx: within([-1.6, 1.6]),
        vy: within([-1.6, 1.6]),
        rise: within([50, 150]),
        turn: within([0, 6]),
        spin: within([-9, 9]),
        gravity: 330,
        bounce: 0.3,
        drag: 1.2,
        walls: 0.05,
        scale: oneOf([0.5, 1, 1]),
        origin: [0.5, 0.5],
        life: within([LIES - 1.4, LIES - 0.4]),
        fade: 0.5,
        onLand: (bit) => {
          bit.spin = 0
        },
      })
  }

  // Blood out by both open sides, for between them stand the two; it falls and lies there
  private bleed(way: Point) {
    const { act } = this
    for (const side of sidesOf(way))
      for (let i = 0; i < 6; i++)
        act.put('speck', {
          ...pointOf(act.hero),
          ...scatter(side, [1, 4.5]),
          height: 24,
          rise: within([20, 90]),
          gravity: 520,
          drag: 2,
          walls: 0.05,
          layer: 'dust',
          isLit: true,
          scale: oneOf([0.5, 1, 1]),
          fill: oneOf(SPILT),
          life: within([1, 1.8]),
          fade: 0.4,
          onLand: (drop) => {
            drop.layer = 'flat'
          },
        })
  }

  // The blow presses every flame in the room low, away from it, and the light sinks with them until they rise again
  private press() {
    const { act, middle } = this
    const flames = act.flames.map(({ object, foot }) => ({
      object,
      side: Math.sign(pixelsFrom(middle, foot).x),
    }))
    const { lasts, comes, goes } = WIND
    act.go(
      act.phase(lasts, (share) => {
        const age = share * lasts
        const low = clamp(Math.min(age / comes - 1, (lasts - age) / goes), 0, 1)
        for (const { object, side } of flames)
          act.gust(object, { burns: 1 - 0.6 * low, lean: 0.85 * side * low })
      })
    )
    act.go(
      (function* () {
        for (const { gone, seconds, next } of BLINK) {
          act.dark(gone, seconds)
          yield next
        }
      })()
    )
  }
}

// They run to either side of him, draw back, and strike down from both sides at once; out from between them he goes free, and their weapons are fast in the stone
export const CLOSING: Special = {
  name: 'closing',
  isFor: isWithHim,
  run: (act) => new Closing(act).run(),
}

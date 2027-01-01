import { dueIn, within, type Recipe } from '../../art/bursts'
import { INK, tintOf } from '../../art/palette'
import { area, originIn, type Picture } from '../../art/pictures'
import { cornerOf } from '../../art/px'
import {
  along,
  angleAlong,
  clamp,
  depthTo,
  distance,
  lengthOf,
  mix,
  onFloor,
  pointOf,
  stepAt,
  toScreen,
  towards,
  TURN,
  turned,
  wayOf,
  type Point,
} from '../../iso'
import type { Act, Script, Special } from '../../rules/act'
import type { Lamp } from '../../rules/light'
import { groundKey, strew, type Ground } from '../debris'
import { swungAt } from '../trails'
import { glowPicture, Heat, WHITE } from './heat'
import { endAt, IRON, SHEET } from './pole'
import { chanceOf, EARTH, HEAT, PIT } from './tones'
import {
  crash,
  harmOnce,
  roll,
  rubble,
  slabPictures,
  slabsRound,
  stir,
  type Slab,
} from './upheaval'

// Seconds: the fire runs into the iron, it is held up, it falls, the first stones rise, and it is stuck
const SECONDS = { kindles: 0.8, held: 0.9, falls: 0.13, rises: 0.15, open: 1.1 }
// Of those in which it is held up, until it is up, and at their end in which he draws back trembling
const UP = 0.22
const TREMBLES = 0.25
// Times a common blow, how thick the hammer is, from where to where it lies at least, and how far it throws, in cells
const BLOW = { harm: 2.4, radius: 0.5, from: 0.8, to: 1.8, throws: 1.2 }
// Cells ahead of him to the middle of the floor that lies still
const AHEAD = 0.55
// How far he leans over the iron in the floor, by the way it goes on the screen, in radians
const LEAN = { most: 0.18, upright: 0.6 }
// Eighths he coils away from the blow, by the way he faces, where the raised iron would hide his face
const COILS = [0, 0, -1, -2, 2, 1, 0, 0]
// The pictures in which it goes up, and those in which he has it over his shoulder again: seconds, what is left of his lean, and pixels up
const RAISES = [7, 0, 1, 2, 2]
const WRENCHES = [
  { picture: 6, seconds: 0.22, leans: 0.8, lift: -5 },
  { picture: 7, seconds: 0.14, leans: 0.4, lift: -1 },
  { picture: 0, seconds: 0.1, leans: 0, lift: 0 },
]
// What he is multiplied by in the light of the iron, from the brightest on
const DAZZLED = ['#40343c', '#75656a', '#b09a9c', '#d8cccc']
// The hole's rim as it goes cold, by its place among the colours of heat
const COOLS = [2, 2, 1, 1, 0]
const HOLE = 4
// Shades of what stands in the light of the iron, so many cells from it, and so many at most
const SHADES = { reach: 6, most: 8, own: 2.4 }

const embers = (count: number, more: Partial<Recipe> = {}): Recipe => ({
  count,
  colours: HEAT.slice(1, 4).map(tintOf),
  speed: [4, 28],
  life: [0.2, 0.5],
  size: [2, 1],
  glows: true,
  ...more,
})

// The hole he strikes, black, its torn rim and the cracks about it dark or still glowing
const holePicture = (act: Act, name: string, far: number, rim: string): Picture =>
  act.floorPicture(name, HOLE, (pen) => {
    const fill = (count: number, colour: string, awayOf: (i: number) => number) => {
      const corners = Array.from({ length: count }, (_, i) => {
        const way = stepAt(((i + chanceOf(i + count) * 0.6) / count) * TURN)
        return cornerOf(along({ x: HOLE / 2, y: HOLE / 2 }, way, far * awayOf(i)))
      })
      area(pen, colour, corners)
    }
    const torn = (i: number) => 0.75 + chanceOf(i * 3 + 5) * 0.35
    fill(42, rim, (i) => (i % 3 ? 0.6 : 1.1 + chanceOf(i)))
    fill(13, rim, torn)
    fill(13, PIT, (i) => torn(i) - chanceOf(i * 7) * 0.2)
  })
const craterPicture = (act: Act, ground: Ground) =>
  holePicture(act, `crater-${ground}`, 0.95, EARTH[ground][0])
const moltenPicture = (act: Act, step: number) =>
  holePicture(act, `molten-${step}`, 0.8, HEAT[COOLS[step] ?? 0] ?? PIT)

const shadePicture = (act: Act, size: number) =>
  act.picture(`shade-${size}`, Math.ceil(48 * size), Math.ceil(20 * size), (px) => {
    const shape = [
      [0, 6],
      [34, 1],
      [43, 4],
      [48, 10],
      [43, 16],
      [34, 19],
      [0, 14],
    ] as const
    px.polygon(
      shape.map(([x, y]) => [x * size, y * size] as const),
      INK
    )
  })

// One use of it. The fire of his censer runs down the haft until the hammer is white hot, and one blow sends the whole floor rolling outwards
class WhiteIron {
  // He turns to his man once, and no more after that
  private readonly facing: number
  private readonly way: Point
  // Radians: over the iron in the floor, and back as he has it over his head
  private readonly lean: number
  private readonly back: number
  // Where the iron is seen to go into the floor, what that is of there, and the middle of what lies still
  private readonly at: Point
  private readonly ground: Ground
  private readonly middle: Point
  private readonly slabs: Slab[]
  private readonly heat: Heat
  private readonly lamp: Lamp

  constructor(private readonly act: Act) {
    const { boss, hero } = act
    boss.face(hero)
    this.facing = boss.direction
    this.way = wayOf(this.facing)
    const { x, y } = this.way
    this.lean = LEAN.most * (Math.round(x - y) || LEAN.upright)
    this.back = -0.004 * endAt(swungAt(IRON, 2), this.facingIn(0)).x
    const down = turned(endAt(swungAt(IRON, 5), this.facing), this.lean)
    this.at = onFloor(boss, { x: down.x, y: down.y + 7 })
    this.ground = groundKey(act, this.at)
    this.middle = along(boss, this.way, AHEAD)
    this.slabs = slabsRound(act, this.middle)
    this.heat = new Heat(act, this.lean)
    this.lamp = act.lamp({ ...pointOf(boss), radius: 7, power: 0 })
  }

  *run(): Script {
    const { act, slabs, heat } = this
    act.go(stir(act, slabs))
    // Not in the same frame as the first of him, which is slow enough
    act.later(0.04, () => act.prepare(...this.pictures(), ...slabPictures(act, slabs)))
    yield* this.kindle()
    yield* this.raise()
    yield* this.swing()
    this.strike()
    yield* this.standOpen()
    yield* this.wrench()
    heat.remove()
  }

  // The way he is drawn from in a picture of the blow, or between two: he unwinds as the iron comes down
  private facingIn(picture: number) {
    return this.facing + (COILS[this.facing] ?? 0) * clamp(2 - picture / 2, 0, 1)
  }

  // How he looks in one of them
  private glowIn(picture: number, iron: number, fire = 0) {
    return { picture, facing: Math.round(this.facingIn(picture)), fire, iron }
  }

  // What is seen from the blow on, or it would stutter
  private pictures(): Picture[] {
    const { act, lean } = this
    const glows = [
      ...[1, 2, 3, 4].map((iron) => this.glowIn(5, iron)),
      ...[2, 3, 4, 5].map((picture) => this.glowIn(picture, WHITE)),
    ]
    return [
      ...glows.map((glow) => glowPicture(act, glow, lean)),
      craterPicture(act, this.ground),
      ...COOLS.map((_, step) => moltenPicture(act, step)),
      this.arcPicture(),
    ]
  }

  // Hammer low, censer high: the fire runs along the haft into the iron
  private *kindle(): Script {
    const { act, heat, lamp, facing } = this
    act.dark(0.8, 0.7)
    act.show.play('fire')
    yield* act.phase(SECONDS.kindles, (share) => {
      const time = share * SECONDS.kindles
      const fire = time < 0.6 ? Math.round((time / 0.5) * 12) / 12 : 2
      const iron = time < 0.46 ? 0 : time < 0.62 ? 1 : 2
      const at = heat.show({ picture: time < 0.1 ? 7 : 6, facing, fire, iron }, 0.5)
      act.show.burst(embers(dueIn(act.dt, 60), { gravity: -60 }), at, at.height)
      lamp.power = Math.min(0.55, 0.55 * fire)
    })
  }

  // It goes up, white, the only light in the hall; it drips, and at the last he draws back trembling
  private *raise(): Script {
    const { act, boss, heat, lamp, back } = this
    act.show.play('roar')
    this.layShades()
    let drops = 0
    yield* act.phase(SECONDS.held, (share) => {
      const time = share * SECONDS.held
      const up = Math.min(1, time / UP)
      const late = Math.max(0, 1 - (SECONDS.held - time) / TREMBLES)
      const iron = time < 0.07 ? 3 : time < 0.14 ? 4 : WHITE
      Object.assign(boss, {
        turn: back * up + Math.sign(back) * 0.09 * late,
        lift: -Math.round(2 * late),
        aside: late ? act.tremor() : 0,
        tint: DAZZLED[WHITE - iron],
      })
      const picture = RAISES[Math.floor(up * 4)] ?? 2
      const glow = { ...this.glowIn(0, iron, iron < WHITE ? 2 : 0), picture }
      const at = heat.show(glow, up * 0.6)
      if (time > 0.35 + drops * 0.13 && drops++ < 3) this.drip(at)
      lamp.power = 0.55 + 0.6 * up
    })
  }

  private drip({ x, y, height }: Point & { height: number }) {
    const { act } = this
    act.put('speck', {
      x,
      y,
      height: height - 8,
      aside: within([-5, 5]),
      sy: 2,
      tint: HEAT[4],
      isLit: false,
      layer: 'spark',
      gravity: 420,
      onLand: (drop) => {
        act.show.burst(embers(4), drop, 1)
        drop.remove()
      },
    })
  }

  // The hard shadows of what stands in the light of the iron, his own the largest
  private layShades() {
    const { act, boss, way } = this
    const { hero } = act
    const near = act.props.filter((prop) => distance(prop, boss) < SHADES.reach)
    const lay = (one: Point, light: Point, size: number) =>
      act.lay(shadePicture(act, size), {
        origin: [0.1 * size - 0.1, 0.5],
        alpha: 0,
        life: SECONDS.held + SECONDS.falls,
        // Its light goes out with him
        holder: boss.monster,
        each: (shade) => {
          const seen = toScreen(towards(light, one))
          Object.assign(shade, {
            ...pointOf(one),
            turn: angleAlong(seen),
            sx: lengthOf(seen) / 16,
            alpha: Math.min(0.75, shade.age * 4),
          })
        },
      })
    for (const one of [hero, ...near].slice(0, SHADES.most)) lay(one, boss, 1)
    lay(boss, along(boss, way, 1), SHADES.own)
  }

  private *swing(): Script {
    const { act, boss, heat, back, lean } = this
    act.show.play('slash')
    yield* act.phase(SECONDS.falls, (share) => {
      const picture = Math.round(2 + 3 * share ** 1.6)
      Object.assign(boss, { turn: mix(back, lean, share), lift: picture === 5 ? -3 : 0, aside: 0 })
      heat.show(this.glowIn(picture, WHITE), 0.5)
    })
  }

  // What the white iron leaves in the air on its way down, for the blink of an eye and short of the iron itself
  private arcPicture() {
    const { act, back, lean, facing } = this
    return act.pictureIn(`arc-${facing}`, SHEET, (px) => {
      for (const [tone, wide, from] of [
        [2, 1.6, 2],
        [3, 1.2, 2.4],
        [5, 0.7, 2.8],
      ] as const)
        for (let picture = from; picture < 4.4; picture += 0.02) {
          const end = endAt(swungAt(IRON, picture), this.facingIn(picture))
          const { x, y } = turned(end, ((back - lean) * (5 - picture)) / 3)
          const thick = wide * ((picture - from) / (4.4 - from)) + 0.5
          px.ellipse(x, y, thick, thick, HEAT[tone])
        }
    })
  }

  // Into the floor, which rolls away from it
  private strike() {
    const { act, boss, at, ground, way, lamp, slabs, middle } = this
    const { show } = act
    act.put(this.arcPicture(), {
      ...pointOf(boss),
      turn: boss.turn,
      origin: originIn(SHEET),
      isLit: false,
      layer: 'spark',
      life: 0.08,
    })
    act.putOut(lamp)
    crash(act, at, 0.4, 4, rubble(ground, 24, 130, 5))
    show.flare(at, 9, 1, 0.3)
    // The hole round the hammer goes cold
    show.flare(at, 8, 1.2, 2.3)
    act.lay(craterPicture(act, ground), { ...at, life: 4, fade: 1 })
    act.lay(moltenPicture(act, 0), {
      ...at,
      isBright: true,
      z: 1,
      life: 2.4,
      fade: 0.6,
      each: (molten) => {
        const step = Math.min(COOLS.length - 1, Math.floor(molten.age / 0.35))
        molten.art = moltenPicture(act, step)
      },
    })
    act.glow('glowGold', { ...at, height: 8, layer: 'spark', scale: 1.5, life: 0.3, fade: 0.25 })
    const flying = { colours: HEAT.slice(2, 5).map(tintOf), speed: [80, 320] } as const
    strew(act, embers(50, { ...flying, size: [3, 1], gravity: 300, up: 110 }), at, 6)
    // Up the screen the hole is seen further off
    const end = along(boss, way, Math.max(BLOW.to, distance(boss, at)))
    const isUnder = act.hitsLine(along(boss, way, BLOW.from), end, BLOW.radius)
    if (isUnder && act.reaches(Infinity) && harmOnce(act, BLOW.harm))
      act.throwHero(way, BLOW.throws, { hop: 16 })
    act.go(roll(act, slabs, middle))
  }

  // Bent over the iron in the floor, which goes cold: it can be struck now
  private *standOpen(): Script {
    const { act, boss, at, heat } = this
    yield SECONDS.rises
    act.show.freeze(0.13)
    act.dark(0, 2)
    yield 0.07
    const nearer = depthTo(boss, at)
    yield* act.phase(SECONDS.open, (share) => {
      const time = share * SECONDS.open
      const iron = Math.max(1, 4 - Math.floor((time + 0.1) / 0.32))
      const lift = -3 + Math.round(Math.sin(Math.PI * share))
      Object.assign(boss, { lift, tint: DAZZLED[Math.floor(time / 0.12)] })
      heat.show(this.glowIn(5, iron), 0.35 * (1 - share), nearer)
    })
  }

  // He sets himself, tears it out of the stone, and has it over his shoulder again
  private *wrench(): Script {
    const { act, boss, at, ground, heat, lean, facing } = this
    act.show.play('door')
    strew(act, rubble(ground, 10, 90), at, 6)
    for (const { picture, seconds, leans, lift } of WRENCHES) {
      Object.assign(boss, { turn: lean * leans, lift })
      heat.show({ picture, facing, fire: 0, iron: picture ? 1 : 0 }, 0)
      yield seconds
    }
  }

  private get boss() {
    return this.act.boss
  }
}

// Near him, beside the hammer, the stones lie still, and behind a pillar too; from there he can be struck while it is stuck
export const WHITE_IRON: Special = {
  name: 'whiteIron',
  run: (act) => new WhiteIron(act).run(),
}

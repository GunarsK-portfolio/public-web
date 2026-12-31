import { blueOf, greenOf, packed, redOf } from '../../art/palette'
import type { Picture } from '../../art/pictures'
import { stillOf } from '../../art/sheets'
import { along, clamp, mix, ORIGIN, toScreen, towards, toWorld, wayOf, type Point } from '../../iso'
import type { Act } from '../../rules/act'
import type { Thing } from '../../rules/things'
import { repaint, SHEET } from './golem'

// Its body as it throws both blades into the floor, put together from the pictures of its blows and of its fall

// Seconds it holds them up until they are in the floor
export const REARS = 0.85

// The picture of a blow with that blade at its height
const HELD = 4
// How far it is down, by the pictures of its fall: dug in, and with its arms torn apart
export const IN = 1
export const SPREAD = 4

// Where the floor hides an end of a blade, in pixels from its feet: below there, and so far to both sides; its body does where it is no pixel wide
interface Cut {
  x: number
  y: number
  wide: number
}
// What it looks like each time: how many pixels it is lowered to stand on its feet, and the ends of its two blades with what else sticks out
interface Dug {
  low: number
  blades: readonly [Cut, Cut]
  more?: Cut
}
// For each way it faces when it does that
const DUG: Partial<Record<number, { [IN]: Dug; [SPREAD]: Dug }>> = {
  0: {
    [IN]: {
      low: 9,
      blades: [
        { x: 7, y: 10, wide: 40 },
        { x: -32, y: -12, wide: 18 },
      ],
    },
    [SPREAD]: {
      low: 20,
      blades: [
        { x: 23, y: 4, wide: 20 },
        { x: -48, y: -30, wide: 10 },
      ],
      more: { x: -33, y: -24, wide: 12 },
    },
  },
  1: {
    [IN]: {
      low: 7,
      blades: [
        { x: -38, y: -2, wide: 28 },
        { x: 32, y: 4, wide: 20 },
      ],
    },
    [SPREAD]: {
      low: 18,
      blades: [
        { x: -59, y: -14, wide: 26 },
        { x: 55, y: -8, wide: 20 },
      ],
    },
  },
  2: {
    [IN]: {
      low: 8,
      blades: [
        { x: -19, y: 6, wide: 20 },
        { x: 35, y: -6, wide: 10 },
      ],
    },
    [SPREAD]: {
      low: 20,
      blades: [
        { x: -26, y: 0, wide: 20 },
        { x: 50, y: -24, wide: 16 },
      ],
    },
  },
  4: {
    [IN]: {
      low: 7,
      blades: [
        { x: 38, y: -4, wide: 13 },
        { x: -14, y: -16, wide: 0 },
      ],
    },
    [SPREAD]: {
      low: 26,
      blades: [
        { x: 56, y: -12, wide: 30 },
        { x: -27, y: -32, wide: 5 },
      ],
    },
  },
  6: {
    [IN]: {
      low: 8,
      blades: [
        { x: -40, y: -6, wide: 6 },
        { x: 14, y: -16, wide: 0 },
      ],
      more: { x: 3, y: -21, wide: 6 },
    },
    [SPREAD]: {
      low: 24,
      blades: [
        { x: -56, y: -14, wide: 20 },
        { x: 30, y: -30, wide: 8 },
      ],
    },
  },
}
const NOWHERE: Cut = { x: 0, y: 0, wide: 0 }
type Depth = typeof IN | typeof SPREAD
const dugAt = (direction: number, depth: Depth): Dug =>
  DUG[direction]?.[depth] ?? { low: 0, blades: [NOWHERE, NOWHERE] }
// Pixels of a blade's end that the rubble hides
const COVER = 4
// Of the way down from one of those pictures to the other, how much each picture of its fall has gone
const LOWERED = [0, 0.5, 0.8, 1]

// How many pixels it is lowered in a picture of its fall
function lowOf(direction: number, picture: number) {
  if (!picture) return 0
  return mix(dugAt(direction, IN).low, dugAt(direction, SPREAD).low, LOWERED[picture - 1] ?? 1)
}

// Where its blades go into the floor, and whether its body hides that
export type Blade = Point & { isHidden: boolean }
export function bladesOf({ boss }: Act, depth: Depth): [Blade, Blade] {
  const { low, blades } = dugAt(boss.direction, depth)
  const placeOf = ({ x, y, wide }: Cut) => ({
    ...along(boss, toWorld({ x, y: y + low - COVER }), boss.scale),
    isHidden: !wide,
  })
  return [placeOf(blades[0]), placeOf(blades[1])]
}

// Both its blades up at once: a picture of each of its blows laid over the other, without the arms that hang down and the chips these leave
function bothArms(act: Act, picture: number): Picture {
  const { direction } = act.boss
  const stills = [
    stillOf('monolith', 'attack', direction, picture),
    stillOf('monolith', 'attack2', direction, picture),
    stillOf('monolith', 'idle', direction, 0),
  ]
  return repaint(act, `both-${picture}`, stills, ([one, other, hanging]) => {
    const { w, h, x: footX, y: footY } = SHEET
    const merged = Uint32Array.from({ length: w * h }, (_, i) => {
      const [x, y] = [(i % w) - footX, Math.floor(i / w) - footY]
      // From the front, an arm that hangs stands out to the side
      const isRaised = hanging?.[i]
        ? y < -66 && (direction > 2 || Math.abs(x) < 30)
        : y < (picture === HELD ? -58 : -52)
      const [mine, its] = [one?.[i] ?? 0, other?.[i] ?? 0]
      if (isRaised) return mine || its
      return its && mine
    })
    // What hangs together with the chest; the list grows while it is gone through
    const chest = Math.round(footY * 0.61) * w + w / 2
    const isKept = new Uint8Array(w * h)
    const kept = [chest]
    for (const i of kept)
      for (const beside of [i - 1, i + 1, i - w, i + w]) {
        if (!merged[beside] || isKept[beside]) continue
        isKept[beside] = 1
        kept.push(beside)
      }
    return (_x, _y, i) => (isKept[i] ? (merged[i] ?? 0) : 0)
  })
}

// The fire in the cracks of its chest, brighter, to lie over it while both blades are up
function firyCracks(act: Act): Picture {
  const still = stillOf('monolith', 'attack', act.boss.direction, HELD)
  return repaint(act, 'cracks', [still], ([own]) => (_x, _y, i) => {
    const colour = own?.[i] ?? 0
    const [red, green] = [redOf(colour), greenOf(colour)]
    return red > 110 && red > green * 1.45 ? packed(255, green + 40, 40) : 0
  })
}

// It crouches; dug in, its blades end where they go into the floor
function bodyDown(act: Act, picture: number, isDug: boolean) {
  const { direction } = act.boss
  const still = stillOf('monolith', 'die', direction, picture)
  const { blades, more } = dugAt(direction, picture === SPREAD ? SPREAD : IN)
  const cuts = isDug ? [...blades, ...(more ? [more] : [])] : []
  const isCut = (x: number, y: number) =>
    cuts.some((cut) => cut.wide && y > cut.y && Math.abs(x - cut.x) <= cut.wide)
  return { still, isCut, name: `${isDug ? 'dug' : 'up'}-${picture}` }
}

function crouching(act: Act, picture: number, isDug: boolean): Picture {
  const { still, isCut, name } = bodyDown(act, picture, isDug)
  return repaint(
    act,
    name,
    [still],
    ([own]) =>
      (x, y, i) =>
        isCut(x, y) ? 0 : (own?.[i] ?? 0)
  )
}

// The light that the fire down there, that way from it, throws on its crouching body
function litFrom(act: Act, picture: number, isDug: boolean, way: Point): Picture {
  const { boss } = act
  const { still, isCut, name } = bodyDown(act, picture, isDug)
  const fire = toScreen(along(ORIGIN, way, 1.7 / boss.scale))
  const low = lowOf(boss.direction, picture)
  const key = `${name}-lit-${Math.round(way.x * 9)}-${Math.round(way.y * 9)}`
  return repaint(act, key, [still], ([own]) => {
    const colourAt = (x: number, y: number, i: number) => (isCut(x, y) ? 0 : (own?.[i] ?? 0))
    const lightOf = (colour: number) => redOf(colour) + greenOf(colour) + blueOf(colour)
    return (x, y, i) => {
      const colour = colourAt(x, y, i)
      if (!colour) return 0
      // Less when it stands between the fire and the eye
      const far = Math.hypot(x - fire.x, 1.3 * (y - fire.y + low)) / 85
      const near = (fire.y < 0 ? 0.8 : 1) - far
      const isLedge = lightOf(colour) - lightOf(colourAt(x, y + 8, i + 8 * SHEET.w)) > 70
      if (near < (isLedge ? 0.1 : 0.4)) return 0
      const [red, green, blue] = [redOf(colour) + 8, greenOf(colour) + 8, blueOf(colour) + 8]
      if (!isLedge) return packed(red * 1.12, green * 0.78, blue * 0.6)
      if (near > 0.55) return packed(red * 2.3, green * 1.2, blue * 0.5)
      return packed(red * 1.7, green * 0.85, blue * 0.42)
    }
  })
}

// The golem itself as it does that, in place of its own picture, and over it what glows on it
export class Crouched {
  private readonly body: Thing
  private readonly light: Thing

  constructor(private readonly act: Act) {
    const { boss } = act
    this.body = act.putDouble(boss, { body: boss.monster, shadow: boss.shadow })
    this.light = act.putDouble(boss, { isLit: false, z: 0.2, alpha: 0 })
    boss.isVisible = false
  }

  // All that it will show once it no longer turns, the soonest first
  picturesFor(way: Point): Picture[] {
    const { act } = this
    const both = (picture: number, isDug: boolean) => [
      crouching(act, picture, isDug),
      litFrom(act, picture, isDug, way),
    ]
    return [
      ...both(IN, true),
      ...both(SPREAD, true),
      ...[3, 2, 1, 0].flatMap((n) => both(n, false)),
    ]
  }

  // It crouches, holds both scythes up while it turns with him, then throws itself down on them
  rear(time: number) {
    const { act, body, light } = this
    const { boss } = act
    const isDown = time > REARS - 0.08
    const falling = boss.direction > 2 ? 5 : 2
    const rising = Math.min(HELD, 2 + Math.floor((time - 0.16) / 0.13))
    const picture = isDown ? falling : rising
    const isUp = time >= 0.16 && time <= REARS - 0.04
    const isHeld = isUp && picture === HELD
    const ahead = isDown ? 0.3 : -0.15 * clamp((time - 0.1) / 0.3, 0, 1)
    const lean = toScreen(along(ORIGIN, wayOf(boss.direction), ahead))
    const bob = 3 * clamp(1 - Math.abs(time - 0.09) / 0.09, 0, 1)
    const at = {
      aside: Math.round(lean.x) + (isHeld ? act.tremor(0.8) : 0),
      height: Math.round(-lean.y - bob),
    }
    const art = isUp ? bothArms(act, picture) : crouching(act, 1, false)
    Object.assign(body, at, { art })
    const alpha = isHeld ? clamp((time - 0.42) / 0.25, 0, 1) : 0
    Object.assign(light, at, { art: isHeld ? firyCracks(act) : art, alpha })
  }

  // Down with it so far, in the light of the fire that way; haul: pixels by which it throws itself back, its blades fast in the floor
  crouch(way: Point, picture: number, bright: number, isDug: boolean, haul: number) {
    const { act, body, light } = this
    const { boss } = act
    const ahead = towards(ORIGIN, toScreen(way))
    const lift = -lowOf(boss.direction, picture) * boss.scale
    const at = { aside: Math.round(-ahead.x * haul), height: Math.round(ahead.y * haul + lift) }
    Object.assign(body, at, { art: crouching(act, picture, isDug) })
    Object.assign(light, at, { art: litFrom(act, picture, isDug, way), alpha: bright })
    // Killed now, it falls on from there
    boss.lift = lift
    boss.poseAt('die', picture)
  }

  // As it is now, or with its blades still up, it is seen for a moment after it has moved on
  leaveGhost(alpha: number, seconds: number, isUp = false) {
    const { act, body } = this
    const { aside, height, art } = body
    const looks = { art: isUp ? bothArms(act, HELD) : art, aside, height, z: -0.2 }
    act.leaveGhost(act.boss, alpha, seconds, looks)
  }

  remove() {
    this.body.remove()
    this.light.remove()
  }
}

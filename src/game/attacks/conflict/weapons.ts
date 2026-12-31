import { STEEL } from '../../art/palette'
import { boxAlong } from '../../art/pictures'
import {
  cellsTo,
  clamp,
  depthTo,
  mix,
  pixelsTo,
  placeRound,
  type Place,
  type Side,
} from '../../iso'
import type { Act } from '../../rules/act'
import { beside, hang, sideNear } from '../trails'

export interface Weapon {
  name: string
  // To his right, or to his left below zero
  side: Side
  // The pictures of his attack that raise it, and those of its blow
  raised: readonly [from: number, to: number]
  strike: readonly [from: number, to: number]
  // Where he holds it raised, where it ends then and after the blow, measured on his sheet
  hand: Place
  tip: Place
  end: Place
  // Pixels its sweep is wide, and those it starts higher where he brings it down from a leap
  wide: number
  falls: number
  // Whether it goes round him and not down from above
  isRound: boolean
}

const HEIGHT_OF_SHOULDER = 45
// How much of a weapon's way is seen in each picture of its sweep, for how long each, and how opaque
const SEEN_FROM = 0.35
const SWEEPS = [
  { from: SEEN_FROM, to: 0.8, alpha: 1 },
  { from: 0.48, to: 1, alpha: 1 },
  { from: 0.66, to: 1, alpha: 0.9 },
  { from: 0.85, to: 1, alpha: 0.6 },
]
const SWEEP_TIME = 0.04
// From the outside in, each over the one before: how opaque, and its share of the width
const TONES = [
  { colour: STEEL[0], alpha: 0.45, share: 1 },
  { colour: STEEL[1], alpha: 0.65, share: 0.6 },
  { colour: STEEL[2], alpha: 0.85, share: 0.28 },
  { colour: STEEL[3], alpha: 1, share: 0 },
]

const HELD = { wide: 16, falls: 0, isRound: true }
export const SWORD: Weapon = {
  ...HELD,
  name: 'sword',
  side: 1,
  raised: [0, 3],
  strike: [4, 5],
  hand: [-1.06, 0.94, 35],
  tip: [-1.56, 1.14, 64],
  end: [2.2, 0.5, 20],
}
export const AXE: Weapon = {
  ...HELD,
  name: 'axe',
  side: -1,
  raised: [4, 5],
  strike: [8, 10],
  hand: [-0.66, -1.03, 39],
  tip: [-0.48, -2.1, 54],
  end: [1.75, 1.05, 16],
}
export const otherThan = (weapon: Weapon) => (weapon === SWORD ? AXE : SWORD)
// The axe over his head and down with all his weight
export const CHOP: Weapon = { ...AXE, name: 'chop', wide: 22, isRound: false }

// A cut goes low on our side of him and high beyond him, or some would be seen edge-on, as a line; so many pixels
function sagOf({ side, isRound }: Weapon, direction: number) {
  const middle = cellsTo(direction, [1.5, 2.4 * side])
  return isRound ? 24 * clamp((middle.x + middle.y) / 1.2, -1, 1) : 0
}

// Where the end of a weapon is on its way, from 0 to 1: round his shoulders, and it falls late
function endAt({ tip, end, falls }: Weapon, sag: number, share: number): Place {
  const bulge = Math.sin(Math.PI * share)
  const angle = mix(Math.atan2(tip[1], tip[0]), Math.atan2(end[1], end[0]), share)
  const away = mix(Math.hypot(tip[0], tip[1]), Math.hypot(end[0], end[1]), share) + 0.3 * bulge
  const up = mix(tip[2] + falls, end[2], share ** 1.8) - sag * bulge
  return placeRound(angle, away, up)
}

// What the blade swept: as wide as the blade where it is now, a point where it came from, and white along its edge
function sweepOf(act: Act, weapon: Weapon, direction: number) {
  const sag = sagOf(weapon, direction)
  const at = (share: number) => pixelsTo(direction, endAt(weapon, sag, share))
  const box = boxAlong((share) => at(mix(SEEN_FROM, 1, share)), weapon.wide + 2)
  const looks = SWEEPS.map(({ from, to, ...look }, step) => ({
    ...look,
    art: act.pictureIn(`${weapon.name}-${direction}-${step}`, box, (_, pen) => {
      const inward = sideNear(at, (from + to) / 2, { x: 0, y: -HEIGHT_OF_SHOULDER })
      for (const { colour, alpha, share } of TONES) {
        Object.assign(pen, { fillStyle: colour, globalAlpha: alpha })
        for (let way = from; way <= to; way += 0.004) {
          const wide = weapon.wide * share * ((way - from) / (to - from)) ** 1.2
          for (let deep = 0; deep <= wide; deep++) {
            const { x, y } = beside(at, way, deep * inward)
            const spot = [Math.round(x), Math.round(y), 2, 2] as const
            pen.clearRect(...spot)
            pen.fillRect(...spot)
          }
        }
      }
    }),
  }))
  // From a leap it is down at once
  return { box, looks: looks.slice(weapon.falls ? 1 : 0) }
}
export const sweepPictures = (act: Act, weapon: Weapon, direction: number) =>
  sweepOf(act, weapon, direction).looks.map(({ art }) => art)

// The air behind a weapon, there with him: a low one passes in front of the hero, any other behind him, or it would hide him
export function sweep(act: Act, weapon: Weapon) {
  const { boss, hero } = act
  const { box, looks } = sweepOf(act, weapon, boss.direction)
  const z = depthTo(boss, hero) + (sagOf(weapon, boss.direction) > 0 ? 5 : -0.5)
  hang(act, box, (age) => looks[Math.floor(age / SWEEP_TIME)], { z })
}

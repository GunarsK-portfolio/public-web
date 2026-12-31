import { sparks } from '../../art/bursts'
import { boxAround } from '../../art/pictures'
import { INK } from '../../art/palette'
import { cornerOf } from '../../art/px'
import {
  along,
  asideOf,
  cellsTo,
  distance,
  mix,
  partWay,
  pixelsTo,
  placeRound,
  pointOf,
  stepAt,
  towards,
  type Place,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import { seenAt } from '../../rules/actor'
import type { Thing } from '../../rules/things'
import { groundGrit, groundKey, GROUNDS, strew, type Ground } from '../debris'
import { hang } from '../trails'

// The fire on the point of its spear, and what that does to the air and to the stone

// Its spear in a picture in which the point burns
interface Burning {
  name: string
  hand: Place
  tip: Place
}
export const LEVELLED: Burning = {
  name: 'levelled',
  hand: placeRound(1.57, 0.41, 41),
  tip: placeRound(0.14, 2.97, 41),
}
export const RAISED: Burning = {
  name: 'raised',
  hand: placeRound(1.05, 0.36, 55),
  tip: placeRound(0.21, 1.3, 89),
}
export const [EMBER, FLAME, PALE, WHITE] = ['#d98a2b', '#ffce5e', '#ffe9a8', '#ffffff'] as const
// Seconds for each picture of the fire, and pixels of the spear that burn
const BURNS = 0.04
const BLADE = 20
// The light of its blows lies over both of them, so that it is seen through its wings
export const OVER = 30
// The light in the cracks as it cools, and the seconds of each
const COOLING = [WHITE, '#ffb648', '#c8541e', '#5c2016']
const COOLS = 0.15
// The air a thrust parts: seconds until it goes thin, and for each picture from then on
const PARTED = { full: 0.09, thins: 0.045 }

// Light runs up the spear in the first two pictures, and in the three after them its blade burns
function fireOn(act: Act, direction: number, { name, ...burning }: Burning) {
  const [hand, tip] = [pixelsTo(direction, burning.hand), pixelsTo(direction, burning.tip)]
  const box = boxAround([hand, tip], 14)
  const long = distance(hand, tip)
  const [root, steep] = [Math.max(0.1, 1 - BLADE / long), Math.abs(tip.y - hand.y) / long]
  const at = (share: number) => {
    const { x, y } = partWay(hand, tip, share)
    return [Math.round(x), Math.round(y)] as const
  }
  const pictures = [0, 1, 2, 3, 4].map((step) =>
    act.pictureIn(`fire-${name}-${direction}-${step}`, box, (px) => {
      if (step < 2) {
        const end = 0.75 + step * 0.2
        px.line(...at(end - 0.25), ...at(end), PALE, 2).line(...at(end - 0.15), ...at(end), WHITE)
        return
      }
      // Its tongues run back from the point, and lick to the sides where it stands upright
      for (const [share, colour] of [
        [1, EMBER],
        [0.6, FLAME],
        [0.25, PALE],
      ] as const)
        for (let i = 0; i <= 14; i++) {
          const [x, y] = at(mix(root, 1, i / 14))
          const body = Math.min(1, (i + 2) / 5, (17 - i) / 7)
          const tongue = Math.sin(i * 1.2 + step * 2.1)
          const high = share * body * (3.6 + 4.5 * Math.max(0, tongue))
          const middle = x + 0.5 + Math.round(steep * 1.3 * tongue)
          const wide = 0.55 + (0.35 + 1.15 * share) * body
          px.ellipse(middle, y + 1 - high / 2, wide, 0.9 + high / 2, colour)
        }
      px.line(...at(root), ...at(1), WHITE)
    })
  )
  return { pictures, box }
}

// The air a thrust parts: a long blade of light down the spear and out beyond its point. Gives what shows it
export function partAir(act: Act, line: number) {
  const at = (far: number) => pixelsTo(line, [far, 0, 33])
  const box = boxAround([at(0.6), at(3.6)], 6)
  const pictures = [0, 1, 2].map((step) =>
    act.pictureIn(`parted-${line}-${step}`, box, (px) => {
      const [tail, belly, tip] = [at(0.62 + step * 0.71), at(2.32 + step * 0.27), at(3.57)]
      const aside = asideOf(towards(tail, tip))
      for (const [full, colour] of [
        [4.1, EMBER],
        [3, FLAME],
        [1.6, WHITE],
      ] as const) {
        const wide = full * (1 - step * 0.35)
        const corners = [tail, along(belly, aside, wide), tip, along(belly, aside, -wide)]
        px.polygon(corners.map(cornerOf), colour)
      }
      px.line(belly.x, belly.y, tip.x, tip.y, WHITE)
    })
  )
  act.prepare(...pictures)
  const partedAt = (age: number) => {
    const art = pictures[Math.max(0, Math.floor((age - PARTED.full) / PARTED.thins) + 1)]
    return art && { art }
  }
  return () => hang(act, box, partedAt, { layer: 'shot', z: OVER })
}

// Full of the light that went into the floor, or dark with a rim of what the floor is of
const crackPicture = (act: Act, ground?: Ground) =>
  act.floorPicture(ground ? `crack-${ground}` : 'heat', 2.5, (pen) => {
    const layers = [
      { colour: ground ? GROUNDS[ground][3] : EMBER, at: ground ? 1.3 : 1.27 },
      { colour: ground ? INK : PALE, at: 1.25 },
    ]
    for (const { colour, at } of layers) {
      pen.fillStyle = colour
      for (let i = 0; i < 280; i++) {
        const [ray, share] = [i % 7, i / 280]
        const angle = ray * 0.9 + (ray % 3) * 0.2 + Math.sin(share * 12 + ray * 6) * 0.12
        const far = share * (0.7 + ((ray * 5) % 4) * 0.16)
        const { x, y } = along({ x: at, y: at }, stepAt(angle), far)
        pen.fillRect(x, y, 0.2 - 0.17 * share, 0.2 - 0.17 * share)
      }
    }
  })

// As it stays there, and the light in it at first
export const crackPictures = (act: Act, point: Point) =>
  [crackPicture(act, groundKey(act, point)), crackPicture(act)] as const

// The one sign of every blow: from here on it does not change its mind. Burns until it is put out
export function kindle(act: Act, burning: Burning) {
  const { boss } = act
  const { direction } = boss
  const { pictures, box } = fireOn(act, direction, burning)
  act.prepare(...pictures)
  const [out, tip] = [cellsTo(direction, burning.tip), pixelsTo(direction, burning.tip)]
  const lamp = act.lamp({ ...along(boss, out, boss.scale), radius: 3, power: 0.8 })
  const stepAfter = (age: number) => Math.floor(age / BURNS)
  const burn = (age: number) => {
    const step = stepAfter(age)
    const art = pictures[step < 2 ? step : 2 + (step % 3)]
    return art && { art }
  }
  const shine = (thing: Thing) => {
    const step = stepAfter(thing.age)
    const { x, y } = seenAt(boss, tip)
    const alpha = step < 2 ? 0.3 : 0.6 + 0.1 * (step % 3)
    Object.assign(thing, { ...pointOf(boss), aside: x, height: -y, alpha })
    Object.assign(lamp, along(boss, out, boss.scale))
  }
  const looks = { layer: 'shot', isLit: false, holder: boss.monster } as const
  const fire = hang(act, box, burn, { ...looks, z: 1 })
  const light = act.glow('glowGold', { ...looks, z: 2, alpha: 0, each: shine })
  act.show.play('tink')
  return () => {
    fire.remove()
    light.remove()
    act.putOut(lamp)
  }
}

// Out of the stone all round the point
export function breakStone(act: Act, point: Point) {
  const { show } = act
  show.play('boom')
  show.shake(0.2, 2.5)
  show.flare(point, 3.5, 0.8, 0.25)
  for (let ray = 0; ray < 7; ray++) {
    const from = along(point, stepAt(ray * 0.9), 0.35)
    strew(act, groundGrit(act, 3, [40, 140], 85, point), from, 3)
    strew(act, sparks(3, [40, 130], 50), from, 6)
  }
  const looks = { ...pointOf(point), isMirrored: Math.random() < 0.5 }
  const [cold, hot] = crackPictures(act, point)
  act.lay(cold, { ...looks, life: 2.4, fade: 0.9 })
  act.lay(hot, {
    ...looks,
    isBright: true,
    life: COOLING.length * COOLS,
    each: (heat) => void (heat.tint = COOLING[Math.floor(heat.age / COOLS)]),
  })
}

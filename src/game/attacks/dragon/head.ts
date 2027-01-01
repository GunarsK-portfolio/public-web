import { grit, type Recipe } from '../../art/bursts'
import type { Jet } from '../../art/flames'
import { mouthOf } from '../../art/sheets'
import { along, pixelsTo, stepIn, type Point } from '../../iso'
import type { Act, Script } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import { hang } from '../trails'

// What of a dragon's head its attacks share

// Its jaws in each picture of a bite and of a roar: cells ahead of the middle of its body, and pixels up
const JAWS = {
  bite: [
    [3, 38],
    [2.95, 42],
    [2.8, 49],
    [2.65, 55],
    [2.8, 46],
    [3.1, 26],
    [3.1, 18],
    [3.1, 21],
    [3.05, 28],
    [3, 34],
  ],
  roar: [
    [2.8, 37],
    [2.75, 30],
    [2.75, 33],
    [1.85, 80],
    [1.3, 93],
    [1.3, 93],
    [1.55, 86],
    [2.75, 31],
  ],
} satisfies Record<string, [ahead: number, up: number][]>

// The shares of a roar in which it crouches, stands with its head up, and comes down
const ROAR = { crouches: 0.3, stands: 0.52, lands: 0.18 }

// Where they are in that picture, in pixels from its feet
export function jawsAt({ direction }: Actor, animation: keyof typeof JAWS, picture: number) {
  const [ahead, up] = JAWS[animation][picture] ?? [0, 0]
  return pixelsTo(direction, [ahead, 0, up])
}

// Where its mouth is in that picture of its breath, or between two, and the way it points
export function mouthAt(boss: Actor, picture: number): Jet {
  const mouth = mouthOf('dragon', boss.direction, picture)
  return { ...mouth, ...along(boss, mouth, 1) }
}

// Bits of its fire
export const baneSparks = (...bits: Parameters<typeof grit>): Recipe => ({
  ...grit(...bits),
  size: [2, 0],
  glows: true,
})

// Placed by its middle
const SPOT = { w: 1, h: 1, x: 0.5, y: 0.5 }
// The light of the fire in its throat; place: in pixels from its feet, at that age
export const kindle = (act: Act, place: (age: number) => Point & { scale: number }) =>
  hang(
    act,
    SPOT,
    (age) => {
      const { x, y, scale } = place(age)
      return { aside: x, height: act.boss.lift - y, scale: scale * (1 + act.sway(0.12, 47)) }
    },
    { art: 'glowGreen', glows: true, layer: 'spark' }
  )

// It crouches, then throws its head up and roars, that the floor shakes
export function* roar(act: Act, seconds: number): Script {
  const { boss, hero, show } = act
  const { crouches, stands, lands } = ROAR
  boss.face(hero)
  let picture = 0
  const pose = (next: number) => {
    picture = next
    boss.poseAt('roar', picture)
  }
  const light = kindle(act, (age) => ({
    ...jawsAt(boss, 'roar', picture),
    scale: Math.min(0.7, 0.1 + (0.8 * age) / seconds),
  }))
  yield* act.phase(crouches * seconds, (share) => pose(stepIn(share, 3)))
  show.play('roar')
  show.shake(stands * seconds, 2)
  yield* act.phase(stands * seconds, (share) => {
    pose(3 + stepIn(share, 4))
    boss.aside = act.tremor()
  })
  light.remove()
  boss.aside = 0
  yield* act.phase(lands * seconds, () => pose(7))
}

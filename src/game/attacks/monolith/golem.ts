import { within, type Span } from '../../art/bursts'
import { boxAround, originIn, type Picture, type Still } from '../../art/pictures'
import { cornerOf, fill, pixelsOf } from '../../art/px'
import { aroundOf, MONSTER_SHEETS } from '../../art/sheets'
import { pixelsTo, type Place, type Point, type Side } from '../../iso'
import type { Act } from '../../rules/act'
import { strip } from '../trails'

// What the golem's attacks share: its sheet and what is painted from it, and the arms that end in blades as that shows them

export const SHEET = aroundOf(MONSTER_SHEETS.monolith)

// Its right one and its left one, by the animation in which each strikes, and how many pictures that has
export type Arm = 'attack' | 'attack2'
export const PICTURES = 11

// Where the tip of the blade is, by the number of the picture; to the side of that arm, not to its right
export const TIPS = {
  attack: {
    1: [1.9, 2.7, 33],
    4: [-0.4, 2.1, 122],
    5: [3, 0.6, 76],
    6: [1.5, -2, 28],
    8: [1.2, -0.7, 4],
  },
  attack2: {
    1: [1.7, 3.5, 34],
    4: [-1, 1.9, 131],
    5: [3.2, 1.1, 87],
    6: [2.1, -1.9, 21],
    8: [1.2, -0.7, 4],
  },
} as const satisfies Record<Arm, Record<number, Place>>

// By chance between two in each step, and for who wants less motion in their middle
export const flicker = ({ show }: Act, [least, most]: Span) =>
  show.isStill ? (least + most) / 2 : within([least, most])

export const signOf = (arm: Arm): Side => (arm === 'attack' ? 1 : -1)
export const otherOf = (arm: Arm): Arm => (arm === 'attack' ? 'attack2' : 'attack')

// The other monsters, but for those in the hands of a script: they keep off its fire as he does
export const helpersOf = ({ fight }: Act) =>
  fight.monsters.filter(({ isAlive, actor }) => isAlive && !actor)

// Cells a second at which one who got into its fire is taken out of that
export const LEAVES = 9

// Such a place in pixels from its feet when it faces that way
export const tipAt = (direction: number, arm: Arm, [ahead, aside, up]: Place) =>
  pixelsTo(direction, [ahead, aside * signOf(arm), up])

// One pixel of it, to the right of its feet and down
type Look = (x: number, y: number, i: number) => number
// Its picture worked out anew from some of its sheet
export function repaint(
  act: Act,
  name: string,
  stills: readonly Still[],
  lookOn: (layers: readonly Uint32Array[]) => Look
): Picture {
  const { w, h, x: footX, y: footY } = SHEET
  return act.picture(`${name}-${act.boss.direction}`, w, h, (_, pen, copy) => {
    const look = lookOn(stills.map((still) => pixelsOf(copy(still), 0, 0, w, h)))
    fill(pen, w, h, (x, y, i) => look(x - footX, y - footY, i))
  })
}

// A strip of the air behind a blade, by places along both its edges in pixels from its feet
interface Strip {
  colour: string
  places: readonly (readonly [Point, Point])[]
}
// Some of them, the last on top, on a picture no larger than they are
export function airPicture(act: Act, key: string, strips: readonly Strip[]) {
  const box = boxAround(
    strips.flatMap(({ places }) => places.flat()),
    1
  )
  const art = act.pictureIn(key, box, (px) => {
    for (const { colour, places } of strips) {
      const corners = places.map(([one, other]) => [cornerOf(one), cornerOf(other)] as const)
      strip(px, corners, colour)
    }
  })
  return { art, origin: originIn(box) }
}

import { aroundOf, MONSTER_SHEETS, stillOf } from '../../art/sheets'
import type { Point, Side } from '../../iso'
import type { Act } from '../../rules/act'
import type { Actor } from '../../rules/actor'

// What the attacks of the two knights share

export const SHEET = aroundOf(MONSTER_SHEETS.opinion)
// The blow with the axe is seen best with him facing left; to the right he is mirrored
const AXE_FACES = 7

export const across = (side: Side): Side => (side > 0 ? -1 : 1)

// The pictures of the axe: beside him, raised, coming down, in the floor and drawn out of it
export const AXE = { low: 1, raised: 2, falls: 3, down: 4, drawn: 6 }
export const axeStill = (picture: number) => stillOf('opinion', 'attack', AXE_FACES, picture)
export function wield(body: Actor, side: Side, picture: number) {
  Object.assign(body, { direction: AXE_FACES, sx: -side })
  body.poseAt('attack', picture)
}

// Both of them, or the one who is left; within: cells from the hero up to which the other takes part
export const knightsOf = (act: Act, within?: number) =>
  [act.boss, act.takePartner(within)].filter((one) => one !== undefined)

// Whether something would hide one who stands there; offs: cells towards the eye
export const isHidden = (act: Act, { x, y }: Point, offs: readonly number[]) =>
  offs.some((off) => act.isBlocked({ x: x + off, y: y + off }))

// Of one who runs or strikes, blue and behind him
export const afterImage = (act: Act, body: Actor) =>
  act.leaveGhost(body, 0.45, 0.18, { fill: '#4a5c7a', fade: 0.16, z: -1 })

import { distance, nearest, toScreen, type Point } from '../iso'
import type { Fight } from '../rules/fight'
import type { Pointable } from '../rules/report'
import type { LevelView } from './level'
import type { Box } from './textures'

// Pixels around a drawing that still count, so a finger finds it
const SLACK = 4

const isIn = ({ x, y }: Point, { left, right, top, bottom }: Box) =>
  x > left - SLACK && x < right + SLACK && y > top - SLACK && y < bottom + SLACK

const middleOf = ({ left, right, top, bottom }: Box): Point => ({
  x: (left + right) / 2,
  y: (top + bottom) / 2,
})

// What lies on the floor is drawn smaller than a finger or a mouse finds
const DROP_BOX = [16, 16] as const

function boxOn(feet: Point, [width, height]: readonly [number, number], lift = 0): Box {
  const { x, y } = toScreen(feet)
  return { left: x - width / 2, right: x + width / 2, top: y - lift - height, bottom: y - lift }
}

interface Boxed<Thing> {
  thing: Thing
  box: Box
}

// The one whose box holds the point, of several the one with the nearest middle
const pick = <Thing>(point: Point, those: Boxed<Thing>[]): Thing | undefined =>
  nearest(
    those.filter(({ box }) => isIn(point, box)),
    ({ box }) => distance(point, middleOf(box))
  )?.thing

// What is under a point of the level's picture: a monster before all else
export class Hover {
  constructor(
    private readonly view: LevelView,
    private readonly explored: Uint8Array,
    private readonly fight: Fight
  ) {}

  at(point: Point): Pointable | undefined {
    const { fight } = this
    const monsters = fight.seen.map((monster) => ({
      thing: monster,
      box: boxOn(monster, monster.box, monster.lift),
    }))
    const monster = pick(point, monsters)
    if (monster) return monster

    const objects = this.view.readable
      .filter(({ object, cell }) => this.explored[cell] && fight.canUse(object))
      .map(({ object, ...box }) => ({ thing: object, box }))
    const drops = fight.loot.drops
      .filter(fight.isSeen)
      .map((drop) => ({ thing: drop, box: boxOn(drop, DROP_BOX) }))
    return pick<Pointable>(point, [...objects, ...drops])
  }
}

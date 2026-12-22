import { distance, nearest, type Point } from '../iso'
import { isUsable, type LevelObject } from '../world/level'
import type { LevelView } from './level'

// Pixels around a drawing that still count, so a finger finds it
const SLACK = 4

// Which object is under a point of the level's picture
export class Hover {
  constructor(
    private readonly view: LevelView,
    private readonly explored: Uint8Array
  ) {}

  at(point: Point): LevelObject | undefined {
    const { x, y } = point
    const under = this.view.readable.filter(
      ({ object, cell, left, right, top, bottom }) =>
        isUsable(object) &&
        this.explored[cell] &&
        x > left - SLACK &&
        x < right + SLACK &&
        y > top - SLACK &&
        y < bottom + SLACK
    )
    return nearest(under, ({ left, right, top, bottom }) =>
      distance(point, { x: (left + right) / 2, y: (top + bottom) / 2 })
    )?.object
  }
}

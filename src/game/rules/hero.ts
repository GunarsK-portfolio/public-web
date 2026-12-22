import { cellOf, centreOf, directionOf, distance, nearest, type Point } from '../iso'
import { canStand, canStep, findPath, type Walk } from '../world/grid'

const RADIUS = 0.28
// Cells a second
const SPEED = 3.1
// How far from a click on a wall the hero looks for floor
const NEAR = 2

// Where the hero stands and walks, in cells
export class Hero {
  x: number
  y: number
  direction = 1
  isWalking = false
  // How far through one walk cycle the feet are, from 0 to 1
  gait = 0
  private path: Point[] = []

  constructor(
    start: Point,
    private readonly walk: Walk,
    // Cells the feet cover in one walk cycle
    public stride: number
  ) {
    this.x = start.x
    this.y = start.y
  }

  get cell(): Point {
    return cellOf(this)
  }

  // Whether his next picture differs from the last by more than a breath
  get isOnTheMove() {
    return this.isWalking || this.path.length > 0
  }

  face(point: Point) {
    this.direction = directionOf(point.x - this.x, point.y - this.y)
  }

  stop() {
    this.path = []
  }

  goTo(point: Point) {
    const cell = this.nearestFloor(point)
    const path = cell && findPath(this.walk, this.cell, cell)
    if (!path) return
    // Already in the cell he goes to its middle, within reach of what stands beside it
    this.path = (path.length ? path : [cell]).map(centreOf)
    if (canStand(this.walk, point, RADIUS)) this.path.splice(-1, 1, point)
  }

  // steer: the way the keys point, over the path
  update(dt: number, steer: Point | null) {
    if (steer) this.stop()
    const way = steer ?? this.wayAlongPath()
    this.isWalking = false
    if (!way) return
    const length = Math.hypot(way.x, way.y)
    const reach = Math.min(SPEED * dt, steer ? Infinity : length)
    this.direction = directionOf(way.x, way.y)
    const moved = this.move((way.x / length) * reach, (way.y / length) * reach)
    // Straight against a wall he stands; a picture that covers no time, as after a resize, stops nothing
    this.isWalking = moved >= reach / 100
    this.gait = (this.gait + moved / this.stride) % 1
    if (!this.isWalking) this.stop()
  }

  private nearestFloor(point: Point): Point | undefined {
    const wanted = cellOf(point)
    if (this.walk(wanted.x, wanted.y)) return wanted
    const cells: Point[] = []
    for (let dy = -NEAR; dy <= NEAR; dy++)
      for (let dx = -NEAR; dx <= NEAR; dx++)
        if (this.walk(wanted.x + dx, wanted.y + dy))
          cells.push({ x: wanted.x + dx, y: wanted.y + dy })
    // Of two as near, the one on the hero's side
    return nearest(
      cells,
      (cell) => distance(centreOf(cell), point) + distance(centreOf(cell), this) / 100
    )
  }

  private wayAlongPath(): Point | null {
    for (let next = this.path[0]; next; next = this.path[0]) {
      const isLast = this.path.length === 1
      if (distance(this, next) > (isLast ? 0.02 : 0.35))
        return { x: next.x - this.x, y: next.y - this.y }
      this.path.shift()
    }
    return null
  }

  // One axis at a time, so a wall is slid along
  private move(dx: number, dy: number) {
    const before = { x: this.x, y: this.y }
    if (canStep(this.walk, this, { x: this.x + dx, y: this.y }, RADIUS)) this.x += dx
    if (canStep(this.walk, this, { x: this.x, y: this.y + dy }, RADIUS)) this.y += dy
    return distance(before, this)
  }
}

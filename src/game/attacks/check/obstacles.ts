import {
  along,
  angleOf,
  cellsAround,
  centreOf,
  clamp,
  distance,
  EIGHTH,
  mix,
  pixelsFrom,
  stepAt,
  towards,
  TURN,
  turnTo,
  type Point,
} from '../../iso'
import { EASES, type Act } from '../../rules/act'
import { canStand, wayFrom } from '../../world/grid'
import { cellsOf, hasHighWall, type PropKind } from '../../world/level'

// What stands round him, which the iron on its chain flies over

// These shelter a man, and the iron goes high over them
const TALL: readonly PropKind[] = ['pillar', 'armor', 'bannerpole', 'lamp', 'tree', 'deadtree']
// Cells between two looks along a way, how much room the iron needs past its place, and how near one stands in the way
const LOOK = 0.1
const SPARE = 0.5
const BESIDE = 0.45
// The least the iron is out, in cells, unless a wall is nearer
const LEAST = 1.2
// Pixels above the floor it flies at, and those it is higher straight up the screen, where it would be hidden behind him
const FLIES = { low: 9, behind: 36 }
// Pixels above the floor it goes over what is low, and over what is tall from near and far
const OVER = { low: 36, tall: [58, 76] } as const

export interface Stand extends Point {
  isTall: boolean
}

export class Obstacles {
  private readonly stands: Stand[]

  constructor(
    private readonly act: Act,
    private readonly from: Point
  ) {
    const { props } = act
    this.stands = cellsOf(act.room)
      .map(centreOf)
      .filter((at) => act.isBlocked(at))
      .flatMap((at) => {
        const kind = props.find((prop) => distance(prop, at) < LOOK)?.kind
        const isTall = kind !== undefined && TALL.includes(kind)
        // What leans on a wall is a part of that
        const isFree =
          act.isFloor({ x: at.x - 1, y: at.y }) && act.isFloor({ x: at.x, y: at.y - 1 })
        return (kind && !isTall) || isFree ? [{ ...at, isTall }] : []
      })
  }

  // How many cells the iron gets out that way before a wall
  wayOut(angle: number, most: number) {
    const { act, from } = this
    const way = stepAt(angle)
    const near = wayFrom(act.fight.overhead, from, way, LEAST + SPARE, 0)
    let far = Math.min(near.far, LEAST)
    if (!near.isStopped)
      while (far < most && this.isFree(along(from, way, far + SPARE))) far += LOOK
    return Math.min(far, most)
  }

  // Whether a wall or a pillar is between him and one who stands there
  shelters(at: Point) {
    const { act, from, stands } = this
    const way = towards(from, at)
    const count = Math.ceil(distance(from, at) / LOOK)
    return Array.from({ length: count }, (_, i) => along(from, way, i * LOOK)).some(
      (place) =>
        !act.isFloor(place) ||
        stands.some((stand) => stand.isTall && distance(stand, place) < BESIDE)
    )
  }

  // How bad a place is for the iron, so many pixels wide: out of his sight, off the floor, near a wall, or behind something as one looks at it
  faultsAt(at: Point, wide: number) {
    const { act, stands } = this
    const isLost = !act.isSeen(at)
    const isOut = !act.isInRoom(at)
    const isTight = !canStand(act.walk, at, 0.4)
    const isNarrow = !canStand(act.walk, at, 1.1)
    const isBehindWall = cellsAround(at, 4).some((cell) => {
      const { x, y } = pixelsFrom(at, centreOf(cell))
      return Math.abs(x) < wide && y > 0 && y < 60 && hasHighWall(act.level, cell)
    })
    const hidden = stands.map((stand) => {
      const { isTall } = stand
      const { x, y } = pixelsFrom(at, stand)
      const hides = Math.abs(x) < wide && y > (isTall ? -15 : 0) && y < (isTall ? 60 : 24)
      return hides ? (isTall ? 9 : 4) : 0
    })
    const faults = [isLost ? 40 : 0, isOut ? 9 : 0, isTight ? 9 : 0, isNarrow ? 3 : 0]
    return [...faults, isBehindWall ? 9 : 0, ...hidden].reduce((sum, fault) => sum + fault)
  }

  // Whether the chain and the iron at its end have no room that way
  isBlocked(angle: number, far: number) {
    const { act, from, stands } = this
    const placeAt = (share: number) => along(from, stepAt(angle), far * share)
    const isInWay = (stand: Stand) =>
      [0.35, 0.6, 0.85, 1].some(
        (share) => (stand.isTall || share === 1) && distance(stand, placeAt(share)) < 0.75
      )
    return !canStand(act.walk, placeAt(1), 0.7) || stands.some(isInWay)
  }

  // How many pixels up it flies there: it heaves over what stands in its way or in the way of its chain. ring: at each tall one it touches
  heightAt(angle: number, far: number, ring: (stand: Stand) => void) {
    const { from, stands } = this
    const least = FLIES.low + FLIES.behind * Math.max(0, -Math.cos(angle - EIGHTH)) ** 2
    const heights = stands.map((stand) => {
      const { isTall } = stand
      const away = distance(from, stand)
      if (away > far + 0.7 || (!isTall && away < far - 0.9)) return 0
      const off = Math.abs(turnTo(angle, angleOf(from, stand))) / TURN - 0.07 / away
      if (isTall && off < 0) ring(stand)
      const top = isTall ? clamp(40 + (14 * far) / away, ...OVER.tall) : OVER.low
      return mix(FLIES.low, top, EASES.inOut(clamp(1 - off / 0.1, 0, 1)))
    })
    return Math.max(least, ...heights)
  }

  private isFree(at: Point) {
    const { act, stands } = this
    if (!act.isFloor(at)) return false
    const isOn = ({ x, y }: Stand) => Math.abs(x - at.x) <= 0.5 && Math.abs(y - at.y) <= 0.5
    return act.isOpen(at) || stands.some(isOn)
  }
}

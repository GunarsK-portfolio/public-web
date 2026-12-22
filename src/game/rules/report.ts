import { cellOf, centreOf, distance, type Point } from '../iso'
import type { Run } from '../run'
import type { GameEvents, MapCell, MapView } from '../types'
import { indexAt, isUsable, type Level, type LevelObject } from '../world/level'
import { OBJECT_NAMES, ROOM_SUBJECTS, SUBJECTS } from '../world/names'
import { CLASSES } from './classes'

// Seconds between two pictures of the map
const MAP_EVERY = 0.2
// How near the seal, in cells, it says why it is closed
const AT_SEAL = 1.6

// By cell: what the hero has seen, what he sees now, and where the walls stand
interface Sight {
  explored: Uint8Array
  inSight: Uint8Array
  walls: ReadonlySet<number>
}

// Tells the page what its HUD shows, each thing only when it changes
export class Report {
  private vitals = ''
  private target: LevelObject | undefined
  private isAtSeal = false
  private map = ''
  private mapWait = 0

  constructor(
    private readonly on: Pick<GameEvents, 'hud' | 'target' | 'map' | 'card' | 'toast'>,
    private readonly level: Level,
    private readonly sight: Sight
  ) {}

  update(dt: number, run: Run, hero: Point, target: LevelObject | undefined) {
    this.tellVitals(run)
    this.tellTarget(target)
    this.tellRoom(run, hero)
    this.tellSeal(run, hero)
    this.tellMap(dt, run, hero)
  }

  tellShrine({ cls }: Run, isFilled: boolean) {
    const resource = CLASSES[cls].resourceName.toLowerCase()
    if (isFilled) this.on.toast('success', `Fresh coffee. Health and ${resource} restored.`)
    else this.on.toast('info', 'The pot is empty. It refills in a minute.')
  }

  private tellVitals(run: Run) {
    const health = Math.ceil(run.health)
    const resource = Math.floor(run.resource)
    const vitals = `${run.cls} ${health} ${resource}`
    if (vitals === this.vitals) return
    this.vitals = vitals
    const rules = CLASSES[run.cls]
    this.on.hud({ health, maxHealth: rules.health, resource, maxResource: rules.resource })
  }

  private tellTarget(target: LevelObject | undefined) {
    if (target === this.target) return
    this.target = target
    const title = target && OBJECT_NAMES[target.kind]
    const about = target?.content && SUBJECTS[target.content]
    this.on.target(title ? { title, about } : undefined)
  }

  private tellRoom({ roomsFound }: Run, hero: Point) {
    const { x, y } = cellOf(hero)
    const room = this.level.rooms[this.level.room[indexAt(this.level, x, y)] ?? -1]
    if (!room || roomsFound.has(room.index)) return
    roomsFound.add(room.index)
    if (room.name) this.on.card({ title: room.name, about: ROOM_SUBJECTS[room.role] })
  }

  private tellSeal({ cls, isSealOpen }: Run, hero: Point) {
    const isNear = this.level.seal.some((cell) => distance(centreOf(cell), hero) < AT_SEAL)
    if (isNear && !this.isAtSeal && !isSealOpen) {
      const name = CLASSES[cls].name.toLowerCase()
      this.on.toast('info', `The seal holds. It opens for a level 4 ${name}.`)
    }
    this.isAtSeal = isNear
  }

  // Nothing on it changes while he stands still and reads nothing
  private tellMap(dt: number, { objectsRead }: Run, hero: Point) {
    this.mapWait -= dt
    const map = `${hero.x} ${hero.y} ${objectsRead.size}`
    if (this.mapWait > 0 || map === this.map) return
    this.map = map
    this.mapWait = MAP_EVERY
    this.on.map(this.mapFor(hero, objectsRead))
  }

  private mapFor(hero: Point, objectsRead: ReadonlySet<LevelObject>): MapView {
    const { width, height, objects } = this.level
    const { explored } = this.sight
    return {
      width,
      height,
      cells: Array.from(explored, (isExplored, cell) => (isExplored ? this.cellAt(cell) : null)),
      hero: { x: hero.x, y: hero.y },
      marks: objects
        .filter((object) => isUsable(object) && explored[indexAt(this.level, object.x, object.y)])
        .map((object) => ({ ...centreOf(object), isRead: objectsRead.has(object) })),
    }
  }

  private cellAt(cell: number): MapCell {
    if (this.level.floor[cell] !== null) return this.sight.inSight[cell] ? 'lit' : 'floor'
    return this.sight.walls.has(cell) ? 'wall' : null
  }
}

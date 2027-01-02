import { centreOf, distance, pointOf, type Point } from '../iso'
import { aidOf, limitsOf, REFILL, type Run } from '../run'
import {
  BANNER_SECONDS,
  type GameEvents,
  type MapCell,
  type Target,
  type Titled,
  type Vitals,
} from '../types'
import { isBossKind } from '../world/bosses'
import {
  cellIndexAt,
  isUsable,
  keeperOf,
  WATER,
  type Level,
  type LevelObject,
} from '../world/level'
import { OBJECT_NAMES, ROOM_SUBJECTS, SUBJECTS } from '../world/names'
import { ABILITIES, abilitiesOf } from './abilities'
import { CLASSES } from './classes'
import type { Aim } from './fight'
import { hoardOf } from './lair'
import { SEAL_LEVEL } from './levels'
import { Drop, LOOT } from './loot'
import { Monster } from './monster'
import { MONSTERS } from './monsters'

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

// What a visitor can point at
export type Pointable = LevelObject | Monster | Drop
// Where it stands: an object knows only its cell
export const placeOf = (target: Pointable): Aim =>
  target instanceof Monster || target instanceof Drop ? target : centreOf(target)

function describe(target: Pointable | undefined): Target | undefined {
  if (target instanceof Drop) {
    const { kind } = target
    if (isBossKind(kind)) return { title: 'Painted miniature', about: MONSTERS[kind].name }
    const { name, base } = LOOT[kind]
    return { title: name, about: base }
  }
  if (target instanceof Monster) {
    const { name, rules, health, maxHealth, isFinal } = target
    return { title: name, about: rules.base, health, maxHealth, isFinal }
  }
  const title = target && OBJECT_NAMES[target.kind]
  const about = target?.content && SUBJECTS[target.content]
  return title ? { title, about } : undefined
}

// The hero's figures as the HUD shows them
export function vitalsOf(run: Run): Vitals {
  const { level, experience, potions, scrolls, second, rests, time } = run
  const limits = limitsOf(run)
  return {
    health: Math.ceil(run.health),
    maxHealth: limits.health,
    resource: Math.floor(run.resource),
    maxResource: limits.resource,
    level,
    experience,
    potions,
    scrolls,
    aid: aidOf(run),
    second,
    rests: Object.fromEntries([...rests].filter(([, { until }]) => time < until)),
  }
}

// Tells the page what its HUD shows, each thing only when it changes
export class Report {
  private readonly told = new Map<string, string>()
  private mapWait = 0
  private banners: Titled[] = []
  private bannerWait = 0
  private roomsTold = 0
  private scrollsTold = 0
  private figuresTold = 0

  constructor(
    private readonly on: Pick<
      GameEvents,
      'hud' | 'target' | 'map' | 'banner' | 'toast' | 'figure' | 'died'
    >,
    private readonly level: Level,
    private readonly sight: Sight,
    // The living monsters he sees
    private readonly foesOf: () => readonly Point[],
    // The one he starts at, which needs no banner
    private levelTold: number
  ) {}

  update(
    dt: number,
    run: Run,
    hero: Point & { downFor?: number | undefined },
    target: Pointable | undefined
  ) {
    this.tellVitals(run)
    this.tellTarget(target)
    this.tellRooms(run)
    this.tellLevels(run)
    this.tellLair(run)
    this.tellNextBanner(dt)
    this.tellScroll(run)
    // A resize redraws the paused game, under the panel of the last one
    if (dt) this.tellFigure(run)
    this.tellSeal(run, hero)
    this.tellMap(dt, run, hero)
    this.tellDeath(hero.downFor)
  }

  tellShrine({ cls }: Run, isFilled: boolean) {
    const resource = CLASSES[cls].resourceName.toLowerCase()
    if (isFilled) this.on.toast('success', `Fresh coffee. Health and ${resource} restored.`)
    else this.on.toast('info', `The pot is empty. It refills within ${REFILL} seconds.`)
  }

  // Whether it is other than it was told last
  private isNews(what: string, now: unknown) {
    const text = JSON.stringify(now) ?? ''
    const isNew = text !== (this.told.get(what) ?? '')
    this.told.set(what, text)
    return isNew
  }

  private tellVitals(run: Run) {
    const vitals = vitalsOf(run)
    if (this.isNews('hud', vitals)) this.on.hud(vitals)
  }

  private tellTarget(target: Pointable | undefined) {
    const described = describe(target)
    if (this.isNews('target', described)) this.on.target(described)
  }

  private tellRooms({ roomsFound }: Run) {
    if (roomsFound.size === this.roomsTold) return
    for (const index of [...roomsFound].slice(this.roomsTold)) {
      const room = this.level.rooms[index]
      if (room?.name) this.banners.push({ title: room.name, about: ROOM_SUBJECTS[room.role] })
    }
    this.roomsTold = roomsFound.size
  }

  private tellLevels({ cls, level }: Run) {
    while (this.levelTold < level) {
      this.levelTold++
      const learned = abilitiesOf(cls).find((id) => ABILITIES[id].level === this.levelTold)
      const about = learned && `${ABILITIES[learned].name} learned`
      this.banners.push({ title: `Level ${this.levelTold}`, about })
    }
  }

  private tellLair({ isSealOpen }: Run) {
    const { seal, lair } = this.level
    if (isSealOpen && seal.length && this.isNews('seal', isSealOpen))
      this.banners.push({ title: 'The seal breaks', about: lair.name })
    const keeper = keeperOf(this.level.monsters)
    if (keeper && !hoardOf(this.level)?.hidden && this.isNews('hoard', true)) {
      const [name] = MONSTERS[keeper.kind].name.split(',')
      this.banners.push({ title: `${name} falls`, about: 'The hoard is open' })
    }
  }

  // A room can bring a level with it, and the page shows one banner at a time
  private tellNextBanner(dt: number) {
    this.bannerWait -= dt
    if (this.bannerWait > 0) return
    const banner = this.banners.shift()
    if (!banner) return
    this.on.banner(banner)
    this.bannerWait = BANNER_SECONDS
  }

  private tellScroll({ scrolls }: Run) {
    const { name, text } = LOOT.scroll
    if (scrolls > this.scrollsTold) this.on.toast('info', `${name}: ${text}`)
    this.scrollsTold = scrolls
  }

  // One at a time: its panel holds the game until it is closed
  private tellFigure({ figures }: Run) {
    const figure = figures[this.figuresTold]
    if (!figure) return
    this.figuresTold++
    this.on.figure(figure)
  }

  private tellDeath(downFor = 0) {
    const isDead = downFor >= 1.3
    if (this.isNews('death', isDead) && isDead) this.on.died()
  }

  private tellSeal({ cls, level }: Run, hero: Point) {
    const isNear = this.level.seal.some((cell) => distance(centreOf(cell), hero) < AT_SEAL)
    if (this.isNews('atSeal', isNear) && isNear && level < SEAL_LEVEL) {
      const name = CLASSES[cls].name.toLowerCase()
      this.on.toast('info', `The seal holds. It opens for a level ${SEAL_LEVEL} ${name}.`)
    }
  }

  // Nothing on it changes while all stand still, he reads nothing and the hoard stays hidden
  private tellMap(dt: number, { objectsRead }: Run, hero: Point) {
    this.mapWait -= dt
    if (this.mapWait > 0) return
    const { width, height, objects } = this.level
    const { explored } = this.sight
    const foes = this.foesOf().map(pointOf)
    if (!this.isNews('map', [hero.x, hero.y, foes, objectsRead.size, hoardOf(this.level)?.hidden]))
      return
    this.mapWait = MAP_EVERY
    this.on.map({
      width,
      height,
      cells: Array.from(explored, (isExplored, cell) => (isExplored ? this.cellAt(cell) : null)),
      hero: pointOf(hero),
      marks: objects
        .filter((object) => isUsable(object) && explored[cellIndexAt(this.level, object)])
        .map((object) => ({ ...centreOf(object), isRead: objectsRead.has(object) })),
      foes,
    })
  }

  private cellAt(cell: number): MapCell {
    const kind = this.level.floor[cell]
    if (kind === WATER) return 'water'
    if (kind !== null) return this.sight.inSight[cell] ? 'lit' : 'floor'
    return this.sight.walls.has(cell) ? 'wall' : null
  }
}

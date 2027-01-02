import { vi } from 'vitest'
import { found } from './found'
import { crypt } from './map'
import { penFor } from './pen'
import { startRun } from './run'
import type { Pen, Picture } from '../game/art/pictures'
import { Px } from '../game/art/px'
import type { AbilityId } from '../game/rules/abilities'
import type { Blow } from '../game/rules/act'
import { Fight, RULE_STEP, type NumberKind, type Show } from '../game/rules/fight'
import { Hero } from '../game/rules/hero'
import { spanOf } from '../game/rules/levels'
import type { Monster } from '../game/rules/monster'
import { Moves } from '../game/rules/stage'
import { isPicture, type Thing } from '../game/rules/things'
import type { Point } from '../game/iso'
import { fill } from '../game/run'
import type { HeroClass } from '../game/types'
import {
  cellIndexAt,
  indexAt,
  pointAt,
  type Level,
  type LevelObject,
  type MonsterKind,
  type Spawn,
} from '../game/world/level'

export const HALL = Array.from({ length: 13 }, () => '.'.repeat(21))
// Where the hero stands: the middle of the hall
export const HERO = { x: 10.5, y: 6.5 }

export const show = {
  isStill: false,
  number: vi.fn(),
  burst: vi.fn(),
  flare: vi.fn(),
  shake: vi.fn(),
  kick: vi.fn(),
  freeze: vi.fn(),
  scorch: vi.fn(),
  play: vi.fn(),
  change: vi.fn(),
  refuse: vi.fn(),
} satisfies Show

export const burstsOf = (kind: string) => show.burst.mock.calls.filter(([other]) => other === kind)
export const numbersOf = (kind: NumberKind) =>
  show.number.mock.calls.flatMap(([other, amount]) => (other === kind ? [amount as number] : []))

export const put = (kind: MonsterKind, x: number, y: number): Spawn => ({ kind, x, y })

// A hero in the hall, which is its lair too, with everything in sight
export function startFight(
  cls: HeroClass,
  monsters: Spawn[] = [],
  {
    rows = HALL,
    objects = [] as LevelObject[],
    level = 5,
    rooms = 1,
    // The kinds whose pictures are still on their way
    missing = new Set<MonsterKind>(),
  } = {}
) {
  const { level: hall, walk } = crypt(rows, monsters)
  for (const object of objects) {
    hall.objects.push(object)
    if (!object.hidden) hall.blocked[cellIndexAt(hall, object)] = 1
  }
  // The other room is the corner far from the hero
  if (rooms > 1) {
    hall.rooms.push({ ...hall.entrance, index: 1 })
    hall.room[indexAt(hall, 1, 1)] = 1
  }
  const run = startRun(cls)
  // With the experience it takes, or his next would set him back to the first
  Object.assign(run, { level, experience: spanOf(level).levelStart, isSealOpen: true })
  fill(run)
  const hero = new Hero(HERO, walk)
  const inSight = new Uint8Array(hall.width * hall.height).fill(1)
  const hasArt = (kind: MonsterKind) => !missing.has(kind)
  const fight = new Fight(hall, hero, walk, inSight, show, () => run, hasArt)
  return { hall, run, hero, inSight, fight }
}

// So many seconds of it in steps, as the scene goes on; move takes the hero through each, who else stands
export function playFor(
  seconds: number,
  { run, hero, fight }: Pick<ReturnType<typeof startFight>, 'run' | 'hero' | 'fight'>,
  { step = RULE_STEP, move = (dt: number) => hero.update(dt, null) } = {}
) {
  for (let left = seconds; left > 1e-9; left -= step) {
    run.time += step
    move(step)
    fight.update(step)
  }
}

export const ENDLESS = 10000

// The step these tests go on by
export const STEP = 1 / 30

// Rock or water in place of the hall's floor, wherever it says so
export function lay(hall: Level, kind: null | 'water', isThere: (cell: Point) => boolean) {
  hall.floor.forEach((_, cell) => {
    if (!isThere(pointAt(hall, cell))) return
    hall.floor[cell] = kind
    hall.blocked[cell] = 1
  })
}
// Furniture on it instead
export function furnish(hall: Level, isThere: (cell: Point) => boolean) {
  hall.blocked.forEach((_, cell) => {
    if (isThere(pointAt(hall, cell))) hall.blocked[cell] = 1
  })
}
// A passage in place of the room there
export function leaveRoom(hall: Level, isThere: (cell: Point) => boolean) {
  hall.room = hall.room.map((room, cell) => (isThere(pointAt(hall, cell)) ? -1 : room))
}

// The name of the picture an attack has put there
export const keyOf = ({ art }: Thing) => (isPicture(art) ? art.key : '')
// All there now with such a one
export const thingsOf = ({ stage }: Fight, name: string) =>
  stage.things.filter((thing) => keyOf(thing).includes(`/${name}`))

// In place of the setup's pens, which keep each call: a whole attack makes millions of them
export const forgetCalls = (told?: object) =>
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement
  ) {
    return penFor(this, told)
  })
// The pixels a picture ends with
export function pixelsIn({ width, height, paint }: Picture, told?: object) {
  let pixels = new Uint32Array()
  const putImageData = ({ data }: ImageData) => (pixels = new Uint32Array(data.buffer))
  const pen: Pen = penFor(document.createElement('canvas'), { ...told, putImageData })
  paint(new Px(width, height, pen), pen, () => pen)
  return pixels
}

// Bosses awake beside a hero who is hard to kill, with nothing to do but what a test has them begin
export function startBosses(...spots: Spawn[]) {
  const game = startFight('fighter', spots)
  const { run, hero, fight } = game
  run.health = ENDLESS
  for (const monster of fight.monsters) {
    monster.enter('chasing')
    Object.assign(monster, { moves: undefined, rest: Infinity })
  }
  // He stands, or walks on that way
  const play = (seconds: number, way: Point | null = null) =>
    playFor(seconds, game, { step: STEP, move: (dt) => hero.update(dt, way) })
  const lost = () => ENDLESS - run.health
  return { ...game, boss: found(fight.monsters[0], 'boss'), play, lost }
}

// The boss has that in mind of its last uses of a blow
export function remind(
  { boss, run }: Pick<ReturnType<typeof startBosses>, 'boss' | 'run'>,
  blow: Blow,
  memo: object
) {
  boss.moves = new Moves({ blows: [blow], specials: [] }, run.random)
  boss.moves.memos.set(blow, { ...memo })
}

// One that neither moves nor dies
export function dummyOf(monster: Monster | undefined) {
  const dummy = found(monster, 'monster')
  dummy.daze(1000)
  dummy.health = ENDLESS
  return dummy
}
export const lostBy = (dummy: Monster | undefined) => ENDLESS - found(dummy, 'dummy').health

// One blow of a hero it does not strike back, at so much health
export function strike(
  game: Pick<ReturnType<typeof startFight>, 'run' | 'hero' | 'fight'>,
  monster: Monster,
  health: number,
  id: AbilityId = 'strike'
) {
  const { run, hero, fight } = game
  monster.daze(1000)
  hero.moveTo({ x: monster.x - 1.2, y: monster.y })
  run.rests.clear()
  monster.health = health
  fight.use(id, monster)
  playFor(0.5, game)
}

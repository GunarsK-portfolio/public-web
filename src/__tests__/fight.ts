import { vi } from 'vitest'
import { found } from './found'
import { crypt } from './map'
import { startRun } from './run'
import { Fight, RULE_STEP, type NumberKind, type Show } from '../game/rules/fight'
import { Hero } from '../game/rules/hero'
import { spanOf } from '../game/rules/levels'
import type { Monster } from '../game/rules/monster'
import { fill } from '../game/run'
import type { HeroClass } from '../game/types'
import {
  cellIndexAt,
  indexAt,
  type LevelObject,
  type MonsterKind,
  type Spawn,
} from '../game/world/level'

export const HALL = Array.from({ length: 13 }, () => '.'.repeat(21))
// Where the hero stands: the middle of the hall
export const HERO = { x: 10.5, y: 6.5 }

export const show = {
  number: vi.fn(),
  burst: vi.fn(),
  flare: vi.fn(),
  shake: vi.fn(),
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

// So many seconds of it in steps, as the scene goes on; move takes the hero through each
export function playFor(
  seconds: number,
  { run, fight }: Pick<ReturnType<typeof startFight>, 'run' | 'fight'>,
  move: (dt: number) => void,
  step = RULE_STEP
) {
  for (let left = seconds; left > 1e-9; left -= step) {
    run.time += step
    move(step)
    fight.update(step)
  }
}

const ENDLESS = 10000

// One that neither moves nor dies
export function dummyOf(monster: Monster | undefined) {
  const dummy = found(monster, 'monster')
  dummy.daze(1000)
  dummy.health = ENDLESS
  return dummy
}
export const lostBy = (dummy: Monster | undefined) => ENDLESS - found(dummy, 'dummy').health

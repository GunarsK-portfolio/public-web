import { cellsAround, centreOf, distance, nearest, type Point } from '../iso'
import type { Run } from '../run'
import { canStand, hasClearWay, type Walk } from '../world/grid'
import type { Random } from '../world/rng'
import { ABILITIES } from './abilities'
import { roll, written, type Dice } from './dice'
import { HERO_RADIUS } from './hero'
import type { Monster } from './monster'

export type LootKind = 'potion' | 'scroll'

const POTION: Dice = { count: 4, sides: 4, plus: 4 }
// What a potion heals: doubled, as its text says
export const healingOf = (random: Random) => 2 * roll(random, POTION)

// What a scroll casts: only its class finds any
const SPELL = ABILITIES.fireball

interface LootRules {
  name: string
  // What the SRD calls it
  base: string
  text: string
}

export const LOOT: Record<LootKind, LootRules> = {
  potion: {
    name: 'Hotfix Potion',
    base: 'Potion of Greater Healing',
    text: `Heals ${written(POTION)}, doubled. Ship it.`,
  },
  scroll: {
    name: 'Scroll of Friday Deploy',
    base: `Spell scroll: ${SPELL.name}`,
    text: `Casts ${SPELL.name} once. What could go wrong.`,
  },
}

export const MOST_POTIONS = 4
// How often a monster leaves a potion, how often more to who has none, and a scroll
const POTION_ODDS = 0.25
const NEEDED_ODDS = 0.4
const SCROLL_ODDS = 0.05
// How near the hero picks a thing up, in cells, and the seconds it lies there first
const PICKS_UP = 0.55
const LIES = 0.4
// Cells between two things dropped at once
const APART = 0.5
// How far from where it falls it may land
const NEAR = 2

const either = ({ cls, random }: Run): LootKind =>
  cls === SPELL.cls && random.chance(0.5) ? 'scroll' : 'potion'

// What a monster leaves; a champion always something, the lair's keeper opens the hoard instead
export function dropsOf(run: Run, { rules, champion, isFinal }: Monster): LootKind[] {
  const { cls, random, potions } = run
  if (isFinal) return []
  const drops: LootKind[] = []
  if (cls === SPELL.cls && (rules.isHoarder || random.chance(SCROLL_ODDS))) drops.push('scroll')
  if (random.chance(POTION_ODDS) || (!potions && random.chance(NEEDED_ODDS))) drops.push('potion')
  if (!drops.length && (champion || rules.isHoarder)) drops.push(either(run))
  return drops
}

export const chestOf = (run: Run): LootKind[] => [either(run)]

// While he has a potion and needs one
export const canDrink = ({ potions, health }: Pick<Run, 'potions' | 'health'>, most: number) =>
  potions > 0 && health < most

// Whether there was room for it
function take(run: Run, kind: LootKind): boolean {
  if (kind === 'scroll') run.scrolls++
  else if (run.potions < MOST_POTIONS) run.potions++
  else return false
  return true
}

export class Drop {
  readonly x: number
  readonly y: number
  // Seconds since it fell
  age = 0

  constructor(
    readonly kind: LootKind,
    { x, y }: Point
  ) {
    this.x = x
    this.y = y
  }

  // Pixels above the floor: it leaps up and falls
  get height() {
    return Math.max(0, 18 + 60 * this.age - 130 * this.age ** 2)
  }
}

// What lies on the floor
export class Loot {
  drops: Drop[] = []

  // hoard: the cell that closes once the keeper has fallen
  constructor(
    private readonly walk: Walk,
    private readonly hoard?: Point
  ) {}

  // Side by side, where the hero can stand over each and get to it from `from`
  drop(kinds: readonly LootKind[], at: Point, from: Point) {
    kinds.forEach((kind, i) => {
      const x = at.x + (i - (kinds.length - 1) / 2) * APART
      this.drops.push(new Drop(kind, this.landingFor({ x, y: at.y }, from)))
    })
  }

  // Picked up by walking there; tells whether anything was
  update(dt: number, hero: Point | undefined, run: Run): boolean {
    const { drops } = this
    for (const drop of drops) drop.age += dt
    this.drops = drops.filter((drop) => {
      const isMet = hero && drop.age > LIES && distance(drop, hero) < PICKS_UP
      return !isMet || !take(run, drop.kind)
    })
    return this.drops.length < drops.length
  }

  // Against a wall or furniture it goes to the middle of the nearest cell that will do
  private landingFor(at: Point, from: Point): Point {
    const { walk, hoard } = this
    const staysOpen: Walk = (x, y) => walk(x, y) && !(x === hoard?.x && y === hoard.y)
    const isGood = (point: Point) =>
      canStand(staysOpen, point, HERO_RADIUS) && hasClearWay(walk, from, point, HERO_RADIUS)
    if (isGood(at)) return at
    const cells = cellsAround(at, NEAR).map(centreOf).filter(isGood)
    return nearest(cells, (cell) => distance(cell, at)) ?? from
  }
}

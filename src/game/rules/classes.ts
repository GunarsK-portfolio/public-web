import type { Liquid } from '../art/orb'
import type { HeroClass } from '../types'
import type { ByLevel } from './levels'

interface ClassRules {
  name: string
  blurb: string
  health: ByLevel
  resource: ByLevel
  resourceName: string
  // What his second globe holds
  liquid: Liquid
  // His armour class in the kit he starts with
  armour: number
  // Only who reads them finds scrolls
  readsScrolls?: boolean
}

export const CLASSES: Record<HeroClass, ClassRules> = {
  wizard: {
    name: 'Wizard',
    blurb: 'Fire from a distance. Fragile up close.',
    health: [26, 34, 42, 50, 58],
    resource: [20, 30, 40, 50, 60],
    resourceName: 'Mana',
    liquid: 'mana',
    armour: 11,
    readsScrolls: true,
  },
  fighter: {
    name: 'Fighter',
    blurb: 'A longsword in both hands. Wades in and stays standing.',
    health: [34, 45, 56, 67, 78],
    resource: [20, 20, 30, 30, 40],
    resourceName: 'Stamina',
    liquid: 'stamina',
    armour: 18,
  },
}

export const HERO_CLASSES = Object.keys(CLASSES) as HeroClass[]

export const isHeroClass = (value: unknown): value is HeroClass =>
  HERO_CLASSES.some((cls) => cls === value)

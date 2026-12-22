import type { HeroClass } from '../types'

export interface ClassRules {
  name: string
  blurb: string
  health: number
  resource: number
  resourceName: string
}

export const isHeroClass = (value: unknown): value is HeroClass =>
  typeof value === 'string' && Object.hasOwn(CLASSES, value)

export const CLASSES: Record<HeroClass, ClassRules> = {
  wizard: {
    name: 'Wizard',
    blurb: 'Fire from a distance. Fragile up close.',
    health: 26,
    resource: 20,
    resourceName: 'Mana',
  },
  fighter: {
    name: 'Fighter',
    blurb: 'A great sword in both hands. Wades in and stays standing.',
    health: 34,
    resource: 20,
    resourceName: 'Stamina',
  },
}

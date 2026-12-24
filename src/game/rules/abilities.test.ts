import { describe, expect, it } from 'vitest'
import { HERO_SHEETS } from '../art/sheets'
import { ABILITIES, abilitiesOf } from './abilities'
import { HERO_CLASSES } from './classes'

describe('abilities', () => {
  it.each(HERO_CLASSES)('teaches a %s one at each level, the first for nothing', (cls) => {
    const rules = abilitiesOf(cls).map((id) => ABILITIES[id])
    expect(rules.map(({ level }) => level)).toEqual([1, 2, 3, 4, 5])
    expect(rules[0]?.cost).toBe(0)
  })

  it.each(HERO_CLASSES)('finds the animation of each in the sheet of the %s', (cls) => {
    const { anims } = HERO_SHEETS[cls].meta
    for (const id of abilitiesOf(cls)) expect(anims, id).toHaveProperty(ABILITIES[id].animation)
  })
})

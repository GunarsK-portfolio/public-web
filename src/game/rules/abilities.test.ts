import { describe, expect, it } from 'vitest'
import { HERO_SHEETS } from '../art/sheets'
import { ABILITIES, abilitiesOf } from './abilities'
import { HERO_CLASSES } from './classes'

describe('abilities', () => {
  it.each(HERO_CLASSES)('teaches a %s one at each level', (cls) => {
    expect(abilitiesOf(cls).map((id) => ABILITIES[id].level)).toEqual([1, 2, 3, 4, 5])
  })

  it.each(HERO_CLASSES)('finds the animation of each in the sheet of the %s', (cls) => {
    const { anims } = HERO_SHEETS[cls].meta
    for (const id of abilitiesOf(cls)) expect(anims, id).toHaveProperty(ABILITIES[id].animation)
  })
})

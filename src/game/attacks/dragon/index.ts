import type { Attacks } from '../../rules/act'
import { BITE } from './bite'
import { BREATH } from './breath'
import { FLIGHT } from './flight'
import { roar } from './head'
import { TAIL } from './tail'

// Ashmaw, a dragon of bones with fire in its throat
export const ATTACKS: Attacks = {
  blows: [BITE, TAIL],
  specials: [BREATH, FLIGHT],
  every: [5.5, 7.5],
  wakes: { name: 'roar', run: (act) => roar(act, 1) },
}

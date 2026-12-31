import type { Attacks } from '../../rules/act'
import { BETWEEN } from './between'
import { CLOSING } from './closing'
import { WHITE_AXE } from './whiteAxe'

// Second Opinion, knights with a mace and an axe who come in twos
export const ATTACKS: Attacks = { blows: [BETWEEN], specials: [WHITE_AXE, CLOSING] }

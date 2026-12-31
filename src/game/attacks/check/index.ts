import type { Attacks } from '../../rules/act'
import { CHAIN } from './chain'
import { HAMMER } from './hammer'
import { WHITE_IRON } from './whiteIron'

// The Required Check, a high lord with a hammer and a burning censer at the two ends of one pole
export const ATTACKS: Attacks = { blows: [HAMMER], specials: [WHITE_IRON, CHAIN] }

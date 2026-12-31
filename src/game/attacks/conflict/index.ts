import type { Attacks } from '../../rules/act'
import { COMBO } from './combo'
import { FOOTWORK } from './footwork'
import { WHIRL } from './whirl'

// Merge Conflict, an orc with a sword and an axe
export const ATTACKS: Attacks = { blows: [FOOTWORK, COMBO], specials: [WHIRL] }

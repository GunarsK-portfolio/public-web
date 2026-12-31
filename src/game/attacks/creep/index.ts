import type { Attacks } from '../../rules/act'
import { CLAWS } from './claws'
import { HUNT } from './hunt'

// Scope Creep, a gargoyle that grows while it fights
export const ATTACKS: Attacks = { blows: [CLAWS], specials: [HUNT] }
